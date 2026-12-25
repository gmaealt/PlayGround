import * as THREE from 'three';
import { Environment } from './world/environment.js';
import { City, CITY, districtAt } from './world/city.js';
import { Car, Traffic } from './entities/cars.js';
import { Player } from './entities/player.js';
import { Pedestrians } from './entities/pedestrians.js';
import { Police } from './entities/police.js';
import { FX } from './gameplay/fx.js';
import { Missions } from './gameplay/missions.js';
import { AudioSystem } from './audio/audio.js';
import { HUD } from './ui/hud.js';
import { PostFX } from './fx/post.js';
import { Input } from './input.js';

const clamp = THREE.MathUtils.clamp;
const $ = id => document.getElementById(id);
const isMobile = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const state = {
  started: false, paused: false, cash: 4200, wanted: 0, heat: 0,
  health: 100, armor: 0, ammo: 12, reload: 0, shootCd: 0, lastShot: 0,
  respawn: 0, respawnMode: null, timeSinceDamage: 0,
  skidAcc: 0, smokeAcc: 0, missionMarker: null, prevFlash: 0,
  lastWantedToast: 0, slip: 0, throttle: 0, enteredAt: 0
};

let renderer, scene, camera, postfx, env, city, traffic, peds, police, player, car, fx, missions, hud, input, audio;
let inVehicle = true;
let lastMode = 'car';
const cam = { yaw: 0, pitch: 0.17, idle: 0, pos: new THREE.Vector3(660, 4, 230), look: new THREE.Vector3() };
const bootFill = $('boot-fill');
const bootMsg = $('boot-msg');

function nextFrame() { return new Promise(r => requestAnimationFrame(() => r())); }
function progress(p, msg) {
  if (bootFill) bootFill.style.width = p + '%';
  if (bootMsg && msg) bootMsg.textContent = msg;
}

async function init() {
  progress(8, 'Starting engine…');
  await nextFrame();

  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  const gl = renderer.getContext();
  const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName = dbgInfo ? gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) : '';
  window.__gpu = gpuName;
  const params = new URLSearchParams(location.search);
  const flags = params;
  const lowPower = params.has('fast') || /swiftshader|llvmpipe|software/i.test(gpuName);
  window.__lowPower = lowPower;
  const prParam = Number(params.get('pr'));
  const pixelRatio = prParam > 0 ? prParam : lowPower ? 0.75 : Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = !flags.has('noshadow');
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.classList.add('webgl');
  $('app').prepend(renderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.12, 7000);

  progress(18, 'Raising the sun over the Atlantic…');
  await nextFrame();
  env = new Environment(scene, renderer, { lowPower, noPmrem: flags.has('noenv'), envInterval: lowPower ? 30 : 4, waterSeg: params.has('lowwater') ? 60 : undefined });
  if (flags.has('noshadowupdate')) renderer.shadowMap.autoUpdate = false;
  env.time = 17.88;
  env.timeSpeed = 0.0035;
  env.setTime(17.88);
  env.sun.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
  if (flags.has('nowater')) env.water.visible = false;
  if (flags.has('nosky')) env.sky.visible = false;

  progress(34, 'Building Vice City…');
  await nextFrame();
  city = new City(scene, env);

  progress(58, 'Lighting the boulevards…');
  await nextFrame();
  traffic = new Traffic(scene, city, isMobile ? 16 : 26);
  peds = new Pedestrians(scene, city, isMobile ? 12 : 20);
  police = new Police(scene, city, env);
  if (flags.has('notraffic')) for (const m of Object.values(traffic.meshes)) m.visible = false;
  if (flags.has('nopeds')) for (const m of peds.meshes) m.visible = false;
  if (flags.has('nocity')) city.group.visible = false;

  progress(72, 'Polishing the paint…');
  await nextFrame();
  player = new Player(scene, 678, 250);
  car = new Car(scene, { x: 678.4, z: 250, heading: 0, color: 0xff4a1e });
  if (flags.has('nocar')) car.group.visible = false;
  fx = new FX(scene);
  missions = new Missions(scene, city);
  hud = new HUD(city);
  input = new Input(renderer.domElement);
  audio = new AudioSystem();

  progress(90, 'Warming up shaders…');
  await nextFrame();
  try {
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
    else renderer.compile(scene, camera);
  } catch { /* shader precompile is best-effort */ }
  progress(96, 'Tuning radio frequencies…');
  await nextFrame();
  postfx = new PostFX(renderer, scene, camera, { lowPower, noPost: flags.has('nopost'), noBloom: flags.has('nobloom') });
  window.__game = {
    renderer, scene, camera, postfx, env, city, traffic, peds, police, player, car, fx, missions, hud, audio, input, state, cam,
    setVehicle, startGame, get inVehicle() { return inVehicle; }
  };

  inVehicle = true;
  player.setVisible(false);
  player.pos.copy(car.pos);
  cam.yaw = car.heading;
  cam.pitch = 0.17;

  hud.setCash(state.cash);
  hud.setBars(state.health, state.armor);
  hud.setAmmo(state.ammo);
  hud.setStars(0);
  hud.setRadio(audio.stationName, audio.trackName);

  police.onBust = () => { if (!inVehicle) triggerRespawn('BUSTED'); };

  window.addEventListener('resize', onResize);

  $('start-btn').addEventListener('click', startGame);
  $('resume-btn').addEventListener('click', resumeGame);
  $('pause-btn').addEventListener('click', (e) => { e.stopPropagation(); togglePause(true); });

  window.__frameTimes = [];
  progress(100, 'Ready');
  await nextFrame();
  $('boot').classList.add('fade');
  setTimeout(() => $('boot').remove(), 900);
  last = performance.now();
  requestAnimationFrame(frame);
}

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  postfx?.setSize(w, h);
}

/* ---------------- state changes ---------------- */
function startGame() {
  if (state.started) return;
  state.started = true;
  audio.init();
  audio.ui();
  $('menu').classList.add('fade');
  setTimeout(() => $('menu').classList.add('hidden'), 500);
  hud.show(true);
  if (input.hasTouch) $('touch').classList.remove('hidden');
  hud.setRadio(audio.stationName, audio.trackName);
  hud.toast('WELCOME TO LEONIDA', 'Ocean Drive · Vice Beach', 3600);
  cam.yaw = car.heading;
  cam.pitch = 0.17;
  cam.idle = 0;
  state.enteredAt = performance.now();
  if (!input.hasTouch) input.requestLock();
}

function togglePause(force) {
  if (!state.started) return;
  const next = force === undefined ? !state.paused : force;
  if (next === state.paused) return;
  state.paused = next;
  $('pause').classList.toggle('hidden', !state.paused);
  if (state.paused) {
    input.exitLock();
    input.keys.clear();
    input.fire = false;
    $('p-district').textContent = districtAt(player.pos.x, player.pos.z);
    $('p-cash').textContent = '$' + Math.floor(state.cash).toLocaleString('en-US');
    $('p-wanted').textContent = state.wanted > 0 ? '★'.repeat(Math.ceil(state.wanted)) : 'CLEAN';
    audio.setSiren(0);
  } else {
    if (!input.hasTouch) input.requestLock();
  }
}

function resumeGame() { togglePause(false); }

function addWanted(n) {
  if (state.respawn > 0) return;
  const before = Math.ceil(state.wanted);
  state.wanted = Math.min(5, state.wanted + n);
  state.heat = 0;
  const after = Math.ceil(state.wanted);
  if (after > before) {
    hud.setStars(after);
    const now = performance.now();
    if (after >= 1 && now - state.lastWantedToast > 3500) {
      state.lastWantedToast = now;
      hud.toast('WANTED', after >= 4 ? 'Every unit in Vice Beach is responding' : 'LPD units are on your trail', 2200);
    }
  }
}

function hurt(amount) {
  if (state.respawn > 0 || state.paused) return;
  state.health -= amount;
  state.timeSinceDamage = 0;
  hud.damageHit();
  if (state.health <= 0) {
    state.health = 0;
    triggerRespawn('WASTED');
  }
}

function triggerRespawn(mode) {
  if (state.respawn > 0) return;
  state.respawn = 2.8;
  state.respawnMode = mode;
  hud.toast(mode, mode === 'WASTED' ? 'Vice Beach Medical Center' : 'Leonida Police Department', 2600);
  state.wanted = 0;
  state.heat = 0;
  hud.setStars(0);
  police.despawnAll();
  state.cash = Math.floor(state.cash * 0.9);
  hud.setCash(state.cash);
  hud.setObjective('');
  state.missionMarker = null;
  audio.impact(1);
  fx.shake = 1.3;
}

function finishRespawn() {
  const mode = state.respawnMode;
  state.respawn = 0;
  state.health = 100;
  state.armor = 45;
  state.ammo = 12;
  state.reload = 0;
  state.wanted = 0;
  state.heat = 0;
  peds.alert(player.pos, 50);
  if (mode === 'WASTED') {
    car.reset(678.4, 250, 0);
    setVehicle(true);
    cam.yaw = car.heading;
    cam.pitch = 0.17;
  } else {
    car.reset(678.4, 300, 0);
    setVehicle(false);
    player.teleport(711, 256, 0);
    cam.yaw = 0;
    cam.pitch = 0.14;
  }
  cam.pos.set(player.pos.x, 4, player.pos.z - 8);
  hud.toast('BACK ON THE STREETS', mode === 'WASTED' ? 'Health restored · $' + Math.floor(state.cash).toLocaleString('en-US') + ' in the bank' : 'Released with a fine', 2800);
}

function setVehicle(v) {
  inVehicle = v;
  player.setVisible(!v);
  if (v) {
    player.pos.copy(car.pos);
    player.vel.copy(car.vel);
    player.heading = car.heading;
  }
  cam.snap = true;
}

/* ---------------- combat ---------------- */
function playerForward() { return new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading)); }

function raySphere(o, d, cx, cy, cz, r) {
  const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const c = ox * ox + oy * oy + oz * oz - r * r;
  if (c > 0 && b > 0) return null;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0.01 ? t : null;
}

function rayAABB(o, d, b, maxT) {
  let tmin = 0.001, tmax = maxT;
  if (Math.abs(d.x) < 1e-7) { if (o.x < b.minX || o.x > b.maxX) return null; }
  else { let t1 = (b.minX - o.x) / d.x, t2 = (b.maxX - o.x) / d.x; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return null; }
  if (Math.abs(d.y) < 1e-7) { if (o.y < 0 || o.y > b.h + 0.3) return null; }
  else { let t1 = (0 - o.y) / d.y, t2 = (b.h + 0.26 - o.y) / d.y; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return null; }
  if (Math.abs(d.z) < 1e-7) { if (o.z < b.minZ || o.z > b.maxZ) return null; }
  else { let t1 = (b.minZ - o.z) / d.z, t2 = (b.maxZ - o.z) / d.z; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return null; }
  return tmin;
}

function raycastWorld(origin, dir, maxDist) {
  let best = { t: maxDist, type: null };
  if (dir.y < -1e-4) {
    const t = -origin.y / dir.y;
    if (t > 0 && t < best.t) best = { t, type: 'ground' };
  }
  for (const b of city.buildings) {
    const t = rayAABB(origin, dir, b, best.t);
    if (t !== null && t < best.t) best = { t, type: 'building' };
  }
  for (const p of peds.peds) {
    if (p.state === 'down') continue;
    const t = raySphere(origin, dir, p.x, 1.06, p.z, 0.74);
    if (t !== null && t < best.t) best = { t, type: 'ped', ped: p };
  }
  for (const cop of police.cops) {
    const t = raySphere(origin, dir, cop.car.pos.x, 0.85, cop.car.pos.z, 2.35);
    if (t !== null && t < best.t) best = { t, type: 'police', cop };
  }
  for (const c of traffic.cars) {
    const t = raySphere(origin, dir, c.x, 0.85, c.z, 2.3);
    if (t !== null && t < best.t) best = { t, type: 'traffic', car: c };
  }
  return best;
}

function shoot() {
  if (state.reload > 0 || state.shootCd > 0) return;
  if (state.ammo <= 0) {
    state.reload = 1.25;
    audio.ui();
    return;
  }
  state.ammo--;
  hud.setAmmo(state.ammo);
  state.shootCd = 0.16;
  state.lastShot = 0.3;
  player.shoot();
  audio.gunshot();
  fx.shake = Math.max(fx.shake, 0.14);

  const origin = camera.position.clone();
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.x += (Math.random() - 0.5) * 0.018;
  dir.y += (Math.random() - 0.5) * 0.018;
  dir.z += (Math.random() - 0.5) * 0.018;
  dir.normalize();
  const hit = raycastWorld(origin, dir, 160);
  const end = origin.clone().addScaledVector(dir, hit.t);
  const f = playerForward();
  const right = new THREE.Vector3(Math.cos(player.heading), 0, -Math.sin(player.heading));
  const muzzle = new THREE.Vector3(
    player.pos.x + f.x * 0.62 + right.x * 0.16,
    1.36 + player.jumpY,
    player.pos.z + f.z * 0.62 + right.z * 0.16
  );
  fx.tracer(muzzle, end);
  fx.muzzle(muzzle);

  const back = { x: -dir.x, y: dir.y > 0 ? 0.2 : 0.9, z: -dir.z };
  if (hit.type === 'ped') {
    if (peds.hit(hit.ped)) {
      addWanted(2);
      fx.dust(end, 6, [0.55, 0.08, 0.08], 0.8, 0.7, 2.5);
      fx.sparks(end, back, 4, 0.5);
    }
  } else if (hit.type === 'police') {
    const cop = hit.cop;
    cop.car.health -= 38;
    fx.sparks(end, back, 10, 0.8);
    addWanted(1);
    if (cop.car.health <= 0) {
      fx.explosion(cop.car.pos.clone().setY(0.4));
      audio.impact(1);
      hud.toast('POLICE VEHICLE DESTROYED', '', 1800);
      scene.remove(cop.car.group);
      police.cops = police.cops.filter(c => c !== cop);
      addWanted(1);
    }
  } else if (hit.type === 'traffic') {
    fx.sparks(end, back, 7, 0.8);
    fx.dust(end, 2, [0.4, 0.4, 0.42], 0.8, 0.6, 1.5);
    const c = hit.car;
    if (c.speed > 1) c.speed = 1;
    c.max = 1;
  } else if (hit.type) {
    fx.sparks(end, back, 6, 0.7);
    if (hit.type === 'building') fx.dust(end, 2, [0.55, 0.52, 0.48], 0.7, 0.6, 1.2);
  }

  const witnessed = peds.peds.some(p => p.state === 'walk' && Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 38);
  if (witnessed) addWanted(0.75);
  peds.alert(player.pos, 46);
  for (const c of traffic.cars) {
    if (Math.hypot(c.x - player.pos.x, c.z - player.pos.z) < 26) c.max = Math.max(c.max, 13);
  }
}

/* Drive-by: LMB / FIRE while in a vehicle. Auto-aims at the nearest cop
   (when wanted) or pedestrian inside the camera cone, otherwise fires ahead. */
function shootFromCar() {
  state.ammo--;
  hud.setAmmo(state.ammo);
  state.shootCd = 0.14;
  state.lastShot = 0.3;
  audio.gunshot();
  fx.shake = Math.max(fx.shake, 0.1);

  const origin = new THREE.Vector3(car.pos.x, 1.25, car.pos.z);
  const aim = new THREE.Vector3(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
  let best = null, bestScore = 1e9;
  const consider = (x, y, z, type, obj) => {
    const dx = x - origin.x, dz = z - origin.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.5 || d > 62) return;
    const dot = (dx * aim.x + dz * aim.z) / d;
    if (dot < 0.42) return;
    const score = d - dot * 22;
    if (score < bestScore) { bestScore = score; best = { x, y, z, type, obj }; }
  };
  if (state.wanted > 0.2) {
    for (const cop of police.cops) if (!cop.leave) consider(cop.car.pos.x, 0.85, cop.car.pos.z, 'police', cop);
  } else {
    for (const p of peds.peds) if (p.state !== 'down') consider(p.x, 1.06, p.z, 'ped', p);
  }

  let dir;
  if (best) {
    dir = new THREE.Vector3(best.x - origin.x, best.y - origin.y, best.z - origin.z).normalize();
  } else {
    dir = new THREE.Vector3(aim.x, -0.012, aim.z).normalize();
  }
  const maxT = best ? 64 : 58;
  const hit = raycastWorld(origin, dir, maxT);
  const end = origin.clone().addScaledVector(dir, hit.t);

  const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
  const right = new THREE.Vector3(Math.cos(car.heading), 0, -Math.sin(car.heading));
  const side = dir.dot(right) >= 0 ? 1 : -1;
  const muzzle = new THREE.Vector3(car.pos.x, 1.2, car.pos.z).addScaledVector(fwd, 0.72).addScaledVector(right, side * 0.82);
  fx.tracer(muzzle, end);
  fx.muzzle(muzzle);

  const back = { x: -dir.x, y: 0.45, z: -dir.z };
  if (hit.type === 'ped') {
    if (peds.hit(hit.ped)) {
      addWanted(1.5);
      fx.dust(end, 6, [0.55, 0.08, 0.08], 0.8, 0.7, 2.4);
      fx.sparks(end, back, 4, 0.5);
    }
  } else if (hit.type === 'police') {
    const cop = hit.cop;
    cop.car.health -= 30;
    fx.sparks(end, back, 10, 0.8);
    addWanted(0.35);
    if (cop.car.health <= 0) {
      fx.explosion(cop.car.pos.clone().setY(0.4));
      audio.impact(1);
      hud.toast('POLICE VEHICLE DESTROYED', '', 1800);
      scene.remove(cop.car.group);
      police.cops = police.cops.filter(c => c !== cop);
      addWanted(1);
    }
  } else if (hit.type === 'traffic') {
    fx.sparks(end, back, 7, 0.8);
    fx.dust(end, 2, [0.4, 0.4, 0.42], 0.8, 0.6, 1.5);
    const c = hit.car;
    if (c.speed > 1) c.speed = 1;
    c.max = 1;
  } else if (hit.type === 'building') {
    fx.sparks(end, back, 6, 0.7);
    fx.dust(end, 2, [0.55, 0.52, 0.48], 0.7, 0.6, 1.2);
  } else if (hit.type === 'ground') {
    fx.sparks(end, back, 4, 0.5);
    fx.dust(end, 2, [0.5, 0.48, 0.45], 0.7, 0.5, 1.2);
  }

  const witnessed = peds.peds.some(p => p.state === 'walk' && Math.hypot(p.x - origin.x, p.z - origin.z) < 36);
  if (witnessed) addWanted(0.25);
  peds.alert(origin, 42);
}

/* ---------------- game tick ---------------- */
function handleGlobalKeys() {
  if (input.justPressed('Escape')) {
    if (state.paused) togglePause(false);
    else togglePause(true);
    return;
  }
  if (input.justPressed('KeyM')) {
    const m = audio.toggleMute();
    hud.toast(m ? 'AUDIO MUTED' : 'AUDIO ON', '', 1200);
  }
  if (input.justPressed('KeyR')) {
    const st = audio.nextStation();
    hud.setRadio(st.name, audio.trackName);
    hud.toast(st.name, st.genre, 2000);
    audio.ui();
  }
  if (input.justPressed('KeyT')) {
    env.time = (env.time + 1.25) % 24;
    hud.toast('TIME SHIFT', env.time > 18 || env.time < 5.5 ? 'Night falls on Leonida' : 'Golden hour', 1500);
  }
  if (input.justPressed('KeyG')) {
    const rainy = env.weather.target < 0.5;
    env.setWeather(rainy ? 1 : 0);
    hud.setRain(rainy);
    hud.toast(rainy ? 'TROPICAL STORM' : 'CLEARING UP', rainy ? 'Wet roads · reduced grip' : 'Skies opening', 1800);
  }
}

function updateDriving(dt) {
  const k = input;
  const throttleKey = k.down('KeyW', 'ArrowUp') || k.touchButtons.gas;
  const brakeKey = k.down('KeyS', 'ArrowDown') || k.touchButtons.brake;
  const steerKey = (k.down('KeyD', 'ArrowRight') ? 1 : 0) - (k.down('KeyA', 'ArrowLeft') ? 1 : 0);
  const stick = k.stick;
  let throttle = (throttleKey ? 1 : 0) + Math.max(0, -stick.y);
  let brake = (brakeKey ? 1 : 0) + Math.max(0, stick.y);
  let steer = clamp(steerKey + stick.x, -1, 1);
  throttle = clamp(throttle, 0, 1);
  brake = clamp(brake, 0, 1);
  if (throttle > 0 && brake > 0) brake = 0;
  const handbrake = k.down('Space');
  const boost = k.down('ShiftLeft', 'ShiftRight');
  state.throttle = throttle;

  const wet = env.weather.rain * 0.35;
  const prevVel = car.vel.clone();
  const impact = car.update(dt, { throttle, brake, steer, handbrake, boost }, city, env);

  // walls / bounds
  if (car.pos.x > 806) {
    car.pos.x = 806;
    if (car.vel.x > 0) { car.vel.x *= -0.25; fx.shake = Math.max(fx.shake, 0.6); audio.splash(); }
  }
  if (car.pos.x < -728) { car.pos.x = -728; car.vel.x = Math.abs(car.vel.x) * 0.2; }
  if (car.pos.z > 738) { car.pos.z = 738; if (car.vel.z > 0) car.vel.z *= -0.2; }
  if (car.pos.z < -738) { car.pos.z = -738; if (car.vel.z < 0) car.vel.z *= -0.2; }

  player.pos.set(car.pos.x, 0, car.pos.z);
  player.vel.copy(car.vel);
  player.heading = car.heading;

  // drift fx
  const right = new THREE.Vector3(Math.cos(car.heading), 0, -Math.sin(car.heading));
  const vR = car.vel.dot(right);
  const speed = car.speed;
  state.slip = Math.max(0, (Math.abs(vR) - 1.5) / 8) + (handbrake && speed > 7 ? 0.55 : 0) + wet * (speed > 15 ? 0.3 : 0);
  const drifting = (handbrake && speed > 5.5) || Math.abs(vR) > 2.6;
  if (drifting && speed > 4) {
    const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    const rearL = car.pos.clone().addScaledVector(fwd, -1.45).addScaledVector(right, -0.84);
    const rearR = car.pos.clone().addScaledVector(fwd, -1.45).addScaledVector(right, 0.84);
    state.skidAcc += speed * dt;
    if (state.skidAcc > 0.55) {
      state.skidAcc = 0;
      fx.skid(rearL.x, rearL.z, car.heading, 0.26, 0.9);
      fx.skid(rearR.x, rearR.z, car.heading, 0.26, 0.9);
    }
    state.smokeAcc += dt;
    if (state.smokeAcc > 0.04) {
      state.smokeAcc = 0;
      fx.tireSmoke(rearL, Math.min(1, Math.abs(vR) / 5));
      fx.tireSmoke(rearR, Math.min(1, Math.abs(vR) / 5));
    }
  }

  // building impact
  if (impact > 3) {
    const fwd = car.forward;
    const p = car.pos.clone().addScaledVector(fwd, 1.8); p.y = 0.6;
    fx.sparks(p, { x: -fwd.x, y: 0.6, z: -fwd.z }, Math.min(22, 5 + (impact | 0)), 0.9);
    fx.dust(p, 3, [0.5, 0.48, 0.45], 1.1, 0.9, 2);
    fx.shake = Math.max(fx.shake, Math.min(1.3, impact * 0.035));
    audio.impact(Math.min(1, impact / 22));
    if (impact > 6) hurt(impact * 0.22);
  }

  // traffic bumps
  for (const c of traffic.cars) {
    const dx = car.pos.x - c.x, dz = car.pos.z - c.z;
    const d = Math.hypot(dx, dz);
    if (d < 3.0 && d > 0.001) {
      const nx = dx / d, nz = dz / d;
      const overlap = 3.0 - d;
      car.pos.x += nx * overlap; car.pos.z += nz * overlap;
      const vn = car.vel.x * nx + car.vel.z * nz;
      const closing = -(vn);
      if (closing > 2.5) {
        car.vel.x -= nx * vn * 1.25;
        car.vel.z -= nz * vn * 1.25;
        const p = new THREE.Vector3(c.x + nx * 2, 0.7, c.z + nz * 2);
        fx.sparks(p, { x: nx, y: 0.5, z: nz }, 9, 0.8);
        audio.impact(Math.min(0.8, closing / 20));
        fx.shake = Math.max(fx.shake, Math.min(0.8, closing * 0.04));
        if (closing > 6) { hurt(closing * 0.22); addWanted(0.5); peds.alert(p, 25); }
      }
    }
  }

  // pedestrian hits
  for (const p of peds.peds) {
    if (p.state === 'down') continue;
    const d = Math.hypot(car.pos.x - p.x, car.pos.z - p.z);
    if (d < 2.4 && speed > 2.5) {
      peds.hit(p);
      addWanted(2.6);
      audio.impact(0.4);
      hurt(3);
      fx.dust(new THREE.Vector3(p.x, 0.5, p.z), 4, [0.5, 0.08, 0.08], 0.9, 0.8, 2);
      peds.alert(p, 30);
    }
  }

  // police ram
  for (const cop of police.cops) {
    if (cop.leave) continue;
    const dx = car.pos.x - cop.car.pos.x, dz = car.pos.z - cop.car.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 3.5 && d > 0.001) {
      const nx = dx / d, nz = dz / d;
      const overlap = 3.5 - d;
      car.pos.x += nx * overlap * 0.55; car.pos.z += nz * overlap * 0.55;
      cop.car.pos.x -= nx * overlap * 0.45; cop.car.pos.z -= nz * overlap * 0.45;
      const rel = Math.hypot(car.vel.x - cop.car.vel.x, car.vel.z - cop.car.vel.z);
      if (rel > 4) {
        car.vel.x += nx * rel * 0.35; car.vel.z += nz * rel * 0.35;
        fx.sparks(new THREE.Vector3((car.pos.x + cop.car.pos.x) / 2, 0.8, (car.pos.z + cop.car.pos.z) / 2), { x: nx, y: 0.6, z: nz }, 10, 0.9);
        audio.impact(0.7);
        fx.shake = Math.max(fx.shake, 0.5);
        hurt(Math.min(12, rel * 0.5));
      }
    }
  }

  // exit
  const stationary = speed < 6;
  if (input.justPressed('KeyF') && stationary) {
    const right = new THREE.Vector3(Math.cos(car.heading), 0, -Math.sin(car.heading));
    player.teleport(car.pos.x + right.x * 3.0, car.pos.z + right.z * 3.0, car.heading);
    city.collide(player.pos, 0.45);
    car.vel.multiplyScalar(0.15);
    setVehicle(false);
    cam.yaw = car.heading;
    cam.pitch = 0.13;
    cam.idle = 0;
    audio.ui();
  }

  // T toggles handled globally
  void prevVel;
}

function updateOnFoot(dt) {
  const k = input;
  const stick = k.stick;
  const fwdIn = (k.down('KeyW', 'ArrowUp') ? 1 : 0) - (k.down('KeyS', 'ArrowDown') ? 1 : 0) - stick.y;
  const rightIn = (k.down('KeyD', 'ArrowRight') ? 1 : 0) - (k.down('KeyA', 'ArrowLeft') ? 1 : 0) + stick.x;
  const len = Math.hypot(fwdIn, rightIn);
  const f = clamp(fwdIn, -1, 1), r = clamp(rightIn, -1, 1);
  const camF = new THREE.Vector3(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
  const camR = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
  const move = new THREE.Vector3().addScaledVector(camF, f).addScaledVector(camR, r);
  if (move.lengthSq() > 1) move.normalize();

  const sprint = k.down('ShiftLeft', 'ShiftRight') && !k.fire;
  const aiming = k.fire && state.reload <= 0;
  if (k.justPressed('Space') && player.onGround) {
    player.vy = 6.4;
    player.onGround = false;
  }

  // enter vehicle
  const distCar = Math.hypot(player.pos.x - car.pos.x, player.pos.z - car.pos.z);
  const canEnter = distCar < 5.2 && car.speed < 5;
  if (input.justPressed('KeyF') && canEnter) {
    setVehicle(true);
    cam.yaw = car.heading;
    cam.pitch = 0.17;
    cam.idle = 0;
    audio.ui();
    return;
  }
  hud.prompt(canEnter ? '<b>F</b> &nbsp;Drive' : '');

  // shooting
  state.shootCd = Math.max(0, state.shootCd - dt);
  state.lastShot = Math.max(0, state.lastShot - dt);
  if (state.reload > 0) {
    state.reload -= dt;
    hud.setAmmo(state.reload > 0 ? '···' : state.ammo);
    if (state.reload <= 0) {
      state.ammo = 12;
      hud.setAmmo(state.ammo);
    }
  } else if (aiming && state.lastShot <= 0.22) {
    shoot();
  }

  player.aimPitch = clamp(cam.pitch, -0.6, 0.8);
  player.update(dt, move, sprint, aiming, cam.yaw, city);
  hud.crosshair(aiming || state.lastShot > 0);

  // world bounds
  if (player.pos.x > 806) { player.pos.x = 806; audio.splash(); }
  if (player.pos.x < -728) player.pos.x = -728;
  if (player.pos.z > 738) player.pos.z = 738;
  if (player.pos.z < -738) player.pos.z = -738;
}

function updateWanted(dt, res) {
  if (state.wanted <= 0) {
    state.heat = 0;
    return;
  }
  const nearestDist = res.nearest ? Math.hypot(res.nearest.car.pos.x - player.pos.x, res.nearest.car.pos.z - player.pos.z) : 999;
  if (nearestDist < 55) {
    state.heat = 0;
  } else {
    state.heat += dt;
    if (state.heat > 12) {
      state.wanted = Math.max(0, state.wanted - dt * 0.32);
      hud.setStars(Math.ceil(state.wanted));
      if (state.wanted <= 0.01) {
        state.wanted = 0;
        hud.setStars(0);
        hud.toast('YOU LOST THE COPS', 'Heat cleared', 1900);
      }
    }
  }
}

function updateCamera(dt) {
  const look = input.lookDX, lookDy = input.lookDY;
  const sens = 0.0023;
  if (state.started && !state.paused) {
    cam.yaw += look * sens;
    cam.pitch = clamp(cam.pitch + lookDy * sens * 0.85, -0.38, 0.9);
    if (Math.abs(look) > 0.05 || Math.abs(lookDy) > 0.05) cam.idle = 0; else cam.idle += dt;
  }

  if (!state.started) {
    // cinematic orbit around the car on the title screen
    const t = performance.now() * 0.001;
    const yaw = 1.05 + Math.sin(t * 0.11) * 0.5;
    const target = new THREE.Vector3(car.pos.x, 1.15, car.pos.z);
    const dist = 7.2 + Math.sin(t * 0.17) * 0.5;
    camera.position.set(
      target.x - Math.sin(yaw) * dist,
      2.25 + Math.sin(t * 0.23) * 0.3,
      target.z - Math.cos(yaw) * dist
    );
    camera.lookAt(target.x, target.y + 0.1, target.z);
    camera.fov = 52;
    camera.updateProjectionMatrix();
    return;
  }

  if (state.paused) return;

  let target, dist, fov;
  const speed = car.speed;
  if (inVehicle) {
    if (cam.idle > 1.3 && speed > 3) {
      let diff = car.heading - cam.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cam.yaw += diff * Math.min(1, dt * (0.6 + speed * 0.045));
      cam.pitch += (0.16 - cam.pitch) * Math.min(1, dt * 0.7);
    }
    if (cam.pitch < -0.2) cam.pitch += (-0.2 - cam.pitch) * Math.min(1, dt * 4);
    const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    target = new THREE.Vector3(car.pos.x, 1.5, car.pos.z).addScaledVector(fwd, 1.1);
    dist = 7.5 + Math.min(4.2, speed * 0.05);
    fov = 61 + Math.min(13, speed * 0.24) + (car.boosting ? 5 : 0);
  } else {
    const aiming = input.fire && state.reload <= 0;
    const right = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    const shoulder = aiming ? 0.62 : 0.36;
    target = new THREE.Vector3(player.pos.x, 1.52 + player.jumpY, player.pos.z).addScaledVector(right, shoulder);
    dist = aiming ? 2.5 : 4.5;
    fov = aiming ? 50 : 60;
    cam.pitch = clamp(cam.pitch, -0.42, 0.7);
  }

  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const lookDir = new THREE.Vector3(Math.sin(cam.yaw) * cp, -sp, Math.cos(cam.yaw) * cp);
  const desired = target.clone().addScaledVector(lookDir, -dist);
  desired.y = Math.max(0.45, desired.y);

  // prevent clipping into buildings
  const finalPos = collideCamera(target, desired);

  const k = 1 - Math.exp(-dt * (inVehicle ? 9 : 15));
  if (lastMode !== (inVehicle ? 'car' : 'foot') || cam.snap) {
    cam.pos.copy(finalPos);
    lastMode = inVehicle ? 'car' : 'foot';
    cam.snap = false;
  } else {
    // keep distance consistent when camera is blocked
    cam.pos.lerp(finalPos, k);
    if (cam.pos.distanceTo(target) > dist + 0.5) cam.pos.copy(finalPos);
  }

  camera.position.copy(cam.pos);
  const shake = (fx.shake * 0.22) + (inVehicle ? Math.min(0.035, speed * 0.0006) : 0);
  if (shake > 0.001) {
    const t = performance.now() * 0.03;
    camera.position.x += Math.sin(t * 1.7) * shake;
    camera.position.y += Math.sin(t * 2.3 + 1.7) * shake * 0.7;
  }
  camera.lookAt(target.clone().addScaledVector(lookDir, 10));
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
}

function collideCamera(target, desired) {
  const delta = desired.clone().sub(target);
  const len = delta.length();
  if (len < 0.01) return desired.clone();
  const dir = delta.clone().divideScalar(len);
  let maxT = 1;
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = target.x + dir.x * len * t;
    const py = target.y + dir.y * len * t;
    const pz = target.z + dir.z * len * t;
    for (const b of city.buildings) {
      if (px > b.minX - 0.5 && px < b.maxX + 0.5 && pz > b.minZ - 0.5 && pz < b.maxZ + 0.5 && py < b.h + 0.9) {
        maxT = Math.max(0.1, (i - 1.4) / steps);
        i = steps + 1;
        break;
      }
    }
  }
  return target.clone().addScaledVector(dir, len * maxT);
}

/* ---------------- main loop ---------------- */
let last = 0;
const game = {
  get hud() { return hud; },
  get audio() { return audio; },
  addCash(n) { state.cash += n; hud.setCash(state.cash); },
  setMissionMarker(m) { state.missionMarker = m; }
};

let lastReal = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (window.__freeze) return;
  const real = performance.now();
  if (window.__frameTimes) { window.__frameTimes.push(real - lastReal); if (window.__frameTimes.length > 12) window.__frameTimes.shift(); }
  lastReal = real;
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;

  if (!state.started) {
    env.update(dt, car.pos, camera);
    city.update(dt, env.nightFactor, env.weather.rain);
    traffic.update(dt, { pos: car.pos, vel: car.vel }, env.nightFactor);
    peds.update(dt, { pos: car.pos, vel: car.vel });
    fx.update(dt);
    updateCamera(dt);
    postfx.render(dt, camera);
    input.endFrame();
    return;
  }

  if (!state.paused) {
    handleGlobalKeys();

    if (state.respawn > 0) {
      state.respawn -= dt;
      if (state.respawn <= 0) finishRespawn();
    } else if (inVehicle) {
      updateDriving(dt);
      hud.prompt('');
      hud.crosshair((input.fire && state.reload <= 0) || state.lastShot > 0);
    } else {
      updateOnFoot(dt);
    }

    // reload timer when in car
    if (inVehicle) {
      state.shootCd = Math.max(0, state.shootCd - dt);
      state.lastShot = Math.max(0, state.lastShot - dt);
      if (state.reload > 0) {
        state.reload -= dt;
        if (state.reload <= 0) { state.ammo = 12; hud.setAmmo(state.ammo); }
      }
      // auto reload when empty after a moment
      if (state.ammo <= 0 && state.reload <= 0) { state.reload = 0.9; }
      // drive-by
      if (input.fire && state.respawn <= 0 && state.reload <= 0 && state.shootCd <= 0 && state.ammo > 0) {
        shootFromCar();
      }
    } else if (state.ammo <= 0 && state.reload <= 0) {
      state.reload = 1.25;
      hud.setAmmo('···');
    }

    // world
    const res = police.update(dt, player, state.wanted, inVehicle);
    updateWanted(dt, res);
    audio.setSiren(res.siren || 0);

    peds.update(dt, player);
    traffic.update(dt, player, env.nightFactor);
    missions.update(dt, player.pos, game);
    fx.update(dt);
    env.update(dt, player.pos, camera);
    city.update(dt, env.nightFactor, env.weather.rain);

    if (env.flash > 0.85 && state.prevFlash <= 0.85) audio.thunder();
    state.prevFlash = env.flash;

    // health regen
    state.timeSinceDamage += dt;
    if (state.timeSinceDamage > 9 && state.health < 100 && state.respawn <= 0) {
      state.health = Math.min(100, state.health + dt * 5);
    }

    // audio
    const drivingAudio = inVehicle && state.respawn <= 0;
    audio.updateEngine(dt, {
      driving: drivingAudio, speed: car.speed, throttle: state.throttle,
      boosting: car.boosting, inCar: inVehicle, slip: state.slip, onFootSpeed: player.speed
    });

    // HUD
    hud.setCash(state.cash);
    hud.setBars(state.health, state.armor);
    hud.setClock(env.time);
    hud.setDistrict(districtAt(player.pos.x, player.pos.z));
    hud.setSpeed(car.mph, inVehicle);
    hud.setStars(Math.ceil(state.wanted - 0.001));
    hud.setRain(env.weather.target > 0.5);
    const active = player.pos;
    hud.drawRadar({
      x: active.x, z: active.z,
      heading: inVehicle ? car.heading : player.heading,
      yaw: cam.yaw,
      mission: state.missionMarker,
      cops: police.cops.filter(c => !c.leave).map(c => ({ x: c.car.pos.x, z: c.car.pos.z })),
      traffic: traffic.cars
    }, dt);

    updateCamera(dt);
  } else {
    if (input.justPressed('Escape')) togglePause(false);
    audio.updateEngine(dt, { driving: false, speed: 0, throttle: 0, boosting: false, inCar: true, slip: 0, onFootSpeed: 0 });
  }

  postfx.render(dt, camera);
  input.endFrame();
}

init().catch(err => {
  console.error(err);
  if (bootMsg) {
    bootMsg.textContent = 'Failed to start: ' + (err?.message || err);
    bootMsg.style.color = '#ff8fa3';
  }
});
