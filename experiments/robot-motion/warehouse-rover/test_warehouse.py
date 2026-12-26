"""Check the warehouse against the floor plan using grid labels."""

import unittest

from warehouse import DOCK, FLOOR, SHELVES, Rover, centre, neighbours


class WarehouseTests(unittest.TestCase):
    def test_floor_plan(self):
        grid = {c + r for c in "ABCDEFGHIJK" for r in "1234567"}
        shelves = set()
        for first, last in [("B2", "D3"), ("F2", "J3"), ("B5", "D6"), ("F5", "J6")]:
            for col in range(ord(first[0]), ord(last[0]) + 1):
                for row in range(int(first[1]), int(last[1]) + 1):
                    shelves.add(chr(col) + str(row))
        self.assertEqual(SHELVES, shelves)
        self.assertEqual(FLOOR, grid - shelves)
        self.assertEqual(len(FLOOR), 45)

    def test_start_dock_and_north_positive_coordinates(self):
        self.assertEqual(Rover(), Rover("A4", "E", 0))
        self.assertEqual(DOCK, "K4")
        self.assertEqual(centre("A4"), (0, 0))
        self.assertEqual(centre(DOCK), (10, 0))
        self.assertEqual(centre("E1"), (4, 3))
        self.assertEqual(centre("E7"), (4, -3))

    def test_turn_in_place_then_move(self):
        start = Rover()
        north = start.turn("N")
        self.assertEqual(north, Rover("A4", "N", 0))
        self.assertEqual(north.move("A3"), Rover("A3", "N", 1))
        self.assertEqual(start, Rover())

    def test_all_four_directions_from_every_open_cell(self):
        for cell in sorted(FLOOR):
            col, row = cell
            targets = {
                "N": col + str(int(row) - 1),
                "S": col + str(int(row) + 1),
                "E": chr(ord(col) + 1) + row,
                "W": chr(ord(col) - 1) + row,
            }
            expected = {dest: facing for facing, dest in targets.items() if dest in FLOOR}
            self.assertEqual(neighbours(cell), expected)
            for facing, dest in targets.items():
                with self.subTest(cell=cell, facing=facing):
                    rover = Rover(cell, facing)
                    if dest in FLOOR:
                        self.assertEqual(rover.move(dest), Rover(dest, facing, 1))
                        x, y = centre(cell)
                        u, v = centre(dest)
                        self.assertEqual(abs(u - x) + abs(v - y), 1)
                    else:
                        with self.assertRaises(ValueError):
                            rover.move(dest)

    def test_reject_invalid_starts_and_headings(self):
        for cell in ("B3", "H5", "A0", "K8", "L4", "A10", ""):
            with self.subTest(cell=cell):
                for operation in (Rover, neighbours, centre):
                    with self.assertRaises(ValueError):
                        operation(cell)
        with self.assertRaises(ValueError):
            Rover().turn("NE")
        with self.assertRaises(ValueError):
            Rover(moves=-1)

    def test_reject_diagonal_jump_no_op_and_wrong_heading(self):
        rover = Rover("B1", "E")
        for cell in ("A2", "D1", "B1", "A1"):
            with self.subTest(cell=cell), self.assertRaises(ValueError):
                rover.move(cell)


if __name__ == "__main__":
    unittest.main()
