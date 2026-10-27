from dataclasses import replace
import math

import numpy as np
import pandas as pd

from .evaluation import _minimum, evaluate_observations


def block_indices(length, block, samples, generator):
    starts = generator.integers(0, length, size=(samples, math.ceil(length / block)))
    return ((starts[:, :, None] + np.arange(block)) % length).reshape(samples, -1)[:, :length]


def holm_adjust(values):
    values = np.asarray(values, dtype=float)
    result = np.full(len(values), np.nan)
    valid = np.flatnonzero(np.isfinite(values))
    order = valid[np.argsort(values[valid], kind="stable")]
    maximum = 0.0
    for rank, position in enumerate(order):
        maximum = max(maximum, (len(values) - rank) * values[position])
        result[position] = min(1.0, maximum)
    return result


def _bootstrap_mean(values, horizon, config, seed):
    values = np.asarray(values, dtype=float) * config.direction
    valid = np.isfinite(values)
    block = max(config.bootstrap_block, horizon)
    row = {"count": int(valid.sum()), "block_length": block, "mean_directional": np.nanmean(values) if valid.any() else np.nan,
           "lower": np.nan, "upper": np.nan, "p_value": np.nan, "status": "样本不足"}
    if valid.sum() < max(20, block * 3) or np.nanstd(values) < 1e-12:
        return row
    indices = block_indices(len(values), block, config.bootstrap_samples, np.random.default_rng(seed))
    selected = values[indices]
    counts = np.isfinite(selected).sum(axis=1)
    means = np.divide(np.nansum(selected, axis=1), counts, out=np.full(len(counts), np.nan), where=counts > 0)
    means = means[np.isfinite(means)]
    if len(means) < config.bootstrap_samples * 0.9:
        return row
    row.update(lower=float(np.quantile(means, 0.025)), upper=float(np.quantile(means, 0.975)),
               p_value=float((1 + (means - row["mean_directional"] >= row["mean_directional"] - config.effect_floor).sum()) / (len(means) + 1)),
               status="完成")
    return row


def _scan_break(values, minimum):
    valid = np.isfinite(values)
    if valid.sum() < 2 * minimum or np.nanstd(values) < 1e-12:
        return np.nan, -1
    count = np.cumsum(valid)[:-1]
    sums = np.cumsum(np.where(valid, values, 0))[:-1]
    remaining = valid.sum() - count
    eligible = (count >= minimum) & (remaining >= minimum)
    differences = np.divide(sums, count, out=np.zeros(len(count)), where=count > 0)
    differences -= np.divide(np.nansum(values) - sums, remaining, out=np.zeros(len(count)), where=remaining > 0)
    statistics = np.abs(differences) * np.sqrt(count * remaining / valid.sum()) / np.nanstd(values)
    statistics[~eligible] = -np.inf
    position = int(np.argmax(statistics))
    return float(statistics[position]), position


def break_test(series, horizon, config, seed):
    values = series.to_numpy(dtype=float)
    block = max(horizon, config.bootstrap_block)
    minimum = max(20, block * 2, math.ceil(np.isfinite(values).sum() * 0.2))
    statistic, position = _scan_break(values, minimum)
    row = {"statistic": statistic, "candidate_break": None, "p_value": np.nan,
           "minimum_segment": minimum, "status": "样本不足"}
    if not np.isfinite(statistic):
        return row
    centered = values - np.nanmean(values)
    indices = block_indices(len(values), block, config.bootstrap_samples, np.random.default_rng(seed))
    simulated = np.array([_scan_break(centered[index], minimum)[0] for index in indices])
    simulated = simulated[np.isfinite(simulated)]
    if len(simulated) < config.bootstrap_samples * 0.9:
        return row
    row.update(candidate_break=str(series.index[position].date()),
               p_value=float((1 + (simulated >= statistic).sum()) / (len(simulated) + 1)), status="完成")
    return row


def stability_score(values, diagnostic, config):
    recent = values.iloc[-config.fast_window:].dropna() * config.direction
    means = np.array([diagnostic.get(f"mean_{window}", np.nan) for window in config.windows]) * config.direction
    valid = np.isfinite(means)
    if len(recent) < _minimum(config.fast_window, config) or valid.sum() < min(2, len(config.windows)):
        return np.nan, np.nan, np.nan
    consistency = float((recent > config.effect_floor).mean())
    breadth = float((means[valid] > config.effect_floor).mean())
    return 100 * (0.5 * consistency + 0.5 * breadth), consistency, breadth


def walk_forward(sample, dynamic, calendar, config, market_context=None):
    columns = ["cutoff", "future_start", "future_end", "complete", "state", "selected", "score",
               "score_consistency", "score_breadth", "future_count", "future_ic", "future_positive",
               "latest_label_used", "trend_regime", "volatility_regime", "liquidity_regime"]
    split = calendar.searchsorted(pd.Timestamp(config.development_end), side="right") - 1
    if split < 0:
        return pd.DataFrame(columns=columns)
    history = sample.set_index("label_end").rank_ic.reindex(calendar)
    diagnostics = dynamic.set_index("as_of")
    rows = []
    horizon = int(sample.horizon.iloc[0])
    for position in range(split, len(calendar) - 1, config.block_window):
        cutoff = calendar[position]
        endpoint = min(position + config.block_window, len(calendar) - 1)
        complete = endpoint == position + config.block_window
        current = diagnostics.loc[cutoff]
        known = sample[sample.label_end <= cutoff]
        score, consistency, breadth = stability_score(history.iloc[:position + 1], current, config)
        future = sample[(sample.label_start >= calendar[position + 1]) & (sample.label_end <= calendar[endpoint])]
        valid = future.rank_ic.dropna()
        enough = complete and len(valid) >= _minimum(max(20, config.block_window - horizon), config)
        outcome = float(valid.mean() * config.direction) if enough else np.nan
        context = market_context if market_context is not None and not market_context.empty else sample
        point_in_time = context[context.date <= cutoff].sort_values("date")
        regime = point_in_time.iloc[-1] if len(point_in_time) else {}
        rows.append({"cutoff": cutoff, "future_start": calendar[position + 1], "future_end": calendar[endpoint],
                     "complete": complete, "state": current.state, "selected": current.state == "正向支持",
                     "score": score, "score_consistency": consistency, "score_breadth": breadth,
                     "future_count": len(valid) if complete else 0, "future_ic": outcome,
                     "future_positive": float(outcome > config.effect_floor) if np.isfinite(outcome) else np.nan,
                     "latest_label_used": known.label_end.max() if len(known) else pd.NaT,
                     **{name: regime.get(name, "未知") for name in ("trend_regime", "volatility_regime", "liquidity_regime")}})
    return pd.DataFrame(rows, columns=columns)


def _auc(scores, labels):
    positive = labels == 1
    negative = labels == 0
    if positive.sum() < 2 or negative.sum() < 2:
        return np.nan
    ranks = pd.Series(scores).rank(method="average").to_numpy()
    return float((ranks[positive].sum() - positive.sum() * (positive.sum() + 1) / 2) / (positive.sum() * negative.sum()))


def score_validation(folds, config, seed):
    valid = folds.dropna(subset=["future_ic", "score"])
    selected = valid.selected.astype(bool).to_numpy()
    outcome = valid.future_ic.to_numpy()
    scores = valid.score.to_numpy()
    labels = (outcome > config.effect_floor).astype(int)
    row = {"folds": len(valid), "selected_folds": int(selected.sum()), "selected_mean_ic": np.nan,
           "unselected_mean_ic": np.nan, "always_mean_ic": float(outcome.mean()) if len(outcome) else np.nan,
           "selection_delta": np.nan, "delta_lower": np.nan, "delta_upper": np.nan, "p_value": np.nan,
           "score_auc": _auc(scores, labels), "auc_lower": np.nan, "auc_upper": np.nan, "auc_p_value": np.nan,
           "score_next_ic_rank_corr": np.nan, "status": "样本不足", "validated_for_research": False,
           "allocation_allowed": False}
    if len(outcome):
        row["selected_mean_ic"] = float(outcome[selected].mean()) if selected.any() else np.nan
        row["unselected_mean_ic"] = float(outcome[~selected].mean()) if (~selected).any() else np.nan
        if np.std(scores) > 1e-12 and np.std(outcome) > 1e-12:
            row["score_next_ic_rank_corr"] = float(pd.Series(scores).rank().corr(pd.Series(outcome).rank()))
    if len(valid) < 8:
        return row
    indices = block_indices(len(valid), 2, config.bootstrap_samples, np.random.default_rng(seed))
    aucs = np.array([_auc(scores[index], labels[index]) for index in indices])
    aucs = aucs[np.isfinite(aucs)]
    if len(aucs) >= 0.9 * config.bootstrap_samples:
        row["auc_lower"], row["auc_upper"] = map(float, np.quantile(aucs, [0.025, 0.975]))
        row["auc_p_value"] = float((1 + (aucs - row["score_auc"] >= row["score_auc"] - 0.5).sum()) / (len(aucs) + 1))
    if selected.sum() < 3 or (~selected).sum() < 3:
        row["status"] = "选择组或对照组不足"
        return row
    row["selection_delta"] = row["selected_mean_ic"] - row["unselected_mean_ic"]
    deltas = []
    for index in indices:
        decisions = selected[index]
        if decisions.sum() >= 2 and (~decisions).sum() >= 2:
            deltas.append(outcome[index][decisions].mean() - outcome[index][~decisions].mean())
    if len(deltas) >= config.bootstrap_samples * 0.9:
        row["delta_lower"], row["delta_upper"] = map(float, np.quantile(deltas, [0.025, 0.975]))
        row["p_value"] = float((1 + (np.asarray(deltas) - row["selection_delta"] >= row["selection_delta"]).sum()) / (len(deltas) + 1))
        row["status"] = "完成"
    return row


def advanced_evaluation(observations, calendar, config, sidecars=None, core_results=None, progress=None):
    observations = observations.copy()
    for name in ("date", "label_start", "label_end"):
        observations[name] = pd.to_datetime(observations[name])
    calendar = pd.DatetimeIndex(calendar)
    calendar = calendar[(calendar >= pd.Timestamp(config.start)) & (calendar <= pd.Timestamp(config.end))]
    variants = {"raw": observations}
    for variant in ("intersection", "neutral"):
        if variant + "_rank_ic" in observations:
            frame = observations.copy()
            for name in ("rank_ic", "pearson_ic", "stocks", "eligible_stocks", "coverage", "spread", "q1", "q2", "q3", "q4", "q5"):
                frame[name] = frame[variant + "_" + name]
            variants[variant] = frame
    rows = {name: [] for name in ("bootstrap", "break_tests", "phases", "conditional", "pool_drift", "comparison",
                                 "walk_forward", "score_validation", "variant_dynamic", "variant_static",
                                 "variant_blocks", "variant_monthly", "variant_transitions")}
    generator = np.random.default_rng(config.random_seed)
    total = len(variants) * observations.groupby(["factor", "horizon"]).ngroups
    completed = 0
    for variant, frame in variants.items():
        core = core_results if variant == "raw" and core_results is not None else evaluate_observations(
            frame, calendar, replace(config, advanced=False, neutralize="none"))
        for name in ("static", "blocks", "monthly", "transitions"):
            rows["variant_" + name].extend(core[name].assign(variant=variant).to_dict("records"))
        for (factor, horizon), sample in frame.groupby(["factor", "horizon"], sort=True):
            keys = {"factor": factor, "horizon": horizon, "variant": variant}
            series = sample.set_index("label_end").rank_ic.reindex(calendar)
            rows["bootstrap"].append({**keys, **_bootstrap_mean(series, horizon, config, int(generator.integers(2 ** 31)))})
            rows["break_tests"].append({**keys, **break_test(series, horizon, config, int(generator.integers(2 ** 31)))})
            diagnostic = core["dynamic"][(core["dynamic"].factor == factor) & (core["dynamic"].horizon == horizon)]
            rows["variant_dynamic"].extend(diagnostic.assign(variant=variant).to_dict("records"))
            summary = core["static"][(core["static"].factor == factor) & (core["static"].horizon == horizon)].iloc[0]
            valid_dates = sample.loc[sample.rank_ic.notna(), "label_end"]
            raw_sample = observations[(observations.factor == factor) & (observations.horizon == horizon)].set_index("label_end")
            matched = (sample.loc[sample.rank_ic.notna(), "neutral_matched_rank_ic"].mean() if variant == "neutral"
                       else raw_sample.rank_ic.reindex(valid_dates).mean())
            rows["comparison"].append({**keys, "mean_ic": summary["mean"], "matched_raw_mean_ic": matched,
                                       "count": summary["count"], "coverage": summary["coverage"],
                                       "comparison_start": valid_dates.min(), "comparison_end": valid_dates.max()})
            for phase in range(horizon):
                values = series.iloc[phase::horizon].dropna()
                rows["phases"].append({**keys, "phase": phase, "count": len(values), "mean_directional": values.mean() * config.direction,
                                       "positive_fraction": (values * config.direction > config.effect_floor).mean()})
            if variant == "raw":
                columns = [name for name in ("date", "pool_size", "pool_jaccard", "cohort_fraction", "stocks", "coverage") if name in sample]
                rows["pool_drift"].extend(sample[columns].assign(**keys).to_dict("records"))
            for regime in ("trend_regime", "volatility_regime", "liquidity_regime"):
                if regime in sample:
                    for state, subset in sample.groupby(regime):
                        rows["conditional"].append({**keys, "regime": regime, "state": state,
                                                     **_bootstrap_mean(subset.set_index("label_end").rank_ic.reindex(calendar), horizon, config,
                                                                       int(generator.integers(2 ** 31)))})
            folds = walk_forward(sample, diagnostic, calendar, config, (sidecars or {}).get("market_context"))
            rows["walk_forward"].extend(folds.assign(**keys).to_dict("records"))
            rows["score_validation"].append({**keys, **score_validation(folds, config, int(generator.integers(2 ** 31)))})
            completed += 1
            if progress:
                progress(completed / total, f"{factor} / {horizon}日 / {variant}")
    tables = {name: pd.DataFrame(values) for name, values in rows.items()}
    family = []
    for name, column, adjusted_column in (("bootstrap", "p_value", "p_holm"), ("break_tests", "p_value", "p_holm"),
            ("conditional", "p_value", "p_holm"), ("score_validation", "p_value", "p_holm"),
            ("score_validation", "auc_p_value", "auc_p_holm")):
        table = tables[name]
        if len(table):
            family.extend((name, index, adjusted_column, row[column]) for index, row in table.iterrows())
    adjusted = holm_adjust([value for _, _, _, value in family])
    for (name, index, adjusted_column, _), value in zip(family, adjusted):
        tables[name].loc[index, adjusted_column] = value
        tables[name].loc[index, "family_size"] = len(family)
    validation = tables["score_validation"]
    if len(validation):
        validation["validated_for_research"] = ((validation.p_holm < 0.05) & (validation.auc_p_holm < 0.05) & (validation.delta_lower > 0)
            & (validation.auc_lower > 0.5) & (validation.folds >= 8) & (not config.previously_viewed))
    for name, table in tables.items():
        if table.empty and not len(table.columns):
            tables[name] = pd.DataFrame(columns=["factor", "horizon", "variant", "status"])
    tables.update(sidecars or {})
    return tables
