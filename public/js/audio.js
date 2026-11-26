// BALLZ – Soundeffekte & Musik (WebAudio-Synth)
const Sfx = (() => {
  let ac = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
  let muted = localStorage.getItem('ballz_mute') === '1';
  let musicOn = localStorage.getItem('ballz_music') !== '0';
  const lastPlay = {};

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.8;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    master.connect(comp).connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = musicOn ? 0.22 : 0; musicBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 1, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    startMusic();
  }

  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  function tone(type, f1, f2, dur, vol, bus = sfxBus, when = 0) {
    const t = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    env(g, t, 0.005, vol, dur);
    o.connect(g).connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(dur, vol, fType, f1, f2, q = 1, bus = sfxBus) {
    const t = ac.currentTime;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf;
    f.type = fType; f.Q.value = q;
    f.frequency.setValueAtTime(f1, t);
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    env(g, t, 0.004, vol, dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  function play(name, k = 1) {
    if (!ac || muted) return;
    const now = performance.now();
    const gap = { hit: 40, saw: 70, bump: 60, wall: 60, pop: 50 }[name] || 25;
    if (lastPlay[name] && now - lastPlay[name] < gap) return;
    lastPlay[name] = now;
    k = Math.max(0.2, Math.min(1.5, k));
    switch (name) {
      case 'hit':
        tone('sine', 180 + Math.random() * 40, 50, 0.18, 0.5 * k);
        noise(0.08, 0.35 * k, 'bandpass', 2500, 800, 1.2);
        break;
      case 'explode':
        tone('sine', 120, 30, 0.6, 0.8);
        noise(0.9, 0.7, 'lowpass', 3000, 120, 0.7);
        break;
      case 'boom':
        tone('sine', 100, 35, 0.4, 0.6 * k);
        noise(0.5, 0.5 * k, 'lowpass', 2500, 150, 0.7);
        break;
      case 'nova':
        tone('sawtooth', 80, 1200, 0.25, 0.25);
        tone('sine', 90, 25, 0.9, 0.8);
        noise(1, 0.6, 'lowpass', 6000, 200, 0.8);
        break;
      case 'zap':
        tone('sawtooth', 900, 120, 0.15, 0.2);
        noise(0.15, 0.3, 'highpass', 4000, 1500, 2);
        break;
      case 'laser':
        tone('square', 1400, 200, 0.22, 0.13);
        tone('sawtooth', 700, 100, 0.25, 0.12);
        break;
      case 'blink':
        tone('sine', 300, 1600, 0.15, 0.25);
        break;
      case 'block':
        tone('triangle', 900, 1300, 0.2, 0.3);
        tone('sine', 1800, 1800, 0.25, 0.12);
        break;
      case 'bump':
        tone('square', 520, 760, 0.08, 0.12 * k);
        break;
      case 'wall':
        noise(0.05, 0.2 * k, 'bandpass', 1200, 600, 2);
        break;
      case 'dash':
        noise(0.22, 0.35, 'bandpass', 600, 3000, 1.5);
        break;
      case 'saw':
        noise(0.06, 0.2 * k, 'highpass', 5000, 3000, 4);
        break;
      case 'vortex':
        tone('sine', 400, 60, 0.8, 0.35);
        break;
      case 'launch':
        noise(0.3, 0.25 * k, 'bandpass', 800, 2500, 1);
        break;
      case 'pop':
        tone('sine', 600, 900, 0.08, 0.25 * k);
        break;
      case 'click':
        tone('triangle', 700, 1000, 0.06, 0.3);
        break;
      case 'select':
        tone('triangle', 500, 500, 0.08, 0.3);
        tone('triangle', 750, 750, 0.1, 0.3, sfxBus, 0.07);
        break;
      case 'coin':
        tone('square', 988, 988, 0.08, 0.15);
        tone('square', 1319, 1319, 0.25, 0.15, sfxBus, 0.08);
        break;
      case 'tick':
        tone('sine', 1000, 1000, 0.05, 0.2);
        break;
      case 'go':
        [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.18, 0.15, sfxBus, i * 0.07));
        break;
      case 'win':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.3, 0.3, sfxBus, i * 0.11));
        break;
      case 'shake':
        tone('square', 200 + Math.random() * 100, 150, 0.05, 0.08);
        break;
      case 'reveal':
        tone('sine', 300, 1200, 0.4, 0.3);
        noise(0.6, 0.3, 'highpass', 2000, 8000, 1);
        break;
      case 'legendary':
        [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone('triangle', f, f, 0.5, 0.25, sfxBus, i * 0.08));
        break;
    }
  }

  // ---------- Musik ----------
  let musicTimer = null, step = 0, nextT = 0;
  const BPM = 124, S16 = 60 / BPM / 4;
  const chords = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]];
  const mf = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function startMusic() {
    if (musicTimer) return;
    nextT = ac.currentTime + 0.1;
    musicTimer = setInterval(scheduler, 50);
  }

  function scheduler() {
    while (nextT < ac.currentTime + 0.2) {
      playStep(step, nextT);
      nextT += S16;
      step = (step + 1) % 128;
    }
  }

  function note(type, f, t, dur, vol, cutoff) {
    const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
    o.type = type; o.frequency.value = f;
    fl.type = 'lowpass'; fl.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl).connect(g).connect(musicBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function playStep(s, t) {
    if (!musicOn || muted) return;
    const bar = Math.floor(s / 16) % 4, i = s % 16;
    const ch = chords[bar];
    // Kick
    if (i % 4 === 0) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g).connect(musicBus); o.start(t); o.stop(t + 0.22);
    }
    // Hi-Hat
    if (i % 2 === 1) {
      const sN = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      sN.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000;
      g.gain.setValueAtTime(i % 4 === 3 ? 0.25 : 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      sN.connect(f).connect(g).connect(musicBus); sN.start(t, Math.random()); sN.stop(t + 0.06);
    }
    // Snare
    if (i === 4 || i === 12) {
      const sN = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      sN.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 1800;
      g.gain.setValueAtTime(0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      sN.connect(f).connect(g).connect(musicBus); sN.start(t, Math.random()); sN.stop(t + 0.16);
    }
    // Bass
    if ([0, 3, 6, 8, 11, 14].includes(i)) note('sawtooth', mf(ch[0] - 12), t, S16 * 1.8, 0.35, 500);
    // Arpeggio
    if (s >= 32) {
      const n = ch[[0, 1, 2, 3, 2, 1, 3, 2][i % 8]] + 12;
      note('square', mf(n), t, S16 * 0.9, 0.09, 2600);
    }
  }

  function setMuted(m) {
    muted = m;
    localStorage.setItem('ballz_mute', m ? '1' : '0');
    if (master) master.gain.value = m ? 0 : 0.8;
  }
  function setMusic(on) {
    musicOn = on;
    localStorage.setItem('ballz_music', on ? '1' : '0');
    if (musicBus) musicBus.gain.value = on ? 0.22 : 0;
  }

  return { init, play, setMuted, setMusic, get muted() { return muted; }, get music() { return musicOn; } };
})();
