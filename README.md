# spencerarbour.com

Plain HTML and CSS in `public/`. No build step.

```bash
python3 -m http.server 8080 -d public   # preview at http://localhost:8080
npx wrangler deploy                      # publish to Cloudflare
```

To add a project, copy the `<article class="project">` block in `public/index.html`.
