"""Builds Sample-Room-MVP-Report.pdf: architecture, database, screen flow,
working code, model guidance, seed garments, 30-day validation plan and the
software used. Screenshots come from tests/e2e.browser.mjs.
Usage: python3 scripts/build_pdf.py [out.pdf]   (needs reportlab and Pillow)
"""
import io
import json
import math
import os
import sys

from PIL import Image
from reportlab.graphics.shapes import Drawing, Line, Polygon, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (CondPageBreak, Image as RLImage, KeepTogether, PageBreak, Paragraph, Preformatted,
                                SimpleDocTemplate, Spacer, Table, TableStyle)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'Sample-Room-MVP-Report.pdf')
SHOTS = os.path.join(ROOT, 'docs', 'screenshots')
META = {m: json.load(open(os.path.join(ROOT, 'src', 'data', 'models', m + '.json'))) for m in ['tee-v1', 'tee-v2', 'trousers-v1', 'trousers-v2']}

FD = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('Sans', FD + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('Sans-B', FD + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('Serif-B', FD + 'DejaVuSerif-Bold.ttf'))
pdfmetrics.registerFont(TTFont('Mono', FD + 'DejaVuSansMono.ttf'))
registerFontFamily('Sans', normal='Sans', bold='Sans-B', italic='Sans', boldItalic='Sans-B')

INK = colors.HexColor('#1f1d1a')
TAPE = colors.HexColor('#e8b931')
TAPE_SOFT = colors.HexColor('#fbf0cc')
PIN = colors.HexColor('#c8361f')
PIN_SOFT = colors.HexColor('#f6dcd5')
OK = colors.HexColor('#2f6b3c')
OK_SOFT = colors.HexColor('#dcebd9')
CHALK = colors.HexColor('#3d5a80')
GREY = colors.HexColor('#57524a')
PAPER = colors.HexColor('#f3efe6')
LINE = colors.HexColor('#d8d0bf')

S = {
    'title': ParagraphStyle('title', fontName='Serif-B', fontSize=30, leading=35, textColor=INK, spaceAfter=6),
    'sub': ParagraphStyle('sub', fontName='Sans', fontSize=12.5, leading=18, textColor=GREY, spaceAfter=14),
    'h1': ParagraphStyle('h1', fontName='Serif-B', fontSize=19, leading=24, textColor=INK, spaceBefore=2, spaceAfter=8),
    'h2': ParagraphStyle('h2', fontName='Sans-B', fontSize=12, leading=16, textColor=INK, spaceBefore=10, spaceAfter=4),
    'p': ParagraphStyle('p', fontName='Sans', fontSize=9.5, leading=14, textColor=INK, spaceAfter=6),
    'small': ParagraphStyle('small', fontName='Sans', fontSize=8.2, leading=11, textColor=GREY),
    'cap': ParagraphStyle('cap', fontName='Sans', fontSize=8.2, leading=11, textColor=GREY, spaceBefore=3, spaceAfter=10),
    'cell': ParagraphStyle('cell', fontName='Sans', fontSize=8.2, leading=11, textColor=INK),
    'cellb': ParagraphStyle('cellb', fontName='Sans-B', fontSize=8.2, leading=11, textColor=INK),
    'analogy': ParagraphStyle('analogy', fontName='Sans', fontSize=9.3, leading=13.5, backColor=TAPE_SOFT, borderPadding=(6, 8, 6, 8),
                              spaceBefore=6, spaceAfter=12, leftIndent=8, rightIndent=8, textColor=INK),
    'code': ParagraphStyle('code', fontName='Mono', fontSize=7.0, leading=9.2, textColor=INK),
    'bullet': ParagraphStyle('bullet', fontName='Sans', fontSize=9.5, leading=14, textColor=INK, leftIndent=12, bulletIndent=2, spaceAfter=2),
}


def P(t, s='p'):
    return Paragraph(t, S[s])


def bullets(items):
    return [Paragraph(i, S['bullet'], bulletText='•') for i in items]


def analogy(t):
    return Paragraph(f'<b>Analogy.</b> {t}', S['analogy'])


def code(text):
    t = Table([[Preformatted(text.strip('\n'), S['code'])]], colWidths=[174 * mm])
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), PAPER), ('LEFTPADDING', (0, 0), (-1, -1), 7),
                           ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
                           ('LINEBEFORE', (0, 0), (0, -1), 3, TAPE)]))
    return t


def table(rows, widths, header=True, zebra=True, hl=(), ok=()):
    data = [[c if not isinstance(c, str) else Paragraph(c, S['cellb' if (header and r == 0) else 'cell']) for c in row] for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    st = [('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), 0.4, LINE),
          ('TOPPADDING', (0, 0), (-1, -1), 3.5), ('BOTTOMPADDING', (0, 0), (-1, -1), 3.5),
          ('LEFTPADDING', (0, 0), (-1, -1), 5), ('RIGHTPADDING', (0, 0), (-1, -1), 5)]
    if header:
        st.append(('LINEBELOW', (0, 0), (-1, 0), 1.4, INK))
    if zebra:
        st += [('BACKGROUND', (0, r), (-1, r), PAPER) for r in range(1 if header else 0, len(rows)) if r % 2 == 0]
    st += [('BACKGROUND', (0, r), (-1, r), PIN_SOFT) for r in hl]
    st += [('BACKGROUND', (0, r), (-1, r), OK_SOFT) for r in ok]
    t.setStyle(TableStyle(st))
    return t


def shot(name, width, crop=None):
    im = Image.open(os.path.join(SHOTS, name)).convert('RGB')
    if crop:
        im = im.crop(crop)
    w = 1300 if width > 120 * mm else 800
    im = im.resize((w, int(w * im.height / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=82)
    buf.seek(0)
    img = RLImage(buf, width=width, height=width * im.height / im.width)
    t = Table([[img]], colWidths=[width])
    t.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), 0.6, LINE)] + [(k, (0, 0), (-1, -1), 0) for k in ('LEFTPADDING', 'RIGHTPADDING', 'TOPPADDING', 'BOTTOMPADDING')]))
    return t


def fig(name, caption, width=174 * mm, crop=None):
    return KeepTogether([shot(name, width, crop), P(caption, 'cap')])


# ---------------------------------------------------------------- diagrams
def box(d, x, y, w, h, title, lines=(), fill=colors.white, stroke=INK, tcolor=INK, size=8.4):
    d.add(Rect(x, y, w, h, rx=4, ry=4, fillColor=fill, strokeColor=stroke, strokeWidth=1))
    d.add(String(x + 6, y + h - 13, title, fontName='Sans-B', fontSize=size, fillColor=tcolor))
    for i, ln in enumerate(lines):
        d.add(String(x + 6, y + h - 25 - i * 9.6, ln, fontName='Sans', fontSize=6.9, fillColor=tcolor))


def arrow(d, x1, y1, x2, y2, label='', lx=None, ly=None, color=INK, dash=None, both=False):
    d.add(Line(x1, y1, x2, y2, strokeColor=color, strokeWidth=1, strokeDashArray=dash))

    def head(xa, ya, xb, yb):
        a = math.atan2(yb - ya, xb - xa)
        s = 5
        d.add(Polygon([xb, yb, xb - s * math.cos(a - 0.45), yb - s * math.sin(a - 0.45), xb - s * math.cos(a + 0.45), yb - s * math.sin(a + 0.45)], fillColor=color, strokeColor=color))
    head(x1, y1, x2, y2)
    if both:
        head(x2, y2, x1, y1)
    if label:
        d.add(String(lx if lx is not None else (x1 + x2) / 2 + 3, ly if ly is not None else (y1 + y2) / 2 + 3, label, fontName='Sans', fontSize=6.6, fillColor=GREY))


def architecture():
    d = Drawing(174 * mm, 118 * mm)
    W = 174 * mm
    # people
    box(d, 0, 268, 120, 48, 'Merchandiser', ['Kenyan exporter, laptop', 'tech packs, sends links'], fill=TAPE_SOFT)
    box(d, 175, 268, 120, 48, '3D artist / admin', ['Blender, CLO or Browzwear', 'uploads .glb versions'], fill=TAPE_SOFT)
    box(d, W - 130, 268, 130, 48, 'Overseas buyer', ['phone or laptop, no login', 'opens /#/r/<token>'], fill=TAPE_SOFT)
    # app
    box(d, 0, 150, W, 98, 'React app (Vite build, static files on GitHub Pages / any CDN)', [], fill=colors.white)
    for i, (t, l) in enumerate([('Styles + workspace', ['dashboard, split view', 'send, re-send, re-open']), ('New tech pack', ['PDF ≤10 MB + form', 'spec, colours, trims']),
                                ('3D desk', ['queue, .glb checks', 'measured POMs']), ('Review link', ['colours, pins, checks', 'approve / changes']),
                                ('3D viewer (lazy)', ['three.js + meshopt', 'callouts, pins'])]):
        box(d, 8 + i * 98, 160, 92, 62, t, l, fill=PAPER, size=7.6)
    arrow(d, 60, 268, 60, 248)
    arrow(d, 235, 268, 235, 248)
    arrow(d, W - 65, 268, W - 65, 248)
    # backend
    box(d, 0, 22, 300, 104, 'Supabase', [], fill=colors.white)
    box(d, 8, 30, 140, 76, 'Postgres + row-level security', ['styles, tech_packs, spec_rows,', 'assets, review_links, comments,', 'approval_events, checks, alerts', 'staff: RLS by membership', 'buyer: token functions'], fill=PAPER, size=7.4)
    box(d, 154, 66, 138, 40, 'Storage buckets', ['tech-packs 10 MB · models 15 MB', 'posters 512 KB (public)'], fill=PAPER, size=7.4)
    box(d, 154, 30, 138, 30, 'Auth (staff only)', ['email magic link'], fill=PAPER, size=7.4)
    box(d, 320, 58, W - 320, 68, 'Edge function: notify', ['DB webhook on notifications insert', 'same wording file as the app', 'retries visible in Notifications'], fill=PAPER, size=7.6)
    box(d, 320, 0, 80, 44, 'Resend', ['email'], fill=colors.white)
    box(d, 410, 0, W - 410, 44, 'WhatsApp API', ['approved template'], fill=colors.white)
    arrow(d, 150, 150, 150, 126, 'REST + RPC (JSON)', lx=156, ly=136)
    arrow(d, 300, 90, 320, 90)
    arrow(d, 360, 58, 360, 44)
    arrow(d, 450, 58, 450, 44)
    return d


def flow():
    d = Drawing(174 * mm, 64 * mm)
    steps = [('1 Tech pack', 'merchandiser', TAPE_SOFT), ('2 Build 3D', '3D artist', TAPE_SOFT), ('3 Send link', 'merchandiser', TAPE_SOFT),
             ('4 Review', 'buyer', colors.HexColor('#e0e7f1')), ('5a Approve', 'buyer', OK_SOFT)]
    w = 86
    for i, (t, who, f) in enumerate(steps):
        x = i * (w + 13)
        box(d, x, 100, w, 46, t, [who], fill=f)
        if i < len(steps) - 1:
            arrow(d, x + w, 123, x + w + 13, 123)
    box(d, 3 * (w + 13), 16, w, 46, '5b Changes', ['buyer, with pins'], fill=PIN_SOFT)
    box(d, 1 * (w + 13), 16, w, 46, '6 New version', ['3D artist, v+1'], fill=TAPE_SOFT)
    arrow(d, 3 * (w + 13) + w / 2, 100, 3 * (w + 13) + w / 2, 62)
    arrow(d, 3 * (w + 13), 39, 1 * (w + 13) + w, 39, 'notify factory', lx=2 * (w + 13) - 6, ly=43)
    arrow(d, 1 * (w + 13) + w / 2 + 20, 62, 2 * (w + 13) + 30, 100, 're-send', lx=1 * (w + 13) + w + 4, ly=80)
    d.add(String(0, 2, 'Every arrow writes a row to approval_events (who, when, version, file SHA-256) and queues an email / WhatsApp alert.', fontName='Sans', fontSize=7, fillColor=GREY))
    return d


def schema_fig():
    d = Drawing(174 * mm, 108 * mm)
    T = [
        ('exporters', ['id, name, town, whatsapp'], 0, 250),
        ('exporter_members', ['user_id → auth.users', 'role: merchandiser | artist'], 0, 186),
        ('buyers', ['name, company, email,', 'whatsapp'], 0, 122),
        ('styles', ['code, name, season', 'exporter_id, buyer_id'], 165, 250),
        ('tech_packs', ['revision, fabric, colors jsonb,', 'trims[], construction[], pdf_path'], 165, 178),
        ('spec_rows', ['code, label, how,', 'spec_cm, tol_cm'], 165, 106),
        ('assets', ['version, model_path, bytes,', 'triangles, sha256, poms jsonb'], 330, 250),
        ('review_links', ['token (96-bit random),', 'revoked, expires_at, opens'], 330, 178),
        ('comments', ['asset_id, author, body,', 'pin {p, n}, reply_to, resolved'], 330, 106),
        ('approval_events', ['from → to status, version,', 'sha256, actor, created_at'], 165, 30),
        ('checklist_checks', ['asset_id, item_key,', 'checked_by, checked_at'], 330, 30),
        ('notifications', ['event, status,', 'deliveries jsonb'], 0, 30),
    ]
    for name, lines, x, y in T:
        hot = name in ('approval_events', 'review_links')
        box(d, x, y, 150, 50, name, lines, fill=TAPE_SOFT if hot else colors.white, size=8)
    links = [(150, 275, 165, 275), (75, 250, 75, 236), (75, 186, 75, 172), (240, 250, 240, 228), (240, 178, 240, 156), (315, 275, 330, 275),
             (405, 250, 405, 228), (405, 178, 405, 156), (240, 106, 240, 80), (405, 106, 405, 80), (165, 55, 150, 55)]
    for x1, y1, x2, y2 in links:
        arrow(d, x1, y1, x2, y2, color=GREY)
    return d


def on_page(c, doc):
    c.saveState()
    c.setFont('Sans', 7.5)
    c.setFillColor(GREY)
    c.drawString(18 * mm, 10 * mm, '3D Sample Room · MVP report · December 2026')
    c.drawRightString(192 * mm, 10 * mm, str(doc.page))
    c.setStrokeColor(TAPE)
    c.setLineWidth(2)
    c.line(18 * mm, 287 * mm, 40 * mm, 287 * mm)
    c.restoreState()


# ---------------------------------------------------------------- content
st = []
st.append(Spacer(1, 18 * mm))
st.append(P('3D Sample Room', 'title'))
st.append(P('An MVP that turns garment tech packs into interactive 3D samples, so Kenyan exporters can get buyer approval without shipping a physical sample.', 'sub'))
st.append(fig('03-style-tee.png', 'The merchandiser\u2019s split view: the 3D sample on the left (rotate, zoom, switch colourway, pin), the spec check against the tech pack on the right.'))
st.append(table([
    ['What you get', ''],
    ['Working app', 'React + Three.js web app: tech pack intake, 3D desk for the artist, split-view workspace, no-login buyer review link with colourways, pinned comments, spec callouts and checklist, approval workflow with audit record, email and WhatsApp alerts.'],
    ['Backend', 'Supabase schema with row-level security, token-only buyer functions, storage buckets with size limits, notification edge function. Tested on Postgres 16 (10 checks).'],
    ['Demo garments', f'Men\u2019s crew neck tee (KTX-T101) and slim chino (KTX-P220), 2 versions each, 4 colourways each, built from their spec sheets. {META["tee-v2"]["bytes"] // 1024}\u2013{META["trousers-v2"]["bytes"] // 1024} KB per model.'],
    ['Proof', '23 unit tests, a full end-to-end run in Chrome on desktop and phone (17 screenshots in this report), 10 database rule checks.'],
], [32 * mm, 142 * mm], zebra=False))
st.append(PageBreak())

# 1. Overview
st.append(P('1. The problem and the idea', 'h1'))
st.append(P('A Kenyan factory shipping to a US buyer under AGOA usually goes through two or three sample rounds: make a sample, courier it to the buyer, wait for comments, fix, courier again. Each round costs days in transit plus courier fees, and the bulk order cannot start until the buyer approves. Big brands already approve many styles on 3D samples; small and mid-size exporters in Kenya rarely have access to that as a service.'))
st.append(P('Sample Room keeps the fit and spec conversation digital. The factory\u2019s 3D artist builds the garment from the tech pack in a free tool (Blender) or the buyer\u2019s preferred tool (CLO, Browzwear), uploads it, and the merchandiser sends the buyer a link. The buyer rotates the garment on a phone or laptop, switches colourways, checks each measurement against the spec, pins comments on exact spots, and approves. The approval is recorded with the time, the version and the file\u2019s fingerprint, so it holds up later.'))
st.append(analogy('A physical sample is like posting a printed contract back and forth for signatures. Sample Room is the e-signature version: the document (the 3D sample) stays in one place, every comment is attached to a line (a spot on the garment), and the signature (approval) is time-stamped and tied to the exact version signed.'))
st.append(P('What the MVP does not try to do', 'h2'))
st.extend(bullets([
    'Replace the final physical sample entirely. Hand-feel, shade under lightbox and wash tests still need fabric. The MVP aims to cut the <i>fit and construction</i> rounds, which are the slow back-and-forth ones.',
    'Simulate cloth physics in the browser. The artist\u2019s tool does the simulation; the browser shows the result, light enough for a phone.',
    'Generate a 3D model automatically from a PDF. Intake captures the tech pack as structured data; a person builds the model.',
]))

# 2. Architecture
st.append(PageBreak())
st.append(P('2. Architecture overview', 'h1'))
st.append(architecture())
st.append(P('Figure 1. Three kinds of user, one static web app, one Supabase project. The buyer never signs in: the review link token is checked inside the database functions.', 'cap'))
st.append(P('How the pieces fit', 'h2'))
st.append(table([
    ['Layer', 'Choice', 'Why for this user group'],
    ['Front end', 'React 19, Vite 8, hash routes (#/r/&lt;token&gt;)', 'Builds to static files; hosts free on GitHub Pages; a review link is a plain URL that works from WhatsApp.'],
    ['3D', 'Three.js 0.187 with GLTFLoader, meshopt + Draco decoders, OrbitControls', 'Open source, runs on mid-range phones with WebGL; reads the glTF files every 3D tool exports.'],
    ['Data', 'Supabase Postgres with RLS + SQL functions', 'Free tier covers a pilot; rules live in the database, so a leaked anon key cannot bypass them.'],
    ['Files', 'Supabase Storage buckets with size and type limits', 'Limits enforced by the server, not only the browser.'],
    ['Alerts', 'Edge function \u2192 Resend (email), WhatsApp Cloud API', 'WhatsApp is how Kenyan factory teams actually talk; buyers live in email.'],
    ['Demo mode', 'localStorage + IndexedDB behind the same data-layer functions', 'The whole loop can be shown with no backend at all, offline included.'],
], [24 * mm, 62 * mm, 88 * mm]))
st.append(P('Built for slow connections', 'h2'))
st.append(table([
    ['Technique', 'Effect'],
    ['3D code is lazy-loaded', 'The dashboard and review page paint with ~80 KB of JavaScript (gzip). Three.js (172 KB gzip) loads only when a model is on screen.'],
    ['Compressed models (meshopt + quantisation)', f'Demo garments are {META["tee-v2"]["bytes"] // 1024} KB (tee) and {META["trousers-v2"]["bytes"] // 1024} KB (chino) for {META["tee-v2"]["triangles"]:,} and {META["trousers-v2"]["triangles"]:,} triangles.'],
    ['Poster first on 2G or Data Saver', 'A still image under 20 KB shows first; the buyer taps to load the 3D, and sees the size before they do.'],
    ['Fabric textures drawn in the browser', 'Jersey, rib, twill and piqu\u00e9 are painted on a canvas: zero image downloads for cloth.'],
    ['Render on demand', 'The viewer only draws when the garment moves. Idle tabs cost no battery.'],
    ['One request per review page', 'review_get(token) returns style, spec, versions, comments, history and checklist in one JSON round trip.'],
], [62 * mm, 112 * mm]))
st.append(analogy('Lazy loading is like a tailor who brings the measuring tape only when you step onto the fitting platform, not when you walk in the shop. The waiting room (dashboard, review text) is ready at once; the heavy kit (3D engine) follows when needed.'))

# 3. Database
st.append(CondPageBreak(150 * mm))
st.append(P('3. Database schema', 'h1'))
st.append(schema_fig())
st.append(P('Figure 2. Tables and their links (supabase/migrations/001_schema.sql). Highlighted: the audit trail and the buyer\u2019s key.', 'cap'))
st.append(table([
    ['Table', 'Holds', 'Notes'],
    ['exporters, exporter_members', 'The factory and its staff (merchandiser, 3D artist, admin)', 'Membership drives every row-level security rule.'],
    ['buyers', 'Buyer contacts per exporter', 'Email and WhatsApp for alerts.'],
    ['styles', 'One row per style number', 'Unique per exporter.'],
    ['tech_packs + spec_rows', 'Fabric, colourways (jsonb), trims, construction, PDF path; one spec row per point of measure', 'Revisions kept; PDF limited to 10 MB.'],
    ['assets', 'Each 3D version: file path, size, triangles, SHA-256, measured values and callout anchors', 'Size checked \u2264 15 MB in the table and the bucket.'],
    ['review_links', 'Random 96-bit token per style, revocable, optional expiry, open counter', 'The only key a buyer has.'],
    ['comments', 'Text, author, version, pin position (model space, metres), replies, resolved', 'Pins stay on the right spot whatever the camera angle.'],
    ['approval_events', 'Every status change: from, to, version, file SHA-256, who, server time, user agent', 'No update or delete rights for anyone; written only by staff_move() and review_decide().'],
    ['checklist_checks', 'Buyer\u2019s ticks per version and item', ''],
    ['notifications', 'Queued alerts and delivery results per channel', 'A webhook on insert calls the notify function.'],
], [38 * mm, 78 * mm, 58 * mm]))
st.append(P('How buyers get in without accounts', 'h2'))
st.append(P('Staff tables are protected by row-level security: a signed-in user sees rows only for exporters they belong to. The anonymous buyer role can read nothing directly. Instead it may call four functions, each taking the link token: <font face="Mono">review_get</font>, <font face="Mono">review_comment</font>, <font face="Mono">review_check</font> and <font face="Mono">review_decide</font>. The function looks up the token, checks it is not revoked or expired, checks the workflow rule (for example, a decision only while the status is Sent), writes the row with the server\u2019s clock and queues the alert. Buyer emails are never returned to other viewers.'))
st.append(analogy('The review link works like a hotel key card. It opens one room (one style), the front desk (the database function) checks it every time, and it can be deactivated without changing any locks.'))

# 4. Screens
st.append(CondPageBreak(150 * mm))
st.append(P('4. Screen-by-screen UI flow', 'h1'))
st.append(flow())
st.append(P('Figure 3. The sample loop. Steps 5b\u20136 repeat until the buyer approves.', 'cap'))
screens = [
    ('01-dashboard.png', '<b>Styles (merchandiser).</b> Every style with its status stamp, colourways, version, buyer and age. The four counters answer the morning questions: what is with buyers, what needs a reply, what is waiting for 3D, how long approvals take.'),
    ('02-intake.png', '<b>New tech pack.</b> Attach the PDF (\u2264 10 MB) and fill the parts the buyer checks against: style, fabric, colourways with Pantone, spec sheet with tolerances, trims and construction. \u201cStart from: T-shirt block / Trousers block\u201d fills the measurement rows to edit.'),
    ('08-artist-queue.png', '<b>3D desk (artist).</b> The queue shows styles with no model and styles where the buyer asked for changes, with the buyer\u2019s words on the card. The model guide sits under it.'),
    ('09-artist-upload.png', '<b>Upload a version.</b> The .glb is inspected in the browser before upload: size, triangles, textures, compression, material names. The artist types the measured values; anything out of tolerance turns red before the buyer sees it.'),
    ('05-review-chino.png', '<b>Buyer review link.</b> No login. Split view: model left with version, views, measure and pin tools, colourway swatches; spec check, comments, history and tech pack right. Here the 3D shows the inseam 2.5 cm short.'),
    ('06-buyer-pin-comment.png', '<b>Pin a comment.</b> Tap Pin, tap the garment: the comment is tied to that spot of that version. Pins dim when the spot turns away from the camera.'),
    ('07-request-changes.png', '<b>Request changes.</b> The buyer says what to change; the factory gets a WhatsApp and an email, and the style goes back to the 3D desk.'),
    ('10-exporter-sent-v2.png', '<b>Re-send.</b> When v2 is uploaded the merchandiser sends it with one button. The rule \u201cnew version before re-send\u201d is checked in the app and again in the database.'),
    ('04-callout-v1-neck.png', '<b>Spec comparison on the model.</b> Clicking a spec row draws that measurement on the garment. Tee v1: front neck drop 10.5 cm against 9 \u00b1 0.5, in red.'),
    ('11-buyer-checklist.png', '<b>Checklist.</b> Fabric, colourways, trims, construction and every point of measure; each tick is saved with name and time per version.'),
    ('12-approve-modal.png', '<b>Approve.</b> The buyer confirms by name and email. Open pins or out-of-tolerance measurements are shown before they confirm.'),
    ('13-approval-record.png', '<b>Approval record.</b> Who, when (UTC, server time in production), which version, the model\u2019s SHA-256 fingerprint and the note, above the full history. Printable to PDF.'),
    ('14-outbox.png', '<b>Notifications.</b> Every alert with its text and recipient. In demo mode each has a one-tap WhatsApp or Email button that opens with the text filled in; with Supabase they send automatically.'),
]
for i in range(0, len(screens), 2):
    pair = screens[i:i + 2]
    row = []
    for name, cap in pair:
        row.append([shot(name, 84 * mm), P(cap, 'cap')])
    if len(row) == 1:
        row.append('')
    t = Table([row], colWidths=[87 * mm, 87 * mm])
    t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LEFTPADDING', (0, 0), (-1, -1), 0), ('RIGHTPADDING', (0, 0), (-1, -1), 3)]))
    st.append(t)
mob = Table([[shot('15-mobile-review.png', 56 * mm), shot('16-mobile-spec.png', 56 * mm),
              P('The same review link on a 390 px phone. The model takes the top of the screen; specs, comments and the decision buttons scroll below. Swatches and tool buttons are thumb-sized. The file size line hides on small screens to keep the garment clear.', 'cap')]],
            colWidths=[60 * mm, 60 * mm, 54 * mm])
mob.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LEFTPADDING', (0, 0), (-1, -1), 0)]))
st.append(KeepTogether([P('On the buyer\u2019s phone', 'h2'), mob]))

# 5. Code
st.append(PageBreak())
st.append(P('5. Working code: the four parts that matter', 'h1'))
st.append(P('5.1 3D viewer (src/viewer/engine.js)', 'h2'))
st.append(P('A plain Three.js class, wrapped by a small React component and loaded with <font face="Mono">import()</font> so it is a separate download. It loads any glTF binary, recolours materials named <font face="Mono">fabric*</font>, projects the fabric texture from three sides (so models need no UV work) and darkens the inside of the garment.'))
st.append(code('''
async load(url) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);          // meshopt-compressed files (our default)
  loader.setDRACOLoader(new DRACOLoader());          // Draco files from CLO / Blender
  const gltf = await new Promise((res, rej) => loader.load(url, res, onProgress, rej));
  ...
  // fabric* = main fabric (takes the colourway); trim* keeps its look; anything else is self-coloured
  o.userData.role = name.startsWith('fabric') ? 'fabric' : name.startsWith('trim') ? 'trim' : 'band';
}
_loop() {                                            // render on demand
  const moved = this.controls.update();
  if (!this._dirty && !moved) return;
  this.renderer.render(this.scene, this.camera); this._placeOverlay();
}'''))
st.append(P('5.2 Pins that stay on the garment', 'h2'))
st.append(P('A tap that is not a drag is ray-cast onto the mesh; the hit point is stored in the model\u2019s own coordinates (metres), so it is correct from any angle and on any device. Each frame the pins are projected to the screen and dimmed when the garment hides them.'))
st.append(code('''
const hit = this._hit(e.clientX, e.clientY);                  // raycast against garment meshes
const local = this.model.worldToLocal(hit.point.clone());
this.onPick({ p: local.toArray(), n: hit.face.normal.toArray() });   // saved in comments.pin
...
const hidden = hit && hit.distance < distToPin - 0.012;      // something in front of the pin?
p.el.classList.toggle('is-hidden', hidden);'''))
st.append(P('5.3 Share link and buyer actions', 'h2'))
st.append(P('Sending a style creates (or reuses) a random token and returns <font face="Mono">https://&lt;host&gt;/#/r/&lt;token&gt;</font>. On the buyer side every action goes through a token function; in SQL the decision looks like this:'))
st.append(code('''
create function review_decide(p_token text, p_decision text, p_name text, p_email text, p_note text, ...)
returns approval_events language plpgsql security definer as $$
begin
  sid := link_style(p_token);                                   -- not revoked, not expired
  select status into cur from style_status where style_id = sid;
  if not can_move(cur, p_decision, 'buyer') then raise exception ...;   -- only while Sent
  select * into a from assets where style_id = sid order by version desc limit 1;
  insert into approval_events (..., version, sha256, actor_name, actor_email, ...)
       values (..., a.version, a.sha256, p_name, p_email, ...);       -- created_at = server now()
  insert into notifications (style_id, event, ...) values (sid, p_decision, ...);
end $$;'''))
st.append(P('5.4 Approval workflow (src/lib/workflow.js, mirrored by can_move() in SQL)', 'h2'))
st.append(table([
    ['From', 'To', 'Who', 'Extra rule'],
    ['Draft', 'Sent', 'Merchandiser', 'A 3D model exists'],
    ['Sent', 'Changes requested', 'Buyer', 'Must say what to change'],
    ['Sent', 'Approved', 'Buyer', 'Name + email; warned about open pins or out-of-tolerance values'],
    ['Changes requested', 'Sent', 'Merchandiser', 'A newer version than the one reviewed'],
    ['Approved', 'Draft', 'Merchandiser', 'Re-open, e.g. late buyer change; history keeps the old approval'],
], [32 * mm, 32 * mm, 28 * mm, 82 * mm]))
st.append(analogy('The status is never stored as a single field that can be overwritten; it is the last line of a ledger. Like an M-Pesa statement, the balance is whatever the latest entry says, and every earlier entry is still there to audit.'))

# 6. Spec + notifications
st.append(CondPageBreak(150 * mm))
st.append(P('6. Spec comparison and notifications', 'h1'))
st.append(P('Each point of measure in the tech pack (code, how to measure, spec cm, tolerance) is compared with the value the 3D artist measured on the model. A value inside the tolerance is green, outside is red with the difference, and a missing value is grey, never assumed to pass. Callout anchors (two points per measurement) let the viewer draw the measurement on the garment.'))
rows = [['Point of measure', 'Spec', 'Tol', 'v1 3D', 'v2 3D']]
v1 = {p['code']: p['measured_cm'] for p in META['tee-v1']['poms']}
v2 = {p['code']: p['measured_cm'] for p in META['tee-v2']['poms']}
TEE = [('CHEST', 'Chest width', 52, 1), ('HPS_LEN', 'Body length from HPS', 72, 1), ('SHOULDER', 'Shoulder width', 46, 1), ('SLV_LEN', 'Sleeve length', 21, 0.5),
       ('SLV_OPEN', 'Sleeve opening', 17, 0.5), ('ARMHOLE', 'Armhole straight', 23, 0.7), ('HEM', 'Bottom width', 52, 1), ('NECK_W', 'Neck width', 18, 0.5), ('NECK_DROP_F', 'Front neck drop', 9, 0.5)]
hl = []
for i, (c, l, s, t) in enumerate(TEE):
    rows.append([l, f'{s}', f'\u00b1{t}', f'{v1[c]}', f'{v2[c]}'])
    if abs(v1[c] - s) > t:
        hl.append(i + 1)
st.append(table(rows, [64 * mm, 24 * mm, 22 * mm, 32 * mm, 32 * mm], hl=hl))
st.append(P('Tee KTX-T101, size M, cm. Version 1 had the front neck 1.5 cm too deep; the buyer pinned it, version 2 fixed it.', 'cap'))
st.append(P('Who hears about what', 'h2'))
st.append(table([
    ['Event', 'Buyer', 'Factory', 'Message'],
    ['Sample shared / new version', 'Email + WhatsApp', '', 'Style, version and the review link'],
    ['Buyer comment', '', 'WhatsApp + email', 'Who, the comment (140 chars), link'],
    ['Factory reply', 'Email + WhatsApp', '', 'Reply text and link'],
    ['Changes requested', '', 'WhatsApp + email', 'The buyer\u2019s note and version'],
    ['Approved', '', 'WhatsApp + email', '\u201cAPPROVED\u201d, version, note, link to the record'],
], [44 * mm, 32 * mm, 32 * mm, 66 * mm]))
st.append(P('The wording lives in one file (src/lib/notify.js) used by both the app\u2019s demo outbox and the Supabase function. WhatsApp business-initiated messages need a Meta-approved template; the function sends the text as the template\u2019s single parameter. Every delivery result (ok, provider id, error) is saved on the notification row.'))

# 7. Storage and models
st.append(P('7. File storage and model optimisation', 'h1'))
st.append(table([
    ['File', 'Bucket', 'Limit', 'Target', 'Checked where'],
    ['Tech pack PDF', 'tech-packs (private)', '10 MB', 'under 5 MB', 'Browser on pick, bucket limit, tech_packs.pdf_bytes'],
    ['3D model .glb', 'models (private)', '15 MB', 'under 3 MB', 'Browser inspector, bucket limit, assets.bytes'],
    ['Poster image', 'posters (public)', '512 KB', 'under 50 KB', 'Bucket limit'],
], [30 * mm, 34 * mm, 18 * mm, 22 * mm, 70 * mm]))
st.append(P('Guidance shown to the 3D artist on the upload screen', 'h2'))
st.append(table([
    ['What', 'Target', 'Hard limit', 'Why'],
    ['Triangles', '20k\u201360k', '200k', 'CLO exports are often 300k+; cloth reads fine at 40k after decimation'],
    ['Textures', '1024 px, JPEG/WebP', '2048 px', 'The viewer draws knit and twill itself; images only for prints and labels'],
    ['Compression', 'meshopt or Draco', '', 'Cuts geometry 60\u201380%'],
    ['Materials', 'fabric, trim_\u2026', '', 'Colourway switching recolours fabric, keeps trims'],
    ['Units / axes', 'metres, Y up, front +Z', '', 'Pins and callouts line up'],
], [26 * mm, 38 * mm, 22 * mm, 88 * mm]))
st.append(code('''
npx gltfpack -i sample.glb -o sample-web.glb -cc -tc -si 0.4          # meshopt + texture compression + 40% triangles
npx @gltf-transform/cli optimize sample.glb out.glb --compress meshopt --texture-size 1024'''))
st.append(P('Blender: add a Decimate modifier (ratio 0.2\u20130.4), then File \u2192 Export \u2192 glTF 2.0 (.glb) with Compression and Apply Modifiers ticked. CLO / Browzwear: export glTF with a single UV tile and \u201cthin\u201d fabric, then run gltfpack.'))

# 8. Seed garments
st.append(CondPageBreak(150 * mm))
st.append(P('8. Seed data: two demo garments', 'h1'))
st.append(P('The demo ships one exporter (Rift Valley Apparel EPZ Ltd, Athi River), one buyer (Harbor & Pine Supply Co., US) and three styles. All names and numbers are illustrative, typical for these garment types, not a customer\u2019s tech pack.'))
st.append(table([
    ['Style', 'Fabric', 'Colourways', '3D versions', 'Starting status'],
    ['KTX-T101 Men\u2019s crew neck tee (M)', '100% combed cotton jersey 180 g/m\u00b2', 'Heather grey, Midnight navy, Acacia olive, Terracotta', f'v1 (neck +1.5 cm), v2 fixed \u00b7 {META["tee-v2"]["bytes"] // 1024} KB', 'Sent (v2), after one change round'],
    ['KTX-P220 Men\u2019s slim chino (32)', '98/2 cotton-elastane twill 260 g/m\u00b2', 'Khaki, Dark navy, Charcoal, Field olive', f'v1 (inseam \u22122.5 cm) \u00b7 v2 available in the 3D desk \u00b7 {META["trousers-v2"]["bytes"] // 1024} KB', 'Sent (v1)'],
    ['KTX-K050 Kids\u2019 piqu\u00e9 polo (8Y)', '100% cotton piqu\u00e9', 'Optic white, Sky blue', 'none', 'Draft, in the 3D queue'],
], [40 * mm, 36 * mm, 38 * mm, 34 * mm, 26 * mm]))
cr = [['Chino POM', 'Spec', 'Tol', 'v1 3D', 'v2 3D']]
c1 = {p['code']: p['measured_cm'] for p in META['trousers-v1']['poms']}
c2 = {p['code']: p['measured_cm'] for p in META['trousers-v2']['poms']}
CH = [('WAIST', 'Waist, relaxed (flat)', 41, 1), ('HIP', 'Hip (flat)', 51, 1), ('F_RISE', 'Front rise', 27, 0.5), ('INSEAM', 'Inseam', 81, 1), ('THIGH', 'Thigh (flat)', 31, 0.7), ('KNEE', 'Knee (flat)', 21, 0.5), ('LEG_OPEN', 'Leg opening (flat)', 17.5, 0.5)]
hl2 = []
for i, (c, l, s, t) in enumerate(CH):
    cr.append([l, f'{s}', f'\u00b1{t}', f'{c1[c]}', f'{c2[c]}'])
    if abs(c1[c] - s) > t:
        hl2.append(i + 1)
st.append(Spacer(1, 6))
st.append(table(cr, [64 * mm, 24 * mm, 22 * mm, 32 * mm, 32 * mm], hl=hl2))
st.append(P('How the demo models were made', 'h2'))
st.append(P('No 3D artist was available for this build, so <font face="Mono">scripts/make-garments.mjs</font> plays that role: it builds each garment as pattern-like panels wrapped around a form, straight from the spec sheet (chest width, body length, sleeve, rise, inseam\u2026), adds hem bands, a rib neckband, waistband, fly, belt loops and welt pockets, then compresses with meshoptimizer. That is why the 3D values match the spec exactly, except where a fault was planted on purpose (tee v1 neck, chino v1 inseam) to show the change-request loop. Real pilots should use models from Blender or CLO; the app treats both the same.'))
st.append(P('Realism pass (18 Dec): the viewer lights the garment with a studio softbox environment and one soft shadow-casting key light, projects a woven or knitted surface from three sides with a height map so the weave catches the light, adds subtle dye variation and a fabric sheen. The models carry tone-on-tone stitching (hem rows, side seams, neckband, waistband, fly and pocket lines), hanging folds, underarm pulls, stacked cloth above the trouser hem and whiskers at the crotch. This moves the demo from a clay look to a cloth look. It is still a procedural block, not a photographic scan: hyper-realistic results come from a 3D artist\u2019s draped CLO or Browzwear garment with scanned fabric textures, which the same viewer displays.'))
st.append(P('Second realism pass (18 Dec, evening): the tee is now modelled on a torso, not at flat-lay width (a 52 cm flat chest is a 104 cm tube, about 39 cm wide seen from the front), with rounded shoulders, a chest-forward profile and a neck that meets the rib. The chino seat blends into the legs without a ledge and the hems turn cleanly at the floor. Folds use a crease profile (round ridges, sharp valleys) plus small rumples. Ambient occlusion is baked into each model (4 mm voxel grid, 40 rays per vertex, inside and outside of the cloth), so necklines, underarms, pockets and fold valleys get soft contact shadows at no cost on a phone. Knit and twill relief are real normal maps at true stitch size (about 11 wales per cm), the colours go through the Khronos PBR Neutral tone mapper so a Pantone colourway stays true, and the studio lights turn with the camera like a turntable. Models are 224–225 KB each.'))
st.append(analogy('The script is a block pattern, not a fitted sample: like a tailor\u2019s basic block cut from a measurement chart, it is true to the numbers but has not been draped on a body. Good for testing the workflow; the pilot needs a real 3D artist\u2019s drape.'))
st.append(fig('17-dashboard-after.png', 'After the end-to-end run: tee approved, chino v2 sent after a change request, polo waiting for 3D.', 150 * mm))

# 9. Validation plan
st.append(PageBreak())
st.append(P('9. 30-day validation plan', 'h1'))
st.append(P('<b>Question:</b> for one exporter and one of its US buyers, does a 3D sample get to an approval decision faster and cheaper than a physical sample, and does the buyer trust it enough to approve on it?'))
st.append(P('<b>Design:</b> two real styles from the exporter\u2019s next order, a knit top and a woven bottom. For each, run the 3D route through Sample Room. As the baseline, use the exporter\u2019s own records for the last 3\u20135 comparable styles done the physical way (dates sent, courier invoices, number of rounds). If the buyer insists on a physical sample anyway, send it in parallel and record both clocks: that is the strongest comparison.'))
st.append(table([
    ['Days', 'What happens', 'Who', 'Output'],
    ['1\u20133', 'Pick the exporter and buyer; agree the two styles; collect tech packs. Pull baseline records for 3\u20135 recent physical samples. Deploy the app with Supabase; create staff accounts.', 'Founder + merchandiser', 'Baseline sheet filled; live link'],
    ['4\u201310', '3D artist builds both garments in Blender (free) from the tech packs; measure POMs on the model; optimise to under 3 MB; upload v1.', '3D artist', '2 GLB files, measured values'],
    ['8\u201310', 'Internal check by the merchandiser and the factory\u2019s pattern maker: does the 3D match the pattern? Fix before the buyer sees it.', 'Merchandiser', 'v1 ready to send'],
    ['11', 'Send both review links by email and WhatsApp. Start the clock (Sent timestamp is automatic).', 'Merchandiser', 'Sent events'],
    ['11\u201325', 'Buyer reviews, pins comments, requests changes; artist turns each round around within 48 h; record every round.', 'Buyer, artist', 'Events, comments, versions'],
    ['18 and 25', '15-minute call with the buyer: what was missing, what they did not trust, would they approve bulk on this?', 'Founder', 'Call notes'],
    ['26\u201330', 'Export the history, compare with baseline, write the one-page result and the go / change / stop decision.', 'Founder', 'Results page'],
], [16 * mm, 92 * mm, 30 * mm, 36 * mm]))
st.append(P('What to record', 'h2'))
st.append(table([
    ['Measure', 'Source', '3D route', 'Physical baseline'],
    ['Days from first send to approval', 'approval_events (automatic) / exporter records', 'Dashboard \u201csent \u2192 approved\u201d', 'Courier dispatch \u2192 buyer approval email'],
    ['Number of rounds', 'Count of Sent events', 'automatic', 'records'],
    ['Cost per approval', 'Artist hours \u00d7 rate + any software', 'log hours', 'Courier invoices + sample making cost'],
    ['Days to first buyer reaction', 'First comment or decision', 'automatic', 'records'],
    ['Comment quality', 'Comments with a pin or a POM vs vague', 'automatic + read', 'emails'],
    ['Buyer trust (1\u20135)', 'Call question: \u201cWould you approve bulk on this alone?\u201d', 'ask', '\u2014'],
    ['Link opens and devices', 'review_links.opens; ask buyer', 'automatic', '\u2014'],
], [40 * mm, 54 * mm, 40 * mm, 40 * mm]))
st.append(P('Decision rule (set before starting)', 'h2'))
st.extend(bullets([
    '<b>Go</b> if at least one style is approved on 3D and the 3D route is at least 40% faster than the baseline median, with the buyer scoring trust 4 or 5.',
    '<b>Change</b> if the buyer engages (comments, checklist) but will not approve without a physical sample: position 3D as the fit-round tool and keep one physical final sample.',
    '<b>Stop or rethink</b> if the buyer does not open the links within 5 working days or scores trust 1\u20132.',
]))
st.append(P('Risks to watch: the buyer\u2019s own system may require CLO files (offer the .glb plus the CLO export); fabric hand-feel cannot be judged on screen (send a swatch card by post, which is cheap and light); a 3D artist may be the bottleneck (time each round).', 'small'))

# 10. Testing
st.append(CondPageBreak(150 * mm))
st.append(P('10. What was tested', 'h1'))
st.append(table([
    ['Test', 'What it covers', 'Result'],
    ['tests/workflow.test.mjs (8)', 'Every status rule, who may do what, cycle-time maths', 'pass'],
    ['tests/spec.test.mjs (7)', 'Tolerance edges, missing values, planted faults in v1 models, callout anchors', 'pass'],
    ['tests/glb.test.mjs (4)', 'Demo models pass all checks; non-GLB rejected; heavy uncompressed model flagged; SHA-256', 'pass'],
    ['tests/notify.test.mjs (4)', 'Who gets which alert, WhatsApp link format', 'pass'],
    ['tests/e2e.browser.mjs', 'Headless Chrome: dashboard, intake, callouts, buyer link, pin + comment, change request, artist upload v2, re-send, checklist, approval with SHA-256, outbox, phone view', 'pass, 17 screenshots'],
    ['tests/db/workflow_check.sql (10)', 'On Postgres 16 as the anonymous buyer: no direct table access, review_get by token, comment, tick, approval needs email, change needs a note, approval records version + hash, no second decision, no forged audit rows, revoked link dead', 'pass'],
], [44 * mm, 106 * mm, 24 * mm], zebra=True))
st.append(P('Not tested yet: the live Supabase project (storage uploads, webhook, real email and WhatsApp sends), real devices on a Kenyan mobile network, and models exported from CLO or Browzwear. These are listed in the status report.', 'small'))

# Appendix
st.append(P('Appendix: software used', 'h1'))
st.append(table([
    ['Software', 'Version', 'Licence', 'Used for'],
    ['React / React DOM', '19.3.1', 'MIT', 'User interface'],
    ['Vite + @vitejs/plugin-react', '8.4.4 / 6.3.1', 'MIT', 'Dev server and production build'],
    ['Three.js (GLTFLoader, OrbitControls, Draco + meshopt decoders)', '0.187.0', 'MIT', '3D viewer'],
    ['meshoptimizer', '1.3.0', 'MIT', 'Model compression (and decoder in the viewer)'],
    ['glTF Transform (core, extensions, functions)', '4.5.1', 'MIT', 'Writing and optimising the demo .glb files'],
    ['Supabase (Postgres, Auth, Storage, Edge Functions)', 'hosted', 'Apache-2.0 (open source parts)', 'Backend design; schema tested on PostgreSQL 16.15'],
    ['Resend', 'API', 'commercial, free tier', 'Email alerts (edge function)'],
    ['WhatsApp Cloud API (Meta)', 'Graph v21.0', 'commercial', 'WhatsApp alerts (edge function)'],
    ['IBM Plex Sans / Plex Mono, Newsreader (Fontsource)', '5.x', 'SIL OFL 1.1', 'App typography, self-hosted'],
    ['Node.js', '22.23', 'MIT', 'Build scripts, unit tests (node:test)'],
    ['Playwright Core + Google Chrome', '1.66.1 / 158', 'Apache-2.0 / freeware', 'End-to-end test and screenshots'],
    ['PostgreSQL', '16.15', 'PostgreSQL licence', 'Database rule tests'],
    ['Python, ReportLab, Pillow', '3.x / 5.0.1 / 13.0.0', 'PSF / BSD / HPND', 'This report and the status report'],
    ['Blender (recommended, not bundled)', '4.2+', 'GPL', 'Free tool for the 3D artist in the pilot'],
    ['gltfpack (recommended)', 'latest', 'MIT', 'Optimising artist exports'],
    ['Claude (Anthropic)', 'Opus 5.5', 'service', 'Design, code, models, tests and reports'],
], [62 * mm, 26 * mm, 36 * mm, 50 * mm]))

doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
                        title='3D Sample Room · MVP report', author='Sample Room')
doc.build(st, onFirstPage=on_page, onLaterPages=on_page)
print('wrote', OUT)
