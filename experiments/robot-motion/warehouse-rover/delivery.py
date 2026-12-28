"""Turn a planned sequence of warehouse cells into simulated motion."""

from dataclasses import dataclass
from math import copysign, pi, tau
from typing import Callable, Collection, Iterator, Optional, Sequence, Tuple

from motion import Pose, advance
from planner import plan
from warehouse import Rover, centre, neighbours


HEADING = {"E": 0.0, "N": pi / 2, "W": pi, "S": -pi / 2}


@dataclass(frozen=True)
class Step:
    event: str
    rover: Rover
    pose: Pose
    seconds: float
    obstacle: Optional[str] = None
    route: Tuple[str, ...] = ()  # Only start and replan announce a route.


def clear_aisle(moves: int) -> Collection[str]:
    return ()


def closing_aisle(moves: int) -> Collection[str]:
    """The aisle changes only after the fourth completed move."""
    return ("F4",) if moves >= 4 else ()


def sense_ahead(rover: Rover, occupied: Collection[str]) -> Optional[str]:
    """Detect an obstacle only in the open map cell directly in front."""
    for cell, direction in neighbours(rover.cell).items():
        if direction == rover.facing and cell in occupied:
            return cell
    return None


def drive(
    path: Sequence[str], *, obstacles_at: Callable[[int], Collection[str]] = clear_aisle
) -> Iterator[Step]:
    """Start facing east. Turn at 1 rad/s and drive at 1 m/s."""
    if not path:
        raise ValueError("A route needs a starting cell")
    rover = Rover(path[0])
    pose = Pose(*centre(rover.cell))
    start = Step("start", rover, pose, 0.0, route=tuple(path))
    yield start
    yield from _follow(start, start.route[1:], obstacles_at)


def replan(current: Step, *, map_update: Collection[str] = ()) -> Iterator[Step]:
    """Plan once from the current state. Closures stay fixed for this leg."""
    closed = frozenset(map_update)
    if current.obstacle is not None:
        closed = closed.union([current.obstacle])

    path = plan(current.rover.cell, blocked=closed)
    if path is None:
        yield Step("no_route", current.rover, current.pose, current.seconds)
        return

    yield Step("replan", current.rover, current.pose, current.seconds, route=tuple(path))
    yield from _follow(current, path[1:], lambda moves: closed)


def _follow(
    current: Step, targets: Sequence[str], obstacles_at: Callable[[int], Collection[str]]
) -> Iterator[Step]:
    """Continue without resetting the heading, move count or simulated clock."""
    rover, pose, seconds = current.rover, current.pose, current.seconds
    for target in targets:
        facing = neighbours(rover.cell).get(target)
        if facing is None:
            raise ValueError(f"Invalid step from {rover.cell} to {target}")

        if facing != rover.facing:
            # Take the shorter turn while keeping the motion model's accumulated angle.
            angle = (HEADING[facing] - pose.heading_rad + pi) % tau - pi
            pose = advance(
                pose, speed_m_s=0, turn_rad_s=copysign(1, angle), seconds=abs(angle)
            )
            seconds += abs(angle)
            rover = rover.turn(facing)
            yield Step("turn", rover, pose, seconds)

        # Sense after turning and before changing either the cell or the pose.
        obstacle = sense_ahead(rover, obstacles_at(rover.moves))
        if obstacle is not None:
            yield Step("stop", rover, pose, seconds, obstacle)
            return

        rover = rover.move(target)
        pose = advance(pose, speed_m_s=1, turn_rad_s=0, seconds=1)
        seconds += 1
        yield Step("move", rover, pose, seconds)


def demo():
    path = plan()
    if path is None:
        print("No route to the dock")
        return
    print("A* route:", " ".join(path))
    clear = list(drive(path))
    stop = list(drive(path, obstacles_at=closing_aisle))[-1]
    for label, finish in [("Clear", clear[-1]), ("Blocked", stop)]:
        outcome = "Stopped" if finish.event == "stop" else "Arrived"
        print(f"{label}: {outcome} at {finish.rover.cell} after {finish.rover.moves} moves")
        if finish.obstacle:
            print(f"Sensor detected {finish.obstacle} one cell ahead")

    # The second scenario branches from the clear run, before any sensor stop.
    arrival = next(step for step in clear if step.rover.cell == "E4")
    for label, current, update in [
        ("Detour", stop, ()),
        ("Sealed", arrival, ("F1", "F4", "F7")),
    ]:
        finish = list(replan(current, map_update=update))[-1]
        end = finish.rover
        if finish.event == "no_route":
            print(f"{label}: No route from {end.cell} ({end.moves} total)")
        else:
            extra = end.moves - current.rover.moves
            print(f"{label}: {extra} more moves to {end.cell} ({end.moves} total)")


if __name__ == "__main__":
    demo()
