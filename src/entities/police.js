import * as THREE from 'three';
import { Car } from './cars.js';

const clamp = THREE.MathUtils.clamp;

export class Police {
  constructor(scene, city, env) {
    this.scene = scene;
    this.city = city;
    this.env = env;
    this.cops = [];
    this.spawnTimer = 0;
    this.leaving = 0;
    this.onBust = null;
    this.bustedCooldown = 0;
  }

  spawn(around) {
    const city = this.city;
    for (let tries = 0; tries < 24; tries++) {
      const axisZ = Math.random() < 0.5;
      const s = city.streetsX[(Math.random() * city.streetsX.length) | 0];
      const dist = 95 + Math.random() * 100;
      const ang = Math.random() * Math.PI * 2;
      const x = axisZ ? s + (Math.random() < 0.5 ? 3.4 : -3.4) : around.x + Math.cos(ang) * dist;
      const z = axisZ ? around.z + Math.sin(ang) * dist : s + (Math.random() < 0.5 ? 3.4 : -3.4);
      if (x < -700 || x > 690 || z < -700 || z > 700) continue;
      if (Math.hypot(x - around.x, z - around.z) < 70) continue;
      const heading = Math.atan2(around.x - x, around.z - z);
      const car = new Car(this.scene, { police: true, x, z, heading });
      this.cops.push({ car, stuck: 0, reverse: 0, leave: false, siren: Math.random() });
      return true;
    }
    return false;
  }

  despawnAll() {
    for (const c of this.cops) {
      this.scene.remove(c.car.group);
    }
    this.cops.length = 0;
  }

  update(dt, player, wanted, inVehicle) {
    this.bustedCooldown = Math.max(0, this.bustedCooldown - dt);
    const active = this.cops.filter(c => !c.leave);
    const targetCount = Math.min(4, wanted);

    if (active.length < targetCount) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 2.2;
        this.spawn(player.pos);
      }
    }

    const px = player.pos.x, pz = player.pos.z;
    let nearest = 999;
    let nearestCop = null;
    for (const cop of this.cops) {
      const car = cop.car;
      const dx = px - car.pos.x, dz = pz - car.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < nearest) { nearest = dist; nearestCop = cop; }

      if (wanted <= 0) cop.leave = true;

      if (cop.leave) {
        // drive off, despawn when far
        const input = { throttle: 0.6, brake: 0, steer: 0, handbrake: false };
        const fwd = car.forward;
        if (dist < 70) {
          const away = Math.atan2(-dx, -dz);
          let diff = away - car.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          input.steer = clamp(diff * 1.5, -1, 1);
        }
        car.update(dt, input, this.city, this.env);
        if (dist > 240) {
          this.scene.remove(car.group);
          cop.dead = true;
        }
        continue;
      }

      let desired = Math.atan2(dx, dz);
      // aim ahead of a moving player
      if (inVehicle) {
        const lead = Math.min(1.2, dist / 40);
        desired = Math.atan2(px + player.vel.x * lead - car.pos.x, pz + player.vel.z * lead - car.pos.z);
      }
      let diff = desired - car.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      let steer = clamp(diff * 1.9, -1, 1);
      let throttle = dist > 9 ? 1 : 0.25;
      let brake = dist < 6 ? 1 : 0;
      if (dist < 2.2) brake = 0.4;

      // unstuck logic
      if (car.speed < 1.2 && throttle > 0.5) cop.stuck += dt; else cop.stuck = Math.max(0, cop.stuck - dt * 2);
      if (cop.stuck > 1.1) { cop.reverse = 1.1; cop.stuck = 0; }
      if (cop.reverse > 0) {
        cop.reverse -= dt;
        throttle = 0;
        brake = 0.8;
        steer = -Math.sign(diff || 1);
      }

      // steer around buildings using city collision feel
      car.update(dt, { throttle, brake, steer, handbrake: false }, this.city, this.env);

      // bust
      if (!inVehicle && dist < 6 && car.speed < 5.5 && this.bustedCooldown <= 0) {
        this.bustedCooldown = 8;
        this.onBust?.();
      }
    }
    this.cops = this.cops.filter(c => !c.dead);

    const sirenNear = nearestCop && !nearestCop.leave && nearest < 130 ? 1 - nearest / 130 : 0;
    return { siren: sirenNear, nearest: nearestCop && !nearestCop.leave ? nearestCop : null };
  }
}
