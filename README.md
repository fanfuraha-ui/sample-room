# Sample Room · 3D samples for Kenyan exporters

Turns a garment tech pack into an interactive 3D sample that an overseas buyer can rotate, recolour, pin comments on, check against the spec sheet and approve, from a link, without a physical sample on a plane.

The full design (architecture, database, screen flow, 30-day validation plan, software used) is in `Sample-Room-MVP-Report.pdf`.

## What's in the box

```
src/
  viewer/engine.js        Three.js viewer: loads GLB (meshopt/Draco), cloth material with
                          triplanar fabric texture, colourways, pins, measurement callouts,
                          render-on-demand. Lazy-loaded: not downloaded until a model is shown.
  viewer/fabrics.js       Jersey / rib / twill / piqué textures drawn on a canvas (0 bytes download)
  ui/Workspace.jsx        The split view used by both sides: model left; spec check,
                          comments, history, tech pack right
  ui/SampleViewer.jsx     Viewer wrapper: poster first on 2G / Data Saver, progress bar
  screens/                Dashboard, New tech pack, 3D desk (upload + checks), Review (buyer link), Notifications
  lib/workflow.js         Draft → Sent → Changes requested → Approved rules (mirrored in SQL)
  lib/spec.js             Spec vs 3D comparison, tolerance, buyer checklist
  lib/glb.js              Reads a .glb in the browser: size, triangles, textures, compression
  lib/notify.js           Who gets which email / WhatsApp, and the wording (shared with the edge function)
  lib/limits.js           File size, triangle and texture limits
  data/store.js           Data layer (demo mode: localStorage + IndexedDB)
  data/seed.js            Demo exporter, buyer, T-shirt and chino tech packs, history
public/models/            4 demo models (T-shirt v1/v2, chino v1/v2), 224–225 KB each
public/posters/           Still images shown before 3D loads
scripts/make-garments.mjs Builds the demo models from the spec sheets (stands in for the 3D artist)
supabase/migrations/      Schema, row-level security, buyer-link functions, storage buckets
supabase/functions/notify Edge function: sends email (Resend) and WhatsApp (Cloud API)
supabase/seed.sql         Same demo data for the hosted database
tests/                    Unit tests, end-to-end browser run, database checks (tests/db)
docs/screenshots/         Captured by the end-to-end run
```

## Run it

```bash
npm install
npm run dev                # http://localhost:5173
npm test                   # 23 unit tests
npm run build && npx vite preview --port 5182 &
CHROME_PATH=/usr/bin/google-chrome npm run e2e     # walks the whole loop, writes docs/screenshots
```

Demo review links (work on any device once the app is deployed): `#/r/demo-tee` and `#/r/demo-chino`.
Demo mode keeps data in the browser, so a comment made on a phone is not seen on a laptop. That needs the backend below.

## Connect the backend (Supabase)

1. Create a project. Run `supabase/migrations/001_schema.sql`, then `supabase/seed.sql`.
2. Upload `public/models/*.glb` to the `models` bucket under `demo/`.
3. Deploy the function: `supabase functions deploy notify`, set secrets `RESEND_API_KEY`, `MAIL_FROM`, `WA_TOKEN`, `WA_PHONE_ID`, `WA_TEMPLATE`, `APP_URL`.
4. Database → Webhooks: on INSERT into `notifications`, call the `notify` function.
5. Put the URL and anon key in `src/config.js`. (The Supabase data adapter that replaces `src/data/store.js` is the next build step; see the status report.)

Database checks: `cd tests/db && psql -f 00_supabase_stub.sql -f ../../supabase/migrations/001_schema.sql -f ../../supabase/seed.sql -f workflow_check.sql`

## Deploy

`.github/workflows/pages.yml` runs the tests, builds and publishes `dist/` on every push to `main` (repo Settings → Pages → Source: GitHub Actions, once).

Live: https://fanfuraha-ui.github.io/sample-room/ · buyer demos: [#/r/demo-tee](https://fanfuraha-ui.github.io/sample-room/#/r/demo-tee), [#/r/demo-chino](https://fanfuraha-ui.github.io/sample-room/#/r/demo-chino)

## Model rules for 3D artists

GLB, metres, Y up, front facing +Z. Main fabric material named `fabric` (recoloured per colourway), trims named `trim_…` (kept as is). Under 3 MB and 60k triangles; hard limits 15 MB and 200k. Compress with `npx gltfpack -i in.glb -o out.glb -cc`.
