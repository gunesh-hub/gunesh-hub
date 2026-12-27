"""Turn a planned sequence of warehouse cells into simulated motion."""

from dataclasses import dataclass
from math import copysign, pi, tau
from typing import Callable, Collection, Iterator, Optional, Sequence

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
    seconds = 0.0
    yield Step("start", rover, pose, seconds)

    for target in path[1:]:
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
    for label, scenario in [("Clear", clear_aisle), ("Blocked", closing_aisle)]:
        finish = list(drive(path, obstacles_at=scenario))[-1]
        outcome = "Stopped" if finish.event == "stop" else "Arrived"
        print(f"{label}: {outcome} at {finish.rover.cell} after {finish.rover.moves} moves")
        if finish.obstacle:
            print(f"Sensor detected {finish.obstacle} one cell ahead")


if __name__ == "__main__":
    demo()
