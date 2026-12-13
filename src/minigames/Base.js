function newIO() {
  return { mx: 0, my: 0, act: false, actEdge: false, actPrev: false };
}

// Barcha mini-o'yinlar uchun umumiy asos.
// ctx = { players, input, audio }
export class Base {
  constructor(ctx) {
    this.players = ctx.players; // [{ pi, isBot, color, team, name }]
    this.human = ctx.input; // 4 ta tashqi input obyekti
    this.audio = ctx.audio;
    this.time = 0;
    this.done = false;
    this.results = [];
    this.actionLabel = 'ZARBA';
    this.io = [newIO(), newIO(), newIO(), newIO()];
    this.aiPrev = [false, false, false, false];
    this.w = 0;
    this.h = 0;
    this.banner = '';
    this.bannerT = 0;
    this.teamMode = false;
    this.teams = [0, 0, 0, 0];
  }

  setBanner(text, dur) {
    this.banner = text;
    this.bannerT = dur || 1.4;
  }

  syncInputs() {
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      const dst = this.io[p.pi];
      const src = this.human[p.pi];
      if (!p.isBot && src) {
        dst.mx = src.mx;
        dst.my = src.my;
        dst.act = src.act;
        dst.actEdge = src.actEdge;
      } else {
        dst.mx = 0;
        dst.my = 0;
        dst.act = false;
        dst.actEdge = false;
      }
    }
  }

  // Bot uchun "bosish" chegarasi
  setBotAct(pi, down) {
    const dst = this.io[pi];
    dst.act = down;
    dst.actEdge = down && !this.aiPrev[pi];
    this.aiPrev[pi] = down;
  }

  tickBanner(dt) {
    if (this.bannerT > 0) this.bannerT -= dt;
  }

  finish(scoreFn) {
    this.results = this.players.map((p) => ({
      pi: p.pi,
      score: scoreFn(p.pi),
    }));
    this.done = true;
  }

  update() {}
  render() {}
}
