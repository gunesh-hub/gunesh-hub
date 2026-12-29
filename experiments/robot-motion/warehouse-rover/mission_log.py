"""Record and replay the three simulated warehouse deliveries offline."""

import argparse
import json
from dataclasses import asdict
from math import isclose, pi, tau
from pathlib import Path

from delivery import HEADING, Step, clear_aisle, closing_aisle, drive, replan
from planner import plan
from warehouse import DOCK, FLOOR, Rover, centre, neighbours


SEALED = ("F1", "F4", "F7")
# Closures expected by the end of each exercise.
MISSIONS = {"clear": (), "detour": ("F4",), "sealed": SEALED}


def _event(step: Step) -> dict:
    """Keep full precision in the simulation. Round only the recorded readings."""
    event = {
        "event": step.event,
        "seconds": round(step.seconds, 9),
        "pose": {k: round(float(v), 9) for k, v in asdict(step.pose).items()},
        **asdict(step.rover),
    }
    if step.route:
        event["route"] = list(step.route)
    if step.obstacle:
        event["closed"] = [step.obstacle]
    return event


def record(mission: str) -> dict:
    """Run the simulator once. Array order breaks ties on the simulated clock."""
    if mission not in MISSIONS:
        raise ValueError("Unknown mission")
    path = plan()
    if path is None:
        raise ValueError("The starting map needs an open route")

    sensor = closing_aisle if mission == "detour" else clear_aisle
    events = []
    for step in drive(path, obstacles_at=sensor):
        events.append(_event(step))
        if step.event == "stop":
            events.extend(_event(s) for s in replan(step))
            break
        if mission == "sealed" and step.rover.cell == "E4":
            # An external map update can close cells beyond sensor range.
            events.append({**_event(step), "event": "map_update", "closed": list(SEALED)})
            events.extend(_event(s) for s in replan(step, map_update=SEALED))
            break
    return {"version": 1, "mission": mission, "events": events}


def encode(log: dict) -> str:
    """Stable UTF-8 text with no wall clock, host name or random IDs."""
    return json.dumps(log, sort_keys=True, indent=2, allow_nan=False) + "\n"


def _check_route(route, cell, closed):
    if not route or route[0] != cell or route[-1] != DOCK or closed.intersection(route):
        raise ValueError("Route must connect the rover to the dock on open cells")
    for a, b in zip(route, route[1:]):
        if b not in neighbours(a):
            raise ValueError(f"Invalid route edge {a} to {b}")


def _check_state(index, event, rover, seconds, heading):
    """Compare recorded readings with the grid and the two motion rates."""
    x, y = centre(rover.cell)
    pose = event["pose"]
    readings = (pose["x_m"], pose["y_m"], pose["heading_rad"], event["seconds"])
    expected = (x, y, heading, seconds)
    if any(event[k] != v for k, v in asdict(rover).items()):
        raise ValueError(f"Rover mismatch at event {index}")
    if not all(isclose(a, b, abs_tol=1e-8) for a, b in zip(readings, expected)):
        raise ValueError(f"Pose or time mismatch at event {index}")


def replay(log: dict) -> list:
    """Rebuild each frame from recorded decisions, without calling the planner."""
    if log["version"] != 1 or log["mission"] not in MISSIONS:
        raise ValueError("Unsupported mission log")
    frames = []
    rover = Rover()
    seconds = heading = 0.0
    closed = set()
    route = []
    previous = None
    for index, event in enumerate(log["events"]):
        kind = event["event"]
        if (index == 0) != (kind == "start"):
            raise ValueError("A log must start exactly once")
        if previous == "no_route" or rover.cell == DOCK:
            raise ValueError("Events after the end of the mission")

        if kind == "start" or (kind == "replan" and previous in ("stop", "map_update")):
            route = event["route"]
            _check_route(route, rover.cell, closed)
        elif kind in ("stop", "map_update") and route:
            changes = event["closed"]
            if not changes or not FLOOR.issuperset(changes) or rover.cell in changes:
                raise ValueError("Invalid map change")
            if kind == "stop":
                direction = neighbours(rover.cell)[route[1]]
                if changes != [route[1]] or direction != rover.facing:
                    raise ValueError("Sensor stop must identify the cell ahead")
            elif set(changes) != set(SEALED):
                raise ValueError("The sealed map must close all three crossings")
            closed.update(changes)
            route = []  # The old plan is invalid even before a replacement arrives.
        elif kind == "turn" and route:
            facing = neighbours(rover.cell)[route[1]]
            if rover.facing == facing:
                raise ValueError("Unexpected turn")
            angle = (HEADING[facing] - heading + pi) % tau - pi
            heading += angle
            seconds += abs(angle)
            rover = rover.turn(facing)
        elif kind == "move" and route:
            rover = rover.move(route[1])
            route = route[1:]
            seconds += 1
        elif kind == "no_route":
            if previous != "map_update":
                raise ValueError("Expected a sealed map before no_route")
        else:
            raise ValueError(f"Unexpected event {kind} at index {index}")

        _check_state(index, event, rover, seconds, heading)
        frames.append({**event, "route": route[:], "closed": sorted(closed)})
        previous = kind

    if rover.cell != DOCK and previous != "no_route":
        raise ValueError("Incomplete mission")
    if closed != set(MISSIONS[log["mission"]]):
        raise ValueError("Closures do not match the mission")
    return frames


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    save = commands.add_parser("record", help="Create a new JSON file")
    save.add_argument("mission", choices=tuple(MISSIONS))
    save.add_argument("path", type=Path)
    commands.add_parser("replay", help="Print the timeline").add_argument("path", type=Path)
    args = parser.parse_args()
    try:
        if args.command == "record":
            log = record(args.mission)
            payload = encode(log)
            replay(json.loads(payload))
            with args.path.open("x", encoding="utf-8", newline="\n") as stream:
                stream.write(payload)
            print(f"Recorded {len(log['events'])} events in {args.path}")
        else:
            frames = replay(json.loads(args.path.read_text(encoding="utf-8")))
            for frame in frames:
                detail = frame["event"]
                if detail in ("stop", "map_update"):
                    detail += "  closed " + " ".join(frame["closed"])
                elif detail in ("start", "replan"):
                    detail += "  " + " ".join(frame["route"])
                print(f"{frame['seconds']:6.3f} s  {frame['cell']}  {detail}")
            print(f"{frames[-1]['moves']} moves")
    except (OSError, ValueError, KeyError, TypeError, OverflowError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
