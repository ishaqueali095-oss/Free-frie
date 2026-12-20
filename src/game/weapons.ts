export interface WeaponSound {
  d: number;
  lp: number;
  hp: number;
  th: number;
  sn?: number;
}

export interface WeaponDef {
  name: string;
  slot: number;
  auto?: number;
  melee?: number;
  pellets?: number;
  rpm: number;
  mag: number;
  res: number;
  reload: number;
  dmg: number;
  head: number;
  pen: number;
  range: number;
  spd: number;
  base: number;
  scopeBase?: number;
  move: number;
  air: number;
  crouch: number;
  adsMul: number;
  grow: number;
  gmax: number;
  rp: number;
  rpN: number;
  rpLate: number;
  ry: number;
  rf: number;
  adsFov: number;
  scope?: number[];
  snd?: WeaponSound;
  desc?: string;
}

export const WEAPONS: Record<string, WeaponDef> = {
  ak: {
    name: 'AK-47', slot: 1, auto: 1, rpm: 600, mag: 30, res: 90, reload: 2.4,
    dmg: 36, head: 4, pen: 0.775, range: 0.98, spd: 0.87, base: 0.3, move: 3.4,
    air: 6, crouch: 0.55, adsMul: 0.55, grow: 0.05, gmax: 1.4, rp: 1.05, rpN: 9,
    rpLate: 0.42, ry: 0.95, rf: 0.55, adsFov: 0.78,
    snd: { d: 0.26, lp: 2800, hp: 70, th: 105, sn: 1 },
    desc: 'High damage, strong recoil',
  },
  m4: {
    name: 'M4A4', slot: 1, auto: 1, rpm: 666, mag: 30, res: 90, reload: 2.3,
    dmg: 33, head: 4, pen: 0.7, range: 0.97, spd: 0.9, base: 0.25, move: 3,
    air: 5.5, crouch: 0.55, adsMul: 0.5, grow: 0.04, gmax: 1.1, rp: 0.8, rpN: 10,
    rpLate: 0.4, ry: 0.6, rf: 0.5, adsFov: 0.78,
    snd: { d: 0.22, lp: 3300, hp: 80, th: 130, sn: 1 },
    desc: 'Accurate, easy to control',
  },
  smg: {
    name: 'MP9', slot: 1, auto: 1, rpm: 857, mag: 30, res: 120, reload: 2.1,
    dmg: 26, head: 4, pen: 0.6, range: 0.88, spd: 0.98, base: 0.35, move: 1.8,
    air: 4, crouch: 0.6, adsMul: 0.6, grow: 0.035, gmax: 1, rp: 0.55, rpN: 12,
    rpLate: 0.35, ry: 0.5, rf: 0.7, adsFov: 0.82,
    snd: { d: 0.15, lp: 3700, hp: 120, th: 160 },
    desc: 'Fast, mobile, close range',
  },
  scar: {
    name: 'SCAR-H', slot: 1, auto: 1, rpm: 500, mag: 20, res: 80, reload: 2.5,
    dmg: 42, head: 4, pen: 0.8, range: 0.99, spd: 0.86, base: 0.28, move: 3.2,
    air: 6, crouch: 0.55, adsMul: 0.5, grow: 0.06, gmax: 1.2, rp: 1.3, rpN: 8,
    rpLate: 0.5, ry: 0.7, rf: 0.6, adsFov: 0.75,
    snd: { d: 0.28, lp: 2600, hp: 70, th: 100, sn: 1 },
    desc: 'Hard hitting battle rifle',
  },
  lmg: {
    name: 'M249', slot: 1, auto: 1, rpm: 720, mag: 100, res: 200, reload: 5.2,
    dmg: 30, head: 4, pen: 0.72, range: 0.98, spd: 0.78, base: 0.45, move: 4.5,
    air: 7, crouch: 0.6, adsMul: 0.6, grow: 0.05, gmax: 2, rp: 0.9, rpN: 14,
    rpLate: 0.5, ry: 1.1, rf: 0.4, adsFov: 0.8,
    snd: { d: 0.3, lp: 2500, hp: 60, th: 95, sn: 1 },
    desc: '100 rounds, suppressing fire',
  },
  sg: {
    name: 'M1014', slot: 1, auto: 0, pellets: 8, rpm: 75, mag: 7, res: 28, reload: 3,
    dmg: 15, head: 2, pen: 0.55, range: 0.86, spd: 0.9, base: 3.4, move: 2.4,
    air: 5, crouch: 0.7, adsMul: 0.75, grow: 0.5, gmax: 1.5, rp: 5, rpN: 99,
    rpLate: 1, ry: 0.3, rf: 1, adsFov: 0.85,
    snd: { d: 0.4, lp: 1800, hp: 60, th: 90, sn: 1 },
    desc: 'Devastating close range',
  },
  dmr: {
    name: 'SVD', slot: 1, auto: 0, rpm: 160, mag: 10, res: 40, reload: 3,
    dmg: 82, head: 4, pen: 0.85, range: 0.995, spd: 0.85, base: 4, scopeBase: 0.04,
    move: 5, air: 8, crouch: 0.8, adsMul: 1, grow: 0, gmax: 0, rp: 2, rpN: 99,
    rpLate: 1, ry: 0.2, rf: 1, adsFov: 0.6, scope: [22],
    snd: { d: 0.4, lp: 2200, hp: 55, th: 80, sn: 1 },
    desc: 'Semi-auto marksman, scoped',
  },
  awp: {
    name: 'AWP', slot: 1, auto: 0, rpm: 41, mag: 5, res: 30, reload: 3.4,
    dmg: 115, head: 4, pen: 0.95, range: 0.995, spd: 0.82, base: 7, scopeBase: 0.02,
    move: 6, air: 9, crouch: 0.85, adsMul: 1, grow: 0, gmax: 0, rp: 3.2, rpN: 99,
    rpLate: 1, ry: 0, rf: 1, adsFov: 0.55, scope: [30, 9],
    snd: { d: 0.55, lp: 2100, hp: 50, th: 75, sn: 1 },
    desc: 'One-shot sniper',
  },
  awm: {
    name: 'AWM', slot: 1, auto: 0, rpm: 36, mag: 5, res: 25, reload: 3.7,
    dmg: 135, head: 4, pen: 0.97, range: 1, spd: 0.8, base: 8, scopeBase: 0.015,
    move: 7, air: 10, crouch: 0.9, adsMul: 1, grow: 0, gmax: 0, rp: 3.6, rpN: 99,
    rpLate: 1, ry: 0, rf: 1, adsFov: 0.5, scope: [25, 12.5],
    snd: { d: 0.6, lp: 1900, hp: 45, th: 65, sn: 1 },
    desc: 'Bolt sniper, 4x / 8x scope',
  },
  usp: {
    name: 'USP-S', slot: 2, auto: 0, rpm: 400, mag: 12, res: 36, reload: 2,
    dmg: 35, head: 4, pen: 0.5, range: 0.91, spd: 1, base: 0.22, move: 2.5,
    air: 5, crouch: 0.5, adsMul: 0.65, grow: 0.22, gmax: 1.2, rp: 1.4, rpN: 99,
    rpLate: 1, ry: 0.35, rf: 1.3, adsFov: 0.85,
    snd: { d: 0.14, lp: 2500, hp: 150, th: 190 },
    desc: 'Reliable sidearm',
  },
  deag: {
    name: 'DEAGLE', slot: 2, auto: 0, rpm: 210, mag: 7, res: 28, reload: 2.2,
    dmg: 62, head: 4, pen: 0.8, range: 0.95, spd: 0.98, base: 0.3, move: 3,
    air: 5, crouch: 0.5, adsMul: 0.65, grow: 0.5, gmax: 1.8, rp: 3.8, rpN: 99,
    rpLate: 1, ry: 0.5, rf: 1.3, adsFov: 0.85,
    snd: { d: 0.3, lp: 2000, hp: 90, th: 110, sn: 1 },
    desc: 'Heavy hand cannon',
  },
  knife: {
    name: 'KNIFE', slot: 3, melee: 1, rpm: 100, mag: 0, res: 0, reload: 0,
    dmg: 45, head: 1, pen: 1, range: 1, spd: 1.05, base: 0, move: 0, air: 0,
    crouch: 1, adsMul: 1, grow: 0, gmax: 0, rp: 0, rpN: 1, rpLate: 1, ry: 0,
    rf: 1, adsFov: 1,
    snd: { d: 0.1, lp: 1500, hp: 400, th: 300 },
  },
  bomb: {
    name: 'C4', slot: 9, melee: 1, rpm: 0, mag: 0, res: 0, reload: 0,
    dmg: 1, head: 1, pen: 1, range: 1, spd: 1, base: 0, move: 0, air: 0,
    crouch: 1, adsMul: 1, grow: 0, gmax: 0, rp: 0, rpN: 1, rpLate: 1, ry: 0, rf: 1, adsFov: 1,
  },
  veh: {
    name: 'VEHICLE', slot: 9, melee: 1, rpm: 0, mag: 0, res: 0, reload: 0,
    dmg: 1, head: 1, pen: 1, range: 1, spd: 1, base: 0, move: 0, air: 0,
    crouch: 1, adsMul: 1, grow: 0, gmax: 0, rp: 0, rpN: 1, rpLate: 1, ry: 0, rf: 1, adsFov: 1,
  },
  zone: {
    name: 'BLUE ZONE', slot: 9, melee: 1, rpm: 0, mag: 0, res: 0, reload: 0,
    dmg: 1, head: 1, pen: 1, range: 1, spd: 1, base: 0, move: 0, air: 0,
    crouch: 1, adsMul: 1, grow: 0, gmax: 0, rp: 0, rpN: 1, rpLate: 1, ry: 0, rf: 1, adsFov: 1,
  },
};

export const PRIMARIES = ['ak', 'm4', 'scar', 'smg', 'lmg', 'sg', 'dmr', 'awp', 'awm'];
export const SIDEARMS = ['usp', 'deag'];

export const TEAM_CT = 0;
export const TEAM_T = 1;

export function calcWeaponSpread(opts: {
  weapon: WeaponDef;
  speed: number;
  runSpeed: number;
  scoped: boolean;
  ads: number;
  crouch: number;
  onGround: boolean;
  fireGrow: number;
}): number {
  const w = opts.weapon;
  if (w.melee) return 0;
  const sf = Math.min(1, opts.speed / opts.runSpeed);
  let s = w.scope
    ? opts.scoped
      ? w.scopeBase ?? 0.02
      : w.base
    : w.base * (1 - (1 - w.adsMul) * opts.ads);
  s *= 1 - (1 - w.crouch) * opts.crouch;
  s += w.move * sf * (opts.scoped && w.scope ? 2 : 1) * (1 - 0.45 * opts.ads);
  if (!opts.onGround) s += w.air;
  s += Math.min(opts.fireGrow, w.gmax);
  return s;
}
