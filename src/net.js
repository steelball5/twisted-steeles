import { Peer } from 'peerjs';
const PRE = 'steelemayhem-v1-', AB = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const opt = () => { const o = { debug: 1 }; try { Object.assign(o, JSON.parse(localStorage.getItem('sm_peer') || '{}')); } catch {} return Object.assign(o, window.SM_PEER || {}); };
const EDGE = ['fire', 'special', 'next', 'prev', 'jump', 'shield'];
export class Host {
  constructor(cb) { this.cb = cb; this.pl = new Map(); this.tryOpen(0); }
  tryOpen(n) { this.code = Array.from({ length: 4 }, () => AB[(Math.random() * AB.length) | 0]).join(''); const p = this.peer = new Peer(PRE + this.code, opt()); p.on('open', () => this.cb.open?.(this.code)); p.on('error', e => { if (e.type === 'unavailable-id' && n < 5) { p.destroy(); this.tryOpen(n + 1); } else if (e.type !== 'peer-unavailable') this.cb.error?.(e.type || String(e)); }); p.on('disconnected', () => { if (!this.dead) setTimeout(() => { try { !p.destroyed && p.reconnect(); } catch {} }, 1500); });
    p.on('connection', c => { const id = c.peer; c.on('open', () => { let q = this.pl.get(id); if (!q) { q = { id, seen: {}, inp: { steer: 0, throttle: 0, brake: 0 }, last: Date.now() }; this.pl.set(id, q); } q[c.label === 'u' ? 'u' : 'r'] = c; }); c.on('data', d => { const q = this.pl.get(id); if (!q) return; q.last = Date.now(); if (d.t === 'p') { this.tx(q, 'u', { t: 'p', k: d.k }); return; } if (d.t === 'i') { this.input(q, d); return; } this.cb.msg?.(q, d); }); c.on('close', () => this.drop(id)); c.on('error', () => {}); });
    this.iv ||= setInterval(() => { for (const q of [...this.pl.values()]) if (Date.now() - q.last > 9000) this.drop(q.id); }, 2000); }
  input(q, d) { if (d.n <= (q.n || 0)) return; q.n = d.n; const a = d.a, I = q.inp; I.steer = +a[0] || 0; I.throttle = +a[1] || 0; I.brake = +a[2] || 0; I.hand = !!(a[3] & 1); I.turbo = !!(a[3] & 2); I.gun = !!(a[3] & 4); EDGE.forEach((k, i) => { const v = d.e[i] | 0; if (q.seen[k] !== undefined && v > q.seen[k]) I[k] = true; q.seen[k] = v; }); }
  drop(id) { const q = this.pl.get(id); if (!q) return; this.pl.delete(id); try { q.r?.close(); q.u?.close(); } catch {} this.cb.leave?.(q); }
  tx(q, ch, m) { const c = q[ch] || q.r; try { if (c && c.open && !(ch === 'u' && c.dataChannel && c.dataChannel.bufferedAmount > 24000)) c.send(m); } catch {} }
  all(ch, m) { for (const q of this.pl.values()) this.tx(q, ch, m); }
  close() { this.dead = true; clearInterval(this.iv); this.all('r', { t: 'bye' }); setTimeout(() => this.peer.destroy(), 200); }
}
export class Client {
  constructor(code, cb) { this.cb = cb; this.n = 0; this.cnt = EDGE.map(() => 1); this.rtt = .1; this.ok = false; const p = this.peer = new Peer(opt()); p.on('open', () => { const id = PRE + code.toUpperCase(); this.r = p.connect(id, { label: 'r', reliable: true, serialization: 'json' }); this.u = p.connect(id, { label: 'u', reliable: false, serialization: 'json' }); for (const c of [this.r, this.u]) { c.on('data', d => { this.last = Date.now(); if (d.t === 'p') { this.rtt = this.rtt * .7 + (performance.now() - d.k) / 1000 * .3; return; } cb.msg(d); }); c.on('error', () => {}); } this.r.on('open', () => { this.ok = true; this.last = Date.now(); cb.open(); }); this.r.on('close', () => !this.dead && cb.closed('The host left.')); });
    p.on('error', e => { if (this.dead) return; cb.closed(e.type === 'peer-unavailable' ? 'No game found with that code.' : 'Could not connect (' + (e.type || 'network') + ').'); }); this.to = setTimeout(() => { if (!this.ok && !this.dead) cb.closed('Could not reach the host. Try putting both devices on the same Wi-Fi.'); }, 20000); this.iv = setInterval(() => { this.tx('u', { t: 'p', k: performance.now() }); if (this.ok && Date.now() - this.last > 10000 && !this.dead) cb.closed('Lost the connection.'); }, 1000); }
  tx(ch, m) { const c = ch === 'u' && this.u?.open ? this.u : this.r; try { c && c.open && c.send(m); } catch {} }
  input(I) { EDGE.forEach((k, i) => { if (I[k]) this.cnt[i]++; }); this.tx('u', { t: 'i', n: ++this.n, a: [+(I.steer || 0).toFixed(2), +(I.throttle || 0).toFixed(2), +(I.brake || 0).toFixed(2), (I.hand ? 1 : 0) | (I.turbo ? 2 : 0) | (I.gun ? 4 : 0)], e: this.cnt }); }
  close() { this.dead = true; clearInterval(this.iv); clearTimeout(this.to); try { this.peer.destroy(); } catch {} }
}
