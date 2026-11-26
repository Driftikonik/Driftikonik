// Erzeugt die App-Icons (PNG) aus einem SVG mit dem vorinstallierten Chromium.
// Aufruf: npm run icons
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><radialGradient id="g" cx="50%" cy="20%" r="80%"><stop offset="0" stop-color="#2a2410"/><stop offset="1" stop-color="#0a0e16"/></radialGradient></defs>
<rect width="512" height="512" fill="url(#g)"/>
<g transform="translate(256 256) scale(${pad}) translate(-256 -256)">
<circle cx="256" cy="256" r="196" fill="none" stroke="#e7c463" stroke-width="10"/>
<circle cx="256" cy="256" r="132" fill="#e7c46318" stroke="#e7c46399" stroke-width="5"/>
${Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; return `<circle cx="${256 + Math.cos(a) * 164}" cy="${256 + Math.sin(a) * 164}" r="9" fill="#e7c463"/>`; }).join("")}
<g fill="none" stroke="#e7c463" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">
<path d="M176 318h160M188 300h136M196 216v80M226 216v80M256 216v80M286 216v80M316 216v80M182 210l74-46 74 46z"/>
</g></g></svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
fs.mkdirSync("public/icons", { recursive: true });
for (const [name, size, pad] of [["icon-512", 512, 1], ["icon-192", 192, 1], ["apple-touch-icon", 180, 0.92], ["icon-maskable-512", 512, 0.78]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${svg(pad).replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: `public/icons/${name}.png`, clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
console.log("Icons erzeugt in public/icons/");
