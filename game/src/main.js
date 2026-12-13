// LOWTIDE LEGION — game controller: screens, input (mouse + keyboard),
// turn flow with animated enemy AI, screenshot staging, save progress.

import { MISSIONS, ABILITIES, ITEMS, BOARD_W, BOARD_H } from './data.js';
import {
  createBattle, activeUnit, beginUnitTurn, endUnitTurn, reachableTiles, pathTo,
  moveUnit, canAttack, combatForecast, performAttack, performAbility,
  validAbilityTarget, aoeTiles, tilesInRange, attackRangeOf, unitAt, tideOf,
  scoreBattle, abilityReady, log as battleLog,
} from './engine.js';
import { planUnitTurn, executePlan } from './ai.js';
import { drawBattle, TILE } from './render.js';
import { initAudio, startMusic, setMuted, isMuted, sfx } from './audio.js';
import * as ui from './ui.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 20261213);

const state = {
  screen: 'title', // title | campaign | battle
  battle: null, missionIndex: 0, difficulty: 'storm',
  inspectId: null, cursor: { x: 1, y: 1 }, hover: null,
  armed: null, // abilityId or 'item:tonic'
  undoSnapshot: null, animating: false, begunKey: null,
  floaters: [], particles: [], shake: 0, battleToken: 0,
  progress: loadProgress(), helpReturn: null,
};

function loadProgress() {
  try { return JSON.parse(localStorage.getItem('lowtide-legion') || '{}'); } catch { return {}; }
}
function saveProgress() {
  try { localStorage.setItem('lowtide-legion', JSON.stringify(state.progress)); } catch { /* private mode */ }
}

// ---- stage scaling -----------------------------------------------------------
function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  document.getElementById('stage').style.transform = `scale(${scale})`;
}
addEventListener('resize', fitStage); fitStage();

// ---- screens -------------------------------------------------------------------
function showTitle() {
  state.screen = 'title';
  ui.showScreen(ui.titleScreenHtml(state.progress));
  document.getElementById('btnPlay').addEventListener('click', () => { initAudio(); startMusic(); sfx.select(); showCampaign(); });
  document.getElementById('btnHow').addEventListener('click', () => showHelp('title'));
}

function showCampaign() {
  state.screen = 'campaign';
  ui.showScreen(ui.campaignScreenHtml(state.progress, state.difficulty));
  document.querySelectorAll('[data-diff]').forEach((b) => b.addEventListener('click', () => {
    state.difficulty = b.dataset.diff; sfx.select(); showCampaign();
  }));
  document.querySelectorAll('[data-mission]').forEach((b) => b.addEventListener('click', () => {
    initAudio(); startMusic(); startMission(Number(b.dataset.mission));
  }));
  document.getElementById('btnBackTitle').addEventListener('click', showTitle);
}

function showHelp(returnTo) {
  state.helpReturn = returnTo || state.screen;
  ui.showScreen(ui.helpScreenHtml());
  document.getElementById('btnCloseHelp').addEventListener('click', () => {
    sfx.select();
    if (state.helpReturn === 'battle' && state.battle && !state.battle.over) { state.screen = 'battle'; ui.hideScreen(); refreshPanels(); }
    else if (state.helpReturn === 'campaign') showCampaign();
    else showTitle();
  });
}

function startMission(index, seed = SEED + index * 977) {
  state.missionIndex = index;
  state.battle = createBattle(MISSIONS[index], state.difficulty, seed);
  state.screen = 'battle';
  state.armed = null; state.undoSnapshot = null; state.begunKey = null;
  state.floaters = []; state.particles = []; state.battleToken++;
  ui.hideScreen();
  const first = activeUnit(state.battle);
  state.inspectId = first?.id;
  state.cursor = first ? { x: first.x, y: first.y } : { x: 1, y: 1 };
  ui.announce(`${MISSIONS[index].name}. ${MISSIONS[index].objective.text}`);
  refreshPanels();
  if (!SHOT) advanceTurn(); // screenshot staging sets the scene by hand
}

// ---- turn flow -------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function advanceTurn() {
  const battle = state.battle;
  if (!battle || battle.over) return finishIfOver();
  const unit = activeUnit(battle);
  if (!unit) return;
  const beginKey = `${battle.round}:${unit.id}:${battle.queueIndex}`;
  if (state.begunKey !== beginKey) {
    state.begunKey = beginKey;
    const events = beginUnitTurn(battle, unit);
    playEvents(events);
    if (battle.over) return finishIfOver();
  }
  state.inspectId = unit.id;
  state.cursor = { x: unit.x, y: unit.y };
  state.armed = null; state.undoSnapshot = null;
  refreshPanels();

  if (unit.side === 'enemy' || unit.construct) {
    state.animating = true;
    refreshPanels();
    const token = state.battleToken;
    await sleep(SHOT ? 0 : 420);
    if (token !== state.battleToken) return;
    if (unit.alive && !unit.hasActed) {
      const plan = planUnitTurn(battle, unit);
      if (plan.path.length) await animatePath(unit, plan.path, token);
      if (token !== state.battleToken) return;
      const events = executePlan(battle, unit, plan);
      playEvents(events, unit);
      await sleep(SHOT ? 0 : 520);
      if (token !== state.battleToken) return;
    }
    endUnitTurn(battle, unit);
    state.animating = false;
    if (battle.over) return finishIfOver();
    return advanceTurn();
  }

  // hero turn
  if (unit.hasActed && unit.hasMoved) { // stunned
    state.animating = true;
    await sleep(SHOT ? 0 : 650);
    endUnitTurn(battle, unit);
    state.animating = false;
    if (battle.over) return finishIfOver();
    return advanceTurn();
  }
  sfx.turn();
  refreshPanels();
}

function finishIfOver() {
  const battle = state.battle;
  if (!battle?.over) return;
  state.animating = false;
  const result = scoreBattle(battle);
  if (battle.over === 'victory') {
    sfx.victory();
    const p = state.progress;
    p.unlocked = Math.max(p.unlocked || 1, Math.min(MISSIONS.length, state.missionIndex + 2));
    p.ranks = p.ranks || {}; p.scores = p.scores || {};
    if (!p.scores[battle.mission.id] || result.score > p.scores[battle.mission.id]) {
      p.scores[battle.mission.id] = result.score;
      p.ranks[battle.mission.id] = result.rank;
    }
    saveProgress();
  } else sfx.defeat();
  refreshPanels();
  setTimeout(() => {
    if (state.battle !== battle) return;
    ui.showScreen(ui.resultScreenHtml(battle, result, state.missionIndex >= MISSIONS.length - 1));
    document.getElementById('btnNextMission')?.addEventListener('click', () => startMission(state.missionIndex + 1));
    document.getElementById('btnRetry').addEventListener('click', () => startMission(state.missionIndex));
    document.getElementById('btnToCampaign').addEventListener('click', showCampaign);
  }, SHOT ? 0 : 900);
}

async function animatePath(unit, path, token) {
  sfx.move();
  for (const step of path) {
    const fromX = unit.px, fromY = unit.py;
    for (let i = 1; i <= 6; i++) {
      unit.px = fromX + (step.x - fromX) * (i / 6);
      unit.py = fromY + (step.y - fromY) * (i / 6);
      await sleep(26);
      if (token !== state.battleToken) return;
    }
    unit.px = step.x; unit.py = step.y;
  }
}

// ---- event playback: floaters, particles, sfx -------------------------------------
function playEvents(events, actor = null) {
  for (const e of events || []) {
    const u = e.unit;
    if (!u) continue;
    const fx = u.px * TILE + TILE / 2, fy = u.py * TILE + 6;
    if (e.type === 'damage') {
      state.floaters.push({ x: fx, y: fy, text: `-${e.amount}`, color: u.side === 'hero' ? '#ff8fa3' : '#ffd60a', life: 1, big: e.amount >= 14 });
      burst(fx, fy + 26, u.side === 'hero' ? '#ef476f' : '#ffb703', 10);
      if (e.amount >= 14) state.shake = Math.max(state.shake, 7);
      sfx.hurt();
    } else if (e.type === 'miss') {
      state.floaters.push({ x: fx, y: fy, text: 'MISS', color: '#e8fbff', life: 1 });
      sfx.miss();
    } else if (e.type === 'crit') {
      state.floaters.push({ x: fx, y: fy - 24, text: 'CRIT!', color: '#ff8500', life: 1.1, big: true });
      sfx.crit();
    } else if (e.type === 'heal') {
      state.floaters.push({ x: fx, y: fy, text: `+${e.amount}`, color: '#57cc5e', life: 1 });
      burst(fx, fy + 26, '#57cc5e', 8); sfx.heal();
    } else if (e.type === 'shield' || e.type === 'shieldUp') {
      state.floaters.push({ x: fx, y: fy, text: `🛡${e.amount}`, color: '#8ecae6', life: 0.9 });
      sfx.shield();
    } else if (e.type === 'death') {
      state.floaters.push({ x: fx, y: fy - 8, text: '💀', color: '#fff', life: 1.2, big: true });
      burst(fx, fy + 26, u.color, 22); sfx.death();
    } else if (e.type === 'beacon') {
      state.floaters.push({ x: fx, y: fy - 14, text: '🏮 LIT!', color: '#ffd60a', life: 1.3, big: true });
      burst(fx, fy + 20, '#ffd60a', 26); sfx.beacon();
    } else if (e.type === 'summon') {
      burst(fx, fy + 26, '#8ecae6', 16); sfx.summon();
    } else if (e.type === 'bossPhase') {
      state.floaters.push({ x: fx, y: fy - 16, text: '⚓ PHASE 2!', color: '#ef476f', life: 1.4, big: true });
      state.shake = 10; sfx.wave();
    } else if (e.type === 'stunned') {
      state.floaters.push({ x: fx, y: fy, text: '💫 STUNNED', color: '#ffd60a', life: 1.1 });
    }
  }
  if (actor && events?.length) { /* actor sfx chosen by event kinds above */ }
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 2.2;
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, r: 2 + Math.random() * 3.4, color, life: 1 });
  }
}

// ---- player actions -----------------------------------------------------------------
function currentHero() {
  const unit = state.battle ? activeUnit(state.battle) : null;
  return unit && unit.side === 'hero' && !unit.construct && !state.animating && !state.battle.over ? unit : null;
}

function armedDef() {
  if (!state.armed) return null;
  return state.armed.startsWith('item:') ? ITEMS[state.armed.slice(5)] : ABILITIES[state.armed];
}

async function heroMove(unit, x, y) {
  const reach = reachableTiles(state.battle, unit);
  const path = pathTo(reach, unit, x, y);
  if (!path || !path.length) { sfx.error(); return; }
  state.undoSnapshot = { x: unit.x, y: unit.y };
  moveUnit(state.battle, unit, x, y);
  state.animating = true;
  await animatePath(unit, path, state.battleToken);
  state.animating = false;
  state.cursor = { x, y };
  refreshPanels();
}

function heroAttack(unit, target) {
  const events = performAttack(state.battle, unit, target);
  sfx[unit.weapon === 'bow' ? 'arrow' : unit.weapon === 'flame' ? 'fire' : 'sword']();
  playEvents(events, unit);
  afterHeroAction(unit);
}

function heroAbility(unit, def, tx, ty) {
  const isItem = state.armed?.startsWith('item:');
  if (isItem) state.battle.items[def.id]--;
  const events = performAbility(state.battle, unit, def, tx, ty);
  sfx[def.id === 'fireball' || def.id === 'emberNova' ? 'fire' : def.kind === 'heal' ? 'heal' : def.id === 'bomb' || def.id === 'scatterBomb' ? 'bomb' : 'shield']();
  playEvents(events, unit);
  state.armed = null;
  afterHeroAction(unit);
}

function afterHeroAction(unit) {
  state.undoSnapshot = null;
  refreshPanels();
  if (state.battle.over) return finishIfOver();
  // auto-end the unit once it has both moved and acted (or cannot move)
  if (unit.hasActed) {
    setTimeout(() => { if (currentHero() === unit) endHeroTurn(unit); }, SHOT ? 0 : 480);
  }
}

function endHeroTurn(unit) {
  const events = endUnitTurn(state.battle, unit);
  playEvents(events);
  state.armed = null; state.undoSnapshot = null;
  if (state.battle.over) return finishIfOver();
  advanceTurn();
}

function onAction(id) {
  initAudio(); startMusic();
  const unit = currentHero();
  if (!unit) return;
  if (id === 'end') { sfx.select(); return endHeroTurn(unit); }
  if (id === 'undo') {
    if (state.undoSnapshot && !unit.hasActed) {
      unit.x = state.undoSnapshot.x; unit.y = state.undoSnapshot.y;
      unit.px = unit.x; unit.py = unit.y; unit.hasMoved = false; unit.movedTiles = 0;
      state.undoSnapshot = null; sfx.select(); refreshPanels();
    }
    return;
  }
  if (id.startsWith('ability:') || id.startsWith('item:')) {
    const key = id.startsWith('ability:') ? id.slice(8) : id;
    const def = key.startsWith('item:') ? ITEMS[key.slice(5)] : ABILITIES[key];
    if (def.target === 'self' && def.aoe !== 'nova') { // tonic / smoke veil: instant
      state.armed = key;
      return heroAbility(unit, def, unit.x, unit.y);
    }
    if (def.target === 'self' && def.aoe === 'nova') { // shield wall / nova / wave: instant around self
      state.armed = key;
      return heroAbility(unit, def, unit.x, unit.y);
    }
    state.armed = state.armed === key ? null : key;
    sfx.select();
    refreshPanels();
  }
}

// Click / Enter on a board tile.
function activateTile(x, y) {
  initAudio(); startMusic();
  const battle = state.battle;
  if (!battle || state.screen !== 'battle') return;
  state.cursor = { x, y };
  const clicked = unitAt(battle, x, y);
  if (clicked) state.inspectId = clicked.id;
  const unit = currentHero();
  if (!unit) { refreshPanels(); return; }

  if (state.armed) {
    const def = armedDef();
    if (validAbilityTarget(battle, unit, def, x, y)) return heroAbility(unit, def, x, y);
    sfx.error();
    ui.els.hint().textContent = `✖ Invalid target for ${def.name} — pick a highlighted tile (Esc cancels)`;
    refreshPanels();
    return;
  }
  if (clicked && clicked.side === 'enemy' && !unit.hasActed && canAttack(battle, unit, clicked)) {
    return heroAttack(unit, clicked);
  }
  if (!unit.hasMoved && !(x === unit.x && y === unit.y)) {
    const reach = reachableTiles(battle, unit);
    if (reach.dist.has(x + ',' + y)) return heroMove(unit, x, y);
  }
  if (clicked && clicked.id !== unit.id) sfx.select();
  refreshPanels();
}

canvas.addEventListener('click', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left) / rect.width * BOARD_W);
  const y = Math.floor((ev.clientY - rect.top) / rect.height * BOARD_H);
  if (x >= 0 && x < BOARD_W && y >= 0 && y < BOARD_H) activateTile(x, y);
});
canvas.addEventListener('mousemove', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left) / rect.width * BOARD_W);
  const y = Math.floor((ev.clientY - rect.top) / rect.height * BOARD_H);
  if (x >= 0 && x < BOARD_W && y >= 0 && y < BOARD_H) {
    state.hover = { x, y };
    const u = state.battle && unitAt(state.battle, x, y);
    if (u) state.inspectId = u.id;
    refreshPanels(false);
  }
});

addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'm') { initAudio(); const m = setMuted(!isMuted()); document.getElementById('btnMute').textContent = m ? '🔇' : '🔊'; return; }
  if (k === 'h') { showHelp(state.screen); return; }
  if (state.screen !== 'battle' || !state.battle) return;
  const unit = currentHero();
  const moveCursor = (dx, dy) => {
    state.cursor.x = Math.max(0, Math.min(BOARD_W - 1, state.cursor.x + dx));
    state.cursor.y = Math.max(0, Math.min(BOARD_H - 1, state.cursor.y + dy));
    const u = unitAt(state.battle, state.cursor.x, state.cursor.y);
    if (u) state.inspectId = u.id;
    refreshPanels(false);
  };
  if (k === 'arrowleft' || k === 'a') moveCursor(-1, 0);
  else if (k === 'arrowright' || k === 'd') moveCursor(1, 0);
  else if (k === 'arrowup' || k === 'w') moveCursor(0, -1);
  else if (k === 'arrowdown' || k === 's') moveCursor(0, 1);
  else if (k === 'enter') activateTile(state.cursor.x, state.cursor.y);
  else if (k === 'escape') { state.armed = null; sfx.select(); refreshPanels(); }
  else if (k === 'tab') {
    ev.preventDefault();
    const heroes = state.battle.units.filter((u) => u.alive && u.side === 'hero');
    const idx = heroes.findIndex((u) => u.id === state.inspectId);
    const next = heroes[(idx + 1) % heroes.length];
    if (next) { state.inspectId = next.id; state.cursor = { x: next.x, y: next.y }; sfx.select(); refreshPanels(false); }
  }
  else if (k === ' ' || k === 'e') { ev.preventDefault(); if (unit) endHeroTurn(unit); }
  else if (k === 'u') onAction('undo');
  else if (k === 'r') startMission(state.missionIndex);
  else if (['1', '2', '3', '4'].includes(k) && unit) {
    const ids = [...unit.abilities.map((a) => 'ability:' + a), 'item:tonic', 'item:bomb'];
    onAction(ids[Number(k) - 1]);
  }
});

document.getElementById('btnHelp').addEventListener('click', () => showHelp(state.screen));
document.getElementById('btnMute').addEventListener('click', () => {
  initAudio(); const m = setMuted(!isMuted());
  document.getElementById('btnMute').textContent = m ? '🔇' : '🔊';
});
document.getElementById('btnRestart').addEventListener('click', () => { if (state.battle) startMission(state.missionIndex); });
document.getElementById('btnCampaign').addEventListener('click', showCampaign);

// ---- panels + render loop ------------------------------------------------------------
function forecastFor() {
  const battle = state.battle;
  const unit = currentHero() || (battle && activeUnit(battle));
  if (!battle || !unit || unit.side !== 'hero') return null;
  const focus = state.hover || state.cursor;
  const target = unitAt(battle, focus.x, focus.y);
  if (!target || target.side === 'hero') return null;
  if (state.armed) {
    const def = armedDef();
    if (def.kind === 'damage' && validAbilityTarget(battle, unit, def, focus.x, focus.y)) {
      return { attacker: unit, defender: target, label: def.name, fc: combatForecast(battle, unit, target, def.power, { flankBonus: def.flankBonus, noCounter: def.aoe !== 'single' }) };
    }
    return null;
  }
  if (!unit.hasActed && canAttack(battle, unit, target)) {
    return { attacker: unit, defender: target, label: 'Attack', fc: combatForecast(battle, unit, target) };
  }
  return null;
}

function refreshPanels(rebuildActions = true) {
  const battle = state.battle;
  if (!battle) return;
  const active = activeUnit(battle);
  ui.els.objective().textContent = `🎯 ${battle.mission.name} — ${battle.mission.objective.text}`;
  ui.els.roundInfo().textContent = `Round ${battle.round}`;
  const tide = tideOf(battle);
  ui.els.tideInfo().textContent = `${tide.icon} ${tide.name}`;
  ui.els.tideInfo().title = tide.note;
  ui.renderQueue(battle, active?.id);
  const phase = ui.els.phase();
  if (battle.over) { phase.textContent = battle.over === 'victory' ? '🏆 Victory!' : '🌑 Defeat'; phase.className = ''; }
  else if (active?.side === 'hero' && !active.construct) { phase.textContent = `▶ ${active.name}'s turn`; phase.className = ''; }
  else { phase.textContent = `☠ ${active?.name || 'Enemy'} acts…`; phase.className = 'enemy'; }
  phase.id = 'phaseBanner';
  const inspect = battle.units.find((u) => u.id === state.inspectId && u.alive) || active;
  ui.renderUnitCard(battle, inspect);
  const fc = forecastFor();
  ui.renderForecast(battle, fc?.attacker, fc?.defender, fc?.fc, fc?.label);
  if (rebuildActions) ui.renderActions(battle, currentHero() || active, state.armed, onAction);
  ui.renderLog(battle);
  const unit = currentHero();
  if (unit) {
    ui.els.hint().textContent = state.armed
      ? `🎯 ${armedDef().name}: click a highlighted target tile (Esc cancels)`
      : unit.hasActed ? `✔ ${unit.name} acted — Space ends the turn`
      : unit.hasMoved ? `⚔ ${unit.name}: click a red foe to attack, or use an ability (1–4)`
      : `👢 ${unit.name}: click a blue tile to move (range ${unit.mov}), then attack`;
  }
}

function viewOverlays() {
  const battle = state.battle;
  const unit = currentHero();
  const view = { time: performance.now(), floaters: state.floaters, particles: state.particles, shake: state.shake, cursor: state.cursor, activeId: activeUnit(battle)?.id };
  if (unit && !battle.over) {
    if (state.armed) {
      const def = armedDef();
      view.attackTiles = tilesInRange(battle, unit, def.range);
      const focus = state.hover || state.cursor;
      if (validAbilityTarget(battle, unit, def, focus.x, focus.y)) {
        view.aoeTiles = aoeTiles(battle, unit, def, focus.x, focus.y);
      }
    } else {
      if (!unit.hasMoved) {
        const reach = reachableTiles(battle, unit);
        view.moveTiles = [...reach.dist.keys()].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; })
          .filter((t) => !(t.x === unit.x && t.y === unit.y));
        const focus = state.hover || state.cursor;
        if (reach.dist.has(focus.x + ',' + focus.y)) view.pathTiles = pathTo(reach, unit, focus.x, focus.y);
      }
      if (!unit.hasActed) view.attackTiles = tilesInRange(battle, unit, attackRangeOf(battle, unit));
    }
    const fc = forecastFor();
    if (fc) view.forecastTarget = fc.defender;
  }
  return view;
}

function frame() {
  requestAnimationFrame(frame);
  if (!state.battle) { ctx.fillStyle = '#7fd4d9'; ctx.fillRect(0, 0, canvas.width, canvas.height); return; }
  for (const u of state.battle.units) {
    u.px += (u.x - u.px) * 0.35; u.py += (u.y - u.py) * 0.35;
    if (Math.abs(u.x - u.px) < 0.01) u.px = u.x;
    if (Math.abs(u.y - u.py) < 0.01) u.py = u.y;
    if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.06);
  }
  state.floaters = state.floaters.filter((f) => (f.life -= 0.016) > 0);
  for (const f of state.floaters) f.y -= 0.55;
  state.particles = state.particles.filter((p) => (p.life -= 0.03) > 0);
  for (const p of state.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.05; }
  if (state.shake > 0) state.shake *= 0.85;
  drawBattle(ctx, state.battle, viewOverlays());
}
requestAnimationFrame(frame);

// ---- deterministic screenshot staging --------------------------------------------------
function stageShot(name) {
  state.battleToken++; // cancel any pending AI turn from startMission
  state.animating = false;
  const place = (battle, kind, x, y, hp = null, statuses = {}) => {
    const u = battle.units.find((v) => v.kind === kind);
    if (u) { u.x = x; u.y = y; u.px = x; u.py = y; if (hp != null) u.hp = hp; Object.assign(u.statuses, statuses); }
    return u;
  };
  const setActive = (battle, unit) => {
    const rest = battle.queue.filter((id) => id !== unit.id);
    battle.queue = [unit.id, ...rest];
    battle.queueIndex = 0;
    state.begunKey = `${battle.round}:${unit.id}:0`;
    state.inspectId = unit.id;
    state.cursor = { x: unit.x, y: unit.y };
  };

  if (name === 'campaign') {
    state.progress = { unlocked: 6, ranks: { m1: 'S', m2: 'A', m3: 'S', m4: 'B' }, scores: { m1: 2140, m2: 1730, m3: 1985, m4: 1420 } };
    state.difficulty = 'storm';
    startMission(0);
    showCampaign();
    return;
  }
  if (name === 'cover') {
    state.difficulty = 'storm';
    startMission(3); // Reef of Teeth
    const b = state.battle;
    b.round = 4;
    const archer = place(b, 'archer', 5, 2, 21);
    place(b, 'warden', 6, 4, 26).shield = 8;
    place(b, 'lancer', 6, 6, 19);
    place(b, 'mage', 4, 5, 22);
    place(b, 'engineer', 4, 3, 24);
    place(b, 'rogue', 7, 3, 17, { veil: 1 });
    place(b, 'golem', 8, 3, 29, { marked: 2, burn: 1 });
    place(b, 'siren', 8, 2, 14);
    place(b, 'brute', 7, 5, 31);
    place(b, 'eel', 10, 4, 18);
    place(b, 'jelly', 7, 1, 12, { slow: 1 });
    place(b, 'crab', 9, 6, 16);
    b.log = [
      '⚔ 4 · Reef of Teeth — Rout every enemy (mind the reef!)',
      '🔥 Solene\'s fireball set the Coral Golem burning!',
      '◎ Wren marked the golem — +25% hit, +3 damage taken',
      '🛡 Mara\'s Shield Wall guards the front line',
      '♪ The Siren sings the golem back together (+10)',
      '🌊 Round 4 — Tide Falling. The water pulls back next round.',
    ];
    setActive(b, archer);
    state.hover = { x: 8, y: 2 }; // forecast vs siren
    refreshPanels();
    return;
  }
  if (name === 'ability') {
    state.difficulty = 'storm';
    startMission(5); // The Drowned Admiral
    const b = state.battle;
    b.round = 6;
    const mage = place(b, 'mage', 5, 4, 16);
    const admiral = place(b, 'admiral', 5, 2, 34, { burn: 1 });
    admiral.phase = 2; admiral.atk += 3;
    place(b, 'brute', 4, 2, 22);
    place(b, 'siren', 6, 2, 11);
    place(b, 'golem', 8, 3, 38);
    place(b, 'eel', 2, 3, 9, { marked: 2 });
    place(b, 'jelly', 9, 3, 17);
    place(b, 'crab', 4, 3, 7);
    place(b, 'warden', 4, 4, 24).shield = 8;
    place(b, 'cleric', 6, 5, 20);
    place(b, 'archer', 3, 5, 21);
    place(b, 'rogue', 7, 3, 13, { poison: 2 });
    place(b, 'lancer', 7, 4, 25);
    place(b, 'engineer', 4, 6, 27);
    b.telegraphs = [{ y: 5, round: 7 }];
    b.log = [
      '⚔ 6 · The Drowned Admiral — Defeat The Drowned Admiral ⚓',
      '⚓ The Drowned Admiral tears off his barnacled coat — PHASE 2!',
      '⚓ The Admiral raises his anchor — a TIDAL WAVE will smash row 6 next round! Move!',
      '☠ Pip is poisoned for 3',
      '🔥 Solene readies Pyre Fireball — 3x3 blast, sets foes burning',
    ];
    setActive(b, mage);
    state.armed = 'fireball';
    state.hover = { x: 5, y: 2 };
    state.cursor = { x: 5, y: 2 };
    refreshPanels();
    return;
  }
  if (name === 'boss') {
    state.difficulty = 'storm';
    startMission(5);
    const b = state.battle;
    b.round = 8; b.kills = 11; b.heroDeaths = 0; b.damageDealt = 312;
    for (const u of b.units) {
      if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
      else u.hp = Math.round(u.maxHp * 0.82);
    }
    b.over = 'victory';
    b.overMessage = 'The Admiral sinks for the last time. The tide turns!';
    battleLog(b, '🏆 VICTORY — The Admiral sinks for the last time. The tide turns!');
    refreshPanels();
    finishIfOver();
    return;
  }
  showTitle();
}

if (SHOT) stageShot(SHOT);
else {
  // backdrop battle behind the title so first paint is the game, not a blank
  state.battle = createBattle(MISSIONS[3], 'storm', SEED);
  refreshPanels();
  showTitle();
}

// test hooks (also handy for curious players in devtools)
window.__lowtide = {
  state, startMission, activateTile, onAction, currentHero,
  get battle() { return state.battle; },
};
