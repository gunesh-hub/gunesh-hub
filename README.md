# Hi, I’m Gunesh 👋

I work on robotics and IoT projects with a focus on hands-on learning. In my workshops for engineering students, we predict what will happen, then test it together.

## Featured projects

**[Warehouse Rover · Offline robotics lab](https://github.com/gunesh-hub/gunesh-hub/tree/main/experiments/robot-motion/warehouse-rover)**

A crate blocks the aisle. Can the rover still reach the dock? [Download the demo](https://github.com/gunesh-hub/gunesh-hub/raw/main/experiments/robot-motion/warehouse-rover/warehouse-rover.zip), extract it and open `dashboard.html` to compare three simulated deliveries. No installation needed.

**[Chess Master · Chess analyser](https://github.com/gunesh-hub/gunesh-hub/tree/main/projects/chess-analyser)**

Where did a chess game turn? Replay a finished game with Stockfish 19, scan a board diagram or try a different move. The [four-move example](https://github.com/gunesh-hub/gunesh-hub/tree/main/projects/chess-analyser#try-a-four-move-game) shows how a bishop protects a checkmating queen.

## A 30-second robotics challenge

A simulated robot moves forward at **1 metre per second** while turning left at **0.5 radians per second**. It keeps both speeds constant and has plenty of space.

**Will it trace a straight line, a circle, or a spiral?**

<details>
<summary>Reveal the answer and try a follow-up</summary>

It traces a **circle with a radius of 2 metres**. The robot turns by the same amount for every metre it travels, so the curve stays the same.

Divide forward speed by turning speed to get the radius. Here that gives us 1 ÷ 0.5 = 2 metres.

Now double the turning speed to 1 radian per second. The robot covers half the distance in a full turn, so the new radius is **1 metre**.

</details>

<details>
<summary>Try the experiment in Python 3</summary>

Change the forward speed or add another turn rate to the list. Can you make the robot follow a circle with a radius of 4 metres?

```python
speed = 1.0  # metres per second, moving forward

for turn_rate in [0.5, 1.0, 0.0, -0.5]:  # radians per second
    if turn_rate == 0:
        print("Straight ahead")
    else:
        radius = speed / abs(turn_rate)
        turn = "left" if turn_rate > 0 else "right"
        print(f"Turning {turn} in a circle of radius {radius:g} m")
```

</details>

**[Open the Robot Motion Lab](https://github.com/gunesh-hub/gunesh-hub/tree/main/experiments/robot-motion)** to change the speeds, compare paths and test your prediction in a browser. No Python installation needed.

## What I’m exploring

- **ROS 2** · How a command sent by one program becomes motion in a simulator.
- **Electronics and IoT** · How to check a circuit in simulation before building a prototype.
- **Engineering education** · How to turn a workshop demo into an experiment students can repeat on their own.

Have a robotics question you’d like to test? [Suggest a workshop experiment](https://github.com/gunesh-hub/gunesh-hub/issues/new) and tell me what you expect to happen.
