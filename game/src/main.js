// Derby Days: Cup Run — main.js
// Bootstrap and the game loop. Wires input, match, render and audio
// together, converts mouse pixels to pitch units, and runs the two special
// modes: ?scene=<name> (a frozen deterministic state for screenshots) and
// ?demo=1 (an autopilot that plays the match by itself).

import { CANVAS_W, CANVAS_H, PITCH } from './config.js';
import { attachInput, clearEdgeTriggers, createInput, pollMovement } from './input.js';
import { PHASE, createMatch, updateMatch } from './match.js';
import { drawGame } from './render.js';
import { buildScene } from './scenes.js';
import {
  createAudio, playGoalHorn, playKick, playWhistle, toggleMute, unlockAudio,
} from './audio.js';

const params = new URLSearchParams(window.location.search);
const sceneName = params.get('scene');
const demoMode = params.get('demo') === '1';

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const input = createInput();
const audio = createAudio();
let state = sceneName ? buildScene(sceneName) : createMatch();
let elapsed = 0;
let lastPhase = state.phase;
let lastScoreHome = state.score.home;
let lastScoreAway = state.score.away;
let frozen = Boolean(sceneName);

// Mouse pixels -> world units (the canvas is letterboxed by CSS).
function updateMouseWorld() {
  const rect = canvas.getBoundingClientRect();
  const sx = CANVAS_W / rect.width;
  const sy = CANVAS_H / rect.height;
  input.mouseWorldX = input.mouseX * sx;
  input.mouseWorldY = input.mouseY * sy;
}

attachInput(input, canvas, () => unlockAudio(audio));

// The autopilot: drives the same input object a human would, so a demo run
// and a human run share every code path. It chases the ball, passes when a
// lane opens and shoots inside the box.
function autopilotDrive() {
  const active = state.active;
  if (!active || state.phase !== PHASE.PLAY) return;
  const ball = state.ball;
  const goalX = PITCH.x + PITCH.w;
  const goalY = PITCH.y + PITCH.h / 2;
  if (ball.owner === active) {
    const dGoal = Math.hypot(goalX - active.x, goalY - active.y);
    if (dGoal < 240) {
      input.shootPressed = true;
      input.mouseWorldX = goalX;
      input.mouseWorldY = goalY + (state.rng() < 0.5 ? -30 : 30);
    } else if (dGoal < 420 && state.rng() < 0.02) {
      input.passPressed = true;
      input.mouseWorldX = active.x + 200;
      input.mouseWorldY = active.y - 80;
    }
    input.moveX = Math.sign(goalX - active.x);
    input.moveY = Math.sign(goalY - active.y) * 0.4;
    input.sprint = dGoal < 320;
  } else {
    const dx = ball.x - active.x;
    const dy = ball.y - active.y;
    const d = Math.hypot(dx, dy) || 1;
    input.moveX = dx / d;
    input.moveY = dy / d;
    input.sprint = d > 120;
    if (!ball.owner && d < 26) input.shootPressed = true; // lunge to win it
  }
}

function soundForTransition() {
  if (state.phase !== lastPhase) {
    if (state.phase === PHASE.PLAY && lastPhase === PHASE.KICKOFF) playWhistle(audio);
    if (state.phase === PHASE.GOAL) {
      playGoalHorn(audio);
      playWhistle(audio);
    }
    if (state.phase === PHASE.HALFTIME) playWhistle(audio, true);
    if (state.phase === PHASE.PENALTIES) playWhistle(audio, true);
    lastPhase = state.phase;
  }
  if (state.score.home !== lastScoreHome || state.score.away !== lastScoreAway) {
    lastScoreHome = state.score.home;
    lastScoreAway = state.score.away;
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, 1 / 60);
  elapsed += dt;
  if (!frozen) state.crowdTime = elapsed;

  if (!frozen) {
    updateMouseWorld();
    pollMovement(input);
    if (demoMode) {
      // Walk the menus, then play.
      if (state.phase === PHASE.TITLE) input.anyKeyPressed = true;
      if (state.phase === PHASE.FORMATION) input.choice = 99;
      if (state.phase === PHASE.HALFTIME) input.anyKeyPressed = true;
      if (state.phase === PHASE.FULLTIME) input.anyKeyPressed = true;
      autopilotDrive();
    }
    if (input.pausePressed) state.paused = !state.paused;
    if (input.mutePressed) toggleMute(audio);
    if (input.restartPressed && state.phase === PHASE.RESULT) {
      state = createMatch();
      lastPhase = state.phase;
    }
    updateMatch(state, input, dt);
    soundForTransition();
    if (state.keeperSave) {
      playKick(audio);
      state.keeperSave = false;
    }
    clearEdgeTriggers(input);
  }

  drawGame(ctx, state, input);
  if (frozen) {
    // Deterministic scene: one frame is the whole render. Keep drawing the
    // same state so the page stays alive for the screenshot tool. Point the
    // aim line at the goal so the cover reads as an attack in progress.
    input.mouseWorldX = PITCH.x + PITCH.w;
    input.mouseWorldY = PITCH.y + PITCH.h / 2;
    document.title = `Derby Days — scene ${sceneName}`;
  }
}

requestAnimationFrame(frame);
