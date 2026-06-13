// Dependency-free PNG icon generator for NutriLens.
// Draws an on-brand leaf + scan mark on primary green using a hand-rolled
// rasterizer and encodes PNGs with Node's built-in zlib. No external deps.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// scripts/icons/ -> repo root -> public/
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "public");

// ---- colors (sRGB) ----
const GREEN_TOP = [0x22, 0xc5, 0x5e];
const GREEN_BOT = [0x16, 0xa3, 0x4a];
const WHITE = [0xff, 0xff, 0xff];

// ---------- PNG encoding ----------
function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  // 10,11,12 = compression, filter, interlace = 0
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- tiny rasterizer (with supersampling) ----------
const SS = 4; // supersample factor for smooth edges

function lerp(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

// Signed-distance helpers operate in a 512-unit design space.
function sdRoundRect(px, py, x, y, w, h, r) {
  const cx = Math.max(x + r, Math.min(px, x + w - r));
  const cy = Math.max(y + r, Math.min(py, y + h - r));
  const inside = px >= x && px <= x + w && py >= y && py <= y + h;
  const dx = px - cx;
  const dy = py - cy;
  const corner =
    (px < x + r || px > x + w - r) && (py < y + r || py > y + h - r)
      ? Math.hypot(dx, dy) - r
      : inside
        ? -1
        : 1;
  return inside ? Math.min(corner, -0.0001) : corner;
}
function distToSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  const c2 = vx * vx + vy * vy;
  let t = c2 === 0 ? 0 : c1 / c2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

// Leaf as a filled quadratic-ish shape, approximated by point-in-polygon over
// a fan of points sampled from two arcs. Precompute a polygon.
function buildLeafPolygon() {
  // Two bezier-ish curves forming a leaf between (168,320) and (352,160).
  const top = [];
  const bot = [];
  const A = [168, 320];
  const B = [352, 160];
  // control points
  const c1 = [168, 224];
  const c2 = [248, 160];
  const c3 = [352, 264];
  const c4 = [280, 336];
  const N = 40;
  const bez = (p0, p1, p2, p3, t) => {
    const mt = 1 - t;
    return [
      mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
      mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
    ];
  };
  for (let i = 0; i <= N; i++) top.push(bez(A, c1, c2, B, i / N));
  for (let i = 0; i <= N; i++) bot.push(bez(B, c3, c4, A, i / N));
  return top.concat(bot);
}
const LEAF = buildLeafPolygon();
function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0],
      yi = poly[i][1];
    const xj = poly[j][0],
      yj = poly[j][1];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Midrib polyline (drawn in green over the white leaf).
const MIDRIB = [
  [196, 320],
  [236, 286],
  [300, 220],
  [340, 180],
];

// Viewfinder corner segments.
const CORNERS = [
  [
    [120, 176],
    [120, 140],
    [156, 132],
  ],
  [
    [392, 176],
    [392, 140],
    [356, 132],
  ],
  [
    [120, 336],
    [120, 372],
    [156, 380],
  ],
  [
    [392, 336],
    [392, 372],
    [356, 380],
  ],
];

function sampleColor(x, y, opts) {
  // x,y in design space [0,512). Returns [r,g,b] or null (transparent).
  const { maskable, scale } = opts;

  // Apply maskable inset scale around center.
  let dx = x,
    dy = y;
  if (scale !== 1) {
    dx = (x - 256) / scale + 256;
    dy = (y - 256) / scale + 256;
  }

  // Background
  let bg = null;
  if (maskable) {
    bg = lerp(GREEN_TOP, GREEN_BOT, y / 512);
  } else {
    const d = sdRoundRect(x, y, 0, 0, 512, 512, 112);
    if (d < 0) bg = lerp(GREEN_TOP, GREEN_BOT, y / 512);
  }
  if (!bg) return null;

  let col = bg;

  // White viewfinder corners
  for (const seg of CORNERS) {
    for (let i = 0; i < seg.length - 1; i++) {
      if (distToSeg(dx, dy, seg[i][0], seg[i][1], seg[i + 1][0], seg[i + 1][1]) <= 10) {
        col = WHITE;
      }
    }
  }

  // White leaf
  if (pointInPoly(dx, dy, LEAF)) col = WHITE;

  // Green midrib over the leaf
  for (let i = 0; i < MIDRIB.length - 1; i++) {
    if (distToSeg(dx, dy, MIDRIB[i][0], MIDRIB[i][1], MIDRIB[i + 1][0], MIDRIB[i + 1][1]) <= 7) {
      col = lerp(GREEN_TOP, GREEN_BOT, y / 512);
    }
  }

  // White scan bar
  if (sdRoundRect(dx, dy, 120, 248, 272, 20, 10) < 0) col = WHITE;

  return col;
}

function render(size, opts) {
  const rgba = Buffer.alloc(size * size * 4);
  const designToPx = 512 / size;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const dx = (px + (sx + 0.5) / SS) * designToPx;
          const dy = (py + (sy + 0.5) / SS) * designToPx;
          const c = sampleColor(dx, dy, opts);
          if (c) {
            r += c[0];
            g += c[1];
            b += c[2];
            a += 255;
          }
        }
      }
      const n = SS * SS;
      const idx = (py * size + px) * 4;
      const cov = a / (n * 255);
      // Premultiply-free: average color over covered samples, alpha = coverage.
      rgba[idx] = a ? Math.round(r / (a / 255)) : 0;
      rgba[idx + 1] = a ? Math.round(g / (a / 255)) : 0;
      rgba[idx + 2] = a ? Math.round(b / (a / 255)) : 0;
      rgba[idx + 3] = Math.round(cov * 255);
    }
  }
  return encodePng(size, size, rgba);
}

const jobs = [
  ["icon-192.png", 192, { maskable: false, scale: 1 }],
  ["icon-512.png", 512, { maskable: false, scale: 1 }],
  ["icon-maskable-512.png", 512, { maskable: true, scale: 0.8 }],
  ["apple-touch-icon.png", 180, { maskable: false, scale: 1 }],
];
for (const [name, size, opts] of jobs) {
  const png = render(size, opts);
  writeFileSync(join(OUT, name), png);
  console.log("wrote", name, png.length, "bytes");
}
