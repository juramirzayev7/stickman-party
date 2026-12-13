import { Base } from './Base.js';
import { clamp, drawShield } from '../core/draw.js';

const MAX_BULLETS = 60;

export class Tanks extends Base {
  constructor(ctx) {
    super(ctx);
    this.actionLabel = 'OT';
    this.walls = [];
    this.tanks = [];
    this.bullets = [];
    this.shields = [];
    this.lives = [0, 0, 0, 0];
    this.kills = [0, 0, 0, 0];
    this.deaths = [0, 0, 0, 0];
    this.timeLimit = 80;
    this.built = false;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      this.tanks.push({
        pi: p.pi,
        isBot: p.isBot,
        color: p.color,
        x: 0,
        y: 0,
        angle: 0,
        cd: 0,
        respawn: 0,
        shield: 0,
        alive: true,
        track: 0,
      });
      this.lives[p.pi] = 5;
    }
    for (let i = 0; i < MAX_BULLETS; i++) {
      this.bullets.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, bounces: 0, owner: -1, life: 0, r: 4 });
    }
    this.wallList = [];
  }

  build(w, h) {
    this.w = w;
    this.h = h;
    const cols = 9;
    const rows = 6;
    const cell = Math.min((w - 48) / cols, (h - 48) / rows);
    this.cell = cell;
    this.gx = (w - cols * cell) * 0.5;
    this.gy = (h - rows * cell) * 0.5;

    this.walls.length = 0;
    const T = Math.max(8, cell * 0.22);
    // chegaralar
    this.walls.push({ x: 0, y: 0, w: w, h: T });
    this.walls.push({ x: 0, y: h - T, w: w, h: T });
    this.walls.push({ x: 0, y: 0, w: T, h: h });
    this.walls.push({ x: w - T, y: 0, w: T, h: h });

    // labirint
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        const cx = this.gx + c * cell + cell * 0.5;
        const cy = this.gy + r * cell + cell * 0.5;
        const spawn = this.isSpawnArea(cx, cy);
        if (spawn) continue;
        const rnd = (Math.sin(c * 12.9898 + r * 78.233) * 43758.5453) % 1;
        const v = Math.abs(rnd);
        if (v > 0.42) {
          const s = cell * 0.62;
          this.walls.push({ x: cx - s * 0.5, y: cy - s * 0.5, w: s, h: s });
        }
      }
    }

    this.spawns = [
      { x: this.gx + cell * 1.0, y: this.gy + cell * 0.7 },
      { x: this.gx + cell * (cols - 1.0), y: this.gy + cell * 0.7 },
      { x: this.gx + cell * (cols - 1.0), y: this.gy + cell * (rows - 0.7) },
      { x: this.gx + cell * 1.0, y: this.gy + cell * (rows - 0.7) },
    ];

    for (let i = 0; i < this.tanks.length; i++) {
      const t = this.tanks[i];
      const s = this.spawns[t.pi % 4];
      t.x = s.x;
      t.y = s.y;
      t.angle = Math.atan2(h * 0.5 - s.y, w * 0.5 - s.x);
      t.cd = 0;
      t.respawn = 0;
      t.lives = 5;
      t.alive = true;
      t.shield = 2.5;
    }
    this.lives = [5, 5, 5, 5];
    this.spawnShields(true);
    this.built = true;
  }

  isSpawnArea(x, y) {
    return (
      (x < this.gx + this.cell * 2.2 && y < this.gy + this.cell * 1.6) ||
      (x > this.gx + this.cell * 6.8 && y < this.gy + this.cell * 1.6) ||
      (x > this.gx + this.cell * 6.8 && y > this.gy + this.cell * 4.4) ||
      (x < this.gx + this.cell * 2.2 && y > this.gy + this.cell * 4.4)
    );
  }

  spawnShields(reset) {
    if (reset) this.shields.length = 0;
    const need = 3 - this.shields.length;
    for (let i = 0; i < need; i++) {
      for (let tries = 0; tries < 60; tries++) {
        const c = 2 + Math.floor(Math.random() * 5);
        const r = 1 + Math.floor(Math.random() * 4);
        const x = this.gx + c * this.cell + this.cell * 0.5;
        const y = this.gy + r * this.cell + this.cell * 0.5;
        if (this.hitsWall(x, y, 14)) continue;
        this.shields.push({ x, y, r: 14, cd: 0 });
        break;
      }
    }
  }

  hitsWall(x, y, r) {
    for (let i = 0; i < this.walls.length; i++) {
      const wl = this.walls[i];
      const cx = clamp(x, wl.x, wl.x + wl.w);
      const cy = clamp(y, wl.y, wl.y + wl.h);
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  lineClear(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const steps = Math.min(40, Math.max(2, Math.floor(len / 22)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      for (let j = 0; j < this.walls.length; j++) {
        const wl = this.walls[j];
        if (px > wl.x && px < wl.x + wl.w && py > wl.y && py < wl.y + wl.h) return false;
      }
    }
    return true;
  }

  fire(t) {
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      if (b.alive) continue;
      b.alive = true;
      b.owner = t.pi;
      b.x = t.x + Math.cos(t.angle) * 26;
      b.y = t.y + Math.sin(t.angle) * 26;
      b.vx = Math.cos(t.angle) * 400;
      b.vy = Math.sin(t.angle) * 400;
      b.bounces = 3;
      b.life = 4.5;
      this.audio.shoot();
      return;
    }
  }

  botThink(dt) {
    for (let i = 0; i < this.tanks.length; i++) {
      const t = this.tanks[i];
      if (!t.isBot || !t.alive) continue;
      const inp = this.io[t.pi];

      // eng yaqin raqib
      let best = null;
      let bestD = Infinity;
      for (let j = 0; j < this.tanks.length; j++) {
        const o = this.tanks[j];
        if (o === t || !o.alive) continue;
        const d = Math.hypot(o.x - t.x, o.y - t.y);
        if (d < bestD) {
          bestD = d;
          best = o;
        }
      }
      if (!best) continue;

      const clear = this.lineClear(t.x, t.y, best.x, best.y);
      let want = Math.atan2(best.y - t.y, best.x - t.x);

      // qalqon bonusiga intilish
      let shielded = false;
      for (let s = 0; s < this.shields.length; s++) {
        const sh = this.shields[s];
        const d = Math.hypot(sh.x - t.x, sh.y - t.y);
        if (d < 220 && bestD > 160) {
          want = Math.atan2(sh.y - t.y, sh.x - t.x);
          shielded = true;
          break;
        }
      }

      let mx = Math.cos(want);
      let my = Math.sin(want);
      // devordan qochish
      if (this.hitsWall(t.x + mx * 34, t.y + my * 34, 20)) {
        let found = false;
        for (let a = 1; a <= 6 && !found; a++) {
          const ang = want + (a % 2 === 0 ? 1 : -1) * a * 0.55;
          const tx2 = t.x + Math.cos(ang) * 34;
          const ty2 = t.y + Math.sin(ang) * 34;
          if (!this.hitsWall(tx2, ty2, 20)) {
            mx = Math.cos(ang);
            my = Math.sin(ang);
            found = true;
          }
        }
        if (!found) {
          mx = -mx;
          my = -my;
        }
      }

      inp.mx = mx;
      inp.my = my;

      // nishonga olish
      let aim = Math.atan2(best.y - t.y, best.x - t.x);
      const wobble = Math.sin(this.time * 2.2 + t.pi) * 0.16;
      aim += wobble;
      t.angle = aim;
      const canShoot = clear && !shielded && bestD < 520 && t.cd <= 0;
      this.setBotAct(t.pi, canShoot);
      if (canShoot) t.cd = 0.85 + Math.random() * 0.5;
    }
  }

  update(dt, vw, vh) {
    this.syncInputs();
    if (!this.built || (vw && (vw !== this.w || vh !== this.h))) this.build(vw || 1280, vh || 720);
    this.time += dt;
    if (this.time > this.timeLimit) {
      this.finish((pi) => this.kills[pi] * 100 - this.deaths[pi]);
      return;
    }
    this.botThink(dt);

    for (let i = 0; i < this.tanks.length; i++) {
      const t = this.tanks[i];
      if (t.shield > 0) t.shield -= dt;
      if (!t.alive) {
        t.respawn -= dt;
        if (t.respawn <= 0) {
          t.alive = true;
          t.lives = this.lives[t.pi];
          const s = this.spawns[t.pi % 4];
          t.x = s.x;
          t.y = s.y;
          t.shield = 2;
          t.angle = Math.atan2(this.h * 0.5 - s.y, this.w * 0.5 - s.x);
        }
        continue;
      }
      if (t.cd > 0) t.cd -= dt;

      const inp = this.io[t.pi];
      const sp = 128;
      let dx = inp.mx;
      let dy = inp.my;
      const l = Math.hypot(dx, dy);
      if (l > 0.2) {
        dx /= l;
        dy /= l;
        t.track += dt * 8;
        if (!t.isBot) t.angle = Math.atan2(dy, dx);
        let nx = t.x + dx * sp * dt;
        let ny = t.y + dy * sp * dt;
        if (!this.hitsWall(nx, t.y, 18)) t.x = nx;
        if (!this.hitsWall(t.x, ny, 18)) t.y = ny;
      }

      if (inp.actEdge && t.cd <= 0) {
        this.fire(t);
        t.cd = 0.55;
      }

      // qalqon olish
      for (let s = 0; s < this.shields.length; s++) {
        const sh = this.shields[s];
        if (Math.hypot(sh.x - t.x, sh.y - t.y) < sh.r + 20) {
          t.shield = 5;
          this.shields.splice(s, 1);
          this.audio.pop();
          break;
        }
      }
    }

    this.updateBullets(dt);
    this.spawnShields(false);
  }

  updateBullets(dt) {
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      if (!b.alive) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.alive = false;
        continue;
      }
      const steps = 2;
      for (let s = 0; s < steps; s++) {
        b.x += b.vx * (dt / steps);
        b.y += b.vy * (dt / steps);

        // devorlar
        for (let j = 0; j < this.walls.length; j++) {
          const wl = this.walls[j];
          if (b.x < wl.x - b.r || b.x > wl.x + wl.w + b.r) continue;
          if (b.y < wl.y - b.r || b.y > wl.y + wl.h + b.r) continue;
          const ox = Math.min(b.x - (wl.x - b.r), wl.x + wl.w + b.r - b.x);
          const oy = Math.min(b.y - (wl.y - b.r), wl.y + wl.h + b.r - b.y);
          if (ox < oy) {
            b.vx = -b.vx;
            b.x += b.x < wl.x + wl.w * 0.5 ? -ox : ox;
          } else {
            b.vy = -b.vy;
            b.y += b.y < wl.y + wl.h * 0.5 ? -oy : oy;
          }
          b.bounces--;
          if (b.bounces < 0) b.alive = false;
          if (!b.alive) break;
          this.audio.tick();
        }
        if (!b.alive) break;

        // tanklar
        for (let j = 0; j < this.tanks.length; j++) {
          const t = this.tanks[j];
          if (!t.alive || t.pi === b.owner || t.shield > 0) continue;
          const d = Math.hypot(t.x - b.x, t.y - b.y);
          if (d < 20) {
            t.alive = false;
            t.respawn = 1.6;
            this.lives[t.pi] = Math.max(0, this.lives[t.pi] - 1);
            this.deaths[t.pi] += 1;
            if (b.owner >= 0) this.kills[b.owner] += 1;
            t.shield = 0;
            b.alive = false;
            this.audio.hit();
            break;
          }
        }
      }
    }
  }

  hudValue(pi) {
    return this.kills[pi] + ' o\u2019ldirish \u00b7 ' + this.lives[pi] + ' jon';
  }

  render(ctx, w, h) {
    if (!this.built || w !== this.w || h !== this.h) this.build(w, h);

    ctx.fillStyle = '#10141f';
    ctx.fillRect(0, 0, w, h);

    // pol panellari
    ctx.strokeStyle = 'rgba(120,150,220,0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // devorlar
    for (let i = 0; i < this.walls.length; i++) {
      const wl = this.walls[i];
      const g = ctx.createLinearGradient(wl.x, wl.y, wl.x, wl.y + wl.h);
      g.addColorStop(0, '#3b4b6b');
      g.addColorStop(0.15, '#2a3650');
      g.addColorStop(1, '#1a2233');
      ctx.fillStyle = g;
      ctx.fillRect(wl.x, wl.y, wl.w, wl.h);
      ctx.strokeStyle = 'rgba(140,180,255,0.25)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wl.x + 1, wl.y + 1, wl.w - 2, wl.h - 2);
    }

    // qalqonlar
    for (let i = 0; i < this.shields.length; i++) {
      const s = this.shields[i];
      drawShield(ctx, s.x, s.y, s.r, '#4de0ff', 0.9);
      ctx.fillStyle = '#4de0ff';
      ctx.font = '900 12px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+', s.x, s.y + 4);
      ctx.textAlign = 'left';
    }

    // tanklar
    for (let i = 0; i < this.tanks.length; i++) {
      const t = this.tanks[i];
      if (!t.alive) continue;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(2, 4, 24, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      // tırtıl
      ctx.fillStyle = '#20283a';
      ctx.fillRect(-20, -18, 40, 8);
      ctx.fillRect(-20, 10, 40, 8);
      // korpus
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.roundRect
        ? ctx.roundRect(-18, -12, 36, 24, 5)
        : ctx.rect(-18, -12, 36, 24);
      ctx.fill();
      // minora
      ctx.fillStyle = '#0d1220';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      // stvol
      ctx.fillStyle = '#c9d6f0';
      ctx.fillRect(6, -3, 22, 6);
      ctx.restore();

      if (t.shield > 0) drawShield(ctx, t.x, t.y, 26, '#4de0ff', 0.5 + Math.sin(this.time * 8) * 0.2);

      ctx.fillStyle = t.color;
      ctx.font = '900 11px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('P' + (t.pi + 1), t.x, t.y - 26);
      ctx.textAlign = 'left';
    }

    // snaryadlar
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      if (!b.alive) continue;
      ctx.fillStyle = 'rgba(255,220,120,0.25)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
