"""Check the simulated motion against the discrete warehouse grid."""

import math
import unittest

from delivery import closing_aisle, drive, replan, sense_ahead
from planner import plan
from warehouse import DOCK, FLOOR, Rover, centre


class DeliveryTests(unittest.TestCase):
    def test_open_aisle_to_dock(self):
        steps = list(drive(plan()))
        self.assertEqual([s.rover.cell for s in steps], [c + "4" for c in "ABCDEFGHIJK"])
        finish = steps[-1]
        self.assertEqual(finish.rover.cell, DOCK)
        self.assertEqual(finish.rover.moves, 10)
        self.assertEqual(finish.seconds, 10)
        self.assertEqual((finish.pose.x_m, finish.pose.y_m), (10, 0))

    def test_paths_stay_on_floor_and_turn_at_centres(self):
        # Include a shelf detour, a reversal and travel in both vertical directions.
        for start, goal in [("A4", "K4"), ("A2", "E2"), ("K4", "A4"), ("E7", "E1")]:
            with self.subTest(start=start, goal=goal):
                path = plan(start, goal)
                steps = list(drive(path))
                distance = 0
                for step in steps:
                    self.assertIn(step.rover.cell, FLOOR)
                    x, y = centre(step.rover.cell)
                    self.assertAlmostEqual(step.pose.x_m, x)
                    self.assertAlmostEqual(step.pose.y_m, y)
                for a, b in zip(steps, steps[1:]):
                    dx = b.pose.x_m - a.pose.x_m
                    dy = b.pose.y_m - a.pose.y_m
                    if b.event == "turn":
                        self.assertEqual(a.rover.moves, b.rover.moves)
                        self.assertEqual((dx, dy), (0, 0))
                        angle = abs(b.pose.heading_rad - a.pose.heading_rad)
                        self.assertGreater(angle, 0)
                        self.assertLessEqual(angle, math.pi)
                        self.assertAlmostEqual(b.seconds - a.seconds, angle)
                    else:
                        self.assertEqual(b.event, "move")
                        self.assertEqual(a.pose.heading_rad, b.pose.heading_rad)
                        self.assertAlmostEqual(abs(dx) + abs(dy), 1)
                        distance += math.hypot(dx, dy)
                self.assertEqual(steps[-1].rover.cell, goal)
                self.assertAlmostEqual(distance, len(path) - 1)

    def test_reject_empty_route_shelf_and_jump(self):
        for path in ([], ["B4", "B3"], ["A4", "C4"]):
            with self.subTest(path=path), self.assertRaises(ValueError):
                list(drive(path))

    def test_sensor_sees_only_one_cell_in_front(self):
        rover = Rover("E4", "E")
        self.assertIsNone(sense_ahead(rover, {"D4", "G4", "E3", "E5"}))
        self.assertEqual(sense_ahead(rover, {"F4"}), "F4")
        self.assertEqual(sense_ahead(rover.turn("N"), {"E3", "F4"}), "E3")

    def test_obstacle_appears_after_four_moves_and_stops_before_entry(self):
        self.assertNotIn("F4", closing_aisle(3))
        self.assertIn("F4", closing_aisle(4))
        steps = list(drive(plan(), obstacles_at=closing_aisle))
        self.assertEqual(
            [s.rover.cell for s in steps], ["A4", "B4", "C4", "D4", "E4", "E4"]
        )
        arrival, stop = steps[-2:]
        self.assertEqual((stop.event, stop.obstacle), ("stop", "F4"))
        self.assertEqual(stop.rover, Rover("E4", "E", 4))
        self.assertEqual(stop.pose, arrival.pose)
        self.assertEqual((stop.pose.x_m, stop.pose.y_m, stop.seconds), (4, 0, 4))

    def test_sensor_checks_the_new_heading_before_driving(self):
        steps = list(drive(["A4", "A3"], obstacles_at=lambda moves: {"A3"}))
        self.assertEqual([s.event for s in steps], ["start", "turn", "stop"])
        self.assertEqual(steps[-1].rover, Rover("A4", "N", 0))

    def test_detour_continues_from_sensor_stop(self):
        stop = list(drive(plan(), obstacles_at=closing_aisle))[-1]
        decision, *steps = replan(stop)
        self.assertEqual(decision.event, "replan")
        self.assertEqual(decision.rover, stop.rover)
        self.assertEqual(decision.pose, stop.pose)
        self.assertEqual(decision.seconds, stop.seconds)

        moves = [s for s in steps if s.event == "move"]
        self.assertEqual(len(moves), 12)
        self.assertEqual(decision.route, ("E4",) + tuple(s.rover.cell for s in moves))
        self.assertEqual([s.rover.moves for s in moves], list(range(5, 17)))
        self.assertNotIn("F4", decision.route)
        self.assertTrue({"F1", "F7"}.intersection(decision.route))
        for step in steps:
            x, y = centre(step.rover.cell)
            self.assertAlmostEqual(step.pose.x_m, x)
            self.assertAlmostEqual(step.pose.y_m, y)
        self.assertEqual(steps[-1].rover.cell, DOCK)
        # Three quarter turns at 1 rad/s, plus 16 metres at 1 m/s.
        self.assertAlmostEqual(steps[-1].seconds, 16 + 3 * math.pi / 2)

    def test_each_outer_aisle_can_carry_the_detour(self):
        stop = list(drive(plan(), obstacles_at=closing_aisle))[-1]
        for closed, crossing in [("F1", "F7"), ("F7", "F1")]:
            with self.subTest(closed=closed):
                steps = list(replan(stop, map_update={closed}))
                cells = [s.rover.cell for s in steps]
                self.assertIn(crossing, cells)
                self.assertNotIn(closed, cells)
                self.assertNotIn("F4", cells)
                self.assertEqual((cells[-1], steps[-1].rover.moves), (DOCK, 16))

    def test_sealed_map_stays_at_e4_without_a_sensor_trigger(self):
        arrival = next(s for s in drive(plan()) if s.rover.moves == 4)
        self.assertIsNone(arrival.obstacle)
        steps = list(replan(arrival, map_update={"F1", "F4", "F7"}))
        self.assertEqual([s.event for s in steps], ["no_route"])
        self.assertEqual(steps[0].rover, Rover("E4", "E", 4))
        self.assertEqual(steps[0].pose, arrival.pose)
        self.assertEqual(steps[0].seconds, 4)
        self.assertEqual(steps[0].route, ())


if __name__ == "__main__":
    unittest.main()
