// BALLZ – Renderer mit Effekten
class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.R = BallGame.C.ARENA_R;
    this.parts = [];
    this.texts = [];
    this.bolts = [];
    this.beams = [];
    this.rings = [];
    this.ghosts = [];
    this.emotes = new Map();
    this.trails = new Map();
    this.angles = new Map();
    this.bumperFlash = BallGame.BUMPERS.map(() => 0);
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '#fff';
    this.time = 0;
    this.cam = { x: 0, y: 0, z: 1 };
    this.quality = 1;
    this.stars = Array.from({ length: 160 }, () => ({
      x: Math.random(), y: Math.random(), z: 0.2 + Math.random() * 0.8, t: Math.random() * 6,
    }));
    this.nebula = Array.from({ length: 5 }, (_, i) => ({
      x: Math.random(), y: Math.random(), r: 0.35 + Math.random() * 0.3,
      c: ['#3a1cff', '#ff1c8d', '#00b3ff', '#8a1cff', '#00ffa2'][i], s: 0.01 + Math.random() * 0.02, p: Math.random() * 6,
    }));
    this.floor = this.makeFloor();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.cv.width = Math.floor(this.w * dpr);
    this.cv.height = Math.floor(this.h * dpr);
    this.cv.style.width = this.w + 'px';
    this.cv.style.height = this.h + 'px';
  }

  baseScale() {
    return Math.min(this.w, this.h) / (2 * (this.R + 70));
  }

  screenToWorld(sx, sy) {
    const s = this.baseScale() * this.cam.z;
    return { x: (sx - this.w / 2) / s + this.cam.x, y: (sy - this.h / 2) / s + this.cam.y };
  }

  makeFloor() {
    const R = this.R, S = 1700, k = S / (2 * (R + 30));
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.translate(S / 2, S / 2);
    g.scale(k, k);
    let gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
    gr.addColorStop(0, '#1d2350');
    gr.addColorStop(0.6, '#121638');
    gr.addColorStop(1, '#090b22');
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
    g.save();
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.clip();
    // Sechseck-Raster
    const hs = 46, hw = hs * Math.sqrt(3);
    g.strokeStyle = 'rgba(120,150,255,0.09)';
    g.lineWidth = 2;
    for (let row = -20; row <= 20; row++) {
      for (let col = -12; col <= 12; col++) {
        const x = col * hw + (row % 2 ? hw / 2 : 0), y = row * hs * 1.5;
        if (Math.hypot(x, y) > R + hs) continue;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + (i * Math.PI) / 3;
          g.lineTo(x + Math.cos(a) * hs, y + Math.sin(a) * hs);
        }
        g.closePath(); g.stroke();
        if (Math.random() < 0.06) {
          g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,130,255' : '255,80,200'},0.06)`;
          g.fill();
        }
      }
    }
    // Ringe und Linien
    g.strokeStyle = 'rgba(140,180,255,0.12)';
    g.lineWidth = 3;
    for (const r of [180, 330, 520]) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); }
    g.setLineDash([18, 22]);
    g.strokeStyle = 'rgba(255,90,200,0.12)';
    g.beginPath(); g.arc(0, 0, 620, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.strokeStyle = 'rgba(140,180,255,0.06)';
      g.beginPath(); g.moveTo(Math.cos(a) * 120, Math.sin(a) * 120); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke();
    }
    g.font = 'bold 120px "Lilita One", Impact, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(160,190,255,0.05)';
    g.fillText('BALLZ', 0, 450);
    g.fillText('BALLZ', 0, -450);
    // Innenschatten am Rand
    gr = g.createRadialGradient(0, 0, R * 0.8, 0, 0, R);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = gr;
    g.fillRect(-R, -R, R * 2, R * 2);
    g.restore();
    c.k = k;
    return c;
  }

  // ---------- Partikel ----------
  spawn(p) {
    if (this.parts.length > 1800) this.parts.shift();
    p.life = p.max = p.life || 0.6;
    p.drag = p.drag ?? 2.5;
    this.parts.push(p);
  }

  sparks(x, y, n, color, speed = 500, ang = null, spread = Math.PI * 2) {
    n = Math.round(n * this.quality);
    for (let i = 0; i < n; i++) {
      const a = ang == null ? Math.random() * Math.PI * 2 : ang + (Math.random() - 0.5) * spread;
      const s = speed * (0.3 + Math.random() * 0.9);
      this.spawn({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.25 + Math.random() * 0.45, c: color, w: 2 + Math.random() * 3, drag: 3.5 });
    }
  }

  burst(x, y, n, color, size = 30, speed = 200, life = 0.7) {
    n = Math.round(n * this.quality);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * Math.random();
      this.spawn({ k: 'glow', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.5 + Math.random() * 0.7), c: color, s: size * (0.5 + Math.random()), drag: 3 });
    }
  }

  smoke(x, y, n, size = 40, speed = 120) {
    n = Math.round(n * this.quality);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * Math.random();
      this.spawn({ k: 'smoke', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.8 + Math.random() * 0.8, s: size * (0.6 + Math.random() * 0.8), drag: 2, g: Math.random() * 0.25 + 0.15 });
    }
  }

  debris(x, y, n, colors, speed = 600) {
    n = Math.round(n * this.quality);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
      this.spawn({ k: 'chunk', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7 + Math.random() * 0.8, c: colors[i % colors.length], s: 5 + Math.random() * 9, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20, drag: 2.2 });
    }
  }

  ring(x, y, r, color, life = 0.5, w = 10) {
    this.rings.push({ x, y, r, c: color, life, max: life, w });
  }

  addShake(v) { this.shake = Math.min(32, this.shake + v); }

  text(x, y, str, color, size = 30, pop = 1) {
    this.texts.push({ x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 16, vy: -110, str, c: color, s: size, life: 1.1, max: 1.1, pop });
  }

  // ---------- Ereignisse aus der Simulation ----------
  onEvent(e, ctx) {
    const near = ctx.isNear ? ctx.isNear(e.x, e.y) : 1;
    switch (e.t) {
      case 'hit': {
        const v = Math.min(e.v, 60);
        this.sparks(e.x, e.y, 8 + v * 0.6, e.c1, 300 + v * 12, e.a + Math.PI / 2, Math.PI);
        this.sparks(e.x, e.y, 6 + v * 0.4, e.c2, 300 + v * 12, e.a - Math.PI / 2, Math.PI);
        this.burst(e.x, e.y, 3, '#ffffff', 30 + v, 80, 0.25);
        this.ring(e.x, e.y, 30 + v * 2.2, '#ffffff', 0.3, 6);
        this.addShake(2 + v * 0.18 * near);
        Sfx.play('hit', v / 40);
        break;
      }
      case 'dmg': {
        const cols = ['#ffffff', '#9dff6b', '#ffb02e', '#ff4d6d'];
        const size = e.k === 2 ? 40 : e.k === 1 || e.k === 3 ? 24 : 30;
        this.text(e.x, e.y, e.v, cols[e.k] || '#fff', size, e.k === 2 ? 1.6 : 1);
        break;
      }
      case 'die': {
        const r = e.r;
        this.sparks(e.x, e.y, 50, e.c, 900);
        this.sparks(e.x, e.y, 30, '#ffffff', 700);
        this.debris(e.x, e.y, 22, [e.c, e.c2, '#ffffff'], 700);
        this.burst(e.x, e.y, 14, e.c, r * 2.2, 300, 0.9);
        this.smoke(e.x, e.y, 14, r * 1.6, 220);
        this.ring(e.x, e.y, r * 7, e.c, 0.7, 26);
        this.ring(e.x, e.y, r * 4.5, '#ffffff', 0.45, 12);
        this.addShake(e.small ? 8 : 18);
        this.flash = e.small ? 0.1 : 0.25; this.flashColor = e.c;
        Sfx.play('explode', 1);
        if (ctx.onKill) ctx.onKill(e);
        break;
      }
      case 'boom': {
        const r = e.r;
        this.burst(e.x, e.y, 10, '#ff9a2e', r * 0.9, 260, 0.55);
        this.burst(e.x, e.y, 5, '#fff3a0', r * 0.6, 120, 0.35);
        this.sparks(e.x, e.y, 26, '#ffcf5a', 800);
        this.smoke(e.x, e.y, 10, r * 0.8, 160);
        this.debris(e.x, e.y, 8, ['#555', '#ff7a2e', '#222'], 500);
        this.ring(e.x, e.y, r * 1.3, '#ffae3d', 0.45, 16);
        this.addShake((e.big ? 12 : 8) * near);
        Sfx.play('boom', e.big ? 1 : 0.7);
        break;
      }
      case 'nova': {
        this.ring(e.x, e.y, e.r * 1.1, '#fff04a', 0.6, 40);
        this.ring(e.x, e.y, e.r * 0.8, '#ff3df2', 0.5, 22);
        this.ring(e.x, e.y, e.r * 1.4, '#ffffff', 0.35, 8);
        this.burst(e.x, e.y, 18, '#ff8df5', 90, 500, 0.6);
        this.sparks(e.x, e.y, 60, '#fff9b0', 1100);
        this.flash = 0.35; this.flashColor = '#fff04a';
        this.addShake(20 * near);
        Sfx.play('nova', 1);
        break;
      }
      case 'zap': {
        this.bolts.push({ p: e.p, life: 0.28, max: 0.28, c: '#7cc8ff' });
        for (const q of e.p.slice(1)) this.sparks(q[0], q[1], 10, '#bfe6ff', 500);
        this.addShake(3 * near);
        Sfx.play('zap', 1);
        break;
      }
      case 'laser': {
        for (const b of e.b) {
          this.beams.push({ b, life: 0.32, max: 0.32 });
          this.sparks(b[2], b[3], 10, '#ff7de9', 400);
        }
        this.addShake(4 * near);
        Sfx.play('laser', 1);
        break;
      }
      case 'blink':
        this.burst(e.x1, e.y1, 10, '#9d4dff', 40, 200, 0.5);
        this.burst(e.x2, e.y2, 10, '#e3c8ff', 40, 200, 0.5);
        this.ring(e.x2, e.y2, 90, '#c58cff', 0.35, 8);
        this.ghosts.push({ x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, life: 0.3, max: 0.3 });
        Sfx.play('blink', 1);
        break;
      case 'block':
        this.ring(e.x, e.y, e.r * 2.6, '#ffcf3f', 0.4, 14);
        this.sparks(e.x, e.y, 24, '#fff2b0', 600);
        Sfx.play('block', 1);
        break;
      case 'shieldUp':
        this.ring(e.x, e.y, 60, '#ffe07a', 0.3, 6);
        break;
      case 'bump':
        this.bumperFlash[e.i] = 1;
        this.sparks(e.x, e.y, 8, '#7cf2ff', 400);
        Sfx.play('bump', 0.6);
        break;
      case 'wall':
        this.sparks(e.x, e.y, 5 + e.v / 120, '#9fc4ff', 260 + e.v * 0.3, e.a, 1.6);
        if (e.v > 500) Sfx.play('wall', 0.4);
        break;
      case 'dash':
        this.ring(e.x, e.y, 70, '#ffffff', 0.25, 6);
        Sfx.play('dash', 1);
        break;
      case 'heal':
        this.text(e.x, e.y - 40, '+' + e.v, '#5dff8a', 24);
        for (let i = 0; i < 4; i++) this.spawn({ k: 'glow', x: e.x + (Math.random() - 0.5) * 40, y: e.y, vx: 0, vy: -120, life: 0.6, c: '#ff3b5c', s: 22, drag: 1 });
        break;
      case 'frost':
        this.sparks(e.x, e.y, 10, '#dff8ff', 300);
        this.burst(e.x, e.y, 3, '#7fe3ff', e.r * 1.5, 60, 0.5);
        break;
      case 'saw':
        this.sparks(e.x, e.y, 5, '#ffe9a0', 520);
        if (Math.random() < 0.5) Sfx.play('saw', 0.5);
        break;
      case 'drop':
        this.ring(e.x, e.y, 30, '#ff2e2e', 0.25, 4);
        break;
      case 'vortex':
        this.ring(e.x, e.y, 200, '#b26bff', 0.5, 10);
        Sfx.play('vortex', 1);
        break;
      case 'launch':
        this.smoke(e.x, e.y, 3, 22, 80);
        Sfx.play('launch', 0.7);
        break;
      case 'emote':
        this.emotes.set(e.id, { text: e.text, life: 2.4 });
        Sfx.play('pop', 0.6);
        break;
    }
  }

  // ---------- Zeichnen ----------
  draw(state, dt, opts = {}) {
    const g = this.ctx;
    this.time += dt;
    const W = this.w, H = this.h, dpr = this.dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    this.drawBackground(g, W, H, dt);

    // Kamera
    let tx = 0, ty = 0, tz = 1;
    if (opts.focus) {
      const wide = this.w > this.h * 1.1;
      const f = wide ? 0.5 : 0.12;
      tx = opts.focus.x * f; ty = opts.focus.y * f; tz = wide ? 1.32 : 1.02;
    }
    if (opts.menu) { tx = Math.sin(this.time * 0.1) * 60; ty = Math.cos(this.time * 0.13) * 40; tz = 1.05; }
    const k = Math.min(1, dt * 2.5);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    this.cam.z += (tz - this.cam.z) * k;
    const s = this.baseScale() * this.cam.z;
    this.shake *= Math.pow(0.0015, dt);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    g.save();
    g.translate(W / 2 + sx, H / 2 + sy);
    g.scale(s, s);
    g.translate(-this.cam.x, -this.cam.y);
    this.scale = s;

    this.drawArena(g, state);
    if (state) {
      this.drawHazards(g, state.haz || []);
      this.drawTrails(g, state.balls || [], dt);
      this.drawBalls(g, state, dt, opts);
      this.drawProjectiles(g, state.proj || [], dt);
    }
    this.drawFx(g, dt);
    if (state) this.drawLabels(g, state, opts);
    this.drawTexts(g, dt);
    g.restore();

    // Blitz-Overlay & Vignette
    if (this.flash > 0) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(0.6, this.flash);
      g.fillStyle = this.flashColor;
      g.fillRect(0, 0, W, H);
      this.flash -= dt * 1.6;
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    if (!this.vign || this.vign.w !== W || this.vign.h !== H) {
      const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,8,0.7)');
      this.vign = { g: vg, w: W, h: H };
    }
    g.fillStyle = this.vign.g;
    g.fillRect(0, 0, W, H);
  }

  drawBackground(g, W, H, dt) {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070818');
    bg.addColorStop(1, '#120628');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    const M = Math.max(W, H);
    for (const n of this.nebula) {
      const x = (n.x + Math.sin(this.time * n.s + n.p) * 0.08) * W;
      const y = (n.y + Math.cos(this.time * n.s * 1.3 + n.p) * 0.08) * H;
      g.globalAlpha = 0.16;
      const sp = Sprites.softDot(n.c, 128);
      g.drawImage(sp, x - n.r * M, y - n.r * M, n.r * M * 2, n.r * M * 2);
    }
    for (const st of this.stars) {
      const x = ((st.x * W - this.cam.x * st.z * 0.3) % W + W) % W;
      const y = ((st.y * H - this.cam.y * st.z * 0.3) % H + H) % H;
      g.globalAlpha = (0.35 + 0.65 * Math.abs(Math.sin(this.time * 1.2 + st.t))) * st.z;
      g.fillStyle = '#cfe0ff';
      const sz = st.z * 2;
      g.fillRect(x, y, sz, sz);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  drawArena(g, state) {
    const R = this.R, f = this.floor, size = f.width / f.k;
    g.drawImage(f, -size / 2, -size / 2, size, size);

    // Zone
    const zr = state ? state.zoneR : R;
    if (zr < R - 1) {
      g.save();
      g.beginPath();
      g.arc(0, 0, R, 0, Math.PI * 2);
      g.arc(0, 0, zr, 0, Math.PI * 2, true);
      g.fillStyle = `rgba(255,20,70,${0.2 + Math.sin(this.time * 4) * 0.05})`;
      g.fill();
      g.restore();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(255,40,90,0.9)';
      g.lineWidth = 6;
      g.setLineDash([30, 20]);
      g.lineDashOffset = -this.time * 80;
      g.beginPath(); g.arc(0, 0, zr, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = 'rgba(255,40,90,0.25)';
      g.lineWidth = 22;
      g.beginPath(); g.arc(0, 0, zr, 0, Math.PI * 2); g.stroke();
      g.globalCompositeOperation = 'source-over';
    }

    // Neon-Rand
    g.globalCompositeOperation = 'lighter';
    const pulse = 0.75 + Math.sin(this.time * 2) * 0.25;
    const cols = ['rgba(80,140,255,', 'rgba(255,60,200,'];
    for (let i = 0; i < 2; i++) {
      g.strokeStyle = cols[i] + 0.08 * pulse + ')';
      g.lineWidth = 60;
      g.beginPath(); g.arc(0, 0, R + 18 + i * 10, 0, Math.PI * 2); g.stroke();
    }
    g.strokeStyle = `rgba(120,200,255,${0.5 * pulse})`;
    g.lineWidth = 14;
    g.beginPath(); g.arc(0, 0, R + 7, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(230,245,255,0.9)';
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, R + 4, 0, Math.PI * 2); g.stroke();
    // laufende Lichter
    for (let i = 0; i < 6; i++) {
      const a = this.time * 0.6 + (i * Math.PI) / 3;
      const sp = Sprites.glow(i % 2 ? '#ff4fd8' : '#4fc8ff', 128);
      g.globalAlpha = 0.8;
      g.drawImage(sp, Math.cos(a) * (R + 5) - 60, Math.sin(a) * (R + 5) - 60, 120, 120);
    }
    g.globalAlpha = 1;

    // Bumper
    BallGame.BUMPERS.forEach((b, i) => {
      const fl = this.bumperFlash[i];
      this.bumperFlash[i] = Math.max(0, fl - 0.05);
      const sp = Sprites.glow('#38e1ff', 128);
      g.globalAlpha = 0.35 + fl * 0.6;
      const gs = b.r * (3 + fl * 1.5);
      g.drawImage(sp, b.x - gs, b.y - gs, gs * 2, gs * 2);
      g.globalAlpha = 1;
    });
    g.globalCompositeOperation = 'source-over';
    BallGame.BUMPERS.forEach((b, i) => {
      const fl = this.bumperFlash[i];
      const rr = b.r * (1 + fl * 0.12);
      const gr = g.createRadialGradient(b.x - rr * 0.3, b.y - rr * 0.3, 0, b.x, b.y, rr);
      gr.addColorStop(0, fl > 0.3 ? '#ffffff' : '#bff6ff');
      gr.addColorStop(0.5, '#1aa6d9');
      gr.addColorStop(1, '#063a5c');
      g.fillStyle = gr;
      g.beginPath(); g.arc(b.x, b.y, rr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#d9fbff'; g.lineWidth = 3;
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2;
      g.beginPath(); g.arc(b.x, b.y, rr * 0.55, this.time * 2 + i, this.time * 2 + i + 4); g.stroke();
    });
  }

  drawHazards(g, haz) {
    for (const h of haz) {
      const lf = h.life / Math.max(0.1, h.max);
      if (h.kind === 'fire') {
        g.globalCompositeOperation = 'lighter';
        const fl = 0.8 + Math.sin(this.time * 30 + h.id) * 0.2;
        const sz = h.r * 3.2 * Math.min(1, lf * 1.5 + 0.2) * fl;
        g.globalAlpha = 0.55 * Math.min(1, lf * 2);
        g.drawImage(Sprites.glow(lf > 0.5 ? '#ff7a1a' : '#ff3d1a', 64), h.x - sz / 2, h.y - sz / 2, sz, sz);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        if (Math.random() < 0.05 * this.quality) this.spawn({ k: 'glow', x: h.x + (Math.random() - 0.5) * h.r, y: h.y, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 60, life: 0.5, c: '#ffb03a', s: 12, drag: 0.5 });
      } else if (h.kind === 'mine') {
        if (h.armed) {
          g.strokeStyle = `rgba(255,50,50,${0.12 + Math.sin(this.time * 6 + h.id) * 0.06})`;
          g.lineWidth = 3;
          g.setLineDash([10, 10]);
          g.beginPath(); g.arc(h.x, h.y, 115, 0, Math.PI * 2); g.stroke();
          g.setLineDash([]);
        }
        g.fillStyle = '#1b1d24';
        g.beginPath(); g.arc(h.x, h.y, h.r, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ffd200'; g.lineWidth = 3; g.stroke();
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.6;
          g.fillStyle = '#555c6b';
          g.beginPath(); g.arc(h.x + Math.cos(a) * h.r * 1.15, h.y + Math.sin(a) * h.r * 1.15, 4, 0, Math.PI * 2); g.fill();
        }
        const blink = h.armed ? Math.sin(this.time * 14 + h.id) > 0 : false;
        g.fillStyle = blink ? '#ff3030' : '#661010';
        g.beginPath(); g.arc(h.x, h.y, 6, 0, Math.PI * 2); g.fill();
        if (blink) {
          g.globalCompositeOperation = 'lighter';
          g.drawImage(Sprites.glow('#ff2020', 64), h.x - 30, h.y - 30, 60, 60);
          g.globalCompositeOperation = 'source-over';
        }
      } else if (h.kind === 'vortex') {
        const grow = Math.min(1, (h.max - h.life) / 0.4) * Math.min(1, h.life / 0.4);
        const R = h.r * grow;
        g.save();
        g.translate(h.x, h.y);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
        gr.addColorStop(0, 'rgba(0,0,0,0.95)');
        gr.addColorStop(0.3, 'rgba(30,0,60,0.8)');
        gr.addColorStop(1, 'rgba(60,0,120,0)');
        g.fillStyle = gr;
        g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
        g.globalCompositeOperation = 'lighter';
        for (let arm = 0; arm < 4; arm++) {
          g.strokeStyle = arm % 2 ? 'rgba(178,107,255,0.6)' : 'rgba(255,120,240,0.45)';
          g.lineWidth = 5;
          g.beginPath();
          for (let t = 0; t < 1; t += 0.04) {
            const a = -this.time * 5 + arm * (Math.PI / 2) + t * 4.5;
            const r = R * (1 - t) + 10;
            g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          g.stroke();
        }
        g.strokeStyle = 'rgba(200,140,255,0.7)';
        g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
        g.restore();
        g.globalCompositeOperation = 'source-over';
        if (Math.random() < 0.6 * this.quality) {
          const a = Math.random() * Math.PI * 2, r = R;
          this.spawn({ k: 'glow', x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r, vx: -Math.cos(a) * r * 2 - Math.sin(a) * 200, vy: -Math.sin(a) * r * 2 + Math.cos(a) * 200, life: 0.45, c: '#c78cff', s: 14, drag: 0 });
        }
      }
    }
  }

  drawTrails(g, balls, dt) {
    const seen = new Set();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const b of balls) {
      seen.add(b.id);
      let tr = this.trails.get(b.id);
      if (!tr) { tr = []; this.trails.set(b.id, tr); }
      tr.unshift({ x: b.x, y: b.y });
      const maxLen = b.fl & 1 ? 16 : 10;
      while (tr.length > maxLen) tr.pop();
      const col = BallData.BALLS[b.type].color;
      for (let i = 1; i < tr.length; i++) {
        const t = 1 - i / tr.length;
        g.strokeStyle = Sprites.rgba(col, 0.35 * t * (b.fl & 1 ? 1.8 : 1));
        g.lineWidth = b.r * 1.6 * t;
        g.beginPath(); g.moveTo(tr[i - 1].x, tr[i - 1].y); g.lineTo(tr[i].x, tr[i].y); g.stroke();
      }
    }
    for (const id of this.trails.keys()) if (!seen.has(id)) this.trails.delete(id);
    g.globalCompositeOperation = 'source-over';
  }

  drawBalls(g, state, dt, opts) {
    const balls = state.balls;
    const shadow = Sprites.shadow(128), shade = Sprites.shade(256);
    for (const b of balls) {
      g.drawImage(shadow, b.x - b.r * 1.1 + b.r * 0.25, b.y - b.r * 1.1 + b.r * 0.45, b.r * 2.2, b.r * 2.2);
    }
    for (const b of balls) {
      const d = BallData.BALLS[b.type];
      const spd = Math.hypot(b.vx, b.vy);
      let ang = this.angles.get(b.id) ?? Math.random() * 6;
      ang += (spd / b.r) * dt * (b.vx >= 0 ? 1 : -1);
      this.angles.set(b.id, ang);
      const mine = opts.myId && b.owner === opts.myId;

      // Leuchten
      g.globalCompositeOperation = 'lighter';
      let gl = b.r * 3.4;
      let ga = 0.42;
      if (b.fl & 1) { gl *= 1.4; ga = 0.8; }
      if (b.type === 'nova') { gl *= 1 + b.charge / 60; ga += b.charge / 140; }
      g.globalAlpha = ga;
      g.drawImage(Sprites.glow(d.color, 128), b.x - gl / 2, b.y - gl / 2, gl, gl);
      g.globalAlpha = 1;

      if (mine) {
        g.strokeStyle = Sprites.rgba(opts.myColor || '#fff', 0.5 + Math.sin(this.time * 6) * 0.3);
        g.lineWidth = 4;
        g.beginPath(); g.arc(b.x, b.y, b.r + 14 + Math.sin(this.time * 6) * 3, 0, Math.PI * 2); g.stroke();
      }

      // Fähigkeits-Visuals unter dem Ball
      if (b.type === 'magnet') {
        for (let i = 0; i < 3; i++) {
          const t = ((this.time * 0.6 + i / 3) % 1);
          g.strokeStyle = Sprites.rgba(i % 2 ? '#3d7bff' : '#ff3355', 0.25 * t);
          g.lineWidth = 3;
          g.beginPath(); g.arc(b.x, b.y, b.r + (1 - t) * 360, 0, Math.PI * 2); g.stroke();
        }
      }
      if (b.type === 'void') {
        g.strokeStyle = 'rgba(178,107,255,0.4)';
        g.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          const a = this.time * 3 + i * 2.1;
          g.beginPath(); g.arc(b.x, b.y, b.r * 1.5, a, a + 1.2); g.stroke();
        }
      }
      if (b.type === 'saw') {
        g.strokeStyle = 'rgba(255,80,80,0.18)';
        g.lineWidth = 2;
        g.beginPath(); g.arc(b.x, b.y, b.r + 22, 0, Math.PI * 2); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';

      // Körper
      let jx = 0, jy = 0;
      if (b.type === 'nova' && b.charge > 75) { jx = (Math.random() - 0.5) * 4; jy = (Math.random() - 0.5) * 4; }
      const S = (b.r * 2) / 0.84;
      g.save();
      g.translate(b.x + jx, b.y + jy);
      g.rotate(ang);
      g.drawImage(Sprites.ball(b.type, 256), -S / 2, -S / 2, S, S);
      g.restore();
      g.drawImage(shade, b.x + jx - S / 2, b.y + jy - S / 2, S, S);

      // Sägeblätter
      if (b.type === 'saw') {
        const bl = Sprites.blade(64);
        for (let i = 0; i < 3; i++) {
          const a = this.time * 5 + (i * Math.PI * 2) / 3;
          const x = b.x + Math.cos(a) * (b.r + 20), y = b.y + Math.sin(a) * (b.r + 20);
          g.save(); g.translate(x, y); g.rotate(this.time * 25);
          g.drawImage(bl, -15, -15, 30, 30);
          g.restore();
        }
      }

      // Status-Overlays
      g.globalCompositeOperation = 'lighter';
      if (b.fl & 64) {
        g.globalAlpha = 0.4;
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
      }
      if (b.fl & 2) {
        g.fillStyle = 'rgba(120,220,255,0.35)';
        g.beginPath(); g.arc(b.x, b.y, b.r * 1.05, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(220,250,255,0.8)'; g.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05 + this.time * 0.5;
          g.beginPath(); g.moveTo(b.x + Math.cos(a) * b.r * 0.9, b.y + Math.sin(a) * b.r * 0.9);
          g.lineTo(b.x + Math.cos(a) * b.r * 1.3, b.y + Math.sin(a) * b.r * 1.3); g.stroke();
        }
      }
      if (b.fl & 16) {
        g.save(); g.translate(b.x, b.y); g.rotate(this.time * 0.8);
        g.strokeStyle = 'rgba(255,215,90,0.9)'; g.lineWidth = 3;
        g.fillStyle = 'rgba(255,200,60,0.12)';
        g.beginPath();
        for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.lineTo(Math.cos(a) * b.r * 1.45, Math.sin(a) * b.r * 1.45); }
        g.closePath(); g.fill(); g.stroke();
        g.restore();
      }
      if (b.type === 'nova' && b.charge > 0) {
        g.strokeStyle = `rgba(255,240,74,${0.3 + b.charge / 150})`;
        g.lineWidth = 4;
        g.beginPath(); g.arc(b.x, b.y, b.r + 8, -Math.PI / 2, -Math.PI / 2 + (b.charge / 100) * Math.PI * 2); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';

      // Status-Partikel
      if (b.fl & 4 && Math.random() < 0.6 * this.quality) this.spawn({ k: 'glow', x: b.x + (Math.random() - 0.5) * b.r, y: b.y + (Math.random() - 0.5) * b.r, vx: 0, vy: -140, life: 0.4, c: '#ff8a1a', s: 18, drag: 0 });
      if (b.fl & 8 && Math.random() < 0.35 * this.quality) this.spawn({ k: 'bubble', x: b.x + (Math.random() - 0.5) * b.r * 1.5, y: b.y + (Math.random() - 0.5) * b.r, vx: 0, vy: -60, life: 0.7, c: '#7dff5a', s: 4 + Math.random() * 5, drag: 0 });
      if (b.fl & 128 && Math.random() < 0.5 * this.quality) this.spawn({ k: 'spark', x: b.x, y: b.y, vx: -b.vx * 0.6 + (Math.random() - 0.5) * 100, vy: -b.vy * 0.6 + (Math.random() - 0.5) * 100, life: 0.3, c: '#ff4fa3', w: 3, drag: 1 });
    }
  }

  drawProjectiles(g, proj, dt) {
    for (const p of proj) {
      if (p.kind !== 'rocket') continue;
      const a = p.a;
      if (Math.random() < this.quality) {
        this.spawn({ k: 'glow', x: p.x - Math.cos(a) * 14, y: p.y - Math.sin(a) * 14, vx: -Math.cos(a) * 100 + (Math.random() - 0.5) * 60, vy: -Math.sin(a) * 100 + (Math.random() - 0.5) * 60, life: 0.3, c: '#ff9a2e', s: 20, drag: 2 });
        if (Math.random() < 0.4) this.spawn({ k: 'smoke', x: p.x - Math.cos(a) * 16, y: p.y - Math.sin(a) * 16, vx: 0, vy: 0, life: 0.6, s: 14, drag: 1, g: 0.25 });
      }
      g.save();
      g.translate(p.x, p.y);
      g.rotate(a);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(Sprites.glow('#ff7a1a', 64), -40, -20, 40, 40);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#f2f2f2';
      g.beginPath(); g.moveTo(16, 0); g.quadraticCurveTo(8, -7, -10, -6); g.lineTo(-10, 6); g.quadraticCurveTo(8, 7, 16, 0); g.fill();
      g.fillStyle = '#e0302a';
      g.beginPath(); g.moveTo(-4, -6); g.lineTo(-13, -12); g.lineTo(-10, -5); g.fill();
      g.beginPath(); g.moveTo(-4, 6); g.lineTo(-13, 12); g.lineTo(-10, 5); g.fill();
      g.fillStyle = '#e0302a';
      g.beginPath(); g.arc(12, 0, 3, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }

  drawFx(g, dt) {
    // Partikel
    const ps = this.parts;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) { ps.splice(i, 1); continue; }
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    g.globalCompositeOperation = 'source-over';
    for (const p of ps) {
      if (p.k === 'smoke') {
        const t = p.life / p.max;
        g.globalAlpha = p.g * t;
        const s = p.s * (1.8 - t);
        g.drawImage(Sprites.softDot('#30304a', 64), p.x - s, p.y - s, s * 2, s * 2);
      } else if (p.k === 'chunk') {
        p.rot += p.vr * dt;
        g.globalAlpha = Math.min(1, p.life / p.max * 2);
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
        g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.7);
        g.restore();
      } else if (p.k === 'bubble') {
        g.globalAlpha = p.life / p.max;
        g.strokeStyle = p.c; g.lineWidth = 2;
        g.beginPath(); g.arc(p.x, p.y, p.s, 0, Math.PI * 2); g.stroke();
      }
    }
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const p of ps) {
      const t = p.life / p.max;
      if (p.k === 'spark') {
        g.globalAlpha = t;
        g.strokeStyle = p.c;
        g.lineWidth = p.w * t + 0.5;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); g.stroke();
      } else if (p.k === 'glow') {
        g.globalAlpha = t * 0.9;
        const s = p.s * (0.5 + t * 0.5);
        g.drawImage(Sprites.glow(p.c, 64), p.x - s, p.y - s, s * 2, s * 2);
      }
    }
    // Schockwellen
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) { this.rings.splice(i, 1); continue; }
      const t = 1 - r.life / r.max;
      const e = 1 - Math.pow(1 - t, 3);
      g.globalAlpha = (1 - t) * 0.9;
      g.strokeStyle = r.c;
      g.lineWidth = r.w * (1 - t) + 1;
      g.beginPath(); g.arc(r.x, r.y, r.r * e, 0, Math.PI * 2); g.stroke();
    }
    // Blitze
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) { this.bolts.splice(i, 1); continue; }
      const t = b.life / b.max;
      for (const [w, col, al] of [[14, '#2f8cff', 0.35], [6, '#9fd8ff', 0.8], [2.5, '#ffffff', 1]]) {
        g.globalAlpha = al * t;
        g.strokeStyle = col; g.lineWidth = w;
        g.beginPath();
        for (let k = 0; k < b.p.length - 1; k++) {
          const [x1, y1] = b.p[k], [x2, y2] = b.p[k + 1];
          g.moveTo(x1, y1);
          const n = 7;
          for (let j = 1; j <= n; j++) {
            const f = j / n;
            const off = j === n ? 0 : (Math.random() - 0.5) * 34;
            const nx = -(y2 - y1), ny = x2 - x1, nl = Math.hypot(nx, ny) || 1;
            g.lineTo(x1 + (x2 - x1) * f + (nx / nl) * off, y1 + (y2 - y1) * f + (ny / nl) * off);
          }
        }
        g.stroke();
      }
    }
    // Laser
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const L = this.beams[i];
      L.life -= dt;
      if (L.life <= 0) { this.beams.splice(i, 1); continue; }
      const t = L.life / L.max;
      const [x1, y1, x2, y2] = L.b;
      for (const [w, col, al] of [[34, '#ff3df2', 0.25], [16, '#7dfff0', 0.55], [5, '#ffffff', 1]]) {
        g.globalAlpha = al * t;
        g.strokeStyle = col; g.lineWidth = w * (0.4 + t * 0.6);
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      }
    }
    // Teleport-Geister
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const gh = this.ghosts[i];
      gh.life -= dt;
      if (gh.life <= 0) { this.ghosts.splice(i, 1); continue; }
      const t = gh.life / gh.max;
      g.globalAlpha = 0.6 * t;
      g.strokeStyle = '#b77bff'; g.lineWidth = 18 * t;
      g.setLineDash([4, 18]);
      g.beginPath(); g.moveTo(gh.x1, gh.y1); g.lineTo(gh.x2, gh.y2); g.stroke();
      g.setLineDash([]);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  drawLabels(g, state, opts) {
    const inv = 1 / this.cam.z;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const b of state.balls) {
      const p = state.players.get(b.owner);
      const y = b.y - b.r - 26 * inv;
      const w = Math.max(50, b.r * 1.9) * inv;
      const frac = Math.max(0, Math.min(1, b.hp / b.maxHp));
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(b.x - w / 2 - 2, y - 5 * inv, w + 4, 10 * inv);
      g.fillStyle = frac > 0.5 ? '#5dff7a' : frac > 0.25 ? '#ffd23f' : '#ff4d4d';
      g.fillRect(b.x - w / 2, y - 3 * inv, w * frac, 6 * inv);
      if (p && !(b.fl & 32)) {
        g.font = `${Math.round(17 * inv)}px "Lilita One", Impact, sans-serif`;
        g.lineWidth = 4 * inv;
        g.strokeStyle = 'rgba(0,0,0,0.85)';
        const label = b.owner === opts.myId ? 'DU' : p.name;
        g.strokeText(label, b.x, y - 16 * inv);
        g.fillStyle = p.color;
        g.fillText(label, b.x, y - 16 * inv);
      }
      const em = this.emotes.get(b.owner);
      if (em && !(b.fl & 32)) {
        const t = Math.min(1, (2.4 - em.life) * 6);
        g.save();
        g.translate(b.x + b.r * 0.9, y - 46 * inv);
        g.scale(t * inv, t * inv);
        g.font = '22px "Lilita One", sans-serif';
        const tw = g.measureText(em.text).width + 20;
        g.fillStyle = 'rgba(255,255,255,0.95)';
        g.beginPath(); g.roundRect(-tw / 2, -18, tw, 34, 12); g.fill();
        g.beginPath(); g.moveTo(-8, 15); g.lineTo(-16, 26); g.lineTo(2, 15); g.fill();
        g.fillStyle = '#1a1033';
        g.fillText(em.text, 0, 0);
        g.restore();
      }
    }
    for (const [id, em] of this.emotes) { em.life -= 1 / 60; if (em.life <= 0) this.emotes.delete(id); }
  }

  drawTexts(g, dt) {
    const inv = 1 / this.cam.z;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) { this.texts.splice(i, 1); continue; }
      t.y += t.vy * dt;
      t.vy *= Math.exp(-3 * dt);
      const age = t.max - t.life;
      const sc = (age < 0.12 ? 0.5 + (age / 0.12) * 0.9 * t.pop : 1 + 0.4 * (t.pop - 1)) * inv;
      g.globalAlpha = Math.min(1, t.life * 3);
      g.font = `${Math.round(t.s * sc)}px "Lilita One", Impact, sans-serif`;
      g.lineWidth = 5 * inv;
      g.strokeStyle = 'rgba(0,0,0,0.9)';
      g.strokeText(t.str, t.x, t.y);
      g.fillStyle = t.c;
      g.fillText(t.str, t.x, t.y);
    }
    g.globalAlpha = 1;
  }
}
