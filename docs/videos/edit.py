"""Cuts one take (record-datum.mjs, record-nav.mjs or record-phone.mjs output) into a loop: speed-ramped segments, an
eased camera that crops the 3x frames, and a dissolve from the last frames into the first so the loop
has no seam. Writes lossless master.mkv (1600x1000, or 720 wide for a phone; 30 fps), poster.webp and timeline.json into the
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
# Landscape at 1600x1000; a phone's portrait at 720 wide, about 1.85x its CSS size.
OW, OH = (1600, 1000) if VW >= VH else (720, round(720 * VH / VW / 2) * 2)
FPS = 30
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
    # The whole Datum card, title bar to question box, so nothing of it is cut off; held from the
    # question to the citation. The card grows upward as the answer lands, so frame where it ends up.
    ask, log = B['askbox'], B['log']
    CARD = frame_on((log['x'] - 16, log['y'] - 64, log['x'] + log['width'] + 16, ask['y'] + ask['height'] + 8), 1.04)
    hb = highlight_box()
    # One slow push toward the cited spot, wide enough to keep the schedule round it in view.
    SPOT = ((hb[0] + hb[2]) / 2, (hb[1] + hb[3]) / 2, max((hb[2] - hb[0]) * 1.4, 760))

    def keys(O, total):
        return [
            (0, FULL), (O[1], FULL),
            (O[1] + 1.2, CARD), (O[6] + 0.2, CARD),        # typed, answered, the citation pressed
            (O[6] + 1.4, FULL), (O[7], FULL),              # the sheet opens at the spot
            (O[7] + 2.6, SPOT), (O[8] + 0.2, SPOT),
            (O[8] + 1.4, FULL), (total, FULL),
        ]
    # The poster: the card with the question, the answer and its citation.
    return seg, keys, lambda O: O[4] + 1.0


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
    """A walk round the app, at real speed and full frame."""
    seg = [
        (0.05, M['toList'], 0.9),                            # the library, as thumbnails
        (M['toList'], M['list'] + 1.0, None),                # to the List layout
        (M['list'] + 1.0, M['thumbs'] + 0.4, None),          # and back
        (M['thumbs'] + 0.4, M['sheetShown'] + 0.4, 2.2),     # open the 1st floor plan; its load sped up
        (M['sheetShown'] + 0.4, M['zoom'], None),            # to the kitchen
        (M['zoom'], M['zoomed'] + 0.3, None),                # pinch in
        (M['zoomed'] + 0.3, M['panned'] + 0.3, None),        # pan to the stair's note
        (M['panned'] + 0.3, M['hover'] + 0.1, None),         # onto the callout: where it goes is named
        (M['hover'] + 0.1, M['detailShown'] + 1.4, None),    # A1.7 opens at detail 3
        (M['detailShown'] + 1.4, M['backOnPlan'] + 0.6, None),  # back to the plan
        (M['backOnPlan'] + 0.6, M['typed'] + 0.7, None),     # Command-K, A3.0
        (M['typed'] + 0.7, M['sectionShown'] + 1.0, None),   # Enter: the section opens
        (M['sectionShown'] + 1.0, M['library'] + 0.2, None), # back to the library
        (M['library'] + 0.2, M['libraryAgain'] - 0.3, 1.8),  # settle
    ]
    # Full frame throughout: the app's own zoom and pan are the moves.
    def keys(O, total):
        return [(0, FULL), (total, FULL)]
    # The poster: the plan zoomed in on the kitchen, the viewer's tools round it.
    return seg, keys, lambda O: O[6] + 0.1


def phone():
    """The app on a phone, by touch, at real speed and full frame; the waits cut."""
    seg = [
        (0.05, M['scroll'], 1.0),                              # the library, two sheets to a row
        (M['scroll'], M['toSheet'], None),                     # a thumb's scroll
        (M['toSheet'], M['sheetShown'] + 0.5, None),           # tap the 1st floor plan
        (M['sheetShown'] + 0.5, M['pinch'], 0.4),              # (a wait, cut short)
        (M['pinch'], M['pinched'] + 0.4, None),                # two fingers open it
        (M['pinched'] + 0.4, M['panned'] + 0.4, None),         # one pans to the stair's note
        (M['panned'] + 0.4, M['detailShown'] + 1.3, None),     # tap the callout: A1.7 at detail 3
        (M['detailShown'] + 1.3, M['backOnPlan'] + 0.6, None), # back to the plan
        (M['backOnPlan'] + 0.6, M['list'] + 0.5, None),        # tap the sheet's title: the list of sheets
        (M['list'] + 0.5, M['sectionShown'] + 1.1, 4.6),       # scroll it and pick the section
        (M['sectionShown'] + 1.1, M['library'] + 0.3, None),   # back to the library
        (M['library'] + 0.3, M['libraryAgain'] - 0.3, None),   # up to the top, and settle
    ]
    # The poster: the plan opened up, the phone's tools round it.
    return seg, (lambda O, total: [(0, FULL), (total, FULL)]), lambda O: O[5]


SEG, keys_for, poster_at = {'datum': datum, 'nav': nav, 'phone': phone}[d.get('kind', 'datum')]()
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
    tw = 800 if OW > OH else 300
    th = round(tw * OH / OW)
    sheet = Image.new('RGB', (tw * 3, th * math.ceil(len(times) / 3)))
    for i, t in enumerate(times):
        sheet.paste(render(t).resize((tw, th)), ((i % 3) * tw, (i // 3) * th))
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
