// world.js — the terrain, the levels (presets) and the win/lose rules.
// One valley, two cliffs, one gap. The cart starts on the left cliff and
// the goal is the flag on the right cliff; the player builds the way over.

import { makePoint, makeLink } from './physics.js';

export const WORLD = {
  width: 1280,
  height: 720,
  groundY: 560, // plateau tops
  chasmLeft: 430, // left cliff edge
  chasmRight: 850, // right cliff edge
  killY: 680, // below this the cart is lost
  flagX: 1080, // win line on the right plateau
  grid: 20,
};

// Terrain as collision segments: two plateaus, chasm walls and floor.
export function buildTerrain(world) {
  const g = WORLD.groundY;
  world.addSegment(-40, g, WORLD.chasmLeft, g); // left plateau
  world.addSegment(WORLD.chasmLeft, g, WORLD.chasmLeft, WORLD.killY + 40); // left wall
  world.addSegment(WORLD.chasmLeft, WORLD.killY + 40, WORLD.chasmRight, WORLD.killY + 40); // chasm floor
  world.addSegment(WORLD.chasmRight, WORLD.killY + 40, WORLD.chasmRight, g); // right wall
  world.addSegment(WORLD.chasmRight, g, WORLD.width + 40, g); // right plateau
  // A boulder the player can anchor to, and a low rock on the right.
  world.addSegment(180, g, 260, g - 20);
  world.addSegment(260, g - 20, 330, g);
  world.addSegment(1000, g, 1060, g - 22);
  world.addSegment(1060, g - 22, 1120, g);
}

// Fixed anchor nodes the player may build from (cliff lips + boulder top).
export function anchorNodes() {
  const g = WORLD.groundY;
  return [
    { x: WORLD.chasmLeft - 10, y: g },
    { x: WORLD.chasmLeft - 10, y: g - 40 },
    { x: WORLD.chasmRight + 10, y: g },
    { x: WORLD.chasmRight + 10, y: g - 40 },
    { x: 260, y: g - 20 },
    { x: 1060, y: g - 22 },
  ];
}

// The cart: two drive wheels, a chassis, a little mast with a flag.
// Returns { wheels, chassis, links, body } so the game can score it.
export function buildCart(world, startX) {
  const g = WORLD.groundY;
  const wr = 17; // wheel radius
  const w1 = world.addPoint(makePoint(startX, g - wr, { r: wr, m: 2 }));
  const w2 = world.addPoint(makePoint(startX + 64, g - wr, { r: wr, m: 2 }));
  const c1 = world.addPoint(makePoint(startX + 6, g - wr - 26, { r: 5, m: 1 }));
  const c2 = world.addPoint(makePoint(startX + 58, g - wr - 26, { r: 5, m: 1 }));
  const mast = world.addPoint(makePoint(startX + 32, g - wr - 58, { r: 4, m: 0.5 }));
  const links = [
    world.addLink(makeLink(w1, w2, 'steel')),
    world.addLink(makeLink(w1, c1, 'steel')),
    world.addLink(makeLink(w2, c2, 'steel')),
    world.addLink(makeLink(c1, c2, 'steel')),
    world.addLink(makeLink(w1, c2, 'steel')),
    world.addLink(makeLink(w2, c1, 'steel')),
    world.addLink(makeLink(c1, mast, 'beam')),
    world.addLink(makeLink(c2, mast, 'beam')),
  ];
  world.wheels.push({ p: w1, radius: wr, motor: true, throttle: 1 });
  world.wheels.push({ p: w2, radius: wr, motor: true, throttle: 1 });
  return { wheels: [w1, w2], chassis: [c1, c2], mast, links, startX };
}

export function cartState(cart) {
  const xs = cart.wheels.map((w) => w.x);
  const ys = cart.wheels.map((w) => w.y);
  const cx = (xs[0] + xs[1]) / 2;
  const cy = (ys[0] + ys[1]) / 2;
  const intact = cart.links.filter((l) => !l.broken).length;
  return { cx, cy, intact, total: cart.links.length, fell: cy > WORLD.killY };
}

// A preset is a named starting build: a list of beams/cables/balls the
// player gets for free, on top of the cart. Each entry: {type, x1,y1,x2,y2}
// for links, or {type:'ball', x, y, r} for a weight ball.
export const PRESETS = [
  {
    id: 'starter-bridge',
    name: 'Starter Bridge',
    blurb: 'Half a bridge is up. Finish it, then drive the cart across.',
    beams: [
      { type: 'beam', x1: 420, y1: 560, x2: 460, y2: 520 },
      { type: 'beam', x1: 460, y1: 520, x2: 500, y2: 520 },
      { type: 'beam', x1: 500, y1: 520, x2: 540, y2: 560 },
      { type: 'beam', x1: 420, y1: 520, x2: 460, y2: 520 },
      { type: 'beam', x1: 460, y1: 520, x2: 460, y2: 560 },
      { type: 'beam', x1: 500, y1: 520, x2: 500, y2: 560 },
      { type: 'cable', x1: 420, y1: 520, x2: 500, y2: 520 },
    ],
  },
  {
    id: 'from-scratch',
    name: 'From Scratch',
    blurb: 'Empty gap, full parts box. Your bridge, your rules.',
    beams: [],
  },
  {
    id: 'wobbly-tower',
    name: 'Wobbly Tower',
    blurb: 'A tall tower sways over the gap. Brace it, then cross.',
    beams: [
      { type: 'beam', x1: 600, y1: 560, x2: 600, y2: 480 },
      { type: 'beam', x1: 640, y1: 560, x2: 640, y2: 480 },
      { type: 'beam', x1: 600, y1: 480, x2: 640, y2: 480 },
      { type: 'beam', x1: 600, y1: 480, x2: 620, y2: 400 },
      { type: 'beam', x1: 640, y1: 480, x2: 620, y2: 400 },
      { type: 'beam', x1: 620, y1: 400, x2: 620, y2: 340 },
      { type: 'cable', x1: 600, y1: 560, x2: 640, y2: 480 },
      { type: 'cable', x1: 640, y1: 560, x2: 600, y2: 480 },
      { type: 'ball', x: 620, y: 300, r: 12 },
    ],
  },
];

// Place a preset's beams into the world, snapping endpoints to shared nodes.
export function applyPreset(world, preset, nodeMap) {
  const placed = [];
  const nodeAt = (x, y) => {
    const key = `${x},${y}`;
    if (!nodeMap.has(key)) {
      const fixed = anchorNodes().some((a) => a.x === x && a.y === y);
      nodeMap.set(key, world.addPoint(makePoint(x, y, { fixed })));
    }
    return nodeMap.get(key);
  };
  for (const b of preset.beams) {
    if (b.type === 'ball') {
      const p = world.addPoint(makePoint(b.x, b.y, { r: b.r, m: 3 }));
      placed.push({ kind: 'ball', p });
      continue;
    }
    const a = nodeAt(b.x1, b.y1);
    const c = nodeAt(b.x2, b.y2);
    const link = world.addLink(makeLink(a, c, b.type));
    placed.push({ kind: 'link', link });
  }
  return placed;
}

// Score: metres travelled from the cart's start (20 px = 1 m).
export function distanceMetres(cart) {
  const s = cartState(cart);
  return Math.max(0, (s.cx - cart.startX) / 20);
}
