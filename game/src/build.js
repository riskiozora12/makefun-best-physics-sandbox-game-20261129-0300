// build.js — the build mode: toolbar, tools, placement and erasing.
// The player builds with the mouse on a 20 px grid; every beam snaps to
// shared nodes, so structures join up instead of floating apart.

import { makePoint, makeLink, GRID } from './physics.js';
import { anchorNodes } from './world.js';

export const TOOLS = [
  { id: 'beam', name: 'Wood', key: '1', cost: 1, color: '#b07a3f' },
  { id: 'steel', name: 'Steel', key: '2', cost: 3, color: '#7d8aa0' },
  { id: 'cable', name: 'Cable', key: '3', cost: 1, color: '#3f6d8e' },
  { id: 'ball', name: 'Ball', key: '4', cost: 2, color: '#5a5f6a' },
  { id: 'wheel', name: 'Wheel', key: '5', cost: 4, color: '#2e2a26' },
  { id: 'thruster', name: 'Thrust', key: '6', cost: 3, color: '#c65a2e' },
  { id: 'eraser', name: 'Erase', key: '7', cost: 0, color: '#c23b2e' },
];

export const PART_BUDGET = 60; // parts the player may place per run

export class Builder {
  constructor(world) {
    this.world = world;
    this.tool = 'beam';
    this.nodeMap = new Map(); // "x,y" -> point, shared by every beam end
    this.dragStart = null; // node where a beam drag began
    this.hover = null; // snapped mouse position, for the ghost preview
    this.placedCount = 0;
    this.thrusters = []; // {p, dir} — push up while playing
    this.owned = new Set(); // points/links the player placed (erasable)
    this.seedAnchors();
  }

  seedAnchors() {
    for (const a of anchorNodes()) {
      const key = `${a.x},${a.y}`;
      if (!this.nodeMap.has(key)) {
        this.nodeMap.set(key, this.world.addPoint(makePoint(a.x, a.y, { fixed: true })));
      }
    }
  }

  snap(x, y) {
    return { x: Math.round(x / GRID) * GRID, y: Math.round(y / GRID) * GRID };
  }

  nodeAt(x, y) {
    const key = `${x},${y}`;
    if (!this.nodeMap.has(key)) {
      this.nodeMap.set(key, this.world.addPoint(makePoint(x, y)));
    }
    return this.nodeMap.get(key);
  }

  // A beam drag starts on a node (or a fresh snapped point) and ends on
  // another; release to place. Returns the link or null.
  beginDrag(x, y) {
    const s = this.snap(x, y);
    this.dragStart = this.nodeAt(s.x, s.y);
    return this.dragStart;
  }

  endDrag(x, y) {
    if (!this.dragStart) return null;
    const s = this.snap(x, y);
    const end = this.nodeAt(s.x, s.y);
    const start = this.dragStart;
    this.dragStart = null;
    if (start === end) return null;
    if (this.placedCount >= PART_BUDGET) return null;
    // No duplicate link between the same two nodes.
    for (const l of this.world.links) {
      if (l.broken) continue;
      if ((l.a === start && l.b === end) || (l.a === end && l.b === start)) return null;
    }
    const link = this.world.addLink(makeLink(start, end, this.tool === 'steel' ? 'steel' : this.tool === 'cable' ? 'cable' : 'beam'));
    this.owned.add(link);
    this.placedCount++;
    return link;
  }

  // Click placement for balls, wheels and thrusters.
  clickPlace(x, y) {
    if (this.placedCount >= PART_BUDGET) return null;
    const s = this.snap(x, y);
    if (this.tool === 'ball') {
      const p = this.world.addPoint(makePoint(s.x, s.y, { r: 13, m: 3 }));
      this.owned.add(p);
      this.placedCount++;
      return { kind: 'ball', p };
    }
    if (this.tool === 'wheel') {
      const p = this.world.addPoint(makePoint(s.x, s.y, { r: 17, m: 2 }));
      this.world.wheels.push({ p, radius: 17, motor: false, throttle: 0 });
      this.owned.add(p);
      this.placedCount++;
      return { kind: 'wheel', p };
    }
    if (this.tool === 'thruster') {
      const p = this.world.addPoint(makePoint(s.x, s.y, { r: 8, m: 1 }));
      this.thrusters.push({ p, dir: -1 }); // pushes up
      this.owned.add(p);
      this.placedCount++;
      return { kind: 'thruster', p };
    }
    return null;
  }

  eraseAt(x, y) {
    const s = this.snap(x, y);
    let best = null;
    let bestD = 26;
    for (const l of this.world.links) {
      if (!this.owned.has(l) || l.broken) continue;
      const mx = (l.a.x + l.b.x) / 2;
      const my = (l.a.y + l.b.y) / 2;
      const d = Math.hypot(mx - s.x, my - s.y);
      if (d < bestD) { bestD = d; best = { kind: 'link', item: l }; }
    }
    for (const p of this.world.points) {
      if (!this.owned.has(p) || p.fx) continue;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d < bestD) { bestD = d; best = { kind: 'point', item: p }; }
    }
    if (!best) return null;
    if (best.kind === 'link') {
      best.item.broken = true; // mark broken; render skips it, physics skips it
      this.placedCount--;
    } else {
      best.item.dead = true;
      for (const l of this.world.links) {
        if (l.a === best.item || l.b === best.item) l.broken = true;
      }
      this.placedCount--;
    }
    return best;
  }

  // Thrusters push their point up while the game is playing.
  pushThrusters(dt) {
    for (const t of this.thrusters) {
      if (t.p.dead || t.p.fx) continue;
      t.p.py -= 900 * dt * dt * 60 * 0.12; // shove the previous position up
    }
  }

  toolDef() {
    return TOOLS.find((t) => t.id === this.tool) ?? TOOLS[0];
  }
}
