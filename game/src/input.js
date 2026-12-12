// Input: WASD / arrows, hold-the-mouse steering, and one-shot action keys.

const held = new Set();
const pressed = new Set();
let pointer = null;

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function attachInput(canvas, onAnyKey) {
  window.addEventListener('keydown', (event) => {
    if (KEYMAP[event.code] || event.code === 'Space') event.preventDefault();
    if (KEYMAP[event.code]) held.add(KEYMAP[event.code]);
    if (!event.repeat) pressed.add(event.code);
    if (onAnyKey) onAnyKey(event.code);
  });
  window.addEventListener('keyup', (event) => {
    if (KEYMAP[event.code]) held.delete(KEYMAP[event.code]);
  });
  window.addEventListener('blur', () => {
    held.clear();
    pointer = null;
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointer = pointerPosition(canvas, event);
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pointer) pointer = pointerPosition(canvas, event);
  });
  const release = () => { pointer = null; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
}

function pointerPosition(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

export function moveVector(playerScreen) {
  let x = 0;
  let y = 0;
  if (held.has('left')) x -= 1;
  if (held.has('right')) x += 1;
  if (held.has('up')) y -= 1;
  if (held.has('down')) y += 1;
  if (x === 0 && y === 0 && pointer && playerScreen) {
    const dx = pointer.x - playerScreen.x;
    const dy = pointer.y - playerScreen.y;
    const length = Math.hypot(dx, dy);
    if (length > 14) {
      x = dx / length;
      y = dy / length;
      return { x, y };
    }
    return { x: 0, y: 0 };
  }
  const length = Math.hypot(x, y);
  if (length === 0) return { x: 0, y: 0 };
  return { x: x / length, y: y / length };
}

export function consumePress(code) {
  if (!pressed.has(code)) return false;
  pressed.delete(code);
  return true;
}

export function clearPresses() {
  pressed.clear();
}
