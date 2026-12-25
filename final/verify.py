"""Check the public snapshot offline with the Python standard library."""
import json
import math
from pathlib import Path

root = Path(__file__).resolve().parent
data = root / "preview" / "data"


def read(stem):
    return json.loads((data / (stem + ".json")).read_text(encoding="utf-8"))


def verify():
    u = read("universe")
    count = len(u["stocks"])
    assert count == len({r[0] for r in u["stocks"]}) == 5212
    weights = u["weights"]
    assert len(weights) == len(u["groups"]) == 6
    assert min(weights) >= 0 and abs(sum(weights)-1) < 1e-8
    rows = []
    for i in range(0, count, u["step"]):
        part = read(f'network-{i // u["step"]:02d}')
        assert len(part) == min(u["step"], count-i)
        rows.extend(part)
    mutual = 0
    for i, row in enumerate(rows):
        assert len(row) == len({r[0] for r in row}) == 10
        assert sorted(r[2] for r in row) == [r[2] for r in row]
        for k, (n, back, distance, *x) in enumerate(row, 1):
            assert 0 <= n < count and n != i and 1 <= back < count
            assert len(x) == len(weights)
            inner = sum(v*w for v, w in zip(x, weights)) / 1e6
            assert abs(math.sqrt(max(0, 2-2*inner)) - distance/1e7) < 1e-6
            reverse = next((j for j, v in enumerate(rows[n], 1) if v[0] == i), None)
            if back <= 10:
                assert reverse == back and rows[n][back-1][1] == k
                mutual += 1
            else:
                assert reverse is None
    pairs = read("history")
    assert len(pairs) == 6 and all(len(p["rows"]) == 22 for p in pairs)
    assert all(t["day"] < t["end"] for p in pairs for t in p["rows"])
    library = read("indices")
    items = library["items"]
    assert len(items) == 20 and sum(bool(x.get("nav")) for x in items) == 13
    assert all(len(x["nav"]) == len(library["dates"]) for x in items if x.get("nav"))
    scenarios = read("allocation")
    assert len(scenarios) == len({(x["index"], x["basis"]) for x in scenarios}) == 8
    for s in scenarios:
        assert set(s["paths"]) == {"plain", "signal", "allocation", "both"}
        assert all(len(y) == len(s["dates"]) for y in s["nav"].values())
    assert len(list((root/"results").glob("*.csv"))) == 11
    print(f"OK · {count} 家公司，{count*10} 条有向关系，其中 {mutual//2} 对互为前十。")
    print("6 组逐月对照、20 条指数、8 种调仓设置及 11 张结果表已核验。")


if __name__ == "__main__":
    verify()
