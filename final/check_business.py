"""Cross-check derived business panels without any underlying documents or quotes."""
from collections import Counter
import json
from pathlib import Path

base = Path(__file__).resolve().parent / "preview" / "data"

def read(k):
    return json.loads((base / (k+".json")).read_text(encoding="utf-8"))

def verify():
    stocks = read("universe")["stocks"]
    archive = {s: r for i in range(read("confirmed")["parts"]) for s, r in read("confirmed-"+str(i)).items()}
    m = read("business-meta")
    groups = read("business-groups")
    labels = m["labels"]
    n = len(stocks)
    data = [r for j in range(0, n, m["step"]) for r in read("business-"+str(j//m["step"]))]
    assert len(data) == len(m["index"]) == n == 5212
    assert len(labels) == len(set(labels))
    assert all(group == sorted(set(group)) and len(group) >= 6 and 0 <= min(group) <= max(group)<n for group in groups)
    flags = [read("valuation-"+t) for t in ("final","early")]
    count = Counter()
    for i, (symbol, _) in enumerate(stocks):
        code = symbol[:6]
        sector, display, mode, final, initial, status, dual = m["index"][i]
        assert 0 <= sector < len(labels) and labels[sector] != "待分类"
        for book, bits in zip(flags, (final, initial)):
            assert bool(bits&1) == (code in book["years"]["2025"]["cases"])
            assert bool(bits&2) == (code in book["years"]["2026"]["cases"])
            assert bool(bits&4) == (code in book["operating"])
        current, early, comparison = data[i]
        assert sector == current[0] and status == current[3]
        assert display == ([k for j,(k,b,_) in enumerate(current[2]) if not j or b>=500][:2] if not status else [])
        count["tagged"] += int(not status)
        count["lines"] += bool(current[2])
        count["prior"] += any(v is not None for _,_,v in current[2])
        count["reports"] += bool(final)
        for g, period, lines, reason in [current,early or current]:
            assert reason in (0,1,2,3) and 0 <= g < len(labels)
            assert not lines or 202309 <= period <= 202609
            assert reason != 0 or lines
            assert len(lines) == len({a for a,b,c in lines})
            assert sum(b for _,b,_ in lines)<=10003
            assert all(0<=k<len(labels) and 50<=b<=10000 and (v is None or 0<=v<=10000) for k,b,v in lines)
            assert lines == sorted(lines, key=lambda r:-r[1])
        kind, keys, refs, days, vals, alt, *period = comparison
        assert len(keys) == len(refs) == len(vals) <= 2
        assert kind in range(5) and len(keys)==len(set(keys))
        assert all(0<=k<len(labels) for k in keys)
        if kind in (0,4):
            assert not mode and not keys and not days and not alt and not dual
        else:
            assert len(days)==len(alt)==3 and all(0<=t<=60 for t in days)
            assert (kind==1 and len(keys)==1 and period==[0]) or (kind>1 and 202403<=period[0]<=202603)
            sets = [set(groups[k]) for k in refs]
            if kind!=1:
                assert all(i not in g for g in sets)
            assert all(len(g-{i})>=6 for g in sets)
            if len(sets)==2:
                assert not sets[0]&sets[1]
            if kind==3:
                assert len(sets)==2 and len(sets[0])==len(sets[1])
            for j, series in enumerate(vals):
                assert len(series)==3
                for k,v in enumerate(series):
                    assert len(alt[k])==len(keys)
                    for r in (v,alt[k][j]):
                        assert r is None or (days[k]>=50 and -10000<=r<=10000)
            assert mode == (kind if any(v is not None for v in vals[0]) else 0)
            assert dual == int(len(keys)==2 and mode!=0)
        count["dual"] += dual
        count[mode] += 1
        if code in archive:
            count["archive"] += 1
            if (archive[code].get("fact") or {}).get("top"):
                count["missed"] += 1
                count["renamed"] += int(not status)
        if code in ("000019","000001","600036","002403","600519"):
            primary={"000019":"粮油贸易与加工","000001":"批发金融","600036":"零售金融","002403":"炊具","600519":"白酒"}
            assert labels[display[0]]==primary[code]
        if code=="000019":
            assert [b for _,b,_ in current[2]][:2]==[7342,1775]
            assert [labels[k] for k in keys]==["粮油贸易与加工","仓储与物流服务"]
            assert all(x>y for x,y in zip(*vals))
        if code=="000001":
            assert [b for _,b,_ in current[2]][:2]==[4611,4471]
            assert kind==3 and abs(vals[0][-1]-vals[1][-1])<1000
    assert [count[k] for k in (0,1,2,3,"dual","tagged","lines","prior","reports","archive","missed","renamed")] == [134,3022,2018,38,619,3143,4115,3425,17,537,184,167]
    print("Checked all",n,"companies and",len(groups),"reference lists.",dict(count))
if __name__=="__main__":
    verify()
