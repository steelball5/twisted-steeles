import * as THREE from 'three';
import { fbm, noise, rng, clamp, lerp } from './util.js';
const cache = {};
let aniso = 4;
export const setAniso = a => { aniso = a; };
export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function toTex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
}
// fn(u,v,x,y) -> [r,g,b,height,rough] in 0..1 (sRGB colour)
function surface(size, fn, normalStrength = 2) {
  const c = canvas(size), n = canvas(size), r = canvas(size);
  const cx = c.getContext('2d'), nx = n.getContext('2d'), rx = r.getContext('2d');
  const cd = cx.createImageData(size, size), nd = nx.createImageData(size, size), rd = rx.createImageData(size, size);
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = fn(x / size, y / size, x, y), i = y * size + x;
    cd.data[i * 4] = clamp(o[0], 0, 1) * 255; cd.data[i * 4 + 1] = clamp(o[1], 0, 1) * 255; cd.data[i * 4 + 2] = clamp(o[2], 0, 1) * 255; cd.data[i * 4 + 3] = 255;
    H[i] = o[3]; const q = clamp(o[4] ?? .8, 0, 1) * 255;
    rd.data[i * 4] = rd.data[i * 4 + 2] = 255; rd.data[i * 4 + 1] = q; rd.data[i * 4 + 3] = 255;
  }
  const w = size - 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const dx = (H[y * size + ((x - 1) & w)] - H[y * size + ((x + 1) & w)]) * normalStrength * size / 64;
    const dy = (H[((y + 1) & w) * size + x] - H[((y - 1) & w) * size + x]) * normalStrength * size / 64;
    const l = 1 / Math.hypot(dx, dy, 1);
    nd.data[i * 4] = (dx * l * .5 + .5) * 255; nd.data[i * 4 + 1] = (dy * l * .5 + .5) * 255; nd.data[i * 4 + 2] = (l * .5 + .5) * 255; nd.data[i * 4 + 3] = 255;
  }
  cx.putImageData(cd, 0, 0); nx.putImageData(nd, 0, 0); rx.putImageData(rd, 0, 0);
  return { map: toTex(c), normalMap: toTex(n, { srgb: false }), roughnessMap: toTex(r, { srgb: false }) };
}
const G = (v, t = [1, 1, 1]) => [v * t[0], v * t[1], v * t[2]];
const defs = {
  concrete: () => surface(256, (u, v) => { const a = fbm(u * 8, v * 8, 5, 8), g = noise(u * 128, v * 128, 128); const seam = (Math.min(u, 1 - u) < .006 || Math.min(v, 1 - v) < .006) ? 1 : 0; const st = Math.pow(fbm(u * 4 + 3, v * 2, 4, 4), 2); const k = .52 + a * .28 + g * .06 - seam * .3 - st * .25; return [...G(k, [1, .98, .94]), a * .3 + g * .1 - seam * .8, .8 - st * .2]; }, 1.2),
  metal: () => surface(256, (u, v) => { const a = fbm(u * 6, v * 6, 5, 6), s = noise(u * 4, v * 200, 200); const pn = (u % .5 < .008 || v % .5 < .008) ? 1 : 0; const bx = Math.abs((u % .5) - .04), by = Math.abs((v % .125) - .06); const riv = Math.hypot(bx, by) < .010 ? 1 : 0; const rust = clamp((a - .52) * 5, 0, 1); const k = .5 + s * .1 - pn * .3; return [lerp(k, .42, rust), lerp(k, .22, rust), lerp(k * 1.02, .11, rust), riv * .5 - pn + rust * .2 * a, lerp(.38, .9, rust)]; }, .8),
  rust: () => surface(256, (u, v) => { const a = fbm(u * 6, v * 6, 6, 6), b = fbm(u * 14 + 5, v * 14, 4, 14); return [.30 + a * .35, .13 + a * .2 * b * 1.5, .06 + b * .08, a * .6 + b * .3, .7 + b * .3]; }, 1.6),
  container: () => surface(256, (u, v) => { const w = Math.sin(u * Math.PI * 16), t = clamp(w * 2.2, -1, 1); const a = fbm(u * 5, v * 5, 5, 5); const fr = (v < .04 || v > .96) ? 1 : 0; const rust = clamp((a - .56) * 6, 0, 1) + clamp((.12 - v) * 4 * a, 0, .6); const k = .86 + t * .05 - fr * .15 - a * .15; return [lerp(k, .38, rust), lerp(k, .2, rust), lerp(k, .1, rust), fr ? .6 : t * .5, .5 + rust * .4]; }, 1.1),
  asphalt: () => surface(256, (u, v) => { const a = fbm(u * 6, v * 6, 4, 6), g = noise(u * 128, v * 128, 128), g2 = noise(u * 64 + 9, v * 64, 64), k = Math.abs(fbm(u * 5 + 7, v * 5, 5, 5) - .5); const cr = k < .006 ? 1 : 0; const q = .56 + a * .2 + (g - .5) * .16 + (g2 > .8 ? .1 : 0) - cr * .22; return [q, q * .99, q * .97, g * .35 + g2 * .2 - cr, .82 - a * .15]; }, .8),
  sand: () => surface(256, (u, v) => { const w = fbm(u * 5, v * 5, 4, 5), rp = Math.sin((v * 26 + w * 5) * Math.PI * 2), g = noise(u * 128, v * 128, 128); const q = .7 + w * .16 + rp * .035 + (g - .5) * .1; return [q, q, q, rp * .22 + g * .12 + w * .5, .95]; }, .8),
  shingle: () => surface(256, (u, v) => { const r = Math.floor(v * 16), o = (r & 1) * .5, x = (u * 10 + o) % 1, y = (v * 16) % 1, id = noise(Math.floor(u * 10 + o) * 5.3 % 10, r * 2.7, 256), g = noise(u * 128, v * 128, 128); const e = x < .05 ? 1 : 0; const q = .55 + id * .3 + (g - .5) * .16 - e * .22 - (y < .14 ? .22 : 0); return [q, q, q, y * -.5 - e * .5 + g * .1, .95]; }, 1),
  seam: () => surface(256, (u, v) => { const x = (u * 8) % 1, a = fbm(u * 5, v * 3, 4, 5), rb = x < .09 ? 1 : 0; const q = .78 + a * .16 - (x > .09 && x < .14 ? .2 : 0) + rb * .06; return [q, q, q, rb, .42 + a * .2]; }, .6),
  foliage: () => surface(256, (u, v) => { const a = fbm(u * 10, v * 10, 5, 10), b = noise(u * 48, v * 48, 48), c = noise(u * 96, v * 96, 96); const q = .35 + a * .6 + (b - .5) * .55 + (c - .5) * .3; return [q * .95, q, q * .8, b * .9 + a, .9]; }, 1.6),
  brick: () => surface(256, (u, v) => { const row = Math.floor(v * 16), ox = (row & 1) * .5, bx = (u * 8 + ox) % 1, by = (v * 16) % 1; const m = (bx < .05 || by < .1) ? 1 : 0; const id = noise(Math.floor(u * 8 + ox) * 3.7 % 8, row * 1.3, 256), a = fbm(u * 16, v * 16, 4, 16); const k = .55 + id * .3 + a * .2; return m ? [.5, .47, .44, 0, .95] : [k * .72, k * .36, k * .28, .7 + a * .2, .85]; }, 1.2),
  wood: () => surface(256, (u, v) => { const p = Math.floor(u * 6), e = (u * 6) % 1; const g = fbm(u * 40 + p * 9, v * 3 + p, 4, 256), s = e < .05 ? 1 : 0; const k = .68 + g * .4 - s * .45 + (p % 3) * .05; return [k * .86, k * .7, k * .52, g * .3 - s, .85]; }, 1),
  rock: () => surface(256, (u, v) => { const a = fbm(u * 5, v * 5, 6, 5), b = Math.abs(fbm(u * 7 + 4, v * 7, 5, 7) - .5) * 2; const st = .5 + .5 * Math.sin((v + a * .15) * 44); const k = .45 + a * .35 + b * .2 + st * .08; return [...G(k), a + b * .6 + st * .15, .95]; }, 2.2),
  siding: () => surface(256, (u, v) => { const e = (v * 14) % 1, a = fbm(u * 6, v * 6, 4, 6); const k = .8 + a * .15 - (e < .1 ? .3 : 0) + e * .06; return [k, k, k, e < .1 ? -.4 : -e * .5, .75]; }, .7),
  snow: () => surface(256, (u, v) => { const a = fbm(u * 6, v * 6, 5, 6), g = noise(u * 128, v * 128, 128); return [.86 + a * .12, .9 + a * .1, .97, a * .7 + g * .06, .75 + g * .2]; }, .9),
  paintgrime: () => surface(256, (u, v) => { const a = fbm(u * 5, v * 5, 5, 5), s = noise(u * 220, v * 7, 220); const d = clamp((a - .6) * 5, 0, 1), sc = s > .965 ? 1 : 0; const k = 1 - d * .28 - sc * .15; return [k, k, k, sc * -.12, .8 + d * .9 + sc * .3 - .1]; }, .3),
};
export function surf(name) { return cache[name] ||= defs[name](); }
export function facade(seed, { cols = 6, rows = 8, wall = '#2a2c33', lit = .4, warm = true } = {}) {
  const key = 'f' + seed + wall; if (cache[key]) return cache[key];
  const r = rng(seed), c = canvas(256, 256), e = canvas(256, 256), g = c.getContext('2d'), h = e.getContext('2d');
  g.fillStyle = wall; g.fillRect(0, 0, 256, 256); h.fillStyle = '#000'; h.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() > .5 ? '255,255,255' : '0,0,0'},${r(.05)})`; g.fillRect(r(256), r(256), r(20), r(40)); }
  const cw = 256 / cols, rh = 256 / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = i * cw + cw * .2, y = j * rh + rh * .2, w = cw * .6, hh = rh * .58; const on = r() < lit;
    g.fillStyle = '#0b0d12'; g.fillRect(x - 1, y - 1, w + 2, hh + 2); g.fillStyle = on ? '#caa25e' : '#141a24'; g.fillRect(x, y, w, hh);
    if (on) { const k = r(.35, 1); h.fillStyle = warm || r() < .7 ? `rgb(${255 * k},${175 * k},${85 * k})` : `rgb(${150 * k},${200 * k},${255 * k})`; h.fillRect(x, y, w, hh); h.fillStyle = 'rgba(0,0,0,.5)'; if (r() < .5) h.fillRect(x, y, w, hh * r(.6)); }
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x + w / 2 - .5, y, 1.2, hh);
  }
  return cache[key] = { map: toTex(c), emissiveMap: toTex(e) };
}
export function radial(stops = [[0, 1], [1, 0]]) {
  const key = 'r' + JSON.stringify(stops); if (cache[key]) return cache[key];
  const c = canvas(128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, a] of stops) gr.addColorStop(p, `rgba(255,255,255,${a})`); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return cache[key] = toTex(c, { repeat: false });
}
let leafT; // a spray of small leaves on clear, for tree canopies
export function leafTex() {
  if (leafT) return leafT; const c = canvas(256), g = c.getContext('2d'), r = rng(88); for (let i = 0; i < 210; i++) { const a = r(6.283), d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, k = r(120, 255) | 0, L = r(11, 19); g.save(); g.translate(x, y); g.rotate(r(6.283)); g.fillStyle = `rgb(${k * .92 | 0},${k},${k * .72 | 0})`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -L * .62, L, 0); g.quadraticCurveTo(0, L * .62, -L, 0); g.fill(); g.restore(); }
  return leafT = toTex(c, { repeat: false });
}
export function frondTex() {
  if (cache.frond) return cache.frond; const c = canvas(128, 512), g = c.getContext('2d'), r = rng(9); for (let i = 0; i < 74; i++) for (const s of [-1, 1]) { const y = 500 - i * 6.6, L = Math.sin(Math.min(1, i / 60 + .16) * Math.PI) * 58 + 6, k = 110 + r(90) | 0; g.strokeStyle = `rgb(${k * .8 | 0},${k},${k * .6 | 0})`; g.lineWidth = 4.2; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * L * .6, y - 6, 64 + s * L, y - 30 - r(10)); g.stroke(); }
  g.strokeStyle = '#b5b06a'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 512); g.lineTo(64, 14); g.stroke(); return cache.frond = toTex(c, { repeat: false });
}
export function smokeAtlas() {
  if (cache.smoke) return cache.smoke; const S = 256, c = canvas(S), g = c.getContext('2d'), d = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const qx = x % 128, qy = y % 128, id = (x >> 7) + (y >> 7) * 2; const u = qx / 64 - 1, v = qy / 64 - 1, r = Math.hypot(u, v);
    const n = fbm(qx / 26 + id * 17, qy / 26 + id * 31, 5); const a = clamp((1 - r - (n - .35) * .75) * 2.1, 0, 1) * clamp((1 - r) * 5, 0, 1);
    const i = (y * S + x) * 4, sh = clamp(.55 + n * .55 - v * .2, 0, 1) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = sh; d.data[i + 3] = a * 255;
  }
  g.putImageData(d, 0, 0); return cache.smoke = toTex(c, { srgb: false, repeat: false });
}
export function signTex(text, fg = '#ffb347', bg = '#14100c', w = 512, h = 128, font = '800 92px "Saira Extra Condensed"') {
  const key = 's' + text + fg + bg; if (cache[key]) return cache[key];
  const c = canvas(w, h), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4, w - 50); return cache[key] = toTex(c, { repeat: false });
}
