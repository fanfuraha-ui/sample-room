// Renders the still images shown before the 3D loads (and on the dashboard).
// Needs the dev server: npx vite --port 5181  then  node scripts/make-posters.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 640, height: 640 } });
fs.mkdirSync(new URL('../public/posters/', import.meta.url), { recursive: true });
for (const [name, q] of [['tee', 'm=tee-v2&c=%23a9aaa8&f=jersey'], ['trousers', 'm=trousers-v2&c=%23b7a17a&f=twill']]) {
  await p.goto(`http://127.0.0.1:5181/dev/preview.html?${q}`);
  await p.waitForFunction('window.ready', null, { timeout: 60000 });
  await p.waitForTimeout(500);
  const url = await p.evaluate(() => window.v.snapshot('image/webp', 0.8));
  fs.writeFileSync(new URL(`../public/posters/${name}.webp`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
  console.log(name, Math.round(url.length * 0.75 / 1024), 'KB');
}
await b.close();
