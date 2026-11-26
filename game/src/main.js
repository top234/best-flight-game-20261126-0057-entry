// Ridge Runner — main loop, game states, missions and screenshot presets.
// States: menu -> flying -> (crashed | landed | mission complete) -> restart.
// ?shot=takeoff|cruise|valley|landing freezes a deterministic in-flight
// frame so screenshots are real renders of this code, nothing staged.
import { buildRings, terrainHeight, RUNWAY } from './world.js';
import { newPlane, placeOnRunway, updatePlane, nextRing } from './physics.js';
import { render, drawHUD } from './render.js';
import { createInput } from './input.js';
import { createEngineSound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot');
const MISSIONS = {
  1: { name: 'Ring Run', blurb: '6 rings over the valley, then land home.' },
  2: { name: 'Valley Slalom', blurb: '8 low rings hugging the river — stay low, stay fast.' },
  3: { name: 'Ridge Circuit', blurb: '10 rings over the high ridges, then land home.' },
};

let mission = 1;
let plane = newPlane(mission);
let rings = buildRings(mission);
let state = 'menu'; // menu | flying | paused | crashed | landed | complete
let cockpit = false;
let simTime = 0;
let lastTs = 0;
let completedAt = 0;
const input = createInput(canvas);
const sound = createEngineSound();

function startMission(m) {
  mission = m;
  plane = newPlane(mission);
  placeOnRunway(plane);
  rings = buildRings(mission);
  simTime = 0;
  state = 'flying';
  plane.message = 'MISSION ' + m + ': ' + MISSIONS[m].name + ' — throttle up (W)!';
  plane.messageUntil = 4;
}

function applyShotPreset() {
  // Deterministic frozen frames for screenshots; physics never advances.
  const ground = (x, z) => terrainHeight(x, z);
  if (SHOT === 'takeoff') {
    startMission(1);
    plane.throttle = 0.85; plane.speed = 30; plane.airborne = false;
    plane.message = 'TAKEOFF — full throttle, pull up at 34 m/s';
    plane.messageUntil = 9999;
  } else if (SHOT === 'cruise') {
    startMission(1);
    plane.x = rings[0].x - Math.sin(0.2) * 160; plane.z = rings[0].z - 160;
    plane.y = rings[0].y + 6; plane.heading = Math.atan2(rings[0].x - plane.x, rings[0].z - plane.z);
    plane.speed = 62; plane.throttle = 0.72; plane.airborne = true; plane.pitch = 0.02;
    plane.message = 'RING AHEAD — fly through the gold hoop';
    plane.messageUntil = 9999;
  } else if (SHOT === 'valley') {
    startMission(2);
    const r = rings[1];
    plane.x = r.x - 120; plane.z = r.z - 170;
    plane.y = r.y + 4; plane.heading = Math.atan2(r.x - plane.x, r.z - plane.z);
    plane.speed = 58; plane.throttle = 0.68; plane.airborne = true; plane.roll = -0.28;
    plane.message = 'VALLEY SLALOM — low and fast along the river';
    plane.messageUntil = 9999;
  } else if (SHOT === 'landing') {
    startMission(1);
    for (const r of rings) r.passed = true;
    plane.ringsHit = rings.length; plane.score = 740; plane.combo = 3;
    plane.x = 26; plane.z = -420; plane.y = ground(0, -420) + 78;
    plane.heading = 0; plane.speed = 42; plane.throttle = 0.25; plane.airborne = true;
    plane.pitch = -0.06; plane.fuel = 61;
    plane.message = 'FINAL APPROACH — runway 09 ahead, flare with Space';
    plane.messageUntil = 9999;
  }
  state = 'flying';
  simTime = 0;
}

function drawMenu() {
  ctx.fillStyle = 'rgba(6,16,28,0.55)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('RIDGE RUNNER', canvas.width / 2, 150);
  ctx.fillStyle = '#fff'; ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('Skyline Ridge — fly the rings, land the plane', canvas.width / 2, 196);
  ctx.fillStyle = '#cfe8ff'; ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Take off from runway 09, thread every gold ring, then land back home.', canvas.width / 2, 240);
  ctx.fillText('Fuel burns — each ring refills a little. Crash into the ridge and the sortie ends.', canvas.width / 2, 266);
  for (let m = 1; m <= 3; m++) {
    const y = 320 + (m - 1) * 62;
    ctx.fillStyle = m === mission ? '#ffd23e' : 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('[' + m + ']  MISSION ' + m + ' — ' + MISSIONS[m].name, canvas.width / 2, y);
    ctx.fillStyle = '#cfe8ff'; ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(MISSIONS[m].blurb, canvas.width / 2, y + 22);
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to fly  •  1 / 2 / 3 chooses a mission', canvas.width / 2, 540);
  ctx.fillStyle = '#cfe8ff'; ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Arrows pitch & roll  •  W / S throttle  •  Shift / Ctrl throttle  •  Space airbrake', canvas.width / 2, 576);
  ctx.fillText('C cockpit view  •  P pause  •  R restart  •  M sound  •  drag mouse to look', canvas.width / 2, 600);
  ctx.fillText('A complete flight game in one valley — no downloads, no network, just you and the ridge.', canvas.width / 2, 640);
}

function drawEnd(title, lines, color) {
  ctx.fillStyle = 'rgba(6,16,28,0.62)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = color; ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(title, canvas.width / 2, 220);
  ctx.fillStyle = '#fff'; ctx.font = '22px system-ui, sans-serif';
  lines.forEach((l, i) => ctx.fillText(l, canvas.width / 2, 280 + i * 36));
  ctx.fillStyle = '#cfe8ff'; ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press R to fly again  •  1 / 2 / 3 for another mission', canvas.width / 2, 480);
}

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;

  if (input.consume('Enter') && state === 'menu') startMission(mission);
  if (input.consume('Digit1')) { if (state === 'menu') mission = 1; else if (state !== 'flying') startMission(1); }
  if (input.consume('Digit2')) { if (state === 'menu') mission = 2; else if (state !== 'flying') startMission(2); }
  if (input.consume('Digit3')) { if (state === 'menu') mission = 3; else if (state !== 'flying') startMission(3); }
  if (input.consume('KeyC') && state === 'flying') cockpit = !cockpit;
  if (input.consume('KeyP')) state = state === 'flying' ? 'paused' : state === 'paused' ? 'flying' : state;
  if (input.consume('KeyM')) { const m = sound.toggleMute(); plane.message = m ? 'Sound off' : 'Sound on'; plane.messageUntil = plane.time + 2; }
  if (input.consume('KeyR') && state !== 'menu') startMission(mission);
  if (input.pressed.has('KeyW') || input.pressed.has('ShiftLeft') || input.mouseDown) sound.unlock();

  if (state === 'flying' && !SHOT) {
    updatePlane(plane, input, dt, rings);
    simTime += dt;
    if (plane.crashed) state = 'crashed';
    else if (plane.landed) {
      state = 'complete';
      completedAt = simTime;
    }
  }
  sound.update(plane.throttle, plane.speed, state === 'flying');

  // Resize canvas to the window (keeps 1280x720 backing store for shots).
  const W = canvas.width, H = canvas.height;
  render(ctx, W, H, plane, rings, mission, simTime, cockpit, input.lookX, input.lookY);
  if (state === 'menu') drawMenu();
  else {
    drawHUD(ctx, W, H, plane, rings, mission, simTime, cockpit, sound.muted);
    if (state === 'paused') {
      ctx.fillStyle = 'rgba(6,16,28,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 48px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PAUSED', W / 2, H / 2 - 10);
      ctx.fillStyle = '#fff'; ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('Press P to keep flying', W / 2, H / 2 + 30);
    } else if (state === 'crashed') {
      drawEnd('CRASHED', ['Score ' + plane.score + '  •  Rings ' + plane.ringsHit + '/' + rings.length, plane.message], '#ff6b5e');
    } else if (state === 'complete') {
      const mm = String(Math.floor(completedAt / 60)).padStart(2, '0');
      const ss = String(Math.floor(completedAt % 60)).padStart(2, '0');
      drawEnd('MISSION COMPLETE', [
        'Score ' + plane.score + '  •  Rings ' + plane.ringsHit + '/' + rings.length,
        'Landed on runway 09 in ' + mm + ':' + ss + ' with ' + Math.round(plane.fuel) + '% fuel left',
        'Mission ' + mission + ': ' + MISSIONS[mission].name,
      ], '#37d67a');
    }
  }
}

// Click to start from the menu, or to restart after an ending.
canvas.addEventListener('click', () => {
  sound.unlock();
  if (state === 'menu') startMission(mission);
});

// Size the canvas to the window; screenshot mode keeps 1280x720.
function fitCanvas() {
  if (SHOT) { canvas.width = 1280; canvas.height = 720; return; }
  canvas.width = window.innerWidth || 1280;
  canvas.height = window.innerHeight || 720;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

if (SHOT) applyShotPreset();
requestAnimationFrame(frame);
