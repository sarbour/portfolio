// Records Datum answering one question in the real app: CDP screencast frames (JPEG, 3x) plus
// timed marks and element boxes for edit.py. Each run asks Claude once.
// Usage, with Leaderline running on the stand-in sign-in (npm run dev:standin):
//   LEADERLINE=~/Dev/plans node record.mjs <light|dark> "<question>"
// Writes take-<scheme>/ in the current folder.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';

const LEADERLINE = process.env.LEADERLINE ?? `${process.env.HOME}/Dev/plans`;
const { chromium } = await import(`${LEADERLINE}/node_modules/playwright/index.mjs`);
const { enter } = await import(`${LEADERLINE}/web/scripts/enter.mjs`);

const scheme = process.argv[2] || 'light';
const question = process.argv[3] || 'What size is the front door?';
const dir = `${process.cwd()}/take-${scheme}/`;
rmSync(dir, { recursive: true, force: true });
mkdirSync(`${dir}frames`, { recursive: true });

const VIEW = { width: 1200, height: 750 };
// Full Chromium with a forced scale: the headless shell's screencast stops at CSS size.
const browser = await chromium.launch({ channel: 'chromium', args: ['--force-device-scale-factor=3'] });
const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3, colorScheme: scheme });
// A drawn pointer: headless Chromium has none. Eased like the site's pen curve; a ring on click.
await context.addInitScript(() => {
  const install = () => {
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div');
    c.id = '__cur';
    c.innerHTML = `<svg width="22" height="30" viewBox="0 0 22 30" style="display:block;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.35))"><path d="M2 2 L2 23 L7.5 17.8 L11.2 26.5 L14.6 25 L11 16.6 L18.5 16.6 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(900px,560px)' });
    const r = document.createElement('div');
    Object.assign(r.style, { position: 'fixed', left: '-14px', top: '-14px', width: '28px', height: '28px', borderRadius: '50%', border: '2px solid rgba(37,99,235,.9)', zIndex: 2147483646, pointerEvents: 'none', opacity: '0' });
    document.documentElement.append(r, c);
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
let cursor = [900, 560];
async function glide(loc, ms = 750, dx = 0, dy = 0) {
  const b = await loc.boundingBox();
  const x = b.x + b.width / 2 + dx, y = b.y + b.height / 2 + dy;
  await Promise.all([page.evaluate(([x, y, ms]) => window.__cur.move(x, y, ms), [x, y, ms]), page.mouse.move(x, y, { steps: 12 })]);
  cursor = [x, y];
}
async function press(loc, ms) {
  await glide(loc, ms);
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__cur.click());
  await page.mouse.down(); await page.mouse.up();
}

const cdp = await context.newCDPSession(page);
const frames = [];
let n = 0;
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const file = `frames/${String(n++).padStart(5, '0')}.jpg`;
  writeFileSync(dir + file, Buffer.from(data, 'base64'));
  frames.push({ t: metadata.timestamp, file });
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1, maxWidth: VIEW.width * 3, maxHeight: VIEW.height * 3 });
await page.waitForTimeout(300);
// Nudge a repaint so the first frame arrives even on a still page.
await page.evaluate(() => window.__cur.move(900, 561, 50));
mark('start');
await page.waitForTimeout(1200);

const ask = page.getByPlaceholder(/^Ask Datum/);
await box('askbox', ask);
mark('glideAsk');
await press(ask, 900);
mark('typing');
await ask.pressSequentially(question, { delay: 55 });
mark('typed');
await page.waitForTimeout(350);
const send = page.getByRole('button', { name: 'Send' });
await box('send', send);
await press(send, 450);
mark('sent');

const log = page.getByRole('log');
await log.waitFor({ timeout: 20_000 });
// How the answer grows, to find the streaming in the frames.
await log.evaluate((l) => {
  window.__grow = [];
  const note = () => window.__grow.push([Date.now() / 1000, l.innerText.length]);
  new MutationObserver(note).observe(l, { subtree: true, childList: true, characterData: true });
  note();
});
mark('chatShown');
const stop = page.getByRole('button', { name: 'Stop' });
await stop.waitFor({ timeout: 20_000 }).catch(() => {});
await page.waitForFunction(() => {
  const l = document.querySelector('[role=log]');
  return l && l.innerText.length > 80;
}, null, { timeout: 60_000 });
mark('answerStarted');
await stop.waitFor({ state: 'detached', timeout: 120_000 });
mark('answerDone');
await page.waitForTimeout(300);
await box('log', log);
const qbubble = log.getByText(question, { exact: true }).first();
await box('question', qbubble).catch(() => {});
const cites = log.getByRole('button', { name: /^A\d\.\d/ });
const citeCount = await cites.count();
const citeNames = [];
for (let i = 0; i < citeCount; i++) citeNames.push(await cites.nth(i).textContent());
const answerText = await log.innerText();
writeFileSync(`${dir}answer.txt`, `${answerText}\n\nCITATIONS: ${citeNames.join(', ')}\n`);
console.log(answerText, '\nCITES', citeNames);
// Open the door schedule's citation (its row holds the size, maker and type), else the last A4.3 one.
const bySchedule = log.getByRole('button', { name: /schedule/i });
const cite = (await bySchedule.count()) ? bySchedule.first() : log.getByRole('button', { name: 'A4.3' }).last();
console.log('clicking', await cite.textContent());
await box('cite', cite);
// Boxes of each paragraph of the answer, for framing
boxes.answerParas = await log.evaluate((l) => [...l.querySelectorAll('p, li, h1, h2, h3, table')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, text: e.innerText.slice(0, 80) }; }));
await page.waitForTimeout(1500);
mark('glideCite');
await press(cite, 800);
mark('citeClicked');
await page.locator('[data-sheet-id] canvas').first().waitFor({ timeout: 20_000 });
mark('sheetShown');
boxes.citeUrl = page.url();
await page.waitForTimeout(900);
mark('putAway');
await press(page.getByRole('button', { name: 'Put the conversation away' }), 650);
await page.waitForTimeout(500);
await page.evaluate(() => window.__cur.move(1150, 700, 900));
mark('sheetClear');
await page.waitForTimeout(3600);
mark('sheetHeld');
// edit.py finds the box round the cited spot in this screenshot.
await page.screenshot({ path: `${dir}sheet-final.png` });
// Back to the library, so the last frame leads into the first.
const back = page.getByRole('button', { name: 'Back to Leaderline' });
await press(back, 900);
mark('backClicked');
await page.getByRole('heading', { name: 'All Sheets' }).waitFor();
await page.evaluate(() => window.__cur.move(900, 560, 900));
await page.waitForTimeout(2200);
mark('libraryAgain');
await cdp.send('Page.stopScreencast');
mark('end');
const grow = await page.evaluate(() => window.__grow || []);
writeFileSync(`${dir}take.json`, JSON.stringify({ grow, scheme, question, view: VIEW, dpr: 3, marks, boxes, frames, url: page.url() }, null, 1));
console.log('frames', frames.length, 'span', (frames.at(-1).t - frames[0].t).toFixed(1), 's');
await browser.close();
