"""Business reference comparisons and fixed-membership review. No data access."""
from math import isfinite, prod, sqrt
from statistics import mean


def defined(x):
    return x is not None and isfinite(x)


def correlation(x, y):
    """Pearson correlation for aligned, complete pairs."""
    if len(x) != len(y) or len(x) < 2:
        return None
    u, v = mean(x), mean(y)
    norm = sqrt(sum((t-u)**2 for t in x) * sum((t-v)**2 for t in y))
    return sum((a-u)*(b-v) for a,b in zip(x,y))/norm if norm else None


def link_gap(company, group_a, group_b, minimum=50):
    """Supply matching adjusted series, or raw series for a sensitivity check."""
    if len(company) != len(group_a) or len(company) != len(group_b):
        raise ValueError("unaligned dates")
    aligned = [r for r in zip(company, group_a, group_b) if all(map(defined, r))]
    if not aligned or len(aligned) < minimum:
        return None
    x, a, b = zip(*aligned)
    left, right = correlation(x, a), correlation(x, b)
    return right-left if defined(left) and defined(right) else None


def classify(values, threshold=0.10):
    """None is missing. Two periods allow detection, three allow confirmation."""
    if len(values) not in (2, 3) or threshold <= 0:
        raise ValueError("expected two or three windows and a positive threshold")
    a, b = values[:2]
    if not (defined(a) and defined(b)):
        return "样本不足"
    if a*b >= 0 or min(abs(a), abs(b)) < threshold:
        return "未见切换"
    if len(values) == 2:
        return "待复核"
    c = values[2]
    if not defined(c):
        return "缺少复核"
    return "切换延续" if b*c > 0 and abs(c) >= threshold else "未延续"


def calibrate(history, as_of):
    """Fit intercept and slope using only realized labels known at as_of.
    Each input is (label_available_day, gap_a, gap_b, subsequent_gap).
    Dates use ISO 8601. The caller is responsible for point-in-time groups.
    """
    rows = [((a+b)/2,c) for day,a,b,c in history
            if day <= as_of and all(map(defined,(a,b,c)))]
    if len(rows) < 2:
        raise ValueError("too few completed labels")
    x,y = zip(*rows)
    u,v = mean(x),mean(y)
    xx = sum((t-u)**2 for t in x)
    if xx == 0:
        raise ValueError("no dispersion")
    slope = sum((a-u)*(b-v) for a,b in rows)/xx
    return v-slope*u,slope


def forecast(a,b,coef):
    return coef[0]+coef[1]*(a+b)/2 if defined(a) and defined(b) else None


def compound(values):
    if not values or not all(map(defined,values)):
        return None
    return prod(1+x for x in values)-1


def basket_return(members):
    """Rows are members selected before the interval. Columns are daily returns."""
    if not members:
        return None
    if len({len(row) for row in members}) != 1:
        raise ValueError("unaligned dates")
    daily = []
    for day in zip(*members):
        valid = [x for x in day if defined(x)]
        if len(valid)*5 < 4*len(members):
            return None
        daily.append(mean(valid))
    return compound(daily)


def leave_one_out(company, members):
    total = compound(company)
    if not defined(total) or len(members)<2:
        return None
    if any(len(row)!=len(company) for row in members):
        raise ValueError("unaligned dates")
    trials = [basket_return(members[:k] + members[k+1:]) for k in range(len(members))]
    gaps = [total-t for t in trials if defined(t)]
    return (min(gaps),max(gaps)) if gaps else None
