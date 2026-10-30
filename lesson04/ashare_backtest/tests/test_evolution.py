from dataclasses import replace
from pathlib import Path
import random
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import numpy as np
import pandas as pd

from ashare.evolution import (EvolutionConfig, EvolutionStore, active_metrics, assess, identity,
                              mutate, random_genome, select_survivors)


class EvolutionTests(unittest.TestCase):
    def test_split_overlap_and_search_budget_rejected(self):
        for values in ({"population": 30}, {"generations": 11},
                       {"confirmation": ("2023-01-01", "2024-12-31")},
                       {"folds": (("2021-01-01", "2022-01-01"), ("2021-12-01", "2023-01-01"))}):
            with self.subTest(values=values), self.assertRaises(ValueError):
                EvolutionConfig(**values)

    def test_proposals_are_deterministic_bounded_and_valid(self):
        first, second = random.Random(1), random.Random(1)
        for number in range(100):
            genome = random_genome(first)
            self.assertEqual(genome, random_genome(second))
            child = mutate(genome, first, {"worst_drawdown": -0.5, "turnover": 100})
            other = mutate(genome, second, {"worst_drawdown": -0.5, "turnover": 100})
            self.assertEqual(identity(child), identity(other))
            self.assertEqual(child["investment"], 0.6)
            self.assertIn(child["rebalance_days"], (10, 20))

    def test_high_return_is_not_enough_for_qualification(self):
        records = [dict(annual_active=0.2, drawdown=-0.1, exposure=0.6, turnover=10, stale_days=0, liquidation_complete=True)] * 3
        self.assertTrue(assess(records)["qualified"])
        for changed in ({"annual_active": -0.01}, {"stale_days": 1}, {"liquidation_complete": False}, {"exposure": 0.1}):
            self.assertFalse(assess([records[0], {**records[0], **changed}])["qualified"])

    def test_correlation_diversity_excludes_clones(self):
        generator = random.Random(4)
        genome = random_genome(generator)
        rows = [{"id": str(number), "genome": genome, "status": "completed", "qualified": False,
                 "score": number, "median_active": 0.1, "worst_active": 0.01, "worst_drawdown": -0.1} for number in range(3)]
        series = pd.Series(np.sin(np.arange(40)))
        chosen = select_survivors(rows, {str(number): series for number in range(3)}, 3, 0.95)
        self.assertEqual(len(chosen), 1)

    def test_active_returns_are_relative_not_fake_index_alpha(self):
        dates = pd.bdate_range("2021-01-04", periods=40)
        benchmark = pd.Series(np.linspace(1, 1.1, 40), index=dates)
        curve = pd.DataFrame({"net_value": benchmark, "daily_return": benchmark.pct_change().fillna(0)}, index=dates)
        result = SimpleNamespace(equity=curve, metrics={"max_drawdown": 0, "average_exposure": 0.9,
            "two_way_turnover": 1, "stale_valuation_days": 0, "liquidation_complete": True})
        metrics, returns = active_metrics(result, benchmark)
        self.assertAlmostEqual(metrics["annual_active"], 0)
        self.assertTrue(np.allclose(returns, 0))
        with self.assertRaises(ValueError):
            active_metrics(result, benchmark.iloc[1:])

    def test_search_never_loads_confirmation_and_confirmation_is_one_shot(self):
        config = EvolutionConfig(population=4, generations=2)
        dates = pd.bdate_range("2020-01-02", "2024-12-31")
        fake_data = SimpleNamespace(dates=dates)
        def benchmark(data, features, account, directory, protocol, label):
            index = dates[(dates >= pd.Timestamp(account.start)) & (dates <= pd.Timestamp(account.end))]
            return pd.Series(1.0, index=index)
        def run(data, features, account, genome, destination):
            base = benchmark(data, features, account, destination, {}, "")
            curve = pd.DataFrame({"net_value": np.linspace(1, 1.1, len(base)),
                                  "daily_return": np.r_[0, np.full(len(base) - 1, 0.0004)]}, index=base.index)
            return SimpleNamespace(equity=curve, metrics={"max_drawdown": -0.1, "average_exposure": 0.7,
                "two_way_turnover": 5, "stale_valuation_days": 0, "liquidation_complete": True})
        with tempfile.TemporaryDirectory() as directory, patch("ashare.evolution.DataBundle.from_feathers", return_value=fake_data) as loader:
            store = EvolutionStore(Path(directory) / "studies")
            with patch.object(store, "_features", return_value=None), patch.object(store, "_benchmark", side_effect=benchmark), patch.object(store, "_run", side_effect=run):
                identifier = store.search(directory, None, config)
                self.assertEqual(loader.call_args.kwargs["end"], "2023-12-29")
                study = store.list()[0]
                self.assertEqual(study["status"], "completed")
                self.assertLessEqual(len(study["candidates"]), 8)
                self.assertTrue(any(row["generation"] == 1 for row in study["candidates"]))
                first = {row["id"] for row in study["candidates"] if row["generation"] == 0}
                for row in study["candidates"]:
                    if row["generation"] == 1:
                        self.assertTrue(set(row["parents"]).issubset(first))
                store.confirm(identifier)
                self.assertEqual(loader.call_args.kwargs["end"], "2024-12-31")
                with self.assertRaises(ValueError):
                    store.confirm(identifier)

    def test_protocol_tamper_and_path_escape_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            store = EvolutionStore(directory)
            with self.assertRaises(ValueError):
                store.path("../outside")
            from ashare.cli import file_hash
            from ashare.platform.runs import write_json
            target = store.path("example")
            target.mkdir()
            write_json(target / "protocol.json", {"fixed": True})
            write_json(target / "frozen.json", {"winner": "example"})
            write_json(target / "study.json", {"protocol_sha256": file_hash(target / "protocol.json"),
                                               "frozen_sha256": file_hash(target / "frozen.json")})
            write_json(target / "protocol.json", {"fixed": False})
            with self.assertRaisesRegex(ValueError, "冻结协议"):
                store.confirm("example")


if __name__ == "__main__":
    unittest.main()
