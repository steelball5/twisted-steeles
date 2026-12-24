import { clamp } from './util.js';
import { normal, source, forget, ACTIONS } from './pad.js';
const mapKey = id => 'sm_pad2_' + id; // 2: setups saved by the first version could be wrong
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
  rawPads() { try { this.blocked = !navigator.getGamepads; return Array.from(navigator.getGamepads?.() || []).filter(p => p && p.connected !== false && p.buttons.length); } catch { this.blocked = true; return []; } }
  // The browser's own numbering, as the game first used it.
  plain(p) { return { buttons: Array.from({ length: 17 }, (_, i) => p.buttons[i]?.value || (p.buttons[i]?.pressed ? 1 : 0)), axes: [...p.axes] }; }
  one(p) { let n, M = null, drive = {}, steer; try { if (this.classic) throw 0; n = normal(p); M = this.map(p.id); for (const [k, , i] of ACTIONS) drive[k] = M?.[k] ? source(p, M[k]) : n.buttons[i]; steer = M?.left && M.right ? source(p, M.right) - source(p, M.left) : n.axes[0]; } catch { n = this.plain(p); M = null; for (const [k, , i] of ACTIONS) drive[k] = n.buttons[i]; steer = n.axes[0]; } return { index: p.index, id: p.id, raw: p, map: M, loose: p.mapping !== 'standard' && !M, drive, steer: steer || 0, buttons: n.buttons.map(v => ({ value: v, pressed: v > .5 })), axes: n.axes, vibrationActuator: p.vibrationActuator }; }
  // Forget every saved setup and go back to the normal Xbox buttons.
  reset() { this.maps = {}; this.classic = false; this.padPrev = []; forget(); try { for (const k of Object.keys(localStorage)) if (k.startsWith('sm_pad')) localStorage.removeItem(k); } catch {} }
  // Every controller, already translated to the Xbox layout. `drive` holds the per-action values, after any saved setup.
  pads() { return this.rawPads().map(p => this.one(p)); }
  map(id) { this.maps ||= {}; if (!(id in this.maps)) { try { this.maps[id] = JSON.parse(localStorage.getItem(mapKey(id)) || 'null'); } catch { this.maps[id] = null; } } return this.maps[id]; }
  saveMap(id, m) { (this.maps ||= {})[id] = m; try { m ? localStorage.setItem(mapKey(id), JSON.stringify(m)) : localStorage.removeItem(mapKey(id)); } catch {} }
  readKB(m, a) { const k = b => b.some(c => this.keys.has(c)), h = b => b.some(c => this.hit.has(c)); const s = (k(m.right) ? 1 : 0) - (k(m.left) ? 1 : 0); if (s) a.steer = s; if (k(m.up)) a.throttle = 1; if (k(m.down)) a.brake = 1; for (const q of HOLD) if (k(m[q])) a[q] = true; for (const q of EDGE) if (m[q] && h(m[q])) a[q] = true; }
  readPad(p, a) {
    const d = p.drive, pr = this.padPrev[p.index]?.drive || {}, on = k => d[k] > .5, e = k => on(k) && !(pr[k] > .5), dz = v => Math.abs(v) < .14 ? 0 : Math.sign(v) * Math.pow((Math.abs(v) - .14) / .86, 1.4), s = dz(clamp(p.steer || 0, -1, 1)), tr = v => v < .08 ? 0 : v;
    if (s) a.steer = s; a.throttle = Math.max(a.throttle, tr(d.gas)); a.brake = Math.max(a.brake, tr(d.brake)); if (p.loose && !a.throttle && !a.brake) { const y = p.axes[1] || 0; if (y < -.5 || on('turbo')) a.throttle = 1; else if (y > .5) a.brake = 1; } // unknown layout: the stick can always drive
    for (const k of HOLD) if (on(k)) a[k] = true; for (const k of EDGE) if (e(k)) a[k] = true; if (p.buttons.some(q => q.pressed)) this.lastDevice = 'pad';
  }
  blank() { return { steer: 0, throttle: 0, brake: 0 }; }
  // dev: 'solo' (everything) | 'kb1' | 'kb2' | 'pad<index>'
  read(dev) {
    const a = this.blank(), P = this.pads(); if (dev === 'solo') { this.readKB(KB2, a); this.readKB(KB1, a); if (this.mouse.l) a.gun = true; if (this.mouse.rHit) a.fire = true; if (this.mouse.mHit) a.special = true; if (this.mouse.wheel > 0) a.next = true; if (this.mouse.wheel < 0) a.prev = true; for (const p of P) this.readPad(p, a); if (this.touch) { const t = this.touch; if (t.on) { a.steer = clamp(t.x, -1, 1); if (t.y > .35) a.brake = 1; else a.throttle = 1; } for (const k of HOLD) if (t[k]) a[k] = true; for (const k of EDGE) if (t[k]) { a[k] = true; t[k] = false; } } }
    else if (dev === 'kb1') this.readKB(KB1, a); else if (dev === 'kb2') this.readKB(KB2, a); else { const p = P.find(q => q.index === +dev.slice(3)); if (p) this.readPad(p, a); } return a;
  }
  // menu navigation from pads
  menu(only) { const o = {}; for (const p of this.pads()) { if (only !== undefined && p.index !== only) continue; const pr = this.padPrev[p.index] || [], e = i => (p.buttons[i]?.value || 0) > .5 && !(pr[i] > .5), ax = p.axes[0] || 0, ay = p.axes[1] || 0, px = pr.ax || 0, py = pr.ay || 0; if (p.buttons.some(q => q.pressed) || Math.abs(ax) > .6 || Math.abs(ay) > .6) this.lastDevice = 'pad'; if (e(9)) o.start = true; if (e(0) || e(9)) o.ok = true; if (e(1)) o.back = true; if (e(14) || ax < -.6 && px >= -.6) o.left = true; if (e(15) || ax > .6 && px <= .6) o.right = true; if (e(12) || ay < -.6 && py >= -.6) o.up = true; if (e(13) || ay > .6 && py <= .6) o.down = true; } return o; }
  rumble(dev, strong, ms) { const p = this.pads().find(q => q.index === +dev.slice(3)); try { p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, strong * .7) })?.catch?.(() => {}); } catch {} }
  end() { this.hit.clear(); this.mouse.rHit = this.mouse.mHit = false; this.mouse.wheel = 0; for (const p of this.pads()) { const a = p.buttons.map(b => b.value); a.drive = p.drive; a.ax = p.axes[0]; a.ay = p.axes[1]; this.padPrev[p.index] = a; } }
}
