// BALLZ – Client: Verbindung, Eingabe, Benutzeroberfläche, Shop
(() => {
  const { BALLS, BALL_IDS, RARITY, STARTER_BALLS, rollRarity, randomBallOfRarity } = BallData;
  const { Match, C } = BallGame;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const desktop = window.ballzDesktop || null;

  // ---------- Profil ----------
  const PKEY = 'ballz_profile_v1';
  let profile;
  try { profile = JSON.parse(localStorage.getItem(PKEY)); } catch { profile = null; }
  if (!profile || !Array.isArray(profile.owned)) {
    profile = { name: '', coins: 1200, gems: 20, owned: STARTER_BALLS.slice(), lastDaily: 0, server: '' };
  }
  profile.owned = profile.owned.filter((b) => BALLS[b]);
  const save = () => localStorage.setItem(PKEY, JSON.stringify(profile));
  save();

  function updateWallet(bump) {
    $('#w-coins').textContent = profile.coins.toLocaleString('de-DE');
    $('#w-gems').textContent = profile.gems.toLocaleString('de-DE');
    if (bump) {
      const el = $(bump === 'g' ? '.pill.gem' : '.pill.coin');
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    }
  }
  updateWallet();

  function toast(text, cls = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + cls;
    el.textContent = text;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), 3100);
  }

  // ---------- Snapshot-Ansicht mit Interpolation ----------
  function decode(s) {
    const players = new Map();
    for (const p of s.pl) players.set(p[0], { id: p[0], name: p[1], color: p[2], hearts: p[3], wins: p[4], bot: p[5], choice: p[6], alive: p[7], locked: p[8], side: p[9] });
    return {
      ph: s.ph, st: s.st, tm: s.tm, rd: s.rd, bx: s.bx, bt: s.bt, host: s.host, man: s.man, room: s.room,
      players, res: s.res, mres: s.mres, you: s.you,
      balls: s.b.map((a) => ({ id: a[0], owner: a[1], type: a[2], x: a[3], y: a[4], vx: a[5], vy: a[6], hp: a[7], maxHp: a[8], r: a[9], fl: a[10], charge: a[11] })),
      proj: s.pr.map((a) => ({ id: a[0], kind: a[1], x: a[2], y: a[3], a: a[4] / 100 })),
      haz: s.hz.map((a) => ({ id: a[0], kind: a[1], x: a[2], y: a[3], r: a[4], life: a[5] / 10, max: a[6] / 10, armed: a[7] })),
    };
  }

  class View {
    constructor(delay) { this.delay = delay; this.snaps = []; this.offset = null; this.evq = []; this.latest = null; }
    push(raw) {
      const s = decode(raw);
      const now = performance.now() / 1000;
      const o = now - s.st;
      if (this.offset === null || o < this.offset || Math.abs(o - this.offset) > 1) this.offset = o;
      else this.offset += (o - this.offset) * 0.02;
      if (this.latest && s.st < this.latest.st) { this.snaps = []; this.evq = []; }
      this.snaps.push(s);
      if (this.snaps.length > 40) this.snaps.shift();
      for (const e of raw.ev || []) this.evq.push({ at: s.st, e });
      this.latest = s;
    }
    frame() {
      if (!this.latest) return { state: null, events: [] };
      const rt = performance.now() / 1000 - this.offset - this.delay;
      const events = [];
      while (this.evq.length && this.evq[0].at <= rt + 0.0001) events.push(this.evq.shift().e);
      if (this.evq.length > 400) { events.push(...this.evq.map((q) => q.e)); this.evq = []; }
      const sn = this.snaps;
      let a = null, b = null;
      for (let i = sn.length - 1; i >= 0; i--) {
        if (sn[i].st <= rt) { a = sn[i]; b = sn[i + 1] || null; break; }
      }
      if (!a) return { state: sn[0], events };
      if (!b) return { state: a, events };
      const t = Math.max(0, Math.min(1, (rt - a.st) / (b.st - a.st || 1)));
      const am = new Map(a.balls.map((x) => [x.id, x]));
      const pm = new Map(a.proj.map((x) => [x.id, x]));
      const lerp = (p, q) => p + (q - p) * t;
      const balls = b.balls.map((x) => {
        const y = am.get(x.id);
        return y ? { ...x, x: lerp(y.x, x.x), y: lerp(y.y, x.y) } : x;
      });
      const proj = b.proj.map((x) => {
        const y = pm.get(x.id);
        return y ? { ...x, x: lerp(y.x, x.x), y: lerp(y.y, x.y) } : x;
      });
      return { state: { ...b, balls, proj, bx: lerp(a.bx, b.bx) }, events };
    }
  }

  // ---------- Clients ----------
  class LocalClient {
    constructor({ demo, name, owned }) {
      this.local = true;
      this.match = new Match({ demo });
      this.view = new View(0);
      this.id = demo ? null : 'me';
      if (!demo) this.match.addPlayer('me', name, owned);
      this.acc = 0;
    }
    tick(dt) {
      this.acc += Math.min(dt, 0.1);
      let stepped = false;
      while (this.acc >= 1 / 60) { this.match.update(1 / 60); this.acc -= 1 / 60; stepped = true; }
      if (stepped) {
        const s = this.match.snapshot();
        s.you = this.id ? this.match.youInfo(this.id) : null;
        this.match.events = [];
        this.view.push(s);
      }
    }
    send(msg) {
      if (msg.type === 'chat') this.match.events.push({ t: 'emote', id: this.id, text: msg.text });
      else this.match.input(this.id, msg);
    }
    close() {}
  }

  function serverURL() {
    let addr = (profile.server || (window.ballzDesktop && window.BALLZ_SERVER) || '').trim();
    if (!addr) return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
    if (/^https?:\/\//.test(addr)) addr = addr.replace(/^http/, 'ws');
    else if (!/^wss?:\/\//.test(addr)) addr = 'ws://' + addr;
    return addr.replace(/\/+$/, '') + (addr.endsWith('/ws') ? '' : '/ws');
  }

  class NetClient {
    constructor(opts, h) {
      this.local = false;
      this.view = new View(0.1);
      this.id = null;
      try { this.ws = new WebSocket(serverURL()); } catch { setTimeout(() => h.onClose && h.onClose(false), 0); return; }
      this.ws.onopen = () => this.send({ type: 'join', name: opts.name, owned: opts.owned, room: opts.room, create: opts.create });
      this.ws.onmessage = (m) => {
        let msg; try { msg = JSON.parse(m.data); } catch { return; }
        if (msg.type === 's') this.view.push(msg);
        else if (msg.type === 'joined') { this.id = msg.id; this.room = msg.room; this.private = msg.private; h.onJoined && h.onJoined(msg); }
        else if (msg.type === 'error') h.onError && h.onError(msg.msg);
      };
      this.ws.onclose = () => h.onClose && h.onClose(this.id != null);
    }
    tick() {}
    send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
    close() { if (!this.ws) return; this.ws.onclose = null; try { this.ws.close(); } catch {} }
  }

  // ---------- Online ohne Server: Peer-to-Peer (WebRTC über PeerJS) ----------
  const P2P_PREFIX = 'ballz-camery12-v1-';
  const PEER_OPTS = Object.assign({ debug: 0 }, window.BALLZ_PEER || {});

  function openPeer(id) {
    return new Promise((resolve, reject) => {
      if (typeof Peer === 'undefined') { reject(Object.assign(new Error('PeerJS fehlt'), { type: 'network' })); return; }
      const p = id ? new Peer(id, PEER_OPTS) : new Peer(PEER_OPTS);
      const to = setTimeout(() => { p.destroy(); reject(Object.assign(new Error('timeout'), { type: 'network' })); }, 12000);
      const onErr = (e) => { clearTimeout(to); p.destroy(); reject(e); };
      p.once('error', onErr);
      p.once('open', () => { clearTimeout(to); p.off('error', onErr); p.on('error', () => {}); resolve(p); });
    });
  }

  // Verbindet als Gast und wartet auf die Zusage des Hosts
  function joinPeer(peer, hostId, name, owned) {
    return new Promise((resolve, reject) => {
      const c = peer.connect(hostId, { reliable: true, serialization: 'json' });
      let done = false;
      const fail = (msg) => { if (done) return; done = true; clearTimeout(to); peer.off('error', onErr); try { c.close(); } catch {} reject(new Error(msg)); };
      const onErr = (e) => { if (e.type === 'peer-unavailable') fail('Raum nicht gefunden.'); };
      const to = setTimeout(() => fail('Keine Verbindung zum Gegner möglich.'), 12000);
      peer.on('error', onErr);
      c.on('open', () => c.send({ type: 'join', name, owned }));
      c.on('data', (m) => {
        if (done || !m) return;
        if (m.type === 'joined') { done = true; clearTimeout(to); peer.off('error', onErr); resolve({ conn: c, id: m.id, room: m.room }); }
        else if (m.type === 'error') fail(m.msg);
      });
    });
  }

  class HostClient {
    constructor({ peer, name, owned, manual, room, quick }) {
      this.local = true; this.p2p = true;
      this.peer = peer; this.room = room; this.quick = quick;
      this.match = new Match({ manual });
      this.match.addPlayer('me', name, owned);
      this.view = new View(0);
      this.id = 'me';
      this.conns = new Map();
      this.acc = 0; this.steps = 0; this.netEv = [];
      peer.on('connection', (c) => this.accept(c));
    }
    accept(c) {
      c.on('data', (m) => {
        if (!m || typeof m !== 'object') return;
        if (m.type === 'join') {
          if (this.conns.size >= 1 || this.match.phase !== 'waiting') { c.send({ type: 'error', msg: 'Dieser Raum ist schon voll.' }); setTimeout(() => c.close(), 500); return; }
          this.conns.set(c.peer, c);
          this.match.addPlayer(c.peer, String(m.name || 'Gast').replace(/[<>]/g, '').slice(0, 16), m.owned);
          c.send({ type: 'joined', id: c.peer, room: this.room });
          Sfx.play('go');
        } else if (!this.conns.has(c.peer)) return;
        else if (m.type === 'chat') this.match.events.push({ t: 'emote', id: c.peer, text: String(m.text || '').slice(0, 24) });
        else if (m.type !== 'start') this.match.input(c.peer, m);
      });
      c.on('close', () => {
        if (!this.conns.has(c.peer)) return;
        this.conns.delete(c.peer);
        this.match.removePlayer(c.peer);
        toast('Dein Gegner hat das Spiel verlassen', 'e');
      });
    }
    tick(dt) {
      this.acc += Math.min(dt, 0.1);
      let stepped = false;
      this.localEv = this.localEv || [];
      while (this.acc >= 1 / 60) {
        this.match.update(1 / 60);
        this.acc -= 1 / 60; stepped = true; this.steps++;
        const ev = this.match.events;
        this.match.events = [];
        this.localEv.push(...ev);
        if (!this.conns.size) { this.netEv = []; continue; }
        this.netEv.push(...ev);
        if (this.steps % 3 === 0) {
          const s = this.match.snapshot();
          s.ev = this.netEv; s.room = this.room; s.type = 's';
          for (const [id, c] of this.conns) { s.you = this.match.youInfo(id); try { c.send(s); } catch {} }
          this.netEv = [];
        }
      }
      if (stepped) {
        const s = this.match.snapshot();
        s.ev = this.localEv; this.localEv = [];
        s.room = this.room;
        s.you = this.match.youInfo('me');
        this.view.push(s);
      }
      // Lobby-Platz freigeben, sobald das Duell läuft
      if (this.quick && this.match.phase !== 'waiting' && !this.peer.disconnected) this.peer.disconnect();
    }
    send(msg) {
      if (msg.type === 'chat') this.match.events.push({ t: 'emote', id: 'me', text: msg.text });
      else this.match.input('me', msg);
    }
    close() { for (const c of this.conns.values()) try { c.close(); } catch {} this.peer.destroy(); }
  }

  class GuestClient {
    constructor({ peer, conn, id, room, onClose }) {
      this.local = false; this.p2p = true;
      this.peer = peer; this.conn = conn; this.id = id; this.room = room;
      this.view = new View(0.1);
      conn.on('data', (m) => { if (m && m.type === 's') this.view.push(m); });
      conn.on('close', () => onClose && onClose());
    }
    tick() {}
    send(o) { if (this.conn.open) this.conn.send(o); }
    close() { try { this.conn.close(); } catch {} this.peer.destroy(); }
  }

  async function startOnline(extra, name, owned, token) {
    const onClose = () => { if (client && client.p2p && !client.local) { toast('Verbindung zum Gegner verloren', 'e'); showMenu(); } };
    if (extra.create) {
      for (let i = 0; i < 5; i++) {
        const code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('');
        try {
          const peer = await openPeer(P2P_PREFIX + 'r-' + code);
          return new HostClient({ peer, name, owned, manual: true, room: code });
        } catch (e) { if (e.type !== 'unavailable-id') throw e; }
      }
      throw new Error('Kein freier Raum-Code gefunden.');
    }
    if (extra.room) {
      const peer = await openPeer();
      try {
        const r = await joinPeer(peer, P2P_PREFIX + 'r-' + extra.room, name, owned);
        return new GuestClient({ peer, ...r, onClose });
      } catch (e) { peer.destroy(); throw e; }
    }
    // Schnelles Spiel: freien Lobby-Platz belegen oder einem wartenden Spieler beitreten
    let guestPeer = null;
    for (let slot = 0; slot < 12; slot++) {
      if (token !== startToken) { if (guestPeer) guestPeer.destroy(); return null; }
      const id = P2P_PREFIX + 'q' + slot;
      try {
        const peer = await openPeer(id);
        if (guestPeer) guestPeer.destroy();
        return new HostClient({ peer, name, owned, manual: false, room: null, quick: true });
      } catch (e) {
        if (e.type !== 'unavailable-id') throw e;
      }
      try {
        guestPeer = guestPeer || await openPeer();
        const r = await joinPeer(guestPeer, id, name, owned);
        return new GuestClient({ peer: guestPeer, ...r, onClose });
      } catch (e) { /* Platz voll oder weg -> nächster */ }
    }
    if (guestPeer) guestPeer.destroy();
    throw new Error('Alle Lobbys sind voll.');
  }
  let startToken = 0;

  // ---------- Renderer & Zustand ----------
  const renderer = new Renderer($('#game'));
  let demo = new LocalClient({ demo: true });
  let client = null;
  let lastMode = null;
  const freshUI = () => ({ phase: null, pickKey: '', lastCoins: 0, lastGems: 0, lastTick: -1, hearts: {}, plateKey: '', aim: null, aimSent: 0, round: 0 });
  let ui = freshUI();
  let overlay = null; // 'shop' | 'inv' | null

  function screens(show) {
    for (const id of ['menu', 'pick', 'aim', 'waiting', 'matchres', 'shop', 'inv']) $('#' + id).classList.toggle('hidden', !show.includes(id));
  }

  function showMenu() {
    startToken++;
    if (client) { client.close(); client = null; }
    ui = freshUI();
    overlay = null;
    screens(['menu']);
    $('#hud').classList.add('hidden');
    document.body.classList.remove('ingame');
    document.body.classList.remove('hide-round');
    $('#banner').classList.add('hidden');
    $('#freepick').classList.add('hidden');
    $('#btn-daily').classList.toggle('hidden', Date.now() - (profile.lastDaily || 0) < 20 * 3600e3);
    renderer.trails.clear();
  }

  function startGame(mode, extra = {}) {
    Sfx.init();
    Sfx.play('click');
    const name = ($('#name').value.trim() || 'Spieler' + Math.floor(Math.random() * 900 + 100)).slice(0, 16);
    profile.name = name;
    profile.server = $('#server-addr').value.trim();
    save();
    if (client) client.close();
    lastMode = { mode, extra };
    ui = freshUI();
    renderer.trails.clear();
    const opts = { name, owned: profile.owned, ...extra };
    const token = ++startToken;
    if (mode === 'offline') {
      client = new LocalClient({ name, owned: profile.owned });
    } else if (profile.server) {
      let joined = false;
      client = new NetClient(opts, {
        onJoined: (m) => { joined = true; if (m.private) toast('Raum ' + m.room + ' – teile den Code mit deinem Freund!'); },
        onError: (msg) => { toast(msg, 'e'); showMenu(); },
        onClose: () => { if (!client || client.local) return; toast(joined ? 'Verbindung getrennt' : 'Server nicht erreichbar', 'e'); showMenu(); },
      });
    } else {
      screens(['waiting']);
      $('#wait-title').textContent = extra.room ? 'Verbinde mit Raum ' + extra.room + '…' : extra.create ? 'Erstelle Raum…' : 'Suche Gegner online…';
      $('#wait-code').innerHTML = ''; $('#wait-players').innerHTML = '';
      $('#wait-timer').innerHTML = '<div class="wait-spin"></div>';
      startOnline(extra, name, profile.owned, token).then((c) => {
        if (!c) return;
        if (token !== startToken) { c.close(); return; }
        client = c;
        if (extra.create) toast('Raum ' + c.room + ' – schick den Code deinem Freund!');
      }).catch((e) => {
        if (token !== startToken) return;
        const net = e && (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'browser-incompatible');
        toast(net ? 'Keine Internetverbindung zur Online-Lobby' : (e && e.message) || 'Online-Fehler', 'e');
        if (!extra.room && !extra.create) { toast('Duell gegen Bot (offline)'); client = new LocalClient({ name, owned: profile.owned }); screens([]); }
        else showMenu();
      });
      return;
    }
    screens([]);
  }

  // ---------- Menü ----------
  $('#name').value = profile.name || '';
  $('#server-addr').value = profile.server || '';
  if (desktop && desktop.lanIPs && desktop.lanIPs.length) {
    $('#lan-info').innerHTML = `Dein PC ist ein Server! Freunde im selben WLAN tragen hier ein:<br>${desktop.lanIPs.map((ip) => `<b>${esc(ip)}:${desktop.port}</b>`).join('<br>')}`;
  } else if (location.host) {
    $('#lan-info').textContent = 'Aktueller Server: ' + location.host;
  }
  $('#btn-play').onclick = () => startGame('online');
  $('#btn-offline').onclick = () => startGame('offline');
  $('#btn-create').onclick = () => startGame('online', { create: true });
  $('#btn-join').onclick = () => {
    const code = $('#room-code').value.trim().toUpperCase();
    if (code.length !== 4) { toast('Bitte 4-stelligen Code eingeben', 'e'); return; }
    startGame('online', { room: code });
  };
  $('#btn-shop').onclick = () => { Sfx.init(); Sfx.play('click'); openShop(); };
  $('#btn-inv').onclick = () => { Sfx.init(); Sfx.play('click'); openInv(); };
  $('#btn-daily').onclick = () => {
    profile.lastDaily = Date.now(); profile.coins += 300; profile.gems += 10; save();
    updateWallet('c'); Sfx.init(); Sfx.play('coin');
    toast('+300 ● Münzen', 'c'); toast('+10 ◆ Diamanten', 'g');
    $('#btn-daily').classList.add('hidden');
  };
  $$('.close-screen').forEach((b) => (b.onclick = () => { Sfx.play('click'); overlay = null; screens(['menu']); }));
  $('#btn-leave').onclick = showMenu;
  $('#btn-wait-leave').onclick = showMenu;
  $('#btn-menu').onclick = showMenu;
  $('#btn-again').onclick = () => { Sfx.play('click'); $('#matchres').classList.add('hidden'); };
  $('#btn-new').onclick = () => { if (lastMode) startGame(lastMode.mode === 'offline' ? 'offline' : 'online'); };
  $('.close-modal').onclick = () => $('#freepick').classList.add('hidden');

  const sndBtn = $('#btn-sound'), musBtn = $('#btn-music');
  const refreshSnd = () => { sndBtn.textContent = Sfx.muted ? '🔇' : '🔊'; musBtn.classList.toggle('off', !Sfx.music); };
  sndBtn.onclick = () => { Sfx.init(); Sfx.setMuted(!Sfx.muted); refreshSnd(); };
  musBtn.onclick = () => { Sfx.init(); Sfx.setMusic(!Sfx.music); refreshSnd(); };
  refreshSnd();
  window.addEventListener('pointerdown', () => Sfx.init(), { once: true });

  // ---------- Eingabe (Zielen) ----------
  const input = { sx: innerWidth / 2, sy: innerHeight / 2, down: false };
  const cv = $('#game');
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => { input.sx = e.clientX; input.sy = e.clientY; input.down = true; aimAt(true); });
  window.addEventListener('pointermove', (e) => { input.sx = e.clientX; input.sy = e.clientY; if (input.down) aimAt(false); });
  window.addEventListener('pointerup', () => { input.down = false; });
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') { if (e.key === 'Enter' && e.target.id === 'name') $('#btn-play').click(); return; }
    const k = e.key.toLowerCase();
    if (['1', '2', '3', '4'].includes(k)) emote(['GG', '😂', '😡', '🔥'][+k - 1]);
    if ((k === ' ' || k === 'enter') && ui.phase === 'aim') { e.preventDefault(); lockAim(); }
    if (ui.phase === 'aim' && (k === 'arrowleft' || k === 'a')) { ui.aim = (ui.aim ?? 0) - 0.08; sendAim(true); }
    if (ui.phase === 'aim' && (k === 'arrowright' || k === 'd')) { ui.aim = (ui.aim ?? 0) + 0.08; sendAim(true); }
  });
  let lastEmote = 0;
  function emote(text) {
    if (!client || performance.now() - lastEmote < 1200) return;
    lastEmote = performance.now();
    client.send({ type: 'chat', text });
  }
  $$('#emote-bar button').forEach((b) => b.addEventListener('pointerdown', (e) => { e.stopPropagation(); emote(b.dataset.e); }));

  function myAimBall() {
    const s = ui.lastState;
    if (!s || !client) return null;
    return s.balls.find((b) => b.owner === client.id) || null;
  }
  function aimAt() {
    if (!client || ui.phase !== 'aim' || (ui.lastState && ui.lastState.you && ui.lastState.you.locked)) return;
    const b = myAimBall();
    if (!b) return;
    const w = renderer.screenToWorld(input.sx, input.sy);
    if (Math.hypot(w.x - b.x, w.y - b.y) < 8) return;
    ui.aim = Math.atan2(w.y - b.y, w.x - b.x);
    sendAim(false);
  }
  function sendAim(force) {
    const now = performance.now();
    if (!force && now - ui.aimSent < 60) return;
    ui.aimSent = now;
    client.send({ type: 'aim', a: ui.aim });
  }
  function lockAim() {
    if (!client || ui.phase !== 'aim') return;
    client.send({ type: 'lock', a: ui.aim });
    Sfx.play('select');
  }
  $('#btn-lock').onclick = lockAim;

  // ---------- Banner ----------
  let bannerTimer = null;
  function banner(html, color = '#ffd23f', ms = 1600) {
    const el = $('#banner');
    el.innerHTML = html;
    el.style.color = color;
    el.classList.remove('hidden');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  // ---------- Karten ----------
  function statBars(id) {
    const d = BALLS[id];
    const row = (lbl, v, max, col) => `<div class="stat"><span>${lbl}</span><i><b style="width:${Math.min(100, (v / max) * 100)}%;background:${col}"></b></i></div>`;
    return `<div class="stats">${row('Leben', d.hp, 230, '#5dff7a')}${row('Tempo', d.speed, 320, '#38e1ff')}${row('Schaden', d.dmg, 14, '#ff4d6d')}${row('Größe', d.r, 44, '#ffd23f')}</div>`;
  }
  function cardHTML(id, selected, extraLabel = '') {
    const d = BALLS[id], R = RARITY[d.rarity];
    return `<div class="card ${d.rarity} ${selected ? 'selected' : ''}" data-ball="${id}">
      <h3 style="color:${d.color === '#1a0638' ? '#b26bff' : d.color}">${d.name}</h3>
      <div class="art"><img src="${Sprites.iconURL(id, 160)}" alt=""></div>
      <span class="rar" style="background:${R.color}">${R.name}${extraLabel}</span>
      <p>${d.desc}</p>${statBars(id)}</div>`;
  }
  function cellHTML(id, locked = false) {
    const d = BALLS[id];
    return `<div class="bcell ${d.rarity} ${locked ? 'locked' : ''}" data-ball="${id}"><img src="${Sprites.iconURL(id, 120)}" alt="">${d.name}</div>`;
  }
  const rarOrder = { legendary: 0, epic: 1, rare: 2 };
  const sortedIds = (ids) => ids.slice().sort((a, b) => rarOrder[BALLS[a].rarity] - rarOrder[BALLS[b].rarity] || BALLS[a].name.localeCompare(BALLS[b].name));

  // ---------- Auswahl-Phase ----------
  function renderPick(s) {
    const you = s.you;
    if (!you) return;
    const key = you.opts.join(',') + '|' + you.choice + '|' + you.cf + '|' + you.freeUsed + '|' + s.rd;
    if (key !== ui.pickKey) {
      ui.pickKey = key;
      let html = you.opts.map((id) => cardHTML(id, you.choice === id && !you.cf)).join('');
      if (you.cf && you.choice) html += cardHTML(you.choice, true, ' · Freie Wahl');
      $('#pick-cards').innerHTML = html;
      $$('#pick-cards .card').forEach((c) => {
        c.onclick = () => {
          const id = c.dataset.ball;
          if (you.cf && id === you.choice) return;
          client.send({ type: 'pick', ball: id });
          Sfx.play('select');
        };
      });
      $('#pick-round').textContent = `Runde ${s.rd}`;
      $('#btn-free').disabled = you.freeUsed;
      $('#btn-free').querySelector('small').textContent = you.freeUsed ? 'schon benutzt' : 'Gratis · 1× pro Match';
    }
    $('#btn-reroll').disabled = profile.gems < C.REROLL_COST || you.rr <= 0;
    $('#btn-reroll small').innerHTML = `<span class="gemtxt">◆ ${C.REROLL_COST}</span> · du hast ${profile.gems}`;
    $('#pick-timer').style.width = Math.max(0, (s.tm / C.PICK_TIME) * 100) + '%';
    const sec = Math.max(0, Math.ceil(s.tm));
    $('#pick-sec').textContent = sec;
    if (sec <= 3 && sec > 0 && sec !== ui.lastTick) { ui.lastTick = sec; Sfx.play('tick'); }
    $('#pick-players').innerHTML = [...s.players.values()].map((p) =>
      `<span class="pp ${p.choice ? 'ready' : ''}" style="border-color:${p.color};color:${p.color}">${esc(p.name)}${p.id === client.id ? ' (Du)' : ''}</span>`).join('');
  }

  $('#btn-free').onclick = () => {
    Sfx.play('click');
    const grid = $('#free-grid');
    grid.innerHTML = sortedIds(profile.owned).map((id) => cellHTML(id)).join('');
    grid.querySelectorAll('.bcell').forEach((c) => {
      c.onclick = () => {
        client.send({ type: 'pick', ball: c.dataset.ball, free: true });
        Sfx.play('select');
        $('#freepick').classList.add('hidden');
      };
    });
    $('#freepick').classList.remove('hidden');
  };
  $('#btn-reroll').onclick = () => {
    if (profile.gems < C.REROLL_COST) { toast('Nicht genug Diamanten!', 'e'); return; }
    profile.gems -= C.REROLL_COST; save(); updateWallet('g');
    client.send({ type: 'reroll' });
    Sfx.play('reveal');
  };

  // ---------- Zielen ----------
  function renderAim(s) {
    const sec = Math.max(0, Math.ceil(s.tm));
    $('#aim-sec').textContent = sec;
    if (sec <= 3 && sec > 0 && sec !== ui.lastTick) { ui.lastTick = sec; Sfx.play('tick'); }
    const locked = s.you && s.you.locked;
    const btn = $('#btn-lock');
    btn.classList.toggle('locked', !!locked);
    btn.textContent = locked ? '✔ Ziel fixiert – warte auf Gegner' : '🎯 Ziel fixieren';
    btn.disabled = !!locked;
    if (ui.aim == null && s.you) ui.aim = s.you.aim;
  }

  // ---------- HUD ----------
  function plateHTML(p, s, mine) {
    if (!p) return '';
    const ball = typeof p.choice === 'string' && p.choice ? p.choice : null;
    const prev = ui.hearts[p.id];
    let hearts = '';
    for (let i = 0; i < C.HEARTS; i++) {
      const lost = i >= p.hearts;
      const breaking = lost && prev != null && i < prev;
      hearts += `<span class="h ${breaking ? 'breaking' : lost ? 'lost' : ''}">♥</span>`;
    }
    const lock = s.ph === 'aim' && p.locked ? '<div class="lock">✔ bereit</div>' : s.ph === 'pick' && p.choice ? '<div class="lock">✔ gewählt</div>' : '';
    return `<div class="av" style="box-shadow:0 0 0 3px ${p.color}">${ball ? `<img src="${Sprites.iconURL(ball, 92)}">` : '❔'}</div>
      <div class="info"><div class="nm" style="color:${p.color}">${esc(p.name)}${mine ? ' (Du)' : ''}</div><div class="hearts">${hearts}</div>${lock}</div>`;
  }

  function renderHUD(s) {
    const me = s.players.get(client.id);
    const op = [...s.players.values()].find((p) => p.id !== client.id);
    const key = JSON.stringify([s.ph, me, op]);
    if (key !== ui.plateKey) {
      ui.plateKey = key;
      const pm = $('#plate-me'), po = $('#plate-op');
      pm.innerHTML = plateHTML(me, s, true);
      po.innerHTML = plateHTML(op, s, false);
      pm.style.borderColor = me ? me.color : '#fff';
      po.style.borderColor = op ? op.color : '#fff';
      for (const p of [me, op]) if (p) ui.hearts[p.id] = p.hearts;
    }
    $('#hud-round').textContent = `RUNDE ${s.rd}`;
    const shrinkIn = C.SHRINK_START - s.bt;
    $('#hud-zone').textContent = s.ph !== 'battle' ? '' : shrinkIn > 0 ? (shrinkIn < 8 ? `Wände rücken in ${Math.ceil(shrinkIn)}s zusammen` : '') : '⚠ DIE WÄNDE RÜCKEN ZUSAMMEN ⚠';
    $('#room-info').textContent = client.local ? 'Offline' : client.room ? `Raum: ${client.room}` : '';
  }

  function onRoundEnd(s) {
    const r = s.res;
    if (!r) return;
    if (!r.winner) { banner('UNENTSCHIEDEN!<small>Beide verlieren ein ♥</small>', '#ffffff', 2200); Sfx.play('block'); }
    else if (r.winner === client.id) { banner('RUNDE GEWONNEN!', '#ffd23f', 2200); Sfx.play('win'); }
    else { banner('RUNDE VERLOREN<small>−1 ♥</small>', '#ff4d6d', 2200); Sfx.play('explode'); }
  }

  function renderMatchRes(s) {
    const r = s.mres;
    if (!r) return;
    const me = client.id;
    const won = r.winner === me;
    const t = $('#mr-title');
    t.textContent = won ? '🏆 SIEG! 🏆' : 'NIEDERLAGE';
    t.className = won ? 'win' : 'lose';
    const [a, b] = [r.players.find((p) => p.id === me), r.players.find((p) => p.id !== me)];
    const pHTML = (p) => p ? `<div class="mr-p ${p.id === r.winner ? 'win' : 'lose'}"><img src="${Sprites.iconURL(p.ball || 'ember', 120)}"><span style="color:${p.color}">${esc(p.name)}</span><span class="hearts">${'<span class="h">♥</span>'.repeat(Math.max(0, p.hearts))}${'<span class="h lost">♥</span>'.repeat(Math.max(0, C.HEARTS - p.hearts))}</span><span style="color:#aab;font-size:16px">${p.wins} Runden gewonnen</span></div>` : '';
    $('#mr-duel').innerHTML = pHTML(a) + '<div class="mr-vs">VS</div>' + pHTML(b) + (r.forfeit ? '<div style="width:100%;text-align:center;color:#aab">Gegner hat das Spiel verlassen</div>' : '');
    $('#my-rewards').innerHTML = a ? `<span class="c">+${a.coins} ●</span>${a.gems ? `<span class="g">+${a.gems} ◆</span>` : ''}` : '';
    $('#btn-new').classList.toggle('hidden', !!(lastMode && lastMode.extra && (lastMode.extra.room || lastMode.extra.create)));
    Sfx.play(won ? 'legendary' : 'explode');
  }

  // ---------- Warten ----------
  function renderWaiting(s) {
    const isHost = s.host === client.id;
    const priv = !!s.man;
    const humans = [...s.players.values()].filter((p) => !p.bot);
    $('#wait-title').textContent = priv ? (humans.length >= 2 ? 'Duell startet!' : isHost ? 'Warte auf deinen Freund…' : 'Warte auf den Host…') : humans.length >= 2 ? 'Gegner gefunden!' : 'Suche Gegner…';
    $('#wait-code').innerHTML = priv ? `Raum-Code<b>${esc(s.room || client.room || '')}</b>` : client.local ? 'Offline gegen Bot' : '';
    $('#wait-players').innerHTML = humans.map((p) =>
      `<span class="pp" style="border-color:${p.color};color:${p.color}">${esc(p.name)}${p.id === s.host && priv ? ' 👑' : ''}</span>`).join('<span class="mr-vs" style="font-size:22px">VS</span>');
    const t = $('#wait-timer');
    if (priv && humans.length < 2) {
      if (isHost) {
        if (!t.querySelector('button')) {
          t.innerHTML = '<div class="wait-spin"></div><button class="btn blue" style="margin-top:14px">🤖 Stattdessen gegen Bot spielen</button>';
          t.querySelector('button').onclick = () => { client.send({ type: 'start' }); Sfx.play('go'); };
        }
      } else t.innerHTML = '<div class="wait-spin"></div>';
    } else if (!priv && humans.length < 2) {
      t.innerHTML = `<div class="wait-spin"></div><div style="font-size:18px;margin-top:10px;color:#9fd8ff">Kein Gegner? Bot kommt in ${Math.max(0, Math.ceil(s.tm))}s</div>`;
    } else t.textContent = Math.max(0, Math.ceil(s.tm));
  }

  // ---------- Phasenwechsel ----------
  function onPhase(s, prev) {
    $('#freepick').classList.add('hidden');
    const ph = s.ph;
    ui.lastTick = -1;
    if (ph === 'waiting') screens(['waiting']);
    else if (ph === 'pick') { ui.pickKey = ''; screens(['pick']); }
    else if (ph === 'aim') { ui.aim = s.you ? s.you.aim : 0; screens(['aim']); Sfx.play('select'); }
    else if (ph === 'battle') { screens([]); banner('LOS!', '#ff4d6d', 800); Sfx.play('go'); }
    else if (ph === 'roundEnd') { screens([]); onRoundEnd(s); }
    else if (ph === 'matchEnd') { screens(['matchres']); renderMatchRes(s); }
    document.body.classList.toggle('hide-round', ph === 'pick' || ph === 'aim');
    const hud = ph !== 'waiting';
    $('#hud').classList.toggle('hidden', !hud);
    document.body.classList.toggle('ingame', ph === 'pick' || ph === 'aim' || ph === 'battle' || ph === 'roundEnd');
  }

  function syncRewards(you) {
    if (!you) return;
    if (you.coins > ui.lastCoins) {
      const d = you.coins - ui.lastCoins;
      profile.coins += d; ui.lastCoins = you.coins; save(); updateWallet('c');
      toast(`+${d} ●`, 'c'); Sfx.play('coin');
    }
    if (you.gems > ui.lastGems) {
      const d = you.gems - ui.lastGems;
      profile.gems += d; ui.lastGems = you.gems; save(); updateWallet('g');
      toast(`+${d} ◆`, 'g');
    }
  }

  // ---------- Shop ----------
  const ODDS = { coin: { legendary: 2, epic: 19, cost: 600, cur: 'coins' }, gem: { legendary: 9, epic: 33, cost: 60, cur: 'gems' } };
  const DUP = { rare: 100, epic: 250, legendary: 900 };

  function openShop() {
    overlay = 'shop';
    screens(['shop']);
    $$('.m-prev').forEach((el) => {
      el.innerHTML = sortedIds(BALL_IDS).map((id) => cellHTML(id, !profile.owned.includes(id))).join('');
    });
  }

  $$('[data-gacha]').forEach((b) => {
    b.onclick = () => {
      const kind = b.dataset.gacha, n = +b.dataset.n, o = ODDS[kind];
      const cost = o.cost * n;
      if (profile[o.cur] < cost) {
        toast(o.cur === 'coins' ? 'Nicht genug Münzen! Spiel Matches, um mehr zu verdienen.' : 'Nicht genug Diamanten! Gewinne Runden für Diamanten.', 'e');
        Sfx.play('block');
        return;
      }
      profile[o.cur] -= cost;
      const res = [];
      for (let i = 0; i < n; i++) {
        let rar = rollRarity(Math.random, o);
        if (n === 10 && i === 9 && res.every((r) => r.rar === 'rare')) rar = 'epic';
        const id = randomBallOfRarity(Math.random, rar);
        const isNew = !profile.owned.includes(id);
        if (isNew) profile.owned.push(id);
        else profile.coins += DUP[rar];
        res.push({ id, rar, isNew });
      }
      save();
      updateWallet(o.cur === 'coins' ? 'c' : 'g');
      if (client) client.send({ type: 'owned', list: profile.owned });
      playGacha(res);
    };
  });

  function playGacha(res) {
    const best = res.reduce((b, r) => (rarOrder[r.rar] < rarOrder[b] ? r.rar : b), 'rare');
    const stage = $('#gacha-stage');
    const col = RARITY[best].color;
    stage.innerHTML = `<div class="rays" style="opacity:.4"></div><div class="capsule" style="--cc:${col}"></div><div class="gacha-hint">Tippen zum Öffnen!</div>`;
    $('#gacha').classList.remove('hidden');
    let opened = false;
    const shakeI = setInterval(() => Sfx.play('shake'), 140);
    const open = () => {
      if (opened) return;
      opened = true;
      clearInterval(shakeI);
      const cap = stage.querySelector('.capsule');
      cap.classList.add('open');
      Sfx.play('reveal');
      setTimeout(() => {
        const big = res.length === 1;
        stage.innerHTML = `<div class="rays"></div><div class="reveal-grid">${res.map((r, i) => {
          const d = BALLS[r.id];
          return `<div class="reveal ${r.rar} ${big ? 'big' : ''}" style="animation-delay:${i * 0.12}s">
            ${r.isNew ? '<span class="new">NEU!</span>' : ''}
            <img src="${Sprites.iconURL(r.id, 200)}"><div class="nm" style="color:${RARITY[r.rar].color}">${d.name}</div>
            <div class="rr">${RARITY[r.rar].name}</div>${r.isNew ? '' : `<div class="dup">Doppelt: +${DUP[r.rar]} ●</div>`}</div>`;
        }).join('')}</div><div class="gacha-hint">Tippen zum Schließen</div>`;
        Sfx.play(best === 'legendary' ? 'legendary' : 'win');
        if (res.some((r) => !r.isNew)) updateWallet('c');
        setTimeout(() => { stage.onclick = close; }, 400);
      }, 450);
    };
    const close = () => {
      stage.onclick = null;
      $('#gacha').classList.add('hidden');
      if (overlay === 'shop') openShop();
    };
    stage.onclick = open;
    setTimeout(open, 1600);
  }

  // ---------- Inventar ----------
  function openInv(sel) {
    overlay = 'inv';
    screens(['inv']);
    $('#inv-count').textContent = `${profile.owned.length} / ${BALL_IDS.length} freigeschaltet`;
    const grid = $('#inv-grid');
    grid.innerHTML = sortedIds(BALL_IDS).map((id) => cellHTML(id, !profile.owned.includes(id))).join('');
    const show = (id) => {
      const d = BALLS[id], R = RARITY[d.rarity], own = profile.owned.includes(id);
      grid.querySelectorAll('.bcell').forEach((c) => c.classList.toggle('active', c.dataset.ball === id));
      $('#inv-detail').innerHTML = `<img src="${Sprites.iconURL(id, 200)}" style="${own ? '' : 'filter:grayscale(1) brightness(.5)'}"><h3 style="color:${R.color}">${d.name}</h3>
        <span class="rar" style="background:${R.color};padding:2px 10px;border-radius:8px;font-family:'Lilita One'">${R.name}</span>
        <p>${d.desc}</p>${statBars(id)}<p style="color:${own ? '#2fcf5a' : '#ff6b7a'}">${own ? '✔ In deinem Inventar' : '🔒 Im Shop ziehen, um freizuschalten'}</p>`;
      Sfx.play('click');
    };
    grid.querySelectorAll('.bcell').forEach((c) => (c.onclick = () => show(c.dataset.ball)));
    show(sel || sortedIds(profile.owned)[0] || BALL_IDS[0]);
  }

  // ---------- Hauptschleife ----------
  let last = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    last = ts;
    const active = client || demo;
    active.tick(dt);
    const { state, events } = active.view.frame();
    const latest = active.view.latest;
    ui.lastState = latest;

    let myColor = null;
    if (client && state && client.id) {
      const me = state.players.get(client.id);
      myColor = me && me.color;
    }
    for (const e of events) renderer.onEvent(e, { isNear: () => 1, onKill: null });

    let aimOpts = {};
    if (client && latest) {
      if (latest.ph !== ui.phase) { const prev = ui.phase; ui.phase = latest.ph; onPhase(latest, prev); }
      if (latest.ph === 'pick') renderPick(latest);
      if (latest.ph === 'aim') {
        renderAim(latest);
        const b = state && state.balls.find((x) => x.owner === client.id);
        if (b) aimOpts = { aim: latest.you && latest.you.locked ? latest.you.aim : ui.aim, aimBall: b, locked: latest.you && latest.you.locked };
      }
      if (latest.ph === 'waiting') renderWaiting(latest);
      if (latest.ph !== 'waiting') renderHUD(latest);
      syncRewards(latest.you);
    }

    renderer.quality = fpsQuality(dt);
    renderer.draw(state, dt, { myId: client && client.id, myColor, menu: !client, ...aimOpts });
    requestAnimationFrame(loop);
  }

  // Effektqualität an Bildrate anpassen
  let fpsAvg = 60;
  function fpsQuality(dt) {
    if (dt > 0) fpsAvg = fpsAvg * 0.97 + (1 / dt) * 0.03;
    return fpsAvg < 35 ? 0.4 : fpsAvg < 50 ? 0.7 : 1;
  }

  // Menü-Demo stumm schalten: Sounds nur, wenn gespielt wird
  const realPlay = Sfx.play;
  Sfx.play = (name, k) => {
    if (!client && !['click', 'select', 'coin', 'reveal', 'shake', 'win', 'legendary', 'block'].includes(name)) return;
    realPlay(name, k);
  };

  window.__ballz = { get client() { return client; } };
  showMenu();
  requestAnimationFrame(loop);
})();
