// Records a walk round Leaderline for edit.py: the library in two layouts, a sheet zoomed and panned,
// another found with Command-K, and back to the library. No Claude calls.
// With Leaderline on the stand-in sign-in (npm run dev:standin):
//   node record-nav.mjs <light|dark>     writes ./nav-<scheme>/
import { open } from './capture.mjs';

const scheme = process.argv[2] || 'light';
const { page, mark, box, point, press, key, start, finish } = await open('nav', scheme);
const ease = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
const steps = async (ms, fn) => {
  const n = Math.round(ms / 33);
  for (let i = 1; i <= n; i++) { await fn(ease(i / n), i / n); await page.waitForTimeout(ms / n); }
};
const canvas = page.locator('[data-sheet-id] canvas').first();

await start();
await page.waitForTimeout(1000);

// The library: Thumbnails, then List, then back.
const list = page.getByRole('radio', { name: 'List', exact: true });
await box('layouts', list);
mark('toList');
await press(list, 800);
mark('list');
await page.waitForTimeout(1500);
mark('toThumbs');
await press(page.getByRole('radio', { name: 'Thumbnails', exact: true }), 600);
mark('thumbs');
await page.waitForTimeout(700);

// A sheet: open the 1st floor plan, pinch in at the kitchen, pan.
const sheet = page.getByRole('button', { name: /^Open A1\.2/ });
mark('toSheet');
await press(sheet, 900);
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
mark('pan');
await page.mouse.down();
const to = [at[0] + 330, at[1] + 70];
await page.evaluate(([x, y]) => window.__cur.move(x, y, 1100), to);
await steps(1100, async (u) => { await page.mouse.move(at[0] + (to[0] - at[0]) * u, at[1] + (to[1] - at[1]) * u); });
await page.mouse.up();
mark('panned');
await page.waitForTimeout(700);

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
await page.waitForTimeout(1700);

// Back to the library, so the last frame leads into the first.
mark('toBack');
await press(page.getByRole('button', { name: 'Back to Leaderline' }), 900);
await page.getByRole('heading', { name: 'All Sheets' }).waitFor();
mark('library');
await page.evaluate(() => window.__cur.move(900, 560, 900));
await page.waitForTimeout(2000);
mark('libraryAgain');
await finish();
