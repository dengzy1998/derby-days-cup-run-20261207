// Derby Days: Cup Run — ai.js
// Every player who is not under the user's thumbs. Teammates hold their
// formation shape and offer passing lanes; opponents press, cover and shoot;
// keepers guard their line and dive at shots. All decisions are local and
// deterministic — no hidden state beyond the match.

import { PITCH, PLAYER as PLAYER_CFG } from './config.js';
import { angleTo, clamp, dist, lerp } from './random.js';
import { currentSpeed, drainStamina, movePlayerToward } from './physics.js';

// Where a player should stand when their team has the ball: their formation
// anchor, pushed up the pitch toward the ball.
export function attackingAnchor(p, ball) {
  const push = p.team === 'home' ? 1 : -1;
  const t = clamp((ball.x - PITCH.x) / PITCH.w, 0, 1);
  const shift = (t - 0.5) * 260 * push;
  return { x: clamp(p.homeX + shift, PITCH.x + 30, PITCH.x + PITCH.w - 30), y: p.homeY };
}

// Where a player should stand when defending: anchor pulled back, squeezed
// toward the ball's lane.
export function defendingAnchor(p, ball) {
  const push = p.team === 'home' ? -1 : 1;
  const t = clamp((ball.x - PITCH.x) / PITCH.w, 0, 1);
  const shift = (t - 0.5) * 200 * push;
  const squeeze = lerp(p.homeY, ball.y, 0.25);
  return { x: clamp(p.homeX + shift, PITCH.x + 30, PITCH.x + PITCH.w - 30), y: squeeze };
}

// Pick the best teammate to receive a pass aimed at `angle` from `from`:
// the one whose direction best matches the aim, weighted by openness.
export function bestPassTarget(from, angle, teammates) {
  let best = null;
  let bestScore = -Infinity;
  for (const t of teammates) {
    if (t === from || t.subbedOff) continue;
    const d = dist(from.x, from.y, t.x, t.y);
    if (d < 40 || d > 560) continue;
    const a = angleTo(from.x, from.y, t.x, t.y);
    let diff = Math.abs(a - angle);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    const score = Math.cos(diff) * 2 - d / 560;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return bestScore > 0.15 ? best : null;
}

// The nearest outfield player of a team to the ball.
export function nearestToBall(players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.role === 'GK' || p.subbedOff) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Keeper positioning: on the line between the posts, shaded toward the ball.
export function keeperTarget(keeper, ball) {
  const goalX = keeper.team === 'home'
    ? PITCH.x + 14
    : PITCH.x + PITCH.w - 14;
  const cy = PITCH.y + PITCH.h / 2;
  const shade = clamp((ball.y - cy) / (PITCH.h / 2), -1, 1) * 42;
  return { x: goalX, y: cy + shade };
}

// One AI tick for a single outfield player. `controlled` is the human's
// active player (skipped here); `hasBallTeam` says who owns the ball.
export function aiOutfield(p, state, dt) {
  const { ball, players } = state;
  const ourBall = ball.owner && ball.owner.team === p.team;
  const loose = !ball.owner;
  // The human's active player never counts as the presser: they are an extra
  // body on top of the AI press, not a replacement for it.
  const myTeam = players.filter((q) => q.team === p.team && !q.subbedOff && q !== state.active);
  const chase = nearestToBall(myTeam, ball) === p;

  let tx;
  let ty;
  let speed = currentSpeed(p, false);

  if (ball.owner === p) {
    // The AI dribbles upfield and looks for a shot or a pass.
    const goalX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    const goalY = PITCH.y + PITCH.h / 2;
    const dGoal = dist(p.x, p.y, goalX, goalY);
    // In range: shoot promptly instead of dribbling onto the goal line.
    // Out of range: look for a pass and build the move instead of forcing it.
    if (dGoal < 200 && state.rng() < dt * 0.9) {
      state.aiShoot = p;
    } else if (dGoal > 260 && state.rng() < dt * 0.9) {
      state.aiPass = p;
    }
    tx = p.x + (p.team === 'home' ? 1 : -1) * 60;
    ty = p.y + (goalY - p.y) * 0.3;
    speed = currentSpeed(p, false);
  } else if (!ourBall && (loose || chase)) {
    // Press the ball: nearest outfielder closes down, others cover.
    tx = ball.x;
    ty = ball.y;
    speed = currentSpeed(p, true);
    drainStamina(p, true, dt);
  } else if (ourBall) {
    const a = attackingAnchor(p, ball);
    tx = a.x;
    ty = a.y;
  } else {
    const a = defendingAnchor(p, ball);
    tx = a.x;
    ty = a.y;
  }

  movePlayerToward(p, tx, ty, speed, dt);
  if (!p.sprinting) drainStamina(p, false, dt);
  p.tackleTimer = Math.max(0, p.tackleTimer - dt);
}

// One AI tick for a keeper.
export function aiKeeper(keeper, state, dt) {
  const { ball } = state;
  const t = keeperTarget(keeper, ball);
  // A shot flying at our goal: dive across the line toward it.
  const shotAtUs =
    !ball.owner &&
    ball.z < 40 &&
    Math.hypot(ball.vx, ball.vy) > 300 &&
    ((keeper.team === 'home' && ball.vx < 0 && ball.x < PITCH.x + 260) ||
      (keeper.team === 'away' && ball.vx > 0 && ball.x > PITCH.x + PITCH.w - 260));
  if (shotAtUs) {
    movePlayerToward(keeper, keeper.x, ball.y, PLAYER_CFG.sprintSpeed, dt);
  } else {
    movePlayerToward(keeper, t.x, t.y, PLAYER_CFG.jogSpeed, dt);
  }
  drainStamina(keeper, false, dt);
}

// A defender's tackle: lunges at the ball carrier. Returns 'won' | 'foul' | 'miss'.
export function attemptTackle(tackler, carrier, rng) {
  const d = dist(tackler.x, tackler.y, carrier.x, carrier.y);
  if (d > PLAYER_CFG.tackleRange || tackler.tackleTimer > 0) return 'miss';
  tackler.tackleTimer = PLAYER_CFG.tackleCooldown;
  // Clean from the front/side, risky from behind.
  const behind =
    Math.cos(tackler.facing - Math.atan2(carrier.y - tackler.y, carrier.x - tackler.x)) < -0.3;
  const roll = rng();
  if (behind && roll < 0.30) return 'foul';
  if (roll < 0.5) return 'won';
  return 'miss';
}
