# Robot Motion Lab

**What changes when a robot turns twice as fast?** Predict the result, run the simulation, then compare two paths on the same grid.

## Run it offline

1. Open [index.html](./index.html) on GitHub and select **Download raw file** near the top of the file.
2. Open the downloaded HTML file in a browser. All the code is in that one file.
3. Select **Run** to watch the robot complete a turn. Use **Pause** to inspect its position.

No installation, account or internet connection is needed once the file is saved. The lab simulates motion without connecting to a physical robot.

## Try a comparison

Start at 1 m/s and 0.5 rad/s. Select **Save path**, then set the turn rate to 1 rad/s. The dashed orange line keeps your first path visible. The green line shows the new path.

| Forward speed | Turn rate | Path | Time for one full turn |
| --- | --- | --- | --- |
| 1 m/s | 0.5 rad/s | 2 m radius, left | 12.57 s |
| 1 m/s | 1 rad/s | 1 m radius, left | 6.28 s |
| 1 m/s | −0.25 rad/s | 4 m radius, right | 25.13 s |
| 1 m/s | 0 rad/s | 8 m straight in the preview | No turn |
| 0 m/s | 1 rad/s | Spin in place | 6.28 s |

The view fits both paths, so check the scale bar when comparing sizes. Changing either slider restarts the simulation. The saved path lasts until you clear it, reset the experiment or close or reload the page.

## Why it works

Imagine a robot on a flat surface with no wheel slip. Its forward speed stays constant and so does the rate at which its heading changes. If it travels at speed **v** and turns at a nonzero rate **ω**, then

- The time for a full turn is **2π / |ω|** seconds.
- The distance travelled during that turn is **v × 2π / |ω|** metres.
- Dividing that distance by **2π** gives the radius **v / |ω|**.

**Next challenge** — Find two different speed settings that produce the same circle but take different amounts of time. Save one path and overlay the other to check your prediction.
