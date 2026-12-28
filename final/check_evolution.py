"""Offline consistency check for the two relationship timelines. No third-party packages."""
from collections import Counter
from statistics import median
import math
from check_tracks import read, stocks, months, decode, pair

def verify():
    meta = read('evo-meta')
    dates, step = meta['dates'], meta['step']
    assert dates[:22] == [r['day'] for r in months]
    assert dates == sorted(set(dates)) and len(dates)==52
    u = read('universe')
    n = len(stocks)
    assert len(meta['summary'])==n and dates[-1]==u['day']
    present = [0]*52
    changes = [[] for _ in dates]
    coverage = Counter()
    samples = 0
    min_days = 30
    for i in range(n):
        if i%step == 0:
            pack = read(f'evo-{i//step:02d}')
            assert len(pack)==min(step,n-i)
        if i%u['step']==0:
            now = read("network-%02d"%(i//u['step']))
        records = pack[i%step]
        assert len(records)==52
        old = None
        for t,r in enumerate(records):
            if t in (0,22):
                old = None
            if r is None:
                old = None
                continue
            present[t]+=1
            assert len(r)==(50 if old else 30)
            top = r[:10]
            assert len(set(top))==10 and i not in top and min(top)>=0 and max(top)<meta['peers']
            scores = r[10:20]
            assert scores==sorted(scores,reverse=True) and all(-10000<=v<=10000 for v in scores)
            for style,count in zip(r[20:25],r[25:30]):
                assert 0<=count<=10 and (style==-1 if count<6 else 0<=style<=1000)
            if old:
                changes[t].append(len(set(top)-set(old[:10])))
                if None not in r[40:50]:
                    assert sum(r[10:20])>=sum(r[40:50])
                if None not in r[30:40]:
                    assert sum(old[10:20])>=sum(r[30:40])
                for j,b in enumerate(top):
                    if b in old[:10]:
                        k = old[:10].index(b)
                        assert r[30+j]==old[10+k] and r[40+k]==r[10+j]
                assert all(v is None or -10000<=v<=10000 for v in r[30:])
            old = r
        # The two views use the same historical ranks. 65535 means outside the current pool.
        archived = list(decode(i,include_ranks=True))
        for t,prior in enumerate(archived):
            r = records[t]
            assert bool(r)==bool(prior[-1])
            if r:
                assert tuple(k if k<n else 65535 for k in r[:10])==prior[-1]
        current = now[i%u['step']]
        assert records[-1][:10]==[x[0] for x in current]
        assert all(abs((1-(x[2]/1e7)**2/2)-records[-1][10+j]/1e4)<.000051 for j,x in enumerate(current))
        a,b = (sum(r is not None for r in line) for line in (records[:22],records[22:]))
        min_days = min(b,min_days)
        coverage[a]+=1
        delta = len(set(records[-1][:10])-set(records[-2][:10])) if records[-2] else None
        assert [a,b,records[-1][0],sum(records[-1][10:20]),delta]==meta['summary'][i]
        # Independent replay from the compressed pair matrices at a fixed sampling interval.
        if i%97==0 and a:
            j = next((r[0] for r in records[:22] if r and r[0]<n),None)
            if j is not None:
                for k,(r,v) in enumerate(zip(records[:22],pair(i,j))):
                    if r and j in r[:10]:
                        assert abs(r[10+r[:10].index(j)]/1e4 - (1-v[0]**2/2))<.00065
                        samples+=1
    assert meta['valid']==present and min_days>=2
    assert meta['compared']==list(map(len,changes))
    assert meta['median']==[median(c) if c else None for c in changes]
    print(f'双周期近邻轨迹核验通过。共 {n} 家，完整 22 个月 {coverage[22]} 家，月度记录不足两期 {coverage[0]+coverage[1]} 家。')
    print(f'短期最少 {min_days} 个有效交易日，已抽查 {samples} 个历史相似度。')
if __name__=='__main__':
    verify()
