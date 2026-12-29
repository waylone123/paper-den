# Paper Den + WaiLun Portfolio (V10)

This deployment uses the original Python Paper Den application and its original 3D hall, search workflow, bilingual reading, comparison, collection and note tools. The portfolio opens it in a full-screen iframe. No Lite UI is substituted.

## Deploy the free demo

1. On Render, manually sync the existing Blueprint (or create one for a fresh installation) using this repository and the branch `main`. Choose the existing `render.yaml`. The blueprint requests a free Python web service, a generated random session secret, and a single process.
2. After deployment, verify `/api/v2/health` and open `/portfolio` on the assigned URL. The integrated portfolio works on the same origin without cross-site cookies.
3. To continue using the Cloudflare portfolio domain, set the `remote` URL near the end of `app/static/portfolio.html` to the actual Render service address, then upload that file as `index.html`. If embedded storage is blocked, use Open separately in the toolbar or the same-origin `/portfolio` page.

Each visitor receives a signed anonymous session and a separate SQLite v2 store. The public demo has request and search limits. Free Render storage is temporary, so use the built-in JSON export/import to keep important collections. Free services can sleep after idle periods. The AI Research studio remains local-only; the public demo does not require a provider API key. Public full-text fetching is limited to a small group of trusted open scholarly repositories (arXiv, Europe PMC and NCBI); external source links are still available. No existing personal databases are included.

Local verification: install requirements then run `python -m pytest -q` and `node --test tests/*.cjs`. Run the application locally with `uvicorn app.main:app --port 8000`, then open `http://localhost:8000/portfolio`.
