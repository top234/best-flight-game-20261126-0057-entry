// Ridge Runner flight model: arcade-leaning, throttle and turn discipline
// matter — speed builds with throttle, banking turns the nose, pitch trades
// speed for altitude, and below stall speed the wing gives up.
import { terrainHeight, onRunway, RUNWAY } from './world.js';

export const STALL_SPEED = 26;
export const MAX_SPEED = 92;
export const CRUISE_SPEED = 62;

export function newPlane(mission) {
  return {
    x: 0, y: terrainHeight(0, -120) + 1.4, z: -120,
    heading: 0, // forward = (sin h, cos h) in xz; 0 faces +z, down the runway
    pitch: 0, roll: 0,
    speed: 0, throttle: 0,
    fuel: 100, gear: true, flaps: false,
    airborne: false, crashed: false, landed: false,
    verticalSpeed: 0, score: 0, combo: 0, ringsHit: 0,
    time: 0, message: '', messageUntil: 0,
  };
}

// Takeoff faces north along the runway (heading 0 = +z, toward z1 end).
export function placeOnRunway(plane) {
  plane.x = 0; plane.z = -120; plane.y = terrainHeight(0, -120) + 1.4;
  plane.heading = 0; plane.pitch = 0; plane.roll = 0;
  plane.speed = 0; plane.airborne = false;
}

export function updatePlane(plane, input, dt, rings) {
  if (plane.crashed || plane.landed) return;
  plane.time += dt;

  // Throttle: W / Shift up, S / Ctrl down, clamped 0..1.
  if (input.throttleUp) plane.throttle = Math.min(1, plane.throttle + dt * 0.7);
  if (input.throttleDown) plane.throttle = Math.max(0, plane.throttle - dt * 0.9);
  if (input.brake) plane.throttle = Math.max(0, plane.throttle - dt * 1.6);

  // Pitch and roll ease toward the stick, so controls answer at every speed.
  const authority = 0.55 + 0.45 * Math.min(1, plane.speed / 60);
  const targetPitch = input.pitch * 0.42 * authority;
  const targetRoll = input.roll * 0.95;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 3.2);
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 2.6);

  // Banking turns the heading; pitch trades speed for climb.
  const turnRate = -Math.sin(plane.roll) * 0.55 * Math.min(1, plane.speed / 40 + 0.25);
  plane.heading += turnRate * dt;
  const targetSpeed = plane.throttle * MAX_SPEED;
  const accel = plane.airborne ? 9 : 13;
  plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * accel / 40);
  if (input.brake) plane.speed = Math.max(0, plane.speed - 22 * dt);

  const climb = Math.sin(plane.pitch) * plane.speed;
  const stalled = plane.airborne && plane.speed < STALL_SPEED;
  let vy = climb - (stalled ? 14 : 0) - (plane.speed < 8 ? 0 : 0);
  if (!plane.airborne && plane.speed > 34 && plane.pitch > 0.06) {
    plane.airborne = true;
    plane.message = 'AIRBORNE — fly the rings!'; plane.messageUntil = plane.time + 3;
  }
  if (!plane.airborne) vy = 0;

  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  plane.x += fx * plane.speed * dt;
  plane.z += fz * plane.speed * dt;
  plane.y += vy * dt;
  plane.verticalSpeed = vy;

  // Fuel burns with throttle; empty tanks end the sortie as a glide-down.
  plane.fuel = Math.max(0, plane.fuel - dt * (0.22 + plane.throttle * 0.55));
  if (plane.fuel <= 0 && plane.throttle > 0) plane.throttle = 0;

  const ground = terrainHeight(plane.x, plane.z);
  const clearance = plane.y - ground;

  // Ring capture: fly through the hoop within its radius.
  for (const ring of rings) {
    if (ring.passed) continue;
    const dx = plane.x - ring.x, dy = plane.y - ring.y, dz = plane.z - ring.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < ring.radius) {
      ring.passed = true;
      plane.ringsHit++;
      plane.combo++;
      const pts = 100 * plane.combo;
      plane.score += pts;
      plane.message = 'RING! +' + pts + (plane.combo > 1 ? '  COMBO x' + plane.combo : '');
      plane.messageUntil = plane.time + 2.5;
      plane.fuel = Math.min(100, plane.fuel + 4);
    }
  }

  // Ground contact.
  if (clearance <= 1.4) {
    plane.y = ground + 1.4;
    if (!plane.airborne && onRunway(plane.x, plane.z)) {
      // Rolling on the runway: safe while slow, or a landing if returning.
      if (plane.speed < 46 && Math.abs(plane.pitch) < 0.2 && plane.ringsHit > 0) {
        plane.landed = true;
        const bonus = 500 + Math.round(plane.fuel) * 3;
        plane.score += bonus;
        plane.message = 'LANDED! Bonus +' + bonus;
        plane.messageUntil = plane.time + 6;
      }
      if (plane.speed < 3 && plane.ringsHit === 0) plane.speed = 0;
    } else if (plane.airborne) {
      const gentle = Math.abs(vy) < 5 && plane.speed < 40 && Math.abs(plane.roll) < 0.35;
      if (gentle && onRunway(plane.x, plane.z)) {
        plane.airborne = false;
        plane.landed = plane.ringsHit > 0;
        if (plane.landed) {
          const bonus = 500 + Math.round(plane.fuel) * 3;
          plane.score += bonus;
          plane.message = 'LANDED! Bonus +' + bonus;
          plane.messageUntil = plane.time + 6;
        }
      } else {
        plane.crashed = true;
        plane.message = 'CRASHED — terrain strike';
        plane.messageUntil = plane.time + 6;
      }
    }
    if (plane.crashed) plane.speed = 0;
  }

  // Leaving the valley ends the sortie.
  if (Math.abs(plane.x) > 1900 || Math.abs(plane.z) > 2100) {
    plane.crashed = true;
    plane.message = 'LOST — you left the valley';
    plane.messageUntil = plane.time + 6;
  }
  if (plane.fuel <= 0 && plane.airborne && clearance <= 1.4) {
    plane.crashed = true;
    plane.message = 'OUT OF FUEL';
    plane.messageUntil = plane.time + 6;
  }
}

export function nextRing(rings) {
  return rings.find((r) => !r.passed) || null;
}

export function runwayInfo() { return RUNWAY; }
