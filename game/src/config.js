// Derby Days: Cup Run — config.js
// Every tunable number for the match lives here: pitch, teams, formations,
// clock, stamina and set-piece rules. No logic, only data.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The pitch itself (in world units). The canvas adds stands around it.
export const PITCH = {
  x: 140, y: 90, w: 1000, h: 540,
  goalWidth: 150,      // mouth of each goal, in world units
  goalDepth: 26,       // how far the net sticks out past the line
  lineWidth: 3,
};

export const TEAM = {
  HOME: 'home',
  AWAY: 'away',
};

// Original club names, kits and invented squads — nothing borrowed.
export const CLUBS = {
  home: {
    key: 'home',
    name: 'Harbor Rovers',
    short: 'HAR',
    shirt: '#2563eb', shorts: '#f8fafc', socks: '#1e40af',
    accent: '#93c5fd',
  },
  away: {
    key: 'away',
    name: 'Ember Athletic',
    short: 'EMB',
    shirt: '#dc2626', shorts: '#111827', socks: '#7f1d1d',
    accent: '#fca5a5',
  },
};

export const SQUADS = {
  home: [
    { num: 1,  name: 'M. Okafor',   role: 'GK' },
    { num: 2,  name: 'T. Lindqvist', role: 'DF' },
    { num: 5,  name: 'R. Duarte',   role: 'DF' },
    { num: 8,  name: 'K. Tanaka',   role: 'MF' },
    { num: 10, name: 'J. Ferreira', role: 'MF' },
    { num: 7,  name: 'S. Adeyemi',  role: 'MF' },
    { num: 9,  name: 'L. Moreau',   role: 'FW' },
  ],
  away: [
    { num: 1,  name: 'P. Novak',    role: 'GK' },
    { num: 3,  name: 'D. Petrov',   role: 'DF' },
    { num: 4,  name: 'A. Haddad',   role: 'DF' },
    { num: 6,  name: 'C. Osei',     role: 'MF' },
    { num: 11, name: 'F. Ricci',    role: 'MF' },
    { num: 14, name: 'N. Sato',     role: 'MF' },
    { num: 17, name: 'V. Costa',    role: 'FW' },
  ],
};

export const BENCH = {
  home: [
    { num: 15, name: 'E. Walsh', role: 'MF' },
    { num: 19, name: 'O. Grant', role: 'FW' },
    { num: 21, name: 'H. Berg',  role: 'DF' },
  ],
  away: [
    { num: 18, name: 'Y. Kim',   role: 'MF' },
    { num: 20, name: 'B. Hall',  role: 'FW' },
    { num: 22, name: 'G. Frey',  role: 'DF' },
  ],
};

// 7v7 formations: [defenders, midfielders, forwards] behind the keeper.
// Positions are fractions of the pitch (attacking left -> right for home).
export const FORMATIONS = {
  balanced: {
    label: '2-3-1 Balanced',
    hint: 'Solid shape, quick counters down the wings.',
    shape: [2, 3, 1],
  },
  defensive: {
    label: '3-2-1 Wall',
    hint: 'Three at the back. Hard to break down, slow to attack.',
    shape: [3, 2, 1],
  },
  attacking: {
    label: '1-3-2 Blitz',
    hint: 'One defender, two strikers. Goals at both ends.',
    shape: [1, 3, 2],
  },
};

// Match clock: real seconds of play per half; a full match is 90 "minutes"
// where 2 real seconds = 1 match minute.
export const MATCH = {
  halfSeconds: 150,          // 2.5 real minutes per half
  secondsPerMatchMinute: 150 / 45,
  subsAllowed: 3,
  shootoutKicks: 5,
};

// Player movement and stamina.
export const PLAYER = {
  radius: 13,
  jogSpeed: 168,
  sprintSpeed: 238,
  accel: 900,
  tackleRange: 30,
  tackleCooldown: 0.9,
  staminaMax: 100,
  sprintDrain: 13,     // per second while sprinting
  staminaRegen: 5,     // per second while jogging
  tiredBelow: 30,      // below this, speed drops
  tiredSpeedFactor: 0.78,
};

// Ball physics.
export const BALL = {
  radius: 7,
  friction: 0.55,       // ground drag per second
  bounce: 0.45,         // vertical bounce kept on landing
  maxSpeed: 780,
  shotSpeed: 640,
  passSpeed: 420,
  shotRise: 210,        // upward velocity of a shot, for the rising ball
  trapRadius: 22,       // a player traps a loose ball this close
  dribblePush: 26,      // ball is nudged ahead of the dribbler
};

// Set pieces and restarts.
export const SETPIECE = {
  cornerSpotInset: 14,
  freeKickDistance: 150,
  countdownSeconds: 4,  // max wait on a dead ball before auto-take
};

// Crowd.
export const CROWD = {
  rows: 5,
  excitementDecay: 0.25, // per second after a goal
};

// Scenes used by the deterministic screenshot driver (?scene=...).
export const SCENES = ['title', 'formation', 'play', 'goal', 'corner', 'penalties', 'result'];
