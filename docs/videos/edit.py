"""Cuts one take (record-datum.mjs or record-nav.mjs output) into a loop: speed-ramped segments, an
eased camera that crops the 3x frames, and a dissolve from the last frames into the first so the loop
has no seam. Writes lossless master.mkv (1600x1000, 30 fps), poster.webp and timeline.json into the
take folder. Usage: python3 edit.py datum-light [--preview]"""
import json, math, subprocess, sys
from PIL import Image

take = sys.argv[1]
preview = '--preview' in sys.argv
d = json.load(open(f'{take}/take.json'))
M = {k: v - d['marks']['start'] for k, v in d['marks'].items()}
B = d['boxes']
frames = [(f['t'] - d['marks']['start'], f['file']) for f in d['frames']]
VW, VH, DPR = d['view']['width'], d['view']['height'], d['dpr']
OW, OH, FPS = 1600, 1000, 30
ASPECT = OH / OW
FULL = (VW / 2, VH / 2, VW)  # camera rects are (cx, cy, w) in CSS px


def union(*bs):
    x0 = min(b['x'] for b in bs); y0 = min(b['y'] for b in bs)
    x1 = max(b['x'] + b['width'] for b in bs); y1 = max(b['y'] + b['height'] for b in bs)
    return x0, y0, x1, y1


def frame_on(box, pad=1.12, wmin=420):
    x0, y0, x1, y1 = box
    w = max((x1 - x0) * pad, (y1 - y0) * pad / ASPECT, wmin)
    return ((x0 + x1) / 2, (y0 + y1) / 2, w)


def datum():
    """Datum answers a question: the steps sped up, the answer read, the cited spot on the sheet."""
    # When the answer text lands (one update, after the steps): the big jump in the log's length.
    grow = [(t - d['marks']['start'], n) for t, n in d['grow']]
    land = next(t for (t, n), (_, p) in zip(grow[1:], grow) if n - p > 150)
    # Source segments and how long each lasts on screen (None: real time).
    seg = [
        (0.05, M['glideAsk'], 1.0),                        # the library, the sample set
        (M['glideAsk'], M['typed'] + 0.35, None),          # to the box, the question typed
        (M['typed'] + 0.35, land - 0.2, 2.0),              # sent; Datum's steps, sped up about 4x
        (land - 0.2, land + 0.9, None),                    # the answer lands, at real speed while the card grows
        (land + 0.9, M['glideCite'], 3.2),                 # held to read
        (M['glideCite'], M['citeClicked'] + 0.15, None),   # to the citation
        (M['citeClicked'] + 0.15, M['sheetClear'], 2.6),   # the sheet opens at the spot; the chat put away
        (M['sheetClear'], M['sheetHeld'], 3.0),            # the cited spot, held
        (M['sheetHeld'], M['libraryAgain'] - 0.4, 2.4),    # back to the library
    ]
    ask = B['askbox']
    ASK = frame_on((ask['x'] - 30, ask['y'] - 160, ask['x'] + ask['width'] + 90, ask['y'] + ask['height'] + 10), 1.0)
    paras = B['answerParas']
    q, p0 = paras[0], paras[1]
    ANSWER = frame_on(union(q, *paras[1:]), 1.08)
    # The answer's opening line, read left to right in a window narrow enough to read on a phone.
    cite = B['cite']
    RW = 420
    ry = (q['y'] + p0['y'] + 30) / 2
    FIRST_L = (p0['x'] - 12 + RW / 2, ry, RW)
    FIRST_R = (cite['x'] + cite['width'] + 14 - RW / 2, ry, RW)
    CITE = frame_on(union(p0, cite, q), 1.12)
    hb = highlight_box()
    # Wide enough to keep the schedule's heading and columns in view; a little above the box for the heading.
    SPOT = frame_on(hb, 1.0, 0)
    SPOT = (SPOT[0] + 40, SPOT[1] - 50, max((hb[2] - hb[0]) * 1.5, 820))
    if hb[2] - hb[0] > 300:
        # A whole row boxed, at a small zoom: read its start (mark, size, material) under the heading instead.
        SPOT = (hb[0] + 170, hb[1] + 28, 380)

    def keys(O, total):
        return [
            (0, FULL), (O[1], FULL),
            (O[1] + 1.0, ASK), (O[3] + 0.25, ASK),          # the steps show above the box
            (O[3] + 1.0, ANSWER), (O[4] + 0.2, ANSWER),
            (O[4] + 0.9, FIRST_L), (O[4] + 1.2, FIRST_L),
            (O[4] + 2.5, FIRST_R), (O[5] - 0.2, FIRST_R),
            (O[5] + 0.35, CITE), (O[6] + 0.1, CITE),
            (O[6] + 1.1, FULL), (O[7], FULL),
            (O[7] + 2.2, SPOT), (O[8] + 0.2, SPOT),
            (O[8] + 1.1, FULL), (total, FULL),
        ]
    # The poster: the question, the answer and its citation, framed whole.
    return seg, keys, lambda O: O[3] + 1.15


def highlight_box():
    """The viewer's box round the cited spot, found by its colour in the final screenshot."""
    im = Image.open(f'{take}/sheet-final.png').convert('RGB')
    s = 4
    sm = im.resize((im.width // s, im.height // s))
    px = sm.load(); xs = []; ys = []
    k = s / DPR
    # The sheet only: not the tool rail (the active tool is blue) nor the dock's @sheet chip.
    for y in range(int(60 / k), int((VH - 80) / k)):
        for x in range(int(80 / k), sm.width):
            r, g, b = px[x, y]
            if b > 170 and b - r > 90 and b - g > 40:
                xs.append(x); ys.append(y)
    return min(xs) * k, min(ys) * k, max(xs) * k, max(ys) * k


def nav():
    """A walk round the app, mostly at real speed and full frame; in close for the search results."""
    seg = [
        (0.05, M['toList'], 0.9),                          # the library, as thumbnails
        (M['toList'], M['list'] + 1.2, None),              # to the List layout
        (M['list'] + 1.2, M['thumbs'] + 0.5, None),        # and back
        (M['thumbs'] + 0.5, M['sheetShown'] + 0.4, None),  # open the 1st floor plan
        (M['sheetShown'] + 0.4, M['zoom'], None),          # to the kitchen
        (M['zoom'], M['zoomed'] + 0.3, None),              # pinch in
        (M['zoomed'] + 0.3, M['panned'] + 0.4, None),      # pan
        (M['panned'] + 0.4, M['typed'] + 0.7, None),       # Command-K, A3.0
        (M['typed'] + 0.7, M['sectionShown'] + 1.2, None), # Enter: the section opens
        (M['sectionShown'] + 1.2, M['library'] + 0.2, None),  # back to the library
        (M['library'] + 0.2, M['libraryAgain'] - 0.3, 1.6),   # settle
    ]
    LIST = (VW / 2 + 100, 312, 1000)
    # The results list, and the search field above it.
    p = B['palette']
    PALETTE = frame_on((p['x'], p['y'] - 56, p['x'] + p['width'], p['y'] + p['height']), 1.1)

    def keys(O, total):
        return [
            (0, FULL), (O[1], FULL),
            (O[1] + 0.9, LIST), (O[2] + 0.1, LIST),
            (O[2] + 0.9, FULL), (O[7] + 0.4, FULL),
            (O[7] + 1.0, PALETTE), (O[8] + 0.35, PALETTE),
            (O[8] + 1.0, FULL), (total, FULL),
        ]
    # The poster: the plan zoomed in on the kitchen, the viewer's tools round it.
    return seg, keys, lambda O: O[6] + 0.1


SEG, keys_for, poster_at = {'datum': datum, 'nav': nav}[d.get('kind', 'datum')]()
O = [0.0]
for a, b, dur in SEG:
    O.append(O[-1] + (dur if dur else b - a))
TOTAL = O[-1]
KEYS = keys_for(O, TOTAL)
XF = 0.85  # dissolve into frame 0, done HOLD before the end
HOLD = 0.25  # the opening frame itself, so the encoder can place a matching keyframe there


def src_time(t):
    for i, (a, b, _) in enumerate(SEG):
        if t <= O[i + 1] or i == len(SEG) - 1:
            u = min(1.0, (t - O[i]) / (O[i + 1] - O[i]))
            return a + u * (b - a)


def ease(u):  # the site's pen curve, near enough: ease-in-out cubic
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2


def camera(t):
    for (ta, a), (tb, b) in zip(KEYS, KEYS[1:]):
        if t <= tb:
            u = ease(0 if tb == ta else max(0.0, (t - ta) / (tb - ta)))
            w = math.exp(math.log(a[2]) + u * (math.log(b[2]) - math.log(a[2])))
            return (a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1]), w)
    return KEYS[-1][1]


def crop_box(cam):
    cx, cy, w = cam
    w = min(w, VW); h = w * ASPECT
    x0 = min(max(cx - w / 2, 0), VW - w); y0 = min(max(cy - h / 2, 0), VH - h)
    return tuple(v * DPR for v in (x0, y0, x0 + w, y0 + h))


cache = {}
def src_image(ts):
    f = frames[0][1]
    for t, name in frames:
        if t > ts: break
        f = name
    if f not in cache:
        cache.clear(); cache[f] = Image.open(f'{take}/{f}').convert('RGB')
    return cache[f]


def render(t):
    return src_image(src_time(t)).resize((OW, OH), Image.LANCZOS, box=crop_box(camera(t)), reducing_gap=2.0)


n = round(TOTAL * FPS)
json.dump({'segments_out': O, 'total': TOTAL, 'frames': n, 'poster_at': poster_at(O), 'keys': KEYS}, open(f'{take}/timeline.json', 'w'), indent=1)
print(f'total {TOTAL:.2f}s, {n} frames; out cuts', [round(o, 2) for o in O])
if preview:
    times = [O[i] + (O[i + 1] - O[i]) * 0.7 for i in range(len(SEG))] + [TOTAL - 0.02]
    sheet = Image.new('RGB', (800 * 3, 500 * math.ceil(len(times) / 3)))
    for i, t in enumerate(times):
        sheet.paste(render(t).resize((800, 500)), ((i % 3) * 800, (i // 3) * 500))
    sheet.save(f'{take}/preview.png'); sys.exit()

render(poster_at(O)).save(f'{take}/poster.webp', quality=80, method=6)
first = render(0)
ff = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{OW}x{OH}', '-r', str(FPS), '-i', '-',
                       '-c:v', 'ffv1', '-pix_fmt', 'yuv444p', f'{take}/master.mkv'], stdin=subprocess.PIPE)
for i in range(n):
    t = i / FPS
    im = first if i == 0 else render(t)
    if t > TOTAL - XF:  # dissolve into the opening frame
        u = min(1.0, (t - (TOTAL - XF)) / (XF - HOLD))
        im = first if u >= 1 else Image.blend(im, first, ease(u))
    ff.stdin.write(im.tobytes())
    if i % 60 == 0: print(i, end=' ', flush=True)
ff.stdin.close(); ff.wait()
print('\nmaster done')
