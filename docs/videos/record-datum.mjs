// Records Datum answering one question in the real app, for edit.py. Each run asks Claude once,
// so Leaderline needs ANTHROPIC_API_KEY. With Leaderline on the stand-in sign-in (npm run dev:standin):
//   node record-datum.mjs <light|dark> "<question>"     writes ./datum-<scheme>/
import { writeFileSync } from 'node:fs';
import { open } from './capture.mjs';

const scheme = process.argv[2] || 'light';
const question = process.argv[3] || 'What size is the front door?';
const { page, dir, boxes, mark, box, press, start, finish } = await open('datum', scheme);
await start();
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
const grow = await page.evaluate(() => window.__grow || []);
await finish({ grow, question });
