import * as THREE from 'three';
import { noiseTexture } from '../util/textures.js';

const skyVert = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w; // keep at far plane
}`;

const skyFrag = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 uSunDir;
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunColor;
uniform float uNight;
uniform float uTime;
uniform float uCloud;
uniform float uSunI;
uniform int uOct;
uniform float uCloudDetail;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float hash3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p, int oct){
  float v = 0.0, a = 0.5;
  for(int i=0;i<5;i++){ if(i >= oct) break; v += a*noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  float hz = pow(1.0 - clamp(h, 0.0, 1.0), 2.4);

  vec3 col = mix(uTop, uHorizon, hz);
  col = mix(col, uGround, smoothstep(0.0, -0.18, h));

  float sd = dot(d, uSunDir);
  // atmospheric glow around the sun
  float glow = pow(max(sd, 0.0), 7.0);
  float halo = pow(max(sd, 0.0), 1.7);
  col += uSunColor * (glow * 1.15 + halo * 0.16) * uSunI;

  // sun disc with limb
  float disc = smoothstep(0.99955, 0.99985, sd);
  col += uSunColor * disc * 6.0 * uSunI;

  // clouds
  if (h > 0.0) {
    vec2 cp = d.xz / (h + 0.12) * 0.55;
    cp += vec2(uTime * 0.004, uTime * 0.0022);
    float c1 = fbm(cp * 1.1, uOct);
    float c2 = fbm(cp * 2.6 + 13.0, uOct) * uCloudDetail;
    float cl = smoothstep(0.48, 0.82, c1 * 0.7 + c2 * 0.4) * smoothstep(0.0, 0.16, h);
    cl *= uCloud;
    vec3 lit = mix(uHorizon * 1.25, uSunColor * 1.4, clamp(glow * 1.6 + 0.15, 0.0, 1.0));
    vec3 shadow = mix(uTop * 0.55, uHorizon * 0.55, 0.5);
    col = mix(col, mix(shadow, lit, smoothstep(0.2, 0.9, c1)), cl * 0.92);
  }

  // stars
  if (uNight > 0.01 && h > 0.0) {
    vec3 sp = floor(d * 340.0);
    float s = hash3(sp);
    float star = smoothstep(0.9975, 1.0, s);
    float tw = 0.55 + 0.45 * sin(uTime * 2.2 + s * 90.0);
    col += vec3(0.85, 0.9, 1.0) * star * uNight * tw * smoothstep(0.02, 0.3, h) * 1.6;
  }

  // moon
  vec3 md = -uSunDir;
  float moon = smoothstep(0.9993, 0.9997, dot(d, md));
  col += vec3(0.85, 0.9, 1.0) * moon * uNight * 1.7;
  col += vec3(0.35, 0.45, 0.8) * pow(max(dot(d, md), 0.0), 90.0) * uNight * 0.25;

  // horizon haze
  col += uHorizon * pow(1.0 - abs(h), 14.0) * 0.22;
  gl_FragColor = vec4(col, 1.0);
}`;

const waterVert = /* glsl */`
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vCrest;

float wave(vec2 p, vec2 dir, float freq, float speed, float t){
  return sin(dot(p, dir) * freq + t * speed);
}

void main() {
  vec3 pos = position;
  vec2 p = pos.xy;
  float t = uTime;
  float h = 0.0;
  h += wave(p, normalize(vec2(1.0, 0.25)), 0.055, 1.35, t) * 0.55;
  h += wave(p, normalize(vec2(-0.3, 1.0)), 0.085, 1.9, t) * 0.34;
  h += wave(p, normalize(vec2(0.7, -0.6)), 0.17, 2.6, t) * 0.16;
  h += wave(p, normalize(vec2(1.0, 0.9)), 0.34, 3.4, t) * 0.075;
  h += wave(p, normalize(vec2(-0.8, 0.2)), 0.72, 4.8, t) * 0.035;

  // analytic-ish normals from finite differences of the same waves
  float e = 1.2;
  float hx = 0.0, hz = 0.0;
  vec2 px = p + vec2(e, 0.0), pz = p + vec2(0.0, e);
  hx += wave(px, normalize(vec2(1.0, 0.25)), 0.055, 1.35, t) * 0.55;
  hx += wave(px, normalize(vec2(-0.3, 1.0)), 0.085, 1.9, t) * 0.34;
  hx += wave(px, normalize(vec2(0.7, -0.6)), 0.17, 2.6, t) * 0.16;
  hx += wave(px, normalize(vec2(1.0, 0.9)), 0.34, 3.4, t) * 0.075;
  hz += wave(pz, normalize(vec2(1.0, 0.25)), 0.055, 1.35, t) * 0.55;
  hz += wave(pz, normalize(vec2(-0.3, 1.0)), 0.085, 1.9, t) * 0.34;
  hz += wave(pz, normalize(vec2(0.7, -0.6)), 0.17, 2.6, t) * 0.16;
  hz += wave(pz, normalize(vec2(1.0, 0.9)), 0.34, 3.4, t) * 0.075;

  pos.z += h;
  vCrest = h;

  vec3 n = normalize(vec3(-(hx - h) / e, 1.0, -(hz - h) / e));
  vNormalW = n;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const waterFrag = /* glsl */`
precision highp float;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vCrest;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform float uTime;
uniform float uNight;
uniform float uFogDensity;
uniform vec3 uFogColor;
uniform float uRain;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}

void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormalW);
  // micro ripples
  vec2 rp = vWorld.xz * 0.55 + vec2(uTime * 0.15, uTime * 0.11);
  float r1 = noise(rp) - 0.5;
  float r2 = noise(rp * 3.1 + 7.0) - 0.5;
  N = normalize(N + vec3(r1 * 0.12, 0.0, r2 * 0.12));

  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.6);
  fres = mix(0.04, 1.0, fres);

  vec3 R = reflect(-V, N);
  vec3 sky = mix(uSkyHorizon, uSkyTop, clamp(R.y * 1.6, 0.0, 1.0));

  float spec = pow(max(dot(R, uSunDir), 0.0), 380.0);
  float glint = pow(max(dot(R, uSunDir), 0.0), 28.0);

  vec3 col = mix(uDeep, uShallow, clamp(0.35 + vCrest * 0.5, 0.0, 1.0));
  col = mix(col, sky, fres * 0.92);
  col += uSunColor * spec * 9.0;
  col += uSunColor * glint * 0.16 * (1.0 - uNight * 0.7);

  // foam near the shoreline
  float shore = smoothstep(818.0, 790.0, vWorld.x);
  float foamN = noise(vWorld.xz * 0.35 + vec2(0.0, uTime * 0.5));
  float foam = shore * smoothstep(0.42, 0.85, foamN + shore * 0.35) * (1.0 - uNight * 0.5);
  col = mix(col, vec3(0.92, 0.95, 0.96), foam * 0.75);

  // rain ripples
  col += uRain * 0.03 * noise(vWorld.xz * 2.0 + uTime * 0.8);

  float dist = length(cameraPosition - vWorld);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}`;

export class Environment {
  constructor(scene, renderer, opts = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.opts = opts;
    const fast = !!opts.lowPower;
    this.envInterval = opts.envInterval ?? (fast ? 25 : 4);
    this.time = 19.1; // 0..24
    this.timeSpeed = 0.018; // hours per second (~22 min day)
    this.weather = { rain: 0, target: 0, cloud: 0.35, cloudTarget: 0.35 };
    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();
    this.envTimer = 0;
    this.flash = 0;
    this.nextLightning = 8 + Math.random() * 12;

    this.skyUniforms = {
      uSunDir: { value: new THREE.Vector3() },
      uTop: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGround: { value: new THREE.Color() },
      uSunColor: { value: new THREE.Color() },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uCloud: { value: 0.4 },
      uSunI: { value: 1 },
      uOct: { value: fast ? 3 : 5 },
      uCloudDetail: { value: fast ? 0.55 : 1 }
    };

    const skyGeo = new THREE.SphereGeometry(4200, 48, 32);
    this.sky = new THREE.Mesh(skyGeo, new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    }));
    this.sky.frustumCulled = false;
    scene.add(this.sky);

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 700;
    this.sun.shadow.camera.left = -170;
    this.sun.shadow.camera.right = 170;
    this.sun.shadow.camera.top = 170;
    this.sun.shadow.camera.bottom = -170;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(0x9db8ff, 0x2a1a22, 0.55);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0x3b4a6b, 0.35);
    scene.add(this.ambient);

    this.scene.fog = new THREE.FogExp2(0x2a2438, 0.0016);

    // water
    this.waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3() },
      uSunColor: { value: new THREE.Color() },
      uSkyTop: { value: new THREE.Color() },
      uSkyHorizon: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color(0x06222e) },
      uShallow: { value: new THREE.Color(0x1b6b74) },
      uNight: { value: 0 },
      uFogDensity: { value: 0.0016 },
      uFogColor: { value: new THREE.Color(0x2a2438) },
      uRain: { value: 0 }
    };
    const ws = opts.waterSeg ?? (fast ? 90 : 190);
    const waterGeo = new THREE.PlaneGeometry(2600, 2600, ws, ws);
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(waterGeo, new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      vertexShader: waterVert,
      fragmentShader: waterFrag
    }));
    water.position.set(810 + 1300, -0.55, 0);
    water.frustumCulled = false;
    scene.add(water);
    this.water = water;

    // environment reflection source
    this.envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false
    }));
    this.envScene.add(envSky);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 32), new THREE.MeshBasicMaterial({ color: 0x0c0d12 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -2;
    this.envScene.add(ground);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.envRT = null;
    this.envSceneReady = false;

    // rain
    this.rainCount = 2600;
    const positions = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 120;
      positions[i * 3 + 1] = Math.random() * 60;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 120;
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xaec9e8,
      size: 0.42,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
      map: this.streakTexture(),
      blending: THREE.AdditiveBlending
    });
    this.rain = new THREE.Points(rg, rainMat);
    this.rain.frustumCulled = false;
    scene.add(this.rain);

    this.update(0, new THREE.Vector3());
  }

  streakTexture() {
    const c = document.createElement('canvas');
    c.width = 8; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(2, 0, 4, 64);
    const t = new THREE.CanvasTexture(c);
    return t;
  }

  setTime(h) { this.time = ((h % 24) + 24) % 24; this.updateSky(0.1, null, true); }

  setWeather(rain) {
    this.weather.target = rain;
    this.weather.cloudTarget = 0.25 + rain * 0.7;
  }

  sunElevation() {
    const a = (this.time - 6) / 12 * Math.PI;
    return Math.sin(a) * 0.9;
  }

  updateSky(dt, camera, force) {
    const t = this.time;
    const a = (t - 6) / 12 * Math.PI;
    const elev = Math.sin(a);
    const sunDir = this.sunDir.set(-Math.cos(a) * 0.85, elev, Math.sin(a * 0.5) * 0.42 + 0.12).normalize();

    const day = THREE.MathUtils.smoothstep(elev, -0.16, 0.22);
    const night = 1 - THREE.MathUtils.smoothstep(elev, -0.22, 0.02);
    const golden = Math.max(0, 1 - Math.abs(elev) * 3.2) * THREE.MathUtils.smoothstep(elev, -0.25, 0.05);

    // palette
    const topDay = new THREE.Color(0x2f7fd8), topSet = new THREE.Color(0x3a2a6b), topNight = new THREE.Color(0x030617);
    const horDay = new THREE.Color(0xa8d4f0), horSet = new THREE.Color(0xff8a55), horNight = new THREE.Color(0x0d1230);
    const top = topNight.clone().lerp(topDay, day).lerp(topSet, golden * 0.55);
    const hor = horNight.clone().lerp(horDay, day).lerp(horSet, golden * 0.85);
    const sunCol = new THREE.Color(0xffe6c0).lerp(new THREE.Color(0xff5a2a), golden * 0.85).lerp(new THREE.Color(0x93b7ff), night * 0.9);

    this.skyUniforms.uSunDir.value.copy(sunDir);
    this.skyUniforms.uTop.value.copy(top);
    this.skyUniforms.uHorizon.value.copy(hor);
    this.skyUniforms.uGround.value.copy(hor.clone().multiplyScalar(0.32));
    this.skyUniforms.uSunColor.value.copy(sunCol);
    this.skyUniforms.uNight.value = night;
    this.skyUniforms.uCloud.value = this.weather.cloud;
    this.skyUniforms.uSunI.value = day * 1.1 + golden * 0.9 + 0.02;

    this.waterUniforms.uSunDir.value.copy(sunDir);
    this.waterUniforms.uSunColor.value.copy(sunCol);
    this.waterUniforms.uSkyTop.value.copy(top);
    this.waterUniforms.uSkyHorizon.value.copy(hor);
    this.waterUniforms.uNight.value = night;
    this.waterUniforms.uFogColor.value.copy(this.scene.fog.color);

    // lights
    const sunI = 0.15 + day * 3.4 + golden * 1.2;
    this.sun.intensity = sunI;
    this.sun.color.copy(sunCol);
    this.sun.position.copy(sunDir).multiplyScalar(280);
    this.hemi.intensity = 0.16 + day * 0.75 + golden * 0.25;
    this.hemi.color.copy(hor).lerp(new THREE.Color(0x9db8ff), 0.55);
    this.hemi.groundColor.set(0x241a24).multiplyScalar(0.5 + day);
    this.ambient.intensity = 0.12 + night * 0.22 + day * 0.18;
    this.ambient.color.set(0x35456b);

    const fogCol = hor.clone().lerp(top, 0.18).multiplyScalar(0.78 + day * 0.15);
    this.scene.fog.color.copy(fogCol);
    this.scene.fog.density = 0.0015 + this.weather.rain * 0.0016 + night * 0.0003;

    if (camera) this.sky.position.copy(camera.position);
    if (this.envSceneReady || force) this.scheduleEnv = true;
  }

  updateEnvironment() {
    try {
      if (this.envRT) this.envRT.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene, 0.02, 0.1, 300);
      this.scene.environment = this.envRT.texture;
    } catch (e) { /* ignore */ }
  }

  update(dt, playerPos, camera) {
    this.time = (this.time + dt * this.timeSpeed) % 24;
    this.skyUniforms.uTime.value += dt;
    this.waterUniforms.uTime.value += dt;
    this.weather.rain += (this.weather.target - this.weather.rain) * Math.min(1, dt * 0.35);
    this.weather.cloud += (this.weather.cloudTarget - this.weather.cloud) * Math.min(1, dt * 0.3);
    this.updateSky(dt, camera);
    this.envTimer += dt;
    if ((this.envTimer > this.envInterval || this.scheduleEnv) && !this.opts.noPmrem) {
      this.envTimer = 0;
      this.scheduleEnv = false;
      this.updateEnvironment();
    }

    this.sun.target.position.copy(playerPos);
    this._lightDir = this._lightDir || new THREE.Vector3();
    this._lightDir.copy(this.sunDir);
    this._lightDir.y = Math.max(0.22, this._lightDir.y);
    this._lightDir.normalize();
    this.sun.position.copy(playerPos).addScaledVector(this._lightDir, 260);

    // rain follows player
    this.rain.position.set(playerPos.x, 0, playerPos.z);
    this.rain.material.opacity = this.weather.rain * 0.55;
    if (this.weather.rain > 0.01) {
      const pos = this.rain.geometry.attributes.position;
      const arr = pos.array;
      const fall = 26 + this.weather.rain * 30;
      for (let i = 0; i < this.rainCount; i++) {
        arr[i * 3 + 1] -= dt * fall * (0.7 + (i % 7) * 0.08);
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3 + 1] = 55 + Math.random() * 20;
          arr[i * 3] = (Math.random() - 0.5) * 130;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 130;
        }
      }
      pos.needsUpdate = true;
      this.waterUniforms.uRain.value = this.weather.rain;
    }

    // lightning
    if (this.weather.rain > 0.55) {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) {
        this.nextLightning = 7 + Math.random() * 16;
        this.flash = 1;
      }
    }
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 3.5);
      const f = this.flash * this.flash;
      this.hemi.intensity += f * 5;
      this.ambient.intensity += f * 2.5;
      this.skyUniforms.uCloud.value = Math.min(1, this.weather.cloud + f);
    }
  }

  get nightFactor() {
    const elev = this.sunElevation();
    return 1 - THREE.MathUtils.smoothstep(elev, -0.24, 0.16);
  }

  get lightLevel() { return this.sun.intensity; }
}
