// LOWTIDE LEGION — enemy AI. Every drowned unit (and the engineer's turret)
// plans one full turn: where to move, then attack / ability / heal / summon.
// Scoring favours kills, soft targets (healers, mages), low-HP prey and safe
// ground; ranged units keep their distance, healers hang back and mend,
// the Admiral raises husks and telegraphs tidal waves in phase 2.

import { ABILITIES, BOARD_W } from './data.js';
import {
  reachableTiles, pathTo, moveUnit, canAttack, combatForecast, performAttack,
  performAbility, abilityReady, validAbilityTarget, aoeTiles, terrainAt,
  manhattan, unitAt, log, endUnitTurn, beginUnitTurn, activeUnit,
} from './engine.js';

function targetValue(unit) {
  let v = 0;
  if (unit.kind === 'cleric' || unit.healer) v += 18;
  if (unit.kind === 'mage' || unit.kind === 'archer') v += 12;
  if (unit.boss) v += 10;
  v += (1 - unit.hp / unit.maxHp) * 25; // finish the wounded
  return v;
}

function tileSafety(battle, unit, x, y) {
  const t = terrainAt(battle, x, y);
  let s = (t.def || 0) * 3 + (t.cover || 0) * 0.15;
  if (t.hazard && !unit.floats) s -= 14;
  // standing next to many foes is dangerous for fragile units
  const foesNear = battle.units.filter((u) => u.alive && u.side !== unit.side && Math.abs(u.x - x) + Math.abs(u.y - y) === 1).length;
  if (unit.range[1] > 1 || unit.healer) s -= foesNear * 9;
  return s;
}

// Plan one unit turn without executing it. Returns
// { path, moveTo, action: {kind, targetId?, abilityId?, tx, ty} }
export function planUnitTurn(battle, unit) {
  const foes = battle.units.filter((u) => u.alive && u.side !== unit.side);
  const allies = battle.units.filter((u) => u.alive && u.side === unit.side);
  if (!foes.length) return { path: [], moveTo: null, action: { kind: 'wait' } };

  // Boss behaviour first: raise husks when outnumbered, telegraph waves in phase 2.
  if (unit.boss) {
    const minions = allies.filter((u) => !u.boss).length;
    if (abilityReady(unit, 'raiseHusks') && minions <= 2) {
      return { path: [], moveTo: null, action: { kind: 'ability', abilityId: 'raiseHusks', tx: unit.x, ty: unit.y } };
    }
    if (unit.phase === 2 && battle.round % 2 === 0 && !battle.telegraphs.length) {
      const rowCounts = new Map();
      for (const f of foes) rowCounts.set(f.y, (rowCounts.get(f.y) || 0) + 1);
      const [bestRow, count] = [...rowCounts.entries()].sort((a, b) => b[1] - a[1])[0];
      if (count >= 2) return { path: [], moveTo: null, action: { kind: 'telegraph', ty: bestRow } };
    }
  }

  const reach = reachableTiles(battle, unit);
  const stops = [...reach.dist.keys()].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; });
  let best = null;
  const consider = (score, stop, action) => {
    if (!best || score > best.score) best = { score, stop, action };
  };

  for (const stop of stops) {
    const ghost = { ...unit, x: stop.x, y: stop.y };
    const safety = tileSafety(battle, unit, stop.x, stop.y);
    const movedPenalty = (stop.x === unit.x && stop.y === unit.y) ? 0 : 0.5;

    // healing allies (siren / cleric-style AI)
    for (const abilityId of unit.abilities) {
      const def = ABILITIES[abilityId];
      if (!abilityReady(unit, abilityId)) continue;
      if (def.kind === 'heal' && def.target === 'ally') {
        for (const ally of allies) {
          if (ally.hp > ally.maxHp * 0.65) continue;
          const d = Math.abs(ally.x - stop.x) + Math.abs(ally.y - stop.y);
          if (d >= def.range[0] && d <= def.range[1]) {
            consider(60 + (ally.maxHp - ally.hp) * 1.6 + safety, stop,
              { kind: 'ability', abilityId, tx: ally.x, ty: ally.y, targetId: ally.id });
          }
        }
      }
      if (def.kind === 'damage') {
        // score the best target tile for this ability from this stop
        for (const foe of foes) {
          const d = Math.abs(foe.x - stop.x) + Math.abs(foe.y - stop.y);
          if (d < def.range[0] || d > def.range[1]) continue;
          const tiles = aoeTiles(battle, ghost, def, foe.x, foe.y);
          let score = safety - movedPenalty;
          for (const t of tiles) {
            const occ = unitAt(battle, t.x, t.y);
            if (occ && occ.side !== unit.side) {
              const fc = combatForecast(battle, ghost, occ, def.power, { noCounter: true });
              score += fc.dmg * (fc.hit / 100) * 2.2 + targetValue(occ) + (fc.kills ? 70 : 0);
              if (def.status) score += 10;
            } else if (occ && occ.side === unit.side) score -= 45; // no friendly fire
          }
          consider(score, stop, { kind: 'ability', abilityId, tx: foe.x, ty: foe.y, targetId: foe.id });
        }
      }
    }

    // basic attacks
    for (const foe of foes) {
      if (!canAttack(battle, ghost, foe)) continue;
      const fc = combatForecast(battle, ghost, foe);
      let score = fc.dmg * (fc.hit / 100) * 2.2 + targetValue(foe) + safety - movedPenalty;
      if (fc.kills) score += 80;
      score -= fc.counter * 0.8;
      // ranged units prefer shooting from max range
      if (unit.range[1] > 1) score += manhattan(ghost, foe) * 1.5;
      consider(score, stop, { kind: 'attack', targetId: foe.id, tx: foe.x, ty: foe.y });
    }
  }

  if (best && best.score > 4) {
    const path = pathTo(reach, unit, best.stop.x, best.stop.y) || [];
    return { path, moveTo: best.stop, action: best.action };
  }

  // Nothing in reach: advance on the nearest foe (healers keep a gap).
  let bestStop = { x: unit.x, y: unit.y }, bestScore = -Infinity;
  for (const stop of stops) {
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - stop.x) + Math.abs(f.y - stop.y)));
    let score = -nearest * 6 + tileSafety(battle, unit, stop.x, stop.y);
    if (unit.healer && nearest < 3) score -= (3 - nearest) * 20;
    if (unit.range[1] > 1 && nearest === 1) score -= 12;
    // drift toward the map centre shrine line so waves keep pressure on
    score -= Math.abs(stop.x - BOARD_W / 2) * 0.2;
    if (score > bestScore) { bestScore = score; bestStop = stop; }
  }
  return { path: pathTo(reach, unit, bestStop.x, bestStop.y) || [], moveTo: bestStop, action: { kind: 'wait' } };
}

// Execute a planned turn instantly (tests, autoplay). The browser animates
// the same plan step by step instead.
export function executePlan(battle, unit, plan) {
  const events = [];
  if (plan.moveTo && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y)) {
    moveUnit(battle, unit, plan.moveTo.x, plan.moveTo.y);
  }
  const a = plan.action;
  if (a.kind === 'attack') {
    const target = battle.units.find((u) => u.id === a.targetId);
    if (target && target.alive && canAttack(battle, unit, target)) events.push(...performAttack(battle, unit, target));
  } else if (a.kind === 'ability') {
    const def = ABILITIES[a.abilityId];
    if (validAbilityTarget(battle, unit, def, a.tx, a.ty) || def.target === 'self') {
      events.push(...performAbility(battle, unit, def, a.tx, a.ty));
    }
  } else if (a.kind === 'telegraph') {
    battle.telegraphs.push({ y: a.ty, round: battle.round + 1 });
    log(battle, `⚓ The Admiral raises his anchor — a TIDAL WAVE will smash row ${a.ty + 1} next round! Move!`);
    unit.hasActed = true;
  }
  return events;
}

// Drive every consecutive non-hero turn (enemies + turrets) to completion.
// Used by logic tests and the autoplay simulation.
export function runAiTurns(battle, maxTurns = 200) {
  let turns = 0;
  while (!battle.over && turns < maxTurns) {
    const unit = activeUnit(battle);
    if (!unit) break;
    if (unit.side === 'hero' && !unit.construct) break;
    beginUnitTurn(battle, unit);
    if (unit.alive && !unit.hasActed) executePlan(battle, unit, planUnitTurn(battle, unit));
    endUnitTurn(battle, unit);
    turns++;
  }
  return turns;
}
