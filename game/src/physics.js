// Derby Days: Cup Run — physics.js
// The ball and the bodies: movement, friction, bouncing, trapping,
// dribbling, shots that rise, and the goal-line tests. Pure functions over
// the match state; no rendering, no input.

import { clamp, dist } from './random.js';
import { BALL as BALL_CFG, PITCH as PITCH_CFG, PLAYER as PLAYER_CFG } from './config.js';

export function makeBall(x, y) {
  return { x, y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null };
}

export function makePlayer(team, squadEntry, x, y) {
  return {
    team,
    num: squadEntry.num,
    name: squadEntry.name,
    role: squadEntry.role,
    homeX: x, homeY: y,       // formation anchor
    x, y, vx: 0, vy: 0,
    facing: team === 'home' ? 0 : Math.PI,
    stamina: PLAYER_CFG.staminaMax,
    sprinting: false,
    tackleTimer: 0,
    hasBall: false,
    subbedOff: false,
  };
}

// Move a player toward (tx, ty) at up to `speed`, with acceleration and
// stamina-aware speed. Returns nothing; mutates the player.
export function movePlayerToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    p.vx *= Math.max(0, 1 - 8 * dt);
    p.vy *= Math.max(0, 1 - 8 * dt);
  } else {
    const want = speed;
    p.vx += (dx / d) * PLAYER_CFG.accel * dt;
    p.vy += (dy / d) * PLAYER_CFG.accel * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > want) {
      p.vx = (p.vx / sp) * want;
      p.vy = (p.vy / sp) * want;
    }
    p.facing = Math.atan2(p.vy, p.vx);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  keepInsidePitch(p);
}

export function keepInsidePitch(p) {
  const m = PLAYER_CFG.radius;
  p.x = clamp(p.x, PITCH_CFG.x + m, PITCH_CFG.x + PITCH_CFG.w - m);
  p.y = clamp(p.y, PITCH_CFG.y + m, PITCH_CFG.y + PITCH_CFG.h - m);
}

// Speed a player can actually reach right now (stamina + sprint).
export function currentSpeed(p, sprinting) {
  let s = PLAYER_CFG.jogSpeed;
  if (sprinting && p.stamina > 1) s = PLAYER_CFG.sprintSpeed;
  if (p.stamina < PLAYER_CFG.tiredBelow) s *= PLAYER_CFG.tiredSpeedFactor;
  return s;
}

export function drainStamina(p, sprinting, dt) {
  if (sprinting && Math.hypot(p.vx, p.vy) > 40) {
    p.stamina = Math.max(0, p.stamina - PLAYER_CFG.sprintDrain * dt);
  } else {
    p.stamina = Math.min(PLAYER_CFG.staminaMax, p.stamina + PLAYER_CFG.staminaRegen * dt);
  }
  p.sprinting = sprinting && p.stamina > 1;
}

// ---- ball ----

export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 520 * dt; // gravity on the rising ball
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = -ball.vz * BALL_CFG.bounce;
      if (Math.abs(ball.vz) < 18) ball.vz = 0;
    }
  }
  const drag = Math.max(0, 1 - BALL_CFG.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > BALL_CFG.maxSpeed) {
    ball.vx = (ball.vx / sp) * BALL_CFG.maxSpeed;
    ball.vy = (ball.vy / sp) * BALL_CFG.maxSpeed;
  }
  if (sp < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
}

// A loose ball is trapped by the nearest player inside trap radius.
export function trapCheck(ball, players) {
  if (ball.owner) return null;
  if (ball.z > 26) return null; // too high to trap
  let best = null;
  let bestD = BALL_CFG.trapRadius;
  for (const p of players) {
    if (p.subbedOff) continue;
    const d = dist(ball.x, ball.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function giveBall(ball, player) {
  ball.owner = player;
  ball.lastTouch = player.team;
  player.hasBall = true;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
}

export function looseBall(ball) {
  if (ball.owner) ball.owner.hasBall = false;
  ball.owner = null;
}

// Keep the ball glued slightly ahead of its owner while dribbling, but never
// across a line: a goal needs a shot or a pass, not a walk-in.
export function dribbleBall(ball) {
  if (!ball.owner) return;
  const p = ball.owner;
  ball.x = clamp(
    p.x + Math.cos(p.facing) * BALL_CFG.dribblePush,
    PITCH_CFG.x + BALL_CFG.radius,
    PITCH_CFG.x + PITCH_CFG.w - BALL_CFG.radius,
  );
  ball.y = clamp(
    p.y + Math.sin(p.facing) * BALL_CFG.dribblePush,
    PITCH_CFG.y + BALL_CFG.radius,
    PITCH_CFG.y + PITCH_CFG.h - BALL_CFG.radius,
  );
  ball.z = 0;
}

export function kickBall(ball, angle, speed, rise = 0) {
  looseBall(ball);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = rise;
}

// ---- goals and lines ----

// Which goal the ball crossed, if any: 'home' means the ball entered the
// home goal (away scores), 'away' the reverse. Null when no goal.
export function crossedGoalLine(ball) {
  const top = PITCH_CFG.y + (PITCH_CFG.h - PITCH_CFG.goalWidth) / 2;
  const bottom = top + PITCH_CFG.goalWidth;
  const inMouth = ball.y > top && ball.y < bottom && ball.z < 46;
  if (!inMouth) return null;
  if (ball.x < PITCH_CFG.x - 2) return 'home';
  if (ball.x > PITCH_CFG.x + PITCH_CFG.w + 2) return 'away';
  return null;
}

// Ball out over a touchline / goal line without a goal.
export function outOfBounds(ball) {
  const p = PITCH_CFG;
  if (ball.x < p.x || ball.x > p.x + p.w) {
    const top = p.y + (p.h - p.goalWidth) / 2;
    const bottom = top + p.goalWidth;
    if (ball.y > top && ball.y < bottom) return 'goal-line';
    return 'goal-line';
  }
  if (ball.y < p.y || ball.y > p.y + p.h) return 'touchline';
  return null;
}

// Clamp the ball inside the pitch (used after a goal-line bounce off the net
// frame is not needed — the match logic handles restarts instead).
export function keepBallInPlay(ball) {
  const p = PITCH_CFG;
  if (ball.y < p.y) { ball.y = p.y; ball.vy = Math.abs(ball.vy) * 0.4; }
  if (ball.y > p.y + p.h) { ball.y = p.y + p.h; ball.vy = -Math.abs(ball.vy) * 0.4; }
}
