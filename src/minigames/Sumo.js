import { Base } from './Base.js';
import { clamp, drawStickman } from '../core/draw.js';

export class Sumo extends Base {
  constructor(ctx) {
    super(ctx);
    this.actionLabel = 'ITAR';
    this.fighters = [];
    this.timeLimit = 70;
    this.cx = 0;
    this.cy = 0;
    this.radius = 0;
    this.targetR = 0;
    this.fallOrder = 0;
    this.score = [0, 0, 0, 0];
    this.ripples = [];
    this.built = false;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      this.fighters.push({
        pi: p.pi,
        isBot: p.isBot,
        color: p.color,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        r: 22,
        alive: true,
        falling: 0,
        cd: 0,
        walk: 0,
        facing: 0,
        alpha: 1,
      });
    }
  }

  build(w, h) {
    this.w = w;
    this.h = h;
    this.cx = w * 0.5;
    this.cy = h * 0.5;
    this.maxR = Math.min(w, h) * 0.4;
    this.minR = Math.min(w, h) * 0.23;
    this.radius = this.maxR;
    const n = this.fighters.length;
    for (let i = 0; i < n; i++) {
      const f = this.fighters[i];
      const a = (i / n) * Math.PI * 2 + Math.PI * 0.25;
      f.x = this.cx + Math.cos(a) * this.radius * 0.55;
      f.y = this.cy + Math.sin(a) * this.radius * 0.55;
      f.vx = 0;
      f.vy = 0;
      f.alive = true;
      f.falling = 0;
      f.alpha = 1;
      f.cd = 0;
    }
    this.built = true;
  }

  botThink(dt) {
    const n = this.fighters.length;
    for (let i = 0; i < n; i++) {
      const f = this.fighters[i];
      if (!f.isBot || !f.alive) continue;
      const inp = this.io[f.pi];

      // markazga yaqin turing, raqibga suring
      let best = null;
      let bestD = Infinity;
      for (let j = 0; j < n; j++) {
        const o = this.fighters[j];
        if (o === f || !o.alive) continue;
        const d = Math.hypot(o.x - f.x, o.y - f.y);
        if (d < bestD) {
          bestD = d;
          best = o;
        }
      }

      const toCenterX = this.cx - f.x;
      const toCenterY = this.cy - f.y;
      const dc = Math.hypot(toCenterX, toCenterY) || 1;
      let mx = (toCenterX / dc) * 0.5;
      let my = (toCenterY / dc) * 0.5;

      if (best && dc < this.radius * 0.72) {
        const d = bestD || 1;
        mx += ((best.x - f.x) / d) * 1.1;
        my += ((best.y - f.y) / d) * 1.1;
      }
      const l = Math.hypot(mx, my) || 1;
      inp.mx = mx / l;
      inp.my = my / l;

      const push = bestD < 56 && dc > this.radius * 0.3;
      this.setBotAct(f.pi, push);
    }
  }

  update(dt, vw, vh) {
    this.syncInputs();
    if (!this.built || (vw && (vw !== this.w || vh !== this.h))) this.build(vw || 1280, vh || 720);
    this.time += dt;

    // platforma torayadi
    const t = clamp(this.time / 45, 0, 1);
    this.targetR = this.maxR + (this.minR - this.maxR) * t;
    this.radius += (this.targetR - this.radius) * Math.min(1, dt * 1.5);

    this.botThink(dt);

    const n = this.fighters.length;
    for (let i = 0; i < n; i++) {
      const f = this.fighters[i];
      if (!f.alive) {
        if (f.falling > 0) {
          f.falling -= dt;
          f.alpha = Math.max(0, f.falling / 0.7);
        }
        continue;
      }
      const inp = this.io[f.pi];
      if (f.cd > 0) f.cd -= dt;

      let mx = inp.mx;
      let my = inp.my;
      const l = Math.hypot(mx, my);
      if (l > 0.9) {
        mx = mx / l;
        my = my / l;
      }
      f.vx += mx * 900 * dt;
      f.vy += my * 900 * dt;

      // dash
      if (inp.actEdge && f.cd <= 0) {
        const dx = mx || Math.cos(f.facing);
        const dy = my || Math.sin(f.facing);
        const dl = Math.hypot(dx, dy) || 1;
        f.vx += (dx / dl) * 330;
        f.vy += (dy / dl) * 330;
        f.cd = 1.3;
        this.audio.boost();
      }

      const fr = 1 - Math.min(0.9, 3.4 * dt);
      f.vx *= fr;
      f.vy *= fr;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      const sp = Math.hypot(f.vx, f.vy);
      f.walk += sp * dt * 0.05;
      if (sp > 10) f.facing = Math.atan2(f.vy, f.vx);

      const dc = Math.hypot(f.x - this.cx, f.y - this.cy);
      if (dc > this.radius - f.r * 0.15) {
        f.alive = false;
        f.falling = 0.8;
        this.fallOrder++;
        this.score[f.pi] = n - this.fallOrder + 1;
        this.audio.splash();
        this.ripples.push({ x: f.x, y: f.y, r: 4, a: 1 });
      }
    }

    // turtishish
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = this.fighters[i];
        const b = this.fighters[j];
        if (!a.alive || !b.alive) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const min = a.r + b.r;
        if (d > 0 && d < min) {
          dx /= d;
          dy /= d;
          const push = (min - d) * 0.5;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;

          const relA = a.vx * dx + a.vy * dy;
          const relB = b.vx * dx + b.vy * dy;
          const imp = relA - relB;
          if (imp > 0) {
            a.vx -= dx * imp * 0.65;
            a.vy -= dy * imp * 0.65;
            b.vx += dx * imp * 0.85;
            b.vy += dy * imp * 0.85;
          }
          // qarsillash ovozi (juda tez-tez emas)
          if (Math.abs(imp) > 180 && this.time - (this._hitT || 0) > 0.25) {
            this._hitT = this.time;
            this.audio.hit();
          }
        }
      }
    }

    // ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.r += dt * 90;
      r.a -= dt * 1.1;
      if (r.a <= 0) this.ripples.splice(i, 1);
    }

    let alive = 0;
    for (let i = 0; i < n; i++) if (this.fighters[i].alive) alive++;
    if (alive <= 1 || this.time > this.timeLimit) {
      for (let i = 0; i < n; i++) {
        const f = this.fighters[i];
        if (f.alive && this.score[f.pi] === 0) this.score[f.pi] = alive > 1 ? 2 : n;
      }
      this.finish((pi) => this.score[pi]);
    }
  }

  hudValue(pi) {
    const f = this.fighters.find((x) => x.pi === pi);
    if (!f) return '';
    return f.alive ? 'arena ichida' : 'chiqdi';
  }

  render(ctx, w, h) {
    if (!this.built || w !== this.w || h !== this.h) this.build(w, h);

    // suv
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0b2a44');
    g.addColorStop(1, '#061826');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // suv to'lqinlari
    ctx.strokeStyle = 'rgba(120,200,255,0.08)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = (h / 6) * i + Math.sin(this.time * 0.8 + i) * 8;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 40) {
        ctx.lineTo(x, y + Math.sin(x * 0.02 + this.time * 1.4 + i) * 6);
      }
      ctx.stroke();
    }

    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      ctx.strokeStyle = `rgba(160,220,255,${r.a * 0.6})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // platforma
    const pr = this.radius;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    const pg = ctx.createRadialGradient(this.cx, this.cy - pr * 0.3, pr * 0.2, this.cx, this.cy, pr);
    pg.addColorStop(0, '#e9c98a');
    pg.addColorStop(0.7, '#c99a5c');
    pg.addColorStop(1, '#8e6536');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, pr - 2, 0, Math.PI * 2);
    ctx.stroke();

    // markaz
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, pr * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    // kurashchilar
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!f.alive && f.falling <= 0) continue;
      ctx.save();
      ctx.globalAlpha = f.alpha;
      drawStickman(ctx, f.x, f.y, f.r, f.facing, f.walk, f.color, { lean: 0.2 });
      ctx.restore();

      if (f.cd > 0 && f.alive) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r + 8, -Math.PI / 2, -Math.PI / 2 + (1 - f.cd / 1.3) * Math.PI * 2);
        ctx.stroke();
      }

      if (f.alive) {
        ctx.fillStyle = f.color;
        ctx.font = '900 11px "Trebuchet MS", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('P' + (f.pi + 1), f.x, f.y - f.r * 1.9);
        ctx.textAlign = 'left';
      }
    }
  }
}
