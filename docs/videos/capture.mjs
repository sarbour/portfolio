// What the recordings share: Leaderline signed in at 1200x750 (or a 390x844 phone, by touch), frames
// from the DevTools screencast at 3x, a drawn pointer that glides on the site's pen curve (or finger dots
// on a phone), keycaps for shortcuts, and timed marks and element boxes for edit.py.
// Set LEADERLINE to a Leaderline checkout (default ~/Dev/plans).
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';

const LEADERLINE = process.env.LEADERLINE ?? `${process.env.HOME}/Dev/plans`;
const { chromium } = await import(`${LEADERLINE}/node_modules/playwright/index.mjs`);
const { enter } = await import(`${LEADERLINE}/web/scripts/enter.mjs`);

export const VIEW = { width: 1200, height: 750 };
export const PHONE = { width: 390, height: 844 };
const DPR = 3;
/** Where the pointer rests: the blank beside the library's discipline heading, over no sheet. */
export const REST = [700, 98];
const ease = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);

/** Opens the app signed in, ready to record into ./<kind>-<scheme>/; `phone` for a phone, by touch. */
export async function open(kind, scheme, { phone = false } = {}) {
  const view = phone ? PHONE : VIEW;
  const dir = `${process.cwd()}/${kind}-${scheme}/`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(`${dir}frames`, { recursive: true });
  // Full Chromium with a forced scale: the headless shell's screencast stops at CSS size.
  const browser = await chromium.launch({ channel: 'chromium', args: [`--force-device-scale-factor=${DPR}`] });
  const context = await browser.newContext({ viewport: view, deviceScaleFactor: DPR, colorScheme: scheme, ...(phone && { isMobile: true, hasTouch: true }) });
  // Headless Chromium draws no pointer, so draw one, with a ring on click; and keycaps for shortcuts.
  await context.addInitScript(([rx, ry, phone]) => {
    const install = () => {
      if (document.getElementById('__cur')) return;
      const c = document.createElement('div');
      c.id = '__cur';
      c.innerHTML = `<svg width="22" height="30" viewBox="0 0 22 30" style="display:block;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.35))"><path d="M2 2 L2 23 L7.5 17.8 L11.2 26.5 L14.6 25 L11 16.6 L18.5 16.6 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
      Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 2147483647, pointerEvents: 'none', transform: `translate(${rx}px,${ry}px)` });
      const r = document.createElement('div');
      Object.assign(r.style, { position: 'fixed', left: '-14px', top: '-14px', width: '28px', height: '28px', borderRadius: '50%', border: '2px solid rgba(37,99,235,.9)', zIndex: 2147483646, pointerEvents: 'none', opacity: '0' });
      const k = document.createElement('div');
      Object.assign(k.style, { position: 'fixed', left: '50%', bottom: '96px', transform: 'translateX(-50%)', zIndex: 2147483647, pointerEvents: 'none', opacity: '0', display: 'flex', gap: '6px', font: '600 22px/1 system-ui, sans-serif' });
      // On a phone the pointer is a speck (still moved, so the first frame paints) and fingers are dots.
      if (phone) Object.assign(c.style, { width: '1px', height: '1px', background: 'rgba(0,0,0,.01)' }), (c.innerHTML = '');
      const dots = document.createElement('div');
      Object.assign(dots.style, { position: 'fixed', inset: '0', zIndex: 2147483647, pointerEvents: 'none' });
      document.documentElement.append(r, c, k, dots);
      let pos = [rx, ry];
      window.__cur = {
        move(x, y, ms) {
          const from = `translate(${pos[0]}px,${pos[1]}px)`, to = `translate(${x}px,${y}px)`;
          pos = [x, y];
          return c.animate([{ transform: from }, { transform: to }], { duration: ms, easing: 'cubic-bezier(0.65,0,0.35,1)', fill: 'forwards' }).finished;
        },
        click() {
          r.style.transform = `translate(${pos[0]}px,${pos[1]}px)`;
          r.animate([{ opacity: 0.9, scale: 0.4 }, { opacity: 0, scale: 1.6 }], { duration: 450, easing: 'cubic-bezier(0.23,1,0.32,1)' });
        },
        /** Shows a dot under each finger down, or lets them go. */
        fingers(points) {
          while (dots.children.length < points.length) {
            const d = document.createElement('div');
            // A fingertip's size, dark with a white ring and a shadow, so it reads on a white sheet and on dark UI.
            Object.assign(d.style, { position: 'absolute', left: '-22px', top: '-22px', width: '44px', height: '44px', borderRadius: '50%', background: 'rgba(17,17,17,.34)', border: '3px solid rgba(255,255,255,.95)', boxShadow: '0 0 0 1.5px rgba(0,0,0,.35), 0 2px 10px rgba(0,0,0,.35)', opacity: '0', transition: 'opacity 260ms ease-out' });
            dots.append(d);
          }
          [...dots.children].forEach((d, i) => {
            if (i < points.length) { d.style.transform = `translate(${points[i][0]}px,${points[i][1]}px)`; d.style.opacity = '1'; }
            else d.style.opacity = '0';
          });
        },
        /** A ring that spreads from where a finger lifted, so a tap reads even when brief. */
        lift(x, y) {
          const g = document.createElement('div');
          Object.assign(g.style, { position: 'absolute', left: '-22px', top: '-22px', width: '44px', height: '44px', borderRadius: '50%', border: '3px solid rgba(255,255,255,.95)', boxShadow: '0 0 0 1.5px rgba(0,0,0,.35)', transform: `translate(${x}px,${y}px)` });
          dots.append(g);
          g.animate([{ scale: 1, opacity: 0.95 }, { scale: 1.9, opacity: 0 }], { duration: 520, easing: 'cubic-bezier(0.23,1,0.32,1)' }).finished.then(() => g.remove());
        },
        keys(labels, ms = 1100) {
          k.innerHTML = labels.map((l) => `<span style="min-width:44px;padding:10px 12px;border-radius:10px;background:rgba(17,17,17,.82);color:#fff;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.25)">${l}</span>`).join('');
          k.animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0', offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
        },
      };
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  }, [...REST, phone]);
  const page = await context.newPage();
  await page.goto('http://localhost:5174');
  await enter(page);
  await page.waitForTimeout(1500);

  const marks = {};
  const boxes = {};
  const mark = (name) => { marks[name] = Date.now() / 1000; console.log('mark', name); };
  const box = async (name, loc) => { boxes[name] = await loc.boundingBox(); };
  // The real mouse walks the drawn pointer's path in step with it, so the page shows a hover only
  // where the pointer is seen; it starts where the drawn one does.
  let at = [...REST];
  await page.mouse.move(...at);
  const point = async (x, y, ms) => {
    const [x0, y0] = at;
    at = [x, y];
    const drawn = page.evaluate(([x, y, ms]) => window.__cur.move(x, y, ms), [x, y, ms]);
    const n = Math.max(1, Math.round(ms / 33));
    for (let i = 1; i <= n; i++) {
      const u = ease(i / n);
      await page.mouse.move(x0 + (x - x0) * u, y0 + (y - y0) * u);
      await page.waitForTimeout(ms / n);
    }
    await drawn;
  };
  const glide = async (loc, ms = 750) => {
    const b = await loc.boundingBox();
    await point(b.x + b.width / 2, b.y + b.height / 2, ms);
  };
  const press = async (loc, ms) => {
    await glide(loc, ms);
    await page.waitForTimeout(120);
    await page.evaluate(() => window.__cur.click());
    await page.mouse.down(); await page.mouse.up();
  };
  /** Presses a shortcut and shows it as keycaps. */
  const key = async (combo, labels) => {
    await page.evaluate((labels) => window.__cur.keys(labels), labels);
    await page.waitForTimeout(250);
    await page.keyboard.press(combo);
  };

  const cdp = await context.newCDPSession(page);
  // Touch, for a phone: real touch events through DevTools, with a dot drawn under each finger.
  const touch = async (type, points) => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : points.map(([x, y], id) => ({ x, y, id })) });
    await page.evaluate((p) => window.__cur.fingers(p), type === 'touchEnd' ? [] : points);
  };
  /** Fingers from `from` to `to` (each a list of points), eased over `ms`. */
  const show = (points) => page.evaluate((p) => window.__cur.fingers(p), points);
  const gesture = async (from, to, ms) => {
    // The dots come a moment before the fingers act, so the eye is there when the page moves.
    await show(from);
    await page.waitForTimeout(260);
    await touch('touchStart', from);
    // Moving at once: a finger that rests first is a long press, which selects in the library.
    await page.waitForTimeout(40);
    const n = Math.max(1, Math.round(ms / 33));
    for (let i = 1; i <= n; i++) {
      const u = ease(i / n);
      await touch('touchMove', from.map(([x, y], j) => [x + (to[j][0] - x) * u, y + (to[j][1] - y) * u]));
      await page.waitForTimeout(ms / n);
    }
    await page.waitForTimeout(100);
    await touch('touchEnd', []);
  };
  const tapAt = async (x, y) => {
    await show([[x, y]]);
    await page.waitForTimeout(240);
    await touch('touchStart', [[x, y]]);
    // Held long enough to see, short of a long press.
    await page.waitForTimeout(220);
    await touch('touchEnd', []);
    await page.evaluate(([x, y]) => window.__cur.lift(x, y), [x, y]);
  };
  const tap = async (loc) => {
    const b = await loc.boundingBox();
    await tapAt(b.x + b.width / 2, b.y + b.height / 2);
  };
  const drag = (from, to, ms) => gesture([from], [to], ms);
  /** Two fingers about `c`, from `d0` apart to `d1` apart, on a slant as a thumb and finger would be. */
  const pinch = (c, d0, d1, ms) => {
    const at = (d) => [[c[0] - d * 0.42, c[1] + d * 0.26], [c[0] + d * 0.42, c[1] - d * 0.26]];
    return gesture(at(d0), at(d1), ms);
  };
  const frames = [];
  let n = 0;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const file = `frames/${String(n++).padStart(5, '0')}.jpg`;
    writeFileSync(dir + file, Buffer.from(data, 'base64'));
    frames.push({ t: metadata.timestamp, file });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });

  return {
    page, dir, marks, boxes, mark, box, point, glide, press, key, ease, tap, tapAt, drag, pinch,
    async start() {
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1, maxWidth: view.width * DPR, maxHeight: view.height * DPR });
      await page.waitForTimeout(300);
      // Nudge a repaint so the first frame arrives even on a still page.
      await page.evaluate(([x, y]) => window.__cur.move(x, y + 1, 50), REST);
      mark('start');
    },
    async finish(extra = {}) {
      await cdp.send('Page.stopScreencast');
      mark('end');
      writeFileSync(`${dir}take.json`, JSON.stringify({ kind, scheme, view, dpr: DPR, marks, boxes, frames, ...extra }, null, 1));
      console.log('frames', frames.length, 'span', (frames.at(-1).t - frames[0].t).toFixed(1), 's');
      await browser.close();
    },
  };
}
