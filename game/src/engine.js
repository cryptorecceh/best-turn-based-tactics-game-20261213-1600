// LOWTIDE LEGION — battle engine. Pure logic, no DOM: the same module drives
// the browser game and the node logic tests. Initiative is per-unit (speed
// order interleaves heroes and enemies), each unit moves once and acts once.

import { BOARD_W, BOARD_H, TERRAIN, ABILITIES, ITEMS, HERO_CLASSES, HERO_NAMES, ENEMY_KINDS, DIFFICULTIES, TIDE_CYCLE } from './data.js';

let nextUnitId = 1;

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function createBattle(mission, difficultyId = 'storm', seed = 12345) {
  const diff = DIFFICULTIES[difficultyId] || DIFFICULTIES.storm;
  const battle = {
    mission, difficulty: diff, rng: makeRng(seed), seed,
    grid: mission.map.map((row) => row.split('')),
    units: [], round: 1, queue: [], queueIndex: 0,
    items: { ...(mission.items || { tonic: 2, bomb: 1 }) },
    litBeacons: new Set(), log: [], over: null, // 'victory' | 'defeat'
    kills: 0, heroDeaths: 0, damageDealt: 0,
    telegraphs: [], // boss tidal-wave rows: {y, round}
  };
  for (const [kind, x, y] of mission.heroes) battle.units.push(spawnHero(kind, x, y));
  for (const [kind, x, y] of mission.enemies) battle.units.push(spawnEnemy(kind, x, y, diff));
  startRound(battle, true);
  return battle;
}

export function spawnHero(kind, x, y) {
  const c = HERO_CLASSES[kind];
  return baseUnit({ kind, side: 'hero', name: HERO_NAMES[kind], className: c.name, title: c.title, ...pickStats(c), x, y, abilities: [...c.abilities], color: c.color, dark: c.dark, weapon: c.weapon });
}

export function spawnEnemy(kind, x, y, diff = DIFFICULTIES.storm) {
  const c = ENEMY_KINDS[kind];
  const hp = Math.round(c.hp * diff.enemyHp);
  return baseUnit({
    kind, side: c.construct ? 'hero' : 'enemy', name: c.name, className: c.name, title: c.boss ? 'Boss of the Drowned Fleet' : 'Drowned Fleet',
    hp, maxHp: hp, atk: c.atk + (c.construct ? 0 : diff.enemyAtk), def: c.def, spd: c.spd, mov: c.mov,
    range: [...c.range], x, y, abilities: [...c.abilities], color: c.color, dark: c.dark, weapon: c.weapon,
    boss: !!c.boss, healer: !!c.healer, floats: !!c.floats, construct: !!c.construct, phase: 1,
  });
}

function pickStats(c) {
  return { hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, spd: c.spd, mov: c.mov, range: [...c.range] };
}

function baseUnit(u) {
  return {
    id: nextUnitId++, alive: true, shield: 0, statuses: {}, cooldowns: {},
    hasMoved: false, hasActed: false, movedTiles: 0, px: u.x, py: u.y, flash: 0, ...u,
  };
}

export function tideOf(battle) { return TIDE_CYCLE[(battle.round - 1) % TIDE_CYCLE.length]; }

export function terrainAt(battle, x, y) {
  const ch = battle.grid[y][x];
  const t = TERRAIN[ch];
  if (t.floods && tideOf(battle).level === 2) {
    return { ...t, name: 'Flooded Sandbar', cost: 3, def: -1, hazard: 3, flooded: true };
  }
  return t;
}

export function unitAt(battle, x, y) {
  return battle.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function effectiveSpeed(unit) { return unit.spd - (unit.statuses.slow ? 3 : 0); }
export function effectiveMove(unit) { return Math.max(0, unit.mov - (unit.statuses.slow ? 2 : 0)); }

// ---- initiative queue -------------------------------------------------------
export function buildQueue(battle) {
  return battle.units.filter((u) => u.alive)
    .sort((a, b) => effectiveSpeed(b) - effectiveSpeed(a) || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
}

export function activeUnit(battle) {
  while (battle.queueIndex < battle.queue.length) {
    const u = battle.units.find((v) => v.id === battle.queue[battle.queueIndex]);
    if (u && u.alive) return u;
    battle.queueIndex++;
  }
  // queue exhausted (e.g. the tail units died): roll into the next round
  if (!battle.over && battle.queue.length && !battle._rollingRound) {
    battle._rollingRound = true;
    startRound(battle);
    battle._rollingRound = false;
    if (!battle.over) return activeUnit(battle);
  }
  return null;
}

export function startRound(battle, first = false) {
  if (!first) {
    battle.round++;
    spawnWaves(battle);
    resolveTelegraphs(battle);
    const tide = tideOf(battle);
    log(battle, `${tide.icon} Round ${battle.round} — ${tide.name}. ${tide.note}`);
    if (battle.mission.objective.kind === 'survive' && battle.round > battle.mission.objective.rounds) {
      return endBattle(battle, 'victory', 'The causeway held. The waves break and retreat.');
    }
  } else {
    log(battle, `⚔ ${battle.mission.name} — ${battle.mission.objective.text}`);
  }
  for (const u of battle.units) { u.hasMoved = false; u.hasActed = false; u.movedTiles = 0; }
  battle.queue = buildQueue(battle);
  battle.queueIndex = 0;
  checkEnd(battle);
}

function spawnWaves(battle) {
  for (const wave of battle.mission.waves || []) {
    if (wave.round !== battle.round) continue;
    for (const [kind, x, y] of wave.spawns) {
      let sx = x, sy = y;
      if (unitAt(battle, sx, sy)) { const free = findFreeTileNear(battle, x, y); if (!free) continue; sx = free.x; sy = free.y; }
      const u = spawnEnemy(kind, sx, sy, battle.difficulty);
      battle.units.push(u);
      log(battle, `🌊 A ${u.name} surges out of the surf!`);
    }
  }
}

export function findFreeTileNear(battle, x, y) {
  for (let r = 1; r < 5; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (inBounds(nx, ny) && !terrainAt(battle, nx, ny).blocked && !unitAt(battle, nx, ny)) return { x: nx, y: ny };
    }
  }
  return null;
}

// ---- movement: Dijkstra over terrain costs, enemies block, allies pass ----
export function reachableTiles(battle, unit) {
  const budget = effectiveMove(unit);
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const frontier = [{ x: unit.x, y: unit.y, d: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.d - b.d);
    const cur = frontier.shift();
    if (cur.d > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(battle, nx, ny);
      if (t.blocked && !unit.floats) continue;
      const occupant = unitAt(battle, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass enemies
      const cost = unit.floats ? 1 : t.cost;
      const nd = cur.d + cost;
      if (nd > budget) continue;
      if (nd < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), nd);
        prev.set(key(nx, ny), key(cur.x, cur.y));
        frontier.push({ x: nx, y: ny, d: nd });
      }
    }
  }
  // cannot stop on an occupied tile (except own start)
  for (const k of [...dist.keys()]) {
    const [x, y] = k.split(',').map(Number);
    const occ = unitAt(battle, x, y);
    if (occ && occ.id !== unit.id) dist.delete(k);
  }
  return { dist, prev };
}

export function pathTo(reach, unit, x, y) {
  const path = [];
  let k = key(x, y);
  if (!reach.dist.has(k)) return null;
  while (k !== key(unit.x, unit.y)) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    k = reach.prev.get(k);
    if (!k) return null;
  }
  return path;
}

export function moveUnit(battle, unit, x, y) {
  const reach = reachableTiles(battle, unit);
  const path = pathTo(reach, unit, x, y);
  if (!path) return null;
  unit.movedTiles = path.length;
  unit.x = x; unit.y = y; unit.hasMoved = true;
  return path;
}

// ---- combat -----------------------------------------------------------------
export function attackRangeOf(battle, unit) {
  const bonus = terrainAt(battle, unit.x, unit.y).rangeBonus || 0;
  return [unit.range[0], unit.range[1] + (unit.range[1] > 1 ? bonus : 0)];
}

export function canAttack(battle, unit, target) {
  if (!target || !target.alive || target.side === unit.side) return false;
  const d = manhattan(unit, target);
  const [lo, hi] = attackRangeOf(battle, unit);
  return d >= lo && d <= hi;
}

export function tilesInRange(battle, unit, range) {
  const tiles = [];
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= range[0] && d <= range[1]) tiles.push({ x, y });
  }
  return tiles;
}

// Deterministic forecast shown before committing: hit%, damage, crit, counter.
export function combatForecast(battle, attacker, defender, powerBonus = 0, opts = {}) {
  const defTerrain = terrainAt(battle, defender.x, defender.y);
  const atkTerrain = terrainAt(battle, attacker.x, attacker.y);
  let hit = 85 + (atkTerrain.accBonus || 0) - (defTerrain.cover || 0);
  if (defender.statuses.marked) hit += 25;
  if (defender.statuses.veil) hit -= 40;
  if (opts.guaranteed) hit = 100;
  hit = Math.max(5, Math.min(100, hit));
  let dmg = Math.max(1, attacker.atk + powerBonus - defender.def - (defTerrain.def || 0));
  if (defender.statuses.marked) dmg += 3;
  if (opts.flankBonus && isFlanked(battle, defender, attacker)) dmg += opts.flankBonus;
  if (opts.fixedDamage != null) dmg = opts.fixedDamage;
  const critChance = opts.noCrit ? 0 : 10 + Math.max(0, effectiveSpeed(attacker) - effectiveSpeed(defender)) * 2;
  const counter = !opts.noCounter && defender.alive && canAttack(battle, defender, attacker)
    ? Math.max(1, Math.floor((defender.atk - attacker.def - (terrainAt(battle, attacker.x, attacker.y).def || 0)) * 0.7))
    : 0;
  return { hit, dmg, critChance: Math.min(40, critChance), counter, kills: dmg >= defender.hp + defender.shield };
}

export function isFlanked(battle, defender, attacker) {
  return battle.units.some((u) => u.alive && u.side === attacker.side && u.id !== attacker.id && manhattan(u, defender) === 1);
}

function dealDamage(battle, target, rawDmg, source, events) {
  let dmg = rawDmg;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed; dmg -= absorbed;
    if (absorbed) events.push({ type: 'shield', unit: target, amount: absorbed });
  }
  target.hp -= dmg; target.flash = 1;
  events.push({ type: 'damage', unit: target, amount: dmg, source });
  if (source && source.side === 'hero') battle.damageDealt += dmg;
  if (target.hp <= 0 && target.alive) killUnit(battle, target, source, events);
  return dmg;
}

function killUnit(battle, unit, source, events) {
  unit.hp = 0; unit.alive = false; unit.shield = 0;
  events.push({ type: 'death', unit });
  log(battle, `💀 ${unit.name} ${unit.side === 'hero' ? 'falls!' : 'is destroyed!'}`);
  if (unit.side === 'enemy') battle.kills++;
  if (unit.side === 'hero' && !unit.construct) battle.heroDeaths++;
  if (unit.boss && unit.phase === 1) { /* phase handled on damage, death is death */ }
  checkEnd(battle);
}

export function applyStatus(unit, status, turns) {
  if (!status) return;
  unit.statuses[status] = Math.max(unit.statuses[status] || 0, turns);
}

// One basic attack. Returns event list for animation/log.
export function performAttack(battle, attacker, target, powerBonus = 0, opts = {}) {
  const events = [];
  const fc = combatForecast(battle, attacker, target, powerBonus, opts);
  const roll = battle.rng() * 100;
  if (roll > fc.hit) {
    events.push({ type: 'miss', unit: target, source: attacker });
    log(battle, `${attacker.name} attacks ${target.name} — MISS (${fc.hit}% hit)`);
  } else {
    const crit = battle.rng() * 100 < fc.critChance;
    const dmg = crit ? Math.round(fc.dmg * 1.6) : fc.dmg;
    dealDamage(battle, target, dmg, attacker, events);
    if (crit) events.push({ type: 'crit', unit: target });
    log(battle, `${attacker.name} hits ${target.name} for ${dmg}${crit ? ' CRIT!' : ''} (${target.hp}/${target.maxHp} HP)`);
    if (opts.status && target.alive) applyStatus(target, opts.status, opts.statusTurns || 2);
    if (opts.knockback && target.alive) knockback(battle, attacker, target, opts.knockback, events);
  }
  // counterattack if defender survived and can reach
  if (target.alive && fc.counter > 0 && !opts.noCounter) {
    dealDamage(battle, attacker, fc.counter, target, events);
    log(battle, `${target.name} counters ${attacker.name} for ${fc.counter}`);
  }
  attacker.hasActed = true;
  checkBossPhase(battle, target, events);
  checkEnd(battle);
  return events;
}

function knockback(battle, attacker, target, tiles, events) {
  const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
  for (let i = 0; i < tiles; i++) {
    const nx = target.x + dx, ny = target.y + dy;
    if (!inBounds(nx, ny) || terrainAt(battle, nx, ny).blocked || unitAt(battle, nx, ny)) {
      dealDamage(battle, target, 3, attacker, events);
      log(battle, `${target.name} slams into an obstacle (+3)`);
      return;
    }
    target.x = nx; target.y = ny;
  }
  events.push({ type: 'knockback', unit: target });
}

function checkBossPhase(battle, unit, events) {
  if (unit && unit.boss && unit.alive && unit.phase === 1 && unit.hp <= unit.maxHp / 2) {
    unit.phase = 2; unit.atk += 3; unit.spd += 2;
    log(battle, '⚓ The Drowned Admiral tears off his barnacled coat — PHASE 2! ATK/SPD up, tidal waves incoming!');
    events.push({ type: 'bossPhase', unit });
  }
}

// ---- abilities & items --------------------------------------------------------
export function abilityReady(unit, abilityId) { return !(unit.cooldowns[abilityId] > 0); }

export function aoeTiles(battle, caster, ability, tx, ty) {
  const tiles = [];
  const add = (x, y) => { if (inBounds(x, y)) tiles.push({ x, y }); };
  if (ability.aoe === 'single') add(tx, ty);
  else if (ability.aoe === 'cross') { add(tx, ty); add(tx + 1, ty); add(tx - 1, ty); add(tx, ty + 1); add(tx, ty - 1); }
  else if (ability.aoe === 'blast') { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) add(tx + dx, ty + dy); }
  else if (ability.aoe === 'nova') { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) add(caster.x + dx, caster.y + dy); }
  else if (ability.aoe === 'line') {
    add(tx, ty);
    const dx = Math.sign(tx - caster.x), dy = Math.sign(ty - caster.y);
    if (Math.abs(tx - caster.x) + Math.abs(ty - caster.y) === 1 || dx === 0 || dy === 0) add(tx + dx, ty + dy);
  }
  return tiles;
}

export function validAbilityTarget(battle, caster, ability, tx, ty) {
  const d = Math.abs(tx - caster.x) + Math.abs(ty - caster.y);
  if (ability.target === 'self') return tx === caster.x && ty === caster.y;
  if (d < ability.range[0] || d > ability.range[1]) return false;
  const occ = unitAt(battle, tx, ty);
  if (ability.target === 'enemy') return !!occ && occ.side !== caster.side;
  if (ability.target === 'ally') return !!occ && occ.side === caster.side;
  if (ability.target === 'tile') {
    if (ability.kind === 'summon') return !occ && !terrainAt(battle, tx, ty).blocked;
    return true;
  }
  return false;
}

// Apply an ability or item at a target tile. Caller validates first.
export function performAbility(battle, caster, def, tx, ty) {
  const events = [];
  const tiles = aoeTiles(battle, caster, def, tx, ty);
  log(battle, `${def.icon} ${caster.name} uses ${def.name}!`);
  if (def.kind === 'summon') {
    const count = def.summonCount || 1;
    for (let i = 0; i < count; i++) {
      const spot = i === 0 && !unitAt(battle, tx, ty) && def.target === 'tile'
        ? { x: tx, y: ty } : findFreeTileNear(battle, caster.x, caster.y);
      if (!spot) break;
      const u = spawnEnemy(def.summon, spot.x, spot.y, battle.difficulty);
      if (def.summon === 'turret') { u.side = 'hero'; u.name = "Bram's Turret"; }
      battle.units.push(u);
      events.push({ type: 'summon', unit: u });
      log(battle, `⚙ ${u.name} joins the battle!`);
    }
  } else if (def.kind === 'shield') {
    for (const t of [{ x: caster.x, y: caster.y }, ...tiles]) {
      const u = unitAt(battle, t.x, t.y);
      if (u && u.side === caster.side) { u.shield += def.power; events.push({ type: 'shieldUp', unit: u, amount: def.power }); }
    }
  } else if (def.kind === 'heal') {
    const targets = def.aoe === 'nova'
      ? tiles.map((t) => unitAt(battle, t.x, t.y)).filter(Boolean)
      : [unitAt(battle, tx, ty)].filter(Boolean);
    for (const u of targets) {
      if (u.side === caster.side) {
        const healed = Math.min(def.power, u.maxHp - u.hp);
        u.hp += healed;
        if (def.cleanse) for (const s of ['burn', 'poison', 'slow', 'marked']) delete u.statuses[s];
        events.push({ type: 'heal', unit: u, amount: healed });
        log(battle, `💧 ${u.name} restored ${healed} HP`);
      } else if (def.cleanse) { // purifying wave burns the drowned
        dealDamage(battle, u, def.power, caster, events);
        log(battle, `🌊 The wave scorches ${u.name} for ${def.power}`);
      }
    }
    if (def.target === 'self' && def.aoe === 'single') { /* tonic handled below */ }
  } else if (def.kind === 'buff') {
    const u = def.target === 'self' ? caster : unitAt(battle, tx, ty);
    if (u) { applyStatus(u, def.status, def.statusTurns); events.push({ type: 'status', unit: u, status: def.status }); }
    if (def.extraMove) caster.hasMoved = false;
  } else if (def.kind === 'damage') {
    const isItem = !!ITEMS[def.id];
    for (const t of tiles) {
      const u = unitAt(battle, t.x, t.y);
      if (!u || u.side === caster.side) continue;
      if (isItem) {
        dealDamage(battle, u, def.power, caster, events);
        log(battle, `🧨 ${u.name} takes ${def.power} blast damage`);
      } else {
        performAttack(battle, caster, u, def.power, {
          status: def.status, statusTurns: def.statusTurns, knockback: def.knockback,
          flankBonus: def.flankBonus, noCounter: def.aoe !== 'single',
        });
      }
      checkBossPhase(battle, u, events);
    }
  }
  if (def.cooldown) caster.cooldowns[def.id] = def.cooldown + 1; // ticks down at own turn start
  caster.hasActed = true;
  checkEnd(battle);
  return events;
}

// ---- turn flow ----------------------------------------------------------------
export function beginUnitTurn(battle, unit) {
  const events = [];
  for (const id of Object.keys(unit.cooldowns)) if (unit.cooldowns[id] > 0) unit.cooldowns[id]--;
  // damage-over-time statuses tick at turn start
  if (unit.statuses.burn) { dealDamage(battle, unit, 4, null, events); log(battle, `🔥 ${unit.name} burns for 4`); }
  if (unit.alive && unit.statuses.poison) { dealDamage(battle, unit, 3, null, events); log(battle, `☠ ${unit.name} is poisoned for 3`); }
  for (const s of Object.keys(unit.statuses)) {
    if (s === 'stun') continue; // consumed below
    unit.statuses[s]--;
    if (unit.statuses[s] <= 0) delete unit.statuses[s];
  }
  if (unit.alive && unit.statuses.stun) {
    delete unit.statuses.stun;
    unit.hasMoved = true; unit.hasActed = true;
    log(battle, `💫 ${unit.name} is stunned and loses the turn!`);
    events.push({ type: 'stunned', unit });
  }
  checkEnd(battle);
  return events;
}

export function endUnitTurn(battle, unit) {
  const events = [];
  if (unit.alive) {
    const t = terrainAt(battle, unit.x, unit.y);
    if (t.hazard && !unit.floats) { dealDamage(battle, unit, t.hazard, null, events); log(battle, `${t.glyph} ${unit.name} is cut by the ${t.name} (${t.hazard})`); }
    if (unit.alive && t.heal) {
      const healed = Math.min(t.heal, unit.maxHp - unit.hp);
      if (healed > 0) { unit.hp += healed; events.push({ type: 'heal', unit, amount: healed }); log(battle, `✦ The shrine restores ${unit.name} (${healed} HP)`); }
    }
    // beacon capture: a hero ending its turn on a shrine lights it
    if (unit.alive && unit.side === 'hero' && t.id === 'shrine') {
      const k = key(unit.x, unit.y);
      if (!battle.litBeacons.has(k)) {
        battle.litBeacons.add(k);
        log(battle, `🏮 ${unit.name} lights the beacon! (${battle.litBeacons.size} lit)`);
        events.push({ type: 'beacon', unit });
      }
    }
  }
  battle.queueIndex++;
  if (!battle.over && battle.queueIndex >= battle.queue.length) startRound(battle);
  checkEnd(battle);
  return events;
}

function resolveTelegraphs(battle) {
  const due = battle.telegraphs.filter((t) => t.round === battle.round);
  battle.telegraphs = battle.telegraphs.filter((t) => t.round !== battle.round);
  for (const t of due) {
    log(battle, `🌊 TIDAL WAVE crashes across row ${t.y + 1}!`);
    for (const u of battle.units.filter((v) => v.alive && v.y === t.y && v.side === 'hero')) {
      dealDamage(battle, u, 12, null, []);
      log(battle, `🌊 ${u.name} is smashed by the wave (12)`);
    }
  }
}

export function checkEnd(battle) {
  if (battle.over) return battle.over;
  const heroesAlive = battle.units.some((u) => u.alive && u.side === 'hero' && !u.construct);
  const enemiesAlive = battle.units.some((u) => u.alive && u.side === 'enemy');
  const bossAlive = battle.units.some((u) => u.alive && u.boss);
  const obj = battle.mission.objective;
  if (!heroesAlive) return endBattle(battle, 'defeat', 'The legion is swallowed by the tide…');
  if (obj.kind === 'rout' && !enemiesAlive) return endBattle(battle, 'victory', 'Every drowned foe is broken. The beach is ours!');
  if (obj.kind === 'boss' && !bossAlive) return endBattle(battle, 'victory', 'The Admiral sinks for the last time. The tide turns!');
  if (obj.kind === 'seize' && battle.litBeacons.size >= 1) return endBattle(battle, 'victory', 'The beacon blazes over the water!');
  if (obj.kind === 'beacons' && battle.litBeacons.size >= obj.count) return endBattle(battle, 'victory', 'Both lanterns burn — the channel is safe!');
  return null;
}

function endBattle(battle, result, message) {
  if (battle.over) return battle.over;
  battle.over = result;
  battle.overMessage = message;
  log(battle, result === 'victory' ? `🏆 VICTORY — ${message}` : `🌑 DEFEAT — ${message}`);
  return result;
}

export function scoreBattle(battle) {
  const heroes = battle.units.filter((u) => u.side === 'hero' && !u.construct);
  const hpFrac = heroes.reduce((s, u) => s + Math.max(0, u.hp), 0) / heroes.reduce((s, u) => s + u.maxHp, 0);
  const parBonus = Math.max(0, (battle.mission.par + 2 - battle.round)) * 120;
  const score = Math.round(
    (battle.over === 'victory' ? 1000 : 200) + hpFrac * 600 + parBonus +
    battle.kills * 60 - battle.heroDeaths * 200 + battle.difficulty.scoreBonus,
  );
  const rank = battle.over !== 'victory' ? '—' : score >= 2400 ? 'S' : score >= 2000 ? 'A' : score >= 1600 ? 'B' : 'C';
  return { score, rank, hpFrac, parBonus };
}

export function log(battle, text) {
  battle.log.push(text);
  if (battle.log.length > 60) battle.log.shift();
}

export { ABILITIES, ITEMS };
