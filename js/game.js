/* ================= GAME ================= */
THREE.ColorManagement.enabled = false;
const $ = s => document.querySelector(s);
const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const Store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } },
};
const WORLDS_KEY = 'voxelia_worlds', SETTINGS_KEY = 'voxelia_settings';
const settings = Object.assign({ rd: isTouch ? 4 : 6, sens: 1, autoJump: isTouch, coords: false, hd: !isTouch, fullbright: false, fullscreen: true }, Store.get(SETTINGS_KEY) || {});
const saveSettings = () => Store.set(SETTINGS_KEY, settings);

/* ---------- audio (tiny synth) ---------- */
let AC = null, NOISE = null;
function audioInit() {
  try {
    if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); NOISE = AC.createBuffer(1, AC.sampleRate * 0.4, AC.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}
function sfx(kind, vol) {
  if (!AC) return; const t = AC.currentTime; vol = vol || 1;
  const g = AC.createGain(); g.connect(AC.destination);
  if (kind === 'pop' || kind === 'hurt' || kind === 'click') {
    const o = AC.createOscillator(); o.type = kind === 'hurt' ? 'square' : 'sine'; o.connect(g);
    const f0 = kind === 'pop' ? 520 : kind === 'click' ? 900 : 320, f1 = kind === 'pop' ? 980 : kind === 'click' ? 700 : 110, dur = kind === 'hurt' ? 0.22 : 0.08;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.09 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.start(t); o.stop(t + dur + 0.02); return;
  }
  const s = AC.createBufferSource(); s.buffer = NOISE; const f = AC.createBiquadFilter();
  const cfg = { dig: ['lowpass', 1100, 0.22, 0.13], place: ['lowpass', 700, 0.3, 0.09], step: ['lowpass', 420, 0.07, 0.06], eat: ['bandpass', 1800, 0.12, 0.1], hit: ['lowpass', 600, 0.25, 0.1] }[kind];
  f.type = cfg[0]; f.frequency.value = cfg[1] * (0.85 + Math.random() * 0.3); s.connect(f); f.connect(g);
  g.gain.setValueAtTime(cfg[2] * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + cfg[3]); s.start(t, Math.random() * 0.2); s.stop(t + cfg[3] + 0.02);
}

/* ---------- icons ---------- */
const iconCache = new Map();
function iconURL(id) {
  if (iconCache.has(id)) return iconCache.get(id);
  const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  const tileDraw = (tile) => x.drawImage(atlasCanvas, (tile % 16) * 16, ((tile / 16) | 0) * 16, 16, 16, 0, 0, 16, 16);
  const flat = (tile) => { x.setTransform(2.5, 0, 0, 2.5, 4, 4); tileDraw(tile); };
  if (id === 130) flat(TEX.bed_item);
  else if (!isBlockItem(id)) flat(ITEMS[id].tile);
  else if (BLOCKS[id].shape === 'cross' || BLOCKS[id].shape === 'torch') flat(BLOCKS[id].faces[0]);
  else {
    const f = BLOCKS[id].faces;
    const face = (t, a, b, cc, d, e, ff, dark) => { x.setTransform(a, b, cc, d, e, ff); tileDraw(t); if (dark) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(0,0,0,${dark})`; x.fillRect(0, 0, 16, 16); x.globalCompositeOperation = 'source-over'; } };
    face(f[2], 22 / 16, 11 / 16, -22 / 16, 11 / 16, 24, 2, 0);
    face(f[4], 22 / 16, 11 / 16, 0, 22 / 16, 2, 13, 0.25);
    face(f[0], 22 / 16, -11 / 16, 0, 22 / 16, 24, 24, 0.42);
  }
  const u = c.toDataURL(); iconCache.set(id, u); return u;
}
function pixIcon(rows, pal, scale) {
  const c = document.createElement('canvas'); const w = rows[0].length, h = rows.length; c.width = w; c.height = h; const x = c.getContext('2d');
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const ch = rows[j][i]; if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i, j, 1, 1); } }
  return c.toDataURL();
}
const HEART = ['.kk.kk.', 'krrkrrk', 'krwrrrk', 'krrrrrk', '.krrrk.', '..krk..', '...k...'];
const HEART_HALF = ['.kk.kk.', 'krrkeek', 'krwkeek', 'krrkeek', '.krkek.', '..kkk..', '...k...'];
const MEAT = ['....kk.', '...kwwk', '..kmmwk', '.kmMmk.', 'kmMmmk.', 'kmmmk..', '.kkk...'];
const MEAT_HALF = ['....kk.', '...keek', '..keeek', '.kmMek.', 'kmMmek.', 'kmmmk..', '.kkk...'];
const ARMOR_I = ['kk...kk', 'kmk.kmk', 'kmmkmmk', '.kmmmk.', '.kmwmk.', '.kmmmk.', '.kkkkk.'];
const ARMOR_H = ['kk...kk', 'kmk.kek', 'kmmkeek', '.kmmek.', '.kmwek.', '.kmmek.', '.kkkkk.'];
const ICONS = {
  armor: pixIcon(ARMOR_I, { k: '#222', m: '#d6d6dc', w: '#fff' }), armorHalf: pixIcon(ARMOR_H, { k: '#222', m: '#d6d6dc', w: '#fff', e: '#444' }), armorEmpty: pixIcon(ARMOR_I, { k: '#222', m: '#444', w: '#444' }),
  heart: pixIcon(HEART, { k: '#1a0a0a', r: '#e0262a', w: '#ffb0b0' }), heartHalf: pixIcon(HEART_HALF, { k: '#1a0a0a', r: '#e0262a', w: '#ffb0b0', e: '#3a1414' }),
  heartEmpty: pixIcon(HEART, { k: '#1a0a0a', r: '#3a1414', w: '#3a1414' }),
  meat: pixIcon(MEAT, { k: '#1e1208', m: '#c06a30', M: '#8a4418', w: '#f4ead8' }), meatHalf: pixIcon(MEAT_HALF, { k: '#1e1208', m: '#c06a30', M: '#8a4418', w: '#f4ead8', e: '#3a2412' }),
  meatEmpty: pixIcon(MEAT, { k: '#1e1208', m: '#3a2412', M: '#3a2412', w: '#3a2412' }),
};

/* ---------- renderer & scenes ---------- */
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 1200); camera.rotation.order = 'YXZ';
const handScene = new THREE.Scene();
const handCam = new THREE.PerspectiveCamera(70, 1, 0.01, 10);
function resize() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.hd ? 2 : 1.25));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = handCam.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); handCam.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

const atlasTex = new THREE.CanvasTexture(atlasCanvas);
atlasTex.magFilter = THREE.NearestFilter; atlasTex.minFilter = THREE.NearestFilter; atlasTex.generateMipmaps = false;
chunkUniforms.map.value = atlasTex;
const U = chunkUniforms;
const mats = {
  op: new THREE.ShaderMaterial({ uniforms: U, vertexShader: CHUNK_VS, fragmentShader: CHUNK_FS }),
  wt: new THREE.ShaderMaterial({ uniforms: { map: U.map, day: U.day, fogColor: U.fogColor, fogNear: U.fogNear, fogFar: U.fogFar, uwater: U.uwater, opacity: { value: 0.78 }, cutoff: { value: 0 } }, vertexShader: CHUNK_VS, fragmentShader: CHUNK_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
};
const entMat = () => new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });

// sky: sun, moon, stars, clouds
const skyGroup = new THREE.Group(); scene.add(skyGroup);
const sunTex = canvasTex(32, 32, (x) => { const g = x.createRadialGradient(16, 16, 2, 16, 16, 16); g.addColorStop(0, 'rgba(255,250,210,1)'); g.addColorStop(0.45, 'rgba(255,236,150,0.55)'); g.addColorStop(1, 'rgba(255,220,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); x.fillStyle = '#fffbe0'; x.fillRect(10, 10, 12, 12); x.fillStyle = '#fff2a8'; x.fillRect(11, 11, 10, 10); });
const moonTex = canvasTex(32, 32, (x) => { const g = x.createRadialGradient(16, 16, 2, 16, 16, 16); g.addColorStop(0, 'rgba(220,230,255,0.5)'); g.addColorStop(1, 'rgba(200,210,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); x.fillStyle = '#e4e8f4'; x.fillRect(11, 11, 10, 10); x.fillStyle = '#b8bfd2'; x.fillRect(13, 13, 3, 3); x.fillRect(17, 17, 2, 2); x.fillRect(18, 12, 2, 2); });
const sun = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false }));
const moon = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, depthWrite: false, fog: false }));
skyGroup.add(sun, moon);
const starGeo = new THREE.BufferGeometry(); { const a = []; const r = mulberry(5); for (let i = 0; i < 700; i++) { const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); a.push(s * Math.cos(th) * 500, Math.abs(u) * 500, s * Math.sin(th) * 500); } starGeo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); }
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
skyGroup.add(stars);
const cloudTex = canvasTex(64, 64, (x) => { const n = makeNoise(77); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const v = n.fbm2(i / 9, j / 9, 2) + 0.5 * Math.sin(i / 10.2) * 0; if (v > 0.12) { x.fillStyle = '#fff'; x.fillRect(i, j, 1, 1); } } });
cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
const cloudMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: cloudTex }, off: { value: new THREE.Vector2() }, day: U.day, fogColor: U.fogColor },
  vertexShader: `varying vec2 vUv; varying float vD; uniform vec2 off; void main(){ vUv = uv*1.0 + off; vD = length(position.xy)/512.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader: `uniform sampler2D map; uniform float day; uniform vec3 fogColor; varying vec2 vUv; varying float vD; void main(){ vec4 t = texture2D(map, vUv); if(t.a<0.5) discard; float a = (1.0 - smoothstep(0.35, 1.0, vD))*0.82; vec3 c = mix(vec3(0.95), fogColor, 0.15)*max(day,0.18); gl_FragColor = vec4(c, a);}`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const clouds = new THREE.Mesh(new THREE.PlaneGeometry(1024, 1024), cloudMat); clouds.rotation.x = -Math.PI / 2; clouds.renderOrder = 3; scene.add(clouds);

// selection outline & crack overlay
const selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
selBox.visible = false; scene.add(selBox);
const crackGeo = new THREE.BoxGeometry(1.006, 1.006, 1.006); const crackUV0 = crackGeo.attributes.uv.array.slice();
const crack = new THREE.Mesh(crackGeo, new THREE.MeshBasicMaterial({ map: atlasTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
crack.visible = false; scene.add(crack);
function setCrack(stage) { const t = TEX['crack' + stage]; const a = crackGeo.attributes.uv; for (let i = 0; i < a.count; i++) { const uv = tileUV(t, crackUV0[i * 2], crackUV0[i * 2 + 1]); a.setXY(i, uv[0], uv[1]); } a.needsUpdate = true; }

// particles
const particles = []; const partMat = new THREE.MeshBasicMaterial({ map: atlasTex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: false });
function burst(id, x, y, z) {
  const tile = BLOCKS[id] ? BLOCKS[id].faces[BLOCKS[id].shape === 'cross' ? 0 : 4] : 0;
  for (let i = 0; i < 10; i++) {
    const g = new THREE.PlaneGeometry(0.12, 0.12); const u0 = Math.random() * 0.75, v0 = Math.random() * 0.75; const a = g.attributes.uv;
    for (let k = 0; k < 4; k++) { const uv = tileUV(tile, u0 + a.getX(k) * 0.25, v0 + a.getY(k) * 0.25); a.setXY(k, uv[0], uv[1]); }
    const m = new THREE.Mesh(g, partMat); m.position.set(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6);
    scene.add(m); particles.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3 + 1, (Math.random() - 0.5) * 3), life: 0.5 + Math.random() * 0.4 });
  }
}

/* ---------- first-person arm (3D) ---------- */
const armPivot = new THREE.Group(); handScene.add(armPivot);
const armSkin = skinSet('p_skin', { color: [224, 172, 132], v: 0.06 }), armShirt = skinSet('p_shirt', { color: [226, 112, 40], v: 0.12 });
const arm = new THREE.Group(); armPivot.add(arm);
const armMesh = boxPart(0.19, 0.66, 0.19, armSkin, false); armMesh.position.y = 0.33; arm.add(armMesh);
const sleeveMesh = boxPart(0.21, 0.26, 0.21, armShirt, false); sleeveMesh.position.y = 0.13; arm.add(sleeveMesh);
const handAnchor = new THREE.Group(); handAnchor.position.set(0, 0.66, 0); arm.add(handAnchor);
const heldMat = entMat();
let heldMesh = null, heldId = -1;
function setHeld(id) {
  if (id === heldId) return; heldId = id;
  if (heldMesh) { handAnchor.remove(heldMesh); heldMesh = null; }
  armMesh.visible = true;
  if (!id) return;
  const g = itemGeometry(id); heldMesh = new THREE.Mesh(g, heldMat);
  if (g.userData.is3D) {
    if (id === 130) { heldMesh.scale.setScalar(0.3); heldMesh.position.set(0, 0.12, -0.05); heldMesh.rotation.set(0, Math.PI / 2, 0); }
    else { heldMesh.scale.setScalar(0.32); heldMesh.position.set(0.0, 0.14, -0.08); heldMesh.rotation.set(0.15, Math.PI / 4, 0); }
  } else {
    heldMesh.scale.setScalar(0.7); heldMesh.rotation.order = 'YXZ'; heldMesh.rotation.set(0, -Math.PI / 2 + 0.55, Math.PI / 4); heldMesh.position.set(0.02, 0.36, 0.0);
  }
  handAnchor.add(heldMesh);
}

/* ================= GAME STATE ================= */
const G = {
  state: 'title', meta: null, world: null, player: null, inv: [], sel: 0, mobs: [], drops: [], time: 0.03, dayLight: 1, camMode: 0,
  paused: false, invOpen: false, saveT: 0, gloomT: 0,
};
window.G = G;
const keys = {};
const joy = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
const look = { id: null, lx: 0, ly: 0 };
const press = { down: false, t0: 0, moved: false, holding: false, dist: 0 };
const btn = { jump: false, sneak: false };
let lastJumpTap = 0;
const HOLD_MS = 230;

G.armor = [null, null, null, null]; G.projectiles = []; G.spawnerState = {};
G.hurtPlayer = (...a) => hurtPlayer(...a);
function newPlayer() { return { pos: new THREE.Vector3(), vel: new THREE.Vector3(), hw: 0.3, h: 1.8, yaw: 0, pitch: 0, onGround: false, flying: false, health: 20, food: 20, exh: 0, regenT: 0, starveT: 0, fallStart: null, spawn: null, dead: false, walk: 0, stepD: 0, hurtT: 0, swing: 0, sneak: false, eatT: 0 }; }

/* ---------- inventory helpers ---------- */
function addItem(id, n) {
  const st = stackOf(id);
  for (let i = 0; i < 36 && n > 0; i++) { const s = G.inv[i]; if (s && s.id === id && s.n < st) { const k = Math.min(n, st - s.n); s.n += k; n -= k; } }
  for (let i = 0; i < 36 && n > 0; i++) { if (!G.inv[i]) { const k = Math.min(n, st); G.inv[i] = { id, n: k }; n -= k; } }
  updateHotbar(); return n;
}
function addItemFits(id) { const st = stackOf(id); return G.inv.some(s => !s || (s.id === id && s.n < st)); }
const matches = (id, want) => typeof want === 'string' ? GROUPS[want].includes(id) : id === want;
function countItem(want) { let c = 0; for (const s of G.inv) if (s && matches(s.id, want)) c += s.n; return c; }
function removeItem(want, n) { for (let i = 35; i >= 0 && n > 0; i--) { const s = G.inv[i]; if (s && matches(s.id, want)) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) G.inv[i] = null; } } updateHotbar(); }
const held = () => G.inv[G.sel];
function consumeHeld() { if (G.meta.mode === 'creative') return; const s = held(); if (!s) return; s.n--; if (s.n <= 0) G.inv[G.sel] = null; updateHotbar(); }

/* ---------- world start / save ---------- */
function findSpawn(terrain) {
  if (terrain.type === 'flat') return [0.5, 0.5];
  for (let r = 0; r < 800; r += 16) for (let a = 0; a < 8; a++) {
    const x = Math.round(Math.cos(a * 0.785) * r), z = Math.round(Math.sin(a * 0.785) * r);
    const c = terrain.column(x, z); if (c.h > SEA + 1 && c.biome !== 'mountain' && c.biome !== 'beach') return [x + 0.5, z + 0.5];
  }
  return [0.5, 0.5];
}
function startWorld(meta, opts) {
  opts = opts || {};
  if (window.goFullscreen) goFullscreen();
  audioInit();
  if (G.world) teardown();
  G.meta = meta; meta.last = Date.now(); saveWorldList(meta);
  G.world = new World(meta, scene, mats);
  const sv = Store.get('voxelia_w_' + meta.id);
  G.player = newPlayer(); G.inv = new Array(36).fill(null); G.sel = 0; G.mobs = []; G.drops = []; G.time = 0.03;
  G.armor = [null, null, null, null]; G.spawnerState = {}; G.furnaces = {}; G.furnaceOpen = null; for (const p of G.projectiles || []) scene.remove(p.mesh); G.projectiles = [];
  const P = G.player;
  if (sv) {
    if (!meta.online) for (const k in sv.edits || {}) { const arr = sv.edits[k]; const m = new Map(); for (let i = 0; i < arr.length; i += 2) m.set(arr[i], arr[i + 1]); G.world.edits.set(k, m); }
    const p = sv.p; P.pos.set(p.x, p.y, p.z); P.yaw = p.yaw; P.pitch = p.pitch; P.health = p.hp; P.food = p.food; P.flying = !!p.fly; P.spawn = p.spawn;
    G.inv = (sv.inv || []).concat(new Array(36).fill(null)).slice(0, 36); G.sel = sv.sel || 0; G.time = sv.time || 0.03;
    G.armor = (sv.armor || [null, null, null, null]).slice(0, 4); G.spawnerState = sv.spawners || {}; G.furnaces = sv.furnaces || {}; P.bedSet = !!sv.bedSet;
    P.needsY = false;
  } else {
    const [sx, sz] = findSpawn(G.world.terrain); P.pos.set(sx, 100, sz); P.needsY = true;
    if (meta.mode === 'creative') { [1, 4, 8, 7, 10, 24, 37, 9, 33].forEach((id, i) => G.inv[i] = { id, n: 1 }); }
  }
  if (opts.edits) for (const k in opts.edits) { const m = new Map(); const e = opts.edits[k]; for (const i in e) m.set(+i, e[i]); G.world.edits.set(k, m); }
  if (meta.mode === 'creative') P.health = 20;
  G.world.onEdit = (cx, cz, i, id) => { if (window.MP) MP.edit(cx, cz, i, id); };
  G.state = 'loading'; G.paused = false; G.invOpen = false;
  show('loading'); $('#loadbar').style.width = '0%';
}
function teardown() {
  if (window.MP) MP.leave();
  for (const p of G.projectiles) scene.remove(p.mesh); G.projectiles = [];
  for (const c of [...G.world.chunks.values()]) G.world.unload(c);
  for (const m of G.mobs) scene.remove(m.model); for (const d of G.drops) scene.remove(d.mesh);
  G.mobs = []; G.drops = []; G.world = null; if (playerModel) playerModel.visible = false;
}
function saveWorld() {
  if (!G.world || G.state !== 'play') return true;
  const P = G.player; const edits = {};
  if (!G.meta.online) for (const [k, m] of G.world.edits) { const a = []; for (const [i, id] of m) a.push(i, id); edits[k] = a; }
  const ok = Store.set('voxelia_w_' + G.meta.id, { p: { x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw, pitch: P.pitch, hp: P.health, food: P.food, fly: P.flying, spawn: P.spawn }, inv: G.inv, sel: G.sel, time: G.time, armor: G.armor, spawners: G.spawnerState, furnaces: G.furnaces, bedSet: P.bedSet, edits });
  G.meta.last = Date.now(); saveWorldList(G.meta);
  if (!ok) toast('Could not save — browser storage is full or blocked');
  return ok;
}
function worldList() { return Store.get(WORLDS_KEY) || []; }
function saveWorldList(meta) { const l = worldList().filter(w => w.id !== meta.id); l.unshift(meta); Store.set(WORLDS_KEY, l); }

/* ---------- models in scene ---------- */
const playerModel = makeHumanoid('player'); playerModel.visible = false; scene.add(playerModel);

/* ================= UPDATE ================= */
const tmpV = new THREE.Vector3();
function eyePos() { const P = G.player; return new THREE.Vector3(P.pos.x, P.pos.y + (P.sneak ? 1.47 : 1.62), P.pos.z); }
function lookDir() { const P = G.player; const cp = Math.cos(P.pitch); return new THREE.Vector3(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp); }
let targetPlayer = null;
let target = null, targetMob = null, breaking = null, breakCD = 0, lastAttack = 0;

function update(dt) {
  const W = G.world, P = G.player, M = G.meta, creative = M.mode === 'creative';
  W.update(P.pos.x, P.pos.z, settings.rd, 7);
  if (P.needsY) { const c = W.chunkAt(Math.floor(P.pos.x), Math.floor(P.pos.z)); if (c) { if (P.tpY == null) P.pos.y = W.hmAt(Math.floor(P.pos.x), Math.floor(P.pos.z)) + 1; else P.pos.y = P.tpY; if (!P.tpKeep) P.spawn = [P.pos.x, P.pos.y, P.pos.z]; P.needsY = false; P.tpKeep = false; P.tpY = null; } else return; }
  // spawn queued animals
  const passive = G.mobs.filter(m => !m.def.hostile).length;
  while (W.pendingMobSpawns.length) { const s = W.pendingMobSpawns.pop(); if (passive < 26 && Math.hypot(s[1] - P.pos.x, s[3] - P.pos.z) < settings.rd * 16) spawnMob(s[0], s[1], s[2], s[3]); }
  // time of day
  G.time = (G.time + dt / 900) % 1;
  const elev = Math.sin(G.time * Math.PI * 2);
  G.dayLight = clamp(elev * 2.2 + 0.55, 0.22, 1);

  if (!P.dead) movePlayer(dt);
  interact(dt);

  // mobs
  for (const m of G.mobs) {
    m.update(dt, W, G);
    m.burning = false;
    if (m.def.burns && G.dayLight > 0.7 && m.pos.y + 1 > W.hmAt(Math.floor(m.pos.x), Math.floor(m.pos.z))) { m.hp -= dt * 3; m.burning = true; if (m.hp <= 0) { m.dead = true; m.noDrop = true; } }
    if (Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) > (settings.rd + 2) * 16 || m.pos.y < -20) { m.dead = true; m.noDrop = true; m.despawned = true; }
  }
  for (const m of G.mobs.filter(m => m.dead)) {
    scene.remove(m.model);
    if (m.spawnerKey && !m.despawned) spawnerKill(m.spawnerKey, m);
    if (!m.noDrop && !creative) for (const [id, a, b] of m.def.drops) { const n = a + Math.floor(Math.random() * (b - a + 1)); if (n) spawnDrop(id, n, m.pos.x, m.pos.y + 0.5, m.pos.z); }
    if (!m.noDrop) burst(m.type === 'sheep' ? 26 : m.type === 'pig' ? 27 : 30, m.pos.x - 0.5, m.pos.y, m.pos.z - 0.5);
  }
  G.mobs = G.mobs.filter(m => !m.dead);
  if (!creative && G.dayLight < 0.35) { G.gloomT -= dt; if (G.gloomT <= 0) { G.gloomT = 3; trySpawnGloom(); } }

  // drops
  for (const d of G.drops) {
    d.update(dt, W, G); d.mesh.material.color.setScalar(d.light);
    const dist = Math.hypot(d.pos.x - P.pos.x, d.pos.y - (P.pos.y + 0.6), d.pos.z - P.pos.z);
    if (!P.dead && d.age > 0.4 && dist < 3 && dist > 0.9) { d.vel.x += (P.pos.x - d.pos.x) * dt * 30; d.vel.z += (P.pos.z - d.pos.z) * dt * 30; d.vel.y += ((P.pos.y + 0.6) - d.pos.y) * dt * 30; }
    if (!P.dead && d.age > 0.4 && dist < 1.3) {
      if (d.netKey) { // online: claim it first so only one player gets it
        if (!d.claiming && addItemFits(d.id)) { d.claiming = true; MP.claim(d).then(ok => { if (!ok) { d.claiming = false; return; } d.gone = true; const left = addItem(d.id, d.n); sfx('pop'); if (left) spawnDrop(d.id, left, G.player.pos.x, G.player.pos.y + 0.5, G.player.pos.z); }); }
      } else {
        const left = addItem(d.id, d.n);
        if (left < d.n) { sfx('pop'); d.n = left; if (!left) d.gone = true; }
      }
    }
    if (d.age > 300 || d.pos.y < -10) { d.gone = true; if (d.netKey && window.MP) MP.dropGone(d); }
  }
  for (const d of G.drops.filter(d => d.gone)) { scene.remove(d.mesh); d.mesh.material.dispose(); }
  G.drops = G.drops.filter(d => !d.gone);

  // particles
  for (const p of particles) { p.life -= dt; p.v.y -= 14 * dt; p.m.position.addScaledVector(p.v, dt); p.m.quaternion.copy(camera.quaternion); const id = W.get(Math.floor(p.m.position.x), Math.floor(p.m.position.y - 0.06), Math.floor(p.m.position.z)); if (SOLID[id]) { p.v.set(0, 0, 0); } }
  for (const p of particles) if (p.life <= 0) { scene.remove(p.m); p.m.geometry.dispose(); }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);

  // survival stats
  if (!creative && !P.dead) {
    if (P.exh >= 4) { P.exh -= 4; P.food = Math.max(0, P.food - 1); updateStats(); }
    P.exh += dt * 0.012;
    P.regenT += dt;
    if (P.food >= 18 && P.health < 20 && P.regenT > 3.5) { P.regenT = 0; P.health++; P.exh += 3; updateStats(); }
    if (P.food <= 0 && P.regenT > 4) { P.regenT = 0; if (P.health > 2) hurtPlayer(1, null, true); }
    if (P.eatT > 0) P.eatT -= dt;
  }
  P.hurtT = Math.max(0, P.hurtT - dt);
  G.waterT = (G.waterT || 0) + dt; if (G.waterT > 0.25) { G.waterT = 0; W.waterTick(400); }
  for (const p of G.projectiles) p.update(dt, W, G);
  for (const p of G.projectiles) if (p.dead) { scene.remove(p.mesh); p.mesh.geometry.dispose(); }
  G.projectiles = G.projectiles.filter(p => !p.dead);
  spawnerTick(dt);
  furnaceTick(dt);
  if (window.SMP) SMP.update(dt);
  G.saveT += dt; if (G.saveT > 25) { G.saveT = 0; saveWorld(); }
  if (window.MP) MP.update(dt);
}

// teleport: waits for the chunk to load, then puts you on the ground (or at height y)
function teleport(x, y, z) {
  const P = G.player; P.pos.set(x, y == null ? 200 : y, z); P.vel.set(0, 0, 0); P.fallStart = null;
  P.needsY = true; P.tpKeep = true; P.tpY = y == null ? null : y;
}
function spawnMob(type, x, y, z) { const m = new Mob(type, x, y, z); G.mobs.push(m); scene.add(m.model); return m; }
function spawnDrop(id, n, x, y, z, remote) { const d = new Drop(id, n, x, y, z, entMat()); G.drops.push(d); scene.add(d.mesh); if (!remote && window.MP && MP.active) MP.drop(d); return d; }
function trySpawnGloom() {
  const P = G.player, W = G.world;
  if (G.mobs.filter(m => m.def.hostile).length >= 6) return;
  const a = Math.random() * Math.PI * 2, r = 18 + Math.random() * 14;
  const x = Math.floor(P.pos.x + Math.cos(a) * r), z = Math.floor(P.pos.z + Math.sin(a) * r);
  if (!W.chunkAt(x, z)) return;
  const y = W.hmAt(x, z); const id = W.get(x, y, z);
  if (!SOLID[id] || CUT[id] || LIQ[id]) return;
  if (window.SMP && SMP.protectedAt(x, y, z)) return;
  const rr = Math.random(); spawnMob(rr < 0.4 ? 'gloom' : rr < 0.7 ? 'skeleton' : 'spider', x + 0.5, y + 1, z + 0.5);
}
/* ---------- projectiles fired by creatures ---------- */
G.shoot = function (mob, type, eye, to, dist) {
  const dir = to.clone().normalize();
  let v;
  if (type === 'arrow') { const sp = 22; v = dir.multiplyScalar(sp); v.y += 0.5 * 18 * (dist / sp); v.x += (Math.random() - 0.5) * 1.2; v.z += (Math.random() - 0.5) * 1.2; }
  else v = dir.multiplyScalar(11);
  const p = new Projectile(type, eye.clone().addScaledVector(dir.clone().normalize(), 0.6), v); G.projectiles.push(p); scene.add(p.mesh);
  sfx(type === 'arrow' ? 'click' : 'place', 0.6);
};
G.windBurst = function (pos, push) {
  const P = G.player; burst(26, pos.x - 0.5, pos.y - 0.5, pos.z - 0.5); sfx('place');
  const dx = P.pos.x - pos.x, dy = P.pos.y + 0.9 - pos.y, dz = P.pos.z - pos.z, d = Math.hypot(dx, dy, dz);
  if (d < 2.8 || push) {
    const l = Math.hypot(dx, dz) || 1, px = push ? push.x : dx / l, pz = push ? push.z : dz / l;
    P.vel.x += px * 6; P.vel.z += pz * 6; P.vel.y = Math.max(P.vel.y, 10); P.fallStart = null;
    if (push) hurtPlayer(1);
  }
};
/* ---------- trial spawners ---------- */
const LOOT = [[143, 1, 1, 6], [144, 1, 1, 4], [145, 1, 1, 5], [146, 1, 1, 6], [118, 1, 1, 4], [119, 1, 1, 4], [121, 1, 1, 4], [120, 1, 1, 3], [102, 2, 5, 10], [141, 1, 3, 4], [104, 1, 2, 3], [140, 1, 1, 2], [109, 2, 4, 6], [107, 2, 4, 5]];
const LOOT_W = LOOT.reduce((a, l) => a + l[3], 0);
function spawnerType(sp) { return ['skeleton', 'spider', 'breeze'][hash32(G.meta.seed, sp.x, sp.y, sp.z) % 3]; }
/* ---------- furnaces ---------- */
function furnaceAt(k) { return G.furnaces[k] || (G.furnaces[k] = { s: [null, null, null], burn: 0, burnMax: 0, prog: 0 }); }
function furnaceTick(dt) {
  for (const k in G.furnaces) {
    const f = G.furnaces[k], [inp, fuel, out] = f.s;
    const res = inp && SMELT[inp.id];
    const canOut = res && (!out || (out.id === res && out.n < stackOf(res)));
    if (f.burn <= 0 && canOut && fuel && FUEL[fuel.id]) { f.burn = f.burnMax = FUEL[fuel.id]; fuel.n--; if (!fuel.n) f.s[1] = null; }
    if (f.burn > 0) f.burn -= dt;
    if (f.burn > 0 && canOut) {
      f.prog += dt / 5;
      if (f.prog >= 1) { f.prog = 0; inp.n--; if (!inp.n) f.s[0] = null; if (out) out.n++; else f.s[2] = { id: res, n: 1 }; }
    } else if (!canOut) f.prog = 0;
    if (G.furnaceOpen === k) drawFurnace();
  }
}
function drawFurnace() {
  const f = G.furnaces[G.furnaceOpen]; if (!f) return;
  ['in', 'fuel', 'out'].forEach((nm, i) => { const el = $('#f_' + nm), it = f.s[i]; el.innerHTML = it ? `<img src="${iconURL(it.id)}" alt=""><span class="n">${it.n > 1 ? it.n : ''}</span>` : ''; el.title = it ? labelOf(it.id) : ['Item to smelt or cook', 'Fuel: coal, wood, planks…', 'Result'][i]; });
  $('#f_flame').style.height = (f.burnMax ? Math.max(0, f.burn / f.burnMax) * 100 : 0) + '%';
  $('#f_arrow').style.width = Math.round(f.prog * 100) + '%';
}
function furnaceTap(i, one) {
  const f = G.furnaces[G.furnaceOpen]; if (!f) return;
  if (i === 2) { // result: take it
    const o = f.s[2]; if (!o) return;
    if (!G.cursor) { G.cursor = o; f.s[2] = null; } else if (G.cursor.id === o.id && G.cursor.n + o.n <= stackOf(o.id)) { G.cursor.n += o.n; f.s[2] = null; }
  } else {
    const c = G.cursor;
    if (c && i === 0 && !SMELT[c.id]) { toast("That can't be smelted or cooked"); return; }
    if (c && i === 1 && !FUEL[c.id]) { toast("That doesn't burn"); return; }
    placeInto(f.s, i, one, false);
  }
  sfx('click'); drawFurnace(); renderInv();
}
function spawnerTick(dt) {
  if (G.meta.mode !== 'survival') return;
  const P = G.player, W = G.world;
  for (const [k, sp] of W.spawners) {
    const st = G.spawnerState[k] || (G.spawnerState[k] = { killed: 0, need: 0, cool: 0 });
    if (st.cool > 0) { st.cool -= dt; if (st.cool <= 0) { st.cool = 0; st.killed = 0; st.need = 0; if (W.get(sp.x, sp.y, sp.z) === 77) W.set(sp.x, sp.y, sp.z, 76); } continue; }
    if (W.get(sp.x, sp.y, sp.z) !== 76) continue;
    const d = Math.hypot(P.pos.x - sp.x - 0.5, P.pos.z - sp.z - 0.5);
    if (P.dead || d > 14 || Math.abs(P.pos.y - sp.y) > 8) continue;
    const type = spawnerType(sp);
    if (!st.need) { st.need = type === 'breeze' ? 3 : 6; st.killed = 0; toast(`A trial spawner wakes up: ${st.need} ${type}s to defeat!`); }
    const alive = G.mobs.filter(m => m.spawnerKey === k).length;
    st.spawnT = (st.spawnT || 0) - dt;
    if (alive < (type === 'breeze' ? 1 : 2) && st.need - st.killed - alive > 0 && st.spawnT <= 0) {
      for (let tries = 0; tries < 12; tries++) {
        const x = sp.x + Math.round((Math.random() - 0.5) * 6), z = sp.z + Math.round((Math.random() - 0.5) * 6);
        let y = -1; for (let yy = sp.y + 2; yy >= sp.y - 3; yy--) if (!SOLID[W.get(x, yy, z)] && !SOLID[W.get(x, yy + 1, z)] && SOLID[W.get(x, yy - 1, z)]) { y = yy; break; }
        if (y < 0 || (x === sp.x && z === sp.z)) continue;
        const m = spawnMob(type, x + 0.5, y, z + 0.5); m.spawnerKey = k; burst(26, x, y, z); sfx('pop');
        break;
      }
      st.spawnT = 2.5;
    }
  }
}
function spawnerKill(k, m) {
  const st = G.spawnerState[k]; const sp = G.world.spawners.get(k); if (!st || !sp || !st.need) return;
  st.killed++;
  if (st.killed < st.need) { toast(`Trial: ${st.killed} / ${st.need}`); return; }
  const rolls = 2 + (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < rolls; i++) {
    let r = Math.random() * LOOT_W, pick = LOOT[0]; for (const l of LOOT) { r -= l[3]; if (r <= 0) { pick = l; break; } }
    const n = pick[1] + Math.floor(Math.random() * (pick[2] - pick[1] + 1));
    const d = spawnDrop(pick[0], n, sp.x + 0.5, sp.y + 1.2, sp.z + 0.5); d.vel.set((Math.random() - 0.5) * 3, 6, (Math.random() - 0.5) * 3);
  }
  st.need = 0; st.killed = 0; st.cool = 600;
  G.world.set(sp.x, sp.y, sp.z, 77);
  burst(74, sp.x, sp.y, sp.z); sfx('pop'); toast('Trial complete! The spawner drops its reward.');
}
function armorPoints() { let a = 0; for (const s of G.armor) if (s && ITEMS[s.id]) a += ITEMS[s.id].pts || 0; return a; }
function hurtPlayer(dmg, push, raw) {
  const P = G.player; if (G.meta.mode === 'creative' || P.dead) return;
  if (!raw) dmg = Math.max(0.5, dmg * (1 - Math.min(20, armorPoints()) * 0.04)); dmg = Math.round(dmg * 2) / 2;
  P.health = Math.max(0, P.health - dmg); P.hurtT = 0.4; sfx('hurt');
  if (push) { P.vel.x += push.x * 7; P.vel.z += push.z * 7; P.vel.y = 5; }
  $('#hurt').classList.remove('on'); void $('#hurt').offsetWidth; $('#hurt').classList.add('on');
  updateStats();
  if (P.health <= 0) die();
}
function die() {
  const P = G.player; P.dead = true; if (window.SMP) SMP.onDeath(); returnCursor(); returnCraftGrid();
  for (let i = 0; i < 36; i++) { const s = G.inv[i]; if (s) { spawnDrop(s.id, s.n, P.pos.x, P.pos.y + 1, P.pos.z); G.inv[i] = null; } }
  for (let i = 0; i < 4; i++) { const s = G.armor[i]; if (s) { spawnDrop(s.id, 1, P.pos.x, P.pos.y + 1, P.pos.z); G.armor[i] = null; } }
  updateHotbar(); releaseLock(); show('death');
}
function respawn() {
  const P = G.player; P.dead = false; P.health = 20; P.food = 20; P.exh = 0; P.vel.set(0, 0, 0); P.fallStart = null;
  const s = (window.SMP && SMP.on() && !P.bedSet) ? SMP.spawnPos() : (P.spawn || [0.5, 80, 0.5]); P.pos.set(s[0], s[1], s[2]);
  if (G.world.get(Math.floor(s[0]), Math.floor(s[1]), Math.floor(s[2])) !== 0 || G.world.get(Math.floor(s[0]), Math.floor(s[1]) + 1, Math.floor(s[2])) !== 0) P.pos.y = G.world.hmAt(Math.floor(s[0]), Math.floor(s[2])) + 1;
  updateStats(); show('hud');
}

function hasGround(x, z, P) { return overlapsSolid(G.world, x - P.hw, P.pos.y - 0.55, z - P.hw, x + P.hw, P.pos.y + 0.01, z + P.hw); }
function movePlayer(dt) {
  const P = G.player, W = G.world, creative = G.meta.mode === 'creative';
  let mx = 0, mz = 0;
  if (keys.KeyW || keys.ArrowUp) mz += 1; if (keys.KeyS || keys.ArrowDown) mz -= 1; if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (joy.id !== null) { mx += joy.x; mz += -joy.y; }
  const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  const jumpHeld = keys.Space || btn.jump, sneakHeld = keys.ShiftLeft || keys.ShiftRight || btn.sneak;
  P.sneak = sneakHeld && !P.flying; P.h = P.sneak ? 1.5 : 1.8;
  const wet = inWater(W, P, 0.3), eyeWet = LIQ[W.get(Math.floor(P.pos.x), Math.floor(P.pos.y + 1.62), Math.floor(P.pos.z))] === 1;
  const sprint = !P.sneak && mz > 0.6 && (keys.ControlLeft || (joy.id !== null && Math.hypot(joy.x, joy.y) > 0.97)) && (creative || P.food > 6);
  let sp = P.flying ? (sprint ? 20 : 10.9) : P.sneak ? 1.35 : sprint ? 5.6 : 4.3;
  if (wet && !P.flying) sp *= 0.55;
  if (P.eatT > 0) sp *= 0.4;
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const wx = (-sy * mz + cy * mx) * sp, wz = (-cy * mz - sy * mx) * sp;
  const k = (P.onGround || P.flying) ? 14 : wet ? 6 : 2.5;
  P.vel.x += (wx - P.vel.x) * Math.min(1, k * dt); P.vel.z += (wz - P.vel.z) * Math.min(1, k * dt);
  if (P.flying) { const t = ((jumpHeld ? 1 : 0) - (sneakHeld ? 1 : 0)) * 8; P.vel.y += (t - P.vel.y) * Math.min(1, 10 * dt); }
  else if (wet) { if (jumpHeld) { P.vel.y += (3.6 - P.vel.y) * Math.min(1, 8 * dt); if (P.hitWall && ml > 0.1) P.vel.y = 8.2; } else P.vel.y = Math.max(P.vel.y - 10 * dt, -2.6); }
  else { P.vel.y -= 32 * dt; if (jumpHeld && P.onGround) { P.vel.y = 8.7; P.exh += sprint ? 0.2 : 0.05; } }
  P.vel.y = Math.max(P.vel.y, -60);
  let dx = P.vel.x * dt, dz = P.vel.z * dt;
  if (P.sneak && P.onGround) { if (!hasGround(P.pos.x + dx, P.pos.z, P)) { dx = 0; P.vel.x = 0; } if (!hasGround(P.pos.x + dx, P.pos.z + dz, P)) { dz = 0; P.vel.z = 0; } }
  const wasGround = P.onGround, y0 = P.pos.y;
  const px0 = P.pos.x, pz0 = P.pos.z;
  moveEntity(W, P, dx, P.vel.y * dt, dz);
  // auto-jump
  if (settings.autoJump && P.hitWall && (P.onGround || wasGround) && ml > 0.1 && !P.sneak && !P.flying && !wet) {
    const fx = Math.sign(dx) * 0.4, fz = Math.sign(dz) * 0.4;
    if (!overlapsSolid(W, P.pos.x - P.hw + fx, P.pos.y + 1.05, P.pos.z - P.hw + fz, P.pos.x + P.hw + fx, P.pos.y + 1.05 + P.h, P.pos.z + P.hw + fz)) P.vel.y = 8.7;
  }
  if (P.flying && P.onGround && !jumpHeld) P.flying = false;
  // fall damage
  if (P.onGround || wet || P.flying) {
    if (P.fallStart !== null && P.onGround && !wet && !P.flying) { const d = P.fallStart - P.pos.y; if (d > 3.4) hurtPlayer(Math.floor(d - 3), null, true); }
    P.fallStart = null;
  } else if (P.vel.y < 0 && P.fallStart === null) P.fallStart = P.pos.y;
  // walking
  const moved = Math.hypot(P.pos.x - px0, P.pos.z - pz0);
  if (P.onGround) { P.walk += moved; P.stepD += moved; if (P.stepD > 1.7) { P.stepD = 0; sfx('step', 0.8); } P.exh += moved * (sprint ? 0.1 : 0.01); }
  P.moving = moved > 0.001 && P.onGround;
  if (P.pos.y < -30) hurtPlayer(20);
  P.eyeWet = eyeWet;
}

function blockBreakTime(id) {
  const d = BLOCKS[id]; if (d.hardness < 0) return Infinity; if (d.hardness === 0) return 0.05;
  const h = held(); const it = h && ITEMS[h.id];
  const right = d.tool && it && it.tool === d.tool;
  const harvest = d.tier === 0 || (right && it.tier >= d.tier);
  const speed = right ? it.speed : 1;
  return d.hardness * (harvest ? 1.5 : 5) / speed;
}
function canHarvest(id) { const d = BLOCKS[id]; if (d.tier === 0) return true; const h = held(); const it = h && ITEMS[h.id]; return !!(it && it.tool === d.tool && it.tier >= d.tier); }

function interact(dt) {
  const P = G.player, W = G.world, creative = G.meta.mode === 'creative';
  breakCD -= dt;
  const eye = eyePos(), dir = lookDir();
  target = P.dead ? null : W.raycast(eye, dir, creative ? 6 : 5);
  targetMob = null; let best = target ? target.t : 4;
  if (!P.dead) for (const m of G.mobs) { const t = m.rayHit(eye, dir); if (t >= 0 && t < Math.min(best, 3.6)) { best = t; targetMob = m; } }
  targetPlayer = null;
  if (!P.dead && window.MP && MP.active) { const hp = MP.rayPlayers(eye, dir); if (hp && hp.t < Math.min(best, 3.6)) { best = hp.t; targetPlayer = hp; targetMob = null; } }
  if (window.SMP) SMP.aim(eye, dir, target ? target.t : 5);
  if (target && !targetMob && !targetPlayer) {
    const d = BLOCKS[target.id]; selBox.visible = true;
    if (d.shape === 'torch') { selBox.scale.set(0.3, 0.65, 0.3); const o = target.id >= 68 ? WALL_TORCH_DIR[target.id - 68] : [0, 0]; selBox.position.set(target.x + 0.5 + o[0] * 0.36, target.y + (target.id >= 68 ? 0.52 : 0.32), target.z + 0.5 + o[1] * 0.36); }
    else if (d.shape === 'cross') { selBox.scale.set(0.7, 0.85, 0.7); selBox.position.set(target.x + 0.5, target.y + 0.425, target.z + 0.5); }
    else { selBox.scale.set(1, d.height, 1); selBox.position.set(target.x + 0.5, target.y + d.height / 2, target.z + 0.5); }
  } else selBox.visible = false;
  if (press.down && !press.moved && performance.now() - press.t0 > HOLD_MS) press.holding = true;
  if (press.down && press.holding && !P.dead && !G.paused && !G.invOpen) {
    if (window.SMP && SMP.targetNPC) { breaking = null; }
    else if (targetPlayer) { if (attackCharge() >= 1) attackPlayer(targetPlayer); breaking = null; }
    else if (targetMob) { if (attackCharge() >= 1) attackMob(targetMob); breaking = null; }
    else if (target && window.SMP && !SMP.canBuild(target.x, target.y, target.z)) { breaking = null; if (!G.protMsgT || performance.now() - G.protMsgT > 2000) { G.protMsgT = performance.now(); toast('This area is protected'); } }
    else if (target) {
      if (creative) { if (breakCD <= 0) { breakBlock(target); breakCD = 0.24; } breaking = null; }
      else if (breakCD <= 0) {
        if (!breaking || breaking.x !== target.x || breaking.y !== target.y || breaking.z !== target.z) breaking = { x: target.x, y: target.y, z: target.z, id: target.id, p: 0, snd: 0 };
        const bt = blockBreakTime(target.id);
        breaking.p += dt / bt; breaking.snd -= dt;
        if (breaking.snd <= 0) { breaking.snd = 0.24; sfx('dig', 0.7); }
        if (P.swing <= 0) P.swing = 1;
        if (breaking.p >= 1) { breakBlock(target); breaking = null; breakCD = 0.2; P.exh += 0.005; }
      }
    } else breaking = null;
  } else breaking = null;
  if (breaking && breaking.p > 0) { crack.visible = true; crack.position.set(breaking.x + 0.5, breaking.y + 0.5, breaking.z + 0.5); setCrack(Math.min(9, Math.floor(breaking.p * 10))); const h = BLOCKS[breaking.id].height; crack.scale.set(1, h, 1); crack.position.y = breaking.y + h / 2; }
  else crack.visible = false;
}
function attackCooldown() { const h = held(); const it = h && ITEMS[h.id]; return (it && it.cd) || 0.4; }
function attackCharge() { return Math.min(1, (performance.now() - lastAttack) / 1000 / attackCooldown()); }
function W_ID(m) { const id = G.world.get(Math.floor(m.pos.x), Math.floor(m.pos.y - 0.5), Math.floor(m.pos.z)); return id || 3; }
function attackPlayer(tp) {
  const P = G.player;
  if (window.SMP && SMP.noPvP(P.pos, MP.others.get(tp.uid) && MP.others.get(tp.uid).pos)) { toast('PvP is off in this area'); return; } const h = held(); const it = h && ITEMS[h.id];
  const c = attackCharge(); lastAttack = performance.now(); P.swing = 1;
  let dmg = (it && it.damage ? it.damage : 1) * (0.2 + 0.8 * c * c);
  if (it && it.tool === 'mace' && P.fallStart !== null && !P.onGround) {
    const fall = P.fallStart - P.pos.y;
    if (fall > 1.5) { dmg += 4 * Math.min(fall, 3) + 2 * clamp(fall - 3, 0, 5) + Math.max(0, fall - 8); P.fallStart = null; P.vel.y = 4; sfx('dig', 1.5); toast('Smash! ' + Math.round(dmg) + ' damage'); }
  }
  const d = lookDir(), l = Math.hypot(d.x, d.z) || 1, k = c > 0.85 ? 1 : 0.3;
  MP.hit(tp, Math.round(dmg * 2) / 2, d.x / l * k, d.z / l * k); sfx('hit', c > 0.85 ? 1 : 0.5); P.exh += 0.1;
}
function attackMob(m) {
  const P = G.player; const h = held(); const it = h && ITEMS[h.id];
  const c = attackCharge(); lastAttack = performance.now(); P.swing = 1;
  const base = it && it.damage ? it.damage : 1;
  let dmg = base * (0.2 + 0.8 * c * c);            // weak hits if you spam
  if (it && it.tool === 'mace' && P.fallStart !== null && !P.onGround) {
    const fall = P.fallStart - P.pos.y;
    if (fall > 1.5) { // smash: the higher you fall, the harder you hit, and you take no fall damage
      dmg += 4 * Math.min(fall, 3) + 2 * clamp(fall - 3, 0, 5) + Math.max(0, fall - 8);
      P.fallStart = null; P.vel.y = 4;
      for (const o of G.mobs) if (o !== m && o.pos.distanceTo(m.pos) < 3.5) { const dir = o.pos.clone().sub(m.pos); o.bump(dir, 0, 1); }
      burst(W_ID(m), m.pos.x - 0.5, m.pos.y - 0.5, m.pos.z - 0.5); sfx('dig', 1.5); sfx('hit', 1.5);
      toast('Smash! ' + Math.round(dmg) + ' damage');
    }
  }
  if (m.bump(lookDir(), dmg, c > 0.85 ? 1 : 0.3)) { sfx('hit', c > 0.85 ? 1 : 0.5); P.exh += 0.1; }
}
function breakBlock(t) {
  const W = G.world, creative = G.meta.mode === 'creative';
  if (window.SMP && !SMP.canBuild(t.x, t.y, t.z)) { toast('This area is protected'); return; }
  const id = W.get(t.x, t.y, t.z); if (!id || BLOCKS[id].hardness < 0) return;
  const harvest = canHarvest(id);
  W.set(t.x, t.y, t.z, 0); burst(id, t.x, t.y, t.z); sfx('dig'); G.player.swing = 1;
  if (isFurnace(id)) { const k = t.x + ',' + t.y + ',' + t.z, f = G.furnaces[k]; if (f) { for (const it of f.s) if (it) spawnDrop(it.id, it.n, t.x + 0.5, t.y + 0.5, t.z + 0.5); delete G.furnaces[k]; } }
  if (isBed(id)) { const dir = (id - BED0) >> 1, head = (id - BED0) & 1, v = BED_DIRS[dir], s = head ? -1 : 1; const ox = t.x + v[0] * s, oz = t.z + v[1] * s; if (isBed(W.get(ox, t.y, oz))) W.set(ox, t.y, oz, 0); }
  const above = W.get(t.x, t.y + 1, t.z);
  for (const [i, [dx, dz]] of WALL_TORCH_DIR.entries()) { const tx = t.x - dx, tz = t.z - dz; if (G.world.get(tx, t.y, tz) === 68 + i) { G.world.set(tx, t.y, tz, 0); if (!creative) spawnDrop(58, 1, tx + 0.5, t.y + 0.5, tz + 0.5); } }
  if (BLOCKS[above].shape === 'cross' || above === 23 || above === 58) { W.set(t.x, t.y + 1, t.z, 0); if (!creative && BLOCKS[above].drop) spawnDrop(BLOCKS[above].drop, 1, t.x + 0.5, t.y + 1.3, t.z + 0.5); }
  if (creative) return;
  let drop = BLOCKS[id].drop;
  if (id === 9 && Math.random() < 0.06) spawnDrop(105, 1, t.x + 0.5, t.y + 0.3, t.z + 0.5);
  if (id === 32 && Math.random() < 0.04) spawnDrop(109, 1, t.x + 0.5, t.y + 0.3, t.z + 0.5);
  if (drop && harvest) spawnDrop(drop, 1, t.x + 0.5, t.y + 0.3, t.z + 0.5);
}
function useAction() {
  const P = G.player, W = G.world, creative = G.meta.mode === 'creative';
  if (P.dead) return;
  if (window.SMP && SMP.useNPC()) return;
  if (targetPlayer) { attackPlayer(targetPlayer); return; }
  if (targetMob) { attackMob(targetMob); return; }
  const h = held(); const it = h && ITEMS[h.id];
  if (target && isBed(target.id)) { trySleep(target); return; }
  if (window.SMP && SMP.use(target)) return;
  if (target && target.id === 25 && !(P.sneak)) { openInv(true); return; }
  if (target && isFurnace(target.id) && !P.sneak) { const k = target.x + ',' + target.y + ',' + target.z; furnaceAt(k); openInv(false, k); return; }
  if (h && target && (isBlockItem(h.id) || h.id === 130 || h.id === 135 || h.id === 136) && window.SMP && !SMP.canBuild(target.x + target.n[0], target.y + target.n[1], target.z + target.n[2])) { toast('This area is protected'); return; }
  if (h && h.id === 135) {
    const wh = W.raycast(eyePos(), lookDir(), 5, true);
    if (wh && wh.id === 11) { W.set(wh.x, wh.y, wh.z, 0); if (!creative) { if (h.n > 1) { h.n--; if (addItem(136, 1)) spawnDrop(136, 1, P.pos.x, P.pos.y + 1, P.pos.z); } else G.inv[G.sel] = { id: 136, n: 1 }; updateHotbar(); } sfx('pop'); P.swing = 1; }
    return;
  }
  if (h && h.id === 136) {
    if (!target) return;
    let x = target.x + target.n[0], y = target.y + target.n[1], z = target.z + target.n[2];
    if (REPLACEABLE(target.id) && target.id !== 0) { x = target.x; y = target.y; z = target.z; }
    if (!REPLACEABLE(W.get(x, y, z))) return;
    W.set(x, y, z, 11); if (!creative) { G.inv[G.sel] = { id: 135, n: 1 }; updateHotbar(); } sfx('place'); P.swing = 1; return;
  }
  if (it && it.armor !== undefined) { const old = G.armor[it.armor]; G.armor[it.armor] = { id: h.id, n: 1 }; G.inv[G.sel] = old; updateHotbar(); updateStats(true); sfx('place'); toast('Equipped ' + it.label); return; }
  if (it && it.food) {
    if (creative || P.food >= 20) { toast(creative ? 'No need to eat in Creative' : "You're full"); return; }
    P.food = Math.min(20, P.food + it.food); P.eatT = 0.4; consumeHeld(); sfx('eat'); setTimeout(() => sfx('eat'), 150); updateStats(); P.swing = 1; return;
  }
  if (!h || !target) return;
  const placeId = h.id === 130 ? 'bed' : isBlockItem(h.id) ? h.id : 0;
  if (!placeId) return;
  let x = target.x + target.n[0], y = target.y + target.n[1], z = target.z + target.n[2];
  if (REPLACEABLE(target.id) && target.id !== 0 && !LIQ[target.id]) { x = target.x; y = target.y; z = target.z; }
  if (y < 1 || y >= CH - 1 || !REPLACEABLE(W.get(x, y, z))) return;
  const below = W.get(x, y - 1, z);
  if (placeId === 'bed') {
    const f = lookDir(); let d; if (Math.abs(f.x) > Math.abs(f.z)) d = f.x > 0 ? 3 : 1; else d = f.z > 0 ? 0 : 2;
    const hx = x + BED_DIRS[d][0], hz = z + BED_DIRS[d][1];
    if (!REPLACEABLE(W.get(hx, y, hz)) || !SOLID[below] || !SOLID[W.get(hx, y - 1, hz)]) { toast('Not enough room for a bed'); return; }
    if (bodyOverlap(x, y, z) || bodyOverlap(hx, y, hz)) return;
    W.set(x, y, z, BED0 + d * 2); W.set(hx, y, hz, BED0 + d * 2 + 1);
  } else {
    const def = BLOCKS[placeId];
    if (def.shape === 'cross' && ![1, 2, 17, 5].includes(below)) return;
    if (placeId === 58) {
      const n = target.n;
      if (n[1] === -1) return;
      if (n[1] === 0) { const k = WALL_TORCH_DIR.findIndex(([a, b]) => a === -n[0] && b === -n[2]); if (!SOLID[target.id] || CUT[target.id]) return; W.set(x, y, z, 68 + k); consumeHeld(); sfx('place'); P.swing = 1; return; }
      if (!SOLID[below] || CUT[below]) return;
    }
    if (placeId === 23 && below !== 5 && below !== 23) return;
    if (def.solid && bodyOverlap(x, y, z)) return;
    if (placeId === 78) { const f = lookDir(); const d = Math.abs(f.x) > Math.abs(f.z) ? (f.x > 0 ? 1 : 3) : (f.z > 0 ? 2 : 0); W.set(x, y, z, 78 + d); }
    else W.set(x, y, z, placeId);
  }
  consumeHeld(); sfx('place'); P.swing = 1;
}
function bodyOverlap(x, y, z) {
  const P = G.player; const o = (e) => x < e.pos.x + e.hw && x + 1 > e.pos.x - e.hw && y < e.pos.y + e.h && y + 1 > e.pos.y && z < e.pos.z + e.hw && z + 1 > e.pos.z - e.hw;
  if (o(P)) return true; for (const m of G.mobs) if (o(m)) return true; return false;
}
function trySleep(t) {
  const P = G.player;
  if (G.dayLight > 0.45) { P.spawn = [t.x + 0.5, t.y + 1, t.z + 0.5]; toast('Respawn point set. You can only sleep at night'); return; }
  if (G.mobs.some(m => m.def.hostile && m.pos.distanceTo(P.pos) < 9)) { toast('You may not rest now, there are monsters nearby'); return; }
  P.spawn = [t.x + 0.5, t.y + 1, t.z + 0.5]; P.bedSet = true;
  const f = $('#sleep'); f.classList.add('on'); G.sleeping = true;
  setTimeout(() => { G.time = 0.02; for (const m of G.mobs) if (m.def.hostile) { m.dead = true; m.noDrop = true; } toast('Good morning! Respawn point set'); saveWorld(); }, 1400);
  setTimeout(() => { f.classList.remove('on'); G.sleeping = false; }, 2200);
}

/* ================= RENDER ================= */
const SKY_DAY = new THREE.Color(0.53, 0.72, 1.0), SKY_NIGHT = new THREE.Color(0.02, 0.03, 0.08), SKY_DUSK = new THREE.Color(0.95, 0.52, 0.28);
const skyCol = new THREE.Color();
function render(dt) {
  renderer.clear();
  if (G.state !== 'play' && G.state !== 'loading') { renderer.setClearColor(0x000000); return; }
  const P = G.player;
  const elev = Math.sin(G.time * Math.PI * 2);
  skyCol.copy(SKY_NIGHT).lerp(SKY_DAY, clamp(elev * 2 + 0.45, 0, 1));
  const dusk = Math.max(0, 1 - Math.abs(elev) * 4.5) * 0.6; skyCol.lerp(SKY_DUSK, dusk);
  U.day.value = G.dayLight; U.fullbright.value = settings.fullbright ? 1 : 0;
  const R = settings.rd * 16;
  if (P.eyeWet) { U.fogColor.value.setRGB(0.05, 0.12, 0.35).multiplyScalar(0.4 + G.dayLight * 0.6); U.fogNear.value = 1; U.fogFar.value = 18; U.uwater.value = 0.6; }
  else { U.fogColor.value.copy(skyCol); U.fogNear.value = R * 0.55; U.fogFar.value = R * 0.95; U.uwater.value = 0; }
  renderer.setClearColor(U.fogColor.value);
  // camera
  const eye = eyePos();
  const bob = G.camMode === 0 && P.moving ? Math.sin(P.walk * 2.2) * 0.04 : 0;
  camera.rotation.set(P.pitch, P.yaw, 0);
  if (G.camMode === 0) { camera.position.set(eye.x, eye.y + Math.abs(bob), eye.z); }
  else {
    const d = lookDir().multiplyScalar(G.camMode === 1 ? -1 : 1);
    let dist = 4; for (let s = 0.2; s <= 4; s += 0.1) { const p = eye.clone().addScaledVector(d, s); if (OPQ[G.world.get(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))]) { dist = s - 0.25; break; } }
    camera.position.copy(eye).addScaledVector(d, Math.max(0.3, dist));
    if (G.camMode === 2) camera.rotation.set(-P.pitch, P.yaw + Math.PI, 0);
  }
  camera.fov = 72 + (P.flying && Math.hypot(P.vel.x, P.vel.z) > 12 ? 8 : 0); camera.updateProjectionMatrix();
  // sky objects
  skyGroup.position.copy(camera.position);
  const a = G.time * Math.PI * 2;
  sun.position.set(Math.cos(a) * 400, Math.sin(a) * 400, 60); sun.lookAt(camera.position);
  moon.position.set(-Math.cos(a) * 400, -Math.sin(a) * 400, -60); moon.lookAt(camera.position);
  stars.material.opacity = clamp(-elev * 3, 0, 1); stars.visible = stars.material.opacity > 0.01;
  sun.visible = !P.eyeWet; moon.visible = !P.eyeWet;
  clouds.position.set(camera.position.x, 120, camera.position.z);
  cloudMat.uniforms.off.value.set((camera.position.x + performance.now() / 1000 * 1.5) / 1024, -camera.position.z / 1024);
  // player model (third person)
  playerModel.visible = G.camMode !== 0 && !P.dead;
  if (playerModel.visible) {
    playerModel.position.set(P.pos.x, P.pos.y - (P.sneak ? 0.15 : 0), P.pos.z); playerModel.rotation.y = P.yaw + Math.PI;
    const u = playerModel.userData; u.head.rotation.x = -P.pitch * 0.8; const sw = P.moving ? Math.sin(P.walk * 2.2) * 0.7 : 0;
    u.legR.rotation.x = sw; u.legL.rotation.x = -sw; u.armL.rotation.x = -sw * 0.8; u.armR.rotation.x = P.swing > 0 ? -Math.sin(P.swing * Math.PI) * 1.6 : sw * 0.8;
    const l = envLight(G.world, P.pos.x, P.pos.y + 1, P.pos.z, 0.14);
    playerModel.traverse(o => { if (o.material) for (const m of o.material) m.color.setRGB(l, P.hurtT > 0 ? l * 0.45 : l, P.hurtT > 0 ? l * 0.45 : l); });
  }
  if (window.MP) MP.render(dt);
  renderer.render(scene, camera);
  // first-person arm
  if (G.camMode === 0 && !P.dead) {
    const sw = P.swing > 0 ? Math.sin(P.swing * Math.PI) : 0;
    const sw2 = P.swing > 0 ? Math.sin(Math.sqrt(P.swing) * Math.PI) : 0;
    const walkB = P.moving ? P.walk * 2.2 : 0;
    armPivot.position.set(0.5 - sw2 * 0.15 + Math.cos(walkB) * 0.02 * (P.moving ? 1 : 0), -0.58 + sw2 * 0.08 - Math.abs(Math.sin(walkB)) * 0.035 * (P.moving ? 1 : 0) - (P.eatT > 0 ? -0.1 : 0), -0.55 - sw * 0.1);
    armPivot.rotation.set(-1.3 - sw * 0.9 + (P.eatT > 0 ? Math.sin(performance.now() / 50) * 0.1 : 0), 0.04 + sw2 * 0.35, 0.1 - sw * 0.25);
    if (heldMesh) { armMesh.visible = true; }
    const l = envLight(G.world, P.pos.x, P.pos.y + 1.6, P.pos.z, 0.14) * (P.eyeWet ? 0.7 : 1);
    for (const mm of [armMesh, sleeveMesh]) for (const m of mm.material) m.color.setScalar(l);
    heldMat.color.setScalar(l);
    renderer.clearDepth(); renderer.render(handScene, handCam);
  }
  if (P.swing > 0) P.swing = Math.max(0, P.swing - dt * 3.6);
}

/* ================= UI ================= */
const screens = ['title', 'create', 'loading', 'hud', 'pause', 'inv', 'death', 'confirm', 'mp', 'srv', 'pmenu'];
function show(name) {
  for (const s of screens) $('#' + s).classList.toggle('hidden', !(s === name || (s === 'hud' && ['pause', 'inv', 'death', 'pmenu'].includes(name))));
  $('#hud').classList.toggle('dim', name !== 'hud');
  G.paused = name === 'pause' || name === 'srv'; G.invOpen = name === 'inv' || name === 'pmenu';
  setTimeout(updateLockHint, 0);
  if (name === 'title') renderWorldList();
}
let toastT = null;
function toast(msg) { const t = $('#msg'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

function buildHotbar() {
  const hb = $('#hotbar'); hb.innerHTML = '';
  for (let i = 0; i < 9; i++) { const s = document.createElement('button'); s.className = 'slot'; s.dataset.i = i; s.innerHTML = '<img alt=""><span class="n"></span>'; hb.appendChild(s); }
  const m = document.createElement('button'); m.className = 'slot more'; m.id = 'invBtn'; m.setAttribute('aria-label', 'Inventory'); m.innerHTML = '<i></i><i></i><i></i>'; hb.appendChild(m);
  hb.addEventListener('pointerdown', e => {
    e.stopPropagation(); const b = e.target.closest('.slot'); if (!b) return;
    if (b.id === 'invBtn') { openInv(); return; }
    selectSlot(+b.dataset.i);
  });
}
function selectSlot(i) { G.sel = i; updateHotbar(); const s = held(); if (s) toast(labelOf(s.id)); }
function slotHTML(el, s) {
  const img = el.querySelector('img'), n = el.querySelector('.n');
  if (s) { img.src = iconURL(s.id); img.style.visibility = 'visible'; n.textContent = s.n > 1 && G.meta.mode !== 'creative' ? s.n : ''; }
  else { img.removeAttribute('src'); img.style.visibility = 'hidden'; n.textContent = ''; }
}
function updateHotbar() {
  if (!G.meta) return;
  const slots = $('#hotbar').querySelectorAll('.slot:not(.more)');
  slots.forEach((el, i) => { slotHTML(el, G.inv[i]); el.classList.toggle('sel', i === G.sel); });
  const h = held(); setHeld(h ? h.id : 0);
  if (G.invOpen) renderInv();
}
let lastStats = '';
function updateStats() {
  const P = G.player; const surv = G.meta.mode === 'survival';
  $('#stats').style.display = surv ? '' : 'none'; if (!surv) return;
  const ap = armorPoints(); const key = P.health + ',' + P.food + ',' + ap; if (key === lastStats) return; lastStats = key;
  let a = ''; if (ap > 0) for (let i = 0; i < 10; i++) { const v = ap - i * 2; a += `<img src="${v >= 2 ? ICONS.armor : v === 1 ? ICONS.armorHalf : ICONS.armorEmpty}" alt="">`; } $('#armorbar').innerHTML = a;
  let h = '', f = '';
  for (let i = 0; i < 10; i++) { const v = P.health - i * 2; h += `<img src="${v >= 2 ? ICONS.heart : v === 1 ? ICONS.heartHalf : ICONS.heartEmpty}" alt="">`; }
  for (let i = 9; i >= 0; i--) { const v = P.food - i * 2; f += `<img src="${v >= 2 ? ICONS.meat : v === 1 ? ICONS.meatHalf : ICONS.meatEmpty}" alt="">`; }
  $('#hearts').innerHTML = h; $('#food').innerHTML = f;
  $('#hearts').classList.toggle('low', P.health <= 4);
}

/* ---------- inventory screen ---------- */
let invPick = null, creativeTab = 'blocks';
G.cursor = null; // the stack you're carrying with the mouse / finger in the inventory
const CREATIVE_TABS = {
  blocks: [1, 2, 3, 4, 36, 37, 24, 5, 35, 6, 7, 19, 21, 8, 38, 39, 10, 25, 78, 40, 58, 72, 73, 74, 75, 76, 13, 14, 15, 16, 42, 43, 44, 45, 12, 17, 18, 23, 57, 26, 27, 46, 29, 31, 28, 47, 30],
  nature: [9, 20, 22, 32, 33, 34, 56, 41, 1, 17, 5, 23, 57],
  items: [147, 148, 149, 150, 151, 152, 153, 154, 142, 140, 139, 143, 144, 145, 146, 137, 138, 141, 130, 135, 136, 100, 101, 102, 103, 104, 105, 106, 107, 131, 132, 133, 134, 108, 109, ...Array.from({ length: 20 }, (_, i) => 110 + i)],
};
G.craft = new Array(9).fill(null); G.craftSize = 2;
function openInv(table, furnaceKey) { if (G.player.dead) return; invPick = null; G.cursor = null; G.craftSize = table ? 3 : 2; G.furnaceOpen = furnaceKey || null; releaseLock(); show('inv'); renderInv(); }
function returnCraftGrid() { for (let i = 0; i < 9; i++) { const c = G.craft[i]; if (c) { const left = addItem(c.id, c.n); if (left) spawnDrop(c.id, left, G.player.pos.x, G.player.pos.y + 1, G.player.pos.z); G.craft[i] = null; } } }
function closeInv() { returnCursor(); returnCraftGrid(); G.furnaceOpen = null; show('hud'); if (mouseUser) requestLock(); updateLockHint(); }
function gridMatch() {
  const S = G.craftSize; let r0 = 9, r1 = -1, c0 = 9, c1 = -1;
  for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) if (G.craft[r * 3 + c]) { r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); }
  if (r1 < 0) return null;
  const h = r1 - r0 + 1, w = c1 - c0 + 1, cells = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) cells.push(G.craft[(r0 + r) * 3 + c0 + c]);
  for (const rec of RECIPES) {
    if (rec.shapeless) {
      const items = cells.filter(Boolean).map(x => x.id); if (items.length !== rec.shapeless.length) continue;
      const used = new Array(items.length).fill(false);
      if (rec.shapeless.every(want => { const k = items.findIndex((id, i) => !used[i] && matches(id, want)); if (k < 0) return false; used[k] = true; return true; })) return rec;
    } else {
      if (rec.h !== h || rec.w !== w) continue;
      for (const mir of [false, true]) {
        let ok = true;
        for (let r = 0; r < h && ok; r++) for (let c = 0; c < w && ok; c++) { const ch = rec.shape[r][mir ? w - 1 - c : c]; const cell = cells[r * w + c]; ok = ch === ' ' ? !cell : !!cell && matches(cell.id, rec.key[ch]); }
        if (ok) return rec;
      }
    }
  }
  return null;
}
function renderInv() {
  const creative = G.meta.mode === 'creative';
  $('#invTitle').textContent = G.furnaceOpen ? 'Furnace' : creative ? 'Creative Inventory' : G.craftSize === 3 ? 'Crafting Table' : 'Inventory';
  $('#ctabs').style.display = creative ? '' : 'none';
  $('#craft').style.display = creative || G.furnaceOpen ? 'none' : '';
  $('#furnacePanel').style.display = G.furnaceOpen ? '' : 'none'; if (G.furnaceOpen) drawFurnace();
  $('#armorSlots').style.display = creative ? 'none' : '';
  $('#cgrid').style.display = creative ? '' : 'none';
  $('#igrid').style.display = creative ? 'none' : '';
  const mk = (s, i, sel) => `<button class="slot${sel ? ' sel' : ''}" data-i="${i}" title="${s ? labelOf(s.id) : ''}">${s ? `<img src="${iconURL(s.id)}" alt=""><span class="n">${s.n > 1 && !creative ? s.n : ''}</span>` : ''}</button>`;
  if (creative) {
    document.querySelectorAll('#ctabs button').forEach(b => b.classList.toggle('on', b.dataset.t === creativeTab));
    $('#cgrid').innerHTML = CREATIVE_TABS[creativeTab].map(id => `<button class="slot" data-c="${id}" title="${labelOf(id)}"><img src="${iconURL(id)}" alt=""></button>`).join('');
  } else {
    let g = ''; for (let i = 9; i < 36; i++) g += mk(G.inv[i], i); $('#igrid').innerHTML = g;
    $('#armorSlots').innerHTML = ['Helmet', 'Chestplate', 'Leggings', 'Boots'].map((nm, i) => { const a = G.armor[i]; return `<button class="slot arm" data-a="${i}" title="${a ? labelOf(a.id) : nm + ' slot'}">${a ? `<img src="${iconURL(a.id)}" alt="">` : `<img class="ghost" src="${iconURL(143 + i)}" alt="">`}</button>`; }).join('') + `<span class="armpts">Armor ${armorPoints()}</span>`;
    const S = G.craftSize; let cg = '';
    for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) { const k = r * 3 + c, it = G.craft[k]; cg += `<button class="slot" data-g="${k}" title="${it ? labelOf(it.id) : 'Crafting slot'}">${it ? `<img src="${iconURL(it.id)}" alt=""><span class="n">${it.n > 1 ? it.n : ''}</span>` : ''}</button>`; }
    $('#cg').innerHTML = cg; $('#cg').style.gridTemplateColumns = `repeat(${S}, 48px)`;
    const m = gridMatch();
    $('#cout').innerHTML = m ? `<img src="${iconURL(m.out[0])}" alt=""><span class="n">${m.out[1] > 1 ? m.out[1] : ''}</span>` : '';
    $('#cout').title = m ? 'Take ' + labelOf(m.out[0]) : '';
    $('#craftHdr').textContent = S === 3 ? 'Crafting (3×3)' : 'Crafting (2×2) — bigger recipes need a Crafting Table';
    const rows = RECIPES.map((r, ri) => ({ r, ri, fits: r.size <= S, ok: r.size <= S && r.inp.every(([w, n]) => countItem(w) >= n) })).sort((a, b) => (b.ok - a.ok) || (b.fits - a.fits));
    const nm = w => typeof w === 'string' ? 'any ' + w : labelOf(w);
    const ic = w => iconURL(typeof w === 'string' ? GROUPS[w][0] : w);
    $('#recipes').innerHTML = rows.map(({ r, ri, ok, fits }) => `<button class="rec${ok ? '' : ' no'}" data-r="${ri}"><span class="slot sm"><img src="${iconURL(r.out[0])}" alt=""><span class="n">${r.out[1] > 1 ? r.out[1] : ''}</span></span><span class="rl"><b>${labelOf(r.out[0])}${fits ? '' : ' <em>· needs Crafting Table</em>'}</b><small>${r.inp.map(([w, n]) => `<img src="${ic(w)}" alt="">${n}× ${nm(w)}`).join(' · ')}${r.note ? ' · uses coal as fuel' : ''}</small></span></button>`).join('');
  }
  let hb = ''; for (let i = 0; i < 9; i++) hb += mk(G.inv[i], i, creative && i === G.sel); $('#ihot').innerHTML = hb;
  drawCursor();
  $('#invHint').textContent = creative ? 'Click an item to pick it up, then click a hotbar slot to put it there. Click outside the window to throw it away.'
    : 'Click an item to pick it up — it follows your cursor. Click a slot to put it down (right click puts down one). Click outside the window to drop it.';
}
/* ---------- carrying items with the cursor ---------- */
function drawCursor() {
  const el = $('#cursorItem'), c = G.cursor;
  el.classList.toggle('hidden', !c);
  if (!c) return;
  el.querySelector('img').src = iconURL(c.id);
  el.querySelector('.n').textContent = c.n > 1 && G.meta.mode !== 'creative' ? c.n : '';
}
function returnCursor() {
  const c = G.cursor; G.cursor = null; if (!c) return;
  if (G.meta.mode === 'creative') return;
  const left = addItem(c.id, c.n); if (left) spawnDrop(c.id, left, G.player.pos.x, G.player.pos.y + 1, G.player.pos.z);
}
// put the carried stack into a slot holder (array + index); one=true puts down a single item
function placeInto(arr, i, one, creative) {
  const s = arr[i], c = G.cursor;
  if (!c) { if (s) { G.cursor = s; arr[i] = null; } return; }
  if (creative) { arr[i] = { id: c.id, n: one ? 1 : c.n }; if (!one) G.cursor = s && s.id !== c.id ? s : null; return; }
  const st = stackOf(c.id);
  if (!s) { const k = one ? 1 : c.n; arr[i] = { id: c.id, n: k }; c.n -= k; }
  else if (s.id === c.id) { const k = Math.min(one ? 1 : c.n, st - s.n); s.n += k; c.n -= k; }
  else if (!one) { arr[i] = c; G.cursor = s; return; }
  if (c.n <= 0) G.cursor = null;
}
function invSlotTap(i, one) {
  const creative = G.meta.mode === 'creative';
  if (creative && i < 9 && !G.cursor) { G.sel = i; }
  placeInto(G.inv, i, one, creative);
  if (creative && i < 9) G.sel = i;
  sfx('click'); updateHotbar(); renderInv();
}
function armorTap(k) {
  const c = G.cursor, it = c && ITEMS[c.id];
  if (c) { if (!it || it.armor !== k) { toast('That doesn\'t go in this slot'); return; } const old = G.armor[k]; G.armor[k] = { id: c.id, n: 1 }; c.n--; G.cursor = c.n > 0 ? c : old; if (c.n > 0 && old) { const left = addItem(old.id, 1); if (left) spawnDrop(old.id, 1, G.player.pos.x, G.player.pos.y + 1, G.player.pos.z); } }
  else if (G.armor[k]) { G.cursor = G.armor[k]; G.armor[k] = null; }
  sfx('click'); updateHotbar(); lastStats = ''; updateStats(); renderInv();
}
function gridTap(k, one) { placeInto(G.craft, k, one, false); sfx('click'); updateHotbar(); renderInv(); }
function throwCursor() {
  const c = G.cursor; if (!c) return; G.cursor = null;
  if (G.meta.mode !== 'creative') { const d = lookDir(); const dr = spawnDrop(c.id, c.n, G.player.pos.x + d.x * 0.6, G.player.pos.y + 1.4, G.player.pos.z + d.z * 0.6); dr.vel.set(d.x * 5, 3, d.z * 5); dr.age = -0.6; }
  sfx('click'); renderInv();
}
function takeOutput() {
  const m = gridMatch(); if (!m) return;
  for (let i = 0; i < 9; i++) { const c = G.craft[i]; if (c) { c.n--; if (!c.n) G.craft[i] = null; } }
  const left = addItem(m.out[0], m.out[1]); if (left) spawnDrop(m.out[0], left, G.player.pos.x, G.player.pos.y + 1, G.player.pos.z);
  sfx('pop'); toast('Crafted ' + labelOf(m.out[0])); renderInv();
}
function craft(ri) {
  const r = RECIPES[ri];
  if (r.size > G.craftSize) { toast('You need a Crafting Table for this — tap one placed in the world'); return; }
  returnCraftGrid();
  if (!r.inp.every(([w, n]) => countItem(w) >= n)) { toast('Missing ingredients'); renderInv(); return; }
  for (const [w, n] of r.inp) removeItem(w, n);
  const left = addItem(r.out[0], r.out[1]); if (left) spawnDrop(r.out[0], left, G.player.pos.x, G.player.pos.y + 1, G.player.pos.z);
  sfx('pop'); toast('Crafted ' + labelOf(r.out[0])); renderInv();
}

/* ---------- title / create ---------- */
function renderWorldList() {
  const l = worldList(); const el = $('#worlds');
  if (!l.length) { el.innerHTML = '<p class="empty">No worlds yet. Create one to start playing.</p>'; return; }
  el.innerHTML = l.map(w => `<div class="wrow"><button class="btn wplay" data-id="${w.id}"><b></b><small></small></button><button class="btn del" data-del="${w.id}" aria-label="Delete world">✕</button></div>`).join('');
  el.querySelectorAll('.wplay').forEach((b, i) => { const w = l[i]; b.querySelector('b').textContent = w.name; b.querySelector('small').textContent = `${w.online ? 'Online · ' + (window.Net ? Net.fakeIP(w.id) : w.id) + ' · ' : ''}${w.mode === 'creative' ? 'Creative' : 'Survival'} · ${w.type === 'flat' ? 'Flat' : 'Normal'}${w.online ? '' : ' · seed ' + w.seed}`; });
}
let createOpts = { mode: 'survival', type: 'normal' };
function setSeg(group, val) { createOpts[group] = val; document.querySelectorAll(`[data-g="${group}"]`).forEach(b => b.classList.toggle('on', b.dataset.v === val)); }
function createWorld() {
  const name = ($('#wname').value || '').trim() || 'My World';
  const st = ($('#wseed').value || '').trim();
  const seed = st ? (/^-?\d+$/.test(st) ? (parseInt(st, 10) | 0) : (hashStr(st) | 0)) : ((Math.random() * 2147483647) | 0);
  const meta = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, mode: createOpts.mode, type: createOpts.type, seed, created: Date.now() };
  if (createOpts.online && window.MP) { MP.host(meta); return; }
  startWorld(meta);
}
let confirmCb = null;
function ask(text, yesLabel, cb) { $('#confirmText').textContent = text; $('#confirmYes').textContent = yesLabel; confirmCb = cb; show('confirm'); }

/* ---------- pause ---------- */
const CAM_NAMES = ['First person', 'Third person (back)', 'Third person (front)'];
function renderPause() {
  if (window.MP) MP.pause();
  $('#camLbl').textContent = CAM_NAMES[G.camMode];
  $('#rdVal').textContent = settings.rd + ' chunks'; $('#rd').value = settings.rd;
  $('#sensVal').textContent = Math.round(settings.sens * 100) + '%'; $('#sens').value = settings.sens;
  $('#ajLbl').textContent = settings.autoJump ? 'On' : 'Off';
  $('#coLbl').textContent = settings.coords ? 'On' : 'Off';
  $('#fbLbl').textContent = settings.fullbright ? 'On' : 'Off';
  $('#fsLbl').textContent = settings.fullscreen ? 'On' : 'Off';
  $('#hdLbl').textContent = settings.hd ? 'Sharp' : 'Fast';
  $('#gmLbl').textContent = G.meta.mode === 'creative' ? 'Creative' : 'Survival';
}
function pauseGame() { if (G.state !== 'play' || G.player.dead) return; releaseLock(); saveWorld(); show('pause'); renderPause(); }
function resumeGame() { show('hud'); if (mouseUser) requestLock(); updateLockHint(); }
function cycleCam() { G.camMode = (G.camMode + 1) % 3; if (G.paused) renderPause(); }

/* ================= INPUT ================= */
const tz = $('#tz');
let lockTried = false, lockSince = 0, lockToasted = false;
let locked = false, lockFailed = false, mouseUser = !isTouch || !(window.matchMedia && matchMedia('(pointer: coarse)').matches);
function requestLock() {
  if (window.goFullscreen) goFullscreen();
  if (locked || !tz.requestPointerLock) return;
  try { const p = tz.requestPointerLock(); if (p && p.catch) p.catch(() => { lockFailed = true; updateLockHint(); }); } catch (e) { lockFailed = true; }
  setTimeout(() => { if (!locked && !lockFailed) { lockFailed = true; updateLockHint(); } }, 1200);
}
function inGame() { return G.state === 'play' && !G.paused && !G.invOpen && G.player && !G.player.dead; }
function updateLockHint() {
  const h = $('#lockHint'); if (!h) return;
  const showIt = inGame() && mouseUser && !locked && !lockFailed;
  if (lockFailed && inGame() && !lockToasted) { lockToasted = true; toast('Mouse capture is blocked here — move the mouse to look. The downloaded file plays best.'); }
  h.classList.toggle('hidden', !showIt);
  h.querySelector('small').textContent = lockFailed ? 'Mouse capture is blocked here, so the pointer can stop at the screen edge. Open the downloaded file for full mouse-look.' : 'Press Esc to get your mouse back';
  document.body.classList.toggle('playing', inGame() && mouseUser);
}
function releaseLock() { if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) { } }
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === tz; if (locked) { lockFailed = false; lockSince = performance.now(); } else if (was && performance.now() - lockSince < 400) { lockFailed = true; updateLockHint(); return; } updateLockHint(); if (was && !locked && G.state === 'play' && !G.paused && !G.invOpen && !G.player.dead) pauseGame(); });
document.addEventListener('pointerlockerror', () => { lockFailed = true; updateLockHint(); });
function rotateView(dx, dy, scale) { const P = G.player; const s = 0.0042 * settings.sens * scale; P.yaw -= dx * s; P.pitch = clamp(P.pitch - dy * s, -1.55, 1.55); }
function pressStart() { press.down = true; press.t0 = performance.now(); press.moved = false; press.holding = false; press.dist = 0; audioInit(); }
// Mouse: left click breaks or attacks straight away (one click is enough in Creative); placing is right click only.
function leftClickNow() {
  if (!G.player || G.player.dead || G.paused || G.invOpen) return;
  if (targetPlayer) attackPlayer(targetPlayer);
  else if (targetMob) attackMob(targetMob);
  else if (target && G.meta.mode === 'creative' && breakCD <= 0) { breakBlock(target); breakCD = 0.3; }
}
function pressEnd(tap) {
  if (press.down && !press.holding && !press.moved && tap !== false && performance.now() - press.t0 < HOLD_MS + 40) { useAction(); }
  press.down = false; press.holding = false; breaking = null;
}
tz.addEventListener('contextmenu', e => e.preventDefault());
tz.addEventListener('pointerdown', e => {
  if (G.state !== 'play' || G.paused || G.invOpen) return;
  e.preventDefault();
  if (e.pointerType === 'mouse') {
    mouseUser = true;
    if (!locked && !lockTried) { lockTried = true; requestLock(); updateLockHint(); return; }
    if (e.button === 2) { audioInit(); useAction(); return; }
    if (e.button === 0) { pressStart(); press.holding = true; look.id = 'mouse'; look.lx = e.clientX; look.ly = e.clientY; leftClickNow(); }
    return;
  }
  try { tz.setPointerCapture(e.pointerId); } catch (_) { }
  if (window.goFullscreen && !document.fullscreenElement) goFullscreen();
  const W = window.innerWidth, H = window.innerHeight;
  if (joy.id === null && e.clientX < W * 0.42 && e.clientY > H * 0.25) {
    joy.id = e.pointerId; joy.cx = e.clientX; joy.cy = e.clientY; joy.x = joy.y = 0;
    const b = $('#joyBase'); b.style.left = joy.cx + 'px'; b.style.top = joy.cy + 'px'; b.classList.add('on'); $('#joyKnob').style.transform = 'translate(-50%,-50%)';
  } else if (look.id === null) {
    look.id = e.pointerId; look.lx = e.clientX; look.ly = e.clientY; pressStart();
  }
});
tz.addEventListener('pointermove', e => {
  if (G.state !== 'play') return;
  if (e.pointerType === 'mouse') {
    mouseUser = true;
    let dx = e.movementX, dy = e.movementY;
    if (dx === undefined) { dx = e.clientX - (look.mx ?? e.clientX); dy = e.clientY - (look.my ?? e.clientY); }
    look.mx = e.clientX; look.my = e.clientY;
    if (Math.abs(dx) > 300 || Math.abs(dy) > 300) return; // ignore jumps when the cursor re-enters
    rotateView(dx, dy, 0.55);
    return;
  }
  if (e.pointerId === joy.id) {
    let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy; const R = 58, l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    joy.x = dx / R; joy.y = dy / R; $('#joyKnob').style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  } else if (e.pointerId === look.id) {
    const dx = e.clientX - look.lx, dy = e.clientY - look.ly; look.lx = e.clientX; look.ly = e.clientY;
    press.dist += Math.abs(dx) + Math.abs(dy); if (press.dist > 12 && !press.holding) press.moved = true;
    rotateView(dx, dy, 1.25);
  }
});
function endPointer(e, cancel) {
  if (e.pointerType === 'mouse') { if (e.button === 0 && look.id === 'mouse') { look.id = null; pressEnd(!cancel); } return; }
  if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; $('#joyBase').classList.remove('on'); }
  else if (e.pointerId === look.id) { look.id = null; pressEnd(!cancel); }
}
tz.addEventListener('pointerup', e => endPointer(e, false));
tz.addEventListener('pointercancel', e => endPointer(e, true));
tz.addEventListener('wheel', e => { if (G.state !== 'play') return; selectSlot((G.sel + (e.deltaY > 0 ? 1 : 8)) % 9); }, { passive: true });
function holdBtn(id, on, off) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch (_) { } el.classList.add('down'); on(); });
  const up = e => { e.preventDefault(); el.classList.remove('down'); off && off(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
function jumpTap() {
  const now = performance.now();
  if (G.meta.mode === 'creative' && now - lastJumpTap < 320) { G.player.flying = !G.player.flying; G.player.vel.y = 0; toast(G.player.flying ? 'Flying' : 'Stopped flying'); lastJumpTap = 0; }
  else lastJumpTap = now;
}
holdBtn('#bJump', () => { btn.jump = true; jumpTap(); }, () => { btn.jump = false; });
holdBtn('#bSneak', () => { if (G.player.flying) btn.sneak = true; else btn.sneak = !btn.sneak; $('#bSneak').classList.toggle('lit', btn.sneak && !G.player.flying); }, () => { if (G.player.flying) btn.sneak = false; });
holdBtn('#bFlyDown', () => { btn.sneak = true; }, () => { btn.sneak = false; });
$('#bPause').addEventListener('pointerdown', e => { e.stopPropagation(); pauseGame(); });
$('#bCam').addEventListener('pointerdown', e => { e.stopPropagation(); cycleCam(); toast(CAM_NAMES[G.camMode]); });

window.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (G.state !== 'play') return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) jumpTap(); }
  if (e.code === 'Escape') { if (G.invOpen) closeInv(); else if (G.paused) resumeGame(); else pauseGame(); }
  if ((e.code === 'KeyT' || e.code === 'Enter') && window.MP && MP.active && !G.invOpen && !G.paused) { e.preventDefault(); MP.openChat(); return; }
  if (e.code === 'KeyE') { if (G.invOpen) closeInv(); else if (!G.paused) openInv(); }
  if (e.code === 'F5' || e.code === 'KeyV') { e.preventDefault(); cycleCam(); }
  if (/^Digit[1-9]$/.test(e.code)) selectSlot(+e.code.slice(5) - 1);
  if (e.code === 'KeyQ' && !G.invOpen) { const s = held(); if (s) { const d = lookDir(); const dr = spawnDrop(s.id, 1, G.player.pos.x + d.x * 0.6, G.player.pos.y + 1.4, G.player.pos.z + d.z * 0.6); dr.vel.set(d.x * 5, 3, d.z * 5); dr.age = -0.6; consumeHeld(); } }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveWorld(); if (G.state === 'play' && !G.paused && !G.invOpen && !G.player.dead) pauseGame(); } });
window.addEventListener('beforeunload', () => saveWorld());

// UI buttons
function on(sel, fn) { const el = $(sel); el.addEventListener('click', e => { sfx('click'); fn(e); }); }
document.addEventListener('click', audioInit, { once: true });
on('#bNew', () => { createOpts.online = false; $('#createTitle').textContent = 'Create New World'; $('#wname').value = 'My World'; $('#wseed').value = ''; setSeg('mode', 'survival'); setSeg('type', 'normal'); show('create'); });
on('#bBack', () => show('title'));
on('#bCreate', createWorld);
document.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { sfx('click'); setSeg(b.dataset.g, b.dataset.v); }));
$('#worlds').addEventListener('click', e => {
  const p = e.target.closest('.wplay'), d = e.target.closest('.del');
  if (p) { sfx('click'); const w = worldList().find(w => w.id === p.dataset.id); if (w) { if (w.online && window.MP) MP.join(w.id); else startWorld(w); } }
  if (d) { sfx('click'); const w = worldList().find(w => w.id === d.dataset.del); if (w) ask(`Delete “${w.name}”? This can't be undone.`, 'Delete', () => { Store.del('voxelia_w_' + w.id); Store.set(WORLDS_KEY, worldList().filter(x => x.id !== w.id)); show('title'); }); }
});
on('#confirmYes', () => { const cb = confirmCb; confirmCb = null; cb && cb(); });
on('#confirmNo', () => show('title'));
on('#bResume', resumeGame);
on('#bCam2', cycleCam);
on('#bAJ', () => { settings.autoJump = !settings.autoJump; saveSettings(); renderPause(); });
on('#bFS', () => { settings.fullscreen = !settings.fullscreen; saveSettings(); if (settings.fullscreen && window.goFullscreen) goFullscreen(); else if (!settings.fullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => { }); renderPause(); });
on('#bFB', () => { settings.fullbright = !settings.fullbright; saveSettings(); renderPause(); });
on('#bCo', () => { settings.coords = !settings.coords; saveSettings(); renderPause(); });
on('#bHD', () => { settings.hd = !settings.hd; saveSettings(); resize(); renderPause(); });
on('#bGM', () => { if (window.MP && !MP.canChangeMode()) { toast('Only the owner and operators can change game mode here'); return; } G.meta.mode = G.meta.mode === 'creative' ? 'survival' : 'creative'; G.player.flying = false; if (G.meta.mode === 'creative') { G.player.health = 20; G.player.food = 20; } lastStats = ''; updateStats(); updateHotbar(); applyModeUI(); saveWorldList(G.meta); renderPause(); });
$('#rd').addEventListener('input', e => { settings.rd = +e.target.value; saveSettings(); renderPause(); });
$('#sens').addEventListener('input', e => { settings.sens = +e.target.value; saveSettings(); renderPause(); });
on('#bQuit', () => { saveWorld(); teardown(); G.state = 'title'; G.meta = null; show('title'); });
on('#bInvClose', closeInv);
on('#bRespawn', respawn);
on('#bDeathQuit', () => { respawn(); saveWorld(); teardown(); G.state = 'title'; G.meta = null; show('title'); });
$('#inv').addEventListener('contextmenu', e => {
  e.preventDefault();
  const s = e.target.closest('[data-i]'), g = e.target.closest('[data-g]'), fs = e.target.closest('[data-f]');
  if (fs) furnaceTap(+fs.dataset.f, true); else if (g) gridTap(+g.dataset.g, true); else if (s) invSlotTap(+s.dataset.i, true);
});
$('#inv').addEventListener('pointermove', e => { const el = $('#cursorItem'); el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; });
$('#inv').addEventListener('pointerdown', e => { const el = $('#cursorItem'); el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; });
$('#inv').addEventListener('click', e => {
  const s = e.target.closest('[data-i]'), c = e.target.closest('[data-c]'), r = e.target.closest('[data-r]'), t = e.target.closest('[data-t]'), g = e.target.closest('[data-g]'), o = e.target.closest('#cout');
  const fs = e.target.closest('[data-f]'); if (fs) { furnaceTap(+fs.dataset.f, false); return; }
  const ar = e.target.closest('[data-a]');
  if (ar) armorTap(+ar.dataset.a);
  else if (g) gridTap(+g.dataset.g);
  else if (o) takeOutput();
  else if (t) { creativeTab = t.dataset.t; sfx('click'); renderInv(); }
  else if (c) { G.cursor = { id: +c.dataset.c, n: stackOf(+c.dataset.c) }; sfx('pop'); renderInv(); }
  else if (r) craft(+r.dataset.r);
  else if (s) invSlotTap(+s.dataset.i);
  else if (!e.target.closest('.ibox')) throwCursor();
});
on('#bClear', () => { if (G.meta.mode === 'creative') { G.inv[G.sel] = null; updateHotbar(); renderInv(); } });
function applyModeUI() {
  const creative = G.meta.mode === 'creative';
  document.body.classList.toggle('creative', creative);
  $('#bClear').style.display = creative ? '' : 'none';
}

/* ================= MAIN LOOP ================= */
let lastT = performance.now(), fpsN = 0, fpsT = 0, fps = 0;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(); let dt = (now - lastT) / 1000; lastT = now; if (dt > 0.1) dt = 0.1;
  fpsN++; fpsT += dt; if (fpsT > 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  if (G.state === 'loading') {
    const P = G.player; G.world.update(P.pos.x, P.pos.z, settings.rd, 30);
    const pr = G.world.progress(P.pos.x, P.pos.z, Math.min(settings.rd, 4));
    $('#loadbar').style.width = Math.round(pr * 100) + '%';
    $('#loadtxt').textContent = 'Building terrain… ' + Math.round(pr * 100) + '%';
    if (pr >= 1) {
      if (P.needsY) { P.pos.y = G.world.hmAt(Math.floor(P.pos.x), Math.floor(P.pos.z)) + 1; P.spawn = [P.pos.x, P.pos.y, P.pos.z]; P.needsY = false; }
      G.state = 'play'; buildHotbar(); applyModeUI(); lastStats = ''; updateStats(); heldId = -1; updateHotbar(); show('hud');
      updateLockHint(); toast(isTouch && !mouseUser ? 'Left side: move · Right side: look, tap to place, hold to break' : 'Click to play · WASD move · Left click = break, right click = place · E inventory');
    }
    render(dt); return;
  }
  if (G.state === 'play') {
    if (!G.paused && !G.invOpen && !G.sleeping) update(dt);
    render(dt);
    const P = G.player;
    $('#bFlyDown').style.display = P.flying ? '' : 'none';
    $('#bSneak').style.display = P.flying ? 'none' : '';
    if (settings.coords) { $('#coords').style.display = ''; $('#coords').textContent = `XYZ ${P.pos.x.toFixed(1)} / ${P.pos.y.toFixed(1)} / ${P.pos.z.toFixed(1)} · ${fps} fps`; } else $('#coords').style.display = 'none';
    $('#hotbar').classList.toggle('creative', G.meta.mode === 'creative');
    const ch = attackCharge(), cool = $('#cool'); const showC = ch < 1 && performance.now() - lastAttack < 3000;
    cool.style.display = showC ? '' : 'none'; if (showC) cool.firstChild.style.width = Math.round(ch * 100) + '%';
  } else render(dt);
}
function withCapture(fn) { return function (...a) { const W = G.world; if (W) W.capture = true; try { return fn.apply(this, a); } finally { if (W) W.capture = false; } }; }
breakBlock = withCapture(breakBlock); useAction = withCapture(useAction);
show('title');
window.VX = { spawnMob, selectSlot, get target() { return target; }, get held() { return heldMesh; }, get targetMob() { return targetMob; }, get lastAttack() { return lastAttack; }, get press() { return press; }, useAction, attackMob, keys, joy, moveEntity, sweep };
requestAnimationFrame(frame);
// dirt background for menus
document.documentElement.style.setProperty('--dirt', `url(${(() => { const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').drawImage(atlasCanvas, (TEX.dirt % 16) * 16, ((TEX.dirt / 16) | 0) * 16, 16, 16, 0, 0, 16, 16); return c.toDataURL(); })()})`);
document.documentElement.style.setProperty('--stone', `url(${(() => { const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').drawImage(atlasCanvas, (TEX.stone % 16) * 16, ((TEX.stone / 16) | 0) * 16, 16, 16, 0, 0, 16, 16); return c.toDataURL(); })()})`);
