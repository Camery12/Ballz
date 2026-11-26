// BALLZ – Client: Verbindung, Eingabe, Benutzeroberfläche, Shop
(() => {
  const { BALLS, BALL_IDS, RARITY, STARTER_BALLS, rollRarity, randomBallOfRarity } = BallData;
  const { Match, C } = BallGame;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Profil ----------
  const PKEY = 'ballz_profile_v1';
  let profile;
  try { profile = JSON.parse(localStorage.getItem(PKEY)); } catch { profile = null; }
  if (!profile || !Array.isArray(profile.owned)) {
    profile = { name: '', coins: 1200, gems: 20, owned: STARTER_BALLS.slice(), lastDaily: 0 };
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
    for (const p of s.pl) players.set(p[0], { id: p[0], name: p[1], color: p[2], score: p[3], kills: p[4], bot: p[5], choice: p[6], alive: p[7], wins: p[8] });
    return {
      ph: s.ph, st: s.st, tm: s.tm, rd: s.rd, mr: s.mr, zoneR: s.zr, bt: s.bt, host: s.host, man: s.man, room: s.room,
      players, res: s.res, mres: s.mres, you: s.you,
      balls: s.b.map((a) => ({ id: a[0], owner: a[1], type: a[2], x: a[3], y: a[4], vx: a[5], vy: a[6], hp: a[7], maxHp: a[8], r: a[9], fl: a[10], charge: a[11], dashCd: a[12] / 10 })),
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
      return { state: { ...b, balls, proj, zoneR: lerp(a.zoneR, b.zoneR) }, events };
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

  class NetClient {
    constructor(opts, h) {
      this.local = false;
      this.view = new View(0.1);
      this.id = null;
      this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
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
    send(o) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
    close() { this.ws.onclose = null; try { this.ws.close(); } catch {} }
  }

  // ---------- Renderer & Zustand ----------
  const renderer = new Renderer($('#game'));
  let demo = new LocalClient({ demo: true });
  let client = null;
  let ui = { phase: null, pickKey: '', lastCoins: 0, lastGems: 0, sbT: 0, lastTick: -1, myDead: false };
  let overlay = null; // 'shop' | 'inv' | null

  function screens(show) {
    for (const id of ['menu', 'pick', 'waiting', 'roundres', 'matchres', 'shop', 'inv']) $('#' + id).classList.toggle('hidden', !show.includes(id));
  }

  function showMenu() {
    if (client) { client.close(); client = null; }
    ui.phase = null;
    overlay = null;
    screens(['menu']);
    $('#hud').classList.add('hidden');
    document.body.classList.remove('ingame');
    $('#banner').classList.add('hidden');
    $('#freepick').classList.add('hidden');
    $('#btn-daily').classList.toggle('hidden', Date.now() - (profile.lastDaily || 0) < 20 * 3600e3);
    renderer.trails.clear();
  }

  function startGame(mode, extra = {}) {
    Sfx.init();
    Sfx.play('click');
    const name = ($('#name').value.trim() || 'Spieler' + Math.floor(Math.random() * 900 + 100)).slice(0, 16);
    profile.name = name; save();
    if (client) client.close();
    ui = { phase: null, pickKey: '', lastCoins: 0, lastGems: 0, sbT: 0, lastTick: -1, myDead: false };
    $('#killfeed').innerHTML = '';
    renderer.trails.clear();
    const opts = { name, owned: profile.owned, ...extra };
    if (mode === 'offline' || location.protocol === 'file:') {
      client = new LocalClient({ name, owned: profile.owned });
      if (mode !== 'offline') toast('Kein Server gefunden – Offline-Modus', 'e');
    } else {
      let joined = false;
      client = new NetClient(opts, {
        onJoined: (m) => { joined = true; if (m.private) toast('Raum ' + m.room + ' – teile den Code mit Freunden!'); },
        onError: (msg) => { toast(msg, 'e'); showMenu(); },
        onClose: (wasJoined) => {
          if (!client || client.local) return;
          if (!wasJoined && !joined && !extra.room && !extra.create) {
            toast('Server nicht erreichbar – starte Offline-Modus', 'e');
            client = new LocalClient({ name, owned: profile.owned });
          } else { toast('Verbindung getrennt', 'e'); showMenu(); }
        },
      });
    }
    screens([]);
  }

  // ---------- Menü ----------
  $('#name').value = profile.name || '';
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
  $('.close-modal').onclick = () => $('#freepick').classList.add('hidden');

  const sndBtn = $('#btn-sound'), musBtn = $('#btn-music');
  const refreshSnd = () => { sndBtn.textContent = Sfx.muted ? '🔇' : '🔊'; musBtn.classList.toggle('off', !Sfx.music); };
  sndBtn.onclick = () => { Sfx.init(); Sfx.setMuted(!Sfx.muted); refreshSnd(); };
  musBtn.onclick = () => { Sfx.init(); Sfx.setMusic(!Sfx.music); refreshSnd(); };
  refreshSnd();
  window.addEventListener('pointerdown', () => Sfx.init(), { once: true });

  // ---------- Eingabe ----------
  const input = { sx: innerWidth / 2, sy: innerHeight / 2, steer: false, dash: false, keys: new Set(), sendT: 0 };
  const cv = $('#game');
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    input.sx = e.clientX; input.sy = e.clientY;
    if (e.button === 2) input.dash = true;
    else input.steer = true;
  });
  window.addEventListener('pointermove', (e) => { input.sx = e.clientX; input.sy = e.clientY; });
  window.addEventListener('pointerup', (e) => { if (e.button !== 2) input.steer = false; });
  window.addEventListener('pointercancel', () => { input.steer = false; });
  $('#btn-dash').addEventListener('pointerdown', (e) => { e.stopPropagation(); input.dash = true; });
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') { if (e.key === 'Enter' && e.target.id === 'name') $('#btn-play').click(); return; }
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'shift') { input.dash = true; e.preventDefault(); }
    if ('wasd'.includes(k) || k.startsWith('arrow')) input.keys.add(k);
    if (['1', '2', '3', '4'].includes(k)) emote(['GG', '😂', '😡', '🔥'][+k - 1]);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { input.keys.clear(); input.steer = false; });
  let lastEmote = 0;
  function emote(text) {
    if (!client || performance.now() - lastEmote < 1200) return;
    lastEmote = performance.now();
    client.send({ type: 'chat', text });
  }
  $$('#emote-bar button').forEach((b) => b.addEventListener('pointerdown', (e) => { e.stopPropagation(); emote(b.dataset.e); }));

  function sendInput(dt, myBall) {
    if (!client) return;
    input.sendT -= dt;
    if (input.sendT > 0 && !input.dash) return;
    input.sendT = client.local ? 0 : 0.05;
    let w = renderer.screenToWorld(input.sx, input.sy);
    let steer = input.steer;
    const K = input.keys;
    let kx = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0);
    let ky = (K.has('s') || K.has('arrowdown') ? 1 : 0) - (K.has('w') || K.has('arrowup') ? 1 : 0);
    if ((kx || ky) && myBall) {
      w = { x: myBall.x + kx * 400, y: myBall.y + ky * 400 };
      steer = true;
    }
    client.send({ type: 'in', x: Math.round(w.x), y: Math.round(w.y), s: steer ? 1 : 0, d: input.dash ? 1 : 0 });
    input.dash = false;
  }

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
      $('#pick-round').textContent = `Runde ${s.rd} / ${s.mr}`;
      $('#btn-free').disabled = you.freeUsed;
      $('#btn-free').querySelector('small').textContent = you.freeUsed ? 'schon benutzt' : '1× pro Match';
    }
    $('#btn-reroll').disabled = profile.gems < C.REROLL_COST || you.rr <= 0;
    $('#pick-timer').style.width = Math.max(0, (s.tm / C.PICK_TIME) * 100) + '%';
    const sec = Math.ceil(s.tm);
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

  // ---------- HUD ----------
  function renderHUD(s, dt, myBall) {
    ui.sbT -= dt;
    if (ui.sbT <= 0) {
      ui.sbT = 0.25;
      const players = [...s.players.values()].sort((a, b) => b.score - a.score);
      $('#scoreboard').innerHTML = players.map((p) => {
        const ball = typeof p.choice === 'string' && p.choice ? `<img src="${Sprites.iconURL(p.choice, 60)}">` : '';
        return `<div class="sb ${p.alive || s.ph !== 'battle' ? '' : 'dead'} ${p.id === client.id ? 'me' : ''}" style="border-color:${p.color}">${ball}<span class="n" style="color:${p.color}">${esc(p.name)}</span><span class="s">${p.score}</span></div>`;
      }).join('');
      const alive = players.filter((p) => p.alive).length;
      $('#hud-round').textContent = `RUNDE ${s.rd}/${s.mr}`;
      $('#hud-alive').textContent = s.ph === 'battle' ? `${alive} von ${players.length} übrig` : '';
      const zoneIn = C.ZONE_START - s.bt;
      $('#hud-zone').textContent = s.ph !== 'battle' ? '' : zoneIn > 0 ? (zoneIn < 10 ? `Zone schrumpft in ${Math.ceil(zoneIn)}s` : '') : '⚠ ZONE SCHRUMPFT ⚠';
      $('#room-info').textContent = client.local ? 'Offline-Modus' : client.room ? `Raum: ${client.room}` : '';
    }
    const me = s.players.get(client.id);
    const myType = myBall ? myBall.type : me && typeof me.choice === 'string' ? me.choice : null;
    const key = myType || '';
    if ($('#my-ball').dataset.k !== key) {
      $('#my-ball').dataset.k = key;
      $('#my-ball').innerHTML = myType ? `<img src="${Sprites.iconURL(myType, 92)}"><div>${BALLS[myType].name}<small>${BALLS[myType].desc}</small></div>` : '';
    }
    const cd = myBall ? Math.max(0, myBall.dashCd) / C.DASH_CD : 1;
    $('#dash-ring').style.strokeDashoffset = 283 * cd;
    $('#btn-dash').classList.toggle('cd', cd > 0.01);
    const dead = s.ph === 'battle' && !myBall;
    $('#spectate').classList.toggle('hidden', !dead);
    $('#spectate').textContent = me && me.alive === 0 && s.bt > 0.5 && ui.wasAlive ? '💀 Ausgeschieden – du schaust zu' : '👀 Du steigst nächste Runde ein';
    if (myBall) ui.wasAlive = true;
  }

  function addKill(e) {
    const kf = $('#killfeed');
    const el = document.createElement('div');
    el.className = 'kf';
    const icon = `<img src="${Sprites.iconURL(e.ball, 60)}">`;
    if (e.sp) el.innerHTML = `${icon}<span style="color:${e.vc}">${esc(e.v)}</span> teilt sich! 🐍`;
    else if (e.k) el.innerHTML = `<span style="color:${e.kc}">${esc(e.k)}</span> 💥 ${icon}<span style="color:${e.vc}">${esc(e.v)}</span>`;
    else el.innerHTML = `${icon}<span style="color:${e.vc}">${esc(e.v)}</span> ist ausgeschieden`;
    kf.prepend(el);
    while (kf.children.length > 5) kf.lastChild.remove();
    setTimeout(() => el.remove(), 6000);
    if (client && client.id) {
      const me = renderer && ui.lastState && ui.lastState.players.get(client.id);
      if (me && e.k === me.name && !e.small && !e.sp) banner('<small>ELIMINIERT!</small>' + esc(e.v), '#ff4d6d', 1100);
    }
  }

  // ---------- Ergebnisse ----------
  function renderRoundRes(s) {
    const r = s.res;
    if (!r) return;
    const w = r.ranking[0];
    const me = client.id;
    $('#roundres-title').innerHTML = w ? `<span style="color:${w.color}">${esc(w.name)}</span> gewinnt Runde ${r.round}!` : 'Unentschieden!';
    $('#roundres-list').innerHTML = r.ranking.slice(0, 8).map((p, i) =>
      `<div class="rl ${p.id === me ? 'me' : ''}" style="border-color:${p.color};animation-delay:${i * 0.06}s"><span class="pos">#${i + 1}</span><img src="${Sprites.iconURL(p.ball, 60)}"><span class="n" style="color:${p.color}">${esc(p.name)}</span><span class="add">${p.add ? '+' + p.add : ''}</span><span class="sc">${p.score}</span></div>`).join('');
    if (w) {
      if (w.id === me) banner('🏆 DU GEWINNST! 🏆', w.color, 2200);
      Sfx.play(w.id === me ? 'win' : 'go');
    }
  }

  function renderMatchRes(s) {
    const r = s.mres;
    if (!r) return;
    const me = client.id;
    const order = [1, 0, 2].filter((i) => r[i]);
    $('#podium').innerHTML = order.map((i) => {
      const p = r[i];
      return `<div class="pod p${i + 1}"><img src="${Sprites.iconURL(p.ball || 'ember', 100)}"><span style="color:${p.color}">${esc(p.name)}</span><div class="blk">${i + 1}</div></div>`;
    }).join('');
    $('#matchres-list').innerHTML = r.map((p, i) =>
      `<div class="rl ${p.id === me ? 'me' : ''}" style="border-color:${p.color};animation-delay:${0.6 + i * 0.06}s"><span class="pos">#${i + 1}</span><span class="n" style="color:${p.color}">${esc(p.name)}</span><span style="color:#aab">${p.kills} Kills · ${p.wins} Siege</span><span class="sc">${p.score}</span></div>`).join('');
    const mine = r.find((p) => p.id === me);
    $('#my-rewards').innerHTML = mine ? `<span class="c">+${mine.coins} ●</span>${mine.gems ? `<span class="g">+${mine.gems} ◆</span>` : ''}` : '';
    if (r[0] && r[0].id === me) Sfx.play('win');
  }

  // ---------- Warten ----------
  function renderWaiting(s) {
    const isHost = s.host === client.id;
    const priv = !!s.man;
    $('#wait-title').textContent = priv ? (isHost ? 'Dein privater Raum' : 'Warte auf den Host…') : 'Match startet gleich…';
    $('#wait-code').innerHTML = priv ? `Raum-Code<b>${esc(s.room || client.room || '')}</b>` : client.local ? 'Offline gegen Bots' : 'Öffentliches Match';
    $('#wait-players').innerHTML = [...s.players.values()].filter((p) => !p.bot).map((p) =>
      `<span class="pp" style="border-color:${p.color};color:${p.color}">${esc(p.name)}${p.id === s.host && priv ? ' 👑' : ''}</span>`).join('');
    const t = $('#wait-timer');
    if (priv) {
      if (isHost) {
        if (!t.querySelector('button')) {
          t.innerHTML = '<button class="btn big green">▶ MATCH STARTEN</button>';
          t.querySelector('button').onclick = () => { client.send({ type: 'start' }); Sfx.play('go'); };
        }
      } else t.textContent = '⏳';
    } else t.textContent = Math.max(0, Math.ceil(s.tm));
  }

  // ---------- Phasenwechsel ----------
  function onPhase(s, prev) {
    $('#freepick').classList.add('hidden');
    const ph = s.ph;
    if (ph === 'waiting') screens(['waiting']);
    else if (ph === 'pick') { ui.pickKey = ''; ui.lastTick = -1; screens(['pick']); }
    else if (ph === 'battle') {
      screens([]);
      ui.wasAlive = false;
      if (prev === 'pick' || prev === null) { banner('KAMPF!', '#ff4d6d', 900); Sfx.play('go'); }
    } else if (ph === 'roundEnd') { screens(['roundres']); renderRoundRes(s); }
    else if (ph === 'matchEnd') { screens(['matchres']); renderMatchRes(s); }
    $('#hud').classList.toggle('hidden', !(ph === 'battle' || ph === 'roundEnd'));
    document.body.classList.toggle('ingame', ph === 'battle' || ph === 'roundEnd');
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

    let myBall = null, myColor = null;
    if (client && state && client.id) {
      myBall = state.balls.find((b) => b.owner === client.id && !(b.fl & 32)) || state.balls.find((b) => b.owner === client.id) || null;
      const me = state.players.get(client.id);
      myColor = me && me.color;
    }
    const fxCtx = {
      isNear: (x, y) => {
        if (!myBall) return 0.7;
        const d = Math.hypot(x - myBall.x, y - myBall.y);
        return d < 300 ? 1 : d < 700 ? 0.6 : 0.35;
      },
      onKill: client ? addKill : null,
    };
    for (const e of events) renderer.onEvent(e, fxCtx);

    if (client && latest) {
      if (latest.ph !== ui.phase) { const prev = ui.phase; ui.phase = latest.ph; onPhase(latest, prev); }
      if (latest.ph === 'pick') renderPick(latest);
      if (latest.ph === 'waiting') renderWaiting(latest);
      if (latest.ph === 'battle' || latest.ph === 'roundEnd') renderHUD(latest, dt, myBall);
      syncRewards(latest.you);
      sendInput(dt, myBall);
    }

    renderer.quality = fpsQuality(dt);
    renderer.draw(state, dt, {
      myId: client && client.id, myColor,
      focus: myBall && latest && latest.ph === 'battle' ? myBall : null,
      menu: !client,
    });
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
