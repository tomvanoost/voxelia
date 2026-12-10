/* Voxelia multiplayer: hosting and joining online worlds, other players, block sync and chat.
   Uses the game's globals (G, startWorld, show, toast, settings...) and window.Net from net.js. */
(function () {
  const MP = window.MP = { active: false, code: null };
  const others = new Map();
  const ID_RE = /^[a-z0-9]{6,24}$/;
  if (!settings.name) { settings.name = 'Player' + (100 + Math.floor(Math.random() * 900)); saveSettings(); }
  const myName = () => (settings.name || 'Player').slice(0, 16);

  /* ---------- menus ---------- */
  function status(text, err) { const el = $('#mpStatus'); el.textContent = text; el.classList.toggle('err', !!err); }
  function fail(e, kind) {
    if (e) console.warn('multiplayer', e);
    show('mp');
    if (kind === 'notfound') status('No online world has that code. Check the code with your friend.', true);
    else if (kind === 'code') status('Invite codes are 6–24 lowercase letters and numbers.', true);
    else if (/claude\.ai|claudeusercontent/.test(location.hostname) || (e && /import|fetch|Failed/i.test(String(e.message || e))))
      status('Could not reach the multiplayer server. Multiplayer works on tomvanoost.github.io/voxelia — the claude.ai page blocks online connections.', true);
    else status('Could not connect: ' + (e && (e.code || e.message) || 'unknown error') + '. Check your internet connection and try again.', true);
  }
  function connecting(text) { show('loading'); $('#loadbar').style.width = '15%'; $('#loadtxt').textContent = text; }

  MP.host = async function (meta) {
    meta.online = true;
    connecting('Creating your online world…');
    try { await Net.createWorld(meta); } catch (e) { fail(e); return; }
    start(meta, {});
  };
  MP.join = async function (code) {
    code = String(code || '').trim().toLowerCase();
    if (!ID_RE.test(code)) { fail(null, 'code'); return; }
    connecting('Joining world ' + code + '…');
    let w; try { w = await Net.fetchWorld(code); } catch (e) { fail(e); return; }
    if (!w) { fail(null, 'notfound'); return; }
    const local = worldList().find(x => x.id === code) || {};
    const meta = Object.assign({}, local, { id: code, name: w.meta.name, seed: w.meta.seed, type: w.meta.type, mode: local.mode || w.meta.mode, created: w.meta.created, online: true });
    start(meta, w.edits);
  };
  function start(meta, edits) {
    startWorld(meta, { edits });
    MP.active = true; MP.code = meta.id;
    document.body.classList.add('online');
    Net.enter(meta.id, { chunk: onChunk, player: onPlayer, chat: m => addMsg(m.name, m.text), drop: onDrop, hit: onHit });
    addMsg(null, `Online world “${meta.name}”. Invite code: ${meta.id}`);
  }
  MP.leave = function () {
    if (!MP.active) return;
    Net.leave(); MP.active = false; MP.code = null;
    for (const o of others.values()) scene.remove(o.model);
    others.clear(); netDrops.clear(); document.body.classList.remove('online'); closeChat();
  };

  /* ---------- blocks ---------- */
  MP.edit = function (cx, cz, i, id) { if (MP.active) Net.edit(cx + ',' + cz, i, id); };
  function onChunk(key, val) {
    const W = G.world; if (!W || !val) return;
    const [cx, cz] = key.split(',').map(Number);
    let e = W.edits.get(key); if (!e) { e = new Map(); W.edits.set(key, e); }
    const c = W.chunks.get(key);
    for (const k in val) {
      const i = +k, id = val[k]; e.set(i, id);
      if (c && c.data[i] !== id) W.set(cx * 16 + (i & 15), i >> 8, cz * 16 + ((i >> 4) & 15), id);
    }
  }

  /* ---------- other players ---------- */
  function nameTag(name) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = 'bold 34px ' + getComputedStyle(document.body).fontFamily; const w = Math.min(248, x.measureText(name).width + 24);
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(128 - w / 2, 8, w, 48); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 128, 33);
    const t = new THREE.CanvasTexture(c); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
    s.scale.set(1.6, 0.4, 1); s.position.y = 2.25; return s;
  }
  function onPlayer(uid, v, type) {
    let o = others.get(uid);
    if (type === 'remove') { if (o) { scene.remove(o.model); others.delete(uid); addMsg(null, `${o.name} left the game`); } return; }
    if (!v || typeof v.x !== 'number') return;
    if (!o) {
      const model = makeHumanoid('player'); const tag = nameTag(v.name || 'Player'); model.add(tag); scene.add(model);
      o = { model, name: v.name || 'Player', pos: new THREE.Vector3(v.x, v.y, v.z), target: new THREE.Vector3(v.x, v.y, v.z), yaw: v.yaw || 0, pitch: v.pitch || 0, walk: 0 };
      others.set(uid, o); addMsg(null, `${o.name} ${type === 'add' && performance.now() - joinedAt < 4000 ? 'is here' : 'joined the game'}`);
    }
    o.target.set(v.x, v.y, v.z); o.yaw = v.yaw || 0; o.pitch = v.pitch || 0;
  }
  let joinedAt = 0;
  MP.render = function (dt) {
    if (!MP.active) return;
    const k = 1 - Math.exp(-dt * 12);
    for (const o of others.values()) {
      const before = o.pos.clone(); o.pos.lerp(o.target, k);
      const sp = Math.hypot(o.pos.x - before.x, o.pos.z - before.z) / Math.max(dt, 1e-3);
      o.walk += sp * dt * 2.2;
      const m = o.model, u = m.userData;
      m.position.copy(o.pos); m.rotation.y = o.yaw + Math.PI;
      u.head.rotation.x = -o.pitch * 0.8;
      const sw = sp > 0.3 ? Math.sin(o.walk) * 0.7 : 0;
      u.legR.rotation.x = sw; u.legL.rotation.x = -sw; u.armL.rotation.x = -sw * 0.8; u.armR.rotation.x = sw * 0.8;
      const l = envLight(G.world, o.pos.x, o.pos.y + 1, o.pos.z, 0.14); o.hurtT = Math.max(0, (o.hurtT || 0) - dt); const red = o.hurtT > 0;
      m.traverse(n => { if (n.material && Array.isArray(n.material)) for (const mt of n.material) mt.color.setRGB(l, red ? l * 0.4 : l, red ? l * 0.4 : l); });
    }
  };

  /* ---------- player vs player ---------- */
  MP.rayPlayers = function (o, d) {
    let best = null;
    for (const [uid, p] of others) {
      const min = [p.pos.x - 0.3, p.pos.y, p.pos.z - 0.3], max = [p.pos.x + 0.3, p.pos.y + 1.8, p.pos.z + 0.3];
      let t0 = 0, t1 = 99; const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z]; let miss = false;
      for (let i = 0; i < 3; i++) { const inv = 1 / dd[i]; let a = (min[i] - oo[i]) * inv, b = (max[i] - oo[i]) * inv; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t1 < t0) { miss = true; break; } }
      if (!miss && (!best || t0 < best.t)) best = { uid, t: t0 };
    }
    return best;
  };
  MP.hit = function (tp, dmg, kx, kz) { const o = others.get(tp.uid); if (o) o.hurtT = 0.4; Net.hit(tp.uid, dmg, kx, kz); };
  let lastHit = 0;
  function onHit(h) {
    if (!h || G.state !== 'play' || G.player.dead) return;
    const now = performance.now(); if (now - lastHit < 450) return; lastHit = now;
    const from = [...others.entries()].find(([u]) => u === h.from);
    if (G.meta.mode === 'survival') hurtPlayer(h.dmg, { x: h.kx, z: h.kz });
    else { G.player.vel.x += h.kx * 7; G.player.vel.z += h.kz * 7; }
    if (G.player.dead && from) Net.sendChat(myName(), `was defeated by ${from[1].name}`);
  }

  /* ---------- shared dropped items ---------- */
  const netDrops = new Map();
  MP.drop = function (d) {
    const key = Net.dropKey(); if (!key) return;
    d.netKey = key; d.mine = true; netDrops.set(key, d);
    setTimeout(() => Net.putDrop(key, { id: d.id, n: d.n, x: +d.pos.x.toFixed(2), y: +d.pos.y.toFixed(2), z: +d.pos.z.toFixed(2), vx: +d.vel.x.toFixed(2), vy: +d.vel.y.toFixed(2), vz: +d.vel.z.toFixed(2) }), 0);
  };
  MP.claim = d => Net.claimDrop(d.netKey);
  MP.dropGone = d => { if (d.mine) Net.removeDrop(d.netKey); netDrops.delete(d.netKey); };
  function onDrop(key, v, type) {
    if (type === 'remove') { const d = netDrops.get(key); if (d) { d.gone = true; netDrops.delete(key); } return; }
    if (netDrops.has(key) || !v || G.state !== 'play') return;
    const d = spawnDrop(v.id, v.n, v.x, v.y, v.z, true);
    d.vel.set(v.vx || 0, v.vy || 0, v.vz || 0); d.netKey = key; netDrops.set(key, d);
  }

  /* ---------- sending my position ---------- */
  let sendT = 0, beatT = 0, last = null;
  MP.update = function (dt) {
    if (!MP.active) return;
    sendT += dt; beatT += dt; if (sendT < 0.1) return; sendT = 0;
    const P = G.player; const h = G.inv[G.sel];
    const s = { name: myName(), x: +P.pos.x.toFixed(2), y: +P.pos.y.toFixed(2), z: +P.pos.z.toFixed(2), yaw: +P.yaw.toFixed(3), pitch: +P.pitch.toFixed(3), held: h ? h.id : 0 };
    const moved = !last || Math.abs(s.x - last.x) + Math.abs(s.y - last.y) + Math.abs(s.z - last.z) > 0.02 || Math.abs(s.yaw - last.yaw) + Math.abs(s.pitch - last.pitch) > 0.01 || s.held !== last.held;
    if (!moved && beatT < 3) return;
    beatT = 0; last = Object.assign({}, s); Net.sendPlayer(s);
  };

  /* ---------- chat ---------- */
  const log = [];
  function addMsg(name, text) {
    log.push({ name, text, t: performance.now() }); if (log.length > 40) log.shift();
    const el = $('#chatlog'); el.innerHTML = '';
    for (const m of log.slice(-8)) {
      const d = document.createElement('div'); d.className = 'cm' + (m.name ? '' : ' sys'); d.dataset.t = m.t;
      if (m.name) { const b = document.createElement('b'); b.textContent = m.name + ': '; d.appendChild(b); }
      d.appendChild(document.createTextNode(m.text)); el.appendChild(d);
    }
  }
  setInterval(() => { const now = performance.now(); for (const d of document.querySelectorAll('#chatlog .cm')) d.classList.toggle('old', now - +d.dataset.t > 12000); }, 1000);
  MP.openChat = function () {
    if (!MP.active) return;
    releaseLock(); document.body.classList.add('chatting'); $('#chatbar').classList.remove('hidden');
    const i = $('#chatIn'); i.value = ''; setTimeout(() => i.focus(), 0);
  };
  function closeChat() {
    $('#chatbar').classList.add('hidden'); document.body.classList.remove('chatting');
    if (G.state === 'play' && !G.paused && !G.invOpen && mouseUser) requestLock();
  }
  function sendChat() {
    const t = $('#chatIn').value.trim();
    if (t) Net.sendChat(myName(), t);
    closeChat();
  }
  $('#chatIn').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') sendChat(); if (e.key === 'Escape') closeChat(); });
  $('#chatSend').addEventListener('click', sendChat);
  $('#bChat').addEventListener('pointerdown', e => { e.stopPropagation(); MP.openChat(); });

  /* ---------- pause menu ---------- */
  MP.pause = function () {
    $('#mpPause').style.display = MP.active ? '' : 'none';
    if (!MP.active) return;
    $('#mpCodeLbl').textContent = MP.code;
    $('#mpCount').textContent = (others.size + 1) + (others.size ? ' players online' : ' player online');
  };
  $('#mpCopy').addEventListener('click', () => {
    const c = MP.code; if (!c) return;
    try { navigator.clipboard.writeText(c).then(() => toast('Invite code copied'), () => toast('Invite code: ' + c)); } catch (e) { toast('Invite code: ' + c); }
  });

  /* ---------- multiplayer screen ---------- */
  on('#bMP', () => { $('#mpName').value = myName(); status('Play together over the internet. Host a world, then give friends your invite code.'); show('mp'); });
  on('#mpBack', () => show('title'));
  $('#mpName').addEventListener('change', e => { const v = e.target.value.trim().slice(0, 16); settings.name = v || settings.name; saveSettings(); e.target.value = settings.name; });
  on('#mpJoin', () => { joinedAt = performance.now(); MP.join($('#mpCode').value); });
  $('#mpCode').addEventListener('keydown', e => { if (e.key === 'Enter') { joinedAt = performance.now(); MP.join(e.target.value); } });
  on('#mpHost', () => { createOpts.online = true; $('#createTitle').textContent = 'Create Online World'; $('#wname').value = myName() + "'s World"; $('#wseed').value = ''; setSeg('mode', 'survival'); setSeg('type', 'normal'); show('create'); });
  // start the connection early so joining is quick
  window.addEventListener('load', () => { if (location.protocol.startsWith('http') && !/claude/.test(location.hostname)) Net.init().catch(() => { }); });
})();
