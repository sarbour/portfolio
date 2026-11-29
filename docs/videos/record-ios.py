"""Records Leaderline in Safari on an iPhone simulator for edit-ios.py: the screen through `simctl io
recordVideo`, and every touch sent with axe (the simulator HID tool XcodeBuildMCP ships), logged with
its time and place so the finger dots can be drawn afterwards; iOS records no touches of its own.

axe sends one finger, so the pinch is the one step it can't do: the script stops at it, prints the path,
and waits for a file named `go` in the take folder. Send the pinch (two fingers, in points) with the iOS
Simulator tool's touch2_path, then `touch <take>/go`. edit-ios.py finds the pinch in the video itself.

Before running: the simulator booted, its status bar set to 9:41 (`simctl status_bar ... override`),
Safari signed in to leaderline.io and open at the library's top, and the appearance (light or dark) set.
Usage: python3 record-ios.py <udid> <take folder>       (AXE: path to axe, if not on PATH)
"""
import json, os, signal, subprocess, sys, time

udid, take = sys.argv[1], sys.argv[2]
AXE = os.environ.get('AXE', 'axe')
os.makedirs(take, exist_ok=True)
for f in ('go', 'take.json'):
    if os.path.exists(f'{take}/{f}'): os.remove(f'{take}/{f}')

rec = subprocess.Popen(['xcrun', 'simctl', 'io', udid, 'recordVideo', '--codec=h264', '--mask=black', '--force', f'{take}/screen.mp4'],
                       stderr=subprocess.PIPE, text=True)
for line in rec.stderr:
    if 'Recording started' in line: break
t0 = time.time()
log = []


def now():
    return time.time() - t0


def axe(*args):
    subprocess.run([AXE, *map(str, args), '--udid', udid], check=True, capture_output=True)


def wait(s):
    time.sleep(s)


def tap(name, x, y, hold=0.12):
    """A held touch: axe's instant tap is too quick for the viewer's links to count as a press."""
    a = now(); axe('touch', '-x', x, '-y', y, '--down', '--up', '--delay', hold); b = now()
    log.append({'kind': 'tap', 'name': name, 'start': a, 'end': b, 'hold': hold, 'at': [x, y]})


def drag(name, x0, y0, x1, y1, dur):
    a = now(); axe('drag', '--start-x', x0, '--start-y', y0, '--end-x', x1, '--end-y', y1, '--duration', dur, '--steps', round(dur * 60)); b = now()
    log.append({'kind': 'drag', 'name': name, 'start': a, 'end': b, 'duration': dur, 'from': [x0, y0], 'to': [x1, y1]})


def pinch(name, centre, d0, d1, dur):
    """Waits for the pinch to be sent from outside (see the top of this file)."""
    a = now()
    print(f'PINCH about {centre}, {d0} to {d1} pt apart over {dur}s; then touch {take}/go', flush=True)
    while not os.path.exists(f'{take}/go'): time.sleep(0.05)
    log.append({'kind': 'pinch', 'name': name, 'ready': a, 'go': now(), 'centre': centre, 'd0': d0, 'd1': d1, 'duration': dur})


# The library, a thumb's scroll, the 1st floor plan.
wait(1.4)
drag('scroll', 201, 640, 203, 470, 1.0)
wait(0.9)
tap('openPlan', 298, 575)
wait(2.4)
# Two fingers open it at the kitchen; one pans down to the A1.7 callout.
pinch('pinch', [252, 385], 46, 230, 1.29)
wait(0.8)
drag('pan', 200, 520, 186, 650, 1.0)
wait(0.9)
# The callout opens A1.7 at the kitchen detail; then back to the plan.
tap('callout', 314, 290)
wait(2.3)
tap('trailBack', 213, 147)
wait(1.3)
# The sheet's title lists the sheets: two thumb scrolls, then the longitudinal section.
tap('title', 170, 92)
wait(1.0)
drag('listScroll1', 218, 560, 220, 380, 1.0)
wait(0.5)
drag('listScroll2', 218, 560, 220, 440, 0.9)
wait(0.8)
tap('section', 218, 571)
wait(2.3)
# Back to the library, and up to its top so the last frame meets the first.
tap('back', 36, 92)
wait(1.3)
drag('toTop', 201, 330, 199, 640, 1.1)
wait(2.0)

end = now()
rec.send_signal(signal.SIGINT)
rec.wait()
json.dump({'udid': udid, 'end': end, 'steps': log}, open(f'{take}/take.json', 'w'), indent=1)
print('recorded', round(end, 1), 's')
