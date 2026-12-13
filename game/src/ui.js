// LOWTIDE LEGION — DOM panels: turn-order queue, unit card, combat forecast,
// action buttons, battle log and the overlay screens (title, campaign map,
// codex/help, mission result). Canvas draws the board; this draws the words.

import { ABILITIES, ITEMS, HERO_CLASSES, HERO_NAMES, ENEMY_KINDS, DIFFICULTIES, MISSIONS, STATUS_INFO, TERRAIN } from './data.js';
import { attackRangeOf, terrainAt, effectiveSpeed, effectiveMove } from './engine.js';

export const FACES = {
  warden: '🏮', lancer: '🔱', archer: '🏹', mage: '🔥', cleric: '💧', engineer: '⚙️', rogue: '🗡️',
  husk: '🧟', brute: '🦪', eel: '🐍', jelly: '🪼', golem: '🪸', siren: '🧜‍♀️', crab: '🦀',
  admiral: '⚓', turret: '🗼',
};

const $ = (id) => document.getElementById(id);
export const els = {
  objective: () => $('objective'), roundInfo: () => $('roundInfo'), tideInfo: () => $('tideInfo'),
  queue: () => $('queue'), phase: () => $('phaseBanner'), unitCard: () => $('unitCard'),
  forecast: () => $('forecast'), actionBar: () => $('actionBar'), log: () => $('log'),
  overlay: () => $('screenOverlay'), status: () => $('status'), hint: () => $('boardHint'),
};

export function renderQueue(battle, activeId) {
  const order = battle.queue
    .map((id, i) => ({ unit: battle.units.find((u) => u.id === id), i }))
    .filter((e) => e.unit && e.unit.alive);
  els.queue().innerHTML = order.map(({ unit, i }) => `
    <div class="qchip ${unit.side === 'enemy' ? 'enemy' : ''} ${unit.id === activeId ? 'active' : ''} ${i < battle.queueIndex ? 'done' : ''}"
         title="${unit.name} — ${unit.className}, speed ${effectiveSpeed(unit)}">
      <span class="qspd">⚡${effectiveSpeed(unit)}</span>
      <span class="qface">${FACES[unit.kind] || '❓'}</span>
      <span class="qname">${unit.side === 'hero' ? unit.name : unit.className.split(' ').pop()}</span>
      <span class="qhp">♥ ${unit.hp}/${unit.maxHp}</span>
    </div>`).join('');
}

export function renderUnitCard(battle, unit) {
  const card = els.unitCard();
  if (!unit) { card.innerHTML = '<h2>—</h2>'; return; }
  const t = terrainAt(battle, unit.x, unit.y);
  const [lo, hi] = attackRangeOf(battle, unit);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const statuses = Object.entries(unit.statuses)
    .map(([s, turns]) => `${STATUS_INFO[s].icon} ${STATUS_INFO[s].name} (${turns})`).join(' · ');
  card.className = unit.side === 'enemy' ? 'enemy' : '';
  card.id = 'unitCard';
  card.innerHTML = `
    <h2>${FACES[unit.kind] || ''} ${unit.name} <span class="cls">· ${unit.className}</span></h2>
    <div class="title">${unit.title} — standing on ${t.name}${t.cover ? ` (cover ${t.cover}%)` : ''}${t.def ? ` (DEF ${t.def > 0 ? '+' : ''}${t.def})` : ''}</div>
    <div class="hpBarOuter"><div class="hpBarInner ${frac <= 0.25 ? 'crit' : frac <= 0.5 ? 'low' : ''}" style="width:${frac * 100}%"></div>
      <div class="hpText">HP ${unit.hp} / ${unit.maxHp}${unit.shield ? ` · 🛡 shield ${unit.shield}` : ''}</div></div>
    <div class="statRow">
      <span class="stat">⚔ ATK <b>${unit.atk}</b></span>
      <span class="stat">🛡 DEF <b>${unit.def}</b></span>
      <span class="stat">👢 MOV <b>${effectiveMove(unit)}</b></span>
      <span class="stat">🎯 RNG <b>${lo}–${hi}</b></span>
      <span class="stat">⚡ SPD <b>${effectiveSpeed(unit)}</b></span>
    </div>
    <div class="statusLine">${statuses || (unit.side === 'hero' ? (unit.hasActed ? '✓ acted this round' : unit.hasMoved ? 'moved — now act!' : 'ready to move + act') : '')}</div>`;
}

export function renderForecast(battle, attacker, defender, fc, label = 'Attack') {
  const box = els.forecast();
  if (!attacker || !defender || !fc) { box.className = ''; box.innerHTML = ''; return; }
  box.className = 'show';
  box.innerHTML = `
    <h3>⚔ ${label}: ${attacker.name} → ${defender.name}</h3>
    <div class="fcRow">
      <span>Hit <b>${fc.hit}%</b></span>
      <span>Damage <b>${fc.dmg}</b></span>
      <span>Crit <b>${fc.critChance}%</b></span>
      <span>Counter <b>${fc.counter || '—'}</b></span>
      ${fc.kills ? '<span class="kill">☠ LETHAL!</span>' : ''}
    </div>`;
}

// Action buttons for the active hero: 2 abilities + items + undo + end unit.
export function renderActions(battle, unit, armedId, onAction) {
  const bar = els.actionBar();
  bar.innerHTML = '';
  if (!unit || unit.side !== 'hero' || battle.over) {
    bar.innerHTML = `<button class="actionBtn endTurn" disabled>${battle.over ? 'Battle over' : 'Enemy turn…'}</button>`;
    return;
  }
  const mkBtn = (html, opts = {}) => {
    const b = document.createElement('button');
    b.className = 'actionBtn' + (opts.cls ? ' ' + opts.cls : '') + (opts.armed ? ' armed' : '');
    b.innerHTML = html;
    b.disabled = !!opts.disabled;
    b.title = opts.title || '';
    b.addEventListener('click', () => onAction(opts.id));
    bar.appendChild(b);
    return b;
  };
  unit.abilities.forEach((abilityId, i) => {
    const def = ABILITIES[abilityId];
    const cd = unit.cooldowns[abilityId] || 0;
    mkBtn(`<span class="key">${i + 1}</span>${def.icon} ${def.name}${cd ? ` (${cd})` : ''}
      <small>${def.desc} · range ${def.range[0]}–${def.range[1]}</small>`,
      { id: 'ability:' + abilityId, armed: armedId === abilityId, disabled: unit.hasActed || cd > 0, title: def.desc });
  });
  for (const [itemId, def] of Object.entries(ITEMS)) {
    const count = battle.items[itemId] || 0;
    mkBtn(`<span class="key">${itemId === 'tonic' ? 3 : 4}</span>${def.icon} ${def.name} ×${count}
      <small>${def.desc}</small>`,
      { id: 'item:' + itemId, armed: armedId === 'item:' + itemId, disabled: unit.hasActed || count <= 0, title: def.desc });
  }
  mkBtn(`<span class="key">U</span>↩ Undo move<small>Take back movement before acting</small>`,
    { id: 'undo', disabled: !unit.hasMoved || unit.hasActed });
  mkBtn(`<span class="key">Space</span>✔ End ${unit.name}'s turn`,
    { id: 'end', cls: 'endTurn' });
}

export function renderLog(battle) {
  const logEl = els.log();
  logEl.innerHTML = battle.log.slice(-14).map((line) => `<div>${line}</div>`).join('');
  logEl.scrollTop = logEl.scrollHeight;
}

export function announce(text) { els.status().textContent = text; }

// ---- overlay screens ---------------------------------------------------------
export function showScreen(html) {
  const overlay = els.overlay();
  overlay.innerHTML = `<div class="screen">${html}</div>`;
  overlay.className = 'show';
}
export function hideScreen() { els.overlay().className = ''; els.overlay().innerHTML = ''; }

export function rosterHtml() {
  return `<div class="rosterRow">${Object.values(HERO_CLASSES).map((c) => `
    <div class="rosterCard" style="border-top-color:${c.color}">
      <div class="face">${FACES[c.id]}</div>
      <h4>${HERO_NAMES[c.id]} · ${c.name}</h4>
      <p>HP ${c.hp} · ATK ${c.atk} · MOV ${c.mov}<br>RNG ${c.range[0]}–${c.range[1]} · SPD ${c.spd}<br>
      ${c.abilities.map((a) => ABILITIES[a].icon + ' ' + ABILITIES[a].name).join('<br>')}</p>
    </div>`).join('')}</div>`;
}

export function titleScreenHtml(progress) {
  const cleared = Object.keys(progress.ranks || {}).length;
  return `
    <h1>🏮 LOWTIDE <span class="gold">LEGION</span></h1>
    <div class="subtitle">Reef Tactics — seven lantern-keepers vs the Drowned Fleet, on a battlefield the tide rewrites every round.</div>
    <p class="center" style="font-size:18px;max-width:900px;margin:0 auto">
      Turn-based grid tactics: initiative order by speed, movement + attack ranges, combat forecasts,
      terrain cover, 14 hero abilities, status effects, a boss who summons husks and telegraphs tidal waves —
      across <b>6 campaign missions</b>. Sandbars flood at high tide. Plan around the sea.</p>
    ${rosterHtml()}
    <div class="center">
      <button class="bigBtn" id="btnPlay">🗺 ${cleared ? 'Continue Campaign' : 'Start Campaign'} (${cleared}/6 cleared)</button>
      <button class="bigBtn" id="btnHow" style="background:#8ecae6">? How to Play</button>
    </div>
    <p class="center" style="margin-top:14px;color:#b8f1ff">Mouse + keyboard · H = codex · M = mute · progress saves in your browser</p>`;
}

export function campaignScreenHtml(progress, difficultyId) {
  const unlocked = progress.unlocked || 1;
  return `
    <h1 style="font-size:42px">🗺 Campaign — <span class="gold">The Drowning Coast</span></h1>
    <div class="subtitle">Clear missions to unlock the next. Earn S / A / B ranks — replay for a better score.</div>
    <div class="diffRow">${Object.values(DIFFICULTIES).map((d) => `
      <button class="diffBtn ${d.id === difficultyId ? 'selected' : ''}" data-diff="${d.id}" title="${d.desc}">
        ${d.id === 'calm' ? '🌤' : d.id === 'storm' ? '🌦' : '⛈'} ${d.name}</button>`).join('')}
    </div>
    <div class="missionGrid">${MISSIONS.map((m, i) => {
      const locked = i + 1 > unlocked;
      const rank = progress.ranks?.[m.id];
      const best = progress.scores?.[m.id];
      return `<button class="missionCard ${locked ? 'locked' : ''}" data-mission="${i}" ${locked ? 'disabled' : ''}>
        ${rank ? `<span class="rankBadge">${rank}</span>` : ''}
        <h3>${locked ? '🔒 ' : ''}${m.name}</h3>
        <p>${m.brief}</p>
        <div class="obj">🎯 ${m.objective.text} · par ${m.par} rounds${best ? ` · best ${best}` : ''}</div>
      </button>`;
    }).join('')}</div>
    ${rosterHtml()}
    <div class="center"><button id="btnBackTitle">← Title</button></div>`;
}

export function helpScreenHtml() {
  const terrainRows = Object.values(TERRAIN)
    .filter((t, i, arr) => arr.findIndex((v) => v.id === t.id) === i)
    .map((t) => `<div><b>${t.glyph || '·'} ${t.name}</b> — ${t.blocked ? 'impassable' :
      `move cost ${t.cost}${t.cover ? `, cover ${t.cover}%` : ''}${t.def ? `, DEF ${t.def > 0 ? '+' : ''}${t.def}` : ''}${t.rangeBonus ? ', +1 range & accuracy' : ''}${t.hazard ? `, ${t.hazard} dmg if you end turn here` : ''}${t.heal ? `, heals ${t.heal}` : ''}${t.floods ? ', FLOODS at high tide' : ''}`}</div>`)
    .join('');
  const statusRows = Object.values(STATUS_INFO).map((s) => `<div><b>${s.icon} ${s.name}</b> — ${s.desc}</div>`).join('');
  const enemyRows = Object.values(ENEMY_KINDS).filter((e) => !e.construct)
    .map((e) => `<div><b>${FACES[e.id]} ${e.name}</b> — HP ${e.hp} ATK ${e.atk} DEF ${e.def} MOV ${e.mov} RNG ${e.range[0]}–${e.range[1]}${e.abilities.length ? ' · ' + e.abilities.map((a) => ABILITIES[a].name).join(', ') : ''}</div>`).join('');
  return `
    <h1 style="font-size:40px">📖 Codex — <span class="gold">How to Play</span></h1>
    <div class="helpGrid">
      <div><b>Goal</b> — finish each mission objective (rout / light beacons / survive / slay the Admiral). If every hero falls, the tide wins.</div>
      <div><b>Turn order</b> — units act one at a time in ⚡SPD order (queue on top). Each unit moves once, then takes one action.</div>
      <div><b>Mouse</b> — click a blue tile to move, a red foe to attack (forecast shows first), ability buttons then a target tile.</div>
      <div><b>Keyboard</b> — WASD/arrows move cursor, Enter confirm, Esc cancel, Tab inspect next hero, 1–4 abilities/items, U undo move, Space end unit, R restart, M mute, H codex.</div>
      <div><b>Forecast</b> — hit %, damage, crit and counter are shown before you commit. Hover any foe in range.</div>
      <div><b>Tide</b> — Low → Rising → HIGH → Falling, one step per round. Low sandbars flood at high tide: slow, −DEF, 3 damage.</div>
      <div><b>Flanking</b> — Rogue Backstab and marked prey reward surrounding foes. Healers and mages are priority targets — the enemy AI knows it too.</div>
      <div><b>Rank</b> — score from victory, surviving HP, speed vs par, kills and difficulty. S ≥ 2400.</div>
    </div>
    <h2>Terrain</h2><div class="helpGrid">${terrainRows}</div>
    <h2>Status effects</h2><div class="helpGrid">${statusRows}</div>
    <h2>The Drowned Fleet</h2><div class="helpGrid">${enemyRows}</div>
    <h2>Your legion</h2>${rosterHtml()}
    <div class="center" style="margin-top:16px"><button class="bigBtn" id="btnCloseHelp">✔ Back to Battle</button></div>`;
}

export function resultScreenHtml(battle, result, isLastMission) {
  const victory = battle.over === 'victory';
  return `
    <h1 style="font-size:46px">${victory ? '🏆 <span class="gold">VICTORY!</span>' : '🌑 DEFEAT'}</h1>
    <div class="subtitle">${battle.overMessage}</div>
    ${victory ? `<div class="resultRank">${result.rank}</div>` : ''}
    <table class="scoreTable">
      <tr><td>Mission</td><td>${battle.mission.name} (${battle.difficulty.name})</td></tr>
      <tr><td>Rounds</td><td>${battle.round} (par ${battle.mission.par})</td></tr>
      <tr><td>Enemies destroyed</td><td>${battle.kills}</td></tr>
      <tr><td>Heroes fallen</td><td>${battle.heroDeaths}</td></tr>
      <tr><td>Legion HP remaining</td><td>${Math.round(result.hpFrac * 100)}%</td></tr>
      <tr><td>SCORE</td><td>${result.score}</td></tr>
    </table>
    <div class="center">
      ${victory && !isLastMission ? '<button class="bigBtn" id="btnNextMission">▶ Next Mission</button>' : ''}
      <button class="bigBtn" id="btnRetry" style="background:#8ecae6">↻ ${victory ? 'Replay for Rank' : 'Try Again'}</button>
      <button class="bigBtn" id="btnToCampaign" style="background:#ffb703">🗺 Campaign</button>
    </div>`;
}
