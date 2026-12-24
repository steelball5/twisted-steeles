import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
class ScenePass extends Pass {
  constructor() { super(); this.scene = null; this.views = []; this.needsSwap = false; }
  render(renderer, w, rt) {
    renderer.setRenderTarget(rt); rt.viewport.set(0, 0, rt.width, rt.height); rt.scissorTest = false; renderer.setRenderTarget(rt); renderer.clear();
    for (const v of this.views) { const x = v.x * rt.width, y = v.y * rt.height, W = v.w * rt.width, H = v.h * rt.height; rt.viewport.set(x, y, W, H); rt.scissor.set(x, y, W, H); rt.scissorTest = this.views.length > 1; renderer.setRenderTarget(rt); v.pre && v.pre(); renderer.render(this.scene, v.cam); }
    rt.viewport.set(0, 0, rt.width, rt.height); rt.scissorTest = false; rt.scissor.set(0, 0, rt.width, rt.height);
  }
}
// contact shading from depth: 10 taps on a spiral, half size
const AO = { uniforms: { d: { value: null }, pr: { value: new THREE.Vector4() }, asp: { value: 1 }, nf: { value: new THREE.Vector2() }, sp: { value: 0 } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D d;uniform vec4 pr;uniform vec2 nf;uniform float asp,sp;varying vec2 v;float lz(vec2 u){float z=texture2D(d,u).x*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));}
  vec2 nd(vec2 u){return sp>.5?vec2(fract(u.x*2.),u.y):u;}vec3 P(vec2 u){float z=lz(u);vec2 n=nd(u)*2.-1.;return vec3(n*pr.xy*z,-z);}
  void main(){vec3 p=P(v);if(-p.z>90.){gl_FragColor=vec4(1.);return;}vec3 n=normalize(cross(dFdx(p),dFdy(p)));vec2 bq=mod(floor(gl_FragCoord.xy),4.);float ph=fract((bq.x*5.+bq.y*7.+floor(bq.x*.5)*3.)/16.)*6.283,R=1.5,s=0.;float ss=clamp(R/(-p.z*pr.y)*.5,.004,.16);
  for(int i=0;i<10;i++){float f=(float(i)+.6)/10.,a=ph+float(i)*2.4;vec2 o=vec2(cos(a)*asp,sin(a))*ss*f;vec3 q=P(v+o)-p;float l2=dot(q,q);s+=max(dot(q,n)-.07-(-p.z)*.006,0.)/(l2+.12)*smoothstep(R*R*2.5,0.,l2);}
  float ao=clamp(1.-s*.30,0.,1.);ao=mix(ao*ao*.75+ao*.25,1.,smoothstep(45.,90.,-p.z));gl_FragColor=vec4(vec3(ao),1.);}` };
class AOPass extends Pass { constructor(o) { super(); this.o = o; this.needsSwap = false; } render(r, w, rt) { const o = this.o, v = o.sp.views[0]; if (!v || o.sp.views.length > 2) return; const c = v.cam, u = o.aoM.uniforms, t = Math.tan(c.fov * Math.PI / 360) / c.zoom; u.d.value = rt.depthTexture; u.pr.value.set(t * c.aspect, t, 0, 0); u.nf.value.set(c.near, c.far); u.asp.value = 1 / c.aspect / (o.sp.views.length > 1 ? 2 : 1); u.sp.value = o.sp.views.length > 1 ? 1 : 0; r.setRenderTarget(o.aoRT); o.aoQ.render(r); } }
const Grade = { uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uExp: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uHit: { value: 0 }, uAb: { value: .0012 }, uSplit: { value: 0 }, uSat: { value: 1.08 }, uFade: { value: 0 }, uBlur: { value: 0 }, tAO: { value: null }, uAO: { value: 0 }, uRays: { value: 0 }, uSunP: { value: new THREE.Vector3() }, uRayC: { value: new THREE.Color(1, 1, 1) }, uPx: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uT,uExp,uHit,uAb,uSplit,uSat,uFade,uBlur,uAO,uRays;uniform sampler2D tAO;uniform vec2 uPx;uniform vec3 uTint,uSunP,uRayC;varying vec2 vUv;
  vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;v=a/b;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec2 c=vUv-.5;if(uSplit>.5){c=vec2(fract(vUv.x*2.)-.5,(uSplit>1.5?fract(vUv.y*2.):vUv.y)-.5);}float r2=dot(c,c);vec2 o=c*r2*(uAb*6.+uHit*.05);
  vec3 col=vec3(texture2D(tDiffuse,vUv-o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+o).b);
  vec3 nb=texture2D(tDiffuse,vUv+vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(0.,uPx.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,uPx.y)).rgb;vec3 dlt=col-nb*.25;col=max(col+clamp(dlt*.35,-.12*col-.01,.12*col+.01),0.);
  if(uBlur>.01&&uSplit<.5){vec3 s=col;float w=smoothstep(.03,.34,r2)*uBlur;for(int i=1;i<7;i++)s+=min(texture2D(tDiffuse,vUv-c*float(i)*.017*w).rgb,vec3(8.));col=mix(col,s/7.,min(1.,w*1.6));}
  if(uAO>.5){float ao=0.;ivec2 sz=textureSize(tAO,0),bs=ivec2(vUv*vec2(sz)-1.5);for(int i=0;i<16;i++)ao+=texelFetch(tAO,clamp(bs+ivec2(i&3,i>>2),ivec2(0),sz-1),0).r;ao/=16.;float lm=dot(col,vec3(.33));col*=mix(ao,1.,smoothstep(.8,2.5,lm));}
  if(uRays>.5&&uSunP.z>.0&&uSplit<.5){vec2 dv=(uSunP.xy-vUv)/14.;vec2 q=vUv+dv*h(vUv*331.+uT);float s=0.;for(int i=0;i<13;i++){vec3 t=texture2D(tDiffuse,clamp(q,0.,1.)).rgb;s+=smoothstep(1.1,3.2,dot(t,vec3(.33)))*(1.-float(i)/16.);q+=dv;}col+=uRayC*s*.028*uSunP.z*smoothstep(1.1,.0,length(uSunP.xy-vUv));}
  col=min(col,vec3(60.))*uExp*uTint;col=aces(col*1.25);float l=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l),col,uSat+.1*(1.-l));col*=mix(vec3(.93,1.,1.09),vec3(1.05,1.01,.95),smoothstep(.02,.55,l));col*=1.-r2*.75;col+=(h(vUv*917.+uT)-.5)*.011;
  col=mix(col,vec3(l*1.1,l*.12,l*.08),uHit*smoothstep(.12,.5,r2));
  if(uSplit>.5)col*=smoothstep(.0008,.0014,abs(vUv.x-.5));if(uSplit>1.5)col*=smoothstep(.0014,.0025,abs(vUv.y-.5));
  col=mix(col,vec3(0.),uFade);col=pow(max(col,0.),vec3(1./2.2));col=mix(col,col*col*(3.-2.*col),.26);gl_FragColor=vec4(col,1.);}` };
export class Post {
  constructor(renderer) { this.r = renderer; renderer.autoClear = false; this.build(4); }
  build(samples, ao = samples >= 4 ? 1 : 0) { this.samples = samples; this.ao = ao; this.aoRT?.dispose(); this.aoRT = null; const s = this.r.getDrawingBufferSize(new THREE.Vector2()); this.comp?.dispose(); const rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples }); if (ao) { rt.depthTexture = new THREE.DepthTexture(s.x, s.y); this.aoRT = new THREE.WebGLRenderTarget(s.x >> 1, s.y >> 1, { depthBuffer: false }); this.aoM ||= new THREE.ShaderMaterial(AO); this.aoQ ||= new FullScreenQuad(this.aoM); } this.comp = new EffectComposer(this.r, rt); this.comp.setPixelRatio(1); this.sp = new ScenePass(); this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), .42, .55, 1.0); { const h = this.bloom.materialHighPassFilter; const f = h.fragmentShader; h.fragmentShader = f.replace('0.0, 65504.0 )', '0.0, 3.5 )'); if (f === h.fragmentShader) console.warn('bloom clamp missed'); } this.grade = new ShaderPass(Grade); this.u = this.grade.uniforms; this.comp.addPass(this.sp); if (ao) this.comp.addPass(new AOPass(this)); this.comp.addPass(this.bloom); this.comp.addPass(this.grade); this.comp.setSize(s.x, s.y); }
  resize(w, h) { this.aoRT?.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); this.u.uPx.value.set(1 / w, 1 / h); this.comp.setSize(w, h); this.bloom.setSize(w / 2, h / 2); }
  render(scene, views, dt) { this.sp.scene = scene; this.sp.views = views; this.u.uT.value = (this.u.uT.value + dt) % 10; this.u.uSplit.value = views.length > 2 ? 2 : views.length > 1 ? 1 : 0; const V = views[0]; if (V && V.sunP) this.u.uSunP.value.set(V.sunP.x * .5 + .5, V.sunP.y * .5 + .5, V.sunV || 0); this.u.uAO.value = views.length > 2 ? 0 : this.ao; this.u.tAO.value = this.aoRT?.texture || null; this.r.setClearColor(0, 1); this.comp.render(dt); }
}
