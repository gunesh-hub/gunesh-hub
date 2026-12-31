"""Optional offline Chromium checks for the single-file Warehouse Rover replay."""

import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from mission_log import record, replay
from warehouse import SHELVES, centre


HERE = Path(__file__).resolve().parent


def point(cell):
    x, y = centre(cell)
    return f"{60 + 60 * x},{242 - 60 * y}"


def check_mission(page, name, destination, moves):
    log = record(name)
    assert json.loads((HERE / "logs" / f"{name}.json").read_text(encoding="utf-8")) == log
    assert json.loads(page.text_content("#log-" + name)) == log
    frames = replay(log)
    end = frames[-1]
    assert (end["cell"], end["moves"]) == (destination, moves)

    # Check each actual entry against the map at departure, before the move.
    entries = [(a, b) for a, b in zip(frames, frames[1:]) if b["event"] == "move"]
    collisions = sum(b["cell"] in SHELVES or b["cell"] in a["closed"] for a, b in entries)
    assert len(entries) == moves and collisions == 0
    outcome = "No route" if end["event"] == "no_route" else "Docked"
    choice = page.locator(f'[data-mission="{name}"]')
    assert choice.locator(".result").inner_text() == f"{outcome} · {destination}"
    assert choice.locator(".moves").inner_text() == f"{moves} moves"
    assert choice.locator(".time").inner_text() == f"{end['seconds']:.3f} s"
    assert choice.locator(".collisions").inner_text() == f"{collisions} collisions"
    choice.click()
    assert choice.get_attribute("aria-pressed") == "true"
    assert page.get_attribute("#seek", "max") == str(len(frames) - 1)
    assert page.is_hidden("#obstacles use") and page.is_disabled("#back")
    check_frames(page, frames)
    expected = "No route" if name == "sealed" else "Dock reached"
    assert page.inner_text("#title") == expected


def check_frames(page, frames):
    headings = {"E": "East", "N": "North", "S": "South", "W": "West"}
    trail = []
    for i, frame in enumerate(frames):
        if i:
            page.click("#step")
        if frame["event"] in ("start", "move"):
            trail.append(frame["cell"])
        assert page.input_value("#seek") == str(i)
        assert page.inner_text("#cell") == frame["cell"]
        assert page.inner_text("#facing") == headings[frame["facing"]]
        assert page.inner_text("#seconds") == f"{frame['seconds']:.3f} s"
        assert page.inner_text("#moves") == str(frame["moves"])
        assert page.eval_on_selector("#rover", """node => {
            const {e, f} = node.transform.baseVal.getItem(0).matrix;
            return [e, f].join(',');
        }""") == point(frame["cell"])
        angle = page.eval_on_selector("#heading", "node => node.transform.baseVal.getItem(0).angle")
        assert angle == {"E": 0, "N": -90, "S": 90, "W": 180}[frame["facing"]]
        for line, path in [("#route", frame["route"]), ("#trail", trail)]:
            assert page.get_attribute(line, "points") == " ".join(map(point, path))
        assert page.locator("#obstacles use").evaluate_all(
            "nodes => nodes.map(node => node.dataset.cell)"
        ) == frame["closed"]
    assert page.is_disabled("#step")


def check_collisions(page):
    # Deliberately invalid entries exercise the nonzero case. The first F4
    # visit precedes closure, and a stop/turn is not another entry.
    counts = page.evaluate("""() => {
        const frames = replay([
            {event: "start", cell: "E4"},
            {event: "move", cell: "F4"},
            {event: "move", cell: "E4"},
            {event: "stop", cell: "E4", closed: ["F4"]},
            {event: "move", cell: "F4"},
            {event: "turn", cell: "F4"},
            {event: "move", cell: "F3"}
        ]);
        return frames.map((_, i) => countCollisions(frames.slice(0, i + 1)));
    }""")
    assert counts == [0, 0, 0, 0, 1, 1, 2]


def check_switching(page):
    page.click("#play")
    page.clock.run_for(900)
    page.click('[data-mission="sealed"]')
    page.clock.run_for(2000)
    assert page.inner_text("#cell") == "A4"
    assert page.inner_text("#action") == "Play"
    page.click("#play")
    page.clock.run_for(6000)
    assert page.inner_text("#title") == "Map updated"
    assert page.locator("#obstacles use").count() == 3
    page.click("#step")
    assert page.inner_text("#title") == "No route"
    assert page.inner_text("#cell") == "E4"
    page.click('[data-mission="clear"]')
    assert page.is_hidden("#obstacles use")
    page.click("#jump")
    assert page.inner_text("#cell") == "E4"
    page.click("#play")
    page.clock.run_for(6000)
    assert page.inner_text("#cell") == "K4"
    assert page.inner_text("#action") == "Replay"


def check_playback(page):
    # Replay from the end. Advancing a virtual clock avoids real-time sleeps.
    page.click("#play")
    page.clock.run_for(900)
    assert page.inner_text("#cell") == "B4"
    page.click("#play")
    page.clock.run_for(2000)
    assert page.inner_text("#cell") == "B4"
    page.click("#play")
    page.clock.run_for(6000)
    assert page.inner_text("#title") == "Obstacle detected"
    assert page.inner_text("#action") == "Play"
    assert page.inner_text("#cell") == "E4"
    assert page.inner_text("#seconds") == "4.000 s"
    assert page.is_visible("#obstacles use")
    page.click("#back")
    assert page.is_hidden("#obstacles use")
    page.click("#jump")
    page.click("#step")
    assert page.inner_text("#title") == "Detour planned"
    assert page.inner_text("#seconds") == "4.000 s"
    page.click("#play")
    page.clock.run_for(15000)
    assert page.inner_text("#action") == "Replay"
    assert page.inner_text("#cell") == "K4"
    page.click("#play")
    page.click("#reset")
    page.clock.run_for(2000)
    assert page.is_disabled("#back")
    assert page.inner_text("#cell") == "A4"


def check_small_screen(page):
    page.set_viewport_size({"width": 360, "height": 740})
    page.click("#jump")
    assert page.is_visible("#obstacles use")
    page.press("#seek", "ArrowRight")
    assert page.inner_text("#title") == "Detour planned"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.press("#seek", "Home")
    assert page.is_hidden("#obstacles use")
    assert page.inner_text("#moves") == "0"


def main():
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(offline=True)
        errors, requests = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda request: requests.append(request.url))
        now = datetime.now(timezone.utc)
        page.clock.install(time=now)
        page.clock.pause_at(now + timedelta(seconds=1))
        url = (HERE / "dashboard.html").as_uri()
        page.goto(url)
        assert set(page.locator("#shelves use").evaluate_all(
            "nodes => nodes.map(node => node.dataset.cell)"
        )) == SHELVES
        assert page.get_attribute('[data-mission="detour"]', "aria-pressed") == "true"
        check_collisions(page)
        check_mission(page, "clear", "K4", 10)
        check_mission(page, "sealed", "E4", 4)
        check_mission(page, "detour", "K4", 16)
        check_playback(page)
        check_small_screen(page)
        check_switching(page)
        assert not errors, errors
        assert requests == [url], requests
        browser.close()
    print("Offline dashboard checks passed")


if __name__ == "__main__":
    main()
