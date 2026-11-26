// Seeded random numbers: every world feature comes from one fixed seed, so the
// terrain, rings, trees and clouds are identical on every load.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 2D value noise on a seeded grid, for rolling hills.
export function makeNoise2D(seed, cell) {
  const rand = mulberry32(seed);
  const grid = new Map();
  function cellValue(ix, iz) {
    const key = ix + ':' + iz;
    let v = grid.get(key);
    if (v === undefined) { v = rand() * 2 - 1; grid.set(key, v); }
    return v;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  return function noise(x, z) {
    const gx = x / cell, gz = z / cell;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = smooth(gx - ix), fz = smooth(gz - iz);
    const a = cellValue(ix, iz), b = cellValue(ix + 1, iz);
    const c = cellValue(ix, iz + 1), d = cellValue(ix + 1, iz + 1);
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
  };
}
