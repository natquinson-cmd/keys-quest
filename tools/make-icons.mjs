// Génère les icônes PNG (touches de piano, barre néon) sans dépendance : node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x, y, size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));
const BG1 = [24, 20, 48], BG2 = [10, 10, 20], VIOLET = [139, 108, 255], MINT = [62, 224, 194];
const WHITE = [242, 240, 250], BLACK = [16, 16, 30], GAP = [40, 40, 64];

// u, v dans [-1, 1]. Cinq touches blanches (Do Ré Mi Fa Sol) et trois noires, une barre néon au-dessus.
const L = -0.62, R = 0.62, TOP = -0.38, BOTTOM = 0.55;
const KW = (R - L) / 5;

function keyAt(u, v) {
  if (u < L || u > R || v < TOP || v > BOTTOM) return null;
  const rel = (u - L) / KW;
  for (const b of [1, 2, 4]) if (Math.abs(rel - b) < 0.3 && v < TOP + (BOTTOM - TOP) * 0.6) return BLACK;
  if (Math.abs(rel - Math.round(rel)) * KW < 0.012) return GAP;
  return WHITE;
}

function sample(x, y, size) {
  const u = (x / size) * 2 - 1;
  const v = (y / size) * 2 - 1;
  let col = mix(BG1, BG2, (v + 1) / 2);
  const d = Math.max(Math.abs(u) - R, TOP - v, v - BOTTOM, 0);
  if (d > 0 && d < 0.12) col = mix(col, VIOLET, (1 - d / 0.12) * 0.35);
  if (v > -0.58 && v < -0.46 && u > L && u < R) col = mix(VIOLET, MINT, (u - L) / (R - L));
  const k = keyAt(u, v);
  if (k) col = k === WHITE ? mix(WHITE, [200, 196, 230], (v - TOP) / (BOTTOM - TOP) * 0.5) : k;
  return col;
}

function pixel(x, y, size) {
  let acc = [0, 0, 0];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const c = sample(x + (i + 0.5) / 3, y + (j + 0.5) / 3, size);
    acc = acc.map((a, k) => a + c[k]);
  }
  return acc.map((a) => Math.round(a / 9));
}

mkdirSync(new URL('../icons/', import.meta.url), { recursive: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(new URL(`../icons/${name}`, import.meta.url), png(size, pixel));
  console.log('ok', name);
}
