"""A one-metre warehouse grid for the simulated rover."""

from dataclasses import dataclass, replace
from typing import Dict, Tuple


COLUMNS = "ABCDEFGHIJK"
ROWS = "1234567"
START = "A4"
DOCK = "K4"

# The two banks of shelves leave column E and row 4 open.
SHELVES = frozenset(
    column + row
    for columns in ("BCD", "FGHIJ")
    for rows in ("23", "56")
    for column in columns
    for row in rows
)
FLOOR = frozenset(c + r for c in COLUMNS for r in ROWS) - SHELVES
OFFSETS = {"E": (1, 0), "N": (0, 1), "W": (-1, 0), "S": (0, -1)}


def centre(cell: str) -> Tuple[int, int]:
    """Return an open cell's (x, y) in metres relative to the start."""
    if cell not in FLOOR:
        raise ValueError(f"{cell} is not an open warehouse cell")
    column, row = cell
    # Row labels grow down the page, but the motion model's y grows north.
    return COLUMNS.index(column) - COLUMNS.index(START[0]), int(START[1]) - int(row)


_CELL_AT = {centre(cell): cell for cell in FLOOR}


def neighbours(cell: str) -> Dict[str, str]:
    """Map each reachable adjacent cell to the heading needed to enter it."""
    x, y = centre(cell)
    result = {}
    for heading, (dx, dy) in OFFSETS.items():
        target = _CELL_AT.get((x + dx, y + dy))
        if target is not None:
            result[target] = heading
    return result


@dataclass(frozen=True)
class Rover:
    """Discrete rover state. Only a successful one-cell drive counts as a move."""

    cell: str = START
    facing: str = "E"
    moves: int = 0

    def __post_init__(self):
        if self.cell not in FLOOR:
            raise ValueError(f"Cannot place rover at {self.cell}")
        if self.facing not in OFFSETS:
            raise ValueError("Choose E, N, W or S")
        if not isinstance(self.moves, int) or self.moves < 0:
            raise ValueError("Move count must be a non-negative integer")

    def turn(self, facing: str) -> "Rover":
        """Turn at the current cell centre without travelling."""
        return replace(self, facing=facing)

    def move(self, target: str) -> "Rover":
        """Drive one metre forward, rejecting an invalid requested destination."""
        options = neighbours(self.cell)
        if target not in options:
            raise ValueError(f"{target} is not an open neighbour of {self.cell}")
        if self.facing != options[target]:
            raise ValueError(f"Turn to face {options[target]} before entering {target}")
        return replace(self, cell=target, moves=self.moves + 1)


def demo():
    print(f"{len(FLOOR)} open cells, {len(SHELVES)} shelf cells")
    rover = Rover()
    print(f"Start at {rover.cell} facing {rover.facing}. Dock at {DOCK}.")
    for stop, target in [(rover, "A3"), (rover.move("B4"), "B3")]:
        north = stop.turn("N")
        try:
            arrival = north.move(target)
        except ValueError as error:
            print(f"North from {stop.cell}: {error}")
        else:
            print(f"North from {stop.cell}: reached {arrival.cell}")


if __name__ == "__main__":
    demo()
