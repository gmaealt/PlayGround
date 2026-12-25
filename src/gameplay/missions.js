import * as THREE from 'three';
import { glowTexture } from '../util/textures.js';

function iconTexture(char, color) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 7; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.fillStyle = '#1a0f00';
  ctx.font = '900 66px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(char, 64, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Missions {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;
    this.mission = null;
    this.cooldown = 6;
    this.completed = 0;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.marker = this.createMarker();
    this.marker.visible = false;
    this.group.add(this.marker);
  }

  createMarker() {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.7, 2.7, 11, 28, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd257, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, depthWrite: false, toneMapped: false
      })
    );
    beam.position.y = 5.5;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.85, 0.13, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd257, toneMapped: false })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.35;
    const base = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd257, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      })
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.08;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgb(255,210,90)'), color: 0xffd257, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    halo.scale.set(14, 14, 1);
    halo.position.y = 2.2;
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture('!', '#ffd257'), transparent: true, depthWrite: false, depthTest: false }));
    icon.scale.set(1.5, 1.5, 1);
    icon.position.y = 5.2;
    g.add(beam, ring, base, halo, icon);
    return g;
  }

  pickPoint(around, minD, maxD) {
    const city = this.city;
    let best = null, bestScore = -1e9;
    for (let i = 0; i < 26; i++) {
      const axisZ = Math.random() < 0.5;
      const s = city.streetsX[(Math.random() * city.streetsX.length) | 0];
      const lane = Math.random() < 0.5 ? 3.4 : -3.4;
      let x, z;
      if (axisZ) { x = s + lane; z = around.z + (Math.random() - 0.5) * maxD * 2; }
      else { z = s + lane; x = around.x + (Math.random() - 0.5) * maxD * 2; }
      if (x < -690 || x > 690 || z < -700 || z > 700) continue;
      const d = Math.hypot(x - around.x, z - around.z);
      if (d < minD || d > maxD) continue;
      const score = -Math.abs(d - (minD + maxD) / 2) + Math.random() * 20;
      if (score > bestScore) { bestScore = score; best = { x, z }; }
    }
    if (!best) {
      // fallback: offset along nearest road
      const s = city.nearestStreet(around.x);
      best = { x: s + 3.4, z: Math.max(-680, Math.min(680, around.z + (Math.random() < 0.5 ? -minD : minD))) };
    }
    return best;
  }

  start(around) {
    const rush = this.completed % 2 === 1;
    const p = this.pickPoint(around, 80, 190);
    this.marker.visible = true;
    this.marker.position.set(p.x, 0.1, p.z);
    if (rush) {
      this.mission = { type: 'rush', stage: 'checkpoint', idx: 1, total: 4, x: p.x, z: p.z, timeLeft: 78, totalTime: 78 };
    } else {
      this.mission = { type: 'courier', stage: 'pickup', x: p.x, z: p.z, timeLeft: 0, total: 0 };
    }
    return this.mission;
  }

  complete(game, reward, label = 'DELIVERY COMPLETE') {
    game.addCash(reward);
    game.audio.cash();
    game.hud.toast(label, `+$${reward.toLocaleString('en-US')}`, 3200);
    this.completed++;
    this.mission = null;
    this.marker.visible = false;
    this.cooldown = 7;
  }

  update(dt, pos, game) {
    if (this.marker.visible) {
      const t = performance.now() * 0.001;
      const ring = this.marker.children[1];
      const beam = this.marker.children[0];
      ring.rotation.z += dt * 1.2;
      const s = 1 + Math.sin(t * 3) * 0.07;
      ring.scale.setScalar(s);
      beam.material.opacity = 0.13 + Math.sin(t * 4) * 0.05;
      this.marker.children[4].position.y = 5.2 + Math.sin(t * 2.4) * 0.25;
      this.marker.children[3].material.opacity = 0.5 + Math.sin(t * 3) * 0.2;
    }

    if (!this.mission) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        const m = this.start(pos);
        if (m.type === 'rush') {
          game.hud.toast('NEW MISSION: CHECKPOINT RUSH', `Blast through ${m.total} checkpoints before time runs out`, 3000);
          game.hud.setObjective(`Checkpoint 1/${m.total} — reach the marker`);
        } else {
          game.hud.toast('NEW MISSION: COURIER RUN', 'Pick up the package', 3000);
          game.hud.setObjective('Pick up the package at the marker');
        }
        game.setMissionMarker({ x: m.x, z: m.z });
      }
      return;
    }

    const m = this.mission;
    const dist = Math.hypot(pos.x - m.x, pos.z - m.z);

    if (m.type === 'rush') {
      m.timeLeft -= dt;
      const secs = Math.max(0, Math.ceil(m.timeLeft));
      if (m.timeLeft <= 0) {
        game.hud.toast('MISSION FAILED', 'Out of time', 2800);
        this.mission = null;
        this.marker.visible = false;
        this.cooldown = 6;
        game.hud.setObjective('');
        game.setMissionMarker(null);
        return;
      }
      if (dist < 8) {
        if (m.idx >= m.total) {
          const bonus = Math.round(m.timeLeft * 30);
          this.complete(game, 1800 + bonus, 'CHECKPOINT RUSH COMPLETE');
          game.hud.setObjective('');
          game.setMissionMarker(null);
          return;
        }
        m.idx++;
        const dest = this.pickPoint(pos, 110, 240);
        m.x = dest.x; m.z = dest.z;
        m.timeLeft = Math.min(m.totalTime + 30, m.timeLeft + 20);
        this.marker.position.set(dest.x, 0.1, dest.z);
        game.hud.toast(`CHECKPOINT ${m.idx - 1}/${m.total}`, '+20s · next checkpoint marked', 1500);
        game.audio.ui();
        game.setMissionMarker({ x: dest.x, z: dest.z });
      }
      game.hud.setObjective(`Checkpoint ${m.idx}/${m.total} — ${secs}s`);
      return;
    }

    if (m.stage === 'pickup') {
      if (dist < 6.5) {
        const dest = this.pickPoint(pos, 240, 520);
        m.stage = 'deliver';
        m.x = dest.x; m.z = dest.z;
        m.timeLeft = 80; m.total = 80;
        this.marker.position.set(dest.x, 0.1, dest.z);
        game.hud.toast('PACKAGE SECURED', 'Deliver it before the timer runs out', 2800);
        game.audio.ui();
        game.setMissionMarker({ x: dest.x, z: dest.z });
      }
    } else if (m.stage === 'deliver') {
      m.timeLeft -= dt;
      const secs = Math.max(0, Math.ceil(m.timeLeft));
      game.hud.setObjective(`Deliver the package — ${secs}s`);
      if (m.timeLeft <= 0) {
        game.hud.toast('MISSION FAILED', 'Out of time', 2800);
        this.mission = null;
        this.marker.visible = false;
        this.cooldown = 6;
        game.hud.setObjective('');
        game.setMissionMarker(null);
      } else if (dist < 6.5) {
        const bonus = 400 + Math.round(m.timeLeft * 22);
        this.complete(game, 2500 + bonus, 'DELIVERY COMPLETE');
        game.hud.setObjective('');
        game.setMissionMarker(null);
      }
    }
  }
}
