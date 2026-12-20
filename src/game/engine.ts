import { playerCameraMotion, solveHumanPose } from './anim';
import { Aud } from './audio';
import {
  BR_POIS,
  calculateDamage,
  clamp,
  D2R,
  dirFrom,
  formatTime,
  GRAV,
  lerp,
  levelFromXp,
  lin,
  m4,
  mkRng,
  PI2,
  rayBox,
  rnd,
  RUN_SPEED,
  STEP,
  ZONE_PHASES,
  type Mat4,
} from './math';
import {
  Batch,
  boxM,
  cylM,
  drawAirplane,
  drawHuman,
  drawVehicle,
  drawViewModel,
  PAL,
  quadFX,
  type VehicleState,
} from './models';
import { NetClient, type LobbyPlayer, type RoomSnapshot } from './net';
import {
  loadSettings,
  loadXP,
  saveSettings,
  saveXP,
  type GameSettings,
} from './settings';
import { calcWeaponSpread, TEAM_CT, TEAM_T, WEAPONS } from './weapons';
import { SITE_R, World } from './worldGen';

export type UiScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export interface EndMatchSummary {
  won: boolean;
  title: string;
  subtitle: string;
  kills: number;
  deaths: number;
  xpEarned: number;
  level: number;
  placement?: number;
  totalPlayers?: number;
  scoreCT?: number;
  scoreT?: number;
  mode: number;
}

export interface EngineCallbacks {
  onScreenChange: (state: UiScreenState, summary?: EndMatchSummary) => void;
  onSettingsChange: (s: GameSettings, xp: number) => void;
  onRoomChange: (snap: RoomSnapshot) => void;
  onBigMapChange: (open: boolean) => void;
  onBuyChange: (open: boolean) => void;
  onActiveSlotChange: (
    slot: number,
    optic: number,
    hasOptics: { 1: boolean; 2: boolean; 4: boolean },
    inVeh: boolean,
    inPlane: boolean,
    mode: number,
    scoped: boolean,
    running: boolean,
    inPara: boolean,
    scopeLvl: number,
    isSniper: boolean,
  ) => void;
  onMutedChange: (muted: boolean) => void;
}

export interface HudDomRefs {
  radar: HTMLCanvasElement | null;
  bigMapC: HTMLCanvasElement | null;
  sCT: HTMLElement | null;
  sT: HTMLElement | null;
  sTm: HTMLElement | null;
  alive: HTMLElement | null;
  zoneH: HTMLElement | null;
  bombH: HTMLElement | null;
  prompt: HTMLElement | null;
  healBar: HTMLElement | null;
  healWrap: HTMLElement | null;
  healText: HTMLElement | null;
  feed: HTMLElement | null;
  xh: HTMLElement | null;
  xt: HTMLElement | null;
  xb: HTMLElement | null;
  xl: HTMLElement | null;
  xr: HTMLElement | null;
  hm: HTMLElement | null;
  dmg: HTMLElement | null;
  kn: HTMLElement | null;
  banner: HTMLElement | null;
  sub: HTMLElement | null;
  hp: HTMLElement | null;
  hpVal: HTMLElement | null;
  hpBar: HTMLElement | null;
  arVal: HTMLElement | null;
  arBar: HTMLElement | null;
  medVal: HTMLElement | null;
  vehWrap: HTMLElement | null;
  vehVal: HTMLElement | null;
  ammoWrap: HTMLElement | null;
  wn: HTMLElement | null;
  ammoCur: HTMLElement | null;
  ammoRes: HTMLElement | null;
  hurt: HTMLElement | null;
  zoneV: HTMLElement | null;
  flash: HTMLElement | null;
  scope: HTMLElement | null;
  scope1: HTMLElement | null;
  scope2: HTMLElement | null;
  scope4: HTMLElement | null;
  scoreBox: HTMLElement | null;
  opticLabel: HTMLElement | null;
  bAct: HTMLElement | null;
  compass: HTMLElement | null;
  distSafe: HTMLElement | null;
  pingEl: HTMLElement | null;
}

interface Entity {
  id: string;
  isBot: boolean;
  isRemote: boolean;
  team: number;
  name: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  h: number;
  onGround: boolean;
  landed: boolean;
  yaw: number;
  pitch: number;
  hp: number;
  armor: number;
  alive: boolean;
  kills: number;
  deaths: number;
  wk: string;
  mag: number;
  res: number;
  reloadT: number;
  fireT: number;
  flashT: number;
  animT: number;
  deathT: number;
  hitT: number;
  hitDX: number;
  hitDZ: number;
  fallDir: number;
  spin: number;
  lastShot: number;
  stepT: number;
  speedNow: number;
  para: number; // 0=ground, 1=freefall, 2=chute, 3=plane
  veh: VehicleState | null;
  optic: number;
  crouch: number;
  landT: number;
  // AI fields
  path: [number, number][];
  pathT: number;
  target: Entity | null;
  lastKnown: [number, number] | null;
  seenT: number;
  alertT: number;
  strafeDir: number;
  strafeT: number;
  burstT: number;
  jumpAt: number;
  skill: number;
  colorSeed: number;
  archetype: 'rusher' | 'flanker' | 'marksman';
  destX: number;
  destZ: number;
}

interface AirdropCrate {
  id: number;
  x: number;
  y: number;
  z: number;
  groundY: number;
  opened: boolean;
  smokeT: number;
}

interface BRLootItem {
  id: number;
  x: number;
  y: number;
  z: number;
  taken: boolean;
  k: 'gun' | 'scope' | 'armor' | 'med' | 'ammo';
  wk?: string;
  lvl?: number;
}

interface DropItem {
  x: number;
  z: number;
  wk: string;
  t: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  c: [number, number, number];
  a: number;
  g: number;
  add: number;
  drag: number;
  grow?: number;
}

interface Tracer {
  sx: number;
  sy: number;
  sz: number;
  dx: number;
  dy: number;
  dz: number;
  dist: number;
  t: number;
  col: [number, number, number];
}

interface Decal {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  t: number;
  s: number;
}

interface FeedEntry {
  t: number;
  a: string;
  at: number;
  v: string;
  vt: number;
  w: string;
  h: boolean;
}

interface ProgInfo {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

const LIT_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec2 aUv;
layout(location=3) in vec3 aCol;
layout(location=4) in float aLayer;
uniform mat4 uVP;
uniform mat4 uLVP;
out vec3 vN;
out vec2 vUv;
out vec3 vCol;
flat out float vL;
out vec3 vW;
out vec4 vLS;
void main(){
  vW=aPos;
  vN=aNrm;
  vUv=aUv;
  vCol=aCol;
  vL=aLayer;
  vLS=uLVP*vec4(aPos+aNrm*0.07,1.);
  gl_Position=uVP*vec4(aPos,1.);
}`;

const LIT_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
precision highp sampler2DShadow;
in vec3 vN;
in vec2 vUv;
in vec3 vCol;
flat in float vL;
in vec3 vW;
in vec4 vLS;
uniform sampler2DArray uTex;
uniform sampler2DShadow uShadow;
uniform vec3 uSunDir,uSunCol,uAmbSky,uAmbGnd,uCam,uFogCol;
uniform float uFogDen,uShadowOn,uExposure,uVM,uTime;
uniform vec2 uTexel;
out vec4 o;

vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}

float h21(vec2 p){
  p=fract(p*vec2(123.34,456.21));
  p+=dot(p,p+45.32);
  return fract(p.x*p.y);
}
float vnoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  float a=h21(i),b=h21(i+vec2(1.,0.)),c=h21(i+vec2(0.,1.)),d=h21(i+vec2(1.,1.));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float fbm2(vec2 p){
  return vnoise(p)*.55 + vnoise(p*2.07+vec2(1.7,9.2))*.3 + vnoise(p*4.13+vec2(8.3,2.8))*.15;
}

float shadowAt(){
  vec3 p=vLS.xyz/vLS.w*.5+.5;
  if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return 1.;
  float z=p.z-.0011;
  float s=0.;
  // 9-tap smooth PCF soft shadows
  for(int oy=-1;oy<=1;oy++){
    for(int ox=-1;ox<=1;ox++){
      s+=texture(uShadow,vec3(p.xy+vec2(float(ox),float(oy))*uTexel*1.35,z));
    }
  }
  return s/9.;
}

void main(){
  vec3 n=normalize(vN);
  vec3 V=uCam-vW;
  float dist=length(V);
  V/=max(dist,.001);

  float layer = vL;
  vec2 uv = vec2(vUv.x, -vUv.y);
  vec3 texCol = vec3(1.);

  // Anti-tiled dual-scale sampling + close-range micro meadow blades
  if(layer >= 0.){
    texCol = texture(uTex, vec3(uv, layer)).rgb;
    if(uVM < .5 && (layer > 19.5 || (layer > 14.5 && layer < 15.5) || (layer > 1.5 && layer < 2.5))){
      vec2 rotUv = vec2(uv.x*.8 - uv.y*.6, uv.x*.6 + uv.y*.8) * 0.21;
      vec3 macroTex = texture(uTex, vec3(rotUv, layer)).rgb;
      float blend = smoothstep(8., 90., dist) * 0.52 + 0.28;
      texCol = mix(texCol, macroTex, blend);
      // Organic world-space macro meadow variation + subtle close blade contrast
      if(layer > 19.5){
        float patchN = fbm2(vW.xz * 0.028);
        texCol *= mix(vec3(.84,.88,.76), vec3(1.12,1.02,.82), patchN);
        float nearFade = clamp(1.0 - dist / 38.0, 0.0, 1.0);
        if(nearFade > 0.02){
          float tuft = fbm2(vW.xz * 1.45) - 0.5;
          texCol *= 1.0 + tuft * 0.16 * nearFade;
        }
      }
    }
  }

  // Animated sunlit coastal ocean ripples & shoreline foam on BR sea skirt
  bool isSea = (uVM < .5 && layer > 16.5 && layer < 17.5 && vW.y < 1.8 && abs(n.y) > 0.9);
  if(isSea){
    vec2 wp = vW.xz * 0.065;
    float w1 = vnoise(wp + vec2(uTime * 0.22, uTime * 0.11));
    float w2 = vnoise(wp * 2.1 - vec2(uTime * 0.17, -uTime * 0.24));
    float w3 = vnoise(wp * 4.3 + vec2(-uTime * 0.09, uTime * 0.19));
    float wave = w1 * 0.5 + w2 * 0.32 + w3 * 0.18;
    n = normalize(vec3((w1 - w2) * 0.26, 1.0, (w2 - w3) * 0.26));
    vec3 deepSea = vec3(0.08, 0.28, 0.44);
    vec3 shallows = vec3(0.16, 0.48, 0.58);
    float edgeDist = max(abs(vW.x), abs(vW.z)) - 498.0;
    float shore = smoothstep(55.0, 0.0, max(edgeDist, 0.0));
    float foam = smoothstep(0.62, 0.78, wave) * shore * 0.65;
    texCol = mix(mix(deepSea, shallows, shore * 0.7 + wave * 0.22), vec3(0.92, 0.96, 0.99), foam);
  }

  // Band-limited procedural PBR micro-detail (sleek satin sheen, zero TV-static aliasing!)
  float microH = dot(texCol, vec3(0.3, 0.59, 0.11));
  float metal = 0.0;
  float rough = 0.84;
  float uvRate = max(length(fwidth(uv)), 0.0005);
  float detailFade = uVM > .5 ? clamp(1.0 - uvRate * 18.0, 0.0, 1.0) : clamp(1.0 - dist / 65.0, 0.0, 1.0);

  if(layer > 10.5 && layer < 11.5){
    // Satin Parkerized Gunmetal (smooth directional brushed sheen)
    metal = 0.84; rough = 0.28;
    float brush = (vnoise(vec2(uv.x * 26., uv.y * 5.)) - 0.5) * 0.06 * detailFade;
    texCol *= 0.94 + brush * 1.4;
    microH = 0.5 + brush * 0.6;
  } else if(layer > 11.5 && layer < 12.5){
    // Rich Oiled Walnut Rifle Wood Grain (flowing organic rings)
    metal = 0.05; rough = 0.34;
    float grain = sin((uv.y * 14. + fbm2(uv * vec2(2.5, 5.0)) * 3.0) * 6.283) * 0.5 + 0.5;
    texCol *= mix(0.86, 1.12, grain * detailFade + (1.0 - detailFade) * 0.5);
    microH = 0.5 + (grain - 0.5) * 0.18 * detailFade;
  } else if(layer > 12.5 && layer < 13.5){
    // Matte Tactical FDE Polymer (clean molded grain)
    metal = 0.06; rough = 0.58;
    float fine = (vnoise(uv * 32.) - 0.5) * 0.045 * detailFade;
    texCol *= 0.97 + fine;
    microH = 0.5 + fine * 0.5;
  } else if(layer > 13.5 && layer < 14.5){
    // Olive Cerakote Matte Military Metal
    metal = 0.45; rough = 0.42;
    float speck = (vnoise(uv * 28.) - 0.5) * 0.04 * detailFade;
    texCol *= 0.97 + speck;
    microH = 0.5 + speck * 0.4;
  } else if(layer > 14.5 && layer < 15.5){
    // Asphalt Aggregate Gravel
    metal = 0.03; rough = 0.80;
    float grav = (vnoise(uv * 24.) - 0.5) * 0.08 * detailFade;
    texCol *= 0.95 + grav;
    microH += grav * 0.35;
  } else if(layer > 16.5 && layer < 17.5){
    // Reflective Optic / Window Glass
    metal = 0.92; rough = 0.07;
  } else if(layer > 17.5 && layer < 18.5){
    // Deep Tree Bark
    rough = 0.92;
  } else if(layer > 18.5 && layer < 19.5){
    // Organic Foliage Leaf Clusters
    rough = 0.76;
  } else if(layer > 3.5 && layer < 4.5){
    metal = 0.68; rough = 0.36;
  } else if(layer > 15.5 && layer < 16.5){
    // Roof Shingles
    rough = 0.74;
  } else if(layer > 0.5 && layer < 1.5){
    // Brick Mortar relief
    rough = 0.86;
  } else if(layer > 7.5 && layer < 8.5){
    // Stone blocks
    rough = 0.88;
  }

  // Gentle screen-space derivative bump (clamped to prevent aliasing or sparkly confetti!)
  float bumpFade = uVM > .5 ? 0.55 : clamp(1.0 - dist / 55.0, 0.0, 1.0);
  if(bumpFade > 0.02 && layer >= 0. && !(layer > 16.5 && layer < 17.5)){
    vec3 dp1 = dFdx(vW);
    vec3 dp2 = dFdy(vW);
    float dhx = clamp(dFdx(microH), -0.04, 0.04);
    float dhy = clamp(dFdy(microH), -0.04, 0.04);
    vec3 r1 = cross(dp2, n);
    vec3 r2 = cross(n, dp1);
    float det = dot(dp1, r1);
    if(abs(det) > 1e-5){
      float bAmt = (uVM > .5 ? 0.065 : 0.11) * bumpFade;
      vec3 surfGrad = sign(det) * (dhx * r1 + dhy * r2);
      n = normalize(abs(det) * n - bAmt * surfGrad);
    }
  }

  vec3 alb = pow(max(texCol, vec3(0.001)), vec3(2.2)) * vCol;
  vec3 Ldir = uVM > .5 ? normalize(vec3(0.42, 0.78, 0.48)) : uSunDir;
  float ndl = max(dot(n, Ldir), 0.);
  float sh = (uVM > .5 || uShadowOn < .5) ? 1. : shadowAt();
  if(uVM > .5) sh = 0.92;

  // Hemisphere Sky/Ground ambient bounce
  vec3 amb = mix(uAmbGnd, uAmbSky, n.y * .5 + .5);
  // Subtle wrap diffuse on foliage for softer PUBG sunlight penetration
  float wrapNdl = (layer > 18.5 && layer < 19.5) ? max((dot(n, Ldir) + 0.35) / 1.35, 0.) : ndl;

  // PBR Fresnel Sky Reflection + GGX-style Specular highlight
  vec3 H = normalize(Ldir + V);
  float ndv = max(dot(n, V), 0.001);
  float ndh = max(dot(n, H), 0.0);
  float shin = mix(128.0, 10.0, rough * rough);
  float fres = mix(0.04, 0.92, metal) + (1.0 - mix(0.04, 0.92, metal)) * pow(1.0 - ndv, 5.0);
  // Dual-lobe GGX-style specular + clearcoat sheen on weapons/optics/ocean
  float specTight = pow(ndh, mix(220.0, 18.0, rough * rough)) * (0.32 + 1.85 * (1.0 - rough)) * ndl * sh * fres;
  float specBroad = uVM > .5 ? pow(ndh, 24.0) * 0.16 * (1.0 - rough) * ndl : 0.0;
  float spec = specTight + specBroad;

  // Sky dome env reflection for metal, optics, water & polished wood
  vec3 R = reflect(-V, n);
  vec3 envCol = mix(vec3(0.32, 0.30, 0.25), mix(vec3(0.78, 0.82, 0.88), vec3(0.24, 0.48, 0.82), clamp(R.y, 0., 1.)), smoothstep(-0.15, 0.15, R.y));
  vec3 envSpec = envCol * fres * (isSea ? 0.85 : (1.0 - rough) * (uVM > .5 ? 0.9 : 0.48));

  // Subtle rim highlight on first-person gun silhouette
  float rim = uVM > .5 ? pow(1.0 - ndv, 3.2) * (0.14 + metal * 0.24) * max(n.y * 0.5 + 0.6, 0.) : 0.0;

  // Crisp multi-layer PBR shading with subtle ambient cavity & Fresnel sky reflection
  vec3 diffColor = alb * (1.0 - metal * 0.56);
  float cavity = isSea ? 1.0 : mix(0.86, 1.04, clamp(microH * 1.1, 0.0, 1.0));
  vec3 col = diffColor * (amb + uSunCol * wrapNdl * sh) * (uVM > .5 ? mix(0.94, 1.04, microH) : cavity)
    + uSunCol * spec * (0.58 + alb * 0.42)
    + envSpec * (0.42 + alb * 0.58)
    + envCol * rim;
  col = pow(aces(col * uExposure), vec3(1. / 2.2));

  // Crisp sunlit aerial perspective haze
  float f = uVM > .5 ? 0. : 1. - exp(-dist * uFogDen);
  col = mix(col, uFogCol, clamp(f, 0., .84));
  o = vec4(col, 1.);
}`;

const DEPTH_VS = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uLVP;
void main(){gl_Position=uLVP*vec4(aPos,1.);}`;

const DEPTH_FS = `#version 300 es
precision lowp float;
out vec4 o;
void main(){o=vec4(0.);}`;

const SKY_VS = `#version 300 es
uniform vec3 uR,uU,uF;
uniform vec2 uT;
out vec3 vD;
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  vec2 n=p*2.-1.;
  vD=uF+uR*n.x*uT.x+uU*n.y*uT.y;
  gl_Position=vec4(n,1.,1.);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec3 vD;
uniform vec3 uSun;
uniform float uTime;
out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);
}
float fbm(vec2 p){
  float v=0.,a=.5;
  for(int i=0;i<5;i++){v+=a*n2(p);p=p*2.04+vec2(17.1,31.7);a*=.5;}
  return v;
}
void main(){
  vec3 d=normalize(vD);
  float y=d.y;
  // Crisp sunlit PUBG Erangel blue sky & pale misty ocean horizon
  vec3 hor=vec3(.78,.85,.92), mid=vec3(.44,.66,.90), zen=vec3(.16,.40,.76), sea=vec3(.24,.46,.62);
  vec3 c=mix(hor,mid,smoothstep(0.,.22,max(y,0.)));
  c=mix(c,zen,pow(clamp(y,0.,1.),.65));
  if(y<0.)c=mix(hor,sea,smoothstep(0.,0.35,-y));
  float s=max(dot(d,uSun),0.);
  // Sun disc + warm atmospheric corona
  c+=vec3(1.,.92,.76)*(pow(s,950.)*8.+pow(s,32.)*.42+pow(s,6.)*.14);
  // Two-layer atmospheric sky: high wispy cirrus streaks + drifting volumetric cumulus clouds
  if(y>.02){
    vec2 qc=d.xz/(y+.18)*0.65 + vec2(uTime*.0025, -uTime*.001);
    float cirrus=smoothstep(.54,.84,fbm(qc*vec2(1.8,0.65)));
    c=mix(c,vec3(.96,.98,1.),cirrus*.32*smoothstep(.02,.28,y));
    vec2 q=d.xz/(y+.24)*1.12 + vec2(uTime*.005, uTime*.0015);
    float cl=fbm(q);
    float dens=smoothstep(.48,.78,cl);
    float edge=smoothstep(.46,.64,fbm(q + uSun.xz*.09));
    vec3 cloudDark=vec3(.66,.74,.84);
    vec3 cloudLit=vec3(1.,.99,.96);
    vec3 cloudCol=mix(cloudLit,cloudDark,edge*.44);
    c=mix(c,cloudCol,dens*.76*smoothstep(.02,.20,y));
  }
  o=vec4(c,1.);
}`;

const FX_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUv;
layout(location=2) in vec4 aCol;
uniform mat4 uVP;
out vec2 vUv;
out vec4 vC;
void main(){
  vUv=aUv;
  vC=aCol;
  gl_Position=uVP*vec4(aPos,1.);
}`;

const FX_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
in vec4 vC;
uniform float uSoft;
out vec4 o;
void main(){
  float a;
  if(uSoft>1.5){a=pow(max(clamp(1.-abs(vUv.y-.5)*2.,0.,1.),1e-4),1.2)*smoothstep(0.,.12,vUv.x)*smoothstep(1.,.88,vUv.x);}
  else if(uSoft>1.2){a=vC.a;}
  else if(uSoft>.65){float d=length(vUv-.5)*2.;a=pow(max(clamp(1.-d,0.,1.),1e-4),1.4);}
  else if(uSoft>.2){float d=length(vUv-.5)*2.;a=smoothstep(1.,.22,d);}
  else{float d=length(vUv-.5)*2.;a=step(d,1.);}
  o=vec4(vC.rgb,vC.a*a);
  if(o.a<.003)discard;
}`;

const GFX = [
  { cap: 1.0, sh: 0, tex: 256 },
  { cap: 1.35, sh: 1024, tex: 512 },
  { cap: 1.75, sh: 2048, tex: 512 },
  { cap: 2.0, sh: 4096, tex: 1024 },
];

const SUN = (() => {
  const v = [0.58, 0.56, 0.44];
  const l = Math.hypot(...v);
  return v.map((x) => x / l) as [number, number, number];
})();

const FOGC: [number, number, number] = [0.74, 0.82, 0.90];

const BOT_NAMES = [
  'Viper', 'Ghost', 'Kestrel', 'Nomad', 'Cipher', 'Specter', 'Raven', 'Atlas',
  'Maverick', 'Talon', 'Rook', 'Jackal', 'Cobra', 'Titan', 'Wraith', 'Hunter',
  'Lynx', 'Falcon', 'Echo', 'Nova', 'Apex', 'Dagger', 'Striker', 'Delta',
  'Sable', 'Bishop', 'Hawk', 'Orion', 'Pulse', 'Drift',
];

const KILL_TXT = [
  '',
  'FIRST TAKE DOWN',
  '2ND TAKE DOWN · DOUBLE KILL',
  '3RD TAKE DOWN · TRIPLE KILL',
  '4TH TAKE DOWN · QUAD KILL',
  'MEGA KILL',
  'MONSTER KILL',
  'UNSTOPPABLE',
];

function h2(x: number, y: number, s: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function vn(x: number, y: number, per: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % per) + per) % per, x1 = (x0 + 1) % per;
  const y0 = ((yi % per) + per) % per, y1 = (y0 + 1) % per;
  return lerp(lerp(h2(x0, y0, s), h2(x1, y0, s), u), lerp(h2(x0, y1, s), h2(x1, y1, s), u), v);
}

function fbm(u: number, v: number, base: number, oct: number, s: number): number {
  let r = 0, a = 0.5, f = base, n = 0;
  for (let i = 0; i < oct; i++) {
    r += a * vn(u * f, v * f, f, s + i * 17);
    n += a; a *= 0.5; f *= 2;
  }
  return r / n;
}

const TEXFN: ((u: number, v: number) => [number, number, number])[] = [
  // 0: Seamless Weathered Stucco Plaster (fine trowel marks + subtle aggregate, zero horizontal seam)
  (u, v) => {
    const n = fbm(u, v, 4, 5, 1), f = fbm(u, v, 18, 4, 2), trowel = Math.sin((u * 3 + n * 1.6) * PI2) * 0.02;
    const k = (0.85 + 0.22 * n + trowel) * (0.93 + 0.14 * f);
    return [216 * k, 200 * k, 172 * k];
  },
  // 1: High-Detail Masonry Brick (recessed sandy mortar + color-varied kilned brick + micro pitting)
  (u, v) => {
    const rows = 10, r = Math.floor(v * rows), off = (r & 1) ? 0.125 : 0;
    const bu = ((u + off) * 5) % 1, bv = (v * rows) % 1, bi = Math.floor((u + off) * 5) + r * 9;
    const mortar = bu < 0.048 || bv < 0.088;
    if (mortar) {
      const k = 0.72 + 0.28 * fbm(u, v, 24, 3, 3);
      return [170 * k, 162 * k, 150 * k];
    }
    const edgeShade = (bu < 0.08 || bu > 0.96 || bv < 0.14 || bv > 0.92) ? 0.86 : 1.0;
    const k = (0.66 + 0.48 * h2(bi, r, 9)) * (0.84 + 0.30 * fbm(u, v, 28, 3, 4)) * edgeShade;
    return [160 * k, 84 * k, 60 * k];
  },
  // 2: Fine Desert Sand, Wind Ripples & Pebbles
  (u, v) => {
    const n = fbm(u, v, 6, 4, 7), rip = Math.sin((u * 10 + n * 2.4) * PI2) * 0.042;
    const f = fbm(u, v, 36, 3, 12);
    const peb = h2(Math.floor(u * 64), Math.floor(v * 64), 15) > 0.985 ? 0.72 : 1;
    const k = (0.82 + 0.24 * n + rip + (f - 0.5) * 0.12) * peb;
    return [198 * k, 174 * k, 128 * k];
  },
  // 3: Detailed Reinforced Wood Crate (planks, frame, diagonal brace, nail heads & organic knots)
  (u, v) => {
    const b = 0.085, edge = u < b || u > 1 - b || v < b || v > 1 - b;
    const brace = Math.abs(u - v) < 0.048 || Math.abs(u + v - 1) < 0.048;
    const grain = Math.sin((v * 26 + fbm(u, v, 4, 4, 11) * 5.2) * PI2 * 0.5) * 0.5 + 0.5;
    let k = 0.64 + 0.38 * grain * (0.88 + 0.22 * fbm(u, v, 16, 2, 14));
    if (edge || brace) k *= 1.1;
    if ((Math.abs(v - 0.33) < 0.01 || Math.abs(v - 0.67) < 0.01) && !edge) k *= 0.48;
    if ((Math.abs(u - b) < 0.008 || Math.abs(u - (1 - b)) < 0.008) && (v > b && v < 1 - b)) k *= 0.56;
    const nu = (u * 8) % 1, nv = (v * 8) % 1;
    if ((edge) && Math.hypot(nu - 0.5, nv - 0.5) < 0.08) k *= 0.42; // corner rivets/nails
    return [156 * k, 108 * k, 64 * k];
  },
  // 4: Riveted Industrial Steel Panel (beveled seams + fastener bolts + brushed patina)
  (u, v) => {
    const su = (u * 2) % 1, sv = (v * 2) % 1;
    const seam = su < 0.018 || su > 0.982 || sv < 0.018 || sv > 0.982;
    const bevel = su < 0.036 || su > 0.964 || sv < 0.036 || sv > 0.964;
    let k = 0.86 + 0.16 * fbm(u, v, 10, 4, 6) + 0.06 * vn(u * 4, v * 28, 4, 2);
    if (seam) k *= 0.46;
    else if (bevel) k *= 1.12;
    const rDist = Math.min(Math.abs(su - 0.06), Math.abs(su - 0.94));
    const rSpace = (sv * 6) % 1;
    if (rDist < 0.014 && Math.abs(rSpace - 0.5) < 0.08) k *= 0.62; // rivet dots
    return [108 * k, 116 * k, 126 * k];
  },
  // 5: Smooth Clean Surface
  (u, v) => { const k = 0.95 + 0.05 * fbm(u, v, 8, 2, 8); return [240 * k, 240 * k, 240 * k]; },
  // 6: Poured Architectural Concrete (formwork grid + tie-rod holes + aggregate mottling)
  (u, v) => {
    const n = fbm(u, v, 5, 5, 10), f = fbm(u, v, 28, 3, 13);
    const fu = (u * 2) % 1, fv = (v * 2) % 1;
    const seam = (fu < 0.012 || fv < 0.012) ? 0.80 : 1.0;
    const hole = (Math.hypot(fu - 0.14, fv - 0.22) < 0.02 || Math.hypot(fu - 0.86, fv - 0.22) < 0.02 || Math.hypot(fu - 0.14, fv - 0.78) < 0.02 || Math.hypot(fu - 0.86, fv - 0.78) < 0.02) ? 0.52 : 1.0;
    const k = (0.76 + 0.34 * n) * (0.93 + 0.14 * f) * seam * hole;
    return [156 * k, 154 * k, 148 * k];
  },
  // 7: Weathered Hazard Stripes (scuffed industrial paint)
  (u, v) => {
    const s = ((u + v) * 6) % 1 < 0.5;
    const scuff = fbm(u, v, 14, 3, 12);
    const k = 0.82 + 0.24 * scuff;
    return s ? [230 * k, 182 * k, 32 * k] : [34 * k, 36 * k, 40 * k];
  },
  // 8: Natural Ashlar Stone & Limestone Rock (varied chiselled blocks + mortar crevice AO)
  (u, v) => {
    const n = fbm(u, v, 6, 5, 13), r = Math.floor(v * 4), off = (r & 1) ? 0.5 : 0;
    const bu = ((u * 3 + off) % 1 + 1) % 1, bv = (v * 4) % 1;
    const id = Math.floor(u * 3 + off) + r * 5, e = Math.min(bu, 1 - bu, bv, 1 - bv);
    let k = 0.76 + 0.28 * h2(id, r, 21) + 0.28 * (n - 0.5);
    k *= e < 0.03 ? 0.54 : e < 0.078 ? 0.82 + e * 2.0 : 1;
    return [168 * k, 160 * k, 146 * k];
  },
  // 9: Corrugated Metal Sheet (smooth rib lighting + subtle oxidized rust patina)
  (u, v) => {
    const rib = Math.sin(u * PI2 * 12);
    const rust = clamp((fbm(u, v, 4, 4, 19) - 0.58) * 3.2, 0, 1);
    const k = 0.76 + 0.22 * rib + 0.09 * fbm(u, v, 12, 3, 17);
    return [lerp(152 * k, 122, rust), lerp(154 * k, 74, rust), lerp(160 * k, 52, rust)];
  },
  // 10: Legacy Grass
  (u, v) => { const n = fbm(u, v, 8, 4, 22), k = 0.78 + 0.36 * n; return [92 * k, 124 * k, 64 * k]; },
  // 11: Smooth Satin Brushed Parkerized Gunmetal (anisotropic machined sheen + subtle edge patina)
  (u, v) => {
    const streak = vn(u * 4, v * 28, 4, 31) * 0.52 + fbm(u, v, 8, 4, 32) * 0.48;
    const oil = fbm(u, v, 5, 3, 35);
    const k = (0.82 + 0.28 * streak) * (0.94 + 0.12 * oil);
    return [114 * k, 122 * k, 134 * k];
  },
  // 12: Rich Oiled Walnut Rifle Wood Grain (multi-band heartwood rings)
  (u, v) => {
    const w = fbm(u, v, 3, 4, 41);
    const g = Math.sin((v * 7.5 + w * 2.6) * PI2) * 0.5 + 0.5;
    const pores = fbm(u, v, 20, 3, 43);
    const k = (0.76 + 0.36 * g) * (0.92 + 0.16 * pores);
    return [154 * k, 84 * k, 42 * k];
  },
  // 13: Clean Matte Tactical FDE Polymer (fine bead-blasted texture)
  (u, v) => {
    const f = fbm(u, v, 12, 4, 51);
    const k = 0.89 + 0.18 * f;
    return [186 * k, 173 * k, 152 * k];
  },
  // 14: Olive Cerakote Matte Military Coating (subtle brushed armor wear)
  (u, v) => {
    const n = fbm(u, v, 8, 4, 61);
    const wear = fbm(u, v, 20, 2, 63);
    const k = (0.86 + 0.22 * n) * (0.94 + 0.10 * wear);
    return [144 * k, 154 * k, 124 * k];
  },
  // 15: Weathered Highway Asphalt Gravel (crisp stone aggregate + fine tar fractures)
  (u, v) => {
    const n = fbm(u, v, 6, 4, 71);
    const grav = fbm(u, v, 32, 3, 72);
    const crack = Math.abs(fbm(u, v, 4, 4, 73) - 0.5) < 0.011 ? 0.64 : 1;
    const k = (0.68 + 0.26 * n) * (0.84 + 0.34 * grav) * crack;
    return [90 * k, 91 * k, 96 * k];
  },
  // 16: Terracotta / Slate Overlapping Roof Shingles (deep shadow lip + lichen moss specks)
  (u, v) => {
    const rows = 12, r = Math.floor(v * rows), off = (r & 1) ? 0.5 : 0;
    const tu = ((u * 8 + off) % 1 + 1) % 1, tv = (v * rows) % 1;
    const sh = 0.70 + 0.34 * tv + 0.14 * h2(Math.floor(u * 8 + off), r, 81);
    const seam = tu < 0.055 || tv < 0.11 ? 0.58 : 1;
    const moss = clamp((fbm(u, v, 7, 3, 82) - 0.64) * 2.8, 0, 1);
    const k = sh * seam;
    return [lerp(184 * k, 86, moss), lerp(118 * k, 104, moss), lerp(90 * k, 64, moss)];
  },
  // 17: Reflective Window / Optic / Ocean Glass Gradient
  (u, v) => {
    const refl = smoothstep(0.12, 0.88, 1 - v + u * 0.25);
    const wave = fbm(u, v, 10, 3, 88) * 0.12;
    const k = 0.74 + 0.52 * refl + wave;
    return [70 * k, 120 * k, 156 * k];
  },
  // 18: Deep Furrowed Tree Bark (layered vertical ridges + lichen patches)
  (u, v) => {
    const ridge = fbm(u * 3.5, v * 0.7, 9, 4, 91);
    const f = fbm(u, v, 24, 3, 92);
    const k = 0.44 + 0.74 * ridge * (0.82 + 0.30 * f);
    return [126 * k, 98 * k, 72 * k];
  },
  // 19: Lush Multi-Tone Forest Canopy Leaves (sunlit tips + deep shadowed inner fronds)
  (u, v) => {
    const cl = fbm(u, v, 12, 4, 101);
    const lf = fbm(u, v, 34, 3, 102);
    const k = (0.56 + 0.58 * cl) * (0.76 + 0.42 * lf);
    return [lerp(78, 150, lf) * k, lerp(118, 184, cl) * k, lerp(56, 98, lf) * k];
  },
  // 20: Erangel Meadow Grass & Wild Clover Soil
  (u, v) => {
    const n = fbm(u, v, 6, 5, 111);
    const blade = fbm(u, v, 36, 4, 112);
    const dry = clamp((fbm(u, v, 3, 4, 113) - 0.48) * 2.2, 0, 1);
    const flower = h2(Math.floor(u * 72), Math.floor(v * 72), 118) > 0.996 ? 1.25 : 1.0;
    const k = (0.72 + 0.34 * n) * (0.84 + 0.30 * blade) * flower;
    return [lerp(92, 154, dry) * k, lerp(130, 148, dry) * k, lerp(62, 78, dry) * k];
  },
];

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export class StrikeZoneEngine {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  cb: EngineCallbacks;
  hud: HudDomRefs = {
    radar: null, bigMapC: null, sCT: null, sT: null, sTm: null, alive: null,
    zoneH: null, bombH: null, prompt: null, healBar: null, healWrap: null, healText: null,
    feed: null, xh: null, xt: null, xb: null, xl: null, xr: null, hm: null,
    dmg: null, kn: null, banner: null, sub: null, hp: null, hpVal: null,
    hpBar: null, arVal: null, arBar: null, medVal: null, vehWrap: null,
    vehVal: null, ammoWrap: null, wn: null, ammoCur: null, ammoRes: null,
    hurt: null, zoneV: null, flash: null, scope: null, scope1: null,
    scope2: null, scope4: null, scoreBox: null, opticLabel: null, bAct: null,
    compass: null, distSafe: null, pingEl: null,
  };

  S: GameSettings;
  XP: number;
  matchXP = 0;
  net: NetClient;
  isSoftwareGl = false;

  private PL: ProgInfo;
  private PD: ProgInfo;
  private PS: ProgInfo;
  private PF: ProgInfo;
  private TEX: WebGLTexture | null;
  private DUMMY_SH: WebGLTexture | null;
  private shSize = 0;
  private shTex: WebGLTexture | null = null;
  private shFbo: WebGLFramebuffer | null = null;
  private skyVao: WebGLVertexArrayObject | null = null;

  private worldB: Batch;
  private dynB: Batch;
  private vmB: Batch;
  private fxAdd: Batch;
  private fxAlp: Batch;
  private fxDecal: Batch;
  private fxShadow: Batch;
  private fxBeam: Batch;
  private world: World;

  private Wpx = 1;
  private Hpx = 1;
  private ASPECT = 1;
  private baseHFov = 92 * D2R;
  private rafId = 0;
  private lastNow = 0;
  private destroyed = false;
  private netSendT = 0;
  private botSyncT = 0;
  private vehSyncT = 0;
  private zoneSyncT = 0;
  private hudSyncT = 0;
  private hitstop = 0;
  private nextLootId = 5000;
  private nextDropId = 1;
  private airdropTimer = 18;
  private roadkillCd = new Map<string, number>();
  private remoteTargets = new Map<string, { x: number; y: number; z: number; yaw: number; pitch: number }>();

  uiState: UiScreenState = 'title';
  bigMapOpen = false;
  buyOpen = false;
  mode = 1;
  state: 'menu' | 'br' | 'freeze' | 'live' | 'endRound' | 'over' = 'menu';
  time = 0;
  round = 0;
  sCT = 0;
  sT = 0;
  timer = 90;
  fb = 0;
  streak = 0;
  mkT = -99;
  mkN = 0;
  bannerT = 0;
  bannerTxt = '';
  subTxt = '';
  hmT = 0;
  hmHs = false;
  flashA = 0;
  dmgArcs = [0, 0, 0, 0];
  keys = new Set<string>();
  pointerLocked = false;
  private lastModeBuilt = -1;
  private lastSeedBuilt = -1;

  input = {
    mx: 0,
    my: 0,
    touchMx: 0,
    touchMy: 0,
    fire: false,
    fireHeld: false,
    jump: false,
    jumpT: 0,
    jumpHeld: false,
    touchBrake: false,
    reload: false,
    run: false,
    runKey: false,
    act: false,
    actPrev: false,
  };

  P: Entity & {
    primary: string;
    primary2: string;
    secondary: string;
    cur: string;
    inv: Record<string, { mag: number; res: number }>;
    wantCrouch: boolean;
    ads: number;
    scopeLvl: number;
    hasOptic: { 1: boolean; 2: boolean; 4: boolean };
    swapT: number;
    punchP: number;
    punchY: number;
    shotIdx: number;
    fireGrow: number;
    spread: number;
    bob: number;
    reloading: boolean;
    kick: number;
    shake: number;
    eyeY: number;
    prevCur: string;
    hurtT: number;
    medkits: number;
    healing: number;
    medStage: number;
    slash: number;
    sprint: number;
    bombAct: number;
  };

  bots: Entity[] = [];
  remotes = new Map<string, Entity>();
  brLoot: BRLootItem[] = [];
  airdrops: AirdropCrate[] = [];
  drops: DropItem[] = [];
  meds: { x: number; z: number }[] = [];
  vehicles: VehicleState[] = [];
  PT: Particle[] = [];
  TR: Tracer[] = [];
  DC: Decal[] = [];
  feed: FeedEntry[] = [];
  noises: { x: number; z: number; team: number; t: number; r: number }[] = [];

  plane = { on: false, sx: 0, sz: 0, ex: 0, ez: 0, x: 0, y: 210, z: 0, yaw: 0, t: 0, dur: 26 };
  zone = { cx: 0, cz: 0, r: 680, nx: 0, nz: 0, nr: 390, sx: 0, sz: 0, sr: 680, phase: 0, t: 32, shrinking: false, dmgT: 0 };
  bomb: {
    st: 'carried' | 'planted' | 'defused' | 'exploded';
    carrier: Entity | null;
    site: number;
    x: number;
    z: number;
    t: number;
    beepT: number;
    prog: number;
    who: Entity | null;
  } | null = null;

  CAM = { x: 0, y: 12, z: 40, yaw: 0, pitch: 0, fov: 1, roll: 0, fx: 0, fy: 0, fz: -1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0 };

  constructor(canvas: HTMLCanvasElement, cb: EngineCallbacks) {
    this.canvas = canvas;
    this.cb = cb;
    this.S = loadSettings();
    this.XP = loadXP();
    this.mode = this.S.mode;

    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('WebGL2 is required to run Strike Zone.');
    this.gl = gl;

    // Detect software WebGL (SwiftShader / llvmpipe)
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        const rend = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
        if (/swiftshader|llvmpipe|software/i.test(rend)) {
          this.isSoftwareGl = true;
        }
      }
    } catch {
      // ignore
    }

    this.PL = this.mkProg(LIT_VS, LIT_FS, 'lit');
    this.PD = this.mkProg(DEPTH_VS, DEPTH_FS, 'depth');
    this.PS = this.mkProg(SKY_VS, SKY_FS, 'sky');
    this.PF = this.mkProg(FX_VS, FX_FS, 'fx');
    this.TEX = this.makeTexArray();
    this.DUMMY_SH = this.makeDummyShadow();
    this.skyVao = gl.createVertexArray();
    this.setupShadow();

    this.worldB = new Batch(gl, 1600000, 12, false);
    this.dynB = new Batch(gl, 380000, 12, true);
    this.vmB = new Batch(gl, 96000, 12, true);
    this.fxAdd = new Batch(gl, 8000, 9, true);
    this.fxAlp = new Batch(gl, 10000, 9, true);
    this.fxDecal = new Batch(gl, 2600, 9, true);
    this.fxShadow = new Batch(gl, 1600, 9, true);
    this.fxBeam = new Batch(gl, 1800, 9, true);
    this.world = new World(this.worldB);

    this.P = {
      ...this.mkEnt(TEAM_CT, this.S.name || 'Soldier', false, 'p0'),
      primary: this.S.primary,
      primary2: this.S.primary2,
      secondary: this.S.secondary,
      cur: this.S.primary,
      inv: {},
      wantCrouch: false,
      ads: 0,
      scopeLvl: 0,
      hasOptic: { 1: true, 2: false, 4: false },
      swapT: 0,
      punchP: 0,
      punchY: 0,
      shotIdx: 0,
      fireGrow: 0,
      spread: 0.3,
      bob: 0,
      reloading: false,
      kick: 0,
      shake: 0,
      eyeY: 1.62,
      prevCur: 'usp',
      hurtT: 0,
      medkits: 2,
      healing: 0,
      medStage: 0,
      slash: 0,
      sprint: 0,
      bombAct: 0,
    };

    this.net = new NetClient();
    this.bindNetHandlers();

    this.ensureWorld(this.S.mode, 2026);
    this.setupBRMatch(2026);
    this.resize();
    this.bindEvents();
    this.setScreen('title');

    this.lastNow = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private mkProg(vs: string, fs: string, name: string): ProgInfo {
    const gl = this.gl;
    const p = gl.createProgram()!;
    for (const [t, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as [number, string][]) {
      const s = gl.createShader(t)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error(name, gl.getShaderInfoLog(s));
      }
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error(name, gl.getProgramInfoLog(p));
    }
    const u: Record<string, WebGLUniformLocation | null> = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i);
      if (a) u[a.name] = gl.getUniformLocation(p, a.name);
    }
    return { p, u };
  }

  private makeTexArray(): WebGLTexture | null {
    const gl = this.gl;
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 1024;
    const nav = navigator as Navigator & { deviceMemory?: number };
    const mem = nav.deviceMemory ?? 4;
    const cores = nav.hardwareConcurrency ?? 4;
    // Push flagship phones up to 2048px when GPU + RAM allow; safe fallback on older phones / SwiftShader
    const gpuCap = (this.S.gfx === 3 && maxTex >= 4096 && mem >= 6 && cores >= 6) ? 2048 : GFX[this.S.gfx].tex;
    const N = Math.min(maxTex, this.isSoftwareGl ? 512 : gpuCap);
    const L = TEXFN.length;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(N)) + 1, gl.RGBA8, N, N, L);
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const x = c.getContext('2d')!;
    const id = x.createImageData(N, N);
    for (let l = 0; l < L; l++) {
      const f = TEXFN[l];
      const d = id.data;
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const p = f((i + 0.5) / N, (j + 0.5) / N);
          const o = (j * N + i) * 4;
          d[o] = clamp(p[0], 0, 255);
          d[o + 1] = clamp(p[1], 0, 255);
          d[o + 2] = clamp(p[2], 0, 255);
          d[o + 3] = 255;
        }
      }
      x.putImageData(id, 0, 0);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, l, N, N, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    }
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    // Max anisotropic filtering (eliminates oblique-angle blur/pixelation on ground & roads!)
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) {
      const maxA = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4;
      gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, maxA));
    }
    return t;
  }

  private makeDummyShadow(): WebGLTexture | null {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    return t;
  }

  private setupShadow(): void {
    const gl = this.gl;
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    const n = this.isSoftwareGl ? 0 : Math.min(maxTex, GFX[this.S.gfx].sh);
    if (n === this.shSize) return;
    if (this.shTex) gl.deleteTexture(this.shTex);
    if (this.shFbo) gl.deleteFramebuffer(this.shFbo);
    this.shSize = n;
    this.shTex = null;
    this.shFbo = null;
    if (!n) return;
    this.shTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize = (): void => {
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, GFX[this.S.gfx].cap);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(2, Math.floor((rect.width || window.innerWidth) * pr));
    const h = Math.max(2, Math.floor((rect.height || window.innerHeight) * pr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.Wpx = w;
    this.Hpx = h;
    this.ASPECT = w / h;
  };

  private mkEnt(team: number, name: string, isBot: boolean, id: string): Entity {
    return {
      id, isBot, isRemote: false, team, name,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      r: 0.3, h: 1.78, onGround: true, landed: false,
      yaw: 0, pitch: 0, hp: 100, armor: 100, alive: true,
      kills: 0, deaths: 0, wk: 'ak', mag: 30, res: 90,
      reloadT: 0, fireT: 0, flashT: 0, animT: 0, deathT: 0,
      hitT: 0, hitDX: 0, hitDZ: 0, fallDir: 0, spin: 0,
      lastShot: -9, stepT: 0, speedNow: 0, para: 0, veh: null,
      optic: 1, crouch: 0, landT: 0,
      path: [], pathT: 0, target: null, lastKnown: null,
      seenT: 99, alertT: 0, strafeDir: 1, strafeT: 1,
      burstT: 0, jumpAt: 3, skill: 0.5, colorSeed: 0,
      archetype: 'rusher', destX: 0, destZ: 0,
    };
  }

  private allEntities(): Entity[] {
    return [this.P, ...this.bots, ...this.remotes.values()];
  }

  private isEnemy(a: Entity, b: Entity): boolean {
    if (a === b) return false;
    if (this.mode === 1 && !(this.net.active && this.net.coop)) return true;
    return a.team !== b.team;
  }

  private curW() {
    return WEAPONS[this.P.cur] || WEAPONS.knife;
  }

  private curInv() {
    return this.P.inv[this.P.cur];
  }

  private eyePos(): [number, number, number] {
    return [this.P.x, this.P.y + this.P.eyeY, this.P.z];
  }

  private ensureWorld(mode: number, seed: number): void {
    if (this.lastModeBuilt === mode && this.lastSeedBuilt === seed) return;
    this.mode = mode;
    this.lastModeBuilt = mode;
    this.lastSeedBuilt = seed;
    this.world.build(mode, seed);
    this.PT.length = 0;
    this.TR.length = 0;
    this.DC.length = 0;
  }

  private setScreen(s: UiScreenState, summary?: EndMatchSummary): void {
    this.uiState = s;
    document.body.dataset.state = s;
    if (s !== 'playing') {
      if (document.pointerLockElement === this.canvas) {
        try { document.exitPointerLock(); } catch { /* ignore */ }
      }
      this.keys.clear();
      this.input.mx = 0;
      this.input.my = 0;
      this.input.touchMx = 0;
      this.input.touchMy = 0;
      this.input.fire = false;
      this.input.jump = false;
      this.input.jumpT = 0;
      this.input.jumpHeld = false;
      this.input.touchBrake = false;
      this.input.runKey = false;
      this.input.act = false;
    }
    this.cb.onScreenChange(s, summary);
  }

  updateSettings(patch: Partial<GameSettings>): void {
    const prevMode = this.S.mode;
    const prevGfx = this.S.gfx;
    this.S = { ...this.S, ...patch };
    saveSettings(this.S);
    if (patch.name !== undefined) this.P.name = this.S.name || 'Soldier';
    if (this.S.gfx !== prevGfx) this.setupShadow();
    if (this.S.mode !== prevMode && this.uiState === 'title') {
      this.ensureWorld(this.S.mode, 2026);
      if (this.S.mode === 1) this.setupBRMatch(2026);
    }
    this.cb.onSettingsChange(this.S, this.XP);
  }

  toggleMute(): void {
    Aud.init();
    Aud.setMuted(!Aud.muted);
    this.cb.onMutedChange(Aud.muted);
  }

  toggleBigMap(): void {
    if (this.uiState !== 'playing') return;
    this.bigMapOpen = !this.bigMapOpen;
    this.cb.onBigMapChange(this.bigMapOpen);
  }

  toggleBuy(): void {
    if (this.uiState !== 'playing' || this.mode !== 0 || this.state !== 'freeze') return;
    this.buyOpen = !this.buyOpen;
    this.cb.onBuyChange(this.buyOpen);
  }

  applyLoadout(primary: string, primary2: string, secondary: string): void {
    this.updateSettings({ primary, primary2, secondary });
    if (this.mode === 0 && (this.state === 'freeze' || this.state === 'live')) {
      this.giveLoadout();
      this.notifySlot();
    }
  }

  startSoloMatch(): void {
    Aud.init();
    Aud.resume();
    this.net.leaveRoom();
    this.remotes.clear();
    this.beginMatch(this.S.mode, Math.floor(Math.random() * 99999) + 1);
  }

  pause(): void {
    if (this.uiState !== 'playing') return;
    this.bigMapOpen = false;
    this.buyOpen = false;
    this.cb.onBigMapChange(false);
    this.cb.onBuyChange(false);
    this.setScreen('paused');
  }

  resume(): void {
    if (this.uiState !== 'paused') return;
    this.setScreen('playing');
    this.canvas.focus();
  }

  quitToMenu(): void {
    this.bigMapOpen = false;
    this.buyOpen = false;
    this.cb.onBigMapChange(false);
    this.cb.onBuyChange(false);
    this.state = 'menu';
    this.setScreen('title');
  }

  restartMatch(): void {
    if (this.net.active && this.net.isHost) {
      this.net.startMatch();
    } else {
      this.startSoloMatch();
    }
  }

  private beginMatch(mode: number, seed: number): void {
    this.mode = mode;
    this.ensureWorld(mode, seed);
    this.bigMapOpen = false;
    this.buyOpen = false;
    this.cb.onBigMapChange(false);
    this.cb.onBuyChange(false);
    this.matchXP = 0;
    this.fb = 0;
    this.streak = 0;
    this.mkN = 0;
    this.feed.length = 0;
    this.PT.length = 0;
    this.TR.length = 0;
    this.DC.length = 0;
    this.sCT = 0;
    this.sT = 0;
    this.round = 0;
    this.P.kills = 0;
    this.P.deaths = 0;
    this.P.name = this.S.name || 'Soldier';

    if (mode === 1) {
      this.state = 'br';
      this.setupBRMatch(seed);
      this.spawnBRMatch();
      this.banner('BATTLE ROYALE', 'Press SPACE or JUMP to drop from the cargo plane', 3.4);
    } else {
      this.startArenaRound();
    }
    this.notifySlot();
    this.setScreen('playing');
    this.updateHUD();
    this.canvas.focus();
    // Auto-clear active button focus
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  private giveLoadout(): void {
    const P = this.P;
    if (this.mode === 1) {
      P.primary = 'knife';
      P.primary2 = 'knife';
      P.secondary = this.S.secondary || 'usp';
      P.inv = {};
      const sw = WEAPONS[P.secondary] || WEAPONS.usp;
      P.inv[P.secondary] = { mag: sw.mag, res: sw.mag * 2 };
      P.inv.knife = { mag: 0, res: 0 };
      P.cur = P.secondary;
      P.hasOptic = { 1: true, 2: false, 4: false };
      P.optic = 1;
    } else {
      P.primary = this.S.primary;
      P.primary2 = this.S.primary2 === this.S.primary ? (this.S.primary === 'smg' ? 'm4' : 'smg') : this.S.primary2;
      P.secondary = this.S.secondary;
      P.inv = {};
      for (const k of [P.primary, P.primary2, P.secondary, 'knife']) {
        const w = WEAPONS[k] || WEAPONS.ak;
        P.inv[k] = { mag: w.mag, res: w.res };
      }
      P.cur = P.primary;
      P.hasOptic = { 1: true, 2: true, 4: true };
      P.optic = 1;
    }
    P.reloading = false;
    P.reloadT = 0;
    P.swapT = 0.35;
    P.scopeLvl = 0;
    P.ads = 0;
    if (this.hud.opticLabel) this.hud.opticLabel.textContent = `${P.optic}x`;
  }

  private setupBRMatch(seed: number): void {
    const R = mkRng(seed + 99);
    this.brLoot = [];
    this.airdrops = [];
    this.vehicles = [];
    this.drops = [];
    this.meds = [];
    this.nextLootId = 5000;
    this.nextDropId = 1;
    this.airdropTimer = 18;
    this.roadkillCd.clear();
    const guns = ['ak', 'm4', 'scar', 'smg', 'sg', 'lmg', 'dmr', 'awp', 'awm', 'deag'];
    const weights = [0.16, 0.16, 0.12, 0.18, 0.11, 0.07, 0.08, 0.04, 0.03, 0.05];
    const pickGun = () => {
      const x = R();
      let s = 0;
      for (let i = 0; i < guns.length; i++) {
        s += weights[i];
        if (x <= s) return guns[i];
      }
      return 'ak';
    };
    for (let i = 0; i < this.world.brLootSpots.length; i++) {
      const sp = this.world.brLootSpots[i];
      const t = R();
      let item: Omit<BRLootItem, 'id' | 'x' | 'y' | 'z' | 'taken'>;
      if (t < 0.46) item = { k: 'gun', wk: pickGun() };
      else if (t < 0.62) item = { k: 'scope', lvl: R() < 0.55 ? 2 : 4 };
      else if (t < 0.78) item = { k: 'armor' };
      else if (t < 0.92) item = { k: 'med' };
      else item = { k: 'ammo' };
      const x = sp[0] + (R() - 0.5) * 0.8;
      const z = sp[2] + (R() - 0.5) * 0.8;
      this.brLoot.push({ id: i, x, y: this.world.groundY(x, z), z, taken: false, ...item });
    }
    for (let i = 0; i < this.world.brVehSpots.length; i++) {
      const v = this.world.brVehSpots[i];
      this.vehicles.push({
        id: i, kind: v.kind, x: v.x, y: this.world.groundY(v.x, v.z), z: v.z,
        vx: 0, vz: 0, yaw: v.yaw, steer: 0, pitch: 0, roll: 0, wSpin: 0,
        hp: v.kind === 'jeep' ? 460 : 320, maxHp: v.kind === 'jeep' ? 460 : 320, occ: null,
      });
    }
    const ang = R() * PI2;
    const cx = (R() - 0.5) * 140;
    const cz = (R() - 0.5) * 140;
    const dx = Math.cos(ang), dz = Math.sin(ang);
    this.plane = {
      on: true, sx: cx - dx * 490, sz: cz - dz * 490, ex: cx + dx * 490, ez: cz + dz * 490,
      x: cx - dx * 490, y: 210, z: cz - dz * 490, yaw: Math.atan2(-dx, -dz), t: 0, dur: 26,
    };
    this.zone = {
      cx: 0, cz: 0, r: 680, sx: 0, sz: 0, sr: 680,
      nx: (R() - 0.5) * 180, nz: (R() - 0.5) * 180, nr: ZONE_PHASES[0].r,
      phase: 0, t: ZONE_PHASES[0].wait, shrinking: false, dmgT: 0,
    };
  }

  private spawnBRMatch(): void {
    const P = this.P;
    P.team = this.net.active && !this.net.coop ? (this.net.isHost ? 0 : 1) : TEAM_CT;
    P.alive = true;
    P.hp = 100;
    P.armor = 50;
    P.medkits = 2;
    P.healing = 0;
    P.medStage = 0;
    P.veh = null;
    P.para = 3;
    P.x = this.plane.x;
    P.y = this.plane.y;
    P.z = this.plane.z;
    P.vx = P.vy = P.vz = 0;
    P.yaw = this.plane.yaw;
    P.pitch = -0.3;
    P.wantCrouch = false;
    P.crouch = 0;
    P.h = 1.78;
    P.punchP = P.punchY = 0;
    this.input.run = false;
    this.input.jump = false;
    this.input.jumpT = 0;
    this.input.jumpHeld = false;
    this.input.touchBrake = false;
    this.giveLoadout();

    // Reset remote players
    for (const r of this.remotes.values()) {
      r.alive = true; r.hp = 100; r.armor = 50; r.para = 3; r.veh = null;
      r.x = this.plane.x; r.y = this.plane.y; r.z = this.plane.z;
    }

    // Spawn 29 AI bots in Battle Royale (minus remote player count).
    // In online multiplayer, host simulates authoritative bots and syncs them to clients.
    this.bots = [];
    const botCount = Math.max(0, 29 - this.remotes.size);
    const botGuns = ['ak', 'm4', 'smg', 'scar', 'sg', 'dmr'];
    const archs: ('rusher' | 'flanker' | 'marksman')[] = ['rusher', 'flanker', 'marksman'];
    for (let i = 0; i < botCount; i++) {
      const b = this.mkEnt(10 + i, BOT_NAMES[i % BOT_NAMES.length], true, `bot_${i}`);
      b.para = 3;
      b.jumpAt = 2 + rnd(0, 20);
      b.x = this.plane.x;
      b.y = this.plane.y;
      b.z = this.plane.z;
      b.armor = 40;
      b.wk = botGuns[i % botGuns.length];
      b.mag = WEAPONS[b.wk].mag;
      b.res = 120;
      b.skill = clamp(0.25 + this.S.diff * 0.2 + rnd(-0.1, 0.1), 0.15, 0.95);
      b.colorSeed = i;
      b.archetype = archs[i % archs.length];
      const poi = BR_POIS[i % BR_POIS.length];
      b.destX = poi.x + rnd(-28, 28);
      b.destZ = poi.z + rnd(-28, 28);
      this.bots.push(b);
    }
  }

  private startArenaRound(): void {
    this.round++;
    this.state = 'freeze';
    this.timer = 4;
    this.drops = [];
    this.meds = [
      [-8, 30], [8, -30], [-32, 2], [32, -2], [0, 12], [0, -12],
    ].map(([mx, mz]) => {
      const f = this.world.nearestFree(mx, mz);
      return {
        x: f ? f[0] * this.world.navCell - this.world.navHalf + 0.5 : mx,
        z: f ? f[1] * this.world.navCell - this.world.navHalf + 0.5 : mz,
      };
    });

    const pTeam = this.S.side === 1 ? TEAM_T : TEAM_CT;
    this.P.team = pTeam;
    const myZ = pTeam === TEAM_CT ? -38 : 38;
    this.P.x = 0;
    this.P.y = 0;
    this.P.z = myZ;
    this.P.vx = this.P.vy = this.P.vz = 0;
    this.P.yaw = pTeam === TEAM_CT ? Math.PI : 0; // face arena center
    this.P.pitch = 0;
    this.P.hp = 100;
    this.P.armor = 100;
    this.P.alive = true;
    this.P.medkits = 2;
    this.P.healing = 0;
    this.P.medStage = 0;
    this.P.para = 0;
    this.P.veh = null;
    this.P.wantCrouch = false;
    this.P.crouch = 0;
    this.P.h = 1.78;
    this.giveLoadout();

    // Spawn CT & T bots
    this.bots = [];
    const perTeam = this.S.squad;
    const myCount = this.bots.filter((b) => b.team === pTeam).length;
    const enemyTeam = pTeam === TEAM_CT ? TEAM_T : TEAM_CT;
    const allyCount = Math.max(0, perTeam - 1 - myCount);
    const botGuns = ['ak', 'm4', 'smg', 'scar', 'awp'];
    let idx = 0;
    const archs: ('rusher' | 'flanker' | 'marksman')[] = ['rusher', 'flanker', 'marksman'];

    for (let i = 0; i < allyCount; i++) {
      const b = this.mkEnt(pTeam, BOT_NAMES[idx % BOT_NAMES.length], true, `ally_${i}`);
      b.x = (i % 2 === 0 ? -1 : 1) * (3 + Math.floor(i / 2) * 3);
      b.z = myZ + (pTeam === TEAM_CT ? -2 : 2);
      b.yaw = pTeam === TEAM_CT ? Math.PI : 0;
      b.wk = botGuns[i % botGuns.length];
      b.mag = WEAPONS[b.wk].mag;
      b.res = 120;
      b.skill = clamp(0.35 + this.S.diff * 0.18, 0.25, 0.92);
      b.archetype = archs[i % archs.length];
      this.bots.push(b);
      idx++;
    }
    const enZ = enemyTeam === TEAM_CT ? -38 : 38;
    for (let i = 0; i < perTeam; i++) {
      const b = this.mkEnt(enemyTeam, BOT_NAMES[idx % BOT_NAMES.length], true, `en_${i}`);
      b.x = ((i - (perTeam - 1) / 2) * 3.2);
      b.z = enZ;
      b.yaw = enemyTeam === TEAM_CT ? Math.PI : 0;
      b.wk = botGuns[(i + 1) % botGuns.length];
      b.mag = WEAPONS[b.wk].mag;
      b.res = 120;
      b.skill = clamp(0.3 + this.S.diff * 0.2, 0.2, 0.95);
      b.archetype = archs[i % archs.length];
      this.bots.push(b);
      idx++;
    }

    const ts = this.allEntities().filter((e) => e.team === TEAM_T && e.alive);
    const carrier = ts.includes(this.P) ? this.P : ts[0] || null;
    this.bomb = {
      st: 'carried',
      carrier,
      site: Math.random() < 0.5 ? 0 : 1,
      x: carrier ? carrier.x : 0,
      z: carrier ? carrier.z : 0,
      t: 40,
      beepT: 0,
      prog: 0,
      who: null,
    };
    this.banner(`ROUND ${this.round}`, 'Press [B] for Loadout · Get Ready', 2.8);
  }

  private banner(title: string, sub: string, dur = 2.6): void {
    this.bannerTxt = title;
    this.subTxt = sub;
    this.bannerT = dur;
    if (this.hud.banner) {
      this.hud.banner.textContent = title;
      this.hud.banner.style.opacity = '1';
    }
    if (this.hud.sub) this.hud.sub.textContent = sub;
  }

  private kpop(html: string, cls = ''): void {
    const kn = this.hud.kn;
    if (!kn) return;
    const d = document.createElement('div');
    d.className = `kp ${cls}`;
    d.innerHTML = html;
    kn.appendChild(d);
    while (kn.children.length > 4 && kn.firstChild) kn.removeChild(kn.firstChild);
    setTimeout(() => d.remove(), 2350);
  }

  private showHit(head: boolean, kill: boolean): void {
    this.hmT = kill ? 0.26 : 0.16;
    this.hmHs = head || kill;
    Aud.hit(head);
    if (this.hud.hm) {
      this.hud.hm.classList.toggle('hs', this.hmHs);
      this.hud.hm.style.opacity = '1';
    }
  }

  private hurtFrom(att: Entity | null): void {
    if (!att) return;
    const ang = Math.atan2(att.x - this.P.x, att.z - this.P.z) + this.P.yaw;
    const norm = ((ang % PI2) + PI2) % PI2;
    const idx = Math.floor(((norm + Math.PI / 4) % PI2) / (Math.PI / 2)) % 4;
    this.dmgArcs[idx] = 1;
  }

  private addP(p: Particle): void {
    if (this.PT.length > 360) this.PT.shift();
    this.PT.push(p);
  }

  private sparks(x: number, y: number, z: number, nx: number, ny: number, nz: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const s = rnd(1.5, 5);
      this.addP({ x, y, z, vx: nx * s + rnd(-1.8, 1.8), vy: ny * s + rnd(0, 2.5), vz: nz * s + rnd(-1.8, 1.8), life: rnd(0.1, 0.26), max: 0.26, size: 0.02, c: [1, 0.78, 0.35], a: 1, g: 9, add: 1, drag: 0 });
    }
  }

  private dust(x: number, y: number, z: number, nx: number, ny: number, nz: number, n: number, col: [number, number, number]): void {
    for (let i = 0; i < n; i++) {
      this.addP({ x, y, z, vx: nx * rnd(0.2, 1) + rnd(-0.4, 0.4), vy: ny * rnd(0.2, 1) + rnd(0, 0.5), vz: nz * rnd(0.2, 1) + rnd(-0.4, 0.4), life: rnd(0.32, 0.65), max: 0.65, size: rnd(0.05, 0.1), c: col, a: 0.35, g: -0.2, add: 0, drag: 2.5, grow: 0.14 });
    }
  }

  private blood(x: number, y: number, z: number, dx: number, dy: number, dz: number, n: number): void {
    for (let i = 0; i < n; i++) {
      this.addP({ x, y, z, vx: dx * rnd(0.5, 2.5) + rnd(-1, 1), vy: rnd(0.2, 2), vz: dz * rnd(0.5, 2.5) + rnd(-1, 1), life: rnd(0.28, 0.55), max: 0.55, size: rnd(0.028, 0.055), c: [0.58, 0.03, 0.03], a: 0.9, g: 7, add: 0, drag: 1 });
    }
  }

  private addDecal(x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
    this.DC.push({ x: x + nx * 0.015, y: y + ny * 0.015, z: z + nz * 0.015, nx, ny, nz, t: 0, s: rnd(0.035, 0.055) });
    if (this.DC.length > 75) this.DC.shift();
  }

  private addTracer(sx: number, sy: number, sz: number, dx: number, dy: number, dz: number, dist: number, col: [number, number, number]): void {
    this.TR.push({ sx, sy, sz, dx, dy, dz, dist, t: 0, col });
    if (this.TR.length > 38) this.TR.shift();
  }

  private giveXP(n: number): void {
    const oldLv = levelFromXp(this.XP);
    this.XP += n;
    this.matchXP += n;
    saveXP(this.XP);
    if (levelFromXp(this.XP) > oldLv) {
      this.kpop(`LEVEL UP · LEVEL ${levelFromXp(this.XP)}`, 'med');
    }
    this.cb.onSettingsChange(this.S, this.XP);
  }

  private killFeed(a: Entity, v: Entity, wk: string, head: boolean): void {
    this.feed.push({
      t: this.time, a: a.name, at: a.team, v: v.name, vt: v.team,
      w: (WEAPONS[wk] || WEAPONS.ak).name, h: head,
    });
    if (this.feed.length > 5) this.feed.shift();
  }

  private onKill(a: Entity | null, v: Entity, wk: string, head: boolean, dist: number): void {
    if (!a || a === v) return;
    const w = WEAPONS[wk] || WEAPONS.ak;
    if (a === this.P) {
      this.hitstop = head ? 0.055 : 0.035;
      this.streak++;
      this.mkN = this.time - this.mkT < 6 ? this.mkN + 1 : 1;
      this.mkT = this.time;
      let xp = 100 + (head ? 50 : 0);
      Aud.kill(head);
      this.kpop(`ELIMINATED <b>${v.name}</b>${head ? ' ◎' : ''}<small>+${xp}</small>`, head ? 'hs' : '');
      const n = Math.min(this.mkN, 7);
      if (n >= 2) {
        this.kpop(KILL_TXT[n], 'med');
        Aud.streak(n);
        xp += 50 * (n - 1);
      }
      if (!this.fb) {
        this.fb = 1;
        this.kpop('FIRST BLOOD', 'med');
        xp += 100;
      }
      if (w.melee && wk === 'knife') { this.kpop('KNIFE KILL', 'med'); xp += 50; }
      if (dist > 45) { this.kpop(`LONG SHOT ${Math.round(dist)}m`, 'med'); xp += 50; }
      this.giveXP(xp);
    } else if (v === this.P) {
      this.streak = 0;
      this.kpop(`ELIMINATED BY <b>${a.name}</b> · ${w.name}`, 'die');
    }
  }

  private applyDamage(
    t: Entity, amount: number, zone: string, att: Entity | null, wk: string, dist: number, dmgMul = 1,
  ): void {
    if (!t.alive) return;
    const w = WEAPONS[wk] || WEAPONS.ak;
    const res = calculateDamage({
      baseDamage: amount,
      headMult: w.head,
      pen: w.pen,
      rangeFalloff: w.range || 1,
      dist,
      zone,
      armor: t.armor,
      hp: t.hp,
      melee: !!w.melee,
      dmgMul,
    });
    t.hp = res.nextHp;
    t.armor = res.nextArmor;
    t.hitT = 0.25;

    if (t === this.P) {
      if (this.P.healing > 0) {
        this.P.healing = 0;
        this.kpop('HEAL INTERRUPTED', 'die');
      }
      this.P.hurtT = 0.5;
      this.P.shake = Math.min(1.2, this.P.shake + res.hpDamage * 0.02);
      Aud.hurt();
      this.hurtFrom(att);
    } else if (t.isBot && att && this.isEnemy(att, t) && !t.target) {
      t.alertT = 3;
      t.lastKnown = [att.x, att.z];
      t.seenT = 0;
    }

    if (att === this.P) this.showHit(zone === 'head', res.killed);

    if (res.killed) {
      t.alive = false;
      t.deathT = 0;
      t.deaths++;
      if (t.veh) { t.veh.occ = null; t.veh = null; }
      if (this.mode === 0 && t.isBot && t.wk !== 'knife') {
        this.drops.push({ x: t.x, z: t.z, wk: t.wk, t: 0 });
        if (this.drops.length > 8) this.drops.shift();
      }
      if (this.mode === 1 && t.isBot) {
        if (t.wk !== 'knife') {
          this.brLoot.push({ id: this.nextLootId++, x: t.x, y: this.world.groundY(t.x, t.z), z: t.z, taken: false, k: 'gun', wk: t.wk });
        }
        this.brLoot.push({ id: this.nextLootId++, x: t.x + 0.55, y: this.world.groundY(t.x + 0.55, t.z), z: t.z, taken: false, k: Math.random() < 0.5 ? 'med' : 'armor' });
        this.brLoot.push({ id: this.nextLootId++, x: t.x - 0.45, y: this.world.groundY(t.x - 0.45, t.z), z: t.z + 0.3, taken: false, k: 'ammo' });
      }
      if (this.net.active && t === this.P && att && att.isRemote) {
        this.net.sendKill(att.id, this.net.myId, this.P.name, this.P.team, wk, zone === 'head', dist);
      }
      if (this.bomb && this.bomb.carrier === t && this.bomb.st === 'carried') {
        const alt = this.allEntities().find((e) => e.team === TEAM_T && e.alive && e !== t) || null;
        this.bomb.carrier = alt;
      }
      if (att && att !== t) att.kills++;
      this.killFeed(att || t, t, wk, zone === 'head');
      this.onKill(att, t, wk, zone === 'head', dist);
      if (t === this.P) {
        this.P.reloading = false;
        this.P.ads = 0;
        this.P.scopeLvl = 0;
        this.notifySlot();
      }
      if (t.isBot || t.isRemote) {
        // Grounded collapse: never launch enemies flying into the air on death!
        const k = zone === 'head' ? 1.25 : 0.85;
        t.vx = (t.hitDX || 0) * k;
        t.vz = (t.hitDZ || 0) * k;
        t.vy = 0;
        const gy = this.world.groundY(t.x, t.z);
        if (t.y <= gy + 0.08) { t.y = gy; t.onGround = true; }
        t.fallDir = Math.atan2(t.hitDX || 0, t.hitDZ || 1);
        t.spin = rnd(-0.6, 0.6);
      } else {
        t.vx = t.vz = 0;
      }
    }
  }

  private rayEnt(e: Entity, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number): { t: number; zone: string } {
    const h = e.h, k = h / 1.78, x = e.x, y = e.y, z = e.z;
    let best = -1, zn = '';
    const t1 = rayBox(ox, oy, oz, dx, dy, dz, x - 0.17, y + h - 0.3, z - 0.17, x + 0.17, y + h + 0.04, z + 0.17, maxT);
    if (t1 >= 0) { best = t1; zn = 'head'; }
    const t2 = rayBox(ox, oy, oz, dx, dy, dz, x - 0.3, y + 0.8 * k, z - 0.3, x + 0.3, y + h - 0.3, z + 0.3, best >= 0 ? best : maxT);
    if (t2 >= 0 && (best < 0 || t2 < best)) { best = t2; zn = 'body'; }
    const t3 = rayBox(ox, oy, oz, dx, dy, dz, x - 0.23, y, z - 0.23, x + 0.23, y + 0.8 * k, z + 0.23, best >= 0 ? best : maxT);
    if (t3 >= 0 && (best < 0 || t3 < best)) { best = t3; zn = 'legs'; }
    return { t: best, zone: zn };
  }

  private hitscan(sh: Entity, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, wk: string, dmgMul: number, isPlayer: boolean): number {
    const w = WEAPONS[wk] || WEAPONS.ak;
    const maxD = w.melee ? 2.4 : this.mode === 1 ? 260 : 140;
    let t = this.world.rayWorld(ox, oy, oz, dx, dy, dz, maxD);
    const wn: [number, number, number] = [this.world.rh.nx, this.world.rh.ny, this.world.rh.nz];
    let hitE: Entity | null = null;
    let hz = '';
    let hitVeh: VehicleState | null = null;

    for (const e of this.allEntities()) {
      if (e === sh || !e.alive || !this.isEnemy(sh, e) || (e.para === 3)) continue;
      const q = this.rayEnt(e, ox, oy, oz, dx, dy, dz, t);
      if (q.t >= 0 && q.t < t) { t = q.t; hitE = e; hz = q.zone; }
    }
    for (const v of this.vehicles) {
      if (v.hp <= 0 || sh.veh === v) continue;
      const q = rayBox(ox, oy, oz, dx, dy, dz, v.x - 1.2, v.y, v.z - 1.9, v.x + 1.2, v.y + 1.7, v.z + 1.9, t);
      if (q >= 0 && q < t) { t = q; hitE = null; hitVeh = v; }
    }

    const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
    if (hitE) {
      if (this.net.active && hitE.isRemote && isPlayer) {
        this.net.sendHit(hitE.id, w.dmg * dmgMul, hz, wk, t);
        this.showHit(hz === 'head', false);
        this.blood(px, py, pz, dx, dy, dz, hz === 'head' ? 9 : 5);
      } else {
        hitE.hitDX = dx;
        hitE.hitDZ = dz;
        this.applyDamage(hitE, w.dmg, hz, sh, wk, t, dmgMul);
        this.blood(px, py, pz, dx, dy, dz, hz === 'head' ? 9 : 5);
      }
      return t;
    }
    if (hitVeh) {
      this.sparks(px, py, pz, 0, 1, 0, 5);
      this.damageVeh(hitVeh, w.dmg * dmgMul, sh);
      return t;
    }
    if (t < maxD - 0.02) {
      this.sparks(px, py, pz, wn[0], wn[1], wn[2], 4);
      this.dust(px, py, pz, wn[0], wn[1], wn[2], 2, [0.75, 0.68, 0.55]);
      this.addDecal(px, py, pz, wn[0], wn[1], wn[2]);
      Aud.at((vol, pan) => Aud.impact(vol, pan), px, py, pz, this.CAM);
    }
    return t;
  }

  private damageVeh(v: VehicleState, dmg: number, att: Entity): void {
    if (v.hp <= 0) return;
    v.hp -= dmg;
    if (v.hp <= 0) {
      v.hp = 0;
      Aud.boom();
      for (let i = 0; i < 28; i++) {
        const a = rnd(0, PI2), s = rnd(2, 10);
        this.addP({ x: v.x, y: v.y + 0.7, z: v.z, vx: Math.cos(a) * s, vy: rnd(2, 8), vz: Math.sin(a) * s, life: rnd(0.35, 0.9), max: 0.9, size: rnd(0.25, 0.5), c: [1, 0.45, 0.1], a: 0.9, g: 4, add: 1, drag: 1.5, grow: 0.4 });
      }
      if (v.occ) {
        const o = v.occ as Entity;
        if (o === this.P) this.exitVeh();
        this.applyDamage(o, 120, 'body', att, 'veh', 0, 1);
      }
    }
  }

  /* ---- Player Actions ---- */
  private notifySlot(): void {
    const P = this.P;
    const w = this.curW();
    const slot = P.cur === P.primary ? 1 : P.cur === P.primary2 ? 2 : P.cur === P.secondary ? 3 : 4;
    this.cb.onActiveSlotChange(
      slot,
      P.optic,
      { ...P.hasOptic },
      !!P.veh,
      P.para === 3,
      this.mode,
      P.scopeLvl > 0,
      this.input.run,
      P.para === 1 || P.para === 2,
      P.scopeLvl,
      !!w.scope,
    );
  }

  switchSlot(slot: number): void {
    const P = this.P;
    const k = slot === 1 ? P.primary : slot === 2 ? P.primary2 : slot === 3 ? P.secondary : 'knife';
    if (!P.inv[k] || k === P.cur || !P.alive) return;
    P.prevCur = P.cur;
    P.cur = k;
    P.swapT = 0.4;
    P.reloading = false;
    P.reloadT = 0;
    if (P.healing > 0) {
      P.healing = 0;
      P.medStage = 0;
    }
    P.scopeLvl = 0;
    P.ads = 0;
    Aud.swap();
    this.notifySlot();
  }

  cycleOptic(): void {
    const P = this.P;
    if (!P.alive) return;
    const opts = ([1, 2, 4] as const).filter((o) => P.hasOptic[o]);
    if (opts.length <= 1) {
      this.kpop(this.mode === 1 ? 'FIND <b>2x / 4x SCOPE</b> LOOT' : 'OPTIC: <b>1x</b>', 'med');
      return;
    }
    const idx = opts.indexOf(P.optic as 1 | 2 | 4);
    P.optic = opts[(idx + 1) % opts.length];
    if (P.scopeLvl > 0 && !this.curW().scope) P.scopeLvl = P.optic;
    if (this.hud.opticLabel) this.hud.opticLabel.textContent = `${P.optic}x`;
    this.kpop(`OPTIC: <b>${P.optic}x</b>`, 'med');
    Aud.swap();
    this.notifySlot();
  }

  toggleScope(): void {
    const P = this.P;
    const w = this.curW();
    if (!P.alive) return;
    // Always allow closing/stepping scope cleanly
    if (P.scopeLvl > 0) {
      if (w.scope && P.scopeLvl < w.scope.length && !P.reloading && P.para === 0 && !P.veh) {
        P.scopeLvl++;
      } else {
        P.scopeLvl = 0;
      }
      Aud.swap();
      this.notifySlot();
      return;
    }
    if (w.melee || P.reloading || P.healing > 0 || P.para > 0 || P.veh) return;
    P.swapT = 0;
    this.input.run = false;
    P.scopeLvl = w.scope ? 1 : (P.optic || 1);
    Aud.swap();
    this.notifySlot();
  }

  toggleRun(): void {
    if (!this.P.alive || this.P.para > 0 || this.P.veh) return;
    this.input.run = !this.input.run;
    if (this.input.run) {
      this.P.wantCrouch = false;
      this.P.scopeLvl = 0;
      this.P.ads = 0;
    }
    this.notifySlot();
  }

  startReload(): void {
    const P = this.P;
    const w = this.curW();
    const iv = this.curInv();
    if (w.melee || P.reloading || P.healing > 0 || !iv || iv.mag >= w.mag || iv.res <= 0 || P.swapT > 0) return;
    P.reloading = true;
    P.reloadT = w.reload;
    P.ads = 0;
    P.scopeLvl = 0;
    Aud.reload(P.cur);
    this.notifySlot();
  }

  useMed(): void {
    const P = this.P;
    if (!P.alive || P.healing > 0 || P.para > 0 || P.veh) return;
    if (this.state !== 'live' && this.state !== 'freeze' && this.state !== 'br') return;
    if (P.medkits <= 0 || P.hp >= 100) return;
    P.healing = 2.4;
    P.medStage = 0;
    P.reloading = false;
    P.reloadT = 0;
    P.scopeLvl = 0;
    P.ads = 0;
    this.input.run = false;
    Aud.medi();
    this.notifySlot();
  }

  jumpFromPlane(e: Entity): void {
    if (e.para !== 3) return;
    e.para = 1;
    e.x = this.plane.x + rnd(-2, 2);
    e.y = this.plane.y - 4;
    e.z = this.plane.z + rnd(-2, 2);
    e.vy = -8;
    e.onGround = false;
    if (e.isBot) {
      e.yaw = Math.atan2(-(e.destX - e.x), -(e.destZ - e.z));
      e.pitch = -0.35;
    }
    if (e === this.P) {
      Aud.chute();
      this.kpop('FREEFALL · STEER WITH JOYSTICK', 'med');
      this.notifySlot();
    }
  }

  deployParachute(e: Entity): void {
    if (e.para !== 1) return;
    e.para = 2;
    e.vy = Math.max(e.vy, -7);
    if (e === this.P) {
      Aud.chute();
      this.notifySlot();
    }
  }

  triggerJump(): void {
    if (this.P.para === 3) {
      this.jumpFromPlane(this.P);
      return;
    }
    if (this.P.para === 1) {
      this.deployParachute(this.P);
      return;
    }
    if (this.P.veh) return;
    this.input.jump = true;
    this.input.jumpT = 0.18;
  }

  triggerAct(): void {
    this.input.act = true;
    setTimeout(() => { this.input.act = false; }, 120);
  }

  private playerFire(): void {
    const P = this.P;
    const w = this.curW();
    const iv = this.curInv();
    if (!P.alive || (this.state !== 'live' && this.state !== 'br') || P.fireT > 0 || P.swapT > 0 || P.para > 0 || P.veh) return;
    // Tactical PUBG-style cancel: tapping FIRE mid-heal cancels cleanly without wasting the medkit
    if (P.healing > 0) {
      if (P.healing < 2.25) {
        P.healing = 0;
        P.medStage = 0;
        P.fireT = 0.22;
        this.kpop('HEAL CANCELLED', 'med');
        Aud.swap();
      }
      return;
    }
    if (P.reloading) return;
    if (w.melee) {
      P.fireT = 0.5;
      P.kick = 1;
      P.slash = 0.25;
      Aud.knife();
      const e = this.eyePos();
      const d = dirFrom(P.yaw, P.pitch);
      this.hitscan(P, e[0], e[1], e[2], d[0], d[1], d[2], 'knife', 1, true);
      return;
    }
    if (!iv || iv.mag <= 0) {
      Aud.empty();
      P.fireT = 0.25;
      if (iv && iv.res > 0) this.startReload();
      return;
    }
    const e = this.eyePos();
    const sp = P.spread * D2R;
    const scoped = P.scopeLvl > 0;
    const pel = w.pellets || 1;
    const f = dirFrom(P.yaw + P.punchY * D2R, P.pitch + P.punchP * D2R);
    const rt = [Math.cos(P.yaw), 0, -Math.sin(P.yaw)];
    // Grounded ADS first-shot center weighting for crisp, accurate precision shots
    const sharpFirst = pel === 1 && P.ads > 0.7 && P.shotIdx === 0 && P.onGround;
    for (let q = 0; q < pel; q++) {
      const a = rnd(0, PI2);
      const r = sp * (sharpFirst ? Math.random() * Math.random() * 0.35 : Math.sqrt(Math.random()));
      const d = dirFrom(P.yaw + P.punchY * D2R + Math.cos(a) * r, P.pitch + P.punchP * D2R + Math.sin(a) * r);
      const dist = this.hitscan(P, e[0], e[1], e[2], d[0], d[1], d[2], P.cur, 1, true);
      if (q < 3) {
        const sx = scoped ? e[0] + f[0] * 0.6 : e[0] + f[0] * 0.6 + rt[0] * 0.13;
        const sy = scoped ? e[1] - 0.03 : e[1] - 0.1;
        const sz = scoped ? e[2] + f[2] * 0.6 : e[2] + f[2] * 0.6 + rt[2] * 0.13;
        this.addTracer(sx, sy, sz, d[0], d[1], d[2], dist, w.scope ? [1, 0.95, 0.8] : [1, 0.82, 0.45]);
        if (this.net.active && q === 0) this.net.sendShot(sx, sy, sz, d[0], d[1], d[2], P.cur, dist);
      }
    }
    iv.mag--;
    P.fireT = 60 / w.rpm;
    P.lastShot = this.time;
    P.flashT = 0.06;
    P.kick = 1;
    const i = P.shotIdx;
    const asst = 1 - this.S.assist * 0.055;
    let dp = w.rp * (i < w.rpN ? 1 : w.rpLate) * (1 - 0.35 * P.crouch) * (1 - 0.35 * (P.ads > 0.5 ? 1 : 0));
    let dy = w.ry * Math.sin(i * w.rf + 0.7) * Math.min(1, i / 5) * (1 - 0.2 * P.crouch);
    dp *= asst * rnd(0.92, 1.08);
    dy *= asst;
    P.punchP += dp;
    P.punchY += dy;
    P.shotIdx++;
    P.fireGrow += w.grow;
    Aud.gun(P.cur, 1, 0, 0);
    this.noises.push({ x: P.x, z: P.z, team: P.team, t: this.time, r: w.scope ? 65 : 44 });
    if (this.noises.length > 14) this.noises.shift();
    if (w.scope) P.shake += 0.3;
    if (iv.mag <= 0 && iv.res > 0) {
      const firedWk = P.cur;
      setTimeout(() => {
        if (P.alive && P.cur === firedWk && !P.reloading && P.healing <= 0 && !P.veh && P.para === 0 && (this.state === 'live' || this.state === 'br')) {
          this.startReload();
        }
      }, 250);
    }
  }

  private moveEnt(e: Entity, dt: number): void {
    const nx = e.x + e.vx * dt;
    let s = this.world.hitsAt(e, nx, e.y, e.z);
    if (s) {
      if (e.onGround && s.y1 - e.y <= STEP && !this.world.hitsAt(e, nx, s.y1 + 0.002, e.z)) {
        e.y = s.y1 + 0.002; e.x = nx;
      } else e.vx = 0;
    } else e.x = nx;

    const nz = e.z + e.vz * dt;
    s = this.world.hitsAt(e, e.x, e.y, nz);
    if (s) {
      if (e.onGround && s.y1 - e.y <= STEP && !this.world.hitsAt(e, e.x, s.y1 + 0.002, nz)) {
        e.y = s.y1 + 0.002; e.z = nz;
      } else e.vz = 0;
    } else e.z = nz;

    e.vy -= GRAV * dt;
    let ny = e.y + e.vy * dt;
    const was = e.onGround;
    e.onGround = false;
    const gy = this.world.groundY(e.x, e.z);
    if (ny <= gy) { ny = gy; if (e.vy < 0) e.vy = 0; e.onGround = true; }
    s = this.world.hitsAt(e, e.x, ny, e.z);
    if (s) {
      if (e.vy <= 0) { ny = s.y1; e.onGround = true; e.vy = 0; }
      else { ny = s.y0 - e.h - 0.002; e.vy = 0; }
    }
    e.landed = !was && e.onGround;
    e.y = ny;
    e.x = clamp(e.x, -this.world.HB + 1, this.world.HB - 1);
    e.z = clamp(e.z, -this.world.HB + 1, this.world.HB - 1);
  }

  private nearVeh(): VehicleState | null {
    let best: VehicleState | null = null, bd = 3.5;
    for (const v of this.vehicles) {
      if (v.hp <= 0 || v.occ) continue;
      const d = Math.hypot(v.x - this.P.x, v.z - this.P.z);
      if (d < bd && Math.abs(v.y - this.P.y) < 2.5) { bd = d; best = v; }
    }
    return best;
  }

  private enterVeh(v: VehicleState): void {
    if (v.occ || !this.P.alive || this.P.para > 0) return;
    this.P.veh = v;
    v.occ = this.P;
    this.P.scopeLvl = 0;
    this.P.ads = 0;
    this.P.reloading = false;
    this.P.yaw = v.yaw;
    this.input.run = false;
    this.input.jump = false;
    this.input.jumpT = 0;
    this.input.touchBrake = false;
    if (this.net.active) this.net.sendVeh(v.id, true);
    this.kpop(`DRIVING <b>${v.kind.toUpperCase()}</b> · [E] EXIT`, 'med');
    this.notifySlot();
  }

  private exitVeh(): void {
    const v = this.P.veh;
    if (!v) return;
    const rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
    let ex = v.x - rx * 2.2, ez = v.z - rz * 2.2;
    if (this.world.hitsAt(this.P, ex, this.world.groundY(ex, ez), ez)) {
      ex = v.x + rx * 2.2; ez = v.z + rz * 2.2;
    }
    this.P.x = ex; this.P.z = ez; this.P.y = this.world.groundY(ex, ez);
    this.P.vx = v.vx * 0.3; this.P.vz = v.vz * 0.3; this.P.vy = 0;
    this.P.yaw = v.yaw;
    this.input.jump = false;
    this.input.jumpT = 0;
    this.input.touchBrake = false;
    v.occ = null; this.P.veh = null;
    if (this.net.active) this.net.sendVeh(v.id, false);
    this.notifySlot();
  }

  private nearAirdrop(): AirdropCrate | null {
    if (this.mode !== 1) return null;
    let best: AirdropCrate | null = null, bd = 3.2;
    for (const a of this.airdrops) {
      if (a.opened || a.y > a.groundY + 1.5) continue;
      const d = Math.hypot(a.x - this.P.x, a.z - this.P.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  private openAirdrop(a: AirdropCrate): void {
    if (a.opened) return;
    a.opened = true;
    const pool = ['awm', 'scar', 'lmg', 'awp'];
    const wk = pool[Math.floor(Math.random() * pool.length)];
    this.giveWeaponToPlayer(wk);
    this.P.hasOptic[2] = true;
    this.P.hasOptic[4] = true;
    this.P.optic = 4;
    this.P.armor = 100;
    this.P.medkits = Math.min(5, this.P.medkits + 2);
    this.kpop(`AIRDROP: <b>${WEAPONS[wk].name}</b> + 4x + ARMOR`, 'hs');
    Aud.medi2();
    this.notifySlot();
    if (this.net.active) this.net.sendAirdrop({ action: 'open', id: a.id });
  }

  private spawnAirdrop(): void {
    if (this.net.active && !this.net.isHost) return;
    const ang = Math.random() * PI2;
    const rr = Math.random() * Math.max(25, this.zone.nr * 0.72);
    const x = clamp(this.zone.nx + Math.cos(ang) * rr, -400, 400);
    const z = clamp(this.zone.nz + Math.sin(ang) * rr, -400, 400);
    const gy = this.world.groundY(x, z);
    const drop: AirdropCrate = { id: this.nextDropId++, x, y: gy + 115, z, groundY: gy, opened: false, smokeT: 0 };
    this.airdrops.push(drop);
    this.kpop('SUPPLY DROP INCOMING', 'med');
    if (this.net.active) this.net.sendAirdrop({ action: 'spawn', id: drop.id, x, y: drop.y, z, groundY: gy });
  }

  private nearBRLoot(): BRLootItem | null {
    if (this.mode !== 1) return null;
    let best: BRLootItem | null = null, bd = 2.6;
    for (const l of this.brLoot) {
      if (l.taken) continue;
      const q = Math.hypot(l.x - this.P.x, l.z - this.P.z);
      if (q < bd && Math.abs(l.y - this.P.y) < 2) { bd = q; best = l; }
    }
    return best;
  }

  private giveWeaponToPlayer(wk: string): void {
    const P = this.P;
    const w = WEAPONS[wk];
    if (!w) return;
    if (P.inv[wk]) {
      P.inv[wk].res += w.mag * 2;
    } else {
      let slotKey: 'primary' | 'primary2' | 'secondary';
      if (w.slot === 2) slotKey = 'secondary';
      else if (P.primary === 'knife') slotKey = 'primary';
      else if (P.primary2 === 'knife') slotKey = 'primary2';
      else slotKey = P.cur === P.primary2 ? 'primary2' : 'primary';
      const old = P[slotKey];
      if (old && old !== 'knife' && old !== P.primary && old !== P.primary2) delete P.inv[old];
      if (old && old !== 'knife' && slotKey === 'primary' && old !== P.primary2) delete P.inv[old];
      if (old && old !== 'knife' && slotKey === 'primary2' && old !== P.primary) delete P.inv[old];
      P[slotKey] = wk;
      P.inv[wk] = { mag: w.mag, res: w.mag * 2 };
      P.cur = wk;
      P.swapT = 0.35;
      P.reloading = false;
      P.scopeLvl = 0;
    }
    this.kpop(`PICKED UP <b>${w.name}</b>`, 'med');
    Aud.swap();
    this.notifySlot();
  }

  private takeBRLoot(l: BRLootItem): void {
    if (l.taken) return;
    l.taken = true;
    if (this.net.active) this.net.sendLoot(l.id);
    if (l.k === 'gun' && l.wk) this.giveWeaponToPlayer(l.wk);
    else if (l.k === 'scope' && l.lvl) {
      this.P.hasOptic[l.lvl as 1 | 2 | 4] = true;
      this.P.optic = l.lvl;
      if (this.hud.opticLabel) this.hud.opticLabel.textContent = `${l.lvl}x`;
      this.kpop(`EQUIPPED <b>${l.lvl}x SCOPE</b>`, 'med');
      Aud.swap();
      this.notifySlot();
    } else if (l.k === 'armor') {
      this.P.armor = 100;
      this.kpop('+100 <b style="color:#60a5fa">ARMOR</b>', 'med');
      Aud.medi2();
    } else if (l.k === 'med') {
      this.P.medkits = Math.min(5, this.P.medkits + 1);
      this.kpop('+1 <b style="color:#4ade80">MEDKIT</b>', 'med');
      Aud.medi2();
    } else if (l.k === 'ammo') {
      let added = false;
      for (const k of [this.P.primary, this.P.primary2, this.P.secondary]) {
        const w = WEAPONS[k];
        const iv = this.P.inv[k];
        if (w && !w.melee && iv) {
          iv.res += w.mag * 2;
          added = true;
        }
      }
      if (added) {
        this.kpop('+AMMO', 'med');
        Aud.swap();
      }
    }
  }

  /* ---- Update Steps ---- */
  private updateAirplane(dt: number): void {
    const pl = this.plane;
    if (!pl.on) return;
    pl.t += dt;
    const f = clamp(pl.t / pl.dur, 0, 1);
    pl.x = lerp(pl.sx, pl.ex, f);
    pl.z = lerp(pl.sz, pl.ez, f);
    if (this.P.para === 3) {
      this.P.x = pl.x; this.P.y = pl.y; this.P.z = pl.z;
    }
    for (const b of this.bots) {
      if (b.para === 3) {
        b.x = pl.x; b.y = pl.y; b.z = pl.z;
        if (pl.t >= b.jumpAt) this.jumpFromPlane(b);
      }
    }
    if (f >= 1) {
      pl.on = false;
      if (this.P.para === 3) this.jumpFromPlane(this.P);
      for (const b of this.bots) if (b.para === 3) this.jumpFromPlane(b);
    }
  }

  private updateParachute(e: Entity, dt: number): boolean {
    if (e.para === 3) return true;
    if (e.para === 1 || e.para === 2) {
      const gy = this.world.groundY(e.x, e.z);
      if (e.isBot) {
        const dx = e.destX - e.x, dz = e.destZ - e.z;
        if (Math.hypot(dx, dz) > 8) {
          e.yaw = Math.atan2(-dx, -dz);
        }
      }
      if (e.para === 1) {
        const dive = e === this.P ? clamp(-e.pitch * 1.1, 0.2, 1) : 0.65;
        e.vy = lerp(e.vy, -(16 + 22 * dive), clamp(dt * 3, 0, 1));
        const fwd = e === this.P ? -this.input.my : (Math.hypot(e.destX - e.x, e.destZ - e.z) > 10 ? 0.9 : 0.1);
        const str = e === this.P ? this.input.mx : 0;
        const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
        const rx = Math.cos(e.yaw), rz = -Math.sin(e.yaw);
        e.vx = lerp(e.vx, (fx * fwd + rx * str) * 20, clamp(dt * 2.2, 0, 1));
        e.vz = lerp(e.vz, (fz * fwd + rz * str) * 20, clamp(dt * 2.2, 0, 1));
        if (e.y - gy < 46) this.deployParachute(e);
      } else {
        e.vy = lerp(e.vy, -7.2, clamp(dt * 5, 0, 1));
        const fwd = e === this.P ? -this.input.my : (Math.hypot(e.destX - e.x, e.destZ - e.z) > 8 ? 0.85 : 0);
        const str = e === this.P ? this.input.mx : 0;
        const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
        const rx = Math.cos(e.yaw), rz = -Math.sin(e.yaw);
        e.vx = lerp(e.vx, (fx * fwd + rx * str) * 14, clamp(dt * 3, 0, 1));
        e.vz = lerp(e.vz, (fz * fwd + rz * str) * 14, clamp(dt * 3, 0, 1));
      }
      e.x = clamp(e.x + e.vx * dt, -this.world.HB + 4, this.world.HB - 4);
      e.z = clamp(e.z + e.vz * dt, -this.world.HB + 4, this.world.HB - 4);
      e.y += e.vy * dt;
      if (e.y <= gy) {
        e.y = gy; e.vy = 0; e.vx *= 0.35; e.vz *= 0.35; e.para = 0; e.onGround = true; e.landT = 1.0;
        if (e === this.P) { this.P.shake += 0.28; Aud.step(1, 0); this.notifySlot(); }
      }
      return true;
    }
    return false;
  }

  private updateZone(dt: number): void {
    const Z = this.zone;
    // Update parachuting supply airdrops & flare smoke
    this.airdropTimer -= dt;
    if (this.airdropTimer <= 0 && (!this.net.active || this.net.isHost) && Z.phase < ZONE_PHASES.length - 1) {
      this.airdropTimer = 42;
      this.spawnAirdrop();
    }
    for (const a of this.airdrops) {
      if (a.y > a.groundY) {
        a.y = Math.max(a.groundY, a.y - 9.5 * dt);
      } else if (!a.opened) {
        a.smokeT -= dt;
        if (a.smokeT <= 0) {
          a.smokeT = 0.22;
          this.addP({
            x: a.x + rnd(-0.2, 0.2), y: a.y + 1.2, z: a.z + rnd(-0.2, 0.2),
            vx: rnd(-0.3, 0.3), vy: rnd(2.2, 4.0), vz: rnd(-0.3, 0.3),
            life: 1.8, max: 1.8, size: rnd(0.28, 0.45),
            c: [0.95, 0.16, 0.14], a: 0.45, g: -0.4, add: 0, drag: 0.8, grow: 0.65,
          });
        }
      }
    }

    if (this.net.active && !this.net.isHost) {
      // Clients still tick zone damage locally for responsiveness
      Z.dmgT -= dt;
      if (Z.dmgT <= 0) {
        Z.dmgT = 1;
        const ph = ZONE_PHASES[Math.min(Z.phase, ZONE_PHASES.length - 1)];
        if (this.P.alive && this.P.para !== 3 && Math.hypot(this.P.x - Z.cx, this.P.z - Z.cz) > Z.r) {
          this.applyDamage(this.P, ph.dmg, 'body', null, 'zone', 0, 1);
        }
      }
      return;
    }

    const ph = ZONE_PHASES[Math.min(Z.phase, ZONE_PHASES.length - 1)];
    Z.t -= dt;
    if (!Z.shrinking) {
      if (Z.t <= 0) {
        Z.shrinking = true;
        Z.t = ph.shrink;
        Z.sx = Z.cx; Z.sz = Z.cz; Z.sr = Z.r;
        this.kpop('BLUE ZONE SHRINKING', 'die');
      }
    } else {
      const f = clamp(1 - Z.t / ph.shrink, 0, 1);
      Z.cx = lerp(Z.sx, Z.nx, f);
      Z.cz = lerp(Z.sz, Z.nz, f);
      Z.r = lerp(Z.sr, Z.nr, f);
      if (Z.t <= 0) {
        Z.shrinking = false;
        Z.phase = Math.min(Z.phase + 1, ZONE_PHASES.length - 1);
        const nph = ZONE_PHASES[Z.phase];
        Z.t = nph.wait;
        const a = Math.random() * PI2;
        const off = Math.max(0, Z.r - nph.r) * 0.5;
        Z.nx = clamp(Z.cx + Math.cos(a) * off, -340, 340);
        Z.nz = clamp(Z.cz + Math.sin(a) * off, -340, 340);
        Z.nr = nph.r;
      }
    }
    Z.dmgT -= dt;
    if (Z.dmgT <= 0) {
      Z.dmgT = 1;
      for (const e of this.allEntities()) {
        if (!e.alive || e.para === 3 || e.isRemote) continue;
        if (Math.hypot(e.x - Z.cx, e.z - Z.cz) > Z.r) {
          this.applyDamage(e, ph.dmg, 'body', null, 'zone', 0, 1);
        }
      }
    }
    if (this.net.active && this.net.isHost) {
      this.zoneSyncT -= dt;
      if (this.zoneSyncT <= 0) {
        this.zoneSyncT = 0.8;
        this.net.sendZone({ ...Z });
      }
    }
  }

  private updateVehicles(dt: number): void {
    for (const v of this.vehicles) {
      if (v.hp <= 0) { v.vx = v.vz = 0; continue; }
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
      if (v.occ === this.P) {
        const thr = -this.input.my, str = this.input.mx, brk = this.input.jumpHeld || this.input.touchBrake;
        const maxS = v.kind === 'buggy' ? 33 : 28;
        const fwdSpd = v.vx * fx + v.vz * fz;
        if (brk) {
          v.vx *= Math.exp(-dt * 7); v.vz *= Math.exp(-dt * 7);
        } else if (Math.abs(thr) > 0.05) {
          const want = thr > 0 ? maxS : -10;
          const ns = lerp(fwdSpd, want, clamp(dt * (thr > 0 ? 1.4 : 2.3), 0, 1));
          v.vx = fx * ns; v.vz = fz * ns;
        } else {
          v.vx *= Math.exp(-dt * 1.8); v.vz *= Math.exp(-dt * 1.8);
        }
        v.steer = lerp(v.steer, -str * 0.5, clamp(dt * 10, 0, 1));
        const spd = Math.hypot(v.vx, v.vz);
        if (spd > 0.4) {
          const sgn = fwdSpd >= -0.2 ? 1 : -1;
          v.yaw += v.steer * sgn * clamp(spd / 7, 0, 1.2) * 2.6 * dt;
          const nf = [-Math.sin(v.yaw), -Math.cos(v.yaw)];
          v.vx = lerp(v.vx, nf[0] * fwdSpd, clamp(dt * 8, 0, 1));
          v.vz = lerp(v.vz, nf[1] * fwdSpd, clamp(dt * 8, 0, 1));
        }
        Aud.engT -= dt;
        if (Aud.engT <= 0) { Aud.engT = 0.09; Aud.engine(spd); }
        this.P.x = v.x; this.P.y = v.y + 0.75; this.P.z = v.z;
        this.P.vx = v.vx; this.P.vz = v.vz;
        this.P.yaw = v.yaw;
      } else if (!v.occ) {
        v.vx *= Math.exp(-dt * 2.5);
        v.vz *= Math.exp(-dt * 2.5);
      }
      const spd = Math.hypot(v.vx, v.vz);
      if (spd > 0.05) {
        const box = { r: 1.3, h: 1.4 };
        const nx = clamp(v.x + v.vx * dt, -this.world.HB + 3, this.world.HB - 3);
        if (!this.world.hitsAt(box, nx, v.y + 0.55, v.z)) v.x = nx; else v.vx *= -0.25;
        const nz = clamp(v.z + v.vz * dt, -this.world.HB + 3, this.world.HB - 3);
        if (!this.world.hitsAt(box, v.x, v.y + 0.55, nz)) v.z = nz; else v.vz *= -0.25;
        v.wSpin += spd * dt * 2.6;
        if (spd > 4 && Math.random() < 0.35) this.dust(v.x - fx * 1.8, v.y + 0.2, v.z - fz * 1.8, 0, 1, 0, 1, [0.75, 0.68, 0.55]);
        if (this.net.active) {
          this.vehSyncT -= dt;
          if (this.vehSyncT <= 0) {
            this.vehSyncT = 0.08;
            this.net.sendVehSync(v.id, v.x, v.y, v.z, v.yaw, v.hp);
          }
        }
        if (v.occ && spd > 6.5) {
          for (const e of this.allEntities()) {
            if (!e.alive || e === v.occ || e.veh === v || !this.isEnemy(v.occ as Entity, e)) continue;
            const cd = this.roadkillCd.get(e.id) || 0;
            if (this.time < cd) continue;
            if (Math.hypot(e.x - v.x, e.z - v.z) < 2.0 && Math.abs(e.y - v.y) < 1.8) {
              this.roadkillCd.set(e.id, this.time + 0.7);
              e.hitDX = v.vx / spd; e.hitDZ = v.vz / spd;
              this.applyDamage(e, Math.max(45, spd * 5.2), 'body', v.occ as Entity, 'veh', 0, 1);
            }
          }
        }
      }
      v.y = this.world.groundY(v.x, v.z);
      const n = this.world.groundNorm(v.x, v.z);
      const rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
      v.pitch = lerp(v.pitch, clamp(-(n[0] * fx + n[2] * fz), -0.5, 0.5), clamp(dt * 8, 0, 1));
      v.roll = lerp(v.roll, clamp(n[0] * rx + n[2] * rz, -0.5, 0.5), clamp(dt * 8, 0, 1));
    }
  }

  private updatePlayer(dt: number): void {
    const P = this.P;
    const w = this.curW();
    if (!P.alive) return;
    if (P.veh) { P.speedNow = Math.hypot(P.veh.vx, P.veh.vz); return; }
    if (this.mode === 1 && this.updateParachute(P, dt)) return;
    if (this.state === 'freeze') {
      P.vx = P.vz = 0;
      P.y = this.world.groundY(P.x, P.z);
      P.swapT = Math.max(0, P.swapT - dt);
      P.ads = lerp(P.ads, P.scopeLvl > 0 ? 1 : 0, clamp(dt * 18, 0, 1));
      return;
    }

    if (P.wantCrouch) P.h = 1.3;
    else if (P.h < 1.78) {
      const old = P.h; P.h = 1.78;
      if (this.world.hitsAt(P, P.x, P.y, P.z)) P.h = old;
    }
    P.crouch = lerp(P.crouch, P.h < 1.5 ? 1 : 0, clamp(dt * 12, 0, 1));
    P.eyeY = lerp(P.eyeY, P.h < 1.5 ? 1.18 : 1.62, clamp(dt * 14, 0, 1));
    if (P.healing > 0) {
      P.healing -= dt;
      const healP = clamp(1 - P.healing / 2.4, 0, 1);
      if (healP >= 0.22 && P.medStage < 1) { P.medStage = 1; Aud.medOpen(); }
      else if (healP >= 0.40 && P.medStage < 2) { P.medStage = 2; Aud.medWrap(); }
      else if (healP >= 0.58 && P.medStage < 3) { P.medStage = 3; Aud.medWrap(); }
      else if (healP >= 0.76 && P.medStage < 4) { P.medStage = 4; Aud.medClose(); }
      if (P.healing <= 0) {
        P.healing = 0; P.medStage = 0; P.medkits--; P.hp = Math.min(100, P.hp + 60);
        this.kpop('+60 HP <b style="color:#4ade80">MEDKIT</b>', 'med');
        Aud.medi2();
      }
    }
    P.fireT -= dt; P.swapT -= dt; P.flashT -= dt;
    P.kick = Math.max(0, P.kick - dt * 7);
    P.hurtT -= dt; P.shake *= Math.exp(-dt * 5);
    if (P.slash > 0) P.slash -= dt;
    if (P.reloading) {
      P.reloadT -= dt;
      if (P.reloadT <= 0) {
        P.reloading = false;
        const iv = this.curInv();
        if (iv) { const n = Math.min(w.mag - iv.mag, iv.res); iv.mag += n; iv.res -= n; }
      }
    }
    if (this.time - P.lastShot > 0.3) P.shotIdx = Math.max(0, P.shotIdx - dt * 14);
    P.fireGrow = Math.max(0, P.fireGrow - dt * (w.grow ? w.grow * 9 : 1));
    P.punchP *= Math.exp(-dt * (this.input.fire && w.auto ? 2.4 : 7));
    P.punchY *= Math.exp(-dt * (this.input.fire && w.auto ? 2.4 : 7));
    P.ads = lerp(P.ads, P.scopeLvl > 0 ? 1 : 0, clamp(dt * 18, 0, 1));

    const mx = this.input.mx, my = this.input.my;
    const mag = Math.min(1, Math.hypot(mx, my));
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    let wx = fx * -my + rx * mx, wz = fz * -my + rz * mx;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    const wantRun = (this.input.run || this.input.runKey) && mag > 0.3 && !this.input.fire && !P.reloading && P.ads < 0.3 && P.crouch < 0.5;
    P.sprint = lerp(P.sprint, wantRun ? 1 : 0, clamp(dt * 7, 0, 1));
    const sp = RUN_SPEED * (1 + 0.5 * P.sprint) * w.spd * (P.healing > 0 ? 0.55 : 1) * (P.bombAct ? 0.3 : 1) * (P.crouch > 0.5 ? 0.45 : 1) * (P.ads > 0.5 ? (w.scope ? 0.6 : 0.8) : 1);
    if (mag < 0.12) wx = wz = 0;
    const k = clamp(dt * (P.onGround ? 13 : 2.2), 0, 1);
    P.vx += (wx * sp - P.vx) * k;
    P.vz += (wz * sp - P.vz) * k;
    if (this.input.jumpT > 0) {
      this.input.jumpT -= dt;
      if (this.input.jumpT <= 0) this.input.jump = false;
    }
    if (this.input.jump && P.onGround && P.h > 1.5) {
      P.vy = 5.35; P.onGround = false; this.input.jump = false; this.input.jumpT = 0;
    }
    this.moveEnt(P, dt);
    if (P.landed) {
      P.landT = 1.0;
      P.shake += 0.18;
      Aud.step(1, 0);
    }
    P.landT = Math.max(0, P.landT - dt * 3.8);
    const spd = Math.hypot(P.vx, P.vz);
    P.speedNow = spd;
    if (P.onGround && spd > 0.35) {
      P.bob += dt * (1.2 + spd * 1.95) * (1 + 0.15 * P.sprint);
      P.stepT -= dt * spd;
      if (P.stepT <= 0 && P.crouch < 0.5) {
        P.stepT = 2.05;
        Aud.step(0.5, 0);
      } else if (P.stepT <= 0) P.stepT = 2.05;
    }
    P.spread = calcWeaponSpread({
      weapon: w, speed: spd, runSpeed: RUN_SPEED, scoped: P.scopeLvl > 0,
      ads: P.ads, crouch: P.crouch, onGround: P.onGround, fireGrow: P.fireGrow,
    });

    if (this.input.fire) {
      if (w.auto || !this.input.fireHeld) this.playerFire();
      this.input.fireHeld = true;
    } else this.input.fireHeld = false;
    if (this.input.reload) { this.input.reload = false; this.startReload(); }
  }

  private updatePickups(dt: number): void {
    const P = this.P;
    if (!P.alive) { this.input.actPrev = false; return; }
    for (let i = this.meds.length - 1; i >= 0; i--) {
      const m = this.meds[i];
      if (Math.hypot(m.x - P.x, m.z - P.z) < 1.15 && P.medkits < 3) {
        P.medkits++; this.meds.splice(i, 1);
        this.kpop('+1 <b style="color:#4ade80">MEDKIT</b>', 'med'); Aud.medi2();
      }
    }
    for (const d of this.drops) d.t += dt;
    if (this.mode === 1 && P.para === 0 && !P.veh) {
      for (const l of this.brLoot) {
        if (l.taken) continue;
        if (Math.hypot(l.x - P.x, l.z - P.z) < 1.35 && Math.abs(l.y - P.y) < 1.6) {
          if (
            (l.k === 'armor' && P.armor < 100) ||
            (l.k === 'med' && P.medkits < 5) ||
            (l.k === 'ammo' && [P.primary, P.primary2, P.secondary].some((k) => WEAPONS[k] && !WEAPONS[k].melee && P.inv[k])) ||
            (l.k === 'scope' && l.lvl && !P.hasOptic[l.lvl as 1 | 2 | 4])
          ) {
            this.takeBRLoot(l);
          }
        }
      }
    }
    if (this.input.act && !this.input.actPrev) {
      if (P.veh) this.exitVeh();
      else if (this.mode === 1 && P.para === 0) {
        const ad = this.nearAirdrop();
        const l = this.nearBRLoot();
        const v = this.nearVeh();
        if (ad) this.openAirdrop(ad);
        else if (l && (!v || Math.hypot(l.x - P.x, l.z - P.z) < Math.hypot(v.x - P.x, v.z - P.z))) this.takeBRLoot(l);
        else if (v) this.enterVeh(v);
      } else if (this.mode === 0) {
        const d = this.drops.find((dr) => dr.t > 0.4 && Math.hypot(dr.x - P.x, dr.z - P.z) < 1.8);
        if (d) { this.giveWeaponToPlayer(d.wk); this.drops.splice(this.drops.indexOf(d), 1); }
      }
    }
    this.input.actPrev = this.input.act;
  }

  private updateBomb(dt: number): void {
    const BM = this.bomb;
    if (!BM || this.mode !== 0) return;
    if (BM.st === 'carried' && BM.carrier) {
      BM.x = BM.carrier.x; BM.z = BM.carrier.z;
    }
    const P = this.P;
    if (P.alive && this.state === 'live') {
      const canPlant = BM.st === 'carried' && BM.carrier === P && this.world.siteAt(P.x, P.z) >= 0;
      const canDef = BM.st === 'planted' && P.team === TEAM_CT && Math.hypot(BM.x - P.x, BM.z - P.z) < 2.6;
      if ((canPlant || canDef) && this.input.act) {
        P.bombAct = 1;
        BM.who = P;
        BM.prog += dt;
        const need = canPlant ? 3.0 : 5.0;
        if (BM.prog >= need) {
          BM.prog = 0; P.bombAct = 0;
          if (canPlant) {
            BM.st = 'planted'; BM.x = P.x; BM.z = P.z; BM.t = 38; BM.beepT = 0;
            Aud.plantS(); this.banner('BOMB PLANTED', 'Defend the bomb site!', 2.4);
            if (this.net.active) this.net.sendBomb({ st: 'planted', x: BM.x, z: BM.z, t: BM.t });
          } else {
            BM.st = 'defused'; Aud.defuseS();
            if (this.net.active) this.net.sendBomb({ st: 'defused' });
            this.endArenaRound(TEAM_CT, 'BOMB DEFUSED');
          }
        }
      } else {
        if (BM.who === P) { BM.prog = 0; BM.who = null; }
        P.bombAct = 0;
      }
    }
    if (BM.st === 'planted') {
      BM.t -= dt;
      BM.beepT -= dt;
      if (BM.beepT <= 0) {
        BM.beepT = clamp(BM.t / 30, 0.14, 1.0);
        Aud.at((vol, pan) => Aud.bombBeep(BM.t < 10, vol, pan), BM.x, 0.4, BM.z, this.CAM);
      }
      if (BM.t <= 0) {
        BM.st = 'exploded';
        this.flashA = 1;
        Aud.boom();
        for (const e of this.allEntities()) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - BM.x, e.z - BM.z);
          if (d < 22) this.applyDamage(e, (1 - d / 22) * 140, 'body', null, 'bomb', d, 1);
        }
        this.endArenaRound(TEAM_T, 'TARGET DESTROYED');
      }
    }
  }

  private endArenaRound(winner: number, reason: string): void {
    if (this.state === 'endRound' || this.state === 'over') return;
    if (winner === TEAM_CT) this.sCT++;
    else this.sT++;
    const playerWon = winner === this.P.team;
    Aud.round(playerWon);
    this.giveXP(playerWon ? 120 : 40);
    if (this.sCT >= 5 || this.sT >= 5) {
      this.state = 'over';
      this.setScreen('gameover', {
        won: playerWon,
        title: playerWon ? 'VICTORY' : 'DEFEAT',
        subtitle: `${reason} · Final Score ${this.sCT} - ${this.sT}`,
        kills: this.P.kills,
        deaths: this.P.deaths,
        xpEarned: this.matchXP,
        level: levelFromXp(this.XP),
        scoreCT: this.sCT,
        scoreT: this.sT,
        mode: 0,
      });
    } else {
      this.state = 'endRound';
      this.timer = 3.2;
      this.banner(playerWon ? 'ROUND WON' : 'ROUND LOST', reason, 3.0);
    }
  }

  private updateBots(dt: number): void {
    if (this.state === 'freeze') return;
    // In online multiplayer, clients render host-synced bots instead of simulating diverging copies
    if (this.net.active && !this.net.isHost) {
      for (const b of this.bots) {
        b.hitT = Math.max(0, b.hitT - dt);
        b.flashT = Math.max(0, b.flashT - dt);
        b.landT = Math.max(0, b.landT - dt * 3.6);
        if (!b.alive) b.deathT += dt;
        else b.animT += dt * (b.speedNow > 0.28 ? (1.4 + b.speedNow * 1.95) : 1.6);
      }
      return;
    }
    const all = this.allEntities();
    for (const b of this.bots) {
      b.hitT = Math.max(0, b.hitT - dt);
      b.flashT = Math.max(0, b.flashT - dt);
      if (!b.alive) {
        b.deathT += dt;
        // Rapid ground friction so fallen bodies stay planted right where they collapsed
        const damp = Math.exp(-dt * 9.5);
        b.vx *= damp;
        b.vz *= damp;
        if (!b.onGround || Math.hypot(b.vx, b.vz) > 0.04) this.moveEnt(b, dt);
        continue;
      }
      if (this.mode === 1 && this.updateParachute(b, dt)) continue;

      if (b.reloadT > 0) b.reloadT = Math.max(0, b.reloadT - dt);

      b.fireT -= dt;
      b.alertT = Math.max(0, b.alertT - dt);
      b.seenT += dt;
      b.pathT -= dt;
      b.strafeT -= dt;
      if (b.strafeT <= 0) { b.strafeT = rnd(0.8, 2.2); b.strafeDir = Math.random() < 0.5 ? -1 : 1; }

      // Acquire nearest visible enemy
      let best: Entity | null = null;
      let bd = this.mode === 1 ? 85 : 65;
      for (const e of all) {
        if (!e.alive || !this.isEnemy(b, e) || e.para === 3) continue;
        const d = Math.hypot(e.x - b.x, e.z - b.z);
        if (d < bd && this.world.los(b.x, b.y + 1.5, b.z, e.x, e.y + 1.35, e.z)) {
          bd = d; best = e;
        }
      }
      b.target = best;
      if (best) {
        b.lastKnown = [best.x, best.z];
        b.seenT = 0;
        const dx = best.x - b.x, dz = best.z - b.z, dy = (best.y + 1.35) - (b.y + 1.5);
        const ty = Math.atan2(-dx, -dz);
        const tp = Math.atan2(dy, Math.hypot(dx, dz));
        let dyaw = ty - b.yaw;
        while (dyaw > Math.PI) dyaw -= PI2;
        while (dyaw < -Math.PI) dyaw += PI2;
        b.yaw += clamp(dyaw, -dt * 5.2, dt * 5.2);
        b.pitch = lerp(b.pitch, clamp(tp, -0.7, 0.7), clamp(dt * 5, 0, 1));

        // Combat movement by archetype
        const dist = Math.hypot(dx, dz);
        const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
        const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
        let spd = 2.8;
        let mx = rx * b.strafeDir, mz = rz * b.strafeDir;
        if (b.archetype === 'rusher' && dist > 10) { mx += fx * 0.7; mz += fz * 0.7; spd = 3.8; }
        else if (b.archetype === 'marksman' && dist < 24) { mx -= fx * 0.6; mz -= fz * 0.6; spd = 2.2; }
        const ml = Math.hypot(mx, mz) || 1;
        b.vx = lerp(b.vx, (mx / ml) * spd, clamp(dt * 6, 0, 1));
        b.vz = lerp(b.vz, (mz / ml) * spd, clamp(dt * 6, 0, 1));

        // Fire when aimed close enough
        if (Math.abs(dyaw) < 0.25 && b.fireT <= 0 && b.reloadT <= 0) {
          const w = WEAPONS[b.wk] || WEAPONS.ak;
          b.fireT = (60 / w.rpm) * (1.85 - b.skill * 0.85);
          b.flashT = 0.06;
          const acc = lerp(0.14, 0.032, b.skill);
          const dir = dirFrom(b.yaw + rnd(-acc, acc), b.pitch + rnd(-acc, acc));
          const distHit = this.hitscan(b, b.x, b.y + 1.5, b.z, dir[0], dir[1], dir[2], b.wk, 0.55 + this.S.diff * 0.14, false);
          this.addTracer(b.x + fx * 0.5, b.y + 1.4, b.z + fz * 0.5, dir[0], dir[1], dir[2], distHit, [1, 0.78, 0.42]);
          Aud.at((vol, pan, far) => Aud.gun(b.wk, vol * 0.75, pan, far), b.x, b.y + 1.4, b.z, this.CAM);
          b.mag--;
          if (b.mag <= 0) { b.reloadT = w.reload; b.mag = w.mag; }
        }
      } else {
        // Navigate toward zone center / POI / last known / bomb site
        if (b.pathT <= 0 || b.path.length === 0) {
          b.pathT = rnd(1.8, 3.6);
          let gx = b.destX, gz = b.destZ;
          if (this.mode === 1) {
            const dz = Math.hypot(b.x - this.zone.cx, b.z - this.zone.cz);
            if (dz > this.zone.r * 0.82) {
              gx = this.zone.cx + rnd(-this.zone.r * 0.4, this.zone.r * 0.4);
              gz = this.zone.cz + rnd(-this.zone.r * 0.4, this.zone.r * 0.4);
            } else if (Math.hypot(b.x - b.destX, b.z - b.destZ) < 12) {
              const poi = BR_POIS[Math.floor(Math.random() * BR_POIS.length)];
              b.destX = poi.x + rnd(-25, 25);
              b.destZ = poi.z + rnd(-25, 25);
              gx = b.destX; gz = b.destZ;
            }
          } else {
            if (this.bomb && this.bomb.st === 'planted') {
              gx = this.bomb.x + rnd(-4, 4); gz = this.bomb.z + rnd(-4, 4);
            } else if (b.lastKnown && b.seenT < 8) {
              gx = b.lastKnown[0]; gz = b.lastKnown[1];
            } else {
              const site = this.world.sites[this.bomb?.site ?? 0];
              if (site) { gx = site.x + rnd(-6, 6); gz = site.z + rnd(-6, 6); }
              else { const p = this.world.randomNavPoint(-30, 30); gx = p[0]; gz = p[1]; }
            }
          }
          if (this.mode === 1 && Math.hypot(gx - b.x, gz - b.z) > 45) {
            b.path = [[gx, gz]];
          } else {
            b.path = this.world.findPath(b.x, b.z, gx, gz);
          }
        }
        const wp = b.path[0];
        if (wp) {
          const dx = wp[0] - b.x, dz = wp[1] - b.z, d = Math.hypot(dx, dz);
          if (d < 2.2) b.path.shift();
          else {
            const wantYaw = Math.atan2(-dx, -dz);
            let dyaw = wantYaw - b.yaw;
            while (dyaw > Math.PI) dyaw -= PI2;
            while (dyaw < -Math.PI) dyaw += PI2;
            b.yaw += clamp(dyaw, -dt * 4, dt * 4);
            const outOfZone = this.mode === 1 && Math.hypot(b.x - this.zone.cx, b.z - this.zone.cz) > this.zone.r * 0.85;
            const spd = this.mode === 1 ? (outOfZone ? 5.6 : 4.4) : 3.9;
            b.vx = lerp(b.vx, (dx / d) * spd, clamp(dt * 6, 0, 1));
            b.vz = lerp(b.vz, (dz / d) * spd, clamp(dt * 6, 0, 1));
          }
        } else {
          // Smoothly brake to a complete stop when holding position (zero ice-skating!)
          const brk = Math.exp(-dt * 9);
          b.vx *= brk;
          b.vz *= brk;
        }
      }
      // Smart tactical crouching while reloading, wounded, or taking steady marksman shots
      const wantBotCrouch = b.onGround && (b.reloadT > 0 || (best && b.archetype === 'marksman' && b.speedNow < 2.6) || (best && b.hp < 38));
      b.crouch = lerp(b.crouch, wantBotCrouch ? 0.85 : 0, clamp(dt * 7, 0, 1));
      this.moveEnt(b, dt);
      if (b.landed) b.landT = 1.0;
      b.landT = Math.max(0, b.landT - dt * 3.6);
      b.speedNow = Math.hypot(b.vx, b.vz);
      b.animT += dt * (b.speedNow > 0.28 ? (1.4 + b.speedNow * 1.95) : 1.6);
    }
  }

  private checkMatchStatus(dt: number): void {
    if (this.state === 'br') {
      const aliveList = this.allEntities().filter((e) => e.alive);
      const aliveEnemies = aliveList.filter((e) => this.isEnemy(this.P, e));
      if (!this.P.alive) {
        this.state = 'over';
        const placement = aliveList.length + 1;
        this.giveXP(Math.max(25, (30 - placement) * 12));
        this.setScreen('gameover', {
          won: false,
          title: `FINISHED #${placement}`,
          subtitle: `${this.P.kills} eliminations · ${aliveList.length} remaining`,
          kills: this.P.kills,
          deaths: this.P.deaths,
          xpEarned: this.matchXP,
          level: levelFromXp(this.XP),
          placement,
          totalPlayers: 30,
          mode: 1,
        });
      } else if (aliveEnemies.length === 0 && this.bots.length > 0) {
        this.state = 'over';
        this.giveXP(500);
        Aud.round(true);
        this.setScreen('gameover', {
          won: true,
          title: 'VICTORY ROYALE',
          subtitle: `Last operator standing · ${this.P.kills} eliminations`,
          kills: this.P.kills,
          deaths: this.P.deaths,
          xpEarned: this.matchXP,
          level: levelFromXp(this.XP),
          placement: 1,
          totalPlayers: 30,
          mode: 1,
        });
      }
    } else if (this.state === 'freeze') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'live';
        this.timer = 90;
        this.buyOpen = false;
        this.cb.onBuyChange(false);
        this.banner('ROUND LIVE', this.P.team === TEAM_CT ? 'Defend Sites A & B' : 'Plant C4 at Site A or B', 2.2);
      }
    } else if (this.state === 'live') {
      if (!this.bomb || this.bomb.st !== 'planted') {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.endArenaRound(TEAM_CT, 'TIME EXPIRED');
          return;
        }
      }
      const ctAlive = this.allEntities().filter((e) => e.team === TEAM_CT && e.alive).length;
      const tAlive = this.allEntities().filter((e) => e.team === TEAM_T && e.alive).length;
      if (ctAlive === 0) this.endArenaRound(TEAM_T, 'COUNTER-TERRORISTS ELIMINATED');
      else if (tAlive === 0 && (!this.bomb || this.bomb.st !== 'planted')) this.endArenaRound(TEAM_CT, 'TERRORISTS ELIMINATED');
    } else if (this.state === 'endRound') {
      this.timer -= dt;
      if (this.timer <= 0) this.startArenaRound();
    }
  }

  private updateFX(dt: number): void {
    for (let i = this.PT.length - 1; i >= 0; i--) {
      const p = this.PT[i];
      p.life -= dt;
      if (p.life <= 0) { this.PT.splice(i, 1); continue; }
      p.vy -= p.g * dt;
      if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.grow) p.size += p.grow * dt;
    }
    for (let i = this.TR.length - 1; i >= 0; i--) {
      this.TR[i].t += dt;
      if (this.TR[i].t > 0.085) this.TR.splice(i, 1);
    }
    for (let i = this.DC.length - 1; i >= 0; i--) {
      this.DC[i].t += dt;
      if (this.DC[i].t > 24) this.DC.splice(i, 1);
    }
    if (this.hmT > 0) {
      this.hmT -= dt;
      if (this.hmT <= 0 && this.hud.hm) this.hud.hm.style.opacity = '0';
    }
    this.flashA = Math.max(0, this.flashA - dt * 1.8);
    for (let i = 0; i < 4; i++) this.dmgArcs[i] = Math.max(0, this.dmgArcs[i] - dt * 1.8);
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0 && this.hud.banner) {
        this.hud.banner.style.opacity = '0';
        if (this.hud.sub) this.hud.sub.textContent = '';
      }
    }
  }

  private scopeFov(): number | null {
    const w = this.curW();
    const hv = 2 * Math.atan(Math.tan(this.baseHFov / 2) / this.ASPECT);
    if (w.scope && this.P.scopeLvl > 0) return w.scope[this.P.scopeLvl - 1] * D2R;
    if (this.P.scopeLvl === 1) return hv * 0.74;
    if (this.P.scopeLvl === 2) return hv * 0.46;
    if (this.P.scopeLvl === 4) return hv * 0.25;
    return null;
  }

  private updateCamera(): void {
    const C = this.CAM;
    if (this.uiState === 'title') {
      // Smooth orbital flyover framing Downtown landmark on the right-hand showcase side
      const t = this.time * 0.12 + 0.6;
      const rad = this.mode === 1 ? 56 : 32;
      const targetY = this.mode === 1 ? this.world.groundY(0, 0) + 9 : 2.5;
      const h = this.mode === 1 ? 22 + Math.sin(t * 1.4) * 3 : 14 + Math.sin(t * 1.2) * 2.5;
      const ex = Math.cos(t) * rad;
      const ez = Math.sin(t) * rad;
      const ey = (this.mode === 1 ? this.world.groundY(ex, ez) : 0) + h;
      const baseYaw = Math.atan2(-ex, -ez);
      C.x = ex; C.y = ey; C.z = ez;
      // Offset look slightly left so Downtown landmark sits in the right showcase region
      C.yaw = baseYaw + (this.mode === 1 ? 0.24 : 0.16);
      C.pitch = Math.atan2(targetY - ey, rad);
      C.fov = 2 * Math.atan(Math.tan((76 * D2R) / 2) / this.ASPECT);
    } else {
      const P = this.P;
      if (P.veh) {
        const v = P.veh;
        const backX = Math.sin(v.yaw) * 7.8;
        const backZ = Math.cos(v.yaw) * 7.8;
        C.x = v.x + backX;
        C.y = v.y + 3.4;
        C.z = v.z + backZ;
        C.yaw = v.yaw;
        C.pitch = -0.22;
        C.roll = 0;
        C.fov = 2 * Math.atan(Math.tan((92 * D2R) / 2) / this.ASPECT);
      } else if (P.para === 3) {
        const pl = this.plane;
        C.x = pl.x + Math.sin(pl.yaw) * 44;
        C.y = pl.y + 18;
        C.z = pl.z + Math.cos(pl.yaw) * 44;
        C.yaw = pl.yaw;
        C.pitch = -0.32;
        C.roll = 0;
        C.fov = 2 * Math.atan(Math.tan((86 * D2R) / 2) / this.ASPECT);
      } else if (P.para === 1 || P.para === 2) {
        C.x = P.x + Math.sin(P.yaw) * 9;
        C.y = P.y + 4.5;
        C.z = P.z + Math.cos(P.yaw) * 9;
        C.yaw = P.yaw;
        C.pitch = -0.36;
        C.roll = 0;
        C.fov = 2 * Math.atan(Math.tan((92 * D2R) / 2) / this.ASPECT);
      } else {
        const e = this.eyePos();
        const sh = P.shake * P.shake * 0.04;
        const cm = P.alive
          ? playerCameraMotion({
              bob: P.bob,
              speedNow: P.speedNow,
              sprint: P.sprint,
              crouch: P.crouch,
              onGround: P.onGround,
              landT: P.landT,
              strafeInput: this.input.mx,
              ads: P.ads,
              time: this.time,
              healing: P.healing > 0,
              healP: P.healing > 0 ? clamp(1 - P.healing / 2.4, 0, 1) : 0,
            })
          : { offX: 0, offY: -0.9, roll: 0.14, pitchOff: 0.12 };
        const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
        C.x = e[0] + rx * cm.offX;
        C.y = e[1] + cm.offY;
        C.z = e[2] + rz * cm.offX;
        C.yaw = P.yaw + P.punchY * D2R + (sh ? rnd(-sh, sh) : 0);
        C.pitch = clamp(P.pitch + P.punchP * D2R + cm.pitchOff + (sh ? rnd(-sh, sh) : 0), -1.48, 1.48);
        C.roll = cm.roll;
        const hv = 2 * Math.atan(Math.tan(this.baseHFov / 2) / this.ASPECT);
        const sf = this.scopeFov();
        C.fov = lerp(hv, sf ?? hv, P.ads);
      }
    }
    const f = dirFrom(C.yaw, C.pitch);
    C.fx = f[0]; C.fy = f[1]; C.fz = f[2];
    const rl = Math.hypot(C.fz, C.fx) || 1;
    C.rx = -C.fz / rl; C.ry = 0; C.rz = C.fx / rl;
    C.ux = C.ry * C.fz - C.rz * C.fy;
    C.uy = C.rz * C.fx - C.rx * C.fz;
    C.uz = C.rx * C.fy - C.ry * C.fx;
  }

  private drawPickupsAndEntities(): void {
    const B = this.dynB;
    B.clear();
    const t = this.time;

    // Bomb C4
    if (this.mode === 0 && this.bomb && (this.bomb.st === 'planted' || this.bomb.st === 'defused')) {
      const M = m4.T(this.bomb.x, 0, this.bomb.z);
      const on = this.bomb.st === 'planted' && (t * (this.bomb.t < 10 ? 8 : 3)) % 1 < 0.4;
      boxM(B, M, 0, 0.1, 0, 0.24, 0.1, 0.17, lin([0.12, 0.12, 0.12]), 5);
      boxM(B, M, 0, 0.1, 0, 0.05, 0.105, 0.175, lin([0.8, 0.6, 0.1]), 5);
      boxM(B, M, -0.08, 0.215, 0, 0.025, 0.02, 0.025, on ? [6, 0.3, 0.2] : lin([0.3, 0.05, 0.05]), 5);
    }

    // Arena drops & medkits
    for (const d of this.drops) {
      const M = m4.mul(m4.T(d.x, 0.34 + Math.sin(t * 2 + d.x) * 0.05, d.z), m4.RY(t * 1.5));
      const w = WEAPONS[d.wk] || WEAPONS.ak;
      const c = w.slot === 2 ? lin([0.8, 0.55, 0.15]) : w.scope ? lin([0.2, 0.6, 0.9]) : lin([0.95, 0.45, 0.15]);
      boxM(B, M, 0, 0, 0, 0.04, 0.045, 0.3, c, 5);
      boxM(B, M, 0, -0.07, 0.12, 0.03, 0.07, 0.04, PAL.gun, 4);
    }
    const wh = lin([0.92, 0.92, 0.92]), rd = lin([0.9, 0.08, 0.08]);
    const bl = lin([0.2, 0.55, 0.95]), gd = lin([0.95, 0.75, 0.2]);
    for (const m of this.meds) {
      const M = m4.mul(m4.T(m.x, 0.32 + Math.sin(t * 2.2 + m.z) * 0.04, m.z), m4.RY(t * 0.8));
      boxM(B, M, 0, 0, 0, 0.22, 0.15, 0.15, wh, 5);
      for (const sz of [-1, 1]) {
        boxM(B, M, 0, 0, sz * 0.152, 0.12, 0.03, 0.004, rd, 5);
        boxM(B, M, 0, 0, sz * 0.152, 0.03, 0.12, 0.004, rd, 5);
      }
    }

    if (this.mode === 1) {
      for (const l of this.brLoot) {
        if (l.taken || Math.hypot(l.x - this.CAM.x, l.z - this.CAM.z) > 85) continue;
        const M = m4.mul(m4.T(l.x, l.y + 0.34 + Math.sin(t * 2.4 + l.x) * 0.06, l.z), m4.RY(t * 1.5));
        const glowCol = l.k === 'scope' ? bl : l.k === 'armor' ? bl : l.k === 'med' ? lin([0.15, 0.9, 0.45]) : l.k === 'gun' && WEAPONS[l.wk || 'ak'].scope ? gd : lin([0.95, 0.62, 0.18]);
        // Subtle ground rarity ring so mobile players spot loot easily
        boxM(B, m4.T(l.x, l.y + 0.04, l.z), 0, 0, 0, 0.34, 0.015, 0.34, glowCol, 5);
        if (l.k === 'gun') {
          const w = WEAPONS[l.wk || 'ak'];
          const c = w.scope ? lin([0.2, 0.75, 1]) : lin([0.95, 0.55, 0.15]);
          boxM(B, M, 0, 0, 0, 0.055, 0.055, 0.34, c, 5);
          boxM(B, M, 0, -0.07, 0.1, 0.032, 0.075, 0.042, PAL.gun, 4);
        } else if (l.k === 'scope') {
          cylM(B, m4.mul(M, m4.RX(Math.PI / 2)), 0, 0, -0.15, 0.065, 0.065, 0.065, 0.065, 0.32, l.lvl === 4 ? gd : bl, 4, 8);
        } else if (l.k === 'armor') {
          boxM(B, M, 0, 0, 0, 0.22, 0.26, 0.11, bl, 5);
        } else if (l.k === 'med') {
          boxM(B, M, 0, 0, 0, 0.21, 0.15, 0.15, wh, 5);
          for (const sz of [-1, 1]) {
            boxM(B, M, 0, 0, sz * 0.155, 0.11, 0.032, 0.004, rd, 5);
            boxM(B, M, 0, 0, sz * 0.155, 0.032, 0.11, 0.004, rd, 5);
          }
        } else {
          boxM(B, M, 0, 0, 0, 0.19, 0.14, 0.14, gd, 5);
        }
      }
      // Supply Airdrop Crates with parachutes
      for (const a of this.airdrops) {
        if (a.opened) continue;
        const M = m4.T(a.x, a.y, a.z);
        boxM(B, M, 0, 0.65, 0, 0.72, 0.65, 0.72, lin([0.16, 0.32, 0.56]), 5);
        boxM(B, M, 0, 1.32, 0, 0.75, 0.08, 0.75, rd, 5);
        boxM(B, M, 0, 0.65, 0, 0.74, 0.08, 0.74, gd, 5);
        if (a.y > a.groundY + 0.5) {
          boxM(B, M, 0, 4.4, 0, 2.2, 0.25, 1.4, wh, 5);
          boxM(B, M, 0, 4.44, 0, 0.5, 0.27, 1.44, rd, 5);
        }
      }
      for (const v of this.vehicles) {
        if (Math.hypot(v.x - this.CAM.x, v.z - this.CAM.z) < 340) drawVehicle(B, v);
      }
      drawAirplane(B, this.plane, this.time);
    }

    // Bots & remote players (grounded articulated human anatomy!)
    const maxDrawDist = this.mode === 1 ? 260 : 140;
    for (const e of [...this.bots, ...this.remotes.values()]) {
      if (e.para === 3) continue;
      if (!e.alive && e.deathT > 14) continue;
      const d = Math.hypot(e.x - this.CAM.x, e.z - this.CAM.z);
      if (d > maxDrawDist) continue;
      const gd = Math.max(0, e.y - this.world.groundY(e.x, e.z));
      const wDur = (WEAPONS[e.wk] || WEAPONS.ak).reload || 2;
      drawHuman(B, {
        ...e,
        brMode: this.mode === 1 && !e.isRemote,
        groundDist: gd,
        reloading: e.reloadT > 0,
        reloadP: e.reloadT > 0 ? clamp(1 - e.reloadT / wDur, 0, 1) : 0,
      }, d);
    }
    // Draw local player in 3rd-person while parachuting
    if (this.uiState === 'playing' && (this.P.para === 1 || this.P.para === 2)) {
      const gd = Math.max(0, this.P.y - this.world.groundY(this.P.x, this.P.z));
      drawHuman(B, {
        ...this.P,
        wk: this.P.cur,
        brMode: this.mode === 1,
        groundDist: gd,
        healing: this.P.healing > 0,
        healP: this.P.healing > 0 ? clamp(1 - this.P.healing / 2.4, 0, 1) : 0,
      }, 9);
    }

    B.upload();
  }

  private renderFX(VP: Mat4): void {
    const gl = this.gl;
    this.fxAdd.clear();
    this.fxAlp.clear();
    this.fxDecal.clear();
    this.fxShadow.clear();
    this.fxBeam.clear();

    const C = this.CAM;
    for (const p of this.PT) {
      const f = clamp(p.life / p.max, 0, 1);
      quadFX(
        p.add ? this.fxAdd : this.fxAlp,
        p.x, p.y, p.z,
        C.rx, C.ry, C.rz,
        C.ux, C.uy, C.uz,
        p.size, p.size,
        p.c[0], p.c[1], p.c[2], p.a * f,
      );
    }
    for (const d of this.DC) {
      const a = 0.72 * clamp(1 - d.t / 24, 0, 1);
      let ux = 0, uy = 1, uz = 0;
      if (Math.abs(d.ny) > 0.9) { ux = 1; uy = 0; }
      const rx = uy * d.nz - uz * d.ny, ry = uz * d.nx - ux * d.nz, rz = ux * d.ny - uy * d.nx;
      const rl = Math.hypot(rx, ry, rz) || 1;
      const nrx = rx / rl, nry = ry / rl, nrz = rz / rl;
      const nux = d.ny * nrz - d.nz * nry, nuy = d.nz * nrx - d.nx * nrz, nuz = d.nx * nry - d.ny * nrx;
      quadFX(this.fxDecal, d.x, d.y, d.z, nrx, nry, nrz, nux, nuy, nuz, d.s, d.s, 0.06, 0.05, 0.04, a);
    }
    // Crisp grounded AO contact shadows + sun-projected cast shadow under every operator
    const shMax = this.mode === 1 ? 155 : 100;
    const sunHL = Math.hypot(SUN[0], SUN[2]) || 1;
    const sdX = -SUN[0] / sunHL, sdZ = -SUN[2] / sunHL;
    const spX = -sdZ, spZ = sdX;
    const useRealSh = !this.isSoftwareGl && !!this.shFbo && this.shSize > 0;
    const pushOpShadow = (
      x: number, y: number, z: number,
      alive: boolean, speedNow: number, animT: number, crouch: number,
      pitch: number, yaw: number, para: number, onGround: boolean,
      landT: number, deathT: number,
    ): void => {
      let gy = this.world.groundY(x, z);
      if (this.mode !== 1) {
        if (Math.abs(x) < 2.4 && Math.abs(z) < 45.2) gy = Math.max(gy, 0.052);
        else if (this.world.sites.some((s) => Math.hypot(x - s.x, z - s.z) < 5.2)) gy = Math.max(gy, 0.028);
      }
      const gd = Math.max(0, y - gy);
      const sp = solveHumanPose({
        alive, speedNow, animT, crouch, pitch, yaw, para, onGround, landT, deathT, groundDist: gd,
      });
      const sy = gy + 0.018;
      // 1) Broad soft ambient occlusion halo under stance
      const rHalo = 0.68 * sp.shadowScale;
      quadFX(this.fxShadow, x, sy, z, 1, 0, 0, 0, 0, 1, rHalo, rHalo * 1.04, 0.02, 0.02, 0.03, clamp(sp.shadowAlpha * 0.52, 0, 0.42));
      // 2) Tight dark contact AO disc anchoring both boots to ground
      const rCore = 0.42 * sp.shadowScale;
      quadFX(this.fxShadow, x, sy + 0.002, z, 1, 0, 0, 0, 0, 1, rCore, rCore * 1.06, 0.01, 0.01, 0.015, clamp(sp.shadowAlpha * 1.05, 0, 0.72));
      // 3) Directional sun-projected body shadow (keeps grounded silhouettes crisp even when real shadow map is disabled)
      if (gd < 8 && (alive || deathT < 14)) {
        const stretch = alive ? lerp(0.95, 0.62, crouch) : 0.78;
        const off = alive ? 0.58 * stretch : 0.28;
        const shA = (useRealSh ? 0.18 : 0.42) * clamp(1 - gd / 6, 0.15, 1) * (alive ? 1 : 0.7);
        quadFX(
          this.fxShadow,
          x + sdX * off, sy + 0.001, z + sdZ * off,
          sdX, 0, sdZ,
          spX, 0, spZ,
          0.72 * stretch * sp.shadowScale, 0.34 * sp.shadowScale,
          0.02, 0.025, 0.04, shA,
        );
      }
    };
    for (const e of [...this.bots, ...this.remotes.values()]) {
      if (e.para === 3) continue;
      if (!e.alive && e.deathT > 14) continue;
      if (Math.hypot(e.x - C.x, e.z - C.z) > shMax) continue;
      pushOpShadow(
        e.x, e.y, e.z, e.alive, e.speedNow, e.animT, e.crouch,
        e.pitch, e.yaw, e.para, e.onGround, e.landT, e.deathT,
      );
    }
    if (this.uiState === 'playing' && (this.P.para === 1 || this.P.para === 2)) {
      pushOpShadow(
        this.P.x, this.P.y, this.P.z, this.P.alive, this.P.speedNow, this.P.bob, this.P.crouch,
        this.P.pitch, this.P.yaw, this.P.para, this.P.onGround, this.P.landT, this.P.deathT,
      );
    }
    for (const tr of this.TR) {
      const a = clamp(1 - tr.t / 0.085, 0, 1) * 0.95;
      const ex = tr.sx + tr.dx * Math.min(tr.dist, 120);
      const ey = tr.sy + tr.dy * Math.min(tr.dist, 120);
      const ez = tr.sz + tr.dz * Math.min(tr.dist, 120);
      const mx = (tr.sx + ex) * 0.5, my = (tr.sy + ey) * 0.5, mz = (tr.sz + ez) * 0.5;
      const len = Math.min(tr.dist, 120) * 0.5;
      quadFX(this.fxBeam, mx, my, mz, tr.dx, tr.dy, tr.dz, C.ux, C.uy, C.uz, len, 0.028, tr.col[0], tr.col[1], tr.col[2], a);
    }
    // Shrinking Blue Zone cylinder wall in Battle Royale (subtle gradient, hidden on far title view)
    if (this.mode === 1 && this.uiState === 'playing') {
      const Z = this.zone;
      const seg = 48;
      const y0 = -20, y1 = 220;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * PI2;
        const a1 = ((i + 1) / seg) * PI2;
        const x0 = Z.cx + Math.cos(a0) * Z.r, z0 = Z.cz + Math.sin(a0) * Z.r;
        const x1 = Z.cx + Math.cos(a1) * Z.r, z1 = Z.cz + Math.sin(a1) * Z.r;
        this.fxAlp.fv(x0, y0, z0, 0, 0, 0.12, 0.56, 1.0, 0.22);
        this.fxAlp.fv(x1, y0, z1, 1, 0, 0.12, 0.56, 1.0, 0.22);
        this.fxAlp.fv(x1, y1, z1, 1, 1, 0.12, 0.56, 1.0, 0.04);
        this.fxAlp.fv(x0, y0, z0, 0, 0, 0.12, 0.56, 1.0, 0.22);
        this.fxAlp.fv(x1, y1, z1, 1, 1, 0.12, 0.56, 1.0, 0.04);
        this.fxAlp.fv(x0, y1, z0, 0, 1, 0.12, 0.56, 1.0, 0.04);
      }
    }

    gl.useProgram(this.PF.p);
    gl.uniformMatrix4fv(this.PF.u.uVP, false, VP);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -2);
    gl.uniform1f(this.PF.u.uSoft, 0.4);
    this.fxShadow.upload();
    this.fxShadow.draw();
    gl.uniform1f(this.PF.u.uSoft, 0.8);
    this.fxDecal.upload();
    this.fxDecal.draw();
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.uniform1f(this.PF.u.uSoft, 1.3);
    this.fxAlp.upload();
    this.fxAlp.draw();

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.uniform1f(this.PF.u.uSoft, 0.9);
    this.fxAdd.upload();
    this.fxAdd.draw();
    gl.uniform1f(this.PF.u.uSoft, 1.8);
    this.fxBeam.upload();
    this.fxBeam.draw();

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }

  private renderScene(): void {
    const gl = this.gl;
    this.updateCamera();
    this.drawPickupsAndEntities();

    const C = this.CAM;
    const farDist = this.mode === 1 ? 820 : 280;
    const Pmat = m4.persp(C.fov, this.ASPECT, 0.08, farDist);
    const sr = Math.sin(C.roll || 0), cr = Math.cos(C.roll || 0);
    const upX = -C.rx * sr;
    const upY = cr;
    const upZ = -C.rz * sr;
    const Vmat = m4.look([C.x, C.y, C.z], [C.x + C.fx, C.y + C.fy, C.z + C.fz], [upX, upY, upZ]);
    const VP = m4.mul(Pmat, Vmat);

    // Shadow pass
    let LVP: Mat4 = m4.id();
    const useShadow = !this.isSoftwareGl && !!this.shFbo && this.shSize > 0;
    if (useShadow) {
      const shR = this.mode === 1 ? 85 : 52;
      const sx = Math.round(C.x / 2) * 2;
      const sz = Math.round(C.z / 2) * 2;
      const sy = this.world.groundY(sx, sz);
      LVP = m4.mul(
        m4.ortho(-shR, shR, -shR, shR, -120, 160),
        m4.look([sx + SUN[0] * 60, sy + SUN[1] * 60, sz + SUN[2] * 60], [sx, sy, sz], [0, 1, 0]),
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo);
      gl.viewport(0, 0, this.shSize, this.shSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT);
      gl.useProgram(this.PD.p);
      gl.uniformMatrix4fv(this.PD.u.uLVP, false, LVP);
      this.worldB.draw();
      this.dynB.draw();
      gl.cullFace(gl.BACK);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.viewport(0, 0, this.Wpx, this.Hpx);
    gl.clearColor(FOGC[0], FOGC[1], FOGC[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky dome
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.PS.p);
    gl.uniform3f(this.PS.u.uR, C.rx, C.ry, C.rz);
    gl.uniform3f(this.PS.u.uU, C.ux, C.uy, C.uz);
    gl.uniform3f(this.PS.u.uF, C.fx, C.fy, C.fz);
    const ty = Math.tan(C.fov * 0.5);
    gl.uniform2f(this.PS.u.uT, ty * this.ASPECT, ty);
    gl.uniform3f(this.PS.u.uSun, SUN[0], SUN[1], SUN[2]);
    if (this.PS.u.uTime) gl.uniform1f(this.PS.u.uTime, this.time);
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // World & dynamic meshes
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.useProgram(this.PL.p);
    gl.uniformMatrix4fv(this.PL.u.uVP, false, VP);
    gl.uniformMatrix4fv(this.PL.u.uLVP, false, LVP);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.TEX);
    gl.uniform1i(this.PL.u.uTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, useShadow ? this.shTex : this.DUMMY_SH);
    gl.uniform1i(this.PL.u.uShadow, 1);
    gl.uniform2f(this.PL.u.uTexel, 1 / (this.shSize || 1), 1 / (this.shSize || 1));
    gl.uniform3f(this.PL.u.uSunDir, SUN[0], SUN[1], SUN[2]);
    gl.uniform3f(this.PL.u.uSunCol, 2.55, 2.40, 2.12);
    gl.uniform3f(this.PL.u.uAmbSky, 0.52, 0.66, 0.88);
    gl.uniform3f(this.PL.u.uAmbGnd, 0.32, 0.30, 0.24);
    gl.uniform3f(this.PL.u.uCam, C.x, C.y, C.z);
    gl.uniform3f(this.PL.u.uFogCol, FOGC[0], FOGC[1], FOGC[2]);
    gl.uniform1f(this.PL.u.uFogDen, this.mode === 1 ? 0.00105 : 0.0032);
    gl.uniform1f(this.PL.u.uShadowOn, useShadow ? 1 : 0);
    gl.uniform1f(this.PL.u.uExposure, 1.15);
    gl.uniform1f(this.PL.u.uVM, 0);
    if (this.PL.u.uTime) gl.uniform1f(this.PL.u.uTime, this.time);

    this.worldB.draw();
    this.dynB.draw();

    // FX & Blue Zone
    this.renderFX(VP);

    // First-person weapon viewmodel
    if (this.uiState === 'playing' && this.P.alive && this.P.para === 0 && !this.P.veh) {
      this.vmB.clear();
      drawViewModel(this.vmB, {
        wk: this.P.cur,
        bob: this.P.bob,
        speedNow: this.P.speedNow,
        ads: this.P.ads,
        kick: this.P.kick,
        swapT: this.P.swapT,
        reloading: this.P.reloading,
        reloadT: this.P.reloadT,
        reloadDur: this.curW().reload,
        optic: this.P.optic,
        slash: this.P.slash,
        scopeLvl: this.P.scopeLvl,
        sprint: this.P.sprint,
        healing: this.P.healing > 0,
        healP: this.P.healing > 0 ? clamp(1 - this.P.healing / 2.4, 0, 1) : 0,
        time: this.time,
      });
      this.vmB.upload();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.PL.p);
      gl.uniformMatrix4fv(this.PL.u.uVP, false, m4.persp(62 * D2R, this.ASPECT, 0.03, 5));
      gl.uniform1f(this.PL.u.uVM, 1);
      gl.uniform3f(this.PL.u.uCam, 0, 0, 0);
      this.vmB.draw();
    }
  }

  private drawRadar(): void {
    const cv = this.hud.radar;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.width, h = cv.height, cx = w / 2, cy = h / 2, R = w * 0.48;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, PI2);
    ctx.clip();

    ctx.fillStyle = this.mode === 1 ? 'rgba(20, 32, 22, 0.85)' : 'rgba(28, 28, 30, 0.85)';
    ctx.fillRect(0, 0, w, h);

    const scale = this.mode === 1 ? R / 220 : R / 50;
    const cosY = Math.cos(this.P.yaw), sinY = Math.sin(this.P.yaw);
    const toMap = (wx: number, wz: number): [number, number] => {
      const dx = wx - this.P.x, dz = wz - this.P.z;
      return [cx + (dx * cosY - dz * sinY) * scale, cy + (dx * sinY + dz * cosY) * scale];
    };

    if (this.mode === 1) {
      // Zone circle
      const [zx, zy] = toMap(this.zone.cx, this.zone.cz);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(zx, zy, this.zone.r * scale, 0, PI2); ctx.stroke();
      const [nzx, nzy] = toMap(this.zone.nx, this.zone.nz);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(nzx, nzy, this.zone.nr * scale, 0, PI2); ctx.stroke();
      ctx.setLineDash([]);
      // Dashed line to next safe zone center if outside it
      if (Math.hypot(this.P.x - this.zone.nx, this.P.z - this.zone.nz) > this.zone.nr) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(nzx, nzy); ctx.stroke();
        ctx.setLineDash([]);
      }
      // Supply airdrops
      ctx.fillStyle = '#f87171';
      for (const a of this.airdrops) {
        if (a.opened) continue;
        const [ax, ay] = toMap(a.x, a.z);
        ctx.fillRect(ax - 3.5, ay - 3.5, 7, 7);
      }
      // Vehicles
      ctx.fillStyle = '#facc15';
      for (const v of this.vehicles) {
        if (v.hp <= 0) continue;
        const [vx, vy] = toMap(v.x, v.z);
        ctx.fillRect(vx - 2.5, vy - 2.5, 5, 5);
      }
      // Plane
      if (this.plane.on) {
        const [px, py] = toMap(this.plane.x, this.plane.z);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(px, py, 3.5, 0, PI2); ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.strokeRect(cx - 48 * scale, cy - 48 * scale, 96 * scale, 96 * scale);
      for (const s of this.world.sites) {
        const [sx, sy] = toMap(s.x, s.z);
        ctx.fillStyle = s.n === 'A' ? '#f87171' : '#60a5fa';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(s.n, sx - 4, sy + 4);
      }
    }

    // Allies & firing/nearby enemies
    for (const e of [...this.bots, ...this.remotes.values()]) {
      if (!e.alive || e.para === 3) continue;
      const [ex, ey] = toMap(e.x, e.z);
      if (Math.hypot(ex - cx, ey - cy) > R) continue;
      if (!this.isEnemy(this.P, e)) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(ex, ey, 3.5, 0, PI2); ctx.fill();
      } else if (this.time - e.lastShot < 2.2 || e.flashT > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(ex, ey, 3, 0, PI2); ctx.fill();
      }
    }

    // Player arrow
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 5);
    ctx.lineTo(cx + 4.5, cy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawBigMap(): void {
    const cv = this.hud.bigMapC;
    if (!cv || !this.bigMapOpen) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = this.mode === 1 ? '#1e2c1f' : '#252528';
    ctx.fillRect(0, 0, W, H);
    const half = this.mode === 1 ? 500 : 50;
    const toPx = (wx: number, wz: number): [number, number] => [
      ((wx + half) / (half * 2)) * W,
      ((wz + half) / (half * 2)) * H,
    ];
    if (this.mode === 1) {
      // Roads (crossroads + ring road)
      ctx.strokeStyle = 'rgba(120, 124, 130, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      let [a, b] = toPx(0, -390); ctx.moveTo(a, b);
      [a, b] = toPx(0, 390); ctx.lineTo(a, b);
      [a, b] = toPx(-390, 0); ctx.moveTo(a, b);
      [a, b] = toPx(390, 0); ctx.lineTo(a, b);
      const ring = [[-280, -270], [280, -280], [270, 280], [-300, 290], [-280, -270]];
      const [r0x, r0y] = toPx(ring[0][0], ring[0][1]);
      ctx.moveTo(r0x, r0y);
      for (let i = 1; i < ring.length; i++) {
        const [rx, ry] = toPx(ring[i][0], ring[i][1]);
        ctx.lineTo(rx, ry);
      }
      ctx.stroke();

      // POI names
      ctx.font = 'bold 13px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.textAlign = 'center';
      for (const p of BR_POIS) {
        const [x, y] = toPx(p.x, p.z);
        ctx.fillText(p.n, x, y + 4);
      }

      // Blue Zone + next safe circle
      const [zx, zy] = toPx(this.zone.cx, this.zone.cz);
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(zx, zy, (this.zone.r / (half * 2)) * W, 0, PI2); ctx.stroke();
      const [nzx, nzy] = toPx(this.zone.nx, this.zone.nz);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(nzx, nzy, (this.zone.nr / (half * 2)) * W, 0, PI2); ctx.stroke();
      ctx.setLineDash([]);

      // Plane path + current position
      if (this.plane.on) {
        const [sx, sy] = toPx(this.plane.sx, this.plane.sz);
        const [ex, ey] = toPx(this.plane.ex, this.plane.ez);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        const [plx, ply] = toPx(this.plane.x, this.plane.z);
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(plx, ply, 5, 0, PI2); ctx.fill();
      }
      // Allies
      ctx.fillStyle = '#38bdf8';
      for (const e of [...this.bots, ...this.remotes.values()]) {
        if (!e.alive || this.isEnemy(this.P, e)) continue;
        const [ax, ay] = toPx(e.x, e.z);
        ctx.beginPath(); ctx.arc(ax, ay, 4.5, 0, PI2); ctx.fill();
      }
      // Supply airdrops
      ctx.fillStyle = '#ef4444';
      for (const a of this.airdrops) {
        if (a.opened) continue;
        const [ax, ay] = toPx(a.x, a.z);
        ctx.fillRect(ax - 5, ay - 5, 10, 10);
      }
      // Vehicles
      ctx.fillStyle = '#facc15';
      for (const v of this.vehicles) {
        if (v.hp <= 0) continue;
        const [vx, vy] = toPx(v.x, v.z);
        ctx.fillRect(vx - 3, vy - 3, 6, 6);
      }
      // Guide line to safe zone if outside next circle
      if (Math.hypot(this.P.x - this.zone.nx, this.P.z - this.zone.nz) > this.zone.nr) {
        const [px0, py0] = toPx(this.P.x, this.P.z);
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(nzx, nzy); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    const [px, py] = toPx(this.P.x, this.P.z);
    ctx.fillStyle = '#4ade80';
    ctx.beginPath(); ctx.arc(px, py, 6, 0, PI2); ctx.fill();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
  }

  private updateHUD(): void {
    const h = this.hud;
    const P = this.P;
    if (!h.hpVal) return;

    // Live Compass heading
    if (h.compass) {
      const deg = (((-P.yaw * 180) / Math.PI) % 360 + 360) % 360;
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const dirTxt = dirs[Math.round(deg / 45) % 8];
      h.compass.textContent = `${dirTxt} · ${Math.round(deg)}°`;
    }
    if (h.pingEl) {
      h.pingEl.textContent = this.net.active && this.net.pingMs !== null ? `${this.net.pingMs}ms` : '';
    }

    if (this.mode === 1) {
      if (h.scoreBox) h.scoreBox.style.display = 'none';
      const aliveCount = this.allEntities().filter((e) => e.alive).length;
      if (h.alive) h.alive.textContent = `ALIVE ${aliveCount}  ·  KO ${P.kills}`;
      if (h.zoneH) {
        const dist = Math.hypot(P.x - this.zone.cx, P.z - this.zone.cz);
        const out = dist > this.zone.r;
        const phNum = Math.min(this.zone.phase + 1, ZONE_PHASES.length);
        h.zoneH.textContent = this.zone.shrinking
          ? `P${phNum} CLOSING ${formatTime(this.zone.t)}`
          : `P${phNum} SAFE ${formatTime(this.zone.t)}`;
        h.zoneH.style.color = out ? '#f87171' : '#7dd3fc';
        if (h.zoneV) h.zoneV.style.opacity = out ? String(0.55 + Math.sin(this.time * 5) * 0.2) : '0';
      }
      if (h.distSafe) {
        const distNext = Math.hypot(P.x - this.zone.nx, P.z - this.zone.nz) - this.zone.nr;
        h.distSafe.textContent = distNext > 2 ? `${Math.round(distNext)}m TO SAFE ZONE` : '';
      }
      if (h.bombH) h.bombH.textContent = '';
    } else {
      if (h.scoreBox) h.scoreBox.style.display = 'flex';
      if (h.sCT) h.sCT.textContent = String(this.sCT);
      if (h.sT) h.sT.textContent = String(this.sT);
      if (h.sTm) h.sTm.textContent = formatTime(this.bomb?.st === 'planted' ? this.bomb.t : this.timer);
      const ctA = this.allEntities().filter((e) => e.team === TEAM_CT && e.alive).length;
      const tA = this.allEntities().filter((e) => e.team === TEAM_T && e.alive).length;
      if (h.alive) h.alive.textContent = `CT ${ctA}  ·  T ${tA}  ·  R${this.round}`;
      if (h.zoneH) h.zoneH.textContent = '';
      if (h.distSafe) h.distSafe.textContent = '';
      if (h.zoneV) h.zoneV.style.opacity = '0';
      if (h.bombH) {
        h.bombH.textContent = this.bomb?.st === 'planted' ? `C4 ${this.bomb.t.toFixed(1)}s` : '';
        h.bombH.style.color = this.bomb?.st === 'planted' && this.bomb.t < 10 ? '#ef4444' : '#facc15';
      }
    }

    // Vitals & bars
    h.hpVal.textContent = String(Math.ceil(P.hp));
    if (h.hp) h.hp.classList.toggle('low', P.hp < 35);
    if (h.hpBar) h.hpBar.style.width = `${clamp(P.hp, 0, 100)}%`;
    if (h.arVal) h.arVal.textContent = String(Math.ceil(P.armor));
    if (h.arBar) h.arBar.style.width = `${clamp(P.armor, 0, 100)}%`;
    if (h.medVal) h.medVal.textContent = String(P.medkits);

    if (P.veh) {
      if (h.vehWrap) h.vehWrap.style.display = 'flex';
      if (h.vehVal) h.vehVal.textContent = `${Math.round(Math.hypot(P.veh.vx, P.veh.vz) * 3.6)} km/h`;
    } else if (h.vehWrap) h.vehWrap.style.display = 'none';

    const w = this.curW();
    const iv = this.curInv();
    if (h.wn) h.wn.textContent = P.reloading ? 'RELOAD' : w.name;
    if (h.ammoCur) h.ammoCur.textContent = w.melee ? '∞' : String(iv?.mag ?? 0);
    if (h.ammoRes) h.ammoRes.textContent = w.melee ? '' : `/ ${iv?.res ?? 0}`;
    if (h.ammoWrap) {
      h.ammoWrap.classList.toggle('low', !w.melee && (iv?.mag ?? 0) <= Math.ceil(w.mag * 0.2));
      h.ammoWrap.classList.toggle('rl', P.reloading);
    }

    // Heal bar with live countdown
    if (h.healWrap && h.healBar) {
      const active = P.healing > 0;
      h.healWrap.style.display = active ? 'flex' : 'none';
      if (active) {
        h.healBar.style.width = `${clamp((1 - P.healing / 2.4) * 100, 0, 100)}%`;
        if (h.healText) h.healText.textContent = `${P.healing.toFixed(1)}s`;
      }
    }

    // Mobile-clean context prompt (zero keyboard key references)
    if (h.prompt) {
      let pr = '';
      if (P.para === 3) pr = 'TAP DROP TO JUMP';
      else if (P.para === 1) pr = `FREEFALL · ${Math.max(0, Math.round(P.y - this.world.groundY(P.x, P.z)))}m`;
      else if (P.para === 2) pr = `PARACHUTE · ${Math.max(0, Math.round(P.y - this.world.groundY(P.x, P.z)))}m`;
      else if (P.veh) pr = 'EXIT VEHICLE';
      else if (this.mode === 1) {
        const ad = this.nearAirdrop();
        const l = this.nearBRLoot();
        const v = this.nearVeh();
        if (ad) pr = 'OPEN SUPPLY DROP';
        else if (l) {
          pr = l.k === 'gun' ? `${(WEAPONS[l.wk || 'ak'] || WEAPONS.ak).name}` :
            l.k === 'scope' ? `${l.lvl}x SCOPE` :
            l.k === 'armor' ? 'ARMOR VEST' : l.k === 'med' ? 'MEDKIT' : 'AMMO';
        } else if (v) pr = `DRIVE ${v.kind.toUpperCase()}`;
      } else if (this.mode === 0 && this.bomb && this.state === 'live') {
        if (this.bomb.st === 'carried' && this.bomb.carrier === P && this.world.siteAt(P.x, P.z) >= 0) {
          pr = 'HOLD TO PLANT C4';
        } else if (this.bomb.st === 'planted' && P.team === TEAM_CT && Math.hypot(this.bomb.x - P.x, this.bomb.z - P.z) < 2.6) {
          pr = 'HOLD TO DEFUSE C4';
        }
      }
      h.prompt.textContent = pr;
      if (h.bAct) h.bAct.style.display = pr && P.para === 0 ? 'flex' : 'none';
    }

    // Scopes & crosshair (aligned 0.42 threshold = zero gap frames!)
    const scoped = this.uiState === 'playing' && P.scopeLvl > 0 && P.ads >= 0.42 && !P.veh && P.para === 0;
    const isSniper = !!w.scope;
    if (h.scope) h.scope.style.display = scoped && isSniper ? 'block' : 'none';
    if (h.scope1) h.scope1.style.display = scoped && !isSniper && P.scopeLvl === 1 ? 'block' : 'none';
    if (h.scope2) h.scope2.style.display = scoped && !isSniper && P.scopeLvl === 2 ? 'block' : 'none';
    if (h.scope4) h.scope4.style.display = scoped && !isSniper && P.scopeLvl === 4 ? 'block' : 'none';
    if (h.xh) {
      h.xh.style.display = scoped || P.veh || P.para > 0 || this.uiState !== 'playing' ? 'none' : 'block';
      const g = Math.round(5 + P.spread * 6);
      if (h.xt) h.xt.style.top = `${-g - 9}px`;
      if (h.xb) h.xb.style.top = `${g}px`;
      if (h.xl) h.xl.style.left = `${-g - 9}px`;
      if (h.xr) h.xr.style.left = `${g}px`;
    }

    // Hurt, flash, damage arcs
    if (h.hurt) h.hurt.style.opacity = String(clamp(P.hurtT * 1.4, 0, 0.85));
    if (h.flash) h.flash.style.opacity = String(this.flashA);
    if (h.dmg) {
      const ch = h.dmg.children;
      for (let i = 0; i < 4 && i < ch.length; i++) {
        const el = ch[i] as HTMLElement;
        el.style.transform = `rotate(${i * 90}deg)`;
        el.style.opacity = String(this.dmgArcs[i]);
      }
    }

    // Kill feed
    if (h.feed) {
      while (this.feed.length && this.time - this.feed[0].t > 6) this.feed.shift();
      h.feed.innerHTML = this.feed
        .map((f) => `<div><span style="color:${f.at === TEAM_CT ? '#60a5fa' : '#fb923c'}">${f.a}</span> <span style="opacity:.65">[${f.w}${f.h ? ' ◎' : ''}]</span> <span style="color:${f.vt === TEAM_CT ? '#60a5fa' : '#fb923c'}">${f.v}</span></div>`)
        .join('');
    }

    this.drawRadar();
    if (this.bigMapOpen) this.drawBigMap();
  }

  private pollKeys(): void {
    if (this.uiState !== 'playing' || this.bigMapOpen || this.buyOpen) {
      this.input.mx = 0; this.input.my = 0; this.input.runKey = false; this.input.jumpHeld = false;
      return;
    }
    let mx = 0, my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    this.input.mx = clamp(mx + this.input.touchMx, -1, 1);
    this.input.my = clamp(my + this.input.touchMy, -1, 1);
    this.input.runKey = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this.input.jumpHeld = this.keys.has('Space');
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const rawDt = (now - this.lastNow) / 1000;
    this.lastNow = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.time += dt;
    if (this.uiState === 'playing') {
      if (this.hitstop > 0) {
        this.hitstop -= dt;
      } else {
        this.pollKeys();
        if (this.mode === 1) {
          this.updateAirplane(dt);
          this.updateZone(dt);
          this.updateVehicles(dt);
        } else {
          this.updateBomb(dt);
        }
        this.updatePlayer(dt);
        this.updatePickups(dt);
        this.updateBots(dt);
        this.checkMatchStatus(dt);
      }
      this.updateFX(dt);

      if (this.net.active) {
        // Smooth remote player interpolation
        for (const [id, tgt] of this.remoteTargets) {
          const r = this.remotes.get(id);
          if (!r) continue;
          const k = clamp(dt * 14, 0, 1);
          r.x = lerp(r.x, tgt.x, k);
          r.y = lerp(r.y, tgt.y, k);
          r.z = lerp(r.z, tgt.z, k);
          let dy = tgt.yaw - r.yaw;
          while (dy > Math.PI) dy -= PI2;
          while (dy < -Math.PI) dy += PI2;
          r.yaw += dy * k;
          r.pitch = lerp(r.pitch, tgt.pitch, k);
        }
        this.netSendT -= dt;
        if (this.netSendT <= 0) {
          this.netSendT = 0.066;
          this.net.sendState({
            name: this.P.name,
            team: this.P.team,
            x: this.P.x,
            y: this.P.y,
            z: this.P.z,
            yaw: this.P.yaw,
            pitch: this.P.pitch,
            hp: this.P.hp,
            armor: this.P.armor,
            alive: this.P.alive,
            wk: this.P.cur,
            crouch: this.P.crouch,
            para: this.P.para,
            speed: this.P.speedNow,
            kills: this.P.kills,
          });
        }
        if (this.net.isHost) {
          this.botSyncT -= dt;
          if (this.botSyncT <= 0) {
            this.botSyncT = 0.14;
            this.net.sendBots(
              this.bots.map((b) => ({
                id: b.id, x: b.x, y: b.y, z: b.z, yaw: b.yaw, hp: b.hp,
                alive: b.alive, para: b.para, wk: b.wk, team: b.team, speed: b.speedNow,
              })),
            );
            if (this.mode === 1 && this.plane.on) {
              this.net.sendPlane({ x: this.plane.x, z: this.plane.z, t: this.plane.t, on: this.plane.on });
            }
          }
        }
      }
    } else if (this.uiState === 'title') {
      // Gentle ambient motion on title screen
      this.updateFX(dt);
    }

    this.renderScene();

    this.hudSyncT -= dt;
    if (this.uiState === 'playing' && this.hudSyncT <= 0) {
      this.hudSyncT = 0.06; // ~16Hz DOM HUD updates (never React setState)
      this.updateHUD();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  /* ---- Input Listeners ---- */
  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (this.uiState === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startSoloMatch();
      }
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      if (this.bigMapOpen) { this.bigMapOpen = false; this.cb.onBigMapChange(false); return; }
      if (this.buyOpen) { this.buyOpen = false; this.cb.onBuyChange(false); return; }
      if (this.uiState === 'playing') this.pause();
      else if (this.uiState === 'paused') this.resume();
      return;
    }
    if (this.uiState !== 'playing') return;
    this.keys.add(e.code);
    if (e.code === 'Space') { e.preventDefault(); this.input.jumpHeld = true; if (!e.repeat) this.triggerJump(); }
    else if (e.code === 'KeyR') this.startReload();
    else if (e.code === 'KeyQ') this.cycleOptic();
    else if (e.code === 'KeyF') this.toggleScope();
    else if (e.code === 'KeyM') this.toggleBigMap();
    else if (e.code === 'KeyB') this.toggleBuy();
    else if (e.code === 'KeyH') this.useMed();
    else if (e.code === 'KeyE') this.input.act = true;
    else if (e.code === 'KeyC' || e.code === 'ControlLeft') { this.P.wantCrouch = true; this.input.run = false; this.notifySlot(); }
    else if (e.code === 'Digit1') this.switchSlot(1);
    else if (e.code === 'Digit2') this.switchSlot(2);
    else if (e.code === 'Digit3') this.switchSlot(3);
    else if (e.code === 'Digit4') this.switchSlot(4);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space') this.input.jumpHeld = false;
    else if (e.code === 'KeyE') this.input.act = false;
    else if (e.code === 'KeyC' || e.code === 'ControlLeft') this.P.wantCrouch = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.uiState !== 'playing' || this.bigMapOpen || this.buyOpen) return;
    if (!this.pointerLocked && !(e.buttons & 1)) return;
    const sens = this.S.sens * 0.00055;
    const inv = this.S.invy ? -1 : 1;
    const sf = this.P.scopeLvl > 0 ? (this.P.scopeLvl === 4 ? 0.38 : this.P.scopeLvl === 2 ? 0.65 : 0.85) : 1;
    this.P.yaw -= e.movementX * sens * sf;
    this.P.pitch = clamp(this.P.pitch - e.movementY * sens * inv * sf, -1.42, 1.42);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.uiState !== 'playing' || this.bigMapOpen || this.buyOpen) return;
    if (e.target !== this.canvas) return;
    Aud.init();
    Aud.resume();
    if (!this.pointerLocked && this.canvas.requestPointerLock) {
      try { this.canvas.requestPointerLock(); } catch { /* ignore */ }
    }
    if (e.button === 0) this.input.fire = true;
    else if (e.button === 2) this.toggleScope();
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.input.fire = false;
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.uiState === 'playing') e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.input.mx = 0;
    this.input.my = 0;
    this.input.fire = false;
    this.input.jump = false;
    this.input.act = false;
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  /* ---- Multiplayer Relay Handlers ---- */
  private bindNetHandlers(): void {
    this.net.handlers = {
      onRoomUpdate: (snap) => this.cb.onRoomChange(snap),
      onMatchStart: (p) => {
        this.remotes.clear();
        for (const lp of p.players as LobbyPlayer[]) {
          if (lp.id === this.net.myId) continue;
          const r = this.mkEnt(lp.team, lp.name, false, lp.id);
          r.isRemote = true;
          this.remotes.set(lp.id, r);
        }
        this.beginMatch(p.mode, p.seed);
      },
      onPeerState: (from, d) => {
        let r = this.remotes.get(from);
        if (!r) {
          r = this.mkEnt(Number(d.team) || 0, String(d.name || 'Friend'), false, from);
          r.isRemote = true;
          r.x = Number(d.x) || 0;
          r.y = Number(d.y) || 0;
          r.z = Number(d.z) || 0;
          this.remotes.set(from, r);
        }
        this.remoteTargets.set(from, {
          x: Number(d.x) || 0,
          y: Number(d.y) || 0,
          z: Number(d.z) || 0,
          yaw: Number(d.yaw) || 0,
          pitch: Number(d.pitch) || 0,
        });
        r.hp = Number(d.hp ?? 100);
        r.armor = Number(d.armor ?? 50);
        r.alive = d.alive !== false;
        r.wk = String(d.wk || 'ak');
        r.crouch = Number(d.crouch) || 0;
        r.para = Number(d.para) || 0;
        r.speedNow = Number(d.speed) || 0;
        r.kills = Number(d.kills) || 0;
        r.animT += 0.16 * Math.max(0.2, r.speedNow * 0.45);
      },
      onPeerLeft: (id) => {
        this.remotes.delete(id);
        this.remoteTargets.delete(id);
      },
      onShot: (_from, d) => {
        this.addTracer(
          Number(d.sx) || 0, Number(d.sy) || 0, Number(d.sz) || 0,
          Number(d.dx) || 0, Number(d.dy) || 0, Number(d.dz) || -1,
          Number(d.dist) || 60, [1, 0.85, 0.5],
        );
        Aud.at((vol, pan, far) => Aud.gun(String(d.wk || 'ak'), vol, pan, far), Number(d.sx) || 0, Number(d.sy) || 0, Number(d.sz) || 0, this.CAM);
      },
      onHit: (from, d) => {
        const att = this.remotes.get(from) || null;
        this.applyDamage(this.P, Number(d.dmg) || 20, String(d.zone || 'body'), att, String(d.wk || 'ak'), Number(d.dist) || 10, 1);
      },
      onKill: (_from, d) => {
        const victim = this.remotes.get(String(d.victimId || '')) || null;
        this.P.kills++;
        this.showHit(!!d.head, true);
        if (victim) {
          victim.alive = false;
          this.killFeed(this.P, victim, String(d.wk || 'ak'), !!d.head);
          this.onKill(this.P, victim, String(d.wk || 'ak'), !!d.head, Number(d.dist) || 20);
        } else {
          this.kpop(`ELIMINATED <b>${String(d.victimName || 'ENEMY')}</b>`, d.head ? 'hs' : '');
          this.giveXP(d.head ? 150 : 100);
        }
      },
      onLoot: (id) => {
        const item = this.brLoot.find((l) => l.id === id);
        if (item) item.taken = true;
      },
      onVeh: (from, d) => {
        const v = this.vehicles.find((x) => x.id === Number(d.id));
        if (v) v.occ = d.enter ? this.remotes.get(from) || null : null;
      },
      onVehSync: (_from, d) => {
        const v = this.vehicles.find((x) => x.id === Number(d.id));
        if (v && v.occ !== this.P) {
          v.x = Number(d.x) || v.x;
          v.y = Number(d.y) || v.y;
          v.z = Number(d.z) || v.z;
          v.yaw = Number(d.yaw) || v.yaw;
          v.hp = Number(d.hp ?? v.hp);
        }
      },
      onBots: (_from, d) => {
        if (this.net.isHost || !Array.isArray(d.list)) return;
        for (const sb of d.list as Record<string, unknown>[]) {
          const b = this.bots.find((x) => x.id === String(sb.id));
          if (!b) continue;
          b.x = lerp(b.x, Number(sb.x) || b.x, 0.5);
          b.y = Number(sb.y) ?? b.y;
          b.z = lerp(b.z, Number(sb.z) || b.z, 0.5);
          b.yaw = Number(sb.yaw) || b.yaw;
          b.hp = Number(sb.hp ?? b.hp);
          b.alive = sb.alive !== false;
          b.para = Number(sb.para) || 0;
          b.wk = String(sb.wk || b.wk);
          b.speedNow = Number(sb.speed) || 0;
        }
      },
      onZone: (d) => {
        if (this.net.isHost) return;
        this.zone.cx = Number(d.cx ?? this.zone.cx);
        this.zone.cz = Number(d.cz ?? this.zone.cz);
        this.zone.r = Number(d.r ?? this.zone.r);
        this.zone.nx = Number(d.nx ?? this.zone.nx);
        this.zone.nz = Number(d.nz ?? this.zone.nz);
        this.zone.nr = Number(d.nr ?? this.zone.nr);
        this.zone.phase = Number(d.phase ?? this.zone.phase);
        this.zone.t = Number(d.t ?? this.zone.t);
        this.zone.shrinking = !!d.shrinking;
      },
      onPlane: (d) => {
        if (this.net.isHost) return;
        this.plane.x = Number(d.x ?? this.plane.x);
        this.plane.z = Number(d.z ?? this.plane.z);
        this.plane.t = Number(d.t ?? this.plane.t);
        this.plane.on = d.on !== false;
      },
      onAirdrop: (d) => {
        if (d.action === 'spawn') {
          const id = Number(d.id);
          if (!this.airdrops.some((a) => a.id === id)) {
            this.airdrops.push({
              id, x: Number(d.x) || 0, y: Number(d.y) || 120,
              z: Number(d.z) || 0, groundY: Number(d.groundY) || 1, opened: false, smokeT: 0,
            });
            this.kpop('SUPPLY DROP INCOMING', 'med');
          }
        } else if (d.action === 'open') {
          const ad = this.airdrops.find((a) => a.id === Number(d.id));
          if (ad) ad.opened = true;
        }
      },
      onBomb: (d) => {
        if (!this.bomb) return;
        if (d.st === 'planted') {
          this.bomb.st = 'planted';
          this.bomb.x = Number(d.x) || 0;
          this.bomb.z = Number(d.z) || 0;
          this.bomb.t = Number(d.t) || 38;
          Aud.plantS();
          this.banner('BOMB PLANTED', 'Defend or defuse the bomb site!', 2.4);
        } else if (d.st === 'defused') {
          this.bomb.st = 'defused';
          Aud.defuseS();
          this.endArenaRound(TEAM_CT, 'BOMB DEFUSED');
        }
      },
    };
  }

  /* ---- Touch Input Bridge ---- */
  setTouchMove(mx: number, my: number): void {
    this.input.touchMx = clamp(mx, -1, 1);
    this.input.touchMy = clamp(my, -1, 1);
  }
  addTouchLook(dx: number, dy: number): void {
    if (this.uiState !== 'playing') return;
    const sens = this.S.sens * 0.00125;
    const inv = this.S.invy ? -1 : 1;
    const isSniper = !!this.curW().scope;
    const sf = this.P.scopeLvl > 0
      ? (isSniper && this.P.scopeLvl >= 2 ? 0.16 : this.P.scopeLvl === 4 ? 0.25 : this.P.scopeLvl === 2 ? 0.46 : 0.74)
      : 1;
    this.P.yaw -= dx * sens * sf;
    this.P.pitch = clamp(this.P.pitch - dy * sens * inv * sf, -1.42, 1.42);
  }
  setTouchFire(on: boolean): void { this.input.fire = on; }
  setTouchRun(on: boolean): void { this.input.run = on; this.notifySlot(); }
  setTouchBrake(on: boolean): void { this.input.touchBrake = on; }
  toggleCrouch(): void {
    this.P.wantCrouch = !this.P.wantCrouch;
    if (this.P.wantCrouch) {
      this.input.run = false;
      this.notifySlot();
    }
  }

  dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.net.dispose();
    this.worldB.dispose();
    this.dynB.dispose();
    this.vmB.dispose();
    this.fxAdd.dispose();
    this.fxAlp.dispose();
    this.fxDecal.dispose();
    this.fxShadow.dispose();
    this.fxBeam.dispose();
  }
}
