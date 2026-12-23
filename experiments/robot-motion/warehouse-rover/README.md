# Warehouse Rover · Motion in Python

**How can a rover travel 6.28 m and finish only 4 m to the right of its start?** Run the same quarter turn in Python and in the [Robot Motion Lab](../README.md#predict-a-quarter-turn). The model assumes a flat floor, constant speeds during each command and no wheel slip.

## Run the example

Download [motion.py](./motion.py) and [test_motion.py](./test_motion.py) into the same folder, or open this directory in a local copy of the repository. From that folder, run these commands with Python 3.8 or newer. No external packages are needed.

```sh
python motion.py
python -m unittest -v test_motion
```

The first command prints both endpoints. The second runs the tests.

```text
Left: x=4.00 m, y=4.00 m, heading=90.0 deg
Right: x=4.00 m, y=-4.00 m, heading=-90.0 deg
```

To check the numbers in the lab, save a path at 1 m/s and 1 rad/s. Keep the speed at 1 m/s, set the turn rate to 0.25 rad/s and select **Jump to first finish**. Repeat at −0.25 rad/s. Compare the white robot with the two lines above.

The orange ring completes one lap in **2π seconds**. The timer rounds that to 6.28 s. Use `math.tau` in Python to keep the full precision. In that time the white robot turns through 0.25 × 2π = π/2 radians, or 90°, with a radius of 1 ÷ 0.25 = 4 m. Its path is an arc, so the 6.28 m travelled includes motion along both axes.

## Turn, then drive

A pose stores x and y in metres and heading in radians. Positive x points right and positive y points up. Heading starts at zero facing right and increases on left turns. It accumulates across commands, so a complete left turn reads 2π radians.

Try this in a Python shell from the same folder. The rover starts at (2, 3), turns right in place, then drives for two seconds. Which coordinate changes?

```python
from math import degrees, pi
from motion import Pose, advance

start = Pose(x_m=2, y_m=3, heading_rad=0)
south = advance(start, speed_m_s=0, turn_rad_s=-pi / 2, seconds=1)
end = advance(south, speed_m_s=1, turn_rad_s=0, seconds=2)
print(end.x_m, end.y_m, degrees(end.heading_rad))  # 2.0 1.0 -90.0
```

Each call returns a new pose. The first changes only the heading. Passing `south` into the next call makes the rover drive towards decreasing y. Try changing the sign of the turn rate. The final y should become 5 m.

## How the model handles curves

The straight line joining the endpoints of the quarter turn is called the **chord**. It points along the rover’s heading halfway through the turn. If `h` is half the signed turn angle in radians, the chord length is the arc length multiplied by `sin(h) / h`. As the turn gets smaller this factor approaches 1, so the code uses the distance directly when `h` is zero.

The lab previews one turn or eight seconds of straight travel. The Python function `advance` runs for the duration you supply. Keep the pose values at full precision between commands and round only when displaying them.
