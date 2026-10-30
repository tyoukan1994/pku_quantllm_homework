from dataclasses import dataclass, asdict, replace
import hashlib
import json
from pathlib import Path
import random

import numpy as np
import pandas as pd

from .cli import file_hash
from .data import DataBundle
from .engine import BacktestEngine
from .platform.runs import new_identifier, read_json, write_json
from .research import experiment_config
from .technical import PreparedFeatures, TechnicalStrategy, prepare_features
from .report import export_result


FAMILIES = ("rsi_rebound", "bollinger_rebound", "reversal", "momentum", "lowvol_momentum", "defensive_regime")
GENES = {"top_n": (50, 100, 200), "rebalance_days": (1, 5, 10, 20), "investment": (0.6, 0.8, 0.95),
         "entry_threshold": (15, 20, 30, 40), "exit_threshold": (55, 65, 75), "max_hold": (5, 10, 20),
         "trend_window": (0, 60, 120), "blend_weight": (0.25, 0.5, 0.75)}


@dataclass(frozen=True)
class EvolutionConfig:
    folds: tuple = (("2021-01-04", "2021-12-31"), ("2022-01-04", "2022-12-30"), ("2023-01-03", "2023-12-29"))
    confirmation: tuple = ("2024-01-02", "2024-12-31")
    population: int = 8
    generations: int = 3
    seed: int = 20261030
    max_correlation: float = 0.95
    previously_viewed: bool = True

    def __post_init__(self):
        object.__setattr__(self, "folds", tuple(tuple(period) for period in self.folds))
        object.__setattr__(self, "confirmation", tuple(self.confirmation))
        for value in (self.population, self.generations, self.seed):
            if isinstance(value, bool) or not isinstance(value, int) or value < 1:
                raise ValueError("种群、代数和种子须为正整数")
        if not 4 <= self.population <= 24 or self.generations > 10 or self.population * self.generations > 120:
            raise ValueError("种群4—24，最多10代，候选预算不超过120")
        if len(self.folds) < 2 or not 0 < self.max_correlation <= 1:
            raise ValueError("至少两个不重叠训练折，相关性阈值须在(0,1]内")
        previous = None
        for start, end in (*self.folds, self.confirmation):
            from .config import BacktestConfig
            BacktestConfig(start=start, end=end)
            if previous is not None and pd.Timestamp(start) <= previous:
                raise ValueError("训练折及最终确认必须依次不重叠，确认晚于所有训练折")
            previous = pd.Timestamp(end)


def normalize(genome):
    genome = dict(genome)
    mode = genome["mode"]
    if mode not in FAMILIES:
        raise ValueError("未知策略家族")
    allowed = {"mode", "lookback", *GENES}
    if set(genome) - allowed:
        raise ValueError("候选含未定义基因")
    for name, choices in GENES.items():
        if genome.get(name) not in choices:
            raise ValueError("无效基因：" + name)
    genome["lookback"] = 60 if mode in {"momentum", "lowvol_momentum"} else 20 if mode == "bollinger_rebound" else 5
    if mode not in {"rsi_rebound", "bollinger_rebound"}:
        genome.update(entry_threshold=30, exit_threshold=65, max_hold=10)
    if mode not in {"lowvol_momentum", "defensive_regime"}:
        genome["blend_weight"] = 0.5
    return genome


def identity(genome):
    return hashlib.sha256(json.dumps(normalize(genome), sort_keys=True).encode()).hexdigest()[:16]


def random_genome(generator, mode=None):
    return normalize({"mode": mode or generator.choice(FAMILIES), **{name: generator.choice(values) for name, values in GENES.items()}})


def mutate(parent, generator, feedback=None, other=None):
    child = dict(parent)
    if other is not None:
        child.update({key: other[key] for key in GENES if generator.random() < 0.5})
    key = generator.choice(("mode", *GENES))
    child[key] = generator.choice(FAMILIES if key == "mode" else GENES[key])
    if feedback and feedback.get("worst_drawdown", 0) < -0.25:
        child["investment"] = 0.6
    if feedback and feedback.get("turnover", 0) > 30:
        child["rebalance_days"] = generator.choice((10, 20))
    return normalize(child)


def active_metrics(result, benchmark):
    curve = result.equity
    if not curve.index.equals(benchmark.index) or benchmark.isna().any() or (benchmark <= 0).any():
        raise ValueError("基准与账户交易日必须严格对齐，不填补缺失基准")
    returns = curve.daily_return - benchmark.pct_change(fill_method=None)
    returns.iloc[0] = curve.daily_return.iloc[0] - (benchmark.iloc[0] - 1)
    ratio = curve.net_value / benchmark
    annual = float(ratio.iloc[-1] ** (252 / len(curve)) - 1)
    std = returns.std(ddof=1)
    return {"annual_active": annual, "information_ratio": float(returns.mean() / std * np.sqrt(252)) if std > 1e-12 else None,
            "drawdown": float(result.metrics["max_drawdown"]), "exposure": float(result.metrics["average_exposure"]),
            "turnover": float(result.metrics["two_way_turnover"]), "stale_days": int(result.metrics.get("stale_valuation_days", 0)),
            "liquidation_complete": bool(result.metrics.get("liquidation_complete", False))}, returns


def assess(records):
    active = [record["annual_active"] for record in records]
    worst = min(record["drawdown"] for record in records)
    score = float(np.median(active) + 0.5 * min(active) - max(0, -worst - 0.2))
    qualified = (min(active) > 0 and worst >= -0.3 and min(record["exposure"] for record in records) >= 0.2
                 and all(record["stale_days"] == 0 and record["liquidation_complete"] for record in records))
    return {"score": score, "qualified": qualified, "median_active": float(np.median(active)),
            "worst_active": min(active), "worst_drawdown": worst,
            "turnover": max(record["turnover"] for record in records)}


def select_survivors(rows, curves, size, threshold):
    successful = [row for row in rows if row["status"] == "completed"]
    def dominates(first, second):
        keys = ("median_active", "worst_active", "worst_drawdown")
        return all(first[key] >= second[key] for key in keys) and any(first[key] > second[key] for key in keys)
    for row in successful:
        row["pareto"] = not any(dominates(other, row) for other in successful if other["id"] != row["id"])
    ordered = sorted(successful, key=lambda row: (-int(row["qualified"]), -int(row["pareto"]), -row["score"], row["id"]))
    selected = []
    for row in ordered:
        if sum(other["genome"]["mode"] == row["genome"]["mode"] for other in selected) >= 2:
            continue
        correlated = False
        for other in selected:
            pair = pd.concat([curves[row["id"]], curves[other["id"]]], axis=1).dropna()
            correlation = pair.iloc[:, 0].corr(pair.iloc[:, 1]) if len(pair) >= 20 else np.nan
            if not np.isfinite(correlation) or abs(correlation) >= threshold:
                correlated = True
                break
        if not correlated:
            selected.append(row)
        if len(selected) >= size:
            break
    return selected


class EvolutionStore:
    def __init__(self, root):
        self.root = Path(root)

    def path(self, identifier):
        path = (self.root / identifier).resolve()
        if not path.is_relative_to(self.root.resolve()) or path == self.root.resolve():
            raise ValueError("无效演化研究路径")
        return path

    def list(self):
        return [read_json(path) for path in sorted(self.root.glob("*/study.json"), reverse=True)] if self.root.exists() else []

    def search(self, source, metadata, config, account=None, symbols=None, benchmark_csv=None, progress=None):
        identifier = new_identifier("evolution")
        directory = self.path(identifier)
        directory.mkdir(parents=True, exist_ok=False)
        account = account or experiment_config(min_history=120, liquidation_window=20)
        if not account.seed_previous_close or not account.liquidate_on_end:
            raise ValueError("演化评价须启用首日建仓和期末退出，避免忽略边界资金约束")
        fingerprints = {str(path.resolve()): file_hash(path) for folder in (source, metadata) if folder
                        for path in Path(folder).expanduser().glob("*") if path.suffix in {".feather", ".csv", ".json"}}
        code = {str(path.relative_to(Path(__file__).parent)): file_hash(path) for path in Path(__file__).parent.rglob("*.py")}
        for name in code:
            target = directory / "source" / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes((Path(__file__).parent / name).read_bytes())
        protocol = {"config": asdict(config), "account": account.to_dict(), "symbols": symbols,
                    "source": str(Path(source).expanduser().resolve()), "metadata": str(Path(metadata).expanduser().resolve()) if metadata else None,
                    "input_hashes": fingerprints, "code_hashes": code, "benchmark": "流动性等权账户（非宽基指数）",
                    "benchmark_parameters": {"mode": "liquid_equal", "top_n": 100, "investment": 0.95, "rebalance_days": 20},
                    "selection": "训练折0/5bp最弱年度超额>0、回撤>=-30%、仓位>=20%、无陈旧估值且完成退出；多目标与相关性去重",
                    "no_blind_test_claim": config.previously_viewed, "automatic_allocation": False}
        if benchmark_csv:
            target = directory / "benchmark.csv"
            target.write_bytes(Path(benchmark_csv).expanduser().read_bytes())
            protocol["benchmark"] = "用户提供的外部基准；收益及分红口径由提供者负责"
            protocol["benchmark_sha256"] = file_hash(target)
        write_json(directory / "protocol.json", protocol)
        study = {"id": identifier, "status": "running", "protocol_sha256": file_hash(directory / "protocol.json"),
                 "candidates": [], "generations": [], "winner": None, "confirmation_status": "not_started"}
        write_json(directory / "study.json", study)
        try:
            data = DataBundle.from_feathers(source, symbols=symbols, metadata_dir=metadata, end=config.folds[-1][1])
            features = self._features(data)
            benchmarks = {}
            for number, period in enumerate(config.folds):
                for cost in (0, 5):
                    run_config = replace(account, start=period[0], end=period[1], slippage_bps=cost)
                    benchmarks[number, cost] = self._benchmark(data, features, run_config, directory, protocol, f"train-{number}-{cost}")
            generator = random.Random(config.seed)
            population = [{"genome": random_genome(generator, FAMILIES[number % len(FAMILIES)]), "parents": [], "operation": "seed"}
                          for number in range(config.population)]
            seen, curves, survivors = set(), {}, []
            for generation in range(config.generations):
                for proposal in population:
                    genome = proposal["genome"]
                    candidate_id = identity(genome)
                    if candidate_id in seen:
                        continue
                    seen.add(candidate_id)
                    row = {"id": candidate_id, "generation": generation, "parents": proposal["parents"],
                           "operation": proposal["operation"], "genome": genome, "status": "running", "folds": []}
                    study["candidates"].append(row)
                    try:
                        active_curves = []
                        for number, period in enumerate(config.folds):
                            for cost in (0, 5):
                                run_config = replace(account, start=period[0], end=period[1], slippage_bps=cost)
                                result = self._run(data, features, run_config, genome, directory / "trials" / candidate_id / f"{number}-{cost}")
                                metrics, active = active_metrics(result, benchmarks[number, cost])
                                row["folds"].append({"fold": number, "slippage_bps": cost, **metrics})
                                if cost == 5:
                                    active_curves.append(active)
                        curves[candidate_id] = pd.concat(active_curves)
                        row.update(status="completed", **assess(row["folds"]))
                    except Exception as error:
                        row.update(status="failed", error=str(error))
                    write_json(directory / "study.json", study)
                    if progress:
                        progress(min(1.0, len(seen) / (config.population * config.generations)),
                                 f"第{generation + 1}代 · 已评估{len(seen)}个唯一候选")
                survivors = select_survivors(study["candidates"], curves, max(2, config.population // 2), config.max_correlation)
                study["generations"].append({"generation": generation, "survivors": [row["id"] for row in survivors],
                                             "families": len({row["genome"]["mode"] for row in survivors}), "unique_trials": len(seen)})
                if not survivors:
                    break
                population = []
                attempts = 0
                while len(population) < config.population and attempts < config.population * 50:
                    attempts += 1
                    if generator.random() < 0.25:
                        child = random_genome(generator)
                        parents, operation = [], "immigrant"
                    else:
                        parent_row = generator.choice(survivors)
                        other = generator.choice(survivors)
                        child = mutate(parent_row["genome"], generator, parent_row, other["genome"])
                        parents, operation = list(dict.fromkeys([parent_row["id"], other["id"]])), "crossover_mutation_feedback"
                    if identity(child) not in seen and all(identity(child) != identity(other["genome"]) for other in population):
                        population.append({"genome": child, "parents": parents, "operation": operation})
            qualified = sorted([row for row in study["candidates"] if row.get("qualified")], key=lambda row: (-row["score"], row["id"]))
            study["winner"] = qualified[0]["id"] if qualified else None
            study["status"] = "completed"
            self._verify(directory, protocol)
            write_json(directory / "frozen.json", {"winner": study["winner"], "genome": qualified[0]["genome"] if qualified else None,
                                                   "protocol_sha256": study["protocol_sha256"]})
            study["frozen_sha256"] = file_hash(directory / "frozen.json")
            write_json(directory / "study.json", study)
        except Exception as error:
            study.update(status="failed", error=str(error))
            write_json(directory / "study.json", study)
            raise
        return identifier

    def _features(self, data):
        panels = data._panels
        return PreparedFeatures(prepare_features(panels["close"] * panels["cumadj"], panels["amt"],
                                                  panels["high"] * panels["cumadj"], panels["low"] * panels["cumadj"]))

    def _run(self, data, features, config, genome, destination):
        strategy = TechnicalStrategy(**genome, minimum_amount=50_000_000, liquid_pool=1500)
        strategy.features = features
        result = BacktestEngine(data, config).run(strategy)
        export_result(result, destination, "from ashare.technical import TechnicalStrategy\nclass UserStrategy(TechnicalStrategy):\n    pass\n")
        write_json(destination / "parameters.json", genome)
        return result

    def _benchmark(self, data, features, config, directory, protocol, label):
        if "benchmark_sha256" not in protocol:
            result = self._run(data, features, config, protocol["benchmark_parameters"], directory / "benchmarks" / label)
            if result.metrics.get("stale_valuation_days", 0) or not result.metrics.get("liquidation_complete", False):
                raise ValueError("控制账户存在陈旧资产或退出失败，不能作为有效超额基准")
            return result.equity.net_value
        frame = pd.read_csv(directory / "benchmark.csv")
        if not {"date", "net_value"}.issubset(frame):
            raise ValueError("外部基准须包含date,net_value")
        frame["date"] = pd.to_datetime(frame.date)
        series = frame.set_index("date").net_value.astype(float)
        if series.index.has_duplicates or not series.index.is_monotonic_increasing or series.index.tz or series.isna().any() or not np.isfinite(series).all() or (series <= 0).any():
            raise ValueError("外部基准须为升序唯一有效日线且净值为正")
        dates = data.dates[(data.dates >= pd.Timestamp(config.start)) & (data.dates <= pd.Timestamp(config.end))]
        previous = data.dates[data.dates < dates[0]]
        if not len(previous) or previous[-1] not in series.index or not dates.isin(series.index).all():
            raise ValueError("基准缺少完整交易日或起点前一交易日，不进行填补")
        return series.reindex(dates) / series.loc[previous[-1]]

    def _verify(self, directory, protocol):
        for filename, digest in protocol["input_hashes"].items():
            if file_hash(Path(filename)) != digest:
                raise ValueError("输入版本发生变化")
        for name, digest in protocol["code_hashes"].items():
            if file_hash(directory / "source" / name) != digest or file_hash(Path(__file__).parent / name) != digest:
                raise ValueError("执行代码与冻结版本不一致")
        if protocol.get("benchmark_sha256") and file_hash(directory / "benchmark.csv") != protocol["benchmark_sha256"]:
            raise ValueError("基准快照被修改")

    def confirm(self, identifier):
        directory = self.path(identifier)
        study = read_json(directory / "study.json")
        protocol = read_json(directory / "protocol.json")
        if file_hash(directory / "protocol.json") != study["protocol_sha256"] or file_hash(directory / "frozen.json") != study.get("frozen_sha256"):
            raise ValueError("冻结协议或候选哈希不一致")
        frozen = read_json(directory / "frozen.json")
        if study["status"] != "completed" or not frozen["winner"] or study["confirmation_status"] != "not_started":
            raise ValueError("无训练通过候选，或该研究已经发起过确认；不得换候选反复确认")
        self._verify(directory, protocol)
        study["confirmation_status"] = "running"
        write_json(directory / "study.json", study)
        try:
            from .config import BacktestConfig
            period = protocol["config"]["confirmation"]
            data = DataBundle.from_feathers(protocol["source"], symbols=protocol["symbols"], metadata_dir=protocol["metadata"], end=period[1])
            features = self._features(data)
            evidence = []
            for cost in (0, 5):
                config = replace(BacktestConfig(**protocol["account"]), start=period[0], end=period[1], slippage_bps=cost)
                benchmark = self._benchmark(data, features, config, directory, protocol, f"confirm-{cost}")
                result = self._run(data, features, config, frozen["genome"], directory / "confirmation" / str(cost))
                metrics, _ = active_metrics(result, benchmark)
                evidence.append(metrics)
            study.update(confirmation_status="completed", confirmation=assess(evidence))
            self._verify(directory, protocol)
        except Exception as error:
            study.update(confirmation_status="failed", confirmation_error=str(error))
            raise
        finally:
            write_json(directory / "study.json", study)
        return study
