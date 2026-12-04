// Nhạc nền tự sáng tác bằng Web Audio (không dùng file nhạc, không bản quyền)
// Mỗi giai đoạn một bản: phòng chờ (thư thái), đêm (huyền bí), ngày (làng quê vui tươi), bỏ phiếu (căng thẳng)
const Music = (() => {
  let ctx = null, out = null, noiseBuf = null;
  let on = localStorage.getItem('music') !== '0';
  let vol = Number(localStorage.getItem('musicVol') || 0.5);
  let current = null;   // { mood, gain, step, bar, next, timer }
  let wanted = null;
  let meter = null; // đo mức âm (để kiểm tra)

  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain(); out.gain.value = on ? vol * 0.6 : 0;
      // chút vang cho không gian rộng
      const delay = ctx.createDelay(); delay.delayTime.value = 0.32;
      const fb = ctx.createGain(); fb.gain.value = 0.28;
      const wet = ctx.createGain(); wet.gain.value = 0.25;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2500;
      out.connect(ctx.destination);
      meter = ctx.createAnalyser(); meter.fftSize = 2048; out.connect(meter);
      out.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(wet); wet.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  // ---------- Nhạc cụ ----------
  function env(g, t, a, peak, dur, rel) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function pad(dest, notes, t, dur, { cutoff = 900, vol = 0.05, type = 'sawtooth' } = {}) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.Q.value = 0.5;
    const g = ctx.createGain(); env(g, t, dur * 0.3, vol, dur, dur * 0.35);
    lp.connect(g); g.connect(dest);
    notes.forEach((n) => [-7, 7].forEach((det) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = midi(n); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.1);
    }));
  }
  function pluck(dest, n, t, dur = 0.5, vol = 0.12, type = 'triangle') {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = midi(n);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(3500, t); lp.frequency.exponentialRampToValueAtTime(600, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function bell(dest, n, t, dur = 2.2, vol = 0.07) {
    [[1, 1], [2.76, 0.4], [5.4, 0.15]].forEach(([r, v]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = midi(n) * r;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / r);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur);
    });
  }
  function bass(dest, n, t, dur, vol = 0.16, type = 'triangle') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = midi(n);
    env(g, t, 0.02, vol, dur, Math.min(0.2, dur * 0.5));
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function kick(dest, t, vol = 0.35) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.32);
  }
  function tom(dest, t, f = 90, vol = 0.3) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.35);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.42);
  }
  function shaker(dest, t, vol = 0.04, dur = 0.05) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(hp); hp.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  // ---------- Các bản nhạc (16 bước / ô nhịp) ----------
  // Hợp âm: [nốt gốc, ...nốt]; giai điệu chọn từ thang âm
  const R = (a) => a[Math.floor(Math.random() * a.length)];
  const MOODS = {
    // Phòng chờ: Rê trưởng, thư thái, đàn gảy rải hợp âm
    lobby: {
      bpm: 84,
      chords: [[50, 62, 66, 69], [47, 59, 62, 66], [43, 55, 59, 62], [45, 57, 61, 64]],
      scale: [74, 76, 78, 81, 83, 86],
      play(d, s, ch, t, sp) {
        if (s === 0) { pad(d, ch.slice(1), t, sp * 16, { cutoff: 1100, vol: 0.035 }); bass(d, ch[0], t, sp * 7); }
        if (s === 8) bass(d, ch[0] + 7, t, sp * 7, 0.12);
        if (s % 2 === 0) pluck(d, ch[1 + ((s / 2) % 3)] + (s >= 8 ? 12 : 0), t, 0.7, 0.07);
        if (s % 4 === 2) shaker(d, t, 0.025);
        if ((s === 4 || s === 12) && Math.random() < 0.55) bell(d, R(this.scale), t, 2.5, 0.045);
      },
    },
    // Đêm: La thứ, chậm, tiếng chuông hộp nhạc và nền u tối
    night: {
      bpm: 62,
      chords: [[45, 57, 60, 64], [41, 53, 57, 60], [38, 50, 53, 57], [40, 52, 56, 59]],
      scale: [69, 71, 72, 74, 76, 77, 80, 81],
      play(d, s, ch, t, sp) {
        if (s === 0) { pad(d, ch.slice(1), t, sp * 16, { cutoff: 600, vol: 0.05 }); bass(d, ch[0] - 12, t, sp * 15, 0.13, 'sine'); }
        if (s % 4 === 0 && Math.random() < 0.8) bell(d, ch[1 + (s / 4) % 3] + 12, t, 3, 0.05);
        if ((s === 6 || s === 14) && Math.random() < 0.5) bell(d, R(this.scale) + 12, t, 2.5, 0.035);
        if (s === 0 && Math.random() < 0.3) tom(d, t, 70, 0.15);
      },
    },
    // Ngày: Son trưởng, làng quê vui tươi, có trống nhẹ và giai điệu ngũ cung
    day: {
      bpm: 104,
      chords: [[43, 55, 59, 62], [48, 60, 64, 67], [50, 62, 66, 69], [43, 55, 59, 62], [40, 52, 55, 59], [48, 60, 64, 67], [50, 62, 66, 69], [43, 55, 59, 62]],
      scale: [67, 69, 71, 74, 76, 79, 81],
      melody: null,
      play(d, s, ch, t, sp, bar) {
        if (s === 0) { pad(d, ch.slice(1), t, sp * 16, { cutoff: 1400, vol: 0.025, type: 'triangle' }); this.melody = this.makeMelody(); }
        if (s === 0 || s === 8) bass(d, ch[0], t, sp * 3, 0.16);
        if (s === 6 || s === 14) bass(d, ch[0] + 7, t, sp * 2, 0.11);
        if (s === 0 || s === 8) kick(d, t, 0.22);
        if (s % 2 === 1) shaker(d, t, 0.03);
        if (s === 4 || s === 12) shaker(d, t, 0.06, 0.12);
        if (s % 2 === 0) pluck(d, ch[1 + ((s / 2) % 3)] + 12, t, 0.35, 0.05);
        const n = this.melody[s]; if (n) pluck(d, n, t, 0.6, 0.09, 'square');
      },
      makeMelody() {
        const m = new Array(16).fill(0); let idx = Math.floor(Math.random() * this.scale.length);
        for (let i = 0; i < 16; i += Math.random() < 0.6 ? 2 : 4) {
          if (Math.random() < 0.75) { idx = Math.max(0, Math.min(this.scale.length - 1, idx + R([-2, -1, 1, 1, 2]))); m[i] = this.scale[idx]; }
        }
        return m;
      },
    },
    // Bỏ phiếu: Đô thứ, dồn dập, trống như nhịp tim
    vote: {
      bpm: 120,
      chords: [[36, 60, 63, 67], [32, 56, 60, 63], [34, 58, 62, 65], [31, 55, 59, 62]],
      scale: [72, 74, 75, 77, 79],
      play(d, s, ch, t, sp) {
        if (s === 0) pad(d, ch.slice(1), t, sp * 16, { cutoff: 1600, vol: 0.03 });
        if (s % 2 === 0) bass(d, ch[0] + (s % 4 === 2 ? 12 : 0), t, sp * 1.6, 0.15, 'sawtooth');
        if (s === 0 || s === 3 || s === 8 || s === 11) tom(d, t, s % 8 === 0 ? 85 : 70, 0.3);
        if (s % 4 === 2) shaker(d, t, 0.05, 0.08);
        if (s === 12 || s === 14) pluck(d, R(this.scale), t, 0.25, 0.06, 'sawtooth');
      },
    },
  };

  // ---------- Bộ lập lịch ----------
  function start(mood) {
    const m = MOODS[mood]; if (!m) return;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 2);
    g.connect(out);
    const track = { mood, gain: g, step: 0, bar: 0, next: ctx.currentTime + 0.1 };
    const sp = 60 / m.bpm / 4; // độ dài 1 bước (nốt móc kép)
    track.timer = setInterval(() => {
      while (track.next < ctx.currentTime + 0.25) {
        const ch = m.chords[track.bar % m.chords.length];
        try { m.play(g, track.step, ch, track.next, sp, track.bar); } catch (e) { console.warn(e); }
        track.next += sp;
        track.step = (track.step + 1) % 16;
        if (track.step === 0) track.bar++;
      }
    }, 60);
    return track;
  }
  function stop(track) {
    if (!track) return;
    clearInterval(track.timer);
    const g = track.gain;
    g.gain.cancelScheduledValues(ctx.currentTime);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.5);
    setTimeout(() => g.disconnect(), 4000);
  }

  return {
    // Chọn bản nhạc theo giai đoạn (đổi mượt)
    mood(name) {
      wanted = name;
      if (!on || !ctx) return;
      if (current && current.mood === name) return;
      stop(current); current = name ? start(name) : null;
    },
    unlock() { try { ensure(); if (on && wanted && (!current || current.mood !== wanted)) { stop(current); current = start(wanted); } } catch (e) {} },
    toggle() {
      on = !on; localStorage.setItem('music', on ? '1' : '0');
      ensure();
      out.gain.setTargetAtTime(on ? vol * 0.6 : 0, ctx.currentTime, 0.2);
      if (on && wanted && !current) current = start(wanted);
      if (!on) { stop(current); current = null; }
      return on;
    },
    setVolume(v) { vol = v; localStorage.setItem('musicVol', v); if (out && on) out.gain.setTargetAtTime(vol * 0.6, ctx.currentTime, 0.1); },
    // Mức âm hiện tại: { rms, peak } (0..1)
    level() { if (!meter) return null; const b = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(b); let s = 0, p = 0; for (const v of b) { s += v * v; p = Math.max(p, Math.abs(v)); } return { rms: Math.sqrt(s / b.length), peak: p }; },
    get on() { return on; }, get volume() { return vol; }, get playing() { return current && current.mood; },
  };
})();
