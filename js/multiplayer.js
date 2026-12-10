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
    else if (kind === 'code') status('Type an invite code (6–24 letters and numbers) or a server address like 123.45.67.89.', true);
    else if (kind === 'noip') status('No server has that address. Check it and try again.', true);
    else if (/claude\.ai|claudeusercontent/.test(location.hostname) || (e && /import|fetch|Failed/i.test(String(e.message || e))))
      status('Could not reach the multiplayer server. Multiplayer works on tomvanoost.github.io/voxelia — the claude.ai page blocks online connections.', true);
    else status('Could not connect: ' + (e && (e.code || e.message) || 'unknown error') + '. Check your internet connection and try again.', true);
  }
  function connecting(text) { show('loading'); $('#loadbar').style.width = '15%'; $('#loadtxt').textContent = text; }

  MP.host = async function (meta) {
    meta.online = true;
    connecting('Creating your online world…');
    try { await Net.createWorld(meta); } catch (e) { fail(e); return; }
    meta.owner = Net.uid; MP.srv = { name: meta.name, seed: meta.seed, type: meta.type, mode: meta.mode, owner: Net.uid, public: false }; MP.ops = {};
    start(meta, {});
  };
  MP.join = async function (code) {
    code = String(code || '').trim().toLowerCase();
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(code)) { // a server address
      connecting('Looking up ' + code + '…');
      let id; try { id = await Net.resolveAddress(code); } catch (e) { fail(e); return; }
      if (!id) { fail(null, 'noip'); return; }
      code = id;
    }
    if (!ID_RE.test(code)) { fail(null, 'code'); return; }
    connecting('Joining world ' + code + '…');
    let w; try { w = await Net.fetchWorld(code); } catch (e) { fail(e); return; }
    if (!w) { fail(null, 'notfound'); return; }
    const local = worldList().find(x => x.id === code) || {};
    MP.srv = w.meta; MP.ops = w.ops || {};
    const allowed = w.meta.owner === Net.uid || !!MP.ops[Net.uid];
    const meta = Object.assign({}, local, { id: code, name: w.meta.name, seed: w.meta.seed, type: w.meta.type, mode: allowed && local.mode ? local.mode : w.meta.mode, created: w.meta.created, online: true, owner: w.meta.owner });
    start(meta, w.edits);
  };
  function start(meta, edits) {
    startWorld(meta, { edits });
    MP.active = true; MP.code = meta.id;
    document.body.classList.add('online');
    Net.enter(meta.id, { chunk: onChunk, player: onPlayer, chat: onChat, drop: onDrop, hit: onHit, meta: onMeta, ops: onOps, plugins: onPlugins });
    addMsg(null, `Online world “${meta.name}” · address ${Net.fakeIP(meta.id)} · invite code ${meta.id}`);
    if (MP.isOwner() && MP.srv && MP.srv.public) Net.touchServer(meta.id);
  }
  MP.leave = function () {
    if (!MP.active) return;
    Net.leave(); MP.active = false; MP.code = null;
    for (const o of others.values()) scene.remove(o.model);
    others.clear(); netDrops.clear(); MP.srv = null; MP.ops = {}; MP.plugins = {}; if (window.SMP) SMP.setEnabled(false); document.body.classList.remove('online'); closeChat();
  };

  /* ---------- owner, operators and game mode ---------- */
  MP.srv = null; MP.ops = {};
  MP.isOwner = () => !!(MP.active && MP.srv && MP.srv.owner === Net.uid);
  MP.canChangeMode = () => !MP.active || MP.isOwner() || !!MP.ops[Net.uid];
  function enforceMode() {
    if (!MP.active || !MP.srv || MP.canChangeMode() || G.meta.mode === MP.srv.mode) return;
    G.meta.mode = MP.srv.mode; G.player.flying = false;
    if (G.meta.mode === 'creative') { G.player.health = 20; G.player.food = 20; }
    lastStats = ''; updateStats(); updateHotbar(); applyModeUI(); saveWorldList(G.meta);
    toast('The server set your game mode to ' + (G.meta.mode === 'creative' ? 'Creative' : 'Survival'));
    if (G.paused) renderPause();
  }
  function onMeta(m) { const wasOp = MP.canChangeMode(); MP.srv = m; enforceMode(); if (G.paused) renderPause(); if ($('#srv') && !$('#srv').classList.contains('hidden')) renderSrv(); }
  function onOps(o) {
    const had = !!MP.ops[Net.uid]; MP.ops = o || {}; const has = !!MP.ops[Net.uid];
    if (has && !had && !MP.isOwner()) addMsg(null, 'You are now an operator: you can change your game mode in the pause menu');
    if (had && !has && !MP.isOwner()) addMsg(null, 'You are no longer an operator');
    enforceMode(); if (G.paused) renderPause();
    if (!$('#srv').classList.contains('hidden')) renderSrv();
  }

  /* ---------- server settings (owner only) ---------- */
  function renderSrv() {
    const id = MP.code, m = MP.srv || {};
    $('#srvName').textContent = m.name || G.meta.name;
    $('#srvAddr').textContent = Net.fakeIP(id); $('#srvCode').textContent = id;
    $('#srvPublic').textContent = m.public ? 'Public' : 'Private';
    $('#srvMode').textContent = m.mode === 'creative' ? 'Creative' : 'Survival';
    $('#srvSmp').textContent = MP.plugins.smp ? 'Remove' : 'Add';
    const rows = [];
    for (const [uid, o] of others) rows.push({ uid, name: o.name, online: true });
    for (const uid in MP.ops) if (!others.has(uid) && uid !== Net.uid) rows.push({ uid, name: MP.ops[uid], online: false });
    const el = $('#srvPlayers'); el.innerHTML = '';
    if (!rows.length) { el.innerHTML = '<p class="empty">No other players yet. Share the address or invite code.</p>'; return; }
    for (const r of rows) {
      const row = document.createElement('div'); row.className = 'set';
      const lbl = document.createElement('span'); lbl.textContent = r.name + (r.online ? '' : ' (offline)') + (MP.ops[r.uid] ? ' · operator' : '');
      const b = document.createElement('button'); b.className = 'btn'; b.textContent = MP.ops[r.uid] ? 'Remove op' : 'Make op';
      b.addEventListener('click', () => { sfx('click'); Net.setOp(id, r.uid, MP.ops[r.uid] ? null : r.name).then(() => toast((MP.ops[r.uid] ? r.name + ' is now an operator' : r.name + ' is no longer an operator'))).catch(e => toast('Could not change operators: ' + (e.code || e.message))); });
      row.append(lbl, b); el.appendChild(row);
    }
  }
  on('#bSrv', () => { show('srv'); renderSrv(); });
  on('#srvDone', () => { show('pause'); renderPause(); });
  on('#bSrvPublic', () => { const m = MP.srv; Net.setPublic(MP.code, !m.public, { name: m.name, mode: m.mode }).then(() => toast(!m.public ? 'Your server is now listed under Public servers' : 'Your server is private again')).catch(e => toast('Could not change: ' + (e.code || e.message))); });
  on('#bSrvMode', () => { const m = MP.srv; const nm = m.mode === 'creative' ? 'survival' : 'creative'; Net.setDefaultMode(MP.code, nm, m.public).then(() => toast('Default game mode: ' + (nm === 'creative' ? 'Creative' : 'Survival'))).catch(e => toast('Could not change: ' + (e.code || e.message))); });
  on('#bSrvSmp', () => { const on = !MP.plugins.smp; Net.setPlugin(MP.code, 'smp', on).then(() => toast(on ? 'SMP Pack added to your server' : 'SMP Pack removed')).catch(e => toast('Could not change plugins: ' + (e.code || e.message))); });
  on('#bSrvCopy', () => { const a = Net.fakeIP(MP.code); try { navigator.clipboard.writeText(a).then(() => toast('Address copied'), () => toast('Address: ' + a)); } catch (e) { toast('Address: ' + a); } });

  /* ---------- public server list ---------- */
  async function loadServers() {
    const el = $('#srvList'); el.innerHTML = '<p class="empty">Loading servers…</p>';
    let list; try { list = await Net.listServers(); } catch (e) { el.innerHTML = ''; const p = document.createElement('p'); p.className = 'empty'; p.textContent = /claude/.test(location.hostname) ? 'Public servers show up on tomvanoost.github.io/voxelia.' : 'Could not load servers.'; el.appendChild(p); return; }
    el.innerHTML = '';
    if (!list.length) { el.innerHTML = '<p class="empty">No public servers yet. Host one and make it public in Server settings.</p>'; return; }
    for (const sv of list) {
      const b = document.createElement('button'); b.className = 'btn wplay';
      const t = document.createElement('b'); t.textContent = sv.name;
      const sm = document.createElement('small'); sm.textContent = `${sv.ip} · ${sv.mode === 'creative' ? 'Creative' : 'Survival'} · ${sv.online} online`;
      b.append(t, sm); b.addEventListener('click', () => { sfx('click'); joinedAt = performance.now(); MP.join(sv.id); });
      el.appendChild(b);
    }
  }
  on('#srvRefresh', loadServers);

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
    if (window.SMP && SMP.noPvP(G.player.pos)) return; // safe zone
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
  function addMsg(name, text, cls) {
    log.push({ name, text, cls, t: performance.now() }); if (log.length > 40) log.shift();
    const el = $('#chatlog'); el.innerHTML = '';
    for (const m of log.slice(-8)) {
      const d = document.createElement('div'); d.className = 'cm' + (m.name ? '' : ' sys') + (m.cls ? ' ' + m.cls : ''); d.dataset.t = m.t;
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
    closeChat();
    if (!t) return;
    if (t[0] === '/') { // commands are handled by the server's plugins
      if (window.SMP && SMP.on()) { if (!SMP.command(t)) addMsg(null, 'Unknown command. Type /help to see all commands.', 'err'); }
      else addMsg(null, 'Commands need the SMP Pack plugin. The server owner can add it in Server settings → Plugins.', 'err');
      return;
    }
    Net.sendChat(myName(), t);
  }
  MP.say = (text, cls) => addMsg(null, text, cls);
  MP.openChatWith = function (text) { MP.openChat(); setTimeout(() => { $('#chatIn').value = text; }, 10); };
  function onChat(m) {
    addMsg(m.name, m.text);
    if (window.SMP && m.uid !== Net.uid && m.text === 'was defeated by ' + myName()) SMP.onKill(m.name);
  }
  MP.plugins = {};
  function onPlugins(p) { MP.plugins = p || {}; if (window.SMP) SMP.setEnabled(!!MP.plugins.smp); if (!$('#srv').classList.contains('hidden')) renderSrv(); }
  MP.myName = myName; MP.others = others;
  $('#chatIn').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') sendChat(); if (e.key === 'Escape') closeChat(); });
  $('#chatSend').addEventListener('click', sendChat);
  $('#bChat').addEventListener('pointerdown', e => { e.stopPropagation(); MP.openChat(); });

  /* ---------- pause menu ---------- */
  MP.pause = function () {
    $('#mpPause').style.display = MP.active ? '' : 'none';
    $('#bGM').closest('.set').style.display = MP.canChangeMode() ? '' : 'none';
    $('#bSrv').style.display = MP.isOwner() ? '' : 'none';
    if (!MP.active) return;
    $('#mpCodeLbl').textContent = Net.fakeIP(MP.code) + ' · code ' + MP.code;
    $('#mpCount').textContent = (others.size + 1) + (others.size ? ' players online' : ' player online');
  };
  $('#mpCopy').addEventListener('click', () => {
    const c = MP.code ? Net.fakeIP(MP.code) : null; if (!c) return;
    try { navigator.clipboard.writeText(c).then(() => toast('Invite code copied'), () => toast('Invite code: ' + c)); } catch (e) { toast('Invite code: ' + c); }
  });

  /* ---------- multiplayer screen ---------- */
  on('#bMP', () => { $('#mpName').value = myName(); status('Play together over the internet. Host a world, then give friends its address or invite code.'); show('mp'); loadServers(); });
  on('#mpBack', () => show('title'));
  $('#mpName').addEventListener('change', e => { const v = e.target.value.trim().slice(0, 16); settings.name = v || settings.name; saveSettings(); e.target.value = settings.name; });
  on('#mpJoin', () => { joinedAt = performance.now(); MP.join($('#mpCode').value); });
  $('#mpCode').addEventListener('keydown', e => { if (e.key === 'Enter') { joinedAt = performance.now(); MP.join(e.target.value); } });
  on('#mpHost', () => { createOpts.online = true; $('#createTitle').textContent = 'Create Online World'; $('#wname').value = myName() + "'s World"; $('#wseed').value = ''; setSeg('mode', 'survival'); setSeg('type', 'normal'); show('create'); });
  // start the connection early so joining is quick
  window.addEventListener('load', () => { if (location.protocol.startsWith('http') && !/claude/.test(location.hostname)) Net.init().catch(() => { }); });
})();
