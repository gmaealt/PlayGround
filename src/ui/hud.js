import { CITY } from '../world/city.js';

const STAR_PATH = 'M12 1.9l3.05 6.5 7.1.95-5.2 4.95 1.32 7.05L12 17.9 5.73 21.35 7.05 14.3 1.85 9.35l7.1-.95z';

function el(id) { return document.getElementById(id); }

export class HUD {
  constructor(city) {
    this.city = city;
    this.root = el('hud');
    this.cash = el('cash');
    this.clock = el('clock');
    this.district = el('district');
    this.objective = el('objective');
    this.health = el('health-fill');
    this.armor = el('armor-fill');
    this.ammo = el('ammo');
    this.speedo = el('speedo');
    this.speed = el('speed');
    this.toastEl = el('toast');
    this.promptEl = el('prompt');
    this.crosshairEl = el('crosshair');
    this.damageEl = el('damage');
    this.rainEl = el('rainfx');
    this.radioStation = el('radio-station');
    this.radioTrack = el('radio-track');
    this.radar = el('radar');
    this.rctx = this.radar.getContext('2d');

    this.starsWrap = el('stars');
    this.stars = [];
    for (let i = 0; i < 5; i++) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', STAR_PATH);
      p.setAttribute('fill', '#ffd257');
      svg.appendChild(p);
      this.starsWrap.appendChild(svg);
      this.stars.push(svg);
    }

    this.toastTimer = 0;
    this.damageTimer = 0;
    this.lastDistrict = '';
    this.radarTime = 0;
    this.shownStars = -1;
  }

  show(v) { this.root.classList.toggle('hidden', !v); }

  setCash(v) { this.cash.textContent = '$' + Math.floor(v).toLocaleString('en-US'); }

  setStars(n) {
    n = Math.max(0, Math.min(5, Math.round(n)));
    if (n === this.shownStars) return;
    this.shownStars = n;
    this.stars.forEach((s, i) => {
      s.classList.toggle('on', i < n);
      s.classList.toggle('flash', i < n);
    });
  }

  setClock(t) {
    const h = Math.floor(t) % 24;
    const m = Math.floor((t % 1) * 60);
    this.clock.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  setDistrict(name) {
    if (name === this.lastDistrict) return;
    this.lastDistrict = name;
    this.district.style.opacity = '0';
    clearTimeout(this._dt);
    this._dt = setTimeout(() => {
      this.district.textContent = name;
      this.district.style.opacity = '0.85';
    }, 250);
  }

  setObjective(text) {
    if (text) {
      this.objective.textContent = text;
      this.objective.classList.add('show');
    } else {
      this.objective.classList.remove('show');
    }
  }

  setBars(health, armor) {
    this.health.style.width = Math.max(0, Math.min(100, health)) + '%';
    this.armor.style.width = Math.max(0, Math.min(100, armor)) + '%';
  }

  setAmmo(n) { this.ammo.textContent = n; }

  setSpeed(mph, driving) {
    this.speedo.classList.toggle('show', driving);
    if (driving) this.speed.textContent = Math.round(mph);
  }

  toast(text, sub = '', duration = 2800) {
    if (!this.toastEl) return;
    this.toastEl.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), duration);
  }

  prompt(html) {
    if (html) {
      this.promptEl.innerHTML = html;
      this.promptEl.classList.add('show');
    } else {
      this.promptEl.classList.remove('show');
    }
  }

  crosshair(on) { this.crosshairEl.classList.toggle('hidden', !on); }

  damageHit() {
    this.damageEl.classList.add('hit');
    clearTimeout(this.damageTimer);
    this.damageTimer = setTimeout(() => this.damageEl.classList.remove('hit'), 90);
  }

  setRain(on) { this.rainEl.classList.toggle('show', on); }

  setRadio(station, track) {
    this.radioStation.textContent = station;
    this.radioTrack.textContent = track;
  }

  drawRadar(info, dt) {
    this.radarTime += dt;
    if (this.radarTime < 1 / 24) return;
    this.radarTime = 0;
    const ctx = this.rctx;
    const S = 440, C = 220, R = 214;
    const range = 230; // meters shown from centre to edge
    const sc = R / range;
    const yaw = info.yaw;
    ctx.save();
    ctx.clearRect(0, 0, S, S);
    ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.clip();

    ctx.fillStyle = '#1b1e25';
    ctx.fillRect(0, 0, S, S);

    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(-yaw);
    ctx.scale(sc, sc);
    ctx.translate(-info.x, info.z);

    // world coordinates now: x right, y = -z
    // ocean + beach
    ctx.fillStyle = '#0c3a49';
    ctx.fillRect(CITY.shore, -1600, 1600, 3200);
    // water glint lines
    ctx.strokeStyle = 'rgba(90,200,220,0.18)'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const yy = -700 + i * 260;
      ctx.beginPath(); ctx.moveTo(CITY.shore + 20, yy); ctx.lineTo(CITY.shore + 400, yy + 30); ctx.stroke();
    }
    ctx.fillStyle = '#6d5e42';
    ctx.fillRect(CITY.sandStart, -1600, CITY.shore - CITY.sandStart, 3200);
    ctx.fillStyle = '#3a342c';
    ctx.fillRect(CITY.beachStart, -1600, CITY.sandStart - CITY.beachStart, 3200);

    // blocks
    for (const b of this.city.blocks) {
      if (Math.abs(b.x - info.x) > range + 60 || Math.abs(b.z - info.z) > range + 60) continue;
      ctx.fillStyle = b.park ? '#1f3a27' : b.lot ? '#262a31' : '#333845';
      ctx.fillRect(b.x - b.w / 2, -(b.z + b.d / 2), b.w, b.d);
    }
    // building footprints
    ctx.fillStyle = '#454c5c';
    for (const b of this.city.buildings) {
      if (Math.abs((b.minX + b.maxX) / 2 - info.x) > range + 40 || Math.abs((b.minZ + b.maxZ) / 2 - info.z) > range + 40) continue;
      ctx.fillRect(b.minX, -b.maxZ, b.maxX - b.minX, b.maxZ - b.minZ);
    }

    // mission blip
    if (info.mission) {
      const mx = info.mission.x, mz = info.mission.z;
      ctx.save();
      ctx.translate(mx, -mz);
      ctx.rotate(yaw);
      const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.18;
      ctx.fillStyle = '#ffd257';
      ctx.strokeStyle = '#3a2a00'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -11 * pulse); ctx.lineTo(11 * pulse, 0); ctx.lineTo(0, 11 * pulse); ctx.lineTo(-11 * pulse, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // cops
    if (info.cops) {
      for (const c of info.cops) {
        const t = performance.now() * 0.01;
        ctx.fillStyle = Math.sin(t + c.x) > 0 ? '#ff3b4a' : '#3b7bff';
        ctx.beginPath(); ctx.arc(c.x, -c.z, 7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    // traffic dots
    if (info.traffic) {
      ctx.fillStyle = 'rgba(230,235,240,0.55)';
      for (const c of info.traffic) {
        if (Math.abs(c.x - info.x) > range + 10 || Math.abs(c.z - info.z) > range + 10) continue;
        ctx.fillRect(c.x - 2, -c.z - 2, 4, 4);
      }
    }
    // north marker
    ctx.restore();

    // player arrow (rotates relative to camera)
    const rel = info.heading - yaw;
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(rel);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -15); ctx.lineTo(10, 12); ctx.lineTo(0, 6); ctx.lineTo(-10, 12);
    ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();

    // N indicator on rim
    const na = -yaw;
    const nx = C + Math.sin(na) * (R - 20), ny = C - Math.cos(na) * (R - 20);
    ctx.fillStyle = 'rgba(10,10,14,0.85)';
    ctx.beginPath(); ctx.arc(nx, ny, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff5f9e';
    ctx.font = '900 17px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 1);

    // rim
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(C, C, R - 2, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(C, C, R - 7, 0, Math.PI * 2); ctx.stroke();
  }
}
