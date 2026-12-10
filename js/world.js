/* ================= WORLD ================= */
const CS = 16, CH = 128, SEA = 52;
const ckey = (cx, cz) => cx + ',' + cz;
const bidx = (x, y, z) => (y << 8) | (z << 4) | x;

class Terrain {
  constructor(seed, type) {
    this.seed = seed; this.type = type;
    this.nA = makeNoise(seed); this.nB = makeNoise(seed + 101); this.nC = makeNoise(seed + 202);
    this.nT = makeNoise(seed + 303); this.nM = makeNoise(seed + 404); this.nK = makeNoise(seed + 505);
    this.cellCache = new Map();
  }
  column(x, z) {
    if (this.type === 'flat') return { h: 4, biome: 'plains' };
    const cont = this.nA.fbm2(x / 700, z / 700, 3) * 1.25;
    const hills = this.nB.fbm2(x / 160, z / 160, 4);
    const rid = 1 - Math.abs(this.nC.fbm2(x / 320, z / 320, 3));
    const temp = this.nT.fbm2(x / 900 + 50, z / 900, 2) * 1.4;
    const moist = this.nM.fbm2(x / 650 - 300, z / 650 + 77, 2) * 1.4;
    let h = 56 + cont * 18 + hills * 7;
    const m = smooth(0.15, 0.6, cont) * Math.pow(rid, 2.2);
    h += m * 52;
    const desertish = temp > 0.35 && moist < 0.15;
    if (desertish && h > SEA + 2) h = lerp(h, SEA + 6 + hills * 4, 0.55);
    h = clamp(Math.floor(h), 8, CH - 10);
    let biome;
    if (h < SEA - 2) biome = temp < -0.4 ? 'frozen_ocean' : 'ocean';
    else if (h <= SEA + 1) biome = temp < -0.4 ? 'snowy' : (desertish ? 'desert' : 'beach');
    else if (h > 92) biome = 'mountain';
    else if (desertish) biome = 'desert';
    else if (temp < -0.35) biome = 'snowy';
    else if (moist > 0.2) biome = 'forest';
    else biome = 'plains';
    return { h, biome };
  }
  generate(cx, cz) {
    const data = new Uint8Array(CS * CS * CH);
    const X0 = cx * CS, Z0 = cz * CS;
    const cols = new Array(256);
    const rng = mulberry(hash32(this.seed, cx, cz, 1));
    if (this.type === 'flat') {
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        data[bidx(x, 0, z)] = 12; data[bidx(x, 1, z)] = 2; data[bidx(x, 2, z)] = 2; data[bidx(x, 3, z)] = 2; data[bidx(x, 4, z)] = 1;
        cols[z * 16 + x] = { h: 4, biome: 'plains' };
      }
    } else {
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const wx = X0 + x, wz = Z0 + z; const c = this.column(wx, wz); cols[z * 16 + x] = c;
        const h = c.h, b = c.biome;
        for (let y = 0; y <= Math.max(h, SEA); y++) {
          let id = 0;
          if (y === 0) id = 12;
          else if (y < 4 && rng() < 0.5 - y * 0.12) id = 12;
          else if (y <= h) {
            const depth = h - y;
            if (b === 'desert') id = depth < 4 ? 5 : depth < 8 ? 35 : 3;
            else if (b === 'beach') id = depth < 3 ? 5 : 3;
            else if (b === 'ocean' || b === 'frozen_ocean') id = depth < 3 ? (((wx * 7 + wz * 3) & 15) < 4 ? 6 : 5) : 3;
            else if (b === 'mountain') id = depth === 0 ? (h > 104 ? 18 : (h < 100 && rng() < 0.4 ? 1 : 3)) : (h < 100 && depth < 3 && rng() < 0.4 ? 2 : 3);
            else if (b === 'snowy') id = depth === 0 ? 17 : depth < 4 ? 2 : 3;
            else id = depth === 0 ? 1 : depth < 4 ? 2 : 3;
          } else if (y <= SEA) id = (b === 'frozen_ocean' && y === SEA) ? 18 : 11;
          data[bidx(x, y, z)] = id;
        }
        // caves
        const nk = this.nK;
        for (let y = 5; y < h - 4; y++) {
          const a = nk.n3(wx / 42, y / 26, wz / 42), bb = nk.n3(wx / 42 + 71.3, y / 26 + 11.1, wz / 42 + 33.7);
          let carve = a * a + bb * bb < 0.0065;
          if (!carve && y < 40) carve = nk.n3(wx / 80 + 200, y / 40, wz / 80 - 200) > 0.6;
          if (carve) data[bidx(x, y, z)] = 0;
        }
      }
      // ore veins
      const veins = [[13, 16, 4, 100, 9], [14, 9, 4, 64, 7], [15, 2, 4, 32, 6], [16, 1.4, 3, 16, 5]];
      for (const [id, count, ymin, ymax, size] of veins) {
        let n = Math.floor(count) + (rng() < count % 1 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          let x = rng() * 16, y = ymin + rng() * (ymax - ymin), z = rng() * 16;
          for (let k = 0; k < size; k++) {
            const xi = x | 0, yi = y | 0, zi = z | 0;
            if (xi >= 0 && xi < 16 && zi >= 0 && zi < 16 && yi > 0 && yi < CH && data[bidx(xi, yi, zi)] === 3) data[bidx(xi, yi, zi)] = id;
            x += rng() * 2 - 1; y += rng() * 2 - 1; z += rng() * 2 - 1;
          }
        }
      }
    }
    // structures (one cell per chunk since cell is 48 = 3 chunks)
    const cell = this.cellFor(cx, cz);
    // vegetation & trees (fully inside chunk)
    if (this.type !== 'flat') {
      const mid = cols[8 * 16 + 8].biome;
      let trees = { forest: 7, plains: rng() < 0.35 ? 1 : 0, snowy: 3, mountain: rng() < 0.4 ? 1 : 0, desert: 0, beach: 0 }[mid] || 0;
      if (cell && cell.noTrees && this.chunkInBox(cx, cz, cell.box)) trees = 0;
      for (let i = 0; i < trees; i++) {
        const x = 2 + ((rng() * 12) | 0), z = 2 + ((rng() * 12) | 0);
        const c = cols[z * 16 + x]; const top = data[bidx(x, c.h, z)];
        if ((top !== 1 && top !== 17 && top !== 2) || c.h <= SEA) continue;
        if (data[bidx(x, c.h + 1, z)] !== 0) continue;
        const kind = c.biome === 'snowy' || (c.biome === 'mountain') ? 'spruce' : (c.biome === 'forest' && rng() < 0.35 ? 'birch' : 'oak');
        this.tree(data, x, c.h + 1, z, kind, rng);
        data[bidx(x, c.h, z)] = 2;
      }
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const c = cols[z * 16 + x]; const y = c.h; if (y + 1 >= CH) continue;
        const top = data[bidx(x, y, z)]; if (data[bidx(x, y + 1, z)] !== 0) continue;
        const r = rng();
        if (top === 1) {
          if (r < (c.biome === 'forest' ? 0.16 : 0.1)) data[bidx(x, y + 1, z)] = 32;
          else if (r < 0.115) data[bidx(x, y + 1, z)] = rng() < 0.5 ? 33 : (rng() < 0.7 ? 34 : 56);
          else if (r < 0.1155 && c.biome === 'plains') data[bidx(x, y + 1, z)] = 57;
        } else if (top === 5 && c.biome === 'desert') {
          if (r < 0.006 && x > 0 && x < 15 && z > 0 && z < 15) { const hh = 1 + ((rng() * 3) | 0); for (let k = 1; k <= hh; k++) data[bidx(x, y + k, z)] = 23; }
          else if (r < 0.014) data[bidx(x, y + 1, z)] = 41;
        }
      }
    }
    if (this.extra && this.extraBoxes.some(b => X0 + 16 > b[0] && X0 <= b[2] && Z0 + 16 > b[1] && Z0 <= b[3])) for (const p of this.extra) {
      const lx = p[0] - X0, lz = p[2] - Z0;
      if (lx >= 0 && lx < 16 && lz >= 0 && lz < 16 && p[1] > 0 && p[1] < CH) data[bidx(lx, p[1], lz)] = p[3];
    }
    if (cell) for (const p of cell.blocks) {
      const lx = p[0] - X0, lz = p[2] - Z0;
      if (lx >= 0 && lx < 16 && lz >= 0 && lz < 16 && p[1] > 0 && p[1] < CH) data[bidx(lx, p[1], lz)] = p[3];
    }
    return { data, cols };
  }
  chunkInBox(cx, cz, b) { const x0 = cx * 16, z0 = cz * 16; return !(x0 + 16 < b[0] || x0 > b[2] || z0 + 16 < b[1] || z0 > b[3]); }
  tree(data, x, y, z, kind, rng) {
    const set = (xx, yy, zz, id, force) => { if (xx < 0 || xx > 15 || zz < 0 || zz > 15 || yy <= 0 || yy >= CH) return; const i = bidx(xx, yy, zz); if (force || data[i] === 0 || data[i] === 32) data[i] = id; };
    if (kind === 'spruce') {
      const h = 6 + ((rng() * 4) | 0);
      for (let k = 0; k < h; k++) set(x, y + k, z, 21, true);
      let r = 1; for (let k = h; k >= 2; k--) {
        const rr = (h - k) % 2 === 0 ? Math.min(r, 2) : Math.max(0, Math.min(r, 2) - 1);
        for (let dx = -rr; dx <= rr; dx++) for (let dz = -rr; dz <= rr; dz++) { if (Math.abs(dx) === rr && Math.abs(dz) === rr && rr > 0) continue; set(x + dx, y + k, z + dz, 22); }
        if ((h - k) % 2 === 1) r++;
      }
      set(x, y + h, z, 22); set(x, y + h + 1, z, 22);
      return;
    }
    const log = kind === 'birch' ? 19 : 7, leaf = kind === 'birch' ? 20 : 9;
    const h = (kind === 'birch' ? 5 : 4) + ((rng() * 3) | 0);
    for (let k = -2; k <= 1; k++) {
      const yy = y + h + k; const r = k >= 0 ? 1 : 2;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r && (k === 1 || rng() < 0.5)) continue;
        set(x + dx, yy, z + dz, leaf);
      }
    }
    for (let k = 0; k < h; k++) set(x, y + k, z, log, true);
  }
  // ---------- structures ----------
  cellFor(cx, cz) {
    const gx = Math.floor(cx / 3), gz = Math.floor(cz / 3); const k = gx + ',' + gz;
    if (this.cellCache.has(k)) return this.cellCache.get(k);
    const c = this.buildCell(gx, gz); this.cellCache.set(k, c);
    if (this.cellCache.size > 200) this.cellCache.delete(this.cellCache.keys().next().value);
    return c;
  }
  buildCell(gx, gz) {
    const r = mulberry(hash32(this.seed, gx, gz, 77));
    if (r() > (this.type === 'flat' ? 0.22 : 0.3)) {
      if (this.type === 'flat') return null;
      const r2 = mulberry(hash32(this.seed, gx, gz, 88));
      if (r2() > 0.32) return null;
      const cx = gx * 48 + 24, cz = gz * 48 + 24, col = this.column(cx, cz - 16);
      if (col.h <= SEA + 2 || col.biome === 'ocean') return null;
      const blocks = []; this.chamber((x, y, z, id) => blocks.push([x, y, z, id]), cx, cz, col.h, r2);
      return { blocks, box: [gx * 48 + 2, gz * 48 + 2, gx * 48 + 46, gz * 48 + 46], noTrees: false, chamber: true };
    }
    const X = gx * 48, Z = gz * 48;
    const cxw = X + 24, czw = Z + 24;
    const col = this.column(cxw, czw);
    const blocks = []; const S = (x, y, z, id) => blocks.push([x, y, z, id]);
    const ground = (x, z) => this.column(x, z).h;
    let box = [X + 4, Z + 4, X + 44, Z + 44], noTrees = false;
    const b = col.biome;
    if (b === 'ocean' || b === 'frozen_ocean' || b === 'beach') return null;
    const roll = r();
    if ((b === 'plains' || b === 'desert' || (b === 'snowy' && roll < 0.5) || (b === 'forest' && roll < 0.25)) && roll < 0.75) {
      this.village(S, X, Z, r, b, ground); noTrees = true;
    } else if (b === 'desert') {
      this.pyramid(S, cxw, czw, ground(cxw, czw), r);
    } else if (b === 'snowy') {
      this.igloo(S, cxw, czw, ground(cxw, czw), r);
    } else {
      this.tower(S, cxw, czw, ground(cxw, czw), r);
    }
    if (!blocks.length) return null;
    return { blocks, box, noTrees };
  }
  village(S, X, Z, r, biome, ground) {
    const desert = biome === 'desert', snowy = biome === 'snowy';
    const wall = desert ? 35 : 8, corner = desert ? 35 : (snowy ? 21 : 7), floor = desert ? 35 : 8, roof = desert ? 35 : (snowy ? 39 : 39), found = desert ? 35 : 4;
    const wx = X + 24, wz = Z + 24; const wy = ground(wx, wz);
    if (wy <= SEA) return;
    // well
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
      for (let y = wy - 4; y <= wy; y++) S(wx + x, y, wz + z, found);
      for (let y = wy + 1; y <= wy + 5; y++) S(wx + x, y, wz + z, 0);
    }
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { const edge = Math.abs(x) === 1 || Math.abs(z) === 1; if (!edge) { for (let y = wy - 3; y <= wy; y++) S(wx, y, wz, 11); } else { S(wx + x, wy + 1, wz + z, found); } }
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { S(wx + x, wy + 2, wz + z, desert ? 35 : 39); S(wx + x, wy + 3, wz + z, desert ? 35 : 39); }
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) S(wx + x, wy + 4, wz + z, found);
    // houses around well
    const spots = [[-14, -13], [8, -14], [-15, 7], [9, 8], [-3, 14], [-3, -18]];
    const n = 3 + ((r() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const [ox, oz] = spots[i];
      const w = 5 + ((r() * 3) | 0), d = 5 + ((r() * 2) | 0);
      const hx = wx + ox, hz = wz + oz; const gy = ground(hx + (w >> 1), hz + (d >> 1));
      if (gy <= SEA) continue;
      // foundation + clear
      for (let x = -1; x <= w; x++) for (let z = -1; z <= d; z++) {
        const edge = x === -1 || z === -1 || x === w || z === d;
        for (let y = gy - 5; y < gy; y++) S(hx + x, y, hz + z, edge ? found : 2);
        S(hx + x, gy, hz + z, edge ? (desert ? 5 : 1) : floor);
        for (let y = gy + 1; y < gy + 10; y++) S(hx + x, y, hz + z, 0);
      }
      const H = 4;
      for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
        const wallX = x === 0 || x === w - 1, wallZ = z === 0 || z === d - 1;
        if (!wallX && !wallZ) continue;
        for (let y = 1; y <= H; y++) {
          let id = (wallX && wallZ) ? corner : wall;
          const midx = x === (w >> 1), midz = z === (d >> 1);
          if (y === 2 && !(wallX && wallZ) && ((wallZ && midx && z === d - 1) || (wallX && midz))) id = 10;
          if ((y === 1 || y === 2) && z === 0 && midx) id = 0; // door
          S(hx + x, gy + y, hz + z, id);
        }
      }
      // roof (stepped)
      for (let k = 0; k <= Math.ceil(Math.min(w, d) / 2); k++) {
        const y = gy + H + 1 + k;
        for (let x = -1 + k; x <= w - k; x++) for (let z = -1 + k; z <= d - k; z++) {
          const edge = x === -1 + k || z === -1 + k || x === w - k || z === d - k;
          if (edge || k === Math.ceil(Math.min(w, d) / 2)) S(hx + x, y, hz + z, desert ? 35 : roof);
        }
        if (desert) break;
      }
      if (desert) for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) S(hx + x, gy + H + 1, hz + z, 35);
      // interior
      S(hx + 1, gy + 1, hz + d - 2, 25);
      S(hx + (w >> 1), gy + 3, hz + d - 2, 70); // wall torch on the back wall
      S(hx + 1, gy + 3, hz + 1, 71);
      if (r() < 0.6) { S(hx + w - 2, gy + 1, hz + d - 2, 40); S(hx + w - 2, gy + 2, hz + d - 2, 40); }
      if (r() < 0.5 && d >= 5) { S(hx + 1, gy + 1, hz + 2, BED0 + 0 * 2 + 0); S(hx + 1, gy + 1, hz + 3, BED0 + 0 * 2 + 1); }
      // path to well
      const dx = hx + (w >> 1), dz = hz - 1;
      const steps = Math.max(Math.abs(wx - dx), Math.abs(wz - dz));
      for (let s = 0; s <= steps; s++) {
        const px = Math.round(lerp(dx, wx, s / steps)), pz = Math.round(lerp(dz, wz, s / steps));
        if (Math.abs(px - wx) <= 2 && Math.abs(pz - wz) <= 2) continue;
        const py = ground(px, pz); if (py <= SEA) continue;
        S(px, py, pz, desert ? 35 : 6); S(px, py + 1, pz, 0);
      }
    }
    // a farm patch with pumpkins
    if (!desert) {
      const fx = wx + 10, fz = wz - 4; const fy = ground(fx + 2, fz + 2);
      if (fy > SEA) for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) {
        const edge = x === 0 || z === 0 || x === 4 || z === 4;
        S(fx + x, fy, fz + z, edge ? 7 : 2);
        S(fx + x, fy + 1, fz + z, !edge && r() < 0.3 ? 57 : 0);
      }
    }
  }
  pyramid(S, cx, cz, gy, r) {
    const R = 9;
    for (let x = -R - 1; x <= R + 1; x++) for (let z = -R - 1; z <= R + 1; z++) for (let y = gy - 5; y <= gy; y++) S(cx + x, y, cz + z, 35);
    for (let k = 0; k <= R; k++) {
      const y = gy + 1 + k, rr = R - k;
      for (let x = -rr; x <= rr; x++) for (let z = -rr; z <= rr; z++) {
        const edge = Math.abs(x) === rr || Math.abs(z) === rr;
        S(cx + x, y, cz + z, edge ? (k % 3 === 2 ? 46 : 35) : (k < 5 && rr > 2 ? 0 : 35));
      }
    }
    for (let y = 1; y <= 3; y++) for (let x = -1; x <= 1; x++) S(cx + x, gy + y, cz - R, 0);
    for (let y = 1; y <= 3; y++) for (let x = -1; x <= 1; x++) S(cx + x, gy + y, cz - R + 1, 0);
    S(cx, gy, cz, 47); S(cx - 1, gy, cz, 46); S(cx + 1, gy, cz, 46); S(cx, gy, cz - 1, 46); S(cx, gy, cz + 1, 46);
    S(cx + 3, gy + 1, cz + 3, 43); S(cx - 3, gy + 1, cz + 3, 43);
    for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) S(cx + dx, gy + 1, cz + dz, 58);
    S(cx, gy + 1, cz + 4, r() < 0.25 ? 44 : 43);
  }
  // Trial chamber: an underground hall with corridors to four rooms, trial spawners, lamps, and a spiral stair shaft up to the surface
  chamber(S, cx, cz, surf, r) {
    const base = clamp(surf - 30, 10, 38);
    const box = (x0, y0, z0, x1, y1, z1, id) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) S(x, y, z, id); };
    const room = (x0, z0, x1, z1, h) => {
      box(x0, base, z0, x1, base + h, z1, 73);
      box(x0 + 1, base + 1, z0 + 1, x1 - 1, base + h - 1, z1 - 1, 0);
      for (let x = x0 + 1; x < x1; x++) for (let z = z0 + 1; z < z1; z++) { if ((x + z) % 4 === 0) S(x, base, z, 74); if ((x - x0) % 4 === 2 && (z - z0) % 4 === 2) S(x, base + h, z, 72); }
      for (let x = x0 + 2; x < x1 - 1; x += 3) { S(x, base + 3, z0, 75); S(x, base + 3, z1, 75); }
      for (let z = z0 + 2; z < z1 - 1; z += 3) { S(x0, base + 3, z, 75); S(x1, base + 3, z, 75); }
    };
    const spawner = (x, z) => { S(x, base + 1, z, 74); S(x, base + 2, z, 76); };
    // main hall
    room(cx - 7, cz - 7, cx + 7, cz + 7, 9);
    for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { box(cx + dx, base + 1, cz + dz, cx + dx, base + 8, cz + dz, 73); S(cx + dx, base + 4, cz + dz, 72); S(cx + dx, base + 8, cz + dz, 74); }
    spawner(cx - 2, cz); spawner(cx + 2, cz);
    // four corridors + side rooms
    const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const [sx, sz] of sides) {
      for (let k = 7; k <= 11; k++) {
        const x = cx + sx * k, z = cz + sz * k;
        for (let w = -2; w <= 2; w++) for (let y = base; y <= base + 5; y++) {
          const xx = x + (sz !== 0 ? w : 0), zz = z + (sx !== 0 ? w : 0);
          const edge = Math.abs(w) === 2 || y === base || y === base + 5;
          S(xx, y, zz, edge ? (y === base + 5 && w === 0 && k === 9 ? 72 : (Math.abs(w) === 2 && y === base + 3 ? 75 : 73)) : 0);
        }
      }
      const rx = cx + sx * 17, rz = cz + sz * 17;
      room(rx - 5, rz - 5, rx + 5, rz + 5, 7);
      // reopen the doorway
      for (let w = -1; w <= 1; w++) for (let y = base + 1; y <= base + 4; y++) S(cx + sx * 12 + (sz !== 0 ? w : 0), y, cz + sz * 12 + (sx !== 0 ? w : 0), 0);
      for (let w = -1; w <= 1; w++) for (let y = base + 1; y <= base + 4; y++) S(cx + sx * 7 + (sz !== 0 ? w : 0), y, cz + sz * 7 + (sx !== 0 ? w : 0), 0);
      if (sz !== -1) spawner(rx, rz);
    }
    // spiral stair shaft above the north room, up to the surface
    const shx = cx, shz = cz - 17, top = surf + 1;
    const ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
    for (let y = base + 7; y <= top + 1; y++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const wall = Math.abs(dx) === 2 || Math.abs(dz) === 2;
      S(shx + dx, y, shz + dz, wall ? ((y - base) % 6 === 0 && dx === 0 ? 72 : 73) : 0);
    }
    for (let y = base + 1; y <= top + 4; y++) S(shx, y, shz, y <= top ? 73 : 0);
    for (let y = base + 1; y <= top; y++) { const [dx, dz] = ring[(y - base - 1) % 8]; S(shx + dx, y, shz + dz, 73); }
    // surface entrance
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      const d = Math.max(Math.abs(dx), Math.abs(dz));
      if (d === 3) { S(shx + dx, top, shz + dz, 74); for (let y = top + 1; y <= top + 5; y++) S(shx + dx, y, shz + dz, 0); }
      if (d <= 2) for (let y = top + 2; y <= top + 7; y++) S(shx + dx, y, shz + dz, 0);
    }
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { S(shx + dx, top + 1, shz + dz, 73); S(shx + dx, top + 2, shz + dz, 72); }
  }
  igloo(S, cx, cz, gy, r) {
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) { for (let y = gy - 3; y <= gy; y++) S(cx + x, y, cz + z, 18); for (let y = gy + 1; y <= gy + 5; y++) S(cx + x, y, cz + z, 0); }
    for (let x = -3; x <= 3; x++) for (let y = 0; y <= 3; y++) for (let z = -3; z <= 3; z++) {
      const d = Math.sqrt(x * x + (y * 1.2) ** 2 + z * z);
      if (d <= 3.6 && d > 2.6) S(cx + x, gy + 1 + y, cz + z, 18);
    }
    S(cx, gy + 1, cz - 3, 0); S(cx, gy + 2, cz - 3, 0); S(cx, gy + 1, cz - 4, 0); S(cx, gy + 2, cz - 4, 0);
    S(cx - 1, gy + 1, cz + 1, BED0 + 2 * 2 + 0); S(cx - 1, gy + 1, cz, BED0 + 2 * 2 + 1);
    S(cx + 1, gy + 1, cz + 1, 25);
    S(cx + 1, gy + 1, cz - 1, 58);
  }
  tower(S, cx, cz, gy, r) {
    const H = 10 + ((r() * 6) | 0);
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
      for (let y = gy - 4; y <= gy; y++) S(cx + x, y, cz + z, 4);
      const d = Math.max(Math.abs(x), Math.abs(z));
      for (let y = gy + 1; y <= gy + H; y++) {
        let id = 0;
        if (d === 3 && !(Math.abs(x) === 3 && Math.abs(z) === 3)) id = r() < 0.12 ? 0 : (r() < 0.35 ? 36 : (r() < 0.5 ? 4 : 37));
        else if (Math.abs(x) === 3 && Math.abs(z) === 3) id = 37;
        if (d < 3 && (y - gy) % 5 === 0) id = r() < 0.15 ? 0 : 39;
        if (d < 3 && (y - gy) % 5 === 0 && x === 2 && z === 2) id = 0;
        S(cx + x, y, cz + z, id);
      }
      if (d === 3 && (x + z) % 2 === 0) S(cx + x, gy + H + 1, cz + z, 37);
    }
    // steps up the inside corner
    for (let y = 1; y <= H; y++) { const k = (y - 1) % 8; const pos = [[2, 2], [1, 2], [0, 2], [-1, 2], [-2, 2], [-2, 1], [-2, 0], [-2, -1]][k]; S(cx + pos[0], gy + y, cz + pos[1], 37); }
    S(cx, gy + 1, cz - 3, 0); S(cx, gy + 2, cz - 3, 0);
    S(cx - 1, gy + 1, cz + 1, 40); S(cx + 1, gy + 1, cz - 1, 25);
    for (let y = gy + 3; y <= gy + H; y += 5) { S(cx + 2, y, cz - 1, 68); S(cx - 2, y, cz - 2, 69); S(cx + 1, y, cz - 2, 71); }
  }
}

class Chunk {
  constructor(cx, cz, data) {
    this.cx = cx; this.cz = cz; this.data = data;
    this.hm = new Uint8Array(256); this.mesh = null; this.water = null; this.dirty = true; this.computeHM(); this.computeEmitters();
  }
  computeHM() {
    const d = this.data; this.maxY = 0;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      let y = CH - 1; for (; y > 0; y--) { const id = d[bidx(x, y, z)]; if (OPQ[id] || LIQ[id]) break; }
      this.hm[z * 16 + x] = y;
      for (let yy = CH - 1; yy > this.maxY; yy--) if (d[bidx(x, yy, z)] !== 0) { this.maxY = yy; break; }
    }
  }
  computeEmitters() {
    const d = this.data, e = []; const top = Math.min(CH - 1, this.maxY + 1);
    for (let y = 0; y <= top; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) { const id = d[(y << 8) | (z << 4) | x]; if (EMIT[id]) e.push([x, y, z, EMIT[id]]); }
    this.emitters = e;
  }
  updateHM(x, z) {
    const d = this.data; let y = CH - 1;
    for (; y > 0; y--) { const id = d[bidx(x, y, z)]; if (OPQ[id] || LIQ[id]) break; }
    this.hm[z * 16 + x] = y;
  }
}

/* ---------- Mesher ---------- */
const FACE_DEF = [];
for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
  const u = (a + 1) % 3, v = (a + 2) % 3;
  const order = s > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [0, 1], [1, 1], [1, 0]];
  const n = [0, 0, 0]; n[a] = s;
  const corners = order.map(([i, j]) => {
    const p = [0, 0, 0]; p[a] = s > 0 ? 1 : 0; p[u] = i; p[v] = j;
    const du = [0, 0, 0]; du[u] = i ? 1 : -1; const dv = [0, 0, 0]; dv[v] = j ? 1 : -1;
    let tu, tv;
    if (a === 0) { tu = s > 0 ? 1 - p[2] : p[2]; tv = p[1]; }
    else if (a === 1) { tu = p[0]; tv = s > 0 ? 1 - p[2] : p[2]; }
    else { tu = s > 0 ? p[0] : 1 - p[0]; tv = p[1]; }
    return { p, du, dv, tu, tv };
  });
  FACE_DEF.push({ a, s, n, corners });
}
const FACE_SHADE = [0.82, 0.82, 1.0, 0.52, 0.68, 0.68];
const AO_CURVE = [0.42, 0.62, 0.8, 1.0];
const TU = 1 / ATLAS_TILES, EPS = 0.0008;
function tileUV(tile, tu, tv) {
  const col = tile % ATLAS_TILES, row = (tile / ATLAS_TILES) | 0;
  tu = clamp(tu, EPS * 16, 1 - EPS * 16); tv = clamp(tv, EPS * 16, 1 - EPS * 16);
  return [(col + tu) * TU, 1 - (row + 1 - tv) * TU];
}
function rotUV(tu, tv, k) { return k === 0 ? [tu, tv] : k === 1 ? [tv, 1 - tu] : k === 2 ? [1 - tu, 1 - tv] : [1 - tv, tu]; }
const BED_TOP_ROT = [2, 1, 0, 3];

class MeshBuf {
  constructor() { this.pos = []; this.uv = []; this.light = []; this.sky = []; this.blk = []; this.idx = []; this.n = 0; }
  quad(ps, uvs, ls, ss, flip, bs) {
    const b = this.n;
    for (let i = 0; i < 4; i++) { this.pos.push(ps[i][0], ps[i][1], ps[i][2]); this.uv.push(uvs[i][0], uvs[i][1]); this.light.push(ls[i]); this.sky.push(ss[i]); this.blk.push(bs ? bs[i] : 0); }
    if (flip) this.idx.push(b + 1, b + 2, b + 3, b + 1, b + 3, b); else this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    this.n += 4;
  }
  geometry() {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('light', new THREE.Float32BufferAttribute(this.light, 1));
    g.setAttribute('sky', new THREE.Float32BufferAttribute(this.sky, 1));
    g.setAttribute('blk', new THREE.Float32BufferAttribute(this.blk, 1));
    g.setIndex(this.n > 65000 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

const PAD = 18, PADL = PAD * PAD;
const padBuf = new Uint8Array(PADL * CH), padHM = new Uint8Array(PADL);
function skyVal(hm, y) { return y > hm ? 1 : Math.max(0.14, 0.88 - (hm - y) * 0.05); }
/* ---------- block light (torches, lamps) : flood fill over the 3x3 chunk area ---------- */
const LR = 48, blBuf = new Uint8Array(LR * LR * CH), blTouched = [];
let blQ = new Int32Array(1 << 16);
function computeBlockLight(world, ch) {
  for (let i = 0; i < blTouched.length; i++) blBuf[blTouched[i]] = 0; blTouched.length = 0;
  const cs = []; let any = false;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const c = world.chunks.get(ckey(ch.cx + dx, ch.cz + dz)); cs.push(c); if (c && c.emitters && c.emitters.length) any = true; }
  if (!any) return false;
  let qh = 0, qt = 0;
  const push = (i) => { if (qt >= blQ.length) { const n = new Int32Array(blQ.length * 2); n.set(blQ); blQ = n; } blQ[qt++] = i; };
  for (let k = 0; k < 9; k++) { const c = cs[k]; if (!c || !c.emitters) continue; const ox = (k % 3) * 16, oz = ((k / 3) | 0) * 16;
    for (const [x, y, z, l] of c.emitters) { const i = (y * LR + (z + oz)) * LR + (x + ox); if (blBuf[i] < l) { if (!blBuf[i]) blTouched.push(i); blBuf[i] = l; push(i); } } }
  while (qh < qt) {
    const i = blQ[qh++]; const l = blBuf[i]; if (l <= 1) continue;
    const rx = i % LR, rz = ((i / LR) | 0) % LR, y = (i / (LR * LR)) | 0;
    for (let n = 0; n < 6; n++) {
      let nx = rx, ny = y, nz = rz;
      if (n === 0) nx++; else if (n === 1) nx--; else if (n === 2) ny++; else if (n === 3) ny--; else if (n === 4) nz++; else nz--;
      if (nx < 0 || nx >= LR || nz < 0 || nz >= LR || ny < 0 || ny >= CH) continue;
      const ni = (ny * LR + nz) * LR + nx; if (blBuf[ni] >= l - 1) continue;
      const c = cs[((nz >> 4) * 3) + (nx >> 4)]; const id = c ? c.data[(ny << 8) | ((nz & 15) << 4) | (nx & 15)] : 1;
      if (OPQ[id]) continue;
      if (!blBuf[ni]) blTouched.push(ni); blBuf[ni] = l - 1; push(ni);
    }
  }
  return true;
}

function meshChunk(world, ch) {
  // fill padded buffer
  padBuf.fill(0);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const nc = world.chunks.get(ckey(ch.cx + dx, ch.cz + dz)); if (!nc) continue;
    const x0 = dx === -1 ? 15 : 0, x1 = dx === 1 ? 0 : 15, z0 = dz === -1 ? 15 : 0, z1 = dz === 1 ? 0 : 15;
    const d = nc.data;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const px = x + dx * 16 + 1, pz = z + dz * 16 + 1;
      padHM[pz * PAD + px] = nc.hm[z * 16 + x];
      for (let y = 0; y < CH; y++) padBuf[y * PADL + pz * PAD + px] = d[(y << 8) | (z << 4) | x];
    }
  }
  const op = new MeshBuf(), wt = new MeshBuf();
  const maxY = Math.min(CH - 1, ch.maxY + 1);
  const hasBL = computeBlockLight(world, ch);
  const blAt = (x, y, z) => (!hasBL || y < 0 || y >= CH) ? 0 : blBuf[(y * LR + z + 16) * LR + x + 16] / 15;
  const bs = [0, 0, 0, 0];
  const ps = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], uvs = [0, 0, 0, 0], ls = [0, 0, 0, 0], ss = [0, 0, 0, 0];
  const at = (x, y, z) => (y < 0 || y >= CH) ? 0 : padBuf[y * PADL + (z + 1) * PAD + (x + 1)];
  const hmAt = (x, z) => padHM[(z + 1) * PAD + (x + 1)];
  for (let y = 0; y <= maxY; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const id = padBuf[y * PADL + (z + 1) * PAD + (x + 1)];
    if (id === 0) continue;
    const def = BLOCKS[id];
    if (def.shape === 'cross') {
      const t = def.faces[0]; const sk = skyVal(hmAt(x, z), y);
      const quads = [[[0.15, 0, 0.15], [0.85, 0, 0.85], [0.85, 1, 0.85], [0.15, 1, 0.15]], [[0.85, 0, 0.15], [0.15, 0, 0.85], [0.15, 1, 0.85], [0.85, 1, 0.15]]];
      for (const q of quads) for (const rev of [false, true]) {
        const qq = rev ? [q[1], q[0], q[3], q[2]] : q;
        const bl = blAt(x, y, z);
        for (let i = 0; i < 4; i++) { ps[i] = [x + qq[i][0], y + qq[i][1], z + qq[i][2]]; ss[i] = sk; ls[i] = 0.92; bs[i] = bl; }
        const u = rev ? [[1, 0], [0, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
        op.quad(ps, u.map(([a, b]) => tileUV(t, a, b)), ls, ss, false, bs);
      }
      continue;
    }
    if (def.shape === 'torch') {
      let x0 = 7 / 16, x1 = 9 / 16, z0 = 7 / 16, z1 = 9 / 16, y0 = 0, y1 = 10 / 16;
      if (id >= 68) { const d = WALL_TORCH_DIR[id - 68]; x0 += d[0] * 0.36; x1 += d[0] * 0.36; z0 += d[1] * 0.36; z1 += d[1] * 0.36; y0 = 0.2; y1 = 0.2 + 10 / 16; }
      const sk = skyVal(hmAt(x, z), y), bl = 1, t = def.faces[0];
      for (let f = 0; f < 6; f++) {
        const F = FACE_DEF[f];
        for (let i = 0; i < 4; i++) {
          const c = F.corners[i];
          const px = x0 + (x1 - x0) * c.p[0], py = y0 + (y1 - y0) * c.p[1], pz = z0 + (z1 - z0) * c.p[2];
          const lx = id >= 68 ? px - WALL_TORCH_DIR[id - 68][0] * 0.36 : px, lz = id >= 68 ? pz - WALL_TORCH_DIR[id - 68][1] * 0.36 : pz, ly = py - y0;
          let tu, tv;
          if (F.a === 0) { tu = F.s > 0 ? 1 - lz : lz; tv = ly; } else if (F.a === 1) { tu = lx; tv = F.s > 0 ? 1 - lz : lz; } else { tu = F.s > 0 ? lx : 1 - lx; tv = ly; }
          if (F.a === 1) { tu = 7.5 / 16 + (tu - 0.5) * 0.9; tv = F.s > 0 ? 9.5 / 16 : 1 / 16; }
          ps[i] = [x + px, y + py, z + pz]; uvs[i] = tileUV(t, tu, tv); ls[i] = 1; ss[i] = sk; bs[i] = bl;
        }
        op.quad(ps, uvs, ls, ss, false, bs);
      }
      continue;
    }
    if (def.liquid) {
      const above = at(x, y + 1, z);
      const myH = LIQ[above] ? 1 : liqH(id);
      for (let f = 0; f < 6; f++) {
        const F = FACE_DEF[f]; const nx = x + F.n[0], ny = y + F.n[1], nz = z + F.n[2]; const nb = at(nx, ny, nz);
        if (OPQ[nb]) continue;
        let y0 = 0;
        if (LIQ[nb]) {
          if (f === 2 || f === 3) continue;
          const nh = LIQ[at(nx, y + 1, nz)] ? 1 : liqH(nb);
          if (nh >= myH) continue; y0 = nh;
        }
        if (f === 3 && nb !== 0) continue;
        const sk = skyVal(hmAt(nx, nz), ny + (f === 2 ? 1 : 0));
        for (let i = 0; i < 4; i++) { const c = F.corners[i]; ps[i] = [x + c.p[0], y + (c.p[1] ? myH : y0), z + c.p[2]]; uvs[i] = tileUV(def.faces[f], c.tu, c.tv); ls[i] = FACE_SHADE[f]; ss[i] = Math.max(sk, 0.5); bs[i] = blAt(nx, ny, nz); }
        wt.quad(ps, uvs, ls, ss, false, bs);
      }
      continue;
    }
    const isB = def.shape === 'bed';
    const h = def.height;
    for (let f = 0; f < 6; f++) {
      const F = FACE_DEF[f]; const nx = x + F.n[0], ny = y + F.n[1], nz = z + F.n[2];
      const nb = at(nx, ny, nz);
      if (isB) {
        if (f !== 2 && OPQ[nb]) continue;
        if (isBed(nb) && f !== 2 && f !== 3) continue;
      } else {
        if (OPQ[nb]) continue;
        if (CUT[id] && nb === id) continue;
      }
      let tile = def.faces[f];
      let rot = 0;
      if (isB) {
        const dir = (id - BED0) >> 1, head = (id - BED0) & 1;
        if (f === 2) { tile = TEX[head ? 'bed_top_head' : 'bed_top_foot']; rot = BED_TOP_ROT[dir]; }
        else if (f === 3) tile = TEX.oak_planks;
      }
      // AO + smooth sky
      const ny2 = isB && f === 2 ? y : ny; // bed top: light from own cell
      let a0 = 0, a1 = 0, a2 = 0, a3 = 0;
      for (let i = 0; i < 4; i++) {
        const c = F.corners[i];
        let ao = 3;
        let sk;
        if (!isB) {
          const s1 = OPQ[at(nx + c.du[0], ny + c.du[1], nz + c.du[2])], s2 = OPQ[at(nx + c.dv[0], ny + c.dv[1], nz + c.dv[2])];
          const cc = OPQ[at(nx + c.du[0] + c.dv[0], ny + c.du[1] + c.dv[1], nz + c.du[2] + c.dv[2])];
          ao = (s1 && s2) ? 0 : 3 - (s1 + s2 + cc);
          const h0 = hmAt(nx, nz), h1 = hmAt(nx + c.du[0], nz + c.du[2]), h2 = hmAt(nx + c.dv[0], nz + c.dv[2]), h3 = hmAt(nx + c.du[0] + c.dv[0], nz + c.du[2] + c.dv[2]);
          const y1 = ny + c.du[1], y2 = ny + c.dv[1], y3 = ny + c.du[1] + c.dv[1];
          sk = (skyVal(h0, ny) * 2 + skyVal(h1, y1) * (s1 ? 0.6 : 1) + skyVal(h2, y2) * (s2 ? 0.6 : 1) + skyVal(h3, y3) * (cc ? 0.6 : 1)) / 5;
        } else sk = skyVal(hmAt(x, z), ny2 + 1);
        if (i === 0) a0 = ao; else if (i === 1) a1 = ao; else if (i === 2) a2 = ao; else a3 = ao;
        ps[i] = [x + c.p[0], y + c.p[1] * h, z + c.p[2]];
        let tu = c.tu, tv = isB && (f !== 2 && f !== 3) ? c.p[1] * h : c.tv;
        if (rot) { const r2 = rotUV(tu, tv, rot); tu = r2[0]; tv = r2[1]; }
        uvs[i] = tileUV(tile, tu, tv);
        ls[i] = FACE_SHADE[f] * AO_CURVE[ao];
        ss[i] = sk;
        bs[i] = isB ? blAt(x, y, z) : (blAt(nx, ny, nz) * 2 + blAt(nx + c.du[0], ny + c.du[1], nz + c.du[2]) + blAt(nx + c.dv[0], ny + c.dv[1], nz + c.dv[2]) + blAt(nx + c.du[0] + c.dv[0], ny + c.du[1] + c.dv[1], nz + c.du[2] + c.dv[2])) / 5;
        if (EMIT[id]) bs[i] = 1;
      }
      op.quad(ps, uvs, ls, ss, a0 + a2 < a1 + a3, bs);
    }
  }
  return { op: op.geometry(), wt: wt.geometry() };
}

/* ---------- Chunk shader material ---------- */
const chunkUniforms = {
  map: { value: null }, day: { value: 1 }, fogColor: { value: new THREE.Color(0x9cc7ff) }, fogNear: { value: 40 }, fogFar: { value: 80 }, opacity: { value: 1 }, cutoff: { value: 0.5 }, uwater: { value: 0 }, fullbright: { value: 0 },
};
const CHUNK_VS = `
attribute float light; attribute float sky; attribute float blk;
uniform float day; uniform float fogNear; uniform float fogFar; uniform float fullbright;
varying vec2 vUv; varying float vL; varying float vFog; varying float vB;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  gl_Position = projectionMatrix * mv;
  float d = length(mv.xyz);
  vFog = smoothstep(fogNear, fogFar, d);
  float s = sky*sky;
  float b = pow(blk, 1.5);
  float sl = max(s*day, 0.07 + 0.05*day);
  vB = clamp((b - sl) * 2.0, 0.0, 1.0);
  vL = fullbright > 0.5 ? light : light * max(sl, b);
}`;
const CHUNK_FS = `
uniform sampler2D map; uniform vec3 fogColor; uniform float opacity; uniform float cutoff; uniform float uwater;
varying vec2 vUv; varying float vL; varying float vFog; varying float vB;
void main(){
  vec4 t = texture2D(map, vUv);
  if (t.a < cutoff) discard;
  vec3 c = t.rgb * vL * mix(vec3(1.0), vec3(1.06, 0.95, 0.8), vB);
  c = mix(c, c*vec3(0.45,0.65,1.0), uwater);
  gl_FragColor = vec4(mix(c, fogColor, vFog), (cutoff > 0.0 ? 1.0 : t.a) * opacity);
}`;
