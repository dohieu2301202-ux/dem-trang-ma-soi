// Âm thanh tổng hợp bằng Web Audio API (không cần file âm thanh)
const SFX = (() => {
  let ctx = null, master = null, ambGain = null, amb = null, muted = localStorage.getItem('mute') === '1';
  const ensure = () => {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(ctx.destination);
      ambGain = ctx.createGain(); ambGain.gain.value = 0.25; ambGain.connect(master);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  };
  const now = () => ctx.currentTime;

  function tone({ type = 'sine', f = 440, f2 = null, t = 0, d = 0.3, v = 0.3, dest = master, attack = 0.01 }) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, now() + t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, now() + t + d);
    g.gain.setValueAtTime(0.0001, now() + t);
    g.gain.exponentialRampToValueAtTime(v, now() + t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now() + t + d);
    o.connect(g); g.connect(dest); o.start(now() + t); o.stop(now() + t + d + 0.05);
    return o;
  }
  function noise(d, dest) {
    const b = ctx.createBuffer(1, ctx.sampleRate * d, ctx.sampleRate), data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = b; s.connect(dest); return s;
  }

  // Tiếng sói tru
  function howl() {
    const t0 = now(), o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 1400;
    o.type = 'sawtooth'; o2.type = 'sine';
    [o, o2].forEach((x, i) => {
      const m = i ? 2 : 1;
      x.frequency.setValueAtTime(260 * m, t0);
      x.frequency.exponentialRampToValueAtTime(520 * m, t0 + 0.6);
      x.frequency.linearRampToValueAtTime(560 * m, t0 + 1.6);
      x.frequency.exponentialRampToValueAtTime(330 * m, t0 + 2.6);
    });
    lfo.frequency.value = 5.5; lg.gain.value = 9; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.4); g.gain.setValueAtTime(0.18, t0 + 1.8); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.8);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
    [o, o2, lfo].forEach((x) => { x.start(t0); x.stop(t0 + 2.9); });
  }
  // Chuông buổi sáng + chim hót
  function morning() {
    [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f, t: i * 0.13, d: 1.2, v: 0.18 }));
    for (let i = 0; i < 4; i++) tone({ type: 'sine', f: 2400 + Math.random() * 800, f2: 3400 + Math.random() * 600, t: 0.8 + i * 0.18, d: 0.09, v: 0.07 });
  }
  function death() {
    tone({ type: 'sine', f: 110, f2: 40, d: 0.9, v: 0.5 });
    const n = noise(0.4, master); const g = ctx.createGain(); n.disconnect(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    n.connect(lp); lp.connect(g); g.connect(master); g.gain.setValueAtTime(0.4, now()); g.gain.exponentialRampToValueAtTime(0.001, now() + 0.4); n.start();
    [392, 370, 311, 262].forEach((f, i) => tone({ type: 'triangle', f, t: 0.3 + i * 0.28, d: 0.5, v: 0.13 }));
  }
  function vote() { [330, 440].forEach((f, i) => tone({ type: 'square', f, t: i * 0.12, d: 0.18, v: 0.08 })); tone({ type: 'sine', f: 80, d: 0.4, v: 0.4 }); }
  function click() { tone({ type: 'triangle', f: 880, f2: 1320, d: 0.08, v: 0.12 }); }
  function tick() { tone({ type: 'square', f: 1200, d: 0.05, v: 0.05 }); }
  function join() { tone({ type: 'sine', f: 660, d: 0.12, v: 0.15 }); tone({ type: 'sine', f: 990, t: 0.1, d: 0.2, v: 0.15 }); }
  function shot() { const n = noise(0.3, master); n.start(); tone({ type: 'sawtooth', f: 1400, f2: 200, d: 0.25, v: 0.15 }); }
  function win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f, t: i * 0.14, d: i === 5 ? 1 : 0.2, v: 0.2 })); }
  function lose() { [392, 349, 311, 262].forEach((f, i) => tone({ type: 'sawtooth', f, t: i * 0.3, d: 0.4, v: 0.08 })); }
  function reveal() { for (let i = 0; i < 8; i++) tone({ type: 'sine', f: 400 + i * 120, t: i * 0.06, d: 0.25, v: 0.07 }); tone({ type: 'triangle', f: 784, t: 0.6, d: 1.2, v: 0.15 }); }
  function magic() { for (let i = 0; i < 6; i++) tone({ type: 'sine', f: 1200 + Math.random() * 1200, t: i * 0.05, d: 0.3, v: 0.05 }); }

  // Âm nền: gió + dế (đêm), chim (ngày)
  function ambient(kind) {
    if (amb && amb.kind === kind) return;
    stopAmbient();
    if (!kind) return;
    const nodes = [], timers = [];
    if (kind === 'night') {
      const n = noise(4, ambGain); n.loop = true; n.disconnect();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.7;
      const g = ctx.createGain(); g.gain.value = 0.25; n.connect(bp); bp.connect(g); g.connect(ambGain); n.start(); nodes.push(n);
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.12; lg.gain.value = 250; lfo.connect(lg); lg.connect(bp.frequency); lfo.start(); nodes.push(lfo);
      const cricket = () => { for (let i = 0; i < 3; i++) tone({ type: 'sine', f: 4300, t: i * 0.07, d: 0.04, v: 0.03, dest: ambGain }); };
      timers.push(setInterval(() => Math.random() < 0.7 && cricket(), 900));
    } else {
      const bird = () => { const b = 2200 + Math.random() * 1500; for (let i = 0; i < 2 + Math.random() * 3; i++) tone({ type: 'sine', f: b, f2: b * 1.4, t: i * 0.12, d: 0.08, v: 0.04, dest: ambGain }); };
      timers.push(setInterval(() => Math.random() < 0.5 && bird(), 1700));
    }
    amb = { kind, nodes, timers };
  }
  function stopAmbient() { if (!amb) return; amb.nodes.forEach((n) => { try { n.stop(); } catch (e) {} }); amb.timers.forEach(clearInterval); amb = null; }

  // Sói cào: tiếng gầm trầm + tiếng xé gió
  function claw() {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(90, now()); o.frequency.linearRampToValueAtTime(60, now() + 0.6);
    lp.type = 'lowpass'; lp.frequency.value = 500;
    g.gain.setValueAtTime(0.0001, now()); g.gain.exponentialRampToValueAtTime(0.35, now() + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, now() + 0.7);
    o.connect(lp); lp.connect(g); g.connect(master); o.start(); o.stop(now() + 0.75);
    for (let i = 0; i < 3; i++) {
      const n = noise(0.18, master); n.disconnect();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2;
      bp.frequency.setValueAtTime(5000, now() + 0.25 + i * 0.09); bp.frequency.exponentialRampToValueAtTime(900, now() + 0.42 + i * 0.09);
      const ng = ctx.createGain(); ng.gain.value = 0.5;
      n.connect(bp); bp.connect(ng); ng.connect(master); n.start(now() + 0.25 + i * 0.09);
    }
  }
  function bubble() { for (let i = 0; i < 9; i++) tone({ type: 'sine', f: 300 + Math.random() * 500, f2: 900 + Math.random() * 600, t: i * 0.11, d: 0.09, v: 0.12 }); }
  function gavel() { [0, 0.35].forEach((t) => { tone({ type: 'sine', f: 140, f2: 60, t, d: 0.3, v: 0.5 }); tone({ type: 'square', f: 900, f2: 300, t, d: 0.05, v: 0.08 }); }); }
  function shield() { tone({ type: 'sine', f: 330, f2: 660, d: 0.8, v: 0.15 }); tone({ type: 'triangle', f: 495, f2: 990, t: 0.05, d: 0.8, v: 0.1 }); }
  function heal() { [784, 988, 1175, 1568].forEach((f, i) => tone({ type: 'sine', f, t: i * 0.08, d: 0.5, v: 0.1 })); }

  const map = { night: howl, day: morning, death, vote, click, tick, join, shot, win, lose, reveal, magic, claw, bubble, gavel, shield, heal };
  return {
    play(name) { try { ensure(); map[name] && map[name](); } catch (e) {} },
    ambient(k) { try { ensure(); ambient(k); } catch (e) {} },
    unlock() { try { ensure(); } catch (e) {} },
    toggle() { muted = !muted; localStorage.setItem('mute', muted ? '1' : '0'); if (master) master.gain.value = muted ? 0 : 0.6; return muted; },
    get muted() { return muted; },
  };
})();
