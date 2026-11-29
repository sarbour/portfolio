# spencerarbour.com

One hand-written page (`public/index.html`) and one stylesheet (`public/styles.css`). README.md explains the design, the layout and how it deploys: read it before changing the page.

## Commits and pull requests

- Commit titles: `prefix: description`, lower case, from the prefix list in README.md › Commits and pull requests.
- PR title and body: write them with `/draft-pr`, which fills `.github/PULL_REQUEST_TEMPLATE.md`. The PR title follows the same `prefix: description` form.
- Writing in commits and PRs: active voice, sentence-case headings, no em dashes.
- `main` deploys to production on every push. Work on a branch and open a PR.

## Checking a change

- Serve locally: `python3 -m http.server 8080 -d public`.
- Check every change on a phone width (390 px) and on desktop, in light and dark mode. Visitors often arrive on a phone.
- Run Lighthouse before and after; scores should not drop.
