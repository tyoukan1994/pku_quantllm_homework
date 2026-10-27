import numpy as np
import pandas as pd


class ExposureBook:
    def __init__(self, frame):
        required = {"date", "available_date", "symbol"}
        if not required.issubset(frame):
            raise ValueError("历史暴露须包含date,available_date,symbol；不能用当前行业或市值回填历史")
        frame = frame.copy()
        for column in ("date", "available_date"):
            frame[column] = pd.to_datetime(frame[column])
            if frame[column].isna().any() or frame[column].dt.tz is not None:
                raise ValueError("暴露日期须有效且无时区")
        if (frame.available_date < frame.date).any() or frame.symbol.isna().any():
            raise ValueError("可用日期不能早于生效日期，股票代码不能缺失")
        if frame.duplicated(["date", "available_date", "symbol"]).any():
            raise ValueError("历史暴露记录重复")
        if "market_cap" in frame:
            frame["market_cap"] = pd.to_numeric(frame.market_cap, errors="raise")
            valid = frame.market_cap.dropna()
            if ((valid <= 0) | ~np.isfinite(valid)).any():
                raise ValueError("市值须为正数或缺失")
        self.frame = frame.sort_values(["date", "available_date"], kind="stable")

    def at(self, date, symbols):
        known = self.frame[(self.frame.date <= date) & (self.frame.available_date <= date)]
        return known.drop_duplicates("symbol", keep="last").set_index("symbol").reindex(symbols)


def neutral_metrics(sample, exposure, mode):
    controls = pd.DataFrame(index=sample.index)
    if mode in {"industry", "both"}:
        if "industry" not in exposure:
            raise ValueError("行业中性化需要历史industry字段")
        controls["industry"] = exposure.industry.replace("", np.nan)
    if mode in {"size", "both"}:
        if "market_cap" not in exposure:
            raise ValueError("规模中性化需要历史market_cap字段")
        controls["log_cap"] = np.log(exposure.market_cap)
    usable = controls.notna().all(axis=1)
    sample = sample.loc[usable]
    controls = controls.loc[usable]
    design = pd.DataFrame({"intercept": np.ones(len(sample))}, index=sample.index)
    if "industry" in controls:
        design = pd.concat([design, pd.get_dummies(controls.industry, drop_first=True, dtype=float)], axis=1)
    if "log_cap" in controls:
        deviation = controls.log_cap.std(ddof=0)
        if deviation > 1e-12:
            design["log_cap"] = (controls.log_cap - controls.log_cap.mean()) / deviation
    matrix = design.to_numpy(dtype=float)
    if len(sample) < 5 or len(sample) - np.linalg.matrix_rank(matrix) < 3:
        return None
    ranks = sample.rank(method="average").to_numpy()
    ranked_residuals = ranks - matrix @ np.linalg.lstsq(matrix, ranks, rcond=None)[0]
    original = sample.to_numpy(dtype=float)
    residuals = original - matrix @ np.linalg.lstsq(matrix, original, rcond=None)[0]
    result = pd.DataFrame(residuals, columns=sample.columns, index=sample.index)
    rank_result = pd.DataFrame(ranked_residuals, columns=sample.columns, index=sample.index)
    valid_variation = rank_result.std(ddof=0).min() > 1e-10
    return {"sample": result, "rank_score": rank_result.score,
            "rank_ic": rank_result.score.corr(rank_result["return"]) if valid_variation else np.nan,
            "matched_rank_ic": sample.score.rank().corr(sample["return"].rank())}
