"""Check all public month records, then replay the original 132 observations. Python 3.9+."""
from pathlib import Path
import json, math, struct
from functools import lru_cache
ROOT = Path(__file__).parent / "preview" / "data"
def read(label):
    return json.loads((ROOT/(label+'.json')).read_text(encoding='utf-8'))

stocks = [row[0] for row in read('universe')['stocks']]
meta = read('track-meta')
months = meta['months']
scales = (ROOT/'track-scale.bin').read_bytes()
assert len(stocks) == len(meta['ranges']) and len(months) == 22
assert len(scales) == 4*sum(m['dims'] for m in months)
assert all(m['day'] < m['end'] for m in months)

@lru_cache(2)
def shard(k):
    return (ROOT/f'track-{k:03d}.bin').read_bytes()

def decode(i, other=None, include_ranks=False):
    chunk, offset, size = meta['ranges'][i]
    buf = memoryview(shard(chunk))[offset:offset+size]
    p = start = 0
    def take(fmt):
        nonlocal p
        r = struct.unpack_from('<'+fmt,buf,p)
        p += struct.calcsize('<'+fmt)
        return r[0] if len(r) == 1 else r
    def correlation(dim):
        nonlocal p
        mode = take('B')
        assert mode in (0,1,2)
        if mode == 0:
            return None
        if mode == 1:
            if other is None:
                p += 2*dim
                return None
            return [a/32767 for a in take(f'{dim}h')]
        if other is not None:
            v = struct.unpack_from('<h',buf,p+other*2)[0]
        p += len(stocks)*2
        return None if other is None or v == -32768 else v/32767
    for m in months:
        x, top, exact = None, (), {}
        valid = take('B')
        assert valid in (0,1)
        dims = m['dims']
        if valid:
            top = take('10H')
            assert all((a<len(stocks) and a!=i) or a==65535 for a in top)
            if other is not None:
                scale = struct.unpack_from(f'<{dims}f',scales,start)
                x = []
                for k in range(0,dims,2):
                    v = take('H') + take('B')*65536
                    x.extend([((v&4095)-2048)*scale[k],((v>>12)-2048)*scale[k+1]])
            else:
                p += dims*3//2
            for _ in range(take('H')):
                j, value = take('Hf')
                assert i < j < len(stocks) and -1 <= value <= 1
                exact[j] = value
        start += dims*4
        current = correlation(m['current'])
        outcome = correlation(m['forward'])
        flags = {}
        for _ in range(take('H')):
            j, v = take('HB')
            assert i < j < len(stocks) and v <= 4
            flags[j] = v
        result = x,exact.get(other),current,outcome,top.index(other)+1 if other in top else None,flags.get(other)
        yield result+(top,) if include_ranks else result
    assert p == len(buf) == size

def combine(x,y):
    if x is None or y is None:
        return None
    if not isinstance(x,list):
        return x
    if not isinstance(y,list):
        return y
    return min(1,max(-1,sum(a*b for a,b in zip(x,y))))

def pair(i,j):
    assert i!=j
    left, right = list(decode(i,j)), list(decode(j,i))
    for a,b in zip(left,right):
        s = a[1] if a[1] is not None else b[1] if b[1] is not None else combine(a[0],b[0])
        yield (None if s is None else math.sqrt(max(0,2-2*s)),combine(a[2],b[2]),combine(a[3],b[3]),a[4],b[4],a[5] if i<j else b[5])

def check():
    next_offset = 0
    prior = 0
    for i,(file,offset,size) in enumerate(meta['ranges']):
        if file != prior:
            assert file==prior+1 and next_offset==len(shard(prior))
            prior = file
            next_offset = 0
        assert offset==next_offset
        next_offset += size
        assert len(list(decode(i)))==22
    assert next_offset == len(shard(prior))
    checks, errors = 0,[0.,0.]
    for sample in read('history'):
        i,j = stocks.index(sample['a']),stocks.index(sample['b'])
        values = list(pair(i,j))
        for t,(expected,v) in enumerate(zip(sample['rows'],values)):
            assert expected['day']==months[t]['day'] and expected['end']==months[t]['end']
            assert (expected['left'],expected['right']) == v[3:5]
            for k,(got,want) in enumerate([(v[0],expected['distance']),(v[2],expected['outcome'])]):
                assert (got is None)==(want is None)
                if got is not None:
                    errors[k] = max(errors[k],abs(got-want))
            if expected['delta'] is not None and expected['change'] is not None:
                d = v[0]-values[t-3][0]
                c = v[2]-values[t-3][2]
                def flag(delta,change):
                    return 0 if abs(delta)<.025 else 1+2*(delta>0)+(delta*change<0)
                assert (v[5] if v[5] is not None else flag(d,c))==flag(expected['delta'],expected['change'])
            checks+=1
    assert checks==132 and errors[0]<.0006 and errors[1]<.0001
    print(len(stocks),'stocks x',len(months),'months checked;',checks,'legacy comparisons. Max errors:',errors)

if __name__=='__main__':
    check()
