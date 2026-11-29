// Records a walk round Leaderline for edit.py: the library in two layouts, a sheet pinched in and panned,
// a callout followed to the detail it names and back, another sheet found with Command-K, and back to
// the library. No Claude calls. With Leaderline on the stand-in sign-in (npm run dev:standin):
//   node record-nav.mjs <light|dark>     writes ./nav-<scheme>/
import { open, REST } from './capture.mjs';

const scheme = process.argv[2] || 'light';
const { page, mark, box, point, press, key, ease, start, finish } = await open('nav', scheme);
const steps = async (ms, fn) => {
  const n = Math.round(ms / 33);
  for (let i = 1; i <= n; i++) { await fn(ease(i / n)); await page.waitForTimeout(ms / n); }
};
const canvas = page.locator('[data-sheet-id] canvas').first();

await start();
await page.waitForTimeout(1000);

// The library: Thumbnails, then List, then back.
const list = page.getByRole('radio', { name: 'List', exact: true });
mark('toList');
await press(list, 800);
mark('list');
await page.waitForTimeout(1500);
mark('toThumbs');
await press(page.getByRole('radio', { name: 'Thumbnails', exact: true }), 600);
mark('thumbs');
await page.waitForTimeout(700);

// A sheet: open the 1st floor plan and pinch in at the kitchen.
mark('toSheet');
await press(page.getByRole('button', { name: /^Open A1\.2/ }), 900);
await canvas.waitFor();
mark('sheetShown');
await page.waitForTimeout(900);
const at = [744, 285];
await point(...at, 700);
mark('zoom');
// A trackpad pinch reaches the page as wheel events with Control held.
await page.keyboard.down('Control');
await steps(1300, async () => { await page.mouse.wheel(0, -3.6); });
await page.keyboard.up('Control');
mark('zoomed');
await page.waitForTimeout(500);

// Pan until the stair's note, SEE 3/A1.7, sits left of centre: a callout, drawn as a link.
const callout = page.getByRole('button', { name: /^Detail 3, on A1\.7/ });
await callout.waitFor({ state: 'attached', timeout: 10_000 });
const c = await callout.boundingBox();
const want = [430, 300];
const clamp = (v, m) => Math.max(-m, Math.min(m, v));
const to = [at[0] + clamp(want[0] - (c.x + c.width / 2), 420), at[1] + clamp(want[1] - (c.y + c.height / 2), 240)];
mark('pan');
await page.mouse.down();
await point(...to, 1100);
await page.mouse.up();
mark('panned');
await page.waitForTimeout(500);

// Follow it: where it goes is named on the way, then A1.7 opens at detail 3; then back to the plan.
mark('toCallout');
const b = await callout.boundingBox();
await point(b.x + b.width / 2, b.y + b.height / 2, 800);
await page.waitForTimeout(900);
mark('hover');
await page.evaluate(() => window.__cur.click());
await page.mouse.down(); await page.mouse.up();
await page.waitForURL(/a1-7/);
await canvas.waitFor();
mark('detailShown');
await page.waitForTimeout(1800);
mark('toTrailBack');
await press(page.getByRole('button', { name: /^Back to A1\.2/ }), 900);
await page.waitForURL(/a1-2/);
mark('backOnPlan');
await page.waitForTimeout(1000);

// Command-K: find the longitudinal section by its number, and open it.
mark('search');
await key('Meta+k', ['⌘', 'K']);
const field = page.getByRole('combobox', { name: 'Search' });
await field.waitFor();
await page.waitForTimeout(350);
await field.pressSequentially('A3.0', { delay: 110 });
await box('palette', page.getByRole('listbox', { name: 'Results' }));
mark('typed');
await page.waitForTimeout(900);
await key('Enter', ['↵']);
await page.waitForURL(/a3-0/);
await canvas.waitFor();
mark('sectionShown');
await page.waitForTimeout(1500);

// Back to the library, the pointer to where it began, so the last frame leads into the first.
mark('toBack');
await press(page.getByRole('button', { name: 'Back to Leaderline' }), 900);
await page.getByRole('heading', { name: 'All Sheets' }).waitFor();
mark('library');
await point(...REST, 900);
await page.waitForTimeout(1800);
mark('libraryAgain');
await finish();
