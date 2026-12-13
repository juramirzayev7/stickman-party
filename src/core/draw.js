// Umumiy chizish yordamchilari. Har kadrda yangi obyekt yaratmaslikka harakat qilinadi.
export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist2(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

// Tepadan ko'rinadigan stickman: bosh, tana, 2 qo'l, 2 oyoq.
// (x,y) - oyoq markazi. heading - qarab turgan tomon (radian).
// walk - qadam fazasi (radian), 0 bo'lsa tinch turadi.
export function drawStickman(ctx, x, y, r, heading, walk, color, opts) {
  const lean = opts && opts.lean ? opts.lean : 0;
  const swing = Math.sin(walk) * 0.55;
  const swing2 = Math.cos(walk) * 0.35;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);

  // soya
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.55, r * 0.95, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2.5, r * 0.22);
  ctx.lineCap = 'round';

  // oyoqlar
  ctx.beginPath();
  ctx.moveTo(0, r * 0.12);
  ctx.lineTo(-r * 0.55 + swing * r * 0.3, r * 0.75 + swing * r * 0.15);
  ctx.moveTo(0, r * 0.12);
  ctx.lineTo(r * 0.55 - swing * r * 0.3, r * 0.75 - swing * r * 0.15);
  ctx.stroke();

  // qo'llar
  ctx.lineWidth = Math.max(2.2, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.12);
  ctx.lineTo(-r * 0.62 + swing2 * r * 0.25, -r * 0.35 + swing2 * r * 0.3);
  ctx.moveTo(0, -r * 0.12);
  ctx.lineTo(r * 0.62 - swing2 * r * 0.25, -r * 0.35 - swing2 * r * 0.3);
  ctx.stroke();

  // tana (orqaga engashgan chiziq)
  ctx.lineWidth = Math.max(2.8, r * 0.24);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.18);
  ctx.lineTo(-lean * r * 0.6, -r * 0.55);
  ctx.stroke();

  // bosh
  ctx.beginPath();
  ctx.arc(-lean * r * 0.75, -r * 0.82, r * 0.36, 0, Math.PI * 2);
  ctx.fill();

  // ko'z
  ctx.fillStyle = '#0b1020';
  ctx.beginPath();
  ctx.arc(-lean * r * 0.75 + r * 0.2, -r * 0.86, r * 0.09, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// O'yinchi ustidagi kichik yorliq (ism / bot)
export function drawTag(ctx, x, y, text, color, size) {
  const s = size || 12;
  ctx.font = `800 ${s}px "Trebuchet MS", sans-serif`;
  const w = ctx.measureText(text).width + s * 0.9;
  ctx.fillStyle = 'rgba(6,9,18,0.72)';
  roundRect(ctx, x - w / 2, y - s * 0.9, w, s * 1.7, s * 0.85);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - s * 0.02);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// Qalqon / kuchaytirish belgisi
export function drawShield(ctx, x, y, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha === undefined ? 1 : alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = (alpha === undefined ? 1 : alpha) * 0.25;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}
