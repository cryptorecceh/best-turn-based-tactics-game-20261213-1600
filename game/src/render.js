// LOWTIDE LEGION — canvas renderer. Bright reef palette (teal sea, sun sand,
// coral, lantern gold), hand-drawn terrain patterns and chibi units with
// distinct silhouettes per class/kind, readable at contact-sheet size.

import { BOARD_W, BOARD_H, STATUS_INFO } from './data.js';
import { terrainAt, key } from './engine.js';

export const TILE = 64;
export const BOARD_PX_W = BOARD_W * TILE;
export const BOARD_PX_H = BOARD_H * TILE;

// deterministic per-tile decoration hash
function hash(x, y, n = 0) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0; h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const TERRAIN_COLORS = {
  sand: ['#f6e3b4', '#f2d894'], lowland: ['#eed9a4', '#e6cc8a'], grove: ['#b7e4a8', '#a3d894'],
  hill: ['#e8c98a', '#dcb978'], shallows: ['#7fd4d9', '#63c3cc'], ruins: ['#d9d2c0', '#c9c0aa'],
  reef: ['#a8e0d8', '#93d2c8'], shrine: ['#f6e3b4', '#f2d894'], bridge: ['#c89b6a', '#b8895a'],
  rock: ['#9db4c0', '#87a0ae'], deep: ['#1d7a8c', '#17687a'],
};

function drawTerrainTile(ctx, battle, x, y, time) {
  const t = terrainAt(battle, x, y);
  const px = x * TILE, py = y * TILE;
  const [c1, c2] = TERRAIN_COLORS[t.flooded ? 'shallows' : t.id] || TERRAIN_COLORS.sand;
  ctx.fillStyle = (x + y) % 2 ? c1 : c2;
  ctx.fillRect(px, py, TILE, TILE);

  if (t.id === 'sand' || t.id === 'lowland' || t.id === 'shrine') {
    ctx.fillStyle = 'rgba(180,140,70,0.35)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(px + 8 + hash(x, y, i) * 48, py + 8 + hash(x, y, i + 9) * 48, 1.8, 0, 7);
      ctx.fill();
    }
    if (t.id === 'lowland' && !t.flooded) { // wet sheen warning
      ctx.fillStyle = 'rgba(90,180,200,0.28)';
      ctx.beginPath(); ctx.ellipse(px + 32, py + 46, 24, 8, 0, 0, 7); ctx.fill();
    }
  }
  if (t.id === 'shallows' || t.id === 'deep' || t.flooded) {
    ctx.strokeStyle = t.id === 'deep' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 2; i++) {
      const wy = py + 20 + i * 24 + Math.sin(time / 500 + x + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 20, wy - 6, px + 32, wy);
      ctx.quadraticCurveTo(px + 44, wy + 6, px + 56, wy);
      ctx.stroke();
    }
  }
  if (t.id === 'grove') {
    for (let i = 0; i < 2; i++) {
      const tx = px + 18 + i * 26 + hash(x, y, i) * 6, ty = py + 44 - i * 8;
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + 3, ty - 14, tx + 6, ty - 24); ctx.stroke();
      ctx.strokeStyle = '#2e8b57'; ctx.lineWidth = 3.4;
      for (let f = 0; f < 5; f++) {
        const a = -Math.PI * (0.15 + f * 0.18);
        ctx.beginPath(); ctx.moveTo(tx + 6, ty - 24);
        ctx.quadraticCurveTo(tx + 6 + Math.cos(a) * 14, ty - 24 + Math.sin(a) * 12 - 4, tx + 6 + Math.cos(a) * 20, ty - 24 + Math.sin(a) * 16 + 6);
        ctx.stroke();
      }
    }
  }
  if (t.id === 'hill') {
    ctx.fillStyle = '#c9a35c';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 52); ctx.lineTo(px + 32, py + 14); ctx.lineTo(px + 56, py + 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8c98a';
    ctx.beginPath(); ctx.moveTo(px + 24, py + 30); ctx.lineTo(px + 32, py + 14); ctx.lineTo(px + 40, py + 30); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#9c5a12'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 32, py + 14); ctx.lineTo(px + 32, py + 4); ctx.stroke();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.moveTo(px + 32, py + 4); ctx.lineTo(px + 44, py + 8); ctx.lineTo(px + 32, py + 12); ctx.closePath(); ctx.fill();
  }
  if (t.id === 'ruins') {
    ctx.fillStyle = '#efe9da';
    for (const cx of [14, 44]) {
      ctx.fillRect(px + cx, py + 16, 8, 34);
      ctx.fillRect(px + cx - 2, py + 12, 12, 6);
      ctx.fillRect(px + cx - 2, py + 48, 12, 6);
    }
    ctx.fillStyle = 'rgba(120,110,90,0.5)';
    ctx.fillRect(px + 10, py + 54, 18, 5); ctx.fillRect(px + 38, py + 56, 14, 4);
  }
  if (t.id === 'reef') {
    const cols = ['#ff8fa3', '#ffb703', '#fb7185'];
    for (let i = 0; i < 3; i++) {
      const bx = px + 14 + i * 18, by = py + 52;
      ctx.strokeStyle = cols[i % 3]; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 18 - hash(x, y, i) * 8);
      ctx.moveTo(bx, by - 10); ctx.lineTo(bx - 8, by - 20);
      ctx.moveTo(bx, by - 14); ctx.lineTo(bx + 8, by - 24);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  if (t.id === 'bridge') {
    ctx.fillStyle = '#a97a4c';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 2, py + 4 + i * 16, TILE - 4, 11);
    ctx.fillStyle = 'rgba(90,60,30,0.6)';
    ctx.fillRect(px + 6, py, 4, TILE); ctx.fillRect(px + TILE - 10, py, 4, TILE);
  }
  if (t.id === 'rock') {
    ctx.fillStyle = '#7d97a6';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 56); ctx.lineTo(px + 18, py + 22); ctx.lineTo(px + 34, py + 8);
    ctx.lineTo(px + 50, py + 26); ctx.lineTo(px + 56, py + 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a9c2cf';
    ctx.beginPath(); ctx.moveTo(px + 34, py + 8); ctx.lineTo(px + 50, py + 26); ctx.lineTo(px + 36, py + 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(px + 34, py + 10, 7, 3.4, 0, 0, 7); ctx.fill();
  }
  if (t.id === 'shrine') {
    const lit = battle.litBeacons.has(key(x, y));
    ctx.fillStyle = '#8a6d4b'; ctx.fillRect(px + 26, py + 30, 12, 26);
    ctx.fillStyle = '#6d5439'; ctx.fillRect(px + 21, py + 52, 22, 6);
    // lantern cage
    ctx.strokeStyle = '#5b4632'; ctx.lineWidth = 2.6;
    ctx.strokeRect(px + 23, py + 10, 18, 20);
    ctx.beginPath(); ctx.moveTo(px + 20, py + 10); ctx.lineTo(px + 32, py + 2); ctx.lineTo(px + 44, py + 10); ctx.stroke();
    const glow = lit ? 0.95 : 0.35 + Math.sin(time / 300) * 0.1;
    const grad = ctx.createRadialGradient(px + 32, py + 20, 2, px + 32, py + 20, lit ? 34 : 16);
    grad.addColorStop(0, `rgba(255,214,90,${glow})`);
    grad.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(px + 32, py + 20, lit ? 34 : 16, 0, 7); ctx.fill();
    ctx.fillStyle = lit ? '#ffd60a' : '#e8b84b';
    ctx.beginPath(); ctx.arc(px + 32, py + 20, 6, 0, 7); ctx.fill();
  }
  // grid line
  ctx.strokeStyle = 'rgba(20,80,90,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawWeapon(ctx, unit, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.lineCap = 'round';
  const w = unit.weapon;
  if (w === 'sword') {
    ctx.strokeStyle = '#e9f2f7'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(10, 6); ctx.lineTo(24, -14); ctx.stroke();
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(6, 10); ctx.lineTo(12, 2); ctx.stroke();
    // lantern shield
    ctx.fillStyle = '#f2a541'; ctx.strokeStyle = '#9c5a12'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-26, -8, 15, 24, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe29a'; ctx.beginPath(); ctx.arc(-18.5, 4, 4.4, 0, 7); ctx.fill();
  } else if (w === 'spear') {
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(-4, 16); ctx.lineTo(20, -20); ctx.stroke();
    ctx.fillStyle = '#2ec4b6';
    ctx.beginPath(); ctx.moveTo(20, -20); ctx.lineTo(27, -27); ctx.lineTo(24, -15); ctx.closePath(); ctx.fill();
  } else if (w === 'bow') {
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.arc(14, -2, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(14 + Math.cos(-1.25) * 17, -2 + Math.sin(-1.25) * 17);
    ctx.lineTo(14 + Math.cos(1.25) * 17, -2 + Math.sin(1.25) * 17); ctx.stroke();
    ctx.strokeStyle = '#d9a05b'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(26, -2); ctx.stroke();
  } else if (w === 'flame') {
    ctx.strokeStyle = '#6d3b1e'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(8, 16); ctx.lineTo(16, -16); ctx.stroke();
    ctx.fillStyle = '#ff8500';
    ctx.beginPath(); ctx.moveTo(16, -30); ctx.quadraticCurveTo(26, -18, 16, -12); ctx.quadraticCurveTo(6, -18, 16, -30); ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(16, -17, 4, 0, 7); ctx.fill();
  } else if (w === 'wave') {
    ctx.strokeStyle = '#1d6f8f'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(8, 16); ctx.lineTo(16, -14); ctx.stroke();
    ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(16, -20, 8, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
    ctx.fillStyle = '#b8f1ff'; ctx.beginPath(); ctx.arc(16, -20, 3.6, 0, 7); ctx.fill();
  } else if (w === 'wrench') {
    ctx.strokeStyle = '#5a6b7a'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(8, 12); ctx.lineTo(20, -8); ctx.stroke();
    ctx.strokeStyle = '#8fa6b5'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(22, -12, 6, 0.6, 5.4); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#a8791a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-24, -4, 13, 18, 3); ctx.fill(); ctx.stroke();
  } else if (w === 'dagger') {
    ctx.strokeStyle = '#e9f2f7'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(22, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(-20, 0); ctx.stroke();
  } else if (w === 'claw' || w === 'pincer') {
    ctx.fillStyle = unit.color; ctx.strokeStyle = unit.dark; ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(side * 19, 2, 8, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(side * 19, -6); ctx.lineTo(side * 25, -13); ctx.lineTo(side * 24, -2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = unit.color;
    }
  } else if (w === 'anchor') {
    ctx.strokeStyle = '#455a64'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(16, -22); ctx.lineTo(16, 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -14); ctx.lineTo(26, -14); ctx.stroke();
    ctx.beginPath(); ctx.arc(16, 2, 12, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.strokeStyle = '#78909c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(16, -26, 4.6, 0, 7); ctx.stroke();
  } else if (w === 'spit') {
    ctx.fillStyle = '#a5d6a7';
    ctx.beginPath(); ctx.arc(14, 8, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8e6c9';
    ctx.beginPath(); ctx.arc(20, 2, 3.6, 0, 7); ctx.fill();
  } else if (w === 'sting') {
    ctx.strokeStyle = '#ce93d8'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(-12 + i * 8, 10);
      ctx.quadraticCurveTo(-14 + i * 8, 20, -10 + i * 8, 26); ctx.stroke();
    }
  } else if (w === 'fist') {
    ctx.fillStyle = unit.color; ctx.strokeStyle = unit.dark; ctx.lineWidth = 2;
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 20, 8, 9, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#ffab91';
    ctx.beginPath(); ctx.moveTo(-8, -26); ctx.lineTo(0, -36); ctx.lineTo(8, -26); ctx.closePath(); ctx.fill();
  } else if (w === 'song') {
    ctx.fillStyle = '#e0f2f1';
    ctx.font = 'bold 17px system-ui';
    ctx.fillText('♪', 12, -14); ctx.fillText('♫', 20, -26);
  } else if (w === 'turret') {
    ctx.fillStyle = '#8d5a13';
    ctx.beginPath(); ctx.roundRect(-13, -6, 26, 20, 4); ctx.fill();
    ctx.strokeStyle = '#5a6b7a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(8, -12); ctx.lineTo(24, -18); ctx.stroke();
  }
  ctx.restore();
}

function drawUnit(ctx, battle, unit, view) {
  const time = view.time;
  const cx = unit.px * TILE + TILE / 2;
  const isActive = view.activeId === unit.id && !battle.over;
  const bob = isActive ? Math.abs(Math.sin(time / 220)) * 5 : Math.sin(time / 600 + unit.id) * 1.2;
  const cy = unit.py * TILE + TILE / 2 - bob;
  const s = unit.boss ? 1.28 : 1;

  // shadow + side ring
  ctx.fillStyle = 'rgba(10,50,60,0.28)';
  ctx.beginPath(); ctx.ellipse(cx, unit.py * TILE + 56, 19 * s, 6, 0, 0, 7); ctx.fill();
  ctx.lineWidth = isActive ? 4 : 2.6;
  ctx.strokeStyle = isActive ? '#ffd60a' : unit.side === 'hero' ? '#118ab2' : '#d90429';
  ctx.beginPath(); ctx.ellipse(cx, unit.py * TILE + 55, 21 * s, 8, 0, 0, 7); ctx.stroke();
  if (isActive) {
    ctx.fillStyle = '#ffd60a';
    const ay = unit.py * TILE - 6 + Math.sin(time / 200) * 3;
    ctx.beginPath(); ctx.moveTo(cx - 8, ay); ctx.lineTo(cx + 8, ay); ctx.lineTo(cx, ay + 10); ctx.closePath(); ctx.fill();
  }

  ctx.save();
  if (unit.hasActed && unit.side === 'hero' && !isActive) ctx.globalAlpha = 0.62;
  if (unit.flash > 0) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 18 * unit.flash; }

  // body robe
  ctx.fillStyle = unit.color;
  ctx.strokeStyle = unit.dark; ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 13 * s, cy + 20 * s);
  ctx.quadraticCurveTo(cx - 15 * s, cy - 4 * s, cx - 8 * s, cy - 12 * s);
  ctx.lineTo(cx + 8 * s, cy - 12 * s);
  ctx.quadraticCurveTo(cx + 15 * s, cy - 4 * s, cx + 13 * s, cy + 20 * s);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = unit.dark;
  ctx.fillRect(cx - 11 * s, cy + 8 * s, 22 * s, 4 * s); // belt
  if (unit.side === 'enemy' && !unit.boss) { // seaweed drapes
    ctx.strokeStyle = 'rgba(46,125,80,0.8)'; ctx.lineWidth = 2.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(cx - 9 * s + i * 9 * s, cy - 8 * s);
      ctx.quadraticCurveTo(cx - 12 * s + i * 9 * s, cy + 6 * s, cx - 8 * s + i * 9 * s, cy + 18 * s); ctx.stroke();
    }
  }

  drawWeapon(ctx, unit, cx, cy, s);

  // head
  const hy = cy - 21 * s;
  ctx.fillStyle = unit.side === 'hero' ? '#ffd9b3' : '#b9d9c5';
  ctx.strokeStyle = unit.dark; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, hy, 10.5 * s, 0, 7); ctx.fill(); ctx.stroke();
  // hair / hood / hat per kind
  ctx.fillStyle = unit.dark;
  if (unit.kind === 'rogue' || unit.kind === 'jelly') {
    ctx.beginPath(); ctx.arc(cx, hy - 1, 12 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(cx + 11 * s, hy + 6 * s); ctx.lineTo(cx - 11 * s, hy + 6 * s); ctx.closePath(); ctx.fill();
  } else if (unit.boss) {
    ctx.fillStyle = '#263238';
    ctx.beginPath(); ctx.moveTo(cx - 13 * s, hy - 6 * s); ctx.lineTo(cx + 13 * s, hy - 6 * s); ctx.lineTo(cx + 8 * s, hy - 17 * s); ctx.lineTo(cx - 8 * s, hy - 17 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.arc(cx, hy - 11 * s, 3.2 * s, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(220,235,240,0.9)'; // beard
    ctx.beginPath(); ctx.moveTo(cx - 8 * s, hy + 4 * s); ctx.lineTo(cx + 8 * s, hy + 4 * s); ctx.lineTo(cx, hy + 17 * s); ctx.closePath(); ctx.fill();
  } else if (unit.kind === 'mage' || unit.kind === 'siren') {
    ctx.beginPath(); ctx.arc(cx, hy - 3 * s, 10.5 * s, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 12 * s, hy - 8 * s, 5 * s, 16 * s); ctx.fillRect(cx + 7 * s, hy - 8 * s, 5 * s, 16 * s);
  } else if (unit.kind === 'warden' || unit.kind === 'brute' || unit.kind === 'golem') {
    ctx.beginPath(); ctx.arc(cx, hy - 2 * s, 11 * s, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 11 * s, hy - 4 * s, 22 * s, 3.4 * s);
  } else {
    ctx.beginPath(); ctx.arc(cx, hy - 3.4 * s, 10 * s, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  }
  // eyes
  ctx.fillStyle = unit.side === 'hero' ? '#263238' : '#0d3b2e';
  ctx.beginPath(); ctx.arc(cx - 3.8 * s, hy + 1 * s, 1.5 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3.8 * s, hy + 1 * s, 1.5 * s, 0, 7); ctx.fill();
  if (unit.side === 'enemy') { // glowing drowned eyes
    ctx.fillStyle = 'rgba(140,255,200,0.9)';
    ctx.beginPath(); ctx.arc(cx - 3.8 * s, hy + 1 * s, 0.9 * s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 3.8 * s, hy + 1 * s, 0.9 * s, 0, 7); ctx.fill();
  }
  ctx.restore();

  // HP bar + shield + status icons
  const bw = 46 * s, bx = cx - bw / 2, by = unit.py * TILE + 1;
  ctx.fillStyle = 'rgba(10,30,40,0.72)';
  ctx.beginPath(); ctx.roundRect(bx - 1.5, by - 1.5, bw + 3, 10, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57cc5e' : frac > 0.25 ? '#ffb703' : '#ef476f';
  if (frac > 0) { ctx.beginPath(); ctx.roundRect(bx, by, bw * frac, 7, 2.4); ctx.fill(); }
  if (unit.shield > 0) {
    ctx.fillStyle = '#8ecae6';
    ctx.beginPath(); ctx.roundRect(bx, by, Math.min(bw, bw * unit.shield / unit.maxHp), 3.4, 1.6); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${unit.boss ? 12 : 10.5}px system-ui`;
  ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}`, cx, by + 7);
  const statuses = Object.keys(unit.statuses);
  if (statuses.length) {
    ctx.font = '13px system-ui';
    ctx.fillText(statuses.map((st) => STATUS_INFO[st]?.icon || '').join(''), cx, by + 22);
  }
}

export function drawBattle(ctx, battle, view) {
  ctx.save();
  if (view.shake > 0) {
    ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
  }
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) drawTerrainTile(ctx, battle, x, y, view.time);

  // boss tidal-wave telegraph rows
  for (const t of battle.telegraphs) {
    ctx.fillStyle = `rgba(217,4,41,${0.24 + Math.sin(view.time / 160) * 0.1})`;
    ctx.fillRect(0, t.y * TILE, BOARD_PX_W, TILE);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('🌊 TIDAL WAVE NEXT ROUND — MOVE!', 10, t.y * TILE + 24);
  }

  // overlays: movement (blue), attack range (red), ability AoE (orange)
  const paint = (tiles, fill, stroke) => {
    for (const t of tiles || []) {
      ctx.fillStyle = fill;
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.strokeRect(t.x * TILE + 2.5, t.y * TILE + 2.5, TILE - 5, TILE - 5); }
    }
  };
  paint(view.moveTiles, 'rgba(17,138,178,0.38)', 'rgba(160,230,255,0.9)');
  paint(view.attackTiles, 'rgba(239,71,111,0.30)', 'rgba(255,120,150,0.85)');
  paint(view.aoeTiles, 'rgba(255,133,0,0.48)', '#ffd60a');

  if (view.pathTiles && view.pathTiles.length) {
    ctx.fillStyle = '#fff';
    for (const t of view.pathTiles) {
      ctx.beginPath(); ctx.arc(t.x * TILE + 32, t.y * TILE + 32, 5, 0, 7); ctx.fill();
    }
  }
  if (view.cursor) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.4;
    ctx.strokeRect(view.cursor.x * TILE + 3, view.cursor.y * TILE + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = '#073b4c'; ctx.lineWidth = 1.4;
    ctx.strokeRect(view.cursor.x * TILE + 6, view.cursor.y * TILE + 6, TILE - 12, TILE - 12);
  }
  if (view.forecastTarget) {
    const u = view.forecastTarget;
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.arc(u.px * TILE + 32, u.py * TILE + 32, 27 + Math.sin(view.time / 180) * 2.4, 0, 7); ctx.stroke();
  }

  const sorted = [...battle.units].filter((u) => u.alive).sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, battle, unit, view);

  // particles
  for (const p of view.particles || []) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floating combat text
  ctx.textAlign = 'center';
  for (const f of view.floaters || []) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `bold ${f.big ? 27 : 21}px system-ui`;
    ctx.lineWidth = 4.4; ctx.strokeStyle = 'rgba(7,40,55,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
