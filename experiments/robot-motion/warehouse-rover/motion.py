"""Simulate one constant-speed command at a time on a flat floor."""

from dataclasses import dataclass
from math import cos, degrees, isfinite, sin, tau


@dataclass(frozen=True)
class Pose:
    """Position in metres and accumulated heading in radians, positive left."""

    x_m: float = 0.0
    y_m: float = 0.0
    heading_rad: float = 0.0  # Facing along the positive x-axis.


def advance(start: Pose, *, speed_m_s: float, turn_rad_s: float, seconds: float) -> Pose:
    """Return the new pose after holding both speeds constant for this interval."""
    values = (start.x_m, start.y_m, start.heading_rad, speed_m_s, turn_rad_s, seconds)
    if not all(isfinite(value) for value in values) or seconds < 0:
        raise ValueError("Use finite values and a non-negative duration")

    turn = turn_rad_s * seconds
    distance = speed_m_s * seconds
    # The chord between the endpoints lies along the midpoint heading.
    # sin(h) / h approaches 1 for straight travel, even for very small turns.
    half = turn / 2
    chord = distance if half == 0 else distance * (sin(half) / half)
    bearing = start.heading_rad + half
    return Pose(
        start.x_m + chord * cos(bearing),
        start.y_m + chord * sin(bearing),
        start.heading_rad + turn,
    )


def demo():
    for label, rate in [("Left", 0.25), ("Right", -0.25)]:
        end = advance(Pose(), speed_m_s=1, turn_rad_s=rate, seconds=tau)
        print(f"{label}: x={end.x_m:.2f} m, y={end.y_m:.2f} m, "
              f"heading={degrees(end.heading_rad):.1f} deg")


if __name__ == "__main__":
    demo()
