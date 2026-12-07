// Derby Days: Cup Run — scenes.js
// Deterministic canned states for screenshots (?scene=...) and for the
// autopilot demo. Every scene is built from fixed numbers — no clock, no
// Math.random — so two renders of the same scene are byte-identical.
// The live game never uses these; they only preset a match state.

import { PITCH } from './config.js';
import { PHASE, createMatch, registerGoal, startShootout } from './match.js';
import { giveBall } from './physics.js';

function midY() {
  return PITCH.y + PITCH.h / 2;
}

// A mid-match state: Rovers attacking, a pass in flight, clock at 67'.
export function scenePlay() {
  const state = createMatch(42);
  state.phase = PHASE.PLAY;
  state.half = 2;
  state.clock = 108; // ~67th minute
  state.score = { home: 2, away: 1 };
  state.shots = { home: 8, away: 5 };
  state.onTarget = { home: 5, away: 2 };
  state.stats = { passes: 214, tackles: 31, fouls: 6, corners: 4 };
  // Rovers midfielder on the ball, winger making a run.
  const holder = state.players.find((p) => p.team === 'home' && p.num === 10);
  holder.x = PITCH.x + 560;
  holder.y = midY() - 60;
  holder.facing = 0.4;
  giveBall(state.ball, holder);
  state.active = holder;
  const winger = state.players.find((p) => p.team === 'home' && p.num === 7);
  winger.x = PITCH.x + 820;
  winger.y = PITCH.y + 90;
  const striker = state.players.find((p) => p.team === 'home' && p.num === 9);
  striker.x = PITCH.x + 880;
  striker.y = midY() + 40;
  // Ember pressing.
  const presser = state.players.find((p) => p.team === 'away' && p.num === 6);
  presser.x = PITCH.x + 520;
  presser.y = midY() - 20;
  const defender = state.players.find((p) => p.team === 'away' && p.num === 3);
  defender.x = PITCH.x + 850;
  defender.y = midY() + 90;
  const keeper = state.players.find((p) => p.team === 'away' && p.role === 'GK');
  keeper.x = PITCH.x + PITCH.w - 30;
  keeper.y = midY() + 30;
  state.crowdExcitement = 0.35;
  state.crowdTime = 1.234;
  return state;
}

// The cover: a goal just scored, crowd on its feet, banner up.
export function sceneGoal() {
  const state = createMatch(7);
  state.phase = PHASE.GOAL;
  state.phaseT = 1.1;
  state.half = 2;
  state.clock = 132; // ~83rd minute
  state.score = { home: 2, away: 1 };
  state.shots = { home: 11, away: 6 };
  state.onTarget = { home: 6, away: 3 };
  state.stats = { passes: 268, tackles: 38, fouls: 9, corners: 5 };
  state.ball.x = PITCH.x + PITCH.w - 6;
  state.ball.y = midY() - 18;
  state.ball.z = 0;
  state.ball.vx = 60;
  state.ball.vy = -20;
  state.ball.lastTouch = 'home';
  registerGoal(state, 'home');
  state.phaseT = 1.1;
  // Scorer wheeling away, keeper beaten on the ground.
  const scorer = state.players.find((p) => p.team === 'home' && p.num === 9);
  scorer.x = PITCH.x + PITCH.w - 180;
  scorer.y = midY() - 60;
  scorer.facing = Math.PI;
  const keeper = state.players.find((p) => p.team === 'away' && p.role === 'GK');
  keeper.x = PITCH.x + PITCH.w - 40;
  keeper.y = midY() + 55;
  const mid = state.players.find((p) => p.team === 'home' && p.num === 10);
  mid.x = PITCH.x + 700;
  mid.y = midY() + 80;
  state.crowdExcitement = 1;
  state.crowdTime = 1.234;
  state.active = scorer;
  return state;
}

// A corner about to be taken: taker at the flag, box crowded.
export function sceneCorner() {
  const state = createMatch(99);
  state.phase = PHASE.SETPIECE;
  state.half = 1;
  state.clock = 61; // ~33rd minute
  state.score = { home: 0, away: 0 };
  state.shots = { home: 3, away: 2 };
  state.onTarget = { home: 1, away: 1 };
  state.stats = { passes: 96, tackles: 14, fouls: 3, corners: 2 };
  const x = PITCH.x + PITCH.w - 14;
  const y = PITCH.y + 14;
  const taker = state.players.find((p) => p.team === 'home' && p.num === 8);
  taker.x = x;
  taker.y = y;
  state.ball.x = x;
  state.ball.y = y;
  state.setPiece = { kind: 'corner', team: 'home', x, y, taker, wait: 0 };
  // Attackers and defenders crowded in the six-yard box.
  const spots = [
    ['home', 9, PITCH.x + PITCH.w - 90, midY() - 40],
    ['home', 5, PITCH.x + PITCH.w - 110, midY() + 30],
    ['home', 2, PITCH.x + PITCH.w - 150, midY() - 70],
    ['away', 3, PITCH.x + PITCH.w - 80, midY() + 10],
    ['away', 4, PITCH.x + PITCH.w - 130, midY() - 20],
    ['away', 17, PITCH.x + PITCH.w - 200, midY() + 60],
  ];
  for (const [team, num, px, py] of spots) {
    const p = state.players.find((q) => q.team === team && q.num === num);
    p.x = px;
    p.y = py;
  }
  const keeper = state.players.find((p) => p.team === 'away' && p.role === 'GK');
  keeper.x = PITCH.x + PITCH.w - 34;
  keeper.y = midY() + 20;
  state.active = taker;
  state.crowdTime = 1.234;
  state.crowdExcitement = 0.3;
  state.message = 'Corner — Rovers. Click to pass, Space to shoot.';
  state.messageT = 99;
  return state;
}

// The shootout: Rovers to take, keeper set, kick dots showing 2 scored.
export function scenePenalties() {
  const state = createMatch(1234);
  state.score = { home: 1, away: 1 };
  state.shots = { home: 9, away: 9 };
  state.onTarget = { home: 4, away: 4 };
  state.stats = { passes: 301, tackles: 44, fouls: 11, corners: 6 };
  startShootout(state);
  state.shootout.kicks = [
    { team: 'home', scored: true },
    { team: 'away', scored: true },
    { team: 'home', scored: true },
    { team: 'away', scored: false },
  ];
  state.shootout.turn = 'home';
  state.shootout.round = 3;
  state.shootout.phase = 'aim';
  // Kicker on the spot, keeper on the line, everyone else outside the box.
  const spotX = PITCH.x + PITCH.w - 108;
  const kicker = state.players.find((p) => p.team === 'home' && p.num === 9);
  kicker.x = spotX - 60;
  kicker.y = midY();
  kicker.facing = 0;
  state.ball.x = spotX;
  state.ball.y = midY();
  const keeper = state.players.find((p) => p.team === 'away' && p.role === 'GK');
  keeper.x = PITCH.x + PITCH.w - 20;
  keeper.y = midY();
  state.players
    .filter((p) => p !== kicker && p !== keeper)
    .forEach((p, i) => {
      p.x = PITCH.x + PITCH.w - 320 - (i % 3) * 40;
      p.y = PITCH.y + 60 + (i % 4) * 130;
    });
  state.active = kicker;
  state.crowdTime = 1.234;
  state.crowdExcitement = 0.5;
  return state;
}

// The title screen, untouched: the first thing a player sees.
export function sceneTitle() {
  const state = createMatch(20261207);
  state.crowdTime = 1.234;
  return state;
}

// The formation screen with the balanced shape pre-selected.
export function sceneFormation() {
  const state = createMatch(20261207);
  state.phase = PHASE.FORMATION;
  state.crowdTime = 1.234;
  return state;
}

export function buildScene(name) {
  switch (name) {
    case 'play': return scenePlay();
    case 'goal': return sceneGoal();
    case 'corner': return sceneCorner();
    case 'penalties': return scenePenalties();
    case 'formation': return sceneFormation();
    case 'title':
    default: return sceneTitle();
  }
}
