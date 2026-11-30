// Cutest Cat Picture Showdown — make.fun entry
//
// A fully procedural, dependency-free program: it draws a cute ginger kitten
// peeking out of a cardboard box (big amber eyes, pink nose, paws draped over
// the rim, a ball of yarn and floating hearts on a warm sunny background)
// with a tiny software rasterizer, then encodes the result as a PNG using
// only Node's built-in zlib. No network, no external assets, no fonts.
//
// Run:  MAKEFUN_OUTPUT_DIR=out node main.ts
// Writes: $MAKEFUN_OUTPUT_DIR/entry.png  (1024x1024, well under 1 MiB)

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------------------
// Tiny rasterizer (renders at 2x, then box-downsamples to 1024 for AA)
// ---------------------------------------------------------------------------

type RGBA = [number, number, number, number]; // r,g,b 0-255, a 0-1

const S = 2; // supersample factor
const RW = 1024 * S;
const RH = 1024 * S;
const buf = new Uint8Array(RW * RH * 4); // RGBA, opaque canvas

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function blend(px: number, py: number, r: number, g: number, b: number, a: number): void {
  if (a <= 0 || px < 0 || py < 0 || px >= RW || py >= RH) return;
  const i = (py * RW + px) * 4;
  const da = buf[i + 3] / 255;
  const oa = a + da * (1 - a);
  if (oa <= 0) return;
  buf[i] = Math.round((r * a + buf[i] * da * (1 - a)) / oa);
  buf[i + 1] = Math.round((g * a + buf[i + 1] * da * (1 - a)) / oa);
  buf[i + 2] = Math.round((b * a + buf[i + 2] * da * (1 - a)) / oa);
  buf[i + 3] = Math.round(oa * 255);
}

function fillRect(x: number, y: number, w: number, h: number, c: RGBA): void {
  const [r, g, b, a] = c;
  const x0 = Math.max(0, Math.floor(x * S));
  const y0 = Math.max(0, Math.floor(y * S));
  const x1 = Math.min(RW, Math.ceil((x + w) * S));
  const y1 = Math.min(RH, Math.ceil((y + h) * S));
  for (let py = y0; py < y1; py++)
    for (let px = x0; px < x1; px++) blend(px, py, r, g, b, a);
}

// Vertical gradient rect.
function vGradRect(
  x: number, y: number, w: number, h: number,
  top: [number, number, number], bot: [number, number, number],
): void {
  const x0 = Math.max(0, Math.floor(x * S));
  const y0 = Math.max(0, Math.floor(y * S));
  const x1 = Math.min(RW, Math.ceil((x + w) * S));
  const y1 = Math.min(RH, Math.ceil((y + h) * S));
  for (let py = y0; py < y1; py++) {
    const t = (py / S - y) / h;
    const r = top[0] + (bot[0] - top[0]) * t;
    const g = top[1] + (bot[1] - top[1]) * t;
    const b = top[2] + (bot[2] - top[2]) * t;
    for (let px = x0; px < x1; px++) blend(px, py, r, g, b, 1);
  }
}

function ellipse(
  cx: number, cy: number, rx: number, ry: number, c: RGBA, edge = 1.6,
): void {
  const [r, g, b, a] = c;
  const m = Math.min(rx, ry);
  const x0 = Math.max(0, Math.floor((cx - rx - 2) * S));
  const y0 = Math.max(0, Math.floor((cy - ry - 2) * S));
  const x1 = Math.min(RW, Math.ceil((cx + rx + 2) * S));
  const y1 = Math.min(RH, Math.ceil((cy + ry + 2) * S));
  for (let py = y0; py < y1; py++) {
    const ny = (py / S - cy) / ry;
    for (let px = x0; px < x1; px++) {
      const nx = (px / S - cx) / rx;
      const d = Math.sqrt(nx * nx + ny * ny);
      const cov = clamp(0.5 - ((d - 1) * m) / edge, 0, 1);
      if (cov > 0) blend(px, py, r, g, b, a * cov);
    }
  }
}

function pointInPoly(x: number, y: number, pts: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1];
    const xj = pts[j][0], yj = pts[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function poly(pts: number[][], c: RGBA): void {
  const [r, g, b, a] = c;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const x0 = Math.max(0, Math.floor(minX * S));
  const y0 = Math.max(0, Math.floor(minY * S));
  const x1 = Math.min(RW, Math.ceil(maxX * S));
  const y1 = Math.min(RH, Math.ceil(maxY * S));
  const SS = 3;
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      let hits = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const qx = (px + (sx + 0.5) / SS) / S;
          const qy = (py + (sy + 0.5) / SS) / S;
          if (pointInPoly(qx, qy, pts)) hits++;
        }
      }
      const cov = hits / (SS * SS);
      if (cov > 0) blend(px, py, r, g, b, a * cov);
    }
  }
}

function distToSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  const qx = x1 + t * dx, qy = y1 + t * dy;
  return Math.hypot(px - qx, py - qy);
}

function line(x1: number, y1: number, x2: number, y2: number, w: number, c: RGBA): void {
  const [r, g, b, a] = c;
  const pad = w / 2 + 2;
  const x0 = Math.max(0, Math.floor((Math.min(x1, x2) - pad) * S));
  const y0 = Math.max(0, Math.floor((Math.min(y1, y2) - pad) * S));
  const x1b = Math.min(RW, Math.ceil((Math.max(x1, x2) + pad) * S));
  const y1b = Math.min(RH, Math.ceil((Math.max(y1, y2) + pad) * S));
  for (let py = y0; py < y1b; py++) {
    for (let px = x0; px < x1b; px++) {
      const d = distToSeg(px / S, py / S, x1, y1, x2, y2);
      const cov = clamp(0.5 - (d - w / 2) / 1.6, 0, 1);
      if (cov > 0) blend(px, py, r, g, b, a * cov);
    }
  }
  // round caps
  ellipse(x1, y1, w / 2, w / 2, c);
  ellipse(x2, y2, w / 2, w / 2, c);
}

function polyline(pts: number[][], w: number, c: RGBA): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, c);
  }
}

// Elliptical arc as a polyline (angles in degrees, y-down screen coords).
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, c: RGBA): void {
  const pts: number[][] = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + (a1 - a0) * (i / n)) * Math.PI) / 180;
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  polyline(pts, w, c);
}

// Soft radial glow: alpha falls off quadratically.
function glow(cx: number, cy: number, rad: number, c: RGBA): void {
  const [r, g, b, a] = c;
  const x0 = Math.max(0, Math.floor((cx - rad) * S));
  const y0 = Math.max(0, Math.floor((cy - rad) * S));
  const x1 = Math.min(RW, Math.ceil((cx + rad) * S));
  const y1 = Math.min(RH, Math.ceil((cy + rad) * S));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const d = Math.hypot(px / S - cx, py / S - cy) / rad;
      if (d >= 1) continue;
      const f = (1 - d) * (1 - d);
      blend(px, py, r, g, b, a * f);
    }
  }
}

function heart(cx: number, cy: number, s: number, c: RGBA): void {
  ellipse(cx - s * 0.42, cy - s * 0.18, s * 0.52, s * 0.48, c);
  ellipse(cx + s * 0.42, cy - s * 0.18, s * 0.52, s * 0.48, c);
  poly([[cx - s * 0.92, cy - s * 0.05], [cx + s * 0.92, cy - s * 0.05], [cx, cy + s * 1.05]], c);
}

// ---------------------------------------------------------------------------
// Scene: a ginger kitten peeking out of a cardboard box
// ---------------------------------------------------------------------------

// Warm sunny background
vGradRect(0, 0, 1024, 1024, [255, 231, 198], [255, 205, 155]);
glow(170, 150, 520, [255, 252, 235, 0.75]);
// Soft bokeh
ellipse(880, 180, 70, 70, [255, 255, 255, 0.16]);
ellipse(920, 430, 46, 46, [255, 255, 255, 0.14]);
ellipse(120, 520, 60, 60, [255, 178, 107, 0.20]);
ellipse(840, 720, 80, 80, [255, 255, 255, 0.10]);
ellipse(950, 120, 40, 40, [255, 201, 138, 0.25]);
ellipse(60, 300, 36, 36, [255, 255, 255, 0.14]);

// Floating hearts (top right)
heart(880, 190, 26, [242, 139, 160, 0.85]);
heart(925, 330, 18, [242, 139, 160, 0.75]);
heart(815, 105, 14, [242, 139, 160, 0.7]);

// Shadow under the box
ellipse(512, 952, 380, 32, [120, 60, 20, 0.18]);

// Curled tail peeking out behind the box (right side), tip curling inward
polyline(
  [[806, 730], [862, 662], [906, 580], [922, 500], [902, 448], [858, 440]],
  44, [242, 162, 75, 1],
);
ellipse(858, 440, 22, 22, [224, 138, 46, 1]); // darker tail tip

// Box interior (dark strip behind the kitten)
fillRect(200, 596, 624, 48, [122, 78, 38, 1]);

// Open flaps
poly([[200, 640], [138, 600], [118, 516], [200, 556]], [220, 169, 111, 1]);
poly([[824, 640], [886, 600], [906, 516], [824, 556]], [220, 169, 111, 1]);
poly([[200, 640], [150, 606], [138, 548], [200, 576]], [181, 126, 66, 1]);
poly([[824, 640], [874, 606], [886, 548], [824, 576]], [181, 126, 66, 1]);

// ---- Kitten ----
// Ears (behind head)
poly([[330, 360], [398, 168], [478, 306]], [242, 162, 75, 1]);
poly([[694, 360], [626, 168], [546, 306]], [242, 162, 75, 1]);
poly([[362, 318], [402, 214], [446, 298]], [246, 168, 184, 1]);
poly([[662, 318], [622, 214], [578, 298]], [246, 168, 184, 1]);

// Head
ellipse(512, 430, 205, 200, [246, 168, 92, 1]);
// soft shading on the right side of the face
ellipse(648, 470, 95, 125, [224, 138, 46, 0.28]);

// Forehead tabby stripes
line(468, 272, 484, 302, 10, [222, 138, 46, 1]);
line(512, 262, 512, 296, 10, [222, 138, 46, 1]);
line(556, 272, 540, 302, 10, [222, 138, 46, 1]);

// Muzzle (cream)
ellipse(470, 540, 62, 48, [255, 243, 223, 1]);
ellipse(554, 540, 62, 48, [255, 243, 223, 1]);
ellipse(512, 585, 56, 34, [255, 243, 223, 1]);

// Blush
ellipse(352, 548, 34, 20, [244, 120, 130, 0.45]);
ellipse(672, 548, 34, 20, [244, 120, 130, 0.45]);

// Eyes — big, round, amber, with highlights
for (const cx of [425, 599]) {
  ellipse(cx, 440, 60, 68, [58, 36, 23, 1]); // outline
  ellipse(cx, 440, 56, 64, [255, 252, 246, 1]); // white
  ellipse(cx, 446, 42, 46, [232, 137, 42, 1]); // amber iris
  ellipse(cx, 448, 21, 24, [36, 22, 16, 1]); // pupil
  ellipse(cx - 14, 428, 13, 13, [255, 255, 255, 1]); // main highlight
  ellipse(cx + 15, 462, 6, 6, [255, 255, 255, 0.85]); // secondary highlight
  // upper eyelid arc
  polyline(
    [[cx - 52, 408], [cx - 26, 384], [cx, 378], [cx + 26, 384], [cx + 52, 408]],
    6, [58, 36, 23, 1],
  );
}

// Nose
poly([[492, 512], [532, 512], [512, 542]], [232, 93, 117, 1]);
ellipse(502, 520, 7, 5, [255, 255, 255, 0.7]);

// Mouth (little "w") + tiny tongue
polyline([[512, 542], [500, 562], [478, 566]], 5, [122, 74, 46, 1]);
polyline([[512, 542], [524, 562], [546, 566]], 5, [122, 74, 46, 1]);
ellipse(512, 584, 15, 11, [242, 139, 160, 1]);

// Whiskers
for (const s of [-1, 1]) {
  line(512 + s * 112, 528, 512 + s * 212, 503, 4, [255, 250, 240, 0.9]);
  line(512 + s * 112, 544, 512 + s * 208, 544, 4, [255, 250, 240, 0.9]);
  line(512 + s * 112, 560, 512 + s * 202, 582, 4, [255, 250, 240, 0.9]);
}

// ---- Box front (over the kitten's lower body) ----
// Rounded-rect body drawn as horizontal bands: base tan darkening toward
// the bottom, with the rounded corners computed per band.
{
  const bx = 200, by = 640, bw = 624, bh = 300, br = 14;
  for (let y = by; y < by + bh; y += 4) {
    const yc = y + 2;
    const t = (y - by) / bh;
    const rC = 217 - (217 - 181) * t * 0.9;
    const gC = 168 - (168 - 126) * t * 0.9;
    const bC = 105 - (105 - 66) * t * 0.9;
    let inset = 0;
    const dTop = yc - by, dBot = by + bh - yc;
    const d = Math.min(dTop, dBot);
    if (d < br) {
      const dy = br - d;
      inset = br - Math.sqrt(br * br - dy * dy);
    }
    fillRect(bx + inset, y, bw - 2 * inset, 4, [rC, gC, bC, 1]);
  }
  // rim highlight
  fillRect(bx + 14, by, bw - 28, 8, [90, 50, 20, 0.2]);
  // heart sticker on the box
  heart(748, 838, 30, [232, 93, 117, 1]);
  ellipse(736, 828, 6, 5, [255, 255, 255, 0.8]);
}

// Paws draped over the rim
for (const cx of [400, 624]) {
  ellipse(cx, 662, 74, 52, [255, 243, 223, 1]);
  line(cx - 26, 648, cx - 30, 672, 4, [217, 168, 105, 1]);
  line(cx + 26, 648, cx + 30, 672, 4, [217, 168, 105, 1]);
}

// Ball of yarn, bottom-left, with smooth wraps and a loose strand
ellipse(140, 880, 52, 52, [242, 125, 142, 1]);
arc(140, 880, 46, 34, 195, 345, 5, [209, 78, 104, 1]);
arc(140, 880, 46, 34, 15, 165, 5, [209, 78, 104, 1]);
polyline([[188, 862], [220, 896], [252, 900], [282, 884]], 5, [209, 78, 104, 1]);

// ---------------------------------------------------------------------------
// Downsample 2x -> 1024x1024, then encode PNG (filter 0, zlib level 9)
// ---------------------------------------------------------------------------

const W = 1024, H = 1024;
const out = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let dy = 0; dy < S; dy++) {
      for (let dx = 0; dx < S; dx++) {
        const i = (((y * S + dy) * RW) + (x * S + dx)) * 4;
        r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; a += buf[i + 3];
      }
    }
    const o = (y * W + x) * 4;
    out[o] = Math.round(r / (S * S));
    out[o + 1] = Math.round(g / (S * S));
    out[o + 2] = Math.round(b / (S * S));
    out[o + 3] = Math.round(a / (S * S));
  }
}

const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // color type RGBA
ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0; // filter: none
  out.copy(raw, y * (1 + W * 4) + 1, y * W * 4, (y + 1) * W * 4);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/entry.png`, png);
console.log(`wrote ${outDir}/entry.png (${png.length} bytes, ${W}x${H})`);
