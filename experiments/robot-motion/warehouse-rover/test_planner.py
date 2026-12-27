"""Compare A* with an independent breadth-first search on the cell labels."""

import unittest
from collections import deque

from planner import manhattan, plan
from warehouse import FLOOR


def adjacent(cell):
    """Derive possible steps directly from labels, independently of the planner."""
    col, row = cell
    return (
        chr(ord(col) - 1) + row, chr(ord(col) + 1) + row,
        col + str(int(row) - 1), col + str(int(row) + 1),
    )


def bfs_distances(start):
    distances = {start: 0}
    queue = deque([start])
    while queue:
        cell = queue.popleft()
        for target in adjacent(cell):
            if target in FLOOR and target not in distances:
                distances[target] = distances[cell] + 1
                queue.append(target)
    return distances


class PlannerTests(unittest.TestCase):
    def test_open_aisle(self):
        self.assertEqual(plan(), [column + "4" for column in "ABCDEFGHIJK"])
        self.assertEqual(len(plan()) - 1, 10)

    def test_shelf_forces_a_longer_route(self):
        self.assertEqual(manhattan("A2", "E2"), 4)
        self.assertEqual(len(plan("A2", "E2")) - 1, 6)

    def test_every_pair_matches_breadth_first_search(self):
        for start in sorted(FLOOR):
            distances = bfs_distances(start)
            for goal in sorted(FLOOR):
                with self.subTest(start=start, goal=goal):
                    path = plan(start, goal)
                    self.assertEqual((path[0], path[-1]), (start, goal))
                    self.assertEqual(len(path) - 1, distances[goal])
                    self.assertTrue(set(path) <= FLOOR)
                    for cell, target in zip(path, path[1:]):
                        self.assertIn(target, adjacent(cell))

    def test_already_there_and_unreachable_are_distinct(self):
        self.assertEqual(plan("A1", "A1"), ["A1"])
        self.assertIsNone(plan("A1", "E1", blocked={"A2", "B1"}))
        self.assertIsNone(plan("A1", "E1", blocked={"E1"}))
        self.assertEqual(len(plan("A1", "E1")) - 1, 4)

    def test_reject_invalid_cells(self):
        with self.assertRaises(ValueError):
            plan("B3", "K4")
        with self.assertRaises(ValueError):
            plan("A4", "L4")
        with self.assertRaises(ValueError):
            plan(blocked={"A0"})


if __name__ == "__main__":
    unittest.main()
