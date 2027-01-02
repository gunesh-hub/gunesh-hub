"""Compare routes by elapsed time and by distance on the same warehouse map."""

from heapq import heappop, heappush
from math import tau
from typing import Iterable, List, Optional

from delivery import HEADING, drive
from planner import plan
from warehouse import DOCK, FLOOR, START, neighbours


def fastest(
    start: str = START, goal: str = DOCK, *, blocked: Iterable[str] = ()
) -> Optional[List[str]]:
    """Minimise drive() time, starting east and accepting any final heading."""
    if start not in FLOOR or goal not in FLOOR:
        raise ValueError("Start and goal must be floor cells")
    closed = frozenset(blocked)
    if not closed.issubset(FLOOR):
        raise ValueError("Only floor cells can be closed temporarily")
    if start in closed or goal in closed:
        return None

    # Dijkstra's algorithm. Arriving at one cell from two directions can
    # change the cost of the next move, so keep both states in the search.
    initial = (start, "E")
    best = {initial: 0.0}
    parent = {}
    frontier = [(0.0, initial)]
    while frontier:
        seconds, state = heappop(frontier)
        if seconds != best[state]:
            continue
        cell, facing = state
        if cell == goal:
            path = [cell]
            while state != initial:
                state = parent[state]
                path.append(state[0])
            return path[::-1]

        for target, direction in neighbours(cell).items():
            if target in closed:
                continue
            # Turn through the shorter angle at 1 rad/s, then drive 1 m at 1 m/s.
            gap = abs(HEADING[direction] - HEADING[facing])
            arrival = seconds + min(gap, tau - gap) + 1.0
            following = (target, direction)
            if following in best and best[following] <= arrival:
                continue
            best[following] = arrival
            parent[following] = state
            heappush(frontier, (arrival, following))
    return None


def demo():
    start, goal = "B1", "C4"
    for label, search in [("Fewest moves", plan), ("Least time", fastest)]:
        route = search(start, goal)
        if route is None:
            print(f"{label}: no route")
            continue
        # Measure both routes with the simulator, independently of the search.
        steps = list(drive(route))
        turning = sum(
            b.seconds - a.seconds for a, b in zip(steps, steps[1:]) if b.event == "turn"
        )
        finish = steps[-1]
        print(f"{label}: {' '.join(route)}")
        print(f"  {finish.rover.moves} moves, {turning:.3f} s turning, "
              f"{finish.seconds:.3f} s total")


if __name__ == "__main__":
    demo()
