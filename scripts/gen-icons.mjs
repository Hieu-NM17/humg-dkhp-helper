// Generates minimal crisp PNG icons (16, 48, 128) with pure Node zlib (zero external deps)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(__dirname, '../public/icons');
fs.mkdirSync(iconsDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function createIconPng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const r = size * 0.22;
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      // Rounded square mask
      const dx = Math.max(r - x, 0, x - (size - 1 - r));
      const dy = Math.max(r - y, 0, y - (size - 1 - r));
      const dist = Math.hypot(dx, dy);
      if (dist > r + 0.5) {
        raw[idx] = 0; raw[idx + 1] = 0; raw[idx + 2] = 0; raw[idx + 3] = 0;
        continue;
      }
      // Deep indigo-blue gradient background (#1d4ed8 -> #0f766e)
      const t = (x + y) / (2 * size);
      let R = Math.round(29 * (1 - t) + 15 * t);
      let G = Math.round(78 * (1 - t) + 118 * t);
      let B = Math.round(216 * (1 - t) + 110 * t);

      // Draw a crisp white calendar/grid motif in the center
      const nx = x / size;
      const ny = y / size;
      const inBox = nx >= 0.2 && nx <= 0.8 && ny >= 0.22 && ny <= 0.8;
      const isHeader = inBox && ny <= 0.36;
      const isBorder = inBox && (nx < 0.27 || nx > 0.73 || ny > 0.73);
      const isGridCell1 = nx >= 0.31 && nx <= 0.46 && ny >= 0.42 && ny <= 0.54;
      const isGridCell2 = nx >= 0.53 && nx <= 0.69 && ny >= 0.42 && ny <= 0.54;
      const isGridCell3 = nx >= 0.31 && nx <= 0.46 && ny >= 0.59 && ny <= 0.69;
      const isLiveDot = Math.hypot(nx - 0.61, ny - 0.64) <= 0.08;

      if (isHeader || isBorder) {
        R = 255; G = 255; B = 255;
      } else if (isGridCell1 || isGridCell2 || isGridCell3) {
        R = 224; G = 242; B = 254;
      } else if (isLiveDot) {
        R = 52; G = 211; B = 153; // emerald live dot
      }

      raw[idx] = R; raw[idx + 1] = G; raw[idx + 2] = B; raw[idx + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), makeChunk('IEND', Buffer.alloc(0))]);
}

for (const s of [16, 48, 128]) {
  fs.writeFileSync(path.join(iconsDir, `icon${s}.png`), createIconPng(s));
}
console.log('Generated icons in', iconsDir);
