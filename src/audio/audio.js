/* Procedural audio: synthwave/latin radio stations, engine, sirens and SFX. */

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export const STATIONS = [
  {
    name: 'WAVE 103.7', genre: 'SYNTHWAVE',
    tracks: ['Neon Coast — Night Drive', 'Sunset Arcade — Palm Static', 'Miami Heat — Chrome Hearts'],
    bpm: 102,
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    roots: [45, 41, 48, 43],
    arp: [0, 1, 2, 1, 0, 2, 1, 2, 0, 1, 2, 3, 2, 1, 0, 2],
    style: 'synth'
  },
  {
    name: 'RADIO LEONIDA 96.5', genre: 'URBANO',
    tracks: ['Calle Ocho — Fuego Lento', 'Malecón — Luna Roja', 'Palma Real — Dulce Veneno'],
    bpm: 96,
    chords: [[62, 65, 69], [58, 62, 65], [60, 64, 67], [57, 61, 64]],
    roots: [50, 46, 48, 45],
    arp: [0, 2, 1, 2, 0, 3, 2, 1, 0, 2, 1, 3, 2, 1, 0, 2],
    style: 'urbano'
  },
  {
    name: 'NIGHTRIDE 88.1', genre: 'DARK SYNTH',
    tracks: ['Afterhours — Leonida Skyline', 'Chrome — Vice City Lights', 'Palm Static — No Sleep'],
    bpm: 116,
    chords: [[64, 67, 71], [60, 64, 67], [62, 66, 69], [59, 63, 66]],
    roots: [40, 36, 38, 35],
    arp: [0, 2, 1, 3, 2, 1, 0, 2, 3, 1, 2, 0, 1, 3, 2, 1],
    style: 'dark'
  }
];

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.stationIndex = 0;
    this.trackIndex = 0;
    this.muted = false;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.ready = false;
    this.engineOn = false;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.82;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    this.master.connect(comp); comp.connect(ctx.destination);

    this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0.4; this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 0.85; this.sfxBus.connect(this.master);
    this.engineBus = ctx.createGain(); this.engineBus.gain.value = 0.9; this.engineBus.connect(this.master);

    // reverb-ish delay for music
    this.delay = ctx.createDelay(0.6);
    this.delay.delayTime.value = 0.27;
    const fb = ctx.createGain(); fb.gain.value = 0.28;
    const wet = ctx.createGain(); wet.gain.value = 0.28;
    this.delay.connect(fb); fb.connect(this.delay);
    this.delay.connect(wet); wet.connect(this.musicBus);
    this.delaySend = ctx.createGain(); this.delaySend.gain.value = 0.5; this.delaySend.connect(this.delay);

    // noise buffer
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.buildEngine();
    this.buildLoops();

    this.ready = true;
    this.startRadio();
  }

  noiseSource() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    return src;
  }

  buildEngine() {
    const ctx = this.ctx;
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 320; this.engFilter.Q.value = 2.2;
    this.engFilter.connect(this.engGain); this.engGain.connect(this.engineBus);

    this.engOsc1 = ctx.createOscillator(); this.engOsc1.type = 'sawtooth';
    this.engOsc2 = ctx.createOscillator(); this.engOsc2.type = 'square';
    this.engOsc3 = ctx.createOscillator(); this.engOsc3.type = 'sawtooth';
    const g1 = ctx.createGain(); g1.gain.value = 0.35;
    const g2 = ctx.createGain(); g2.gain.value = 0.22;
    const g3 = ctx.createGain(); g3.gain.value = 0.2;
    this.engOsc1.connect(g1); this.engOsc2.connect(g2); this.engOsc3.connect(g3);
    g1.connect(this.engFilter); g2.connect(this.engFilter); g3.connect(this.engFilter);
    this.engOsc1.frequency.value = 50; this.engOsc2.frequency.value = 25; this.engOsc3.frequency.value = 101;
    this.engOsc1.start(); this.engOsc2.start(); this.engOsc3.start();
    // exhaust rumble
    const rumble = this.noiseSource();
    const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 140;
    const rg = ctx.createGain(); rg.gain.value = 0.16;
    rumble.connect(rf); rf.connect(rg); rg.connect(this.engGain);
    rumble.start();
    this.engRumble = rg;
  }

  buildLoops() {
    const ctx = this.ctx;
    // tire screech
    this.screechGain = ctx.createGain(); this.screechGain.gain.value = 0;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 4;
    const s = this.noiseSource(); s.connect(bp); bp.connect(this.screechGain); this.screechGain.connect(this.engineBus); s.start();
    this.screechFilter = bp;

    // wind
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.5;
    const w = this.noiseSource(); w.connect(lp); lp.connect(this.windGain); this.windGain.connect(this.engineBus); w.start();
    this.windFilter = lp;

    // siren
    this.sirenGain = ctx.createGain(); this.sirenGain.gain.value = 0;
    const siren = ctx.createOscillator(); siren.type = 'sawtooth'; siren.frequency.value = 840;
    const siren2 = ctx.createOscillator(); siren2.type = 'square'; siren2.frequency.value = 660;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 1.4;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 280;
    lfo.connect(lfoGain); lfoGain.connect(siren.frequency);
    const sg2 = ctx.createGain(); sg2.gain.value = 0.18;
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1000; sf.Q.value = 1.2;
    siren.connect(sf); siren2.connect(sg2); sg2.connect(sf);
    sf.connect(this.sirenGain); this.sirenGain.connect(this.master);
    siren.start(); siren2.start(); lfo.start();
  }

  /* ---------------- engine update ---------------- */
  updateEngine(dt, { driving, speed, throttle, boosting, inCar, slip, onFootSpeed }) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    if (driving) {
      const sp = Math.min(speed, 62);
      const gear = Math.min(5, Math.floor(sp / 11));
      const gearSp = sp - gear * 11;
      const pitch = 42 + gearSp * 6.8 + (gear === 0 ? 0 : 8) + throttle * 10 + (boosting ? 14 : 0);
      const wobble = 1 + (sp / 62) * 0.35;
      this.engOsc1.frequency.setTargetAtTime(pitch * wobble, t, 0.05);
      this.engOsc2.frequency.setTargetAtTime(pitch * 0.5, t, 0.05);
      this.engOsc3.frequency.setTargetAtTime(pitch * 1.5 * wobble + 4, t, 0.06);
      this.engFilter.frequency.setTargetAtTime(240 + speed * 34 + throttle * 480 + (boosting ? 600 : 0), t, 0.06);
      this.engGain.gain.setTargetAtTime(0.16 + throttle * 0.15 + speed * 0.003, t, 0.08);
      this.windGain.gain.setTargetAtTime(Math.min(0.16, speed * speed * 0.00007), t, 0.12);
      const skidAmt = Math.max(0, Math.min(1, slip));
      this.screechGain.gain.setTargetAtTime(skidAmt * 0.12, t, 0.05);
      this.screechFilter.frequency.setTargetAtTime(1500 + skidAmt * 900 + speed * 8, t, 0.08);
    } else {
      this.engGain.gain.setTargetAtTime(0, t, 0.12);
      this.screechGain.gain.setTargetAtTime(0, t, 0.08);
      this.windGain.gain.setTargetAtTime(inCar ? 0 : Math.min(0.045, (onFootSpeed || 0) * 0.008), t, 0.2);
    }
  }

  setSiren(amount) {
    if (!this.ready) return;
    this.sirenGain.gain.setTargetAtTime(amount * 0.055, this.ctx.currentTime, 0.25);
  }

  /* ---------------- radio ---------------- */
  startRadio() {
    if (!this.ready) return;
    this.stopRadio();
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.scheduler(), 25);
  }

  stopRadio() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  get station() { return STATIONS[this.stationIndex]; }
  get stationName() { return this.station.name; }
  get trackName() { return this.station.tracks[this.trackIndex % this.station.tracks.length]; }

  nextStation() {
    this.stationIndex = (this.stationIndex + 1) % STATIONS.length;
    this.trackIndex = (Math.random() * STATIONS[this.stationIndex].tracks.length) | 0;
    if (this.ready) this.startRadio();
    return this.station;
  }

  scheduler() {
    if (!this.ctx || !this.ready) return;
    const st = this.station;
    const stepDur = 60 / st.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.14) {
      this.scheduleStep(this.step, this.nextTime, st);
      this.step++;
      this.nextTime += stepDur;
    }
  }

  scheduleStep(step, time, st) {
    const s = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const chord = st.chords[bar];
    const root = st.roots[bar];
    const style = st.style;

    // pad / chord per bar
    if (s === 0) {
      for (const n of chord) {
        this.padVoice(mtof(n + 12), time, (60 / st.bpm) * 3.7, style === 'urbano' ? 0.034 : style === 'dark' ? 0.038 : 0.045, style);
      }
      if (style === 'urbano') {
        for (const n of chord) this.pluck(mtof(n + 12), time, 0.18, 0.055, 'triangle');
      }
    }

    // bass
    if (style === 'synth') {
      if (s % 2 === 0) {
        const oct = (s === 6 || s === 14) ? 12 : (s === 10 ? 7 : 0);
        this.bass(mtof(root + oct), time, 0.2, 0.32, 'sawtooth');
      }
      if (s % 4 === 0) this.kick(time, 0.62);
      if (s === 4 || s === 12) this.snare(time, 0.32);
      if (s % 4 === 2) this.hat(time, 0.12, true);
      if (s % 2 === 1) this.arpNote(mtof(chord[st.arp[s] % 3] + 12 + (st.arp[s] >= 3 ? 12 : 0)), time, 0.13, 0.075);
    } else if (style === 'urbano') {
      const kickSteps = [0, 3, 8, 11];
      if (kickSteps.includes(s)) this.kick(time, 0.55);
      if (s === 3 || s === 6 || s === 11 || s === 14) this.snare(time, 0.2, 1500);
      if (s % 2 === 0) this.hat(time, 0.06, false);
      if (s % 4 === 2 || s % 4 === 3) this.bass(mtof(root + (s === 3 || s === 11 ? 0 : 0)), time, 0.16, 0.26, 'triangle');
      const arpIdx = st.arp[s];
      if (s % 2 === 0 || s === 5 || s === 9) {
        this.pluck(mtof(chord[arpIdx % 3] + 12 + (s % 8 === 0 ? 12 : 0)), time, 0.16, 0.08, 'sine');
      }
    } else {
      if (s % 2 === 0) this.bass(mtof(root + (s % 8 === 6 ? 12 : 0)), time, 0.1, 0.26, 'sawtooth');
      if (s % 4 === 0) this.kick(time, 0.66);
      if (s === 4 || s === 12) this.snare(time, 0.3, 2200);
      if (s % 2 === 1) this.hat(time, 0.09, true);
      this.arpNote(mtof(chord[st.arp[s] % 3] + 12 + (st.arp[s] >= 3 ? 12 : 0)), time, 0.09, 0.055);
    }
  }

  padVoice(freq, time, dur, vol, style) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(style === 'urbano' ? 1400 : 1100, time);
    f.frequency.linearRampToValueAtTime(style === 'dark' ? 1500 : 1800, time + dur * 0.5);
    f.Q.value = 0.7;
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.25);
    g.gain.setValueAtTime(vol, time + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, time + dur);
    for (const det of [-6, 7]) {
      const o = ctx.createOscillator();
      o.type = style === 'urbano' ? 'triangle' : 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = det;
      o.connect(f);
      o.start(time); o.stop(time + dur + 0.05);
    }
    f.connect(g); g.connect(this.musicBus);
  }

  bass(freq, time, dur, vol, type) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 0.5;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(1200, time);
    f.frequency.exponentialRampToValueAtTime(260, time + dur);
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(this.musicBus);
    o.start(time); o.stop(time + dur + 0.02);
    o2.start(time); o2.stop(time + dur + 0.02);
  }

  pluck(freq, time, dur, vol, type) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    o.connect(g); g.connect(this.musicBus);
    o.start(time); o.stop(time + dur + 0.02);
  }

  arpNote(freq, time, dur, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = freq;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; f.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0006, time + dur);
    o.connect(f); f.connect(g); g.connect(this.musicBus);
    g.connect(this.delaySend);
    o.start(time); o.stop(time + dur + 0.02);
  }

  kick(time, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(150, time);
    o.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
    o.connect(g); g.connect(this.musicBus);
    o.start(time); o.stop(time + 0.26);
  }

  snare(time, vol, freq = 1800) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    src.connect(f); f.connect(g); g.connect(this.musicBus);
    src.start(time, Math.random()); src.stop(time + 0.16);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(200, time);
    o.frequency.exponentialRampToValueAtTime(140, time + 0.08);
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(vol * 0.5, time); g2.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    o.connect(g2); g2.connect(this.musicBus); o.start(time); o.stop(time + 0.12);
  }

  hat(time, vol, open = false) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + (open ? 0.11 : 0.045));
    src.connect(f); f.connect(g); g.connect(this.musicBus);
    src.start(time, Math.random()); src.stop(time + 0.14);
  }

  /* ---------------- sfx ---------------- */
  gunshot() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(3400, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t, Math.random()); src.stop(t + 0.2);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.5, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    o.connect(g2); g2.connect(this.sfxBus); o.start(t); o.stop(t + 0.15);
  }

  impact(strength = 0.5) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380 + strength * 500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.6, 0.2 + strength * 0.4), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18 + strength * 0.1);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t, Math.random()); src.stop(t + 0.35);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.35 * strength + 0.12, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g2); g2.connect(this.sfxBus); o.start(t); o.stop(t + 0.22);
  }

  thunder() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t, Math.random()); src.stop(t + 2);
  }

  cash() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [1318, 1760, 2093].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + i * 0.07);
      g.gain.linearRampToValueAtTime(0.16, t + i * 0.07 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.2);
      o.connect(g); g.connect(this.sfxBus); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.22);
    });
  }

  ui() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(660, t);
    o.frequency.exponentialRampToValueAtTime(990, t + 0.07);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + 0.14);
  }

  horn() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (const f of [392, 494]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1, t + 0.01);
      g.gain.setValueAtTime(0.1, t + 0.25); g.gain.linearRampToValueAtTime(0, t + 0.32);
      o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + 0.34);
    }
  }

  splash() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(300, t + 0.3);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(f); f.connect(g); g.connect(this.sfxBus); src.start(t, Math.random()); src.stop(t + 0.4);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.82, this.ctx.currentTime, 0.05);
    return this.muted;
  }
}
