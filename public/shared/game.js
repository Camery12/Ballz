// BALLZ – Spielsimulation (läuft auf dem Server und im Offline-Modus im Browser)
(function (root) {
  const BD = typeof module !== 'undefined' && module.exports ? require('./balls.js') : root.BallData;
  const { BALLS, rollOptions } = BD;

  const C = {
    ARENA_R: 720,
    WAIT_TIME: 6,
    PICK_TIME: 15,
    ROUND_END_TIME: 5,
    MATCH_END_TIME: 10,
    MAX_ROUNDS: 5,
    MAX_PLAYERS: 8,
    MIN_FIGHTERS: 6,
    ZONE_START: 25,
    ZONE_DUR: 35,
    ZONE_MIN: 130,
    MAX_BATTLE: 95,
    DASH_CD: 2.6,
    REROLL_COST: 3,
    MAX_REROLLS: 5,
  };

  const BUMPERS = [
    { x: 0, y: 0, r: 56 },
    { x: 330, y: 0, r: 34 },
    { x: -330, y: 0, r: 34 },
    { x: 0, y: 330, r: 34 },
    { x: 0, y: -330, r: 34 },
  ];

  const PLAYER_COLORS = ['#38e1ff', '#ff4f8b', '#ffd23f', '#7cff6b', '#b46bff', '#ff8a3d', '#4f7bff', '#ff5ce1'];
  const BOT_NAMES = [
    'Rollmops', 'Kullerkeks', 'Murmeltier', 'Bowlingbert', 'Flitzpiepe', 'Hüpfdohle', 'Pinballina',
    'Kegelrobbe', 'Plopper', 'Dotzi', 'Rundumi', 'Klackermann', 'Wummsi', 'Bällchen99', 'Kugelblitz', 'Zentrifugo',
  ];

  const REWARD = { kill: 15, roundWin: 50, roundPlay: 10, matchPlace: [160, 100, 60], matchPlay: 30, gemRound: 1, gemMatch: 5 };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hypot = Math.hypot;

  class Match {
    constructor(opts = {}) {
      this.demo = !!opts.demo;
      this.manual = !!opts.manual;
      this.rng = Math.random;
      this.players = new Map();
      this.phase = 'waiting';
      this.timer = this.demo ? 0.5 : C.WAIT_TIME;
      this.round = 0;
      this.maxRounds = C.MAX_ROUNDS;
      this.balls = [];
      this.proj = [];
      this.haz = [];
      this.events = [];
      this.nextId = 1;
      this.time = 0;
      this.battleTime = 0;
      this.zoneR = C.ARENA_R;
      this.pairCd = new Map();
      this.deathOrder = [];
      this.lastResult = null;
      this.matchResult = null;
      this.colorIdx = 0;
      this.botNames = BOT_NAMES.slice().sort(() => this.rng() - 0.5);
    }

    // ---------- Spieler ----------
    humans() {
      let n = 0;
      for (const p of this.players.values()) if (!p.bot) n++;
      return n;
    }

    usedColors() {
      return new Set([...this.players.values()].map((p) => p.color));
    }

    addPlayer(id, name, owned, bot = false) {
      const used = this.usedColors();
      let color = PLAYER_COLORS.find((c) => !used.has(c)) || PLAYER_COLORS[this.colorIdx++ % PLAYER_COLORS.length];
      const p = {
        id, bot, color,
        name: String(name || 'Spieler').slice(0, 16),
        owned: Array.isArray(owned) ? owned.filter((b) => BALLS[b]) : [],
        score: 0, kills: 0, roundsWon: 0,
        freeUsed: false, choiceFree: false,
        options: [], choice: null, rerolls: 0,
        input: { x: 0, y: 0, steer: false }, wantDash: false,
        earnedCoins: 0, earnedGems: 0,
        botT: 0, botPickAt: 0, botMode: 'hunt',
      };
      this.players.set(id, p);
      if (this.phase === 'pick') p.options = rollOptions(this.rng, 3);
      return p;
    }

    hostId() {
      for (const p of this.players.values()) if (!p.bot) return p.id;
      return null;
    }

    removePlayer(id) {
      this.players.delete(id);
      for (const b of this.balls) if (b.owner === id) b.alive = false;
      this.balls = this.balls.filter((b) => b.owner !== id);
    }

    setOwned(id, list) {
      const p = this.players.get(id);
      if (p && Array.isArray(list)) p.owned = list.filter((b) => BALLS[b]);
    }

    syncBots() {
      const humans = this.humans();
      const target = this.demo ? 6 : Math.min(C.MAX_PLAYERS, Math.max(C.MIN_FIGHTERS, humans));
      let total = this.players.size;
      if (total > target) {
        for (const p of [...this.players.values()]) {
          if (total <= target) break;
          if (p.bot) { this.players.delete(p.id); total--; }
        }
      }
      while (total < target) {
        const name = this.botNames.length ? this.botNames.pop() : 'Bot' + Math.floor(this.rng() * 999);
        const id = 'bot' + this.nextId++;
        const p = this.addPlayer(id, name, [], true);
        p.score = 0;
        total++;
      }
    }

    input(id, msg) {
      const p = this.players.get(id);
      if (!p || !msg) return;
      switch (msg.type) {
        case 'in':
          p.input.x = +msg.x || 0;
          p.input.y = +msg.y || 0;
          p.input.steer = !!msg.s;
          if (msg.d) p.wantDash = true;
          break;
        case 'pick':
          if (this.phase !== 'pick' || !BALLS[msg.ball]) return;
          if (msg.free) {
            if (!p.freeUsed && p.owned.includes(msg.ball)) { p.choice = msg.ball; p.choiceFree = true; }
          } else if (p.options.includes(msg.ball)) {
            p.choice = msg.ball; p.choiceFree = false;
          }
          break;
        case 'reroll':
          if (this.phase !== 'pick' || p.rerolls >= C.MAX_REROLLS) return;
          p.rerolls++;
          p.options = rollOptions(this.rng, 3, p.options);
          if (!p.choiceFree) p.choice = null;
          break;
        case 'owned':
          this.setOwned(id, msg.list);
          break;
        case 'start':
          if (this.manual && this.phase === 'waiting' && id === this.hostId()) this.startMatch();
          break;
      }
    }

    // ---------- Phasen ----------
    update(dt) {
      this.time += dt;
      this.timer -= dt;
      switch (this.phase) {
        case 'waiting':
          if ((!this.demo && this.humans() === 0) || this.manual) this.timer = C.WAIT_TIME;
          if (this.timer <= 0) this.startMatch();
          break;
        case 'pick':
          this.updatePick(dt);
          break;
        case 'battle':
          this.updateBattle(dt);
          break;
        case 'roundEnd':
          if (this.timer <= 0) {
            if (this.round >= this.maxRounds) this.endMatch();
            else this.startPick();
          }
          break;
        case 'matchEnd':
          if (this.timer <= 0) { this.phase = 'waiting'; this.timer = this.demo ? 0.5 : C.WAIT_TIME; this.matchResult = null; }
          break;
      }
    }

    startMatch() {
      this.round = 0;
      for (const p of this.players.values()) {
        p.score = 0; p.kills = 0; p.roundsWon = 0; p.freeUsed = false;
      }
      this.lastResult = null;
      this.matchResult = null;
      this.startPick();
    }

    startPick() {
      this.round++;
      this.syncBots();
      this.phase = 'pick';
      this.timer = this.demo ? 1.2 : C.PICK_TIME;
      this.balls = []; this.proj = []; this.haz = [];
      for (const p of this.players.values()) {
        p.options = rollOptions(this.rng, 3);
        p.choice = null; p.choiceFree = false; p.rerolls = 0;
        p.botPickAt = this.timer - (0.5 + this.rng() * (this.demo ? 0.5 : 6));
      }
      this.events.push({ t: 'phase', ph: 'pick' });
    }

    updatePick() {
      let allReady = true;
      for (const p of this.players.values()) {
        if (p.bot && !p.choice && this.timer <= p.botPickAt) {
          // Bots bevorzugen seltenere Bälle
          const order = { legendary: 3, epic: 2, rare: 1 };
          const opts = p.options.slice().sort((a, b) => order[BALLS[b].rarity] - order[BALLS[a].rarity] + (this.rng() - 0.5) * 1.5);
          p.choice = opts[0];
        }
        if (!p.bot && !p.choice) allReady = false;
      }
      if (allReady && this.timer > 2.5 && !this.demo) this.timer = 2.5;
      if (this.timer <= 0) this.startBattle();
    }

    startBattle() {
      this.phase = 'battle';
      this.battleTime = 0;
      this.timer = C.MAX_BATTLE;
      this.zoneR = C.ARENA_R;
      this.balls = []; this.proj = []; this.haz = [];
      this.pairCd.clear();
      this.deathOrder = [];
      const list = [...this.players.values()].sort(() => this.rng() - 0.5);
      const n = list.length;
      list.forEach((p, i) => {
        if (!p.choice) p.choice = p.options[0] || 'ember';
        if (p.choiceFree) p.freeUsed = true;
        const a = (i / n) * Math.PI * 2 + 0.3;
        const R = 520;
        const b = this.spawnBall(p.id, p.choice, Math.cos(a) * R, Math.sin(a) * R);
        const ia = a + Math.PI + (this.rng() - 0.5) * 0.8;
        b.vx = Math.cos(ia) * b.speed;
        b.vy = Math.sin(ia) * b.speed;
        p.alive = true;
      });
      this.events.push({ t: 'phase', ph: 'battle' });
    }

    endRound() {
      this.phase = 'roundEnd';
      this.timer = this.demo ? 2.5 : C.ROUND_END_TIME;
      const aliveOwners = [...new Set(this.balls.filter((b) => b.alive).map((b) => b.owner))];
      // Sortierung: Überlebende (nach HP) zuerst, dann umgekehrte Todesreihenfolge
      const hpOf = (id) => this.balls.filter((b) => b.alive && b.owner === id).reduce((s, b) => s + b.hp, 0);
      aliveOwners.sort((a, b) => hpOf(b) - hpOf(a));
      const ranking = [...aliveOwners, ...this.deathOrder.slice().reverse().filter((id) => !aliveOwners.includes(id))];
      const pts = [5, 3, 1];
      const res = [];
      ranking.forEach((id, i) => {
        const p = this.players.get(id);
        if (!p) return;
        const add = pts[i] || 0;
        p.score += add;
        p.earnedCoins += REWARD.roundPlay;
        if (i === 0) { p.roundsWon++; p.earnedCoins += REWARD.roundWin; p.earnedGems += REWARD.gemRound; }
        res.push({ id, name: p.name, color: p.color, ball: p.choice, add, score: p.score });
      });
      this.lastResult = { round: this.round, ranking: res };
      this.events.push({ t: 'roundEnd' });
    }

    endMatch() {
      this.phase = 'matchEnd';
      this.timer = this.demo ? 3 : C.MATCH_END_TIME;
      const ranking = [...this.players.values()].sort((a, b) => b.score - a.score || b.kills - a.kills);
      this.matchResult = ranking.map((p, i) => {
        const coins = REWARD.matchPlace[i] || REWARD.matchPlay;
        p.earnedCoins += coins;
        if (i === 0) p.earnedGems += REWARD.gemMatch;
        return { id: p.id, name: p.name, color: p.color, score: p.score, kills: p.kills, wins: p.roundsWon, ball: p.choice, coins, gems: i === 0 ? REWARD.gemMatch : 0 };
      });
      this.events.push({ t: 'matchEnd' });
    }

    // ---------- Kampf ----------
    spawnBall(owner, type, x, y, scale = 1) {
      const d = BALLS[type];
      const b = {
        id: this.nextId++, owner, type, x, y, vx: 0, vy: 0,
        r: d.r * 1.2 * scale, mass: d.mass * scale * scale,
        hp: d.hp * 1.6 * (scale < 1 ? 0.45 : 1), maxHp: d.hp * 1.6 * (scale < 1 ? 0.45 : 1),
        speed: d.speed * (scale < 1 ? 1.12 : 1), dmg: d.dmg * (scale < 1 ? 0.7 : 1),
        alive: true, small: scale < 1,
        burn: 0, burnBy: null, poison: 0, stacks: 0, poisonBy: null, slow: 0,
        shield: type === 'aegis' ? 1 : 0, dash: 0, dashCd: 0.8,
        cd: 1 + this.rng(), cd2: 0, charge: 0, ang: this.rng() * 6.28, boost: 0,
        lastHitBy: null, flash: 0, dot: 0, split: false,
      };
      this.balls.push(b);
      return b;
    }

    enemiesOf(b) {
      return this.balls.filter((o) => o.alive && o.owner !== b.owner);
    }

    nearestEnemy(b, maxD = 1e9) {
      let best = null, bd = maxD;
      for (const o of this.balls) {
        if (!o.alive || o.owner === b.owner) continue;
        const d = hypot(o.x - b.x, o.y - b.y);
        if (d < bd) { bd = d; best = o; }
      }
      return best;
    }

    damage(v, amt, att, kind) {
      if (!v.alive || amt <= 0) return 0;
      if (att && att.owner === v.owner) return 0;
      if (v.shield > 0 && (kind === 'hit' || kind === 'proj' || kind === 'blast')) {
        v.shield = 0; v.cd2 = 4.5;
        this.events.push({ t: 'block', x: v.x, y: v.y, r: v.r });
        if (att && att.alive && kind === 'hit') {
          const dx = att.x - v.x, dy = att.y - v.y, d = hypot(dx, dy) || 1;
          att.vx += (dx / d) * 650; att.vy += (dy / d) * 650;
          this.damage(att, 8, v, 'reflect');
        }
        return 0;
      }
      v.hp -= amt;
      if (kind !== 'dot') v.flash = 0.08;
      if (att) v.lastHitBy = att.owner;
      if (kind === 'dot') {
        v.dot += amt;
        if (v.dot >= 4) { this.events.push({ t: 'dmg', x: v.x, y: v.y - v.r, v: Math.round(v.dot), k: 1 }); v.dot = 0; }
      } else {
        this.events.push({ t: 'dmg', x: v.x, y: v.y - v.r, v: Math.round(amt), k: kind === 'hit' && amt > 20 ? 2 : 0 });
      }
      if (v.type === 'spike' && att && att.alive && kind === 'hit') this.damage(att, amt * 0.45, v, 'reflect');
      if (att && att.type === 'vampire' && att.alive && kind !== 'dot') {
        const h = Math.min(att.maxHp - att.hp, amt * 0.6);
        if (h > 0.5) { att.hp += h; this.events.push({ t: 'heal', x: att.x, y: att.y, v: Math.round(h) }); }
      }
      return amt;
    }

    blast(src, x, y, R, dmg, knock, kind = 'blast') {
      for (const o of this.balls) {
        if (!o.alive || (src && o.owner === src.owner)) continue;
        const dx = o.x - x, dy = o.y - y, d = hypot(dx, dy);
        if (d > R + o.r) continue;
        const f = 1 - clamp(d / (R + o.r), 0, 1) * 0.5;
        this.damage(o, dmg * f, src, kind);
        const n = d || 1;
        o.vx += (dx / n) * knock * f / o.mass;
        o.vy += (dy / n) * knock * f / o.mass;
      }
    }

    updateBattle(dt) {
      this.battleTime += dt;
      const t = this.battleTime;
      if (t > C.ZONE_START) {
        const k = clamp((t - C.ZONE_START) / C.ZONE_DUR, 0, 1);
        this.zoneR = C.ARENA_R + (C.ZONE_MIN - C.ARENA_R) * k;
      }
      // Paar-Cooldowns verringern
      for (const [k, v] of this.pairCd) { if (v - dt <= 0) this.pairCd.delete(k); else this.pairCd.set(k, v - dt); }

      for (const p of this.players.values()) if (p.bot) this.botThink(p, dt);

      const balls = this.balls;
      for (const b of balls) {
        if (!b.alive) continue;
        this.ballControl(b, dt);
        this.ballAbility(b, dt);
        this.ballStatus(b, dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        this.ballWalls(b);
        b.ang += (hypot(b.vx, b.vy) / b.r) * dt * (b.vx >= 0 ? 1 : -1);
      }
      this.collideBalls();
      this.updateProjectiles(dt);
      this.updateHazards(dt);
      this.checkDeaths();

      const owners = new Set(this.balls.filter((b) => b.alive).map((b) => b.owner));
      for (const p of this.players.values()) p.alive = owners.has(p.id);
      if ((owners.size <= 1 && t > 0.5) || this.timer <= 0) this.endRound();
    }

    ballControl(b, dt) {
      const p = this.players.get(b.owner);
      const spd = hypot(b.vx, b.vy);
      if (p && p.input.steer) {
        const dx = p.input.x - b.x, dy = p.input.y - b.y, d = hypot(dx, dy);
        if (d > 5) {
          const acc = 1150 * dt;
          b.vx += (dx / d) * acc;
          b.vy += (dy / d) * acc;
        }
      }
      if (p && p.wantDash) {
        p.wantDash = false;
        if (b.dashCd <= 0) {
          let dx = p.input.x - b.x, dy = p.input.y - b.y, d = hypot(dx, dy);
          if (d < 1) { dx = b.vx; dy = b.vy; d = spd || 1; }
          const s = Math.max(b.speed * 2.5, spd);
          b.vx = (dx / d) * s; b.vy = (dy / d) * s;
          b.dash = 0.35; b.dashCd = C.DASH_CD;
          this.events.push({ t: 'dash', id: b.id, x: b.x, y: b.y });
        }
      }
      // Geschwindigkeit Richtung Reisegeschwindigkeit regeln
      const target = b.speed * (b.slow > 0 ? 0.5 : 1) * (1 + b.boost);
      const s2 = hypot(b.vx, b.vy);
      if (s2 < 1) {
        const a = this.rng() * 6.28; b.vx = Math.cos(a) * target; b.vy = Math.sin(a) * target;
      } else if (b.dash <= 0) {
        const ns = s2 + (target - s2) * Math.min(1, dt * (s2 > target ? 1.6 : 2.2));
        b.vx *= ns / s2; b.vy *= ns / s2;
      }
    }

    ballStatus(b, dt) {
      b.dash -= dt; b.dashCd -= dt; b.flash -= dt;
      if (b.slow > 0) b.slow -= dt;
      if (b.boost > 0) b.boost = Math.max(0, b.boost - dt * 0.06);
      if (b.burn > 0) {
        b.burn -= dt;
        this.damage(b, 7 * dt, this.ballByOwner(b.burnBy), 'dot');
      }
      if (b.poison > 0) {
        b.poison -= dt;
        this.damage(b, 3.2 * b.stacks * dt, this.ballByOwner(b.poisonBy), 'dot');
        if (b.poison <= 0) b.stacks = 0;
      }
      if (hypot(b.x, b.y) > this.zoneR) {
        b.hp -= 20 * dt; b.dot += 20 * dt;
        if (b.dot >= 5) { this.events.push({ t: 'dmg', x: b.x, y: b.y - b.r, v: Math.round(b.dot), k: 3 }); b.dot = 0; }
      }
    }

    ballByOwner(owner) {
      if (owner == null) return null;
      return this.balls.find((x) => x.owner === owner) || { owner, alive: false, type: '' };
    }

    ballWalls(b) {
      const R = C.ARENA_R;
      const d = hypot(b.x, b.y);
      if (d + b.r > R) {
        const nx = b.x / d, ny = b.y / d;
        b.x = nx * (R - b.r); b.y = ny * (R - b.r);
        const vn = b.vx * nx + b.vy * ny;
        if (vn > 0) {
          b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny;
          if (b.type === 'bouncer') b.boost = Math.min(1.1, b.boost + 0.1);
          if (vn > 260) this.events.push({ t: 'wall', x: b.x + nx * b.r, y: b.y + ny * b.r, a: Math.atan2(-ny, -nx), v: vn });
        }
      }
      for (const m of BUMPERS) {
        const dx = b.x - m.x, dy = b.y - m.y, dd = hypot(dx, dy);
        if (dd < b.r + m.r) {
          const nx = dx / (dd || 1), ny = dy / (dd || 1);
          b.x = m.x + nx * (b.r + m.r); b.y = m.y + ny * (b.r + m.r);
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; }
          b.vx += nx * 220; b.vy += ny * 220;
          this.events.push({ t: 'bump', i: BUMPERS.indexOf(m), x: m.x + nx * m.r, y: m.y + ny * m.r });
          if (b.type === 'bouncer') b.boost = Math.min(1.1, b.boost + 0.1);
        }
      }
    }

    collideBalls() {
      const bs = this.balls;
      for (let i = 0; i < bs.length; i++) {
        const a = bs[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < bs.length; j++) {
          const b = bs[j];
          if (!b.alive) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy), rr = a.r + b.r;
          if (d >= rr || d === 0) continue;
          const nx = dx / d, ny = dy / d;
          const overlap = rr - d, tm = a.mass + b.mass;
          a.x -= nx * overlap * (b.mass / tm); a.y -= ny * overlap * (b.mass / tm);
          b.x += nx * overlap * (a.mass / tm); b.y += ny * overlap * (a.mass / tm);
          const rv = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (rv <= 0) continue;
          const imp = (2 * rv) / tm * 1.05;
          a.vx -= imp * b.mass * nx; a.vy -= imp * b.mass * ny;
          b.vx += imp * a.mass * nx; b.vy += imp * a.mass * ny;
          if (a.owner === b.owner) continue;
          const key = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
          if (this.pairCd.has(key)) continue;
          this.pairCd.set(key, 0.22);
          const f = 0.55 + Math.min(rv, 1400) / 520;
          const dA = a.dmg * f * (a.dash > 0 ? 1.7 : 1) * (1 + a.boost * 0.6);
          const dB = b.dmg * f * (b.dash > 0 ? 1.7 : 1) * (1 + b.boost * 0.6);
          const cx = a.x + nx * a.r, cy = a.y + ny * a.r;
          this.events.push({ t: 'hit', x: cx, y: cy, v: Math.round(dA + dB), a: Math.atan2(ny, nx), c1: BALLS[a.type].color, c2: BALLS[b.type].color });
          const hitA = this.damage(b, dA, a, 'hit');
          const hitB = this.damage(a, dB, b, 'hit');
          if (hitA) this.onHit(a, b);
          if (hitB) this.onHit(b, a);
        }
      }
    }

    onHit(att, vic) {
      switch (att.type) {
        case 'frost':
          vic.slow = 2.4;
          this.events.push({ t: 'frost', x: vic.x, y: vic.y, r: vic.r });
          break;
        case 'toxic':
          vic.stacks = Math.min(3, vic.stacks + 1); vic.poison = 4.5; vic.poisonBy = att.owner;
          break;
        case 'ember':
          vic.burn = 2; vic.burnBy = att.owner;
          break;
        case 'volt': {
          const pts = [[vic.x, vic.y]];
          let from = vic;
          const hit = new Set([vic.id]);
          for (let k = 0; k < 2; k++) {
            let best = null, bd = 320;
            for (const o of this.balls) {
              if (!o.alive || o.owner === att.owner || hit.has(o.id)) continue;
              const d = hypot(o.x - from.x, o.y - from.y);
              if (d < bd) { bd = d; best = o; }
            }
            if (!best) break;
            hit.add(best.id);
            this.damage(best, 9, att, 'zap');
            best.slow = Math.max(best.slow, 0.5);
            pts.push([best.x, best.y]);
            from = best;
          }
          pts.unshift([att.x, att.y]);
          this.events.push({ t: 'zap', p: pts.map((q) => [Math.round(q[0]), Math.round(q[1])]) });
          break;
        }
      }
    }

    ballAbility(b, dt) {
      b.cd -= dt;
      switch (b.type) {
        case 'ember':
          if (b.cd <= 0) {
            b.cd = 0.11;
            this.haz.push({ id: this.nextId++, kind: 'fire', x: b.x, y: b.y, r: b.r * 0.75, life: 2.2, max: 2.2, owner: b.owner, src: b });
          }
          break;
        case 'saw': {
          const reach = b.r + 34;
          for (const o of this.balls) {
            if (!o.alive || o.owner === b.owner) continue;
            const d = hypot(o.x - b.x, o.y - b.y);
            if (d < reach + o.r * 0.6) {
              const key = 's' + b.id + ':' + o.id;
              if (this.pairCd.has(key)) continue;
              this.pairCd.set(key, 0.2);
              this.damage(o, 5.5, b, 'saw');
              this.events.push({ t: 'saw', x: (o.x + b.x) / 2, y: (o.y + b.y) / 2 });
            }
          }
          break;
        }
        case 'magnet':
          for (const o of this.balls) {
            if (!o.alive || o.owner === b.owner) continue;
            const dx = b.x - o.x, dy = b.y - o.y, d = hypot(dx, dy);
            if (d < 400 && d > 1) {
              const f = (520 * (1 - d / 400) * dt) / o.mass;
              o.vx += (dx / d) * f; o.vy += (dy / d) * f;
            }
          }
          break;
        case 'mine':
          if (b.cd <= 0) {
            b.cd = 2.1;
            const mine = this.haz.filter((h) => h.kind === 'mine' && h.owner === b.owner);
            if (mine.length >= 4) mine[0].life = 0;
            this.haz.push({ id: this.nextId++, kind: 'mine', x: b.x, y: b.y, r: 15, life: 14, max: 14, arm: 0.7, owner: b.owner, src: b });
            this.events.push({ t: 'drop', x: b.x, y: b.y });
          }
          break;
        case 'blink':
          if (b.cd <= 0) {
            const e = this.nearestEnemy(b, 800);
            if (!e) { b.cd = 0.5; break; }
            b.cd = 3.2;
            const dx = e.x - b.x, dy = e.y - b.y, d = hypot(dx, dy) || 1;
            let nx = e.x + (dx / d) * (e.r + b.r + 70), ny = e.y + (dy / d) * (e.r + b.r + 70);
            const nd = hypot(nx, ny), lim = C.ARENA_R - b.r - 5;
            if (nd > lim) { nx *= lim / nd; ny *= lim / nd; }
            this.events.push({ t: 'blink', x1: b.x, y1: b.y, x2: nx, y2: ny });
            b.x = nx; b.y = ny;
            const tx = e.x - b.x, ty = e.y - b.y, td = hypot(tx, ty) || 1;
            const s = b.speed * 2.3;
            b.vx = (tx / td) * s; b.vy = (ty / td) * s; b.dash = 0.3;
          }
          break;
        case 'rocket':
          if (b.cd <= 0) {
            const e = this.nearestEnemy(b, 1100);
            if (!e) { b.cd = 0.5; break; }
            b.cd = 2.0;
            const a = Math.atan2(e.y - b.y, e.x - b.x);
            this.proj.push({ id: this.nextId++, kind: 'rocket', x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, a, v: 380, life: 3.2, owner: b.owner, src: b, target: e.id });
            this.events.push({ t: 'launch', x: b.x, y: b.y });
          }
          break;
        case 'aegis':
          if (b.shield <= 0) {
            b.cd2 -= dt;
            if (b.cd2 <= 0) { b.shield = 1; this.events.push({ t: 'shieldUp', x: b.x, y: b.y }); }
          }
          break;
        case 'nova':
          b.charge += dt;
          if (b.charge >= 5.5) {
            b.charge = 0;
            this.blast(b, b.x, b.y, 240, 28, 820);
            this.events.push({ t: 'nova', x: b.x, y: b.y, r: 240 });
          }
          break;
        case 'void':
          if (b.cd <= 0) {
            const e = this.nearestEnemy(b, 650);
            b.cd = 4.6;
            const x = e ? e.x + e.vx * 0.35 : b.x, y = e ? e.y + e.vy * 0.35 : b.y;
            const d = hypot(x, y), lim = C.ARENA_R - 60;
            const k = d > lim ? lim / d : 1;
            this.haz.push({ id: this.nextId++, kind: 'vortex', x: x * k, y: y * k, r: 175, life: 3.4, max: 3.4, owner: b.owner, src: b });
            this.events.push({ t: 'vortex', x: x * k, y: y * k });
          }
          break;
        case 'prism':
          if (b.cd <= 0) {
            const e = this.nearestEnemy(b, 1400);
            if (!e) { b.cd = 0.5; break; }
            b.cd = 2.6;
            const base = Math.atan2(e.y - b.y, e.x - b.x);
            const beams = [];
            for (const off of [-0.32, 0, 0.32]) {
              const a = base + off, dx = Math.cos(a), dy = Math.sin(a);
              const sx = b.x + dx * b.r, sy = b.y + dy * b.r;
              const bb = sx * dx + sy * dy, cc = sx * sx + sy * sy - C.ARENA_R * C.ARENA_R;
              const L = -bb + Math.sqrt(Math.max(0, bb * bb - cc));
              for (const o of this.balls) {
                if (!o.alive || o.owner === b.owner) continue;
                const ox = o.x - sx, oy = o.y - sy, tt = ox * dx + oy * dy;
                if (tt < 0 || tt > L) continue;
                if (Math.abs(ox * dy - oy * dx) < o.r + 8) {
                  this.damage(o, 13, b, 'laser');
                  o.vx += dx * 160; o.vy += dy * 160;
                }
              }
              beams.push([Math.round(sx), Math.round(sy), Math.round(sx + dx * L), Math.round(sy + dy * L)]);
            }
            this.events.push({ t: 'laser', b: beams });
          }
          break;
      }
    }

    updateProjectiles(dt) {
      for (const p of this.proj) {
        p.life -= dt;
        if (p.kind === 'rocket') {
          p.v = Math.min(720, p.v + 600 * dt);
          let tgt = this.balls.find((o) => o.id === p.target && o.alive);
          if (!tgt) {
            tgt = this.nearestEnemy({ x: p.x, y: p.y, owner: p.owner }, 900);
            if (tgt) p.target = tgt.id;
          }
          if (tgt) {
            const want = Math.atan2(tgt.y - p.y, tgt.x - p.x);
            let da = want - p.a;
            while (da > Math.PI) da -= Math.PI * 2;
            while (da < -Math.PI) da += Math.PI * 2;
            p.a += clamp(da, -3.4 * dt, 3.4 * dt);
          }
          p.x += Math.cos(p.a) * p.v * dt;
          p.y += Math.sin(p.a) * p.v * dt;
          let boom = p.life <= 0 || hypot(p.x, p.y) > C.ARENA_R - 8;
          if (!boom) {
            for (const o of this.balls) {
              if (o.alive && o.owner !== p.owner && hypot(o.x - p.x, o.y - p.y) < o.r + 10) { boom = true; break; }
            }
          }
          if (boom) {
            p.life = -1;
            this.blast(p.src, p.x, p.y, 85, 17, 420, 'proj');
            this.events.push({ t: 'boom', x: p.x, y: p.y, r: 85 });
          }
        }
      }
      this.proj = this.proj.filter((p) => p.life > 0);
    }

    updateHazards(dt) {
      for (const h of this.haz) {
        h.life -= dt;
        if (h.kind === 'fire') {
          for (const o of this.balls) {
            if (!o.alive || o.owner === h.owner) continue;
            if (hypot(o.x - h.x, o.y - h.y) < o.r + h.r * 0.8) { o.burn = Math.max(o.burn, 1.6); o.burnBy = h.owner; }
          }
        } else if (h.kind === 'mine') {
          if (h.arm > 0) { h.arm -= dt; continue; }
          for (const o of this.balls) {
            if (!o.alive || o.owner === h.owner) continue;
            if (hypot(o.x - h.x, o.y - h.y) < o.r + h.r + 6) { h.life = 0; break; }
          }
          if (h.life <= 0) {
            this.blast(h.src, h.x, h.y, 115, 24, 620, 'proj');
            this.events.push({ t: 'boom', x: h.x, y: h.y, r: 115, big: 1 });
          }
        } else if (h.kind === 'vortex') {
          const grow = clamp((h.max - h.life) / 0.4, 0, 1) * clamp(h.life / 0.4, 0, 1);
          for (const o of this.balls) {
            if (!o.alive || o.owner === h.owner) continue;
            const dx = h.x - o.x, dy = h.y - o.y, d = hypot(dx, dy);
            if (d < h.r + o.r) {
              const f = ((900 * (1 - d / (h.r + o.r)) + 150) * dt * grow) / o.mass;
              o.vx += (dx / (d || 1)) * f + (-dy / (d || 1)) * f * 0.6;
              o.vy += (dy / (d || 1)) * f + (dx / (d || 1)) * f * 0.6;
              if (d < 70) this.damage(o, 16 * dt * grow, h.src, 'dot');
            }
          }
        }
      }
      this.haz = this.haz.filter((h) => h.life > 0);
    }

    checkDeaths() {
      const newBalls = [];
      for (const b of this.balls) {
        if (!b.alive || b.hp > 0) continue;
        b.alive = false;
        const killer = b.lastHitBy != null && b.lastHitBy !== b.owner ? this.players.get(b.lastHitBy) : null;
        const victim = this.players.get(b.owner);
        const splits = b.type === 'hydra' && !b.small;
        this.events.push({
          t: 'die', x: b.x, y: b.y, r: b.r, c: BALLS[b.type].color, c2: BALLS[b.type].color2,
          k: killer ? killer.name : null, kc: killer ? killer.color : null,
          v: victim ? victim.name : '?', vc: victim ? victim.color : '#fff', ball: b.type, sp: splits ? 1 : 0, small: b.small ? 1 : 0,
        });
        if (splits) {
          for (const s of [-1, 1]) {
            const a = Math.atan2(b.vy, b.vx) + s * 1.3;
            const c = this.spawnBall(b.owner, 'hydra', b.x + Math.cos(a) * b.r * 0.6, b.y + Math.sin(a) * b.r * 0.6, 0.62);
            c.vx = Math.cos(a) * c.speed * 1.6; c.vy = Math.sin(a) * c.speed * 1.6;
            newBalls.push(c);
          }
        } else if (killer && !b.small) {
          killer.kills++;
          killer.score += 2;
          killer.earnedCoins += REWARD.kill;
        }
      }
      this.balls = this.balls.filter((b) => b.alive);
      // Spieler ohne Bälle -> Todesreihenfolge
      const owners = new Set(this.balls.map((b) => b.owner));
      for (const p of this.players.values()) {
        if (p.alive && !owners.has(p.id) && !this.deathOrder.includes(p.id)) this.deathOrder.push(p.id);
      }
    }

    // ---------- Bot-KI ----------
    botThink(p, dt) {
      p.botT -= dt;
      if (p.botT > 0) return;
      p.botT = 0.12 + this.rng() * 0.1;
      const b = this.balls.find((x) => x.owner === p.id && x.alive);
      if (!b) return;
      const inp = p.input;
      const dc = hypot(b.x, b.y);
      if (dc > this.zoneR * 0.82 && this.battleTime > C.ZONE_START - 2) {
        inp.x = 0; inp.y = 0; inp.steer = true; return;
      }
      let target = null, best = 1e9;
      for (const o of this.balls) {
        if (!o.alive || o.owner === p.id) continue;
        const d = hypot(o.x - b.x, o.y - b.y);
        const sc = d + o.hp * 1.2 + (this.rng() * 120);
        if (sc < best) { best = sc; target = o; }
      }
      if (!target) { inp.steer = false; return; }
      const d = hypot(target.x - b.x, target.y - b.y);
      if (this.rng() < 0.08) p.botMode = b.hp < b.maxHp * 0.3 && target.hp > b.hp * 1.5 && this.rng() < 0.6 ? 'flee' : this.rng() < 0.25 ? 'drift' : 'hunt';
      if (p.botMode === 'flee') {
        inp.x = b.x - (target.x - b.x); inp.y = b.y - (target.y - b.y);
        const k = Math.min(1, (this.zoneR * 0.7) / (hypot(inp.x, inp.y) || 1));
        inp.x *= k; inp.y *= k; inp.steer = true;
      } else if (p.botMode === 'drift') {
        inp.steer = false;
      } else {
        const lead = d / 600;
        inp.x = target.x + target.vx * lead + (this.rng() - 0.5) * 60;
        inp.y = target.y + target.vy * lead + (this.rng() - 0.5) * 60;
        inp.steer = true;
        if (b.dashCd <= 0 && d < 300 && this.rng() < 0.35) p.wantDash = true;
      }
    }

    // ---------- Netzwerk ----------
    snapshot() {
      const r1 = (v) => Math.round(v);
      return {
        host: this.hostId(), man: this.manual ? 1 : 0,
        ph: this.phase, st: Math.round(this.time * 1000) / 1000, tm: Math.round(this.timer * 10) / 10, rd: this.round, mr: this.maxRounds,
        zr: r1(this.zoneR), bt: Math.round(this.battleTime * 10) / 10,
        pl: [...this.players.values()].map((p) => [p.id, p.name, p.color, p.score, p.kills, p.bot ? 1 : 0, this.phase === 'pick' ? (p.choice ? 1 : 0) : p.choice || '', p.alive ? 1 : 0, p.roundsWon]),
        b: this.balls.map((b) => {
          let fl = 0;
          if (b.dash > 0) fl |= 1;
          if (b.slow > 0) fl |= 2;
          if (b.burn > 0) fl |= 4;
          if (b.poison > 0) fl |= 8;
          if (b.shield > 0) fl |= 16;
          if (b.small) fl |= 32;
          if (b.flash > 0) fl |= 64;
          if (b.boost > 0.25) fl |= 128;
          return [b.id, b.owner, b.type, r1(b.x), r1(b.y), r1(b.vx), r1(b.vy), Math.ceil(b.hp), r1(b.maxHp), r1(b.r), fl,
            b.type === 'nova' ? Math.round((b.charge / 5.5) * 100) : 0, Math.round(Math.max(0, b.dashCd) * 10)];
        }),
        pr: this.proj.map((p) => [p.id, p.kind, r1(p.x), r1(p.y), Math.round(p.a * 100)]),
        hz: this.haz.map((h) => [h.id, h.kind, r1(h.x), r1(h.y), r1(h.r), Math.round(h.life * 10), Math.round(h.max * 10), h.kind === 'mine' && h.arm <= 0 ? 1 : 0]),
        ev: this.events,
        res: this.phase === 'roundEnd' ? this.lastResult : null,
        mres: this.phase === 'matchEnd' ? this.matchResult : null,
      };
    }

    youInfo(id) {
      const p = this.players.get(id);
      if (!p) return null;
      return {
        id, opts: p.options, choice: p.choice, cf: p.choiceFree, freeUsed: p.freeUsed,
        coins: p.earnedCoins, gems: p.earnedGems, rr: C.MAX_REROLLS - p.rerolls,
      };
    }
  }

  const api = { Match, C, BUMPERS, REWARD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BallGame = api;
})(typeof self !== 'undefined' ? self : this);
