// Makes the PNG icons that phones want from site/icon.svg: `node tools/icons.mjs`. Needed again only when the drawing changes.
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const site = new URL('../site/', import.meta.url);
const drawing = readFileSync(new URL('icon.svg', site), 'utf8');
// A phone cuts the icon to its own shape: these have no round corners, and more space around the letter.
const uncut = drawing.replace('viewBox="0 0 64 64"', 'viewBox="-6 -6 76 76"').replace(/<rect[^>]*>/, '<rect x="-6" y="-6" width="76" height="76" fill="#fdfdff"/>');
const icons = { 'any-192': [192, drawing], 'any-512': [512, drawing], 'maskable-512': [512, uncut], 'apple-180': [180, uncut] };

mkdirSync(new URL('icons/', site), { recursive: true });
const browser = await chromium.launch();
for (const [name, [size, svg]] of Object.entries(icons)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body { margin: 0 } svg { display: block; width: ${size}px; height: ${size}px }</style>${svg}`);
  await page.screenshot({ path: fileURLToPath(new URL(`icons/${name}.png`, site)), omitBackground: true });
}
await browser.close();
