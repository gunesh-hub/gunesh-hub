# Warehouse Rover · Motion and maps in Python

**A crate blocks the shortest path to the dock. Can the rover still deliver?** Try three simulated deliveries on the same map, then step through the moment the routes diverge.

**[Download the offline ZIP](https://github.com/gunesh-hub/gunesh-hub/raw/main/experiments/robot-motion/warehouse-rover/warehouse-rover.zip)** · [Read the walkthrough](./START-HERE.txt) · [Compare the runs](#compare-the-three-missions)

Extract the ZIP and open **`warehouse-rover/dashboard.html`** in a browser. The walkthrough, screenshot, JSON logs, Python simulator and tests are included. Only the optional coding exercises need Python.

![Warehouse Rover paused at E4 after four moves. The dashed route turns north to cross at F1 around the blocked F4 cell.](./preview.png)

*At 4.000 simulated seconds the rover has a new route but still faces east. Which readings will change when you press Step?*

[Run a delivery](#run-a-delivery) and [compare two decisions at E4](#replan-at-e4). Then [replay the mission](#record-and-replay-a-mission) or try the [shortest versus fastest challenge](#can-eight-moves-beat-six).

## Inspect the detour offline

1. Open the extracted dashboard. For the browser demo alone, open [dashboard.html](./dashboard.html) on GitHub, select **Download raw file** and open the saved file locally. It embeds [all three simulated runs](#record-and-replay-a-mission).
2. Start with **Detour** selected and press **Play**. Use **Pause** at any time, or let the replay pause automatically at **E4**. The red crate occupies F4. The solid blue line shows the four metres already travelled.
3. Predict which way the rover will turn. Select **Back** once and then **Step** twice. Watch the dashed green route and the simulated clock.

<details>
<summary>Why did the route change without the clock moving?</summary>

The rover arrives, detects the crate and replans at **4.000 s**. The sensor stop cancels the straight route. The next event reveals a 12-move detour through F1. Step again to turn north. The clock advances to **5.571 s**, but the move count stays at four.

</details>

Press **Play** again to reach K4. Expect **16 moves** and **20.712 s** including three turns. The slider advances by event, so equal timestamps stay separate. **Jump to sensor stop** returns directly to the detection. **Reset** clears the trail and restores the initial plan.

### Compare the three missions

The buttons above the map show **final results**. Select a mission to start its replay at A4. The readings beside the map follow the selected event. In each run, use the jump button to inspect E4 at 4.000 s, then press **Step** once.

| Run | What changes on that step? | Final outcome | Moves | Collisions |
| --- | --- | --- | ---: | ---: |
| Clear | The rover enters F4. | Docked at K4 | 10 | 0 |
| Detour | A new route appears through F1. | Docked at K4 | 16 | 0 |
| Sealed | The planner reports no route after F1, F4 and F7 close. | Stopped at E4 | 4 | 0 |

A collision counts only when a move enters a shelf or a cell already closed at that point in the log. Detecting F4 from E4 costs no moves and causes no collision. The sealed run has the fewest moves because it never delivers the load.

**Why does the detour take 10.712 extra seconds for just six extra metres?** Count the turns in the replay. At 1 m/s the extra travel takes 6 s. Three quarter turns at 1 rad/s add 3 × π/2 ≈ 4.712 s.

To check the dashboard from a full project copy, follow the [browser test setup](../README.md#optional-browser-test) to install Playwright and Chromium, then run `python test_dashboard.py` from this folder. The [test](./test_dashboard.py) compares all 40 browser frames with fresh Python runs, verifies the embedded logs and checks both valid and deliberately invalid moves to test the collision counter.

<details>
<summary>Rebuild the ZIP and preview from a repository copy</summary>

With Playwright and Chromium installed as above, run these commands from the Warehouse Rover folder. Choose a new output directory for each build.

```sh
python -m unittest -q
python test_dashboard.py
python package_demo.py demo-build
```

The [packaging script](./package_demo.py) checks a standalone copy of the HTML in an offline browser. It compares the three replays with fresh simulations and captures the detour immediately after replanning. The output folder contains `preview.png` and `warehouse-rover.zip`. The ZIP includes the same preview and only the files named in the script.

</details>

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

## Run a delivery

The rover plans a trip from A4 to K4 while row 4 is clear. In the second run, a crate appears at F4 just after the fourth move. The sensor can see only one cell ahead. **Where should the rover stop?**

Use Python 3.8 or newer in this directory. If downloading individual files, save [delivery.py](./delivery.py), [planner.py](./planner.py), [warehouse.py](./warehouse.py) and [motion.py](./motion.py) together. Run the demo offline with no extra packages.

```sh
python delivery.py
```

<details>
<summary>Check the delivery and the two decisions at E4</summary>

```text
A* route: A4 B4 C4 D4 E4 F4 G4 H4 I4 J4 K4
Clear: Arrived at K4 after 10 moves
Blocked: Stopped at E4 after 4 moves
Sensor detected F4 one cell ahead
Detour: 12 more moves to K4 (16 total)
Sealed: No route from E4 (4 total)
```

The route lists 11 cells including the start, so it takes 10 moves. The rover turns at cell centres at 1 rad/s and travels at 1 m/s. Each turn takes time but adds no distance. Before each metre of travel, the simulation checks the cell in front. At E4 the sensor detects the crate, so the rover stays at (4 m, 0 m). This model assumes an instantaneous stop at the cell centre.

</details>

### Replan at E4

Trace column F on the floor plan. Shelves leave just three crossings open at F1, F4 and F7.

- **Sensor stop.** The rover detects the crate at F4. A* starts again from E4. Either outer aisle takes 3 moves to reach, 6 moves east to column K and 3 moves back to row 4. That gives **4 + 12 = 16 moves**. The turns take time but add no moves.
- **Map update.** In a separate run, the rover receives a map closing F1, F4 and F7 as it reaches E4. The one-cell sensor cannot see those distant crossings. With all three closed, A* returns no route. The rover stays at E4 after **4 moves**.

Try closing F1 as well as the detected F4. Which crossing does the rover use? Run this in a Python shell from the same folder.

```python
from delivery import closing_aisle, drive, replan
from planner import plan

stop = list(drive(plan(), obstacles_at=closing_aisle))[-1]
steps = list(replan(stop, map_update={"F1"}))
print(steps[0].event, " ".join(steps[0].route))
print(steps[-1].rover.moves)
```

Expect the route to include **F7** and the counter to read **16**. Change `{"F1"}` to `{"F7"}` to force the other detour. Try `{"F1", "F7"}` to see `no_route` and **4**. Each call to `replan` keeps the original pose, clock and move count. It assumes the reported closures stay fixed for the rest of that trip.

### Why A* chooses this route

A* gives each candidate a score equal to **moves already taken + estimated moves remaining**. The estimate is the Manhattan distance, the sum of horizontal and vertical gaps in cells. One move can close at most one unit of that gap. From A4 to K4 the gap is 10 and the open aisle achieves it.

Now try a different pair in a Python shell. Can the rover close a four-cell gap in four moves when a shelf is in the way?

```python
from planner import manhattan, plan

route = plan("A2", "E2")
print(manhattan("A2", "E2"), len(route) - 1)  # 4 6
```

The rover must leave row 2 and come back. Those two extra moves explain why the estimate can be lower than the true cost.

To verify the results, put [test_planner.py](./test_planner.py) and [test_delivery.py](./test_delivery.py) alongside the four demo files. Run `python -m unittest -v test_planner test_delivery`. The planner tests compare A* with breadth-first search for all 45 × 45 start and goal pairs. The delivery tests check turns, travel, the sensor stop, both detours and the sealed map.

### Can eight moves beat six?

Start at **B1 facing east** and finish at **C4**. The shelf directly below B1 forces a choice. Reverse towards A1 or keep driving east towards E1? Predict which route arrives first. Either final heading is allowed.

From the extracted ZIP or this source folder, run [fastest.py](./fastest.py) with Python 3.8 or newer. It uses the same simulator as the delivery example.

```sh
python fastest.py
```

<details>
<summary>Compare the routes and account for every second</summary>

```text
Fewest moves: B1 A1 A2 A3 A4 B4 C4
  6 moves, 6.283 s turning, 12.283 s total
Least time: B1 C1 D1 E1 E2 E3 E4 D4 C4
  8 moves, 3.142 s turning, 11.142 s total
```

The rover drives at 1 m/s and turns at 1 rad/s. The short route starts with a half turn, then needs two quarter turns. Its total time is **6 + 2π seconds**. The longer route needs just two quarter turns, taking **8 + π seconds**. Saving π seconds of turning more than pays for two extra metres of travel.

The original A* planner minimises moves. Here Dijkstra’s algorithm minimises simulated seconds. The important change is what the planner tracks. Reaching the same cell facing north or east gives different costs for the next move, so it keeps a separate arrival time for each **(cell, heading)** pair.

</details>

**Try a new constraint.** Suppose the rover must finish facing east. The short route already does. The eight-move route ends facing west. Add a final half turn to its time by hand. Which of the two routes wins now?

Run `python -m unittest -v test_fastest` to [check the planner](./test_fastest.py). On this small floor the test can enumerate every path that visits each cell at most once. It compares the best time with the simulated drive for all 45 × 45 open start and goal pairs.

## Record and replay a mission

**What happens at exactly 4 seconds?** Put [mission_log.py](./mission_log.py) beside the four [delivery files](#run-a-delivery). From that folder, record a simulated trip and replay the saved JSON offline.

```sh
python mission_log.py record detour detour.json
python mission_log.py replay detour.json
```

The recorder creates a new file. If that name already exists, choose another name for both commands. Look for these three consecutive lines in the replay.

```text
 4.000 s  E4  move
 4.000 s  E4  stop  closed F4
 4.000 s  E4  replan  E4 E3 E2 E1 F1 G1 H1 I1 J1 K1 K2 K3 K4
```

The rover arrives at E4, detects F4 and replaces the route. Sensing and planning take zero simulated time. The next turn takes about 1.571 seconds. **Keep events in array order.** Using the timestamp as a dictionary key would overwrite the first two events and hide the stop.

Open the saved examples below or try each mission name with a fresh filename. Times include turns.

| Mission | Events | Final cell | Moves | Simulated time |
| --- | ---: | --- | ---: | ---: |
| [`clear`](./logs/clear.json) | 11 | K4 | 10 | 10.000 s |
| [`detour`](./logs/detour.json) | 22 | K4 | 16 | 20.712 s |
| [`sealed`](./logs/sealed.json) | 7 | E4 | 4 | 4.000 s |

### Read the JSON

Version 1 stores a mission name and an ordered `events` array. Each event records simulated `seconds`, the event name, cell, facing, move count and pose in metres and radians. The recorder rounds readings to nine decimal places. There are no wall-clock timestamps.

- `start` and `replan` supply a route including the current cell. Each `move` consumes one edge. A `turn` keeps the same cell.
- `stop` reports the sensor reading in `closed`. In the sealed mission, `map_update` reports all three closures instead. Both invalidate the old route. A `no_route` event ends the trip in place.

Replay follows the recorded decisions without running A* again. It checks each pose and time against the grid and motion rules, then returns one frame per event with the remaining route and known closures. Try this in a Python shell after recording the detour.

```python
import json
from pathlib import Path
from mission_log import replay

frames = replay(json.loads(Path("detour.json").read_text(encoding="utf-8")))
for frame in frames:
    if frame["seconds"] == 4:
        print(frame["event"], frame["closed"], frame["route"][:2])
```

```text
move [] ['E4', 'F4']
stop ['F4'] []
replan ['F4'] ['E4', 'E3']
```

To compare each replayed frame with the live simulation, save [test_mission_log.py](./test_mission_log.py) in the same folder and run `python -m unittest -v test_mission_log`.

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
