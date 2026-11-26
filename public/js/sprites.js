// BALLZ – prozedural gezeichnete Sprites
const Sprites = (() => {
  const { BALLS } = BallData;
  const cache = new Map();

  function mk(w, h = w) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(hex, other, t) {
    const a = hexToRgb(hex), b = hexToRgb(other);
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  }
  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  // Weicher Leuchtpunkt (für additive Effekte)
  function glow(color, size = 128) {
    const key = 'g' + color + size;
    if (cache.has(key)) return cache.get(key);
    const c = mk(size), g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, rgba(color, 0.95));
    gr.addColorStop(0.4, rgba(color, 0.35));
    gr.addColorStop(1, rgba(color, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    cache.set(key, c);
    return c;
  }

  function softDot(color, size = 64) {
    const key = 'd' + color + size;
    if (cache.has(key)) return cache.get(key);
    const c = mk(size), g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gr.addColorStop(0, rgba(color, 1));
    gr.addColorStop(1, rgba(color, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    cache.set(key, c);
    return c;
  }

  // Beleuchtung (dreht sich nicht mit)
  function shade(size = 256) {
    const key = 'shade' + size;
    if (cache.has(key)) return cache.get(key);
    const c = mk(size), g = c.getContext('2d'), m = size / 2, R = size * 0.42;
    let gr = g.createRadialGradient(m - R * 0.25, m - R * 0.3, R * 0.2, m, m, R);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.7, 'rgba(0,0,0,0.12)');
    gr.addColorStop(1, 'rgba(0,0,10,0.62)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(m, m, R, 0, Math.PI * 2); g.fill();
    // Glanzlicht
    gr = g.createRadialGradient(m - R * 0.38, m - R * 0.45, 0, m - R * 0.38, m - R * 0.45, R * 0.55);
    gr.addColorStop(0, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.25)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(m, m, R, 0, Math.PI * 2); g.fill();
    // Randlicht unten rechts
    g.save();
    g.beginPath(); g.arc(m, m, R, 0, Math.PI * 2); g.clip();
    g.strokeStyle = 'rgba(160,220,255,0.35)';
    g.lineWidth = R * 0.08;
    g.beginPath(); g.arc(m, m, R * 0.96, 0.1, 1.5); g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(0,0,0,0.75)';
    g.lineWidth = R * 0.06;
    g.beginPath(); g.arc(m, m, R, 0, Math.PI * 2); g.stroke();
    cache.set(key, c);
    return c;
  }

  function shadow(size = 128) {
    const key = 'shadow' + size;
    if (cache.has(key)) return cache.get(key);
    const c = mk(size), g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.7)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.35)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    cache.set(key, c);
    return c;
  }

  function star(g, x, y, n, r1, r2, rot = -Math.PI / 2) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? r2 : r1, a = rot + (i * Math.PI) / n;
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.closePath();
  }

  // Körper + Symbol eines Balls (dreht sich mit)
  function ball(type, size = 256) {
    const key = 'b' + type + size;
    if (cache.has(key)) return cache.get(key);
    const d = BALLS[type];
    const c = mk(size), g = c.getContext('2d'), m = size / 2, R = size * 0.42;
    g.translate(m, m);

    if (type === 'spike') {
      g.fillStyle = '#d9dee8';
      g.strokeStyle = '#2a2f3a';
      g.lineWidth = R * 0.04;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.beginPath();
        g.moveTo(Math.cos(a - 0.2) * R * 0.9, Math.sin(a - 0.2) * R * 0.9);
        g.lineTo(Math.cos(a) * R * 1.18, Math.sin(a) * R * 1.18);
        g.lineTo(Math.cos(a + 0.2) * R * 0.9, Math.sin(a + 0.2) * R * 0.9);
        g.closePath(); g.fill(); g.stroke();
      }
    }

    // Grundkörper
    const gr = g.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
    gr.addColorStop(0, mix(d.color, '#ffffff', 0.35));
    gr.addColorStop(0.6, d.color);
    gr.addColorStop(1, mix(d.color, '#000000', 0.45));
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();

    g.save();
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.clip();
    glyph(g, type, R, d);
    g.restore();

    cache.set(key, c);
    return c;
  }

  function glyph(g, type, R, d) {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    switch (type) {
      case 'ember': {
        g.fillStyle = '#ffd23f';
        g.beginPath();
        g.moveTo(0, -R * 0.75);
        g.bezierCurveTo(R * 0.55, -R * 0.2, R * 0.6, R * 0.25, R * 0.3, R * 0.6);
        g.bezierCurveTo(R * 0.1, R * 0.75, -R * 0.1, R * 0.75, -R * 0.3, R * 0.6);
        g.bezierCurveTo(-R * 0.65, R * 0.25, -R * 0.35, -R * 0.15, -R * 0.15, -R * 0.35);
        g.bezierCurveTo(-R * 0.1, -R * 0.05, R * 0.05, -R * 0.2, 0, -R * 0.75);
        g.fill();
        g.fillStyle = '#fff6c2';
        g.beginPath();
        g.moveTo(0, -R * 0.05);
        g.bezierCurveTo(R * 0.3, R * 0.2, R * 0.25, R * 0.55, 0, R * 0.58);
        g.bezierCurveTo(-R * 0.25, R * 0.55, -R * 0.28, R * 0.25, 0, -R * 0.05);
        g.fill();
        break;
      }
      case 'frost': {
        g.strokeStyle = '#ffffff';
        g.lineWidth = R * 0.1;
        for (let i = 0; i < 6; i++) {
          g.save(); g.rotate((i * Math.PI) / 3);
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R * 0.72);
          g.moveTo(0, -R * 0.42); g.lineTo(R * 0.18, -R * 0.58);
          g.moveTo(0, -R * 0.42); g.lineTo(-R * 0.18, -R * 0.58);
          g.stroke(); g.restore();
        }
        g.fillStyle = '#bff3ff';
        g.beginPath(); g.arc(0, 0, R * 0.14, 0, Math.PI * 2); g.fill();
        break;
      }
      case 'spike': {
        g.fillStyle = '#5d6676';
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          g.beginPath(); g.arc(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62, R * 0.07, 0, Math.PI * 2); g.fill();
        }
        g.strokeStyle = '#4a5260'; g.lineWidth = R * 0.07;
        g.beginPath(); g.arc(0, 0, R * 0.42, 0, Math.PI * 2); g.stroke();
        star(g, 0, 0, 4, R * 0.32, R * 0.1);
        g.fillStyle = '#eef2f8'; g.fill();
        break;
      }
      case 'bouncer': {
        const cols = ['#ff4fa3', '#ffe14f', '#ffffff', '#4fd1ff', '#ffe14f', '#ffffff'];
        for (let i = 0; i < 6; i++) {
          g.fillStyle = cols[i];
          g.beginPath(); g.moveTo(0, 0);
          g.arc(0, 0, R, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
          g.closePath(); g.fill();
        }
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(0, 0, R * 0.16, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = R * 0.04; g.stroke();
        break;
      }
      case 'toxic': {
        g.fillStyle = '#123d0e';
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
          g.beginPath(); g.arc(Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38, R * 0.27, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = d.color;
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
          g.beginPath(); g.arc(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, R * 0.18, 0, Math.PI * 2); g.fill();
        }
        g.strokeStyle = '#123d0e'; g.lineWidth = R * 0.08;
        g.beginPath(); g.arc(0, 0, R * 0.3, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#123d0e';
        g.beginPath(); g.arc(0, 0, R * 0.1, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 7; i++) {
          g.fillStyle = 'rgba(220,255,180,0.5)';
          const a = i * 2.4, rr = R * (0.6 + (i % 3) * 0.12);
          g.beginPath(); g.arc(Math.cos(a) * rr, Math.sin(a) * rr, R * 0.05, 0, Math.PI * 2); g.fill();
        }
        break;
      }
      case 'titan': {
        g.strokeStyle = '#3c4557'; g.lineWidth = R * 0.06;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          g.lineTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5);
        }
        g.closePath(); g.stroke();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          g.beginPath(); g.moveTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke();
        }
        g.fillStyle = '#d7deea';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          g.beginPath(); g.arc(Math.cos(a) * R * 0.75, Math.sin(a) * R * 0.75, R * 0.06, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#ff4040';
        g.beginPath(); g.arc(0, 0, R * 0.16, 0, Math.PI * 2); g.fill();
        break;
      }
      case 'volt': {
        g.fillStyle = '#e8f7ff';
        g.beginPath();
        g.moveTo(R * 0.15, -R * 0.8); g.lineTo(-R * 0.4, R * 0.08); g.lineTo(-R * 0.02, R * 0.08);
        g.lineTo(-R * 0.18, R * 0.8); g.lineTo(R * 0.42, -R * 0.12); g.lineTo(R * 0.03, -R * 0.12);
        g.closePath(); g.fill();
        g.strokeStyle = '#7cd0ff'; g.lineWidth = R * 0.05; g.stroke();
        break;
      }
      case 'saw': {
        g.fillStyle = '#5a6170';
        g.beginPath(); g.arc(0, 0, R * 0.55, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ff3b3b'; g.lineWidth = R * 0.1;
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5); g.stroke();
        }
        g.fillStyle = '#ff3b3b';
        g.beginPath(); g.arc(0, 0, R * 0.16, 0, Math.PI * 2); g.fill();
        break;
      }
      case 'magnet': {
        g.fillStyle = d.color2;
        g.fillRect(0, -R, R, R * 2);
        g.lineWidth = R * 0.24; g.strokeStyle = '#ffffff';
        g.beginPath(); g.arc(0, -R * 0.05, R * 0.38, Math.PI, 0, true); g.stroke();
        g.beginPath(); g.moveTo(-R * 0.38, -R * 0.05); g.lineTo(-R * 0.38, -R * 0.4); g.moveTo(R * 0.38, -R * 0.05); g.lineTo(R * 0.38, -R * 0.4); g.stroke();
        g.fillStyle = '#c9ccd6';
        g.fillRect(-R * 0.5, -R * 0.62, R * 0.24, R * 0.18);
        g.fillRect(R * 0.26, -R * 0.62, R * 0.24, R * 0.18);
        break;
      }
      case 'mine': {
        g.lineWidth = R * 0.22;
        for (let i = 0; i < 16; i++) {
          g.strokeStyle = i % 2 ? '#ffd200' : '#1a1a1a';
          g.beginPath(); g.arc(0, 0, R * 0.8, (i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2); g.stroke();
        }
        g.fillStyle = '#22252d';
        g.beginPath(); g.arc(0, 0, R * 0.42, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ff2e2e';
        g.beginPath(); g.arc(0, 0, R * 0.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffb0b0';
        g.beginPath(); g.arc(-R * 0.06, -R * 0.06, R * 0.07, 0, Math.PI * 2); g.fill();
        break;
      }
      case 'vampire': {
        g.fillStyle = '#2b0410';
        g.beginPath(); g.moveTo(-R, -R * 0.1); g.quadraticCurveTo(0, R * 0.55, R, -R * 0.1); g.lineTo(R, R); g.lineTo(-R, R); g.fill();
        g.fillStyle = '#ffffff';
        for (const s of [-1, 1]) {
          g.beginPath(); g.moveTo(s * R * 0.32, R * 0.13); g.lineTo(s * R * 0.18, R * 0.15); g.lineTo(s * R * 0.25, R * 0.48); g.fill();
        }
        g.fillStyle = '#ff2a55';
        for (const s of [-1, 1]) {
          g.save(); g.translate(s * R * 0.32, -R * 0.3); g.rotate(s * 0.35);
          g.beginPath(); g.ellipse(0, 0, R * 0.17, R * 0.09, 0, 0, Math.PI * 2); g.fill(); g.restore();
        }
        break;
      }
      case 'blink': {
        g.strokeStyle = '#e3c8ff'; g.lineWidth = R * 0.09;
        g.beginPath();
        for (let t = 0; t < 1; t += 0.02) {
          const a = t * Math.PI * 4.5, r = R * 0.85 * t;
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.stroke();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.ellipse(0, 0, R * 0.3, R * 0.2, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#5b12c9';
        g.beginPath(); g.arc(0, 0, R * 0.14, 0, Math.PI * 2); g.fill();
        break;
      }
      case 'rocket': {
        g.save(); g.rotate(-Math.PI / 4);
        g.fillStyle = '#ffd23f';
        g.beginPath(); g.moveTo(-R * 0.12, R * 0.45); g.lineTo(0, R * 0.8); g.lineTo(R * 0.12, R * 0.45); g.fill();
        g.fillStyle = '#f4f4f4';
        g.beginPath(); g.moveTo(0, -R * 0.7); g.quadraticCurveTo(R * 0.28, -R * 0.3, R * 0.2, R * 0.45); g.lineTo(-R * 0.2, R * 0.45); g.quadraticCurveTo(-R * 0.28, -R * 0.3, 0, -R * 0.7); g.fill();
        g.fillStyle = '#e0302a';
        g.beginPath(); g.moveTo(-R * 0.2, R * 0.2); g.lineTo(-R * 0.42, R * 0.55); g.lineTo(-R * 0.18, R * 0.45); g.fill();
        g.beginPath(); g.moveTo(R * 0.2, R * 0.2); g.lineTo(R * 0.42, R * 0.55); g.lineTo(R * 0.18, R * 0.45); g.fill();
        g.fillStyle = '#3fa9ff';
        g.beginPath(); g.arc(0, -R * 0.15, R * 0.11, 0, Math.PI * 2); g.fill();
        g.restore();
        break;
      }
      case 'aegis': {
        g.fillStyle = '#fff6cf';
        g.beginPath();
        g.moveTo(0, -R * 0.7); g.lineTo(R * 0.55, -R * 0.45); g.quadraticCurveTo(R * 0.5, R * 0.35, 0, R * 0.72);
        g.quadraticCurveTo(-R * 0.5, R * 0.35, -R * 0.55, -R * 0.45); g.closePath(); g.fill();
        g.fillStyle = '#c98a00';
        g.fillRect(-R * 0.07, -R * 0.5, R * 0.14, R * 0.95);
        g.fillRect(-R * 0.35, -R * 0.15, R * 0.7, R * 0.14);
        break;
      }
      case 'nova': {
        const gg = g.createRadialGradient(0, 0, 0, 0, 0, R);
        gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.4, '#fff04a'); gg.addColorStop(1, '#ff3df2');
        g.fillStyle = gg;
        g.fillRect(-R, -R, R * 2, R * 2);
        star(g, 0, 0, 8, R * 0.85, R * 0.35);
        g.fillStyle = '#ffffff'; g.fill();
        star(g, 0, 0, 8, R * 0.5, R * 0.22, -Math.PI / 2 + Math.PI / 8);
        g.fillStyle = '#ff9df8'; g.fill();
        break;
      }
      case 'void': {
        g.fillStyle = '#05010d';
        g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 25; i++) {
          g.fillStyle = `rgba(255,255,255,${0.3 + (i % 4) * 0.2})`;
          const a = i * 2.39, r = R * Math.sqrt((i + 1) / 26);
          g.fillRect(Math.cos(a) * r, Math.sin(a) * r, R * 0.03, R * 0.03);
        }
        g.strokeStyle = '#b26bff'; g.lineWidth = R * 0.1;
        g.beginPath(); g.ellipse(0, 0, R * 0.8, R * 0.28, -0.4, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#ff9df8'; g.lineWidth = R * 0.03;
        g.beginPath(); g.ellipse(0, 0, R * 0.8, R * 0.28, -0.4, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#000';
        g.beginPath(); g.arc(0, 0, R * 0.28, 0, Math.PI * 2); g.fill();
        break;
      }
      case 'prism': {
        const cols = ['#ff4d4d', '#ffb84d', '#fff04d', '#4dff88', '#4dc3ff', '#b84dff'];
        cols.forEach((col, i) => {
          g.strokeStyle = col; g.lineWidth = R * 0.08;
          g.beginPath(); g.moveTo(R * 0.1, 0); g.lineTo(R, (i - 2.5) * R * 0.16); g.stroke();
        });
        g.strokeStyle = '#ffffff'; g.lineWidth = R * 0.08;
        g.beginPath(); g.moveTo(-R, R * 0.05); g.lineTo(-R * 0.1, 0); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.beginPath(); g.moveTo(0, -R * 0.55); g.lineTo(R * 0.48, R * 0.35); g.lineTo(-R * 0.48, R * 0.35); g.closePath(); g.fill();
        g.strokeStyle = '#2a8f87'; g.lineWidth = R * 0.05; g.stroke();
        break;
      }
      case 'hydra': {
        g.fillStyle = 'rgba(0,60,40,0.35)';
        for (let y = -4; y <= 4; y++) {
          for (let x = -4; x <= 4; x++) {
            const px = x * R * 0.26 + (y % 2 ? R * 0.13 : 0), py = y * R * 0.22;
            g.beginPath(); g.arc(px, py, R * 0.13, 0, Math.PI); g.fill();
          }
        }
        for (const s of [-1, 1]) {
          g.fillStyle = '#ffe14f';
          g.beginPath(); g.ellipse(s * R * 0.32, -R * 0.12, R * 0.17, R * 0.21, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#111';
          g.beginPath(); g.ellipse(s * R * 0.32, -R * 0.12, R * 0.04, R * 0.17, 0, 0, Math.PI * 2); g.fill();
        }
        g.strokeStyle = '#0a4a37'; g.lineWidth = R * 0.06;
        g.beginPath(); g.arc(0, R * 0.2, R * 0.35, 0.3, Math.PI - 0.3); g.stroke();
        break;
      }
    }
  }

  // Sägeblatt
  function blade(size = 64) {
    const key = 'blade' + size;
    if (cache.has(key)) return cache.get(key);
    const c = mk(size), g = c.getContext('2d'), m = size / 2, R = size * 0.46;
    g.translate(m, m);
    star(g, 0, 0, 10, R, R * 0.72);
    const gr = g.createRadialGradient(-R * 0.3, -R * 0.3, 0, 0, 0, R);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#8a93a3');
    g.fillStyle = gr; g.fill();
    g.strokeStyle = '#3a404b'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#ff3b3b';
    g.beginPath(); g.arc(0, 0, R * 0.25, 0, Math.PI * 2); g.fill();
    cache.set(key, c);
    return c;
  }

  // Kombiniertes Icon (Körper + Licht) für die Benutzeroberfläche
  function icon(type, size = 160) {
    const key = 'i' + type + size;
    if (cache.has(key)) return cache.get(key);
    const c = mk(size), g = c.getContext('2d');
    g.drawImage(ball(type, 256), 0, 0, size, size);
    g.drawImage(shade(256), 0, 0, size, size);
    if (type === 'saw') {
      const bl = blade(64);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
        const x = size / 2 + Math.cos(a) * size * 0.44, y = size / 2 + Math.sin(a) * size * 0.44;
        g.drawImage(bl, x - size * 0.1, y - size * 0.1, size * 0.2, size * 0.2);
      }
    }
    cache.set(key, c);
    return c;
  }

  function iconURL(type, size = 160) {
    const key = 'u' + type + size;
    if (cache.has(key)) return cache.get(key);
    const url = icon(type, size).toDataURL();
    cache.set(key, url);
    return url;
  }

  return { glow, softDot, shade, shadow, ball, blade, icon, iconURL, rgba, mix };
})();
