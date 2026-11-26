// Keyboard + mouse input for Ridge Runner. Drag to look around, click the
// on-screen buttons; the keyboard flies the plane.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    pitch: 0, roll: 0, throttleUp: false, throttleDown: false, brake: false,
    lookX: 0, lookY: 0, mouseDown: false,
    pressed: new Set(),
  };
  function key(e) { return e.code; }
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) input.pressed.add(e.code);
    keys.add(e.code);
    refresh();
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); refresh(); });
  function refresh() {
    const up = keys.has('ArrowUp');
    const down = keys.has('ArrowDown');
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    // Arrows pitch and roll; W/S (or Shift/Ctrl) work the throttle.
    input.pitch = (down ? 1 : 0) - (up ? 1 : 0);
    input.roll = (right ? 1 : 0) - (left ? 1 : 0);
    input.throttleUp = keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight');
    input.throttleDown = keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight');
    input.brake = keys.has('Space');
  }
  // Mouse: drag to look, wheel trims the view; clicks are read by main.js.
  let lastX = 0, lastY = 0;
  canvas.addEventListener('mousedown', (e) => { input.mouseDown = true; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
  window.addEventListener('mousemove', (e) => {
    if (!input.mouseDown) return;
    input.lookX += (e.clientX - lastX) * 0.004;
    input.lookY += (e.clientY - lastY) * 0.003;
    input.lookX = Math.max(-1.2, Math.min(1.2, input.lookX));
    input.lookY = Math.max(-0.5, Math.min(0.6, input.lookY));
    lastX = e.clientX; lastY = e.clientY;
  });
  // Throttle keys that do not collide with pitch: PageUp / PageDown and +/-.
  window.addEventListener('keydown', (e) => {
    if (e.code === 'PageUp' || e.code === 'Equal') input.throttleUp = true;
    if (e.code === 'PageDown' || e.code === 'Minus') input.throttleDown = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'PageUp' || e.code === 'Equal') input.throttleUp = false;
    if (e.code === 'PageDown' || e.code === 'Minus') input.throttleDown = false;
  });
  input.consume = (code) => {
    const had = input.pressed.has(code);
    if (had) input.pressed.delete(code);
    return had;
  };
  return input;
}
