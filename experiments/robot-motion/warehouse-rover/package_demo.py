"""Build a checked offline ZIP and capture its preview in a new directory."""

import argparse
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

from test_dashboard import check_mission


HERE = Path(__file__).resolve().parent
# Include only teaching materials, never a whole working directory.
FILES = (
    "START-HERE.txt", "dashboard.html",
    "logs/clear.json", "logs/detour.json", "logs/sealed.json",
    "motion.py", "warehouse.py", "planner.py", "delivery.py", "mission_log.py",
    "test_motion.py", "test_warehouse.py", "test_planner.py",
    "test_delivery.py", "test_mission_log.py",
    "fastest.py", "test_fastest.py",
)


def capture(html):
    """Test a standalone copy, then capture the new route before the turn."""
    from playwright.sync_api import sync_playwright

    with TemporaryDirectory() as temp, sync_playwright() as pw:
        demo = Path(temp) / "dashboard.html"
        demo.write_bytes(html)
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(offline=True, viewport={"width": 1100, "height": 820})
        requests, errors = [], []
        page.on("request", lambda request: requests.append(request.url))
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(demo.as_uri())
        for case in [("clear", "K4", 10), ("sealed", "E4", 4), ("detour", "K4", 16)]:
            check_mission(page, *case)

        page.click("#jump")
        assert page.inner_text("#title") == "Obstacle detected"
        page.click("#step")
        page.mouse.move(0, 0)
        assert page.inner_text("#title") == "Detour planned"
        assert page.inner_text("#cell") == "E4"
        assert page.inner_text("#seconds") == "4.000 s"
        assert page.get_attribute("#obstacles use", "data-cell") == "F4"
        image = page.locator("main").screenshot()
        assert requests == [demo.as_uri()], requests
        assert not errors, errors
        browser.close()
        return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New directory for the two files")
    args = parser.parse_args()
    if not __debug__:
        parser.error("Run without optimisation so the browser assertions are enabled")
    if args.output.exists():
        parser.error("Choose a new directory to keep previous builds intact")

    files = {name: (HERE / name).read_bytes() for name in FILES}
    files["preview.png"] = capture(files["dashboard.html"])
    args.output.mkdir()
    (args.output / "preview.png").write_bytes(files["preview.png"])
    archive = args.output / "warehouse-rover.zip"
    with ZipFile(archive, "x", compression=ZIP_DEFLATED) as bundle:
        for name, data in files.items():
            bundle.writestr("warehouse-rover/" + name, data)
    print(f"Packed {len(files)} files in {archive}")


if __name__ == "__main__":
    main()
