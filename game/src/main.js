// main.js — GIRDERWORKS: the game controller. State machine (title / build /
// play / won / lost), mouse + keyboard input, scoring, particles, and the
// ?shot= staging hook that freezes a reproducible scene for screenshots.

import { PhysicsWorld, makeRng } from './physics.js';
import { WORLD, buildTerrain, buildCart, cartState, distanceMetres, PRESETS, applyPreset } from './world.js';
import { Builder, TOOLS, PART_BUDGET } from './build.js';
import { SoundBank } from './audio.js';
import { drawWorld, drawHud, drawToolbar, drawOverlay } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = WORLD.width;
canvas.height = WORLD.height;

const game = {
  world: null,
  builder: null,
  cart: null,
  mode: 'title', // title | build | play | won | lost
  preset: PRESETS[0],
  presetIndex: 0,
  time: 0,
  playTime: 0,
  distance: 0,
  best: 0,
  particles: [],
  clouds: [],
  loseReason: '',
  toolbarButtons: [],
  builderTools: TOOLS,
  sound: new SoundBank(),
  frozen: false, // shot staging freezes the loop
};

function seedClouds() {
  const rng = makeRng(20261129);
  game.clouds = [];
  for (let i = 0; i < 6; i++) {
    game.clouds.push({ x: rng() * 1280, y: 40 + rng() * 140, w: 50 + rng() * 60, speed: 6 + rng() * 10 });
  }
}

function newRun(presetIndex) {
  game.presetIndex = presetIndex;
  game.preset = PRESETS[presetIndex];
  game.world = new PhysicsWorld();
  buildTerrain(game.world);
  game.builder = new Builder(game.world);
  // Preset beams use the builder's shared node map so they join the grid.
  applyPreset(game.world, game.preset, game.builder.nodeMap);
  game.cart = buildCart(game.world, 60); // flat ground, clear of the boulder
  game.mode = 'build';
  game.playTime = 0;
  game.distance = 0;
  game.particles = [];
  game.loseReason = '';
  game.frozen = false;
  setMotor(false);
}

function setMotor(on) {
  for (const w of game.world.wheels) w.throttle = on ? 1 : 0;
}

function startPlay() {
  if (game.mode === 'build' || game.mode === 'title') {
    game.mode = 'play';
    game.playTime = 0;
    setMotor(true);
    game.sound.click();
  } else if (game.mode === 'play') {
    game.mode = 'build';
    setMotor(false);
    game.sound.click();
  }
}

function spawnBreakParticles(link) {
  const mx = (link.a.x + link.b.x) / 2;
  const my = (link.a.y + link.b.y) / 2;
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 120;
    game.particles.push({
      x: mx, y: my,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0.7, maxLife: 0.7,
      color: link.type === 'steel' ? '#9aa0aa' : '#b07a3f',
    });
  }
}

function stepGame(dt) {
  game.time += dt;
  if (game.mode === 'play') {
    game.playTime += dt;
    game.builder.pushThrusters(dt);
    game.world.step(dt);
    for (const l of game.world.brokenThisStep) {
      spawnBreakParticles(l);
      game.sound.snap();
    }
    game.distance = Math.max(game.distance, distanceMetres(game.cart));
    game.best = Math.max(game.best, game.distance);
    const s = cartState(game.cart);
    if (s.cx > WORLD.flagX) {
      game.mode = 'won';
      setMotor(false);
      game.sound.win();
    } else if (s.fell || s.intact === 0) {
      game.mode = 'lost';
      game.loseReason = s.fell ? 'INTO THE GAP!' : 'CART SHATTERED!';
      setMotor(false);
      game.sound.lose();
    }
  }
  // Particles always fall and fade.
  for (const pt of game.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 500 * dt;
    pt.life -= dt;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
}

function render() {
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  drawWorld(ctx, game, game.time);
  drawHud(ctx, game);
  drawToolbar(ctx, game);
  drawOverlay(ctx, game);
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.frozen) stepGame(dt);
  render();
  requestAnimationFrame(loop);
}

// ---- input ----

function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (WORLD.width / rect.width),
    y: (ev.clientY - rect.top) * (WORLD.height / rect.height),
  };
}

function toolHit(x, y) {
  const ty = WORLD.height - 64 + 10;
  if (y < ty || y > ty + 44) return -1;
  let tx = 14;
  for (let i = 0; i < TOOLS.length; i++) {
    if (x >= tx && x <= tx + 92) return i;
    tx += 100;
  }
  return -1;
}

function toolbarHit(x, y) {
  for (const b of game.toolbarButtons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.action;
  }
  return null;
}

canvas.addEventListener('mousedown', (ev) => {
  const p = canvasPos(ev);
  game.sound.ensure();
  if (game.mode === 'title') {
    // The big START button, or anywhere on the title screen.
    newRun(game.presetIndex);
    game.sound.click();
    return;
  }
  if (game.mode === 'won' || game.mode === 'lost') return; // R to restart
  const action = toolbarHit(p.x, p.y);
  if (action === 'play') { startPlay(); return; }
  if (action === 'reset') { newRun(game.presetIndex); game.sound.click(); return; }
  if (action === 'preset') {
    newRun((game.presetIndex + 1) % PRESETS.length);
    game.sound.click();
    return;
  }
  const ti = toolHit(p.x, p.y);
  if (ti >= 0) {
    game.builder.tool = TOOLS[ti].id;
    game.sound.click();
    return;
  }
  if (game.mode !== 'build') return;
  if (p.y > WORLD.height - 64) return; // toolbar strip
  const tool = game.builder.tool;
  if (tool === 'beam' || tool === 'steel' || tool === 'cable') {
    game.builder.beginDrag(p.x, p.y);
  } else if (tool === 'eraser') {
    if (game.builder.eraseAt(p.x, p.y)) game.sound.erase();
  } else {
    if (game.builder.clickPlace(p.x, p.y)) game.sound.place();
  }
});

canvas.addEventListener('mousemove', (ev) => {
  const p = canvasPos(ev);
  game.builder.hover = game.builder.snap(p.x, p.y);
});

canvas.addEventListener('mouseup', (ev) => {
  if (game.mode !== 'build') return;
  const tool = game.builder.tool;
  if (tool !== 'beam' && tool !== 'steel' && tool !== 'cable') return;
  const p = canvasPos(ev);
  if (game.builder.endDrag(p.x, p.y)) game.sound.place();
});

window.addEventListener('keydown', (ev) => {
  if (ev.code === 'Space') { ev.preventDefault(); startPlay(); return; }
  if (ev.key === 'r' || ev.key === 'R') { newRun(game.presetIndex); return; }
  if (ev.key === 'm' || ev.key === 'M') { game.sound.muted = !game.sound.muted; return; }
  if (ev.key === 'Escape') { game.mode = 'title'; return; }
  const tool = TOOLS.find((t) => t.key === ev.key);
  if (tool) { game.builder.tool = tool.id; game.sound.click(); }
});

// ---- screenshot staging (?shot=build|cross|collapse|win) ----
// Builds a fixed scene, runs a fixed number of physics steps, then freezes
// the loop so the frame is stable for a screenshot. Real renders of the
// game's own code — the same world the player plays in.

function buildFullBridge(material) {
  // An under-slung truss: the road is the deck at ground level (560), and
  // the triangulation hangs BELOW it in the chasm air, so nothing above
  // the deck can block the cart. The deck ends are fixed to the cliff lips.
  const b = game.builder;
  const deckY = 560;
  const lowY = 620;
  const link = (x1, y1, x2, y2, type) => {
    const a = b.nodeAt(x1, y1);
    const c = b.nodeAt(x2, y2);
    game.world.addLink({ a, b: c, rest: Math.hypot(x2 - x1, y2 - y1), type, maxStrain: type === 'steel' ? 0.055 : 0.11, broken: false, strain: 0 });
  };
  for (let x = 420; x < 860; x += 40) {
    link(x, deckY, x + 40, deckY, material); // road
    link(x, lowY, x + 40, lowY, material); // bottom chord
    link(x, deckY, x, lowY, material); // vertical
    link(x, deckY, x + 40, lowY, material); // diagonal
    link(x + 40, deckY, x, lowY, material); // counter-diagonal
  }
  link(860, deckY, 860, lowY, material);
  // Anchor the deck ends to the cliffs.
  for (const [x, y] of [[420, deckY], [860, deckY], [420, lowY], [860, lowY]]) {
    b.nodeAt(x, y).fx = true;
  }
}

function buildWeakBridge() {
  // Six short wood spans over the gap; the two middle spans are rotten,
  // so the cart's weight sags the deck and they snap as it rolls over.
  const b = game.builder;
  const span = (x1, y1, x2, y2, maxStrain) => {
    const a = b.nodeAt(x1, y1);
    const c = b.nodeAt(x2, y2);
    game.world.addLink({ a, b: c, rest: Math.hypot(x2 - x1, y2 - y1), type: 'beam', maxStrain, broken: false, strain: 0 });
  };
  const xs = [420, 493, 567, 640, 713, 787, 860];
  for (let i = 0; i < xs.length - 1; i++) {
    const rotten = i === 2 || i === 3; // middle spans
    span(xs[i], 560, xs[i + 1], 560, rotten ? 0.012 : 0.11);
  }
}

function runSteps(n, stopEarly = true) {
  // Steps physics without sound. With stopEarly (default) it stops the
  // moment the cart wins or is lost, so the frozen frame shows the real
  // outcome at the real time. With stopEarly off it runs exactly n steps,
  // which catches a mid-collapse frame before the cart has fallen away.
  for (let i = 0; i < n; i++) {
    game.playTime += 1 / 60;
    game.builder.pushThrusters(1 / 60);
    game.world.step(1 / 60);
    for (const l of game.world.brokenThisStep) spawnBreakParticles(l);
    game.distance = Math.max(game.distance, distanceMetres(game.cart));
    game.best = Math.max(game.best, game.distance);
    for (const pt of game.particles) {
      pt.x += pt.vx / 60;
      pt.y += pt.vy / 60;
      pt.vy += 500 / 60;
      pt.life -= 1 / 60;
    }
    game.particles = game.particles.filter((pt) => pt.life > 0);
    if (!stopEarly) continue;
    const s = cartState(game.cart);
    if (s.cx > WORLD.flagX) { game.mode = 'won'; setMotor(false); break; }
    if (s.fell || s.intact === 0) {
      game.mode = 'lost';
      game.loseReason = s.fell ? 'INTO THE GAP!' : 'CART SHATTERED!';
      setMotor(false);
      break;
    }
  }
  game.time = game.playTime;
}

function stageShot(kind) {
  seedClouds();
  if (kind === 'build') {
    newRun(0); // Starter Bridge, half built
    // A few extra player beams so the scene reads "in progress".
    const b = game.builder;
    const span = (x1, y1, x2, y2) => {
      const a = b.nodeAt(x1, y1);
      const c = b.nodeAt(x2, y2);
      const link = game.world.addLink({ a, b: c, rest: Math.hypot(x2 - x1, y2 - y1), type: 'beam', maxStrain: 0.11, broken: false, strain: 0 });
      b.owned.add(link);
      b.placedCount++;
    };
    span(540, 560, 580, 520);
    span(580, 520, 620, 520);
    span(580, 520, 580, 560);
    b.tool = 'beam';
    b.hover = { x: 640, y: 500 };
    b.dragStart = b.nodeAt(620, 520);
    game.mode = 'build';
  } else if (kind === 'cross') {
    newRun(1); // From Scratch, then a full steel bridge
    buildFullBridge('steel');
    game.mode = 'play';
    setMotor(true);
    runSteps(95); // cart is mid-gap, bridge holding
    game.mode = 'play';
  } else if (kind === 'collapse') {
    newRun(1);
    buildWeakBridge();
    game.mode = 'play';
    setMotor(true);
    runSteps(60, false); // fixed steps: bridge snapping, cart just dropping
    game.mode = 'play';
  } else if (kind === 'win') {
    newRun(1);
    buildFullBridge('beam');
    game.mode = 'play';
    setMotor(true);
    runSteps(600); // runSteps stops the moment the cart crosses
  }
  game.frozen = true;
  document.title = `GIRDERWORKS — shot ${kind}`;
}

// ---- boot ----
seedClouds();
newRun(0);
game.mode = 'title';
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  stageShot(shot);
} else {
  requestAnimationFrame(loop);
}
if (shot) {
  // Render the frozen frame once (and keep rendering it cheaply).
  render();
  setInterval(render, 500);
}
