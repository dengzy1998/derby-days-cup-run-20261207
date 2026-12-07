// Derby Days: Cup Run — match.js
// The match itself: phases, the clock, goals, set pieces, stamina-driven
// substitutions and the penalty shootout. This file owns the score and
// decides when the match ends; physics and ai do the moving.

import {
  BALL as BALL_CFG, FORMATIONS, MATCH, PITCH, PLAYER as PLAYER_CFG,
  SETPIECE, SQUADS, BENCH, CLUBS,
} from './config.js';
import { clamp, dist, mulberry32, range } from './random.js';
import {
  aiKeeper, aiOutfield, attemptTackle, bestPassTarget, nearestToBall,
} from './ai.js';
import {
  crossedGoalLine, currentSpeed, drainStamina, dribbleBall, giveBall,
  keepBallInPlay, kickBall, looseBall, makeBall, makePlayer, movePlayerToward,
  outOfBounds, stepBall, trapCheck,
} from './physics.js';

export const PHASE = {
  TITLE: 'title',
  FORMATION: 'formation',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  SETPIECE: 'setpiece',
  HALFTIME: 'halftime',
  FULLTIME: 'fulltime',
  PENALTIES: 'penalties',
  RESULT: 'result',
};

// Build a fresh match. `seed` drives every random call in the match.
export function createMatch(seed = 20261207) {
  const rng = mulberry32(seed);
  const state = {
    rng,
    phase: PHASE.TITLE,
    phaseT: 0,
    formationKey: 'balanced',
    half: 1,
    clock: 0,               // real seconds played in this half
    score: { home: 0, away: 0 },
    shots: { home: 0, away: 0 },
    onTarget: { home: 0, away: 0 },
    subsUsed: { home: 0, away: 0 },
    players: [],
    bench: { home: [], away: [] },
    ball: makeBall(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2),
    active: null,           // the human-controlled home player
    setPiece: null,         // {kind, team, x, y, taker}
    goalScorer: null,
    lastGoalTeam: null,
    goalBanner: '',
    message: '',
    messageT: 0,
    crowdExcitement: 0,
    paused: false,
    // Penalty shootout state
    shootout: {
      kicks: [],            // {team, scored}
      turn: 'home',
      round: 1,
      kicker: 0,
      aim: 0,               // -1 left, 0 centre, 1 right (player aim)
      keeperDive: 0,
      phase: 'aim',         // aim | struck | done
      phaseT: 0,
    },
    winner: null,
    keeperSave: false,
    keeperDistT: 0.5,       // countdown while a keeper holds the ball
    stats: { passes: 0, tackles: 0, fouls: 0, corners: 0 },
    aiShoot: null,
    aiPass: null,
    seed,
  };
  layOutTeams(state);
  return state;
}

// Place both squads in the chosen formation. Home attacks right in half 1.
export function layOutTeams(state) {
  const form = FORMATIONS[state.formationKey];
  const [defs, mids, fwds] = form.shape;
  state.players = [];
  for (const side of ['home', 'away']) {
    const dir = side === 'home' ? 1 : -1;
    const squad = SQUADS[side];
    const gk = squad[0];
    const gkX = side === 'home' ? PITCH.x + 34 : PITCH.x + PITCH.w - 34;
    state.players.push(makePlayer(side, gk, gkX, PITCH.y + PITCH.h / 2));
    const outfield = squad.slice(1);
    const columns = [
      { n: defs, fx: 0.20 },
      { n: mids, fx: 0.46 },
      { n: fwds, fx: 0.74 },
    ];
    let idx = 0;
    for (const col of columns) {
      for (let i = 0; i < col.n; i += 1) {
        const entry = outfield[idx];
        idx += 1;
        const lane = (i + 1) / (col.n + 1);
        const x = side === 'home'
          ? PITCH.x + PITCH.w * col.fx
          : PITCH.x + PITCH.w * (1 - col.fx);
        const y = PITCH.y + PITCH.h * lane;
        state.players.push(makePlayer(side, entry, x, y));
      }
    }
    state.bench[side] = BENCH[side].map((b) => makePlayer(side, b, 0, 0));
  }
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = PITCH.y + PITCH.h / 2;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.z = 0;
  looseBall(state.ball);
  state.active = state.players.find((p) => p.team === 'home' && p.role === 'MF');
}

export function homePlayers(state) {
  return state.players.filter((p) => p.team === 'home' && !p.subbedOff);
}

export function awayPlayers(state) {
  return state.players.filter((p) => p.team === 'away' && !p.subbedOff);
}

export function matchMinute(state) {
  const total = (state.half - 1) * 45 + state.clock / MATCH.secondsPerMatchMinute;
  return Math.min(90, Math.floor(total) + 1);
}

export function clockText(state) {
  return `${matchMinute(state)}'`;
}

export function flashMessage(state, text, seconds = 2.4) {
  state.message = text;
  state.messageT = seconds;
}

// ---- flow ----

export function startMatch(state) {
  state.phase = PHASE.KICKOFF;
  state.phaseT = 0;
  state.half = 1;
  state.clock = 0;
  kickoffSetup(state, 'home');
  flashMessage(state, 'Kick off! Rovers to get us going.', 3);
}

function kickoffSetup(state, team) {
  layOutTeams(state);
  const taker = state.players.find(
    (p) => p.team === team && p.role === 'FW',
  );
  giveBall(state.ball, taker);
  state.active = state.players.find((p) => p.team === 'home' && p.role === 'MF');
  state.phase = PHASE.KICKOFF;
  state.phaseT = 0;
}

// A goal was scored by `team`. Freeze play, celebrate, then restart.
export function registerGoal(state, team) {
  state.score[team] += 1;
  state.lastGoalTeam = team;
  state.phase = PHASE.GOAL;
  state.phaseT = 0;
  state.crowdExcitement = 1;
  // Scorer: the scoring team's player nearest the ball as it crossed.
  const scorer = state.players
    .filter((p) => p.team === team && !p.subbedOff)
    .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y))[0];
  state.goalScorer = scorer ? scorer.name : CLUBS[team].name;
  state.goalBanner = `GOAL! ${CLUBS[team].short} ${state.score.home} - ${state.score.away} ${team === 'home' ? CLUBS.away.short : CLUBS.home.short}`;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
}

// Decide the restart after the ball leaves play.
export function restartAfterOut(state, kind) {
  const lastTouch = state.ball.lastTouch;
  const p = PITCH;
  if (kind === 'touchline') {
    const team = lastTouch === 'home' ? 'away' : 'home';
    const x = clamp(state.ball.x, p.x + 20, p.x + p.w - 20);
    const y = state.ball.y < p.y + p.h / 2 ? p.y + 6 : p.y + p.h - 6;
    startSetPiece(state, 'throw-in', team, x, y);
    return;
  }
  // Goal line: corner if a defender touched it last, goal kick otherwise.
  const attackingRight = state.ball.x > p.x + p.w / 2;
  const concededBy = attackingRight ? 'away' : 'home';
  const attackTeam = attackingRight ? 'home' : 'away';
  if (lastTouch === concededBy) {
    state.stats.corners += 1;
    const x = attackingRight ? p.x + p.w - SETPIECE.cornerSpotInset : p.x + SETPIECE.cornerSpotInset;
    const y = state.ball.y < p.y + p.h / 2 ? p.y + SETPIECE.cornerSpotInset : p.y + p.h - SETPIECE.cornerSpotInset;
    startSetPiece(state, 'corner', attackTeam, x, y);
  } else {
    const x = attackingRight ? p.x + p.w - 60 : p.x + 60;
    startSetPiece(state, 'goal kick', concededBy, x, p.y + p.h / 2);
  }
}

export function startSetPiece(state, kind, team, x, y) {
  const taker = state.players
    .filter((p) => p.team === team && p.role !== 'GK' && !p.subbedOff)
    .sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y))[0];
  state.setPiece = { kind, team, x, y, taker, wait: 0 };
  state.ball.x = x;
  state.ball.y = y;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  looseBall(state.ball);
  state.phase = PHASE.SETPIECE;
  state.phaseT = 0;
  flashMessage(state, `${kind[0].toUpperCase() + kind.slice(1)} — ${CLUBS[team].short}. Click to pass, Space to shoot.`, 2.5);
}

function takeSetPiece(state, angle, power, rise) {
  const sp = state.setPiece;
  if (!sp) return;
  const taker = sp.taker;
  taker.x = sp.x;
  taker.y = sp.y;
  giveBall(state.ball, taker);
  kickBall(state.ball, angle, power, rise);
  state.stats.passes += 1;
  state.setPiece = null;
  state.phase = PHASE.PLAY;
}

// ---- shooting and passing ----

export function shootBall(state, player, angle) {
  if (state.ball.owner !== player) return false;
  const goalX = player.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;
  const d = dist(player.x, player.y, goalX, goalY);
  const spread = clamp(0.36 - d / 2000, 0.08, 0.30);
  const a = angle + range(state.rng, -spread, spread);
  state.shots[player.team] += 1;
  const onTarget = Math.abs(a - Math.atan2(goalY - player.y, goalX - player.x)) < 0.22;
  if (onTarget) state.onTarget[player.team] += 1;
  kickBall(state.ball, a, BALL_CFG.shotSpeed, BALL_CFG.shotRise);
  state.crowdExcitement = Math.max(state.crowdExcitement, 0.35);
  return true;
}

export function passBall(state, player, angle) {
  if (state.ball.owner !== player) return false;
  const mates = state.players.filter((q) => q.team === player.team && !q.subbedOff);
  const target = bestPassTarget(player, angle, mates);
  if (!target) {
    // No lane: knock it into space ahead instead.
    kickBall(state.ball, angle, BALL_CFG.passSpeed * 0.7, 0);
    state.stats.passes += 1;
    return true;
  }
  const a = Math.atan2(target.y - player.y, target.x - player.x);
  const d = dist(player.x, player.y, target.x, target.y);
  kickBall(state.ball, a, Math.min(BALL_CFG.passSpeed + d * 0.35, 620), 0);
  state.stats.passes += 1;
  return true;
}

// ---- substitutions ----

export function substituteTired(state, team) {
  if (state.subsUsed[team] >= MATCH.subsAllowed) return false;
  if (state.bench[team].length === 0) return false;
  const tired = state.players
    .filter((p) => p.team === team && p.role !== 'GK' && !p.subbedOff)
    .sort((a, b) => a.stamina - b.stamina)[0];
  if (!tired || tired.stamina > 45) return false;
  const sub = state.bench[team].shift();
  sub.x = tired.x;
  sub.y = tired.y;
  sub.homeX = tired.homeX;
  sub.homeY = tired.homeY;
  sub.stamina = 100;
  tired.subbedOff = true;
  state.players.push(sub);
  if (state.active === tired) state.active = sub;
  state.subsUsed[team] += 1;
  flashMessage(state, `Substitution: ${sub.name} on for ${tired.name} (${CLUBS[team].short}).`, 3);
  return true;
}

// ---- penalties ----

export function startShootout(state) {
  state.phase = PHASE.PENALTIES;
  state.phaseT = 0;
  state.shootout = {
    kicks: [], turn: 'home', round: 1, kicker: 0,
    aim: 0, keeperDive: 0, phase: 'aim', phaseT: 0,
  };
  flashMessage(state, 'Full time — level. Penalties decide the cup!', 3.5);
}

export function shootoutOver(state) {
  const k = state.shootout.kicks;
  const homeGoals = k.filter((x) => x.team === 'home' && x.scored).length;
  const awayGoals = k.filter((x) => x.team === 'away' && x.scored).length;
  const homeTaken = k.filter((x) => x.team === 'home').length;
  const awayTaken = k.filter((x) => x.team === 'away').length;
  if (homeTaken >= 5 && awayTaken >= 5) {
    if (homeGoals !== awayGoals) return homeGoals > awayGoals ? 'home' : 'away';
    return null; // sudden death continues
  }
  const homeLeft = MATCH.shootoutKicks - homeTaken;
  const awayLeft = MATCH.shootoutKicks - awayTaken;
  if (homeGoals > awayGoals + awayLeft) return 'home';
  if (awayGoals > homeGoals + homeLeft) return 'away';
  return null;
}

// Resolve one penalty: aim -1/0/1 vs keeper dive -1/0/1 (keeper guesses).
export function takePenalty(state, aim) {
  const so = state.shootout;
  so.aim = aim;
  so.keeperDive = Math.floor(state.rng() * 3) - 1;
  const saved = so.keeperDive === aim && state.rng() < 0.85;
  const missed = !saved && state.rng() < 0.12;
  const scored = !saved && !missed;
  so.kicks.push({ team: so.turn, scored });
  so.phase = 'struck';
  so.phaseT = 0;
  if (scored) state.crowdExcitement = 1;
  const winner = shootoutOver(state);
  if (winner) {
    state.winner = winner;
    so.phase = 'done';
  }
  return { scored, saved, missed };
}

export function nextShootoutTurn(state) {
  const so = state.shootout;
  so.turn = so.turn === 'home' ? 'away' : 'home';
  if (so.turn === 'home') so.round += 1;
  so.phase = 'aim';
  so.phaseT = 0;
}

// ---- the per-frame update ----

export function updateMatch(state, input, dt) {
  state.messageT = Math.max(0, state.messageT - dt);
  state.crowdExcitement = Math.max(0, state.crowdExcitement - 0.25 * dt);
  state.aiShoot = null;
  state.aiPass = null;

  if (state.paused) return;

  switch (state.phase) {
    case PHASE.TITLE: {
      if (input.anyKeyPressed || input.passPressed) {
        state.phase = PHASE.FORMATION;
      }
      break;
    }
    case PHASE.FORMATION: {
      const keys = ['balanced', 'defensive', 'attacking'];
      if (input.choice >= 0 && input.choice < 3) {
        state.formationKey = keys[input.choice];
        layOutTeams(state);
      }
      if (input.choice === 99 || input.passPressed) startMatch(state);
      break;
    }
    case PHASE.KICKOFF: {
      state.phaseT += dt;
      if (state.phaseT > 0.7) state.phase = PHASE.PLAY;
      break;
    }
    case PHASE.GOAL: {
      state.phaseT += dt;
      stepBall(state.ball, dt);
      if (state.phaseT > 3.2) {
        // The team that conceded kicks off again.
        const conceding = state.lastGoalTeam === 'home' ? 'away' : 'home';
        kickoffSetup(state, conceding);
      }
      break;
    }
    case PHASE.SETPIECE: {
      state.phaseT += dt;
      const sp = state.setPiece;
      if (!sp) {
        state.phase = PHASE.PLAY;
        break;
      }
      if (sp.team === 'home') {
        // Human takes it: click passes, Space shoots toward goal.
        if (input.passPressed) {
          const a = Math.atan2(input.mouseWorldY - sp.y, input.mouseWorldX - sp.x);
          takeSetPiece(state, a, BALL_CFG.passSpeed, 0);
        } else if (input.shootPressed) {
          const goalX = PITCH.x + PITCH.w;
          const a = Math.atan2(PITCH.y + PITCH.h / 2 - sp.y, goalX - sp.x);
          takeSetPiece(state, a, BALL_CFG.shotSpeed, BALL_CFG.shotRise * 0.7);
        } else if (state.phaseT > SETPIECE.countdownSeconds) {
          // Dead-ball timer: the taker plays it short so the game never stalls.
          const mates = state.players.filter((q) => q.team === 'home' && q !== sp.taker && !q.subbedOff);
          const target = mates.sort((a, b) => dist(a.x, a.y, sp.x, sp.y) - dist(b.x, b.y, sp.x, sp.y))[0];
          const a = Math.atan2(target.y - sp.y, target.x - sp.x);
          takeSetPiece(state, a, BALL_CFG.passSpeed, 0);
        }
      } else if (state.phaseT > 1.1) {
        // AI takes it after a beat.
        const goalX = PITCH.x;
        const goalY = PITCH.y + PITCH.h / 2;
        if (sp.kind === 'corner') {
          // Aim for the penalty-spot crowd, not straight at the goal.
          const aimX = goalX + 260;
          const aimY = goalY + range(state.rng, -70, 70);
          const a = Math.atan2(aimY - sp.y, aimX - sp.x);
          takeSetPiece(state, a, BALL_CFG.passSpeed + 120, 60);
        } else {
          const a = Math.atan2(goalY - sp.y, goalX - sp.x);
          takeSetPiece(state, a, BALL_CFG.passSpeed, 0);
        }
      }
      break;
    }
    case PHASE.HALFTIME: {
      state.phaseT += dt;
      if (input.anyKeyPressed || state.phaseT > 6) {
        state.half = 2;
        state.clock = 0;
        kickoffSetup(state, 'away');
        flashMessage(state, 'Second half — Ember kick off.', 3);
      }
      break;
    }
    case PHASE.FULLTIME: {
      state.phaseT += dt;
      if (state.phaseT > 1.2 && input.anyKeyPressed) {
        if (state.score.home === state.score.away) startShootout(state);
        else {
          state.winner = state.score.home > state.score.away ? 'home' : 'away';
          state.phase = PHASE.RESULT;
        }
      }
      break;
    }
    case PHASE.PENALTIES: {
      updateShootout(state, input, dt);
      break;
    }
    case PHASE.RESULT:
      break;
    case PHASE.PLAY:
    default: {
      updatePlay(state, input, dt);
      break;
    }
  }
}

function updateShootout(state, input, dt) {
  const so = state.shootout;
  so.phaseT += dt;
  if (so.phase === 'aim') {
    if (input.choice === 0) so.aim = -1;
    if (input.choice === 1) so.aim = 0;
    if (input.choice === 2) so.aim = 1;
    if (input.passPressed || input.shootPressed || input.choice === 99) {
      if (so.turn === 'home') {
        takePenalty(state, so.aim);
      } else {
        // Away penalty: the keeper is the human's; AI picks an aim.
        takePenalty(state, Math.floor(state.rng() * 3) - 1);
      }
      if (so.phase === 'done') {
        state.phase = PHASE.RESULT;
      }
    }
  } else if (so.phase === 'struck') {
    if (so.phaseT > 1.6) nextShootoutTurn(state);
  }
}

function updatePlay(state, input, dt) {
  const { ball } = state;
  state.clock += dt;

  // Half / full time.
  if (state.clock >= MATCH.halfSeconds) {
    if (state.half === 1) {
      state.phase = PHASE.HALFTIME;
      state.phaseT = 0;
      flashMessage(state, 'Half time. Press B to bring on a fresh sub.', 4);
      return;
    }
    state.phase = PHASE.FULLTIME;
    state.phaseT = 0;
    return;
  }

  // Human control: switch, sub, tackle, pass, shoot.
  const active = state.active;
  if (input.switchPressed) {
    const candidates = homePlayers(state).filter((p) => p.role !== 'GK');
    const next = nearestToBall(candidates, ball);
    if (next) state.active = next;
  }
  if (input.subPressed) substituteTired(state, 'home');
  if (active && ball.owner === active) {
    if (input.passPressed) {
      const a = Math.atan2(input.mouseWorldY - active.y, input.mouseWorldX - active.x);
      passBall(state, active, a);
    } else if (input.shootPressed) {
      const goalX = PITCH.x + PITCH.w;
      const goalY = PITCH.y + PITCH.h / 2;
      const aim = input.mouseWorldX > active.x + 30
        ? Math.atan2(input.mouseWorldY - active.y, input.mouseWorldX - active.x)
        : Math.atan2(goalY - active.y, goalX - active.x);
      shootBall(state, active, aim);
    }
  } else if (active && !ball.owner) {
    // Defending: Space lunges for the ball (not at a distributing keeper).
    if (input.shootPressed && ball.lastTouch === 'away') {
      const carrier = state.players.find((p) => p.hasBall);
      if (carrier && !(carrier.role === 'GK' && state.keeperDistT > 0.25)) {
        const result = attemptTackle(active, carrier, state.rng);
        state.stats.tackles += 1;
        if (result === 'won') {
          looseBall(ball);
          giveBall(ball, active);
        } else if (result === 'foul') {
          state.stats.fouls += 1;
          const fx = clamp(carrier.x - 120, PITCH.x + 40, PITCH.x + PITCH.w - 40);
          startSetPiece(state, 'free kick', 'away', fx, carrier.y);
          flashMessage(state, 'Foul! Free kick to Ember.', 2.5);
          return;
        }
      }
    }
  }

  // Move the human's active player.
  if (active) {
    const speed = currentSpeed(active, input.sprint);
    const tx = active.x + input.moveX * 60;
    const ty = active.y + input.moveY * 60;
    if (input.moveX !== 0 || input.moveY !== 0) {
      movePlayerToward(active, tx, ty, speed, dt);
      drainStamina(active, input.sprint, dt);
    } else {
      active.vx *= Math.max(0, 1 - 8 * dt);
      active.vy *= Math.max(0, 1 - 8 * dt);
      active.x += active.vx * dt;
      active.y += active.vy * dt;
      drainStamina(active, false, dt);
    }
    if (ball.owner === active) dribbleBall(ball);
  }

  // AI for everyone else.
  for (const p of state.players) {
    if (p.subbedOff || p === state.active) continue;
    if (p.role === 'GK') {
      aiKeeper(p, state, dt);
    } else {
      aiOutfield(p, state, dt);
    }
  }

  // A keeper who catches the ball distributes it upfield instead of
  // standing on it to be tackled in front of an open goal.
  if (ball.owner && ball.owner.role === 'GK') {
    state.keeperDistT -= dt;
    if (state.keeperDistT <= 0) {
      const gk = ball.owner;
      const mates = state.players.filter((q) => q.team === gk.team && q.role !== 'GK' && !q.subbedOff);
      const upfield = gk.team === 'home' ? 0 : Math.PI;
      const target = bestPassTarget(gk, upfield, mates);
      if (target) {
        passBall(state, gk, Math.atan2(target.y - gk.y, target.x - gk.x));
      } else {
        kickBall(ball, upfield, 520, 60);
        state.stats.passes += 1;
      }
      state.keeperDistT = 0.5;
    }
  } else {
    state.keeperDistT = 0.5;
  }

  // Defenders who are not controlled close down and tackle the carrier.
  if (ball.owner) {
    const carrier = ball.owner;
    // Never tackle a keeper who has just caught the ball and is distributing.
    const keeperShielded = carrier.role === 'GK' && state.keeperDistT > 0.25;
    for (const p of state.players) {
      if (p.subbedOff || p === state.active || p.role === 'GK') continue;
      if (p.team === carrier.team) continue;
      if (keeperShielded) break;
      if (p.tackleTimer > 0) continue;
      if (dist(p.x, p.y, carrier.x, carrier.y) > PLAYER_CFG.tackleRange + 6) continue;
      if (state.rng() > dt * 1.1) continue;
      const result = attemptTackle(p, carrier, state.rng);
      state.stats.tackles += 1;
      if (result === 'won') {
        looseBall(ball);
        giveBall(ball, p);
        if (p.team === 'home' && p.role !== 'GK') state.active = p;
        break;
      }
      if (result === 'foul') {
        state.stats.fouls += 1;
        const fx = clamp(carrier.x + (carrier.team === 'home' ? -100 : 100), PITCH.x + 40, PITCH.x + PITCH.w - 40);
        startSetPiece(state, 'free kick', carrier.team, fx, carrier.y);
        flashMessage(state, `Foul by ${p.name}! Free kick to ${CLUBS[carrier.team].short}.`, 2.5);
        return;
      }
    }
  }

  // AI decisions made during the tick (shoot / pass requests).
  if (state.aiShoot) {
    const p = state.aiShoot;
    const goalX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    shootBall(state, p, Math.atan2(PITCH.y + PITCH.h / 2 - p.y, goalX - p.x));
  } else if (state.aiPass) {
    const p = state.aiPass;
    const mates = state.players.filter((q) => q.team === p.team && !q.subbedOff);
    const target = bestPassTarget(p, p.facing, mates);
    if (target) passBall(state, p, Math.atan2(target.y - p.y, target.x - p.x));
  }

  // Ball movement, trapping, goals, restarts.
  stepBall(ball, dt);
  if (ball.owner) {
    dribbleBall(ball);
  } else {
    const trapper = trapCheck(ball, state.players);
    if (trapper) {
      giveBall(ball, trapper);
      if (trapper.team === 'home' && trapper.role !== 'GK') state.active = trapper;
    }
  }
  const goal = !ball.owner ? crossedGoalLine(ball) : null;
  if (goal) {
    registerGoal(state, goal === 'home' ? 'away' : 'home');
    return;
  }
  // Keeper save: a fast low ball that reaches the keeper is parried away.
  if (!ball.owner && ball.z < 40 && Math.hypot(ball.vx, ball.vy) > 250) {
    for (const gk of state.players.filter((p) => p.role === 'GK' && !p.subbedOff)) {
      if (dist(ball.x, ball.y, gk.x, gk.y) < 28) {
        ball.vx = -ball.vx * 0.45 + range(state.rng, -60, 60);
        ball.vy = -ball.vy * 0.4 + range(state.rng, -90, 90);
        ball.vz = 50;
        ball.lastTouch = gk.team;
        state.keeperSave = true;
        state.crowdExcitement = Math.max(state.crowdExcitement, 0.45);
        break;
      }
    }
  }
  const out = outOfBounds(ball);
  if (out && !ball.owner) {
    restartAfterOut(state, out);
    return;
  }
  keepBallInPlay(ball);

  // Auto-switch the human's active player to whoever is closest to the ball.
  if (!ball.owner || ball.owner.team === 'away') {
    const candidates = homePlayers(state).filter((p) => p.role !== 'GK');
    const next = nearestToBall(candidates, ball);
    if (next && dist(next.x, next.y, ball.x, ball.y) < 170) state.active = next;
  }
}
