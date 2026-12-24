import * as THREE from 'three';
import { smokeAtlas, radial } from './tex.js';
import { rnd, clamp, pick, TAU } from './util.js';
const V = THREE.Vector3;
class Particles {
  constructor(scene, cap, additive) {
    this.cap = cap; this.n = 0; const f = k => new Float32Array(cap * k);
    this.p = f(3); this.v = f(3); this.c = f(4); this.s = f(4); // size, rot, stretch, atlas
    this.life = f(1); this.max = f(1); this.grow = f(1); this.grav = f(1); this.drag = f(1); this.a0 = f(1); this.spin = f(1); this.cool = f(1);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (name, arr, k) => { const a = new THREE.InstancedBufferAttribute(arr, k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.attrs = [at('iP', this.p, 3), at('iV', this.v, 3), at('iC', this.c, 4), at('iS', this.s, 4)]; g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: smokeAtlas() } },
      vertexShader: `attribute vec3 iP,iV;attribute vec4 iC,iS;varying vec2 vU;varying vec4 vC;varying float vS;varying float vA;
      void main(){vC=iC;vC.a*=smoothstep(1.,6.5,-(viewMatrix*vec4(iP,1.)).z);vS=iS.z;vA=iS.w;vU=position.xy;vec4 mv=viewMatrix*vec4(iP,1.);vec2 q=position.xy*iS.x;
      if(iS.z>0.){vec3 vv=(viewMatrix*vec4(iV,0.)).xyz;vec2 d=vv.xy;float l=length(d);d=l>.001?d/l:vec2(0.,1.);float len=iS.x+l*iS.z;q=d*position.y*len+vec2(d.y,-d.x)*position.x*iS.x;}
      else{float c=cos(iS.y),s=sin(iS.y);q=mat2(c,s,-s,c)*q;}
      mv.xy+=q;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform sampler2D map;varying vec2 vU;varying vec4 vC;varying float vS;varying float vA;
      void main(){float r=length(vU);float a;vec3 col=vC.rgb;
      if(vS>0.){a=pow(max(0.,1.-r),1.5);}else if(vA<0.){a=pow(max(0.,1.-r),2.2);}
      else{vec2 o=vec2(mod(vA,2.),floor(vA/2.))*.5;vec4 t=texture2D(map,o+(vU*.5+.5)*.5);a=t.a;col*=t.r;}
      a*=vC.a;if(a<.004)discard;gl_FragColor=vec4(col,a);}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 12 : 10; scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, r, g, b, a, size, life, { grow = 0, grav = 0, drag = 0, stretch = 0, spin = 0, soft = false, cool = 0 } = {}) {
    let i = this.n; if (i >= this.cap) i = (Math.random() * this.cap) | 0; else this.n++;
    const i3 = i * 3, i4 = i * 4; this.p[i3] = x; this.p[i3 + 1] = y; this.p[i3 + 2] = z; this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    this.c[i4] = r; this.c[i4 + 1] = g; this.c[i4 + 2] = b; this.c[i4 + 3] = a; this.a0[i] = a; this.s[i4] = size; this.s[i4 + 1] = rnd(TAU); this.s[i4 + 2] = stretch; this.s[i4 + 3] = soft ? -1 : (Math.random() * 4) | 0;
    this.life[i] = this.max[i] = life; this.grow[i] = grow; this.grav[i] = grav; this.drag[i] = drag; this.spin[i] = spin; this.cool[i] = cool;
  }
  mv(a, k, i, j) { for (let q = 0; q < k; q++) a[i * k + q] = a[j * k + q]; }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { const j = --this.n; if (i !== j) { this.mv(this.p, 3, i, j); this.mv(this.v, 3, i, j); this.mv(this.c, 4, i, j); this.mv(this.s, 4, i, j); for (const a of [this.life, this.max, this.grow, this.grav, this.drag, this.a0, this.spin, this.cool]) a[i] = a[j]; } i--; continue; }
      const i3 = i * 3, i4 = i * 4, d = Math.exp(-this.drag[i] * dt); this.v[i3] *= d; this.v[i3 + 1] = this.v[i3 + 1] * d - this.grav[i] * dt; this.v[i3 + 2] *= d;
      this.p[i3] += this.v[i3] * dt; this.p[i3 + 1] += this.v[i3 + 1] * dt; this.p[i3 + 2] += this.v[i3 + 2] * dt;
      const t = this.life[i] / this.max[i]; this.c[i4 + 3] = this.a0[i] * Math.min(1, t * 1.6) * Math.min(1, (1 - t) * 12 + .2); this.s[i4] += this.grow[i] * dt; this.s[i4 + 1] += this.spin[i] * dt;
      if (this.cool[i]) { const k = Math.exp(-this.cool[i] * dt); this.c[i4 + 1] *= k; this.c[i4 + 2] *= k * k; }
    }
    this.mesh.geometry.instanceCount = this.n; for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
}
class Beams {
  constructor(scene, cap = 700) {
    this.cap = cap; this.list = []; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new Float32Array(cap * 4); this.B = new Float32Array(cap * 3); this.C = new Float32Array(cap * 4);
    this.at = [['iA', this.A, 4], ['iB', this.B, 3], ['iC', this.C, 4]].map(([n, a, k]) => { const t = new THREE.InstancedBufferAttribute(a, k); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; });
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 iA;attribute vec3 iB;attribute vec4 iC;varying vec4 vC;varying float x;void main(){vC=iC;x=position.x;vec3 a=(viewMatrix*vec4(iA.xyz,1.)).xyz,b=(viewMatrix*vec4(iB,1.)).xyz;vec3 p=mix(a,b,position.y);vec3 s=normalize(cross(b-a,p)+1e-5);p+=s*position.x*max(iA.w,-p.z*.0012);gl_Position=projectionMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec4 vC;varying float x;void main(){float a=1.-abs(x);gl_FragColor=vec4(mix(vC.rgb,vec3(max(vC.r,max(vC.g,vC.b))),a*a*.6),a*vC.a);}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 13; scene.add(this.mesh);
  }
  add(a, b, w, col, life, alpha = 1) { if (this.list.length < this.cap) this.list.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, w, r: col[0], g: col[1], b: col[2], life, max: life, a: alpha }); }
  update(dt) {
    let n = 0; const L = this.list; for (let i = 0; i < L.length; i++) { const o = L[i]; const al = o.a * clamp(o.life / o.max, 0, 1);
      this.A.set([o.ax, o.ay, o.az, o.w], n * 4); this.B.set([o.bx, o.by, o.bz], n * 3); this.C.set([o.r, o.g, o.b, al], n * 4); n++;
      o.life -= dt; if (o.life <= 0) { L[i] = L[L.length - 1]; L.pop(); i--; } }
    this.mesh.geometry.instanceCount = n; for (const a of this.at) a.needsUpdate = true;
  }
}
const _a = new V(), _b = new V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V(), _e = new THREE.Euler();
export class FX {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.add = new Particles(scene, 4600, true); this.smk = new Particles(scene, 1900, false); this.beams = new Beams(scene);
    this.lights = []; for (let i = 0; i < 6; i++) this.lights.push({ t: 0, max: 1, I: 0, x: 0, y: -50, z: 0, r: 1, g: 1, b: 1 });
    this.rings = []; const rg = new THREE.RingGeometry(.82, 1, 64); for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.rotation.x = -Math.PI / 2; scene.add(m); this.rings.push({ m, t: 0 }); }
    this.dc = 260; this.debris = []; this.dm = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(.5, 0), new THREE.MeshStandardMaterial({ roughness: .7, metalness: .3 }), this.dc); this.dm.castShadow = true; this.dm.frustumCulled = false; this.dm.count = 0; this.dm.setColorAt(0, new THREE.Color()); scene.add(this.dm);
    // skid marks and scorches
    this.sk = 1400; this.ski = 0; const sg = new THREE.BufferGeometry(); this.skp = new Float32Array(this.sk * 12); this.ska = new Float32Array(this.sk * 16); sg.setAttribute('position', new THREE.BufferAttribute(this.skp, 3).setUsage(THREE.DynamicDrawUsage)); sg.setAttribute('color', new THREE.BufferAttribute(this.ska, 4).setUsage(THREE.DynamicDrawUsage)); const ix = []; for (let i = 0; i < this.sk; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); sg.setIndex(ix);
    this.skm = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide })); this.skm.frustumCulled = false; this.skm.renderOrder = 2; scene.add(this.skm);
    this.sc = []; this.sci = 0; for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: radial([[0, .95], [.4, .7], [.75, .25], [1, 0]]), color: 0x050403, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.visible = false; m.renderOrder = 1; scene.add(m); this.sc.push(m); }
  }
  flash(p, col, I = 60, t = .25, y = 1.5) { let o = this.lights[0]; for (const l of this.lights) if (l.t <= 0) { o = l; break; } else if (l.t < o.t) o = l; o.x = p.x; o.y = p.y + y; o.z = p.z; o.r = col[0]; o.g = col[1]; o.b = col[2]; o.t = o.max = t; o.I = I * (this.flashMul || 1); }
  ring(p, col, R, life = .5, y = .4) { const o = this.rings.find(r => r.t <= 0) || this.rings[0]; o.t = o.life = life; o.R = R; o.m.visible = true; o.m.material.color.setRGB(...col); o.m.position.set(p.x, p.y + y, p.z); }
  sparks(p, n = 8, col = [6, 3, 1], sp = 12, up = 5, size = .045) { for (let i = 0; i < n; i++) this.add.add(p.x, p.y, p.z, rnd(-sp, sp), rnd(0, up + sp * .5), rnd(-sp, sp), col[0], col[1], col[2], 1, size, rnd(.25, .7), { grav: 24, drag: 1, stretch: .035, cool: 2 }); }
  fire(p, n = 1, s = 1, vy = 3, spread = .5) { for (let i = 0; i < n; i++) this.add.add(p.x + rnd(-spread, spread), p.y + rnd(0, .3), p.z + rnd(-spread, spread), rnd(-1, 1), rnd(vy * .5, vy), rnd(-1, 1), 3.2, 1.15, .28, .75, s * rnd(.35, .8), rnd(.3, .65), { grow: s * .3, drag: .5, spin: rnd(-3, 3), cool: 2.2 }); }
  smoke(p, n = 1, s = 1, g = .12, a = .5, life = 1.6, vy = 2.5, spread = .4) { for (let i = 0; i < n; i++) this.smk.add(p.x + rnd(-spread, spread), p.y + rnd(.2), p.z + rnd(-spread, spread), rnd(-1, 1), rnd(vy * .5, vy), rnd(-1, 1), g, g, g * 1.04, a, s * rnd(.5, .9), life * rnd(.7, 1.3), { grow: s * 1.1, drag: .8, spin: rnd(-1, 1) }); }
  dust(p, col, n = 1, s = 1, a = .3) { for (let i = 0; i < n; i++) this.smk.add(p.x + rnd(-.3, .3), p.y + .15, p.z + rnd(-.3, .3), rnd(-1.5, 1.5), rnd(.4, 1.8), rnd(-1.5, 1.5), col[0], col[1], col[2], a, s * rnd(.35, .7), rnd(.5, 1.2), { grow: 1.8 * s, drag: 1.4, spin: rnd(-1, 1) }); }
  glow(p, col, s, life) { this.add.add(p.x, p.y, p.z, 0, 0, 0, col[0], col[1], col[2], 1, s, life, { soft: true }); }
  // comic-book word that pops off a hit
  comic(p, word, col = '#ffcf1f', s = 1) {
    const k = word + col; const C = FX.words ||= {}; const tex = C[k] ||= (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.translate(256, 128); g.beginPath(); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, r = i % 2 ? .72 : 1 - (i % 4 ? .1 : 0); g.lineTo(Math.cos(a) * 250 * r, Math.sin(a) * 122 * r); } g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = 9; g.strokeStyle = '#1a0d06'; g.stroke(); let z = 110; g.font = `800 ${z}px "Saira Extra Condensed","Arial Narrow",sans-serif`; const w = g.measureText(word).width; if (w > 350) z *= 350 / w; g.font = `800 ${z}px "Saira Extra Condensed","Arial Narrow",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.rotate(-.06); g.lineWidth = 16; g.lineJoin = 'round'; g.strokeText(word, 0, 6); g.fillStyle = '#fff6e4'; g.fillText(word, 0, 6); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    this.pops ||= []; if (this.pops.length > 7) { const o = this.pops.shift(); this.scene.remove(o.m); } const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false })); m.renderOrder = 20; m.position.copy(p); m.scale.setScalar(.01); this.scene.add(m); this.pops.push({ m, t: 0, s, r: rnd(-.25, .25) });
  }
  // the big one: used when a driver gets wrecked
  mega(p, s = 1) {
    this.explosion(p, 2.9 * s); this.flash(p, [1, .75, .4], 95, .6, 5); this.ring(p, [3, 1.8, .7], 20 * s, .55); this.ring(p, [1.6, .7, .3], 13 * s, .85, 1.6);
    for (let i = 0; i < 26 * s; i++) { const a = rnd(TAU), r = rnd(.3, 1.6); this.add.add(p.x + Math.cos(a) * r, p.y + rnd(1, 2), p.z + Math.sin(a) * r, Math.cos(a) * rnd(1, 3.5), rnd(9, 19), Math.sin(a) * rnd(1, 3.5), 2.4, 1.05, .32, .7, s * rnd(.9, 1.9), rnd(.6, 1.2), { grow: 2.6 * s, drag: 1.9, spin: rnd(-3, 3), cool: 1.7 }); }
    for (let i = 0; i < 14 * s; i++) { const a = rnd(TAU); this.smk.add(p.x + Math.cos(a) * rnd(1), p.y + rnd(2, 4), p.z + Math.sin(a) * rnd(1), Math.cos(a) * rnd(1, 5), rnd(6, 13), Math.sin(a) * rnd(1, 5), .17, .155, .145, .5, s * rnd(1.2, 2.1), rnd(1.4, 2.6), { grow: 2.4 * s, drag: 1.5, spin: rnd(-.7, .7) }); }
    for (let i = 0; i < 9; i++) { const a = rnd(TAU), sp = rnd(9, 17); (this.trails ||= []).push({ x: p.x, y: p.y + .6, z: p.z, vx: Math.cos(a) * sp, vy: rnd(12, 21), vz: Math.sin(a) * sp, t: rnd(.9, 1.7) }); }
  }
  extras(dt) {
    if (this.pops) for (let i = this.pops.length - 1; i >= 0; i--) { const o = this.pops[i]; o.t += dt; const a = Math.min(1, o.t * 7), k = (a < 1 ? a * 1.25 : 1 + .25 * Math.exp(-(o.t - .14) * 14) * Math.cos((o.t - .14) * 30)) * o.s; o.m.scale.set(5.6 * k, 2.8 * k, 1); o.m.position.y += dt * 1.6; o.m.material.rotation = o.r; o.m.material.opacity = clamp((1.15 - o.t) * 5, 0, 1); if (o.t > 1.2) { this.scene.remove(o.m); o.m.material.dispose(); this.pops.splice(i, 1); } }
    if (this.trails) for (let i = this.trails.length - 1; i >= 0; i--) { const o = this.trails[i]; o.t -= dt; o.vy -= 22 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; this.add.add(o.x, o.y, o.z, 0, 0, 0, 4, 1.8, .5, .85, .42, .3, { grow: -.4, cool: 3, soft: true }); if (Math.random() < .6) this.smk.add(o.x, o.y, o.z, rnd(-.5, .5), .6, rnd(-.5, .5), .14, .13, .12, .45, .35, .9, { grow: 1 }); if (o.t <= 0) this.trails.splice(i, 1); }
  }
  explosion(p, s = 1, col) {
    const c = col || [1, .55, .2]; this.flash(p, c, 70 * Math.min(s, 2.5), .45); this.glow(p, [c[0] * 1.2, c[1] * 1.2, c[2] * 1.2], 2.1 * s, .1); this.glow(p, [c[0] * .28, c[1] * .2, c[2] * .16], 3 * s, .16);
    if (s > .7) { const g = this.world.groundAt(p.x, p.z, p.y + 1.5).h; if (p.y - g < 4) { const D = this.dustC || [.4, .36, .32], n = 10 + 7 * s; for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd(.3), sp = rnd(9, 14) * Math.sqrt(s); this.smk.add(p.x + Math.cos(a) * s, g + .4, p.z + Math.sin(a) * s, Math.cos(a) * sp, rnd(.3, 1.6), Math.sin(a) * sp, D[0] * .8, D[1] * .8, D[2] * .8, .2, s * rnd(.6, 1), rnd(.5, .95), { grow: 2 * s, drag: 2.6, spin: rnd(-1, 1) }); } } for (let i = 0; i < 12 * s; i++) { const a = rnd(TAU), e = rnd(.15, 1.2), sp = rnd(16, 34) * Math.sqrt(s); this.add.add(p.x, p.y + .5, p.z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp, Math.sin(a) * Math.cos(e) * sp, c[0] * 7, c[1] * 5, c[2] * 3, 1, .06, rnd(.25, .55), { grav: 9, drag: 2.2, stretch: .05, cool: 1.5 }); } }
    for (let i = 0; i < 9 * s + 6; i++) { const a = rnd(TAU), e = rnd(1), sp = rnd(3, 11) * Math.sqrt(s); this.add.add(p.x, p.y + .3, p.z, Math.cos(a) * sp, e * sp * .9 + 1, Math.sin(a) * sp, c[0] * 1.7, c[1] * 1.0, c[2] * .7, .62, s * rnd(.5, 1.1), rnd(.35, .8), { grow: s * 1.5, drag: 2.8, spin: rnd(-3, 3), cool: 2.2 }); }
    for (let i = 0; i < 9 * s + 5; i++) { const a = rnd(TAU), sp = rnd(1, 5) * s; this.smk.add(p.x, p.y + .6, p.z, Math.cos(a) * sp, rnd(2, 5), Math.sin(a) * sp, .12, .11, .1, .6, s * rnd(1, 1.7), rnd(1.4, 2.8), { grow: s * 1.6, drag: 1.4, spin: rnd(-.8, .8) }); }
    for (let i = 0; i < 9 * s; i++) this.add.add(p.x + rnd(-s, s), p.y + rnd(.5, 1.5), p.z + rnd(-s, s), rnd(-4, 4), rnd(4, 11), rnd(-4, 4), c[0] * 5, c[1] * 3.4, c[2] * 2, 1, rnd(.03, .07), rnd(1, 2.4), { grav: 5, drag: .9, cool: .9, soft: true }); this.sparks(p, 16 * s + 6, [c[0] * 7, c[1] * 5, c[2] * 3], 15 * Math.sqrt(s), 9); this.ring(p, [c[0] * 1.6, c[1] * 1.3, c[2]], 7 * s, .35); this.scorch(p, 3.4 * s);
  }
  lightning(a, b, col = [1.6, 2.6, 6], w = .11, life = .16, jag = .13) {
    const d = _a.copy(b).sub(a).length(), n = Math.max(3, Math.min(16, (d / 1.6) | 0)); let px = a.x, py = a.y, pz = a.z;
    for (let i = 1; i <= n; i++) { const t = i / n, k = i === n ? 0 : Math.min(d, 22) * jag * .45; const x = a.x + (b.x - a.x) * t + rnd(-k, k), y = a.y + (b.y - a.y) * t + rnd(-k, k), z = a.z + (b.z - a.z) * t + rnd(-k, k); this.beams.add({ x: px, y: py, z: pz }, { x, y, z }, w, col, life * rnd(.7, 1.2)); if (Math.random() < .25 && i < n) this.beams.add({ x, y, z }, { x: x + rnd(-k, k) * 2, y: y + rnd(-k, k) * 2, z: z + rnd(-k, k) * 2 }, w * .5, col, life * .7); px = x; py = y; pz = z; }
  }
  scorch(p, s) { const g = this.world.groundAt(p.x, p.z, p.y + 1.5); if (p.y - g.h > 2.5) return; const m = this.sc[this.sci++ % this.sc.length]; m.visible = true; m.position.set(p.x, g.h + .04, p.z); m.quaternion.setFromUnitVectors(_a.set(0, 0, 1), _b.set(g.nx, g.ny, g.nz)); m.scale.set(s * 2, s * 2, 1); }
  chunk(p, n, col, sp = 9, size = .45) { for (let i = 0; i < n; i++) { if (this.debris.length >= this.dc) this.debris.shift(); const c = Array.isArray(col) ? pick(col) : col; this.debris.push({ p: new V(p.x + rnd(-.6, .6), p.y + rnd(.3, 1), p.z + rnd(-.6, .6)), v: new V(rnd(-sp, sp), rnd(sp * .4, sp * 1.2), rnd(-sp, sp)), r: new V(rnd(6), rnd(6), rnd(6)), w: new V(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), s: size * rnd(.35, 1.2), sy: rnd(.3, 1), t: rnd(2.5, 5), c: new THREE.Color(c) }); } }
  skid(a, b, w, al, col) { const i = this.ski++ % this.sk, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w, p = this.skp, o = i * 12; p[o] = a.x + nx; p[o + 1] = a.y; p[o + 2] = a.z + nz; p[o + 3] = a.x - nx; p[o + 4] = a.y; p[o + 5] = a.z - nz; p[o + 6] = b.x + nx; p[o + 7] = b.y; p[o + 8] = b.z + nz; p[o + 9] = b.x - nx; p[o + 10] = b.y; p[o + 11] = b.z - nz; for (let k = 0; k < 4; k++) { const q = i * 16 + k * 4; this.ska[q] = col[0]; this.ska[q + 1] = col[1]; this.ska[q + 2] = col[2]; this.ska[q + 3] = al; } this.skd = true; }
  update(dt) {
    this.add.update(dt); this.smk.update(dt); this.beams.update(dt);
    for (const o of this.lights) if (o.t > 0) o.t -= dt;
    for (const o of this.rings) if (o.t > 0) { o.t -= dt; const k = 1 - o.t / o.life, s = o.R * (1 - (1 - k) * (1 - k)); o.m.scale.setScalar(Math.max(.01, s)); o.m.material.opacity = Math.max(0, 1 - k); if (o.t <= 0) o.m.visible = false; }
    let n = 0; for (let i = 0; i < this.debris.length; i++) { const d = this.debris[i]; d.t -= dt; if (d.t <= 0) { this.debris.splice(i--, 1); continue; } d.v.y -= 25 * dt; d.p.addScaledVector(d.v, dt); const h = this.world.height(d.p.x, d.p.z) + d.s * .25; if (d.p.y < h) { d.p.y = h; d.v.y = Math.abs(d.v.y) * .35; d.v.x *= .6; d.v.z *= .6; d.w.multiplyScalar(.5); } d.r.addScaledVector(d.w, dt); const s = d.s * Math.min(1, d.t); _m.compose(d.p, _q.setFromEuler(_e.set(d.r.x, d.r.y, d.r.z)), _s.set(s, s * d.sy, s)); this.dm.setMatrixAt(n, _m); this.dm.setColorAt(n, d.c); n++; }
    this.dm.count = n; if (n) { this.dm.instanceMatrix.needsUpdate = true; this.dm.instanceColor.needsUpdate = true; }
    if (this.skd) { this.skm.geometry.attributes.position.needsUpdate = this.skm.geometry.attributes.color.needsUpdate = true; this.skd = false; }
  }
}
