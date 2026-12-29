"""Check the JSON round trip against the live simulated deliveries."""

import json
import unittest
from dataclasses import replace
from unittest.mock import patch

from delivery import closing_aisle, drive, replan
from mission_log import encode, record, replay
from planner import plan


class MissionLogTests(unittest.TestCase):
    def test_every_frame_matches_the_simulator(self):
        path = plan()
        clear = list(drive(path))
        stopped = list(drive(path, obstacles_at=closing_aisle))
        detour = stopped + list(replan(stopped[-1]))
        arrival = clear[4]
        sealed = clear[:5] + [replace(arrival, event="map_update")]
        sealed.extend(replan(arrival, map_update={"F1", "F4", "F7"}))

        for name, live in [("clear", clear), ("detour", detour), ("sealed", sealed)]:
            with self.subTest(mission=name):
                saved = encode(record(name))
                self.assertEqual(encode(record(name)), saved)
                with patch("mission_log.plan") as planner, patch("mission_log.drive") as driver:
                    frames = replay(json.loads(saved))
                    planner.assert_not_called()
                    driver.assert_not_called()
                self.assertEqual(len(frames), len(live))
                for frame, step in zip(frames, live):
                    self.assertEqual(frame["event"], step.event)
                    self.assertEqual(frame["cell"], step.rover.cell)
                    self.assertEqual(frame["facing"], step.rover.facing)
                    self.assertEqual(frame["moves"], step.rover.moves)
                    self.assertAlmostEqual(frame["seconds"], step.seconds)
                    for key in ("x_m", "y_m", "heading_rad"):
                        self.assertAlmostEqual(frame["pose"][key], getattr(step.pose, key))
                    if step.route:
                        self.assertEqual(frame["route"], list(step.route))

    def test_detour_keeps_three_distinct_frames_at_four_seconds(self):
        log = record("detour")
        before = encode(log)
        frames = replay(log)
        self.assertEqual(encode(log), before)
        at_four = [f for f in frames if f["seconds"] == 4]
        self.assertEqual([f["event"] for f in at_four], ["move", "stop", "replan"])
        arrival, stop, decision = at_four
        self.assertEqual(arrival["closed"], [])
        self.assertEqual(arrival["route"][:2], ["E4", "F4"])
        self.assertEqual(stop["closed"], ["F4"])
        self.assertEqual(stop["route"], [])
        self.assertEqual(len(decision["route"]), 13)
        for frame in frames[6:]:
            self.assertEqual(frame["closed"], ["F4"])
            self.assertNotIn("F4", frame["route"])
            self.assertEqual(frame["route"][0], frame["cell"])
            self.assertEqual(len(frame["route"]) - 1, 16 - frame["moves"])

    def test_map_update_cancels_the_route_at_e4(self):
        frames = replay(json.loads(encode(record("sealed"))))
        self.assertEqual([f["event"] for f in frames[-2:]], ["map_update", "no_route"])
        for frame in frames[-2:]:
            self.assertEqual(frame["closed"], ["F1", "F4", "F7"])
            self.assertEqual(frame["route"], [])
            self.assertEqual((frame["cell"], frame["moves"], frame["seconds"]), ("E4", 4, 4))

    def test_reject_inconsistent_log(self):
        for key, bad in [("cell", "A4"), ("seconds", 0), ("moves", 20), ("facing", "W")]:
            with self.subTest(field=key), self.assertRaises(ValueError):
                log = record("clear")
                log["events"][1][key] = bad
                replay(log)
        log = record("detour")
        log["events"][6]["route"] = [c + "4" for c in "EFGHIJK"]
        with self.assertRaises(ValueError):
            replay(log)
        log = record("detour")
        log["events"][7]["pose"]["heading_rad"] = 0
        with self.assertRaises(ValueError):
            replay(log)
        log = record("sealed")
        log["events"][5]["closed"] = ["F4"]
        with self.assertRaises(ValueError):
            replay(log)
        log = record("sealed")
        log["events"].pop()
        with self.assertRaises(ValueError):
            replay(log)


if __name__ == "__main__":
    unittest.main()
