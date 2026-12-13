import { Base } from './Base.js';
import { clamp, drawStickman } from '../core/draw.js';

const LAPS = 3;

export class Racing extends Base {
  constructor(ctx) {
    super(ctx);
    this.actionLabel = 'TURBO';
    this.cars = [];
    this.wp = null;
    this.wpCount = 180;
    this.timeLimit = 110;
    this.buildDone = false;
    this.firstFinish = -1;
    this.finishOrder = 0;
    this.oils = [];
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      this.cars.push({
        pi: p.pi,
        isBot: p.isBot,
        color: p.color,
        x: 0,
        y: 0,
        angle: 0,
        speed: 0,
        lap: 0,
        nextCp: 0,
        cpCount: 8,
        wpIndex: 0,
        boost: 1,
        boostT: 0,
        boostCd: 0,
        spin: 0,
        oilT: 0,
        finishT: -1,
        place: 0,
        progress: 0,
      });
    }
  }

  buildTrack(w, h) {
    this.w = w;
    this.h = h;
    this.cx = w * 0.5;
    this.cy = h * 0.5;
    this.Rx = w * 0.31;
    this.Ry = h * 0.28;
    this.halfW = clamp(Math.min(w, h) * 0.125, 38, 72);
    const n = this.wpCount;
    if (!this.wp || this.wp.length !== n * 2) this.wp = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const wob = 1 + Math.sin(t * 3) * 0.06;
      this.wp[i * 2] = this.cx + Math.cos(t) * this.Rx * wob;
      this.wp[i * 2 + 1] = this.cy + Math.sin(t) * this.Ry * wob;
    }
    // moy dog'lari
    this.oils.length = 0;
    for (let i = 0; i < 5; i++) {
      const idx = Math.floor((i + 0.5) * (n / 5)) % n;
      const px = this.wp[idx * 2];
      const py = this.wp[idx * 2 + 1];
      const ang = Math.random() * Math.PI * 2;
      const off = (Math.random() - 0.5) * this.halfW * 1.2;
      this.oils.push({
        x: px + Math.cos(ang) * off,
        y: py + Math.sin(ang) * off,
        r: this.halfW * 0.55,
      });
    }
    this.buildDone = true;
    this.placeCars();
  }

  placeCars() {
    const n = this.wpCount;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const idx = (i * 3) % 12;
      const pxi = (n - 4 - idx) % n;
      const px = this.wp[pxi * 2];
      const py = this.wp[pxi * 2 + 1];
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      c.x = px + side * this.halfW * 0.35;
      c.y = py + side * this.halfW * 0.35 + row * 16;
      c.angle = Math.atan2(-py + this.cy, -px + this.cx) + Math.PI / 2;
      c.angle = Math.atan2(this.wp[0] - this.cy, this.wp[0] - this.cx);
      c.speed = 0;
      c.lap = 0;
      c.nextCp = 0;
      c.wpIndex = pxi;
      c.boost = 1;
      c.spin = 0;
      c.finishT = -1;
    }
  }

  nearestWp(c) {
    const n = this.wpCount;
    let best = c.wpIndex;
    let bestD = Infinity;
    for (let k = -14; k <= 14; k++) {
      const i = (c.wpIndex + k + n) % n;
      const dx = c.x - this.wp[i * 2];
      const dy = c.y - this.wp[i * 2 + 1];
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    c.wpIndex = best;
    c.offTrack = Math.sqrt(bestD);
    return best;
  }

  botDrive(c) {
    const n = this.wpCount;
    const ahead = (c.wpIndex + 10) % n;
    const tx = this.wp[ahead * 2];
    const ty = this.wp[ahead * 2 + 1];
    const want = Math.atan2(ty - c.y, tx - c.x);
    let diff = want - c.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const inp = this.io[c.pi];
    inp.mx = clamp(diff * 1.6, -1, 1);
    const slow = c.speed < 60 ? 1 : 0.85;
    inp.my = -clamp(1 - Math.abs(diff) * 0.4, 0.5, 1) * slow;
    const boostOk = Math.abs(diff) < 0.25 && c.lap > 0 && c.boost > 0;
    this.setBotAct(c.pi, boostOk && this.time - (c.lastBoost || 0) > 2.5);
    if (inp.actEdge) c.lastBoost = this.time;
  }

  update(dt, vw, vh) {
    this.syncInputs();
    if (!this.buildDone || (vw && (vw !== this.w || vh !== this.h))) {
      this.buildTrack(vw || 1280, vh || 720);
    }
    this.time += dt;
    this.tickBanner(dt);
    if (this.time > this.timeLimit) {
      this.settle();
      return;
    }

    const n = this.wpCount;
    const maxSp = 300;

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (c.finishT >= 0) continue;
      if (c.isBot) this.botDrive(c);
      const inp = this.io[c.pi];

      if (c.spin > 0) {
        c.spin -= dt;
        c.angle += dt * 4.2 * (c.spinDir || 1);
        c.speed *= 1 - Math.min(0.9, 3.2 * dt);
      } else {
        const throttle = -inp.my;
        if (throttle > 0) c.speed += 430 * throttle * dt;
        else if (throttle < 0) c.speed += 320 * throttle * dt;

        const steerAuth = clamp(Math.abs(c.speed) / 110, 0, 1);
        c.angle += inp.mx * 2.7 * dt * steerAuth * (c.speed < 0 ? -1 : 1);
      }

      // turbo
      if (c.boostCd > 0) c.boostCd -= dt;
      if (c.boostT > 0) c.boostT -= dt;
      if (inp.actEdge && c.boost > 0.15 && c.spin <= 0) {
        c.boostT = 1.3;
        c.boost = Math.max(0, c.boost - 0.5);
        c.boostCd = 0.6;
        if (!c.isBot) this.audio.boost();
      }
      c.boost = Math.min(1, c.boost + dt * 0.075);

      const topSp = maxSp * (c.boostT > 0 ? 1.45 : 1);
      if (c.speed > topSp) c.speed = topSp;
      if (c.speed < -110) c.speed = -110;

      const idx = this.nearestWp(c);
      if (c.offTrack > this.halfW) {
        c.speed *= 1 - Math.min(0.9, 2.0 * dt);
        c.offTrack = true;
      } else {
        c.offTrack = false;
      }

      // moy
      if (c.oilT > 0) c.oilT -= dt;
      for (let o = 0; o < this.oils.length; o++) {
        const oil = this.oils[o];
        const dx = c.x - oil.x;
        const dy = c.y - oil.y;
        if (dx * dx + dy * dy < oil.r * oil.r && c.spin <= 0 && c.oilT <= 0) {
          c.spin = 0.85;
          c.oilT = 2.2;
          c.spinDir = Math.random() < 0.5 ? -1 : 1;
          c.speed *= 0.55;
          this.audio.pop();
        }
      }

      c.x += Math.cos(c.angle) * c.speed * dt;
      c.y += Math.sin(c.angle) * c.speed * dt;

      // trek chegarasidan chiqmasin
      const dxc = c.x - this.cx;
      const dyc = c.y - this.cy;
      const rr = Math.hypot(dxc / (this.Rx + this.halfW * 1.6), dyc / (this.Ry + this.halfW * 1.6));
      if (rr > 1) {
        c.x = this.cx + dxc / rr;
        c.y = this.cy + dyc / rr;
        c.speed *= 0.9;
      }

      // aylana hisobi
      if (c.nextCp < c.cpCount) {
        const cpIdx = Math.floor((c.nextCp * n) / c.cpCount);
        let d = idx - cpIdx;
        if (d < -n / 2) d += n;
        if (d >= 0 && d < 12) c.nextCp++;
      } else if (idx < 8 || idx > n - 8) {
        c.lap++;
        c.nextCp = 0;
        if (c.lap >= LAPS) {
          c.finishT = this.time;
          this.finishOrder++;
          c.place = this.finishOrder;
          if (this.firstFinish < 0) this.firstFinish = this.time;
          this.audio.win();
        }
      }
      c.progress = c.lap * n + idx;
    }

    // qolganlar tugagach yoki 8 soniyadan keyin yakunlash
    let alive = 0;
    for (let i = 0; i < this.cars.length; i++) if (this.cars[i].finishT < 0) alive++;
    if (alive === 0 || (this.firstFinish > 0 && this.time - this.firstFinish > 8)) {
      this.settle();
    }
  }

  hudValue(pi) {
    const c = this.cars.find((x) => x.pi === pi);
    if (!c) return '';
    if (c.finishT >= 0) return 'Finish';
    return Math.min(LAPS, c.lap + 1) + '/' + LAPS + ' aylana';
  }

  settle() {
    if (this.done) return;
    const n = this.wpCount;
    this.finish((pi) => {
      const c = this.cars.find((x) => x.pi === pi);
      if (c.finishT >= 0) return 1000 - c.finishT;
      return -1 - (c.progress / (n * LAPS)) * 1000;
    });
  }

  render(ctx, w, h) {
    if (!this.buildDone || w !== this.w || h !== this.h) {
      this.buildTrack(w, h);
    }
    // maysa
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0f2a1c');
    g.addColorStop(1, '#08170f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // trek
    const n = this.wpCount;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#2a3038';
    ctx.lineWidth = this.halfW * 2 + 12;
    ctx.beginPath();
    ctx.moveTo(this.wp[0], this.wp[1]);
    for (let i = 1; i < n; i++) ctx.lineTo(this.wp[i * 2], this.wp[i * 2 + 1]);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#3a4250';
    ctx.lineWidth = this.halfW * 2;
    ctx.stroke();

    // markaziy chiziq
    ctx.setLineDash([16, 18]);
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);

    // start chizig'i
    const sx = this.wp[0];
    const sy = this.wp[1];
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.atan2(this.wp[3] - sy, this.wp[2] - sx));
    ctx.fillStyle = '#e8eefc';
    ctx.fillRect(-6, -this.halfW, 12, this.halfW * 2);
    ctx.fillStyle = '#1b2330';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(-6, -this.halfW + i * ((this.halfW * 2) / 6), 6, 7);
    }
    ctx.restore();

    // moy
    for (let i = 0; i < this.oils.length; i++) {
      const o = this.oils[i];
      ctx.fillStyle = 'rgba(20,16,28,0.72)';
      ctx.beginPath();
      ctx.ellipse(o.x, o.y, o.r, o.r * 0.72, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,150,255,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // mashinalar
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      // soya
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(2, 4, 22, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // korpus
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(8, 13);
      ctx.lineTo(-18, 13);
      ctx.lineTo(-22, 0);
      ctx.lineTo(-18, -13);
      ctx.lineTo(8, -13);
      ctx.closePath();
      ctx.fill();
      // kabina
      ctx.fillStyle = 'rgba(10,14,26,0.8)';
      ctx.fillRect(-8, -9, 14, 18);
      // oldingi chiroq
      ctx.fillStyle = '#fff6c2';
      ctx.fillRect(17, -8, 5, 4);
      ctx.fillRect(17, 4, 5, 4);
      // turbo olov
      if (c.boostT > 0) {
        ctx.fillStyle = 'rgba(120,200,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(-22, -6);
        ctx.lineTo(-34 - Math.random() * 12, 0);
        ctx.lineTo(-22, 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      drawStickman(ctx, c.x, c.y, 13, c.angle, 0, '#0b1020', { lean: 0 });
      ctx.fillStyle = c.color;
      ctx.font = '900 11px "Trebuchet MS", sans-serif';
      ctx.fillText('P' + (c.pi + 1), c.x - 7, c.y - 20);
    }

    if (this.bannerT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.bannerT * 2);
      ctx.font = '900 44px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(this.banner, w / 2, h * 0.3);
      ctx.restore();
    }
  }
}
