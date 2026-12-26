# Warehouse Rover · Motion and maps in Python

## Explore the warehouse

The simulated rover starts at **A4 facing east**. Its dock is **K4**. Before running the example, predict what happens if the rover turns north and drives one metre from A4. What changes if it starts one cell farther east at B4?

![Warehouse grid with the rover at A4 and dock at K4. Shelves fill B2 through D3, F2 through J3, B5 through D6 and F5 through J6.](./warehouse.svg)

Download [warehouse.py](./warehouse.py) and [test_warehouse.py](./test_warehouse.py) into the same folder. Run the following commands there with Python 3.8 or newer. All examples use the standard library.

```sh
python warehouse.py
python -m unittest -v test_warehouse
```

<details>
<summary>Check the two northbound moves</summary>

```text
45 open cells, 32 shelf cells
Start at A4 facing E. Dock at K4.
North from A4: reached A3
North from B4: B3 is not an open neighbour of B4
```

Turning in place costs zero moves at either location. From A4, the rover can enter A3. From B4, a shelf occupies B3. A rejected move raises `ValueError` and leaves the rover where it was.

</details>

### Connect the grid to the motion model

Each move goes forward one metre between cell centres. Cells must share an edge. Columns A to K run west to east, and rows 1 to 7 run north to south. The centre of A4 is the origin. Moving north **decreases the row number** but **increases y** in the motion model.

Try this in a Python shell. Each command returns a new rover state.

```python
from warehouse import Rover, centre, neighbours

rover = Rover().move("B4")
print(neighbours(rover.cell))  # {'C4': 'E', 'A4': 'W'}
rover = rover.turn("W").move("A4").turn("N").move("A3")
print(rover.cell, centre(rover.cell), rover.moves)  # A3 (0, 1) 3
```

The rover travelled 3 m but ended just 1 m from its start. Which two moves cancelled each other out?

## Simulate continuous motion

**How can a rover travel 6.28 m and finish only 4 m to the right of its start?** Run the same quarter turn in Python and in the [Robot Motion Lab](../README.md#predict-a-quarter-turn). The model assumes a flat floor, constant speeds during each command and no wheel slip.

### Run the example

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

### Turn, then drive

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

### How the model handles curves

The straight line joining the endpoints of the quarter turn is called the **chord**. It points along the rover’s heading halfway through the turn. If `h` is half the signed turn angle in radians, the chord length is the arc length multiplied by `sin(h) / h`. As the turn gets smaller this factor approaches 1, so the code uses the distance directly when `h` is zero.

The lab previews one turn or eight seconds of straight travel. The Python function `advance` runs for the duration you supply. Keep the pose values at full precision between commands and round only when displaying them.
