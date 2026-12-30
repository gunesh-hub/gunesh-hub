# Robot Motion Lab

**What changes when a robot turns twice as fast?** Predict the result, run the simulation, then compare two paths on the same grid.

## Run it offline

1. Open [index.html](./index.html) on GitHub and select **Download raw file** near the top of the file.
2. Open the downloaded HTML file in a browser. All the code is in that one file.
3. Select **Run** to watch the robot complete a turn. Use **Pause** to inspect its position.

No installation, account or internet connection is needed once the file is saved. The lab simulates motion without connecting to a physical robot.

Want to see the robot navigate a warehouse? [Replay a delivery offline](./warehouse-rover/README.md#inspect-the-detour-offline) and inspect the moment a crate blocks the route.

## Try a comparison

Start at 1 m/s and 0.5 rad/s. Select **Save path**, then set the turn rate to 1 rad/s. Press **Run**. Both robots start together. The orange ring follows the saved path along the dashed line. The white robot follows the green line.

| Forward speed | Turn rate | Path | Time for one full turn |
| --- | --- | --- | --- |
| 1 m/s | 0.5 rad/s | 2 m radius, left | 12.57 s |
| 1 m/s | 1 rad/s | 1 m radius, left | 6.28 s |
| 1 m/s | −0.25 rad/s | 4 m radius, right | 25.13 s |
| 1 m/s | 0 rad/s | 8 m straight in the preview | No turn |
| 0 m/s | 1 rad/s | Spin in place | 6.28 s |

Each robot stops after one full turn or eight seconds of straight travel. The clock keeps going until both finish. When the two runs have different lengths, **Jump to first finish** pauses the clock at the earlier finish time.

The view fits both paths, so check the scale bar when comparing sizes. Changing either slider rewinds both robots. The saved path lasts until you clear it, reset the experiment or close or reload the page.

## Same circle, different speeds

1. Select **Reset experiment**, then **Save path** to keep the original 1 m/s and 0.5 rad/s settings.
2. Double **both** speeds to 2 m/s and 1 rad/s. The paths overlap. Where will the orange ring be when the white robot returns to the start?
3. Select **Jump to first finish** to check your prediction. Select **Resume** to watch the rest.

<details>
<summary>Check your prediction</summary>

Both circles have a radius of **2 m** because 1 ÷ 0.5 and 2 ÷ 1 give the same result. The white robot finishes in **6.28 s**. In that time the saved robot turns through half a circle, so the orange ring is **4 m** from the start, directly across the diameter. It finishes at **12.57 s**.

</details>

## Predict a quarter turn

A robot’s **pose** tells you where it is and which way it faces. Both robots start at (0, 0) facing right. Read **x** to the right and **y** upwards in metres. Heading starts at 0° and counts left turns as positive and right turns as negative. A full turn of 360° or −360° points right again.

1. Select **Reset experiment**. Keep the forward speed at 1 m/s throughout.
2. Set the turn rate to **1 rad/s** and select **Save path**. The orange ring will act as a timer.
3. Set the turn rate to **0.25 rad/s**. When the ring finishes one turn, how far will the white robot have turned? Predict its x, y and heading, then select **Jump to first finish**.
4. Change the turn rate to **−0.25 rad/s**. Which readings will change sign? Jump to the first finish again.

Try the [Warehouse Rover Python model](./warehouse-rover/) to reproduce both readings, then chain a turn and a straight drive. It uses only the Python standard library.

<details>
<summary>Check both poses at 6.28 seconds</summary>

| Robot | x | y | Heading |
| --- | ---: | ---: | ---: |
| White, turning left | 4 m | 4 m | 90° |
| White, turning right | 4 m | −4 m | −90° |
| Orange, in both runs | 0 m | 0 m | 360° |

The white robot turns at a quarter of the ring’s rate, so it traces a quarter of a circle with a radius of 4 m. In both runs it travels about 6.28 m along the arc and ends 4 m to the right of the start. Reversing the turn mirrors the path across the x-axis, so only y and heading change sign. The grid may rescale between runs, but the readings stay in metres and degrees.

</details>

## Why it works

Imagine a robot on a flat surface with no wheel slip. Its forward speed stays constant and so does the rate at which its heading changes. If it travels at speed **v** and turns at a nonzero rate **ω**, then

- The time for a full turn is **2π / |ω|** seconds.
- The distance travelled during that turn is **v × 2π / |ω|** metres.
- Dividing that distance by **2π** gives the radius **v / |ω|**.

**Next challenge** — Reset the experiment and save a path at 1.5 m/s and 0.75 rad/s. Can you make the white robot take three times as long as the orange ring to travel the same circle?

## Optional browser test

The [comparison test](./test_comparison.py) checks the markers and clock with each robot finishing first, then verifies the pose readings for left and right turns, straight travel and a spin in place. Run these commands from this folder in a Python virtual environment.

```sh
python -m pip install playwright
python -m playwright install chromium
python test_comparison.py
```

The test prints `Comparison checks passed` on success. The lab itself still runs from just the HTML file.
