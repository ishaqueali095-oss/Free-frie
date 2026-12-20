export const D2R = Math.PI / 180;
export const PI2 = Math.PI * 2;
export const GRAV = 17;
export const STEP = 0.55;
export const RUN_SPEED = 5.3;

export const clamp = (v: number, a: number, b: number): number =>
  v < a ? a : v > b ? b : v;

export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;

export const rnd = (a = 0, b = 1): number => a + Math.random() * (b - a);

export function angDiff(a: number, b: number): number {
  let d = (b - a) % PI2;
  if (d > Math.PI) d -= PI2;
  if (d < -Math.PI) d += PI2;
  return d;
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export const lin = (c: [number, number, number]): [number, number, number] => [
  Math.pow(c[0], 2.2),
  Math.pow(c[1], 2.2),
  Math.pow(c[2], 2.2),
];

export function dirFrom(yaw: number, pitch: number): [number, number, number] {
  return [
    -Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch),
  ];
}

export function mkRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Mat4 = number[];

export const m4 = {
  id(): Mat4 {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  },
  mul(a: Mat4, b: Mat4): Mat4 {
    const o = new Array<number>(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] =
          a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  },
  persp(fov: number, asp: number, n: number, f: number): Mat4 {
    const t = 1 / Math.tan(fov / 2);
    return [
      t / asp, 0, 0, 0,
      0, t, 0, 0,
      0, 0, (f + n) / (n - f), -1,
      0, 0, (2 * f * n) / (n - f), 0,
    ];
  },
  ortho(l: number, r: number, b: number, t: number, n: number, f: number): Mat4 {
    return [
      2 / (r - l), 0, 0, 0,
      0, 2 / (t - b), 0, 0,
      0, 0, -2 / (f - n), 0,
      -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1,
    ];
  },
  look(e: number[], c: number[], u: number[]): Mat4 {
    let fx = c[0] - e[0];
    let fy = c[1] - e[1];
    let fz = c[2] - e[2];
    let l = Math.hypot(fx, fy, fz) || 1;
    fx /= l; fy /= l; fz /= l;
    let sx = fy * u[2] - fz * u[1];
    let sy = fz * u[0] - fx * u[2];
    let sz = fx * u[1] - fy * u[0];
    l = Math.hypot(sx, sy, sz) || 1;
    sx /= l; sy /= l; sz /= l;
    const ux = sy * fz - sz * fy;
    const uy = sz * fx - sx * fz;
    const uz = sx * fy - sy * fx;
    return [
      sx, ux, -fx, 0,
      sy, uy, -fy, 0,
      sz, uz, -fz, 0,
      -(sx * e[0] + sy * e[1] + sz * e[2]),
      -(ux * e[0] + uy * e[1] + uz * e[2]),
      fx * e[0] + fy * e[1] + fz * e[2],
      1,
    ];
  },
  T(x: number, y: number, z: number): Mat4 {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  },
  RY(a: number): Mat4 {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
  },
  RX(a: number): Mat4 {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
  },
  RZ(a: number): Mat4 {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  },
  S(sx: number, sy: number, sz: number): Mat4 {
    return [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1];
  },
};

export function rayBox(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  maxT: number,
): number {
  let t0 = 0;
  let t1 = maxT;
  for (let a = 0; a < 3; a++) {
    const o = a === 0 ? ox : a === 1 ? oy : oz;
    const d = a === 0 ? dx : a === 1 ? dy : dz;
    const mn = a === 0 ? x0 : a === 1 ? y0 : z0;
    const mx = a === 0 ? x1 : a === 1 ? y1 : z1;
    if (Math.abs(d) < 1e-9) {
      if (o < mn || o > mx) return -1;
    } else {
      let ta = (mn - o) / d;
      let tb = (mx - o) / d;
      if (ta > tb) {
        const q = ta;
        ta = tb;
        tb = q;
      }
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 > t1) return -1;
    }
  }
  return t0;
}

export interface PoiDef {
  n: string;
  x: number;
  z: number;
  r: number;
  h: number;
}

export const BR_POIS: PoiDef[] = [
  { n: 'DOWNTOWN', x: 0, z: 0, r: 65, h: 4 },
  { n: 'AIRFIELD', x: 280, z: -280, r: 85, h: 3 },
  { n: 'PORT', x: -300, z: 290, r: 75, h: 1.5 },
  { n: 'FACTORY', x: -280, z: -270, r: 70, h: 6 },
  { n: 'RUINS', x: 270, z: 280, r: 65, h: 8 },
  { n: 'N. OUTPOST', x: 0, z: -340, r: 45, h: 9 },
  { n: 'S. OUTPOST', x: 0, z: 340, r: 45, h: 4 },
  { n: 'W. VILLAGE', x: -350, z: 0, r: 50, h: 7 },
  { n: 'E. CAMP', x: 350, z: 0, r: 50, h: 8 },
];

export function rawTerrain(x: number, z: number, seed: number): number {
  const s1 = Math.sin(x * 0.009 + seed * 0.1) * Math.cos(z * 0.008 - seed * 0.07) * 9;
  const s2 = Math.sin((x + z) * 0.017 + 1.3) * 5.5 + Math.cos((x - z) * 0.023 - 0.5) * 4;
  const s3 = Math.sin(x * 0.041) * Math.sin(z * 0.039) * 1.8;
  let h = 9 + s1 + s2 + s3;
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 440) h += smoothstep(440, 500, edge) * 12;
  for (const p of BR_POIS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + 45) {
      const w = 1 - smoothstep(p.r - 5, p.r + 45, d);
      h = lerp(h, p.h, w);
    }
  }
  return Math.max(0.5, h);
}

const RING_PTS: [number, number][] = [
  [-280, -270],
  [280, -280],
  [270, 280],
  [-300, 290],
  [-280, -270],
];

export function isRoad(x: number, z: number): boolean {
  if (Math.abs(x) < 5.5 && Math.abs(z) < 390) return true;
  if (Math.abs(z) < 5.5 && Math.abs(x) < 390) return true;
  for (let i = 0; i < 4; i++) {
    const ax = RING_PTS[i][0];
    const az = RING_PTS[i][1];
    const bx = RING_PTS[i + 1][0];
    const bz = RING_PTS[i + 1][1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
    const px = ax + dx * t;
    const pz = az + dz * t;
    if (Math.hypot(x - px, z - pz) < 5.2) return true;
  }
  return false;
}

export interface ZonePhase {
  wait: number;
  shrink: number;
  r: number;
  dmg: number;
}

export const ZONE_PHASES: ZonePhase[] = [
  { wait: 32, shrink: 30, r: 390, dmg: 2 },
  { wait: 26, shrink: 26, r: 230, dmg: 4 },
  { wait: 22, shrink: 22, r: 120, dmg: 7 },
  { wait: 18, shrink: 18, r: 58, dmg: 10 },
  { wait: 14, shrink: 15, r: 24, dmg: 14 },
  { wait: 10, shrink: 14, r: 0, dmg: 20 },
];

export interface DamageResult {
  hpDamage: number;
  armorAbsorb: number;
  nextHp: number;
  nextArmor: number;
  killed: boolean;
}

export function calculateDamage(opts: {
  baseDamage: number;
  headMult: number;
  pen: number;
  rangeFalloff: number;
  dist: number;
  zone: 'head' | 'body' | 'legs' | string;
  armor: number;
  hp: number;
  melee?: boolean;
  dmgMul?: number;
}): DamageResult {
  let d = opts.baseDamage * (opts.dmgMul ?? 1) * Math.pow(opts.rangeFalloff, opts.dist / 16);
  if (opts.zone === 'head') d *= opts.headMult;
  else if (opts.zone === 'legs') d *= 0.75;

  let hpDamage = d;
  let armorAbsorb = 0;
  let nextArmor = opts.armor;
  if (opts.armor > 0 && !opts.melee) {
    hpDamage = d * opts.pen;
    armorAbsorb = (d - hpDamage) * 0.5;
    nextArmor = Math.max(0, opts.armor - armorAbsorb);
  }
  const nextHp = Math.max(0, opts.hp - hpDamage);
  return {
    hpDamage,
    armorAbsorb,
    nextHp,
    nextArmor,
    killed: nextHp <= 0,
  };
}

export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 120)) + 1;
}

export function xpProgress(xp: number): { level: number; pct: number } {
  const level = levelFromXp(xp);
  const a = (level - 1) * (level - 1) * 120;
  const b = level * level * 120;
  const pct = b > a ? Math.round(((Math.max(0, xp) - a) / (b - a)) * 100) : 0;
  return { level, pct: clamp(pct, 0, 100) };
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCode(raw: string): boolean {
  const code = normalizeRoomCode(raw);
  return code.length >= 4 && code.length <= 6;
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}
