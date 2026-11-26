// Ridge Runner renderer: hand-rolled 3D projection on a 2D canvas, painter's
// algorithm, no libraries. Sky, ridge, terrain strips, runway, rings, trees,
// clouds, the aircraft and a full instrument panel are all drawn here.
import { terrainHeight, riverX, RUNWAY, TREES, CLOUDS, RIDGE, WATER_LEVEL } from './world.js';
import { nextRing } from './physics.js';

const SKY_TOP = '#2f6fb4', SKY_MID = '#7fb6e4', SKY_LOW = '#cfe8f7';
const FOG = '#b8d2e6';

function makeBasis(heading, pitch, roll) {
  const ch = Math.cos(heading), sh = Math.sin(heading);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  // Forward, right, up (right-handed, y up).
  let fx = sh * cp, fy = sp, fz = ch * cp;
  let rx = ch, ry = 0, rz = -sh;
  let ux = fy * rz - fz * ry, uy = fz * rx - fx * rz, uz = fx * ry - fy * rx;
  // Roll around the forward axis.
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const rx2 = rx * cr + ux * sr, ry2 = ry * cr + uy * sr, rz2 = rz * cr + uz * sr;
  const ux2 = ux * cr - rx * sr, uy2 = uy * cr - ry * sr, uz2 = uz * cr - rz * sr;
  return { f: [fx, fy, fz], r: [rx2, ry2, rz2], u: [ux2, uy2, uz2] };
}

export function makeCamera(plane, lookX, lookY, cockpit) {
  const heading = plane.heading + lookX;
  const pitch = plane.pitch * 0.6 + lookY * 0.4;
  const basis = makeBasis(heading, pitch, cockpit ? 0 : plane.roll);
  let cx = plane.x, cy = plane.y, cz = plane.z;
  if (!cockpit) {
    // Chase camera: behind and above the tail.
    cx -= Math.sin(plane.heading) * 15;
    cz -= Math.cos(plane.heading) * 15;
    cy += 4.5;
  } else {
    cy += 1.2;
    cx += Math.sin(plane.heading) * 2;
    cz += Math.cos(plane.heading) * 2;
  }
  return { pos: [cx, cy, cz], basis, heading, pitch };
}

export function project(cam, f, cx0, cy0, x, y, z) {
  const dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - cam.pos[2];
  const b = cam.basis;
  const xc = dx * b.r[0] + dy * b.r[1] + dz * b.r[2];
  const yc = dx * b.u[0] + dy * b.u[1] + dz * b.u[2];
  const zc = dx * b.f[0] + dy * b.f[1] + dz * b.f[2];
  if (zc < 2) return null;
  return { x: cx0 + (xc / zc) * f, y: cy0 - (yc / zc) * f, d: zc };
}

function shade(h, d) {
  // Terrain colour by height, fogged with distance.
  let r, g, b;
  if (h < WATER_LEVEL + 0.6) { r = 52; g = 122; b = 168; }
  else if (h < 26) { r = 96; g = 148; b = 74; }
  else if (h < 60) { r = 84; g = 132; b = 66; }
  else if (h < 95) { r = 122; g = 112; b = 74; }
  else { r = 138; g = 128; b = 122; }
  const t = Math.min(0.75, d / 1600);
  r += (184 - r) * t; g += (210 - g) * t; b += (230 - b) * t;
  return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
}

function drawSky(ctx, W, H, cam, f, cy0) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, SKY_TOP); g.addColorStop(0.45, SKY_MID); g.addColorStop(0.62, SKY_LOW);
  g.addColorStop(0.63, FOG); g.addColorStop(1, '#9db98a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun: fixed direction, high in the south-west sky.
  const sun = project(cam, f, W / 2, cy0, cam.pos[0] - 900, cam.pos[1] + 520, cam.pos[2] - 1400);
  if (sun) {
    ctx.fillStyle = '#fff6c9';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,180,0.35)';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 46, 0, Math.PI * 2); ctx.fill();
  }
  // Far ridge silhouette, parallax by heading.
  const horizonY = cy0 - Math.tan(cam.pitch) * f;
  ctx.fillStyle = '#6d8aa8';
  ctx.beginPath();
  let prevBearing = null;
  for (const p of RIDGE) {
    let bearing = p.a - cam.heading;
    while (bearing > Math.PI) bearing -= Math.PI * 2;
    while (bearing < -Math.PI) bearing += Math.PI * 2;
    if (Math.abs(bearing) > 1.1) { prevBearing = null; continue; }
    const sx = W / 2 + Math.tan(bearing) * f;
    const sy = horizonY - p.h * f * 0.9;
    if (prevBearing === null || Math.abs(bearing - prevBearing) > 0.4) {
      ctx.moveTo(sx, horizonY + 4);
      ctx.lineTo(sx, sy);
    } else {
      ctx.lineTo(sx, sy);
    }
    prevBearing = bearing;
  }
  ctx.lineTo(W, horizonY + 4);
  ctx.lineTo(0, horizonY + 4);
  ctx.closePath(); ctx.fill();
}

function drawTerrain(ctx, W, H, cam, f, cx0, cy0) {
  const depths = [];
  for (let d = 1150; d > 10; d *= 0.86) depths.push(d);
  depths.push(10);
  let prev = null, prevD = 0, nearest = null, nearestH = 0;
  const fx = Math.sin(cam.heading), fz = Math.cos(cam.heading);
  const rx = Math.cos(cam.heading), rz = -Math.sin(cam.heading);
  for (const d of depths) {
    const span = d * 1.45;
    const ccx = cam.pos[0] + fx * d, ccz = cam.pos[2] + fz * d;
    const row = [];
    const N = 48;
    let hSum = 0, hCount = 0;
    for (let i = 0; i <= N; i++) {
      const t = i / N * 2 - 1;
      const wx = ccx + rx * t * span, wz = ccz + rz * t * span;
      const wy = terrainHeight(wx, wz);
      const p = project(cam, f, cx0, cy0, wx, wy, wz);
      row.push(p ? { x: p.x, y: p.y, h: wy } : null);
      if (p) { hSum += wy; hCount++; }
    }
    if (prev) {
      // One polygon per depth band, coloured by the band's mean height:
      // no seams between cells, and the band's undulating top edge reads
      // as the hills themselves.
      const hm = (hSum / Math.max(1, hCount) + prev.hMean) / 2;
      ctx.fillStyle = shade(hm, (d + prevD) / 2);
      ctx.beginPath();
      let started = false;
      for (const p of prev.row) {
        if (!p) continue;
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
      }
      for (let i = row.length - 1; i >= 0; i--) {
        const p = row[i];
        if (p) ctx.lineTo(p.x, p.y);
      }
      ctx.closePath(); ctx.fill();
    }
    prev = { row, hMean: hSum / Math.max(1, hCount) };
    prevD = d;
    nearest = row; nearestH = hSum / Math.max(1, hCount);
  }
  // Ground skirt: the nearest band runs to the bottom of the screen so no
  // sky shows below the terrain.
  if (nearest) {
    ctx.fillStyle = shade(nearestH, 10);
    ctx.beginPath();
    let started = false;
    for (const p of nearest) {
      if (!p) continue;
      if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.lineTo(W + 40, H + 40); ctx.lineTo(-40, H + 40);
    ctx.closePath(); ctx.fill();
  }
}

function drawRunway(ctx, cam, f, cx0, cy0) {
  // The strip is drawn in 20 m segments, so the part behind the camera is
  // skipped instead of hiding the whole runway.
  for (let z = RUNWAY.z0; z < RUNWAY.z1; z += 20) {
    const z2 = Math.min(RUNWAY.z1, z + 20);
    const pts = [
      project(cam, f, cx0, cy0, -RUNWAY.halfWidth, terrainHeight(-RUNWAY.halfWidth, z) + 0.4, z),
      project(cam, f, cx0, cy0, RUNWAY.halfWidth, terrainHeight(RUNWAY.halfWidth, z) + 0.4, z),
      project(cam, f, cx0, cy0, RUNWAY.halfWidth, terrainHeight(RUNWAY.halfWidth, z2) + 0.4, z2),
      project(cam, f, cx0, cy0, -RUNWAY.halfWidth, terrainHeight(-RUNWAY.halfWidth, z2) + 0.4, z2),
    ];
    if (pts.some((p) => !p)) continue;
    ctx.fillStyle = '#3a3f45';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.closePath(); ctx.fill();
  }
  // Centreline dashes.
  ctx.fillStyle = '#f5f5f0';
  for (let z = RUNWAY.z0 + 12; z < RUNWAY.z1 - 6; z += 28) {
    const a = project(cam, f, cx0, cy0, -1.2, terrainHeight(0, z) + 0.5, z);
    const b = project(cam, f, cx0, cy0, 1.2, terrainHeight(0, z) + 0.5, z + 12);
    if (!a || !b) continue;
    ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x) + 1, Math.abs(b.y - a.y) + 1);
  }
  // Threshold bars.
  ctx.fillStyle = '#ffffff';
  const t = project(cam, f, cx0, cy0, 0, terrainHeight(0, RUNWAY.z0 + 6) + 0.5, RUNWAY.z0 + 6);
  if (t) { ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('09', t.x, t.y - 8); }
}

function drawRings(ctx, cam, f, cx0, cy0, rings, plane) {
  const sorted = rings.slice().sort((a, b) => {
    const da = (a.x - cam.pos[0]) ** 2 + (a.z - cam.pos[2]) ** 2;
    const db = (b.x - cam.pos[0]) ** 2 + (b.z - cam.pos[2]) ** 2;
    return db - da;
  });
  for (const ring of sorted) {
    const c = project(cam, f, cx0, cy0, ring.x, ring.y, ring.z);
    if (!c) continue;
    const r = (ring.radius / c.d) * f;
    if (r < 2 || r > 900) continue;
    const isNext = nextRing(rings) === ring;
    ctx.lineWidth = Math.max(2, r * 0.10);
    ctx.strokeStyle = ring.passed ? '#37d67a' : isNext ? '#ffd23e' : '#ff7a3c';
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = ring.passed ? '#37d67a' : isNext ? '#ffd23e' : '#ff7a3c';
    ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(2, r * 0.06), 0, Math.PI * 2); ctx.fill();
    if (isNext) {
      ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText('NEXT RING', c.x, c.y - r - 10);
    }
  }
}

function drawTrees(ctx, cam, f, cx0, cy0) {
  const list = [];
  for (const t of TREES) {
    const dx = t.x - cam.pos[0], dz = t.z - cam.pos[2];
    const d2 = dx * dx + dz * dz;
    if (d2 > 900 * 900) continue;
    const p = project(cam, f, cx0, cy0, t.x, t.y, t.z);
    if (!p) continue;
    list.push({ t, p, d2 });
  }
  list.sort((a, b) => b.d2 - a.d2);
  for (const { t, p } of list) {
    const h = (t.s / p.d) * f;
    if (h < 2) continue;
    const w = h * 0.55;
    ctx.fillStyle = '#5a3d24';
    ctx.fillRect(p.x - w * 0.06, p.y - h * 0.3, w * 0.12, h * 0.3);
    ctx.fillStyle = t.hue > 0.5 ? '#2e6b34' : '#3a7d3f';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h);
    ctx.lineTo(p.x - w / 2, p.y - h * 0.25);
    ctx.lineTo(p.x + w / 2, p.y - h * 0.25);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = t.hue > 0.5 ? '#3a7d3f' : '#2e6b34';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h * 0.85);
    ctx.lineTo(p.x - w * 0.38, p.y - h * 0.18);
    ctx.lineTo(p.x + w * 0.38, p.y - h * 0.18);
    ctx.closePath(); ctx.fill();
  }
}

function drawClouds(ctx, cam, f, cx0, cy0, simTime) {
  for (const c of CLOUDS) {
    // Clouds drift slowly east; simTime is frozen in screenshot mode.
    const x = c.x + simTime * 1.5;
    const p = project(cam, f, cx0, cy0, x, c.y, c.z);
    if (!p) continue;
    const r = (c.s / p.d) * f;
    if (r < 3) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x - r * 0.5, p.y + r * 0.08, r * 0.6, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x + r * 0.5, p.y + r * 0.08, r * 0.6, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlane(ctx, W, H, plane) {
  const px = W / 2, py = H * 0.52;
  const scale = H / 720;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-plane.roll * 0.9);
  ctx.scale(scale * 1.12, scale * 0.62);
  // Wings (seen from behind, slightly above).
  ctx.fillStyle = '#d8433a';
  ctx.beginPath();
  ctx.moveTo(-150, 18); ctx.lineTo(-28, -6); ctx.lineTo(28, -6); ctx.lineTo(150, 18);
  ctx.lineTo(138, 34); ctx.lineTo(0, 22); ctx.lineTo(-138, 34); ctx.closePath(); ctx.fill();
  // Fuselage.
  ctx.fillStyle = '#f2f0e8';
  ctx.beginPath();
  ctx.moveTo(-16, -78); ctx.quadraticCurveTo(0, -92, 16, -78);
  ctx.lineTo(20, 42); ctx.quadraticCurveTo(0, 56, -20, 42); ctx.closePath(); ctx.fill();
  // Red stripe and canopy.
  ctx.fillStyle = '#d8433a';
  ctx.fillRect(-16, -30, 32, 10);
  ctx.fillStyle = '#1c4d7a';
  ctx.beginPath(); ctx.ellipse(0, -52, 11, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-3, -58, 4, 9, -0.3, 0, Math.PI * 2); ctx.fill();
  // Tail fin.
  ctx.fillStyle = '#d8433a';
  ctx.beginPath(); ctx.moveTo(-14, 40); ctx.lineTo(0, 4); ctx.lineTo(14, 40); ctx.closePath(); ctx.fill();
  // Propeller blur at the nose (top, since we chase from behind).
  ctx.strokeStyle = 'rgba(40,40,40,0.35)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -84, 26, 6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawCockpit(ctx, W, H, plane) {
  // Canopy frame + nose, for cockpit view (C).
  ctx.fillStyle = '#20262c';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.16, 0); ctx.lineTo(W * 0.30, H * 0.30); ctx.lineTo(0, H * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.84, 0); ctx.lineTo(W * 0.70, H * 0.30); ctx.lineTo(W, H * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c8ccd0';
  ctx.beginPath();
  ctx.moveTo(W * 0.42, H); ctx.lineTo(W * 0.46, H * 0.86); ctx.lineTo(W * 0.54, H * 0.86); ctx.lineTo(W * 0.58, H);
  ctx.closePath(); ctx.fill();
}

// ---- Instruments -------------------------------------------------------

function drawArtificialHorizon(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const off = plane.pitch * r * 1.4;
  ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-r, -r - off, r * 2, r + off);
  ctx.fillStyle = '#8a6a45'; ctx.fillRect(-r, -off, r * 2, r + off);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, -off); ctx.lineTo(r, -off); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(x - 18, y); ctx.lineTo(x - 4, y); ctx.lineTo(x, y + 5); ctx.lineTo(x + 4, y); ctx.lineTo(x + 18, y); ctx.stroke();
  ctx.fillStyle = '#cfe8ff'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ATT', x, y + r + 13);
}

function headingLabel(h) {
  const deg = ((h * 180 / Math.PI) % 360 + 360) % 360;
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round(deg / 45) % 8] + ' ' + String(Math.round(deg)).padStart(3, '0') + '°';
}

export function drawHUD(ctx, W, H, plane, rings, mission, simTime, cockpit, muted) {
  // Top bar.
  ctx.fillStyle = '#0a1826';
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('RIDGE RUNNER', 12, 23);
  ctx.fillStyle = '#cfe8ff'; ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Mission ' + mission + '  •  Rings ' + plane.ringsHit + '/' + rings.length, 190, 23);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('SCORE ' + plane.score, W - 260, 23);
  const mm = String(Math.floor(simTime / 60)).padStart(2, '0');
  const ss = String(Math.floor(simTime % 60)).padStart(2, '0');
  ctx.fillStyle = '#cfe8ff'; ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('TIME ' + mm + ':' + ss, W - 130, 23);
  ctx.fillText(muted ? 'MUTED (M)' : 'SOUND ON (M)', W - 12, 23);

  // Heading tape under the top bar.
  const tapeY = 52;
  ctx.fillStyle = 'rgba(8,20,32,0.6)';
  ctx.fillRect(W / 2 - 190, tapeY - 14, 380, 26);
  const deg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const a = Math.round((deg + d) / 15) * 15;
    const off = ((a - deg + 540) % 360 - 180);
    const sx = W / 2 + off * 2.4;
    ctx.fillStyle = '#cfe8ff'; ctx.font = '12px system-ui, sans-serif';
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    const aa = ((a % 360) + 360) % 360;
    ctx.fillText(names[aa] || String(aa), sx, tapeY + 4);
  }
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(W / 2, tapeY - 16); ctx.lineTo(W / 2 - 6, tapeY - 26); ctx.lineTo(W / 2 + 6, tapeY - 26); ctx.closePath(); ctx.fill();
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(headingLabel(plane.heading), W / 2, tapeY + 22);

  // Next-ring bearing arrow.
  const nr = nextRing(rings);
  if (nr) {
    let rel = Math.atan2(nr.x - plane.x, nr.z - plane.z) - plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const dist = Math.hypot(nr.x - plane.x, nr.y - plane.y, nr.z - plane.z);
    const ax = W / 2 + Math.sin(rel) * 130, ay = H * 0.30 - Math.cos(rel) * 0;
    ctx.save();
    ctx.translate(W / 2, H * 0.24);
    ctx.rotate(rel);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(11, 10); ctx.lineTo(-11, 10); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NEXT RING ' + Math.round(dist) + ' m', W / 2, H * 0.24 + 30);
  }

  // Centre reticle.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.46, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W / 2 - 14, H * 0.46); ctx.lineTo(W / 2 - 5, H * 0.46); ctx.moveTo(W / 2 + 5, H * 0.46); ctx.lineTo(W / 2 + 14, H * 0.46); ctx.stroke();

  // Message banner.
  if (plane.message && plane.time < plane.messageUntil) {
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(8,20,32,0.85)';
    const tw = ctx.measureText(plane.message).width + 36;
    ctx.fillRect(W / 2 - tw / 2, H * 0.60, tw, 34);
    ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(plane.message, W / 2, H * 0.60 + 23);
  }

  // Bottom instrument panel.
  const py = H - 118;
  ctx.fillStyle = '#0a1826';
  ctx.fillRect(0, py, W, 118);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();

  drawArtificialHorizon(ctx, 78, py + 52, 44, plane);

  // Altimeter (feet) and airspeed (knots).
  const altFt = Math.round((plane.y - terrainHeight(plane.x, plane.z)) * 3.28 + plane.y * 0);
  const altAbs = Math.round(plane.y * 3.28);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fb8d8'; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('ALTITUDE', 190, py + 18);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(String(altAbs) + ' ft', 190, py + 48);
  ctx.fillStyle = '#8fb8d8'; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('AGL ' + altFt + ' ft', 190, py + 68);
  ctx.fillText('VERT ' + (plane.verticalSpeed >= 0 ? '+' : '') + plane.verticalSpeed.toFixed(1) + ' m/s', 190, py + 86);

  ctx.fillStyle = '#8fb8d8'; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('AIRSPEED', 330, py + 18);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(String(Math.round(plane.speed * 1.94)) + ' kt', 330, py + 48);
  ctx.fillStyle = plane.speed < 26 && plane.airborne ? '#ff6b5e' : '#8fb8d8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(plane.speed < 26 && plane.airborne ? 'STALL!' : Math.round(plane.speed) + ' m/s', 330, py + 68);

  // Heading readout.
  ctx.fillStyle = '#8fb8d8'; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('HEADING', 460, py + 18);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(headingLabel(plane.heading), 460, py + 48);

  // Throttle bar.
  ctx.fillStyle = '#8fb8d8'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('THROTTLE', 560, py + 18);
  ctx.fillStyle = '#1c2b38'; ctx.fillRect(560, py + 28, 150, 14);
  ctx.fillStyle = plane.throttle > 0.85 ? '#ff7a3c' : '#37d67a';
  ctx.fillRect(560, py + 28, 150 * plane.throttle, 14);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(Math.round(plane.throttle * 100) + '%', 716, py + 41);

  // Fuel bar.
  ctx.fillStyle = '#8fb8d8'; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('FUEL', 560, py + 62);
  ctx.fillStyle = '#1c2b38'; ctx.fillRect(560, py + 70, 150, 14);
  ctx.fillStyle = plane.fuel < 20 ? '#ff6b5e' : '#4db2ff';
  ctx.fillRect(560, py + 70, 150 * plane.fuel / 100, 14);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(Math.round(plane.fuel) + '%', 716, py + 83);

  // Combo + gear (right-aligned), controls hint (left-aligned below them).
  ctx.fillStyle = '#8fb8d8'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(plane.combo > 1 ? 'COMBO x' + plane.combo : 'COMBO —', W - 16, py + 30);
  ctx.fillText('GEAR ' + (plane.gear ? 'DOWN' : 'UP') + '  •  ' + (cockpit ? 'COCKPIT (C)' : 'CHASE (C)'), W - 16, py + 52);
  ctx.fillStyle = '#cfe8ff'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('Arrows pitch/roll  •  W/S throttle  •  Space brake', 790, py + 74);
  ctx.fillText('C camera  •  P pause  •  R restart  •  drag mouse to look', 790, py + 96);
}

export function render(ctx, W, H, plane, rings, mission, simTime, cockpit, lookX, lookY) {
  const f = (H / 2) / Math.tan((75 * Math.PI / 180) / 2);
  const cx0 = W / 2, cy0 = H * 0.46;
  const cam = makeCamera(plane, lookX || 0, lookY || 0, cockpit);
  drawSky(ctx, W, H, cam, f, cy0);
  drawClouds(ctx, cam, f, cx0, cy0, simTime);
  drawTerrain(ctx, W, H, cam, f, cx0, cy0);
  drawRunway(ctx, cam, f, cx0, cy0);
  drawRings(ctx, cam, f, cx0, cy0, rings, plane);
  drawTrees(ctx, cam, f, cx0, cy0);
  if (cockpit) drawCockpit(ctx, W, H, plane);
  else drawPlane(ctx, W, H, plane);
}
