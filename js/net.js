/* Voxelia network layer: Firebase Realtime Database + anonymous sign-in.
   The SDK is loaded on demand from Google's CDN, so single-player never needs the network. */
(function () {
  const SDK = 'https://www.gstatic.com/firebasejs/12.12.0/';
  const Net = window.Net = { ok: false, uid: null, err: null };
  let F = null, db = null, p = null;

  Net.init = function () {
    if (p) return p;
    p = (async () => {
      const [app, auth, rtdb] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-database.js')]);
      F = Object.assign({}, app, auth, rtdb);
      const a = F.initializeApp(window.FIREBASE_CONFIG);
      db = F.getDatabase(a);
      const cred = await F.signInAnonymously(F.getAuth(a));
      Net.uid = cred.user.uid; Net.ok = true;
      return true;
    })();
    p.catch(e => { Net.err = e; p = null; });
    return p;
  };
  const R = path => F.ref(db, path);

  // Create a new online world (the creator becomes its owner).
  // Every online world gets a made-up server address (it only looks like an IP) that points to its code.
  Net.fakeIP = function (id) { let h = 2166136261; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } h >>>= 0; return `${60 + (h >>> 24) % 140}.${(h >>> 16) & 255}.${(h >>> 8) & 255}.${1 + (h & 255) % 254}`; };
  const ipKey = ip => ip.replace(/\./g, '-');
  Net.createWorld = async function (meta) {
    await Net.init();
    await F.set(R(`worlds/${meta.id}/meta`), { name: meta.name.slice(0, 32), seed: meta.seed | 0, type: meta.type, mode: meta.mode, owner: Net.uid, created: Date.now(), public: false });
    await F.set(R(`ips/${ipKey(Net.fakeIP(meta.id))}`), meta.id).catch(e => console.warn('ip', e));
  };
  Net.resolveAddress = async function (ip) { await Net.init(); const s = await F.get(R(`ips/${ipKey(ip)}`)); return s.exists() ? s.val() : null; };
  // Public servers: listed by their owner, with how many players are online right now.
  Net.listServers = async function () {
    await Net.init();
    const s = await F.get(F.query(R('servers'), F.orderByChild('updated'), F.limitToLast(40)));
    const list = []; s.forEach(c => { list.push(Object.assign({ id: c.key }, c.val())); });
    await Promise.all(list.map(async sv => { try { const p = await F.get(R(`worlds/${sv.id}/players`)); const now = Date.now(); let n = 0; p.forEach(c => { const v = c.val(); if (v && now - (v.t || 0) < 120000) n++; }); sv.online = n; } catch (e) { sv.online = 0; } }));
    return list.sort((a, b) => (b.online - a.online) || (b.updated - a.updated));
  };
  Net.setPublic = async function (id, pub, meta) {
    await F.update(R(`worlds/${id}/meta`), { public: !!pub });
    if (pub) await F.set(R(`servers/${id}`), { name: meta.name.slice(0, 32), ip: Net.fakeIP(id), mode: meta.mode, updated: F.serverTimestamp() });
    else await F.remove(R(`servers/${id}`));
  };
  Net.setDefaultMode = async function (id, mode, pub) {
    await F.update(R(`worlds/${id}/meta`), { mode });
    if (pub) await F.update(R(`servers/${id}`), { mode, updated: F.serverTimestamp() }).catch(() => { });
  };
  Net.touchServer = function (id) { F.update(R(`servers/${id}`), { updated: F.serverTimestamp() }).catch(() => { }); };
  Net.setOp = function (id, uid, name) { return name ? F.set(R(`worlds/${id}/ops/${uid}`), name.slice(0, 16)) : F.remove(R(`worlds/${id}/ops/${uid}`)); };
  // Read a world's settings and every changed block.
  Net.fetchWorld = async function (id) {
    await Net.init();
    const m = await F.get(R(`worlds/${id}/meta`));
    if (!m.exists()) return null;
    const [e, o] = await Promise.all([F.get(R(`worlds/${id}/edits`)), F.get(R(`worlds/${id}/ops`))]);
    return { meta: m.val(), edits: e.exists() ? e.val() : {}, ops: o.exists() ? o.val() : {} };
  };

  let subs = [], wid = null, pending = {}, flushT = null, meRef = null;
  Net.enter = function (id, h) {
    wid = id;
    const on = (fn, ref, cb) => subs.push(fn(ref, cb));
    const edits = R(`worlds/${id}/edits`);
    on(F.onChildAdded, edits, s => h.chunk(s.key, s.val()));
    on(F.onChildChanged, edits, s => h.chunk(s.key, s.val()));
    const players = R(`worlds/${id}/players`);
    on(F.onChildAdded, players, s => { if (s.key !== Net.uid) h.player(s.key, s.val(), 'add'); });
    on(F.onChildChanged, players, s => { if (s.key !== Net.uid) h.player(s.key, s.val(), 'change'); });
    on(F.onChildRemoved, players, s => { if (s.key !== Net.uid) h.player(s.key, null, 'remove'); });
    subs.push(F.onValue(R(`worlds/${id}/meta`), s => { if (s.exists()) h.meta(s.val()); }));
    subs.push(F.onValue(R(`worlds/${id}/ops`), s => h.ops(s.exists() ? s.val() : {})));
    subs.push(F.onValue(R(`worlds/${id}/plugins`), s => h.plugins(s.exists() ? s.val() : {})));
    const drops = R(`worlds/${id}/drops`);
    on(F.onChildAdded, drops, s => h.drop(s.key, s.val(), 'add'));
    on(F.onChildRemoved, drops, s => h.drop(s.key, null, 'remove'));
    on(F.onChildAdded, R(`worlds/${id}/hits/${Net.uid}`), s => { h.hit(s.val()); F.remove(s.ref || R(`worlds/${id}/hits/${Net.uid}/${s.key}`)).catch(() => { }); });
    const chat = F.query(R(`worlds/${id}/chat`), F.orderByChild('t'), F.limitToLast(25));
    on(F.onChildAdded, chat, s => h.chat(s.val()));
    meRef = R(`worlds/${id}/players/${Net.uid}`);
    F.onDisconnect(meRef).remove();
  };
  Net.leave = function () {
    for (const u of subs) try { u(); } catch (e) { }
    subs = [];
    if (meRef) { F.remove(meRef).catch(() => { }); meRef = null; }
    flush(); wid = null;
  };
  Net.sendPlayer = function (s) {
    if (!meRef) return;
    F.set(meRef, Object.assign(s, { t: F.serverTimestamp() })).catch(e => console.warn('player sync', e));
  };
  // Block changes are batched and sent about 8 times a second.
  Net.edit = function (chunk, idx, id) {
    if (!wid) return;
    pending[chunk + '/' + idx] = id;
    if (!flushT) flushT = setTimeout(flush, 120);
  };
  function flush() {
    clearTimeout(flushT); flushT = null;
    if (!wid || !Object.keys(pending).length) { pending = {}; return; }
    const batch = pending; pending = {};
    F.update(R(`worlds/${wid}/edits`), batch).catch(e => console.warn('edit sync', e));
  }
  // Player vs player: the hit is delivered to the target, who applies it and deletes it.
  Net.hit = function (target, dmg, kx, kz) {
    if (!wid) return;
    F.set(F.push(R(`worlds/${wid}/hits/${target}`)), { from: Net.uid, dmg: Math.max(0, Math.min(60, dmg)), kx: Math.max(-2, Math.min(2, kx)), kz: Math.max(-2, Math.min(2, kz)), t: F.serverTimestamp() }).catch(e => console.warn('hit', e));
  };
  // Shared dropped items
  Net.dropKey = () => wid ? F.push(R(`worlds/${wid}/drops`)).key : null;
  Net.putDrop = function (key, d) { if (wid) F.set(R(`worlds/${wid}/drops/${key}`), Object.assign(d, { by: Net.uid, t: F.serverTimestamp() })).catch(e => console.warn('drop', e)); };
  Net.claimDrop = async function (key) {
    if (!wid) return false;
    try { const r = await F.runTransaction(R(`worlds/${wid}/drops/${key}`), cur => cur === null ? undefined : null); return r.committed; } catch (e) { console.warn('claim', e); return false; }
  };
  Net.removeDrop = function (key) { if (wid) F.remove(R(`worlds/${wid}/drops/${key}`)).catch(() => { }); };
  // Server plugins (owner only) and each player's plugin data (money, shards, homes...)
  Net.setPlugin = (id, name, on) => on ? F.set(R(`worlds/${id}/plugins/${name}`), true) : F.remove(R(`worlds/${id}/plugins/${name}`));
  Net.getPdata = async id => { const s = await F.get(R(`worlds/${id}/pdata/${Net.uid}`)); return s.exists() ? s.val() : null; };
  Net.setPdata = (id, d) => F.set(R(`worlds/${id}/pdata/${Net.uid}`), d).catch(e => console.warn('pdata', e));
  Net.sendChat = function (name, text) {
    if (!wid) return;
    F.set(F.push(R(`worlds/${wid}/chat`)), { uid: Net.uid, name, text: text.slice(0, 200), t: F.serverTimestamp() }).catch(e => console.warn('chat', e));
  };
})();
