import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Génère les icônes PWA en PNG sans dépendance externe.
 * Dessin : lune pleine sur fond nuit, avec croc de loup stylisé.
 */

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, 'public', 'icons');

const NIGHT = [11, 13, 18];
const MOON = [232, 226, 205];
const ACCENT = [196, 62, 62];

function png(size, maskable) {
  const px = Buffer.alloc(size * size * 4);

  // Rayon du disque lunaire, réduit pour la version maskable (zone de sécurité).
  const moonR = size * (maskable ? 0.24 : 0.3);
  const moonCx = size * 0.5;
  const moonCy = size * (maskable ? 0.52 : 0.48);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = NIGHT[0];
      let g = NIGHT[1];
      let b = NIGHT[2];

      const dxc = x - moonCx;
      const dyc = y - moonCy;
      const d = Math.sqrt(dxc * dxc + dyc * dyc);

      if (d <= moonR) {
        // Croissant : on soustrait un disque décalé.
        const ox = dxc + moonR * 0.55;
        const oy = dyc - moonR * 0.15;
        const od = Math.sqrt(ox * ox + oy * oy);
        if (od > moonR * 0.92) {
          r = MOON[0];
          g = MOON[1];
          b = MOON[2];
        }
      }

      // Croc de loup, en bas à droite.
      const fx = (x - size * 0.72) / (size * 0.16);
      const fy = (y - size * 0.74) / (size * 0.16);
      if (fx * fx + fy * fy <= 1) {
        const inner = (x - size * 0.68) / (size * 0.11);
        const innerY = (y - size * 0.7) / (size * 0.11);
        if (inner * inner + innerY * innerY > 1) {
          r = ACCENT[0];
          g = ACCENT[1];
          b = ACCENT[2];
        }
      }

      const i = (y * size + x) * 4;
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
      px[i + 3] = 255;
    }
  }

  return encodePng(size, size, px);
}

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Filtre 0 (none) par ligne de scan.
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(outDir, { recursive: true });

const targets = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-512-maskable.png', 512, true],
  ['apple-touch-icon.png', 180, false],
];

for (const [name, size, maskable] of targets) {
  writeFileSync(join(outDir, name), png(size, maskable));
  console.log(`public/icons/${name} (${size}×${size})`);
}