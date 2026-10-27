from dataclasses import replace
from pathlib import Path
import tempfile
import unittest

import numpy as np
import pandas as pd

from ashare.evaluation import EvaluationConfig, collect_observations, evaluate_observations
from ashare.evaluation_advanced import (_auc, _bootstrap_mean, advanced_evaluation, block_indices,
                                        break_test, holm_adjust, score_validation, walk_forward)
from ashare.exposures import ExposureBook, neutral_metrics
from ashare.factor_library import FACTOR_TEMPLATE, LIBRARY_NAMES, FactorProvider
from ashare.platform.evaluations import EvaluationStore
from ashare.platform.factors import FactorStore
from ashare.strategy import Context
from test_engine import configuration, dataset
from test_evaluation import evaluation_config, observations_from_series


def advanced_fixture(length=600):
    generator = np.random.default_rng(18)
    values = np.sin(np.arange(length) / 50) * 0.18 + generator.normal(0, 0.04, length)
    observations, calendar = observations_from_series(values)
    config = evaluation_config(advanced=True, development_end=str(calendar[159].date()),
        end=str(calendar[-1].date()), bootstrap_samples=199)
    return observations, calendar, config


class AdvancedEvaluationTests(unittest.TestCase):
    def test_requires_explicit_development_boundary(self):
        for values in ({"development_end": None}, {"development_end": "2035-01-01"},
                       {"bootstrap_samples": 10}, {"neutralize": "unknown"}):
            with self.subTest(values=values), self.assertRaises(ValueError):
                evaluation_config(advanced=True, **values)

    def test_circular_blocks_retain_length_and_reproducibility(self):
        first = block_indices(23, 7, 20, np.random.default_rng(10))
        second = block_indices(23, 7, 20, np.random.default_rng(10))
        np.testing.assert_array_equal(first, second)
        self.assertEqual(first.shape, (20, 23))
        self.assertTrue(((first >= 0) & (first < 23)).all())
        self.assertTrue(np.all((first[:, 1:7] - first[:, :6]) % 23 == 1))

    def test_holm_handles_dependence_family_and_missing_tests_conservatively(self):
        np.testing.assert_allclose(holm_adjust([0.01, 0.04, 0.03]), [0.03, 0.06, 0.06])
        np.testing.assert_allclose(holm_adjust([0.01, np.nan, 0.03]), [0.03, np.nan, 0.06], equal_nan=True)

    def test_bootstrap_is_repeatable_and_no_certainty_for_constant_series(self):
        _, _, config = advanced_fixture()
        values = np.random.default_rng(1).normal(0.1, 0.05, 300)
        self.assertEqual(_bootstrap_mean(values, 5, config, 1), _bootstrap_mean(values, 5, config, 1))
        self.assertTrue(np.isnan(_bootstrap_mean(np.ones(300), 5, config, 1)["p_value"]))

    def test_break_scan_detects_large_change_with_search_adjusted_bootstrap(self):
        _, _, config = advanced_fixture()
        generator = np.random.default_rng(7)
        values = np.r_[generator.normal(0.4, 0.02, 300), generator.normal(-0.4, 0.02, 300)]
        series = pd.Series(values, index=pd.bdate_range("2020-01-02", periods=600))
        result = break_test(series, 5, config, 5)
        self.assertLess(result["p_value"], 0.05)
        self.assertEqual(result["candidate_break"], str(series.index[299].date()))

    def test_forward_decisions_do_not_change_when_future_is_rewritten(self):
        observations, calendar, config = advanced_fixture()
        first_core = evaluate_observations(observations, calendar, config)
        first = walk_forward(observations, first_core["dynamic"], calendar, config)
        cutoff = pd.Timestamp(first.iloc[2].cutoff)
        changed = observations.copy()
        changed.loc[changed.label_end > cutoff, "rank_ic"] = -0.9
        second_core = evaluate_observations(changed, calendar, config)
        second = walk_forward(changed, second_core["dynamic"], calendar, config)
        columns = ["cutoff", "state", "selected", "score", "score_consistency", "score_breadth", "latest_label_used"]
        pd.testing.assert_frame_equal(first.loc[first.cutoff <= cutoff, columns], second.loc[second.cutoff <= cutoff, columns])
        self.assertTrue((first.latest_label_used <= first.cutoff).all())

    def test_forward_outcomes_exclude_boundary_crossers_and_partial_tail(self):
        observations, calendar, config = advanced_fixture(301)
        core = evaluate_observations(observations, calendar, config)
        folds = walk_forward(observations, core["dynamic"], calendar, config)
        for row in folds.itertuples():
            sample = observations[(observations.label_start >= row.future_start) & (observations.label_end <= row.future_end)]
            if row.complete:
                self.assertAlmostEqual(row.future_ic, sample.rank_ic.mean())
            else:
                self.assertTrue(np.isnan(row.future_ic))
                self.assertEqual(row.future_count, 0)

    def test_auc_ties_class_absence_and_sign(self):
        labels = np.array([0, 0, 1, 1])
        self.assertEqual(_auc(np.array([0, 0, 1, 1]), labels), 1)
        self.assertEqual(_auc(np.array([1, 1, 0, 0]), labels), 0)
        self.assertEqual(_auc(np.ones(4), labels), 0.5)
        self.assertTrue(np.isnan(_auc(np.ones(4), np.ones(4))))

    def test_validation_does_not_enable_trading_or_fake_small_sample_evidence(self):
        _, _, config = advanced_fixture()
        folds = pd.DataFrame({"future_ic": [0.1, 0.2], "score": [70, 90], "selected": [True, False]})
        result = score_validation(folds, config, 1)
        self.assertEqual(result["status"], "样本不足")
        self.assertFalse(result["allocation_allowed"])
        self.assertFalse(result["validated_for_research"])

    def test_advanced_export_corrects_one_predeclared_family(self):
        observations, calendar, config = advanced_fixture(320)
        first = advanced_evaluation(observations, calendar, config)
        second = advanced_evaluation(observations, calendar, config)
        for name in first:
            pd.testing.assert_frame_equal(first[name], second[name])
        for name in ("bootstrap", "break_tests", "score_validation"):
            frame = first[name].dropna(subset=["p_value"])
            self.assertTrue((frame.p_holm >= frame.p_value).all())
        self.assertEqual(len(first["phases"]), 5)
        self.assertFalse(first["score_validation"].validated_for_research.any())

    def test_exposure_available_date_blocks_future_information(self):
        frame = pd.DataFrame({"date": ["2024-01-02", "2024-01-03"], "available_date": ["2024-01-02", "2024-01-10"],
                              "symbol": ["000001.SZ"] * 2, "industry": ["A", "B"], "market_cap": [100, 200]})
        book = ExposureBook(frame)
        self.assertEqual(book.at(pd.Timestamp("2024-01-05"), ["000001.SZ"]).iloc[0].industry, "A")
        self.assertEqual(book.at(pd.Timestamp("2024-01-10"), ["000001.SZ"]).iloc[0].industry, "B")

    def test_exposure_invalid_dates_duplicates_and_negative_size_rejected(self):
        frame = pd.DataFrame({"date": ["2024-01-02"], "available_date": ["2024-01-02"],
                              "symbol": ["000001.SZ"], "market_cap": [100]})
        for changed in (pd.concat([frame, frame]), frame.assign(available_date="2024-01-01"), frame.assign(market_cap=-1)):
            with self.assertRaises(ValueError):
                ExposureBook(changed)

    def test_neutralization_removes_industry_confounding_without_fake_zero_ic(self):
        generator = np.random.default_rng(17)
        industry = np.repeat(["A", "B"], 60)
        loading = np.repeat([0, 10], 60)
        sample = pd.DataFrame({"score": loading + generator.normal(0, 0.1, 120),
                               "return": loading + generator.normal(0, 0.1, 120)})
        exposure = pd.DataFrame({"industry": industry})
        result = neutral_metrics(sample, exposure, "industry")
        self.assertGreater(result["matched_rank_ic"], 0.6)
        self.assertLess(abs(result["rank_ic"]), 0.3)
        sample["score"] = loading
        self.assertTrue(np.isnan(neutral_metrics(sample, exposure, "industry")["rank_ic"]))

    def test_rank_deficient_size_and_missing_industry_fail_safely(self):
        sample = pd.DataFrame({"score": np.arange(10), "return": np.arange(10)})
        self.assertIsNotNone(neutral_metrics(sample, pd.DataFrame({"market_cap": np.ones(10)}), "size"))
        with self.assertRaises(ValueError):
            neutral_metrics(sample, pd.DataFrame(index=sample.index), "industry")

    def test_custom_factor_versions_and_saved_code_tamper_detection(self):
        with tempfile.TemporaryDirectory() as directory:
            store = FactorStore(directory)
            identifier = store.save("反转", FACTOR_TEMPLATE, {"lookback": 5})
            before = store.snapshot(identifier)
            store.save("反转新版", FACTOR_TEMPLATE.replace("return -(", "return ("), {"lookback": 10}, identifier)
            self.assertEqual(before["revision"], 1)
            self.assertEqual(store.snapshot(identifier)["revision"], 2)
            with self.assertRaises(ValueError):
                store.save("空", "print('not executed')")
            with self.assertRaises(ValueError):
                store.save("参数", FACTOR_TEMPLATE, [])
            with self.assertRaises(ValueError):
                store.path("user:../outside")
            path = store.path(identifier) / "revision-0002.py"
            path.write_text("changed")
            with self.assertRaises(ValueError):
                store.snapshot(identifier)

    def test_extended_catalog_and_custom_provider_use_only_history(self):
        symbols = [f"00000{number}.SZ" for number in range(1, 7)]
        generator = np.random.default_rng(12)
        prices = 10 * np.exp(np.cumsum(generator.normal(0, 0.01, (280, 6)), axis=0))
        data = dataset(prices, symbols=symbols)
        provider = FactorProvider(tuple(LIBRARY_NAMES), 10, 0)
        result = provider(Context(data, 270, configuration(), 1, 1, {}))
        self.assertEqual(set(result.columns), set(LIBRARY_NAMES))
        self.assertTrue(result.loc[:, ["rsi14_low", "high252", "alpha101"]].notna().all().all())
        custom = {"user:test": {"source": FACTOR_TEMPLATE, "parameters": {"lookback": 5}}}
        result = FactorProvider(("user:test",), 10, 0, custom)(Context(data, 270, configuration(), 1, 1, {}))
        np.testing.assert_allclose(result.iloc[:, 0], -(prices[270] / prices[265] - 1))

    def test_intersection_cohort_and_market_history_do_not_look_ahead(self):
        symbols = [f"00000{number}.SZ" for number in range(1, 7)]
        generator = np.random.default_rng(13)
        prices = 10 * np.exp(np.cumsum(generator.normal(0, 0.01, (260, 6)), axis=0))
        data = dataset(prices, symbols=symbols)
        changed = prices.copy()
        changed[200:, 3:] = np.nan
        other = dataset(changed, symbols=symbols)
        config = evaluation_config(advanced=True, development_end=str(data.dates[159].date()), end=str(data.dates[-1].date()))
        provider = lambda context: pd.DataFrame({"custom": context.history("close", 1).iloc[-1]})
        sidecars, changed_sidecars = {}, {}
        first = collect_observations(data, config, provider, sidecars=sidecars)
        second = collect_observations(other, config, provider, sidecars=changed_sidecars)
        pd.testing.assert_frame_equal(sidecars["cohort"], changed_sidecars["cohort"])
        pd.testing.assert_frame_equal(sidecars["market_context"].iloc[:200], changed_sidecars["market_context"].iloc[:200])
        pd.testing.assert_frame_equal(first[first.label_end < data.dates[200]], second[second.label_end < data.dates[200]])
        self.assertTrue(first[first.date <= data.dates[159]].intersection_rank_ic.isna().all())

    def test_frozen_protocol_and_custom_snapshot_checked_on_load(self):
        symbols = [f"00000{number}.SZ" for number in range(1, 7)]
        generator = np.random.default_rng(4)
        data = dataset(10 * np.exp(np.cumsum(generator.normal(0, 0.02, (180, 6)), axis=0)), symbols=symbols)
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "data"
            source.mkdir()
            for name, frame in data._panels.items():
                frame.reset_index().to_feather(source / (name + ".feather"))
            factors = FactorStore(Path(directory) / "factors")
            factor = factors.save("自定义", FACTOR_TEMPLATE, {"lookback": 5})
            store = EvaluationStore(Path(directory) / "evaluations")
            config = evaluation_config(factors=(factor,), minimum_amount=0)
            identifier = store.run(source, None, config, factor_store=factors)
            factors.save("改动", FACTOR_TEMPLATE, {"lookback": 10}, factor)
            request, tables = store.load(identifier)
            self.assertEqual(request["custom_factors"][factor]["revision"], 1)
            (store.path(identifier) / "source" / "evaluation.py").unlink()
            with self.assertRaises(ValueError):
                store.load(identifier)

    def test_complete_neutralized_pipeline_has_all_tables_and_private_snapshot(self):
        symbols = [f"00000{number}.SZ" for number in range(1, 7)]
        generator = np.random.default_rng(3)
        data = dataset(10 * np.exp(np.cumsum(generator.normal(0, 0.015, (240, 6)), axis=0)), symbols=symbols)
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "data"
            source.mkdir()
            for name, frame in data._panels.items():
                frame.reset_index().to_feather(source / (name + ".feather"))
            exposure = Path(directory) / "exposures.csv"
            pd.DataFrame({"date": str(data.dates[0].date()), "available_date": str(data.dates[0].date()),
                          "symbol": symbols, "industry": ["A"] * 3 + ["B"] * 3,
                          "market_cap": np.arange(1, 7) * 100}).to_csv(exposure, index=False)
            config = evaluation_config(factors=("reversal5",), horizons=(5,), advanced=True,
                development_end=str(data.dates[99].date()), end=str(data.dates[-1].date()),
                bootstrap_samples=199, neutralize="both", minimum_amount=0)
            store = EvaluationStore(Path(directory) / "evaluations")
            identifier = store.run(source, None, config, exposures=exposure)
            request, tables = store.load(identifier)
            self.assertEqual(request["schema_version"], 2)
            self.assertTrue({"walk_forward", "score_validation", "conditional", "bootstrap", "break_tests",
                             "phases", "pool_drift", "comparison", "market_context", "cohort"}.issubset(tables))
            self.assertEqual(set(tables["comparison"].variant), {"raw", "intersection", "neutral"})
            self.assertGreater(tables["comparison"].loc[tables["comparison"].variant == "neutral", "count"].iloc[0], 0)
            self.assertFalse(tables["score_validation"].allocation_allowed.any())
            snapshot = store.path(identifier) / "inputs" / "factor_exposures.csv"
            snapshot.write_text("changed")
            with self.assertRaisesRegex(ValueError, "历史暴露快照"):
                store.load(identifier)


if __name__ == "__main__":
    unittest.main()
