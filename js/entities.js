/* ================= WORLD MANAGER ================= */
class World {
  constructor(meta, scene, mats) {
    this.meta = meta; this.scene = scene; this.mats = mats;
    this.terrain = new Terrain(meta.seed, meta.type);
    this.chunks = new Map(); this.edits = new Map();
    this.pendingMobSpawns = []; this.wq = new Set(); this.spawners = new Map();
  }
  chunkAt(x, z) { return this.chunks.get(ckey(Math.floor(x / 16), Math.floor(z / 16))); }
  get(x, y, z) {
    if (y < 0) return 12; if (y >= CH) return 0;
    const c = this.chunks.get(ckey(Math.floor(x / 16), Math.floor(z / 16))); if (!c) return 0;
    return c.data[bidx(x & 15, y, z & 15)];
  }
  blockLightAt(x, y, z) { // approximate (ignores walls) for creatures and the hand
    const cx = Math.floor(x / 16), cz = Math.floor(z / 16); let best = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const c = this.chunks.get(ckey(cx + dx, cz + dz)); if (!c || !c.emitters) continue;
      for (const e of c.emitters) { const d = Math.abs(c.cx * 16 + e[0] + 0.5 - x) + Math.abs(e[1] + 0.5 - y) + Math.abs(c.cz * 16 + e[2] + 0.5 - z); const l = e[3] - d; if (l > best) best = l; } }
    return best / 15;
  }
  hmAt(x, z) { const c = this.chunkAt(x, z); return c ? c.hm[(z & 15) * 16 + (x & 15)] : 0; }
  skyAt(x, y, z) { return skyVal(this.hmAt(Math.floor(x), Math.floor(z)), Math.floor(y)); }
  set(x, y, z, id) {
    if (y < 0 || y >= CH) return;
    const cx = Math.floor(x / 16), cz = Math.floor(z / 16); const c = this.chunks.get(ckey(cx, cz)); if (!c) return;
    const lx = x & 15, lz = z & 15, i = bidx(lx, y, lz);
    const old = c.data[i];
    c.data[i] = id;
    if (EMIT[old] || EMIT[id]) { if (y > c.maxY) c.maxY = y; c.computeEmitters(); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = this.chunks.get(ckey(cx + dx, cz + dz)); if (n) n.dirty = true; } }
    if (id === 76 || id === 77) this.spawners.set(x + ',' + y + ',' + z, { x, y, z }); else if (old === 76 || old === 77) this.spawners.delete(x + ',' + y + ',' + z);
    const k = ckey(cx, cz); let e = this.edits.get(k); if (!e) { e = new Map(); this.edits.set(k, e); } e.set(i, id);
    if (this.capture && this.onEdit) this.onEdit(cx, cz, i, id);
    c.updateHM(lx, lz); if (y > c.maxY) c.maxY = y;
    c.dirty = true;
    const mark = (dx, dz) => { const n = this.chunks.get(ckey(cx + dx, cz + dz)); if (n) n.dirty = true; };
    if (lx === 0) mark(-1, 0); if (lx === 15) mark(1, 0); if (lz === 0) mark(0, -1); if (lz === 15) mark(0, 1);
    this.schedule(x, y, z);
    if (lx === 0 && lz === 0) mark(-1, -1); if (lx === 15 && lz === 0) mark(1, -1); if (lx === 0 && lz === 15) mark(-1, 1); if (lx === 15 && lz === 15) mark(1, 1);
  }
  schedule(x, y, z) {
    for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const yy = y + dy; if (yy < 0 || yy >= CH) continue;
      if (LIQ[this.get(x + dx, yy, z + dz)]) this.wq.add((x + dx) + ',' + yy + ',' + (z + dz));
    }
  }
  waterTick(max) {
    const q = this.wq; this.wq = new Set(); let n = 0;
    for (const k of q) { if (n++ >= max) { this.wq.add(k); continue; } const a = k.split(','); this.flowAt(+a[0], +a[1], +a[2]); }
  }
  flowAt(x, y, z) {
    let id = this.get(x, y, z); if (!LIQ[id]) return;
    const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    if (id !== 11) { // flowing water lives only while fed
      let t;
      if (LIQ[this.get(x, y + 1, z)]) t = 67;
      else {
        let best = 99;
        for (const [dx, dz] of N4) {
          const n = this.get(x + dx, y, z + dz); if (!LIQ[n]) continue;
          const b = this.get(x + dx, y - 1, z + dz);
          if (FLOWABLE(b) || (LIQ[b] && b !== 11)) continue; // that neighbour flows down instead
          best = Math.min(best, liqLevel(n));
        }
        t = best < 7 ? 60 + best : 0;
      }
      if (t !== id) { this.set(x, y, z, t); id = t; if (!t) return; }
    }
    const below = this.get(x, y - 1, z);
    if (y > 0 && FLOWABLE(below)) { this.set(x, y - 1, z, 67); return; }
    if (LIQ[below] && below !== 11) return;
    const L = liqLevel(id); if (L >= 7) return;
    for (const [dx, dz] of N4) {
      const n = this.get(x + dx, y, z + dz);
      if (FLOWABLE(n) || (n >= 60 && n <= 66 && liqLevel(n) > L + 1)) {
        if (!this.chunkAt(x + dx, z + dz)) continue;
        this.set(x + dx, y, z + dz, 60 + L);
      }
    }
  }
  genChunk(cx, cz) {
    const { data, cols } = this.terrain.generate(cx, cz);
    const e = this.edits.get(ckey(cx, cz)); if (e) for (const [i, id] of e) data[i] = id;
    const c = new Chunk(cx, cz, data); this.chunks.set(ckey(cx, cz), c);
    for (const e of c.emitters) if (e[3] === 9 || e[3] === 4) { const x = cx * 16 + e[0], z = cz * 16 + e[2]; this.spawners.set(x + ',' + e[1] + ',' + z, { x, y: e[1], z }); }
    // animal spawns
    const r = mulberry(hash32(this.meta.seed, cx, cz, 9));
    const b = cols[136].biome;
    if ((b === 'plains' || b === 'forest' || b === 'snowy') && r() < (this.meta.type === 'flat' ? 0.12 : 0.18)) {
      const rr = r(); const type = rr < 0.34 ? 'pig' : rr < 0.67 ? 'sheep' : 'cow'; const n = 2 + ((r() * 3) | 0);
      for (let i = 0; i < n; i++) { const x = (r() * 14 + 1) | 0, z = (r() * 14 + 1) | 0; this.pendingMobSpawns.push([type, cx * 16 + x + 0.5, c.hm[z * 16 + x] + 1, cz * 16 + z + 0.5]); }
    }
    return c;
  }
  hasNeighbors(cx, cz) { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!this.chunks.has(ckey(cx + dx, cz + dz))) return false; return true; }
  remesh(c) {
    const { op, wt } = meshChunk(this, c);
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; }
    if (c.water) { this.scene.remove(c.water); c.water.geometry.dispose(); c.water = null; }
    if (op) { c.mesh = new THREE.Mesh(op, this.mats.op); c.mesh.position.set(c.cx * 16, 0, c.cz * 16); c.mesh.matrixAutoUpdate = false; c.mesh.updateMatrix(); this.scene.add(c.mesh); }
    if (wt) { c.water = new THREE.Mesh(wt, this.mats.wt); c.water.position.set(c.cx * 16, 0, c.cz * 16); c.water.renderOrder = 2; c.water.matrixAutoUpdate = false; c.water.updateMatrix(); this.scene.add(c.water); }
    c.dirty = false; c.meshed = true;
  }
  unload(c) {
    for (const e of c.emitters) if (e[3] === 9 || e[3] === 4) this.spawners.delete((c.cx * 16 + e[0]) + ',' + e[1] + ',' + (c.cz * 16 + e[2]));
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
    if (c.water) { this.scene.remove(c.water); c.water.geometry.dispose(); }
    this.chunks.delete(ckey(c.cx, c.cz));
  }
  // budgeted update around (px,pz)
  update(px, pz, R, budgetMs) {
    const t0 = performance.now();
    const pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16);
    // immediate remesh of dirty edited chunks
    for (const c of this.chunks.values()) if (c.dirty && c.meshed) this.remesh(c);
    const todo = [];
    for (let dz = -R - 2; dz <= R + 2; dz++) for (let dx = -R - 2; dx <= R + 2; dx++) {
      const d = dx * dx + dz * dz; if (d > (R + 2) * (R + 2)) continue;
      todo.push([d, pcx + dx, pcz + dz]);
    }
    todo.sort((a, b) => a[0] - b[0]);
    let did = 0;
    for (const [d, cx, cz] of todo) {
      if (performance.now() - t0 > budgetMs) break;
      const k = ckey(cx, cz);
      if (!this.chunks.has(k)) { this.genChunk(cx, cz); did++; continue; }
      if (d <= (R + 0.5) * (R + 0.5)) { const c = this.chunks.get(k); if (!c.meshed && this.hasNeighbors(cx, cz)) { this.remesh(c); did++; } }
    }
    // unload far
    for (const c of [...this.chunks.values()]) { const dx = c.cx - pcx, dz = c.cz - pcz; if (dx * dx + dz * dz > (R + 3.5) * (R + 3.5)) this.unload(c); }
    return did;
  }
  progress(px, pz, R) {
    const pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16); let tot = 0, ok = 0;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { if (dx * dx + dz * dz > (R + 0.5) * (R + 0.5)) continue; tot++; const c = this.chunks.get(ckey(pcx + dx, pcz + dz)); if (c && c.meshed) ok++; }
    return ok / tot;
  }
  raycast(o, d, maxD, water) {
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z);
    const tdx = Math.abs(1 / d.x), tdy = Math.abs(1 / d.y), tdz = Math.abs(1 / d.z);
    let tmx = sx > 0 ? (x + 1 - o.x) * tdx : (o.x - x) * tdx;
    let tmy = sy > 0 ? (y + 1 - o.y) * tdy : (o.y - y) * tdy;
    let tmz = sz > 0 ? (z + 1 - o.z) * tdz : (o.z - z) * tdz;
    let n = [0, 0, 0], t = 0;
    for (let i = 0; i < 64 && t <= maxD; i++) {
      const id = this.get(x, y, z);
      if (id !== 0 && (water ? (!LIQ[id] || id === 11) : !LIQ[id])) {
        const h = BLOCKS[id].height;
        if (h >= 1 || o.y + d.y * t <= y + h + 0.001 || this.rayBoxY(o, d, x, y, z, h)) return { x, y, z, id, n, t };
      }
      if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; n = [-sx, 0, 0]; }
      else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; n = [0, -sy, 0]; }
      else { z += sz; t = tmz; tmz += tdz; n = [0, 0, -sz]; }
    }
    return null;
  }
  rayBoxY(o, d, x, y, z, h) { // ray enters top face of partial block?
    if (d.y >= 0) return false; const t = (y + h - o.y) / d.y; if (t < 0) return false;
    const hx = o.x + d.x * t, hz = o.z + d.z * t; return hx >= x && hx <= x + 1 && hz >= z && hz <= z + 1;
  }
}

/* ================= PHYSICS ================= */
function blockBoxTop(id) { return BLOCKS[id].height; }
function overlapsSolid(world, minX, minY, minZ, maxX, maxY, maxZ) {
  for (let x = Math.floor(minX); x <= Math.floor(maxX - 1e-6); x++)
    for (let y = Math.floor(minY); y <= Math.floor(maxY - 1e-6); y++)
      for (let z = Math.floor(minZ); z <= Math.floor(maxZ - 1e-6); z++) {
        const id = world.get(x, y, z); if (!SOLID[id]) continue;
        if (y + blockBoxTop(id) > minY + 1e-6) return true;
      }
  return false;
}
function sweep(world, e, axis, d) {
  if (d === 0) return 0;
  const p = e.pos, hw = e.hw, h = e.h, E = 1e-4;
  let minX = p.x - hw, maxX = p.x + hw, minY = p.y, maxY = p.y + h, minZ = p.z - hw, maxZ = p.z + hw;
  if (axis === 0) { if (d > 0) maxX += d; else minX += d; }
  else if (axis === 1) { if (d > 0) maxY += d; else minY += d; }
  else { if (d > 0) maxZ += d; else minZ += d; }
  for (let x = Math.floor(minX); x <= Math.floor(maxX - 1e-7); x++)
    for (let y = Math.floor(minY); y <= Math.floor(maxY - 1e-7); y++)
      for (let z = Math.floor(minZ); z <= Math.floor(maxZ - 1e-7); z++) {
        const id = world.get(x, y, z); if (!SOLID[id]) continue;
        const top = y + blockBoxTop(id);
        // overlap on other axes with current box
        if (axis !== 0 && !(x + 1 > p.x - hw + E && x < p.x + hw - E)) continue;
        if (axis !== 1 && !(top > p.y + E && y < p.y + h - E)) continue;
        if (axis !== 2 && !(z + 1 > p.z - hw + E && z < p.z + hw - E)) continue;
        // only blocks ahead of the box in the direction of motion
        if (axis === 0) { if (d > 0) { if (x < p.x + hw - E) continue; d = Math.min(d, x - (p.x + hw)); } else { if (x + 1 > p.x - hw + E) continue; d = Math.max(d, x + 1 - (p.x - hw)); } }
        else if (axis === 1) { if (d > 0) { if (y < p.y + h - E) continue; d = Math.min(d, y - (p.y + h)); } else { if (top > p.y + E) continue; d = Math.max(d, top - p.y); } }
        else { if (d > 0) { if (z < p.z + hw - E) continue; d = Math.min(d, z - (p.z + hw)); } else { if (z + 1 > p.z - hw + E) continue; d = Math.max(d, z + 1 - (p.z - hw)); } }
      }
  if (axis === 0) p.x += d; else if (axis === 1) p.y += d; else p.z += d;
  return d;
}
function moveEntity(world, e, dx, dy, dz) {
  const ry = sweep(world, e, 1, dy);
  e.onGround = dy < 0 && Math.abs(ry - dy) > 1e-6;
  if (Math.abs(ry - dy) > 1e-6) e.vel.y = 0;
  const rx = sweep(world, e, 0, dx), rz = sweep(world, e, 2, dz);
  e.hitWall = Math.abs(rx - dx) > 1e-6 || Math.abs(rz - dz) > 1e-6;
  if (Math.abs(rx - dx) > 1e-6) e.vel.x = 0;
  if (Math.abs(rz - dz) > 1e-6) e.vel.z = 0;
}
function inWater(world, e, frac) { return LIQ[world.get(Math.floor(e.pos.x), Math.floor(e.pos.y + e.h * (frac || 0.4)), Math.floor(e.pos.z))] === 1; }
function envLight(world, x, y, z, min) { if (typeof settings !== 'undefined' && settings.fullbright) return 1; return clamp(Math.max(world.skyAt(x, y, z) ** 2 * G.dayLight, Math.pow(world.blockLightAt(x, y, z), 1.5)), min, 1); }

/* ================= GEOMETRY HELPERS ================= */
const entityMats = {};
function blockItemGeometry(id) {
  const def = BLOCKS[id];
  const pos = [], uv = [], col = [], idx = []; let n = 0;
  const addBox = (min, max, faces, isBedHalf, dir, head) => {
    for (let f = 0; f < 6; f++) {
      const F = FACE_DEF[f];
      let tile = faces[f], rot = 0;
      if (isBedHalf) { if (f === 2) { tile = TEX[head ? 'bed_top_head' : 'bed_top_foot']; rot = BED_TOP_ROT[dir]; } else if (f === 3) tile = TEX.oak_planks; else tile = TEX.bed_side; }
      for (let i = 0; i < 4; i++) {
        const c = F.corners[i];
        pos.push(min[0] + (max[0] - min[0]) * c.p[0], min[1] + (max[1] - min[1]) * c.p[1], min[2] + (max[2] - min[2]) * c.p[2]);
        let tu = c.tu, tv = isBedHalf && f !== 2 && f !== 3 ? c.p[1] * 0.5625 : c.tv;
        if (rot) { const r = rotUV(tu, tv, rot); tu = r[0]; tv = r[1]; }
        const t = tileUV(tile, tu, tv); uv.push(t[0], t[1]);
        const s = FACE_SHADE[f]; col.push(s, s, s);
      }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
    }
  };
  if (id === 130 || isBed(id)) { // bed: foot at +z, head at -z (dir 2)
    addBox([-0.5, -0.28, 0], [0.5, 0.28, 1], def ? def.faces : BLOCKS[BED0].faces, true, 2, 0);
    addBox([-0.5, -0.28, -1], [0.5, 0.28, 0], def ? def.faces : BLOCKS[BED0].faces, true, 2, 1);
  } else addBox([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5], def.faces, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}
function spriteGeometry(tile, size) { // flat 2D item: double-sided quad
  const s = size / 2; const a = tileUV(tile, 0, 0), b = tileUV(tile, 1, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-s, -s, 0, s, -s, 0, s, s, 0, -s, s, 0, -s, -s, 0, s, -s, 0, s, s, 0, -s, s, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([a[0], a[1], b[0], a[1], b[0], b[1], a[0], b[1], a[0], a[1], b[0], a[1], b[0], b[1], a[0], b[1]], 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(24).fill(1), 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]); g.computeBoundingSphere();
  return g;
}
const geoCache = new Map();
function itemGeometry(id) {
  if (geoCache.has(id)) return geoCache.get(id);
  let g; const is3D = (isBlockItem(id) && BLOCKS[id].shape !== 'cross' && BLOCKS[id].shape !== 'torch') || id === 130;
  if (is3D) g = blockItemGeometry(id);
  else g = spriteGeometry(isBlockItem(id) ? BLOCKS[id].faces[0] : ITEMS[id].tile, 1);
  g.userData = { is3D };
  geoCache.set(id, g); return g;
}

/* ---------- canvas textures for creatures ---------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; return t;
}
function noisyFill(x, w, h, col, v, seed) {
  const r = mulberry(seed || 7);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const f = 1 + (r() - 0.5) * v; x.fillStyle = `rgb(${c255(col[0] * f)},${c255(col[1] * f)},${c255(col[2] * f)})`; x.fillRect(i, j, 1, 1); }
}
const SKINS = {};
function skinSet(name, def) { // def: {color, faceDraw, w,h}
  if (SKINS[name]) return SKINS[name];
  const base = canvasTex(8, 8, (x, w, h) => noisyFill(x, w, h, def.color, def.v || 0.18, hashStr(name)));
  const face = def.face ? canvasTex(8, 8, (x, w, h) => { noisyFill(x, w, h, def.faceColor || def.color, def.v || 0.18, hashStr(name) + 1); def.face(x); }) : base;
  SKINS[name] = { base, face }; return SKINS[name];
}
function boxPart(w, h, d, skin, faceFront, pivotTop) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (pivotTop) g.translate(0, -h / 2, 0);
  const mats = [];
  for (let i = 0; i < 6; i++) mats.push(new THREE.MeshBasicMaterial({ map: (faceFront && i === 4) ? skin.face : skin.base }));
  return new THREE.Mesh(g, mats);
}
const px = (x, c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w || 1, h || 1); };

// Original player design: orange hoodie, dark jeans, brown hair
function makeHumanoid(kind) {
  const g = new THREE.Group();
  let skin, shirt, pants, head, hair;
  if (kind === 'player') {
    skin = skinSet('p_skin', { color: [224, 172, 132], v: 0.06 });
    head = skinSet('p_head', { color: [224, 172, 132], v: 0.06, face: x => { px(x, '#5a3a1e', 0, 0, 8, 2); px(x, '#5a3a1e', 0, 2, 1, 2); px(x, '#5a3a1e', 7, 2, 1, 2); px(x, '#fff', 1, 4, 2, 1); px(x, '#2a5ea8', 2, 4); px(x, '#fff', 5, 4, 2, 1); px(x, '#2a5ea8', 5, 4); px(x, '#a8664a', 3, 6, 2, 1); } });
    hair = skinSet('p_hair', { color: [90, 58, 30], v: 0.2 });
    shirt = skinSet('p_shirt', { color: [226, 112, 40], v: 0.12 });
    pants = skinSet('p_pants', { color: [46, 58, 92], v: 0.12 });
  } else if (kind === 'skeleton') { // a bony archer: off-white bones, dark sockets
    skin = skinSet('s_bone', { color: [214, 210, 196], v: 0.14 });
    head = skinSet('s_head', { color: [214, 210, 196], v: 0.12, face: x => { px(x, '#1d1a18', 1, 3, 2, 2); px(x, '#1d1a18', 5, 3, 2, 2); px(x, '#3a3430', 3, 5, 2, 1); px(x, '#3a3430', 1, 6, 6, 1); px(x, '#d6d2c4', 2, 6); px(x, '#d6d2c4', 4, 6); px(x, '#d6d2c4', 6, 6); } });
    hair = head; shirt = skinSet('s_ribs', { color: [190, 186, 172], v: 0.3 }); pants = skin;
  } else { // "Gloom": an original night creature - slate-violet skin, glowing eyes, ragged grey cloak
    skin = skinSet('g_skin', { color: [96, 92, 128], v: 0.2 });
    head = skinSet('g_head', { color: [96, 92, 128], v: 0.2, face: x => { px(x, '#d8ff6a', 1, 3, 2, 1); px(x, '#d8ff6a', 5, 3, 2, 1); px(x, '#2a2840', 2, 6, 4, 1); px(x, '#2a2840', 3, 5, 2, 1); } });
    hair = head;
    shirt = skinSet('g_cloak', { color: [70, 70, 74], v: 0.3 });
    pants = skinSet('g_pants', { color: [52, 48, 62], v: 0.25 });
  }
  const H = new THREE.Group(); H.position.y = 1.5;
  const headM = boxPart(0.5, 0.5, 0.5, head, true); headM.position.y = 0.25; H.add(headM);
  if (kind === 'player') {
    const hm = boxPart(0.54, 0.16, 0.54, hair, false); hm.position.y = 0.46; H.add(hm);
    const side = skinSet('p_head_side', { color: [224, 172, 132], v: 0.06, face: x => { px(x, '#5a3a1e', 0, 0, 8, 2); px(x, '#5a3a1e', 5, 2, 3, 2); px(x, '#c99474', 2, 4, 1, 2); }, faceColor: [224, 172, 132] });
    headM.material[0].map = side.face; headM.material[1].map = side.face; headM.material[5].map = hair.base;
  }
  const body = boxPart(kind === 'skeleton' ? 0.42 : 0.5, 0.75, kind === 'skeleton' ? 0.16 : 0.25, shirt, false); body.position.y = 1.125;
  const LW = kind === 'skeleton' ? 0.14 : 0.25;
  const mkLimb = (sk, x, y, sleeve) => { const grp = new THREE.Group(); grp.position.set(x, y, 0); const m = boxPart(LW, 0.75, LW, sk, false, true); grp.add(m); if (sleeve && kind !== 'skeleton') { const s = boxPart(0.27, 0.3, 0.27, sleeve, false, true); grp.add(s); } return grp; };
  const armR = mkLimb(skin, -0.375, 1.5, shirt), armL = mkLimb(skin, 0.375, 1.5, shirt);
  const legR = mkLimb(pants, -0.125, 0.75), legL = mkLimb(pants, 0.125, 0.75);
  g.add(H, body, armR, armL, legR, legL);
  g.userData = { head: H, armR, armL, legR, legL };
  return g;
}
function makeQuadruped(kind) {
  const g = new THREE.Group(); let body, head, leg, extra;
  if (kind === 'pig') {
    const sk = skinSet('pig', { color: [236, 160, 158], v: 0.1 });
    const hd = skinSet('pig_h', { color: [236, 160, 158], v: 0.1, face: x => { px(x, '#222', 1, 2); px(x, '#fff', 0, 2); px(x, '#222', 6, 2); px(x, '#fff', 7, 2); px(x, '#d07c80', 2, 4, 4, 3); px(x, '#7a3a3e', 3, 5); px(x, '#7a3a3e', 4, 5); } });
    body = boxPart(0.62, 0.55, 0.95, sk, false); body.position.y = 0.6;
    head = boxPart(0.5, 0.5, 0.45, hd, true); head.position.set(0, 0.75, 0.62);
    leg = sk;
  } else if (kind === 'cow') {
    const hide = skinSet('cow_b', { color: [92, 60, 38], v: 0.12, faceColor: [92, 60, 38], face: x => { px(x, '#e8e0d0', 1, 1, 3, 2); px(x, '#e8e0d0', 5, 4, 2, 3); px(x, '#e8e0d0', 0, 6, 2, 1); } });
    const hideT = { base: hide.face, face: hide.face };
    const hd = skinSet('cow_h', { color: [92, 60, 38], v: 0.1, face: x => { px(x, '#e8e0d0', 2, 0, 4, 3); px(x, '#111', 1, 3); px(x, '#fff', 0, 3); px(x, '#111', 6, 3); px(x, '#fff', 7, 3); px(x, '#d8b0a0', 2, 5, 4, 3); px(x, '#5a3a30', 3, 6); px(x, '#5a3a30', 4, 6); } });
    const horn = skinSet('cow_horn', { color: [226, 220, 200], v: 0.05 });
    body = boxPart(0.8, 0.72, 1.2, hideT, false); body.position.y = 0.95;
    head = boxPart(0.55, 0.55, 0.42, hd, true); head.position.set(0, 1.15, 0.78);
    extra = new THREE.Group(); for (const sx of [-1, 1]) { const h = boxPart(0.1, 0.18, 0.1, horn, false); h.position.set(sx * 0.3, 1.5, 0.78); extra.add(h); }
    leg = skinSet('cow_l', { color: [80, 52, 34], v: 0.12 });
  } else {
    const wool = skinSet('sheep_w', { color: [236, 234, 228], v: 0.12 });
    const hd = skinSet('sheep_h', { color: [206, 186, 164], v: 0.1, face: x => { px(x, '#fff', 1, 3); px(x, '#222', 2, 3); px(x, '#222', 5, 3); px(x, '#fff', 6, 3); px(x, '#9a7c64', 3, 5, 2, 2); } });
    const skn = skinSet('sheep_s', { color: [206, 186, 164], v: 0.1 });
    body = boxPart(0.72, 0.66, 1.05, wool, false); body.position.y = 0.78;
    head = boxPart(0.4, 0.42, 0.48, hd, true); head.position.set(0, 1.0, 0.68);
    extra = boxPart(0.48, 0.18, 0.3, wool, false); extra.position.set(0, 1.25, 0.6);
    leg = skn;
  }
  g.add(body, head); if (extra) g.add(extra);
  const legs = [];
  for (const [x, z] of [[-0.2, 0.32], [0.2, 0.32], [-0.2, -0.32], [0.2, -0.32]]) { const l = new THREE.Group(); const LH = kind === 'pig' ? 0.35 : kind === 'cow' ? 0.6 : 0.45; l.position.set(x, LH, z); l.add(boxPart(kind === 'cow' ? 0.24 : 0.2, LH, kind === 'cow' ? 0.24 : 0.2, leg, false, true)); g.add(l); legs.push(l); }
  g.userData = { legs, head };
  return g;
}

function makeSpider() { // dark brown, amber eyes, eight jointless legs
  const g = new THREE.Group();
  const hide = skinSet('sp_body', { color: [52, 42, 38], v: 0.25 });
  const hd = skinSet('sp_head', { color: [52, 42, 38], v: 0.2, face: x => { px(x, '#f2b03a', 1, 2, 2, 1); px(x, '#f2b03a', 5, 2, 2, 1); px(x, '#c98420', 2, 4); px(x, '#c98420', 5, 4); px(x, '#c98420', 0, 3); px(x, '#c98420', 7, 3); } });
  const abd = boxPart(0.85, 0.65, 0.9, hide, false); abd.position.set(0, 0.6, -0.45);
  const thx = boxPart(0.5, 0.45, 0.45, hide, false); thx.position.set(0, 0.55, 0.15);
  const head = boxPart(0.55, 0.5, 0.45, hd, true); head.position.set(0, 0.6, 0.55);
  g.add(abd, thx, head);
  const legs = [];
  const legSkin = skinSet('sp_leg', { color: [40, 32, 30], v: 0.2 });
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1, k = i % 4;
    const l = new THREE.Group(); l.position.set(side * 0.22, 0.55, 0.35 - k * 0.22);
    const m = boxPart(1.0, 0.1, 0.1, legSkin, false); m.geometry.translate(side * 0.5, 0, 0); l.add(m);
    l.rotation.z = side * -0.55; l.userData.base = (k - 1.5) * 0.35 * -side; l.rotation.y = l.userData.base;
    g.add(l); legs.push(l);
  }
  g.userData = { legs, head, spider: true };
  return g;
}
function makeBreeze() { // an original wind spirit: lavender cloud puffs with pale blue eyes
  const g = new THREE.Group();
  const cloud = skinSet('bz_cloud', { color: [214, 206, 240], v: 0.12 });
  const face = skinSet('bz_face', { color: [214, 206, 240], v: 0.1, face: x => { px(x, '#7fd6ff', 1, 3, 2, 2); px(x, '#7fd6ff', 5, 3, 2, 2); px(x, '#5a4f8a', 3, 6, 2, 1); } });
  const puff = skinSet('bz_puff', { color: [236, 232, 252], v: 0.08 });
  const core = boxPart(0.62, 0.55, 0.62, face, true); core.position.y = 1.15; g.add(core);
  const top = boxPart(0.4, 0.2, 0.4, cloud, false); top.position.y = 1.5; g.add(top);
  const orbit = new THREE.Group(); orbit.position.y = 0.95; g.add(orbit);
  for (let i = 0; i < 5; i++) { const p = boxPart(0.24, 0.2, 0.24, i % 2 ? cloud : puff, false); const a = i / 5 * Math.PI * 2; p.position.set(Math.cos(a) * 0.55, (i % 3) * 0.18 - 0.1, Math.sin(a) * 0.55); orbit.add(p); }
  const tail = new THREE.Group(); g.add(tail);
  for (let i = 0; i < 3; i++) { const p = boxPart(0.34 - i * 0.09, 0.2, 0.34 - i * 0.09, puff, false); p.position.y = 0.7 - i * 0.24; tail.add(p); }
  g.userData = { orbit, tail, breeze: true };
  return g;
}

/* ================= PROJECTILES ================= */
class Projectile {
  constructor(type, pos, vel) {
    this.type = type; this.pos = pos.clone(); this.vel = vel.clone(); this.life = type === 'arrow' ? 6 : 4; this.dead = false;
    if (type === 'arrow') { this.mesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.55), new THREE.MeshBasicMaterial({ color: 0x8a6a40 })); }
    else { this.mesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), new THREE.MeshBasicMaterial({ color: 0xeef2ff, transparent: true, opacity: 0.75 })); }
  }
  update(dt, world, game) {
    this.life -= dt; if (this.life <= 0) { this.dead = true; return; }
    if (this.type === 'arrow') this.vel.y -= 18 * dt;
    const steps = Math.ceil(this.vel.length() * dt / 0.25);
    for (let i = 0; i < steps && !this.dead; i++) {
      this.pos.addScaledVector(this.vel, dt / steps);
      const id = world.get(Math.floor(this.pos.x), Math.floor(this.pos.y), Math.floor(this.pos.z));
      if (SOLID[id] && this.pos.y - Math.floor(this.pos.y) < BLOCKS[id].height) { this.dead = true; if (this.type === 'wind') game.windBurst(this.pos); break; }
      const P = game.player;
      if (!P.dead && Math.abs(this.pos.x - P.pos.x) < P.hw + 0.15 && Math.abs(this.pos.z - P.pos.z) < P.hw + 0.15 && this.pos.y > P.pos.y && this.pos.y < P.pos.y + P.h) {
        this.dead = true;
        const l = Math.hypot(this.vel.x, this.vel.z) || 1; const push = { x: this.vel.x / l, z: this.vel.z / l };
        if (this.type === 'arrow') game.hurtPlayer(3, push); else game.windBurst(this.pos, push);
      }
    }
    this.mesh.position.copy(this.pos);
    if (this.type === 'arrow') this.mesh.lookAt(this.pos.x + this.vel.x, this.pos.y + this.vel.y, this.pos.z + this.vel.z);
    else { this.mesh.rotation.x += dt * 9; this.mesh.rotation.y += dt * 7; }
  }
}

/* ================= MOBS ================= */
const MOB_DEFS = {
  pig: { hw: 0.4, h: 0.9, hp: 10, speed: 1.6, drops: [[106, 1, 2]] },
  sheep: { hw: 0.4, h: 1.25, hp: 8, speed: 1.5, drops: [[26, 1, 1], [133, 1, 2]] },
  cow: { hw: 0.45, h: 1.4, hp: 10, speed: 1.3, drops: [[131, 1, 3]] },
  gloom: { hw: 0.3, h: 1.9, hp: 20, speed: 3.0, drops: [[108, 0, 2]], hostile: true, burns: true, dmg: 3 },
  skeleton: { hw: 0.3, h: 1.95, hp: 20, speed: 2.6, drops: [[138, 0, 2]], hostile: true, burns: true, ranged: { range: 11, cd: 2.0, proj: 'arrow' } },
  spider: { hw: 0.65, h: 0.9, hp: 16, speed: 3.8, drops: [[137, 0, 2]], hostile: true, dmg: 2, leap: true },
  breeze: { hw: 0.35, h: 1.6, hp: 30, speed: 2.4, drops: [[139, 1, 2]], hostile: true, floaty: true, ranged: { range: 13, cd: 2.6, proj: 'wind' } },
};
class Mob {
  constructor(type, x, y, z) {
    const d = MOB_DEFS[type];
    this.type = type; this.def = d; this.pos = new THREE.Vector3(x, y, z); this.vel = new THREE.Vector3();
    this.hw = d.hw; this.h = d.h; this.hp = d.hp; this.yaw = Math.random() * 6.28; this.targetYaw = this.yaw;
    this.model = type === 'gloom' || type === 'skeleton' ? makeHumanoid(type) : type === 'spider' ? makeSpider() : type === 'breeze' ? makeBreeze() : makeQuadruped(type);
    this.moveOff = 0; this.shootT = 1 + Math.random(); this.hopT = 1; this.leapT = 1; this.strafeT = 0;
    this.burning = false;
    this.walk = 0; this.wanderT = 0; this.moving = false; this.hurtT = 0; this.attackT = 0; this.dead = false; this.onGround = false;
    if (type === 'gloom' || type === 'skeleton') { this.model.userData.armR.rotation.x = -1.4; this.model.userData.armL.rotation.x = -1.4; }
  }
  bump(dir, dmg, knock) {
    if (this.hurtT > 0) return false; // invulnerable for a moment after each hit
    this.hp -= dmg; this.hurtT = 0.5;
    const l = Math.hypot(dir.x, dir.z) || 1;
    this.vel.x = dir.x / l * 7 * knock; this.vel.z = dir.z / l * 7 * knock;
    if (this.onGround) this.vel.y = 5 * knock;
    if (this.hp <= 0) this.dead = true;
    this.fleeT = 4; return true;
  }
  update(dt, world, game) {
    const P = game.player;
    const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
    this.moving = false;
    const D = this.def; this.moveOff = 0;
    if (D.hostile && game.meta.mode === 'survival' && !P.dead && dist < (this.spawnerKey ? 28 : 18)) {
      this.targetYaw = Math.atan2(dx, dz);
      if (D.ranged) {
        const R = D.ranged, pref = R.range * 0.6;
        this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = 1.5 + Math.random() * 2; this.strafeDir = Math.random() < 0.5 ? 1 : -1; }
        if (dist > R.range) { this.moving = true; }
        else if (dist < pref - 2) { this.moving = true; this.moveOff = Math.PI; }
        else { this.moving = true; this.moveOff = this.strafeDir * Math.PI / 2; }
        this.shootT -= dt;
        if (this.shootT <= 0 && dist <= R.range + 3) {
          const eye = this.pos.clone(); eye.y += this.h * 0.8; const to = new THREE.Vector3(P.pos.x, P.pos.y + 1.3, P.pos.z).sub(eye); const dd = to.length();
          const hit = world.raycast(eye, to.clone().normalize(), dd);
          if (!hit || hit.t > dd - 0.5) { game.shoot(this, R.proj, eye, to, dd); this.shootT = R.cd * (0.8 + Math.random() * 0.4); }
          else this.shootT = 0.5;
        }
      } else {
        this.moving = dist > 0.9;
        this.attackT -= dt; this.leapT -= dt;
        if (D.leap && this.onGround && dist < 4.5 && dist > 1.6 && this.leapT <= 0) { this.leapT = 2.2; this.vel.y = 6.5; this.vel.x = dx / dist * 7; this.vel.z = dz / dist * 7; }
        if (dist < 1.4 + this.hw * 0.5 && Math.abs(P.pos.y - this.pos.y) < 1.6 && this.attackT <= 0) { this.attackT = 1.0; game.hurtPlayer(D.dmg || 2, { x: dx / (dist || 1), z: dz / (dist || 1) }); }
      }
      if (D.floaty) { this.hopT -= dt; if (this.onGround && this.hopT <= 0) { this.hopT = 1.2 + Math.random() * 1.5; this.vel.y = 7.5; } }
    } else {
      this.wanderT -= dt;
      if (this.fleeT > 0) { this.fleeT -= dt; this.moving = true; if (this.wanderT <= 0) { this.targetYaw = Math.atan2(-dx, -dz) + (Math.random() - 0.5); this.wanderT = 0.8; } }
      else if (this.wanderT <= 0) { this.wanderT = 2 + Math.random() * 5; this.wanding = Math.random() < 0.55; this.targetYaw = Math.random() * Math.PI * 2; }
      else if (this.wanding) this.moving = true;
    }
    let dy = this.targetYaw - this.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * Math.min(1, dt * 6);
    const sp = this.def.speed * (this.fleeT > 0 ? 1.8 : 1);
    const wish = this.moving ? sp : 0;
    const fx = Math.sin(this.yaw + this.moveOff) * wish, fz = Math.cos(this.yaw + this.moveOff) * wish;
    const k = this.onGround ? 10 : (this.vel.y > 0 && D.leap ? 0 : 2);
    this.vel.x += (fx - this.vel.x) * Math.min(1, k * dt); this.vel.z += (fz - this.vel.z) * Math.min(1, k * dt);
    const wet = inWater(world, this, 0.5);
    if (wet) { this.vel.y += (2.5 - this.vel.y) * Math.min(1, dt * 4); }
    else this.vel.y -= (D.floaty ? 13 : 28) * dt;
    this.vel.y = Math.max(this.vel.y, -40);
    moveEntity(world, this, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt);
    if (this.hitWall && this.onGround && this.moving) this.vel.y = 8.2;
    if (this.moving) this.walk += dt * sp * 4; else this.walk *= 0.9;
    this.hurtT = Math.max(0, this.hurtT - dt);
    // model
    const m = this.model; m.position.copy(this.pos); m.rotation.y = this.yaw;
    const sw = Math.sin(this.walk) * 0.6 * (this.moving ? 1 : 0);
    const u = m.userData;
    if (u.spider) { for (let i = 0; i < 8; i++) u.legs[i].rotation.y = u.legs[i].userData.base + Math.sin(this.walk * 1.5 + i * 1.3) * 0.35 * (this.moving ? 1 : 0); }
    else if (u.breeze) { const t = performance.now() / 1000; u.orbit.rotation.y = t * 3; u.tail.rotation.y = -t * 5; u.tail.position.x = Math.sin(t * 4) * 0.05; }
    else if (u.legs) { u.legs[0].rotation.x = sw; u.legs[3].rotation.x = sw; u.legs[1].rotation.x = -sw; u.legs[2].rotation.x = -sw; }
    else { u.legR.rotation.x = sw; u.legL.rotation.x = -sw; }
    const light = envLight(world, this.pos.x, this.pos.y + 0.5, this.pos.z, 0.12); const red = this.hurtT > 0.15 || this.burning;
    m.traverse(o => { if (o.material) for (const mt of o.material) { mt.color.setRGB(light, red ? light * 0.4 : light, red ? light * 0.4 : light); } });
  }
  rayHit(o, d) { // ray vs AABB
    const min = [this.pos.x - this.hw, this.pos.y, this.pos.z - this.hw], max = [this.pos.x + this.hw, this.pos.y + this.h, this.pos.z + this.hw];
    let t0 = 0, t1 = 99; const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
    for (let i = 0; i < 3; i++) { const inv = 1 / dd[i]; let a = (min[i] - oo[i]) * inv, b = (max[i] - oo[i]) * inv; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t1 < t0) return -1; }
    return t0;
  }
}

/* ================= DROPPED ITEMS ================= */
class Drop {
  constructor(id, n, x, y, z, mat) {
    this.id = id; this.n = n; this.pos = new THREE.Vector3(x, y, z); this.vel = new THREE.Vector3((Math.random() - 0.5) * 3, 4, (Math.random() - 0.5) * 3);
    this.hw = 0.12; this.h = 0.25; this.age = 0; this.onGround = false;
    const g = itemGeometry(id);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.scale.setScalar(g.userData.is3D ? (id === 130 ? 0.2 : 0.26) : 0.4);
  }
  update(dt, world, game) {
    this.age += dt;
    if (inWater(world, this, 0.5)) this.vel.y += (1.5 - this.vel.y) * Math.min(1, dt * 3); else this.vel.y -= 20 * dt;
    this.vel.x *= Math.pow(0.05, dt); this.vel.z *= Math.pow(0.05, dt);
    moveEntity(world, this, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt);
    const l = envLight(world, this.pos.x, this.pos.y + 0.3, this.pos.z, 0.15);
    this.mesh.position.set(this.pos.x, this.pos.y + 0.2 + Math.sin(this.age * 2.5) * 0.06, this.pos.z);
    this.mesh.rotation.y = this.age * 1.6;
    this.light = l;
  }
}
