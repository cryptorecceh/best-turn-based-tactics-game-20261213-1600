// LOWTIDE LEGION — Reef Tactics: all static game data.
// Terrain, hero classes, enemy kinds, abilities, items, difficulties and the
// six campaign missions. Pure data, no DOM, so node tests can import it too.

export const BOARD_W = 12;
export const BOARD_H = 8;

// Terrain legend used by the mission maps below.
// cost: movement points to enter. cover: hit% penalty for attackers shooting in.
// def: damage reduction for a unit standing here. rangeBonus: +attack range.
// hazard: damage taken when a unit ends its turn here. heal: HP restored instead.
export const TERRAIN = {
  '.': { id: 'sand',    name: 'Sun Sand',     cost: 1, cover: 0,  def: 0, glyph: '' },
  'l': { id: 'lowland', name: 'Low Sandbar',  cost: 1, cover: 0,  def: 0, glyph: '≈', floods: true },
  'g': { id: 'grove',   name: 'Palm Grove',   cost: 2, cover: 25, def: 1, glyph: '♣' },
  'h': { id: 'hill',    name: 'Lookout Hill', cost: 2, cover: 10, def: 1, glyph: '▲', rangeBonus: 1, accBonus: 10 },
  'w': { id: 'shallows',name: 'Shallows',     cost: 3, cover: 0,  def: -1, glyph: '〜' },
  'r': { id: 'ruins',   name: 'Old Ruins',    cost: 2, cover: 15, def: 2, glyph: '⌂' },
  'c': { id: 'reef',    name: 'Coral Reef',   cost: 2, cover: 10, def: 0, glyph: '✿', hazard: 3 },
  's': { id: 'shrine',  name: 'Beacon Shrine',cost: 1, cover: 0,  def: 1, glyph: '✦', heal: 4 },
  'b': { id: 'bridge',  name: 'Drift Bridge', cost: 1, cover: 0,  def: 0, glyph: '=' },
  'x': { id: 'rock',    name: 'Sea Stack',    cost: 99, cover: 0, def: 0, glyph: '◆', blocked: true },
  '~': { id: 'deep',    name: 'Deep Water',   cost: 99, cover: 0, def: 0, glyph: '≋', blocked: true },
};

// Ability kinds understood by the engine:
// damage / heal / shield / summon / buff, with optional status riders.
// aoe: single | cross | blast (3x3) | line (pierces past target) | nova (around caster)
export const ABILITIES = {
  shieldWall:  { id: 'shieldWall',  name: 'Shield Wall',   icon: '🛡', range: [0, 0], target: 'self',  aoe: 'nova',  kind: 'shield', power: 8,  cooldown: 3, desc: 'Shield self + adjacent allies for 8.' },
  lanternSlam: { id: 'lanternSlam', name: 'Lantern Slam',  icon: '🏮', range: [1, 1], target: 'enemy', aoe: 'single',kind: 'damage', power: 5,  cooldown: 3, status: 'stun', statusTurns: 1, desc: 'Heavy blow: +5 dmg and STUN.' },
  pierceThrust:{ id: 'pierceThrust',name: 'Piercing Thrust',icon: '🔱',range: [1, 2], target: 'enemy', aoe: 'line',  kind: 'damage', power: 3,  cooldown: 2, desc: 'Spear pierces through to the tile behind.' },
  vaultCharge: { id: 'vaultCharge', name: 'Vault Charge',  icon: '💨', range: [1, 1], target: 'enemy', aoe: 'single',kind: 'damage', power: 4,  cooldown: 3, knockback: 1, desc: '+4 dmg and knock the foe back 1 tile.' },
  volley:      { id: 'volley',      name: 'Arrow Volley',  icon: '🎯', range: [2, 3], target: 'tile',  aoe: 'cross', kind: 'damage', power: -2, cooldown: 3, desc: 'Rain arrows on a cross of 5 tiles.' },
  markPrey:    { id: 'markPrey',    name: 'Mark Prey',     icon: '◎',  range: [1, 4], target: 'enemy', aoe: 'single',kind: 'buff',   power: 0,  cooldown: 2, status: 'marked', statusTurns: 3, desc: 'MARKED: +25% hit taken, +3 dmg taken.' },
  fireball:    { id: 'fireball',    name: 'Pyre Fireball', icon: '🔥', range: [1, 3], target: 'tile',  aoe: 'blast', kind: 'damage', power: 2,  cooldown: 3, status: 'burn', statusTurns: 2, desc: '3x3 blast that sets foes BURNING.' },
  emberNova:   { id: 'emberNova',   name: 'Ember Nova',    icon: '☀',  range: [0, 0], target: 'self',  aoe: 'nova',  kind: 'damage', power: 1,  cooldown: 4, status: 'burn', statusTurns: 2, desc: 'Burn every adjacent enemy.' },
  mend:        { id: 'mend',        name: 'Tide Mend',     icon: '💧', range: [0, 3], target: 'ally',  aoe: 'single',kind: 'heal',   power: 14, cooldown: 2, desc: 'Restore 14 HP to an ally.' },
  purifyWave:  { id: 'purifyWave',  name: 'Purifying Wave',icon: '🌊', range: [0, 0], target: 'self',  aoe: 'nova',  kind: 'heal',   power: 8,  cooldown: 4, cleanse: true, desc: 'Heal + cleanse adjacent allies; hurts the drowned.' },
  deployTurret:{ id: 'deployTurret',name: 'Deploy Turret', icon: '⚙',  range: [1, 1], target: 'tile',  aoe: 'single',kind: 'summon', power: 0,  cooldown: 4, summon: 'turret', desc: 'Build a coral turret that shoots each round.' },
  scatterBomb: { id: 'scatterBomb', name: 'Scatter Bomb',  icon: '💣', range: [1, 3], target: 'tile',  aoe: 'blast', kind: 'damage', power: 0,  cooldown: 3, status: 'slow', statusTurns: 2, desc: '3x3 blast that SLOWS survivors.' },
  backstab:    { id: 'backstab',    name: 'Backstab',      icon: '🗡', range: [1, 1], target: 'enemy', aoe: 'single',kind: 'damage', power: 3,  cooldown: 2, flankBonus: 7, desc: '+3 dmg, +7 more if an ally flanks the foe.' },
  smokeVeil:   { id: 'smokeVeil',   name: 'Smoke Veil',    icon: '🌫', range: [0, 0], target: 'self',  aoe: 'single',kind: 'buff',   power: 0,  cooldown: 3, status: 'veil', statusTurns: 2, extraMove: true, desc: 'Gain VEIL (+40 evade) and move again.' },
  // enemy abilities
  brineSpit:   { id: 'brineSpit',   name: 'Brine Spit',    icon: '☠',  range: [1, 3], target: 'enemy', aoe: 'single',kind: 'damage', power: 1,  cooldown: 2, status: 'poison', statusTurns: 3, desc: 'Poisonous spit.' },
  jellySting:  { id: 'jellySting',  name: 'Jelly Sting',   icon: '⚡', range: [1, 2], target: 'enemy', aoe: 'single',kind: 'damage', power: 0,  cooldown: 2, status: 'slow', statusTurns: 2, desc: 'Sting that slows.' },
  sirenSong:   { id: 'sirenSong',   name: 'Siren Song',    icon: '♪',  range: [1, 3], target: 'ally',  aoe: 'single',kind: 'heal',   power: 10, cooldown: 2, desc: 'Sing a drowned ally back together.' },
  tidalSlam:   { id: 'tidalSlam',   name: 'Tidal Slam',    icon: '🌊', range: [1, 1], target: 'enemy', aoe: 'cross', kind: 'damage', power: 4,  cooldown: 3, desc: 'A cross-shaped wave of wreckage.' },
  raiseHusks:  { id: 'raiseHusks',  name: 'Raise Husks',   icon: '⚓',  range: [0, 0], target: 'self',  aoe: 'single',kind: 'summon', power: 0,  cooldown: 4, summon: 'husk', summonCount: 2, desc: 'Call two drowned husks from the surf.' },
};

export const ITEMS = {
  tonic: { id: 'tonic', name: 'Sun Tonic', icon: '🧪', range: [0, 0], target: 'self', aoe: 'single', kind: 'heal', power: 12, desc: 'Drink: restore 12 HP.' },
  bomb:  { id: 'bomb',  name: 'Reef Bomb', icon: '🧨', range: [1, 3], target: 'tile', aoe: 'blast', kind: 'damage', power: 6, desc: 'Throw: fixed 6 dmg in a 3x3 blast.' },
};

// The seven hero classes of the Lowtide Legion.
export const HERO_CLASSES = {
  warden:   { id: 'warden',   name: 'Warden',      title: 'Lantern Knight',   hp: 34, atk: 10, def: 5, spd: 5, mov: 4, range: [1, 1], color: '#f2a541', dark: '#9c5a12', weapon: 'sword',  abilities: ['shieldWall', 'lanternSlam'] },
  lancer:   { id: 'lancer',   name: 'Lancer',      title: 'Harpoon Rider',    hp: 28, atk: 10, def: 3, spd: 7, mov: 5, range: [1, 2], color: '#2ec4b6', dark: '#14746a', weapon: 'spear',  abilities: ['pierceThrust', 'vaultCharge'] },
  archer:   { id: 'archer',   name: 'Archer',      title: 'Gullshot',         hp: 24, atk: 10, def: 2, spd: 8, mov: 5, range: [2, 3], color: '#7bc950', dark: '#3f7a24', weapon: 'bow',    abilities: ['volley', 'markPrey'] },
  mage:     { id: 'mage',     name: 'Pyre Mage',   title: 'Keeper of Embers', hp: 22, atk: 12, def: 1, spd: 6, mov: 4, range: [1, 3], color: '#ef476f', dark: '#9c2447', weapon: 'flame',  abilities: ['fireball', 'emberNova'] },
  cleric:   { id: 'cleric',   name: 'Tide Cleric', title: 'Voice of the Shallows', hp: 26, atk: 8, def: 3, spd: 6, mov: 4, range: [1, 2], color: '#4cc9f0', dark: '#1d6f8f', weapon: 'wave',   abilities: ['mend', 'purifyWave'] },
  engineer: { id: 'engineer', name: 'Engineer',    title: 'Coralwright',      hp: 27, atk: 9,  def: 3, spd: 5, mov: 4, range: [1, 2], color: '#ffd166', dark: '#a8791a', weapon: 'wrench', abilities: ['deployTurret', 'scatterBomb'] },
  rogue:    { id: 'rogue',    name: 'Rogue',       title: 'Smuggler of Salt', hp: 25, atk: 11, def: 2, spd: 10, mov: 6, range: [1, 1], color: '#9b5de5', dark: '#5b2ea6', weapon: 'dagger', abilities: ['backstab', 'smokeVeil'] },
};

export const HERO_NAMES = {
  warden: 'Mara', lancer: 'Kaito', archer: 'Wren', mage: 'Solene',
  cleric: 'Iona', engineer: 'Bram', rogue: 'Pip',
};

// Eight drowned enemy kinds, the last of them the boss.
export const ENEMY_KINDS = {
  husk:    { id: 'husk',    name: 'Drowned Husk',  hp: 20, atk: 8,  def: 2, spd: 4, mov: 4, range: [1, 1], color: '#5e8c7b', dark: '#2f4f42', weapon: 'claw',   abilities: [] },
  brute:   { id: 'brute',   name: 'Barnacle Brute',hp: 38, atk: 11, def: 5, spd: 3, mov: 3, range: [1, 1], color: '#8d6e63', dark: '#4e342e', weapon: 'anchor', abilities: [] },
  eel:     { id: 'eel',     name: 'Spitter Eel',   hp: 18, atk: 8,  def: 1, spd: 7, mov: 4, range: [1, 3], color: '#66bb6a', dark: '#2e6b31', weapon: 'spit',   abilities: ['brineSpit'] },
  jelly:   { id: 'jelly',   name: 'Wraith Jelly',  hp: 17, atk: 8,  def: 0, spd: 6, mov: 5, range: [1, 2], color: '#ba68c8', dark: '#6a1b7a', weapon: 'sting',  abilities: ['jellySting'], floats: true },
  golem:   { id: 'golem',   name: 'Coral Golem',   hp: 42, atk: 10, def: 7, spd: 2, mov: 3, range: [1, 1], color: '#ff8a65', dark: '#a63d1e', weapon: 'fist',   abilities: [] },
  siren:   { id: 'siren',   name: 'Siren',         hp: 20, atk: 7,  def: 2, spd: 8, mov: 5, range: [1, 3], color: '#4db6ac', dark: '#17665d', weapon: 'song',   abilities: ['sirenSong'], healer: true },
  crab:    { id: 'crab',    name: 'Skitter Crab',  hp: 16, atk: 9,  def: 3, spd: 11, mov: 6, range: [1, 1], color: '#ef5350', dark: '#8e2422', weapon: 'pincer', abilities: [] },
  admiral: { id: 'admiral', name: 'The Drowned Admiral', hp: 78, atk: 13, def: 5, spd: 6, mov: 4, range: [1, 2], color: '#37474f', dark: '#10181d', weapon: 'anchor', abilities: ['tidalSlam', 'raiseHusks'], boss: true },
  turret:  { id: 'turret',  name: 'Coral Turret',  hp: 16, atk: 9,  def: 3, spd: 1, mov: 0, range: [1, 3], color: '#ffb74d', dark: '#8d5a13', weapon: 'turret', abilities: [], construct: true },
};

export const DIFFICULTIES = {
  calm:    { id: 'calm',    name: 'Calm',    enemyHp: 0.85, enemyAtk: 0, scoreBonus: 0,   desc: 'A gentle tide. Learn the ropes.' },
  storm:   { id: 'storm',   name: 'Storm',   enemyHp: 1.0,  enemyAtk: 1, scoreBonus: 250, desc: 'The intended challenge.' },
  tempest: { id: 'tempest', name: 'Tempest', enemyHp: 1.2,  enemyAtk: 3, scoreBonus: 600, desc: 'The sea itself is angry.' },
};

// Six campaign missions. Map rows are 12x8, terrain chars per TERRAIN above.
// heroes/enemies: [kind, x, y]. objective kinds: rout | seize | survive | beacons | boss.
export const MISSIONS = [
  {
    id: 'm1', name: '1 · First Light', par: 6,
    brief: 'Drowned husks crawl onto Gullspit Beach. Rout them all and relight the shore.',
    objective: { kind: 'rout', text: 'Rout every enemy' },
    map: [
      '....gg......',
      '..g....ww...',
      '....hh.ww.c.',
      '.ll....w....',
      '.ll..rr...c.',
      '....rr..gg..',
      '..g.....gg..',
      '......ll....',
    ],
    heroes: [['warden', 1, 3], ['archer', 1, 5], ['cleric', 0, 4], ['rogue', 2, 6]],
    enemies: [['husk', 9, 2], ['husk', 10, 4], ['husk', 9, 5], ['eel', 11, 3]],
    items: { tonic: 2, bomb: 1 },
  },
  {
    id: 'm2', name: '2 · The Beacon Stair', par: 7,
    brief: 'Climb the terraced isle and light the beacon shrine before the tide cuts you off.',
    objective: { kind: 'seize', text: 'End a hero turn on the Beacon Shrine ✦' },
    map: [
      '~~....hh..s~',
      '~..gg.hh.r..',
      '...gg....r..',
      '.ll...xx....',
      '.ll...xx.gg.',
      '....ww...gg.',
      '..g.ww..cc..',
      '....ww......',
    ],
    heroes: [['warden', 1, 6], ['lancer', 2, 7], ['mage', 1, 7], ['archer', 0, 5], ['cleric', 2, 6]],
    enemies: [['husk', 6, 2], ['brute', 8, 4], ['eel', 10, 5], ['crab', 7, 6], ['jelly', 9, 1]],
    items: { tonic: 2, bomb: 1 },
  },
  {
    id: 'm3', name: '3 · Hold the Causeway', par: 8,
    brief: 'Waves of the drowned surge down the drift bridge. Hold the causeway for 6 rounds.',
    objective: { kind: 'survive', rounds: 6, text: 'Survive 6 rounds of waves' },
    map: [
      '~~~..bb..~~~',
      '~~...bb...~~',
      '~.gg.bb.gg.~',
      '...g.bb.g...',
      '.ll..bb..ll.',
      '.rr..bb..rr.',
      '..r..bb..r..',
      '.....bb.....',
    ],
    heroes: [['warden', 4, 5], ['lancer', 7, 5], ['mage', 5, 7], ['engineer', 6, 7], ['cleric', 5, 6], ['archer', 3, 6]],
    enemies: [['husk', 5, 1], ['husk', 6, 0], ['crab', 6, 2]],
    waves: [
      { round: 2, spawns: [['husk', 5, 0], ['eel', 6, 0]] },
      { round: 3, spawns: [['crab', 5, 0], ['crab', 6, 1], ['jelly', 4, 0]] },
      { round: 4, spawns: [['brute', 5, 0], ['siren', 6, 0]] },
      { round: 5, spawns: [['husk', 5, 0], ['husk', 6, 0], ['eel', 7, 0]] },
    ],
    items: { tonic: 3, bomb: 2 },
  },
  {
    id: 'm4', name: '4 · Reef of Teeth', par: 8,
    brief: 'A coral golem nests in the reef with a siren choir. Break the nest, rout them all.',
    objective: { kind: 'rout', text: 'Rout every enemy (mind the reef!)' },
    map: [
      '..cc....cc..',
      '.c..gg....c.',
      '...g.hh..r..',
      '.ll..hh..rr.',
      '.ll....cc...',
      '..rr..cc.gg.',
      '.r....ww.gg.',
      '......ww....',
    ],
    heroes: [['warden', 1, 4], ['lancer', 2, 6], ['archer', 0, 6], ['mage', 1, 7], ['engineer', 2, 3], ['rogue', 0, 3]],
    enemies: [['golem', 9, 3], ['siren', 10, 2], ['brute', 8, 5], ['eel', 11, 4], ['jelly', 8, 1], ['crab', 10, 6]],
    items: { tonic: 2, bomb: 2 },
  },
  {
    id: 'm5', name: '5 · Two Lanterns', par: 9,
    brief: 'Light both beacon shrines on the twin isles. Split the legion — or drown together.',
    objective: { kind: 'beacons', count: 2, text: 'Light both Beacon Shrines ✦✦' },
    map: [
      '.s...~~...s.',
      '..gg.~~.gg..',
      '....gbbg....',
      '.ll..bb..ll.',
      '.ll..bb..ll.',
      '..rr.bb.rr..',
      '.r...bb...r.',
      '.....bb.....',
    ],
    heroes: [['warden', 4, 6], ['lancer', 7, 6], ['archer', 3, 7], ['mage', 8, 7], ['cleric', 5, 7], ['rogue', 6, 7], ['engineer', 5, 6]],
    enemies: [['brute', 2, 2], ['husk', 3, 1], ['eel', 1, 3], ['golem', 9, 2], ['siren', 8, 1], ['jelly', 10, 3], ['crab', 6, 2]],
    items: { tonic: 3, bomb: 2 },
  },
  {
    id: 'm6', name: '6 · The Drowned Admiral', par: 10,
    brief: 'He commands the tide itself. End the Admiral, and the sea gives back its dead.',
    objective: { kind: 'boss', text: 'Defeat The Drowned Admiral ⚓' },
    map: [
      '~~..rrrr..~~',
      '~..r....r..~',
      '...g.hh.g...',
      '.ll..hh..ll.',
      '.ll.cccc.ll.',
      '..g.c..c.g..',
      '..rr....rr..',
      '.....ss.....',
    ],
    heroes: [['warden', 4, 6], ['lancer', 7, 6], ['archer', 3, 7], ['mage', 8, 7], ['cleric', 5, 7], ['engineer', 6, 7], ['rogue', 5, 6]],
    enemies: [['admiral', 5, 1], ['brute', 3, 2], ['golem', 8, 2], ['siren', 6, 0], ['eel', 2, 3], ['jelly', 9, 3], ['crab', 4, 3]],
    items: { tonic: 3, bomb: 2 },
  },
];

export const STATUS_INFO = {
  burn:   { name: 'Burning', icon: '🔥', desc: 'Takes 4 damage at turn start.' },
  poison: { name: 'Poisoned', icon: '☠', desc: 'Takes 3 damage at turn start.' },
  stun:   { name: 'Stunned', icon: '💫', desc: 'Loses its next turn.' },
  slow:   { name: 'Slowed', icon: '🐌', desc: 'Move -2, speed -3.' },
  marked: { name: 'Marked', icon: '◎', desc: '+25% hit taken, +3 damage taken.' },
  veil:   { name: 'Veiled', icon: '🌫', desc: '+40 evade.' },
  shield: { name: 'Shielded', icon: '🛡', desc: 'Shield absorbs damage first.' },
};

// Tide cycle: one step per round. Low sandbars flood at high tide.
export const TIDE_CYCLE = [
  { level: 0, name: 'Low Tide', icon: '🌙', note: 'Sandbars are dry and fast.' },
  { level: 1, name: 'Tide Rising', icon: '🌊', note: 'Next round the sandbars flood!' },
  { level: 2, name: 'HIGH TIDE', icon: '🌊', note: 'Sandbars flooded: slow, and standing there hurts.' },
  { level: 1, name: 'Tide Falling', icon: '🌊', note: 'The water pulls back next round.' },
];
