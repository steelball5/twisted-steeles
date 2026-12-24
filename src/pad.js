// Turns whatever a browser reports for a controller into one fixed layout:
// 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10/11 stick clicks, 12-15 d-pad, 16 Xbox.
import { clamp } from './util.js';
export const BTN = ['A', 'B', 'X', 'Y', 'LB (upper left bumper)', 'RB (upper right bumper)', 'LT (lower left trigger)', 'RT (lower right trigger)', 'View', 'Menu', 'Left stick click', 'Right stick click', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Xbox'];
export const ACTIONS = [['gas', 'Gas', 7], ['brake', 'Brake and reverse', 6], ['gun', 'Machine guns', 5], ['fire', 'Fire weapon', 4], ['special', 'Special move', 3], ['turbo', 'Turbo', 0], ['hand', 'Drift', 2], ['jump', 'Jump', 1], ['shield', 'Shield', 13], ['next', 'Next weapon', 15], ['prev', 'Last weapon', 14], ['look', 'Look back', 12], ['pause', 'Pause', 9]];
const B = i => ({ b: i }), T = i => ({ t: i });
// Raw layouts seen when a browser does not translate the controller itself.
const LAYOUTS = {
  bluetooth: { b: [B(0), B(1), B(3), B(4), B(6), B(7), T(3), T(4), B(10), B(11), B(13), B(14)], alt: { 8: B(16) }, hat: 9 },
  wired: { b: [B(0), B(1), B(2), B(3), B(4), B(5), T(2), T(5), B(6), B(7), B(8), B(9)], hat: 9, hat2: [6, 7] },
  sony: { b: [B(1), B(2), B(0), B(3), B(4), B(5), B(6), B(7), B(8), B(9), B(10), B(11)], hat: 9 },
};
const seen = new Map(); // index -> { id, lo, moved } so an untouched trigger never reads as half pressed
const track = p => { let s = seen.get(p.index); if (!s || s.id !== p.id) { s = { id: p.id, first: [...p.axes], low: p.axes.map(v => v <= -.9), rest: p.axes.map(() => 0), moved: p.axes.map(() => false) }; seen.set(p.index, s); } p.axes.forEach((v, i) => { if (v <= -.98) s.rest[i]++; else if (v > -.7 && v < .7 && s.rest[i] < 45) s.rest[i] = 0; if (v <= -.9) s.low[i] = true; if (Math.abs(v - (s.first[i] ?? 0)) > .05) s.moved[i] = true; }); return s; };
export const forget = () => seen.clear();
export const layoutOf = p => p.mapping === 'standard' ? null : /054c|sony|dualshock|dualsense/i.test(p.id) ? 'sony' : p.buttons.length >= 14 ? 'bluetooth' : 'wired';
const val = (p, i) => p.buttons[i]?.value || (p.buttons[i]?.pressed ? 1 : 0);
export function source(p, m) { if (!m) return 0; if (m.b !== undefined) return val(p, m.b); const v = p.axes[m.a] ?? 0; const s = track(p); if (!s.moved[m.a] && Math.abs(v - m.r) > .2) return 0; return clamp((v - m.r) / (m.v - m.r), 0, 1); }
export function normal(p) {
  const L = layoutOf(p); const s = track(p); if (!L) return { buttons: Array.from({ length: 17 }, (_, i) => val(p, i)), axes: [...p.axes] };
  const l = LAYOUTS[L], o = new Array(17).fill(0), trig = i => { const v = p.axes[i]; if (v === undefined || !s.moved[i]) return 0; return s.low[i] ? clamp((v + 1) / 2, 0, 1) : clamp(v, 0, 1); };
  l.b.forEach((m, i) => { o[i] = m.b !== undefined ? val(p, m.b) : trig(m.t); }); for (const k in l.alt || {}) o[k] = Math.max(o[k], val(p, l.alt[k].b));
  const h = p.axes[l.hat]; if (h !== undefined && h >= -1.01 && h <= 1.01 && Math.abs(h) > .05 && s.moved[l.hat]) { const d = Math.round((h + 1) * 3.5); if (d === 7 || d <= 1) o[12] = 1; if (d >= 1 && d <= 3) o[15] = 1; if (d >= 3 && d <= 5) o[13] = 1; if (d >= 5) o[14] = 1; }
  else if (l.hat2 && p.axes.length < 9) { const [x, y] = l.hat2.map(i => p.axes[i] || 0); if (x < -.5) o[14] = 1; if (x > .5) o[15] = 1; if (y < -.5) o[12] = 1; if (y > .5) o[13] = 1; }
  // Triggers are not always where the layout expects. An axis that sits at the bottom is a trigger, wherever it is.
  const [lt, rt] = [l.b[6].t, l.b[7].t]; if (lt !== undefined) { const used = i => i === lt || i === rt || i === l.hat || i < 2, odd = p.axes.map((v, i) => i).filter(i => !used(i) && s.rest[i] >= 45); if (odd.length && !s.moved[lt] && !s.moved[rt]) { const f = i => clamp((p.axes[i] + 1) / 2, 0, 1); if (odd.length > 1) o[6] = Math.max(o[6], f(odd[0])); o[7] = Math.max(o[7], f(odd[odd.length - 1])); } }
  return { buttons: o, axes: [p.axes[0] || 0, p.axes[1] || 0] };
}
// Name of the physical control behind a saved choice, for on-screen labels.
export function label(p, m, std) {
  if (!m) return BTN[std]; const L = layoutOf(p); if (m.b !== undefined) { if (!L) return BTN[m.b] || 'Button ' + (m.b + 1); const i = LAYOUTS[L].b.findIndex(q => q.b === m.b); return i >= 0 ? BTN[i] : 'Button ' + (m.b + 1); }
  if (L) { const i = LAYOUTS[L].b.findIndex(q => q.t === m.a); if (i >= 0) return BTN[i]; if (m.a === LAYOUTS[L].hat) return 'D-pad'; } return m.a < 2 ? 'Left stick' : 'Stick or trigger ' + (m.a + 1);
}
// Waits for one button or trigger, then for its release, so the resting position is known.
export class Capture {
  constructor(index) { this.i = index; this.st = 0; this.hold = 0; }
  poll(p) {
    if (!p) return null; const ax = [...p.axes], any = p.buttons.some((_, i) => val(p, i) > .4);
    if (this.st === 0) { if (!this.rest || any || ax.some((v, i) => Math.abs(v - this.rest[i]) > .12)) { this.rest = ax; this.hold = 0; } else if (++this.hold > 8 && !any) this.st = 1; return null; }
    if (this.st === 1) { const b = p.buttons.findIndex((_, i) => val(p, i) > .5); if (b >= 0) { this.st = 2; this.got = { b }; return null; } let k = -1, d = .55; ax.forEach((v, i) => { const e = Math.abs(v - this.rest[i]); if (e > d) { d = e; k = i; } }); if (k >= 0) { this.st = 2; this.got = { a: k, v: Math.sign(ax[k] - this.rest[k]) }; } return null; }
    if (this.got.b !== undefined) { if (val(p, this.got.b) < .3) return this.got; return null; } const v = ax[this.got.a]; this.last ??= v; if (Math.abs(v - this.last) < .03) this.still = (this.still || 0) + 1; else this.still = 0; this.last = v; if (Math.abs(v - this.got.v) > .55 && this.still > 8) { if (this.got.a === 9 && Math.abs(v) > 1.05) return { a: 9, v: this.got.v, r: 0 }; return { a: this.got.a, v: this.got.v, r: Math.abs(v) < .3 ? 0 : v }; } return null;
  }
}
