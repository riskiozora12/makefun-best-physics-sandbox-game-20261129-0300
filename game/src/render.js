// render.js — all canvas drawing: sky, terrain, stressed beams, the cart,
// particles, HUD, toolbar and the title/win/lose overlays. No images are
// loaded; every texture is drawn in code.

import { WORLD } from './world.js';

const SKY_TOP = '#7ec8ee';
const SKY_BOTTOM = '#dcefff';
const GRASS = '#5da24a';
const DIRT = '#8a5f3c';
const CHASM = '#2c2118';

export function strainColor(strain, maxStrain) {
  const t = Math.min(1, strain / maxStrain);
  // Green at rest, amber under load, red about to snap.
  const r = Math.round(90 + 165 * t);
  const g = Math.round(190 - 130 * t);
  const b = Math.round(70 - 40 * t);
  return `rgb(${r},${g},${b})`;
}

export function drawWorld(ctx, game, now) {
  const { width: W, height: H } = WORLD;
  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, SKY_TOP);
  sky.addColorStop(1, SKY_BOTTOM);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Sun + drifting clouds (seeded, so screenshots repeat).
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(1050, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const c of game.clouds) {
    const cx = ((c.x + now * c.speed) % (W + 300)) - 150;
    ctx.beginPath();
    ctx.ellipse(cx, c.y, c.w, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30, c.y + 6, c.w * 0.7, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills
  ctx.fillStyle = '#9dc08a';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.quadraticCurveTo(200, 430, 420, 520);
  ctx.quadraticCurveTo(640, 450, 880, 520);
  ctx.quadraticCurveTo(1080, 460, 1280, 520);
  ctx.lineTo(1280, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();

  drawTerrain(ctx, game);
  drawFlag(ctx, game);
  drawLinks(ctx, game);
  drawPoints(ctx, game);
  drawCart(ctx, game);
  drawParticles(ctx, game);
  drawGhost(ctx, game);
}

function drawTerrain(ctx, game) {
  const g = WORLD.groundY;
  // Chasm pit
  ctx.fillStyle = CHASM;
  ctx.fillRect(WORLD.chasmLeft, g, WORLD.chasmRight - WORLD.chasmLeft, WORLD.height - g);
  // Dirt bodies under both plateaus
  ctx.fillStyle = DIRT;
  ctx.fillRect(0, g, WORLD.chasmLeft, WORLD.height - g);
  ctx.fillRect(WORLD.chasmRight, g, WORLD.width - WORLD.chasmRight, WORLD.height - g);
  // Grass tops
  ctx.fillStyle = GRASS;
  ctx.fillRect(0, g - 6, WORLD.chasmLeft, 12);
  ctx.fillRect(WORLD.chasmRight, g - 6, WORLD.width - WORLD.chasmRight, 12);
  // Boulder + rock
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.moveTo(180, g); ctx.lineTo(260, g - 20); ctx.lineTo(330, g);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1000, g); ctx.lineTo(1060, g - 22); ctx.lineTo(1120, g);
  ctx.closePath(); ctx.fill();
  // Chasm depth shading
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(WORLD.chasmLeft, g, 14, WORLD.height - g);
  ctx.fillRect(WORLD.chasmRight - 14, g, 14, WORLD.height - g);
  // Danger stripes on the cliff lips
  ctx.fillStyle = '#e8b93c';
  for (const x of [WORLD.chasmLeft - 34, WORLD.chasmRight + 8]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, g - 6, 26, 8);
    ctx.clip();
    for (let i = -8; i < 34; i += 12) {
      ctx.fillStyle = (i / 12) % 2 === 0 ? '#e8b93c' : '#222';
      ctx.fillRect(x + i, g - 6, 6, 8);
    }
    ctx.restore();
  }
}

function drawFlag(ctx, game) {
  const g = WORLD.groundY;
  const x = WORLD.flagX;
  const wave = Math.sin(game.time * 3) * 4;
  ctx.strokeStyle = '#5a4632';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, g);
  ctx.lineTo(x, g - 64);
  ctx.stroke();
  ctx.fillStyle = '#2fae5f';
  ctx.beginPath();
  ctx.moveTo(x, g - 64);
  ctx.quadraticCurveTo(x + 24, g - 60 + wave, x + 44, g - 52);
  ctx.quadraticCurveTo(x + 24, g - 48 + wave, x, g - 44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('GOAL', x - 18, g - 72);
}

function drawLinks(ctx, game) {
  for (const l of game.world.links) {
    if (l.broken) continue;
    const w = l.type === 'steel' ? 7 : l.type === 'cable' ? 2 : 5;
    ctx.strokeStyle = l.type === 'cable' ? '#3f6d8e' : strainColor(l.strain, l.maxStrain);
    if (l.type === 'steel') ctx.strokeStyle = '#7d8aa0';
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(l.a.x, l.a.y);
    ctx.lineTo(l.b.x, l.b.y);
    ctx.stroke();
    // Joint dots
    ctx.fillStyle = '#3a2c1c';
    for (const p of [l.a, l.b]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPoints(ctx, game) {
  for (const p of game.world.points) {
    if (p.dead || p.fx) continue;
    // Heavy balls and wheels are drawn as bodies, not dots.
    if (p.r >= 12) {
      ctx.fillStyle = '#5a5f6a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#33363d';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#8a8f9a';
      ctx.beginPath();
      ctx.arc(p.x - 4, p.y - 4, p.r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Anchor nodes
  ctx.fillStyle = '#e8b93c';
  ctx.strokeStyle = '#8a6d1c';
  ctx.lineWidth = 2;
  for (const p of game.world.points) {
    if (!p.fx) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawCart(ctx, game) {
  const cart = game.cart;
  if (!cart) return;
  const [w1, w2] = cart.wheels;
  const [c1, c2] = cart.chassis;
  // Chassis body
  ctx.fillStyle = '#d94f30';
  ctx.strokeStyle = '#8f2f1c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w1.x - 6, w1.y - 20);
  ctx.lineTo(w2.x + 6, w2.y - 20);
  ctx.lineTo(c2.x, c2.y - 8);
  ctx.lineTo(c1.x, c1.y - 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Mast + pennant
  ctx.strokeStyle = '#5a4632';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo((c1.x + c2.x) / 2, (c1.y + c2.y) / 2 - 8);
  ctx.lineTo(cart.mast.x, cart.mast.y);
  ctx.stroke();
  ctx.fillStyle = '#e8b93c';
  ctx.beginPath();
  ctx.moveTo(cart.mast.x, cart.mast.y);
  ctx.lineTo(cart.mast.x + 16, cart.mast.y + 5);
  ctx.lineTo(cart.mast.x, cart.mast.y + 10);
  ctx.closePath();
  ctx.fill();
  // Wheels with spokes
  for (const w of cart.wheels) {
    ctx.fillStyle = '#2e2a26';
    ctx.beginPath();
    ctx.arc(w.x, w.y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aa0aa';
    ctx.beginPath();
    ctx.arc(w.x, w.y, 7, 0, Math.PI * 2);
    ctx.fill();
    const ang = game.time * 6 + (w === w1 ? 0 : Math.PI / 2);
    ctx.strokeStyle = '#cfd3d8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w.x, w.y);
    ctx.lineTo(w.x + Math.cos(ang) * 15, w.y + Math.sin(ang) * 15);
    ctx.stroke();
  }
  // Thruster flames
  for (const t of game.builder.thrusters) {
    if (t.p.dead) continue;
    const flick = 8 + Math.sin(game.time * 30 + t.p.x) * 4;
    ctx.fillStyle = game.mode === 'play' ? '#ff9a2e' : 'rgba(255,154,46,0.4)';
    ctx.beginPath();
    ctx.moveTo(t.p.x - 6, t.p.y + 6);
    ctx.lineTo(t.p.x + 6, t.p.y + 6);
    ctx.lineTo(t.p.x, t.p.y + 6 + flick + (game.mode === 'play' ? 14 : 0));
    ctx.closePath();
    ctx.fill();
  }
}

function drawParticles(ctx, game) {
  for (const pt of game.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, game) {
  const b = game.builder;
  if (game.mode !== 'build' || !b.hover) return;
  const tool = b.toolDef();
  ctx.save();
  ctx.globalAlpha = 0.55;
  if (b.tool === 'beam' || b.tool === 'steel' || b.tool === 'cable') {
    if (b.dragStart) {
      ctx.strokeStyle = tool.color;
      ctx.lineWidth = b.tool === 'cable' ? 2 : 5;
      ctx.beginPath();
      ctx.moveTo(b.dragStart.x, b.dragStart.y);
      ctx.lineTo(b.hover.x, b.hover.y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.hover.x - 8, b.hover.y - 8, 16, 16);
  } else if (b.tool === 'ball' || b.tool === 'wheel') {
    ctx.fillStyle = tool.color;
    ctx.beginPath();
    ctx.arc(b.hover.x, b.hover.y, b.tool === 'ball' ? 13 : 17, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.tool === 'thruster') {
    ctx.fillStyle = tool.color;
    ctx.beginPath();
    ctx.moveTo(b.hover.x, b.hover.y - 10);
    ctx.lineTo(b.hover.x + 9, b.hover.y + 8);
    ctx.lineTo(b.hover.x - 9, b.hover.y + 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawHud(ctx, game) {
  const { width: W } = WORLD;
  ctx.fillStyle = 'rgba(20,28,38,0.82)';
  ctx.fillRect(0, 0, W, 46);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('GIRDERWORKS', 14, 30);
  ctx.font = '15px sans-serif';
  const dist = game.distance.toFixed(1);
  ctx.fillText(`Distance ${dist} m   Best ${game.best.toFixed(1)} m`, 220, 29);
  ctx.fillText(`Parts ${game.builder.placedCount}/${60}`, 520, 29);
  ctx.fillText(`Mode: ${game.mode === 'build' ? 'BUILD' : game.mode === 'play' ? 'PLAY' : game.mode.toUpperCase()}`, 660, 29);
  if (game.mode === 'play') {
    ctx.fillText(`Time ${game.playTime.toFixed(1)}s`, 800, 29);
  }
  // Big distance readout mid-screen during play
  if (game.mode === 'play' || game.mode === 'won' || game.mode === 'lost') {
    ctx.fillStyle = 'rgba(20,28,38,0.55)';
    ctx.fillRect(W - 260, 56, 246, 54);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${dist} m`, W - 244, 92);
    ctx.fillStyle = '#fff';
    ctx.font = '13px sans-serif';
    ctx.fillText(game.mode === 'won' ? 'CROSSED! 🎉' : game.mode === 'lost' ? 'CART LOST' : 'to the flag →', W - 244, 102);
  }
}

export function drawToolbar(ctx, game) {
  const { width: W, height: H } = WORLD;
  const y = H - 64;
  ctx.fillStyle = 'rgba(20,28,38,0.88)';
  ctx.fillRect(0, y, W, 64);
  const tools = game.builderTools;
  let x = 14;
  for (const t of tools) {
    const active = game.builder.tool === t.id;
    ctx.fillStyle = active ? '#ffd94d' : '#3a4552';
    ctx.strokeStyle = active ? '#fff' : '#5a6673';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y + 10, 92, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = active ? '#222' : '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`${t.key} ${t.name}`, x + 8, y + 28);
    ctx.font = '11px sans-serif';
    ctx.fillText(t.cost ? `cost ${t.cost}` : 'free', x + 8, y + 44);
    x += 100;
  }
  // Play / Reset / Preset buttons on the right, laid out left to right.
  const btns = [
    { label: game.mode === 'play' ? '❚❚ Pause' : '▶ PLAY  [Space]', action: 'play', w: 150 },
    { label: '↺ Reset  [R]', action: 'reset', w: 120 },
    { label: `Preset: ${game.preset.name}`, action: 'preset', w: 190 },
  ];
  const totalW = btns.reduce((s, b) => s + b.w + 10, 0) - 10;
  let bx = W - 14 - totalW;
  game.toolbarButtons = [];
  for (const b of btns) {
    ctx.fillStyle = b.action === 'play' ? '#2fae5f' : '#3a4552';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    roundRect(ctx, bx, y + 10, b.w - 8, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(b.label, bx + 10, y + 37);
    game.toolbarButtons.push({ action: b.action, x: bx, y: y + 10, w: b.w - 8, h: 44 });
    bx += b.w + 10;
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawOverlay(ctx, game) {
  const { width: W, height: H } = WORLD;
  if (game.mode === 'title') {
    ctx.fillStyle = 'rgba(15,22,32,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GIRDERWORKS', W / 2, 220);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Build a bridge. Drive the cart across the gap.', W / 2, 270);
    ctx.font = '17px sans-serif';
    ctx.fillText('Drag with the mouse to place beams • 1–7 switch tools • Space = play • R = reset', W / 2, 320);
    ctx.fillText('Wood snaps under strain — steel holds, cables only pull. Mind the budget: 60 parts.', W / 2, 348);
    ctx.fillStyle = '#2fae5f';
    roundRect(ctx, W / 2 - 130, 390, 260, 56, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('▶  START BUILDING', W / 2, 426);
    ctx.textAlign = 'left';
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#cfd8de';
    ctx.fillText('Presets: Starter Bridge • From Scratch • Wobbly Tower — pick one on the toolbar.', W / 2 - 260, 480);
  } else if (game.mode === 'won') {
    ctx.fillStyle = 'rgba(20,60,30,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 56px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🎉 CROSSED!', W / 2, 300);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(`The cart reached the flag in ${game.playTime.toFixed(1)}s — distance ${game.distance.toFixed(1)} m`, W / 2, 350);
    ctx.font = '17px sans-serif';
    ctx.fillText('Press R to build again, or try a harder preset.', W / 2, 388);
    ctx.textAlign = 'left';
  } else if (game.mode === 'lost') {
    ctx.fillStyle = 'rgba(60,20,20,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.loseReason || 'CART LOST', W / 2, 300);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`It got ${game.distance.toFixed(1)} m — the flag is ${((WORLD.flagX - 220) / 20).toFixed(0)} m from the start.`, W / 2, 350);
    ctx.font = '17px sans-serif';
    ctx.fillText('Press R to rebuild and try again.', W / 2, 388);
    ctx.textAlign = 'left';
  }
}
