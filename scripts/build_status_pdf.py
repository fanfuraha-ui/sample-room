"""Builds Sample-Room-Status.pdf: where the project stands, what is left, links and files.
Dates are written in by hand: update STATUS_DATE and the tables when regenerating.
Usage: python3 scripts/build_status_pdf.py [out.pdf]
"""
import os
import sys

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Spacer, PageBreak

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_pdf as B  # noqa: E402  (reuses fonts, colours, styles and helpers; also rebuilds the MVP report)

ROOT = B.ROOT
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'Sample-Room-Status.pdf')
STATUS_DATE = '18 December 2026'
P, table, bullets, analogy = B.P, B.table, B.bullets, B.analogy
REPO = 'fanfuraha-ui/sample-room'
LIVE = 'https://fanfuraha-ui.github.io/sample-room/'

st = [Spacer(1, 10 * mm), P('3D Sample Room: project status', 'title'), P(f'Where we stand on {STATUS_DATE}, what is still needed to call it complete, and where everything is.', 'sub')]

st.append(P('Where we are', 'h1'))
st.append(table([
    ['Stage', 'State'],
    ['MVP app (all core features)', '<b>Built and tested</b> in demo mode: runs fully in the browser with the two demo garments.'],
    ['Backend design (Supabase)', '<b>Written and tested</b> on Postgres 16: schema, security rules, buyer-link functions, storage limits, notify function.'],
    ['App connected to Supabase', '<b>Not yet.</b> The app talks to a browser-only data layer; the Supabase adapter is the next build step.'],
    ['Live website', f'<b>Live</b> at {LIVE} since 18 Dec 2026. Every push to main is tested, built and published automatically.'],
    ['Real email / WhatsApp sending', '<b>Not yet.</b> Code is written; needs Resend and Meta accounts and an approved WhatsApp template.'],
    ['Pilot with an exporter and buyer', '<b>Not started.</b> 30-day plan is in the MVP report, section 9.'],
], [52 * mm, 122 * mm], ok=(1, 2, 4), hl=(3, 5)))
st.append(analogy('The garment is cut, sewn and passed QC on the factory floor (the app works and is tested), but it has not been packed and shipped (deployed and connected to the shared database). Until then each person sees their own copy, like a sample that never left the sample room.'))

st.append(P('Your seven deliverables', 'h1'))
st.append(table([
    ['#', 'Deliverable', 'Status', 'Where'],
    ['1', 'Architecture overview', 'Done', 'MVP report section 2'],
    ['2', 'Database schema', 'Done, tested', 'Report section 3; supabase/migrations/001_schema.sql'],
    ['3', 'Screen-by-screen UI flow', 'Done', 'Report section 4 (15 screenshots, desktop and phone)'],
    ['4', 'Working code: 3D viewer, share link, comments, approval flow', 'Done in demo mode; backend functions done; app-to-Supabase wiring pending', 'code/ (src/, supabase/), report section 5'],
    ['5', '30-day validation plan', 'Done (plan); pilot not started', 'Report section 9'],
    ['6', 'Software used', 'Done', 'Report appendix'],
    ['7', 'Project status', 'Done', 'This document'],
], [8 * mm, 58 * mm, 52 * mm, 56 * mm]))

st.append(P('What works today (tested)', 'h2'))
st.extend(bullets([
    'Tech pack intake with PDF upload (10 MB limit), spec sheet with tolerances, colourways, trims, construction; T-shirt and trousers starting blocks.',
    '3D viewer: rotate, zoom, front/back/side, four colourways per garment, fabric surface (jersey, rib, twill, piqu\u00e9), measurement callouts, version switch, poster-first on slow links.',
    '3D desk: queue, .glb inspector (size, triangles, textures, compression, material names), measured values per point of measure, version publish.',
    'No-login buyer link with pinned comments and replies, spec check, checklist, approve / request changes, approval record with model SHA-256.',
    'Workflow Draft \u2192 Sent \u2192 Changes requested \u2192 Sent \u2192 Approved, enforced in the app and in SQL; full history per style.',
    'Notification outbox with one-tap WhatsApp and email (works with no backend); the Supabase function sends them automatically once set up.',
    '23 unit tests, end-to-end run in Chrome (desktop + phone), 10 database checks: all pass.',
]))

st.append(B.CondPageBreak(120 * mm))
st.append(P('What remains to call it complete', 'h1'))
st.append(P('In order. \u201cYou\u201d means a click or account only you can do; everything else I can do once the step before is in place.'))
st.append(table([
    ['#', 'Step', 'Who', 'Effort', 'Why it matters'],
    ['1', f'<b>Done 18 Dec.</b> Public repo <font face="Mono">{REPO}</font> created, code pushed, GitHub Pages switched on.', 'You + me', 'done', f'Live at {LIVE}; demo review links open on any phone.'],
    ['2', 'Create a Supabase project (free tier); share the URL and anon key. Run the two SQL files; upload the 4 models; set the notify webhook.', 'You (account), me (setup)', '1 h', 'Shared data: a buyer\u2019s comment on a phone shows up on the factory laptop.'],
    ['3', 'Supabase data adapter in the app (src/data/remote.js) + staff sign-in by email link; buyer page calls review_* functions; uploads to Storage.', 'Me', '3\u20134 days', 'Turns the demo into a multi-user product. The data layer was built as a swap-in point for this.'],
    ['4', 'Private model files: short-lived signed URLs for the buyer (small edge function), revoke / expiry buttons in the UI.', 'Me', '1 day', 'Stops a forwarded file URL from outliving the review link.'],
    ['5', 'Email: Resend account + verify a sending domain. WhatsApp: Meta Business verification, a phone number, approve the \u201csample_update\u201d template.', 'You (accounts), me (config)', 'Email 1 day; WhatsApp 1\u20133 weeks (Meta review)', 'Automatic alerts. Until then the one-tap buttons work.'],
    ['6', 'Real 3D models for the pilot from Blender (and one CLO export if the buyer uses CLO).', '3D artist', '2\u20134 days per garment', 'The demo models are spec-true blocks, not draped samples.'],
    ['7', 'Test on real devices: a low-end Android on Safaricom / Airtel 3G and 4G; the buyer\u2019s iPhone.', 'You + me', '\u00bd day', 'Confirms load times; the poster-first path has only been tested in a desktop browser.'],
    ['8', 'Run the 30-day pilot and write the result.', 'You, exporter, buyer', '30 days', 'The only real proof that buyers approve faster.'],
], [7 * mm, 70 * mm, 27 * mm, 22 * mm, 48 * mm]))
st.append(P('Later, not needed for the pilot', 'h2'))
st.extend(bullets([
    'Reading measurements out of the tech pack PDF automatically.',
    'Graded sizes (show S\u2013XXL, not only the sample size) and avatar / fit view.',
    'Side-by-side v1 vs v2 view; screenshot export of a pinned view for email.',
    'Swahili interface for factory staff (buyers stay English).',
    'Native CLO (.zprj) preview; today the artist exports glTF from CLO.',
]))
st.append(P('Known limits of this build', 'h2'))
st.extend(bullets([
    'Demo data lives in each browser: two people on two devices (even on the live site) do not see each other\u2019s changes until step 3.',
    'Times in demo mode come from the browser clock; in Supabase they come from the server (that is the audit-grade one).',
    'The demo garments were built by a script from the spec sheets, so their 3D values match the spec by construction (apart from the two planted faults). Realism was raised twice on 18 Dec (torso-true shapes, baked ambient occlusion, real-scale knit and twill normal maps, colour-true tone mapping, stitching, folds), but they are still script-built garments: true photographic realism needs a 3D artist’s CLO / Browzwear garment simulated on an avatar, with scanned fabric (U3M/AXF) textures. The viewer already displays those.',
    'The buyer review link has no expiry by default; expiry exists in the database but has no button yet.',
]))

st.append(PageBreak())
st.append(P('Links', 'h1'))
st.append(table([
    ['What', 'Link', 'State'],
    ['Live app', LIVE, 'Live'],
    ['Buyer demo: tee (approve here)', LIVE + '#/r/demo-tee', 'Live'],
    ['Buyer demo: chino (inseam short)', LIVE + '#/r/demo-chino', 'Live'],
    ['Repository', 'https://github.com/' + REPO, 'Public, auto-deploys'],
    ['Run locally now', '<font face="Mono">npm install &amp;&amp; npm run dev</font> \u2192 http://localhost:5173', 'Works today'],
], [46 * mm, 92 * mm, 36 * mm]))
st.append(P('Files (project folder 3d-sample-room/)', 'h1'))
st.append(table([
    ['File', 'What it is'],
    ['Sample-Room-MVP-Report.pdf', 'Architecture, schema, screens, code, model guidance, seed garments, 30-day plan, software used'],
    ['Sample-Room-Status.pdf', 'This document'],
    ['sample-room-code.zip', 'Everything below in one download'],
    ['code/src/', 'React app: viewer/ (Three.js), ui/, screens/, lib/ (workflow, spec, glb, notify), data/ (store, seed)'],
    ['code/public/models/', 'Demo models: tee-v1, tee-v2, trousers-v1, trousers-v2 (.glb, 224\u2013225 KB)'],
    ['code/supabase/', 'migrations/001_schema.sql, seed.sql, functions/notify'],
    ['code/tests/', 'Unit tests, e2e.browser.mjs, db/workflow_check.sql'],
    ['code/scripts/', 'make-garments.mjs (demo models), make-posters.mjs, build-seed-sql.mjs, build_pdf.py, build_status_pdf.py'],
    ['code/docs/screenshots/', '17 screenshots from the end-to-end run'],
    ['code/.github/workflows/pages.yml', 'Test, build and publish to GitHub Pages on every push'],
], [56 * mm, 118 * mm]))
st.append(P('Rebuild the reports with <font face="Mono">python3 scripts/build_pdf.py</font> and <font face="Mono">python3 scripts/build_status_pdf.py</font>.', 'small'))


def on_page(c, doc):
    c.saveState()
    c.setFont('Sans', 7.5)
    c.setFillColor(B.GREY)
    c.drawString(18 * mm, 10 * mm, f'3D Sample Room \u00b7 status \u00b7 {STATUS_DATE}')
    c.drawRightString(192 * mm, 10 * mm, str(doc.page))
    c.setStrokeColor(B.TAPE)
    c.setLineWidth(2)
    c.line(18 * mm, 287 * mm, 40 * mm, 287 * mm)
    c.restoreState()


doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm, title='3D Sample Room \u00b7 Status')
doc.build(st, onFirstPage=on_page, onLaterPages=on_page)
print('wrote', OUT)
