# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/cryptorecceh/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/cryptorecceh/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

## 🏮 LOWTIDE LEGION — Reef Tactics

Turn-based grid tactics on a bright reef coast: seven lantern-keepers against
the Drowned Fleet, on a battlefield **the tide rewrites every round** — low
sandbars flood at high tide, so the map itself is a weapon.

Built for make.fun's ["Make the best turn-based tactics game"](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) bounty ($100 in USDC).

### Play

Open `game/index.html` in a desktop browser (or serve the folder with any
static server, e.g. `npx serve game`). No build step, no network requests —
everything, including the synthesized music and sound effects, is generated
locally. Progress (unlocks, ranks, best scores) saves in your browser.

### What's inside

- **6 campaign missions** — rout, light the beacon, hold the causeway against
  waves, break the reef nest, light twin lanterns, and slay the Drowned
  Admiral. Unlock progression, S/A/B/C ranks, score vs par, 3 difficulties.
- **7 hero classes**, each with move/range/HP/ATK/DEF/SPD and **2 abilities**
  (14 total): Shield Wall, Lantern Slam (stun), Piercing Thrust, Vault Charge
  (knockback), Arrow Volley, Mark Prey, Pyre Fireball (burning 3×3), Ember
  Nova, Tide Mend, Purifying Wave, Deploy Turret, Scatter Bomb (slow),
  Backstab (flank bonus), Smoke Veil — plus Sun Tonics and Reef Bombs.
- **8 enemy kinds + a two-phase boss**: husks, barnacle brutes, poison eels,
  slowing jellies, coral golems, healing sirens, skitter crabs, and the
  Admiral, who raises husks and telegraphs row-wide tidal waves.
- **Real tactics systems**: speed-based initiative queue interleaving both
  sides, Dijkstra pathfinding over terrain costs, blue movement / red attack
  range overlays, combat forecast (hit % / damage / crit / counter) before
  you commit, terrain cover & defense (grove, hill, ruins, reef, shrine,
  shallows, flooded sandbars), status effects (burn, poison, stun, slow,
  marked, veil, shield), undo-move, and an enemy AI that focuses wounded and
  soft targets, heals its own, keeps ranged distance, and avoids hazards.
- **Presentation**: hand-drawn canvas units with distinct silhouettes,
  particles, floating combat text, screen shake, WebAudio marimba-and-surf
  music loop + synthesized SFX with mute, full keyboard + mouse controls and
  an in-game codex (press H).

### Controls

Mouse: click a blue tile to move, a red foe to attack, ability buttons then a
target. Keyboard: WASD/arrows cursor, Enter confirm, Esc cancel, Tab inspect,
1–4 abilities/items, U undo move, Space end unit, R restart, M mute, H codex.

### Layout

- `game/` — the playable static game (`index.html`, `style.css`, `src/`
  ES modules split by job: `data`, `engine`, `ai`, `render`, `ui`, `audio`,
  `main`). The engine and AI are pure logic with no DOM, so they run in node.
- `screenshots/` — 4 real renders of the game (cover battle, boss ability,
  campaign map, victory rank).
- `main.ts` — Node 22 entrypoint: copies `game/` + `screenshots/` to the
  output dir and writes `dossier.json` via `vendor/makefun-game.ts`
  (the kit's library, unchanged).
- `tests/` — node logic tests (`node tests/logic.test.mjs`).

### Verify

```sh
node tests/logic.test.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```
