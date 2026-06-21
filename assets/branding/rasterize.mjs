// Rasterize the LifeNest SVG masters into PNG/ICO assets.
//
//   npm i -D sharp png-to-ico        # one-time, dev only
//   node assets/branding/rasterize.mjs
//
// Outputs into assets/branding/dist/. sharp renders the SVGs; png-to-ico
// bundles favicon.ico. Both are optional dev deps — the script exits with a
// clear message (not a crash) if they are not installed.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, 'dist');

// source SVG  ->  [ { out, size }, ... ]
const TARGETS = [
  ['lifenest-icon-rounded.svg', [
    { out: 'icon-1024.png', size: 1024 },
    { out: 'icon-512.png', size: 512 },
    { out: 'icon-192.png', size: 192 },
    { out: 'apple-touch-icon.png', size: 180 },
    { out: 'icon-48.png', size: 48 },
  ]],
  ['lifenest-icon.svg', [
    { out: 'icon-maskable-512.png', size: 512 },
  ]],
  ['favicon.svg', [
    { out: 'favicon-32.png', size: 32 },
    { out: 'favicon-16.png', size: 16 },
  ]],
];

let sharp;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.error('[rasterize] sharp is not installed. Run: npm i -D sharp png-to-ico');
  process.exit(1);
}

await mkdir(dist, { recursive: true });

for (const [src, outs] of TARGETS) {
  const svg = await readFile(resolve(here, src));
  for (const { out, size } of outs) {
    await sharp(svg, { density: 384 })
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(resolve(dist, out));
    console.log(`[rasterize] ${out} (${size}x${size})`);
  }
}

try {
  const pngToIco = (await import('png-to-ico')).default;
  const ico = await pngToIco([resolve(dist, 'favicon-16.png'), resolve(dist, 'favicon-32.png'), resolve(dist, 'icon-48.png')]);
  await writeFile(resolve(dist, 'favicon.ico'), ico);
  console.log('[rasterize] favicon.ico');
} catch {
  console.warn('[rasterize] png-to-ico not installed; skipped favicon.ico (PNGs still generated).');
}

console.log('[rasterize] done ->', dist);
