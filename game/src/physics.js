// physics.js — a small Verlet point-and-link engine for the sandbox.
// Points move by Verlet integration; links keep their rest length; wheels
// are fat points that roll on terrain segments. Everything runs on a fixed
// 1/60 s step so staged screenshots are reproducible.

export const GRAVITY = 1400; // px / s^2, tuned so bridges sag and snap
export const GRID = 20; // build grid snap, px

export function makePoint(x, y, opts = {}) {
  return {
    x, y, px: x, py: y,
    fx: !!opts.fixed, // anchored to the world (cliff lips, anchors)
    r: opts.r ?? 4, // collision radius
    m: opts.m ?? 1, // mass (inverse mass drives constraint split)
    dead: false, // fell out of the world
    id: opts.id ?? 0,
  };
}

export function makeLink(a, b, type = 'beam') {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rest = Math.hypot(dx, dy);
  // Wood snaps under moderate stretch; steel holds longer but costs more;
  // cable only pulls, never pushes, and stretches furthest.
  const maxStrain = type === 'steel' ? 0.055 : type === 'cable' ? 0.22 : 0.11;
  return { a, b, rest, type, maxStrain, broken: false, strain: 0 };
}

export class PhysicsWorld {
  constructor() {
    this.points = [];
    this.links = [];
    this.segments = []; // terrain: {x1,y1,x2,y2, ground:boolean}
    this.wheels = []; // points that roll: {p, radius, motor, throttle}
    this.brokenThisStep = []; // links that snapped this step (for fx/sound)
    this.time = 0;
  }

  addPoint(p) { this.points.push(p); return p; }
  addLink(l) { this.links.push(l); return l; }

  addSegment(x1, y1, x2, y2) {
    const s = { x1, y1, x2, y2 };
    this.segments.push(s);
    return s;
  }

  // One fixed step: integrate, collide, then relax constraints.
  step(dt) {
    this.time += dt;
    this.brokenThisStep.length = 0;
    const sub = 2;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      this.integrate(h);
      this.collideSegments();
      this.relaxLinks();
    }
    this.applyMotors(dt);
    this.cullDead();
  }

  integrate(h) {
    const damp = 0.995;
    for (const p of this.points) {
      if (p.fx || p.dead) continue;
      const vx = (p.x - p.px) * damp;
      const vy = (p.y - p.py) * damp;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY * h * h;
    }
  }

  // Push points (and wheels) out of terrain segments, with friction.
  // Wheels and heavy balls also rest on built links (the bridge deck).
  collideSegments() {
    for (const p of this.points) {
      if (p.fx || p.dead) continue;
      for (const s of this.segments) {
        this.pushOutOfSegment(p, s);
      }
      if (p.r >= 12) {
        for (const l of this.links) {
          if (l.broken) continue;
          this.pushOutOfLink(p, l);
        }
      }
    }
  }

  // A link is a thin segment: a wheel or ball rests on it like a road.
  pushOutOfLink(p, l) {
    const halfW = l.type === 'steel' ? 4 : l.type === 'cable' ? 1 : 3;
    const dx = l.b.x - l.a.x;
    const dy = l.b.y - l.a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = l.a.x + dx * t;
    const cy = l.a.y + dy * t;
    let ox = p.x - cx;
    let oy = p.y - cy;
    const d = Math.hypot(ox, oy);
    const minD = p.r + halfW;
    if (d >= minD || d === 0) return;
    ox /= d; oy /= d;
    p.x = cx + ox * minD;
    p.y = cy + oy * minD;
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vn = vx * ox + vy * oy;
    if (vn < 0) {
      p.px = p.x - (vx - vn * ox) * 0.82;
      p.py = p.y - (vy - vn * oy) * 0.82;
    }
    p.onGround = true;
    // Newton's third law: the resting weight bears down on the beam. A
    // downward velocity kick on the endpoints, split by inverse mass; the
    // constraint solver fights it, so the beam sags under load and snaps
    // when its strain passes the limit. (An overlap-based push is too
    // small to matter — the wheel sits at exactly the contact distance.)
    const kick = 0.18 * (p.m / 2);
    const wa = l.a.fx ? 0 : 1 / l.a.m;
    const wb = l.b.fx ? 0 : 1 / l.b.m;
    const wsum = wa + wb;
    if (wsum > 0) {
      l.a.py -= kick * (wa / wsum);
      l.b.py -= kick * (wb / wsum);
    }
  }

  pushOutOfSegment(p, s) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = s.x1 + dx * t;
    const cy = s.y1 + dy * t;
    let ox = p.x - cx;
    let oy = p.y - cy;
    const d = Math.hypot(ox, oy);
    const minD = p.r;
    if (d >= minD || d === 0) return;
    ox /= d; oy /= d;
    p.x = cx + ox * minD;
    p.y = cy + oy * minD;
    // Kill most of the velocity into the surface, keep a slide along it.
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vn = vx * ox + vy * oy;
    if (vn < 0) {
      p.px = p.x - (vx - vn * ox) * 0.82;
      p.py = p.y - (vy - vn * oy) * 0.82;
    }
    p.onGround = true;
  }

  relaxLinks() {
    for (let iter = 0; iter < 8; iter++) {
      for (const l of this.links) {
        if (l.broken) continue;
        const a = l.a, b = l.b;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d === 0) continue;
        const diff = (d - l.rest) / d;
        l.strain = Math.abs(d - l.rest) / l.rest;
        // A cable only pulls when stretched; slack cable does nothing.
        if (l.type === 'cable' && d < l.rest) continue;
        const wa = a.fx ? 0 : 1 / a.m;
        const wb = b.fx ? 0 : 1 / b.m;
        const wsum = wa + wb;
        if (wsum === 0) continue;
        const fa = (wa / wsum) * diff;
        const fb = (wb / wsum) * diff;
        a.x += dx * fa;
        a.y += dy * fa;
        b.x -= dx * fb;
        b.y -= dy * fb;
      }
    }
    // Break anything stretched past its limit, after the solve.
    for (const l of this.links) {
      if (l.broken) continue;
      if (l.strain > l.maxStrain) {
        l.broken = true;
        this.brokenThisStep.push(l);
      }
    }
  }

  applyMotors(dt) {
    // Drive: a gentle velocity kick while the wheel touches something,
    // capped at a cruise speed. A kick (not a position shove) means the
    // wheel cannot teleport up walls — it has to roll on a real surface.
    const MAX_VX = 3.2; // px per step ≈ 190 px/s
    for (const w of this.wheels) {
      if (!w.motor || w.throttle === 0) continue;
      const p = w.p;
      if (p.dead || !p.onGround) continue;
      const vx = p.x - p.px;
      if (vx < MAX_VX) p.px -= 0.2 * w.throttle;
    }
    for (const p of this.points) p.onGround = false;
  }

  cullDead() {
    for (const p of this.points) {
      if (p.y > 900 || p.x < -200 || p.x > 1500) p.dead = true;
    }
  }

  aliveLinks() { return this.links.filter((l) => !l.broken); }
  alivePoints() { return this.points.filter((p) => !p.dead); }
}

// Deterministic RNG (mulberry32) so particles and decor repeat exactly.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
