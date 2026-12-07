// Derby Days: Cup Run — input.js
// Keyboard + mouse state, kept as plain data. The game loop reads it; the
// autopilot driver writes into the same shape so a scripted run and a human
// run go through identical code.

export function createInput() {
  return {
    // Movement keys held down, as a unit vector recomputed each frame.
    moveX: 0,
    moveY: 0,
    sprint: false,
    // Mouse position in canvas pixels (converted to world units by main.js).
    mouseX: 0,
    mouseY: 0,
    mouseWorldX: 0,
    mouseWorldY: 0,
    // Edge-triggered actions, consumed once by the match logic.
    passPressed: false,
    shootPressed: false,
    tacklePressed: false,
    switchPressed: false,
    subPressed: false,
    pausePressed: false,
    mutePressed: false,
    restartPressed: false,
    anyKeyPressed: false,
    // Menu selection (formation screen, shootout aim).
    choice: -1,
    keys: new Set(),
  };
}

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function attachInput(input, canvas, onFirstGesture) {
  let gestureFired = false;
  const fireGesture = () => {
    if (!gestureFired) {
      gestureFired = true;
      onFirstGesture();
    }
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    input.keys.add(e.code);
    input.anyKeyPressed = true;
    fireGesture();
    if (MOVE_KEYS[e.code]) e.preventDefault();
    if (e.code === 'Space') { input.shootPressed = true; e.preventDefault(); }
    if (e.code === 'KeyQ') input.switchPressed = true;
    if (e.code === 'KeyB') input.subPressed = true;
    if (e.code === 'KeyP' || e.code === 'Escape') input.pausePressed = true;
    if (e.code === 'KeyM') input.mutePressed = true;
    if (e.code === 'KeyR') input.restartPressed = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = true;
    if (e.code === 'Digit1') input.choice = 0;
    if (e.code === 'Digit2') input.choice = 1;
    if (e.code === 'Digit3') input.choice = 2;
    if (e.code === 'Enter') input.choice = 99; // confirm
  });

  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
  });

  canvas.addEventListener('mousedown', (e) => {
    fireGesture();
    if (e.button === 0) input.passPressed = true;
    if (e.button === 2) input.shootPressed = true;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', () => input.keys.clear());
}

// Recompute the held movement vector from the key set. Called every frame.
export function pollMovement(input) {
  let x = 0;
  let y = 0;
  for (const code of input.keys) {
    const v = MOVE_KEYS[code];
    if (v) {
      x += v[0];
      y += v[1];
    }
  }
  const len = Math.hypot(x, y);
  if (len > 0) {
    input.moveX = x / len;
    input.moveY = y / len;
  } else {
    input.moveX = 0;
    input.moveY = 0;
  }
}

// Clear the one-shot flags after the match logic has consumed them.
export function clearEdgeTriggers(input) {
  input.passPressed = false;
  input.shootPressed = false;
  input.tacklePressed = false;
  input.switchPressed = false;
  input.subPressed = false;
  input.pausePressed = false;
  input.mutePressed = false;
  input.restartPressed = false;
  input.anyKeyPressed = false;
  input.choice = -1;
}
