// Ridge Runner world: procedural terrain, river valley, runway, rings, trees
// and clouds — all derived from the fixed seed WORLD_SEED, so every load
// shows the same valley, the same runway and the same ring course.
import { mulberry32, makeNoise2D } from './rng.js';

export const WORLD_SEED = 20261126;
export const WATER_LEVEL = 6;
export const RUNWAY = { x: 0, z0: -160, z1: 160, halfWidth: 14, heading: 0 };

const noiseBig = makeNoise2D(WORLD_SEED, 420);
const noiseMid = makeNoise2D(WORLD_SEED + 7, 150);
const noiseSmall = makeNoise2D(WORLD_SEED + 13, 55);

// The river snakes north-south through the valley, west of the runway.
export function riverX(z) {
  return -260 + 90 * Math.sin(z * 0.0016 + 1.2) + 40 * Math.sin(z * 0.004 + 0.4);
}

export function rawHeight(x, z) {
  let h = 34 + 46 * noiseBig(x, z) + 22 * noiseMid(x, z) + 7 * noiseSmall(x, z);
  // Ridge line rising to the east and west edges of the map.
  const edge = Math.max(0, Math.abs(x) - 700) / 700;
  h += edge * edge * 130;
  // River valley carve.
  const dRiver = Math.abs(x - riverX(z));
  const carve = Math.max(0, 1 - dRiver / 130);
  h -= carve * carve * 30;
  return h;
}

// Flatten the ground around the runway so takeoffs and landings are fair.
export function terrainHeight(x, z) {
  const h = rawHeight(x, z);
  const dx = Math.abs(x - RUNWAY.x);
  const dz = z < RUNWAY.z0 ? RUNWAY.z0 - z : (z > RUNWAY.z1 ? z - RUNWAY.z1 : 0);
  const d = Math.sqrt(dx * dx + dz * dz);
  const blend = Math.max(0, Math.min(1, (d - 30) / 120));
  const flat = 9;
  return flat + (h - flat) * blend * blend * (3 - 2 * blend);
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && z >= RUNWAY.z0 && z <= RUNWAY.z1;
}

// Ring course for a mission: rings snake through the valley and over ridges.
export function buildRings(mission) {
  const rand = mulberry32(WORLD_SEED + mission * 101);
  const count = mission === 1 ? 6 : mission === 2 ? 8 : 10;
  const rings = [];
  let x = 0, z = 260;
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    if (mission === 2 && i > 0 && i < 6) {
      // Valley slalom: hug the river, low and tight.
      x = riverX(z) + side * (30 + rand() * 40);
    } else {
      x += side * (120 + rand() * 160);
      x = Math.max(-620, Math.min(620, x));
    }
    z += 260 + rand() * 160;
    const ground = terrainHeight(x, z);
    const alt = mission === 2 ? ground + 26 + rand() * 22 : ground + 55 + rand() * 70;
    rings.push({ x, y: Math.max(alt, ground + 20), z, radius: mission === 2 ? 15 : 18, passed: false });
  }
  // Final ring brings the pilot home, high over the runway threshold.
  rings.push({ x: 0, y: terrainHeight(0, -260) + 90, z: -260, radius: 20, passed: false, home: true });
  return rings;
}

export function buildTrees() {
  const rand = mulberry32(WORLD_SEED + 500);
  const trees = [];
  for (let i = 0; i < 420; i++) {
    const x = (rand() * 2 - 1) * 1500;
    const z = (rand() * 2 - 1) * 1700 + 200;
    if (onRunway(x, z)) continue;
    if (Math.abs(x - riverX(z)) < 26) continue;
    const h = terrainHeight(x, z);
    if (h < WATER_LEVEL + 1) continue;
    trees.push({ x, y: h, z, s: 7 + rand() * 8, hue: rand() });
  }
  return trees;
}

export function buildClouds() {
  const rand = mulberry32(WORLD_SEED + 900);
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    clouds.push({
      x: (rand() * 2 - 1) * 1800,
      y: 300 + rand() * 130,
      z: (rand() * 2 - 1) * 1800 + 300,
      s: 60 + rand() * 110,
    });
  }
  return clouds;
}

// Far mountain silhouette, drawn behind the terrain as a parallax ridge.
export function buildRidge() {
  const rand = mulberry32(WORLD_SEED + 77);
  const pts = [];
  for (let i = 0; i <= 72; i++) {
    pts.push({ a: (i / 72) * Math.PI * 2, h: 0.10 + rand() * 0.22 });
  }
  return pts;
}

export const TREES = buildTrees();
export const CLOUDS = buildClouds();
export const RIDGE = buildRidge();
