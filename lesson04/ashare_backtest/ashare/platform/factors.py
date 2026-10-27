import hashlib
import json
from pathlib import Path
import uuid

from ..factor_library import LIBRARY_NAMES, validate_factor_source
from .runs import read_json, write_json


class FactorStore:
    def __init__(self, root):
        self.root = Path(root)

    def path(self, identifier):
        if not identifier.startswith("user:"):
            raise ValueError("只能修改自定义因子")
        destination = (self.root / identifier[5:]).resolve()
        if not destination.is_relative_to(self.root.resolve()) or destination == self.root.resolve():
            raise ValueError("无效因子路径")
        return destination

    def list(self):
        return [read_json(path) for path in sorted(self.root.glob("*/metadata.json"))] if self.root.exists() else []

    def names(self):
        return {**LIBRARY_NAMES, **{record["id"]: record["name"] for record in self.list()}}

    def save(self, name, source, parameters=None, identifier=None):
        validate_factor_source(source)
        if not name.strip():
            raise ValueError("请填写因子名称")
        parameters = json.loads(json.dumps(parameters if parameters is not None else {}, allow_nan=False))
        if not isinstance(parameters, dict):
            raise ValueError("参数必须为JSON对象")
        identifier = identifier or "user:" + uuid.uuid4().hex[:12]
        destination = self.path(identifier)
        path = destination / "metadata.json"
        revision = read_json(path)["revision"] + 1 if path.exists() else 1
        destination.mkdir(parents=True, exist_ok=True)
        snapshot = destination / f"revision-{revision:04d}.py"
        with snapshot.open("x", encoding="utf-8") as handle:
            handle.write(source)
        write_json(path, {"id": identifier, "name": name.strip(), "revision": revision,
                          "parameters": parameters, "sha256": hashlib.sha256(source.encode()).hexdigest()})
        return identifier

    def snapshot(self, identifier):
        destination = self.path(identifier)
        record = read_json(destination / "metadata.json")
        source = (destination / f"revision-{record['revision']:04d}.py").read_text()
        if hashlib.sha256(source.encode()).hexdigest() != record["sha256"]:
            raise ValueError("因子源码哈希不一致")
        return {**record, "source": source}
