import * as THREE from 'three';
// One cheap light list for the whole scene: street lamps, headlights and explosions, picked per camera.
export const N = 10; const F = k => new Float32Array(k * 4);
export const LX = { P: F(N), C: F(N), D: F(N), K: F(1), S: F(1), G: F(1), R: F(1), max: N }; // K: count, body key, rim, fog glow. S: sun dir (view). G: sun colour. R: rim colour
const U = { smP: { value: LX.P }, smC: { value: LX.C }, smD: { value: LX.D }, smK: { value: LX.K }, smS: { value: LX.S }, smG: { value: LX.G }, smR: { value: LX.R } };
Object.assign(THREE.ShaderLib.physical.uniforms, U); Object.assign(THREE.ShaderLib.standard.uniforms, U);
const C = THREE.ShaderChunk;
C.lights_pars_begin = `#ifdef STANDARD\nuniform vec4 smP[${N}];uniform vec4 smC[${N}];uniform vec4 smD[${N}];uniform vec4 smK[1];uniform vec4 smS[1];uniform vec4 smG[1];uniform vec4 smR[1];\n#endif\n` + C.lights_pars_begin;
C.lights_fragment_end += `
#ifdef STANDARD
{ vec3 smV=normalize(vViewPosition),smN=normal,smA=diffuseColor.rgb*(1.-metalnessFactor),smF=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);float smR4=max(roughnessFactor*roughnessFactor,.03),smE=min(2./(smR4*smR4),900.);
for(int i=0;i<${N};i++){if(float(i)>=smK[0].x)break;vec3 L=smP[i].xyz+vViewPosition;float d2=dot(L,L),R2=smP[i].w*smP[i].w;if(d2>R2)continue;L*=inversesqrt(d2);float a=1.-d2/R2;a*=a/(1.+d2*smD[i].w);if(smC[i].w>-1.){float c=dot(-L,smD[i].xyz);a*=smoothstep(smC[i].w,smC[i].w+(1.-smC[i].w)*.75,c);}
float nl=max(dot(smN,L),0.);vec3 E=smC[i].rgb*a*nl;reflectedLight.directDiffuse+=E*smA;float nh=max(dot(smN,normalize(L+smV)),0.);reflectedLight.directSpecular+=E*smF*pow(nh,smE)*(smE+8.)*.06;
#ifdef USE_CLEARCOAT
reflectedLight.directSpecular+=E*.6*pow(nh,420.);
#endif
}}
#endif
`;
C.fog_fragment = `
#ifdef USE_FOG

#ifdef FOG_EXP2
float fogFactor=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
#else
float fogFactor=smoothstep(fogNear,fogFar,vFogDepth);
#endif
#ifdef STANDARD
if(smS[0].w>0.){float smY=cameraPosition.y+(vec4(-vViewPosition,0.)*viewMatrix).y;fogFactor=max(fogFactor,smS[0].w*(1.-exp(-max(vFogDepth-10.,0.)*.02))*exp(-max(smY,0.)*.38));}
#endif
vec3 smFc=fogColor;
#ifdef STANDARD
smFc+=smG[0].rgb*pow(max(dot(normalize(-vViewPosition),smS[0].xyz),0.),5.)*smK[0].w;
#endif
gl_FragColor.rgb=mix(gl_FragColor.rgb,smFc,fogFactor);
#endif
`;
const v = new THREE.Vector3(), d = new THREE.Vector3(), list = [];
export function lxPick(cam, focus, lamps, flashes, cars, sunDir, sunC, opt) {
  const V = cam.matrixWorldInverse; let n = 0; const put = (x, y, z, R, r, g, b, fall, cos = -2, dx = 0, dy = -1, dz = 0) => { if (n >= LX.max) return; const i = n++ * 4; v.set(x, y, z).applyMatrix4(V); LX.P.set([v.x, v.y, v.z, R], i); LX.C.set([r, g, b, cos], i); d.set(dx, dy, dz).transformDirection(V); LX.D.set([d.x, d.y, d.z, fall], i); };
  for (const o of flashes) if (o.t > 0 && n < 4) { const k = o.I * Math.max(0, o.t / o.max) * .13; put(o.x, o.y, o.z, 42, o.r * k, o.g * k, o.b * k, .06); }
  list.length = 0; for (const c of cars) if (c.alive && c.v && c.v.root.visible) list.push({ c, s: Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z) * 1.1 + (c.pos === focus ? -99 : 12) }); for (const l of lamps) if (!l.off) list.push({ l, s: Math.hypot(l.x - focus.x, l.z - focus.z) - l.r }); list.sort((a, b) => a.s - b.s);
  const room = LX.max - n, edge = list[room] ? list[room].s : 90; for (let i = 0; i < room && i < list.length; i++) { const q = list[i], f = Math.min(1, Math.max(0, (edge - q.s) / 12)); if (q.c) { const c = q.c, m = c.v.dim, k = opt.head * f; d.set(0, 0, 1).applyQuaternion(c.quat); const X = d.x, Y = d.y - .1, Z = d.z; put(c.pos.x + X * m.L * .5, c.pos.y + m.fy + .55, c.pos.z + Z * m.L * .5, 46, 3.4 * k, 3 * k, 2.4 * k, .008, .8, X, Y, Z); } else { const l = q.l, k = l.a * f * opt.lamp; put(l.x, l.y, l.z, l.r * 2.4, l.cr * k, l.cg * k, l.cb * k, .012); } }
  LX.K[0] = n; LX.K[1] = opt.key; LX.K[2] = opt.rim; LX.K[3] = opt.glow; v.copy(sunDir).transformDirection(V); LX.S.set([v.x, v.y, v.z, opt.mist || 0]); LX.G.set([sunC.r, sunC.g, sunC.b, 0]); LX.R.set([sunC.r * .7 + .3, sunC.g * .7 + .3, sunC.b * .7 + .3, 0]);
}
