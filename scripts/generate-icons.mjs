// Generates FITFLOW app icons and iOS splash screens as PNGs with zero dependencies.
// Run: npm run icons   (outputs are committed in public/, so this is only needed if you change the design)
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const BG = [0x09, 0x0b, 0x0a];
const LIME = [0xb5, 0xf3, 0x6b];
const CARD = [0x16, 0x1a, 0x18];

// Pulse line in a unit square (x, y in 0..1)
const PULSE = [
  [0.16, 0.56], [0.34, 0.56], [0.43, 0.34], [0.56, 0.72], [0.65, 0.48], [0.84, 0.48],
];

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** Draw the logo into an rgb buffer: a rounded card with the lime pulse, centred in box (x0,y0,size). */
function drawLogo(rgb, w, x0, y0, size, { card = true } = {}) {
  const stroke = 0.085 * size;
  const radius = 0.24 * size;
  const pts = PULSE.map(([x, y]) => [x0 + x * size, y0 + y * size]);
  for (let y = Math.floor(y0); y < Math.ceil(y0 + size); y++) {
    for (let x = Math.floor(x0); x < Math.ceil(x0 + size); x++) {
      const i = (y * w + x) * 3;
      let col = [rgb[i], rgb[i + 1], rgb[i + 2]];
      if (card) {
        // rounded-rect signed distance
        const cx = x + 0.5 - (x0 + size / 2), cy = y + 0.5 - (y0 + size / 2);
        const qx = Math.abs(cx) - (size / 2 - radius), qy = Math.abs(cy) - (size / 2 - radius);
        const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
        const a = Math.max(0, Math.min(1, 0.5 - d));
        col = mix(col, CARD, a);
      }
      let dmin = Infinity;
      for (let s = 0; s < pts.length - 1; s++) {
        dmin = Math.min(dmin, segDist(x + 0.5, y + 0.5, ...pts[s], ...pts[s + 1]));
      }
      const a = Math.max(0, Math.min(1, stroke / 2 - dmin + 0.5));
      col = mix(col, LIME, a);
      rgb[i] = col[0]; rgb[i + 1] = col[1]; rgb[i + 2] = col[2];
    }
  }
}

function canvas(w, h) {
  const rgb = Buffer.alloc(w * h * 3);
  for (let p = 0; p < w * h; p++) { rgb[p * 3] = BG[0]; rgb[p * 3 + 1] = BG[1]; rgb[p * 3 + 2] = BG[2]; }
  return rgb;
}

function icon(size, file, { inset = 0, card = false } = {}) {
  const rgb = canvas(size, size);
  const s = size * (1 - inset * 2);
  drawLogo(rgb, size, size * inset, size * inset, s, { card });
  const out = join(root, file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, encodePNG(size, size, rgb));
  console.log('wrote', file);
}

icon(180, 'icons/apple-touch-icon.png');
icon(192, 'icons/icon-192.png');
icon(512, 'icons/icon-512.png');
icon(512, 'icons/icon-maskable-512.png', { inset: 0.12 });
icon(32, 'icons/favicon-32.png');

// iOS splash screens (portrait): [pixelWidth, pixelHeight, cssWidth, cssHeight, ratio]
export const SPLASH = [
  [1320, 2868, 440, 956, 3], [1206, 2622, 402, 874, 3], [1290, 2796, 430, 932, 3],
  [1179, 2556, 393, 852, 3], [1284, 2778, 428, 926, 3], [1170, 2532, 390, 844, 3],
  [1125, 2436, 375, 812, 3], [1242, 2688, 414, 896, 3], [828, 1792, 414, 896, 2],
  [750, 1334, 375, 667, 2], [1242, 2208, 414, 736, 3],
];
for (const [w, h] of SPLASH) {
  const rgb = canvas(w, h);
  const size = Math.round(w * 0.3);
  drawLogo(rgb, w, (w - size) / 2, (h - size) / 2, size, { card: true });
  const file = `splash/splash-${w}x${h}.png`;
  mkdirSync(join(root, 'splash'), { recursive: true });
  writeFileSync(join(root, file), encodePNG(w, h, rgb));
  console.log('wrote', file);
}

// Print <link> tags for index.html
for (const [w, h, cw, ch, r] of SPLASH) {
  console.log(`<link rel="apple-touch-startup-image" media="(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" href="splash/splash-${w}x${h}.png" />`);
}
