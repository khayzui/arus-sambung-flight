// input.js — keyboard + mouse flight controls.
// Arrows / WASD steer (bank + pitch), Shift/Ctrl throttle, M map,
// R restart, Enter/click start. Mouse drag also banks and pitches.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const input = { left: false, right: false, up: false, down: false, throttleUp: false, throttleDown: false };
  let dragging = false, dragX = 0, dragY = 0;

  function refresh() {
    input.left = keys.has('ArrowLeft') || keys.has('a');
    input.right = keys.has('ArrowRight') || keys.has('d');
    input.up = keys.has('ArrowUp') || keys.has('w');
    input.down = keys.has('ArrowDown') || keys.has('s');
    input.throttleUp = keys.has('Shift');
    input.throttleDown = keys.has('Control');
    if (dragging) {
      input.bank = Math.max(-1, Math.min(1, dragX / 120));
      input.pitch = Math.max(-1, Math.min(1, -dragY / 120));
    } else {
      input.bank = 0; input.pitch = 0;
    }
  }

  window.addEventListener('keydown', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    keys.add(k);
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
    if (k === 'Enter' || k === ' ') hooks.onStart();
    if (k === 'm') hooks.onMap();
    if (k === 'r') hooks.onRestart();
    refresh();
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    keys.delete(k);
    refresh();
  });
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; dragX = 0; dragY = 0;
    canvas.setPointerCapture(e.pointerId);
    hooks.onStart();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dragX += e.movementX || 0;
    dragY += e.movementY || 0;
    dragX = Math.max(-160, Math.min(160, dragX));
    dragY = Math.max(-160, Math.min(160, dragY));
    refresh();
  });
  const end = () => { dragging = false; dragX = 0; dragY = 0; refresh(); };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  return input;
}
