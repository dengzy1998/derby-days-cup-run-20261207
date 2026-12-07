// Derby Days: Cup Run — render.js
// Everything the eye sees: the marked pitch, the goals and nets, the crowd
// in the stands, the kits, the rising ball, the scoreboard and every menu.
// Canvas 2D only, no images, no fonts fetched — system fonts throughout.

import { CANVAS_W, CANVAS_H, CLUBS, FORMATIONS, MATCH, PITCH } from './config.js';
import { PHASE, clockText } from './match.js';

const STRIPES = ['#15803d', '#16a34a'];

export function drawGame(ctx, state, ui) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawStands(ctx, state);
  drawPitch(ctx);
  drawGoals(ctx);
  if (state.phase === PHASE.PENALTIES) {
    drawShootoutScene(ctx, state, ui);
  } else {
    drawPlayers(ctx, state, ui);
    drawBall(ctx, state);
  }
  drawScoreboard(ctx, state);
  drawHud(ctx, state, ui);
  if (state.phase === PHASE.TITLE) drawTitle(ctx, state);
  if (state.phase === PHASE.FORMATION) drawFormation(ctx, state);
  if (state.phase === PHASE.GOAL) drawGoalBanner(ctx, state);
  if (state.phase === PHASE.HALFTIME) drawCentreNote(ctx, 'HALF TIME', 'Press any key for the second half — B swaps a tired player.');
  if (state.phase === PHASE.FULLTIME) drawCentreNote(ctx, 'FULL TIME', `Rovers ${state.score.home} — ${state.score.away} Ember. Press any key to continue.`);
  if (state.phase === PHASE.RESULT) drawResult(ctx, state);
  if (state.paused) drawCentreNote(ctx, 'PAUSED', 'Press P to resume.');
  if (state.messageT > 0 && state.message) drawToast(ctx, state.message);
  drawAimLine(ctx, state, ui);
}

// ---- stands and crowd ----

function drawStands(ctx, state) {
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const excitement = state.crowdExcitement;
  const t = state.crowdTime || 0;
  const palette = ['#f8fafc', '#fbbf24', '#38bdf8', '#f472b6', '#a78bfa', '#34d399'];
  for (let row = 0; row < 5; row += 1) {
    const yTop = 8 + row * 15;
    const yBot = CANVAS_H - 12 - row * 15;
    for (let x = 8; x < CANVAS_W - 8; x += 14) {
      const i = row * 97 + x;
      const jump = excitement > 0.05
        ? Math.abs(Math.sin(t * 9 + i * 1.7)) * 9 * excitement
        : Math.sin(t * 1.4 + i) * 0.8;
      ctx.fillStyle = palette[i % palette.length];
      ctx.beginPath();
      ctx.arc(x, yTop + 7 - jump, 3.4, 0, Math.PI * 2);
      ctx.arc(x, yBot + 7 - jump, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Advertising boards between stands and pitch.
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(PITCH.x - 26, PITCH.y - 26, PITCH.w + 52, 14);
  ctx.fillRect(PITCH.x - 26, PITCH.y + PITCH.h + 12, PITCH.w + 52, 14);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DERBY DAYS  •  HARBOR ROVERS  •  EMBER ATHLETIC  •  CUP RUN', CANVAS_W / 2, PITCH.y - 15);
  ctx.fillText('DERBY DAYS  •  NO REPLAYS, ONLY GLORY', CANVAS_W / 2, PITCH.y + PITCH.h + 23);
}

// ---- pitch ----

function drawPitch(ctx) {
  const p = PITCH;
  // Mowing stripes.
  for (let i = 0; i < 10; i += 1) {
    ctx.fillStyle = STRIPES[i % 2];
    ctx.fillRect(p.x + (p.w / 10) * i, p.y, p.w / 10, p.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = p.lineWidth;
  ctx.strokeRect(p.x, p.y, p.w, p.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(p.x + p.w / 2, p.y);
  ctx.lineTo(p.x + p.w / 2, p.y + p.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes and penalty spots, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? p.x : p.x + p.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), p.y + 110, 150, p.h - 220);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), p.y + 190, 62, p.h - 380);
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, p.y + p.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0, p.y + p.h / 2, 52, side === 0 ? -Math.PI / 2 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI * 1.5);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [p.x, p.y, 0], [p.x + p.w, p.y, Math.PI / 2],
    [p.x + p.w, p.y + p.h, Math.PI], [p.x, p.y + p.h, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const p = PITCH;
  const top = p.y + (p.h - p.goalWidth) / 2;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? p.x - p.goalDepth : p.x + p.w;
    // Net: light mesh.
    ctx.fillStyle = 'rgba(226,232,240,0.28)';
    ctx.fillRect(x0, top, p.goalDepth, p.goalWidth);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let y = top; y <= top + p.goalWidth; y += 12) {
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + p.goalDepth, y); ctx.stroke();
    }
    for (let x = x0; x <= x0 + p.goalDepth; x += 12) {
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + p.goalWidth); ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.strokeRect(x0, top, p.goalDepth, p.goalWidth);
  }
}

// ---- players and ball ----

function drawPlayers(ctx, state, ui) {
  const sorted = [...state.players].filter((p) => !p.subbedOff)
    .sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, state, p, ui);
}

function drawPlayer(ctx, state, p, ui) {
  const club = CLUBS[p.team];
  const isActive = state.active === p;
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 10, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Active-player ring + aim direction.
  if (isActive && state.phase === PHASE.PLAY) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: shirt circle, shorts, head.
  ctx.fillStyle = club.shorts;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 4, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = club.shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fcd9b8';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 2, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Facing tick.
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(p.facing) * 14, p.y + Math.sin(p.facing) * 14);
  ctx.stroke();
  // Number and stamina bar.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(p.num), p.x, p.y + 4);
  if (isActive || p.stamina < 45) {
    const w = 30;
    ctx.fillStyle = 'rgba(15,23,42,0.7)';
    ctx.fillRect(p.x - w / 2, p.y - 26, w, 5);
    ctx.fillStyle = p.stamina > 45 ? '#4ade80' : p.stamina > 25 ? '#facc15' : '#ef4444';
    ctx.fillRect(p.x - w / 2, p.y - 26, (w * p.stamina) / 100, 5);
  }
  // Name tag for the active player.
  if (isActive) {
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    const label = `${p.name}  •  ${p.role}`;
    ctx.font = '11px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 12;
    ctx.fillRect(p.x - tw / 2, p.y - 46, tw, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(label, p.x, p.y - 34);
  }
}

function drawBall(ctx, state) {
  const b = state.ball;
  const scale = 1 + b.z / 220;
  const shadowR = 7 * Math.max(0.4, 1 - b.z / 300);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 5, shadowR, shadowR * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  const y = b.y - b.z * 0.55;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(b.x, y, 7 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(b.x, y, 7 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(b.x - 1.5, y - 1, 2.4 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x + 2.5, y + 2, 1.6 * scale, 0, Math.PI * 2);
  ctx.fill();
}

// Pass/shoot aim line from the active player toward the mouse.
function drawAimLine(ctx, state, ui) {
  if (state.phase !== PHASE.PLAY) return;
  const active = state.active;
  if (!active || state.ball.owner !== active) return;
  const mx = ui.mouseWorldX;
  const my = ui.mouseWorldY;
  const d = Math.hypot(mx - active.x, my - active.y);
  if (d < 24) return;
  ctx.strokeStyle = 'rgba(250,204,21,0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(active.x, active.y);
  ctx.lineTo(active.x + ((mx - active.x) / d) * Math.min(d, 130), active.y + ((my - active.y) / d) * Math.min(d, 130));
  ctx.stroke();
  ctx.setLineDash([]);
}

// ---- scoreboard and HUD ----

function drawScoreboard(ctx, state) {
  const w = 430;
  const h = 46;
  const x = (CANVAS_W - w) / 2;
  const y = 10;
  ctx.fillStyle = 'rgba(15,23,42,0.92)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.fillStyle = CLUBS.home.shirt;
  ctx.fillRect(x + 8, y + 8, 14, 30);
  ctx.fillStyle = CLUBS.away.shirt;
  ctx.fillRect(x + w - 22, y + 8, 14, 30);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${CLUBS.home.short}  ${state.score.home} — ${state.score.away}  ${CLUBS.away.short}`, CANVAS_W / 2, y + 24);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  const half = state.phase === PHASE.PENALTIES ? 'PENALTIES'
    : state.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.fillText(`${clockText(state)}  •  ${half}  •  Shots ${state.shots.home}–${state.shots.away} (on target ${state.onTarget.home}–${state.onTarget.away})`, CANVAS_W / 2, y + 40);
}

function drawHud(ctx, state, ui) {
  // Bottom control bar.
  ctx.fillStyle = 'rgba(15,23,42,0.88)';
  roundRect(ctx, 140, CANVAS_H - 34, 1000, 26, 6);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const line = state.phase === PHASE.PLAY
    ? 'WASD / Arrows — move   •   Mouse — aim   •   Click — pass   •   Space — shoot / tackle   •   Shift — sprint   •   Q — switch player   •   B — substitute   •   P — pause'
    : 'Derby Days: Cup Run — Harbor Rovers vs Ember Athletic';
  ctx.fillText(line, CANVAS_W / 2, CANVAS_H - 16);
  // Bench / subs panel, top-left.
  ctx.fillStyle = 'rgba(15,23,42,0.85)';
  roundRect(ctx, 10, 10, 118, 64, 8);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Subs ${MATCH.subsAllowed - state.subsUsed.home}/${MATCH.subsAllowed}`, 20, 28);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  state.bench.home.forEach((b, i) => {
    ctx.fillText(`${b.num} ${b.name}`, 20, 44 + i * 13);
  });
  // Formation tag, top-right.
  ctx.fillStyle = 'rgba(15,23,42,0.85)';
  roundRect(ctx, CANVAS_W - 158, 10, 148, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(FORMATIONS[state.formationKey].label, CANVAS_W - 84, 29);
}

// ---- screens ----

function drawCentreNote(ctx, title, sub) {
  ctx.fillStyle = 'rgba(2,6,23,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, CANVAS_W / 2, CANVAS_H / 2 - 8);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(sub, CANVAS_W / 2, CANVAS_H / 2 + 28);
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(2,6,23,0.78)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DERBY DAYS', CANVAS_W / 2, 210);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('— Cup Run —', CANVAS_W / 2, 256);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('Harbor Rovers vs Ember Athletic  •  7-a-side cup tie  •  90 minutes, then penalties', CANVAS_W / 2, 306);
  ctx.fillText('Pick a formation, shape the move, and finish it. Sprint drains stamina — use the bench.', CANVAS_W / 2, 334);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press any key to choose your formation', CANVAS_W / 2, 420);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('WASD move  •  Mouse aim  •  Click pass  •  Space shoot  •  Q switch  •  B substitute', CANVAS_W / 2, 470);
}

function drawFormation(ctx, state) {
  ctx.fillStyle = 'rgba(2,6,23,0.82)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Choose your formation', CANVAS_W / 2, 110);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Press 1, 2 or 3 — then Enter or click to kick off.', CANVAS_W / 2, 140);
  const keys = ['balanced', 'defensive', 'attacking'];
  keys.forEach((key, i) => {
    const f = FORMATIONS[key];
    const x = 240 + i * 280;
    const y = 180;
    const w = 240;
    const h = 300;
    const selected = state.formationKey === key;
    ctx.fillStyle = selected ? 'rgba(250,204,21,0.16)' : 'rgba(15,23,42,0.9)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#facc15' : '#475569';
    ctx.lineWidth = selected ? 3 : 1.5;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`[${i + 1}] ${f.label}`, x + w / 2, y + 40);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    wrapText(ctx, f.hint, x + w / 2, y + 66, w - 24, 18);
    drawMiniPitch(ctx, x + 40, y + 120, w - 80, 130, f.shape);
  });
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('ENTER — kick off', CANVAS_W / 2, 540);
}

function drawMiniPitch(ctx, x, y, w, h, shape) {
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  const cols = [0.16, 0.38, 0.62, 0.86];
  const [defs, mids, fwds] = shape;
  const counts = [1, defs, mids, fwds];
  counts.forEach((n, ci) => {
    for (let i = 0; i < n; i += 1) {
      const px = x + w * cols[ci];
      const py = y + h * ((i + 1) / (n + 1));
      ctx.fillStyle = ci === 0 ? '#facc15' : '#2563eb';
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function drawGoalBanner(ctx, state) {
  ctx.fillStyle = 'rgba(2,6,23,0.45)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL!', CANVAS_W / 2, 300);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(state.goalBanner, CANVAS_W / 2, 344);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`Scorer: ${state.goalScorer || '—'}`, CANVAS_W / 2, 380);
}

function drawResult(ctx, state) {
  const winner = state.winner || (state.score.home > state.score.away ? 'home' : 'away');
  const club = CLUBS[winner];
  ctx.fillStyle = 'rgba(2,6,23,0.8)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const shootout = state.phase === PHASE.RESULT && state.shootout.kicks.length > 0;
  ctx.fillText(shootout ? 'CUP WINNERS!' : 'FULL TIME', CANVAS_W / 2, 220);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${club.name} lift the Derby Days Cup`, CANVAS_W / 2, 268);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`Final score: Rovers ${state.score.home} — ${state.score.away} Ember`, CANVAS_W / 2, 308);
  if (shootout) {
    const hg = state.shootout.kicks.filter((k) => k.team === 'home' && k.scored).length;
    const ag = state.shootout.kicks.filter((k) => k.team === 'away' && k.scored).length;
    ctx.fillText(`Penalties: Rovers ${hg} — ${ag} Ember`, CANVAS_W / 2, 338);
  }
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Shots ${state.shots.home}–${state.shots.away}  •  Passes ${state.stats.passes}  •  Tackles ${state.stats.tackles}  •  Fouls ${state.stats.fouls}  •  Corners ${state.stats.corners}`, CANVAS_W / 2, 378);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press R to play again', CANVAS_W / 2, 440);
}

function drawShootoutScene(ctx, state, ui) {
  // Penalty spot view: reuse the pitch, place kicker and keeper.
  drawPlayers(ctx, state, ui);
  drawBall(ctx, state);
  const so = state.shootout;
  const kicks = so.kicks;
  ctx.fillStyle = 'rgba(15,23,42,0.9)';
  roundRect(ctx, CANVAS_W / 2 - 260, 70, 520, 92, 10);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const turnName = so.turn === 'home' ? 'Rovers' : 'Ember';
  ctx.fillText(so.phase === 'done' ? 'Shootout over' : `${turnName} to take — round ${so.round}`, CANVAS_W / 2, 100);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Press 1 (left), 2 (centre) or 3 (right), then Enter to strike.', CANVAS_W / 2, 126);
  // Kick dots.
  kicks.forEach((k, i) => {
    const x = CANVAS_W / 2 - 150 + i * 34;
    ctx.fillStyle = k.scored ? '#4ade80' : '#ef4444';
    ctx.beginPath();
    ctx.arc(x, 148, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText(k.team === 'home' ? 'H' : 'A', x, 152);
  });
  if (so.phase === 'struck') {
    const last = kicks[kicks.length - 1];
    ctx.fillStyle = last && last.scored ? '#4ade80' : '#ef4444';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(last && last.scored ? 'SCORED!' : last ? 'SAVED / MISSED' : '', CANVAS_W / 2, 210);
  }
}

function drawToast(ctx, text) {
  ctx.fillStyle = 'rgba(15,23,42,0.9)';
  const w = ctx.measureText(text).width + 28;
  roundRect(ctx, (CANVAS_W - w) / 2, CANVAS_H - 72, w, 28, 6);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, CANVAS_W / 2, CANVAS_H - 53);
}

// ---- helpers ----

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, yy);
      line = word;
      yy += lineH;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, cx, yy);
}
