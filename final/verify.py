"""Check the public snapshot offline with the Python standard library."""
import csv
import json
from methods.studies import (basket_return, calibrate, classify, forecast,
                             leave_one_out, link_gap)
import math
from pathlib import Path

root = Path(__file__).resolve().parent
data = root / "preview" / "data"


def read(stem):
    return json.loads((data / (stem + ".json")).read_text(encoding="utf-8"))


def verify_studies(u):
    assert classify([.1, -.1, -.1]) == "切换延续"
    assert classify([.1, -.1, None]) == "缺少复核"
    assert classify([.1, -.0999, -.1]) == "未见切换"
    assert classify([.1,-.1]) == "待复核"
    assert link_gap(list(range(60)),list(range(60)),list(range(59,-1,-1))) == -2
    assert link_gap([1]*60,[2]*60,[3]*60) is None
    assert basket_return([[.1]]*4+[[None]]) is not None
    assert basket_return([[.1]]*3+[[None]]) is None
    assert leave_one_out([0],[[.1],[-.2]])[0] < 0
    assert calibrate([("2021",0,0,0),("2022",1,1,1),("2023",1,1,-1)],"2022") == (0,1)
    snapshots = {}
    for tag, periods, count in (("initial",2,537),("confirmed",3,534)):
        meta = read(tag)
        rows = {k:v for j in range(meta["parts"]) for k,v in read(f"{tag}-{j}").items()}
        assert len(rows)==538
        snapshots[tag] = rows
        valid, candidates, held, tracked = 0,0,0,0
        for code, r in rows.items():
            assert r["sym"][:6] == code and len(r["stats"]) == periods
            assert all(t[1] <= meta["days"][periods] for t in r["file"])
            if tag == "initial":
                assert not {"events","fact","prev","perm","extra"}.intersection(r)
            else:
                first = snapshots["initial"][code]
                assert r["keys"] == first["keys"] and first["stats"] == r["stats"][:2]
            g = [x.get("g") for x in r["stats"]]
            assert all(t["n"]>=50 for t in r["stats"] if t.get("g") is not None)
            if None in g:
                continue
            valid += 1
            candidates += classify(g[:2])=="待复核"
            held += classify(g)=="切换延续"
            assert abs(forecast(*g[-2:],meta["coef"])-r["pred"])<1e-6
            tracked += bool(r.get("fact",{}).get("usable") and abs(r["pred"])>meta["err"])
        assert (valid,candidates,held,tracked)==((count,69,0,0) if periods==2 else (count,68,20,17))
    p = next(t for t in meta["perms"] if t["b"]==10)
    assert (p["m"],p["obs"],p["bh"])==(4999,20,0) and round(p["countP"],4)==.3416
    assert classify([s["drop"] for s in rows["002403"]["stats"]])=="未延续"
    files = root/"results"/"studies"
    def records(stem):
        with (files/(stem+".csv")).open(encoding="utf-8-sig") as f:
            return list(csv.DictReader(f))
    assert all(x["end"]<=x["signal"] for x in records("逐期估计系数"))
    trials = records("次期联动误差")
    assert len(trials)==15 and sum(int(x["家数"]) for x in trials)==6953
    improvement = 1-sum(float(x["水平"]) for x in trials)/sum(float(x["发现期"]) for x in trials)
    assert round(improvement*100,1)==31.6
    d = read("review")
    n = len(u["stocks"])
    all_rows = [r for start in range(0,n,d["step"]) for r in read("review-"+str(start//d["step"]))]
    assert len(all_rows)==n and d["days"][-1]==meta["days"][-1]
    for i,(spans,fit,near) in enumerate(all_rows):
        assert len(spans)==3 and all(len(x)==7 for x in spans)
        assert 0<=fit[1]<=fit[0]<=22
        assert i not in near and len(set(near))==len(near)
        assert all(0<=j<n+len(d["extra"]) for j in near)
        for row in spans:
            if row[-1] is not None:
                assert row[-2]<=row[-1]
    for code, gap in (("002403",-3.78),("000333",-4.09),("688088",-8.86)):
        i = next(i for i,x in enumerate(u["stocks"]) if x[0][:6]==code)
        x = all_rows[i][0][-1]
        assert round((x[0]-x[1])/10000,2)==gap
    print("初筛 69 家，复核可比 534 家，切换 68 家，延续 20 家。已检查 15 批预测与 5,212 家公司的区间复盘。")


def verify_valuation():
    for key, limit, full, revisions, moves, changed in (
        ("early", "2026-09", 5, 3, 14, 2), ("final", "2026-12", 6, 4, 20, 3)
    ):
        d = read("valuation-"+key)
        year = d["years"]["2026"]
        assert year["summary"] == dict(full=full, revisions=revisions, moves=moves, changed=changed, passed=0)
        for block in d["years"].values():
            rows = [p for sectors in block["cases"].values() for series in sectors.values() for p in series]
            assert sum(r["status"] == "同口径" for r in rows) == block["summary"]["moves"]
            for row in rows:
                assert row["month"] <= limit
                if "delta" in row:
                    assert abs(row["delta"]-row["own"]-row["other"]) < .0002
        power = year["cases"]["000338"]["电力设备"]
        assert len(power) == (2 if key == "early" else 3)
        assert power[0]["pct"] == power[1]["pct"] == 41.1927
        if key == "final":
            assert power[-1]["pct"] == 44.5968 and power[-1]["delta"] == 3.4041
            assert power[-1]["network"]["near"] == [0, 0, None]
            assert power[-1]["network"]["gap"] == [.0396, .5926, None]
        pairs = [r for rows in d["operating"].values() for r in rows]
        assert len(pairs) == 22 and sum(x["matched"] for x in pairs) == 13
        assert all(0 <= p["span"] <= 60 for p in pairs)
    print("已核对两期估值权重、贡献拆分、网络观察窗口和跨机构收入预测。")


def verify():
    verify_valuation()
    u = read("universe")
    verify_studies(u)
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
    # The original pairs remain only as a reference for regression checks.
    pairs = read("history")
    assert len(pairs) == 6 and all(len(p["rows"]) == 22 for p in pairs)
    assert all(t["day"] < t["end"] for p in pairs for t in p["rows"])
    history = read("track-meta")
    assert len(history["months"]) == 22 and len(history["ranges"]) == count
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
    print(f"双股复盘索引覆盖 {count} 家公司、22 个月，另已核对原版参考记录、20 条指数、8 种调仓设置和 11 张图谱与组合结果表。")


if __name__ == "__main__":
    verify()
