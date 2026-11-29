# spencerarbour.com

Plain HTML and CSS in `public/`. No build step.

```bash
python3 -m http.server 8080 -d public   # preview at http://localhost:8080
```

Every push to `main` deploys to Cloudflare (`.github/workflows/deploy.yml`, using the
`CLOUDFLARE_API_TOKEN` repo secret). `npx wrangler deploy` still works by hand.

To add a project, copy the `<article class="project">` block in `public/index.html`.
