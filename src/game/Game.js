import { Controls } from '../core/controls.js';
import { Sfx } from '../core/audio.js';
import { COLORS, NAMES, TEAMS, GAMES, PLACE_POINTS } from '../core/config.js';
import { Soccer } from '../minigames/Soccer.js';
import { Racing } from '../minigames/Racing.js';
import { Tanks } from '../minigames/Tanks.js';
import { Sumo } from '../minigames/Sumo.js';
import { Paint } from '../minigames/Paint.js';

const FACTORY = {
  soccer: Soccer,
  racing: Racing,
  tanks: Tanks,
  sumo: Sumo,
  paint: Paint,
};

const STICK_SVG = (color) => `
<svg viewBox="0 0 60 90" fill="none" stroke="${color}" stroke-width="6"
     stroke-linecap="round" stroke-linejoin="round">
  <circle cx="30" cy="18" r="11" fill="${color}" stroke="none"/>
  <path d="M30 30 L30 56"/>
  <path d="M30 38 L12 50"/>
  <path d="M30 38 L48 50"/>
  <path d="M30 56 L16 82"/>
  <path d="M30 56 L44 82"/>
</svg>`;

function el(id) {
  return document.getElementById(id);
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.controls = new Controls(canvas);
    this.sfx = new Sfx();

    this.w = 1;
    this.h = 1;
    this.dpr = 1;

    this.slots = ['human', 'bot', 'off', 'off'];
    this.mode = 'ffa';
    this.pick = 'random';
    this.totals = [0, 0, 0, 0];
    this.round = 0;

    this.state = 'menu';
    this.mg = null;
    this.countdown = 0;
    this.last = 0;
    this.hudTimer = 0;
    this.domTick = 0;
    this.lastGameKey = '';

    this.dom = {
      menu: el('menu'),
      podium: el('podium'),
      hud: el('hud'),
      slots: el('slots'),
      games: el('games'),
      mode: el('mode'),
      start: el('btn-start'),
      next: el('btn-next'),
      menuBtn: el('btn-menu'),
      podiumList: el('podium-list'),
      podiumTitle: el('podium-title'),
      podiumSub: el('podium-sub'),
      countdown: el('countdown'),
      hudScores: el('hud-scores'),
      hudGame: el('hud-game'),
      hudTime: el('hud-time'),
      btnFull: el('btn-full'),
      btnSound: el('btn-sound'),
    };

    this._bindUi();
    this._buildSlots();
    this._buildGames();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.canvas);
    }
    document.addEventListener('visibilitychange', () => {
      this.last = performance.now();
      if (document.hidden) this.controls.releaseAll();
    });
  }

  // ==================== UI ====================
  _bindUi() {
    const d = this.dom;

    d.start.addEventListener('click', () => this.startRound());
    d.next.addEventListener('click', () => this.startRound());
    d.menuBtn.addEventListener('click', () => this.toMenu());

    d.mode.addEventListener('click', (e) => {
      const btn = e.target.closest('.mode-btn');
      if (!btn) return;
      this.mode = btn.dataset.mode;
      for (const b of d.mode.querySelectorAll('.mode-btn')) {
        b.classList.toggle('is-on', b.dataset.mode === this.mode);
      }
      this._refreshStart();
    });

    d.btnFull.addEventListener('click', () => this.toggleFullscreen());
    d.btnSound.addEventListener('click', () => {
      this.sfx.init();
      const on = !this.sfx.enabled;
      this.sfx.setEnabled(on);
      d.btnSound.textContent = on ? '\u{1F50A} Ovoz: yoniq' : '\u{1F507} Ovoz: o\u2019chiq';
      d.btnSound.classList.toggle('on', on);
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyF') this.toggleFullscreen();
    });
  }

  toggleFullscreen() {
    const root = document.documentElement;
    if (!document.fullscreenElement) {
      const p = root.requestFullscreen ? root.requestFullscreen() : null;
      if (p && p.catch) p.catch(() => {});
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  _buildSlots() {
    const box = this.dom.slots;
    box.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const s = document.createElement('button');
      s.type = 'button';
      s.className = 'slot';
      s.style.setProperty('--c', COLORS[i]);
      s.dataset.state = this.slots[i];
      s.innerHTML = `
        <div class="slot-head">
          <span class="slot-name">P${i + 1} · ${NAMES[i]}</span>
          <span class="slot-num">${i < 2 ? 'TEPA' : 'PAST'}</span>
        </div>
        <div class="slot-figure">${STICK_SVG(COLORS[i])}</div>
        <div class="slot-state"></div>
        <span class="slot-tag">BOT</span>
      `;
      s.addEventListener('click', () => {
        this.sfx.init();
        this.slots[i] = this.slots[i] === 'human' ? 'bot' : this.slots[i] === 'bot' ? 'off' : 'human';
        this.sfx.pop();
        this._syncSlot(i);
      });
      box.appendChild(s);
    }
    for (let i = 0; i < 4; i++) this._syncSlot(i);
  }

  _syncSlot(i) {
    const node = this.dom.slots.children[i];
    if (!node) return;
    const st = this.slots[i];
    node.dataset.state = st;
    node.querySelector('.slot-state').textContent =
      st === 'human' ? 'ODAM' : st === 'bot' ? 'BOT' : "O'CHIQ";
    this._refreshStart();
  }

  _buildGames() {
    const box = this.dom.games;
    box.innerHTML = '';
    const items = GAMES.concat([{ key: 'random', icon: '\u{1F3B2}', name: 'Tasodifiy', desc: 'Har safar yangi o\u2019yin' }]);
    for (const g of items) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'game-card' + (this.pick === g.key ? ' is-on' : '');
      b.dataset.key = g.key;
      b.innerHTML = `<span class="game-icon">${g.icon}</span>
        <span class="game-text"><span class="game-name">${g.name}</span><span class="game-desc">${g.desc}</span></span>`;
      b.addEventListener('click', () => {
        this.pick = g.key;
        this.sfx.init();
        this.sfx.tick();
        for (const c of box.children) c.classList.toggle('is-on', c.dataset.key === g.key);
      });
      box.appendChild(b);
    }
  }

  _refreshStart() {
    const active = this.slots.filter((s) => s !== 'off').length;
    this.dom.start.disabled = active < 2;
    this.dom.start.textContent =
      active < 2 ? 'KAMIDA 2 O\u2019YINCHI KERAK' : 'O\u2019YINNI BOSHLASH';
  }

  // ==================== O'LCHAM ====================
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.controls.readSafeArea();
    this.controls.layout(w, h);
  }

  // ==================== OQIM ====================
  activePlayers() {
    const out = [];
    for (let i = 0; i < 4; i++) {
      if (this.slots[i] === 'off') continue;
      out.push({
        pi: i,
        isBot: this.slots[i] === 'bot',
        color: COLORS[i],
        team: TEAMS[i],
        name: NAMES[i],
      });
    }
    return out;
  }

  startRound(forcedKey) {
    this.sfx.init();
    const players = this.activePlayers();
    if (players.length < 2) return;

    let key = forcedKey || this.pick;
    if (key === 'random') {
      const pool = GAMES.filter((g) => g.key !== this.lastGameKey);
      key = pool[Math.floor(Math.random() * pool.length)].key;
    }
    this.lastGameKey = key;
    this.round++;

    const humans = players.filter((p) => !p.isBot).map((p) => p.pi);
    this.controls.setHumans(humans);
    this.controls.actionLabel = 'ZARBA';
    this.controls.enabled = false;
    this.controls.visible = true;

    const Cls = FACTORY[key];
    this.mg = new Cls({
      players,
      input: this.controls.input,
      audio: this.sfx,
      teamMode: this.mode === 'team',
      teams: TEAMS,
    });
    this.controls.actionLabel = this.mg.actionLabel;

    this.dom.menu.classList.add('hidden');
    this.dom.podium.classList.add('hidden');
    this.dom.hud.classList.remove('hidden');

    const g = GAMES.find((x) => x.key === key);
    this.dom.hudGame.textContent = g ? g.name : '';
    this.dom.hudScores.innerHTML = '';
    this._buildHud(players);

    this.state = 'countdown';
    this.countdown = 3.4;
    this.dom.countdown.classList.remove('hidden');
    this.dom.countdown.textContent = '3';
    this.sfx.tick();
    this._lastTick = 4;
  }

  _buildHud(players) {
    const box = this.dom.hudScores;
    box.innerHTML = '';
    for (const p of players) {
      const chip = document.createElement('div');
      chip.className = 'hud-chip';
      chip.style.setProperty('--c', p.color);
      chip.innerHTML = `<i></i><span data-pi="${p.pi}">P${p.pi + 1}</span>`;
      box.appendChild(chip);
    }
  }

  toMenu() {
    this.state = 'menu';
    this.mg = null;
    this.controls.enabled = false;
    this.controls.visible = false;
    this.dom.hud.classList.add('hidden');
    this.dom.podium.classList.add('hidden');
    this.dom.countdown.classList.add('hidden');
    this.dom.menu.classList.remove('hidden');
    this.totals = [0, 0, 0, 0];
    this.round = 0;
    this.ctx.fillStyle = '#080b16';
    this.ctx.fillRect(0, 0, this.w, this.h);
  }

  finishRound() {
    const mg = this.mg;
    if (!mg) return;
    const results = mg.results.slice();
    results.sort((a, b) => b.score - a.score || a.pi - b.pi);

    const totals = this.totals;
    const rows = [];
    for (let i = 0; i < results.length; i++) {
      const pts = PLACE_POINTS[Math.min(i, PLACE_POINTS.length - 1)];
      totals[results[i].pi] += pts;
      rows.push({ pi: results[i].pi, place: i + 1, pts });
    }

    const standing = [];
    for (let i = 0; i < 4; i++) {
      if (this.slots[i] === 'off') continue;
      standing.push({ pi: i, total: totals[i] });
    }
    standing.sort((a, b) => b.total - a.total || a.pi - b.pi);

    const list = this.dom.podiumList;
    list.innerHTML = '';
    for (let i = 0; i < standing.length; i++) {
      const s = standing[i];
      const row = rows.find((r) => r.pi === s.pi);
      const div = document.createElement('div');
      div.className = 'podium-row';
      div.style.setProperty('--c', COLORS[s.pi]);
      div.style.animationDelay = i * 0.06 + 's';
      const medal = i === 0 ? '\u{1F947}' : i === 1 ? '\u{1F948}' : i === 2 ? '\u{1F949}' : i + 1;
      const role = this.slots[s.pi] === 'bot' ? 'BOT' : 'ODAM';
      div.innerHTML = `<div class="place">${medal}</div>
        <div class="who">P${s.pi + 1} · ${NAMES[s.pi]}<small>${role} · ${GAMES.find((g) => g.key === this.lastGameKey).name}</small></div>
        <div class="round-pts">+${row ? row.pts : 0} kubok</div>
        <div class="total">${s.total}</div>`;
      list.appendChild(div);
    }

    this.dom.podiumTitle.textContent = 'Kuboklar jadvali';
    this.dom.podiumSub.textContent = `O'yin ${this.round} tugadi · har bir o'yin uchun 5/3/2/1 kubok`;
    this.dom.podium.classList.remove('hidden');
    this.dom.hud.classList.add('hidden');
    this.state = 'podium';
    this.controls.enabled = false;
    this.controls.visible = false;
    this.mg = null;
    this.sfx.win();
  }

  // ==================== LOOP ====================
  start() {
    this.last = performance.now();
    const frame = (now) => {
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (!(dt > 0)) dt = 0;
      if (dt > 0.05) dt = 0.05;
      this.update(dt);
      this.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  update(dt) {
    if (this.state === 'countdown') {
      this.controls.poll();
      this.countdown -= dt;
      const n = Math.ceil(this.countdown - 0.4);
      if (n !== this._lastTick) {
        this._lastTick = n;
        if (n > 0 && n <= 3) {
          this.dom.countdown.textContent = String(n);
          this.dom.countdown.style.animation = 'none';
          void this.dom.countdown.offsetWidth;
          this.dom.countdown.style.animation = '';
          this.sfx.tick();
        }
      }
      if (this.countdown <= 0.4) this.dom.countdown.textContent = 'BOSHLASH!';
      if (this.countdown <= 0) {
        this.dom.countdown.classList.add('hidden');
        this.state = 'playing';
        this.controls.enabled = true;
        this.sfx.go();
      }
      return;
    }

    if (this.state !== 'playing' || !this.mg) return;

    this.controls.poll();
    this.mg.update(dt, this.w, this.h);
    if (this.mg.done) {
      this.finishRound();
      return;
    }

    this.domTick += dt;
    if (this.domTick > 0.12) {
      this.domTick = 0;
      this._updateHud();
    }
  }

  _updateHud() {
    const mg = this.mg;
    if (!mg) return;
    const chips = this.dom.hudScores.children;
    for (let i = 0; i < chips.length; i++) {
      const span = chips[i].querySelector('span');
      const pi = +span.dataset.pi;
      const val = mg.hudValue ? mg.hudValue(pi) : '';
      span.textContent = 'P' + (pi + 1) + ' · ' + val;
    }
    if (mg.timeLimit) {
      const left = Math.max(0, mg.timeLimit - mg.time);
      this.dom.hudTime.textContent = Math.ceil(left) + 's';
    } else {
      this.dom.hudTime.textContent = '';
    }
  }

  render() {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    ctx.clearRect(0, 0, w, h);

    if ((this.state === 'countdown' || this.state === 'playing') && this.mg) {
      this.mg.render(ctx, w, h);
      this.controls.draw(ctx);
    }
  }
}
