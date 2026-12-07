[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/dengzy1998/derby-days-cup-run-20261207/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/dengzy1998/derby-days-cup-run-20261207/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# Derby Days: Cup Run

A complete top-down 2D soccer game built for the [make.fun best soccer game bounty](https://make.fun/c/best-soccer-game-20261207-1600): **Harbor Rovers vs Ember Athletic**, a 7-a-side cup tie with tactics, set pieces, stamina and substitutions — and penalties if it ends level.

## Play it

Serve `game/` with any static server and open `game/index.html` in desktop Chrome:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

No build step, no network requests, no libraries — plain Canvas 2D and WebAudio, all synthesized in code.

## Controls

| Input | Action |
|---|---|
| WASD / Arrow keys | Move the active player (yellow ring) |
| Mouse | Aim passes and shots (dashed aim line) |
| Left click | Pass to the teammate in the aim direction |
| Space | Shoot (with the ball) / tackle (without it) |
| Shift | Sprint — drains stamina |
| Q | Switch to the nearest teammate |
| B | Substitute the most tired outfield player |
| P / Esc | Pause · M mute · R restart after full time |

## What's in the match

- **Pre-match tactics** — pick one of three formations (2-3-1 Balanced, 3-2-1 Wall, 1-3-2 Blitz) before kick-off.
- **Full match** — two halves on a 90-minute clock, half-time, and a result screen with match stats.
- **Set pieces** — throw-ins, corners, goal kicks and free kicks (mistimed tackles from behind are fouls).
- **Stamina + substitutions** — sprinting drains stamina, tired players slow down, three subs from the bench.
- **Penalty shootout** — level at full time? Five kicks each, then sudden death, to decide the cup.
- **Feel** — passes that travel, shots that rise off the turf, a keeper who dives and parries, and a crowd that jumps to its feet when the ball crosses the line.
- **Demo mode** — open with `?demo=1` and the autopilot plays the match by itself. `?scene=goal|play|corner|penalties|formation|title` renders a fixed deterministic moment (used for the screenshots).

## Layout

```
game/
  index.html            page shell, canvas + styles
  src/
    config.js           pitch, clubs, squads, formations, tuning
    random.js           seeded RNG + small vector helpers
    input.js            keyboard + mouse state
    physics.js          ball, players, goals, trapping, dribbling
    ai.js               pressing, positioning, keepers, tackling
    match.js            phases, clock, goals, set pieces, subs, shootout
    render.js           pitch, crowd, kits, scoreboard, menus
    audio.js            synthesized whistle, kicks, crowd, goal horn
    scenes.js           deterministic screenshot scenes (?scene=...)
    main.js             bootstrap, game loop, demo autopilot
main.ts                 hand-in program: copies game/ + screenshots/ to /output
                        and writes /output/dossier.json
screenshots/           real browser renders of the game
vendor/makefun-game.ts  the kit's dossier library, unchanged
```

All names, clubs, players and art are original. No assets are fetched from the network.

## License

MIT — see [LICENSE](LICENSE).

---

Built for the make.fun bounty — enter your own game at https://make.fun/?ref=01wh7qnm
