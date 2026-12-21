import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTexture, makeCanvas, makeTexture } from '../util/textures.js';

const clamp = THREE.MathUtils.clamp;

/* ---------------- detailed car ---------------- */
function profileGeo(points, depth, bevel = 0.07) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(depth / 2 + bevel, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function wheelMesh() {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.92, metalness: 0.02 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.24, metalness: 0.95, envMapIntensity: 1.6 });
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 20), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.27, 14), rimMat);
  rim.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 8), rimMat);
  hub.rotation.z = Math.PI / 2;
  spin.add(tire, rim, hub);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.2), rimMat);
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    spoke.position.x = 0.02;
    spin.add(spoke);
  }
  g.add(spin);
  g.userData.spin = spin;
  return g;
}

function policeDecalTexture() {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(0,0,0,0)';
  ctx.font = '900 56px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0a0c14';
  ctx.fillText('LEONIDA POLICE', 256, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 3;
  ctx.strokeText('LEONIDA POLICE', 256, 64);
  return makeTexture(c);
}

export function createCarMesh({ color = 0xff4a1e, police = false } = {}) {
  const group = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color: police ? 0xf0f2f5 : color,
    metalness: 0.65, roughness: 0.22,
    clearcoat: 1.0, clearcoatRoughness: 0.06,
    envMapIntensity: 1.9
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a141c, metalness: 0.95, roughness: 0.05,
    clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.4
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.6, metalness: 0.4 });

  const bodyPts = [
    [-2.32, 0.40], [-2.36, 0.72], [-2.05, 0.93], [-0.9, 1.02],
    [0.75, 0.99], [1.85, 0.80], [2.28, 0.60], [2.32, 0.36],
    [2.05, 0.26], [-2.0, 0.26]
  ];
  const body = new THREE.Mesh(profileGeo(bodyPts, 1.72, 0.1), paint);
  body.castShadow = true; body.receiveShadow = true;
  group.add(body);

  const cabinPts = [
    [-1.32, 0.96], [-1.02, 1.34], [-0.28, 1.44], [0.42, 1.40], [0.92, 1.0]
  ];
  const cabin = new THREE.Mesh(profileGeo(cabinPts, 1.44, 0.05), glassMat);
  cabin.castShadow = true;
  group.add(cabin);

  // roof / targa band
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.7), paint);
  roof.position.set(0, 1.47, -0.2);
  group.add(roof);

  // hood & trunk creases
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.035, 1.5), paint);
  hood.position.set(0, 1.005, 1.15);
  hood.rotation.x = -0.055;
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.035, 0.9), paint);
  trunk.position.set(0, 0.975, -1.72);
  group.add(hood, trunk);

  // splitter, diffuser, skirts
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.5), darkMat);
  splitter.position.set(0, 0.26, 2.12);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.36), darkMat);
  diffuser.position.set(0, 0.28, -2.18);
  const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 2.5), darkMat);
  skirtL.position.set(-0.96, 0.3, 0);
  const skirtR = skirtL.clone(); skirtR.position.x = 0.96;
  group.add(splitter, diffuser, skirtL, skirtR);

  // spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.055, 0.42), darkMat);
  spoiler.position.set(0, 1.1, -2.08);
  spoiler.rotation.x = 0.09;
  const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.16), darkMat);
  strutL.position.set(-0.55, 1.0, -2.06);
  const strutR = strutL.clone(); strutR.position.x = 0.55;
  group.add(spoiler, strutL, strutR);

  // mirrors
  const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.12), paint);
  mirrorL.position.set(-0.96, 1.06, 0.62);
  const mirrorR = mirrorL.clone(); mirrorR.position.x = 0.96;
  group.add(mirrorL, mirrorR);

  // headlights
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e6, emissive: 0xfff1d8, emissiveIntensity: 1.4, roughness: 0.1, metalness: 0.2, toneMapped: false
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x40040a, emissive: 0xff1020, emissiveIntensity: 0.9, roughness: 0.2, toneMapped: false
  });
  const hlGeo = new THREE.BoxGeometry(0.44, 0.13, 0.07);
  const hlL = new THREE.Mesh(hlGeo, lightMat); hlL.position.set(-0.58, 0.66, 2.27);
  const hlR = hlL.clone(); hlR.position.x = 0.58;
  const tlGeo = new THREE.BoxGeometry(0.52, 0.1, 0.06);
  const tlL = new THREE.Mesh(tlGeo, tailMat); tlL.position.set(-0.58, 0.78, -2.33);
  const tlR = tlL.clone(); tlR.position.x = 0.58;
  group.add(hlL, hlR, tlL, tlR);

  // grille + plate + exhaust
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.06), darkMat);
  grille.position.set(0, 0.47, 2.29);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.03), new THREE.MeshStandardMaterial({
    color: 0xe8e6da, emissive: 0x222222, roughness: 0.5
  }));
  plate.position.set(0, 0.47, -2.36);
  const ex1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x8d9199, metalness: 0.9, roughness: 0.3 }));
  ex1.rotation.x = Math.PI / 2; ex1.position.set(-0.5, 0.34, -2.34);
  const ex2 = ex1.clone(); ex2.position.x = 0.5;
  group.add(grille, plate, ex1, ex2);

  // wheels
  const wheels = [];
  const wheelPos = [[-0.88, 1.44], [0.88, 1.44], [-0.88, -1.46], [0.88, -1.46]];
  for (const [x, z] of wheelPos) {
    const w = wheelMesh();
    w.position.set(x, 0.38, z);
    group.add(w);
    wheels.push(w);
  }
  // wheel arches (dark inner)
  const archMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.95, side: THREE.DoubleSide });
  for (const [x, z] of wheelPos) {
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 14, 1, true, 0, Math.PI), archMat);
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.position.set(x * 1.005, 0.4, z);
    group.add(arch);
  }

  // underglow
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: glowTexture('rgb(255,70,150)'), color: 0xff3d8c, transparent: true,
      opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.07;
  group.add(glow);

  let policeBits = null;
  if (police) {
    // black door panels
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x101218, roughness: 0.3, metalness: 0.5 });
    for (const sx of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 1.5), doorMat);
      door.position.set(sx * 0.94, 0.66, 0.1);
      group.add(door);
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.34), new THREE.MeshBasicMaterial({
        map: policeDecalTexture(), transparent: true, depthWrite: false
      }));
      decal.position.set(sx * 0.965, 0.66, 0.1);
      decal.rotation.y = sx * Math.PI / 2;
      group.add(decal);
    }
    // light bar
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.3), darkMat);
    barBase.position.set(0, 1.5, -0.2);
    group.add(barBase);
    const red = new THREE.MeshStandardMaterial({ color: 0x330005, emissive: 0xff0a1e, emissiveIntensity: 2, toneMapped: false });
    const blue = new THREE.MeshStandardMaterial({ color: 0x000d33, emissive: 0x1a5cff, emissiveIntensity: 2, toneMapped: false });
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.13, 0.26), red);
    lb.position.set(-0.28, 1.56, -0.2);
    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.13, 0.26), blue);
    rb.position.set(0.28, 1.56, -0.2);
    group.add(lb, rb);
    policeBits = { red, blue, lb, rb };
  }

  // headlight spots
  const spots = [];
  for (const sx of [-0.58, 0.58]) {
    const s = new THREE.SpotLight(0xfff0d4, 0, 80, 0.62, 0.5, 1.1);
    s.position.set(sx, 0.72, 2.3);
    s.target.position.set(sx * 1.5, 0.05, 24);
    group.add(s, s.target);
    spots.push(s);
  }

  return { group, paint, glassMat, tailMat, wheels, glow, policeBits, spots, lightMat };
}

/* ---------------- car physics ---------------- */
export class Car {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.parts = createCarMesh(opts);
    this.group = this.parts.group;
    scene.add(this.group);
    this.pos = new THREE.Vector3(opts.x || 0, 0, opts.z || 0);
    this.vel = new THREE.Vector3();
    this.heading = opts.heading || 0;
    this.steer = 0;
    this.spin = 0;
    this.roll = 0;
    this.pitch = 0;
    this.health = 100;
    this.police = !!opts.police;
    this.boosting = false;
    this.sync();
  }

  reset(x, z, heading) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.heading = heading;
    this.steer = 0;
    this.health = 100;
    this.sync();
  }

  get forward() { return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)); }
  get right() { return new THREE.Vector3(Math.cos(this.heading), 0, -Math.sin(this.heading)); }
  get speed() { return this.vel.length(); }
  get mph() { return Math.abs(this.vel.dot(this.forward)) * 2.23694; }

  update(dt, input, city, env) {
    const fwd = this.forward, right = this.right;
    let vF = this.vel.dot(fwd);
    let vR = this.vel.dot(right);
    const throttle = input.throttle || 0;
    const brake = input.brake || 0;
    const steerIn = input.steer || 0;
    this.boosting = !!input.boost && throttle > 0.5;

    const power = this.police ? 27 : 25;
    const boost = this.boosting ? 1.35 : 1;
    let accel = 0;
    if (throttle > 0) accel += throttle * power * boost * (1 - Math.min(0.72, Math.abs(vF) / 68));
    if (brake > 0) {
      if (vF > 0.4) accel -= brake * 36;
      else accel -= brake * 13; // reverse
    }
    accel -= vF * 0.55 + Math.sign(vF) * vF * vF * 0.010;
    vF += accel * dt;
    vF = clamp(vF, -13, this.boosting ? 66 : 58);
    if (Math.abs(vF) < 0.04 && throttle === 0) vF = 0;

    const grip = input.handbrake ? 1.15 : 7.5;
    vR *= Math.exp(-grip * dt);

    // steering
    const steerTarget = steerIn;
    this.steer += (steerTarget - this.steer) * Math.min(1, dt * 7);
    const speedFactor = 1 / (1 + Math.abs(vF) * 0.055);
    const steerAngle = this.steer * 0.62 * speedFactor;
    const yawRate = (vF / 2.72) * Math.tan(steerAngle) * (input.handbrake ? 1.45 : 0.95);
    this.heading += yawRate * dt;
    // drift adds a little lateral velocity
    if (input.handbrake && Math.abs(vF) > 8) vR += -yawRate * Math.abs(vF) * 0.06;

    const nf = this.forward, nr = this.right;
    this.vel.copy(nf).multiplyScalar(vF).addScaledVector(nr, vR);
    this.pos.addScaledVector(this.vel, dt);

    let impact = 0;
    const hit = city.collide(this.pos, 1.65);
    if (hit) {
      const vn = this.vel.x * hit.nx + this.vel.z * hit.nz;
      if (vn < 0) {
        this.vel.x -= hit.nx * vn * 1.4;
        this.vel.z -= hit.nz * vn * 1.4;
        impact = Math.min(40, Math.abs(vn) * 1.2);
        this.health -= impact * 0.55;
      }
      this.vel.multiplyScalar(0.86);
    }

    // visual
    this.spin += vF * dt / 0.38;
    this.parts.wheels.forEach((w, i) => {
      w.userData.spin.rotation.x = this.spin;
      w.rotation.y = i < 2 ? this.steer * 0.5 : 0;
    });
    const targetRoll = clamp(-vR * 0.02 - yawRate * vF * 0.004, -0.09, 0.09);
    const targetPitch = clamp(-accel * 0.0032, -0.05, 0.05);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 6);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 5);

    const night = env ? env.nightFactor : 0;
    const brakeOn = brake > 0.1 || input.handbrake;
    this.parts.tailMat.emissiveIntensity = brakeOn ? 3.4 : 0.7;
    this.parts.spots.forEach(s => { s.intensity = night * 55; });
    this.parts.glow.material.opacity = night * (this.police ? 0.1 : 0.42);
    if (this.police && this.parts.policeBits) {
      const t = performance.now() * 0.008;
      const on = Math.sin(t) > 0;
      this.parts.policeBits.red.emissiveIntensity = on ? 5 : 0.4;
      this.parts.policeBits.blue.emissiveIntensity = on ? 0.4 : 5;
    }
    this.sync();
    return impact;
  }

  sync() {
    this.group.position.copy(this.pos);
    this.group.rotation.set(this.pitch, this.heading, this.roll, 'YXZ');
  }
}

/* ---------------- instanced traffic ---------------- */
function trafficGeometries() {
  const bodyParts = [];
  const add = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
    geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz);
    geo.translate(x, y, z);
    bodyParts.push(geo);
  };
  add(new THREE.BoxGeometry(1.86, 0.52, 4.3), 0, 0.56, 0);
  add(new THREE.BoxGeometry(1.68, 0.34, 2.1), 0, 0.96, -0.18);
  add(new THREE.BoxGeometry(1.72, 0.12, 0.4), 0, 0.42, 2.1);
  add(new THREE.BoxGeometry(1.7, 0.1, 0.34), 0, 0.44, -2.1);
  add(new THREE.BoxGeometry(0.12, 0.16, 2.4), -0.94, 0.3, 0);
  add(new THREE.BoxGeometry(0.12, 0.16, 2.4), 0.94, 0.3, 0);

  const glassParts = [];
  const gp = new THREE.BoxGeometry(1.55, 0.36, 1.9);
  gp.translate(0, 1.02, -0.15);
  glassParts.push(gp);

  const wheelParts = [];
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
  for (const [x, z] of [[-0.9, 1.38], [0.9, 1.38], [-0.9, -1.38], [0.9, -1.38]]) {
    const w = wheelGeo.clone();
    w.rotateZ(Math.PI / 2);
    w.translate(x, 0.36, z);
    wheelParts.push(w);
  }
  const headParts = [];
  for (const x of [-0.55, 0.55]) {
    const h = new THREE.BoxGeometry(0.4, 0.13, 0.06);
    h.translate(x, 0.66, 2.16);
    headParts.push(h);
  }
  const tailParts = [];
  for (const x of [-0.55, 0.55]) {
    const h = new THREE.BoxGeometry(0.44, 0.1, 0.06);
    h.translate(x, 0.7, -2.16);
    tailParts.push(h);
  }
  return {
    body: mergeGeometries(bodyParts),
    glass: mergeGeometries(glassParts),
    wheels: mergeGeometries(wheelParts),
    head: mergeGeometries(headParts),
    tail: mergeGeometries(tailParts)
  };
}

const TRAFFIC_COLORS = [0x14161c, 0xe6e2d8, 0x7a1c26, 0x203c52, 0xb9924a, 0x3b4048, 0x2c5e50, 0x5a2a5e, 0xc7c9ce, 0x8b2f1f];

export class Traffic {
  constructor(scene, city, count = 26) {
    this.city = city;
    this.cars = [];
    const g = trafficGeometries();
    this.meshes = {
      body: new THREE.InstancedMesh(g.body, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.55, envMapIntensity: 1.3 }), count),
      glass: new THREE.InstancedMesh(g.glass, new THREE.MeshStandardMaterial({ color: 0x0b1218, roughness: 0.08, metalness: 0.9, envMapIntensity: 1.8 }), count),
      wheels: new THREE.InstancedMesh(g.wheels, new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.9 }), count),
      head: new THREE.InstancedMesh(g.head, new THREE.MeshStandardMaterial({ color: 0xfff3da, emissive: 0xfff0cc, emissiveIntensity: 0.6, toneMapped: false }), count),
      tail: new THREE.InstancedMesh(g.tail, new THREE.MeshStandardMaterial({ color: 0x4a0508, emissive: 0xff1a24, emissiveIntensity: 0.7, toneMapped: false }), count)
    };
    this.meshes.body.castShadow = true;
    this.meshes.glass.castShadow = true;
    for (const m of Object.values(this.meshes)) {
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
    }
    this.count = count;
    this.matrix = new THREE.Matrix4();
    this.quat = new THREE.Quaternion();
    this.scale = new THREE.Vector3(1, 1, 1);
    this.up = new THREE.Vector3(0, 1, 0);
    this.headMat = this.meshes.head.material;
    this.tailMat = this.meshes.tail.material;

    for (let i = 0; i < count; i++) {
      const p = city.randomRoadPoint();
      const axisZ = Math.random() < 0.5;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const car = {
        x: p.x + (axisZ ? dir * 3.4 : 0),
        z: p.z + (axisZ ? 0 : dir * 3.4),
        heading: axisZ ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2),
        axisZ, dir, speed: 7 + Math.random() * 8, max: 9 + Math.random() * 7,
        target: null, stuck: 0
      };
      this.pickTarget(car);
      this.meshes.body.setColorAt(i, new THREE.Color(TRAFFIC_COLORS[i % TRAFFIC_COLORS.length]));
      this.cars.push(car);
    }
    this.meshes.body.instanceColor.needsUpdate = true;
    this.sync(0, null);
  }

  pickTarget(car) {
    const s = this.city.nearestStreet(car.axisZ ? car.x : car.z);
    if (car.axisZ) {
      let z = s + car.dir * 90;
      if (z < CITY_MIN + 30 || z > CITY_MAX - 30) { car.dir *= -1; z = s + car.dir * 90; }
      car.target = { x: s + car.dir * 3.4, z };
    } else {
      let x = s + car.dir * 90;
      if (x < CITY_MIN + 30 || x > CITY_MAX - 30) { car.dir *= -1; x = s + car.dir * 90; }
      car.target = { x, z: s + car.dir * 3.4 };
    }
  }

  sync(dt, player) {
    const m = this.matrix;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (dt > 0) {
        if (!c.target) this.pickTarget(c);
        const dx = c.target.x - c.x, dz = c.target.z - c.z;
        const dist = Math.hypot(dx, dz);
        const want = Math.atan2(dx, dz);
        let diff = want - c.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        c.heading += clamp(diff, -1.9 * dt, 1.9 * dt);

        let targetSpeed = c.max;
        // slow at intersections
        const nearIntersection = Math.abs(this.city.nearestStreet(c.axisZ ? c.z : c.x) - (c.axisZ ? c.z : c.x)) < 14;
        if (nearIntersection) targetSpeed = c.max * 0.72;
        if (player) {
          const pdx = player.pos.x - c.x, pdz = player.pos.z - c.z;
          const ahead = pdx * Math.sin(c.heading) + pdz * Math.cos(c.heading);
          const side = Math.abs(pdx * Math.cos(c.heading) - pdz * Math.sin(c.heading));
          if (ahead > 0 && ahead < 12 && side < 2.6) targetSpeed = Math.max(0, (ahead - 3) * 1.6);
        }
        c.speed += clamp(targetSpeed - c.speed, -14 * dt, 7 * dt);
        c.x += Math.sin(c.heading) * c.speed * dt;
        c.z += Math.cos(c.heading) * c.speed * dt;
        if (dist < 9) {
          this.pickTarget(c);
        }
        if (dist < 1.5) c.stuck += dt; else c.stuck = 0;
        if (c.stuck > 3) { this.pickTarget(c); c.stuck = 0; }
      }
      this.quat.setFromAxisAngle(this.up, c.heading);
      m.compose(new THREE.Vector3(c.x, 0, c.z), this.quat, this.scale);
      this.meshes.body.setMatrixAt(i, m);
      this.meshes.glass.setMatrixAt(i, m);
      this.meshes.wheels.setMatrixAt(i, m);
      this.meshes.head.setMatrixAt(i, m);
      this.meshes.tail.setMatrixAt(i, m);
    }
    for (const mesh of Object.values(this.meshes)) mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt, player, night) {
    this.sync(dt, player);
    this.headMat.emissiveIntensity = 0.4 + night * 2.2;
    this.tailMat.emissiveIntensity = 0.5 + night * 1.4;
  }
}

const CITY_MIN = -720, CITY_MAX = 720;
