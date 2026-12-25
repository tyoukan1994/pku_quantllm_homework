"""洞见 7.0 公开计算核心。只接受内存中的数组，无外部服务依赖。"""
from __future__ import annotations

from dataclasses import dataclass
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from scipy.optimize import nnls

def rank(values):
    """Index-relative percentile, ties averaged. Missing values stay missing."""
    x=pd.Series(values,dtype='float64')
    x=x.where(np.isfinite(x))
    count=x.count()
    if count<2:
        return np.full(len(x),np.nan)
    return ((x.rank(method='average')-1)/(count-1)).to_numpy()

@dataclass(frozen=True)
class Part:
    """Rows include the shared coordinates only. The private norm is implicit."""
    x: np.ndarray
    n: np.ndarray
    q: np.ndarray
    valid: np.ndarray

def _unit(rows, valid, q):
    norm = np.linalg.norm(rows, axis=-1)
    q = np.where((norm > 1e-12) & np.isfinite(norm), q, 0.)
    normed = np.divide(rows, norm[..., None], out=np.zeros_like(rows), where=q[..., None] > 0)
    return Part(normed * np.sqrt(q[..., None]), valid.sum(axis=-1), q, valid)

def segment(ret, market, window):
    """Regression, centering and shrinkage use each stock's own observations.

    Time is the last axis. This works for individual stocks and paired block
    resamples alike. Missing dates are zero in a common centered coordinate
    system, never a different pair-wise normalization for every comparison.
    """
    y = np.asarray(ret, dtype=np.float64)[..., -window:]
    x = np.asarray(market, dtype=np.float64)[..., -window:]
    valid = np.isfinite(y) & np.isfinite(x)
    n = valid.sum(axis=-1)
    def center(raw):
        mean = np.where(valid, raw, 0.).sum(axis=-1) / np.maximum(1, n)
        return np.where(valid, raw - mean[..., None], 0.)
    x, y = center(x), center(y)
    xx = (x*x).sum(axis=-1)
    ok = (xx > 1e-14) & (3*n >= 2*window)
    beta = np.divide((x*y).sum(axis=-1), xx, where=ok, out=np.zeros_like(xx))
    q = np.where(ok, n/window * n/(n + 20.), 0.)
    return _unit(y - beta[..., None]*x, valid, q)

def neighbors(affinity, ok=None, k=10, *, positive=False):
    """Rank *before* labels are known, breaking ties by the supplied code order."""
    n = len(affinity)
    if affinity.shape != (n,n):
        raise ValueError('近邻矩阵须为方阵')
    a = np.array(affinity, float, copy=True)
    if ok is not None:
        a[~ok] = np.nan
        a[:, ~ok] = np.nan
    if positive:
        a[a <= 0] = np.nan
    np.fill_diagonal(a, np.nan)
    ids = np.argsort(-np.round(a, 11), axis=1, kind='stable')[:, :k]
    values = np.take_along_axis(a, ids, axis=1)
    valid = np.isfinite(values)
    pad = ((0,0),(0, max(0,k-n)))
    return (np.pad(np.where(valid,ids,-1),pad,constant_values=-1).astype(np.int32),
            np.pad(np.where(valid,values,0.),pad))

GROUPS = {
    '价格轨迹': (
        ('r20','去市场 20 日'),('r60','去市场 60 日'),('r120','去市场 120 日'),('r240','去市场 240 日'),
        ('intra','日内收益'),('gap','隔夜收益'),('range','日内振幅'),('position','收盘位置'),
        ('ex_industry','去行业收益'),('draw','回撤轨迹'),('amount','成交额变化')),
    '风险与交易': (
        ('beta','市场敏感度'),('vol','收益波动'),('cash','日均成交额'),('down','下行波动'),
        ('idiosyncratic','特质风险占比'),('impact','单位金额价格变动')),
    '行业': (('industry','所属行业'),),
    '估值与规模': (
        ('ep','盈利收益率'),('bp','账面市值比'),('sp','营收市值比'),('cfp','现金流市值比'),
        ('margin','净利率代理'),('roe','净资产回报代理'),('cap','流通规模代理'),('turn','换手率')),
    '经营与财报': (
        ('segment','主营构成'),('focus','业务集中度'),('growth','营收增速'),('earnings','归母利润增速'),
        ('revenue','营业收入规模'),('ocf','经营现金回报')),
    '资讯与研报': (
        ('events','快讯事件结构'),('time','关注时间分布'),('exposure','快讯热度'),('title','标题主题'),
        ('brokers','覆盖机构'),('report','研报主题'),('news','新闻同句'),('disclosure','合作公告'),
        ('coverage','共同关注')),
}

BLOCKS = tuple((k,name,group) for group,items in GROUPS.items() for k,name in items)

KEYS = tuple(k for k,_,_ in BLOCKS)

@dataclass(frozen=True)
class Block:
    x: np.ndarray | None
    q: np.ndarray
    gram: csr_matrix | None = None

    def dot(self, i, j):
        if self.x is not None:
            return self.x[i]@self.x[j].T
        return self.gram[i][:,j].toarray()

    def paired(self, i, j):
        if self.x is not None:
            return np.einsum('ij,ij->i',self.x[i],self.x[j])
        if not len(i):
            return np.empty(0)
        return np.asarray(self.gram[i,j]).ravel()

@dataclass(frozen=True)
class Geometry:
    day: str
    codes: tuple
    sector: np.ndarray
    blocks: tuple

    def gram(self,weights,left=None,right=None):
        lo = np.arange(len(self.codes)) if left is None else np.atleast_1d(left)
        hi = np.arange(len(self.codes)) if right is None else np.atleast_1d(right)
        inner = np.zeros((len(lo),len(hi)))
        for p,w in zip(self.blocks,normal(weights),strict=True):
            if w>0:
                inner += w*p.dot(lo,hi)
        inner[lo[:,None]==hi[None,:]] = 1.
        return np.clip(inner,-1,1)

    def distance(self,weights,left,right):
        return np.sqrt(np.maximum(0,2-2*self.gram(weights,left,right)))

    def features(self,i,j):
        if np.any(i==j):
            raise ValueError('训练样本不能包含自身')
        return np.column_stack([p.paired(i,j) for p in self.blocks])

def normal(w):
    w = np.asarray(w,dtype=float)
    if w.shape!=(len(KEYS),) or not np.isfinite(w).all() or w.min()<0 or w.sum()<=0:
        raise ValueError('距离权重无效')
    return w/w.sum()

def planar(r):
    a = np.pi*np.asarray(r,float)
    ok = np.isfinite(a)
    x = np.where(ok[:,None],np.column_stack((np.cos(a),np.sin(a))),0.)
    return Block(x,ok.astype(float))

def accounting(values,period,ids):
    # Different fiscal periods occupy separate planes. No FY/H1 mixing.
    periods = np.unique(period[period>=0])
    x = np.zeros((len(period),2*len(periods)))
    for j,p in enumerate(periods):
        loc = period==p
        x[loc,2*j:2*j+2] = planar(rank(values[loc])).x
    return Block(x[ids],np.square(x[ids]).sum(axis=1).clip(0,1))

def composition(x):
    x = np.asarray(x,float)
    n = np.linalg.norm(x,axis=1)
    ok = np.isfinite(n)&(n>1e-12)
    return Block(np.divide(x,n[:,None],where=ok[:,None],out=np.zeros_like(x)),ok.astype(float))

def history(y):
    y = np.asarray(y,float)
    ok = np.isfinite(y)
    n = ok.sum(axis=1)
    w = y.shape[-1]
    z = np.where(ok,y-(np.where(ok,y,0.).sum(axis=1)/np.maximum(1,n))[:,None],0.)
    part = _unit(z,ok,np.where(3*n>=2*w,n/w*n/(n+20.),0.))
    return Block(part.x,part.q)

def links(frame,n,ids):
    """Normalize using all known edges on this date, never a chosen basket."""
    if frame is None or frame.empty:
        return Block(None,np.zeros(len(ids)),csr_matrix((len(ids),len(ids))))
    a,b = frame.a.to_numpy(int),frame.b.to_numpy(int)
    w = frame.strength.to_numpy(float)
    if not np.isfinite(w).all() or (w<0).any() or (a==b).any():
        raise ValueError('关系证据中出现非法边')
    degree = np.bincount(a,w,n)+np.bincount(b,w,n)
    den = np.maximum(degree,1.)
    partial = csr_matrix((w/np.sqrt(den[a]*den[b]),(a,b)),shape=(n,n))
    sim = (partial+partial.T)[ids][:,ids].tocsr()
    return Block(None,(degree/den)[ids],sim)

def moments(x,y,loc,count):
    """Within-query centering. Each retained query contributes unit mass."""
    valid = np.isfinite(y)
    sizes = np.bincount(loc[valid],minlength=count)
    keep = valid & (sizes[loc]>=8)
    idx = loc[keep]
    values = np.column_stack((x[keep],y[keep]))
    centers = np.zeros((count,values.shape[1]))
    np.add.at(centers,idx,values)
    centers /= np.maximum(1,sizes)[:,None]
    scaled = (values-centers[idx])/np.sqrt(sizes[idx,None])
    return scaled.T@scaled,int((sizes>=8).sum()),int(keep.sum())

def solve(gram,penalty):
    matrix = gram[:-1,:-1]+np.eye(len(gram)-1)*penalty
    L = np.linalg.cholesky(matrix)
    v = np.linalg.solve(L,gram[:-1,-1])
    coefs,_ = nnls(L.T,v)
    return coefs

@dataclass(frozen=True)
class Edges:
    ids: np.ndarray
    affinity: np.ndarray

@dataclass(frozen=True)
class Neighborhood:
    ids: np.ndarray
    mutual: np.ndarray
    weight: np.ndarray
    affinity: np.ndarray

    def average(self,relative):
        return np.sum(relative[np.maximum(0,self.ids)]*self.weight,axis=1)

def relabel(edges,day,sectors):
    """Rename vertices within the same industry, preserving topology and degrees."""
    order = np.arange(len(sectors))
    _,groups = np.unique(sectors,return_inverse=True)
    rng = np.random.default_rng(int(day.replace('-','')) + 20261219)
    for g in np.unique(groups):
        ids = np.flatnonzero(groups==g)
        order[ids] = rng.permutation(ids)
    back = np.argsort(order)
    j = edges.ids[order]
    return Edges(np.where(j>=0,back[np.maximum(0,j)],-1),edges.affinity[order])

def graph(edges):
    n = len(edges.ids)
    ok = edges.ids>=0
    back = edges.ids[np.maximum(0,edges.ids)]
    mutual = ok & (back==np.arange(n)[:,None,None]).any(axis=2)
    raw = np.where(ok, np.maximum(edges.affinity,0.)*np.where(mutual,1.,.5), 0.)
    # Do not inflate a handful of extremely weak links into a full signal.
    return Neighborhood(edges.ids,mutual,raw/np.maximum(1.,raw.sum(axis=1,keepdims=True)),edges.affinity)

def _project(base, magnitude, proposal, groups, limit):
    """Weighted least squares onto capped simplices, one per sleeve.

    The KKT multiplier is a common shift within each group. Solve them
    simultaneously and leave singletons exactly as they were.
    """
    target = np.bincount(groups,weights=base*magnitude)
    sizes = np.bincount(groups)
    lo,hi = np.full(len(target),-3.),np.full(len(target),3.)
    for _ in range(45):
        mid = (lo+hi)/2.
        x = np.clip(proposal+mid[groups],0.,limit)
        diff = np.bincount(groups,weights=base*x)-target
        lo,hi = np.where(diff<0,mid,lo),np.where(diff>=0,mid,hi)
    out = np.clip(proposal+((lo+hi)/2.)[groups],0.,limit)
    return np.where((sizes[groups]<=1)|(abs(out-magnitude)<1e-12),magnitude,out)

def shift(base,raw,network,groups,limit,power):
    """Redistribute only within the same sector and original active direction.

    No shorting, no new risk budget, no mechanical attenuation of all bets.
    A stock with no positive relationship cannot become a dumping ground.
    """
    if not 0<=power<=1 or not 0<=limit<=1:
        raise ValueError('权重调整幅度越界')
    rel = raw/base-1.
    u = network.average(rel)
    keep = (np.abs(rel)>1e-12) & (network.weight.sum(axis=1)>0)
    if not np.any(keep) or not power or not limit:
        return raw.copy(),u
    # Work with positive magnitudes on both sides of each sector.
    side = np.sign(rel[keep])
    _,ids = np.unique(groups[keep]*2+(side>0).astype(int),return_inverse=True)
    mag = np.abs(rel[keep])
    new = _project(base[keep],mag,mag-power*side*u[keep],ids.ravel(),limit)
    out = raw.copy()
    out[keep] = base[keep]*(1+new*side)
    if (np.max(np.abs(np.bincount(groups,weights=out-raw)))>1e-10 or
            np.max(np.abs(np.bincount(groups,weights=abs(out-base)-abs(raw-base))))>1e-10 or
            np.min(out)<-1e-13 or np.max(abs(out/base-1.))>limit+1e-10 or
            np.min((raw-base)*(out-base))<-1e-13):
        raise ArithmeticError('关系调权没有保持分组预算')
    return out,u

def diagnose(base,raw,adjusted,network):
    before,after = raw/base-1.,adjusted/base-1.
    def pressure(w,r):
        u = network.average(r)
        return float(np.maximum((w-base)*u,0.).sum())
    return dict(before=pressure(raw,before),after=pressure(adjusted,after),
                activeBefore=float(np.abs(raw-base).sum()/2),
                activeAfter=float(np.abs(adjusted-base).sum()/2),
                moved=float(np.abs(adjusted-raw).sum()/2),changed=int((np.abs(raw-adjusted)>1e-10).sum()),
                supported=int((network.weight.sum(axis=1)>0).sum()))

