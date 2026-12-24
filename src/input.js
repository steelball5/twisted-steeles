import { clamp } from './util.js';
// Actions: steer throttle brake hand turbo gun fire special next prev jump shield look
const HOLD = ['hand', 'turbo', 'gun', 'look'], EDGE = ['fire', 'special', 'next', 'prev', 'jump', 'shield', 'pause'];
const KB1 = { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], hand: ['Space'], turbo: ['ShiftLeft'], gun: ['KeyF'], fire: ['KeyG'], special: ['KeyR'], next: ['KeyE'], prev: ['KeyQ'], jump: ['KeyC'], shield: ['KeyX'], look: ['KeyV'] };
const KB2 = { left: ['ArrowLeft', 'Numpad4'], right: ['ArrowRight', 'Numpad6'], up: ['ArrowUp', 'Numpad8'], down: ['ArrowDown', 'Numpad5'], hand: ['Slash'], turbo: ['ShiftRight'], gun: ['KeyJ'], fire: ['KeyK'], special: ['KeyL'], next: ['KeyO'], prev: ['KeyU'], jump: ['KeyI'], shield: ['KeyP'], look: ['KeyM'] };
export class Input {
  constructor(el) {
    this.keys = new Set(); this.hit = new Set(); this.mouse = { l: false, r: false, rHit: false, mHit: false, wheel: 0 }; this.padPrev = []; this.touch = null; this.edge = {}; this.lastDevice = 'kb';
    addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return; if (!e.repeat) this.hit.add(e.code); this.keys.add(e.code); this.lastDevice = 'kb'; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Tab'].includes(e.code)) e.preventDefault(); this.onKey?.(e.code, e.repeat); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.mouse.l = this.mouse.r = false; });
    el.addEventListener('mousedown', e => { if (e.button === 0) this.mouse.l = true; if (e.button === 2) this.mouse.rHit = true; if (e.button === 1) { this.mouse.mHit = true; e.preventDefault(); } }); addEventListener('mouseup', e => { if (e.button === 0) this.mouse.l = false; }); el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('wheel', e => { this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
  }
  pads() { try { return [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected); } catch { return []; } }
  readKB(m, a) { const k = b => b.some(c => this.keys.has(c)), h = b => b.some(c => this.hit.has(c)); const s = (k(m.right) ? 1 : 0) - (k(m.left) ? 1 : 0); if (s) a.steer = s; if (k(m.up)) a.throttle = 1; if (k(m.down)) a.brake = 1; for (const q of HOLD) if (k(m[q])) a[q] = true; for (const q of EDGE) if (m[q] && h(m[q])) a[q] = true; }
  readPad(p, a) { const b = i => p.buttons[i]?.value || 0, pr = this.padPrev[p.index] || [], e = i => b(i) > .5 && !(pr[i] > .5); const dz = v => Math.abs(v) < .14 ? 0 : Math.sign(v) * Math.pow((Math.abs(v) - .14) / .86, 1.4); const s = dz(p.axes[0] || 0); if (s) a.steer = s; a.throttle = Math.max(a.throttle, b(7)); a.brake = Math.max(a.brake, b(6)); if (b(5) > .5) a.gun = true; if (e(4)) a.fire = true; if (e(3)) a.special = true; if (b(2) > .5) a.hand = true; if (b(0) > .5) a.turbo = true; if (e(1)) a.jump = true; if (e(15)) a.next = true; if (e(14)) a.prev = true; if (e(13)) a.shield = true; if (b(11) > .5 || b(12) > .5) a.look = true; if (e(9)) a.pause = true; if (p.buttons.some(q => q.pressed)) this.lastDevice = 'pad'; }
  blank() { return { steer: 0, throttle: 0, brake: 0 }; }
  // dev: 'solo' (everything) | 'kb1' | 'kb2' | 'pad0' | 'pad1'
  read(dev) {
    const a = this.blank(), P = this.pads(); if (dev === 'solo') { this.readKB(KB2, a); this.readKB(KB1, a); if (this.mouse.l) a.gun = true; if (this.mouse.rHit) a.fire = true; if (this.mouse.mHit) a.special = true; if (this.mouse.wheel > 0) a.next = true; if (this.mouse.wheel < 0) a.prev = true; for (const p of P) this.readPad(p, a); if (this.touch) { const t = this.touch; if (t.on) { a.steer = clamp(t.x, -1, 1); if (t.y > .35) a.brake = 1; else a.throttle = 1; } for (const k of HOLD) if (t[k]) a[k] = true; for (const k of EDGE) if (t[k]) { a[k] = true; t[k] = false; } } }
    else if (dev === 'kb1') this.readKB(KB1, a); else if (dev === 'kb2') this.readKB(KB2, a); else { const p = P[+dev[3]]; if (p) this.readPad(p, a); } return a;
  }
  // menu navigation from pads
  menu() { const o = {}; for (const p of this.pads()) { const pr = this.padPrev[p.index] || [], e = i => (p.buttons[i]?.value || 0) > .5 && !(pr[i] > .5), ax = p.axes[0] || 0, ay = p.axes[1] || 0, px = pr.ax || 0, py = pr.ay || 0; if (e(0) || e(9)) o.ok = true; if (e(1)) o.back = true; if (e(14) || ax < -.6 && px >= -.6) o.left = true; if (e(15) || ax > .6 && px <= .6) o.right = true; if (e(12) || ay < -.6 && py >= -.6) o.up = true; if (e(13) || ay > .6 && py <= .6) o.down = true; } return o; }
  end() { this.hit.clear(); this.mouse.rHit = this.mouse.mHit = false; this.mouse.wheel = 0; for (const p of this.pads()) { const a = p.buttons.map(b => b.value); a.ax = p.axes[0]; a.ay = p.axes[1]; this.padPrev[p.index] = a; } }
}
