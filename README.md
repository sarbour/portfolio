# spencerarbour.com

My personal site, featuring [Leaderline](https://leaderline.io), a web app I'm building that reads construction drawing sets. It's one hand-written HTML page and one stylesheet, with no framework and no build step.

<a href="https://spencerarbour.com">
  <picture>
    <source srcset="docs/screenshot-dark.webp" media="(prefers-color-scheme: dark)">
    <img src="docs/screenshot-light.webp" alt="The top of spencerarbour.com: the SA callout mark, the name Spencer Arbour, a short introduction, and the start of the Work section featuring Leaderline.">
  </picture>
</a>

## Design

The page is laid out like a construction drawing sheet, because that's where I come from: before software I was a structural engineer and a construction office engineer.

- **The mark** is a detail-callout bubble, the split circle a drawing uses to say "detail S, on sheet A". Its letters are single strokes, the way hand drafting was lettered. It draws itself once when the page loads (ring, then bar, then letters), and is shown finished for anyone who has reduced motion turned on.
- **Sub-section titles** follow drawing symbols. Datum's sits on a dash-dot level line from a datum symbol, the way a drawing marks an elevation; the MCP part is a detail title, a lettered bubble on a heavy line. Lines are 2px (heavy) or 1px (thin). Only the section titles are numbered, in redline; details are lettered in ink so the two don't compete.
- **The footer** is a sheet's title block: drawn by, sheet title, sheet number, with the mark where a firm's logo would sit.
- **Colour** is paper, ink and one redline accent, the colour of markups. Every colour is a token with a light and a dark value, and the page follows the system theme, screenshots included.
- **Type** is Barlow and Barlow Condensed, hosted with the site. The face used for the name is preloaded so it doesn't swap in late.

## Layout

```
public/            everything that's served
  index.html       the page
  styles.css       all of the styling
  fonts/           Barlow, latin subset
  img/             Leaderline screenshots, light and dark versions
  video/           the Datum, walkthrough and phone loops, light and dark: MP4, WebM and a WebP poster each
  og.png           the card shown when the link is shared
  resume.pdf       the résumé the page links to
docs/              README images, the share card's and the videos' sources, the five-second test (not deployed)
wrangler.jsonc     Cloudflare Workers config: serves public/ at spencerarbour.com
```

## Run it locally

```bash
python3 -m http.server 8080 -d public
```

Then open http://localhost:8080.

## Deploy

Every push to `main` deploys to Cloudflare Workers through [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), using the `CLOUDFLARE_API_TOKEN` repository secret. `npx wrangler deploy` does the same by hand.

To add a project to the page, copy the `<article class="project">` block in `public/index.html`.

## Share card

`public/og.png` is the card shown when the link is shared. Its source is `docs/og.html`, drawn with the site's own fonts and mark. After changing it, render it again from the repository root:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=3000 --screenshot=public/og.png "file://$PWD/docs/og.html"
```

## Videos

`public/video/` holds three silent loops of Leaderline with the American Farmhouse sample set, light and dark, each as MP4, WebM and a WebP poster:

- `datum-*`: Datum answers "What size is the front door?" and its citation opens the door schedule on sheet A4.3 (about 20 s).
- `walkthrough-*`: the library as thumbnails and as a list, a sheet pinched in and panned, a callout followed to its detail and back, and another sheet found with ⌘K (about 28 s).
- `phone-*`: Leaderline in Safari on an iPhone 17 Pro simulator, against leaderline.io, in a plain iPhone body with a dot for each finger (about 28 s, portrait).

The page loads each only when it's near the screen, and shows the poster instead for anyone with reduced motion turned on.

They're real runs, not mock-ups. To make one again, start Leaderline on the stand-in sign-in (its `run-leaderline` skill says how; Datum also needs `ANTHROPIC_API_KEY`). Then, from the repository root, work in a scratch folder, since each take is several hundred MB:

```bash
REPO=$PWD && cd "$(mktemp -d)"
LEADERLINE=~/Dev/plans node $REPO/docs/videos/record-nav.mjs light
python3 $REPO/docs/videos/edit.py nav-light
sh $REPO/docs/videos/encode.sh nav-light $REPO/public/video/walkthrough-light
```

For the Datum loop, record with `record-datum.mjs light "What size is the front door?"` (giving `datum-light`), then edit and encode the same way. Repeat each for `dark`.

The iPhone loop is recorded from the simulator, not a browser. Boot an iPhone 17 Pro, set its status bar to 9:41 (`xcrun simctl status_bar <udid> override --time 9:41 ...`), sign in to leaderline.io in Safari and open the American Farmhouse project at the top of its library. Then, with `axe` (the touch tool XcodeBuildMCP ships) on `PATH` or in `AXE`:

```bash
python3 $REPO/docs/videos/record-ios.py <udid> ios-light
python3 $REPO/docs/videos/edit-ios.py ios-light
sh $REPO/docs/videos/encode.sh ios-light $REPO/public/video/phone-light
```

`record-ios.py` records the screen with `simctl io recordVideo` and logs every touch it sends. axe has one finger, so the script stops at the pinch and prints its path: send it as a two-finger touch path from the iOS Simulator tool, then `touch ios-light/go`. iOS records no touches of its own, and Device Hub has no setting to show them, so `edit-ios.py` draws a dot for each finger from the log (it finds the pinch in the video), puts the screen in a black iPhone body and trims the waits.

`capture.mjs` signs in, draws an eased pointer and shortcut keycaps, and saves 3x frames from the DevTools screencast with the time of each step. `edit.py` cuts a take to length, eases a camera onto what matters, dissolves the end into the first frame and saves the poster. `encode.sh` codes both ends of the loop alike so it loops without a jump. Datum words its answer differently each run, so check a take's answer against sheet A4.3 before using it.

## Commits and pull requests

Commit titles are `prefix: description`, in lower case. Full list of prefixes:

- `feat`: a new part of the page
- `fix`: something that was broken
- `content`: words, images or the résumé
- `style`: how something looks, with no change to what it says
- `docs`: this README and `docs/`
- `ci`: the deploy workflow
- `chore`: configuration and housekeeping

Pull requests fill in [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md).

## Measure

The page has one job: get a hiring manager to open the résumé or send an email. Three things show whether it does.

- **Visits.** Cloudflare Web Analytics is turned on for the zone with automatic setup, so its beacon is added at the edge. There's nothing for it in this repo, and it sets no cookies. Look under Analytics & Logs → Web Analytics in the Cloudflare dashboard.
- **Where visits came from.** LinkedIn and most mail clients strip the referrer, so add `?ref=<where>` to every link I send out, for example `https://spencerarbour.com/?ref=higharc` or `?ref=linkedin-note`. The query string is visible in the zone's HTTP traffic analytics, filtered by query.
- **Résumé opens.** Requests for `/resume.pdf` in the zone's HTTP traffic, filtered by path. Scanners hit this site constantly, so read the count next to the visit count, not alone.

Traffic is a few dozen visits a month, far too little for A/B tests. Change things on purpose, then check with the [five-second test](docs/five-second-test.md).

## Credits

- The drawings in the Leaderline screenshots are *[American Farmhouse](https://freefarmhouse.com)* by Jay Osborne, shared under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), and a synthetic test set.
- [Barlow](https://github.com/jpt/barlow) by Jeremy Tribby, under the SIL Open Font License.
