/* SMP Pack — a server plugin for Voxelia online worlds.
   Scoreboard (money, shards, kills, deaths), /shop, /sell, /afk (1 shard a minute), /shard shop,
   crate keys and crates, a hidden spawn island with crate chests and NPCs, /rtp, and homes. */
(function () {
  const SMP = window.SMP = { enabled: false, targetNPC: null };
  const SP = { x: 2500000, y: 108, z: 2500000 };   // hidden spawn island
  const AF = { x: -2500000, y: 108, z: 2500000 };  // hidden AFK room
  const MAX_HOMES = 5;
  let data = null, saveT = null, afkT = 0, npcs = [], labels = [], scoreT = 0;

  SMP.on = () => SMP.enabled && window.MP && MP.active;
  // Protected areas: the spawn island and the AFK room. Only the owner and operators can build there, and there's no PvP.
  SMP.protectedAt = (x, y, z) => SMP.on() && ((Math.abs(x - SP.x) <= 20 && Math.abs(z - SP.z) <= 20 && y > SP.y - 16) || (Math.abs(x - AF.x) <= 7 && Math.abs(z - AF.z) <= 7 && y > AF.y - 4));
  SMP.canBuild = (x, y, z) => !SMP.protectedAt(x, y, z) || MP.canChangeMode();
  SMP.noPvP = (a, b) => SMP.protectedAt(a.x, a.y, a.z) || (b && SMP.protectedAt(b.x, b.y, b.z));
  SMP.spawnPos = () => [SP.x + 0.5, SP.y + 1, SP.z + 5.5];
  const say = (t, cls) => MP.say(t, cls);
  const money = n => '$' + Math.floor(n).toLocaleString('en-US');

  /* ---------- player data (saved per server) ---------- */
  function fresh() { return { name: MP.myName(), money: 0, shards: 0, kills: 0, deaths: 0, keys: { common: 0, rare: 0, epic: 0, legendary: 0 }, homes: {} }; }
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { if (data && SMP.on()) Net.setPdata(MP.code, Object.assign({}, data, { name: MP.myName() })); }, 800); }
  async function load() {
    let d = null; try { d = await Net.getPdata(MP.code); } catch (e) { console.warn('pdata', e); }
    const first = !d;
    data = Object.assign(fresh(), d || {}); data.keys = Object.assign(fresh().keys, data.keys || {}); data.homes = data.homes || {};
    if (first) { save(); setTimeout(() => { teleport(...SMP.spawnPos()); say('Welcome to the server! Type /help to see the commands.'); }, 300); }
    if (!G.player.bedSet) G.player.spawn = SMP.spawnPos();
  }

  /* ---------- turning the plugin on and off ---------- */
  SMP.setEnabled = function (on) {
    if (on === SMP.enabled) return;
    SMP.enabled = on;
    const T = G.world && G.world.terrain;
    if (on && T) { T.extra = buildAreas(); T.extraBoxes = [[SP.x - 20, SP.z - 20, SP.x + 20, SP.z + 20], [AF.x - 8, AF.z - 8, AF.x + 8, AF.z + 8]]; makeEntities(); load(); say('This server runs SMP Pack. Type /help for commands.'); }
    if (!on) { if (T) { T.extra = null; T.extraBoxes = []; } removeEntities(); data = null; $('#scoreboard').classList.add('hidden'); }
  };

  /* ---------- the spawn island and the AFK room ---------- */
  function buildAreas() {
    const out = [], S = (x, y, z, id) => out.push([x, y, z, id]);
    const { x: cx, y: cy, z: cz } = SP;
    for (let dx = -17; dx <= 17; dx++) for (let dz = -17; dz <= 17; dz++) {
      const r = Math.hypot(dx, dz); if (r > 16.5) continue;
      for (let d = 0; d <= 10; d++) { if (r > 16.5 - d * 1.5) break; S(cx + dx, cy - d, cz + dz, d === 0 ? (r > 13.5 ? 37 : r < 5 ? ((dx + dz) & 1 ? 37 : 74) : 1) : d < 3 ? 2 : 3); }
      for (let y = cy + 1; y <= cy + 8; y++) S(cx + dx, y, cz + dz, 0);
      if (r > 15.5) { S(cx + dx, cy + 1, cz + dz, 37); }
    }
    // fountain
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2; S(cx + dx, cy + 1, cz + dz, edge ? 37 : 11); }
    for (let y = cy + 1; y <= cy + 3; y++) S(cx, y, cz, 37); S(cx, cy + 4, cz, 72);
    // lamps around the rim
    for (let a = 0; a < 8; a++) { const x = cx + Math.round(Math.cos(a * Math.PI / 4) * 15), z = cz + Math.round(Math.sin(a * Math.PI / 4) * 15); S(x, cy + 1, z, 37); S(x, cy + 2, z, 37); S(x, cy + 3, z, 72); }
    // crate chests on copper pedestals (north side)
    CRATES.forEach((k, i) => { const x = cx - 6 + i * 4, z = cz - 9; S(x, cy + 1, z, 74); S(x, cy + 2, z, 82 + i); S(x - 1, cy + 1, z, 58); S(x + 1, cy + 1, z, 58); });
    // NPC platforms (south side)
    for (const x of [cx - 6, cx + 6]) { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) S(x + dx, cy, cz + 9 + dz, 74); }
    // AFK room: a glass box in the sky
    const { x: ax, y: ay, z: az } = AF;
    for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) for (let y = ay; y <= ay + 5; y++) {
      const wall = Math.abs(dx) === 5 || Math.abs(dz) === 5;
      let id = 0;
      if (y === ay) id = (dx + dz) & 1 ? 73 : 74; else if (y === ay + 5) id = 10; else if (wall) id = 10;
      if (y === ay && Math.abs(dx) % 4 === 2 && Math.abs(dz) % 4 === 2) id = 72;
      S(ax + dx, y, az + dz, id);
    }
    return out;
  }

  /* ---------- NPCs and floating labels ---------- */
  function label(text, color, scale) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d');
    x.font = 'bold 52px ' + getComputedStyle(document.body).fontFamily; const w = Math.min(500, x.measureText(text).width + 36);
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(256 - w / 2, 10, w, 76); x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 50);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true })); sp.scale.set(2.6 * (scale || 1), 0.49 * (scale || 1), 1); return sp;
  }
  function makeEntities() {
    removeEntities();
    [['AFK', '#7cf27c', '/afk', SP.x - 6], ['RTP', '#7cc8ff', '/rtp overworld', SP.x + 6]].forEach(([name, col, cmd, x]) => {
      const m = makeHumanoid('player'); const tag = label(name, col); tag.position.y = 2.35; m.add(tag);
      m.position.set(x + 0.5, SP.y + 1, SP.z + 9.5); scene.add(m); npcs.push({ m, cmd, name, pos: m.position });
    });
    const cols = { common: '#d0d0d0', rare: '#6aa8ff', epic: '#c77dff', legendary: '#ffcc33' };
    CRATES.forEach((k, i) => { const l = label(k[0].toUpperCase() + k.slice(1) + ' Crate', cols[k], 0.8); l.position.set(SP.x - 6 + i * 4 + 0.5, SP.y + 3.8, SP.z - 8.5); scene.add(l); labels.push(l); });
    const a = label('AFK — 1 shard every minute', '#7cf27c'); a.position.set(AF.x + 0.5, AF.y + 3.6, AF.z + 0.5); scene.add(a); labels.push(a);
  }
  function removeEntities() { for (const n of npcs) scene.remove(n.m); for (const l of labels) scene.remove(l); npcs = []; labels = []; }
  SMP.aim = function (eye, dir, maxT) {
    SMP.targetNPC = null; if (!SMP.on()) return;
    for (const n of npcs) {
      const p = n.pos, min = [p.x - 0.35, p.y, p.z - 0.35], max = [p.x + 0.35, p.y + 1.9, p.z + 0.35];
      let t0 = 0, t1 = 99, miss = false; const o = [eye.x, eye.y, eye.z], d = [dir.x, dir.y, dir.z];
      for (let i = 0; i < 3; i++) { const inv = 1 / d[i]; let a = (min[i] - o[i]) * inv, b = (max[i] - o[i]) * inv; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t1 < t0) { miss = true; break; } }
      if (!miss && t0 < Math.min(maxT, 5)) SMP.targetNPC = n;
    }
  };
  SMP.useNPC = function () { if (!SMP.on() || !SMP.targetNPC) return false; const c = SMP.targetNPC.cmd; say('> ' + c); SMP.command(c); return true; };
  SMP.use = function (t) {
    if (!SMP.on() || !t || t.id < 82 || t.id > 85) return false;
    openCrate(CRATES[t.id - 82]); return true;
  };

  /* ---------- each frame ---------- */
  SMP.update = function (dt) {
    if (!SMP.on() || !data) return;
    const P = G.player;
    for (const n of npcs) { const dx = P.pos.x - n.pos.x, dz = P.pos.z - n.pos.z; n.m.rotation.y = Math.atan2(dx, dz); const l = envLight(G.world, n.pos.x, n.pos.y + 1, n.pos.z, 0.2); n.m.traverse(o => { if (o.material && Array.isArray(o.material)) for (const mt of o.material) mt.color.setScalar(l); }); }
    // AFK room: one shard every minute
    if (Math.abs(P.pos.x - AF.x - 0.5) < 5 && Math.abs(P.pos.z - AF.z - 0.5) < 5 && Math.abs(P.pos.y - AF.y - 1) < 4) {
      afkT += dt; if (afkT >= 60) { afkT = 0; data.shards++; save(); say('+1 shard (' + data.shards + ' total)'); sfx('pop'); }
    } else afkT = 0;
    scoreT -= dt; if (scoreT <= 0) { scoreT = 0.5; drawScore(); }
  };
  function drawScore() {
    const el = $('#scoreboard'); el.classList.remove('hidden');
    const rows = [['Money', money(data.money)], ['Shards', data.shards], ['Kills', data.kills], ['Deaths', data.deaths], ['Online', MP.others.size + 1]];
    if (afkT > 0) rows.push(['Next shard', Math.ceil(60 - afkT) + 's']);
    el.innerHTML = '<h5>SMP</h5>' + rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('') + `<small>${Net.fakeIP(MP.code)}</small>`;
  }
  SMP.onKill = function (victim) { if (!data) return; data.kills++; data.money += 50; save(); say(`You defeated ${victim}: +$50`, 'good'); };
  SMP.onDeath = function () { if (!data || !SMP.on()) return; data.deaths++; save(); };

  /* ---------- menus ---------- */
  function menu(title, sub, items, onPick, extra) {
    $('#pmTitle').textContent = title; $('#pmSub').textContent = sub || '';
    const g = $('#pmGrid'); g.innerHTML = '';
    items.forEach((it, i) => {
      const b = document.createElement('button'); b.className = 'pmi' + (it.dim ? ' dim' : '');
      if (it.icon) { const im = document.createElement('img'); im.src = iconURL(it.icon); im.alt = ''; b.appendChild(im); }
      else if (it.glyph) { const s = document.createElement('span'); s.className = 'glyph'; s.textContent = it.glyph; s.style.color = it.color || '#fff'; b.appendChild(s); }
      const t = document.createElement('b'); t.textContent = it.label; b.appendChild(t);
      if (it.price) { const p = document.createElement('small'); p.textContent = it.price; b.appendChild(p); }
      b.addEventListener('click', () => { sfx('click'); onPick(it, i); });
      g.appendChild(b);
    });
    $('#pmExtra').innerHTML = ''; if (extra) $('#pmExtra').appendChild(extra);
    if (G.invOpen && !$('#pmenu').classList.contains('hidden')) return;
    releaseLock(); show('pmenu');
  }
  SMP.closeMenu = () => { show('hud'); if (mouseUser) requestLock(); updateLockHint(); };
  on('#pmClose', SMP.closeMenu);

  /* ---------- /shop and /sell ---------- */
  const SHOP = [[4, 16, 10], [7, 16, 40], [10, 8, 20], [58, 16, 15], [109, 8, 20], [132, 8, 50], [102, 4, 80], [104, 1, 250], [78, 1, 30], [25, 1, 10], [130, 1, 60], [135, 1, 100], [118, 1, 150], [121, 1, 150], [143, 1, 250], [144, 1, 400], [145, 1, 350], [146, 1, 250]];
  const SELL = { 4: 1, 2: 1, 5: 1, 6: 1, 3: 2, 7: 4, 19: 4, 21: 4, 8: 1, 38: 1, 39: 1, 101: 5, 102: 15, 103: 20, 104: 100, 141: 60, 138: 3, 137: 3, 106: 4, 131: 4, 133: 4, 107: 6, 132: 6, 134: 6, 26: 3, 139: 40, 140: 750, 10: 2, 108: 1, 105: 5, 109: 4, 13: 6, 14: 15, 15: 20, 16: 100 };
  function openShop() {
    menu('Shop', 'Balance: ' + money(data.money), SHOP.map(([id, n, p]) => ({ icon: id, label: (n > 1 ? n + '× ' : '') + labelOf(id), price: money(p), id, n, p, dim: data.money < p })), it => {
      if (data.money < it.p) { say("You can't afford that.", 'err'); return; }
      data.money -= it.p; const left = addItem(it.id, it.n); if (left) spawnDrop(it.id, left, G.player.pos.x, G.player.pos.y + 1, G.player.pos.z);
      save(); sfx('pop'); say(`Bought ${it.n}× ${labelOf(it.id)} for ${money(it.p)}`, 'good'); openShop();
    });
  }
  function openSell() {
    const rows = [];
    for (let i = 0; i < 36; i++) { const s = G.inv[i]; if (s && SELL[s.id]) rows.push({ icon: s.id, label: s.n + '× ' + labelOf(s.id), price: money(SELL[s.id] * s.n), slot: i }); }
    const all = document.createElement('button'); all.className = 'btn'; all.textContent = 'Sell everything listed';
    all.addEventListener('click', () => { let t = 0; for (const r of rows) { const s = G.inv[r.slot]; if (s) { t += SELL[s.id] * s.n; G.inv[r.slot] = null; } } data.money += t; updateHotbar(); save(); if (t) say('Sold everything for ' + money(t), 'good'); openSell(); });
    menu('Sell', rows.length ? 'Click a stack to sell it. Balance: ' + money(data.money) : 'You have nothing the shop buys. Balance: ' + money(data.money), rows, r => {
      const s = G.inv[r.slot]; if (!s) return; const t = SELL[s.id] * s.n; G.inv[r.slot] = null; data.money += t; updateHotbar(); save(); sfx('pop'); say(`Sold ${s.n}× ${labelOf(s.id)} for ${money(t)}`, 'good'); openSell();
    }, rows.length ? all : null);
  }

  /* ---------- shards, keys and crates ---------- */
  const SHARD_SHOP = [[151, 1, 40], [152, 1, 70], [153, 1, 60], [154, 1, 40], [150, 1, 50], [147, 1, 50], [148, 1, 40], [149, 1, 30], [104, 1, 5], [104, 8, 35], ['common', 1, 5], ['rare', 1, 15], ['epic', 1, 40], ['legendary', 1, 100]];
  const KEY_COL = { common: '#d0d0d0', rare: '#6aa8ff', epic: '#c77dff', legendary: '#ffcc33' };
  function openShardShop() {
    menu('Shard Shop', 'Shards: ' + data.shards + ' · earn 1 a minute with /afk', SHARD_SHOP.map(([id, n, p]) => typeof id === 'string'
      ? { glyph: 'KEY', color: KEY_COL[id], label: id[0].toUpperCase() + id.slice(1) + ' crate key', price: p + ' shards', key: id, p, dim: data.shards < p }
      : { icon: id, label: (n > 1 ? n + '× ' : '') + labelOf(id), price: p + ' shards', id, n, p, dim: data.shards < p }), it => {
      if (data.shards < it.p) { say('You need ' + it.p + ' shards for that.', 'err'); return; }
      data.shards -= it.p;
      if (it.key) { data.keys[it.key]++; say(`Bought a ${it.key} crate key. Open it at spawn or with /crates`, 'good'); }
      else { const left = addItem(it.id, it.n); if (left) spawnDrop(it.id, left, G.player.pos.x, G.player.pos.y + 1, G.player.pos.z); say(`Bought ${labelOf(it.id)} for ${it.p} shards`, 'good'); }
      save(); sfx('pop'); openShardShop();
    });
  }
  const LOOT = {
    common: [[107, 8], [102, 5], [101, 16], [58, 16], [109, 12], ['$', 200]],
    rare: [[143, 1], [146, 1], [118, 1], [121, 1], [104, 2], [141, 4], ['$', 750]],
    epic: [[104, 5], [129, 1], [126, 1], [151, 1], [154, 1], ['$', 2500], ['s', 20]],
    legendary: [[152, 1], [153, 1], [150, 1], [147, 1], [142, 1], [140, 1], [104, 16], ['$', 10000], ['s', 80]],
  };
  const lootName = ([a, n]) => a === '$' ? money(n) : a === 's' ? n + ' shards' : (n > 1 ? n + '× ' : '') + labelOf(a);
  function openCrate(kind) {
    if (!data) return;
    if (data.keys[kind] <= 0) { say(`You don't have a ${kind} crate key.`, 'err'); return; }
    const items = LOOT[kind].map(l => ({ icon: typeof l[0] === 'number' ? l[0] : null, glyph: l[0] === '$' ? '$' : l[0] === 's' ? '◆' : null, color: '#ffe066', label: lootName(l) }));
    const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = `Open ${kind} crate (${data.keys[kind]} key${data.keys[kind] === 1 ? '' : 's'})`;
    btn.addEventListener('click', () => {
      if (data.keys[kind] <= 0) { say(`You don't have a ${kind} crate key.`, 'err'); SMP.closeMenu(); return; }
      data.keys[kind]--;
      const rolls = kind === 'epic' || kind === 'legendary' ? 2 : 1, won = [];
      for (let r = 0; r < rolls; r++) {
        const l = LOOT[kind][Math.floor(Math.random() * LOOT[kind].length)]; won.push(lootName(l));
        if (l[0] === '$') data.money += l[1]; else if (l[0] === 's') data.shards += l[1];
        else { const left = addItem(l[0], l[1]); if (left) spawnDrop(l[0], left, G.player.pos.x, G.player.pos.y + 1, G.player.pos.z); }
      }
      save(); sfx('pop'); burst(74, G.player.pos.x - 0.5, G.player.pos.y + 1, G.player.pos.z - 0.5);
      say(`${kind[0].toUpperCase() + kind.slice(1)} crate: you won ${won.join(' and ')}!`, 'good'); openCrate(kind);
    });
    menu(kind[0].toUpperCase() + kind.slice(1) + ' Crate', `Possible rewards · you have ${data.keys[kind]} key${data.keys[kind] === 1 ? '' : 's'}`, items, () => { }, btn);
  }
  function openCrates() {
    menu('Crates', 'Buy keys in the Shard Shop (/shard shop), then open them here or at the chests at spawn.', CRATES.map(k => ({ glyph: 'KEY', color: KEY_COL[k], label: k[0].toUpperCase() + k.slice(1) + ' crate', price: data.keys[k] + ' key' + (data.keys[k] === 1 ? '' : 's'), k, dim: !data.keys[k] })), it => {
      if (!data.keys[it.k]) { say(`You don't have a ${it.k} crate key.`, 'err'); return; }
      openCrate(it.k);
    });
  }

  /* ---------- teleports: /rtp, /spawn, /afk, homes ---------- */
  function rtpOverworld() {
    const T = G.world.terrain;
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2, d = 20000 + Math.random() * 180000;
      const x = Math.round(Math.cos(a) * d) + 0.5, z = Math.round(Math.sin(a) * d) + 0.5, c = T.column(x, z);
      if (c.h > SEA + 1 || T.type === 'flat') { teleport(x, null, z); say(`Teleported ${Math.round(d).toLocaleString('en-US')} blocks from spawn. Build your base here!`, 'good'); if (!$('#pmenu').classList.contains('hidden')) SMP.closeMenu(); return; }
    }
    say('Could not find dry land, try again.', 'err');
  }
  function openRTP() { menu('Random teleport', 'Teleports you 20,000–200,000 blocks from spawn.', [{ icon: 1, label: 'Overworld' }], () => rtpOverworld()); }
  function openHomes() {
    const names = Object.keys(data.homes);
    menu('Homes', names.length ? 'Click a home to go there.' : 'No homes yet. Stand somewhere and type /sethome name', names.map(n => ({ icon: 130, label: n, price: data.homes[n].x.toFixed(0) + ', ' + data.homes[n].y.toFixed(0) + ', ' + data.homes[n].z.toFixed(0), n })), it => { goHome(it.n); SMP.closeMenu(); });
  }
  function goHome(n) { const h = data.homes[n]; if (!h) { say(`You don't have a home called "${n}". Type /homes to see them.`, 'err'); return; } teleport(h.x, h.y, h.z); say('Teleported to home ' + n, 'good'); }

  /* ---------- commands ---------- */
  const HELP = ['/shop — buy items', '/sell — sell items for money', '/afk — go to the AFK room (1 shard a minute)', '/shard shop — spend shards', '/crates — open crate keys', '/rtp — random teleport into the wild', '/spawn — back to spawn', '/sethome name · /home name · /homes · /delhome name', '/bal — your money'];
  SMP.command = function (raw) {
    if (!data) { say('Loading your data, try again in a moment.', 'err'); return true; }
    const parts = raw.trim().slice(1).split(/\s+/), c = (parts[0] || '').toLowerCase(), arg = parts.slice(1).join(' ');
    const name = (arg || 'home').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'home';
    switch (c) {
      case 'help': HELP.forEach(h => say(h)); return true;
      case 'bal': case 'balance': case 'money': say('Balance: ' + money(data.money) + ' · Shards: ' + data.shards); return true;
      case 'shop': openShop(); return true;
      case 'sell': openSell(); return true;
      case 'shard': case 'shards': case 'shardshop': if (c === 'shard' && arg && !/shop/i.test(arg)) return false; openShardShop(); return true;
      case 'crates': case 'crate': openCrates(); return true;
      case 'afk': teleport(AF.x + 0.5, AF.y + 1, AF.z + 0.5); say('You are AFK. Stay in this room to earn 1 shard every minute. Type /spawn to leave.', 'good'); return true;
      case 'spawn': teleport(...SMP.spawnPos()); say('Teleported to spawn', 'good'); return true;
      case 'rtp': if (/overworld/i.test(arg)) rtpOverworld(); else openRTP(); return true;
      case 'sethome': {
        if (!data.homes[name] && Object.keys(data.homes).length >= MAX_HOMES) { say(`You can have ${MAX_HOMES} homes. Delete one with /delhome name`, 'err'); return true; }
        const P = G.player; data.homes[name] = { x: +P.pos.x.toFixed(2), y: +P.pos.y.toFixed(2), z: +P.pos.z.toFixed(2) }; save(); say(`Home "${name}" set here.`, 'good'); return true;
      }
      case 'home': goHome(name); return true;
      case 'homes': openHomes(); return true;
      case 'delhome': case 'deletehome': case 'removehome': if (!data.homes[name]) { say(`You don't have a home called "${name}".`, 'err'); return true; } delete data.homes[name]; save(); say(`Home "${name}" deleted.`, 'good'); return true;
      case 'delete': if (/^home\b/i.test(arg)) return SMP.command('/delhome ' + arg.replace(/^home\s*/i, '')); return false;
      default: return false;
    }
  };
})();
