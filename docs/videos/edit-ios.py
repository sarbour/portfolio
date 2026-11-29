"""Turns a record-ios.py take into a loop: the simulator's screen in a plain black iPhone body, a dot
under every finger (from the take's log, and the pinch found in the video), dead time trimmed, and the
end dissolved into the first frame. Writes master.mkv (720 wide, 30 fps), poster.webp and
timeline.json into the take folder, for encode.sh. Usage: python3 edit-ios.py <take folder> [--preview]"""
import json, math, subprocess, sys
from PIL import Image, ImageChops, ImageDraw

take = sys.argv[1]
preview = '--preview' in sys.argv
log = json.load(open(f'{take}/take.json'))
steps = {s['name']: s for s in log['steps']}
FPS = 30
SW, SH, S = 1206, 2622, 3          # the screen in pixels, and pixels per point
BEZEL = 48                         # black body round the screen, in pixels
RADIUS = 186                       # the screen's corner radius, in pixels (iPhone 17 Pro, 62 pt)
OW = 720


def ease(u):
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2


def frames(path, t_from=0.0):
    """The recording at a steady 30 fps from t_from, one RGB image at a time."""
    p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-ss', str(t_from), '-i', path, '-vf', f'fps={FPS},scale={SW}:{SH}',
                          '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    n = SW * SH * 3
    while True:
        b = p.stdout.read(n)
        if len(b) < n: break
        yield Image.frombytes('RGB', (SW, SH), b)


# The pinch: the frames in which the sheet changes between the script's pause and its go.
pinch = steps['pinch']
small = []
for i, im in enumerate(frames(f'{take}/screen.mp4', pinch['ready'])):
    if i / FPS > pinch['go'] - pinch['ready'] + 0.5: break
    small.append(im.crop((0, 400, SW, 2200)).resize((120, 180)).convert('L'))
diffs = [sum(ImageChops.difference(a, b).histogram()[k] * k for k in range(256)) for a, b in zip(small, small[1:])]
moving = [i for i, d in enumerate(diffs) if d > max(diffs) * 0.08]
p_start = pinch['ready'] + moving[0] / FPS
p_end = pinch['ready'] + (moving[-1] + 1) / FPS
# The fingers land a moment before the sheet starts to move.
p_start = max(pinch['ready'], p_end - pinch['duration'])


def fingers(t):
    """Where fingers are at time t: [(x, y, alpha)] in points, and lift rings [(x, y, u)]."""
    dots, rings = [], []
    PRE, FADE = 0.25, 0.25
    for s in log['steps']:
        if s['kind'] == 'tap':
            up = s['end'] - 0.02
            down = up - s['hold']
            x, y = s['at']
            if down - PRE <= t <= up:
                dots.append((x, y, min(1, (t - (down - PRE)) / PRE)))
            if up < t <= up + 0.5:
                rings.append((x, y, (t - up) / 0.5))
        elif s['kind'] == 'drag':
            up = s['end'] - 0.02
            down = up - s['duration']
            (x0, y0), (x1, y1) = s['from'], s['to']
            if down - PRE <= t <= up + FADE:
                u = min(1, max(0, (t - down) / s['duration']))
                a = min(1, (t - (down - PRE)) / PRE) if t < down else (1 - (t - up) / FADE if t > up else 1)
                dots.append((x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, a))
        elif s['kind'] == 'pinch':
            cx, cy = s['centre']
            if p_start - PRE <= t <= p_end + FADE:
                u = ease(min(1, max(0, (t - p_start) / (p_end - p_start))))
                d = s['d0'] + (s['d1'] - s['d0']) * u
                a = min(1, (t - (p_start - PRE)) / PRE) if t < p_start else (1 - (t - p_end) / FADE if t > p_end else 1)
                dots += [(cx - d * 0.42, cy + d * 0.26, a), (cx + d * 0.42, cy - d * 0.26, a)]
    return dots, rings


def draw_fingers(im, t):
    dots, rings = fingers(t)
    if not dots and not rings: return im
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
    g = ImageDraw.Draw(layer)
    r = 22 * S  # a fingertip, 44 pt across
    for x, y, a in dots:
        x, y = x * S, y * S
        g.ellipse((x - r - 5, y - r - 5, x + r + 5, y + r + 5), fill=(0, 0, 0, int(70 * a)))            # shadow edge
        g.ellipse((x - r, y - r, x + r, y + r), fill=(17, 17, 17, int(92 * a)), outline=(255, 255, 255, int(245 * a)), width=9)
    for x, y, u in rings:
        x, y = x * S, y * S
        rr = r * (1 + 0.9 * (1 - (1 - u) ** 3))
        g.ellipse((x - rr, y - rr, x + rr, y + rr), outline=(255, 255, 255, int(240 * (1 - u))), width=9)
    return Image.alpha_composite(im.convert('RGBA'), layer).convert('RGB')


# The body: the screen inside a black rounded slab, a fine rim at its edge.
BW, BH = SW + 2 * BEZEL, SH + 2 * BEZEL
OH = round(OW * BH / BW / 2) * 2
body = Image.new('RGB', (BW, BH), (0, 0, 0))
mask = Image.new('L', (BW, BH), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, BW - 1, BH - 1), RADIUS + BEZEL, fill=255)
rim = Image.new('L', (BW, BH), 0)
ImageDraw.Draw(rim).rounded_rectangle((0, 0, BW - 1, BH - 1), RADIUS + BEZEL, outline=255, width=7)
screen_mask = Image.new('L', (SW, SH), 0)
ImageDraw.Draw(screen_mask).rounded_rectangle((0, 0, SW - 1, SH - 1), RADIUS, fill=255)


def compose(im, t):
    out = body.copy()
    out.paste(draw_fingers(im, t), (BEZEL, BEZEL), screen_mask)
    out.paste((58, 58, 60), (0, 0), rim)
    return out.resize((OW, OH), Image.LANCZOS)


# Cuts: real time up to the pinch, with the waits on the script trimmed.
CUT = [
    (0.0, steps['openPlan']['end'] + 0.9),
    (steps['openPlan']['end'] + 0.9, pinch['ready'], 0.35),   # the plan sits loaded: trimmed
    (pinch['ready'], p_start - 0.4, 0.2),                      # waiting on the pinch: trimmed
    (p_start - 0.4, p_end + 0.6),
    # The rest a little brisker, 1.2x, to keep the loop under half a minute.
    (p_end + 0.6, log['end'] - 0.3, (log['end'] - 0.9 - p_end) / 1.2),
]
SEG = [(a, b, (c[2] if len(c) > 2 else b - a)) for c in CUT for a, b in [c[:2]] if b > a]
O = [0.0]
for a, b, d in SEG: O.append(O[-1] + d)
TOTAL = O[-1]
XF, HOLD = 0.85, 0.25
n = round(TOTAL * FPS)


def src_time(t):
    for i, (a, b, d) in enumerate(SEG):
        if t <= O[i + 1] or i == len(SEG) - 1:
            return a + min(1, (t - O[i]) / d) * (b - a)


def out_time(s):
    for i, (a, b, d) in enumerate(SEG):
        if a <= s <= b: return O[i] + (s - a) / (b - a) * d
    return 0.0


# The poster: the plan just opened up by the pinch.
poster_t = round(out_time(p_end + 0.4) * FPS) / FPS
json.dump({'total': TOTAL, 'frames': n, 'poster_at': poster_t, 'pinch': [p_start, p_end], 'segments_out': O}, open(f'{take}/timeline.json', 'w'), indent=1)
print(f'total {TOTAL:.2f}s, {n} frames, pinch {p_start:.2f}-{p_end:.2f}s')

src = frames(f'{take}/screen.mp4')
cur, cur_t = next(src), 0.0
first = None
if not preview:
    ff = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{OW}x{OH}', '-r', str(FPS), '-i', '-',
                           '-c:v', 'ffv1', '-pix_fmt', 'yuv444p', f'{take}/master.mkv'], stdin=subprocess.PIPE)
picks = {round(O[i] * FPS + (O[i + 1] - O[i]) * FPS * 0.6) for i in range(len(SEG))}
sheet = []
for i in range(n):
    t = i / FPS
    s = src_time(t)
    while cur_t + 1 / FPS <= s:
        try: cur = next(src)
        except StopIteration: break
        cur_t += 1 / FPS
    im = compose(cur, s)
    if first is None: first = im
    if t > TOTAL - XF:
        u = min(1.0, (t - (TOTAL - XF)) / (XF - HOLD))
        im = first if u >= 1 else Image.blend(im, first, ease(u))
    if abs(t - poster_t) < 0.5 / FPS: im.save(f'{take}/poster.webp', quality=80, method=6)
    if preview:
        if i % 45 == 0: sheet.append(im.resize((180, round(180 * OH / OW))))
        continue
    ff.stdin.write(im.tobytes())
if preview:
    w, h = sheet[0].size
    cols = 8
    out = Image.new('RGB', (w * cols, h * math.ceil(len(sheet) / cols)), 'white')
    for k, im in enumerate(sheet): out.paste(im, ((k % cols) * w, (k // cols) * h))
    out.save(f'{take}/preview.png')
else:
    ff.stdin.close(); ff.wait()
print('done')
