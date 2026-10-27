from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from ..cli import file_hash
from ..data import DataBundle
from ..evaluation import collect_observations, evaluate_observations
from ..evaluation_advanced import advanced_evaluation
from ..exposures import ExposureBook
from ..factor_library import FactorProvider
from .runs import new_identifier, read_json, write_json


TABLES = ("observations", "static", "dynamic", "blocks", "transitions", "monthly")


class EvaluationStore:
    def __init__(self, root):
        self.root = Path(root)

    def path(self, identifier):
        destination = (self.root / identifier).resolve()
        if not destination.is_relative_to(self.root.resolve()) or destination == self.root.resolve():
            raise ValueError("无效因子评价路径")
        return destination

    def run(self, source, metadata, config, symbols=None, progress=None, factor_store=None, exposures=None):
        identifier = new_identifier("factor")
        destination = self.path(identifier)
        destination.mkdir(parents=True, exist_ok=False)
        request = {"id": identifier, "status": "running", "config": config.to_dict(),
                   "symbols": list(symbols) if symbols else None,
                   "created_at": datetime.now(timezone.utc).isoformat(), "schema_version": 2 if config.advanced else 1,
                   "sources": {}, "code_sha256": file_hash(Path(__file__).parents[1] / "evaluation.py"),
                   "code_files": {name: file_hash(Path(__file__).parents[1] / name)
                                  for name in ("evaluation.py", "evaluation_advanced.py", "factor_library.py", "exposures.py",
                                               "factors.py", "technical.py", "literature.py", "strategy.py", "data.py", "config.py",
                                               "platform/evaluations.py", "platform/factors.py")},
                   "label": "次日开盘至h日后开盘的复权收益；在退出日收盘后更新诊断",
                   "interval": "95%逐点HAC正态近似；不作顺序检验或多重比较校正"}
        write_json(destination / "request.json", request)
        try:
            custom = {name: factor_store.snapshot(name) for name in config.factors if name.startswith("user:")} if factor_store else {}
            for name in config.factors:
                if name.startswith("user:") and name not in custom:
                    raise ValueError("自定义因子须提供对应FactorStore")
            request["custom_factors"] = {name: {key: value for key, value in record.items() if key != "source"}
                                         for name, record in custom.items()}
            for name, digest in request["code_files"].items():
                snapshot = destination / "source" / name
                snapshot.parent.mkdir(parents=True, exist_ok=True)
                snapshot.write_bytes((Path(__file__).parents[1] / name).read_bytes())
                if file_hash(snapshot) != digest:
                    raise ValueError("评价源码在冻结过程中发生变化")
            for name, record in custom.items():
                (destination / "source" / (name.replace(":", "-") + ".py")).write_text(record["source"], encoding="utf-8")
            exposure_book = None
            if config.neutralize != "none":
                if not exposures:
                    raise ValueError("请选择具有available_date的历史行业/市值CSV")
                snapshot = destination / "inputs" / "factor_exposures.csv"
                snapshot.parent.mkdir(parents=True, exist_ok=True)
                snapshot.write_bytes(Path(exposures).expanduser().read_bytes())
                exposure_book = ExposureBook(pd.read_csv(snapshot))
                request["exposure_sha256"] = file_hash(snapshot)
            request["protocol"] = {"development_end": config.development_end,
                "score_formula": "100*(0.5*recent_IC_above_floor_fraction+0.5*positive_window_fraction)",
                "selection_rule": "state == 正向支持", "multiplicity": "Holm across this request's mean, break, condition, selection and score-AUC tests",
                "previously_viewed": config.previously_viewed, "allocation_allowed": False}
            for kind, directory in (("data", source), ("metadata", metadata)):
                if directory:
                    directory = Path(directory).expanduser()
                    request["sources"][kind] = {path.name: file_hash(path) for path in sorted(directory.glob("*"))
                                                if path.is_file() and path.suffix in {".feather", ".csv"}}
            request["protocol"].update(config=config.to_dict(), code_files=request["code_files"],
                                       sources=request["sources"], custom_factors=request["custom_factors"],
                                       exposure_sha256=request.get("exposure_sha256"), symbols=request["symbols"])
            write_json(destination / "protocol.json", request["protocol"])
            request["protocol_sha256"] = file_hash(destination / "protocol.json")
            write_json(destination / "request.json", request)
            data = DataBundle.from_feathers(source, symbols=symbols, metadata_dir=metadata, end=config.end)
            provider = FactorProvider(config.factors, config.liquid_pool, config.minimum_amount, custom)
            sidecars = {}
            observations = collect_observations(data, config, score_provider=provider, exposure_book=exposure_book, sidecars=sidecars,
                progress=(lambda fraction, message: progress(fraction * (0.65 if config.advanced else 1), message)) if progress else None)
            results = evaluate_observations(observations, data.dates, config)
            if config.advanced:
                results.update(advanced_evaluation(observations, data.dates, config, sidecars, results,
                    (lambda fraction, message: progress(0.65 + fraction * 0.35, "前推与稳健性 · " + message)) if progress else None))
            for name, table in results.items():
                table.to_csv(destination / (name + ".csv"), index=False)
            for kind, directory in (("data", source), ("metadata", metadata)):
                if directory:
                    for name, digest in request["sources"].get(kind, {}).items():
                        if file_hash(Path(directory).expanduser() / name) != digest:
                            raise ValueError("输入文件在评价过程中变化，请新建评价")
            request.update(status="completed", finished_at=datetime.now(timezone.utc).isoformat(),
                           date_count=len(data.dates[(data.dates >= pd.Timestamp(config.start))]),
                           symbol_count=len(data.symbols), table_sha256={name: file_hash(destination / (name + ".csv"))
                                                                       for name in results})
            write_json(destination / "request.json", request)
        except Exception as error:
            request.update(status="failed", error=str(error))
            write_json(destination / "request.json", request)
            raise
        return identifier

    def list(self):
        if not self.root.exists():
            return []
        return [read_json(path) for path in sorted(self.root.glob("*/request.json"), reverse=True)]

    def load(self, identifier):
        destination = self.path(identifier)
        request = read_json(destination / "request.json")
        if request["status"] != "completed":
            raise ValueError("此评价尚未完成")
        for name, digest in request["table_sha256"].items():
            if file_hash(destination / (name + ".csv")) != digest:
                raise ValueError("评价结果哈希不一致，请检查文件是否被修改")
        if request.get("protocol_sha256") and file_hash(destination / "protocol.json") != request["protocol_sha256"]:
            raise ValueError("冻结协议哈希不一致")
        if request.get("protocol_sha256"):
            protocol = read_json(destination / "protocol.json")
            if any(protocol.get(name) != request.get(name) for name in ("config", "code_files", "custom_factors", "sources", "symbols", "exposure_sha256")):
                raise ValueError("请求与冻结协议不一致")
        for name, digest in request.get("code_files", {}).items():
            path = destination / "source" / name
            if (path.exists() and file_hash(path) != digest) or (request.get("protocol_sha256") and not path.exists()):
                raise ValueError("冻结源码哈希不一致")
        for name, record in request.get("custom_factors", {}).items():
            path = destination / "source" / (name.replace(":", "-") + ".py")
            if not path.exists() or file_hash(path) != record["sha256"]:
                raise ValueError("自定义因子冻结源码哈希不一致")
        if request.get("exposure_sha256"):
            path = destination / "inputs" / "factor_exposures.csv"
            if not path.exists() or file_hash(path) != request["exposure_sha256"]:
                raise ValueError("历史暴露快照哈希不一致")
        return request, {name: pd.read_csv(destination / (name + ".csv")) for name in request["table_sha256"]}
