"""Cross-check the time planner with an exhaustive search on the small floor."""

import unittest
from math import pi

from delivery import drive
from fastest import fastest
from planner import plan
from warehouse import FLOOR, neighbours


def reference_times(start):
    """Walk every simple path, counting quarter turns by compass direction."""
    compass = "ENWS"
    times = {}
    # A loop costs distance and cannot beat turning in place at the same cell.
    stack = [(start, "E", {start}, 0)]
    while stack:
        cell, facing, visited, turns = stack.pop()
        seconds = len(visited) - 1 + turns * pi / 2
        times[cell] = min(times.get(cell, seconds), seconds)
        for target, direction in neighbours(cell).items():
            if target not in visited:
                change = (compass.index(direction) - compass.index(facing)) % 4
                extra = (0, 1, 2, 1)[change]
                stack.append((target, direction, visited | {target}, turns + extra))
    return times


class FastestTests(unittest.TestCase):
    def test_two_extra_metres_save_time(self):
        short = list(drive(plan("B1", "C4")))[-1]
        quick = list(drive(fastest("B1", "C4")))[-1]
        self.assertEqual((short.rover.moves, quick.rover.moves), (6, 8))
        self.assertAlmostEqual(short.seconds, 6 + 2 * pi)
        self.assertAlmostEqual(quick.seconds, 8 + pi)
        self.assertLess(quick.seconds, short.seconds)

    def test_every_open_pair_matches_exhaustive_search(self):
        for start in sorted(FLOOR):
            expected = reference_times(start)
            for goal in sorted(FLOOR):
                with self.subTest(start=start, goal=goal):
                    route = fastest(start, goal)
                    self.assertEqual((route[0], route[-1]), (start, goal))
                    finish = list(drive(route))[-1]
                    self.assertAlmostEqual(finish.seconds, expected[goal])

    def test_closed_aisles(self):
        route = fastest(blocked={"F1", "F4"})
        self.assertIn("F7", route)
        self.assertTrue({"F1", "F4"}.isdisjoint(route))
        self.assertEqual(list(drive(route))[-1].rover.moves, 16)
        self.assertIsNone(fastest(blocked={"F1", "F4", "F7"}))
        self.assertIsNone(fastest(blocked={"A4"}))
        self.assertIsNone(fastest(blocked={"K4"}))

    def test_same_cell_and_invalid_map_inputs(self):
        self.assertEqual(fastest("D1", "D1"), ["D1"])
        with self.assertRaises(ValueError):
            fastest("B2", "K4")
        with self.assertRaises(ValueError):
            fastest("A4", "L4")
        with self.assertRaises(ValueError):
            fastest(blocked={"F3"})


if __name__ == "__main__":
    unittest.main()
