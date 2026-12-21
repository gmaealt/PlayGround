import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const JACKETS = [0xff5f7e, 0x35c7d8, 0xf4f1e8, 0xffc14d, 0x9b6bff, 0x5ac47c, 0xe8e0d0];
const PANTS = [0x20242e, 0x3c4654, 0x6b5536, 0x16181e, 0x2c3e50];
const SKINS = [0xd9a077, 0xb87a52, 0x8a5a3b, 0xf0c9a0, 0x6f4529];
const HAIRS = [0x16100c, 0x2a1a10, 0x3b2a18, 0x0c0c10];

function paint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function addGeo(list, geo, hex, x, y, z, rx = 0, ry = 0, rz = 0) {
  paint(geo, hex);
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  geo.translate(x, y, z);
  list.push(geo);
}

function pedBodyGeo(jacket, skin, hair) {
  const list = [];
  addGeo(list, new THREE.CapsuleGeometry(0.19, 0.36, 4, 10), jacket, 0, 1.25, 0);
  const torso = list[list.length - 1];
  torso.scale(1.15, 1, 0.8);
  addGeo(list, new THREE.CapsuleGeometry(0.16, 0.1, 3, 8), PANTS[0], 0, 0.99, 0);
  addGeo(list, new THREE.SphereGeometry(0.112, 12, 10), skin, 0, 1.62, 0);
  addGeo(list, new THREE.SphereGeometry(0.117, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 1.63, 0);
  for (const sx of [-1, 1]) {
    addGeo(list, new THREE.CapsuleGeometry(0.058, 0.38, 3, 6), jacket, sx * 0.235, 1.19, 0, 0, 0, sx * 0.08);
  }
  return mergeGeometries(list);
}

function pedLegGeo(pants) {
  const list = [];
  addGeo(list, new THREE.CapsuleGeometry(0.078, 0.46, 3, 6), pants, 0, -0.32, 0);
  addGeo(list, new THREE.BoxGeometry(0.12, 0.09, 0.25), 0x0c0d10, 0, -0.62, 0.05);
  return mergeGeometries(list);
}

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });

export class Pedestrians {
  constructor(scene, city, count = 20) {
    this.city = city;
    this.peds = [];
    this.meshes = [];
    const geoCache = new Map();
    for (let i = 0; i < count; i++) {
      const jacket = JACKETS[i % JACKETS.length];
      const skin = SKINS[i % SKINS.length];
      const hair = HAIRS[i % HAIRS.length];
      const pants = PANTS[i % PANTS.length];
      const key = `${jacket}:${skin}:${hair}:${pants}`;
      let geos = geoCache.get(key);
      if (!geos) {
        geos = { body: pedBodyGeo(jacket, skin, hair), leg: pedLegGeo(pants) };
        geoCache.set(key, geos);
      }
      const group = new THREE.Group();
      const body = new THREE.Mesh(geos.body, mat);
      const legL = new THREE.Mesh(geos.leg, mat);
      const legR = new THREE.Mesh(geos.leg, mat);
      legL.position.set(-0.095, 0.94, 0);
      legR.position.set(0.095, 0.94, 0);
      body.castShadow = true; legL.castShadow = true; legR.castShadow = true;
      group.add(body, legL, legR);
      scene.add(group);
      const p = this.spawnPos(i < 8);
      const ped = {
        group, body, legL, legR,
        x: p.x, z: p.z, heading: Math.random() * Math.PI * 2,
        axisZ: p.axisZ, dir: Math.random() < 0.5 ? 1 : -1,
        speed: 1.1 + Math.random() * 0.7,
        phase: Math.random() * 10, state: 'walk', flee: 0, down: 0,
        side: p.side, prevAlong: null
      };
      body.userData.ped = ped; legL.userData.ped = ped; legR.userData.ped = ped;
      this.peds.push(ped);
      this.meshes.push(body, legL, legR);
      this.sync(ped, 0);
    }
  }

  spawnPos(near = false) {
    const start = { x: 340, z: 20 };
    const streets = this.city.streetsX;
    for (let tries = 0; tries < 30; tries++) {
      const s = streets[(Math.random() * streets.length) | 0];
      const side = Math.random() < 0.5 ? 1 : -1;
      const axisZ = Math.random() < 0.6;
      const along = near ? (axisZ ? start.z + (Math.random() - 0.5) * 90 : start.x + (Math.random() - 0.5) * 90) : (Math.random() - 0.5) * 1280;
      const x = axisZ ? s + side * 9.6 : along;
      const z = axisZ ? along : s + side * 9.6;
      if (x > 695 || x < -705 || z > 705 || z < -705) continue;
      const d = Math.hypot(x - start.x, z - start.z);
      if (!near || d < 100) return { x, z, axisZ, side };
    }
    return { x: 330 + 9.6, z: 30, axisZ: true, side: 1 };
  }

  alert(pos, radius = 40) {
    for (const p of this.peds) {
      if (p.state === 'down') continue;
      if (Math.hypot(p.x - pos.x, p.z - pos.z) < radius) {
        p.flee = 4 + Math.random() * 4;
      }
    }
  }

  hit(ped) {
    if (!ped || ped.state === 'down') return false;
    ped.state = 'down';
    ped.down = 0;
    ped.group.rotation.z = Math.PI / 2;
    ped.group.position.y = 0.34;
    return true;
  }

  update(dt, player) {
    const px = player ? player.pos.x : 0;
    const pz = player ? player.pos.z : 0;
    for (const p of this.peds) {
      if (p.state === 'down') {
        p.down += dt;
        if (p.down > 22) {
          p.group.visible = false;
        }
        continue;
      }
      p.flee = Math.max(0, p.flee - dt);
      let speed = p.speed;
      let heading = p.heading;

      if (p.flee > 0 && player) {
        heading = Math.atan2(p.x - px, p.z - pz);
        speed = 5.2;
        p.x += Math.sin(heading) * speed * dt;
        p.z += Math.cos(heading) * speed * dt;
      } else {
        // walk along sidewalk lane
        if (p.axisZ) {
          p.z += p.dir * speed * dt;
          if (p.z > 700 || p.z < -700) { p.dir *= -1; }
          p.x += (p.x - (this.city.nearestStreet(p.x) + p.side * 9.6)) * -Math.min(1, dt * 1.5);
        } else {
          p.x += p.dir * speed * dt;
          if (p.x > 690 || p.x < -710) { p.dir *= -1; }
          p.z += (p.z - (this.city.nearestStreet(p.z) + p.side * 9.6)) * -Math.min(1, dt * 1.5);
        }
        heading = p.axisZ ? (p.dir > 0 ? 0 : Math.PI) : (p.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
        // random turn at intersections when crossing a cross street
        const along = p.axisZ ? p.z : p.x;
        const s = this.city.nearestStreet(along);
        if (p.prevAlong !== null && Math.sign(along - s) !== Math.sign(p.prevAlong - s) && Math.random() < 0.4) {
          const newSide = Math.random() < 0.5 ? 1 : -1;
          if (p.axisZ) { p.z = s + newSide * 9.6; } else { p.x = s + newSide * 9.6; }
          p.axisZ = !p.axisZ;
          p.side = newSide;
          p.dir = Math.random() < 0.5 ? 1 : -1;
          p.prevAlong = null;
        } else {
          p.prevAlong = along;
        }
        // dodge the player
        if (player) {
          const d = Math.hypot(p.x - px, p.z - pz);
          if (d < 2.4) {
            p.x += (p.x - px) / (d || 1) * dt * 2.2;
            p.z += (p.z - pz) / (d || 1) * dt * 2.2;
          }
        }
      }

      let diff = heading - p.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.heading += diff * Math.min(1, dt * 6);
      p.phase += speed * dt * (p.flee > 0 ? 11 : 7);
      this.sync(p, dt);
    }
  }

  sync(p, dt) {
    const swing = Math.sin(p.phase) * (p.flee > 0 ? 0.85 : 0.5);
    p.legL.rotation.x = swing;
    p.legR.rotation.x = -swing;
    p.body.position.y = Math.abs(Math.sin(p.phase * 2)) * 0.02;
    p.body.rotation.z = Math.sin(p.phase) * 0.02;
    p.group.position.set(p.x, 0.28, p.z);
    p.group.rotation.y = p.heading;
    if (p.state === 'down') {
      p.group.rotation.set(0, p.heading, Math.PI / 2);
    }
  }
}
