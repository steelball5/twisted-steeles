import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { surf } from './tex.js';
import { cop, quad, cart, float, couch, dino, flats } from './vehicles2.js';
const M4 = THREE.Matrix4, V = THREE.Vector3;
const clean = g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); n.clearGroups(); return n; };
class Parts {
  constructor() { this.g = {}; this.subs = {}; }
  sub(name, x, y, z) { const q = this.subs[name] = new Parts(); q.at = [x, y, z]; return q; }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s) { const g = clean(geo.clone()); const m = new M4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)); if (s) m.scale(new V(...s)); m.setPosition(x, y, z); g.applyMatrix4(m); (this.g[mat] ||= []).push(g); return this; }
  box(mat, w, h, d, x, y, z, rx, ry, rz, r = .035) { return this.add(mat, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * .45, h * .45, d * .45)), x, y, z, rx, ry, rz); }
  two(mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, r) { this.box(mat, w, h, d, x, y, z, rx, ry, rz, r); return this.box(mat, w, h, d, -x, y, z, rx, -ry, -rz, r); }
  cyl(mat, r1, r2, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 16) { return this.add(mat, new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, rx, ry, rz); }
  build(mats) { const grp = new THREE.Group(); for (const k in this.g) { const m = new THREE.Mesh(mergeGeometries(this.g[k]), mats[k]); m.castShadow = !['glass', 'head', 'tail', 'glowA', 'lens', 'rev', 'sirR', 'sirB', 'jet', 'lampG'].includes(k); m.receiveShadow = true; m.name = k; grp.add(m); } for (const n in this.subs) { const q = this.subs[n].build(mats); q.position.set(...this.subs[n].at); (grp.parts ||= {})[n] = q; grp.add(q); } return grp; }
}
// Extrude a side profile. pts are [z,y] from the front bottom, over the top, to the rear bottom.
function profile(pts, w, { arches = [], yb = .4, bevel = .07, taper, curve = 0 } = {}) {
  const s = new THREE.Shape(); const zR = pts[pts.length - 1][0], zF = pts[0][0]; s.moveTo(zR, yb);
  for (const [z, r, cy] of [...arches].sort((a, b) => a[0] - b[0])) { const dy = Math.max(0, yb - cy), hx = Math.sqrt(Math.max(0, r * r - dy * dy)), a = Math.asin(Math.min(1, dy / r)); s.lineTo(z - hx, yb); s.absarc(z, cy, r, Math.PI - a, a, true); }
  s.lineTo(zF, yb); for (const p of pts) s.lineTo(p[0], p[1]); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .7, bevelOffset: -bevel * .7, bevelSegments: 3, curveSegments: 14, steps: 6 });
  g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(-Math.PI / 2);
  const p = g.attributes.position; if (taper || curve) { for (let i = 0; i < p.count; i++) { let x = p.getX(i); const y = p.getY(i), z = p.getZ(i); if (taper) x *= taper(y, z); p.setX(i, x); } g.computeVertexNormals(); }
  return g;
}
const KEY = m => { const o = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { o && o.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ float kz=max(normal.z*.86+normal.y*.42,0.),rm=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.)*smoothstep(.15,.95,normal.y);outgoingLight+=(diffuseColor.rgb*kz*kz+.03*pow(kz,14.))*smK[0].y+smR[0].rgb*rm*smK[0].z;}\n#include <opaque_fragment>`); }; const k = m.customProgramCacheKey; m.customProgramCacheKey = () => (o ? 'p' : 'q') + 'key'; return m; };
const paintU = 'uniform vec4 uSe;uniform vec4 uSy;uniform vec3 uAcc;uniform float uPat;uniform float uBurn;varying vec3 vO;varying vec3 vON;';
export function makeMats(paint, accent, pattern) {
  const gr = surf('paintgrime'), dk = new THREE.Color(paint), dark = dk.r + dk.g + dk.b < .06; const u = { uAcc: { value: new THREE.Color(accent) }, uPat: { value: pattern }, uBurn: { value: 0 }, uSe: { value: new THREE.Vector4(99, 99, 99, 99) }, uSy: { value: new THREE.Vector4(0, 0, 0, 1) } };
  const P = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(paint).lerp(new THREE.Color(0xc8d4ea), dark ? .004 : .03), metalness: dark ? .05 : .22, roughness: dark ? .5 : .36, clearcoat: 1, clearcoatRoughness: .05, map: gr.map, envMapIntensity: 1.9, specularIntensity: dark ? .25 : 1 }); if (dark) P.clearcoat = .5;
  P.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec3 vO;varying vec3 vON;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vON=normal;');
    s.fragmentShader = paintU + '\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    float st=0.;float ax=abs(vO.x);
    if(uPat>.5&&uPat<1.5){st=smoothstep(.40,.385,ax)*smoothstep(.10,.115,ax)*step(.3,vON.y);}
    else if(uPat<2.5&&uPat>1.5){st=smoothstep(1.0,.985,vO.y+.10*sin(vO.z*.55+.4))*step(.0,vO.y);}
    else if(uPat<3.5&&uPat>2.5){float k=vO.y-(.92+.12*vO.z);st=smoothstep(.10,.085,abs(k))*step(ax*.0+.2,abs(vON.x));st=max(st,smoothstep(.03,.02,abs(k+.17))*step(.2,abs(vON.x)));}
    else if(uPat>3.5){st=step(.5,fract((vO.y+vO.z)*.9))*step(vO.y,1.1)*step(.3,abs(vON.x)+abs(vON.z));}
    diffuseColor.rgb=mix(diffuseColor.rgb,uAcc*(.7+.3*diffuseColor.rgb/max(diffuse,vec3(.02))),st);
    float sm=0.;if(abs(vON.x)>.6&&vO.y>uSy.x&&vO.y<uSy.y){float w=max(fwidth(vO.z),.007);vec4 e=abs(vec4(vO.z)-uSe);sm=smoothstep(w*1.6,w*.5,min(min(e.x,e.y),min(e.z,e.w)));}if(abs(vON.x)>.6){sm=max(sm,smoothstep(.016,.006,abs(vO.y-uSy.z))*.55*step(uSy.x,uSy.z));}diffuseColor.rgb*=1.-sm*.82;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.17,.14),smoothstep(uSy.x+.24,uSy.x-.05,vO.y)*.24*uSy.w);float bn=fract(sin(dot(floor(vO*9.),vec3(12.9,78.2,37.7)))*43758.5);float bb=smoothstep(1.-uBurn,1.3-uBurn,bn*.45+.55*(.5+.5*sin(vO.x*3.1+vO.z*2.3+sin(vO.y*5.))));diffuseColor.rgb*=mix(1.,.12,bb);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,bb);').replace('#include <clearcoat_pars_fragment>', '#include <clearcoat_pars_fragment>'); };
  KEY(P);
  return { u, paint: P, accent: new THREE.MeshPhysicalMaterial({ color: accent, metalness: .4, roughness: .4, clearcoat: .7 }), trim: KEY(new THREE.MeshStandardMaterial({ color: 0x24262b, metalness: .3, roughness: .48, envMapIntensity: 2 })), chrome: new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 1, roughness: .16, envMapIntensity: 2.4 }), lens: new THREE.MeshPhysicalMaterial({ color: 0x5a0a08, roughness: .12, clearcoat: 1, emissive: 0x300200, envMapIntensity: 2 }), rev: new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: .2, emissive: 0x555555 }), steel: new THREE.MeshStandardMaterial({ color: 0x7b8189, metalness: .8, roughness: .4, envMapIntensity: 2.2 }), glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0d12, metalness: .6, roughness: .06, clearcoat: 1, envMapIntensity: 2.6 }), head: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.8) }), tail: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, .12, .07) }), glowA: new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(3.2).addScalar(.1) }), rubber: new THREE.MeshStandardMaterial({ color: 0x0f0f11, roughness: .92 }), wood: new THREE.MeshStandardMaterial({ ...surf('wood'), color: 0xb58a5e }), fur: new THREE.MeshStandardMaterial({ color: 0x9c6b3c, roughness: 1 }) };
}
function wheelGeo(r, w) {
  const t = new Parts(); const prof = [[r * .62, -w / 2], [r * .9, -w / 2], [r * .985, -w * .4], [r, -w * .25], [r, w * .25], [r * .985, w * .4], [r * .9, w / 2], [r * .62, w / 2]].map(p => new THREE.Vector2(...p));
  t.add('rubber', new THREE.LatheGeometry(prof, 28), 0, 0, 0, 0, 0, Math.PI / 2);
  const kn = 18; for (let i = 0; i < kn; i++) { const a = i / kn * Math.PI * 2; for (const s of [-1, 1]) t.add('rubber', new THREE.BoxGeometry(w * .42, r * .09, r * .17), s * w * .27, Math.cos(a + s * .09) * r * 1.0, Math.sin(a + s * .09) * r * 1.0, a + s * .09); }
  t.cyl('trim', r * .63, r * .63, w * .5, 0, 0, 0, 0, 0, Math.PI / 2, 20);
  for (const s of [-1, 1]) { t.add('chrome', new THREE.TorusGeometry(r * .6, r * .045, 8, 28), s * w * .46, 0, 0, 0, Math.PI / 2); t.cyl('chrome', r * .14, r * .17, w * .16, s * w * .42, 0, 0, 0, 0, Math.PI / 2, 12); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; t.add('chrome', new RoundedBoxGeometry(w * .1, r * .48, r * .15, 1, .01), s * w * .38, Math.cos(a) * r * .36, Math.sin(a) * r * .36, a); } }
  return t;
}
function guns(p, y, z, x) { for (const s of [-1, 1]) { p.box('trim', .2, .2, .62, s * x, y, z - .2); p.cyl('steel', .055, .055, .8, s * x, y, z + .4, Math.PI / 2); p.cyl('trim', .085, .085, .16, s * x, y, z + .74, Math.PI / 2); } }
function armor(p, L, W, y) { // side skirt plates + bolts
  for (const s of [-1, 1]) { p.box('steel', .07, .26, L * .3, s * (W / 2 + .02), y, 0, 0, 0, s * .12); for (let i = -2; i <= 2; i++) p.cyl('trim', .03, .03, .04, s * (W / 2 + .07), y + .05, i * L * .06, 0, 0, Math.PI / 2, 6); } }
function pickup(p, o) {
  const L = o.hd ? 5.9 : 5.6, W = 2.08, f = o.lift || 0, wr = o.bigwheel ? .66 : .52, cy = wr, yb = .52 + f, hood = 1.24 + f + (o.hd ? .07 : 0), F = L / 2, R = -L / 2, zf = F - .98, zr = R + 1.12, ar = wr + .11;
  const cabF = .95, cabR = o.crew ? -1.0 : -.55, roof = 2.0 + f;
  const tap = y => 1 - Math.max(0, y - (hood - .15)) * .12;
  p.add('paint', profile([[F, yb + .1], [F + .02, hood - .22], [F - .1, hood - .03], [cabF + .3, hood + .06], [cabF + .3, hood + .06], [cabR - .1, hood + .06], [cabR - .12, hood + .02], [R + .02, hood + .02], [R, yb + .1]], W, { arches: [[zf, ar, cy + f * .55], [zr, ar, cy + f * .55]], yb, taper: tap }));
  p.add('glass', profile([[cabF + .3, hood], [cabF - .42, roof - .05], [cabR + .02, roof - .04], [cabR - .1, hood]], W - .2, { yb: hood - .05, bevel: .06, taper: y => 1 - Math.max(0, y - hood) * .2 }));
  p.add('paint', profile([[cabF - .36, roof - .07], [cabF - .52, roof + .02], [cabR + .1, roof + .03], [cabR + .0, roof - .07]], W - .34, { yb: roof - .08, bevel: .05 }));
  for (const z of [o.crew ? -.05 : 99, cabR + .06]) if (z < 9) p.two('paint', .06, .66, .13, W / 2 - .165, hood + .33, z, 0, 0, .19);
  p.two('paint', .07, .82, .09, W / 2 - .17, hood + .35, cabF - .08, -.76, 0, .19);
  // bed: dark well + rails
  const bz = (cabR - .15 + R) / 2, bl = cabR - .2 - R - .15; p.box('trim', W - .3, .06, bl, 0, hood + .055, bz); p.two('paint', .13, .16, bl + .05, W / 2 - .1, hood + .09, bz); p.box('paint', W - .14, .16, .11, 0, hood + .09, R + .08);
  front(p, F, W, yb, hood, f, o); tailgate(p, R, W, yb, hood); flares(p, W, [[zf, ar, cy + f * .55], [zr, ar, cy + f * .55]]); p.two('trim', .05, .12, L * .36, W / 2 + .06, yb - .06, 0); mirrors(p, W, hood, cabF);
  p.two('trim', .1, .12, L * .3, W / 2 - .3, yb - .05, 0);
  if (o.rack) { for (const z of [cabR - .35, R + .35]) { p.two('steel', .07, .85, .07, W / 2 - .14, hood + .5, z); p.box('steel', W - .2, .07, .07, 0, hood + .93, z); } p.two('steel', .07, .07, 3.4, W / 2 - .2, hood + .97, (cabR + R) / 2 + .55); for (let i = 0; i < 3; i++) p.cyl('chrome', .035, .035, 3.1, -.2 + i * .2, hood + 1.04, (cabR + R) / 2 + .55, Math.PI / 2, 0, 0, 8);
    p.two('accent', .36, .42, bl * .8, W / 2 - .3, hood + .26, bz); for (const s of [-1, 1]) { p.cyl('steel', .05, .07, .7, s * .4, hood + .45, bz); for (let i = 0; i < 4; i++) p.cyl('glowA', .13 - i * .012, .13 - i * .012, .035, s * .4, hood + .3 + i * .14, bz); } }
  if (o.smoker) { p.cyl('trim', .47, .47, 1.55, 0, hood + .52, bz, Math.PI / 2, 0, 0, 22); p.cyl('steel', .49, .49, .06, 0, hood + .52, bz + .5, Math.PI / 2, 0, 0, 22); p.cyl('steel', .49, .49, .06, 0, hood + .52, bz - .5, Math.PI / 2, 0, 0, 22); p.cyl('trim', .1, .1, 1.1, .3, hood + 1.3, bz + .55); p.cyl('steel', .15, .12, .1, .3, hood + 1.85, bz + .55); p.box('glowA', .5, .1, .03, 0, hood + .4, R + .23); p.box('steel', .7, .4, .5, 0, hood + .25, R + .3); }
  if (o.lightbar) { p.box('trim', 1.3, .13, .14, 0, roof + .12, cabF - .55); for (let i = 0; i < 6; i++) p.box('head', .15, .08, .03, -.5 + i * .2, roof + .12, cabF - .47); for (const s of [-1, 1]) { p.cyl('chrome', .06, .06, 1.35, s * (W / 2 - .25), hood + .6, cabR - .3); p.box('accent', .12, .5, .12, s * .55, yb - .28, zf, .5); p.box('accent', .12, .5, .12, s * .55, yb - .28, zr, -.5); } p.box('trim', .5, .22, L * .5, 0, yb - .16, 0); }
  armor(p, L, W, yb + .22); guns(p, hood + .13, F - .95, W * .33); handles(p, W, hood - .13, o.crew ? [.08, -.86] : [-.4]); p.two('steel', .16, .06, 2.2, W / 2 + .06, yb - .02, -.05); return { L, W, wr, ww: o.bigwheel ? .46 : .36, zf, zr, tx: W / 2 - .13, top: roof, fy: yb, se: o.crew ? [cabF + .12, -.02, cabR + .02, cabR - .16] : [cabF + .12, cabR + .02, cabR - .16, 99], sy: [yb + .1, hood + .1, (yb + hood) / 2 + .1, 1], pl: [yb + .08, R - .245] };
}
function flares(p, W, A) { for (const [z, r, y] of A) for (const s of [-1, 1]) p.add('trim', new THREE.TorusGeometry(r + .015, .055, 6, 20, Math.PI), s * (W / 2 - .015), y, z, 0, Math.PI / 2, 0); }
function lamps(p, x, y, z, w, h) { p.two('trim', w + .05, h + .05, .06, x, y, z); p.two('lens', w, h, .05, x, y, z - .025); p.two('tail', w * .34, h * .84, .03, x + w * .22, y, z - .05); p.two('tail', w * .8, .035, .03, x, y + h * .42, z - .05); p.two('rev', w * .42, h * .2, .03, x - w * .12, y - h * .2, z - .048); }
function bumper(p, R, W, y) { p.box('chrome', W * .99, .2, .2, 0, y, R - .12, 0, 0, 0, .05); p.box('trim', W * .52, .05, .22, 0, y + .11, R - .13); p.box('trim', .5, .15, .03, 0, y + .01, R - .225); p.two('trim', .22, .09, .03, W * .36, y + .01, R - .225); p.box('steel', .13, .13, .3, 0, y - .17, R - .12); for (const s of [-1, 1]) { p.cyl('chrome', .065, .065, .34, s * W * .34, y - .17, R - .08, Math.PI / 2); p.cyl('trim', .05, .05, .02, s * W * .34, y - .17, R - .255, Math.PI / 2); } }
function tailgate(p, R, W, yb, hood) { const h = hood - yb - .3, y = yb + .2 + h / 2; p.box('paint', W - .52, h, .05, 0, y + .02, R - .03, 0, 0, 0, .03); p.box('paint', W - .8, h * .42, .05, 0, y - h * .16, R - .055, 0, 0, 0, .04); p.box('chrome', W - .56, .035, .03, 0, y + h * .14, R - .065); p.box('trim', .34, .1, .04, 0, y + h * .32, R - .06); p.box('paint', W - .3, .07, .16, 0, hood + .06, R - .02, .2); lamps(p, W / 2 - .15, hood - .3, R - .02, .2, .46); bumper(p, R, W, yb + .06); p.box('tail', .3, .035, .03, 0, hood + .02, R - .1); }
function hatch(p, R, W, yb, hood, roof, c) { p.box('paint', W - .5, hood - yb - .3, .05, 0, (hood + yb) / 2 + .04, R - .02, 0, 0, 0, .03); p.box('chrome', W * .46, .045, .04, 0, hood - .12, R - .055); if (c) { lamps(p, W / 2 - .2, hood - .14, R - .02, .32, .2); p.box('tail', W * .6, .025, .03, 0, hood - .04, R - .03); } else lamps(p, W / 2 - .13, hood + .02, R - .02, .15, .62); bumper(p, R, W, yb + .06); p.box('paint', W * .62, .05, .3, 0, roof + .02, R + (c ? .32 : .14), .12); p.box('tail', .34, .03, .03, 0, roof - .02, R + (c ? .17 : .0)); p.box('trim', .5, .025, .04, .1, hood + .16, R + .02, 0, 0, .35); }
function handles(p, W, y, zs) { for (const z of zs) p.two('chrome', .035, .045, .2, W / 2 + .012, y, z); }
function mirrors(p, W, hood, z) { p.two('trim', .22, .22, .1, W / 2 + .1, hood + .22, z - .02, 0, .2); }
function front(p, F, W, yb, hood, f, o) {
  const gy = (yb + hood) / 2 + .06, gh = hood - yb - .26; p.box('trim', W * .62, gh, .07, 0, gy, F + .02); const bars = o.compact ? 3 : 4; for (let i = 0; i < bars; i++) p.box('chrome', W * .58, .032, .05, 0, gy - gh * .38 + i * gh * .76 / (bars - 1), F + .055);
  p.two('head', .27, .11, .05, W / 2 - .2, gy + gh * .3, F + .03, 0, -.1); p.two('head', .2, .035, .05, W / 2 - .19, gy + .02, F + .04); p.two('glowA', .09, .06, .04, W / 2 - .22, gy - gh * .3, F + .04);
  p.box('steel', W * 1.02, .22, .24, 0, yb + .06, F + .12, .15); for (let i = -2; i <= 2; i++) p.add('steel', new THREE.ConeGeometry(.07, .34, 8), i * W * .2, yb + .06, F + .38, Math.PI / 2); p.two('steel', .07, gh + .3, .07, W * .28, gy - .02, F + .2); p.box('steel', W * .63, .07, .07, 0, gy + gh * .5 + .06, F + .2);
}
function suv(p, o) {
  const L = o.len, c = o.compact, W = c ? 1.9 : 2.06, yb = c ? .42 : .5, wr = c ? .43 : .52, hood = c ? 1.1 : 1.26, roof = c ? 1.72 : 2.0, F = L / 2, R = -L / 2, zf = F - (c ? .82 : .96), zr = R + (c ? .84 : 1.05), cF = F - (c ? 1.25 : 1.55), ar = wr + .1;
  p.add('paint', profile([[F, yb + .12], [F + .02, hood - .24], [F - .14, hood - .04], [cF + .1, hood + .07], [R + .06, hood + .09], [R - .02, hood - .2], [R, yb + .1]], W, { arches: [[zf, ar, wr], [zr, ar, wr]], yb, taper: y => 1 - Math.max(0, y - hood + .1) * .1 }));
  p.add('glass', profile([[cF + .1, hood], [cF - .68, roof - .06], [R + (c ? .5 : .22), roof - .05], [R + .07, hood + .02]], W - .16, { yb: hood - .03, bevel: .06, taper: y => 1 - Math.max(0, y - hood) * .2 }));
  p.add('paint', profile([[cF - .6, roof - .07], [cF - .76, roof + .03], [R + (c ? .5 : .3), roof + .02], [R + (c ? .2 : .1), roof - .07]], W - .3, { yb: roof - .08, bevel: .05 }));
  const ps = c ? [.0, R + 1.05] : [L * .02, R + 1.75, R + .5]; for (const z of ps) p.two('paint', .06, roof - hood + .02, .13, W / 2 - .135, (roof + hood) / 2, z, 0, 0, .19); p.two('paint', .07, .92, .09, W / 2 - .15, (roof + hood) / 2, cF - .3, -.86, 0, .18);
  p.two('chrome', .05, .05, L * .5, W * .36, roof + .09, -.35); front(p, F, W, yb, hood, 0, o); hatch(p, R, W, yb, hood, roof, c); flares(p, W, [[zf, ar, wr], [zr, ar, wr]]); mirrors(p, W, hood, cF - .1); p.two('trim', .16, .07, L * .38, W / 2 + .03, yb - .04, 0);
  if (o.id === 'sierra') { for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { p.box('trim', .8, .5, .5, s * .43, roof + .33, -.3 - i * 1.2); p.cyl('steel', .2, .2, .05, s * .43, roof + .33, -.04 - i * 1.2, Math.PI / 2, 0, 0, 20); p.add('glowA', new THREE.TorusGeometry(.2, .022, 8, 24), s * .43, roof + .33, -.02 - i * 1.2); p.add('trim', new THREE.SphereGeometry(.09, 10, 8), s * .43, roof + .33, -.03 - i * 1.2); } }
  if (o.id === 'tux') { for (const s of [-1, 1]) p.add('accent', new THREE.ConeGeometry(.2, .42, 4), s * .22, hood + .2, F - .5, 0, 0, s * Math.PI / 2); p.box('glowA', .13, .17, .17, 0, hood + .2, F - .5); }
  if (c) { p.box('trim', 1.15, .06, 1.3, 0, roof + .14, -.45); for (let i = 0; i < 4; i++) { const x = i % 2 ? .3 : -.3, z = i < 2 ? -.15 : -.8; p.cyl('accent', .24, .2, .15, x, roof + .25, z); p.cyl('chrome', .25, .25, .025, x, roof + .335, z); } }
  armor(p, L, W, yb + .2); guns(p, hood + .13, F - .85, W * .32); handles(p, W, hood - .12, c ? [-.05, R + 1.15] : [L * .02 + .12, R + 1.9]); return { L, W, wr, ww: c ? .3 : .36, zf, zr, tx: W / 2 - .12, top: roof, fy: yb, se: c ? [cF - .1, .02, R + 1.05, 99] : [cF - .1, L * .02, R + 1.72, 99], sy: [yb + .1, hood + .06, (yb + hood) / 2 + .08, 1], pl: [yb + .08, R - .245] };
}
function bus(p) {
  const L = 5.7, W = 2.25, yb = .55, wr = .55, F = L / 2, R = -L / 2, zf = F - .8, zr = R + 1.2;
  p.add('paint', profile([[F, yb + .1], [F + .02, 1.25], [F - .1, 1.42], [F - .95, 1.5], [F - 1.2, 2.55], [F - 1.45, 2.72], [R + .2, 2.72], [R, 2.55], [R, yb + .1]], W, { arches: [[zf, .66, wr], [zr, .66, wr]], yb, bevel: .1 }));
  p.box('glass', W * .84, .82, .06, 0, 2.02, F - 1.06, -.23); for (let i = 0; i < 4; i++) p.two('glass', .05, .56, .72, W / 2 - .0, 2.1, 1.0 - i * .9); p.box('glass', W * .7, .6, .05, 0, 2.1, R - .01);
  for (const y of [1.55, 1.2]) p.two('trim', .05, .07, L - 1.2, W / 2 + .01, y, -.4); front(p, F, W * .94, yb, 1.42, 0, {}); for (const s of [-1, 1]) for (const e of [F - 1.35, R + .05]) p.cyl('tail', .1, .1, .06, s * .8, 2.6, e, Math.PI / 2); p.box('tail', .3, .3, .04, W / 2 + .1, 1.75, 1.45); p.two('tail', .16, .26, .05, W / 2 - .2, 1.3, R - .02);
  p.box('steel', W, .2, .22, 0, yb + .05, R - .1); p.cyl('trim', .3, .36, .5, 0, 2.95, -.4); p.cyl('accent', .2, .2, 1, 0, 3.05, .1, Math.PI / 2); armor(p, L, W, yb + .2); guns(p, 1.62, F - .8, W * .3); return { L, W, wr, ww: .36, zf, zr, tx: W / 2 - .14, top: 2.72, fy: yb };
}
function hyper(p) {
  const L = 4.7, W = 2.1, yb = .22, wr = .42, F = L / 2, R = -L / 2, zf = F - .95, zr = R + .92;
  p.add('paint', profile([[F, yb + .06], [F + .02, .46], [F - .9, .8], [F - 1.35, .86], [.1, .9], [R + .5, .98], [R, .9], [R + .06, yb + .16]], W, { arches: [[zf, .5, wr], [zr, .52, wr + .01]], yb, bevel: .1, taper: (y, z) => 1 - Math.max(0, y - .5) * .28 - (Math.abs(z) < .8 ? .06 : 0) }));
  p.add('glass', profile([[F - 1.25, .84], [.1, 1.24], [-.55, 1.26], [R + .55, .95]], W * .66, { yb: .8, bevel: .12, taper: y => 1 - Math.max(0, y - .85) * .75 }));
  p.two('head', .42, .035, .05, W / 2 - .38, .56, F - .13, -.3, -.25); p.box('tail', W * .8, .04, .05, 0, .82, R - .02); p.box('trim', W * .85, .22, .1, 0, .45, R - .01); p.box('trim', W * 1.02, .05, .5, 0, .23, F - .1); p.box('trim', W * .98, .05, .42, 0, 1.3, R + .25, -.12); p.two('trim', .05, .4, .3, .62, 1.1, R + .28); p.two('glowA', .03, .03, L * .42, W / 2 - .06, .3, 0);
  for (let i = 0; i < 4; i++) p.box('glowA', .5 - i * .07, .03, .05, 0, 1.12 - i * .055, R + .95 - i * .12); p.box('steel', W * .9, .1, .16, 0, .3, F + .08); guns(p, .72, F - .75, W * .3); return { L, W, wr, ww: .36, zf, zr, tx: W / 2 - .14, top: 1.26, fy: yb };
}
function buggy(p) {
  const L = 4.1, W = 2.1, wr = .56, F = L / 2, R = -L / 2, zf = F - .62, zr = R + .72;
  p.add('paint', profile([[F - .1, .62], [F, .78], [F - .5, 1.0], [.75, 1.12], [.5, .85], [-.75, .85], [-.95, 1.2], [R + .3, 1.12], [R + .1, .8]], 1.15, { yb: .5, bevel: .1 }));
  const tube = (a, b, r = .045, m = 'steel') => { const A = new V(...a), B = new V(...b), d = B.clone().sub(A), g = clean(new THREE.CylinderGeometry(r, r, d.length(), 8)); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); (p.g[m] ||= []).push(g); };
  for (const s of [-1, 1]) { tube([s * .6, 1.05, .85], [s * .52, 1.85, .3]); tube([s * .52, 1.85, .3], [s * .52, 1.85, -.8]); tube([s * .52, 1.85, -.8], [s * .58, .95, R + .2]); tube([s * .52, 1.85, -.35], [s * .62, .7, -.6]); tube([s * .4, .7, zf], [s * .95, wr, zf], .05); tube([s * .4, .75, zr], [s * .95, wr, zr], .06); tube([s * .7, .6, .9], [s * .7, .6, -.9]); p.cyl('accent', .07, .07, .6, s * .6, .95, zf, 0, 0, s * .5); }
  tube([-.52, 1.85, .3], [.52, 1.85, .3]); tube([-.52, 1.85, -.8], [.52, 1.85, -.8]); tube([-.52, 1.85, .3], [.52, 1.85, -.8], .03); p.box('trim', .5, .7, .16, -.3, 1.1, -.62, -.15); p.box('trim', .5, .5, .16, .3, 1, -.62, -.15);
  // Moose, co-pilot
  p.add('fur', new THREE.SphereGeometry(.24, 14, 10), .3, 1.2, -.35, 0, 0, 0, [1, 1.2, .9]); p.add('fur', new THREE.SphereGeometry(.17, 14, 10), .3, 1.56, -.2); p.box('fur', .15, .12, .2, .3, 1.52, -.03); p.add('trim', new THREE.SphereGeometry(.035, 8, 6), .3, 1.56, .08); p.two('fur', .05, .16, .1, .15, 1.62, -.22); p.box('fur', .05, .16, .1, .45, 1.62, -.22);
  p.add('accent', new THREE.SphereGeometry(.17, 14, 10), -.3, 1.62, -.4); p.box('trim', .36, .5, .28, -.3, 1.2, -.42);
  for (const s of [-1, 1]) { p.cyl('chrome', .05, .05, .8, s * .3, 1.2, R + .25, -.7); p.cyl('head', .11, .11, .05, s * .35, 1.0, F - .3, Math.PI / 2); p.cyl('trim', .13, .13, .1, s * .35, 1.0, F - .36, Math.PI / 2); } p.box('steel', .7, .42, .6, 0, 1.0, R + .4); p.two('tail', .1, .1, .05, .42, 1.0, R + .06); for (let i = 0; i < 4; i++) p.cyl('head', .07, .07, .04, -.36 + i * .24, 1.93, .36, Math.PI / 2); tube([-.8, .6, F + .1], [.8, .6, F + .1], .07); tube([-.5, .6, F + .1], [-.3, .7, F - .3]); tube([.5, .6, F + .1], [.3, .7, F - .3]); guns(p, 1.12, F - 1, .5); return { L, W: 2.2, wr, ww: .42, zf, zr, tx: .95, top: 1.85, fy: .5 };
}
function boss(p) {
  const L = 9.4, W = 3.5, F = L / 2, R = -L / 2, yb = 1.0, wr = .98;
  p.add('paint', profile([[F, yb], [F + .1, 2.0], [F - .4, 2.5], [F - 1.5, 2.7], [F - 2.1, 3.9], [F - 3.6, 4.0], [F - 3.7, 2.2], [R + .1, 2.2], [R, yb]], W, { arches: [[F - 1.7, 1.12, wr], [R + 3.5, 1.12, wr], [R + 1.4, 1.12, wr]], yb: yb - .1, bevel: .14 }));
  p.box('glowA', W * .8, .26, .06, 0, 3.35, F - 1.73, -.42); p.box('trim', W * .86, 1.0, .1, 0, 1.75, F + .1); for (let i = 0; i < 6; i++) p.box('glowA', .12, .8, .06, -1.1 + i * .44, 1.75, F + .17); p.box('steel', W * 1.15, .5, .5, 0, 1.05, F + .35, .2); for (let i = -3; i <= 3; i++) p.add('steel', new THREE.ConeGeometry(.16, .95, 8), i * .52, 1.05, F + 1.0, Math.PI / 2);
  for (const z of [-.6, -2.4, -4]) for (const s of [-1, 1]) { p.cyl('steel', .6, .7, 1.3, s * .85, 2.9, z, 0, 0, 0, 18); p.cyl('trim', .12, .2, 1.1, s * .85, 4.0, z); for (let i = 0; i < 4; i++) p.cyl('accent', .3 - i * .04, .3 - i * .04, .08, s * .85, 3.7 + i * .22, z); p.add('glowA', new THREE.SphereGeometry(.17, 12, 8), s * .85, 4.65, z); }
  p.cyl('steel', .06, .16, 4.2, 0, 5.2, -1.5, 0, 0, 0, 8); p.add('glowA', new THREE.SphereGeometry(.24, 12, 8), 0, 7.35, -1.5); for (let i = 0; i < 4; i++) p.box('steel', 1.9 - i * .35, .06, .06, 0, 4.3 + i * .75, -1.5); p.two('chrome', .24, 3, .24, W / 2 - .25, 3.6, F - 3.9); p.two('tail', .4, .3, .06, 1.2, 1.6, R - .03); p.two('head', .5, .12, .06, 1.2, 2.3, F - .08, -.3);
  for (const s of [-1, 1]) { p.cyl('trim', .18, .18, 2, s * 1.35, 4.15, F - 2.4, Math.PI / 2); p.cyl('steel', .12, .12, .6, s * 1.35, 4.15, F - 1.2, Math.PI / 2); }
  return { L, W, wr, ww: .7, zf: F - 1.7, zr: R + 1.4, extra: [R + 3.5], tx: W / 2 - .22, top: 4, fy: yb };
}
const H = { profile, front, lamps, bumper, flares, handles };
const builders = { pickup, suv, bus, hyper, buggy, boss, cop: p => cop(p, H), quad: p => quad(p, H), cart: p => cart(p, H), float: p => float(p, H), couch: p => couch(p, H), dino: p => dino(p, H) };
export function buildVehicle(d) {
  const mats = Object.assign(makeMats(d.paint, d.accent, d.pattern), flats()), p = new Parts(); const dim = builders[d.kind](p, { ...d.opt, id: d.id });
  if (dim.se) { mats.u.uSe.value.set(...dim.se); mats.u.uSy.value.set(...dim.sy); } const root = new THREE.Group(), body = p.build(mats); root.add(body); if (dim.pl) { const pm = new THREE.Mesh(new THREE.PlaneGeometry(.46, .22), new THREE.MeshStandardMaterial({ map: signTex(d.plate || d.id.toUpperCase(), '#1d3f78', '#f4f6f4'), emissive: 0xffffff, emissiveMap: signTex(d.plate || d.id.toUpperCase(), '#1d3f78', '#f4f6f4'), emissiveIntensity: .35, roughness: .5 })); pm.position.set(0, dim.pl[0], dim.pl[1]); pm.rotation.y = Math.PI; body.add(pm); } const bl = new THREE.Mesh(new THREE.PlaneGeometry(dim.W * 1.5, dim.L * 1.22), new THREE.MeshBasicMaterial({ map: glowTex2(), color: 0, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); bl.rotation.x = -Math.PI / 2; bl.position.y = .05; bl.renderOrder = 2; root.add(bl); const wg = wheelGeo(dim.wr, dim.ww), wheels = [];
  const wb = wg.build(mats); for (const z of [dim.zf, ...(dim.extra || []), dim.zr]) for (const s of [-1, 1]) { const piv = new THREE.Group(), w = wb.clone(); piv.add(w); piv.position.set(s * dim.tx, dim.wr, z); root.add(piv); wheels.push({ piv, spin: w, front: z === dim.zf, y: dim.wr }); }
  const ug = new THREE.Mesh(new THREE.PlaneGeometry(dim.W * 1.7, dim.L * 1.15), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(d.accent).multiplyScalar(.5), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 })); ug.rotation.x = -Math.PI / 2; ug.position.y = .07; ug.renderOrder = 3; root.add(ug);
  const parts = body.parts || {}; return { root, body, wheels, mats, dim, glow: ug, blob: bl, tick: dim.tick && ((c, t) => dim.tick(c, parts, t, wheels)) };
}
import { radial, signTex } from './tex.js';
const glowTex2 = () => radial([[0, 1], [.45, .92], [.7, .5], [1, 0]]);
const glowTex = () => radial([[0, .9], [.5, .45], [1, 0]]);
