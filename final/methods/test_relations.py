"""Small synthetic tests. No historical inputs or network access needed."""
import unittest
import numpy as np
from relations import (
    KEYS, Geometry, planar, normal, moments, solve,
    neighbors, graph, Edges, shift, segment,
)


class RelationTest(unittest.TestCase):
    def test_geometry(self):
        blocks = tuple(planar([.1, .2, .9, np.nan]) for _ in KEYS)
        g = Geometry("sample", tuple("ABCD"), np.zeros(4), blocks)
        w = np.ones(len(KEYS))
        self.assertEqual(len(w), 41)
        d = g.distance(w, np.arange(4), np.arange(4))
        np.testing.assert_allclose(d, d.T)
        np.testing.assert_allclose(d.diagonal(), 0)
        self.assertAlmostEqual(d[0, 3], 2 ** .5)
        self.assertLess(d[0, 1], d[0, 2])
        for i in range(4):
            self.assertTrue(np.all(d <= d[:, i, None] + d[i, :] + 1e-10))
        with self.assertRaises(ValueError):
            normal(w * 0)
        with self.assertRaises(ValueError):
            g.features(np.array([1]), np.array([1]))

    def test_training(self):
        x = np.random.default_rng(3).normal(size=(22, 2))
        gram, queries, pairs = moments(x, 3*x[:, 0], np.repeat([0, 1, 2], [8, 10, 4]), 3)
        self.assertEqual((queries, pairs), (2, 18))
        np.testing.assert_allclose(solve(gram, 1e-9), [3., 0.], atol=1e-7)

    def test_missing(self):
        part = segment([[1., 0., 1., 1.], [0., np.nan, np.nan, 0.]], np.arange(4.), 4)
        self.assertGreater(part.q[0], 0)
        self.assertEqual(part.q[1], 0)

    def test_graph(self):
        sim = np.array([[1., .8, .5], [.8, 1., .4], [.5, .4, 1.]])
        g = graph(Edges(*neighbors(sim, k=1)))
        self.assertEqual(g.ids.ravel().tolist(), [1, 0, 0])
        self.assertEqual(g.mutual.ravel().tolist(), [True, True, False])
        np.testing.assert_allclose(g.weight.ravel(), [.8, .8, .25])

    def test_budgets(self):
        base = np.ones(8) / 8
        raw = base * np.tile([1.1, 1.2, .8, .9], 2)
        sectors = np.arange(8) // 4
        network = graph(Edges(np.array([2, 3, 0, 1, 6, 7, 4, 5])[:, None], np.ones((8, 1))))
        np.testing.assert_array_equal(shift(base, raw, network, sectors, .35, 0)[0], raw)
        new, _ = shift(base, raw, network, sectors, .35, .4)
        self.assertFalse(np.allclose(raw, new))
        for mask in (sectors == 0, sectors == 1):
            self.assertAlmostEqual(sum(new[mask]), sum(raw[mask]))
            self.assertAlmostEqual(sum(abs(new-base)[mask]), sum(abs(raw-base)[mask]))


if __name__ == "__main__":
    unittest.main()
