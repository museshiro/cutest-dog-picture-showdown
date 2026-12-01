// Cutest Dog Picture Showdown — deterministic procedural puppy portrait.
// Generates /output/entry.png (1024x1024 PNG) with zero dependencies, no
// network, no external assets. A tiny software rasterizer draws a golden
// retriever puppy portrait (big eyes, head tilt, tongue out, daisy behind
// one ear) on a warm sunny meadow, supersampled 2x and downsampled for
// smooth edges. Seeded RNG (mulberry32) keeps every run byte-identical.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const SS = 2; // supersampling factor
const SW = W * SS;
const SH = H * SS;
const SEED = 20261201;

// ---------- deterministic RNG ----------
function mulberry32(a: number): () => number {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(SEED);

// ---------- pixel buffer (RGB, supersampled) ----------
const buf = new Uint8Array(SW * SH * 3);
function blend(px: number, py: number, r: number, g: number, b: number, a: number): void {
  if (px < 0 || py < 0 || px >= SW || py >= SH) return;
  const i = (py * SW + px) * 3;
  if (a >= 255) {
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b;
  } else if (a > 0) {
    const inv = 255 - a;
    buf[i] = (r * a + buf[i] * inv) / 255;
    buf[i + 1] = (g * a + buf[i + 1] * inv) / 255;
    buf[i + 2] = (b * a + buf[i + 2] * inv) / 255;
  }
}

type RGBA = [number, number, number, number];
function rot(x: number, y: number, cx: number, cy: number, ang: number): [number, number] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

// Filled ellipse, optionally rotated around (cx, cy).
function ellipse(cx: number, cy: number, rx: number, ry: number, col: RGBA, ang = 0): void {
  const x0 = Math.max(0, Math.floor((cx - rx - 2) * SS));
  const x1 = Math.min(SW - 1, Math.ceil((cx + rx + 2) * SS));
  const y0 = Math.max(0, Math.floor((cy - ry - 2) * SS));
  const y1 = Math.min(SH - 1, Math.ceil((cy + ry + 2) * SS));
  const c = Math.cos(-ang);
  const s = Math.sin(-ang);
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const lx = (px + 0.5) / SS;
      const ly = (py + 0.5) / SS;
      const dx = lx - cx;
      const dy = ly - cy;
      const ex = dx * c - dy * s;
      const ey = dx * s + dy * c;
      const v = (ex * ex) / (rx * rx) + (ey * ey) / (ry * ry);
      if (v <= 1) blend(px, py, col[0], col[1], col[2], col[3]);
    }
  }
}
function circle(cx: number, cy: number, r: number, col: RGBA): void {
  ellipse(cx, cy, r, r, col);
}

// Filled polygon (even-odd), optionally rotated around a pivot.
function polygon(pts: Array<[number, number]>, col: RGBA, pivot?: [number, number], ang = 0): void {
  const pp = pivot && ang !== 0 ? pts.map(([x, y]) => rot(x, y, pivot[0], pivot[1], ang)) : pts;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const [x, y] of pp) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const x0 = Math.max(0, Math.floor((minX - 2) * SS));
  const x1 = Math.min(SW - 1, Math.ceil((maxX + 2) * SS));
  const y0 = Math.max(0, Math.floor((minY - 2) * SS));
  const y1 = Math.min(SH - 1, Math.ceil((maxY + 2) * SS));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const lx = (px + 0.5) / SS;
      const ly = (py + 0.5) / SS;
      let inside = false;
      for (let i = 0, j = pp.length - 1; i < pp.length; j = i++) {
        const [xi, yi] = pp[i];
        const [xj, yj] = pp[j];
        if (yi > ly !== yj > ly && lx < ((xj - xi) * (ly - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) blend(px, py, col[0], col[1], col[2], col[3]);
    }
  }
}

// Quadratic bezier sampled into a polygon (for floppy ears, tongue, tuft).
function quad(a: [number, number], cp: [number, number], b: [number, number], steps = 24): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([
      u * u * a[0] + 2 * u * t * cp[0] + t * t * b[0],
      u * u * a[1] + 2 * u * t * cp[1] + t * t * b[1],
    ]);
  }
  return out;
}

// Rounded rectangle via overlapping rects + corner circles (axis aligned).
function rrect(x: number, y: number, w: number, h: number, r: number, col: RGBA): void {
  polygon([[x + r, y], [x + w - r, y], [x + w, y + r], [x + w, y + h - r], [x + w - r, y + h], [x + r, y + h], [x, y + h - r], [x, y + r]], col);
  circle(x + r, y + r, r, col);
  circle(x + w - r, y + r, r, col);
  circle(x + r, y + h - r, r, col);
  circle(x + w - r, y + h - r, r, col);
}

// ---------- PNG encoder (filter 0, zlib deflate, manual CRC32) ----------
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function encodePNG(w: number, h: number, rgb: Uint8Array): Uint8Array {
  const raw = new Uint8Array(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0;
    raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const idat = deflateSync(raw, { level: 9 });
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    png.set(p, off);
    off += p.length;
  }
  return png;
}

// Box-downsample the supersampled buffer to W x H.
function downsample(): Uint8Array {
  const out = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = ((y * SS + sy) * SW + (x * SS + sx)) * 3;
          r += buf[i]; g += buf[i + 1]; b += buf[i + 2];
        }
      }
      const o = (y * W + x) * 3;
      const n = SS * SS;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
  }
  return out;
}

// ---------- palette ----------
const SKY_TOP: RGBA = [255, 214, 150, 255];
const SKY_MID: RGBA = [255, 238, 205, 255];
const SKY_BOT: RGBA = [255, 226, 178, 255];
const CLOUD: RGBA = [255, 255, 255, 235];
const HILL: RGBA = [168, 213, 148, 255];
const HILL_DARK: RGBA = [139, 196, 120, 255];
const FUR: RGBA = [232, 176, 75, 255];
const FUR_DARK: RGBA = [203, 138, 46, 255];
const FUR_LIGHT: RGBA = [244, 203, 120, 255];
const CREAM: RGBA = [255, 243, 214, 255];
const DARK: RGBA = [43, 26, 18, 255];
const NOSE: RGBA = [58, 32, 26, 255];
const PINK: RGBA = [244, 143, 160, 255];
const TONGUE: RGBA = [245, 130, 145, 255];
const BLUSH: RGBA = [248, 150, 140, 90];
const WHITE: RGBA = [255, 255, 255, 255];

// ---------- background: warm sky, sun glow, clouds, meadow ----------
function drawBackground(): void {
  // Vertical sky gradient.
  for (let py = 0; py < SH; py++) {
    const t = py / SH;
    let r: number, g: number, b: number;
    if (t < 0.5) {
      const u = t / 0.5;
      r = SKY_TOP[0] + (SKY_MID[0] - SKY_TOP[0]) * u;
      g = SKY_TOP[1] + (SKY_MID[1] - SKY_TOP[1]) * u;
      b = SKY_TOP[2] + (SKY_MID[2] - SKY_TOP[2]) * u;
    } else {
      const u = (t - 0.5) / 0.5;
      r = SKY_MID[0] + (SKY_BOT[0] - SKY_MID[0]) * u;
      g = SKY_MID[1] + (SKY_BOT[1] - SKY_MID[1]) * u;
      b = SKY_MID[2] + (SKY_BOT[2] - SKY_MID[2]) * u;
    }
    for (let px = 0; px < SW; px++) blend(px, py, r, g, b, 255);
  }
  // Soft sun glow, top right (very faint halo, no visible edge).
  ellipse(830, 150, 300, 300, [255, 244, 190, 16]);
  ellipse(830, 150, 190, 190, [255, 248, 205, 30]);
  circle(830, 150, 62, [255, 252, 230, 255]);
  // Fluffy clouds (deterministic).
  const clouds: Array<[number, number, number]> = [[210, 170, 90], [845, 375, 70], [120, 330, 60]];
  for (const [cx, cy, s] of clouds) {
    ellipse(cx, cy, s, s * 0.42, CLOUD);
    ellipse(cx - s * 0.55, cy + s * 0.1, s * 0.55, s * 0.3, CLOUD);
    ellipse(cx + s * 0.55, cy + s * 0.1, s * 0.6, s * 0.32, CLOUD);
  }
  // Meadow hill.
  ellipse(512, 1180, 900, 330, HILL);
  ellipse(512, 1220, 700, 300, HILL_DARK);
  // Grass tufts along the hill top edge.
  for (let i = 0; i < 26; i++) {
    const x = 40 + rand() * 944;
    const y = 830 + rand() * 60;
    const hgt = 14 + rand() * 14;
    polygon([[x, y], [x + 4, y - hgt], [x + 8, y]], [120, 180, 105, 255]);
  }
}

function daisy(cx: number, cy: number, s: number): void {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ellipse(cx + Math.cos(a) * s * 0.55, cy + Math.sin(a) * s * 0.55, s * 0.42, s * 0.42, WHITE);
  }
  circle(cx, cy, s * 0.42, [255, 205, 70, 255]);
}

function butterfly(cx: number, cy: number, s: number, c1: RGBA, c2: RGBA, tilt: number): void {
  const p: [number, number] = [cx, cy];
  ellipse(cx - s * 0.5, cy - s * 0.35, s * 0.55, s * 0.4, c1, tilt);
  ellipse(cx + s * 0.5, cy - s * 0.35, s * 0.55, s * 0.4, c2, -tilt);
  ellipse(cx - s * 0.4, cy + s * 0.4, s * 0.4, s * 0.3, c2, -tilt);
  ellipse(cx + s * 0.4, cy + s * 0.4, s * 0.4, s * 0.3, c1, tilt);
  polygon([[cx - 2, cy - s * 0.7], [cx + 2, cy - s * 0.7], [cx + 2, cy + s * 0.7], [cx - 2, cy + s * 0.7]], DARK);
  void p;
}

// ---------- the puppy (head tilted -5 degrees, tongue out) ----------
function drawPuppy(): void {
  const TILT = -0.09; // radians, head tilt that reads as curious + cute
  const HX = 512;
  const HY = 500; // head centre
  const PIV: [number, number] = [512, 640]; // neck pivot for the tilt

  // Soft ground shadow.
  ellipse(512, 930, 300, 42, [90, 60, 30, 60]);

  // Body (sitting) + cream chest.
  ellipse(512, 845, 280, 175, FUR);
  ellipse(512, 825, 160, 130, CREAM);
  // Back paws peeking at the sides.
  ellipse(300, 905, 62, 40, FUR_DARK);
  ellipse(724, 905, 62, 40, FUR_DARK);
  // Front legs + paws.
  rrect(400, 795, 78, 130, 36, FUR);
  rrect(546, 795, 78, 130, 36, FUR);
  ellipse(439, 920, 52, 30, CREAM);
  ellipse(585, 920, 52, 30, CREAM);
  // Toe lines.
  polygon([[425, 907], [427, 907], [427, 931], [425, 931]], [180, 130, 70, 160]);
  polygon([[453, 907], [455, 907], [455, 931], [453, 931]], [180, 130, 70, 160]);
  polygon([[571, 907], [573, 907], [573, 931], [571, 931]], [180, 130, 70, 160]);
  polygon([[599, 907], [601, 907], [601, 931], [599, 931]], [180, 130, 70, 160]);

  // ---- head group (rotated) ----
  // Floppy ears: bezier blobs hanging beside the head.
  const earL = [...quad([386, 396], [252, 470], [296, 668], 20), ...quad([296, 668], [360, 688], [428, 618], 20), ...quad([428, 618], [444, 500], [386, 396], 20)];
  const earR = [...quad([638, 396], [772, 470], [728, 668], 20), ...quad([728, 668], [664, 688], [596, 618], 20), ...quad([596, 618], [580, 500], [638, 396], 20)];
  polygon(earL, FUR_DARK, PIV, TILT);
  polygon(earR, FUR_DARK, PIV, TILT);
  // Inner ear shadow.
  polygon([...quad([394, 430], [312, 490], [330, 620], 16), ...quad([330, 620], [372, 632], [414, 580], 16), ...quad([414, 580], [424, 490], [394, 430], 16)], [170, 110, 40, 255], PIV, TILT);
  polygon([...quad([630, 430], [712, 490], [694, 620], 16), ...quad([694, 620], [652, 632], [610, 580], 16), ...quad([610, 580], [600, 490], [630, 430], 16)], [170, 110, 40, 255], PIV, TILT);

  // Head + forehead tuft.
  circle(HX, HY, 208, FUR, );
  const tuft = [...quad([470, 310], [480, 260], [512, 300], 14), ...quad([512, 300], [530, 252], [552, 306], 14), ...quad([552, 306], [520, 330], [470, 310], 14)];
  polygon(tuft, FUR_LIGHT, PIV, TILT);
  // Light fur patch on top of the head.
  ellipse(HX, 360, 120, 70, FUR_LIGHT, TILT);

  // Muzzle.
  ellipse(HX, 585, 112, 78, CREAM, TILT);
  // Nose.
  const nose = [...quad([470, 528], [512, 505], [554, 528], 16), ...quad([554, 528], [548, 566], [512, 572], 16), ...quad([512, 572], [476, 566], [470, 528], 16)];
  polygon(nose, NOSE, PIV, TILT);
  ellipse(496, 524, 12, 7, [255, 255, 255, 200], TILT);
  // Philtrum + smile lines.
  polygon([[510, 572], [514, 572], [514, 596], [510, 596]], [120, 70, 45, 200], PIV, TILT);
  const smileL = quad([512, 596], [470, 622], [438, 600], 14);
  const smileR = quad([512, 596], [554, 622], [586, 600], 14);
  polygon([...smileL, ...smileR.slice().reverse()], [120, 70, 45, 0], PIV, TILT);
  // Open mouth + tongue (happy pant).
  ellipse(HX, 640, 62, 42, [122, 52, 48, 255], TILT);
  const tongue = [...quad([478, 632], [470, 690], [492, 716], 16), ...quad([492, 716], [512, 728], [532, 716], 16), ...quad([532, 716], [554, 690], [546, 632], 16)];
  polygon(tongue, TONGUE, PIV, TILT);
  polygon([[510, 660], [514, 660], [514, 712], [510, 712]], [210, 90, 105, 220], PIV, TILT);

  // Eyes: big, dark, glossy, with highlights.
  for (const ex of [428, 596]) {
    ellipse(ex, 448, 36, 44, DARK, TILT);
    ellipse(ex, 448, 36, 44, [255, 255, 255, 0], TILT);
    circle(ex - 12, 430, 12, [255, 255, 255, 235]);
    circle(ex + 10, 462, 5, [255, 255, 255, 200]);
    // Upper lash tuft.
    polygon([[ex - 20, 408], [ex - 12, 398], [ex - 4, 406]], DARK, PIV, TILT);
  }
  // Eyebrow dots (light fur) above the eyes.
  ellipse(428, 388, 22, 10, FUR_LIGHT, TILT);
  ellipse(596, 388, 22, 10, FUR_LIGHT, TILT);

  // Blush cheeks.
  ellipse(372, 556, 34, 20, BLUSH, TILT);
  ellipse(652, 556, 34, 20, BLUSH, TILT);

  // Daisy tucked behind the right ear.
  daisy(700, 372, 26);
  circle(700, 372, 9, [255, 205, 70, 255]);
}

// Points around a circle (for ring polygons).
function circlePts(cx: number, cy: number, r: number, n = 48): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

// A soap bubble: translucent disc + bright rim ring + highlight + rainbow fleck.
function bubble(cx: number, cy: number, r: number): void {
  circle(cx, cy, r, [255, 255, 255, 30]);
  const ring = [...circlePts(cx, cy, r), ...circlePts(cx, cy, r * 0.88).reverse()];
  polygon(ring, [255, 255, 255, 190]);
  ellipse(cx - r * 0.38, cy - r * 0.42, r * 0.22, r * 0.13, [255, 255, 255, 235], -0.6);
  ellipse(cx + r * 0.3, cy + r * 0.45, r * 0.16, r * 0.1, [255, 170, 210, 130], 0.5);
  ellipse(cx + r * 0.45, cy - r * 0.2, r * 0.12, r * 0.08, [170, 210, 255, 130], -0.4);
}

// ---------- foreground details ----------
function drawForeground(): void {
  // The puppy is playing with soap bubbles: one big bubble floats just
  // above its nose, mid-pop, plus two small ones drifting away.
  bubble(735, 268, 54);
  bubble(885, 235, 22);
  bubble(175, 430, 17);
  // Daisies on the grass, deterministic spots.
  const spots: Array<[number, number, number]> = [[150, 920, 22], [880, 905, 20], [240, 965, 18], [800, 960, 24], [95, 860, 16]];
  for (const [x, y, s] of spots) daisy(x, y, s);
  // Two butterflies.
  butterfly(205, 250, 26, [255, 170, 200, 255], [255, 210, 225, 255], 0.35);
  butterfly(845, 330, 22, [170, 205, 255, 255], [205, 225, 255, 255], -0.3);
}

function main(): void {
  drawBackground();
  drawPuppy();
  drawForeground();
  const png = encodePNG(W, H, downsample());
  const outDir = "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/entry.png`, png);
  console.log(`wrote /output/entry.png (${png.length} bytes)`);
}

main();
