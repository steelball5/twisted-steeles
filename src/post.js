import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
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
const Grade = { uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uExp: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uHit: { value: 0 }, uAb: { value: .0012 }, uSplit: { value: 0 }, uSat: { value: 1.08 }, uFade: { value: 0 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uT,uExp,uHit,uAb,uSplit,uSat,uFade;uniform vec3 uTint;varying vec2 vUv;
  vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;v=a/b;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec2 c=vUv-.5;if(uSplit>.5){c=vec2(fract(vUv.x*2.)-.5,vUv.y-.5);}float r2=dot(c,c);vec2 o=c*r2*(uAb*6.+uHit*.05);
  vec3 col=vec3(texture2D(tDiffuse,vUv-o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+o).b);
  col=min(col,vec3(60.))*uExp*uTint;col=aces(col*1.25);float l=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l),col,uSat);col*=1.-r2*.75;col+=(h(vUv*917.+uT)-.5)*.011;
  col=mix(col,vec3(l*1.1,l*.12,l*.08),uHit*smoothstep(.12,.5,r2));
  if(uSplit>.5)col*=smoothstep(.0008,.0014,abs(vUv.x-.5));
  col=mix(col,vec3(0.),uFade);col=pow(max(col,0.),vec3(1./2.2));gl_FragColor=vec4(col,1.);}` };
export class Post {
  constructor(renderer) { this.r = renderer; renderer.autoClear = false; this.build(4); }
  build(samples) { this.samples = samples; const s = this.r.getDrawingBufferSize(new THREE.Vector2()); this.comp?.dispose(); const rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples }); this.comp = new EffectComposer(this.r, rt); this.comp.setPixelRatio(1); this.sp = new ScenePass(); this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), .42, .55, 1.0); this.grade = new ShaderPass(Grade); this.u = this.grade.uniforms; this.comp.addPass(this.sp); this.comp.addPass(this.bloom); this.comp.addPass(this.grade); this.comp.setSize(s.x, s.y); }
  resize(w, h) { this.comp.setSize(w, h); this.bloom.setSize(w / 2, h / 2); }
  render(scene, views, dt) { this.sp.scene = scene; this.sp.views = views; this.u.uT.value = (this.u.uT.value + dt) % 10; this.u.uSplit.value = views.length > 1 ? 1 : 0; this.r.setClearColor(0, 1); this.comp.render(dt); }
}
