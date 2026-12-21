import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  asphaltTexture, pavementTexture, sandTexture, facadeSet, frondTexture,
  glowTexture, neonTexture, neonVerticalTexture
} from '../util/textures.js';

export const CITY = {
  minX: -720, maxX: 700, minZ: -720, maxZ: 720,
  streetGap: 90, roadWidth: 14, block: 76, sidewalk: 5,
  beachStart: 700, sandStart: 720, shore: 810
};

const STREETS = [];
for (let x = -675; x <= 675; x += 90) STREETS.push(x);

const SIGN_NAMES = ['OCEAN', 'PALMS', 'VICE', 'HOTEL', 'CLUB', 'SUNSET', 'MARLIN', 'NEON', 'FLAMINGO', 'TIDES', 'CORAL', 'STARLITE', 'EL DORADO', 'BREAKWATER', 'MIRAGE'];
const SIGN_COLORS = ['#ff4fa3', '#4fe3ff', '#ffb347', '#ff6b4a', '#b47bff', '#5dffb0'];

function rnd(a, b) { return a + Math.random() * (b - a); }
function pick(a) { return a[(Math.random() * a.length) | 0]; }

export function districtAt(x, z) {
  if (x > 250) return 'VICE BEACH';
  if (x < -150 && z < 80) return 'DOWNTOWN';
  if (x < -150) return 'LITTLE HAVANA';
  if (z > 300) return 'CORAL HEIGHTS';
  return 'MIDTOWN';
}

export class City {
  constructor(scene, env) {
    this.scene = scene;
    this.env = env;
    this.buildings = [];
    this.blocks = [];
    this.streetsX = STREETS;
    this.streetsZ = STREETS;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.neonSigns = [];
    this.lampGlow = null;
    this.pools = null;
    this.emissiveMats = [];
    this.wetMats = [];
    this.palms = [];
    this.lightPoints = [];
    this.build();
  }

  /* ---------- geometry helpers ---------- */
  facadeGeo(w, h, d, uScale = 16, vScale = 18) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const su = Math.max(w, d) / uScale;
    const sv = h / vScale;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    return g;
  }

  merge(list) {
    if (!list.length) return null;
    const g = mergeGeometries(list, false);
    list.forEach(x => x.dispose());
    return g;
  }

  addMerged(list, mat, { cast = true, receive = true } = {}) {
    const g = this.merge(list);
    if (!g) return null;
    const m = new THREE.Mesh(g, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    m.frustumCulled = false;
    this.group.add(m);
    return m;
  }

  /* ---------- build ---------- */
  build() {
    const facades = {};
    for (const k of ['deco', 'glass', 'concrete', 'brick', 'pink', 'mint', 'coral', 'navy']) {
      const t = facadeSet(k);
      const isGlass = k === 'glass';
      const mat = new THREE.MeshStandardMaterial({
        map: t.map,
        emissiveMap: t.emissive,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.05,
        roughness: isGlass ? 0.18 : 0.72,
        metalness: isGlass ? 0.55 : 0.04,
        envMapIntensity: isGlass ? 1.5 : 0.6
      });
      mat.userData.facade = true;
      facades[k] = mat;
      this.emissiveMats.push(mat);
      this.wetMats.push(mat);
    }
    this.facadeMats = facades;

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.92, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xded3c4, roughness: 0.75 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.5, metalness: 0.75 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x2c5a2a, roughness: 0.95 });
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTexture(), roughness: 0.62, metalness: 0.12, envMapIntensity: 0.9
    });
    roadMat.map.repeat.set(46, 46);
    this.roadMat = roadMat;
    this.wetMats.push(roadMat);

    const pavementMat = new THREE.MeshStandardMaterial({ map: pavementTexture(), roughness: 0.82, metalness: 0.02 });
    this.pavementMat = pavementMat;
    const sandMat = new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 0.95 });
    this.sandMat = sandMat;

    const buckets = {};
    for (const k of Object.keys(facades)) buckets[k] = [];
    const roofs = [], trims = [], metals = [], grasses = [], lanes = [], crosswalks = [], walks = [];

    /* ground */
    const groundGeo = new THREE.PlaneGeometry(4200, 4200);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: 0x1a1d18, roughness: 1 }));
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    this.group.add(ground);

    // asphalt slab under the whole city
    const asphaltGeo = new THREE.PlaneGeometry(CITY.maxX - CITY.minX + 60, CITY.maxZ - CITY.minZ + 60);
    asphaltGeo.rotateX(-Math.PI / 2);
    const asphalt = new THREE.Mesh(asphaltGeo, roadMat);
    asphalt.position.set((CITY.minX + CITY.maxX) / 2, 0, 0);
    asphalt.receiveShadow = true;
    this.group.add(asphalt);

    // beach sand
    const sandGeo = new THREE.PlaneGeometry(CITY.shore - CITY.sandStart + 8, CITY.maxZ - CITY.minZ + 200);
    sandGeo.rotateX(-Math.PI / 2);
    const sand = new THREE.Mesh(sandGeo, sandMat);
    sand.position.set((CITY.sandStart + CITY.shore) / 2, -0.02, 0);
    sand.receiveShadow = true;
    this.group.add(sand);
    sandMat.map.repeat.set(10, 60);

    // promenade / boardwalk
    const promGeo = new THREE.BoxGeometry(CITY.sandStart - CITY.beachStart, 0.22, CITY.maxZ - CITY.minZ + 120);
    const prom = new THREE.Mesh(promGeo, pavementMat);
    prom.position.set((CITY.beachStart + CITY.sandStart) / 2, 0.11, 0);
    prom.receiveShadow = true;
    this.group.add(prom);

    // seawall
    const wallGeo = new THREE.BoxGeometry(1.2, 1.4, CITY.maxZ - CITY.minZ + 120);
    const wall = new THREE.Mesh(wallGeo, new THREE.MeshStandardMaterial({ color: 0x9d968a, roughness: 0.9 }));
    wall.position.set(CITY.sandStart - 0.6, 0.55, 0);
    wall.receiveShadow = true;
    this.group.add(wall);

    /* blocks */
    let palmIndex = 0;
    for (let i = 0; i < STREETS.length - 1; i++) {
      for (let j = 0; j < STREETS.length - 1; j++) {
        const cx = (STREETS[i] + STREETS[i + 1]) / 2;
        const cz = (STREETS[j] + STREETS[j + 1]) / 2;
        const size = STREETS[i + 1] - STREETS[i] - CITY.roadWidth;
        const dist = districtAt(cx, cz);
        const isPark = Math.random() < 0.075 || (dist === 'VICE BEACH' && Math.random() < 0.16);
        const isLot = !isPark && Math.random() < 0.1;

        // sidewalk slab
        const sw = new THREE.BoxGeometry(size, 0.26, size);
        const uv = sw.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (size / 6.5), uv.getY(k) * (size / 6.5));
        sw.translate(cx, 0.13, cz);
        walks.push(sw);

        this.blocks.push({ x: cx, z: cz, w: size, d: size, park: isPark, lot: isLot, district: dist });

        if (isPark) {
          const g = new THREE.PlaneGeometry(size - 8, size - 8);
          g.rotateX(-Math.PI / 2);
          g.translate(cx, 0.28, cz);
          grasses.push(g);
          const n = 5 + (Math.random() * 4 | 0);
          for (let k = 0; k < n; k++) {
            this.palms.push({
              x: cx + rnd(-size / 2 + 8, size / 2 - 8),
              z: cz + rnd(-size / 2 + 8, size / 2 - 8),
              s: rnd(0.85, 1.3), rot: Math.random() * Math.PI * 2
            });
          }
          // path
          const path = new THREE.PlaneGeometry(4, size - 10);
          path.rotateX(-Math.PI / 2);
          path.translate(cx, 0.3, cz);
          lanes.push(path);
          continue;
        }

        if (isLot) {
          this.addParkedCars(cx, cz, size);
          continue;
        }

        // building lots
        const lots = this.splitBlock(cx, cz, size - 10, dist);
        for (const lot of lots) {
          this.addBuilding(lot, dist, buckets, roofs, trims, metals, facades);
        }
      }
    }

    /* street lights, palms along promenade & streets */
    this.buildStreetFurniture(walks, metals);

    // promenade palms + beach palms
    for (let z = CITY.minZ + 12; z < CITY.maxZ; z += 19) {
      this.palms.push({ x: CITY.beachStart + 8 + rnd(-1.5, 1.5), z: z + rnd(-3, 3), s: rnd(1.0, 1.45), rot: Math.random() * 6.28 });
      if (Math.random() < 0.65) this.palms.push({ x: rnd(745, 795), z: z + rnd(-7, 7), s: rnd(0.9, 1.4), rot: Math.random() * 6.28 });
    }

    /* beach props */
    this.buildBeach();

    /* lane markings */
    this.buildMarkings(lanes, crosswalks);

    /* merge all */
    for (const k of Object.keys(buckets)) this.addMerged(buckets[k], facades[k]);
    this.addMerged(roofs, roofMat);
    this.addMerged(trims, trimMat);
    this.addMerged(metals, metalMat);
    this.addMerged(grasses, grassMat);
    this.addMerged(walks, pavementMat);
    this.addMerged(lanes, new THREE.MeshStandardMaterial({ color: 0xd8d4c6, roughness: 0.7, emissive: 0x2a2620, emissiveIntensity: 0.2 }));
    this.addMerged(crosswalks, new THREE.MeshStandardMaterial({ color: 0xcfcabd, roughness: 0.75 }));

    this.buildPalms();
    this.buildNeon();
    this.buildLampGlow();
    this.buildSkyline();
    this.buildPier();
  }

  splitBlock(cx, cz, size, district) {
    const lots = [];
    const tall = district === 'DOWNTOWN';
    const beach = district === 'VICE BEACH';
    const r = Math.random();
    if (tall) {
      const n = r < 0.5 ? 1 : 2;
      if (n === 1) lots.push({ x: cx, z: cz, w: size, d: size });
      else if (Math.random() < 0.5) {
        lots.push({ x: cx, z: cz - size / 4, w: size, d: size / 2 - 1 });
        lots.push({ x: cx, z: cz + size / 4, w: size, d: size / 2 - 1 });
      } else {
        lots.push({ x: cx - size / 4, z: cz, w: size / 2 - 1, d: size });
        lots.push({ x: cx + size / 4, z: cz, w: size / 2 - 1, d: size });
      }
    } else if (beach) {
      const n = r < 0.55 ? 2 : 3;
      if (n === 2) {
        lots.push({ x: cx - size / 4, z: cz, w: size / 2 - 2, d: size * 0.82 });
        lots.push({ x: cx + size / 4, z: cz, w: size / 2 - 2, d: size * 0.82 });
      } else {
        lots.push({ x: cx, z: cz - size / 3, w: size * 0.9, d: size / 3 - 2 });
        lots.push({ x: cx - size / 4, z: cz + size / 4, w: size / 2 - 2, d: size / 2 - 2 });
        lots.push({ x: cx + size / 4, z: cz + size / 4, w: size / 2 - 2, d: size / 2 - 2 });
      }
    } else {
      if (r < 0.4) lots.push({ x: cx, z: cz, w: size, d: size });
      else if (r < 0.7) {
        lots.push({ x: cx - size / 4, z: cz, w: size / 2 - 2, d: size });
        lots.push({ x: cx + size / 4, z: cz, w: size / 2 - 2, d: size });
      } else {
        lots.push({ x: cx - size / 4, z: cz - size / 4, w: size / 2 - 2, d: size / 2 - 2 });
        lots.push({ x: cx + size / 4, z: cz - size / 4, w: size / 2 - 2, d: size / 2 - 2 });
        lots.push({ x: cx, z: cz + size / 3, w: size * 0.9, d: size / 3 - 2 });
      }
    }
    return lots;
  }

  addBuilding(lot, district, buckets, roofs, trims, metals, facades) {
    const beach = district === 'VICE BEACH';
    const downtown = district === 'DOWNTOWN';
    let kind;
    if (downtown) kind = Math.random() < 0.6 ? 'glass' : 'navy';
    else if (beach) kind = pick(['pink', 'mint', 'coral', 'deco']);
    else if (district === 'LITTLE HAVANA') kind = pick(['brick', 'concrete', 'coral', 'deco']);
    else kind = pick(['concrete', 'brick', 'deco', 'navy']);

    const w = Math.max(8, lot.w - rnd(1, 5));
    const d = Math.max(8, lot.d - rnd(1, 5));
    const floors = downtown ? (10 + Math.random() * 22 | 0) : beach ? (3 + Math.random() * 6 | 0) : (3 + Math.random() * 9 | 0);
    const floorH = 3.4;
    const h = floors * floorH;
    const x = lot.x, z = lot.z;

    const setBack = downtown && h > 60 && Math.random() < 0.55;
    const podiumH = setBack ? h * rnd(0.25, 0.4) : h;
    const podiumW = setBack ? w : w;
    const podiumD = setBack ? d : d;

    const g1 = this.facadeGeo(podiumW, podiumH, podiumD);
    g1.translate(x, 0.26 + podiumH / 2, z);
    buckets[kind].push(g1);
    this.buildings.push({
      minX: x - podiumW / 2, maxX: x + podiumW / 2,
      minZ: z - podiumD / 2, maxZ: z + podiumD / 2,
      h: podiumH, kind, district
    });

    if (setBack) {
      const tw = w * rnd(0.58, 0.78), td = d * rnd(0.58, 0.78);
      const th = h - podiumH;
      const g2 = this.facadeGeo(tw, th, td);
      g2.translate(x, 0.26 + podiumH + th / 2, z);
      buckets[kind].push(g2);
      this.buildings[this.buildings.length - 1].h = h;
      // crown
      const crown = new THREE.BoxGeometry(tw * 0.5, 3, td * 0.5);
      crown.translate(x, 0.26 + h + 1.5, z);
      roofs.push(crown);
      if (Math.random() < 0.5) {
        const spire = new THREE.CylinderGeometry(0.18, 0.5, 12, 6);
        spire.translate(x, 0.26 + h + 9, z);
        metals.push(spire);
        this.addBlinker(x, 0.26 + h + 15, z);
      }
      // rooftop mechanicals
      for (let k = 0; k < 3; k++) {
        const ac = new THREE.BoxGeometry(rnd(2, 5), rnd(1, 2.4), rnd(2, 4));
        ac.translate(x + rnd(-tw / 3, tw / 3), 0.26 + h + 0.7, z + rnd(-td / 3, td / 3));
        roofs.push(ac);
      }
      return;
    }

    // roof slab
    const roof = new THREE.BoxGeometry(w + 0.4, 0.5, d + 0.4);
    roof.translate(x, 0.26 + h + 0.2, z);
    roofs.push(roof);

    // beach parapets, balconies and awnings
    if (beach) {
      const par = 0.9;
      const p1 = new THREE.BoxGeometry(w + 0.6, par, 0.35); p1.translate(x, 0.26 + h + par / 2, z + d / 2 + 0.1); trims.push(p1);
      const p2 = p1.clone(); p2.translate(0, 0, -d - 0.2); trims.push(p2);
      const p3 = new THREE.BoxGeometry(0.35, par, d + 0.6); p3.translate(x + w / 2 + 0.1, 0.26 + h + par / 2, z); trims.push(p3);
      const p4 = p3.clone(); p4.translate(-w - 0.2, 0, 0); trims.push(p4);

      const floorsN = Math.floor(h / floorH);
      for (let f = 1; f < floorsN; f++) {
        const slab = new THREE.BoxGeometry(1.6, 0.16, d * 0.8);
        slab.translate(x + w / 2 + 0.75, 0.26 + f * floorH, z);
        trims.push(slab);
      }
      // rooftop sign frame
      if (Math.random() < 0.3) {
        const frame = new THREE.BoxGeometry(0.3, 3.4, d * 0.6);
        frame.translate(x + w / 2 - 0.3, 0.26 + h + 2, z);
        metals.push(frame);
      }
    } else {
      // generic rooftop clutter
      const n = 1 + (Math.random() * 3 | 0);
      for (let k = 0; k < n; k++) {
        const ac = new THREE.BoxGeometry(rnd(1.5, 4), rnd(0.8, 2), rnd(1.5, 3.5));
        ac.translate(x + rnd(-w / 3, w / 3), 0.26 + h + 0.6, z + rnd(-d / 3, d / 3));
        roofs.push(ac);
      }
      if (Math.random() < 0.22) {
        const tank = new THREE.CylinderGeometry(1.5, 1.5, 3, 10);
        tank.translate(x + rnd(-w / 4, w / 4), 0.26 + h + 2, z + rnd(-d / 4, d / 4));
        metals.push(tank);
        const legs = new THREE.CylinderGeometry(0.12, 0.12, 1.4, 5);
        legs.translate(x, 0.26 + h + 0.7, z);
        metals.push(legs);
      }
    }

    // storefront band on the street side
    if (Math.random() < 0.6) {
      const band = new THREE.BoxGeometry(w * 0.9, 3.2, 0.3);
      band.translate(x, 0.26 + 1.6, z + d / 2 + 0.05);
      metals.push(band);
    }
  }

  addBlinker(x, y, z) {
    this.lightPoints.push({ x, y, z, color: 0xff2222, size: 2.4, blink: true });
  }

  addParkedCars(cx, cz, size) {
    const n = 5 + (Math.random() * 6 | 0);
    if (!this.parkedGeo) this.parkedGeo = this.makeSimpleCarGeo();
    if (!this.parked) {
      this.parked = new THREE.InstancedMesh(this.parkedGeo.body, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.5, envMapIntensity: 1.2 }), 400);
      this.parked.castShadow = true;
      this.parked.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(this.parked);
      this.parkedCount = 0;
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
    for (let k = 0; k < n; k++) {
      if (this.parkedCount >= 400) break;
      const ang = Math.random() < 0.5 ? 0 : Math.PI / 2;
      const px = cx + rnd(-size / 2 + 6, size / 2 - 6);
      const pz = cz + rnd(-size / 2 + 6, size / 2 - 6);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang + (Math.random() < 0.5 ? Math.PI : 0));
      m.compose(new THREE.Vector3(px, 0.26, pz), q, s);
      this.parked.setMatrixAt(this.parkedCount, m);
      this.parked.setColorAt(this.parkedCount, new THREE.Color(pick([0x1a1c22, 0xe8e4dc, 0x8a1f2a, 0x23445e, 0xc9a24a, 0x4a4f57, 0x2c6e5a])));
      this.parkedCount++;
    }
    this.parked.count = this.parkedCount;
    this.parked.instanceMatrix.needsUpdate = true;
    if (this.parked.instanceColor) this.parked.instanceColor.needsUpdate = true;
  }

  makeSimpleCarGeo() {
    const body = new THREE.BoxGeometry(1.9, 0.62, 4.4);
    body.translate(0, 0.55, 0);
    const cabin = new THREE.BoxGeometry(1.7, 0.55, 2.2);
    cabin.translate(0, 1.08, -0.2);
    const g = mergeGeometries([body, cabin]);
    return { body: g };
  }

  buildStreetFurniture(walks, metals) {
    // poles + arms merged, lamp heads instanced, glow points
    const poleList = [];
    const lampPositions = [];
    const offsets = [];
    for (const s of STREETS) {
      for (let t = CITY.minZ + 24; t < CITY.maxZ; t += 46) {
        offsets.push({ x: s + CITY.roadWidth / 2 + 1.1, z: t, dir: 1 });
        offsets.push({ x: s - CITY.roadWidth / 2 - 1.1, z: t + 23, dir: -1 });
      }
    }
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 7.2, 6);
    const armGeo = new THREE.BoxGeometry(2.2, 0.12, 0.12);
    const headGeo = new THREE.BoxGeometry(1.0, 0.18, 0.42);
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e22, roughness: 0.45, metalness: 0.8
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xfff0d0, emissive: 0xffc27a, emissiveIntensity: 0.4, roughness: 0.4
    });
    this.headMat = headMat;
    const poles = [], heads = [];
    let n = 0;
    for (const o of offsets) {
      if (n++ > 320) break;
      const p = poleGeo.clone();
      p.translate(o.x, 3.7, o.z);
      poles.push(p);
      const arm = armGeo.clone();
      arm.translate(o.x - o.dir * 1.1, 7.1, o.z);
      poles.push(arm);
      const head = headGeo.clone();
      head.translate(o.x - o.dir * 2.1, 7.0, o.z);
      heads.push(head);
      lampPositions.push({ x: o.x - o.dir * 2.1, y: 6.8, z: o.z });
    }
    const merged = mergeGeometries(poles);
    const pm = new THREE.Mesh(merged, lampMat);
    pm.castShadow = true; pm.frustumCulled = false;
    this.group.add(pm);
    const hm = new THREE.Mesh(mergeGeometries(heads), headMat);
    hm.frustumCulled = false;
    this.group.add(hm);
    this.lampPositions = lampPositions;

    // light pools on the ground
    const poolGeos = [];
    for (const p of lampPositions) {
      const g = new THREE.PlaneGeometry(26, 26);
      g.rotateX(-Math.PI / 2);
      g.translate(p.x, 0.06, p.z);
      poolGeos.push(g);
    }
    if (poolGeos.length) {
      const poolMat = new THREE.MeshBasicMaterial({
        map: glowTexture('rgb(255,190,110)'),
        transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending,
        depthWrite: false, color: 0xffc98a
      });
      this.pools = new THREE.Mesh(mergeGeometries(poolGeos), poolMat);
      this.pools.frustumCulled = false;
      this.group.add(this.pools);
    }
  }

  buildMarkings(lanes, crosswalks) {
    const dash = new THREE.PlaneGeometry(0.22, 4.2);
    dash.rotateX(-Math.PI / 2);
    for (const s of STREETS) {
      for (let z = CITY.minZ; z < CITY.maxZ; z += 12) {
        // skip intersections
        const near = STREETS.find(v => Math.abs(v - z) < CITY.roadWidth / 2 + 3);
        if (near !== undefined) continue;
        const g = dash.clone();
        g.translate(s, 0.045, z);
        lanes.push(g);
      }
      for (let x = CITY.minX; x < CITY.maxX; x += 12) {
        const near = STREETS.find(v => Math.abs(v - x) < CITY.roadWidth / 2 + 3);
        if (near !== undefined) continue;
        const g = dash.clone();
        g.rotateY(Math.PI / 2);
        g.translate(x, 0.045, s);
        lanes.push(g);
      }
    }
    // crosswalk stripes
    const stripe = new THREE.PlaneGeometry(0.55, 4.6);
    stripe.rotateX(-Math.PI / 2);
    for (const sx of STREETS) {
      for (const sz of STREETS) {
        for (let side = 0; side < 4; side++) {
          for (let k = -2; k <= 2; k++) {
            const g = stripe.clone();
            if (side < 2) {
              g.translate(sx + k * 1.6, 0.05, sz + (side === 0 ? 8.2 : -8.2));
            } else {
              g.rotateY(Math.PI / 2);
              g.translate(sx + (side === 2 ? 8.2 : -8.2), 0.05, sz + k * 1.6);
            }
            crosswalks.push(g);
          }
        }
      }
    }
  }

  buildPalms() {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5a42, roughness: 0.92 });
    const frondMat = new THREE.MeshStandardMaterial({
      map: frondTexture(), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide,
      roughness: 0.7, color: 0x7aa85a
    });
    const trunk = new THREE.CylinderGeometry(0.22, 0.42, 8.5, 7, 6);
    const pos = trunk.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) + 4.25;
      pos.setX(i, pos.getX(i) + Math.pow(y / 8.5, 2.2) * 1.9);
    }
    trunk.computeVertexNormals();
    trunk.translate(0, 4.25, 0);

    const fronds = [];
    for (let i = 0; i < 10; i++) {
      const g = new THREE.PlaneGeometry(4.4, 1.35, 4, 1);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k);
        p.setZ(k, Math.sin((x + 2.2) / 4.4 * Math.PI) * 0.25 - Math.pow((x + 2.2) / 4.4, 2) * 1.4);
      }
      g.rotateX(-Math.PI / 2.1);
      g.rotateY((i / 10) * Math.PI * 2 + Math.random() * 0.3);
      g.translate(1.9, 8.4 + (i % 2) * 0.25, 0);
      fronds.push(g);
    }
    const crown = mergeGeometries(fronds);

    const n = this.palms.length;
    const trunks = new THREE.InstancedMesh(trunk, trunkMat, n);
    const crowns = new THREE.InstancedMesh(crown, frondMat, n);
    trunks.castShadow = true; crowns.castShadow = true;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const p = this.palms[i];
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot);
      s.setScalar(p.s);
      m.compose(new THREE.Vector3(p.x, 0.24, p.z), q, s);
      trunks.setMatrixAt(i, m);
      crowns.setMatrixAt(i, m);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    trunks.frustumCulled = false; crowns.frustumCulled = false;
    this.group.add(trunks, crowns);
  }

  buildBeach() {
    // lifeguard towers
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xe4d7bd, roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xe0607a, roughness: 0.7 });
    for (const z of [-420, -90, 230, 540]) {
      const g = new THREE.Group();
      const hut = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 3.4), woodMat);
      hut.position.y = 2.6;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 4.2), roofMat);
      roof.position.y = 3.95;
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 0.22), woodMat);
      leg1.position.set(-1.4, 1.3, -1.4);
      const leg2 = leg1.clone(); leg2.position.set(1.4, 1.3, -1.4);
      const leg3 = leg1.clone(); leg3.position.set(-1.4, 1.3, 1.4);
      const leg4 = leg1.clone(); leg4.position.set(1.4, 1.3, 1.4);
      g.add(hut, roof, leg1, leg2, leg3, leg4);
      g.position.set(768, 0, z);
      g.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
      this.group.add(g);
      this.lightPoints.push({ x: 768, y: 4.3, z, color: 0xffd9a0, size: 1.4 });
    }
    // umbrellas
    const cols = [0xff5f8f, 0xffc247, 0x4fd6e8, 0xff8a4a, 0x9c7bff];
    const umbGeo = new THREE.ConeGeometry(1.9, 0.7, 12, 1, true);
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5);
    for (let i = 0; i < 26; i++) {
      const x = rnd(735, 790), z = rnd(-680, 680);
      const mat = new THREE.MeshStandardMaterial({ color: pick(cols), roughness: 0.8, side: THREE.DoubleSide });
      const u = new THREE.Mesh(umbGeo, mat);
      u.position.set(x, 2.2, z);
      const p = new THREE.Mesh(poleGeo, woodMat);
      p.position.set(x, 1.1, z);
      u.castShadow = p.castShadow = true;
      this.group.add(u, p);
    }
  }

  buildNeon() {
    const candidates = this.buildings.filter(b => b.district === 'VICE BEACH' || b.district === 'DOWNTOWN' || b.district === 'MIDTOWN');
    const chosen = [];
    for (let i = 0; i < candidates.length && chosen.length < 26; i += Math.max(1, (candidates.length / 40) | 0)) {
      chosen.push(candidates[i]);
    }
    let idx = 0;
    for (const b of chosen) {
      const name = SIGN_NAMES[idx % SIGN_NAMES.length];
      const color = SIGN_COLORS[idx % SIGN_COLORS.length];
      const vertical = Math.random() < 0.35;
      const tex = vertical ? neonVerticalTexture(name, color) : neonTexture(name, color);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, toneMapped: false, side: THREE.DoubleSide,
        depthWrite: false
      });
      const h = vertical ? 11 : 3.2;
      const w = vertical ? 2.6 : 10;
      const geo = new THREE.PlaneGeometry(w, h);
      const mesh = new THREE.Mesh(geo, mat);
      const onBeach = b.district === 'VICE BEACH';
      if (onBeach) {
        mesh.position.set(b.maxX + 0.25, Math.min(b.h * 0.72, 14) + 3, (b.minZ + b.maxZ) / 2);
        mesh.rotation.y = Math.PI / 2;
      } else {
        mesh.position.set((b.minX + b.maxX) / 2, Math.min(b.h * 0.6, 26) + 4, b.maxZ + 0.25);
      }
      this.group.add(mesh);
      this.neonSigns.push({ mesh, mat, base: 1 });
      // glow behind sign
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture('rgb(255,90,170)'), color: new THREE.Color(color),
        transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      gl.scale.set(w * 1.9, h * 2.2, 1);
      gl.position.copy(mesh.position);
      this.group.add(gl);
      idx++;
    }
  }

  buildLampGlow() {
    // one Points cloud for all warm glows
    const pts = [];
    for (const p of this.lampPositions) pts.push(p.x, p.y, p.z);
    for (const p of this.lightPoints) pts.push(p.x, p.y, p.z);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.PointsMaterial({
      map: glowTexture('rgb(255,200,130)'), size: 5.2, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, color: 0xffc78a
    });
    this.lampGlow = new THREE.Points(g, mat);
    this.lampGlow.frustumCulled = false;
    this.group.add(this.lampGlow);
  }

  buildSkyline() {
    // distant island silhouettes across the bay
    const mat = new THREE.MeshStandardMaterial({ color: 0x232a3a, roughness: 1 });
    const list = [];
    for (let i = 0; i < 70; i++) {
      const h = rnd(20, 120);
      const g = new THREE.BoxGeometry(rnd(14, 40), h, rnd(14, 40));
      g.translate(rnd(1500, 2500), h / 2, rnd(-900, 900));
      list.push(g);
    }
    const m = new THREE.Mesh(mergeGeometries(list), mat);
    m.frustumCulled = false;
    this.group.add(m);
  }

  buildPier() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6e5a45, roughness: 0.9 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(190, 0.6, 12), wood);
    deck.position.set(CITY.shore + 80, 2.2, 330);
    deck.receiveShadow = true;
    g.add(deck);
    for (let x = CITY.shore + 4; x < CITY.shore + 170; x += 14) {
      for (const dz of [-5, 5]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 8, 6), wood);
        post.position.set(x, -1, 330 + dz);
        g.add(post);
      }
    }
    // ferris wheel
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0xd8dce4, roughness: 0.4, metalness: 0.7, emissive: 0x442244, emissiveIntensity: 0.3 });
    const wheel = new THREE.Group();
    wheel.position.set(CITY.shore + 150, 24, 330);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(19, 0.45, 8, 60), wheelMat);
    wheel.add(rim);
    for (let i = 0; i < 16; i++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 38, 4), wheelMat);
      spoke.rotation.z = (i / 16) * Math.PI * 2;
      wheel.add(spoke);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.2), new THREE.MeshStandardMaterial({
        color: [0xff5f8f, 0xffc247, 0x4fd6e8, 0xff8a4a][i % 4], emissive: 0xff8844, emissiveIntensity: 0.5, roughness: 0.5
      }));
      cab.position.set(Math.cos(i / 16 * Math.PI * 2) * 19, Math.sin(i / 16 * Math.PI * 2) * 19, 0);
      wheel.add(cab);
    }
    const legMat = new THREE.MeshStandardMaterial({ color: 0x8a8f99, metalness: 0.6, roughness: 0.4 });
    const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 30, 6), legMat);
    l1.position.set(0, -11, -4); l1.rotation.x = 0.24;
    const l2 = l1.clone(); l2.position.z = 4; l2.rotation.x = -0.24;
    wheel.add(l1, l2);
    wheel.rotation.y = Math.PI / 2;
    this.ferris = wheel;
    g.add(wheel);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.group.add(g);
  }

  /* ---------- runtime ---------- */
  update(dt, night, rain) {
    const n = Math.max(0, Math.min(1, night));
    for (const m of this.emissiveMats) m.emissiveIntensity = 0.04 + n * 1.5;
    if (this.headMat) this.headMat.emissiveIntensity = 0.3 + n * 2.4;
    if (this.pools) this.pools.material.opacity = n * 0.24;
    if (this.lampGlow) this.lampGlow.material.opacity = n * 0.75;
    for (const s of this.neonSigns) {
      const flick = 0.82 + Math.sin(performance.now() * 0.004 + s.mesh.position.x) * 0.06;
      s.mat.opacity = 0.85 + n * 0.15;
      s.mat.color.setScalar(flick);
    }
    const wet = rain * 0.7;
    if (this.roadMat) {
      this.roadMat.roughness = 0.62 - wet * 0.45;
      this.roadMat.metalness = 0.12 + wet * 0.35;
      this.roadMat.envMapIntensity = 0.9 + wet * 1.2;
    }
    if (this.pavementMat) this.pavementMat.roughness = 0.82 - wet * 0.4;
    if (this.ferris) this.ferris.rotation.z += dt * 0.05;
  }

  collide(pos, radius) {
    let hit = null;
    for (const b of this.buildings) {
      const nx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const nz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - nx, dz = pos.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        const d = Math.sqrt(d2) || 0.001;
        const push = radius - d;
        if (d2 < 1e-6) {
          // inside: push toward nearest face
          const left = pos.x - b.minX, right = b.maxX - pos.x;
          const up = pos.z - b.minZ, down = b.maxZ - pos.z;
          const m = Math.min(left, right, up, down);
          if (m === left) pos.x = b.minX - radius;
          else if (m === right) pos.x = b.maxX + radius;
          else if (m === up) pos.z = b.minZ - radius;
          else pos.z = b.maxZ + radius;
          hit = { nx: 0, nz: 0, force: 1 };
        } else {
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
          hit = { nx: dx / d, nz: dz / d, force: push };
        }
      }
    }
    return hit;
  }

  isOnRoad(x, z) {
    for (const s of STREETS) {
      if (Math.abs(x - s) < CITY.roadWidth / 2) return true;
      if (Math.abs(z - s) < CITY.roadWidth / 2) return true;
    }
    return false;
  }

  nearestStreet(v) {
    let best = STREETS[0];
    for (const s of STREETS) if (Math.abs(s - v) < Math.abs(best - v)) best = s;
    return best;
  }

  randomRoadPoint() {
    const x = pick(STREETS) + rnd(-4, 4);
    const z = rnd(CITY.minZ + 40, CITY.maxZ - 40);
    return { x, z, axis: 'z' };
  }

  startTransform() {
    return {
      car: { x: 340, z: 20, heading: Math.PI * 0.5 },
      player: { x: 352, z: 34 }
    };
  }
}
