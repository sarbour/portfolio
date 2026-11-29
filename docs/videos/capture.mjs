// What both recordings share: Leaderline signed in at 1200x750, frames from the DevTools screencast
// at 3x, a drawn pointer that glides on the site's pen curve, keycaps for shortcuts, and timed marks
// and element boxes for edit.py. Set LEADERLINE to a Leaderline checkout (default ~/Dev/plans).
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';

const LEADERLINE = process.env.LEADERLINE ?? `${process.env.HOME}/Dev/plans`;
const { chromium } = await import(`${LEADERLINE}/node_modules/playwright/index.mjs`);
const { enter } = await import(`${LEADERLINE}/web/scripts/enter.mjs`);

export const VIEW = { width: 1200, height: 750 };
const DPR = 3;

/** Opens the app signed in, ready to record into ./<kind>-<scheme>/. */
export async function open(kind, scheme) {
  const dir = `${process.cwd()}/${kind}-${scheme}/`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(`${dir}frames`, { recursive: true });
  // Full Chromium with a forced scale: the headless shell's screencast stops at CSS size.
  const browser = await chromium.launch({ channel: 'chromium', args: [`--force-device-scale-factor=${DPR}`] });
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: DPR, colorScheme: scheme });
  // Headless Chromium draws no pointer, so draw one, with a ring on click; and keycaps for shortcuts.
  await context.addInitScript(() => {
    const install = () => {
      if (document.getElementById('__cur')) return;
      const c = document.createElement('div');
      c.id = '__cur';
      c.innerHTML = `<svg width="22" height="30" viewBox="0 0 22 30" style="display:block;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.35))"><path d="M2 2 L2 23 L7.5 17.8 L11.2 26.5 L14.6 25 L11 16.6 L18.5 16.6 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
      Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(900px,560px)' });
      const r = document.createElement('div');
      Object.assign(r.style, { position: 'fixed', left: '-14px', top: '-14px', width: '28px', height: '28px', borderRadius: '50%', border: '2px solid rgba(37,99,235,.9)', zIndex: 2147483646, pointerEvents: 'none', opacity: '0' });
      const k = document.createElement('div');
      Object.assign(k.style, { position: 'fixed', left: '50%', bottom: '96px', transform: 'translateX(-50%)', zIndex: 2147483647, pointerEvents: 'none', opacity: '0', display: 'flex', gap: '6px', font: '600 22px/1 system-ui, sans-serif' });
      document.documentElement.append(r, c, k);
      let pos = [900, 560];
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
        keys(labels, ms = 1100) {
          k.innerHTML = labels.map((l) => `<span style="min-width:44px;padding:10px 12px;border-radius:10px;background:rgba(17,17,17,.82);color:#fff;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.25)">${l}</span>`).join('');
          k.animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0', offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
        },
      };
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  });
  const page = await context.newPage();
  await page.goto('http://localhost:5174');
  await enter(page);
  await page.waitForTimeout(1500);

  const marks = {};
  const boxes = {};
  const mark = (name) => { marks[name] = Date.now() / 1000; console.log('mark', name); };
  const box = async (name, loc) => { boxes[name] = await loc.boundingBox(); };
  const point = async (x, y, ms) => {
    await Promise.all([page.evaluate(([x, y, ms]) => window.__cur.move(x, y, ms), [x, y, ms]), page.mouse.move(x, y, { steps: 12 })]);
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
  const frames = [];
  let n = 0;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const file = `frames/${String(n++).padStart(5, '0')}.jpg`;
    writeFileSync(dir + file, Buffer.from(data, 'base64'));
    frames.push({ t: metadata.timestamp, file });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });

  return {
    page, dir, marks, boxes, mark, box, point, glide, press, key,
    async start() {
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1, maxWidth: VIEW.width * DPR, maxHeight: VIEW.height * DPR });
      await page.waitForTimeout(300);
      // Nudge a repaint so the first frame arrives even on a still page.
      await page.evaluate(() => window.__cur.move(900, 561, 50));
      mark('start');
    },
    async finish(extra = {}) {
      await cdp.send('Page.stopScreencast');
      mark('end');
      writeFileSync(`${dir}take.json`, JSON.stringify({ kind, scheme, view: VIEW, dpr: DPR, marks, boxes, frames, ...extra }, null, 1));
      console.log('frames', frames.length, 'span', (frames.at(-1).t - frames[0].t).toFixed(1), 's');
      await browser.close();
    },
  };
}
