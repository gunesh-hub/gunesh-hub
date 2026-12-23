"""Run with python -m unittest -v test_motion from this directory."""

import math
import unittest

from motion import Pose, advance


class MotionTests(unittest.TestCase):
    def assert_pose(self, actual, x, y, heading):
        self.assertAlmostEqual(actual.x_m, x, delta=1e-12)
        self.assertAlmostEqual(actual.y_m, y, delta=1e-12)
        self.assertAlmostEqual(actual.heading_rad, heading, delta=1e-12)

    def test_quarter_turns_match_the_lab(self):
        for sign in (1, -1):
            with self.subTest(sign=sign):
                end = advance(Pose(), speed_m_s=1, turn_rad_s=sign * 0.25, seconds=math.tau)
                self.assert_pose(end, 4, sign * 4, sign * math.pi / 2)

    def test_straight_travel(self):
        end = advance(Pose(), speed_m_s=1, turn_rad_s=0, seconds=8)
        self.assert_pose(end, 8, 0, 0)

    def test_spin_then_drive_from_a_nonzero_position(self):
        start = Pose(2, 3, 0)
        south = advance(start, speed_m_s=0, turn_rad_s=-math.pi / 2, seconds=1)
        self.assert_pose(south, 2, 3, -math.pi / 2)
        end = advance(south, speed_m_s=1, turn_rad_s=0, seconds=2)
        self.assert_pose(end, 2, 1, -math.pi / 2)

    def test_two_arcs_keep_the_accumulated_heading(self):
        north = advance(Pose(), speed_m_s=1, turn_rad_s=0.25, seconds=math.tau)
        west = advance(north, speed_m_s=1, turn_rad_s=0.25, seconds=math.tau)
        self.assert_pose(west, 0, 8, math.pi)

    def test_full_lap_returns_to_start_with_one_turn(self):
        end = advance(Pose(), speed_m_s=1, turn_rad_s=1, seconds=math.tau)
        self.assert_pose(end, 0, 0, math.tau)

    def test_almost_straight_preserves_small_sideways_motion(self):
        end = advance(Pose(), speed_m_s=1, turn_rad_s=1e-9, seconds=1)
        self.assert_pose(end, 1, 5e-10, 1e-9)

    def test_zero_duration_leaves_pose_unchanged(self):
        start = Pose(1, -2, 0.5)
        self.assertEqual(advance(start, speed_m_s=2, turn_rad_s=1, seconds=0), start)

    def test_invalid_durations(self):
        for duration in (-1, math.nan, math.inf):
            with self.subTest(seconds=duration), self.assertRaises(ValueError):
                advance(Pose(), speed_m_s=1, turn_rad_s=0, seconds=duration)


if __name__ == "__main__":
    unittest.main()
