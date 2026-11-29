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
  og.png           the card shown when the link is shared
docs/              images for this README (not deployed)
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

## Credits

- The drawings in the Leaderline screenshots are *[American Farmhouse](https://freefarmhouse.com)* by Jay Osborne, shared under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), and a synthetic test set.
- [Barlow](https://github.com/jpt/barlow) by Jeremy Tribby, under the SIL Open Font License.
