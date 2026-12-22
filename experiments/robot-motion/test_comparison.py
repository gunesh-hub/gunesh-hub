"""Check the offline lab with a simulated clock so the test needn't wait for a lap."""

import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright


def pose_readings(page, marker):
    return tuple(page.inner_text(marker + field) for field in ("X", "Y", "Heading"))


def open_lab(page):
    now = datetime.now(timezone.utc)
    page.clock.install(time=now)
    page.clock.pause_at(now + timedelta(seconds=10))
    page.goto(Path(__file__).with_name("index.html").resolve().as_uri())


def check_comparison(page):
    def position(selector):
        # Read the actual SVG translation, independent of the robot's heading.
        return page.locator(selector).evaluate("""node => {
            const {e, f} = node.transform.baseVal.getItem(0).matrix;
            return [Math.round(e), Math.round(f)];
        }""")

    for saved_first in (False, True):
        page.click("#reset")
        if saved_first:
            page.fill("#speed", "2")
            page.fill("#turn", "1")
        page.click("#keep")
        assert page.is_visible("#savedRobot")
        assert page.is_hidden("#jump")  # Identical durations.
        page.fill("#speed", "1" if saved_first else "2")
        page.fill("#turn", "0.5" if saved_first else "1")
        fast, slow = ("#savedRobot", "#robot") if saved_first else ("#robot", "#savedRobot")
        start = position(fast)
        assert start == position(slow)

        page.click("#run")
        page.clock.fast_forward(1000)
        assert position(fast) != position(slow)
        page.click("#jump")
        page.clock.fast_forward(1000)  # The jump must have paused both robots.
        assert page.inner_text("#timer") == "6.28 s"
        assert page.inner_text("#run") == "Resume"
        assert position(fast) == start
        assert pose_readings(page, fast) == ("0 m", "0 m", "360°")
        assert pose_readings(page, slow) == ("0 m", "4 m", "180°")
        top = page.locator("#preview").evaluate("path => Math.round(path.getBBox().y)")
        assert position(slow) == [start[0], top]  # Halfway around the circle.

        page.click("#run")
        page.clock.fast_forward(1000)
        assert position(fast) == start
        assert pose_readings(page, fast) == ("0 m", "0 m", "360°")
        assert position(slow) != [start[0], top]
        page.clock.fast_forward(6000)
        assert page.inner_text("#timer") == "12.57 s"
        assert page.inner_text("#run") == "Replay"
        assert position(fast) == position(slow) == start
        page.click("#keep")
        assert page.is_hidden("#savedRobot") and page.is_hidden("#jump")


def check_poses(page):
    # The saved robot completes one lap while the other turns 90 degrees.
    page.click("#reset")
    page.fill("#turn", "1")
    page.click("#keep")
    for sign in (1, -1):
        page.fill("#turn", str(sign * 0.25))
        assert pose_readings(page, "#robot") == ("0 m", "0 m", "0°")
        page.click("#jump")
        assert pose_readings(page, "#robot") == ("4 m", f"{sign * 4} m", f"{sign * 90}°")
        assert pose_readings(page, "#savedRobot") == ("0 m", "0 m", "360°")
        # SVG rotations have the opposite sign because screen y increases downwards.
        angle = page.eval_on_selector("#robot", "node => node.transform.baseVal.getItem(1).angle")
        assert angle == -sign * 90

    page.click("#reset")
    page.fill("#turn", "0")
    page.click("#run")
    page.clock.fast_forward(8000)
    assert pose_readings(page, "#robot") == ("8 m", "0 m", "0°")

    page.fill("#speed", "0")
    page.fill("#turn", "-1")
    page.click("#run")
    page.clock.fast_forward(7000)
    assert pose_readings(page, "#robot") == ("0 m", "0 m", "-360°")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(offline=True)
        open_lab(page)
        check_comparison(page)
        check_poses(page)
        browser.close()
    print("Comparison checks passed")
