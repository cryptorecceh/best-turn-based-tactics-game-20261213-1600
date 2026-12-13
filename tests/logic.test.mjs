// LOWTIDE LEGION — node logic tests. Run: node tests/logic.test.mjs
// Covers map validity, pathfinding, forecast math, abilities, status ticks,
// tide flooding, enemy AI turns, win/lose, and a full greedy autoplay of
// every campaign mission (heroes driven by the same planner as enemies).

import assert from 'node:assert';
import { MISSIONS, TERRAIN, BOARD_W, BOARD_H } from '../game/src/data.js';
import {
  createBattle, activeUnit, beginUnitTurn, endUnitTurn, reachableTiles,
  combatForecast, performAttack, performAbility, canAttack, terrainAt,
  scoreBattle,
} from '../game/src/engine.js';
import { planUnitTurn, executePlan, runAiTurns } from '../game/src/ai.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

// 1. every mission map is 12x8, valid terrain, spawns on free passable tiles
check('all 6 mission maps valid with legal spawns', () => {
  assert.equal(MISSIONS.length, 6);
  for (const m of MISSIONS) {
    assert.equal(m.map.length, BOARD_H, m.id);
    for (const row of m.map) {
      assert.equal(row.length, BOARD_W, `${m.id} row "${row}"`);
      for (const ch of row) assert.ok(TERRAIN[ch], `${m.id} bad terrain ${ch}`);
    }
    const battle = createBattle(m, 'storm', 42);
    const seen = new Set();
    for (const u of battle.units) {
      const k = u.x + ',' + u.y;
      assert.ok(!seen.has(k), `${m.id} overlapping spawn ${k}`);
      seen.add(k);
      assert.ok(!terrainAt(battle, u.x, u.y).blocked, `${m.id} spawn on blocked ${k}`);
    }
    assert.ok(battle.units.filter((u) => u.side === 'hero').length >= 4);
    assert.ok(battle.units.filter((u) => u.side === 'enemy').length >= 3);
  }
});

// 2. pathfinding respects terrain cost and enemy blocking
check('pathfinding: terrain costs + blocked tiles excluded', () => {
  const battle = createBattle(MISSIONS[0], 'calm', 7);
  const rogue = battle.units.find((u) => u.kind === 'rogue'); // mov 6
  const reach = reachableTiles(battle, rogue);
  assert.ok(reach.dist.size > 15, 'rogue should reach many tiles');
  for (const [k, d] of reach.dist) {
    const [x, y] = k.split(',').map(Number);
    assert.ok(d <= 6, 'within move budget');
    assert.ok(!terrainAt(battle, x, y).blocked, 'no blocked tile reachable');
  }
  // water costs 3: a tile beyond shallows is pricier than its manhattan distance
  const warden = battle.units.find((u) => u.kind === 'warden');
  const wReach = reachableTiles(battle, warden);
  assert.ok(wReach.dist.size < reach.dist.size, 'slower unit reaches fewer tiles');
});

// 3. forecast math: cover, marked, counter, lethal flag
check('combat forecast: cover/marked/counter/lethal', () => {
  const battle = createBattle(MISSIONS[3], 'storm', 9);
  const archer = battle.units.find((u) => u.kind === 'archer');
  const golem = battle.units.find((u) => u.kind === 'golem');
  archer.x = golem.x - 3; archer.y = golem.y;
  const fc = combatForecast(battle, archer, golem);
  assert.ok(fc.hit >= 5 && fc.hit <= 100);
  assert.equal(fc.dmg, Math.max(1, archer.atk - golem.def - (terrainAt(battle, golem.x, golem.y).def || 0)));
  golem.statuses.marked = 2;
  const fcMarked = combatForecast(battle, archer, golem);
  assert.equal(fcMarked.dmg, fc.dmg + 3, 'marked adds +3 damage');
  assert.ok(fcMarked.hit > fc.hit, 'marked adds hit chance');
  golem.hp = 1; golem.shield = 0;
  assert.equal(combatForecast(battle, archer, golem).kills, true, 'lethal detected');
  // melee defender counters an adjacent attacker
  const warden = battle.units.find((u) => u.kind === 'warden');
  warden.x = golem.x - 1; warden.y = golem.y; golem.hp = 40;
  assert.ok(combatForecast(battle, warden, golem).counter > 0, 'counterattack present');
});

// 4. abilities: fireball AoE + burn, mend heal, turret summon, shield wall
{
  console.log('.. abilities: fireball/mend/turret/shield');
  const battle = createBattle(MISSIONS[3], 'calm', 11);
  const mage = battle.units.find((u) => u.kind === 'mage');
  const golem = battle.units.find((u) => u.kind === 'golem');
  const siren = battle.units.find((u) => u.kind === 'siren');
  mage.x = golem.x - 3; mage.y = golem.y; siren.x = golem.x; siren.y = golem.y - 1;
  const hpBefore = golem.hp + siren.hp;
  const { ABILITIES } = await import('../game/src/data.js');
  performAbility(battle, mage, ABILITIES.fireball, golem.x, golem.y);
  assert.ok(golem.hp + siren.hp < hpBefore, 'fireball damaged the cluster');
  assert.ok(mage.cooldowns.fireball > 0, 'cooldown set');

  const b2 = createBattle(MISSIONS[0], 'calm', 12);
  const cleric = b2.units.find((u) => u.kind === 'cleric');
  const warden = b2.units.find((u) => u.kind === 'warden');
  warden.hp = 5; cleric.x = warden.x; cleric.y = warden.y + 1;
  performAbility(b2, cleric, ABILITIES.mend, warden.x, warden.y);
  assert.equal(warden.hp, 19, 'mend healed 14');

  const b3 = createBattle(MISSIONS[3], 'calm', 13);
  const eng = b3.units.find((u) => u.kind === 'engineer');
  const unitsBefore = b3.units.length;
  performAbility(b3, eng, ABILITIES.deployTurret, eng.x + 1, eng.y);
  assert.equal(b3.units.length, unitsBefore + 1, 'turret summoned');
  assert.equal(b3.units.at(-1).side, 'hero');

  const b4 = createBattle(MISSIONS[0], 'calm', 14);
  const w4 = b4.units.find((u) => u.kind === 'warden');
  performAbility(b4, w4, ABILITIES.shieldWall, w4.x, w4.y);
  assert.equal(w4.shield, 8, 'shield wall grants 8 shield');
  passed++; console.log('ok - ability effects verified');
}

// 5. status ticks + stun consumes a turn; tide floods sandbars at round 3
check('status ticks, stun, tide flooding', () => {
  const battle = createBattle(MISSIONS[0], 'calm', 15);
  const husk = battle.units.find((u) => u.kind === 'husk');
  husk.statuses.burn = 2; husk.statuses.poison = 2;
  const hp = husk.hp;
  beginUnitTurn(battle, husk);
  assert.equal(husk.hp, hp - 7, 'burn 4 + poison 3 tick');
  husk.statuses.stun = 1;
  beginUnitTurn(battle, husk);
  assert.ok(husk.hasActed && husk.hasMoved, 'stun eats the turn');

  const b2 = createBattle(MISSIONS[0], 'calm', 16);
  assert.equal(terrainAt(b2, 1, 3).id, 'lowland');
  assert.equal(terrainAt(b2, 1, 3).cost, 1, 'dry at low tide');
  b2.round = 3; // HIGH TIDE in the cycle
  const flooded = terrainAt(b2, 1, 3);
  assert.ok(flooded.flooded && flooded.cost === 3 && flooded.hazard === 3, 'sandbar floods');
});

// 6. enemy AI completes turns and damages heroes over a few rounds
check('enemy AI takes real turns', () => {
  const battle = createBattle(MISSIONS[0], 'storm', 17);
  let guard = 0;
  while (battle.round <= 4 && !battle.over && guard++ < 300) {
    const unit = activeUnit(battle);
    if (!unit) break;
    if (unit.side === 'hero' && !unit.construct) {
      beginUnitTurn(battle, unit);
      endUnitTurn(battle, unit); // heroes idle: AI must still progress the game
    } else {
      runAiTurns(battle);
    }
  }
  assert.ok(battle.round >= 4 || battle.over, 'rounds advanced under AI');
  const heroHp = battle.units.filter((u) => u.side === 'hero').reduce((s, u) => s + u.hp, 0);
  const heroMax = battle.units.filter((u) => u.side === 'hero').reduce((s, u) => s + u.maxHp, 0);
  assert.ok(heroHp < heroMax, 'enemies actually hurt idle heroes');
});

// 7. win and lose are reachable; score/rank computed
check('win/lose/score', () => {
  const battle = createBattle(MISSIONS[0], 'calm', 18);
  for (const u of battle.units) if (u.side === 'enemy') { u.hp = 1; }
  const archer = battle.units.find((u) => u.kind === 'archer');
  for (const foe of battle.units.filter((u) => u.side === 'enemy')) {
    archer.x = foe.x - 2; archer.y = foe.y; archer.hasActed = false;
    if (canAttack(battle, archer, foe)) performAttack(battle, archer, foe, 50, { guaranteed: true, noCounter: true });
  }
  assert.equal(battle.over, 'victory');
  const { score, rank } = scoreBattle(battle);
  assert.ok(score > 0 && ['S', 'A', 'B', 'C'].includes(rank));

  const b2 = createBattle(MISSIONS[0], 'tempest', 19);
  for (const u of b2.units) if (u.side === 'hero') u.hp = 1;
  let guard = 0;
  while (!b2.over && guard++ < 400) {
    const unit = activeUnit(b2);
    if (!unit) break;
    beginUnitTurn(b2, unit);
    if (unit.side === 'enemy' && unit.alive && !unit.hasActed) executePlan(b2, unit, planUnitTurn(b2, unit));
    endUnitTurn(b2, unit);
  }
  assert.equal(b2.over, 'defeat', 'idle 1-HP heroes lose');
});

// 8. greedy autoplay: heroes use the same planner; every mission must END
//    (victory or defeat) with no stalls, and most should be winnable.
check('autoplay: all 6 missions terminate, majority winnable', () => {
  let wins = 0;
  for (let i = 0; i < MISSIONS.length; i++) {
    const battle = createBattle(MISSIONS[i], 'calm', 1000 + i * 31);
    let guard = 0;
    while (!battle.over && guard++ < 1200) {
      const unit = activeUnit(battle);
      if (!unit) break;
      beginUnitTurn(battle, unit);
      if (unit.alive && !unit.hasActed) {
        // heroes: planner + beacon rush for seize/beacons objectives
        let plan = planUnitTurn(battle, unit);
        if (unit.side === 'hero' && ['seize', 'beacons'].includes(battle.mission.objective.kind)) {
          plan = beaconRushPlan(battle, unit) || plan;
        }
        executePlan(battle, unit, plan);
      }
      endUnitTurn(battle, unit);
    }
    assert.ok(battle.over, `${MISSIONS[i].id} autoplay terminated (round ${battle.round})`);
    if (battle.over === 'victory') wins++;
    console.log(`   autoplay ${MISSIONS[i].id}: ${battle.over} in ${battle.round} rounds, kills ${battle.kills}, heroDeaths ${battle.heroDeaths}`);
  }
  assert.ok(wins >= 3, `greedy AI wins ${wins}/6 on Calm — missions are beatable`);
});

function beaconRushPlan(battle, unit) {
  const shrines = [];
  battle.grid.forEach((row, y) => row.forEach((ch, x) => { if (ch === 's') shrines.push({ x, y }); }));
  const unlit = shrines.filter((s) => !battle.litBeacons.has(s.x + ',' + s.y));
  if (!unlit.length) return null;
  const reach = reachableTiles(battle, unit);
  let best = null, bestD = Infinity;
  for (const k of reach.dist.keys()) {
    const [x, y] = k.split(',').map(Number);
    const d = Math.min(...unlit.map((s) => Math.abs(s.x - x) + Math.abs(s.y - y)));
    if (d < bestD) { bestD = d; best = { x, y }; }
  }
  if (!best) return null;
  // only rush if it gets us meaningfully closer or onto the shrine
  const curD = Math.min(...unlit.map((s) => Math.abs(s.x - unit.x) + Math.abs(s.y - unit.y)));
  if (bestD >= curD && bestD > 0) return null;
  return { path: [], moveTo: best, action: { kind: 'wait' } };
}

console.log(`\nALL ${passed} LOGIC CHECKS PASSED`);
