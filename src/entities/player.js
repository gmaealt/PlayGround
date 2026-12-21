import * as THREE from 'three';
import { glowTexture } from '../util/textures.js';

const SKIN = [0xd9a077, 0xb87a52, 0x8a5a3b, 0xf0c9a0, 0x6f4529];
const HAIR = [0x16100c, 0x2a1a10, 0x3b2a18, 0x0c0c10, 0x6b4a2a];
const JACKET = [0xf2efe6, 0xff4f6d, 0x24c4d8, 0x2a2f3a, 0xffb03a, 0x9c6bff, 0x58c27a];
const PANTS = [0x1a1c24, 0x2c3440, 0x5a4632, 0x111318, 0x33404f];

function pick(a) { return a[(Math.random() * a.length) | 0]; }

export function createHuman({ jacket = 0xf2efe6, pants = 0x1a1c24, skin = 0xd9a077, hair = 0x16100c, scale = 1 } = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.72 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacket, roughness: 0.82 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.88 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.95 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.6 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.38, 5, 12), jacketMat);
  torso.position.y = 1.26;
  torso.scale.set(1.22, 1, 0.78);
  body.add(torso);

  // hips
  const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.1, 4, 10), pantsMat);
  hips.position.y = 0.98;
  hips.scale.set(1.1, 1, 0.8);
  body.add(hips);

  // neck + head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.09, 8), skinMat);
  neck.position.y = 1.52;
  body.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), skinMat);
  head.position.y = 1.635;
  head.scale.set(0.92, 1.08, 1);
  body.add(head);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.119, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairCap.position.y = 1.648;
  hairCap.scale.set(0.95, 1.05, 1.02);
  body.add(hairCap);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.024, 0.03), hairMat);
  brow.position.set(0, 1.675, 0.105);
  body.add(brow);
  // sunglasses
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.02), new THREE.MeshStandardMaterial({
    color: 0x08080a, roughness: 0.1, metalness: 0.9
  }));
  glasses.position.set(0, 1.655, 0.112);
  body.add(glasses);

  // arms
  const armGeo = new THREE.CapsuleGeometry(0.062, 0.42, 4, 8);
  const armL = new THREE.Group();
  armL.position.set(-0.235, 1.44, 0);
  const armLMesh = new THREE.Mesh(armGeo, jacketMat);
  armLMesh.position.y = -0.25;
  armL.add(armLMesh);
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), skinMat);
  handL.position.y = -0.5;
  armL.add(handL);
  body.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.235, 1.44, 0);
  const armRMesh = new THREE.Mesh(armGeo, jacketMat);
  armRMesh.position.y = -0.25;
  armR.add(armRMesh);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), skinMat);
  handR.position.y = -0.5;
  armR.add(handR);
  body.add(armR);

  // legs
  const legGeo = new THREE.CapsuleGeometry(0.085, 0.52, 4, 8);
  const legL = new THREE.Group();
  legL.position.set(-0.105, 0.94, 0);
  const legLMesh = new THREE.Mesh(legGeo, pantsMat);
  legLMesh.position.y = -0.34;
  legL.add(legLMesh);
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.28), shoeMat);
  shoeL.position.set(0, -0.66, 0.05);
  legL.add(shoeL);
  body.add(legL);

  const legR = new THREE.Group();
  legR.position.set(0.105, 0.94, 0);
  const legRMesh = new THREE.Mesh(legGeo, pantsMat);
  legRMesh.position.y = -0.34;
  legR.add(legRMesh);
  const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.28), shoeMat);
  shoeR.position.set(0, -0.66, 0.05);
  legR.add(shoeR);
  body.add(legR);

  // pistol
  const gun = new THREE.Group();
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.35, metalness: 0.8 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.26), gunMat);
  slide.position.set(0, 0.02, 0.1);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.08), gunMat);
  grip.position.set(0, -0.07, 0.0);
  grip.rotation.x = -0.22;
  gun.add(slide, grip);
  gun.position.set(0.0, -0.55, 0.05);
  gun.visible = false;
  armR.add(gun);

  const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgb(255,220,150)'), color: 0xffd18a, transparent: true,
    opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  muzzle.scale.set(0.9, 0.9, 1);
  muzzle.position.set(0, 0.02, 0.28);
  gun.add(muzzle);

  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.scale.setScalar(scale);

  return { group: root, body, torso, head, armL, armR, legL, legR, gun, muzzle, materials: { skinMat, jacketMat, pantsMat } };
}

export class Player {
  constructor(scene, x = 0, z = 0) {
    this.scene = scene;
    const jacket = pick(JACKET), pants = pick(PANTS), skin = pick(SKIN), hair = pick(HAIR);
    this.human = createHuman({ jacket, pants, skin, hair });
    this.group = this.human.group;
    scene.add(this.group);
    this.pos = new THREE.Vector3(x, 0, z);
    this.heading = 0;
    this.vel = new THREE.Vector3();
    this.health = 100;
    this.armor = 0;
    this.speed = 0;
    this.walkPhase = 0;
    this.jumpY = 0;
    this.vy = 0;
    this.onGround = true;
    this.aiming = false;
    this.aimPitch = 0;
    this.shootKick = 0;
    this.muzzleTimer = 0;
    this.inVehicle = null;
    this.sync();
  }

  get eye() { return new THREE.Vector3(this.pos.x, this.pos.y + 1.62 + this.jumpY, this.pos.z); }

  setVisible(v) { this.group.visible = v; }

  teleport(x, z, heading = this.heading) {
    this.pos.set(x, 0, z);
    this.heading = heading;
    this.vel.set(0, 0, 0);
    this.jumpY = 0; this.vy = 0; this.onGround = true;
    this.sync();
  }

  shoot() {
    this.shootKick = 1;
    this.muzzleTimer = 0.055;
    this.human.muzzle.material.opacity = 1;
    this.human.muzzle.material.rotation = Math.random() * 6.28;
  }

  update(dt, move, sprint, aiming, aimAngle, city) {
    const moving = Math.hypot(move.x, move.z) > 0.05;
    let targetSpeed = 0;
    if (moving) targetSpeed = sprint ? 6.6 : 3.4;
    if (aiming) targetSpeed = Math.min(targetSpeed, 2.2);

    if (moving) {
      const targetHeading = Math.atan2(move.x, move.z);
      let diff = targetHeading - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += diff * Math.min(1, dt * 12);
    }
    if (aiming) {
      let diff = aimAngle - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += diff * Math.min(1, dt * 16);
    }
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 9);

    const dir = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    this.pos.addScaledVector(dir, this.speed * dt);
    if (city) city.collide(this.pos, 0.42);

    // jump
    if (!this.onGround) {
      this.vy -= 18 * dt;
      this.jumpY += this.vy * dt;
      if (this.jumpY <= 0) { this.jumpY = 0; this.vy = 0; this.onGround = true; }
    }

    // animation
    const stride = this.speed > 4.6 ? 10 : 7.4;
    this.walkPhase += this.speed * dt * stride;
    const amp = Math.min(1, this.speed / 5) * (this.speed > 4.6 ? 0.85 : 0.62);
    const s = Math.sin(this.walkPhase);
    const h = this.human;
    if (aiming) {
      h.legL.rotation.x = -0.15 + s * 0.2 * amp;
      h.legR.rotation.x = 0.15 - s * 0.2 * amp;
      h.armR.rotation.x = -Math.PI / 2 + this.aimPitch * 0.7 - this.shootKick * 0.25;
      h.armR.rotation.z = 0;
      h.armL.rotation.x = -Math.PI / 2 + this.aimPitch * 0.6 + 0.25;
      h.armL.rotation.z = 0.35;
      h.torso.rotation.y = 0;
    } else {
      h.legL.rotation.x = s * amp;
      h.legR.rotation.x = -s * amp;
      h.armL.rotation.x = -s * amp * 0.8;
      h.armR.rotation.x = s * amp * 0.8;
      h.armL.rotation.z = 0.06;
      h.armR.rotation.z = -0.06;
      h.torso.rotation.y = -s * amp * 0.1;
    }
    h.gun.visible = aiming || this.shootKick > 0.02;
    this.shootKick = Math.max(0, this.shootKick - dt * 7);
    this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
    h.muzzle.material.opacity = this.muzzleTimer > 0 ? 1 : 0;
    h.body.position.y = Math.abs(Math.sin(this.walkPhase * 2)) * 0.025 * amp;
    h.body.rotation.z = Math.sin(this.walkPhase) * 0.02 * amp;
    h.body.rotation.x = this.speed > 4.6 ? 0.06 : 0;

    this.sync();
  }

  sync() {
    this.group.position.set(this.pos.x, this.jumpY, this.pos.z);
    this.group.rotation.y = this.heading;
  }
}
