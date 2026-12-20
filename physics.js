(function (global) {
  "use strict";
  const WIDTH = 600, HEIGHT = 1840, FINISH = 1768, WALL = 24;
  const FIXED = 1 / 120, TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function randomSource(source) {
    if (typeof source === "function") return () => clamp(Number(source()) || 0, 0, 1 - Number.EPSILON);
    let s;
    if (typeof source === "number") s = source >>> 0;
    else if (global.crypto && global.crypto.getRandomValues) s = global.crypto.getRandomValues(new Uint32Array(1))[0];
    else s = (Math.random() * 4294967296) >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(items, rng) {
    for (let i = items.length - 1; i > 0; --i) {
      const j = Math.floor(rng() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  const palette = ["#fef163", "#ff6878", "#79eaff", "#b99aff", "#74f4a1", "#ffa568", "#f987e4", "#82a6ff"];

  class MarblePhysics {
    constructor(names, source) {
      this.width = WIDTH; this.height = HEIGHT; this.finishY = FINISH;
      this.time = 0; this.winner = null; this.rankings = []; this.events = [];
      this.accumulator = 0; this.alpha = 0;
      this.rng = randomSource(source);
      const rng = this.rng, namesList = names.slice(0, 24), count = namesList.length;
      const r = count > 16 ? 12 : 14;
      const cols = Math.min(12, Math.ceil(count / (count > 12 ? 2 : 1)));
      const slotWidth = Math.min(47, 510 / cols);
      const slots = shuffle(namesList.map((_, i) => i), rng);
      this.balls = namesList.map((name, id) => {
        const slot = slots[id], row = Math.floor(slot / cols), col = slot % cols;
        const x = WIDTH / 2 + (col - (cols - 1) / 2) * slotWidth + (rng() - .5) * 8;
        const y = 110 - row * 39 + (rng() - .5) * 8;
        return {id, name, color: id < palette.length ? palette[id] : `hsl(${(id * 137.50776) % 360} 85% 70%)`, x, y, px: x, py: y, r,
          vx: (rng() - .5) * 90, vy: rng() * 34, finishTime: null, portalCount: 0,
          cooldown: 0, rescue: 0, bestY: y, lastProgress: 0, lastSound: -1};
      });
      this.obstacles = [];
      this.makeTrack();
    }
    makeTrack() {
      const R = this.rng, rand = (a, b) => a + (b - a) * R(), sgn = () => R() < .5 ? 1 : -1;
      const add = o => {o.id = this.obstacles.length; this.obstacles.push(o);};
      const pins = (y, n, offset) => {
        const span = 476 / n, gap = Math.floor(R() * n);
        for (let i = 0; i < n; i++) {
          if (i === gap && n > 4 && R() < .8) continue;
          add({type:"pin", x: 62 + span * (i + .5) + offset + rand(-16, 16), y:y + rand(-12, 12), r: rand(8, 13)});
        }
      };
      const paddle = (x, y, half) => add({type:"paddle", x, y, r:rand(7, 11), half,
        angle:rand(0, TAU), omega:sgn() * rand(1.05, 2.45), dx:0, dy:0});
      const bumper = (x, y) => add({type:"bumper", x, y, r:rand(20, 32)});
      const portal = (a, b, color) => {
        const right = R() < .5;
        add({type:"portal", x:right?rand(388, 492):rand(108, 212), y:a + rand(-15, 15), r:rand(24, 33),
          exitX:right?rand(114, 222):rand(378, 486), exitY:b + rand(-11, 11), color});
      };
      pins(230, 7, rand(-12, 12)); pins(300, 6, rand(-14, 14));
      bumper(rand(195, 407), 411); paddle(rand(108, 155), 454, rand(43, 61)); paddle(rand(443, 487), 452, rand(43, 61));
      portal(560, 732, "#8f72ff");
      pins(630, 6, rand(-17, 17)); pins(697, 7, rand(-16, 16));
      paddle(rand(243, 356), 828, rand(59, 90)); bumper(rand(110, 169), 879); bumper(rand(418, 490), 876);
      pins(982, 7, rand(-12, 12)); pins(1052, 6, rand(-11, 11));
      portal(1137, 1312, "#f97ace");
      paddle(rand(119, 170), 1221, rand(39, 62)); paddle(rand(426, 481), 1221, rand(39, 62));
      bumper(rand(236, 366), 1290);
      pins(1405, 6, rand(-15, 15));
      paddle(rand(176, 227), 1495, rand(48, 69)); paddle(rand(381, 430), 1502, rand(48, 68));
      pins(1624, 7, rand(-17, 17));
      for (const o of this.obstacles) if (o.type === "paddle") {
        o.dx = Math.cos(o.angle); o.dy = Math.sin(o.angle);
      }
    }
    step(dt) {
      this.events.length = 0;
      if (!Number.isFinite(dt) || dt <= 0) return this.winner;
      this.accumulator += Math.min(dt, .1);
      while (this.accumulator + 1e-10 >= FIXED) {
        this.advance();
        this.accumulator -= FIXED;
      }
      this.alpha = clamp(this.accumulator / FIXED, 0, 1);
      return this.winner;
    }
    advance() {
      const t0 = this.time, t = this.time = t0 + FIXED, balls = this.balls, tracks = this.obstacles;
      for (const o of tracks) if (o.type === "paddle") {
        o.angle = (o.angle + o.omega * FIXED) % TAU;
        o.dx = Math.cos(o.angle); o.dy = Math.sin(o.angle);
      }
      for (const b of balls) {
        b.px = b.x; b.py = b.y;
        if (b.finishTime !== null) continue;
        b.vy = Math.min(b.vy + 466 * FIXED, 510);
        b.vx = clamp(b.vx * .9992, -410, 410);
        b.x += b.vx * FIXED; b.y += b.vy * FIXED;
        if (b.y < b.r + 10) { b.y = b.r + 10; b.vy = Math.max(9, -b.vy * .45); }
        if (b.y > b.bestY + 9) { b.bestY = b.y; b.lastProgress = t; }
        if (t - b.lastProgress > 2.6 && t >= b.rescue) {
          b.rescue = t + .75; b.lastProgress = t;
          b.vy = Math.max(b.vy, 170);
          b.vx = (this.rng() < .5 ? -1 : 1) * (120 + this.rng() * 90);
          this.events.push({type:"boost", x:b.x, y:b.y, ball:b, strength:.7});
        }
        // Once slow progress has been observed, allow a short unblock window.
        if (t >= b.rescue) for (const o of tracks) {
          if (Math.abs(b.y - o.y) > b.r + o.r + (o.half || 0)) continue;
          if (o.type === "portal") this.portal(b, o, t);
          else this.hitObstacle(b, o, t);
        }
        this.wall(b);
      }
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i]; if (a.finishTime !== null) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j]; if (b.finishTime !== null) continue;
          if (t < a.rescue || t < b.rescue) continue;
          this.hitBall(a, b, t);
        }
      }
      let crossings = null;
      for (const b of balls) {
        if (b.finishTime !== null) continue;
        this.wall(b);
        if (b.y >= FINISH) {
          const fraction = clamp((FINISH - b.py) / Math.max(b.y - b.py, .0001), 0, 1);
          b.x = b.px + (b.x - b.px) * fraction;
          b.y = FINISH + 11; b.vx = 0; b.vy = 0;
          b.finishTime = t0 + FIXED * fraction;
          b.tie = this.rng();
          if (!crossings) crossings = [];
          crossings.push(b);
        }
      }
      if (crossings) {
        crossings.sort((a,b) => a.finishTime - b.finishTime || a.tie - b.tie);
        for (const b of crossings) {
          this.rankings.push(b);
          this.events.push({type:"finish", x:b.x, y:b.y, ball:b, strength:1});
        }
        if (!this.winner) this.winner = crossings[0];
      }
    }
    wall(b) {
      const min = WALL + b.r, max = WIDTH - WALL - b.r;
      if (b.x < min) {b.x = min; if (b.vx < 0) b.vx *= -.67;}
      else if (b.x > max) {b.x = max; if (b.vx > 0) b.vx *= -.67;}
    }
    portal(b, o, t) {
      if (t < b.cooldown || b.vy < 0) return;
      const dx = b.x - o.x, dy = b.y - o.y, r = o.r - b.r * .2;
      if (dx * dx + dy * dy > r * r) return;
      this.events.push({type:"portal", x:o.x, y:o.y, exitX:o.exitX, exitY:o.exitY, ball:b, obstacle:o, strength:1});
      b.x = b.px = o.exitX + (this.rng() - .5) * 24;
      b.y = b.py = o.exitY + 4;
      b.vx = (this.rng() - .5) * 170;
      b.vy = Math.max(b.vy, 215);
      b.cooldown = t + 1.05;
      b.portalCount++;
    }
    hitObstacle(b, o, t) {
      let x = o.x, y = o.y, svx = 0, svy = 0;
      if (o.type === "paddle") {
        const u = clamp((b.x - x) * o.dx + (b.y - y) * o.dy, -o.half, o.half);
        x += o.dx * u; y += o.dy * u;
        svx = -o.dy * u * o.omega; svy = o.dx * u * o.omega;
      }
      let dx = b.x - x, dy = b.y - y;
      const limit = b.r + o.r, d2 = dx * dx + dy * dy;
      if (d2 >= limit * limit) return;
      const d = Math.sqrt(d2);
      if (d < 1e-6) {dx = 0; dy = -1;} else {dx /= d; dy /= d;}
      const push = limit - d + .05;
      b.x += dx * push; b.y += dy * push;
      const dot = (b.vx - svx) * dx + (b.vy - svy) * dy;
      if (dot >= 0) return;
      const bounce = o.type === "bumper" ? Math.max(-dot * 1.5, 138) : -dot * (o.type === "paddle" ? 1.64 : 1.43);
      b.vx += dx * bounce; b.vy += dy * bounce;
      if (Math.abs(dx) < .14 && dy < -.86) b.vx += (this.rng() - .5) * 42;
      this.emitCollision(b, o.type === "bumper" ? "bumper" : "hit", x, y, -dot, t, o);
    }
    hitBall(a, b, t) {
      let dx = b.x - a.x, dy = b.y - a.y;
      const r = a.r + b.r;
      if (Math.abs(dx) >= r || Math.abs(dy) >= r) return;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) return;
      const d = Math.sqrt(d2);
      if (d < 1e-6) {dx = 1; dy = 0;} else {dx /= d; dy /= d;}
      const push = (r - d + .08) * .5;
      a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
      const dot = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy;
      if (dot >= 0) return;
      const impulse = -dot * .78;
      a.vx -= impulse * dx; a.vy -= impulse * dy; b.vx += impulse * dx; b.vy += impulse * dy;
      this.emitCollision(a, "hit", (a.x + b.x)/2, (a.y + b.y)/2, -dot, t, null);
    }
    emitCollision(b, type, x, y, speed, t, obstacle) {
      if (speed < 100 || t - b.lastSound < .11) return;
      b.lastSound = t;
      this.events.push({type,x,y,ball:b,obstacle,strength:clamp(speed/420, .18, 1)});
    }
  }
  global.MarblePhysics = MarblePhysics;
  if (typeof module !== "undefined" && module.exports) module.exports = MarblePhysics;
})(typeof globalThis !== "undefined" ? globalThis : window);
