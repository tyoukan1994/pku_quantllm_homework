"""Verify the annual-report peer sets, as-of flags and derived comparison panels."""
from collections import Counter
from check_business import read


def verify():
    stocks = read("universe")["stocks"]
    base = read("business-meta")
    data = [row for j in range(0, len(stocks), base["step"])
            for row in read("business-" + str(j // base["step"]))]
    meta = read("text-meta")
    labels, rows = meta["labels"], meta["index"]
    groups, curves = read("text-groups"), read("text-link")
    assert len(set(labels)) == len(labels) == len(groups)
    assert len(rows) == len(data) == len(curves) == len(base["index"]) == len(stocks) == 5212

    # Reconstruct membership only from the March snapshot and original eligibility.
    expected = [[] for _ in labels]
    for i, (_, anchor, early, final, _) in enumerate(rows):
        for k, year, supporters in (anchor, early, final):
            assert [k, year, supporters] == [-1, 0, 0] or (
                0 <= k < len(labels) and year in (2024, 2025) and supporters >= 0)
        if anchor[0] >= 0 and data[i][2][0] != 0:
            expected[anchor[0]].append(i)
    assert groups == expected

    reasons, added, coverage = Counter(), Counter(), Counter()
    used = set()
    for i, (reason, anchor, early, final, upgrade) in enumerate(rows):
        mode = base["index"][i][2]
        k, year, support = anchor
        assert reason in range(6) and (reason != 0) == (mode == 1)
        assert upgrade in (0, 1) and bool(upgrade) == (curves[i] is not None)
        peers = set(groups[k]) - {i} if k >= 0 else set()
        assert bool(upgrade) == (mode == 1 and len(peers) >= 6)
        if reason:
            reasons[reason] += 1
        if mode in (2, 3):
            coverage["original"] += 1
        elif not mode:
            coverage["unavailable"] += 1
        elif not upgrade:
            coverage["unclassified" if k < 0 else "few peers"] += 1
            coverage["later only"] += int(k < 0 and final[0] >= 0)
        if upgrade:
            assert i in groups[k] and i not in peers
            added[reason] += 1
            used.add(k)
            coverage["annual"] += 1
            coverage["corroborated at formation"] += int(support > 0)
            days, full, trimmed = curves[i]
            assert len(days) == len(full) == len(trimmed) == 3
            assert any(v is not None for v in full)
            coverage["three periods"] += int(None not in full)
            for n, a, b in zip(days, full, trimmed):
                assert 0 <= n <= 60
                for v in (a, b):
                    assert v is None or (n >= 50 and type(v) is int and -10000 <= v <= 10000)
        code = stocks[i][0][:6]
        sample = {"000002": ("房地产开发", 20), "000725": ("显示与面板", 17),
                  "002371": ("半导体设备", 8), "002403": ("炊具与厨房用品", 0)}
        if code in sample:
            assert k >= 0 and (labels[k], len(peers)) == sample[code]
        if stocks[i][1] == "杭可科技":
            assert k >= 0 and labels[k] == "锂电生产设备" and len(peers) == 5 and not upgrade
        if stocks[i][1] == "精测电子":
            assert k >= 0 and labels[k] == "显示检测设备" and not upgrade
        if code in ("000019", "000001"):
            assert not upgrade and base["index"][i][-1] == 1
    assert reasons == {1: 1639, 2: 638, 3: 583, 4: 156, 5: 6}
    assert added == {1: 313, 2: 106, 3: 112, 4: 20, 5: 2}
    assert len(used) == 77
    assert coverage == {"original": 2056, "unavailable": 134, "unclassified": 2360,
                        "few peers": 109, "later only": 204, "annual": 553,
                        "corroborated at formation": 29, "three periods": 551}
    print("Verified", len(rows), "profiles and", len(used), "annual peer categories.", dict(coverage))


if __name__ == "__main__":
    verify()
