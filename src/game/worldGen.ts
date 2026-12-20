import {
  BR_POIS,
  clamp,
  isRoad,
  lin,
  mkRng,
  rawTerrain,
  rnd,
} from './math';
import {
  Batch,
  boxW,
  coneW,
  cylW,
  gableRoofW,
  organicSphereW,
  TEX_ASPHALT,
  TEX_BARK,
  TEX_BRICK,
  TEX_CONCRETE,
  TEX_CORRUGATED,
  TEX_GLASS,
  TEX_GUNMETAL,
  TEX_HAZARD,
  TEX_LEAVES,
  TEX_MEADOW,
  TEX_METAL_PANEL,
  TEX_PLASTER,
  TEX_ROOF,
  TEX_SAND,
  TEX_SMOOTH,
  TEX_STONE,
  TEX_WOOD_CRATE,
} from './models';

export interface Solid {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
}

export interface SiteDef {
  n: string;
  x: number;
  z: number;
}

export interface LootSpot {
  x: number;
  y: number;
  z: number;
}

export interface VehSpot {
  x: number;
  z: number;
  kind: 'jeep' | 'buggy';
  yaw: number;
}

export const SG_N = 50;
export const SG_C = 20;
export const SG_MIN = -500;
export const HM_N = 161;
export const HM_STEP = 6.25;
export const SITE_R = 4.5;

export class World {
  mode = 1;
  HB = 500;
  solids: Solid[] = [];
  solidGrid: number[][] = Array.from({ length: SG_N * SG_N }, () => []);
  solidStamp = new Int32Array(4096);
  stampSeq = 1;
  HM = new Float32Array(HM_N * HM_N);
  brLootSpots: [number, number, number][] = [];
  brVehSpots: VehSpot[] = [];
  sites: SiteDef[] = [];
  navN = 96;
  navHalf = 48;
  navCell = 1;
  navB = new Uint8Array(200 * 200);
  private _g = new Float32Array(40000);
  private _f = new Float32Array(40000);
  private _p = new Int32Array(40000);
  private _c = new Uint8Array(40000);
  rh = { t: 0, nx: 0, ny: 1, nz: 0, s: null as Solid | null };
  private worldB: Batch;

  constructor(worldB: Batch) {
    this.worldB = worldB;
  }

  private clearSolids(): void {
    this.solids.length = 0;
    for (let i = 0; i < this.solidGrid.length; i++) this.solidGrid[i].length = 0;
  }

  private regSolid(idx: number): void {
    const s = this.solids[idx];
    const x0 = clamp(Math.floor((s.x0 - SG_MIN) / SG_C), 0, SG_N - 1);
    const x1 = clamp(Math.floor((s.x1 - SG_MIN) / SG_C), 0, SG_N - 1);
    const z0 = clamp(Math.floor((s.z0 - SG_MIN) / SG_C), 0, SG_N - 1);
    const z1 = clamp(Math.floor((s.z1 - SG_MIN) / SG_C), 0, SG_N - 1);
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        this.solidGrid[iz * SG_N + ix].push(idx);
      }
    }
  }

  add(
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    layer: number, s: number,
    col?: [number, number, number],
  ): Solid {
    const o: Solid = { x0, y0, z0, x1, y1, z1 };
    const idx = this.solids.length;
    this.solids.push(o);
    if (idx >= this.solidStamp.length) this.solidStamp = new Int32Array(idx * 2);
    this.regSolid(idx);
    boxW(this.worldB, x0, y0, z0, x1, y1, z1, layer, col ? lin(col) : [1, 1, 1], s);
    return o;
  }

  addCyl(
    cx: number, cz: number, r: number,
    y0: number, y1: number,
    layer: number, s: number,
    col: [number, number, number] = [1, 1, 1],
    seg = 12,
  ): Solid {
    const o: Solid = { x0: cx - r * 0.9, y0, z0: cz - r * 0.9, x1: cx + r * 0.9, y1, z1: cz + r * 0.9 };
    const idx = this.solids.length;
    this.solids.push(o);
    if (idx >= this.solidStamp.length) this.solidStamp = new Int32Array(idx * 2);
    this.regSolid(idx);
    cylW(this.worldB, cx, cz, r, y0, y1, layer, s, col, seg);
    return o;
  }

  private column(x: number, z: number, h: number, y0 = 0): void {
    this.addCyl(x, z, 0.62, y0, y0 + 0.3, TEX_STONE, 0.5, lin([0.85, 0.83, 0.78]), 12);
    this.addCyl(x, z, 0.44, y0 + 0.3, y0 + h - 0.35, TEX_STONE, 0.65, lin([0.92, 0.9, 0.86]), 12);
    this.addCyl(x, z, 0.6, y0 + h - 0.35, y0 + h, TEX_STONE, 0.5, lin([0.85, 0.83, 0.78]), 12);
  }

  private barrel(x: number, z: number, y0 = 0): void {
    this.addCyl(x, z, 0.34, y0, y0 + 0.95, TEX_GUNMETAL, 0.85, lin([0.78, 0.24, 0.18]), 16);
    cylW(this.worldB, x, z, 0.355, y0 + 0.14, y0 + 0.22, TEX_HAZARD, 1, [1, 1, 1], 16);
    cylW(this.worldB, x, z, 0.355, y0 + 0.74, y0 + 0.82, TEX_HAZARD, 1, [1, 1, 1], 16);
    cylW(this.worldB, x, z, 0.355, y0 + 0.45, y0 + 0.50, TEX_GUNMETAL, 0.8, lin([0.82, 0.28, 0.20]), 16);
  }

  private addUtilityPole(x: number, z: number): void {
    const y = this.groundY(x, z);
    this.addCyl(x, z, 0.18, y - 0.4, y + 7.6, TEX_BARK, 0.9, lin([0.48, 0.39, 0.3]), 8);
    boxW(this.worldB, x - 1.5, y + 6.9, z - 0.12, x + 1.5, y + 7.12, z + 0.12, TEX_WOOD_CRATE, lin([0.45, 0.38, 0.3]), 0.8);
    for (const dx of [-1.2, 0, 1.2]) {
      cylW(this.worldB, x + dx, z, 0.08, y + 7.12, y + 7.36, TEX_GLASS, 1, lin([0.55, 0.65, 0.7]), 6);
    }
  }

  private addStreetLamp(x: number, z: number): void {
    const y = this.groundY(x, z);
    this.addCyl(x, z, 0.12, y - 0.2, y + 5.8, TEX_GUNMETAL, 0.8, lin([0.28, 0.3, 0.32]), 8);
    boxW(this.worldB, x - 0.08, y + 5.6, z - 0.08, x + 0.85, y + 5.8, z + 0.08, TEX_GUNMETAL, lin([0.28, 0.3, 0.32]), 0.8);
    boxW(this.worldB, x + 0.62, y + 5.5, z - 0.16, x + 1.0, y + 5.62, z + 0.16, TEX_SMOOTH, [1.8, 1.65, 1.25], 1);
  }

  private addHayBale(x: number, z: number): void {
    const y = this.groundY(x, z);
    this.addCyl(x, z, 0.95, y - 0.05, y + 1.4, TEX_SAND, 1.1, lin([0.84, 0.72, 0.36]), 12);
  }

  private addFenceLine(x0: number, z0: number, x1: number, z1: number): void {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.round(dist / 3.2));
    const wood = lin([0.52, 0.4, 0.28]);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      const py = this.groundY(px, pz);
      this.add(px - 0.1, py - 0.2, pz - 0.1, px + 0.1, py + 1.25, pz + 0.1, TEX_BARK, 0.9, [0.54, 0.42, 0.3]);
    }
    for (const ry of [0.52, 0.98]) {
      const py0 = this.groundY(x0, z0) + ry;
      const py1 = this.groundY(x1, z1) + ry;
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len * 0.06, nz = dx / len * 0.06;
      boxW(this.worldB, Math.min(x0, x1) - Math.abs(nx), Math.min(py0, py1) - 0.06, Math.min(z0, z1) - Math.abs(nz),
        Math.max(x0, x1) + Math.abs(nx), Math.max(py0, py1) + 0.06, Math.max(z0, z1) + Math.abs(nz), TEX_WOOD_CRATE, wood, 0.6);
    }
  }

  /** Lightweight 3-blade double-sided grass tuft (zero collision) for rich close-up meadow silhouettes. */
  private addGrassTuft(x: number, z: number, sc: number, seedVal: number): void {
    const y = this.groundY(x, z) - 0.04;
    const h = (0.48 + (seedVal % 5) * 0.09) * sc;
    const w = 0.28 * sc;
    const colBase = lin([0.24 + (seedVal % 3) * 0.03, 0.36 + (seedVal % 2) * 0.04, 0.16]);
    const colTip = lin([0.42 + (seedVal % 4) * 0.03, 0.54 + (seedVal % 2) * 0.03, 0.22]);
    for (let k = 0; k < 3; k++) {
      const a = seedVal * 0.73 + k * (Math.PI / 3);
      const dx = Math.cos(a) * w;
      const dz = Math.sin(a) * w;
      const nx = -Math.sin(a);
      const nz = Math.cos(a);
      const tiltX = Math.cos(a + 1.57) * 0.12 * sc;
      const tiltZ = Math.sin(a + 1.57) * 0.12 * sc;
      // Front face
      this.worldB.lv(x - dx, y, z - dz, nx, 0.35, nz, 0.1, 0.9, colBase[0], colBase[1], colBase[2], TEX_LEAVES);
      this.worldB.lv(x + dx, y, z + dz, nx, 0.35, nz, 0.9, 0.9, colBase[0], colBase[1], colBase[2], TEX_LEAVES);
      this.worldB.lv(x + tiltX, y + h, z + tiltZ, nx, 0.65, nz, 0.5, 0.1, colTip[0], colTip[1], colTip[2], TEX_LEAVES);
      // Back face so blades never disappear from behind
      this.worldB.lv(x + dx, y, z + dz, -nx, 0.35, -nz, 0.9, 0.9, colBase[0], colBase[1], colBase[2], TEX_LEAVES);
      this.worldB.lv(x - dx, y, z - dz, -nx, 0.35, -nz, 0.1, 0.9, colBase[0], colBase[1], colBase[2], TEX_LEAVES);
      this.worldB.lv(x + tiltX, y + h, z + tiltZ, -nx, 0.65, -nz, 0.5, 0.1, colTip[0], colTip[1], colTip[2], TEX_LEAVES);
    }
  }

  /** Sagging catenary overhead utility cable between two rooftop anchors (smooth oriented prism). */
  private addWire(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    sag = 0.65, segs = 12,
  ): void {
    const wc = lin([0.08, 0.09, 0.1]);
    const r = 0.022;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const px = (-dz / len) * r;
    const pz = (dx / len) * r;
    const tri = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      x2: number, y2: number, z2: number,
      nx: number, ny: number, nz: number,
    ) => {
      this.worldB.lv(x0, y0, z0, nx, ny, nz, 0.5, 0.5, wc[0], wc[1], wc[2], TEX_GUNMETAL);
      this.worldB.lv(x1, y1, z1, nx, ny, nz, 0.5, 0.5, wc[0], wc[1], wc[2], TEX_GUNMETAL);
      this.worldB.lv(x2, y2, z2, nx, ny, nz, 0.5, 0.5, wc[0], wc[1], wc[2], TEX_GUNMETAL);
    };
    const quad = (
      a0: number, a1: number, a2: number,
      b0: number, b1: number, b2: number,
      c0: number, c1: number, c2: number,
      d0: number, d1: number, d2: number,
      nx: number, ny: number, nz: number,
    ) => {
      tri(a0, a1, a2, b0, b1, b2, c0, c1, c2, nx, ny, nz);
      tri(a0, a1, a2, c0, c1, c2, d0, d1, d2, nx, ny, nz);
    };
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const x0 = ax + dx * t0;
      const z0 = az + dz * t0;
      const y0 = ay + (by - ay) * t0 - Math.sin(t0 * Math.PI) * sag;
      const x1 = ax + dx * t1;
      const z1 = az + dz * t1;
      const y1 = ay + (by - ay) * t1 - Math.sin(t1 * Math.PI) * sag;
      // Top-left, top-right, bottom cross-section (double-sided ribbon thickness)
      quad(
        x0 - px, y0 + r, z0 - pz, x1 - px, y1 + r, z1 - pz,
        x1 + px, y1 + r, z1 + pz, x0 + px, y0 + r, z0 + pz,
        0, 1, 0,
      );
      quad(
        x0 + px, y0 - r, z0 + pz, x1 + px, y1 - r, z1 + pz,
        x1 - px, y1 - r, z1 - pz, x0 - px, y0 - r, z0 - pz,
        0, -1, 0,
      );
      quad(
        x0 + px, y0 + r, z0 + pz, x1 + px, y1 + r, z1 + pz,
        x1 + px, y1 - r, z1 + pz, x0 + px, y0 - r, z0 + pz,
        -dz / len, 0, dx / len,
      );
      quad(
        x0 - px, y0 - r, z0 - pz, x1 - px, y1 - r, z1 - pz,
        x1 - px, y1 + r, z1 - pz, x0 - px, y0 + r, z0 - pz,
        dz / len, 0, -dx / len,
      );
    }
  }

  /** Concrete tactical courtyard planter with stylized olive shrub. */
  private addPlanter(x: number, z: number, sc = 1, seedVal = 1): void {
    const h = 0.62 * sc;
    const hw = 0.72 * sc;
    this.add(x - hw, 0, z - hw, x + hw, h, z + hw, TEX_CONCRETE, 0.75, [0.76, 0.72, 0.66]);
    boxW(this.worldB, x - hw - 0.08, h, z - hw - 0.08, x + hw + 0.08, h + 0.1, z + hw + 0.08, TEX_STONE, lin([0.84, 0.8, 0.74]), 0.8);
    boxW(this.worldB, x - hw + 0.1, h - 0.02, z - hw + 0.1, x + hw - 0.1, h + 0.08, z + hw - 0.1, TEX_BARK, lin([0.32, 0.24, 0.16]), 0.9);
    cylW(this.worldB, x, z, 0.1 * sc, h, h + 0.72 * sc, TEX_BARK, 0.9, lin([0.46, 0.36, 0.26]), 8);
    organicSphereW(this.worldB, x, h + 1.05 * sc, z, 0.64 * sc, 0.48 * sc, 0.62 * sc, TEX_LEAVES, 0.8, lin([0.28, 0.42, 0.22]), 10, 7, seedVal * 1.1, 0.22, 0.5);
    organicSphereW(this.worldB, x + 0.28 * sc, h + 0.95 * sc, z - 0.2 * sc, 0.42 * sc, 0.34 * sc, 0.4 * sc, TEX_LEAVES, 0.8, lin([0.34, 0.48, 0.25]), 8, 6, seedVal * 2.3, 0.22, 0.52);
  }

  groundY(x: number, z: number): number {
    if (this.mode !== 1) return 0;
    const fx = clamp((x + 500) / HM_STEP, 0, HM_N - 1.001);
    const fz = clamp((z + 500) / HM_STEP, 0, HM_N - 1.001);
    const ix = fx | 0;
    const iz = fz | 0;
    const tx = fx - ix;
    const tz = fz - iz;
    const h00 = this.HM[iz * HM_N + ix];
    const h10 = this.HM[iz * HM_N + ix + 1];
    const h01 = this.HM[(iz + 1) * HM_N + ix];
    const h11 = this.HM[(iz + 1) * HM_N + ix + 1];
    return tx <= tz
      ? h00 + (h11 - h01) * tx + (h01 - h00) * tz
      : h00 + (h10 - h00) * tx + (h11 - h10) * tz;
  }

  groundNorm(x: number, z: number): [number, number, number] {
    const e = 0.6;
    const hx = this.groundY(x + e, z) - this.groundY(x - e, z);
    const hz = this.groundY(x, z + e) - this.groundY(x, z - e);
    const l = Math.hypot(hx, 2 * e, hz) || 1;
    return [-hx / l, (2 * e) / l, -hz / l];
  }

  /**
   * Detailed PUBG Erangel/Miramar-inspired building with foundation plinth,
   * corner stone pilasters, framed windows with sills/shutters/lintels,
   * framed doorways, pitched gabled shingle roof, and interior props.
   */
  private addHouse(
    cx: number, cz: number,
    w: number, d: number, h: number,
    tex: number, col: [number, number, number],
    rot90: boolean,
    style: 'cottage' | 'hangar' | 'villa' = 'cottage',
    seedVal = 1,
  ): void {
    const y = this.groundY(cx, cz);
    const hw = rot90 ? d / 2 : w / 2;
    const hd = rot90 ? w / 2 : d / 2;
    const t = 0.42;
    const trim: [number, number, number] = [0.38, 0.34, 0.3];
    const trimLin = lin(trim);
    const sillLin = lin([0.74, 0.72, 0.67]);
    const shutterCol = lin([0.22, 0.34, 0.3]);
    const roofCol = style === 'hangar'
      ? lin([0.46, 0.5, 0.54])
      : (seedVal % 3 === 0 ? lin([0.52, 0.25, 0.19]) : seedVal % 3 === 1 ? lin([0.34, 0.35, 0.37]) : lin([0.46, 0.34, 0.22]));

    // Concrete foundation plinth + entrance steps
    this.add(cx - hw - 0.25, y - 0.6, cz - hd - 0.25, cx + hw + 0.25, y + 0.08, cz + hd + 0.25, TEX_CONCRETE, 0.42, [0.68, 0.66, 0.62]);
    boxW(this.worldB, cx - 1.5, y - 0.18, cz + hd + 0.25, cx + 1.5, y + 0.06, cz + hd + 0.9, TEX_CONCRETE, sillLin, 0.6);
    boxW(this.worldB, cx - 1.5, y - 0.18, cz - hd - 0.9, cx + 1.5, y + 0.06, cz - hd - 0.25, TEX_CONCRETE, sillLin, 0.6);

    // Front & back walls with framed doorway
    this.add(cx - hw, y, cz + hd - t, cx - 1.35, y + h, cz + hd, tex, 0.38, col);
    this.add(cx + 1.35, y, cz + hd - t, cx + hw, y + h, cz + hd, tex, 0.38, col);
    this.add(cx - 1.35, y + 2.55, cz + hd - t, cx + 1.35, y + h, cz + hd, tex, 0.38, col);
    this.add(cx - hw, y, cz - hd, cx - 1.35, y + h, cz - hd + t, tex, 0.38, col);
    this.add(cx + 1.35, y, cz - hd, cx + hw, y + h, cz - hd + t, tex, 0.38, col);
    this.add(cx - 1.35, y + 2.55, cz - hd, cx + 1.35, y + h, cz - hd + t, tex, 0.38, col);

    // Door frame lintels + propped open wooden door
    for (const sz of [cz + hd, cz - hd]) {
      boxW(this.worldB, cx - 1.48, y + 2.5, sz - 0.52, cx + 1.48, y + 2.66, sz + 0.52, TEX_WOOD_CRATE, trimLin, 0.6);
      boxW(this.worldB, cx - 1.46, y, sz - 0.48, cx - 1.3, y + 2.55, sz + 0.48, TEX_WOOD_CRATE, trimLin, 0.6);
      boxW(this.worldB, cx + 1.3, y, sz - 0.48, cx + 1.46, y + 2.55, sz + 0.48, TEX_WOOD_CRATE, trimLin, 0.6);
    }
    // Propped open wooden door panel on front entry
    boxW(this.worldB, cx + 1.24, y + 0.08, cz + hd - 1.3, cx + 1.36, y + 2.46, cz + hd - 0.2, TEX_WOOD_CRATE, lin([0.5, 0.34, 0.2]), 0.7);

    // Side walls with framed open walkable windows, sills, headers & shutters
    for (const sx of [-1, 1]) {
      const x0 = sx < 0 ? cx - hw : cx + hw - t;
      const x1 = sx < 0 ? cx - hw + t : cx + hw;
      this.add(x0, y, cz - hd + t, x1, y + h, cz - 1.25, tex, 0.38, col);
      this.add(x0, y, cz + 1.25, x1, y + h, cz + hd - t, tex, 0.38, col);
      this.add(x0, y, cz - 1.25, x1, y + 1.08, cz + 1.25, tex, 0.38, col);
      this.add(x0, y + 2.45, cz - 1.25, x1, y + h, cz + 1.25, tex, 0.38, col);
      // Window sill & header trim + wooden shutters
      const wx = sx < 0 ? x0 - 0.14 : x1 + 0.14;
      boxW(this.worldB, Math.min(x0, wx), y + 1.0, cz - 1.4, Math.max(x1, wx), y + 1.14, cz + 1.4, TEX_STONE, sillLin, 0.8);
      boxW(this.worldB, Math.min(x0, wx), y + 2.4, cz - 1.4, Math.max(x1, wx), y + 2.56, cz + 1.4, TEX_WOOD_CRATE, trimLin, 0.7);
      if (style !== 'hangar') {
        boxW(this.worldB, wx - 0.04, y + 1.12, cz - 1.72, wx + 0.04, y + 2.4, cz - 1.25, TEX_WOOD_CRATE, shutterCol, 0.8);
        boxW(this.worldB, wx - 0.04, y + 1.12, cz + 1.25, wx + 0.04, y + 2.4, cz + 1.72, TEX_WOOD_CRATE, shutterCol, 0.8);
      }
      // Window crossbar mullions
      const mx = (x0 + x1) * 0.5;
      boxW(this.worldB, mx - 0.04, y + 1.12, cz - 0.04, mx + 0.04, y + 2.42, cz + 0.04, TEX_WOOD_CRATE, trimLin, 0.8);
      boxW(this.worldB, mx - 0.04, y + 1.74, cz - 1.25, mx + 0.04, y + 1.82, cz + 1.25, TEX_WOOD_CRATE, trimLin, 0.8);
    }

    // Corner stone pilasters + metal gutter downspouts
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cx + sx * (hw + 0.04);
        const pz = cz + sz * (hd + 0.04);
        boxW(this.worldB, px - 0.24, y, pz - 0.24, px + 0.24, y + h + 0.04, pz + 0.24, TEX_STONE, sillLin, 0.55);
      }
    }
    cylW(this.worldB, cx - hw - 0.16, cz + hd + 0.16, 0.075, y, y + h + 0.1, TEX_GUNMETAL, 0.9, lin([0.36, 0.38, 0.4]), 10);
    cylW(this.worldB, cx + hw + 0.16, cz - hd - 0.16, 0.075, y, y + h + 0.1, TEX_GUNMETAL, 0.9, lin([0.36, 0.38, 0.4]), 10);

    // Front wooden porch awning + support posts on cottages & villas
    if (style !== 'hangar') {
      boxW(this.worldB, cx - 2.1, y + 2.66, cz + hd, cx + 2.1, y + 2.82, cz + hd + 1.65, TEX_ROOF, roofCol, 0.7);
      for (const px of [-1.85, 1.85]) {
        boxW(this.worldB, cx + px - 0.08, y + 0.06, cz + hd + 1.45, cx + px + 0.08, y + 2.66, cz + hd + 1.61, TEX_WOOD_CRATE, trimLin, 0.8);
      }
    }

    // Pitched gabled shingle roof (Erangel/Miramar classic look!) or arched hangar cap
    if (style === 'hangar') {
      boxW(this.worldB, cx - hw - 0.4, y + h, cz - hd - 0.4, cx + hw + 0.4, y + h + 0.4, cz + hd + 0.4, TEX_CORRUGATED, roofCol, 0.35);
      gableRoofW(this.worldB, cx, cz, hw, hd, y + h + 0.4, Math.min(hw, hd) * 0.28, hw >= hd, roofCol, tex, lin(col), trimLin);
      // Rooftop industrial exhaust vents
      for (const vx of [-hw * 0.4, hw * 0.4]) {
        cylW(this.worldB, cx + vx, cz, 0.55, y + h + Math.min(hw, hd) * 0.24, y + h + Math.min(hw, hd) * 0.24 + 0.9, TEX_METAL_PANEL, 0.8, sillLin, 12);
      }
    } else {
      const ridgeH = clamp(Math.min(hw, hd) * 0.46, 1.8, 3.2);
      gableRoofW(this.worldB, cx, cz, hw, hd, y + h, ridgeH, hw >= hd, roofCol, tex, lin(col), trimLin);
      // Brick chimney with cap on cottages/villas
      const chx = cx + hw * 0.55, chz = cz - hd * 0.35;
      boxW(this.worldB, chx - 0.42, y + h + 0.2, chz - 0.42, chx + 0.42, y + h + ridgeH + 0.9, chz + 0.42, TEX_BRICK, lin([0.62, 0.34, 0.28]), 0.65);
      boxW(this.worldB, chx - 0.52, y + h + ridgeH + 0.88, chz - 0.52, chx + 0.52, y + h + ridgeH + 1.06, chz + 0.52, TEX_CONCRETE, sillLin, 0.7);
      // Exterior metal AC box on side
      boxW(this.worldB, cx + hw + 0.05, y + 1.9, cz + hd * 0.45, cx + hw + 0.45, y + 2.55, cz + hd * 0.45 + 0.75, TEX_METAL_PANEL, lin([0.68, 0.7, 0.68]), 0.9);
      if (style === 'villa') {
        cylW(this.worldB, cx - hw * 0.45, cz + hd * 0.25, 0.78, y + h + ridgeH * 0.45, y + h + ridgeH * 0.45 + 1.45, TEX_METAL_PANEL, 0.8, lin([0.52, 0.58, 0.64]), 16);
      }
    }

    // Interior wooden table / loot crate
    this.add(cx + hw * 0.45, y + 0.08, cz - hd * 0.4, cx + hw * 0.45 + 1.15, y + 1.08, cz - hd * 0.4 + 1.15, TEX_WOOD_CRATE, 1);

    this.brLootSpots.push(
      [cx - hw * 0.35, y + 0.14, cz - hd * 0.35],
      [cx + hw * 0.3, y + 0.14, cz + hd * 0.35],
      [cx, y + 0.14, cz],
    );
  }

  /**
   * Organic PUBG-style trees:
   * - Type 0: Alpine Pine / Conifer (tapered furrowed bark + 5 irregular sloped bough tiers)
   * - Type 1: Broadleaf Meadow Oak (tapered bark trunk + multi-cluster rounded leaf crown)
   */
  private addTree(x: number, z: number, sc: number, seedVal: number): void {
    const y = this.groundY(x, z);
    const isOak = (seedVal % 3) === 0;
    const barkCol = lin([0.52, 0.4, 0.28]);

    if (isOak) {
      this.addCyl(x, z, 0.28 * sc, y - 0.35, y + 2.9 * sc, TEX_BARK, 0.9, barkCol, 12);
      coneW(this.worldB, x, z, 0.54 * sc, 0.28 * sc, y - 0.2, y + 1.05 * sc, TEX_BARK, 0.9, barkCol, 12, 0.58, 0.85, 0);
      const leafBase = lin([0.28, 0.44, 0.21]);
      const leafSun = lin([0.38, 0.54, 0.25]);
      const leafDeep = lin([0.21, 0.35, 0.16]);
      organicSphereW(this.worldB, x, y + 4.35 * sc, z, 2.25 * sc, 1.55 * sc, 2.15 * sc, TEX_LEAVES, 0.65, leafBase, 14, 9, seedVal * 0.7, 0.22, 0.5);
      organicSphereW(this.worldB, x + 1.25 * sc, y + 3.8 * sc, z + 0.6 * sc, 1.48 * sc, 1.12 * sc, 1.42 * sc, TEX_LEAVES, 0.65, leafSun, 12, 8, seedVal * 1.1, 0.22, 0.54);
      organicSphereW(this.worldB, x - 1.15 * sc, y + 3.65 * sc, z - 0.7 * sc, 1.42 * sc, 1.08 * sc, 1.48 * sc, TEX_LEAVES, 0.65, leafDeep, 12, 8, seedVal * 1.9, 0.2, 0.48);
      organicSphereW(this.worldB, x - 0.35 * sc, y + 5.25 * sc, z + 0.4 * sc, 1.38 * sc, 1.08 * sc, 1.38 * sc, TEX_LEAVES, 0.65, leafSun, 12, 8, seedVal * 2.3, 0.22, 0.6);
      organicSphereW(this.worldB, x + 0.65 * sc, y + 4.65 * sc, z - 0.85 * sc, 1.15 * sc, 0.9 * sc, 1.15 * sc, TEX_LEAVES, 0.65, leafDeep, 10, 7, seedVal * 3.1, 0.2, 0.52);
    } else {
      this.addCyl(x, z, 0.25 * sc, y - 0.4, y + 3.6 * sc, TEX_BARK, 0.9, barkCol, 12);
      const tiers: [number, number, number, number, [number, number, number]][] = [
        [1.9, 2.55 * sc, 0.52 * sc, 4.15 * sc, [0.18, 0.33, 0.16]],
        [2.9, 2.28 * sc, 0.44 * sc, 4.9 * sc, [0.21, 0.37, 0.18]],
        [3.9, 1.92 * sc, 0.36 * sc, 5.75 * sc, [0.24, 0.41, 0.20]],
        [4.9, 1.52 * sc, 0.28 * sc, 6.6 * sc, [0.27, 0.45, 0.22]],
        [5.8, 1.12 * sc, 0.18 * sc, 7.5 * sc, [0.30, 0.49, 0.24]],
        [6.7, 0.72 * sc, 0.02 * sc, 8.6 * sc, [0.34, 0.53, 0.26]],
      ];
      for (let i = 0; i < tiers.length; i++) {
        const [yb, rb, rt, yt, c] = tiers[i];
        coneW(this.worldB, x, z, rb, rt, y + yb * sc, y + yt, TEX_LEAVES, 0.72, lin(c), 16, 0.48, 1.04, seedVal * 0.3 + i * 1.9);
      }
    }
  }

  private addBush(x: number, z: number, sc: number, seedVal: number): void {
    const y = this.groundY(x, z);
    const c = lin([0.26 + (seedVal % 3) * 0.04, 0.41 + (seedVal % 2) * 0.04, 0.2]);
    organicSphereW(this.worldB, x, y + 0.52 * sc, z, 0.95 * sc, 0.65 * sc, 0.9 * sc, TEX_LEAVES, 0.85, c, 12, 8, seedVal * 0.8, 0.24, 0.5);
    organicSphereW(this.worldB, x + 0.52 * sc, y + 0.38 * sc, z + 0.3 * sc, 0.68 * sc, 0.5 * sc, 0.62 * sc, TEX_LEAVES, 0.85, c, 10, 7, seedVal * 1.4, 0.24, 0.48);
  }

  private addBoulder(x: number, z: number, r: number, h: number, seedVal: number): void {
    const y = this.groundY(x, z);
    const o: Solid = { x0: x - r * 0.82, y0: y - 0.5, z0: z - r * 0.82, x1: x + r * 0.82, y1: y + h * 0.88, z1: z + r * 0.82 };
    const idx = this.solids.length;
    this.solids.push(o);
    if (idx >= this.solidStamp.length) this.solidStamp = new Int32Array(idx * 2);
    this.regSolid(idx);
    const rc = lin([0.62 + (seedVal % 3) * 0.04, 0.59 + (seedVal % 2) * 0.03, 0.53]);
    organicSphereW(this.worldB, x, y + h * 0.32, z, r, h * 0.72, r * 0.92, TEX_STONE, 0.55, rc, 14, 10, seedVal * 0.6, 0.22, 0.48);
  }

  build(mode: number, seed: number): void {
    this.mode = mode;
    if (mode === 1) this.buildBR(seed || 2026);
    else this.buildArena();
  }

  private buildBR(seed: number): void {
    this.clearSolids();
    this.worldB.clear();
    this.HB = 500;
    this.brLootSpots = [];
    this.brVehSpots = [];
    this.sites.length = 0;
    const R = mkRng(seed);

    // Build heightmap
    for (let iz = 0; iz < HM_N; iz++) {
      for (let ix = 0; ix < HM_N; ix++) {
        this.HM[iz * HM_N + ix] = rawTerrain(ix * HM_STEP - 500, iz * HM_STEP - 500, seed);
      }
    }

    // Smooth per-vertex normals across entire 101x101 heightmap (removes faceted look!)
    const norms: [number, number, number][] = new Array(HM_N * HM_N);
    for (let iz = 0; iz < HM_N; iz++) {
      for (let ix = 0; ix < HM_N; ix++) {
        const xm = Math.max(0, ix - 1), xp = Math.min(HM_N - 1, ix + 1);
        const zm = Math.max(0, iz - 1), zp = Math.min(HM_N - 1, iz + 1);
        const hx = this.HM[iz * HM_N + xp] - this.HM[iz * HM_N + xm];
        const hz = this.HM[zp * HM_N + ix] - this.HM[zm * HM_N + ix];
        const dx = (xp - xm) * HM_STEP;
        const dz = (zp - zm) * HM_STEP;
        const nx = -hx / (dx || 1);
        const nz = -hz / (dz || 1);
        const l = Math.hypot(nx, 1, nz) || 1;
        norms[iz * HM_N + ix] = [nx / l, 1 / l, nz / l];
      }
    }

    // Rich Erangel-style natural terrain vertex colors (subtle slope rock + dry meadow + olive valleys!)
    const cols: [number, number, number][] = new Array(HM_N * HM_N);
    for (let iz = 0; iz < HM_N; iz++) {
      for (let ix = 0; ix < HM_N; ix++) {
        const x = ix * HM_STEP - 500;
        const z = iz * HM_STEP - 500;
        const h = this.HM[iz * HM_N + ix];
        const ny = norms[iz * HM_N + ix][1];
        const rd = isRoad(x, z);
        const macro = Math.sin(x * 0.011 + 1.2) * Math.cos(z * 0.013 - 0.7) * 0.5 + 0.5;
        if (rd) {
          cols[iz * HM_N + ix] = lin([0.46, 0.45, 0.44]);
        } else if (ny < 0.88 || h > 19) {
          // Exposed sunlit limestone cliff / mountain crest
          cols[iz * HM_N + ix] = lin([0.66, 0.61, 0.5]);
        } else if (h < 5.5) {
          // Warm dry sand / coastal dirt
          cols[iz * HM_N + ix] = lin([0.74, 0.66, 0.47]);
        } else {
          // Layered olive meadow & dry wheat-gold patches
          const r = 0.54 + macro * 0.16;
          const g = 0.59 + macro * 0.08;
          const b = 0.34 + macro * 0.05;
          cols[iz * HM_N + ix] = lin([r, g, b]);
        }
      }
    }

    for (let iz = 0; iz < HM_N - 1; iz++) {
      for (let ix = 0; ix < HM_N - 1; ix++) {
        const x0 = ix * HM_STEP - 500;
        const z0 = iz * HM_STEP - 500;
        const x1 = x0 + HM_STEP;
        const z1 = z0 + HM_STEP;
        const i00 = iz * HM_N + ix;
        const i10 = i00 + 1;
        const i01 = i00 + HM_N;
        const i11 = i01 + 1;
        const roadCell = isRoad(x0 + 5, z0 + 5);
        const hAvg = (this.HM[i00] + this.HM[i10] + this.HM[i01] + this.HM[i11]) * 0.25;
        const L0 = roadCell ? TEX_ASPHALT : (hAvg > 18 ? TEX_STONE : TEX_MEADOW);
        const V = (idx: number, x: number, y: number, z: number) => {
          const n = norms[idx];
          const c = cols[idx];
          this.worldB.lv(x, y, z, n[0], n[1], n[2], x * 0.09, z * 0.09, c[0], c[1], c[2], L0);
        };
        V(i00, x0, this.HM[i00], z0);
        V(i01, x0, this.HM[i01], z1);
        V(i11, x1, this.HM[i11], z1);
        V(i00, x0, this.HM[i00], z0);
        V(i11, x1, this.HM[i11], z1);
        V(i10, x1, this.HM[i10], z0);
      }
    }

    // Crisp weathered dashed road markings & utility poles along the main crossroads!
    const dashCol = lin([0.9, 0.84, 0.56]);
    for (let d = -380; d <= 380; d += 18) {
      if (Math.abs(d) > 45) {
        const yNS = this.groundY(0, d);
        boxW(this.worldB, -0.14, yNS + 0.02, d - 3.5, 0.14, yNS + 0.06, d + 3.5, TEX_SMOOTH, dashCol, 1);
        const yEW = this.groundY(d, 0);
        boxW(this.worldB, d - 3.5, yEW + 0.02, -0.14, d + 3.5, yEW + 0.06, 0.14, TEX_SMOOTH, dashCol, 1);
      }
      if (d % 54 === 0 && Math.abs(d) > 55 && Math.abs(d) < 350) {
        this.addUtilityPole(8.2, d);
        this.addUtilityPole(d, -8.2);
      }
      // Roadside concrete guardrail posts & reflector stripes (outside driving lanes)
      if (d % 36 === 0 && Math.abs(d) > 52 && Math.abs(d) < 360) {
        const refCol = lin([0.96, 0.72, 0.18]);
        const railCol = lin([0.74, 0.73, 0.7]);
        for (const side of [-1, 1]) {
          const yp = this.groundY(side * 6.8, d);
          boxW(this.worldB, side * 6.8 - 0.16, yp - 0.1, d - 0.16, side * 6.8 + 0.16, yp + 0.82, d + 0.16, TEX_CONCRETE, railCol, 0.9);
          boxW(this.worldB, side * 6.8 - 0.18, yp + 0.6, d - 0.18, side * 6.8 + 0.18, yp + 0.72, d + 0.18, TEX_SMOOTH, refCol, 1);
          const yq = this.groundY(d, side * 6.8);
          boxW(this.worldB, d - 0.16, yq - 0.1, side * 6.8 - 0.16, d + 0.16, yq + 0.82, side * 6.8 + 0.16, TEX_CONCRETE, railCol, 0.9);
          boxW(this.worldB, d - 0.18, yq + 0.6, side * 6.8 - 0.18, d + 0.18, yq + 0.72, side * 6.8 + 0.18, TEX_SMOOTH, refCol, 1);
        }
      }
    }

    // Vast sunlit coastal ocean surrounding the 1x1 km island (removes floating square edge!)
    const seaY = 1.4;
    const seaC = lin([0.22, 0.46, 0.66]);
    const seaQuad = (ax: number, az: number, bx: number, bz: number) => {
      this.worldB.lv(ax, seaY, az, 0, 1, 0, ax * 0.015, az * 0.015, seaC[0], seaC[1], seaC[2], TEX_GLASS);
      this.worldB.lv(ax, seaY, bz, 0, 1, 0, ax * 0.015, bz * 0.015, seaC[0], seaC[1], seaC[2], TEX_GLASS);
      this.worldB.lv(bx, seaY, bz, 0, 1, 0, bx * 0.015, bz * 0.015, seaC[0], seaC[1], seaC[2], TEX_GLASS);
      this.worldB.lv(ax, seaY, az, 0, 1, 0, ax * 0.015, az * 0.015, seaC[0], seaC[1], seaC[2], TEX_GLASS);
      this.worldB.lv(bx, seaY, bz, 0, 1, 0, bx * 0.015, bz * 0.015, seaC[0], seaC[1], seaC[2], TEX_GLASS);
      this.worldB.lv(bx, seaY, az, 0, 1, 0, bx * 0.015, az * 0.015, seaC[0], seaC[1], seaC[2], TEX_GLASS);
    };
    seaQuad(-2200, -2200, 2200, -498);
    seaQuad(-2200, 498, 2200, 2200);
    seaQuad(-2200, -498, -498, 498);
    seaQuad(498, -498, 2200, 498);

    // Invisible perimeter bounds
    for (const [a, b, c, d] of [
      [-502, -502, 502, -498],
      [-502, 498, 502, 502],
      [-502, -498, -498, 498],
      [498, -498, 502, 498],
    ]) {
      const o: Solid = { x0: a, y0: 0, z0: b, x1: c, y1: 60, z1: d };
      const idx = this.solids.length;
      this.solids.push(o);
      if (idx >= this.solidStamp.length) this.solidStamp = new Int32Array(idx * 2);
      this.regSolid(idx);
    }

    // Downtown (0,0) with pitched roofs, streetlamps, central clock tower
    const dtHouses: [number, number, number, number, number, [number, number, number], 'cottage' | 'villa'][] = [
      [-28, -22, 12, 10, TEX_PLASTER, [0.92, 0.88, 0.8], 'villa'],
      [26, -22, 11, 12, TEX_BRICK, [0.85, 0.72, 0.65], 'cottage'],
      [-26, 24, 13, 10, TEX_STONE, [0.88, 0.87, 0.84], 'villa'],
      [28, 22, 10, 12, TEX_PLASTER, [0.92, 0.86, 0.76], 'cottage'],
      [0, -38, 14, 9, TEX_STONE, [0.86, 0.84, 0.8], 'villa'],
      [0, 38, 12, 10, TEX_BRICK, [0.86, 0.75, 0.68], 'cottage'],
    ];
    dtHouses.forEach(([dx, dz, w, dp, t, c, st], idx) => {
      this.addHouse(dx, dz, w, dp, 4.3, t, c, idx % 2 === 1, st, idx + 1);
    });
    for (const [dx, dz] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) {
      this.column(dx, dz, 4.6, this.groundY(dx, dz));
      this.addStreetLamp(dx * 1.65, dz * 1.65);
    }
    // Iconic Pochinki/Downtown Clock Tower with corner buttresses, 4 clock faces, belfry & gilded finial
    const cy0 = this.groundY(0, 0);
    const goldCol = lin([0.92, 0.76, 0.34]);
    const dialCol = lin([0.95, 0.92, 0.84]);
    const handCol = lin([0.1, 0.11, 0.13]);
    this.add(-3.4, cy0 - 0.3, -3.4, 3.4, cy0 + 1.2, 3.4, TEX_CONCRETE, 0.6);
    this.add(-1.65, cy0 + 1.2, -1.65, 1.65, cy0 + 18.2, 1.65, TEX_STONE, 0.45, [0.86, 0.82, 0.74]);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        boxW(this.worldB, sx * 1.55 - 0.28, cy0 + 1.2, sz * 1.55 - 0.28, sx * 1.55 + 0.28, cy0 + 18.0, sz * 1.55 + 0.28, TEX_CONCRETE, lin([0.74, 0.7, 0.62]), 0.55);
        boxW(this.worldB, sx * 1.85 - 0.22, cy0 + 18.6, sz * 1.85 - 0.22, sx * 1.85 + 0.22, cy0 + 21.4, sz * 1.85 + 0.22, TEX_STONE, lin([0.82, 0.78, 0.7]), 0.55);
      }
    }
    // 4 Clock faces (gold bezel, cream dial, dark hour & minute hands)
    const clkY = cy0 + 15.8;
    for (const [fx, fz, isZ] of [[0, 1.72, true], [0, -1.72, true], [1.72, 0, false], [-1.72, 0, false]] as [number, number, boolean][]) {
      if (isZ) {
        boxW(this.worldB, -1.12, clkY - 1.12, fz - 0.08, 1.12, clkY + 1.12, fz + 0.08, TEX_GUNMETAL, goldCol, 0.8);
        boxW(this.worldB, -0.94, clkY - 0.94, fz - 0.12, 0.94, clkY + 0.94, fz + 0.12, TEX_SMOOTH, dialCol, 1);
        boxW(this.worldB, -0.06, clkY - 0.06, fz - 0.16, 0.06, clkY + 0.72, fz + 0.16, TEX_GUNMETAL, handCol, 1);
        boxW(this.worldB, -0.05, clkY - 0.06, fz - 0.16, 0.52, clkY + 0.06, fz + 0.16, TEX_GUNMETAL, handCol, 1);
      } else {
        boxW(this.worldB, fx - 0.08, clkY - 1.12, -1.12, fx + 0.08, clkY + 1.12, 1.12, TEX_GUNMETAL, goldCol, 0.8);
        boxW(this.worldB, fx - 0.12, clkY - 0.94, -0.94, fx + 0.12, clkY + 0.94, 0.94, TEX_SMOOTH, dialCol, 1);
        boxW(this.worldB, fx - 0.16, clkY - 0.06, -0.06, fx + 0.16, clkY + 0.72, 0.06, TEX_GUNMETAL, handCol, 1);
        boxW(this.worldB, fx - 0.16, clkY - 0.06, -0.05, fx + 0.16, clkY + 0.06, 0.52, TEX_GUNMETAL, handCol, 1);
      }
    }
    boxW(this.worldB, -2.1, cy0 + 17.8, -2.1, 2.1, cy0 + 18.6, 2.1, TEX_CONCRETE, lin([0.52, 0.5, 0.46]), 0.6);
    this.add(-2.05, cy0 + 18.6, -2.05, 2.05, cy0 + 21.4, 2.05, TEX_GLASS, 0.6, [0.3, 0.46, 0.58]);
    coneW(this.worldB, 0, 0, 3.2, 0.08, cy0 + 21.4, cy0 + 25.0, TEX_ROOF, 0.5, lin([0.42, 0.24, 0.2]), 4, 0.8, 1, 0);
    cylW(this.worldB, 0, 0, 0.12, cy0 + 24.9, cy0 + 26.8, TEX_GUNMETAL, 0.9, goldCol, 10);
    organicSphereW(this.worldB, 0, cy0 + 26.95, 0, 0.28, 0.28, 0.28, TEX_GUNMETAL, 0.9, goldCol, 8, 6, 1, 0.02, 0.5);

    // Airfield (280,-280) with runway threshold piano-keys, edge light beacons, hangars & radar control tower
    const ay = this.groundY(280, -280);
    boxW(this.worldB, 220, ay - 0.2, -337, 340, ay + 0.05, -313, TEX_ASPHALT, lin([0.44, 0.45, 0.48]), 0.14);
    for (let rx = 236; rx <= 324; rx += 14) {
      boxW(this.worldB, rx, ay + 0.05, -325.6, rx + 7, ay + 0.08, -324.4, TEX_SMOOTH, lin([0.92, 0.9, 0.84]), 0.5);
    }
    // Painted threshold piano keys at both runway ends
    for (const ex of [222, 331]) {
      for (let kz = -335; kz <= -315; kz += 4) {
        boxW(this.worldB, ex, ay + 0.05, kz - 0.9, ex + 7, ay + 0.08, kz + 0.9, TEX_SMOOTH, lin([0.95, 0.94, 0.9]), 0.5);
      }
    }
    // Runway edge light beacons
    for (let lx = 224; lx <= 336; lx += 16) {
      for (const lz of [-336.4, -313.6]) {
        cylW(this.worldB, lx, lz, 0.12, ay + 0.04, ay + 0.58, TEX_GUNMETAL, 0.9, lin([0.22, 0.24, 0.26]), 6);
        boxW(this.worldB, lx - 0.18, ay + 0.58, lz - 0.18, lx + 0.18, ay + 0.82, lz + 0.18, TEX_SMOOTH, [1.9, 1.5, 0.4], 1);
      }
    }
    this.addHouse(255, -265, 19, 13, 5.8, TEX_METAL_PANEL, [0.7, 0.75, 0.82], false, 'hangar', 10);
    this.addHouse(305, -265, 19, 13, 5.8, TEX_CORRUGATED, [0.75, 0.75, 0.72], false, 'hangar', 11);
    this.addHouse(280, -225, 10, 10, 7.6, TEX_CONCRETE, [0.85, 0.84, 0.82], false, 'villa', 12);
    cylW(this.worldB, 280, -225, 0.14, ay + 10.6, ay + 21, TEX_GUNMETAL, 1, lin([0.65, 0.22, 0.2]), 6);
    // Radar dish mast atop control tower
    cylW(this.worldB, 283.2, -225, 0.18, ay + 9.2, ay + 12.6, TEX_GUNMETAL, 0.9, lin([0.38, 0.4, 0.42]), 8);
    organicSphereW(this.worldB, 283.6, ay + 13.0, -225, 0.42, 1.65, 1.65, TEX_METAL_PANEL, 0.8, lin([0.86, 0.88, 0.9]), 12, 8, 0.4, 0.02, 0.5);
    boxW(this.worldB, 283.6, ay + 12.88, -225.12, 285.1, ay + 13.12, -224.88, TEX_GUNMETAL, lin([0.28, 0.3, 0.32]), 1);
    for (let i = 0; i < 8; i++) {
      const cx = 240 + i * 10;
      const cz = -292;
      this.add(cx, ay, cz, cx + 3, ay + 2.4, cz + 2, TEX_CORRUGATED, 0.55, [0.36, 0.48, 0.62]);
      this.brLootSpots.push([cx + 1.5, ay + 0.1, cz + 3]);
    }

    // Port (-300,290) shipping containers & warehouse
    const py = this.groundY(-300, 290);
    for (let i = 0; i < 9; i++) {
      const cx = -335 + (i % 3) * 18;
      const cz = 265 + ((i / 3) | 0) * 18;
      const cc: [number, number, number][] = [
        [0.32, 0.48, 0.66],
        [0.68, 0.3, 0.26],
        [0.3, 0.52, 0.38],
      ];
      this.add(cx, py, cz, cx + 7.2, py + 2.75, cz + 2.8, TEX_CORRUGATED, 0.55, cc[i % 3]);
      this.brLootSpots.push([cx + 3.6, py + 0.1, cz + 4]);
    }
    this.addHouse(-275, 320, 17, 12, 5.2, TEX_CORRUGATED, [0.7, 0.72, 0.75], false, 'hangar', 14);

    // Factory (-280,-270)
    this.addHouse(-305, -285, 16, 12, 5.2, TEX_BRICK, [0.85, 0.72, 0.66], false, 'hangar', 15);
    this.addHouse(-255, -285, 14, 12, 5.2, TEX_BRICK, [0.85, 0.72, 0.66], true, 'hangar', 16);
    this.addHouse(-280, -240, 16, 11, 4.8, TEX_CORRUGATED, [0.78, 0.78, 0.8], false, 'hangar', 17);
    for (let i = 0; i < 6; i++) {
      const bx = -310 + i * 10;
      this.barrel(bx, -262, this.groundY(bx, -262));
    }

    // Ruins (270,280)
    this.addHouse(248, 265, 12, 12, 4.2, TEX_STONE, [0.88, 0.84, 0.76], false, 'cottage', 18);
    this.addHouse(292, 295, 12, 12, 4.2, TEX_STONE, [0.88, 0.84, 0.76], true, 'cottage', 19);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const cx = 270 + Math.cos(a) * 14;
      const cz = 280 + Math.sin(a) * 14;
      this.column(cx, cz, 4.8, this.groundY(cx, cz));
      if (i % 2 === 0) this.brLootSpots.push([cx, this.groundY(cx, cz) + 0.1, cz + 1.5]);
    }

    // Outposts & villages with wooden perimeter fences
    let hs = 25;
    for (const p of BR_POIS.slice(5)) {
      this.addHouse(p.x - 14, p.z - 10, 10, 9, 4.0, TEX_PLASTER, [0.92, 0.88, 0.8], false, 'cottage', hs++);
      this.addHouse(p.x + 14, p.z + 10, 10, 9, 4.0, TEX_BRICK, [0.88, 0.76, 0.68], true, 'cottage', hs++);
      this.addHouse(p.x, p.z + 18, 9, 8, 4.0, TEX_STONE, [0.88, 0.86, 0.82], false, 'cottage', hs++);
      this.addFenceLine(p.x - 24, p.z - 22, p.x + 2, p.z - 22);
      this.addHayBale(p.x + 22, p.z - 8);
    }

    // Roadside compounds
    for (let i = 0; i < 20; i++) {
      const x = (R() * 2 - 1) * 410;
      const z = (R() * 2 - 1) * 410;
      if (BR_POIS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 18) || isRoad(x, z)) continue;
      this.addHouse(x, z, 8.5 + R() * 4, 7.5 + R() * 4, 3.9, R() < 0.5 ? TEX_PLASTER : TEX_STONE, [0.9, 0.86, 0.78], R() < 0.5, 'cottage', hs++);
      if (R() < 0.6) this.addHayBale(x + 8, z + 5);
    }

    // Dense organic forest groves, solitary conifers, broadleaf oaks, bushes, hay bales, boulders & grass tufts!
    for (let i = 0; i < 360; i++) {
      const x = (R() * 2 - 1) * 475;
      const z = (R() * 2 - 1) * 475;
      if (BR_POIS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 6) || isRoad(x, z)) continue;
      this.addTree(x, z, 0.85 + R() * 0.6, i);
    }
    for (let i = 0; i < 280; i++) {
      const x = (R() * 2 - 1) * 460;
      const z = (R() * 2 - 1) * 460;
      if (BR_POIS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 5) || isRoad(x, z)) continue;
      this.addBush(x, z, 0.85 + R() * 0.55, i);
    }
    for (let i = 0; i < 180; i++) {
      const x = (R() * 2 - 1) * 470;
      const z = (R() * 2 - 1) * 470;
      if (BR_POIS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 4) || isRoad(x, z)) continue;
      this.addBoulder(x, z, 1.0 + R() * 1.4, 1.1 + R() * 1.5, i);
    }
    for (let i = 0; i < 48; i++) {
      const x = (R() * 2 - 1) * 380;
      const z = (R() * 2 - 1) * 380;
      if (BR_POIS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 14) || isRoad(x, z)) continue;
      this.addHayBale(x, z);
    }
    for (let i = 0; i < 420; i++) {
      const x = (R() * 2 - 1) * 450;
      const z = (R() * 2 - 1) * 450;
      if (isRoad(x, z) || this.groundY(x, z) < 3.2 || this.groundY(x, z) > 19) continue;
      this.addGrassTuft(x, z, 0.8 + R() * 0.75, i);
    }

    const vCand: [number, number, 'jeep' | 'buggy'][] = [
      [16, 18, 'jeep'], [-18, -18, 'buggy'], [250, -305, 'jeep'], [300, -305, 'buggy'],
      [-290, 255, 'jeep'], [-315, 315, 'buggy'], [-275, -310, 'jeep'], [265, 245, 'buggy'],
      [6, -170, 'jeep'], [-6, 170, 'buggy'], [-180, 6, 'jeep'], [180, -6, 'buggy'],
      [0, -315, 'jeep'], [0, 315, 'buggy'], [-320, 0, 'jeep'], [320, 0, 'buggy'],
    ];
    for (const v of vCand) this.brVehSpots.push({ x: v[0], z: v[1], kind: v[2], yaw: R() * Math.PI * 2 });

    this.buildNav();
    this.worldB.upload();
  }

  private buildArena(): void {
    this.clearSolids();
    this.worldB.clear();
    this.HB = 48;
    this.sites.length = 0;
    const SAND: [number, number, number] = [0.98, 0.94, 0.88];
    const DARK: [number, number, number] = [0.46, 0.44, 0.42];

    boxW(this.worldB, -160, -0.5, -160, 160, 0, 160, TEX_SAND, lin([0.82, 0.77, 0.68]), 0.16);
    this.add(-50, 0, -50, 50, 8.2, -48, TEX_BRICK, 0.55, [0.8, 0.72, 0.66]);
    this.add(-50, 0, 48, 50, 8.2, 50, TEX_BRICK, 0.55, [0.8, 0.72, 0.66]);
    this.add(-50, 0, -48, -48, 8.2, 48, TEX_BRICK, 0.55, [0.8, 0.72, 0.66]);
    this.add(48, 0, -48, 50, 8.2, 48, TEX_BRICK, 0.55, [0.8, 0.72, 0.66]);

    // Trim parapets, stone crenellations & brick buttresses along arena perimeter walls
    boxW(this.worldB, -50.2, 8.2, -50.2, 50.2, 8.6, -47.8, TEX_STONE, lin([0.74, 0.7, 0.64]), 0.5);
    boxW(this.worldB, -50.2, 8.2, 47.8, 50.2, 8.6, 50.2, TEX_STONE, lin([0.74, 0.7, 0.64]), 0.5);
    boxW(this.worldB, -50.2, 8.2, -47.8, -47.8, 8.6, 47.8, TEX_STONE, lin([0.74, 0.7, 0.64]), 0.5);
    boxW(this.worldB, 47.8, 8.2, -47.8, 50.2, 8.6, 47.8, TEX_STONE, lin([0.74, 0.7, 0.64]), 0.5);
    const merlCol = lin([0.76, 0.72, 0.66]);
    const buttCol = lin([0.66, 0.56, 0.5]);
    for (let p = -44; p <= 44; p += 8) {
      // Merlon crenellations
      boxW(this.worldB, p - 1.4, 8.6, -49.8, p + 1.4, 9.45, -48.2, TEX_STONE, merlCol, 0.65);
      boxW(this.worldB, p - 1.4, 8.6, 48.2, p + 1.4, 9.45, 49.8, TEX_STONE, merlCol, 0.65);
      boxW(this.worldB, -49.8, 8.6, p - 1.4, -48.2, 9.45, p + 1.4, TEX_STONE, merlCol, 0.65);
      boxW(this.worldB, 48.2, 8.6, p - 1.4, 49.8, 9.45, p + 1.4, TEX_STONE, merlCol, 0.65);
      // Brick wall buttresses every 16m
      if (Math.abs(p) % 16 === 0) {
        boxW(this.worldB, p - 0.85, 0, -48.0, p + 0.85, 8.1, -47.35, TEX_BRICK, buttCol, 0.65);
        boxW(this.worldB, p - 0.85, 0, 47.35, p + 0.85, 8.1, 48.0, TEX_BRICK, buttCol, 0.65);
        boxW(this.worldB, -48.0, 0, p - 0.85, -47.35, 8.1, p + 0.85, TEX_BRICK, buttCol, 0.65);
        boxW(this.worldB, 47.35, 0, p - 0.85, 48.0, 8.1, p + 0.85, TEX_BRICK, buttCol, 0.65);
      }
    }

    let sd = 7;
    const R = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = sx * 38, cz = sz * 20, hw = 6, hd = 5;
        this.add(cx - hw, 0, cz - hd, cx + hw, 4.2, cz - hd + 0.7, TEX_STONE, 0.48, [0.9, 0.87, 0.82]);
        this.add(cx - hw, 0, cz + hd - 0.7, cx - 1.4, 4.2, cz + hd, TEX_STONE, 0.48, [0.9, 0.87, 0.82]);
        this.add(cx + 1.4, 0, cz + hd - 0.7, cx + hw, 4.2, cz + hd, TEX_STONE, 0.48, [0.9, 0.87, 0.82]);
        this.add(cx - hw, 0, cz - hd, cx - hw + 0.7, 4.2, cz - 1.2, TEX_STONE, 0.48, [0.9, 0.87, 0.82]);
        this.add(cx - hw, 0, cz + 1.2, cx - hw + 0.7, 4.2, cz + hd, TEX_STONE, 0.48, [0.9, 0.87, 0.82]);
        this.add(cx + hw - 0.7, 0, cz - hd, cx + hw, 4.2, cz + hd, TEX_STONE, 0.48, [0.9, 0.87, 0.82]);
        this.add(cx - hw - 0.25, 4.2, cz - hd - 0.25, cx + hw + 0.25, 4.55, cz + hd + 0.25, TEX_ROOF, 0.48, DARK);
        this.column(cx - hw + 1, cz + hd + 1.4, 3.2);
        this.column(cx + hw - 1, cz + hd + 1.4, 3.2);
        this.barrel(cx - 2, cz - 2);
        this.add(cx + 1, 0, cz - 3, cx + 2.6, 1.1, cz - 1.6, TEX_WOOD_CRATE, 1);
      }
    }
    for (const sz of [-1, 1]) {
      for (const x of [-18, -9, 9, 18]) this.column(x, sz * 35, 4.2);
      this.add(-30, 0, sz * 30, -20, 1.2, sz * 30.8, TEX_STONE, 0.75, [0.9, 0.9, 0.88]);
      this.add(20, 0, sz * 30, 30, 1.2, sz * 30.8, TEX_STONE, 0.75, [0.9, 0.9, 0.88]);
    }
    for (let i = 0; i < 36; i++) {
      const x = (R() * 2 - 1) * 44;
      const z = (R() * 2 - 1) * 44;
      if (Math.abs(x) < 14 && Math.abs(z) > 35) continue;
      if (Math.abs(x) < 3.4) continue;
      if (Math.hypot(x + 27, z + 14) < 6 || Math.hypot(x - 27, z - 15) < 6) continue;
      const t = R();
      if (t < 0.3) this.barrel(x, z);
      else if (t < 0.65) {
        const w = 0.5 + R() * 0.5;
        this.add(x - w, 0, z - w, x + w, w * 2, z + w, TEX_WOOD_CRATE, 1);
      } else if (t < 0.85) this.add(x - 1.6, 0, z - 0.7, x + 1.6, 2.2, z + 0.7, TEX_CORRUGATED, 0.55, [0.42 + R() * 0.25, 0.52, 0.65]);
    }
    for (const sx of [-1, 1]) {
      const a = sx < 0 ? -8 : 6.5;
      const b = sx < 0 ? -6.5 : 8;
      this.add(a, 0, -16, b, 5, -5, TEX_PLASTER, 0.42, SAND);
      this.add(a, 0, 5, b, 5, 16, TEX_PLASTER, 0.42, SAND);
      this.add(a - 0.2, 5, -16.2, b + 0.2, 5.35, -4.8, TEX_CONCRETE, 0.48, DARK);
      this.add(a - 0.2, 5, 4.8, b + 0.2, 5.35, 16.2, TEX_CONCRETE, 0.48, DARK);
      // Base stone dado trim & concrete corner pilasters (removes bare flat box look!)
      boxW(this.worldB, a - 0.14, 0, -16.12, b + 0.14, 1.05, -4.88, TEX_STONE, lin([0.72, 0.68, 0.62]), 0.55);
      boxW(this.worldB, a - 0.14, 0, 4.88, b + 0.14, 1.05, 16.12, TEX_STONE, lin([0.72, 0.68, 0.62]), 0.55);
      for (const pz of [-15.8, -10.5, -5.2, 5.2, 10.5, 15.8]) {
        boxW(this.worldB, a - 0.18, 0, pz - 0.35, b + 0.18, 5.05, pz + 0.35, TEX_CONCRETE, lin([0.76, 0.72, 0.66]), 0.55);
      }
      // Wooden rooftop awning pergola beams & vents
      boxW(this.worldB, a + 0.2, 5.35, -14.2, b - 0.2, 6.05, -13.0, TEX_METAL_PANEL, lin([0.62, 0.64, 0.66]), 0.8);
      boxW(this.worldB, a + 0.2, 5.35, 13.0, b - 0.2, 6.05, 14.2, TEX_METAL_PANEL, lin([0.62, 0.64, 0.66]), 0.8);
    }
    for (const sz of [-1, 1]) {
      const a = sz < 0 ? -20.5 : 19;
      const b = sz < 0 ? -19 : 20.5;
      this.add(-14, 0, a, -3, 4.5, b, TEX_PLASTER, 0.42, SAND);
      this.add(3, 0, a, 14, 4.5, b, TEX_PLASTER, 0.42, SAND);
      // Stone plinth base, coping cap, vertical pilasters & decorative wooden beams
      boxW(this.worldB, -14.14, 0, a - 0.12, -2.86, 1.0, b + 0.12, TEX_STONE, lin([0.7, 0.66, 0.6]), 0.55);
      boxW(this.worldB, 2.86, 0, a - 0.12, 14.14, 1.0, b + 0.12, TEX_STONE, lin([0.7, 0.66, 0.6]), 0.55);
      boxW(this.worldB, -14.18, 4.5, a - 0.18, -2.82, 4.82, b + 0.18, TEX_CONCRETE, lin(DARK), 0.55);
      boxW(this.worldB, 2.82, 4.5, a - 0.18, 14.18, 4.82, b + 0.18, TEX_CONCRETE, lin(DARK), 0.55);
      for (const px of [-13.6, -8.5, -3.4, 3.4, 8.5, 13.6]) {
        boxW(this.worldB, px - 0.34, 0, a - 0.18, px + 0.34, 4.55, b + 0.18, TEX_CONCRETE, lin([0.76, 0.72, 0.66]), 0.55);
      }
      // Subtle weathered doorway/window relief frames + crossbar mullions on front face facing spawn
      for (const fx of [-10.8, -6.2, 6.2, 10.8]) {
        const fz = sz < 0 ? a - 0.08 : b + 0.08;
        boxW(this.worldB, fx - 0.9, 2.0, fz - 0.06, fx + 0.9, 3.5, fz + 0.06, TEX_GLASS, lin([0.18, 0.28, 0.36]), 0.8);
        boxW(this.worldB, fx - 0.05, 2.0, fz - 0.08, fx + 0.05, 3.5, fz + 0.08, TEX_WOOD_CRATE, lin([0.36, 0.28, 0.2]), 0.8);
        boxW(this.worldB, fx - 0.92, 2.7, fz - 0.08, fx + 0.92, 2.8, fz + 0.08, TEX_WOOD_CRATE, lin([0.36, 0.28, 0.2]), 0.8);
        boxW(this.worldB, fx - 1.05, 1.88, fz - 0.14, fx + 1.05, 2.02, fz + 0.14, TEX_WOOD_CRATE, lin([0.42, 0.32, 0.22]), 0.8);
        boxW(this.worldB, fx - 1.05, 3.48, fz - 0.14, fx + 1.05, 3.62, fz + 0.14, TEX_WOOD_CRATE, lin([0.42, 0.32, 0.22]), 0.8);
      }
      // Solid overhead timber pergola lintels spanning continuously from left wall to right wall
      boxW(this.worldB, -3.1, 4.54, a + 0.15, 3.1, 4.74, a + 0.42, TEX_WOOD_CRATE, lin([0.42, 0.3, 0.2]), 0.8);
      boxW(this.worldB, -3.1, 4.54, b - 0.42, 3.1, 4.74, b - 0.15, TEX_WOOD_CRATE, lin([0.42, 0.3, 0.2]), 0.8);
      for (let bx = -2.2; bx <= 2.2; bx += 1.1) {
        boxW(this.worldB, bx - 0.08, 4.74, a + 0.08, bx + 0.08, 4.86, b - 0.08, TEX_WOOD_CRATE, lin([0.36, 0.26, 0.18]), 0.8);
      }
      // Corner HVAC units along rear facades
      boxW(this.worldB, -12.8, 4.82, a + 0.2, -11.4, 5.55, b - 0.2, TEX_METAL_PANEL, lin([0.64, 0.66, 0.68]), 0.85);
      boxW(this.worldB, 11.4, 4.82, a + 0.2, 12.8, 5.55, b - 0.2, TEX_METAL_PANEL, lin([0.64, 0.66, 0.68]), 0.85);
    }
    // Central fountain-style concrete plinth + crosswalk stripes + bollards + olive planters + overhead cables
    boxW(this.worldB, -2.2, 0, -45, 2.2, 0.03, 45, TEX_ASPHALT, lin([0.62, 0.58, 0.54]), 0.25);
    const stripeCol = lin([0.92, 0.9, 0.84]);
    for (const cz of [-25, 25]) {
      for (let cx = -1.6; cx <= 1.6; cx += 0.8) {
        boxW(this.worldB, cx - 0.22, 0.03, cz - 1.15, cx + 0.22, 0.05, cz + 1.15, TEX_SMOOTH, stripeCol, 1);
      }
    }
    // Tactical yellow/black bollards flanking the central avenue
    const bYel = lin([0.92, 0.74, 0.14]);
    const bBlk = lin([0.14, 0.15, 0.16]);
    for (const bz of [-22, -16, 16, 22]) {
      for (const bx of [-2.45, 2.45]) {
        this.addCyl(bx, bz, 0.13, 0, 0.92, TEX_GUNMETAL, 0.9, bBlk, 10);
        cylW(this.worldB, bx, bz, 0.14, 0.62, 0.78, TEX_SMOOTH, 1, bYel, 10);
      }
    }
    // Concrete courtyard planters with stylized olive shrubs tucked cleanly against walls
    for (const [px, pz, s] of [[-12.5, -22.2, 1.0], [12.5, -22.2, 1.0], [-12.5, 22.2, 1.0], [12.5, 22.2, 1.0], [-4.8, -32, 0.95], [4.8, 32, 0.95]]) {
      this.addPlanter(px, pz, s, Math.abs(px + pz));
    }
    // Overhead catenary utility cables spanning between opposite compound buildings (clear above sightlines)
    this.addWire(-13.6, 5.0, -19.8, -7.2, 5.2, -15.4, 0.75, 10);
    this.addWire(13.6, 5.0, -19.8, 7.2, 5.2, -15.4, 0.75, 10);
    this.addWire(-13.6, 5.0, 19.8, -7.2, 5.2, 15.4, 0.75, 10);
    this.addWire(13.6, 5.0, 19.8, 7.2, 5.2, 15.4, 0.75, 10);
    this.addWire(-7.2, 5.25, -5.2, 7.2, 5.25, -5.2, 0.68, 12);
    this.addWire(-7.2, 5.25, 5.2, 7.2, 5.25, 5.2, 0.68, 12);

    this.add(-1.6, 0, -1.6, 1.6, 1.3, 1.6, TEX_CONCRETE, 0.7, [0.88, 0.86, 0.84]);
    this.add(-0.6, 1.3, -0.6, 0.6, 2.5, 0.6, TEX_WOOD_CRATE, 1);
    for (const [x, z] of [[-10, -10], [10, 10], [-10, 10], [10, -10], [-26, 20], [26, -24]]) {
      this.column(x, z, 4.8);
    }
    // Low sandbag bunkers near mid-flanks & corner site approaches
    for (const [sx, sz] of [[-15.5, -24], [15.5, -24], [-15.5, 24], [15.5, 24]]) {
      for (let i = 0; i < 3; i++) {
        organicSphereW(this.worldB, sx - 0.8 + i * 0.8, 0.34, sz, 0.48, 0.32, 0.36, TEX_SAND, 0.9, lin([0.78, 0.7, 0.54]), 10, 6, i * 2.1, 0.14, 0.5);
        organicSphereW(this.worldB, sx - 0.45 + (i % 2) * 0.9, 0.68, sz, 0.46, 0.28, 0.34, TEX_SAND, 0.9, lin([0.74, 0.66, 0.5]), 10, 6, i * 3.7 + 1, 0.14, 0.5);
      }
    }

    this.buildNav();
    this.makeSites();
    this.worldB.upload();
  }

  private makeSites(): void {
    this.sites.length = 0;
    const defs: [number, number, string, [number, number, number]][] = [
      [-27, -14, 'A', [1, 0.55, 0.45]],
      [27, 15, 'B', [0.55, 0.75, 1]],
    ];
    for (const [x, z, n, tint] of defs) {
      const f = this.nearestFree(x, z);
      const cx = f ? f[0] * this.navCell - this.navHalf + 0.5 : x;
      const cz = f ? f[1] * this.navCell - this.navHalf + 0.5 : z;
      this.sites.push({ n, x: cx, z: cz });
      cylW(this.worldB, cx, cz, SITE_R * 0.8, 0, 0.025, TEX_HAZARD, 0.4, lin(tint), 28);
      const gold = lin([1, 0.8, 0.2]);
      const bar = (x0: number, y0: number, x1: number, y1: number) => {
        boxW(this.worldB, cx + x0, y0, cz - 0.07, cx + x1, y1, cz + 0.07, TEX_SMOOTH, gold, 0.5);
        boxW(this.worldB, cx - 0.07, y0, cz + x0, cx + 0.07, y1, cz + x1, TEX_SMOOTH, gold, 0.5);
      };
      if (n === 'A') {
        bar(-0.6, 2.4, -0.4, 4.2); bar(0.4, 2.4, 0.6, 4.2);
        bar(-0.6, 4, 0.6, 4.2); bar(-0.6, 3.15, 0.6, 3.35);
      } else {
        bar(-0.6, 2.4, -0.4, 4.2); bar(-0.6, 4, 0.4, 4.2);
        bar(-0.6, 3.15, 0.4, 3.35); bar(-0.6, 2.4, 0.4, 2.6);
        bar(0.4, 3.35, 0.6, 4); bar(0.4, 2.6, 0.6, 3.15);
      }
    }
  }

  siteAt(x: number, z: number): number {
    for (let i = 0; i < this.sites.length; i++) {
      if (Math.hypot(this.sites[i].x - x, this.sites[i].z - z) < SITE_R) return i;
    }
    return -1;
  }

  hitsAt(e: { r: number; h: number }, x: number, y: number, z: number): Solid | null {
    const st = ++this.stampSeq;
    const x0 = clamp(Math.floor((x - e.r - SG_MIN) / SG_C), 0, SG_N - 1);
    const x1 = clamp(Math.floor((x + e.r - SG_MIN) / SG_C), 0, SG_N - 1);
    const z0 = clamp(Math.floor((z - e.r - SG_MIN) / SG_C), 0, SG_N - 1);
    const z1 = clamp(Math.floor((z + e.r - SG_MIN) / SG_C), 0, SG_N - 1);
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const arr = this.solidGrid[iz * SG_N + ix];
        for (let k = 0; k < arr.length; k++) {
          const idx = arr[k];
          if (this.solidStamp[idx] === st) continue;
          this.solidStamp[idx] = st;
          const s = this.solids[idx];
          if (
            x - e.r < s.x1 && x + e.r > s.x0 &&
            z - e.r < s.z1 && z + e.r > s.z0 &&
            y < s.y1 - 1e-4 && y + e.h > s.y0 + 1e-4
          ) {
            return s;
          }
        }
      }
    }
    return null;
  }

  rayWorld(
    ox: number, oy: number, oz: number,
    dx: number, dy: number, dz: number,
    maxT: number,
  ): number {
    let best = maxT;
    let bn = -1;
    let bs: Solid | null = null;
    let bsgn = 0;
    const st = ++this.stampSeq;

    let ix = clamp(Math.floor((ox - SG_MIN) / SG_C), 0, SG_N - 1);
    let iz = clamp(Math.floor((oz - SG_MIN) / SG_C), 0, SG_N - 1);
    const sx = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const sz = dz > 0 ? 1 : dz < 0 ? -1 : 0;
    const tdx = sx !== 0 ? SG_C / Math.abs(dx) : 1e9;
    const tdz = sz !== 0 ? SG_C / Math.abs(dz) : 1e9;
    let tmx = sx !== 0 ? (SG_MIN + (ix + (sx > 0 ? 1 : 0)) * SG_C - ox) / dx : 1e9;
    let tmz = sz !== 0 ? (SG_MIN + (iz + (sz > 0 ? 1 : 0)) * SG_C - oz) / dz : 1e9;
    let tCell = 0;

    for (let step = 0; step < 65; step++) {
      if (ix >= 0 && ix < SG_N && iz >= 0 && iz < SG_N) {
        const arr = this.solidGrid[iz * SG_N + ix];
        for (let k = 0; k < arr.length; k++) {
          const idx = arr[k];
          if (this.solidStamp[idx] === st) continue;
          this.solidStamp[idx] = st;
          const s = this.solids[idx];
          let t0 = 0;
          let t1 = best;
          let ax = -1;
          let sg = 0;
          let ok = true;
          for (let a = 0; a < 3; a++) {
            const o = a === 0 ? ox : a === 1 ? oy : oz;
            const d = a === 0 ? dx : a === 1 ? dy : dz;
            const mn = a === 0 ? s.x0 : a === 1 ? s.y0 : s.z0;
            const mx = a === 0 ? s.x1 : a === 1 ? s.y1 : s.z1;
            if (Math.abs(d) < 1e-9) {
              if (o < mn || o > mx) { ok = false; break; }
            } else {
              let ta = (mn - o) / d;
              let tb = (mx - o) / d;
              let sgn = -1;
              if (ta > tb) { const q = ta; ta = tb; tb = q; sgn = 1; }
              if (ta > t0) { t0 = ta; ax = a; sg = sgn; }
              if (tb < t1) t1 = tb;
              if (t0 > t1) { ok = false; break; }
            }
          }
          if (ok && ax >= 0 && t0 < best && t0 > 0) {
            best = t0; bn = ax; bs = s; bsgn = sg;
          }
        }
      }
      if (tmx < tmz) { tCell = tmx; ix += sx; tmx += tdx; }
      else { tCell = tmz; iz += sz; tmz += tdz; }
      if (tCell > best || ix < 0 || ix >= SG_N || iz < 0 || iz >= SG_N) break;
    }

    if (this.mode !== 1) {
      if (dy < 0) {
        const t = -oy / dy;
        if (t > 0 && t < best) { best = t; bn = 1; bs = null; bsgn = 1; }
      }
      this.rh.t = best; this.rh.s = bs;
      this.rh.nx = bn === 0 ? bsgn : 0;
      this.rh.ny = bn === 1 ? bsgn : 0;
      this.rh.nz = bn === 2 ? bsgn : 0;
      return best;
    }

    if (!(dy > 0.25 && oy > 30)) {
      let tPrev = 0;
      let t = 0.6;
      while (t < best) {
        const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
        if (py <= this.groundY(px, pz)) {
          let lo = tPrev, hi = t;
          for (let k = 0; k < 6; k++) {
            const m = (lo + hi) * 0.5;
            if (oy + dy * m <= this.groundY(ox + dx * m, oz + dz * m)) hi = m;
            else lo = m;
          }
          best = hi;
          const n = this.groundNorm(ox + dx * hi, oz + dz * hi);
          this.rh.t = best; this.rh.s = null;
          this.rh.nx = n[0]; this.rh.ny = n[1]; this.rh.nz = n[2];
          return best;
        }
        tPrev = t;
        t += Math.max(0.8, t * 0.045);
      }
    }

    this.rh.t = best; this.rh.s = bs;
    this.rh.nx = bn === 0 ? bsgn : 0;
    this.rh.ny = bn === 1 ? bsgn : 0;
    this.rh.nz = bn === 2 ? bsgn : 0;
    return best;
  }

  los(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const l = Math.hypot(dx, dy, dz);
    if (l < 0.01) return true;
    return this.rayWorld(ax, ay, az, dx / l, dy / l, dz / l, l) >= l - 0.08;
  }

  private buildNav(): void {
    if (this.mode === 1) {
      this.navN = 200; this.navHalf = 500; this.navCell = 5;
    } else {
      this.navN = 96; this.navHalf = 48; this.navCell = 1;
    }
    const N = this.navN, C = this.navCell, H = this.navHalf, r = C * 0.35;
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const cx = ix * C - H + C * 0.5;
        const cz = iz * C - H + C * 0.5;
        let b = 0;
        if (Math.abs(cx) > H - C || Math.abs(cz) > H - C) {
          b = 1;
        } else {
          const gy = this.groundY(cx, cz);
          const gi = clamp(Math.floor((cz - SG_MIN) / SG_C), 0, SG_N - 1) * SG_N +
            clamp(Math.floor((cx - SG_MIN) / SG_C), 0, SG_N - 1);
          const arr = this.solidGrid[gi];
          for (let k = 0; k < arr.length; k++) {
            const s = this.solids[arr[k]];
            if (s.y1 <= gy + 0.6 || s.y0 > gy + 1.8) continue;
            const dx = Math.max(s.x0 - cx, 0, cx - s.x1);
            const dz = Math.max(s.z0 - cz, 0, cz - s.z1);
            if (dx * dx + dz * dz < r * r) { b = 1; break; }
          }
        }
        this.navB[iz * N + ix] = b;
      }
    }
  }

  cellOf(v: number): number {
    return clamp(Math.floor((v + this.navHalf) / this.navCell), 0, this.navN - 1);
  }

  navFree(x: number, z: number): boolean {
    return !this.navB[this.cellOf(z) * this.navN + this.cellOf(x)];
  }

  navLOS(ax: number, az: number, bx: number, bz: number): boolean {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / (this.navCell * 0.5));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (!this.navFree(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }

  nearestFree(x: number, z: number): [number, number] | null {
    const N = this.navN;
    const cx = this.cellOf(x);
    const cz = this.cellOf(z);
    if (!this.navB[cz * N + cx]) return [cx, cz];
    for (let r = 1; r < 8; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const a = cx + dx, b = cz + dz;
          if (a >= 0 && b >= 0 && a < N && b < N && !this.navB[b * N + a]) return [a, b];
        }
      }
    }
    return null;
  }

  findPath(sx: number, sz: number, gx: number, gz: number): [number, number][] {
    const s = this.nearestFree(sx, sz);
    const g = this.nearestFree(gx, gz);
    if (!s || !g) return [[gx, gz]];
    const N = this.navN, C = this.navCell, H = this.navHalf;
    const _g = this._g, _f = this._f, _p = this._p, _c = this._c;
    _g.fill(1e9); _c.fill(0);
    const si = s[1] * N + s[0], gi = g[1] * N + g[0];
    _g[si] = 0; _f[si] = 0;
    const heap = [si];
    const push = (i: number) => {
      heap.push(i);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (_f[heap[p]] <= _f[heap[k]]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = (): number => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const a = k * 2 + 1, b = a + 1;
          let m = k;
          if (a < heap.length && _f[heap[a]] < _f[heap[m]]) m = a;
          if (b < heap.length && _f[heap[b]] < _f[heap[m]]) m = b;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top;
    };
    let found = false;
    let steps = 0;
    while (heap.length && steps++ < 900) {
      const c = pop();
      if (_c[c]) continue;
      _c[c] = 1;
      if (c === gi) { found = true; break; }
      const cx = c % N, cz = (c / N) | 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = cx + dx, nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
          const ni = nz * N + nx;
          if (this.navB[ni] || _c[ni]) continue;
          if (dx && dz && (this.navB[cz * N + nx] || this.navB[nz * N + cx])) continue;
          const ng = _g[c] + (dx && dz ? 1.414 : 1);
          if (ng < _g[ni]) {
            _g[ni] = ng;
            _p[ni] = c;
            _f[ni] = ng + Math.hypot(g[0] - nx, g[1] - nz);
            push(ni);
          }
        }
      }
    }
    if (!found) return [[gx, gz]];
    const pts: [number, number][] = [];
    let c = gi;
    while (c !== si) {
      pts.push([(c % N) * C - H + C * 0.5, ((c / N) | 0) * C - H + C * 0.5]);
      c = _p[c];
    }
    pts.reverse();
    return pts.length ? pts : [[gx, gz]];
  }

  randomNavPoint(zMin: number, zMax: number, xMin = -this.HB + 4, xMax = this.HB - 4): [number, number] {
    for (let k = 0; k < 50; k++) {
      const x = rnd(xMin, xMax);
      const z = rnd(zMin, zMax);
      if (this.navFree(x, z)) return [x, z];
    }
    return [0, 0];
  }
}
