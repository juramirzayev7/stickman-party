import { clamp } from './draw.js';

// Noutbukda sinash uchun klaviatura xaritasi.
const KEYMAP = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', act: 'Space' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', act: 'Enter' },
  { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL', act: 'KeyH' },
  { up: 'Numpad8', down: 'Numpad5', left: 'Numpad4', right: 'Numpad6', act: 'Numpad0' },
  { up: 'Numpad2', down: 'Numpad2', left: 'Numpad4', right: 'Numpad6', act: 'Numpad0' },
];

const CORNERS = ['bl', 'tr', 'br', 'tl'];
const DEAD = 0.14;

function newInput() {
  return { mx: 0, my: 0, act: false, actEdge: false, actPrev: false };
}

export class Controls {
  constructor(canvas) {
    this.canvas = canvas;
    this.w = 1;
    this.h = 1;
    this.humans = [];
    this.zones = [];
    this.zoneByPi = [null, null, null, null];
    this.input = [newInput(), newInput(), newInput(), newInput()];
    this.keys = new Set();
    this.enabled = false;
    this.actionLabel = 'ZARBA';
    this.visible = false;
    this.safe = { t: 0, r: 0, b: 0, l: 0 };
    this._probe = document.getElementById('safe-probe');
    this._bind();
  }

  readSafeArea() {
    if (!this._probe) return;
    const s = getComputedStyle(this._probe);
    this.safe.t = parseFloat(s.paddingTop) || 0;
    this.safe.r = parseFloat(s.paddingRight) || 0;
    this.safe.b = parseFloat(s.paddingBottom) || 0;
    this.safe.l = parseFloat(s.paddingLeft) || 0;
  }

  // humans: faol odam o'yinchilarning indekslari (0..3), o'sish tartibida
  setHumans(humans) {
    this.releaseAll();
    this.humans = humans.slice();
    this.zones.length = 0;
    this.zoneByPi = [null, null, null, null];
    for (let i = 0; i < this.humans.length; i++) {
      const pi = this.humans[i];
      const zone = {
        pi,
        corner: CORNERS[i % CORNERS.length],
        rot: 0,
        cx: 0,
        cy: 0,
        sr: 60,
        bx: 0,
        by: 0,
        br: 44,
        vx: 0,
        vy: 0,
        active: false,
        id: -1,
        down: false,
        bid: -1,
        flash: 0,
      };
      this.zones.push(zone);
      this.zoneByPi[pi] = zone;
    }
    this.layout(this.w, this.h);
  }

  layout(w, h) {
    this.w = w;
    this.h = h;
    const min = Math.min(w, h);
    const sr = clamp(min * 0.145, 40, 82);
    const br = sr * 0.76;
    const m = Math.max(18, min * 0.075);
    const left = this.safe.l + m;
    const right = w - this.safe.r - m;
    const top = this.safe.t + m;
    const bottom = h - this.safe.b - m;

    for (const z of this.zones) {
      z.sr = sr;
      z.br = br;
      switch (z.corner) {
        case 'bl':
          z.cx = left + sr * 0.55;
          z.cy = bottom - sr * 0.55;
          z.bx = left + sr * 2.15;
          z.by = bottom - sr * 0.15;
          z.rot = 0;
          break;
        case 'br':
          z.cx = right - sr * 0.55;
          z.cy = bottom - sr * 0.55;
          z.bx = right - sr * 2.15;
          z.by = bottom - sr * 0.15;
          z.rot = 0;
          break;
        case 'tl':
          z.cx = left + sr * 0.55;
          z.cy = top + sr * 0.55;
          z.bx = left + sr * 2.15;
          z.by = top + sr * 0.15;
          z.rot = Math.PI;
          break;
        default: // tr
          z.cx = right - sr * 0.55;
          z.cy = top + sr * 0.55;
          z.bx = right - sr * 2.15;
          z.by = top + sr * 0.15;
          z.rot = Math.PI;
          break;
      }
    }
  }

  releaseAll() {
    for (const z of this.zones) {
      z.id = -1;
      z.bid = -1;
      z.active = false;
      z.down = false;
      z.vx = 0;
      z.vy = 0;
    }
    for (let i = 0; i < 4; i++) {
      const s = this.input[i];
      s.mx = 0;
      s.my = 0;
      s.act = false;
      s.actEdge = false;
      s.actPrev = false;
    }
    this.keys.clear();
  }

  // Har bir boshqaruv o'z burchagida qoladi - barmoqlar aralashmaydi.
  _inCorner(z, x, y) {
    const mx = this.w * 0.5;
    const my = this.h * 0.5;
    if (z.corner === 'bl') return x <= mx && y >= my;
    if (z.corner === 'br') return x > mx && y >= my;
    if (z.corner === 'tl') return x <= mx && y < my;
    return x > mx && y < my;
  }

  // --- ichki: tegishni eng yaqin boshqaruvga biriktirish ---
  _zoneAt(x, y) {
    let best = null;
    let bestScore = 1;
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (!this._inCorner(z, x, y)) continue;
      if (z.bid < 0) {
        const d = Math.hypot(x - z.bx, y - z.by) / (z.br * 1.45);
        if (d < bestScore) {
          bestScore = d;
          best = { z, kind: 'btn' };
        }
      }
      if (z.id < 0) {
        const d = Math.hypot(x - z.cx, y - z.cy) / (z.sr * 1.6);
        if (d < bestScore) {
          bestScore = d;
          best = { z, kind: 'stick' };
        }
      }
    }
    return best;
  }

  _stickVector(z, x, y) {
    let dx = (x - z.cx) / z.sr;
    let dy = (y - z.cy) / z.sr;
    const l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    z.vx = Math.abs(dx) < DEAD ? 0 : dx;
    z.vy = Math.abs(dy) < DEAD ? 0 : dy;
  }

  _point(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  _start(id, x, y) {
    const hit = this._zoneAt(x, y);
    if (!hit) return;
    if (hit.kind === 'btn') {
      hit.z.bid = id;
      hit.z.down = true;
      hit.z.flash = 1;
    } else {
      hit.z.id = id;
      hit.z.active = true;
      this._stickVector(hit.z, x, y);
    }
  }

  _move(id, x, y) {
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (z.id === id) {
        this._stickVector(z, x, y);
        return;
      }
    }
  }

  _end(id) {
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (z.id === id) {
        z.id = -1;
        z.active = false;
        z.vx = 0;
        z.vy = 0;
      }
      if (z.bid === id) {
        z.bid = -1;
        z.down = false;
      }
    }
  }

  _bind() {
    const c = this.canvas;

    c.addEventListener(
      'touchstart',
      (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const p = this._point(t);
          this._start('t' + t.identifier, p.x, p.y);
        }
      },
      { passive: false },
    );

    c.addEventListener(
      'touchmove',
      (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const p = this._point(t);
          this._move('t' + t.identifier, p.x, p.y);
        }
      },
      { passive: false },
    );

    const up = (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        this._end('t' + e.changedTouches[i].identifier);
      }
    };
    c.addEventListener('touchend', up, { passive: false });
    c.addEventListener('touchcancel', up, { passive: false });

    // Sichqoncha bilan desktopda sinash
    c.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.pointerType !== 'mouse') return;
      const p = this._point(e);
      this._start('m', p.x, p.y);
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.enabled || e.pointerType !== 'mouse') return;
      if (e.buttons === 0) return;
      const p = this._point(e);
      this._move('m', p.x, p.y);
    });
    const mup = (e) => {
      if (e.pointerType !== 'mouse') return;
      this._end('m');
    };
    window.addEventListener('pointerup', mup);
    window.addEventListener('pointercancel', mup);

    // Klaviatura
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (
        e.code === 'Space' ||
        e.code === 'Enter' ||
        e.code.indexOf('Arrow') === 0 ||
        e.code.indexOf('Numpad') === 0
      ) {
        e.preventDefault();
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => this.releaseAll());
  }

  // Har kadrda chaqiriladi: sensor + klaviaturani birlashtiradi
  poll() {
    for (let pi = 0; pi < 4; pi++) {
      const s = this.input[pi];
      const z = this.zoneByPi[pi];
      let mx = 0;
      let my = 0;
      let act = false;

      if (z && this.enabled) {
        mx = z.vx;
        my = z.vy;
        act = z.down;
        if (z.flash > 0) z.flash = Math.max(0, z.flash - 0.08);
      }

      const km = KEYMAP[pi];
      if (km && this.enabled) {
        if (this.keys.has(km.left)) mx -= 1;
        if (this.keys.has(km.right)) mx += 1;
        if (this.keys.has(km.up)) my -= 1;
        if (this.keys.has(km.down)) my += 1;
        if (this.keys.has(km.act)) act = true;
      }

      if (mx > 1) mx = 1;
      if (mx < -1) mx = -1;
      if (my > 1) my = 1;
      if (my < -1) my = -1;

      s.actPrev = s.act;
      s.mx = mx;
      s.my = my;
      s.act = act;
      s.actEdge = act && !s.actPrev;
    }
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (z.flash > 0) z.flash = Math.max(0, z.flash - 0.06);
    }
  }

  draw(ctx) {
    if (!this.visible) return;
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      const col = ['#ff5d5d', '#5d94ff', '#3ddf8b', '#ffd84d'][z.pi];

      // --- joystick ---
      ctx.save();
      ctx.globalAlpha = z.active ? 0.5 : 0.26;
      ctx.fillStyle = '#050912';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(z.cx, z.cy, z.sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // yo'nalish chiziqlari
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(z.cx - z.sr * 0.72, z.cy);
      ctx.lineTo(z.cx + z.sr * 0.72, z.cy);
      ctx.moveTo(z.cx, z.cy - z.sr * 0.72);
      ctx.lineTo(z.cx, z.cy + z.sr * 0.72);
      ctx.stroke();

      const kx = z.cx + z.vx * z.sr * 0.62;
      const ky = z.cy + z.vy * z.sr * 0.62;
      ctx.globalAlpha = z.active ? 0.92 : 0.5;
      const g = ctx.createRadialGradient(kx, ky, 2, kx, ky, z.sr * 0.52);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(5,9,18,0.9)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(kx, ky, z.sr * 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // --- action tugmasi ---
      ctx.save();
      ctx.translate(z.bx, z.by);
      ctx.rotate(z.rot);
      const on = z.down ? 1 : 0;
      ctx.globalAlpha = z.down ? 1 : 0.62;
      const bg = ctx.createRadialGradient(0, 0, 4, 0, 0, z.br);
      bg.addColorStop(0, on ? '#ffffff' : col);
      bg.addColorStop(1, on ? col : 'rgba(8,13,26,0.92)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, z.br, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = on ? '#fff' : col;
      ctx.stroke();
      ctx.globalAlpha = z.down ? 1 : 0.9;
      ctx.fillStyle = on ? '#0a0f1c' : '#eaf0ff';
      ctx.font = `900 ${Math.round(z.br * 0.36)}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.actionLabel, 0, 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.restore();

      // --- o'yinchi raqami ---
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = col;
      ctx.font = '900 12px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      const lx = z.cx;
      const ly = z.rot ? z.cy + z.sr + 16 : z.cy + z.sr + 16;
      ctx.translate(lx, ly);
      ctx.rotate(z.rot);
      ctx.fillText('P' + (z.pi + 1), 0, 0);
      ctx.restore();
    }
  }
}
