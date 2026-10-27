import ast
import uuid

import numpy as np
import pandas as pd

from .factors import FACTOR_NAMES, eligible_scores
from .literature import literature_scores
from .technical import OnlineFeatures


LIBRARY_NAMES = {
    **FACTOR_NAMES,
    "rsi14_low": "RSI14低位", "rsi2_low": "RSI2低位",
    "bollinger_low": "布林带低位", "breakout20": "20日通道突破强度",
    "high252": "接近52周高点", "high252_lowvol": "52周高点与低波动",
    "intraday_reversal": "日内反转", "overnight_reversal": "隔夜反转",
    "amihud_low": "低非流动性", "amihud_high": "高非流动性",
    "alpha33": "Alpha33", "alpha101": "Alpha101原始价格口径",
    "alpha101_reverse": "Alpha101反向改编", "range_reversal": "波幅标准化反转",
    "amount_expansion": "成交额扩张", "price_amount_divergence": "价额背离",
}


def validate_factor_source(source):
    tree = ast.parse(source)
    if not any(isinstance(node, ast.FunctionDef) and node.name == "compute" for node in tree.body):
        raise ValueError("因子源码必须定义compute(context, **parameters)函数")
    compile(tree, "factor.py", "exec")


class FactorProvider:
    def __init__(self, factors, liquid_pool, minimum_amount, custom=None):
        self.factors = tuple(factors)
        self.liquid_pool = liquid_pool
        self.minimum_amount = minimum_amount
        self.features = OnlineFeatures()
        self.custom = {}
        for identifier, record in (custom or {}).items():
            validate_factor_source(record["source"])
            namespace = {"__name__": "factor_" + uuid.uuid4().hex}
            exec(compile(record["source"], identifier, "exec"), namespace)
            self.custom[identifier] = (namespace["compute"], record.get("parameters", {}))
        unknown = set(factors) - set(LIBRARY_NAMES) - set(self.custom)
        if unknown:
            raise ValueError("找不到因子：" + ", ".join(sorted(unknown)))

    def __call__(self, context):
        basic = eligible_scores(context, self.liquid_pool, self.minimum_amount)
        symbols = list(basic.index)
        result = basic.copy()
        if not symbols:
            return result.reindex(columns=self.factors)
        technical = {"rsi14_low", "rsi2_low", "bollinger_low", "breakout20"}
        if technical.intersection(self.factors):
            features = self.features.at(context).reindex(symbols)
            result["rsi14_low"] = -features.rsi14
            result["rsi2_low"] = -features.rsi2
            result["bollinger_low"] = -features.bollinger
            result["breakout20"] = features.close / features.channel20 - 1
        if (set(self.factors) - set(FACTOR_NAMES) - technical - set(self.custom)):
            close = context.history("close", 253, symbols, adjusted=True)
            opening = context.history("open", 253, symbols, adjusted=True)
            high = context.history("high", 253, symbols, adjusted=True)
            low = context.history("low", 253, symbols, adjusted=True)
            amount = context.history("amt", 253, symbols)
            literature = literature_scores(close, opening, high, low, amount)
            literature["high252_lowvol"] = 0.5 * literature.high252.rank(pct=True) + 0.5 * (-literature.volatility).rank(pct=True)
            raw = {field: context.history(field, 1, symbols).iloc[-1] for field in ("open", "high", "low", "close")}
            literature["alpha101"] = (raw["close"] - raw["open"]) / (raw["high"] - raw["low"] + 0.001)
            literature["alpha101_reverse"] = -((close.iloc[-1] - opening.iloc[-1]) / (high.iloc[-1] - low.iloc[-1] + 0.001))
            for factor in self.factors:
                if factor in literature:
                    result[factor] = literature[factor]
        for factor in self.factors:
            if factor in self.custom:
                function, parameters = self.custom[factor]
                values = function(context, **parameters)
                if not isinstance(values, pd.Series) or values.index.has_duplicates:
                    raise ValueError("自定义因子须返回股票代码唯一的Series")
                result[factor] = values.reindex(symbols)
        return result.reindex(columns=self.factors).astype(float).replace([np.inf, -np.inf], np.nan)


FACTOR_TEMPLATE = '''def compute(context, lookback=20):
    prices = context.history("close", lookback + 1, adjusted=True)
    if len(prices) < lookback + 1:
        return prices.iloc[-1] * float("nan")
    return -(prices.iloc[-1] / prices.iloc[0] - 1)
'''
