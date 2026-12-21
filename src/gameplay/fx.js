import * as THREE from 'three';

const PARTICLE_VERT = /* glsl */`
attribute float aSize;
attribute vec3 aColor;
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (330.0 / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;
const PARTICLE_FRAG = /* glsl */`
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.08, d) * vAlpha;
  gl_FragColor = vec4(vColor * a, a);
}`;

class ParticlePool {
  constructor(scene, max, blending, additiveColor = true) {
    this.max = max;
    this.count = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG,
      transparent: true, depthWrite: false, blending
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  emit(x, y, z, vx, vy, vz, r, g, b, size, life, grav = 0, drag = 1, grow = 0) {
    if (this.count >= this.max) return;
    const i = this.count++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.size[i] = size; this.life[i] = life; this.maxLife[i] = life;
    this.alpha[i] = 1; this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow;
  }

  update(dt) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        // swap with last
        const j = --this.count;
        if (i !== j) {
          for (let k = 0; k < 3; k++) {
            this.pos[i * 3 + k] = this.pos[j * 3 + k];
            this.vel[i * 3 + k] = this.vel[j * 3 + k];
            this.col[i * 3 + k] = this.col[j * 3 + k];
          }
          this.size[i] = this.size[j]; this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j];
          this.alpha[i] = this.alpha[j]; this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j]; this.grow[i] = this.grow[j];
        }
        continue;
      }
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= d; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt; this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.04) { this.pos[i * 3 + 1] = 0.04; this.vel[i * 3 + 1] *= -0.35; }
      this.size[i] += this.grow[i] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.alpha[i] = t > 0.7 ? (1 - t) / 0.3 : t / 0.7;
      i++;
    }
    this.geo.setDrawRange(0, this.count);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.add = new ParticlePool(scene, 700, THREE.AdditiveBlending);
    this.smoke = new ParticlePool(scene, 500, THREE.NormalBlending);
    this.shake = 0;
    this.muzzleLight = new THREE.PointLight(0xffc27a, 0, 26, 1.6);
    scene.add(this.muzzleLight);

    // tracers
    this.tracers = [];
    for (let i = 0; i < 14; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);
      this.tracers.push({ line, life: 0, mat });
    }

    // skid marks
    this.skidMax = 700;
    this.skidIndex = 0;
    this.skidCount = 0;
    const skidGeo = new THREE.BufferGeometry();
    this.skidPos = new Float32Array(this.skidMax * 6 * 3);
    skidGeo.setAttribute('position', new THREE.BufferAttribute(this.skidPos, 3));
    skidGeo.setDrawRange(0, 0);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0a0a0c, transparent: true, opacity: 0.46, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    this.skidMesh = new THREE.Mesh(skidGeo, skidMat);
    this.skidMesh.frustumCulled = false;
    scene.add(this.skidMesh);
  }

  sparks(pos, normal = { x: 0, y: 1, z: 0 }, count = 8, hot = 1) {
    for (let i = 0; i < count; i++) {
      const sp = 3 + Math.random() * 9;
      this.add.emit(
        pos.x, pos.y, pos.z,
        (normal.x || (Math.random() - 0.5)) * sp * 0.6 + (Math.random() - 0.5) * sp,
        Math.random() * sp * 0.9 + 0.5,
        (normal.z || (Math.random() - 0.5)) * sp * 0.6 + (Math.random() - 0.5) * sp,
        1.0, 0.55 + Math.random() * 0.3 * hot, 0.15 + (1 - hot) * 0.5 * Math.random(),
        0.14 + Math.random() * 0.1, 0.35 + Math.random() * 0.4, 12, 1.6
      );
    }
  }

  dust(pos, count = 5, color = [0.42, 0.38, 0.33], size = 1.1, life = 1.1, spread = 2) {
    for (let i = 0; i < count; i++) {
      this.smoke.emit(
        pos.x + (Math.random() - 0.5) * 0.8, pos.y + Math.random() * 0.4, pos.z + (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * spread, 0.6 + Math.random() * 1.3, (Math.random() - 0.5) * spread,
        color[0], color[1], color[2], size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), -0.2, 1.3, 1.4
      );
    }
  }

  tireSmoke(pos, drift = 1) {
    this.dust(pos, 2, [0.62, 0.62, 0.66], 1.0 + drift * 0.9, 1.0, 1.4);
  }

  explosion(pos) {
    for (let i = 0; i < 46; i++) {
      const sp = 4 + Math.random() * 16;
      const a = Math.random() * Math.PI * 2;
      this.add.emit(pos.x, pos.y + 0.4, pos.z, Math.cos(a) * sp * 0.6, Math.random() * sp, Math.sin(a) * sp * 0.6,
        1.0, 0.35 + Math.random() * 0.4, 0.08, 0.5 + Math.random() * 1.4, 0.4 + Math.random() * 0.6, 4, 1.2, 2.4);
    }
    for (let i = 0; i < 26; i++) {
      this.smoke.emit(pos.x + (Math.random() - 0.5) * 2, pos.y + 0.5 + Math.random() * 2, pos.z + (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 5, 1.5 + Math.random() * 3.5, (Math.random() - 0.5) * 5,
        0.12, 0.11, 0.11, 2.2 + Math.random() * 2.6, 1.6 + Math.random() * 1.6, -0.4, 1.0, 2.6);
    }
    this.muzzleLight.position.copy(pos).add(new THREE.Vector3(0, 1.5, 0));
    this.muzzleLight.intensity = 600;
    this.shake = Math.max(this.shake, 1.4);
  }

  muzzle(pos) {
    this.muzzleLight.position.copy(pos);
    this.muzzleLight.intensity = 90;
  }

  tracer(from, to, color = 0xffe2a0) {
    const t = this.tracers.find(t => t.life <= 0) || this.tracers[0];
    const p = t.line.geometry.attributes.position;
    p.setXYZ(0, from.x, from.y, from.z);
    p.setXYZ(1, to.x, to.y, to.z);
    p.needsUpdate = true;
    t.life = 0.075;
    t.line.visible = true;
    t.line.material.opacity = 1;
    t.line.material.color.setHex(color);
  }

  skid(x, z, heading, w = 0.26, len = 0.85) {
    const i = this.skidIndex;
    this.skidIndex = (this.skidIndex + 1) % this.skidMax;
    this.skidCount = Math.min(this.skidMax, this.skidCount + 1);
    const sin = Math.sin(heading), cos = Math.cos(heading);
    const rx = cos * w / 2, rz = -sin * w / 2;
    const fx = sin * len / 2, fz = cos * len / 2;
    const y = 0.058;
    const pts = [
      x - rx - fx, z - rz - fz, x + rx - fx, z + rz - fz, x + rx + fx, z + rz + fz,
      x - rx - fx, z - rz - fz, x + rx + fx, z + rz + fz, x - rx + fx, z - rz + fz
    ];
    const o = i * 18;
    for (let k = 0; k < 6; k++) {
      this.skidPos[o + k * 3] = pts[k * 2];
      this.skidPos[o + k * 3 + 1] = y;
      this.skidPos[o + k * 3 + 2] = pts[k * 2 + 1];
    }
    // zero out previous unused
    const attr = this.skidMesh.geometry.attributes.position;
    attr.needsUpdate = true;
    this.skidMesh.geometry.setDrawRange(0, this.skidCount * 6);
  }

  update(dt) {
    this.add.update(dt);
    this.smoke.update(dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 1400);
    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        t.line.material.opacity = Math.max(0, t.life / 0.075);
        if (t.life <= 0) t.line.visible = false;
      }
    }
  }
}
