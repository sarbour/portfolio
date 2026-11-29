// Records Leaderline on a phone, by touch, for edit.py: the library scrolled, a sheet pinched open and
// panned, a callout tapped through to its detail and back, another sheet picked from the sheet's title,
// and back to the library. No Claude calls, nothing written.
// With Leaderline on the stand-in sign-in (npm run dev:standin):
//   node record-phone.mjs <light|dark>     writes ./phone-<scheme>/
import { open } from './capture.mjs';

const scheme = process.argv[2] || 'light';
const { page, mark, box, tap, drag, pinch, start, finish } = await open('phone', scheme, { phone: true });
const canvas = page.locator('[data-sheet-id] canvas').first();
const centre = async (loc) => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

await start();
await page.waitForTimeout(1100);

// The library, two sheets to a row: a thumb's scroll down to the floor plans.
mark('scroll');
await drag([200, 660], [205, 420], 800);
mark('scrolled');
await page.waitForTimeout(700);
mark('toSheet');
await tap(page.getByRole('button', { name: /^Open A1\.2/ }));
await canvas.waitFor();
mark('sheetShown');
await page.waitForTimeout(1000);

// Two fingers open the plan at the kitchen; one finger pans to the stair's note.
const sheet = await page.locator('[data-sheet-id]').first().boundingBox();
const kitchen = [sheet.x + sheet.width * 0.6, sheet.y + sheet.height * 0.33];
mark('pinch');
await pinch(kitchen, 70, 300, 1400);
mark('pinched');
await page.waitForTimeout(600);
const callout = page.getByRole('button', { name: /^Detail 3, on A1\.7/ });
const [cx, cy] = await centre(callout);
const want = [180, 400];
const from = [230, 520];
mark('pan');
await drag(from, [from[0] + Math.max(-300, Math.min(300, want[0] - cx)), from[1] + Math.max(-300, Math.min(300, want[1] - cy))], 1000);
mark('panned');
await page.waitForTimeout(700);

// Tap the callout: A1.7 opens at detail 3. Then back to the plan.
mark('tapCallout');
await tap(callout);
await page.waitForURL(/a1-7/);
await canvas.waitFor();
mark('detailShown');
await page.waitForTimeout(1800);
mark('tapBack');
await tap(page.getByRole('button', { name: /^Back to A1\.2/ }));
await page.waitForURL(/a1-2/);
mark('backOnPlan');
await page.waitForTimeout(1000);

// The sheet's title opens the list of sheets: scroll it with a thumb and pick the section.
mark('tapTitle');
await tap(page.getByRole('button', { name: /go to another sheet$/ }));
const sheets = page.getByRole('listbox', { name: 'Sheets' });
await sheets.waitFor();
await box('sheets', sheets);
mark('list');
await page.waitForTimeout(700);
const section = sheets.getByRole('option', { name: /^A3\.0/ });
const lb = await sheets.boundingBox();
for (let i = 0; i < 4; i++) {
  const o = await section.boundingBox();
  if (o && o.y + o.height < lb.y + lb.height - 40) break;
  await drag([lb.x + lb.width / 2, lb.y + lb.height - 60], [lb.x + lb.width / 2, lb.y + lb.height - 60 - Math.min(260, lb.height - 120)], 650);
  await page.waitForTimeout(350);
}
mark('found');
await page.waitForTimeout(400);
await tap(section);
await page.waitForURL(/a3-0/);
await canvas.waitFor();
mark('sectionShown');
await page.waitForTimeout(1600);

// Back to the library, and up to the top, so the last frame leads into the first.
mark('toBack');
await tap(page.getByRole('button', { name: 'Back to Leaderline' }));
await page.getByRole('heading', { name: 'All Sheets' }).waitFor();
mark('library');
await page.waitForTimeout(600);
// The library scrolls inside its own box, and comes back where it was left.
const scrolled = () => page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')].map((e) => e.scrollTop)));
for (let i = 0; i < 3 && (await scrolled()) > 0; i++) {
  await drag([205, 300], [200, 620], 800);
  await page.waitForTimeout(400);
}
mark('top');
await page.waitForTimeout(1600);
mark('libraryAgain');
await finish();
