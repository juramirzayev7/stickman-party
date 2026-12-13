import { Base } from './Base.js';
import { clamp, drawStickman } from '../core/draw.js';

const HEX = ['#ff4d4d', '#4d8dff', '#35d07f', '#ffd23f'];

export class Paint extends Base {
  constructor(ctx) {
    super(ctx);
    this.actionLabel = 'BO\u2019YOQ';
    this.painters = [];
    this.timeLimit = 60;
    this.counts = [0, 0, 0, 0];
    this.board = document.createElement('canvas');
    this.bctx = this.board.getContext('2d');
    this.owners = null;
    this.built = false;
    this.brush = 18;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      this.painters.push({
        pi: p.pi,
        isBot: p.isBot,
        color: p.color,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        walk: 0,
        facing: 0,
        cd: 0,
        bombT: 0,
        targetX: 0,
        targetY: 0,
        retarget: 0,
      });
    }
  }

  build(w, h) {
    this.w = w;
    this.h = h;
    this.cell = Math.max(6, Math.round(Math.min(w, h) / 64));
    this.cols = Math.ceil(w / this.cell);
    this.rows = Math.ceil(h / this.cell);
    this.board.width = this.cols;
    this.board.height = this.rows;
    this.bctx.clearRect(0, 0, this.cols, this.rows);
    this.owners = new Int8Array(this.cols * this.rows).fill(-1);
    this.counts = [0, 0, 0, 0];
    this.brush = Math.max(10, Math.round(this.cell * 2.6));

    const n = this.painters.length;
    for (let i = 0; i < n; i++) {
      const p = this.painters[i];
      const a = (i / n) * Math.PI * 2;
      p.x = w * 0.5 + Math.cos(a) * Math.min(w, h) * 0.28;
      p.y = h * 0.5 + Math.sin(a) * Math.min(w, h) * 0.28;
      p.vx = 0;
      p.vy = 0;
      p.cd = 0;
      p.targetX = p.x;
      p.targetY = p.y;
      p.retarget = 0;
    }
    this.built = true;
  }

  paintAt(x, y, pi, radius) {
    const cell = this.cell;
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    const rc = Math.ceil(radius / cell);
    const r2 = radius * radius;
    const color = HEX[pi];
    this.bctx.fillStyle = color;
    let changed = false;
    for (let j = -rc; j <= rc; j++) {
      const gy = cy + j;
      if (gy < 0 || gy >= this.rows) continue;
      for (let i = -rc; i <= rc; i++) {
        const gx = cx + i;
        if (gx < 0 || gx >= this.cols) continue;
        const dx = (gx + 0.5) * cell - x;
        const dy = (gy + 0.5) * cell - y;
        if (dx * dx + dy * dy > r2) continue;
        const idx = gy * this.cols + gx;
        const prev = this.owners[idx];
        if (prev === pi) continue;
        if (prev >= 0) this.counts[prev]--;
        this.owners[idx] = pi;
        this.counts[pi]++;
        this.bctx.fillRect(gx, gy, 1, 1);
        changed = true;
      }
    }
    return changed;
  }

  botThink(dt) {
    for (let i = 0; i < this.painters.length; i++) {
      const p = this.painters[i];
      if (!p.isBot) continue;
      const inp = this.io[p.pi];
      p.retarget -= dt;

      let needTarget = p.retarget <= 0;
      // yetib borgan bo'lsa yoki o'z rangi bosib ketgan bo'lsa
      const cellIdx =
        Math.floor(p.y / this.cell) * this.cols + Math.floor(p.x / this.cell);
      if (this.owners && this.owners[cellIdx] === p.pi && Math.random() < 0.02) needTarget = true;

      if (needTarget) {
        p.retarget = 1.6 + Math.random() * 1.6;
        // bo'yalmagan joyga intilish
        let bx = 0;
        let by = 0;
        let bestScore = -1;
        for (let k = 0; k < 14; k++) {
          const gx = 1 + Math.floor(Math.random() * (this.cols - 2));
          const gy = 1 + Math.floor(Math.random() * (this.rows - 2));
          const idx = gy * this.cols + gx;
          const own = this.owners[idx];
          const sc = own === -1 ? 3 : own === p.pi ? 0 : 1.4;
          if (sc > bestScore) {
            bestScore = sc;
            bx = (gx + 0.5) * this.cell;
            by = (gy + 0.5) * this.cell;
          }
        }
        p.targetX = bx;
        p.targetY = by;
      }

      let dx = p.targetX - p.x;
      let dy = p.targetY - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 26) {
        p.retarget = 0;
        dx = Math.cos(this.time + p.pi);
        dy = Math.sin(this.time + p.pi);
        inp.mx = dx;
        inp.my = dy;
      } else {
        inp.mx = dx / d;
        inp.my = dy / d;
      }

      // yaqin atrofda raqib rangi ko'p bo'lsa, bomba
      this.setBotAct(p.pi, p.cd <= 0 && Math.random() < 0.01);
    }
  }

  update(dt, vw, vh) {
    this.syncInputs();
    if (!this.built || (vw && (vw !== this.w || vh !== this.h))) this.build(vw || 1280, vh || 720);
    this.time += dt;
    this.tickBanner(dt);

    if (this.time >= this.timeLimit) {
      this.finish((pi) => this.counts[pi]);
      return;
    }

    this.botThink(dt);

    for (let i = 0; i < this.painters.length; i++) {
      const p = this.painters[i];
      const inp = this.io[p.pi];
      if (p.cd > 0) p.cd -= dt;
      if (p.bombT > 0) p.bombT -= dt;

      const maxSp = 230;
      p.vx += inp.mx * 1900 * dt;
      p.vy += inp.my * 1900 * dt;
      const fr = 1 - Math.min(0.92, 8 * dt);
      p.vx *= fr;
      p.vy *= fr;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > maxSp) {
        p.vx = (p.vx / sp) * maxSp;
        p.vy = (p.vy / sp) * maxSp;
      }
      p.x = clamp(p.x + p.vx * dt, 6, this.w - 6);
      p.y = clamp(p.y + p.vy * dt, 6, this.h - 6);
      p.walk += sp * dt * 0.05;
      if (sp > 8) p.facing = Math.atan2(p.vy, p.vx);

      this.paintAt(p.x, p.y, p.pi, this.brush);

      if (inp.actEdge && p.cd <= 0) {
        p.cd = 5;
        p.bombT = 0.5;
        this.paintAt(p.x, p.y, p.pi, this.brush * 3.4);
        this.audio.pop();
      }
    }
  }

  hudValue(pi) {
    const total = this.cols * this.rows || 1;
    return Math.round((this.counts[pi] / total) * 100) + '%';
  }

  render(ctx, w, h) {
    if (!this.built || w !== this.w || h !== this.h) this.build(w, h);

    ctx.fillStyle = '#0d1220';
    ctx.fillRect(0, 0, w, h);

    // bo'yalgan maydon
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.board, 0, 0, w, h);
    ctx.imageSmoothingEnabled = true;

    // to'r
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    const step = this.cell * 8;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // o'yinchilar
    for (let i = 0; i < this.painters.length; i++) {
      const p = this.painters[i];
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#050912';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      drawStickman(ctx, p.x, p.y, 19, p.facing, p.walk, p.color, { lean: 0.3 });
      if (p.bombT > 0) {
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = p.bombT * 1.5;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, this.brush * 3.4 * (1 - p.bombT / 0.5) + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = p.color;
      ctx.font = '900 11px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('P' + (p.pi + 1), p.x, p.y - 34);
      ctx.textAlign = 'left';
    }
  }
}
