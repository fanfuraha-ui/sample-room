// End-to-end run in headless Chrome against the built app. Walks the whole
// sample loop (tech pack → buyer comments → change request → new version →
// approval) and saves the screenshots used in the report to docs/screenshots/.
// Usage: npm run build && npx vite preview --port 5182 &  CHROME_PATH=/usr/bin/google-chrome npm run e2e
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.env.BASE || 'http://127.0.0.1:5182/';
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
const shot = async (name, p = page) => { await p.waitForTimeout(300); await p.screenshot({ path: OUT + name + '.png' }); console.log('  ✓', name); };
const modelReady = (p = page) => p.waitForSelector('.gv[data-state="ready"]', { timeout: 60000 });
const step = (s) => console.log('•', s);

step('dashboard');
await page.goto(BASE + '#/');
await page.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase('sample-room'); });
await page.goto(BASE + '#/'); await page.reload();
await page.waitForSelector('.srow');
assert.equal(await page.locator('.srow').count(), 3);
await shot('01-dashboard');

step('tech pack intake');
await page.click('text=New tech pack >> nth=1');
await page.click('text=T-shirt block');
await page.fill('#code', 'KTX-T102'); await page.fill('#name', "Women's boxy tee");
await page.fill('input[aria-label="Colour name"]', 'Chalk white');
await shot('02-intake');

step('exporter workspace: tee v2, spec check, callout');
await page.goto(BASE + '#/style/sty-t101'); await modelReady();
await page.waitForTimeout(600);
await shot('03-style-tee');
await page.selectOption('#ver', { label: 'v1' }); await modelReady(); await page.waitForTimeout(500);
await page.click('tr:has-text("Front neck drop")');
assert.equal(await page.locator('.gv-callout.is-out').count() > 0, true, 'v1 neck callout is red');
await shot('04-callout-v1-neck');

step('buyer review link (chino), colourway switch');
const buyer = await ctx.newPage();
buyer.on('pageerror', (e) => errors.push(e.message));
await buyer.goto(BASE + '#/r/demo-chino'); await modelReady(buyer);
await buyer.click('button[aria-label="Dark navy"]'); await buyer.waitForTimeout(400);
await shot('05-review-chino', buyer);

step('buyer pins a comment');
await buyer.click('.toolgroup >> text=Pin');
await buyer.fill('#rv-name', 'Dana Ortiz'); await buyer.fill('#rv-email', 'dana@harborpine.example');
await buyer.click('text=Continue');
const box = await buyer.locator('.stage').boundingBox();
await buyer.mouse.click(box.x + box.width * 0.5 - 38, box.y + box.height * 0.74);
await buyer.waitForSelector('text=Pin 2 placed', { timeout: 5000 }).catch(async () => { await buyer.mouse.click(box.x + box.width * 0.5 + 40, box.y + box.height * 0.6); });
await buyer.fill('textarea[aria-label="Comment"]', 'Hem looks short against the spec: inseam shows 78.5, we need 81. Please check the pattern.');
await buyer.click('button:has-text("Post")');
await buyer.waitForSelector('.comment:has-text("Hem looks short")');
await shot('06-buyer-pin-comment', buyer);

step('buyer requests changes');
await buyer.click('text=Request changes');
await buyer.fill('#dn', 'Lengthen inseam to 81 cm (pin 2). Everything else approved.');
await shot('07-request-changes', buyer);
await buyer.click('button:has-text("Send request")');
await buyer.waitForSelector('.stamp:has-text("Changes requested")');

step('3D desk: queue and upload v2');
await page.goto(BASE + '#/artist'); await page.waitForSelector('.qcard');
await page.waitForSelector('.qcard .why.pin');
await shot('08-artist-queue');
await page.goto(BASE + '#/artist/sty-p220');
await page.click('text=Use the demo file');
await page.waitForSelector('.issue.good');
await shot('09-artist-upload');
await page.click('button:has-text("Publish v2")');
await page.waitForURL(/style\/sty-p220/); await modelReady();
await page.click('button:has-text("Send v2 to buyer")');
await page.waitForSelector('.side-head .stamp:has-text("Sent")');
await page.waitForTimeout(500);
await shot('10-exporter-sent-v2');

step('buyer approves the tee');
await buyer.goto(BASE + '#/r/demo-tee'); await modelReady(buyer);
await buyer.click('button[aria-label="Midnight navy"]');
for (const k of ['fabric', 'colour', 'pom:CHEST', 'pom:HPS_LEN', 'pom:NECK_DROP_F']) await buyer.check('#ck-' + k.replace(':', '\\:'));
await shot('11-buyer-checklist', buyer);
await buyer.click('button:has-text("Approve v2")');
await buyer.check('.confirm input');
await buyer.fill('#dn', 'Approved for bulk in all four colourways.');
await shot('12-approve-modal', buyer);
await buyer.click('.modal button:has-text("Approve")');
await buyer.waitForSelector('.side-head .stamp:has-text("Approved")');
await buyer.click('.tabs >> text=History');
await buyer.waitForSelector('.cert');
assert.match(await buyer.locator('.cert').innerText(), /[0-9a-f]{64}/, 'approval records the model SHA-256');
await shot('13-approval-record', buyer);

step('notifications outbox');
await page.goto(BASE + '#/outbox'); await page.waitForSelector('.ntf');
assert.ok(await page.locator('.ntf:has-text("Approved")').count() >= 1);
await shot('14-outbox');

step('mobile buyer view');
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const m = await phone.newPage();
await m.goto(BASE + '#/r/demo-chino'); await modelReady(m);
await m.waitForTimeout(500);
await m.screenshot({ path: OUT + '15-mobile-review.png' }); console.log('  ✓ 15-mobile-review');
await m.evaluate(() => window.scrollTo(0, 700)); await m.waitForTimeout(300);
await m.screenshot({ path: OUT + '16-mobile-spec.png' }); console.log('  ✓ 16-mobile-spec');

step('dashboard after the loop');
await page.goto(BASE + '#/'); await page.waitForSelector('.srow');
await shot('17-dashboard-after');

await browser.close();
if (errors.length) { console.error('Page errors:\n' + errors.join('\n')); process.exit(1); }
console.log('e2e: all steps passed');
