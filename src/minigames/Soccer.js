import { Base } from './Base.js';
import { clamp, drawStickman, drawTag } from '../core/draw.js';

const R_PLAYER = 22;
const R_BALL = 12;

export class Soccer extends Base {
  constructor(ctx) {
    super(ctx);
    this.actionLabel = 'TEP';
    this.teamMode = ctx.teamMode;
    this.teams = ctx.teams;
    this.br = [];
    this.score = [0, 0, 0, 0];
    this.teamScore = [0, 0];
    this.ball = { x: 0, y: 0, vx: 0, vy: 0, r: R_BALL, spin: 0, flash: 0 };
    this.pause = 0;
    this.lastTouch = -1;
    this.goalFlash = 0;
    this.timeLimit = 90;
    this.initialized = false;
    this.field = { x0: 0, y0: 0, x1: 0, y1: 0 };
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      this.br.push({
        pi: p.pi,
        isBot: p.isBot,
        color: p.color,
        team: p.team,
        attack: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        r: R_PLAYER,
        walk: 0,
        cd: 0,
        facing: 0,
      });
    }
  }

  layout(w, h) {
    this.w = w;
    this.h = h;
    const pad = Math.max(20, Math.min(w, h) * 0.08);
    this.field.x0 = pad;
    this.field.y0 = pad;
    this.field.x1 = w - pad;
    this.field.y1 = h - pad;
    this.gh = clamp(h * 0.3, 110, 230);

    for (let i = 0; i < this.br.length; i++) {
      const b = this.br[i];
      if (this.teamMode) b.attack = b.team === 0 ? 1 : -1;
      else b.attack = b.pi === 0 || b.pi === 2 ? 1 : -1;
    }
  }

  resetPositions() {
    const w = this.w;
    const h = this.h;
    const cy = h * 0.5;
    this.ball.x = w * 0.5;
    this.ball.y = cy;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.spin = 0;

    const n = this.br.length;
    for (let i = 0; i < n; i++) {
      const b = this.br[i];
      const side = b.attack > 0 ? 0.32 : 0.68;
      const spread = n > 1 ? (i - (n - 1) / 2) / Math.max(1, n - 1) : 0;
      b.x = w * side;
      b.y = cy + spread * h * 0.42;
      b.vx = 0;
      b.vy = 0;
      b.cd = 0;
    }
  }

  start(w, h) {
    this.layout(w, h);
    this.resetPositions();
    this.initialized = true;
  }

  botThink(dt) {
    const ball = this.ball;
    for (let i = 0; i < this.br.length; i++) {
      const b = this.br[i];
      if (!b.isBot) continue;
      const goalX = b.attack > 0 ? this.field.x1 : this.field.x0;
      const goalY = this.h * 0.5;
      let gx = goalX - ball.x;
      let gy = goalY - ball.y;
      const gl = Math.hypot(gx, gy) || 1;
      gx /= gl;
      gy /= gl;

      // to'pning orqasidan yurish nuqtasi
      const tx = ball.x - gx * (R_BALL + R_PLAYER + 6);
      const ty = ball.y - gy * (R_BALL + R_PLAYER + 6);
      let dx = tx - b.x;
      let dy = ty - b.y;
      const d = Math.hypot(dx, dy) || 1;

      const inp = this.io[b.pi];
      if (d > 10) {
        inp.mx = dx / d;
        inp.my = dy / d;
      }

      const bd = Math.hypot(ball.x - b.x, ball.y - b.y);
      const aligned = (b.x - ball.x) * gx + (b.y - ball.y) * gy < 0;
      this.setBotAct(b.pi, bd < R_PLAYER + R_BALL + 46 && aligned);
    }
  }

  update(dt, vw, vh) {
    this.syncInputs();
    if (!this.initialized || (vw && (vw !== this.w || vh !== this.h))) {
      this.start(vw || 1200, vh || 700);
    }
    const w = this.w;
    const h = this.h;
    this.time += dt;
    this.tickBanner(dt);
    if (this.ball.flash > 0) this.ball.flash -= dt;
    if (this.goalFlash > 0) this.goalFlash -= dt;

    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) {
        this.resetPositions();
        this.pause = 0;
      }
      this.updateBall(dt);
      return;
    }

    this.botThink(dt);

    const f = this.field;
    const accel = 1750;
    const maxSp = 250;

    for (let i = 0; i < this.br.length; i++) {
      const b = this.br[i];
      const inp = this.io[b.pi];
      b.vx += inp.mx * accel * dt;
      b.vy += inp.my * accel * dt;
      const fr = 1 - Math.min(0.92, 7.5 * dt);
      b.vx *= fr;
      b.vy *= fr;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > maxSp) {
        b.vx = (b.vx / sp) * maxSp;
        b.vy = (b.vy / sp) * maxSp;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.x = clamp(b.x, f.x0 + b.r, f.x1 - b.r);
      b.y = clamp(b.y, f.y0 + b.r, f.y1 - b.r);
      b.walk += sp * dt * 0.045;
      if (sp > 6) b.facing = Math.atan2(b.vy, b.vx);

      if (b.cd > 0) b.cd -= dt;

      // tepish
      const bd = Math.hypot(this.ball.x - b.x, this.ball.y - b.y);
      if (inp.actEdge && b.cd <= 0 && bd < b.r + this.ball.r + 34) {
        let dx = (this.ball.x - b.x) / (bd || 1);
        let dy = (this.ball.y - b.y) / (bd || 1);
        dx = dx * 0.7 + b.vx / (maxSp || 1) * 0.5;
        dy = dy * 0.7 + b.vy / (maxSp || 1) * 0.5;
        const l = Math.hypot(dx, dy) || 1;
        this.ball.vx += (dx / l) * 780;
        this.ball.vy += (dy / l) * 780;
        this.ball.flash = 0.2;
        b.cd = 0.32;
        this.lastTouch = b.pi;
        this.audio.kick();
      }
    }

    // o'yinchilar bir-birini suradi
    for (let i = 0; i < this.br.length; i++) {
      for (let j = i + 1; j < this.br.length; j++) {
        const a = this.br[i];
        const c = this.br[j];
        let dx = c.x - a.x;
        let dy = c.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.r + c.r;
        if (d > 0 && d < min) {
          const push = (min - d) * 0.5;
          dx /= d;
          dy /= d;
          a.x -= dx * push;
          a.y -= dy * push;
          c.x += dx * push;
          c.y += dy * push;
        }
      }
    }

    this.updateBall(dt);
    this.checkGoals();

    if (this.time >= this.timeLimit) {
      this.finish((pi) => {
        if (this.teamMode) return this.teamScore[this.teams[pi]] * 10 + this.score[pi];
        return this.score[pi];
      });
    }
  }

  updateBall(dt) {
    const ball = this.ball;
    const f = this.field;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const fr = Math.pow(0.32, dt);
    ball.vx *= fr;
    ball.vy *= fr;
    ball.spin += (ball.vx + ball.vy) * dt * 0.01;

    if (ball.y < f.y0 + ball.r) {
      ball.y = f.y0 + ball.r;
      ball.vy = Math.abs(ball.vy) * 0.86;
    }
    if (ball.y > f.y1 - ball.r) {
      ball.y = f.y1 - ball.r;
      ball.vy = -Math.abs(ball.vy) * 0.86;
    }

    const inMouth = Math.abs(ball.y - this.h * 0.5) < this.gh * 0.5;
    if (!inMouth) {
      if (ball.x < f.x0 + ball.r) {
        ball.x = f.x0 + ball.r;
        ball.vx = Math.abs(ball.vx) * 0.86;
      }
      if (ball.x > f.x1 - ball.r) {
        ball.x = f.x1 - ball.r;
        ball.vx = -Math.abs(ball.vx) * 0.86;
      }
    }

    // o'yinchiga tegish
    for (let i = 0; i < this.br.length; i++) {
      const b = this.br[i];
      const dx = ball.x - b.x;
      const dy = ball.y - b.y;
      const d = Math.hypot(dx, dy);
      const min = b.r + ball.r;
      if (d > 0 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = b.x + nx * min;
        ball.y = b.y + ny * min;
        const rel = ball.vx * nx + ball.vy * ny;
        if (rel < 0) {
          ball.vx -= 1.6 * rel * nx;
          ball.vy -= 1.6 * rel * ny;
        }
        ball.vx += b.vx * 0.55;
        ball.vy += b.vy * 0.55;
        this.lastTouch = b.pi;
      }
    }

    const sp = Math.hypot(ball.vx, ball.vy);
    if (sp > 1100) {
      ball.vx = (ball.vx / sp) * 1100;
      ball.vy = (ball.vy / sp) * 1100;
    }
  }

  checkGoals() {
    if (this.pause > 0) return;
    const ball = this.ball;
    const f = this.field;
    const inMouth = Math.abs(ball.y - this.h * 0.5) < this.gh * 0.5;
    if (!inMouth) return;

    let scored = false;
    let side = 0;
    if (ball.x < f.x0 - ball.r) {
      scored = true;
      side = -1;
    } else if (ball.x > f.x1 + ball.r) {
      scored = true;
      side = 1;
    }
    if (!scored) return;

    if (this.teamMode) {
      const team = side > 0 ? 0 : 1;
      this.teamScore[team] += 1;
      for (let i = 0; i < this.br.length; i++) {
        const b = this.br[i];
        if (b.team === team && b.pi === this.lastTouch) this.score[b.pi] += 1;
      }
      this.setBanner('GOOOL! ' + (team === 0 ? 'QIZIL+KO\u2019K' : 'YASHIL+SARIQ'), 1.6);
    } else {
      if (this.lastTouch >= 0) this.score[this.lastTouch] += 1;
      this.setBanner('GOOOL!', 1.6);
    }
    this.audio.goal();
    this.goalFlash = 1.4;
    this.pause = 1.6;
  }

  render(ctx, w, h) {
    if (!this.initialized) this.start(w, h);
    if (w !== this.w || h !== this.h) {
      this.layout(w, h);
    }
    const f = this.field;

    // maysa
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#166b3a');
    g.addColorStop(1, '#0d4d29');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#ffffff';
    const bands = 8;
    const bw = w / bands;
    for (let i = 0; i < bands; i += 2) ctx.fillRect(i * bw, 0, bw, h);
    ctx.globalAlpha = 1;

    // chiziqlar
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0);
    ctx.beginPath();
    ctx.moveTo(w / 2, f.y0);
    ctx.lineTo(w / 2, f.y1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.14, 0, Math.PI * 2);
    ctx.stroke();

    // darvozalar
    const cy = h * 0.5;
    const gh = this.gh;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(f.x0 - 26, cy - gh / 2, 26, gh);
    ctx.fillRect(f.x1, cy - gh / 2, 26, gh);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(f.x0, cy - gh / 2);
    ctx.lineTo(f.x0, cy + gh / 2);
    ctx.moveTo(f.x1, cy - gh / 2);
    ctx.lineTo(f.x1, cy + gh / 2);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.35;
    for (let i = 1; i < 6; i++) {
      const yy = cy - gh / 2 + (gh / 6) * i;
      ctx.beginPath();
      ctx.moveTo(f.x0 - 26, yy);
      ctx.lineTo(f.x0, yy);
      ctx.moveTo(f.x1, yy);
      ctx.lineTo(f.x1 + 26, yy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // to'p
    const ball = this.ball;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 4, ball.r, ball.r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ball.flash > 0 ? '#fff7b0' : '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1b2330';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r * 0.45, ball.spin, ball.spin + 2.4);
    ctx.stroke();

    // o'yinchilar
    for (let i = 0; i < this.br.length; i++) {
      const b = this.br[i];
      drawStickman(ctx, b.x, b.y, b.r, b.facing, b.walk, b.color, { lean: 0.35 });
      if (this.teamMode) {
        ctx.fillStyle = b.color;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const label =
        'P' + (b.pi + 1) + ' ' + this.scoreText(b.pi);
      drawTag(ctx, b.x, b.y - b.r * 1.6, label, b.color, 11);
    }

    if (this.bannerT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.bannerT * 2);
      ctx.font = '900 54px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.shadowColor = '#7c5cff';
      ctx.shadowBlur = 30;
      ctx.fillText(this.banner, w / 2, h * 0.32);
      ctx.restore();
    }
  }

  scoreText(pi) {
    if (this.teamMode) return this.teamScore[this.teams[pi]] + '';
    return this.score[pi] + '';
  }

  hudValue(pi) {
    return this.scoreText(pi) + ' gol';
  }
}
