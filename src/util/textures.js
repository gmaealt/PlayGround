import * as THREE from 'three';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(c, { srgb = true, repeat = [1, 1] } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function rnd(a, b) { return a + Math.random() * (b - a); }

function grain(ctx, w, h, amount, alpha = 0.06) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

/* ---------------- asphalt ---------------- */
export function asphaltTexture() {
  if (cache.has('asphalt')) return cache.get('asphalt');
  const s = 512, c = canvas(s, s), ctx = c.getContext('2d');
  ctx.fillStyle = '#232427'; ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 14000; i++) {
    const v = 20 + Math.random() * 50;
    ctx.fillStyle = `rgba(${v},${v},${v + 3},${Math.random() * 0.5})`;
    const r = Math.random() * 1.8;
    ctx.fillRect(Math.random() * s, Math.random() * s, r, r);
  }
  // tar seams
  ctx.strokeStyle = 'rgba(10,10,12,0.55)'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    let x = Math.random() * s, y = 0;
    ctx.moveTo(x, y);
    while (y < s) { y += 20; x += rnd(-7, 7); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // faint repair patches
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = `rgba(${rnd(25, 45)},${rnd(25, 45)},${rnd(27, 48)},0.35)`;
    ctx.fillRect(rnd(0, s), rnd(0, s), rnd(40, 140), rnd(30, 100));
  }
  grain(ctx, s, s, 20, 0.1);
  const t = tex(c, { repeat: [1, 1] });
  cache.set('asphalt', t);
  return t;
}

/* ---------------- pavement ---------------- */
export function pavementTexture() {
  if (cache.has('pavement')) return cache.get('pavement');
  const s = 512, c = canvas(s, s), ctx = c.getContext('2d');
  ctx.fillStyle = '#8b8477'; ctx.fillRect(0, 0, s, s);
  const n = 4, cell = s / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = rnd(-14, 14);
      ctx.fillStyle = `rgb(${139 + v},${132 + v},${119 + v})`;
      ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
    }
  }
  ctx.strokeStyle = 'rgba(50,45,40,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(s, i * cell); ctx.stroke();
  }
  grain(ctx, s, s, 26, 0.1);
  const t = tex(c);
  cache.set('pavement', t);
  return t;
}

/* ---------------- sand ---------------- */
export function sandTexture() {
  if (cache.has('sand')) return cache.get('sand');
  const s = 512, c = canvas(s, s), ctx = c.getContext('2d');
  ctx.fillStyle = '#d9c49b'; ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) {
    const v = rnd(-30, 22);
    ctx.fillStyle = `rgba(${217 + v},${196 + v},${155 + v},0.5)`;
    ctx.fillRect(Math.random() * s, Math.random() * s, 1.6, 1.6);
  }
  for (let i = 0; i < 30; i++) {
    ctx.strokeStyle = `rgba(170,150,115,${rnd(0.05, 0.16)})`;
    ctx.lineWidth = rnd(1, 4);
    ctx.beginPath();
    let y = Math.random() * s;
    ctx.moveTo(0, y);
    for (let x = 0; x < s; x += 24) ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 5);
    ctx.stroke();
  }
  const t = tex(c, { repeat: [1, 1] });
  cache.set('sand', t);
  return t;
}

/* ---------------- facades ---------------- */
const FACADES = {
  deco: { base: '#e9d3c6', trim: '#f7ece6', win: '#25323e', accent: '#d8a0a8' },
  glass: { base: '#2d4b57', trim: '#1b2f3a', win: '#7fa7b4', accent: '#3c6472' },
  concrete: { base: '#b7b2a8', trim: '#98938a', win: '#222a30', accent: '#c8c2b6' },
  brick: { base: '#8d5a48', trim: '#6f4436', win: '#1d232a', accent: '#a06a55' },
  pink: { base: '#e9b8bd', trim: '#f6d7d8', win: '#2b2b3a', accent: '#d98f9c' },
  mint: { base: '#b9d8cc', trim: '#e2f1ea', win: '#26343a', accent: '#8fc3b2' },
  coral: { base: '#e6a68e', trim: '#f6d2c0', win: '#2b2b33', accent: '#d4846b' },
  navy: { base: '#5d7488', trim: '#8da4b4', win: '#1a2733', accent: '#476072' }
};

export function facadeSet(kind) {
  const key = 'facade:' + kind;
  if (cache.has(key)) return cache.get(key);
  const P = FACADES[kind] || FACADES.concrete;
  const s = 512, c = canvas(s, s), ctx = c.getContext('2d');
  const e = canvas(s, s), ectx = e.getContext('2d');

  ctx.fillStyle = P.base; ctx.fillRect(0, 0, s, s);
  // subtle vertical weathering
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rnd(0.01, 0.05)})`;
    ctx.fillRect(rnd(0, s), 0, rnd(2, 20), s);
  }

  const cols = kind === 'glass' ? 6 : 5;
  const rows = kind === 'glass' ? 8 : 6;
  const cw = s / cols, ch = s / rows;

  // floor slabs / trim
  if (kind === 'glass') {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = P.trim;
      ctx.fillRect(0, y * ch, s, 3);
    }
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = P.trim;
      ctx.fillRect(x * cw, 0, 3, s);
    }
  } else {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = P.trim;
      ctx.fillRect(0, y * ch + ch - 8, s, 6);
    }
  }

  // windows
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const padX = kind === 'glass' ? 4 : cw * 0.2;
      const padY = kind === 'glass' ? 4 : ch * 0.22;
      const wx = x * cw + padX, wy = y * ch + padY;
      const ww = cw - padX * 2, wh = ch - padY * 2 - (kind === 'glass' ? 0 : 6);
      // frame
      ctx.fillStyle = P.trim;
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      const g = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      g.addColorStop(0, P.win);
      g.addColorStop(0.45, '#405a68');
      g.addColorStop(0.55, '#2a3a45');
      g.addColorStop(1, P.win);
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);
      // blinds / curtains
      if (Math.random() < 0.3) {
        ctx.fillStyle = `rgba(235,225,210,${rnd(0.15, 0.45)})`;
        ctx.fillRect(wx, wy, ww, wh * rnd(0.2, 0.6));
      }
      // mullion
      ctx.fillStyle = 'rgba(20,25,30,0.5)';
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);

      // lit windows in emissive map
      const lit = Math.random();
      if (lit < 0.42) {
        const warm = Math.random() < 0.72;
        const col = warm ? [255, rnd(190, 225), rnd(120, 165)] : [rnd(150, 190), rnd(205, 230), 255];
        const a = rnd(0.35, 1);
        ectx.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${a})`;
        ectx.fillRect(wx, wy, ww, wh);
        if (Math.random() < 0.4) {
          ectx.fillStyle = `rgba(0,0,0,${rnd(0.25, 0.7)})`;
          ectx.fillRect(wx, wy, ww, wh * rnd(0.15, 0.55));
        }
      }
    }
  }
  // ground-floor storefront band
  if (kind !== 'glass') {
    ctx.fillStyle = 'rgba(25,28,34,0.85)';
    ctx.fillRect(0, s - ch * 0.55, s, ch * 0.55);
    ctx.fillStyle = P.accent;
    ctx.fillRect(0, s - ch * 0.62, s, 8);
  }
  grain(ctx, s, s, 12);

  const map = tex(c);
  const emissive = tex(e);
  const out = { map, emissive };
  cache.set(key, out);
  return out;
}

/* ---------------- palm frond alpha ---------------- */
export function frondTexture() {
  if (cache.has('frond')) return cache.get('frond');
  const w = 256, h = 128, c = canvas(w, h), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.translate(0, h / 2);
  ctx.strokeStyle = '#3c6b32';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(w * 0.55, -6, w, 4); ctx.stroke();
  for (let i = 4; i < w - 4; i += 5) {
    const t = i / w;
    const len = Math.sin(t * Math.PI) * (h * 0.46);
    ctx.strokeStyle = `rgba(${50 + Math.random() * 30},${95 + Math.random() * 50},${40 + Math.random() * 20},0.95)`;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 10, -len); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 10, len); ctx.stroke();
  }
  const t = tex(c);
  cache.set('frond', t);
  return t;
}

/* ---------------- generic glow ---------------- */
export function glowTexture(color = '#fff') {
  const key = 'glow:' + color;
  if (cache.has(key)) return cache.get(key);
  const s = 128, c = canvas(s, s), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, color);
  g.addColorStop(0.25, color.replace(')', ',0.55)').replace('rgb', 'rgba'));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/* ---------------- neon sign ---------------- */
export function neonTexture(text, color = '#ff4fa3', bg = 'rgba(10,6,16,0.9)') {
  const key = 'neon:' + text + color;
  if (cache.has(key)) return cache.get(key);
  const w = 512, h = 160, c = canvas(w, h), ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = color; ctx.lineWidth = 4;
  ctx.shadowColor = color; ctx.shadowBlur = 26;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.font = '900 74px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.shadowBlur = 34;
  ctx.fillText(text, w / 2, h / 2 + 4);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.75;
  ctx.fillText(text, w / 2, h / 2 + 4);
  const t = tex(c);
  cache.set(key, t);
  return t;
}

export function neonVerticalTexture(text, color = '#ff4fa3') {
  const key = 'neonv:' + text + color;
  if (cache.has(key)) return cache.get(key);
  const w = 160, h = 640, c = canvas(w, h), ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(8,5,14,0.92)'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = color; ctx.lineWidth = 5;
  ctx.shadowColor = color; ctx.shadowBlur = 24;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '900 76px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#fff';
  ctx.fillText(text, 0, 4);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.8;
  ctx.fillText(text, 0, 4);
  ctx.restore();
  const t = tex(c);
  cache.set(key, t);
  return t;
}

/* ---------------- misc ---------------- */
export function stripeTexture() {
  if (cache.has('stripe')) return cache.get('stripe');
  const s = 128, c = canvas(s, s), ctx = c.getContext('2d');
  ctx.fillStyle = '#f2e9dc'; ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#e64a6a'; ctx.fillRect(0, 0, s, s / 2);
  ctx.fillStyle = '#f2e9dc'; ctx.fillRect(0, s / 4, s, s / 8);
  const t = tex(c);
  cache.set('stripe', t);
  return t;
}

export function noiseTexture(size = 256) {
  if (cache.has('noise')) return cache.get('noise');
  const c = canvas(size, size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set('noise', t);
  return t;
}

export function makeCanvas(w, h) { return canvas(w, h); }
export function makeTexture(c, opts) { return tex(c, opts); }
