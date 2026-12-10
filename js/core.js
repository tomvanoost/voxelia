'use strict';
/* ================= RNG / NOISE ================= */
function hash32(a, b, c, d) {
  let h = 0x9e3779b9 ^ (a | 0);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h ^= Math.imul(b | 0, 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= Math.imul(c | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h ^= Math.imul(d | 0, 0x2545f491);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function makeNoise(seed) {
  const rnd = mulberry(seed);
  const p = new Uint8Array(256); for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  const perm = new Uint8Array(512), pm12 = new Uint8Array(512);
  for (let i = 0; i < 512; i++) { perm[i] = p[i & 255]; pm12[i] = perm[i] % 12; }
  const g3 = [1,1,0,-1,1,0,1,-1,0,-1,-1,0,1,0,1,-1,0,1,1,0,-1,-1,0,-1,0,1,1,0,-1,1,0,1,-1,0,-1,-1];
  const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6, F3 = 1 / 3, G3 = 1 / 6;
  function n2(xin, yin) {
    let n0 = 0, n1 = 0, n2 = 0;
    const s = (xin + yin) * F2; const i = Math.floor(xin + s), j = Math.floor(yin + s);
    const t = (i + j) * G2; const x0 = xin - (i - t), y0 = yin - (j - t);
    let i1, j1; if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let t0 = 0.5 - x0 * x0 - y0 * y0; if (t0 > 0) { const gi = pm12[ii + perm[jj]] * 3; t0 *= t0; n0 = t0 * t0 * (g3[gi] * x0 + g3[gi + 1] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1; if (t1 > 0) { const gi = pm12[ii + i1 + perm[jj + j1]] * 3; t1 *= t1; n1 = t1 * t1 * (g3[gi] * x1 + g3[gi + 1] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2; if (t2 > 0) { const gi = pm12[ii + 1 + perm[jj + 1]] * 3; t2 *= t2; n2 = t2 * t2 * (g3[gi] * x2 + g3[gi + 1] * y2); }
    return 70 * (n0 + n1 + n2);
  }
  function n3(xin, yin, zin) {
    let n0, n1, n2, n3;
    const s = (xin + yin + zin) * F3; const i = Math.floor(xin + s), j = Math.floor(yin + s), k = Math.floor(zin + s);
    const t = (i + j + k) * G3; const x0 = xin - (i - t), y0 = yin - (j - t), z0 = zin - (k - t);
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
      else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else {
      if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
      else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
      else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    }
    const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3, y3 = y0 - 1 + 3 * G3, z3 = z0 - 1 + 3 * G3;
    const ii = i & 255, jj = j & 255, kk = k & 255;
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 < 0) n0 = 0; else { const gi = pm12[ii + perm[jj + perm[kk]]] * 3; t0 *= t0; n0 = t0 * t0 * (g3[gi] * x0 + g3[gi + 1] * y0 + g3[gi + 2] * z0); }
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t1 < 0) n1 = 0; else { const gi = pm12[ii + i1 + perm[jj + j1 + perm[kk + k1]]] * 3; t1 *= t1; n1 = t1 * t1 * (g3[gi] * x1 + g3[gi + 1] * y1 + g3[gi + 2] * z1); }
    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (t2 < 0) n2 = 0; else { const gi = pm12[ii + i2 + perm[jj + j2 + perm[kk + k2]]] * 3; t2 *= t2; n2 = t2 * t2 * (g3[gi] * x2 + g3[gi + 1] * y2 + g3[gi + 2] * z2); }
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t3 < 0) n3 = 0; else { const gi = pm12[ii + 1 + perm[jj + 1 + perm[kk + 1]]] * 3; t3 *= t3; n3 = t3 * t3 * (g3[gi] * x3 + g3[gi + 1] * y3 + g3[gi + 2] * z3); }
    return 32 * (n0 + n1 + n2 + n3);
  }
  function fbm2(x, y, oct) { let s = 0, a = 1, f = 1, m = 0; for (let i = 0; i < oct; i++) { s += n2(x * f, y * f) * a; m += a; a *= 0.5; f *= 2; } return s / m; }
  return { n2, n3, fbm2 };
}

/* ================= TEXTURE ATLAS ================= */
const ATLAS_TILES = 16, TILE = 16;
const atlasCanvas = document.createElement('canvas');
atlasCanvas.width = atlasCanvas.height = ATLAS_TILES * TILE;
const actx = atlasCanvas.getContext('2d');
const TEX = {};
let tileCount = 0;
const c255 = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;
const shade = (c, f) => [c255(c[0] * f), c255(c[1] * f), c255(c[2] * f)];
function T(name, fn) {
  const id = tileCount++;
  const img = actx.createImageData(16, 16); const d = img.data;
  const r = mulberry(hashStr(name) + 1234);
  const P = {
    r,
    set(x, y, c, a) { if (x < 0 || y < 0 || x > 15 || y > 15) return; const i = (y * 16 + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = a === undefined ? 255 : a; },
    get(x, y) { const i = (y * 16 + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; },
    noise(c, v) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, shade(c, 1 + (r() - 0.5) * v)); },
    mul(x, y, f) { const g = P.get(x, y); P.set(x, y, shade(g, f), g[3]); },
    pick(arr) { return arr[(r() * arr.length) | 0]; },
  };
  fn(P);
  actx.putImageData(img, (id % ATLAS_TILES) * TILE, ((id / ATLAS_TILES) | 0) * TILE);
  TEX[name] = id;
  return id;
}
function pixelArt(P, rows, pal) {
  for (let y = 0; y < 16; y++) { const row = rows[y] || ''; for (let x = 0; x < 16; x++) { const ch = row[x]; if (ch && ch !== '.' && pal[ch]) P.set(x, y, pal[ch]); } }
}
// ---- terrain tiles ----
const GRASS = [94, 157, 52], DIRT = [134, 96, 67];
function dirtFill(P) { P.noise(DIRT, 0.3); for (let i = 0; i < 26; i++) P.set((P.r() * 16) | 0, (P.r() * 16) | 0, P.r() < 0.5 ? [98, 70, 48] : [158, 118, 86]); }
T('grass_top', P => { P.noise(GRASS, 0.3); for (let i = 0; i < 40; i++) P.set((P.r() * 16) | 0, (P.r() * 16) | 0, shade(GRASS, 0.78 + P.r() * 0.1)); });
T('dirt', dirtFill);
T('grass_side', P => { dirtFill(P); for (let x = 0; x < 16; x++) { const h = 3 + (P.r() < 0.55 ? 1 : 0) + (P.r() < 0.25 ? 1 : 0); for (let y = 0; y < h; y++) P.set(x, y, shade(GRASS, 0.85 + P.r() * 0.3)); } });
T('snow_side', P => { dirtFill(P); for (let x = 0; x < 16; x++) { const h = 3 + (P.r() < 0.5 ? 1 : 0) + (P.r() < 0.3 ? 2 : 0); for (let y = 0; y < h; y++) P.set(x, y, shade([238, 244, 250], 0.95 + P.r() * 0.07)); } });
T('snow', P => { P.noise([238, 244, 250], 0.06); });
function stoneFill(P) { P.noise([126, 126, 126], 0.16); for (let i = 0; i < 9; i++) { let x = (P.r() * 16) | 0, y = (P.r() * 16) | 0; const l = 2 + (P.r() * 4) | 0; for (let k = 0; k < l; k++) { P.set(x, y, shade([104, 104, 104], 0.95 + P.r() * 0.1)); x += P.r() < 0.7 ? 1 : 0; y += P.r() < 0.4 ? 1 : 0; } } }
T('stone', stoneFill);
function cobbleFill(P, base, moss) {
  const pts = []; for (let i = 0; i < 10; i++) pts.push([P.r() * 16, P.r() * 16, 0.75 + P.r() * 0.45]);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let d1 = 99, d2 = 99, best = 0;
    for (let i = 0; i < pts.length; i++) for (let ox = -16; ox <= 16; ox += 16) for (let oy = -16; oy <= 16; oy += 16) {
      const dx = x - pts[i][0] - ox, dy = y - pts[i][1] - oy; const d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; best = i; } else if (d < d2) d2 = d;
    }
    if (d2 - d1 < 1.1) P.set(x, y, shade(base, 0.52));
    else P.set(x, y, shade(base, pts[best][2] * (0.92 + P.r() * 0.16) * (d2 - d1 > 3 ? 1.06 : 1)));
    if (moss && P.r() < 0.28) P.set(x, y, shade([72, 120, 48], 0.8 + P.r() * 0.4));
  }
}
T('cobble', P => cobbleFill(P, [128, 128, 128]));
T('mossy_cobble', P => cobbleFill(P, [122, 126, 118], true));
T('sand', P => { P.noise([220, 208, 160], 0.1); for (let i = 0; i < 20; i++) P.set((P.r() * 16) | 0, (P.r() * 16) | 0, [196, 182, 134]); });
T('gravel', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, shade(P.pick([[136, 126, 124], [112, 104, 102], [162, 152, 150], [96, 88, 84], [124, 116, 112]]), 0.95 + P.r() * 0.1)); });
function barkFill(P, c) { const col = []; for (let x = 0; x < 16; x++) col.push(0.82 + P.r() * 0.3); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { let f = col[x] * (0.92 + P.r() * 0.14); if ((x * 7 + ((y / 3) | 0) * 3) % 5 === 0 && P.r() < 0.6) f *= 0.72; P.set(x, y, shade(c, f)); } }
function ringFill(P, inner, bark) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); if (d > 6.6) P.set(x, y, shade(bark, 0.9 + P.r() * 0.2)); else P.set(x, y, shade(inner, ((d | 0) % 2 ? 0.86 : 1.02) * (0.95 + P.r() * 0.1))); } }
function planksFill(P, c) { for (let y = 0; y < 16; y++) { const b = (y / 4) | 0; const seam = (b * 7 + 3) % 16; for (let x = 0; x < 16; x++) { let f = 0.92 + P.r() * 0.14; if (y % 4 === 3) f = 0.68; else if (x === seam) f = 0.74; else if (y % 4 === 0) f *= 1.06; P.set(x, y, shade(c, f)); } } }
function leavesFill(P, c) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (P.r() < 0.2) P.set(x, y, [0, 0, 0], 0); else P.set(x, y, shade(c, 0.66 + P.r() * 0.55)); } }
T('oak_log', P => barkFill(P, [104, 82, 50]));
T('oak_log_top', P => ringFill(P, [178, 145, 88], [104, 82, 50]));
T('oak_planks', P => planksFill(P, [164, 132, 80]));
T('oak_leaves', P => leavesFill(P, [62, 128, 40]));
T('birch_log', P => { P.noise([216, 214, 204], 0.08); for (let i = 0; i < 12; i++) { const x = (P.r() * 14) | 0, y = (P.r() * 16) | 0, l = 1 + (P.r() * 3) | 0; for (let k = 0; k < l; k++) P.set(x + k, y, [44, 40, 36]); } });
T('birch_log_top', P => ringFill(P, [204, 186, 132], [216, 214, 204]));
T('birch_planks', P => planksFill(P, [196, 178, 122]));
T('birch_leaves', P => leavesFill(P, [108, 150, 66]));
T('spruce_log', P => barkFill(P, [74, 54, 32]));
T('spruce_log_top', P => ringFill(P, [120, 90, 54], [74, 54, 32]));
T('spruce_planks', P => planksFill(P, [116, 86, 52]));
T('spruce_leaves', P => leavesFill(P, [46, 92, 62]));
T('glass', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (x === 0 || y === 0 || x === 15 || y === 15) P.set(x, y, [214, 234, 244]); else P.set(x, y, [0, 0, 0], 0); } [[3, 4], [4, 3], [5, 2], [4, 5], [5, 4], [6, 3], [10, 12], [11, 11], [12, 10]].forEach(([x, y]) => P.set(x, y, [236, 248, 255])); });
T('water', P => { P.noise([46, 92, 214], 0.12); for (let i = 0; i < 14; i++) { const x = (P.r() * 12) | 0, y = (P.r() * 16) | 0; for (let k = 0; k < 4; k++) P.set(x + k, y, [80, 130, 232]); } });
T('bedrock', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, P.pick([[40, 40, 40], [86, 86, 86], [60, 60, 60], [126, 126, 126], [22, 22, 22]])); });
function oreFill(P, c) { stoneFill(P); for (let k = 0; k < 5; k++) { const cx = 2 + (P.r() * 12) | 0, cy = 2 + (P.r() * 12) | 0; const n = 3 + (P.r() * 3) | 0; for (let i = 0; i < n; i++) { const x = cx + ((P.r() * 3) | 0) - 1, y = cy + ((P.r() * 3) | 0) - 1; P.set(x, y, shade(c, 0.8 + P.r() * 0.4)); } P.set(cx, cy, shade(c, 1.3)); } }
T('coal_ore', P => oreFill(P, [34, 34, 34]));
T('iron_ore', P => oreFill(P, [216, 168, 132]));
T('gold_ore', P => oreFill(P, [250, 214, 60]));
T('diamond_ore', P => oreFill(P, [96, 226, 222]));
T('cactus_side', P => { P.noise([62, 132, 50], 0.14); for (let y = 0; y < 16; y++) { P.set(0, y, [40, 92, 34]); P.set(15, y, [40, 92, 34]); P.set(5, y, shade([52, 116, 42], 0.95)); P.set(10, y, shade([52, 116, 42], 0.95)); } for (let i = 0; i < 10; i++) P.set(((P.r() * 7) | 0) * 2 + 1, (P.r() * 16) | 0, [214, 228, 170]); });
T('cactus_top', P => { P.noise([76, 146, 60], 0.12); for (let i = 0; i < 16; i++) { P.set(i, 0, [40, 92, 34]); P.set(i, 15, [40, 92, 34]); P.set(0, i, [40, 92, 34]); P.set(15, i, [40, 92, 34]); } P.set(7, 7, [214, 228, 170]); P.set(8, 8, [214, 228, 170]); });
T('bricks', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const row = (y / 4) | 0; const off = row % 2 ? 4 : 0; if (y % 4 === 3 || (x + off) % 8 === 7) P.set(x, y, shade([176, 168, 156], 0.95 + P.r() * 0.1)); else P.set(x, y, shade([150, 72, 56], 0.86 + P.r() * 0.24)); } });
T('stone_bricks', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const row = (y / 8) | 0; const off = row % 2 ? 8 : 0; if (y % 8 === 7 || (x + off) % 16 === 15) P.set(x, y, [82, 82, 82]); else if (y % 8 === 0 || (x + off) % 16 === 0) P.set(x, y, shade([150, 150, 150], 0.95 + P.r() * 0.1)); else P.set(x, y, shade([124, 124, 124], 0.9 + P.r() * 0.18)); } });
T('table_top', P => { planksFill(P, [164, 132, 80]); for (let i = 0; i < 16; i++) { P.set(i, 0, [92, 66, 38]); P.set(i, 15, [92, 66, 38]); P.set(0, i, [92, 66, 38]); P.set(15, i, [92, 66, 38]); P.set(i, 8, [120, 90, 54]); P.set(8, i, [120, 90, 54]); } });
T('table_side', P => { planksFill(P, [150, 118, 70]); for (let i = 0; i < 16; i++) { P.set(i, 0, [92, 66, 38]); P.set(i, 1, [120, 90, 54]); } for (let y = 4; y < 11; y++) P.set(4, y, [110, 80, 46]); for (let x = 2; x < 7; x++) P.set(x, 4, [150, 150, 158]); P.set(2, 5, [150, 150, 158]); P.set(6, 5, [150, 150, 158]); for (let y = 5; y < 12; y++) P.set(11, y, [110, 80, 46]); for (let x = 9; x < 14; x++) P.set(x, 5, [178, 178, 186]); });
T('bookshelf', P => { planksFill(P, [164, 132, 80]); for (const y0 of [1, 9]) { let x = 1; while (x < 15) { const w = 1 + (P.r() < 0.4 ? 1 : 0); const c = P.pick([[150, 40, 40], [40, 70, 150], [60, 120, 50], [170, 140, 60], [110, 60, 120], [90, 60, 40]]); const h = 5 + ((P.r() * 2) | 0); for (let i = 0; i < w && x < 15; i++, x++) for (let y = y0 + 6 - h; y < y0 + 6; y++) P.set(x, y, shade(c, 0.85 + P.r() * 0.25)); } } });
T('sandstone', P => { P.noise([216, 200, 148], 0.08); for (let x = 0; x < 16; x++) { P.set(x, 0, [236, 222, 172]); P.set(x, 12, [190, 172, 120]); P.set(x, 13, [200, 184, 132]); } });
T('sandstone_top', P => P.noise([222, 208, 156], 0.07));
function woolFill(P, c) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, shade(c, ((x + y) % 2 ? 0.95 : 1.03) * (0.94 + P.r() * 0.1))); }
T('wool_white', P => woolFill(P, [234, 234, 234]));
T('wool_red', P => woolFill(P, [170, 44, 40]));
T('wool_blue', P => woolFill(P, [52, 64, 160]));
T('wool_yellow', P => woolFill(P, [236, 196, 46]));
T('wool_black', P => woolFill(P, [32, 30, 36]));
T('wool_green', P => woolFill(P, [86, 120, 40]));
T('wool_orange', P => woolFill(P, [232, 120, 30]));
T('wool_purple', P => woolFill(P, [120, 46, 168]));
T('tall_grass', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, [0, 0, 0], 0); for (let b = 0; b < 8; b++) { let x = 1 + P.r() * 14; const h = 6 + (P.r() * 9) | 0; const lean = (P.r() - 0.5) * 0.35; for (let k = 0; k < h; k++) { P.set(x | 0, 15 - k, shade(GRASS, 0.7 + P.r() * 0.5)); x += lean; } } });
function flower(P, petal, center) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, [0, 0, 0], 0); for (let y = 7; y < 16; y++) P.set(7, y, [60, 120, 40]); P.set(6, 11, [70, 140, 46]); P.set(5, 10, [70, 140, 46]); P.set(8, 12, [70, 140, 46]); P.set(9, 11, [70, 140, 46]); [[7, 3], [6, 4], [8, 4], [7, 5], [6, 5], [8, 5], [7, 6], [5, 5], [9, 5], [6, 6], [8, 6]].forEach(([x, y]) => P.set(x, y, shade(petal, 0.85 + P.r() * 0.3))); P.set(7, 5, center); }
T('flower_red', P => flower(P, [200, 30, 30], [60, 20, 20]));
T('flower_yellow', P => flower(P, [240, 210, 40], [200, 120, 20]));
T('flower_blue', P => flower(P, [70, 140, 230], [230, 230, 120]));
T('dead_bush', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, [0, 0, 0], 0); const twig = (x, y, dx, n) => { for (let k = 0; k < n; k++) { P.set(Math.round(x), y, [120, 84, 44]); x += dx; y--; } }; twig(7, 15, 0, 6); twig(7, 11, -0.7, 5); twig(7, 10, 0.8, 6); twig(7, 9, 0.1, 6); twig(4, 8, -0.4, 3); });
function metalFill(P, c) { P.noise(c, 0.06); for (let i = 0; i < 16; i++) { P.set(i, 0, shade(c, 1.25)); P.set(0, i, shade(c, 1.2)); P.set(i, 15, shade(c, 0.7)); P.set(15, i, shade(c, 0.72)); } for (let i = 2; i < 6; i++) P.set(i, 2, shade(c, 1.3)); }
T('iron_block', P => metalFill(P, [216, 216, 216]));
T('gold_block', P => metalFill(P, [246, 206, 62]));
T('diamond_block', P => metalFill(P, [104, 222, 214]));
T('obsidian', P => { P.noise([22, 16, 34], 0.3); for (let i = 0; i < 14; i++) P.set((P.r() * 16) | 0, (P.r() * 16) | 0, [72, 46, 110]); });
T('pumpkin_side', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, shade([214, 124, 26], (x % 4 === 0 ? 0.78 : 1) * (0.93 + P.r() * 0.12))); });
T('pumpkin_top', P => { P.noise([204, 118, 24], 0.12); for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) P.set(x, y, [96, 74, 34]); });
T('bed_top_head', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, shade([176, 36, 36], 0.92 + P.r() * 0.1)); for (let y = 1; y < 7; y++) for (let x = 2; x < 14; x++) P.set(x, y, shade([236, 236, 236], 0.95 + P.r() * 0.07)); for (let i = 0; i < 16; i++) { P.set(0, i, [140, 26, 26]); P.set(15, i, [140, 26, 26]); } });
T('bed_top_foot', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, shade([176, 36, 36], 0.92 + P.r() * 0.1)); for (let i = 0; i < 16; i++) { P.set(0, i, [140, 26, 26]); P.set(15, i, [140, 26, 26]); P.set(i, 15, [140, 26, 26]); P.set(i, 2, [196, 52, 52]); } });
T('bed_side', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, [0, 0, 0], 0); for (let x = 0; x < 16; x++) { for (let y = 7; y < 10; y++) P.set(x, y, shade([170, 34, 34], 0.92 + P.r() * 0.1)); P.set(x, 10, [232, 232, 232]); P.set(x, 11, [150, 116, 70]); P.set(x, 12, [120, 92, 54]); } for (let y = 13; y < 16; y++) for (const x of [0, 1, 2, 13, 14, 15]) P.set(x, y, [110, 82, 48]); });
T('torch', P => { clearTile(P); for (let y = 9; y < 16; y++) { P.set(7, y, [128, 94, 54]); P.set(8, y, [96, 70, 40]); } P.set(7, 6, [255, 246, 190]); P.set(8, 6, [255, 236, 150]); P.set(7, 7, [255, 214, 90]); P.set(8, 7, [255, 190, 60]); P.set(7, 8, [236, 140, 40]); P.set(8, 8, [210, 110, 30]); });
T('lamp', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const e = x < 2 || y < 2 || x > 13 || y > 13; const g = (x === 7 || x === 8 || y === 7 || y === 8) && !e; P.set(x, y, e ? shade([184, 102, 66], 0.85 + P.r() * 0.25) : g ? [150, 84, 52] : shade([255, 226, 140], 0.92 + P.r() * 0.12)); } });
T('tuff_bricks', P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const row = (y / 4) | 0, off = row % 2 ? 4 : 0; if (y % 4 === 3 || (x + off) % 8 === 7) P.set(x, y, shade([70, 74, 68], 0.95 + P.r() * 0.1)); else P.set(x, y, shade([104, 110, 100], 0.86 + P.r() * 0.22)); } });
T('copper_block', P => { P.noise([196, 108, 70], 0.14); for (let i = 0; i < 16; i++) { P.set(i, 0, [226, 140, 96]); P.set(0, i, [222, 136, 92]); P.set(i, 15, [150, 76, 46]); P.set(15, i, [150, 76, 46]); P.set(i, 8, [170, 90, 56]); P.set(8, i, [170, 90, 56]); } });
T('copper_grate', P => { clearTile(P); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (x % 5 === 0 || y % 5 === 0 || x === 15 || y === 15) P.set(x, y, shade([190, 104, 66], 0.85 + P.r() * 0.25)); });
function cage(P, glow) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const frame = x === 0 || y === 0 || x === 15 || y === 15, bar = x % 3 === 0 || y === 5 || y === 10; let c; if (frame) c = [70, 70, 80]; else if (bar) c = shade([118, 118, 130], 0.9 + P.r() * 0.2); else if (glow && y > 3 && y < 13 && P.r() < 0.7) c = P.r() < 0.5 ? [240, 130, 40] : [255, 196, 80]; else c = [26, 24, 30]; P.set(x, y, c); } }
T('spawner_on', P => cage(P, true));
T('furnace_front', P => { cobbleFill(P, [118, 118, 118]); for (let y = 6; y < 13; y++) for (let x = 3; x < 13; x++) P.set(x, y, y === 6 || x === 3 || x === 12 ? [40, 40, 40] : [18, 16, 16]); for (let x = 4; x < 12; x++) P.set(x, 11, [70, 50, 40]); for (let x = 2; x < 14; x++) { P.set(x, 3, [80, 80, 80]); P.set(x, 14, [80, 80, 80]); } });
T('furnace_side', P => { cobbleFill(P, [118, 118, 118]); for (let x = 0; x < 16; x++) { P.set(x, 0, [80, 80, 80]); P.set(x, 15, [80, 80, 80]); } });
T('furnace_top', P => { stoneFill(P); for (let i = 0; i < 16; i++) { P.set(i, 0, [86, 86, 86]); P.set(0, i, [86, 86, 86]); P.set(i, 15, [86, 86, 86]); P.set(15, i, [86, 86, 86]); } });
function crateTile(P, band, top) { planksFill(P, [150, 104, 56]); for (let x = 0; x < 16; x++) for (const y of [0, 15]) P.set(x, y, [70, 48, 26]); for (let y = 0; y < 16; y++) for (const x of [0, 15]) P.set(x, y, [70, 48, 26]); if (!top) { for (let x = 1; x < 15; x++) { P.set(x, 5, shade(band, 0.8)); P.set(x, 6, band); P.set(x, 7, shade(band, 1.2)); } for (let y = 5; y < 10; y++) for (let x = 7; x < 9; x++) P.set(x, y, [230, 210, 120]); P.set(7, 9, [60, 50, 30]); } else { for (let i = 1; i < 15; i++) { P.set(i, i, shade(band, 1.1)); P.set(15 - i, i, shade(band, 1.1)); } } }
const CRATE_COL = { common: [170, 170, 170], rare: [70, 130, 230], epic: [170, 70, 220], legendary: [240, 180, 40] };
for (const k in CRATE_COL) { T('crate_' + k, P => crateTile(P, CRATE_COL[k], false)); T('crate_top_' + k, P => crateTile(P, CRATE_COL[k], true)); }
T('spawner_off', P => cage(P, false));
// cracks (10 stages, cumulative)
(function () {
  const r = mulberry(99); const pts = [];
  for (let l = 0; l < 10; l++) { let x = 3 + r() * 10, y = 3 + r() * 10; for (let k = 0; k < 9; k++) { pts.push([x | 0, y | 0]); x += (r() - 0.5) * 3; y += (r() - 0.5) * 3; x = clamp(x, 0, 15); y = clamp(y, 0, 15); } }
  for (let s = 0; s < 10; s++) T('crack' + s, P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, [0, 0, 0], 0); const n = Math.floor(pts.length * (s + 1) / 10); for (let i = 0; i < n; i++) P.set(pts[i][0], pts[i][1], [20, 20, 20], 210); });
})();
// ---- item tiles ----
const PAL_WOOD = { h: [137, 103, 58], H: [84, 62, 34] };
function toolPal(m) { return Object.assign({ m: m, M: shade(m, 0.62), l: shade(m, 1.3) }, PAL_WOOD); }
const ART = {
  pick: ['................', '...MMMMMMMm.....', '..MmlllllllmM...', '...MMMMMMllmM...', '.........hlmM...', '........hH.mM...', '.......hH...mM..', '......hH....mM..', '.....hH......M..', '....hH..........', '...hH...........', '..hH............', '.hH.............', 'hH..............', '................', '................'],
  axe: ['................', '.......mmM......', '......mllmM.....', '......mlllmM....', '......mllhmM....', '.......mhHmM....', '......hH.MM.....', '.....hH.........', '....hH..........', '...hH...........', '..hH............', '.hH.............', 'hH..............', '................', '................', '................'],
  shovel: ['................', '..........mmM...', '.........mllmM..', '.........mllmM..', '..........mmM...', '.........hH.....', '........hH......', '.......hH.......', '......hH........', '.....hH.........', '....hH..........', '...hH...........', '..hH............', '.hH.............', '................', '................'],
  sword: ['...............M', '..............ml', '.............mlM', '............mlM.', '...........mlM..', '..........mlM...', '.........mlM....', '....M...mlM.....', '....MM.mlM......', '.....MmlM.......', '......MM........', '.....hHMM.......', '....hH..MM......', '...hH...........', '.MhH............', '.MM.............'],
  stick: ['................', '................', '.............hH.', '............hH..', '...........hH...', '..........hH....', '.........hH.....', '........hH......', '.......hH.......', '......hH........', '.....hH.........', '....hH..........', '...hH...........', '..hH............', '................', '................'],
  apple: ['................', '.......b........', '.......bgg......', '......b.gg......', '...rrrrbrrr.....', '..rrwrrrrrrr....', '.rrwrrrrrrrrR...', '.rwrrrrrrrrrR...', '.rrrrrrrrrrrR...', '.rrrrrrrrrrRR...', '.rrrrrrrrrrRR...', '..rrrrrrrrRR....', '..RrrrrrrRRR....', '...RRRrRRRR.....', '....RR..RR......', '................'],
  chop: ['................', '................', '.......wwww.....', '.....wwppppw....', '....wpppppppw...', '...wpppPpppppw..', '..wppppppppppw..', '..wpppppPppppw..', '..wppPpppppppw..', '...wpppppppPw...', '....wppppppw....', '.....wwpppw.....', '.......www......', '................', '................', '................'],
  lump: ['................', '................', '......kkk.......', '....kkKkkkk.....', '...kKkkkkkkk....', '...kkkkkKkkk....', '..kkkkkkkkkkk...', '..kKkkkkkkkkk...', '..kkkkkKkkkk....', '...kkkkkkkkk....', '....kkkkkkk.....', '......kkk.......', '................', '................', '................', '................'],
  ingot: ['................', '................', '................', '................', '................', '.....lllllll....', '....lmmmmmmmM...', '...lmmmmmmmmmM..', '..lmmmmmmmmmmmM.', '..MMMMMMMMMMMMM.', '................', '................', '................', '................', '................', '................'],
  gem: ['................', '................', '................', '.....MMMMMM.....', '....MllmmllM....', '...MlllmmmllM...', '..MlmmmmmmmmlM..', '..MMmmmmmmmmMM..', '...MMmmmmmmMM...', '....MMmmmmMM....', '.....MMmmMM.....', '......MMMM......', '.......MM.......', '................', '................', '................'],
  bed: ['................', '................', '................', '................', '................', '.wwww...........', '.wwwwrrrrrrrrrr.', '.WWWWRRRRRRRRRR.', 'bbbbbbbbbbbbbbbb', 'BBBBBBBBBBBBBBBB', 'bb............bb', 'BB............BB', '................', '................', '................', '................'],
  bucket: ['................', '................', '................', '...MMMMMMMMMM...', '...MlwwwwwwmM...', '...MmwwwwwwmM...', '....MmmmmmmM....', '....MlmmmmmM....', '....MlmmmmmM....', '.....MmmmmM.....', '.....MMMMMM.....', '................', '................', '................', '................', '................'],
  steak: ['................', '................', '....wwwww.......', '...wppppPww.....', '..wpppPpppPw....', '..wppppppppPw...', '..wpPpppppppw...', '...wppppPppw....', '....wppppppw....', '.....wwpppw.....', '.......www......', '................', '................', '................', '................', '................'],
  string: ['................', '................', '.............ww.', '............w...', '...........w....', '..........ww....', '.........w......', '........w.......', '.......ww.......', '......w.........', '.....w..........', '....ww..........', '...w............', '..w.............', '................', '................'],
  bone: ['................', '............bb..', '...........bwwb.', '...........bwwb.', '..........bwbb..', '.........bwb....', '........bwb.....', '.......bwb......', '......bwb.......', '.....bwb........', '....bwb.........', '..bbwb..........', '.bwwb...........', '.bwwb...........', '..bb............', '................'],
  rod: ['................', '..........c.....', '.........cwc....', '..........w.....', '.........cwc....', '.........w......', '........cwwc....', '........w.......', '.......cwc......', '.......w........', '......cwwc......', '......w.........', '.....cwc........', '.....w..........', '....c...........', '................'],
  core: ['................', '................', '................', '....MMMMMMMM....', '...MllllllllM...', '...MlmmmmmmlM...', '...MlmkkkkmlM...', '...MlmkKKkmlM...', '...MlmkKKkmlM...', '...MlmkkkkmlM...', '...MlmmmmmmlM...', '...MllllllllM...', '....MMMMMMMM....', '................', '................', '................'],
  mace: ['................', '..........sMs...', '........sMmlMs..', '........MmlllM..', '.......sMmmlMs..', '........MMmM....', '.......hH.s.....', '......hH........', '.....hH.........', '....hH..........', '...hH...........', '..hH............', '.hH.............', 'hH..............', '................', '................'],
  helmet: ['................', '................', '................', '....MMMMMMMM....', '...MllllllllM...', '...MlmmmmmmlM...', '...MlmmmmmmlM...', '...MlM....MlM...', '...MlM....MlM...', '...MM......MM...', '................', '................', '................', '................', '................', '................'],
  chest: ['................', '..MMM......MMM..', '..MlmM....MmlM..', '..MlmmMMMMmmlM..', '..MMlmmmmmmlMM..', '....MlmmmmlM....', '....MlmmmmlM....', '....MlmmmmlM....', '....MlmmmmlM....', '....MlmmmmlM....', '....MMMMMMMM....', '................', '................', '................', '................', '................'],
  legs: ['................', '................', '....MMMMMMMM....', '....MllllllM....', '....MlmmmmlM....', '....MlmMMmlM....', '....MlM..MlM....', '....MlM..MlM....', '....MlM..MlM....', '....MlM..MlM....', '....MMM..MMM....', '................', '................', '................', '................', '................'],
  boots: ['................', '................', '................', '................', '................', '................', '...MM......MM...', '...MlM....MlM...', '...MlM....MlM...', '...MlmM..MlmM...', '..MlmmM..MlmmM..', '..MMMMM..MMMMM..', '................', '................', '................', '................'],
  bread: ['................', '................', '................', '................', '.....bbbbbb.....', '...bbllblllbb...', '..bllbllbllblb..', '.bllbllbllbllbb.', '.bbbbbbbbbbbbbB.', '..BBBBBBBBBBBB..', '................', '................', '................', '................', '................', '................'],
};
function clearTile(P) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, [0, 0, 0], 0); }
function artTile(name, art, pal) { T(name, P => { clearTile(P); pixelArt(P, ART[art], pal); }); }
const MATS = { wood: [150, 116, 68], stone: [130, 130, 130], iron: [222, 222, 222], gold: [246, 210, 60], diamond: [90, 224, 214], netherite: [92, 80, 92] };
for (const m in MATS) for (const t of ['pick', 'axe', 'shovel', 'sword']) artTile(m + '_' + t, t, toolPal(MATS[m]));
artTile('stick', 'stick', PAL_WOOD);
artTile('apple', 'apple', { r: [214, 30, 36], R: [140, 16, 22], w: [255, 170, 170], g: [70, 150, 40], b: [90, 60, 30] });
artTile('raw_chop', 'chop', { w: [244, 220, 214], p: [236, 128, 136], P: [196, 84, 96] });
artTile('cooked_chop', 'chop', { w: [228, 196, 150], p: [170, 104, 54], P: [124, 70, 34] });
artTile('rotten', 'chop', { w: [120, 130, 70], p: [110, 90, 50], P: [70, 90, 40] });
artTile('coal', 'lump', { k: [32, 32, 36], K: [90, 90, 96] });
artTile('iron_ingot', 'ingot', { l: [250, 250, 250], m: [206, 206, 206], M: [130, 130, 130] });
artTile('gold_ingot', 'ingot', { l: [255, 250, 160], m: [246, 206, 60], M: [180, 130, 20] });
artTile('diamond', 'gem', { l: [210, 255, 252], m: [90, 224, 214], M: [30, 140, 140] });
artTile('bed_item', 'bed', { w: [240, 240, 240], W: [200, 200, 200], r: [190, 40, 40], R: [140, 26, 26], b: [140, 104, 60], B: [96, 70, 40] });
artTile('raw_beef', 'steak', { w: [240, 226, 220], p: [196, 50, 52], P: [140, 30, 34] });
artTile('steak', 'steak', { w: [204, 170, 120], p: [128, 74, 40], P: [86, 48, 24] });
artTile('raw_mutton', 'chop', { w: [244, 236, 230], p: [212, 86, 84], P: [170, 54, 58] });
artTile('cooked_mutton', 'chop', { w: [222, 196, 156], p: [150, 92, 50], P: [104, 62, 30] });
artTile('bucket', 'bucket', { M: [70, 70, 74], m: [178, 178, 184], l: [230, 230, 236], w: [40, 40, 46] });
artTile('water_bucket', 'bucket', { M: [70, 70, 74], m: [178, 178, 184], l: [230, 230, 236], w: [52, 98, 220] });
artTile('string', 'string', { w: [236, 236, 236] });
artTile('bone', 'bone', { w: [236, 232, 214], b: [150, 146, 130] });
artTile('breeze_rod', 'rod', { c: [168, 150, 214], w: [238, 240, 255] });
artTile('heavy_core', 'core', { M: [40, 40, 46], m: [86, 86, 96], l: [130, 130, 142], k: [60, 60, 70], K: [170, 170, 186] });
artTile('emerald', 'gem', { l: [190, 255, 200], m: [40, 200, 90], M: [10, 110, 50] });
artTile('mace', 'mace', { M: [56, 56, 64], m: [110, 110, 122], l: [170, 170, 184], s: [210, 210, 222], h: [168, 150, 214], H: [110, 96, 160] });
for (const a of ['helmet', 'chest', 'legs', 'boots']) artTile('iron_' + a, a, { M: [110, 110, 116], m: [200, 200, 206], l: [244, 244, 250] });
for (const a of ['helmet', 'chest', 'legs', 'boots']) artTile('netherite_' + a, a, { M: [34, 28, 34], m: [84, 72, 84], l: [140, 124, 136] });
artTile('bread', 'bread', { b: [160, 110, 50], l: [214, 170, 90], B: [110, 74, 30] });

/* ================= BLOCK & ITEM REGISTRY ================= */
const BLOCKS = [];
const B = {};
function defBlock(id, name, label, o) {
  const d = Object.assign({ id, name, label, solid: true, opaque: true, cutout: false, liquid: false, shape: 'cube', hardness: 1, tool: null, tier: 0, drop: id, tex: name, height: 1, creative: true }, o);
  BLOCKS[id] = d; B[name] = id; return d;
}
defBlock(0, 'air', 'Air', { solid: false, opaque: false, shape: 'none', creative: false });
defBlock(1, 'grass', 'Grass Block', { tex: { top: 'grass_top', bottom: 'dirt', side: 'grass_side' }, hardness: 0.6, tool: 'shovel', drop: 2 });
defBlock(2, 'dirt', 'Dirt', { hardness: 0.5, tool: 'shovel' });
defBlock(3, 'stone', 'Stone', { hardness: 1.5, tool: 'pick', tier: 1, drop: 4 });
defBlock(4, 'cobble', 'Cobblestone', { hardness: 2, tool: 'pick', tier: 1 });
defBlock(5, 'sand', 'Sand', { hardness: 0.5, tool: 'shovel' });
defBlock(6, 'gravel', 'Gravel', { hardness: 0.6, tool: 'shovel' });
defBlock(7, 'oak_log', 'Oak Log', { tex: { top: 'oak_log_top', bottom: 'oak_log_top', side: 'oak_log' }, hardness: 2, tool: 'axe' });
defBlock(8, 'oak_planks', 'Oak Planks', { hardness: 2, tool: 'axe' });
defBlock(9, 'oak_leaves', 'Oak Leaves', { opaque: false, cutout: true, hardness: 0.2, drop: 0 });
defBlock(10, 'glass', 'Glass', { opaque: false, cutout: true, hardness: 0.3, drop: 0 });
defBlock(11, 'water', 'Water', { solid: false, opaque: false, liquid: true, hardness: -1, creative: false });
defBlock(12, 'bedrock', 'Bedrock', { hardness: -1 });
defBlock(13, 'coal_ore', 'Coal Ore', { hardness: 3, tool: 'pick', tier: 1, drop: 101 });
defBlock(14, 'iron_ore', 'Iron Ore', { hardness: 3, tool: 'pick', tier: 2, drop: 102 });
defBlock(15, 'gold_ore', 'Gold Ore', { hardness: 3, tool: 'pick', tier: 3, drop: 103 });
defBlock(16, 'diamond_ore', 'Diamond Ore', { hardness: 3, tool: 'pick', tier: 3, drop: 104 });
defBlock(17, 'snowy_grass', 'Snowy Grass', { tex: { top: 'snow', bottom: 'dirt', side: 'snow_side' }, hardness: 0.6, tool: 'shovel', drop: 2 });
defBlock(18, 'snow', 'Snow Block', { hardness: 0.3, tool: 'shovel' });
defBlock(19, 'birch_log', 'Birch Log', { tex: { top: 'birch_log_top', bottom: 'birch_log_top', side: 'birch_log' }, hardness: 2, tool: 'axe' });
defBlock(20, 'birch_leaves', 'Birch Leaves', { opaque: false, cutout: true, hardness: 0.2, drop: 0 });
defBlock(21, 'spruce_log', 'Spruce Log', { tex: { top: 'spruce_log_top', bottom: 'spruce_log_top', side: 'spruce_log' }, hardness: 2, tool: 'axe' });
defBlock(22, 'spruce_leaves', 'Spruce Leaves', { opaque: false, cutout: true, hardness: 0.2, drop: 0 });
defBlock(23, 'cactus', 'Cactus', { tex: { top: 'cactus_top', bottom: 'cactus_top', side: 'cactus_side' }, hardness: 0.4 });
defBlock(24, 'bricks', 'Bricks', { hardness: 2, tool: 'pick', tier: 1 });
defBlock(25, 'crafting_table', 'Crafting Table', { tex: { top: 'table_top', bottom: 'oak_planks', side: 'table_side' }, hardness: 2.5, tool: 'axe' });
defBlock(26, 'wool_white', 'White Wool', { hardness: 0.8 });
defBlock(27, 'wool_red', 'Red Wool', { hardness: 0.8 });
defBlock(28, 'wool_blue', 'Blue Wool', { hardness: 0.8 });
defBlock(29, 'wool_yellow', 'Yellow Wool', { hardness: 0.8 });
defBlock(30, 'wool_black', 'Black Wool', { hardness: 0.8 });
defBlock(31, 'wool_green', 'Green Wool', { hardness: 0.8 });
defBlock(32, 'tall_grass', 'Tall Grass', { solid: false, opaque: false, cutout: true, shape: 'cross', hardness: 0, drop: 0 });
defBlock(33, 'flower_red', 'Red Flower', { solid: false, opaque: false, cutout: true, shape: 'cross', hardness: 0 });
defBlock(34, 'flower_yellow', 'Yellow Flower', { solid: false, opaque: false, cutout: true, shape: 'cross', hardness: 0 });
defBlock(35, 'sandstone', 'Sandstone', { tex: { top: 'sandstone_top', bottom: 'sandstone_top', side: 'sandstone' }, hardness: 0.8, tool: 'pick', tier: 1 });
defBlock(36, 'mossy_cobble', 'Mossy Cobblestone', { hardness: 2, tool: 'pick', tier: 1 });
defBlock(37, 'stone_bricks', 'Stone Bricks', { hardness: 1.5, tool: 'pick', tier: 1 });
defBlock(38, 'birch_planks', 'Birch Planks', { hardness: 2, tool: 'axe' });
defBlock(39, 'spruce_planks', 'Spruce Planks', { hardness: 2, tool: 'axe' });
defBlock(40, 'bookshelf', 'Bookshelf', { tex: { top: 'oak_planks', bottom: 'oak_planks', side: 'bookshelf' }, hardness: 1.5, tool: 'axe' });
defBlock(41, 'dead_bush', 'Dead Bush', { solid: false, opaque: false, cutout: true, shape: 'cross', hardness: 0, drop: 100 });
defBlock(42, 'iron_block', 'Block of Iron', { hardness: 5, tool: 'pick', tier: 2 });
defBlock(43, 'gold_block', 'Block of Gold', { hardness: 3, tool: 'pick', tier: 3 });
defBlock(44, 'diamond_block', 'Block of Diamond', { hardness: 5, tool: 'pick', tier: 3 });
defBlock(45, 'obsidian', 'Obsidian', { hardness: 25, tool: 'pick', tier: 4 });
defBlock(46, 'wool_orange', 'Orange Wool', { hardness: 0.8 });
defBlock(47, 'wool_purple', 'Purple Wool', { hardness: 0.8 });
defBlock(56, 'flower_blue', 'Blue Flower', { solid: false, opaque: false, cutout: true, shape: 'cross', hardness: 0 });
defBlock(57, 'pumpkin', 'Pumpkin', { tex: { top: 'pumpkin_top', bottom: 'pumpkin_top', side: 'pumpkin_side' }, hardness: 1, tool: 'axe' });
// beds: 48 + dir*2 + (head?1:0); dir 0:+z 1:-x 2:-z 3:+x  (direction from foot to head)
const BED0 = 48;
const BED_DIRS = [[0, 1], [-1, 0], [0, -1], [1, 0]];
for (let d = 0; d < 4; d++) for (let h = 0; h < 2; h++) defBlock(BED0 + d * 2 + h, 'bed' + d + h, 'Bed', { opaque: false, shape: 'bed', height: 0.5625, hardness: 0.2, drop: 130, creative: false, tex: 'bed_side' });
const isBed = id => id >= BED0 && id < BED0 + 8;

defBlock(58, 'torch', 'Torch', { solid: false, opaque: false, cutout: true, shape: 'torch', height: 0.625, hardness: 0, tex: 'torch' });
// wall torches: attached to the wall in direction +x, -x, +z, -z
for (let i = 0; i < 4; i++) defBlock(68 + i, 'wall_torch' + i, 'Torch', { solid: false, opaque: false, cutout: true, shape: 'torch', height: 0.8, hardness: 0, tex: 'torch', drop: 58, creative: false });
const WALL_TORCH_DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
defBlock(72, 'lamp', 'Copper Lamp', { hardness: 0.6, tool: 'pick', tex: 'lamp' });
defBlock(73, 'tuff_bricks', 'Tuff Bricks', { hardness: 1.5, tool: 'pick', tier: 1 });
defBlock(74, 'copper_block', 'Copper Block', { hardness: 3, tool: 'pick', tier: 1 });
defBlock(75, 'copper_grate', 'Copper Grate', { opaque: false, cutout: true, hardness: 3, tool: 'pick', tier: 1 });
defBlock(76, 'trial_spawner', 'Trial Spawner', { hardness: -1, tex: 'spawner_on', drop: 0 });
defBlock(77, 'trial_spawner_off', 'Trial Spawner (resting)', { hardness: -1, tex: 'spawner_off', drop: 0, creative: false });
const isTorch = id => id === 58 || (id >= 68 && id <= 71);
// furnace: 78..81 = front facing +z, -x, -z, +x
const FURNACE_FRONT = [4, 1, 5, 0];
for (let i = 0; i < 4; i++) defBlock(78 + i, 'furnace' + i, 'Furnace', { tex: { top: 'furnace_top', bottom: 'furnace_top', side: 'furnace_side' }, hardness: 3.5, tool: 'pick', tier: 1, drop: 78, creative: i === 0 });
const isFurnace = id => id >= 78 && id <= 81;
// crate chests at the SMP Pack spawn (cannot be broken)
const CRATES = ['common', 'rare', 'epic', 'legendary'];
CRATES.forEach((k, i) => defBlock(82 + i, 'crate_' + k, k[0].toUpperCase() + k.slice(1) + ' Crate', { tex: { top: 'crate_top_' + k, bottom: 'oak_planks', side: 'crate_' + k }, hardness: -1, drop: 0, creative: false }));
// flowing water: 60..66 = level 1..7 (each step smaller), 67 = falling water
for (let L = 1; L <= 7; L++) defBlock(59 + L, 'water' + L, 'Flowing Water', { solid: false, opaque: false, liquid: true, hardness: -1, creative: false, tex: 'water', drop: 0 });
defBlock(67, 'water_fall', 'Falling Water', { solid: false, opaque: false, liquid: true, hardness: -1, creative: false, tex: 'water', drop: 0 });
const liqLevel = id => (id === 11 || id === 67) ? 0 : id - 59;
const liqH = id => (id === 11 || id === 67) ? 0.875 : (8 - liqLevel(id)) / 8 * 0.875;
// resolve face tiles (furnace fronts patched after) [+x,-x,+y,-y,+z,-z]
for (const d of BLOCKS) {
  if (!d) continue;
  const t = d.tex;
  if (typeof t === 'string') { const i = TEX[t] !== undefined ? TEX[t] : 0; d.faces = [i, i, i, i, i, i]; }
  else { const s = TEX[t.side], tp = TEX[t.top], bt = TEX[t.bottom]; d.faces = [s, s, tp, bt, s, s]; }
}
for (let i = 0; i < 4; i++) BLOCKS[78 + i].faces[FURNACE_FRONT[i]] = TEX.furnace_front;
const OPQ = new Uint8Array(256), SOLID = new Uint8Array(256), CUT = new Uint8Array(256), LIQ = new Uint8Array(256);
for (const d of BLOCKS) if (d) { OPQ[d.id] = d.opaque && d.shape === 'cube' ? 1 : 0; SOLID[d.id] = d.solid ? 1 : 0; CUT[d.id] = d.cutout ? 1 : 0; LIQ[d.id] = d.liquid ? 1 : 0; }
const REPLACEABLE = id => id === 0 || LIQ[id] === 1 || id === 32 || id === 41;
const FLOWABLE = id => id === 0 || (BLOCKS[id] && (BLOCKS[id].shape === 'cross' || BLOCKS[id].shape === 'torch'));
const EMIT = new Uint8Array(256); EMIT[58] = 14; for (let i = 68; i < 72; i++) EMIT[i] = 14; EMIT[72] = 15; EMIT[76] = 9; EMIT[77] = 4;

const ITEMS = {};
function defItem(id, name, label, tile, o) { ITEMS[id] = Object.assign({ id, name, label, tile: TEX[tile], stack: 64 }, o || {}); }
defItem(100, 'stick', 'Stick', 'stick');
defItem(101, 'coal', 'Coal', 'coal');
defItem(102, 'iron_ingot', 'Iron Ingot', 'iron_ingot');
defItem(103, 'gold_ingot', 'Gold Ingot', 'gold_ingot');
defItem(104, 'diamond', 'Diamond', 'diamond');
defItem(105, 'apple', 'Apple', 'apple', { food: 4 });
defItem(106, 'raw_chop', 'Raw Porkchop', 'raw_chop', { food: 3 });
defItem(107, 'cooked_chop', 'Cooked Porkchop', 'cooked_chop', { food: 8 });
defItem(108, 'rotten', 'Rotten Flesh', 'rotten', { food: 2 });
defItem(109, 'bread', 'Bread', 'bread', { food: 5 });
defItem(131, 'raw_beef', 'Raw Beef', 'raw_beef', { food: 3 });
defItem(132, 'steak', 'Steak', 'steak', { food: 8 });
defItem(133, 'raw_mutton', 'Raw Mutton', 'raw_mutton', { food: 2 });
defItem(134, 'cooked_mutton', 'Cooked Mutton', 'cooked_mutton', { food: 6 });
defItem(135, 'bucket', 'Bucket', 'bucket', { stack: 16 });
defItem(136, 'water_bucket', 'Water Bucket', 'water_bucket', { stack: 1 });
defItem(137, 'string', 'String', 'string');
defItem(138, 'bone', 'Bone', 'bone');
defItem(139, 'breeze_rod', 'Breeze Rod', 'breeze_rod');
defItem(140, 'heavy_core', 'Heavy Core', 'heavy_core', { stack: 1 });
defItem(141, 'emerald', 'Emerald', 'emerald');
defItem(142, 'mace', 'Mace', 'mace', { stack: 1, tool: 'mace', tier: 0, speed: 1, damage: 6, cd: 1.4 });
defItem(143, 'iron_helmet', 'Iron Helmet', 'iron_helmet', { stack: 1, armor: 0, pts: 2 });
defItem(144, 'iron_chest', 'Iron Chestplate', 'iron_chest', { stack: 1, armor: 1, pts: 6 });
defItem(145, 'iron_legs', 'Iron Leggings', 'iron_legs', { stack: 1, armor: 2, pts: 5 });
defItem(146, 'iron_boots', 'Iron Boots', 'iron_boots', { stack: 1, armor: 3, pts: 2 });
['pick', 'axe', 'shovel', 'sword'].forEach((t, i) => { const [tier, speed, dmg] = [5, 9, 8]; defItem(147 + i, 'netherite_' + t, 'Netherite ' + { pick: 'Pickaxe', axe: 'Axe', shovel: 'Shovel', sword: 'Sword' }[t], 'netherite_' + t, { stack: 1, tool: t, tier, speed, cd: { pick: 0.85, axe: 1.0, shovel: 0.9, sword: 0.6 }[t], damage: t === 'sword' ? dmg : t === 'axe' ? dmg - 1 : Math.max(2, dmg - 3) }); });
[['helmet', 'Helmet', 3], ['chest', 'Chestplate', 8], ['legs', 'Leggings', 6], ['boots', 'Boots', 3]].forEach(([a, l, pts], i) => defItem(151 + i, 'netherite_' + a, 'Netherite ' + l, 'netherite_' + a, { stack: 1, armor: i, pts }));
const TOOL_TIERS = { wood: [1, 2, 4], stone: [2, 4, 5], iron: [3, 6, 6], gold: [1, 10, 4], diamond: [4, 8, 7], netherite: [5, 9, 8] }; // tier, speed, damage
let tid = 110;
for (const m of ['wood', 'stone', 'iron', 'gold', 'diamond']) for (const t of ['pick', 'axe', 'shovel', 'sword']) {
  const [tier, speed, dmg] = TOOL_TIERS[m];
  const lbl = { wood: 'Wooden', stone: 'Stone', iron: 'Iron', gold: 'Golden', diamond: 'Diamond' }[m] + ' ' + { pick: 'Pickaxe', axe: 'Axe', shovel: 'Shovel', sword: 'Sword' }[t];
  defItem(tid, m + '_' + t, lbl, m + '_' + t, { stack: 1, tool: t, tier, speed, cd: { pick: 0.85, axe: 1.0, shovel: 0.9, sword: 0.6 }[t], damage: t === 'sword' ? dmg : t === 'axe' ? dmg - 1 : Math.max(2, dmg - 3) });
  tid++;
}
defItem(130, 'bed', 'Bed', 'bed_item', { stack: 1, placesBed: true });
const ITEM_BY_NAME = {}; for (const k in ITEMS) ITEM_BY_NAME[ITEMS[k].name] = +k;
const isBlockItem = id => id > 0 && id < 100;
const labelOf = id => isBlockItem(id) ? BLOCKS[id].label : ITEMS[id] ? ITEMS[id].label : '?';
const stackOf = id => isBlockItem(id) ? 64 : ITEMS[id] ? ITEMS[id].stack : 64;

const GROUPS = { planks: [8, 38, 39], wool: [26, 27, 28, 29, 30, 31, 46, 47], log: [7, 19, 21] };
const I = n => ITEM_BY_NAME[n];
// Shaped recipes: shape rows + key; or shapeless lists. Groups: planks, wool.
const RECIPES = [];
const R = (out, n, shape, key) => RECIPES.push({ out: [out, n], shape, key });
const RS = (out, n, list, note) => RECIPES.push({ out: [out, n], shapeless: list, note });
RS(8, 4, [7]); RS(38, 4, [19]); RS(39, 4, [21]);
R(I('stick'), 4, ['P', 'P'], { P: 'planks' });
R(25, 1, ['PP', 'PP'], { P: 'planks' });
for (const [m, mat] of [['wood', 'planks'], ['stone', 4], ['iron', I('iron_ingot')], ['gold', I('gold_ingot')], ['diamond', I('diamond')]]) {
  R(I(m + '_pick'), 1, ['MMM', ' S ', ' S '], { M: mat, S: I('stick') });
  R(I(m + '_axe'), 1, ['MM', 'MS', ' S'], { M: mat, S: I('stick') });
  R(I(m + '_shovel'), 1, ['M', 'S', 'S'], { M: mat, S: I('stick') });
  R(I(m + '_sword'), 1, ['M', 'M', 'S'], { M: mat, S: I('stick') });
}
R(130, 1, ['WWW', 'PPP'], { W: 'wool', P: 'planks' });
R(135, 1, ['I I', ' I '], { I: I('iron_ingot') });
R(35, 1, ['SS', 'SS'], { S: 5 });
R(37, 4, ['SS', 'SS'], { S: 3 });
R(40, 1, ['PPP', 'SSS', 'PPP'], { P: 'planks', S: I('stick') });
R(42, 1, ['III', 'III', 'III'], { I: I('iron_ingot') });
R(43, 1, ['III', 'III', 'III'], { I: I('gold_ingot') });
R(44, 1, ['III', 'III', 'III'], { I: I('diamond') });
RS(24, 2, [2, 2, 2, 2, I('coal')], 'fire');
R(26, 1, ['SS', 'SS'], { S: I('string') });
R(78, 1, ['CCC', 'C C', 'CCC'], { C: 4 });
R(58, 4, ['C', 'S'], { C: I('coal'), S: I('stick') });
R(72, 1, [' T ', 'TGT', ' T '], { T: 58, G: 10 });
RS(I('mace'), 1, [I('heavy_core'), I('breeze_rod')]);
R(I('iron_helmet'), 1, ['III', 'I I'], { I: I('iron_ingot') });
R(I('iron_chest'), 1, ['I I', 'III', 'III'], { I: I('iron_ingot') });
R(I('iron_legs'), 1, ['III', 'I I', 'I I'], { I: I('iron_ingot') });
R(I('iron_boots'), 1, ['I I', 'I I'], { I: I('iron_ingot') });
RS(27, 1, [26, 33]); RS(29, 1, [26, 34]); RS(28, 1, [26, 56]);
// furnace smelting: input -> output, and how many seconds each fuel burns (one item takes 5 s)
const SMELT = { 5: 10, 4: 3, 106: 107, 131: 132, 133: 134, 7: 101, 19: 101, 21: 101, 14: 102, 15: 103, 23: 31, 3: 37 };
const FUEL = { 101: 40, 7: 7.5, 19: 7.5, 21: 7.5, 8: 7.5, 38: 7.5, 39: 7.5, 100: 2.5, 25: 7.5, 40: 7.5, 110: 5, 111: 5, 112: 5, 113: 5, 139: 60 };
for (const r of RECIPES) {
  const need = new Map();
  if (r.shape) { for (const row of r.shape) for (const ch of row) if (ch !== ' ') need.set(r.key[ch], (need.get(r.key[ch]) || 0) + 1); r.h = r.shape.length; r.w = r.shape[0].length; }
  else { for (const w of r.shapeless) need.set(w, (need.get(w) || 0) + 1); r.h = r.w = r.shapeless.length <= 4 ? 2 : 3; }
  r.inp = [...need.entries()];
  r.size = Math.max(r.h, r.w);
}
