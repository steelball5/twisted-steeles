import * as THREE from 'three';
// One sky shader, many moods.
export function makeSky(o) {
  const c = v => new THREE.Color(v); const u = { top: { value: c(o.top) }, mid: { value: c(o.mid) }, hor: { value: c(o.hor) }, sun: { value: c(o.sun) }, dir: { value: new THREE.Vector3(...o.dir).normalize() }, stars: { value: o.stars ?? 0 }, aur: { value: o.aurora ?? 0 }, cloud: { value: o.cloud ?? .4 }, cc: { value: c(o.cc || o.mid) }, t: { value: 0 }, disc: { value: o.disc ?? .9994 }, fl: { value: 0 }, mul: { value: 1 } };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 top,mid,hor,sun,dir,cc;uniform float stars,aur,cloud,t,disc,fl,mul;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,mid,smoothstep(0.,.22,y));c=mix(c,top,smoothstep(.15,.75,y));
    float s=max(dot(v,dir),0.);c+=sun*(pow(s,6.)*.18+pow(s,60.)*.45);
    if(stars>0.&&v.y>0.){vec2 q=v.xz/(v.y+.35)*70.;vec2 i=floor(q);float r=h(i);vec2 f=fract(q)-.5-(vec2(h(i+3.),h(i+7.))-.5)*.6;c+=stars*step(.93,r)*smoothstep(.09,0.,length(f))*(1.5+sin(t*2.+r*90.))*smoothstep(0.,.3,v.y);}
    if(aur>0.&&v.y>.02){vec2 q=v.xz/(v.y+.25);for(int i=0;i<3;i++){float fi=float(i);float b=fb(q*vec2(.7,.9)+vec2(t*.015+fi*3.1,fi));float l=smoothstep(.09,0.,abs(b-.47))*smoothstep(.02,.25,v.y);float ray=.45+.75*n(vec2(atan(q.x,q.y)*38.+fi*9.,t*.35));c+=aur*l*ray*mix(vec3(.05,.95,.5),vec3(.55,.12,.75),clamp(v.y*1.5+fi*.2-.2,0.,1.));}}
    if(v.y>-.05){vec2 q=v.xz/(v.y+.18);float k=fb(q*1.15+t*.008);float k2=fb(q*2.6-t*.012);float a=smoothstep(.72-cloud*.5,.98-cloud*.3,k*.7+k2*.3+.12)*smoothstep(-.02,.14,v.y);vec2 lo=normalize(dir.xz+1e-4)*.16;float ks=fb((q+lo)*1.15+t*.008);float lit=clamp(.5+(k-ks)*3.6,0.,1.);vec3 cl=mix(cc*.42,cc*1.55+sun*(.10+pow(s,3.)*.75),lit*.75+k2*.25);cl+=sun*pow(s,14.)*(1.-a)*1.3;cl+=fl*vec3(.7,.8,1.)*k2*2.;c=mix(c,cl,a*.92);float ds=smoothstep(disc,mix(disc,1.,.12),s);if(disc<1.){vec2 mq=(v.xz-dir.xz)/sqrt(1.-disc);float mr=stars>0.?.62+.5*fb(mq*1.3+4.):1.;c+=sun*ds*(1.-a)*6.*mr;c+=sun*(1.-a*.7)*(pow(s,700.)*.8+pow(s,120.)*.22);}}
    c+=fl*vec3(.05,.06,.09);if(v.y<0.)c=mix(hor,hor*.35,smoothstep(0.,-.25,v.y));gl_FragColor=vec4(c*mul,1.);}` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.u = u; return mesh;
}
export function envFrom(renderer, skyOpts, extra = 1) {
  const s = new THREE.Scene(), k = makeSky(skyOpts); k.material.uniforms.mul.value = extra; s.add(k); const g = new THREE.Mesh(new THREE.CircleGeometry(200, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(skyOpts.hor).multiplyScalar(.25) })); g.rotation.x = -Math.PI / 2; g.position.y = -12; s.add(g);
  // a few softboxes so paint and chrome have something to catch
  for (const [x, y, z, w, h, c, I] of [[-60, 40, 30, 50, 8, skyOpts.sun, 2.2], [70, 30, -20, 14, 40, 0xffffff, 1.1], [0, 60, -60, 60, 7, 0xfff1da, 1.6]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(I), side: THREE.DoubleSide })); b.position.set(x, y, z); b.lookAt(0, 0, 0); s.add(b); }
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, .02, .1, 1000); p.dispose(); return rt.texture;
}
