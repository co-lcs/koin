#!/usr/bin/env node
// Draws the app icons (a cream "K" in Fraunces on the Argile green) into static/icons/.
// Run again only if the design changes: the PNGs are committed.
//   node scripts/make-icons.mjs
// Uses the Chromium that Playwright already installs for the end-to-end tests.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const GREEN = '#3e6a3b'; // --accent, theme "galet"
const CREAM = '#f6f3ef'; // --surface
const font = readFileSync('src/lib/styles/fonts/fraunces-latin.woff2').toString('base64');

/** `inset`: share of the side kept empty around the letter (a maskable icon may be cropped to a circle). */
const page = (size, { rounded, inset }) => `<!doctype html><meta charset="utf-8">
<style>
@font-face { font-family: 'Fraunces'; font-weight: 100 900;
  src: url(data:font/woff2;base64,${font}) format('woff2'); }
html, body { margin: 0; background: transparent; }
div { width: ${size}px; height: ${size}px; background: ${GREEN}; color: ${CREAM};
  border-radius: ${rounded ? size * 0.22 : 0}px; display: grid; place-items: center;
  font: 600 ${size * (1 - inset * 2) * 0.82}px/1 'Fraunces', Georgia, serif;
  font-variation-settings: 'SOFT' 100, 'opsz' 144; padding-bottom: ${size * 0.03}px; box-sizing: border-box; }
</style><div>K</div>`;

const icons = [
	{ file: 'icon-192.png', size: 192, rounded: true, inset: 0.14 },
	{ file: 'icon-512.png', size: 512, rounded: true, inset: 0.14 },
	// Full bleed, letter inside the central 60 %: safe for any mask shape.
	{ file: 'icon-maskable-512.png', size: 512, rounded: false, inset: 0.2 },
	// iOS rounds the corners itself.
	{ file: 'apple-touch-icon.png', size: 180, rounded: false, inset: 0.14 }
];

mkdirSync('static/icons', { recursive: true });
const browser = await chromium.launch();
for (const { file, size, rounded, inset } of icons) {
	const tab = await browser.newPage({ viewport: { width: size, height: size } });
	await tab.setContent(page(size, { rounded, inset }));
	await tab.evaluate(() => document.fonts.ready);
	writeFileSync(`static/icons/${file}`, await tab.screenshot({ omitBackground: true }));
	await tab.close();
}
await browser.close();
console.log(`wrote ${icons.length} icons to static/icons/`);
