"""Find a shortest route on the warehouse floor using A*."""

from heapq import heappop, heappush
from typing import Iterable, List, Optional

from warehouse import DOCK, FLOOR, START, centre, neighbours


def manhattan(cell: str, goal: str) -> int:
    """Lower bound on moves when each step changes just one coordinate."""
    x, y = centre(cell)
    gx, gy = centre(goal)
    return abs(gx - x) + abs(gy - y)


def plan(
    start: str = START, goal: str = DOCK, *, blocked: Iterable[str] = ()
) -> Optional[List[str]]:
    """Return cells including both endpoints, or None if no route is open."""
    if start not in FLOOR or goal not in FLOOR:
        raise ValueError("Start and goal must be floor cells")
    closed = frozenset(blocked)
    if not closed.issubset(FLOOR):
        raise ValueError("Only floor cells can be closed temporarily")
    if start in closed or goal in closed:
        return None

    # Rank candidates by moves so far plus an optimistic distance to the goal.
    frontier = [(manhattan(start, goal), 0, start)]
    cost = {start: 0}
    parent = {}
    while frontier:
        _, moves, cell = heappop(frontier)
        if moves != cost[cell]:
            continue  # A shorter route superseded this entry.
        if cell == goal:
            path = [cell]
            while path[-1] != start:
                path.append(parent[path[-1]])
            return path[::-1]

        for target in neighbours(cell):
            new_cost = moves + 1
            if target in closed or (target in cost and cost[target] <= new_cost):
                continue
            parent[target] = cell
            cost[target] = new_cost
            priority = new_cost + manhattan(target, goal)
            heappush(frontier, (priority, new_cost, target))
    return None
