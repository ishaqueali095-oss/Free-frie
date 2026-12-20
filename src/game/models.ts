import { clamp, lerp, lin, m4, PI2, type Mat4 } from './math';
import { SHIN_LEN, solveHumanPose, solveMedkitTimeline, solveReloadTimeline, THIGH_LEN } from './anim';
import { TEAM_CT, WEAPONS } from './weapons';

export const LS = 12;
export const FS = 9;

// Texture layer indices matching engine.ts TEXFN array
export const TEX_PLASTER = 0;
export const TEX_BRICK = 1;
export const TEX_SAND = 2;
export const TEX_WOOD_CRATE = 3;
export const TEX_METAL_PANEL = 4;
export const TEX_SMOOTH = 5;
export const TEX_CONCRETE = 6;
export const TEX_HAZARD = 7;
export const TEX_STONE = 8;
export const TEX_CORRUGATED = 9;
export const TEX_GRASS_OLD = 10;
// High-detail PUBG-style PBR layers
export const TEX_GUNMETAL = 11;
export const TEX_WALNUT = 12;
export const TEX_POLYMER = 13;
export const TEX_CERAKOTE = 14;
export const TEX_ASPHALT = 15;
export const TEX_ROOF = 16;
export const TEX_GLASS = 17;
export const TEX_BARK = 18;
export const TEX_LEAVES = 19;
export const TEX_MEADOW = 20;

export class Batch {
  stride: number;
  f: Float32Array;
  n = 0;
  vbo: WebGLBuffer | null;
  vao: WebGLVertexArrayObject | null;
  dyn: boolean;
  private gl: WebGL2RenderingContext;

  constructor(gl: WebGL2RenderingContext, nv: number, stride: number, dyn: boolean) {
    this.gl = gl;
    this.stride = stride;
    this.f = new Float32Array(nv * stride);
    this.dyn = dyn;
    this.vbo = gl.createBuffer();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const B = 4 * stride;
    if (stride === LS) {
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, B, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, B, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, B, 24);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 3, gl.FLOAT, false, B, 32);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 1, gl.FLOAT, false, B, 44);
    } else {
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, B, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, B, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, B, 20);
    }
    gl.bindVertexArray(null);
  }

  clear(): void {
    this.n = 0;
  }

  upload(): void {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      this.f.subarray(0, this.n * this.stride),
      this.dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW,
    );
  }

  draw(): void {
    if (!this.n) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
  }

  lv(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    r: number, g: number, b: number,
    l: number,
  ): void {
    const f = this.f;
    const o = this.n * LS;
    if (o + LS > f.length) return;
    f[o] = x; f[o + 1] = y; f[o + 2] = z;
    f[o + 3] = nx; f[o + 4] = ny; f[o + 5] = nz;
    f[o + 6] = u; f[o + 7] = v;
    f[o + 8] = r; f[o + 9] = g; f[o + 10] = b;
    f[o + 11] = l;
    this.n++;
  }

  fv(
    x: number, y: number, z: number,
    u: number, v: number,
    r: number, g: number, b: number, a: number,
  ): void {
    const f = this.f;
    const o = this.n * FS;
    if (o + FS > f.length) return;
    f[o] = x; f[o + 1] = y; f[o + 2] = z;
    f[o + 3] = u; f[o + 4] = v;
    f[o + 5] = r; f[o + 6] = g; f[o + 7] = b; f[o + 8] = a;
    this.n++;
  }

  dispose(): void {
    if (this.vbo) this.gl.deleteBuffer(this.vbo);
    if (this.vao) this.gl.deleteVertexArray(this.vao);
  }
}

const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], ua: 2, va: 1 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], ua: 2, va: 1 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], ua: 0, va: 2 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], ua: 0, va: 2 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], ua: 0, va: 1 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], ua: 0, va: 1 },
];

export function boxW(
  b: Batch,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  layer: number,
  col: [number, number, number] = [1, 1, 1],
  s = 1,
): void {
  for (let fi = 0; fi < 6; fi++) {
    const F = FACES[fi];
    const P: [[number, number, number], number, number, number][] = [];
    for (const c of F.c) {
      const p: [number, number, number] = [c[0] ? x1 : x0, c[1] ? y1 : y0, c[2] ? z1 : z0];
      const ao = fi === 3 ? 0.48 : fi !== 2 ? lerp(0.64, 1, clamp((p[1] - y0) / 2.2, 0, 1)) : 1;
      P.push([p, p[F.ua] * s, p[F.va] * s, ao]);
    }
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const q = P[k];
      b.lv(
        q[0][0], q[0][1], q[0][2],
        F.n[0], F.n[1], F.n[2],
        q[1], q[2],
        col[0] * q[3], col[1] * q[3], col[2] * q[3],
        layer,
      );
    }
  }
}

export function triW(
  b: Batch,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
  layer: number,
  col: [number, number, number],
  s = 0.5,
  aoA = 1, aoB = 1, aoC = 1,
): void {
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const vx = cx - ax, vy = cy - ay, vz = cz - az;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l; ny /= l; nz /= l;
  const planarX = Math.abs(ny) > 0.65;
  const uv = (x: number, y: number, z: number): [number, number] =>
    planarX ? [x * s, z * s] : Math.abs(nx) > Math.abs(nz) ? [z * s, y * s] : [x * s, y * s];
  const [ua, va] = uv(ax, ay, az);
  const [ub, vb] = uv(bx, by, bz);
  const [uc, vc] = uv(cx, cy, cz);
  b.lv(ax, ay, az, nx, ny, nz, ua, va, col[0] * aoA, col[1] * aoA, col[2] * aoA, layer);
  b.lv(bx, by, bz, nx, ny, nz, ub, vb, col[0] * aoB, col[1] * aoB, col[2] * aoB, layer);
  b.lv(cx, cy, cz, nx, ny, nz, uc, vc, col[0] * aoC, col[1] * aoC, col[2] * aoC, layer);
}

export function quadW(
  b: Batch,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
  dx: number, dy: number, dz: number,
  layer: number,
  col: [number, number, number],
  s = 0.5,
  aoBottom = 0.85,
  aoTop = 1,
): void {
  triW(b, ax, ay, az, bx, by, bz, cx, cy, cz, layer, col, s, aoBottom, aoBottom, aoTop);
  triW(b, ax, ay, az, cx, cy, cz, dx, dy, dz, layer, col, s, aoBottom, aoTop, aoTop);
}

/**
 * Pitched gabled shingle roof with overhanging eaves, gable triangle walls, and ridge cap.
 */
export function gableRoofW(
  b: Batch,
  cx: number, cz: number,
  hw: number, hd: number,
  yBase: number, ridgeH: number,
  roofAlongX: boolean,
  roofCol: [number, number, number],
  wallLayer: number,
  wallCol: [number, number, number],
  trimCol: [number, number, number],
): void {
  const ov = 0.55;
  const x0 = cx - hw - ov, x1 = cx + hw + ov;
  const z0 = cz - hd - ov, z1 = cz + hd + ov;
  const yTop = yBase + ridgeH;

  if (roofAlongX) {
    // Two sloped roof planes facing +/-Z
    quadW(b, x0, yBase - 0.14, z1, x1, yBase - 0.14, z1, x1, yTop, cz, x0, yTop, cz, TEX_ROOF, roofCol, 0.45, 0.78, 1.04);
    quadW(b, x1, yBase - 0.14, z0, x0, yBase - 0.14, z0, x0, yTop, cz, x1, yTop, cz, TEX_ROOF, roofCol, 0.45, 0.78, 1.04);
    // Underside soffits
    quadW(b, x1, yBase - 0.16, z1, x0, yBase - 0.16, z1, x0, yTop - 0.08, cz, x1, yTop - 0.08, cz, TEX_WOOD_CRATE, trimCol, 0.5, 0.55, 0.65);
    quadW(b, x0, yBase - 0.16, z0, x1, yBase - 0.16, z0, x1, yTop - 0.08, cz, x0, yTop - 0.08, cz, TEX_WOOD_CRATE, trimCol, 0.5, 0.55, 0.65);
    // Gable end wall triangles
    triW(b, cx - hw, yBase, cz - hd, cx - hw, yBase, cz + hd, cx - hw, yTop - 0.05, cz, wallLayer, wallCol, 0.45, 0.85, 0.85, 1);
    triW(b, cx + hw, yBase, cz + hd, cx + hw, yBase, cz - hd, cx + hw, yTop - 0.05, cz, wallLayer, wallCol, 0.45, 0.85, 0.85, 1);
    // Ridge beam cap
    boxW(b, x0, yTop - 0.04, cz - 0.16, x1, yTop + 0.12, cz + 0.16, TEX_ROOF, trimCol, 0.6);
    // Eave fascia trim
    boxW(b, x0, yBase - 0.22, z1 - 0.08, x1, yBase - 0.08, z1 + 0.04, TEX_WOOD_CRATE, trimCol, 0.6);
    boxW(b, x0, yBase - 0.22, z0 - 0.04, x1, yBase - 0.08, z0 + 0.08, TEX_WOOD_CRATE, trimCol, 0.6);
  } else {
    // Two sloped roof planes facing +/-X
    quadW(b, x1, yBase - 0.14, z1, x1, yBase - 0.14, z0, cx, yTop, z0, cx, yTop, z1, TEX_ROOF, roofCol, 0.45, 0.78, 1.04);
    quadW(b, x0, yBase - 0.14, z0, x0, yBase - 0.14, z1, cx, yTop, z1, cx, yTop, z0, TEX_ROOF, roofCol, 0.45, 0.78, 1.04);
    // Underside soffits
    quadW(b, x1, yBase - 0.16, z0, x1, yBase - 0.16, z1, cx, yTop - 0.08, z1, cx, yTop - 0.08, z0, TEX_WOOD_CRATE, trimCol, 0.5, 0.55, 0.65);
    quadW(b, x0, yBase - 0.16, z1, x0, yBase - 0.16, z0, cx, yTop - 0.08, z0, cx, yTop - 0.08, z1, TEX_WOOD_CRATE, trimCol, 0.5, 0.55, 0.65);
    // Gable end wall triangles
    triW(b, cx - hw, yBase, cz + hd, cx + hw, yBase, cz + hd, cx, yTop - 0.05, cz + hd, wallLayer, wallCol, 0.45, 0.85, 0.85, 1);
    triW(b, cx + hw, yBase, cz - hd, cx - hw, yBase, cz - hd, cx, yTop - 0.05, cz - hd, wallLayer, wallCol, 0.45, 0.85, 0.85, 1);
    // Ridge beam cap
    boxW(b, cx - 0.16, yTop - 0.04, z0, cx + 0.16, yTop + 0.12, z1, TEX_ROOF, trimCol, 0.6);
    // Eave fascia trim
    boxW(b, x1 - 0.08, yBase - 0.22, z0, x1 + 0.04, yBase - 0.08, z1, TEX_WOOD_CRATE, trimCol, 0.6);
    boxW(b, x0 - 0.04, yBase - 0.22, z0, x0 + 0.08, yBase - 0.08, z1, TEX_WOOD_CRATE, trimCol, 0.6);
  }
}

/**
 * Tapered world-space cylinder / conifer cone bough with smooth radial normals.
 */
export function coneW(
  b: Batch,
  cx: number, cz: number,
  rBot: number, rTop: number,
  y0: number, y1: number,
  layer: number, s: number,
  col: [number, number, number],
  seg = 12,
  aoBot = 0.56,
  aoTop = 1.0,
  wobbleSeed = 0,
): void {
  const dy = y1 - y0 || 0.01;
  const slope = (rBot - rTop) / dy;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * PI2;
    const a1 = ((i + 1) / seg) * PI2;
    const w0 = wobbleSeed ? 1 + Math.sin(a0 * 3 + wobbleSeed) * 0.14 + Math.cos(a0 * 5 - wobbleSeed) * 0.08 : 1;
    const w1 = wobbleSeed ? 1 + Math.sin(a1 * 3 + wobbleSeed) * 0.14 + Math.cos(a1 * 5 - wobbleSeed) * 0.08 : 1;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const nl = Math.hypot(1, slope) || 1;
    const nx0 = c0 / nl, nz0 = s0 / nl, ny = slope / nl;
    const nx1 = c1 / nl, nz1 = s1 / nl;
    const u0 = (i / seg) * rBot * PI2 * s;
    const u1 = ((i + 1) / seg) * rBot * PI2 * s;
    const bx0 = cx + c0 * rBot * w0, bz0 = cz + s0 * rBot * w0;
    const bx1 = cx + c1 * rBot * w1, bz1 = cz + s1 * rBot * w1;
    const tx0 = cx + c0 * rTop, tz0 = cz + s0 * rTop;
    const tx1 = cx + c1 * rTop, tz1 = cz + s1 * rTop;
    const V = (x: number, y: number, z: number, nx: number, nY: number, nz: number, u: number, v: number, ao: number) =>
      b.lv(x, y, z, nx, nY, nz, u, v, col[0] * ao, col[1] * ao, col[2] * ao, layer);
    V(bx1, y0, bz1, nx1, ny, nz1, u1, y0 * s, aoBot);
    V(bx0, y0, bz0, nx0, ny, nz0, u0, y0 * s, aoBot);
    V(tx0, y1, tz0, nx0, ny, nz0, u0, y1 * s, aoTop);
    if (rTop > 0.02) {
      V(bx1, y0, bz1, nx1, ny, nz1, u1, y0 * s, aoBot);
      V(tx0, y1, tz0, nx0, ny, nz0, u0, y1 * s, aoTop);
      V(tx1, y1, tz1, nx1, ny, nz1, u1, y1 * s, aoTop);
    }
    // Underside cap for conifer boughs so looking up looks lush, not hollow
    if (wobbleSeed && rBot > 0.35) {
      V(cx, y0 + 0.08, cz, 0, -1, 0, 0.5, 0.5, aoBot * 0.72);
      V(bx0, y0, bz0, 0, -1, 0, 0.5 + c0 * 0.5, 0.5 + s0 * 0.5, aoBot * 0.8);
      V(bx1, y0, bz1, 0, -1, 0, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5, aoBot * 0.8);
    }
  }
}

/**
 * Smooth organic displaced boulder/foliage cluster in world space.
 */
export function organicSphereW(
  b: Batch,
  cx: number, cy: number, cz: number,
  rx: number, ry: number, rz: number,
  layer: number, s: number,
  col: [number, number, number],
  sl = 10, st = 7,
  seed = 1,
  dispAmp = 0.18,
  aoLow = 0.56,
): void {
  const pt = (i: number, j: number) => {
    const th = (j / st) * Math.PI;
    const ph = (i / sl) * PI2;
    const sx = Math.sin(th) * Math.cos(ph);
    const cy_ = Math.cos(th);
    const sz = Math.sin(th) * Math.sin(ph);
    const d = 1 + dispAmp * (
      Math.sin(sx * 3.1 + seed) * Math.cos(sz * 2.7 - seed * 0.6) * 0.6 +
      Math.sin(cy_ * 4.3 + ph * 2 + seed * 1.4) * 0.4
    );
    let nx = sx / rx, ny = cy_ / ry, nz = sz / rz;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    return [
      cx + sx * rx * d,
      cy + cy_ * ry * d,
      cz + sz * rz * d,
      nx, ny, nz,
      (i / sl) * Math.max(rx, rz) * s * 2.5,
      (j / st) * ry * s * 2.5,
      lerp(aoLow, 1.06, clamp(cy_ * 0.5 + 0.5, 0, 1)),
    ];
  };
  const E = (v: number[]) =>
    b.lv(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], col[0] * v[8], col[1] * v[8], col[2] * v[8], layer);
  for (let j = 0; j < st; j++) {
    for (let i = 0; i < sl; i++) {
      const p00 = pt(i, j), p10 = pt(i + 1, j), p01 = pt(i, j + 1), p11 = pt(i + 1, j + 1);
      E(p10); E(p11); E(p01);
      E(p10); E(p01); E(p00);
    }
  }
}

export function boxM(
  b: Batch, m: Mat4,
  cx: number, cy: number, cz: number,
  hx: number, hy: number, hz: number,
  col: [number, number, number],
  layer = TEX_SMOOTH,
  uvScale = 1,
): void {
  for (let fi = 0; fi < 6; fi++) {
    const F = FACES[fi];
    const P: [number, number, number, number, number][] = [];
    for (const c of F.c) {
      const lx = cx + (c[0] ? hx : -hx);
      const ly = cy + (c[1] ? hy : -hy);
      const lz = cz + (c[2] ? hz : -hz);
      P.push([
        m[0] * lx + m[4] * ly + m[8] * lz + m[12],
        m[1] * lx + m[5] * ly + m[9] * lz + m[13],
        m[2] * lx + m[6] * ly + m[10] * lz + m[14],
        (c[F.ua] - 0.5) * uvScale + 0.5,
        (c[F.va] - 0.5) * uvScale + 0.5,
      ]);
    }
    const n = F.n;
    const nx = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
    const ny = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
    const nz = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const q = P[k];
      b.lv(q[0], q[1], q[2], nx, ny, nz, q[3], q[4], col[0], col[1], col[2], layer);
    }
  }
}

export function cylW(
  b: Batch,
  cx: number, cz: number, r: number,
  y0: number, y1: number,
  layer: number, s: number,
  col: [number, number, number] = [1, 1, 1],
  seg = 12,
): void {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * PI2;
    const a1 = ((i + 1) / seg) * PI2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const u0 = a0 * r * s, u1 = a1 * r * s;
    const V = (x: number, y: number, z: number, nx: number, nz: number, u: number, v: number, ao: number) =>
      b.lv(x, y, z, nx, 0, nz, u, v, col[0] * ao, col[1] * ao, col[2] * ao, layer);
    const A = [cx + c0 * r, cz + s0 * r];
    const B = [cx + c1 * r, cz + s1 * r];
    V(B[0], y0, B[1], c1, s1, u1, y0 * s, 0.65);
    V(A[0], y0, A[1], c0, s0, u0, y0 * s, 0.65);
    V(A[0], y1, A[1], c0, s0, u0, y1 * s, 1);
    V(B[0], y0, B[1], c1, s1, u1, y0 * s, 0.65);
    V(A[0], y1, A[1], c0, s0, u0, y1 * s, 1);
    V(B[0], y1, B[1], c1, s1, u1, y1 * s, 1);
    b.lv(cx, y1, cz, 0, 1, 0, 0.5, 0.5, col[0], col[1], col[2], layer);
    b.lv(B[0], y1, B[1], 0, 1, 0, c1 * 0.5 + 0.5, s1 * 0.5 + 0.5, col[0], col[1], col[2], layer);
    b.lv(A[0], y1, A[1], 0, 1, 0, c0 * 0.5 + 0.5, s0 * 0.5 + 0.5, col[0], col[1], col[2], layer);
  }
}

export function cylM(
  b: Batch, m: Mat4,
  cx: number, cy: number, cz: number,
  ax0: number, az0: number, ax1: number, az1: number,
  h: number,
  col: [number, number, number],
  layer = TEX_SMOOTH,
  seg = 10,
): void {
  const P = (x: number, y: number, z: number): [number, number, number] => [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
  const Nn = (x: number, y: number, z: number): [number, number, number] => {
    const l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    return [
      m[0] * x + m[4] * y + m[8] * z,
      m[1] * x + m[5] * y + m[9] * z,
      m[2] * x + m[6] * y + m[10] * z,
    ];
  };
  const ax = (ax0 + ax1) / 2 || 0.01;
  const az = (az0 + az1) / 2 || 0.01;
  const sl = (ax0 - ax1) / (h || 1);
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * PI2;
    const a1 = ((i + 1) / seg) * PI2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const n0 = Nn(c0 / ax, sl, s0 / az);
    const n1 = Nn(c1 / ax, sl, s1 / az);
    const B0 = P(cx + c0 * ax0, cy, cz + s0 * az0);
    const B1 = P(cx + c1 * ax0, cy, cz + s1 * az0);
    const T0 = P(cx + c0 * ax1, cy + h, cz + s0 * az1);
    const T1 = P(cx + c1 * ax1, cy + h, cz + s1 * az1);
    const q = (p: [number, number, number], n: [number, number, number], u: number, v: number, k: number) =>
      b.lv(p[0], p[1], p[2], n[0], n[1], n[2], u, v, col[0] * k, col[1] * k, col[2] * k, layer);
    q(B1, n1, (i + 1) / seg, 0, 0.78);
    q(B0, n0, i / seg, 0, 0.78);
    q(T0, n0, i / seg, 1, 1);
    q(B1, n1, (i + 1) / seg, 0, 0.78);
    q(T0, n0, i / seg, 1, 1);
    q(T1, n1, (i + 1) / seg, 1, 1);
    const C = P(cx, cy + h, cz);
    const nu = Nn(0, 1, 0);
    q(C, nu, 0.5, 0.5, 1);
    q(T1, nu, 0.5, 0.5, 1);
    q(T0, nu, 0.5, 0.5, 1);
  }
}

export function sphereM(
  b: Batch, m: Mat4,
  cx: number, cy: number, cz: number,
  rx: number, ry: number, rz: number,
  col: [number, number, number],
  layer = TEX_SMOOTH,
  sl = 10, st = 7,
  t0 = 0, t1 = 1,
): void {
  const V = (i: number, j: number) => {
    const th = (t0 + (t1 - t0) * j / st) * Math.PI;
    const ph = (i / sl) * PI2;
    const sx = Math.sin(th) * Math.cos(ph);
    const cy_ = Math.cos(th);
    const sz = Math.sin(th) * Math.sin(ph);
    let nx = sx / rx, ny = cy_ / ry, nz = sz / rz;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const x = cx + rx * sx, y = cy + ry * cy_, z = cz + rz * sz;
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
      m[0] * nx + m[4] * ny + m[8] * nz,
      m[1] * nx + m[5] * ny + m[9] * nz,
      m[2] * nx + m[6] * ny + m[10] * nz,
      i / sl,
      j / st,
      0.8 + 0.2 * (cy_ * 0.5 + 0.5),
    ];
  };
  const E = (v: number[]) =>
    b.lv(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], col[0] * v[8], col[1] * v[8], col[2] * v[8], layer);
  for (let j = 0; j < st; j++) {
    for (let i = 0; i < sl; i++) {
      const P00 = V(i, j), P10 = V(i + 1, j), P01 = V(i, j + 1), P11 = V(i + 1, j + 1);
      E(P10); E(P11); E(P01);
      E(P10); E(P01); E(P00);
    }
  }
}

export function quadFX(
  b: Batch,
  x: number, y: number, z: number,
  rx: number, ry: number, rz: number,
  ux: number, uy: number, uz: number,
  sw: number, sh: number,
  r: number, g: number, bl: number, a: number,
): void {
  const ax = rx * sw, ay = ry * sw, az = rz * sw;
  const bx = ux * sh, by = uy * sh, bz = uz * sh;
  b.fv(x - ax - bx, y - ay - by, z - az - bz, 0, 0, r, g, bl, a);
  b.fv(x + ax - bx, y + ay - by, z + az - bz, 1, 0, r, g, bl, a);
  b.fv(x + ax + bx, y + ay + by, z + az + bz, 1, 1, r, g, bl, a);
  b.fv(x - ax - bx, y - ay - by, z - az - bz, 0, 0, r, g, bl, a);
  b.fv(x + ax + bx, y + ay + by, z + az + bz, 1, 1, r, g, bl, a);
  b.fv(x - ax + bx, y - ay + by, z - az + bz, 0, 1, r, g, bl, a);
}

export const PAL = {
  gun: lin([0.24, 0.26, 0.29]),
  gunDark: lin([0.11, 0.12, 0.135]),
  gunSteel: lin([0.52, 0.55, 0.6]),
  gunChrome: lin([0.74, 0.77, 0.82]),
  wood: lin([0.62, 0.36, 0.18]),
  woodDark: lin([0.36, 0.2, 0.1]),
  tan: lin([0.76, 0.65, 0.48]),
  tanDark: lin([0.54, 0.44, 0.32]),
  olive: lin([0.38, 0.44, 0.28]),
  skin: lin([0.78, 0.59, 0.46]),
  skinDark: lin([0.52, 0.37, 0.28]),
  boot: lin([0.12, 0.11, 0.1]),
  glove: lin([0.17, 0.17, 0.18]),
  glass: lin([0.18, 0.36, 0.5]),
  glassGreen: lin([0.18, 0.5, 0.32]),
  brass: lin([0.82, 0.66, 0.28]),
};

export interface HumanRenderInput {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  team: number;
  alive: boolean;
  deathT: number;
  fallDir?: number;
  spin?: number;
  animT: number;
  speedNow: number;
  hitT: number;
  crouch?: number;
  para: number;
  wk: string;
  flashT: number;
  isRemote?: boolean;
  brMode?: boolean;
  colorSeed?: number;
  vx?: number;
  vz?: number;
  onGround?: boolean;
  landT?: number;
  reloading?: boolean;
  reloadP?: number;
  healing?: boolean;
  healP?: number;
  groundDist?: number;
}

/**
 * High-detail articulated tactical operator anatomy renderer with PBR material layers.
 */
export function drawHuman(B: Batch, e: HumanRenderInput, distToCam: number): void {
  if (e.para === 3) return;
  const hiDetail = distToCam < 52;
  const midDetail = distToCam < 120;
  const ct = e.team === TEAM_CT;
  const flash = e.hitT > 0.08;

  let uniform: [number, number, number];
  let vestCol: [number, number, number];
  let helmCol: [number, number, number];
  let accent: [number, number, number];

  if (e.isRemote) {
    uniform = ct ? lin([0.2, 0.34, 0.54]) : lin([0.54, 0.3, 0.18]);
    vestCol = lin([0.16, 0.18, 0.2]);
    helmCol = ct ? lin([0.22, 0.42, 0.72]) : lin([0.75, 0.4, 0.18]);
    accent = lin([0.25, 0.85, 1]);
  } else if (e.brMode) {
    const k = e.colorSeed || 0;
    const schemes: [[number, number, number], [number, number, number], [number, number, number]][] = [
      [[0.28, 0.33, 0.23], [0.19, 0.19, 0.16], [0.22, 0.26, 0.19]],
      [[0.46, 0.38, 0.27], [0.24, 0.2, 0.16], [0.36, 0.3, 0.21]],
      [[0.26, 0.29, 0.35], [0.16, 0.17, 0.2], [0.2, 0.22, 0.27]],
      [[0.46, 0.24, 0.22], [0.19, 0.17, 0.17], [0.26, 0.21, 0.19]],
    ];
    const sc = schemes[Math.abs(k) % schemes.length];
    uniform = lin(sc[0]);
    vestCol = lin(sc[1]);
    helmCol = lin(sc[2]);
    accent = lin([0.88, 0.52, 0.18]);
  } else {
    uniform = ct ? lin([0.18, 0.28, 0.43]) : lin([0.48, 0.35, 0.22]);
    vestCol = ct ? lin([0.14, 0.16, 0.19]) : lin([0.24, 0.2, 0.16]);
    helmCol = ct ? lin([0.16, 0.22, 0.3]) : lin([0.52, 0.2, 0.15]);
    accent = ct ? lin([0.32, 0.65, 1]) : lin([0.95, 0.56, 0.18]);
  }

  const skinCol = flash ? ([1.6, 0.9, 0.8] as [number, number, number]) : (e.team === TEAM_CT ? PAL.skin : PAL.skinDark);
  if (flash) {
    uniform = [1.4, 0.55, 0.45];
    vestCol = [1.2, 0.45, 0.35];
  }

  const pose = solveHumanPose({
    alive: e.alive,
    speedNow: e.speedNow,
    animT: e.animT,
    crouch: e.crouch || 0,
    pitch: e.pitch,
    yaw: e.yaw,
    vx: e.vx,
    vz: e.vz,
    para: e.para,
    onGround: e.onGround,
    landT: e.landT,
    hitT: e.hitT,
    flashT: e.flashT,
    reloading: e.reloading,
    reloadP: e.reloadP,
    healing: e.healing,
    healP: e.healP,
    deathT: e.deathT,
    groundDist: e.groundDist,
    seed: e.colorSeed || 0,
  });

  let root: Mat4 = m4.T(e.x, e.y, e.z);
  if (!e.alive) {
    root = m4.mul(root, m4.T(0, pose.deathRootY, 0));
    root = m4.mul(root, m4.RY(e.fallDir !== undefined ? e.fallDir : e.yaw));
    root = m4.mul(root, m4.RX(pose.deathTiltX));
    if (e.spin) root = m4.mul(root, m4.RZ(pose.deathProg * e.spin * 0.28));
  } else {
    root = m4.mul(root, m4.RY(e.yaw));
    if (e.para === 1) {
      root = m4.mul(root, m4.T(0, 0.85, 0));
      root = m4.mul(root, m4.RX(1.08));
      root = m4.mul(root, m4.T(0, -0.85, 0));
    }
  }

  let pelvisM = m4.mul(root, m4.T(pose.pelvisX, pose.hipY, 0));
  pelvisM = m4.mul(pelvisM, m4.mul(m4.RY(pose.pelvisYaw), m4.mul(m4.RZ(pose.pelvisRoll), m4.RX(pose.pelvisPitch))));
  cylM(B, pelvisM, 0, -0.08, 0, 0.165, 0.115, 0.155, 0.108, 0.18, uniform, TEX_POLYMER, hiDetail ? 12 : 8);
  boxM(B, pelvisM, 0, 0.04, 0, 0.17, 0.032, 0.118, PAL.boot, TEX_POLYMER);
  if (hiDetail) {
    boxM(B, pelvisM, 0, 0.04, -0.122, 0.035, 0.025, 0.012, PAL.gunSteel, TEX_GUNMETAL);
    boxM(B, pelvisM, 0.185, -0.12, 0.01, 0.032, 0.085, 0.05, PAL.glove, TEX_POLYMER);
    boxM(B, pelvisM, 0.19, -0.06, -0.01, 0.022, 0.055, 0.028, PAL.gun, TEX_GUNMETAL);
  }

  // 3-joint articulated legs: Hip (pitch+abduct) -> Knee (bend) -> Ankle (flat stance / toe-off)
  for (const side of [-1, 1]) {
    const lp = side < 0 ? pose.legL : pose.legR;
    let hipM = m4.mul(pelvisM, m4.T(side * 0.105, -0.04, 0));
    hipM = m4.mul(hipM, m4.mul(m4.RZ(lp.hipZ), m4.RX(lp.hipX)));
    cylM(B, hipM, 0, -THIGH_LEN, 0, 0.068, 0.072, 0.088, 0.092, THIGH_LEN, uniform, TEX_POLYMER, hiDetail ? 10 : 7);
    if (hiDetail) {
      boxM(B, hipM, side * 0.078, -0.22, 0, 0.018, 0.075, 0.055, vestCol, TEX_POLYMER);
    }
    let kneeM = m4.mul(hipM, m4.T(0, -THIGH_LEN, 0));
    if (hiDetail) {
      sphereM(B, kneeM, 0, 0, 0, 0.066, 0.062, 0.068, uniform, TEX_POLYMER, 8, 5);
      boxM(B, kneeM, 0, 0, -0.064, 0.048, 0.054, 0.018, vestCol, TEX_GUNMETAL);
    }
    kneeM = m4.mul(kneeM, m4.RX(lp.kneeX));
    cylM(B, kneeM, 0, -SHIN_LEN, 0, 0.048, 0.05, 0.065, 0.07, SHIN_LEN, uniform, TEX_POLYMER, hiDetail ? 10 : 7);
    // Dedicated ankle pivot keeping boot sole squarely planted on ground!
    const ankleM = m4.mul(m4.mul(kneeM, m4.T(0, -SHIN_LEN, 0)), m4.RX(lp.ankleX));
    // Boot cuff, vamp & rubber tread sole (bottom sits cleanly at -0.068m below ankle pivot)
    boxM(B, ankleM, 0, -0.015, -0.032, 0.052, 0.04, 0.105, PAL.boot, TEX_POLYMER);
    boxM(B, ankleM, 0, -0.056, -0.036, 0.055, 0.012, 0.114, PAL.gunDark, TEX_GUNMETAL);
    if (hiDetail) {
      boxM(B, ankleM, 0, 0.024, 0.0, 0.052, 0.032, 0.054, PAL.boot, TEX_POLYMER);
      boxM(B, ankleM, 0, -0.018, -0.115, 0.046, 0.024, 0.024, PAL.boot, TEX_POLYMER); // rounded toe box
    }
  }

  let torsoM = m4.mul(pelvisM, m4.T(0, 0.09 + pose.breath * 0.008, 0));
  torsoM = m4.mul(torsoM, m4.mul(m4.RY(pose.torsoY), m4.mul(m4.RZ(pose.torsoZ), m4.RX(pose.torsoX))));
  cylM(B, torsoM, 0, 0, 0, 0.145, 0.1, 0.165, 0.112, 0.19, uniform, TEX_POLYMER, hiDetail ? 16 : 9);
  cylM(B, torsoM, 0, 0.18, 0, 0.168, 0.112, 0.21 + pose.breath * 0.006, 0.124 + pose.breath * 0.004, 0.26, uniform, TEX_POLYMER, hiDetail ? 16 : 9);
  boxM(B, torsoM, 0, 0.24, 0, 0.175, 0.175, 0.132 + pose.breath * 0.004, vestCol, TEX_CERAKOTE);
  // Tactical belt + plate carrier cummerbund
  cylM(B, torsoM, 0, 0.02, 0, 0.16, 0.118, 0.16, 0.118, 0.045, PAL.gunDark, TEX_POLYMER, hiDetail ? 14 : 8);
  for (const sx of [-1, 1]) {
    boxM(B, torsoM, sx * 0.115, 0.425, 0, 0.036, 0.025, 0.115, vestCol, TEX_POLYMER);
    if (midDetail) {
      sphereM(B, torsoM, sx * 0.22, 0.375, 0, 0.072, 0.075, 0.078, uniform, TEX_POLYMER, 10, 6);
      boxM(B, torsoM, sx * 0.235, 0.37, 0, 0.024, 0.055, 0.055, vestCol, TEX_GUNMETAL);
      boxM(B, torsoM, sx * 0.26, 0.37, 0, 0.005, 0.022, 0.028, accent, TEX_SMOOTH);
    }
  }
  if (hiDetail) {
    for (const px of [-0.095, 0, 0.095]) {
      boxM(B, torsoM, px, 0.16, -0.148, 0.034, 0.068, 0.024, PAL.tanDark, TEX_POLYMER);
      boxM(B, torsoM, px, 0.23, -0.15, 0.028, 0.012, 0.018, PAL.gunDark, TEX_POLYMER);
    }
    boxM(B, torsoM, -0.12, 0.34, -0.145, 0.026, 0.042, 0.018, PAL.gunDark, TEX_GUNMETAL);
    boxM(B, torsoM, -0.125, 0.44, -0.145, 0.006, 0.085, 0.006, PAL.gunDark, TEX_GUNMETAL);
    boxM(B, torsoM, 0.14, 0.02, -0.145, 0.038, 0.045, 0.028, PAL.tanDark, TEX_POLYMER); // hip utility pouch
    boxM(B, torsoM, -0.14, 0.02, -0.145, 0.038, 0.045, 0.028, PAL.gunDark, TEX_POLYMER); // IFAK pouch
    boxM(B, torsoM, 0, 0.25, 0.185, 0.145, 0.18, 0.078, vestCol, TEX_POLYMER);
    boxM(B, torsoM, 0, 0.16, 0.265, 0.11, 0.075, 0.032, PAL.olive, TEX_CERAKOTE);
  }

  let headM = m4.mul(torsoM, m4.T(0, 0.46, 0));
  headM = m4.mul(headM, m4.mul(m4.RY(pose.headY), m4.mul(m4.RZ(pose.headZ), m4.RX(pose.headX))));
  cylM(B, headM, 0, -0.02, 0, 0.056, 0.056, 0.052, 0.052, 0.095, skinCol, TEX_SMOOTH, 12);
  boxM(B, headM, 0, 0.01, 0, 0.075, 0.025, 0.072, vestCol, TEX_POLYMER);
  sphereM(B, headM, 0, 0.155, 0, 0.095, 0.116, 0.105, skinCol, TEX_SMOOTH, hiDetail ? 16 : 10, hiDetail ? 10 : 6);
  if (hiDetail) {
    boxM(B, headM, 0, 0.095, -0.035, 0.055, 0.035, 0.055, skinCol, TEX_SMOOTH);
    boxM(B, headM, 0, 0.14, -0.108, 0.014, 0.026, 0.022, skinCol, TEX_SMOOTH);
    boxM(B, headM, -0.098, 0.145, 0.005, 0.012, 0.026, 0.018, skinCol, TEX_SMOOTH);
    boxM(B, headM, 0.098, 0.145, 0.005, 0.012, 0.026, 0.018, skinCol, TEX_SMOOTH);
    boxM(B, headM, -0.034, 0.17, -0.095, 0.016, 0.008, 0.008, PAL.gunDark, TEX_SMOOTH);
    boxM(B, headM, 0.034, 0.17, -0.095, 0.016, 0.008, 0.008, PAL.gunDark, TEX_SMOOTH);
  }
  sphereM(B, headM, 0, 0.175, 0.01, 0.114, 0.104, 0.122, helmCol, TEX_CERAKOTE, hiDetail ? 16 : 10, hiDetail ? 8 : 6, 0, 0.56);
  if (midDetail) {
    boxM(B, headM, 0, 0.178, -0.098, 0.088, 0.028, 0.028, ct ? PAL.glass : lin([0.1, 0.08, 0.07]), TEX_GLASS);
    boxM(B, headM, 0, 0.178, -0.112, 0.078, 0.019, 0.012, ct ? accent : PAL.gunDark, TEX_GUNMETAL);
  }
  if (hiDetail) {
    boxM(B, headM, 0, 0.23, -0.108, 0.026, 0.028, 0.018, PAL.gunDark, TEX_GUNMETAL); // NVG shroud
    boxM(B, headM, 0, 0.255, -0.125, 0.018, 0.012, 0.02, PAL.gunSteel, TEX_GUNMETAL);
    boxM(B, headM, -0.098, 0.115, -0.02, 0.01, 0.055, 0.014, PAL.glove, TEX_POLYMER);
    boxM(B, headM, 0.098, 0.115, -0.02, 0.01, 0.055, 0.014, PAL.glove, TEX_POLYMER);
    if (!ct && !e.brMode) {
      boxM(B, headM, 0, 0.1, -0.048, 0.076, 0.048, 0.068, vestCol, TEX_POLYMER);
    }
  }

  const aimPitch = e.alive ? clamp(e.pitch, -0.75, 0.75) : 0;
  if (!e.alive) {
    // Relaxed collapsing arms splaying outward naturally onto the ground
    const sp = pose.deathArmSpread;
    for (const sx of [-1, 1]) {
      let aM = m4.mul(torsoM, m4.T(sx * 0.225, 0.365, 0));
      aM = m4.mul(aM, m4.RZ(sx * (0.25 + sp * 0.78)));
      aM = m4.mul(aM, m4.RX(0.18 + sp * 0.12));
      cylM(B, aM, 0, -0.27, 0, 0.048, 0.048, 0.058, 0.058, 0.27, uniform, TEX_POLYMER, 8);
      let fM = m4.mul(aM, m4.T(0, -0.27, 0));
      fM = m4.mul(fM, m4.RX(0.28 + sp * 0.25));
      cylM(B, fM, 0, -0.25, 0, 0.036, 0.036, 0.046, 0.046, 0.25, hiDetail ? skinCol : uniform, TEX_SMOOTH, 8);
      if (hiDetail) sphereM(B, fM, 0, -0.27, 0, 0.042, 0.046, 0.038, PAL.glove, TEX_POLYMER, 6, 4);
    }
  } else if (e.para === 1) {
    for (const sx of [-1, 1]) {
      let aM = m4.mul(torsoM, m4.T(sx * 0.23, 0.37, 0));
      aM = m4.mul(aM, m4.RZ(sx * 1.18));
      aM = m4.mul(aM, m4.RX(0.35));
      cylM(B, aM, 0, -0.27, 0, 0.048, 0.048, 0.058, 0.058, 0.27, uniform, TEX_POLYMER, 8);
      cylM(B, aM, 0, -0.52, 0, 0.038, 0.038, 0.046, 0.046, 0.25, skinCol, TEX_SMOOTH, 8);
      sphereM(B, aM, 0, -0.54, 0, 0.042, 0.046, 0.038, PAL.glove, TEX_POLYMER, 6, 4);
    }
  } else if (e.para === 2) {
    for (const sx of [-1, 1]) {
      let aM = m4.mul(torsoM, m4.T(sx * 0.23, 0.37, 0));
      aM = m4.mul(aM, m4.RZ(sx * 0.35));
      aM = m4.mul(aM, m4.RX(Math.PI - 0.35));
      cylM(B, aM, 0, -0.28, 0, 0.048, 0.048, 0.058, 0.058, 0.28, uniform, TEX_POLYMER, 8);
      cylM(B, aM, 0, -0.54, 0, 0.038, 0.038, 0.046, 0.046, 0.26, skinCol, TEX_SMOOTH, 8);
      sphereM(B, aM, 0, -0.56, 0, 0.042, 0.046, 0.038, PAL.glove, TEX_POLYMER, 6, 4);
    }
    const chM = m4.mul(root, m4.T(0, 3.6, 0));
    const canopyC = ct ? lin([0.2, 0.55, 0.92]) : lin([0.92, 0.42, 0.16]);
    const canopyW = lin([0.92, 0.92, 0.92]);
    for (let i = -2; i <= 2; i++) {
      boxM(B, chM, i * 0.65, 0.28 - Math.abs(i) * 0.14, 0, 0.34, 0.08, 0.95, Math.abs(i) % 2 === 0 ? canopyC : canopyW, TEX_POLYMER);
    }
    for (const sx of [-1.4, -0.6, 0.6, 1.4]) {
      const lm = m4.mul(root, m4.T(sx * 0.5, 2.55, 0));
      boxM(B, m4.mul(lm, m4.RZ(sx * -0.24)), 0, 0, 0, 0.012, 1.15, 0.012, PAL.gunDark, TEX_GUNMETAL);
    }
  } else if (e.healing && pose.healAmt > 0.08) {
    // Third-person First Aid Kit healing pose: both gloved hands at chest wrapping bandage
    const wrap = Math.sin((e.healP || 0.5) * Math.PI * 8);
    // Left arm bends across chest holding white/red-cross kit steady
    let laM = m4.mul(torsoM, m4.T(-0.215, 0.365, 0));
    laM = m4.mul(laM, m4.mul(m4.RX(0.72), m4.RZ(0.32)));
    cylM(B, laM, 0, -0.27, 0, 0.048, 0.048, 0.06, 0.06, 0.27, uniform, TEX_POLYMER, hiDetail ? 10 : 7);
    let lForeM = m4.mul(laM, m4.T(0, -0.27, 0));
    lForeM = m4.mul(lForeM, m4.mul(m4.RX(1.22), m4.RZ(0.45)));
    cylM(B, lForeM, 0, -0.23, 0, 0.036, 0.036, 0.046, 0.046, 0.23, hiDetail ? skinCol : uniform, TEX_SMOOTH, hiDetail ? 10 : 7);
    if (hiDetail) sphereM(B, lForeM, 0, -0.24, 0, 0.042, 0.045, 0.038, PAL.glove, TEX_POLYMER, 7, 5);
    // Right arm sweeps across wrapping sterile bandage over left forearm
    let raM = m4.mul(torsoM, m4.T(0.215, 0.365, 0));
    raM = m4.mul(raM, m4.mul(m4.RX(0.78 + wrap * 0.08), m4.RZ(-0.34 - wrap * 0.06)));
    cylM(B, raM, 0, -0.27, 0, 0.048, 0.048, 0.06, 0.06, 0.27, uniform, TEX_POLYMER, hiDetail ? 10 : 7);
    let rForeM = m4.mul(raM, m4.T(0, -0.27, 0));
    rForeM = m4.mul(rForeM, m4.mul(m4.RX(1.18 + wrap * 0.14), m4.RZ(-0.52 + wrap * 0.16)));
    cylM(B, rForeM, 0, -0.23, 0, 0.036, 0.036, 0.046, 0.046, 0.23, hiDetail ? skinCol : uniform, TEX_SMOOTH, hiDetail ? 10 : 7);
    if (hiDetail) sphereM(B, rForeM, 0, -0.24, 0, 0.042, 0.045, 0.038, PAL.glove, TEX_POLYMER, 7, 5);
    // Compact white/olive First Aid Kit held in front of chest with red cross
    const kitM = m4.mul(torsoM, m4.T(-0.02, 0.20, -0.28));
    boxM(B, kitM, 0, 0, 0, 0.12, 0.065, 0.085, lin([0.92, 0.92, 0.90]), TEX_POLYMER);
    boxM(B, kitM, 0, 0.005, -0.088, 0.016, 0.042, 0.006, lin([0.86, 0.14, 0.14]), TEX_SMOOTH);
    boxM(B, kitM, 0, 0.005, -0.088, 0.044, 0.015, 0.006, lin([0.86, 0.14, 0.14]), TEX_SMOOTH);
    // Subtle gauze strip wrap
    boxM(B, kitM, 0.03 + wrap * 0.025, 0.08, 0.02, 0.045, 0.018, 0.022, lin([0.95, 0.95, 0.92]), TEX_SMOOTH);
  } else {
    const w = WEAPONS[e.wk] || WEAPONS.ak;
    const carryTilt = -pose.sprintCarry * 0.46 - pose.reloadDip * 0.30;
    const carryYaw = pose.sprintCarry * 0.52 + pose.reloadDip * 0.18;
    const armPump = pose.sprintCarry * Math.sin(e.animT) * 0.10;
    const recoilKick = pose.armRecoil * 0.10;

    // Natural tucked right trigger-arm (elbow down against ribs, hand locked to pistol grip)
    let raM = m4.mul(torsoM, m4.T(0.215, 0.365, recoilKick * 0.22));
    raM = m4.mul(raM, m4.RX(0.76 + aimPitch * 0.75 + carryTilt * 0.65 + recoilKick + armPump));
    raM = m4.mul(raM, m4.RZ(-0.18 - pose.sprintCarry * 0.12));
    cylM(B, raM, 0, -0.27, 0, 0.048, 0.048, 0.06, 0.06, 0.27, uniform, TEX_POLYMER, hiDetail ? 12 : 8);
    let rForeM = m4.mul(raM, m4.T(0, -0.27, 0));
    if (hiDetail) sphereM(B, rForeM, 0, 0.01, 0.018, 0.044, 0.048, 0.042, PAL.gunDark, TEX_POLYMER, 8, 5); // elbow pad
    rForeM = m4.mul(rForeM, m4.RX(0.98 + aimPitch * 0.25 + pose.sprintCarry * 0.18));
    rForeM = m4.mul(rForeM, m4.RZ(-0.22));
    cylM(B, rForeM, 0, -0.24, 0, 0.036, 0.036, 0.046, 0.046, 0.24, hiDetail ? skinCol : uniform, TEX_SMOOTH, hiDetail ? 12 : 8);
    if (hiDetail) sphereM(B, rForeM, 0, -0.25, 0, 0.042, 0.046, 0.038, PAL.glove, TEX_POLYMER, 8, 6);

    // Natural left support-arm (elbow bent, forearm cradling rifle handguard)
    let laM = m4.mul(torsoM, m4.T(-0.215, 0.365, 0));
    laM = m4.mul(laM, m4.RX(0.84 + aimPitch * 0.72 + carryTilt * 0.65 - pose.reloadDip * 0.34 - armPump));
    laM = m4.mul(laM, m4.RZ(0.46 + pose.reloadDip * 0.2));
    cylM(B, laM, 0, -0.27, 0, 0.048, 0.048, 0.06, 0.06, 0.27, uniform, TEX_POLYMER, hiDetail ? 12 : 8);
    let lForeM = m4.mul(laM, m4.T(0, -0.27, 0));
    if (hiDetail) sphereM(B, lForeM, 0, 0.01, 0.018, 0.044, 0.048, 0.042, PAL.gunDark, TEX_POLYMER, 8, 5); // elbow pad
    lForeM = m4.mul(lForeM, m4.RX(0.86 + aimPitch * 0.2 + pose.reloadDip * 0.42));
    lForeM = m4.mul(lForeM, m4.RZ(0.32));
    cylM(B, lForeM, 0, -0.25, 0, 0.036, 0.036, 0.046, 0.046, 0.25, hiDetail ? skinCol : uniform, TEX_SMOOTH, hiDetail ? 12 : 8);
    if (hiDetail) sphereM(B, lForeM, 0, -0.26, 0, 0.042, 0.046, 0.038, PAL.glove, TEX_POLYMER, 8, 6);

    // Shouldered cheek-weld rifle anchor resting cleanly inside right shoulder pocket
    let gM = m4.mul(torsoM, m4.T(0.115 - pose.sprintCarry * 0.06, 0.335 - pose.reloadDip * 0.08 - pose.sprintCarry * 0.06, -0.14 + recoilKick * 0.38));
    gM = m4.mul(gM, m4.mul(m4.RY(carryYaw), m4.RX(aimPitch + carryTilt + recoilKick)));
    const isKnife = !!w.melee;
    const isPistol = w.slot === 2;
    const isSniper = !!w.scope;
    const bodyLayer = e.wk === 'ak' ? TEX_WALNUT : e.wk === 'scar' ? TEX_POLYMER : e.wk === 'awp' || e.wk === 'awm' ? TEX_CERAKOTE : TEX_GUNMETAL;
    const bodyCol = e.wk === 'ak' ? PAL.wood : e.wk === 'scar' ? PAL.tan : e.wk === 'awp' || e.wk === 'awm' ? PAL.olive : PAL.gun;
    if (isKnife) {
      boxM(B, gM, 0, -0.02, -0.12, 0.012, 0.016, 0.09, PAL.gunDark, TEX_POLYMER);
      boxM(B, gM, 0, -0.015, -0.26, 0.006, 0.018, 0.1, PAL.gunChrome, TEX_GUNMETAL);
    } else if (isPistol) {
      boxM(B, gM, 0, 0.02, -0.14, 0.018, 0.028, 0.11, PAL.gun, TEX_GUNMETAL);
      boxM(B, gM, 0, -0.035, -0.08, 0.016, 0.045, 0.025, PAL.gunDark, TEX_POLYMER);
    } else {
      const len = isSniper ? 0.56 : e.wk === 'smg' ? 0.28 : 0.42;
      boxM(B, gM, 0, 0.02, -len * 0.42, 0.026, 0.038, len * 0.42, bodyCol, bodyLayer);
      boxM(B, gM, 0, 0.035, -len * 0.85, 0.014, 0.014, len * 0.42, PAL.gunDark, TEX_GUNMETAL);
      boxM(B, gM, 0, -0.055, -0.16, 0.018, 0.075, 0.032, PAL.gunDark, TEX_POLYMER);
      boxM(B, gM, 0, 0.015, 0.12, 0.022, 0.042, 0.12, bodyCol, bodyLayer);
      if (isSniper) {
        cylM(B, m4.mul(gM, m4.RX(-Math.PI / 2)), 0, 0.08, -0.18, 0.022, 0.022, 0.022, 0.022, 0.24, PAL.gunDark, TEX_GUNMETAL, 10);
      }
      if (e.flashT > 0) {
        const fm = m4.mul(gM, m4.T(0, 0.035, -len * 1.32));
        sphereM(B, fm, 0, 0, 0, 0.08, 0.08, 0.11, [4, 2.8, 0.9], TEX_SMOOTH, 6, 4);
      }
    }
  }
}

export interface VehicleState {
  id: number;
  kind: 'jeep' | 'buggy';
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  steer: number;
  pitch: number;
  roll: number;
  wSpin: number;
  hp: number;
  maxHp: number;
  occ: unknown;
}

export function drawVehicle(B: Batch, v: VehicleState): void {
  const M = m4.mul(
    m4.T(v.x, v.y, v.z),
    m4.mul(m4.RY(v.yaw), m4.mul(m4.RX(v.pitch), m4.RZ(v.roll))),
  );
  const dead = v.hp <= 0;
  const bodyC = dead
    ? lin([0.16, 0.16, 0.16])
    : v.kind === 'jeep'
      ? lin([0.28, 0.35, 0.22])
      : lin([0.82, 0.48, 0.18]);
  const bodyLayer = v.kind === 'jeep' ? TEX_CERAKOTE : TEX_GUNMETAL;
  const trimC = lin([0.12, 0.13, 0.15]);
  const glass = lin([0.16, 0.28, 0.4]);
  const tireC = lin([0.07, 0.07, 0.08]);
  const rimC = lin([0.62, 0.65, 0.7]);
  const hl: [number, number, number] = dead ? trimC : [2.4, 2.15, 1.55];

  for (const [wx, wz, front] of [
    [-0.98, -1.25, 1],
    [0.98, -1.25, 1],
    [-0.98, 1.2, 0],
    [0.98, 1.2, 0],
  ]) {
    let WM = m4.mul(M, m4.T(wx, 0.38, wz));
    if (front) WM = m4.mul(WM, m4.RY(v.steer));
    WM = m4.mul(WM, m4.mul(m4.RX(v.wSpin), m4.RZ(Math.PI / 2)));
    cylM(B, WM, 0, -0.22, 0, 0.4, 0.4, 0.4, 0.4, 0.44, tireC, TEX_POLYMER, 20);
    cylM(B, WM, 0, -0.235, 0, 0.22, 0.22, 0.22, 0.22, 0.47, rimC, TEX_GUNMETAL, 14);
    cylM(B, WM, 0, -0.245, 0, 0.08, 0.08, 0.08, 0.08, 0.49, trimC, TEX_GUNMETAL, 10);
    // Wheel spokes for crisp spinning motion
    for (let s = 0; s < 3; s++) {
      boxM(B, m4.mul(WM, m4.RY(s * Math.PI / 3)), 0, 0, 0, 0.36, 0.46, 0.04, rimC, TEX_GUNMETAL);
    }
  }

  if (v.kind === 'jeep') {
    boxM(B, M, 0, 0.62, 0, 0.96, 0.26, 1.88, bodyC, bodyLayer);
    boxM(B, M, 0, 0.4, 0, 0.78, 0.12, 1.75, trimC, TEX_GUNMETAL);
    for (const sx of [-0.94, 0.94]) {
      boxM(B, M, sx, 0.84, -1.25, 0.18, 0.06, 0.48, trimC, TEX_POLYMER);
      boxM(B, M, sx, 0.84, 1.2, 0.18, 0.06, 0.48, trimC, TEX_POLYMER);
      // Side mirrors + door handles
      boxM(B, M, sx * 1.07, 1.28, -0.45, 0.12, 0.08, 0.05, trimC, TEX_GUNMETAL);
      boxM(B, M, sx * 1.03, 0.95, 0.15, 0.03, 0.03, 0.14, rimC, TEX_GUNMETAL);
    }
    // Engine hood + vented scoop + slatted front grille
    boxM(B, M, 0, 0.96, -1.1, 0.88, 0.14, 0.74, bodyC, bodyLayer);
    boxM(B, M, 0, 1.11, -1.08, 0.38, 0.03, 0.38, trimC, TEX_GUNMETAL);
    for (let g = -3; g <= 3; g++) {
      boxM(B, M, g * 0.11, 0.84, -1.89, 0.025, 0.16, 0.03, trimC, TEX_GUNMETAL);
    }
    // Cabin & tinted windshield
    boxM(B, M, 0, 1.34, 0.45, 0.86, 0.42, 1.15, bodyC, bodyLayer);
    boxM(B, M, 0, 1.38, -0.72, 0.78, 0.34, 0.04, glass, TEX_GLASS);
    boxM(B, M, 0, 1.4, 1.62, 0.66, 0.26, 0.04, glass, TEX_GLASS);
    for (const sx of [-0.88, 0.88]) {
      boxM(B, M, sx, 1.42, 0.45, 0.03, 0.24, 0.82, glass, TEX_GLASS);
    }
    // Roof rack bars + front bullbar + exhaust pipe
    boxM(B, M, 0, 1.79, 0.45, 0.86, 0.06, 1.14, trimC, TEX_POLYMER);
    for (const rz of [-0.35, 0.45, 1.25]) boxM(B, M, 0, 1.88, rz, 0.82, 0.03, 0.04, rimC, TEX_GUNMETAL);
    for (const sx of [-0.78, 0.78]) boxM(B, M, sx, 1.88, 0.45, 0.035, 0.035, 0.88, rimC, TEX_GUNMETAL);
    boxM(B, M, 0, 0.5, -1.96, 0.94, 0.1, 0.09, trimC, TEX_GUNMETAL);
    boxM(B, M, 0, 0.78, -2.0, 0.46, 0.2, 0.04, trimC, TEX_GUNMETAL); // bullbar hoop
    cylM(B, m4.mul(M, m4.mul(m4.T(0.62, 0.34, 1.98), m4.RX(Math.PI / 2))), 0, 0, 0, 0.06, 0.06, 0.06, 0.06, 0.26, rimC, TEX_GUNMETAL, 10);
    // Spare tire mounted on rear tailgate
    const SM = m4.mul(M, m4.mul(m4.T(0, 1.08, 1.98), m4.RX(Math.PI / 2)));
    cylM(B, SM, 0, -0.14, 0, 0.38, 0.38, 0.38, 0.38, 0.28, tireC, TEX_POLYMER, 16);
    cylM(B, SM, 0, -0.15, 0, 0.2, 0.2, 0.2, 0.2, 0.3, rimC, TEX_GUNMETAL, 12);
    // Headlights + rear taillights + license plate
    for (const sx of [-0.62, 0.62]) boxM(B, M, sx, 0.84, -1.89, 0.18, 0.09, 0.04, hl, TEX_GLASS);
    for (const sx of [-0.65, 0.65]) boxM(B, M, sx, 0.82, 1.9, 0.16, 0.08, 0.03, dead ? trimC : [2.0, 0.22, 0.15], TEX_GLASS);
    boxM(B, M, 0, 0.56, 1.91, 0.24, 0.09, 0.02, lin([0.9, 0.86, 0.72]), TEX_SMOOTH);
  } else {
    boxM(B, M, 0, 0.52, 0, 0.84, 0.18, 1.74, bodyC, bodyLayer);
    boxM(B, M, 0, 0.78, -1.05, 0.64, 0.11, 0.58, bodyC, bodyLayer);
    boxM(B, M, 0, 0.84, 0.96, 0.7, 0.24, 0.64, trimC, TEX_GUNMETAL);
    // Rear wing spoiler + exhaust headers
    boxM(B, M, 0, 1.38, 1.56, 0.88, 0.04, 0.22, bodyC, bodyLayer);
    for (const sx of [-0.46, 0.46]) boxM(B, M, sx, 1.15, 1.52, 0.03, 0.22, 0.1, trimC, TEX_GUNMETAL);
    for (const sx of [-0.34, 0.34]) {
      boxM(B, M, sx, 0.85, 0.18, 0.22, 0.28, 0.08, trimC, TEX_POLYMER);
      boxM(B, M, sx, 0.68, -0.05, 0.22, 0.08, 0.24, trimC, TEX_POLYMER);
      cylM(B, m4.mul(M, m4.mul(m4.T(sx * 1.1, 0.62, 1.66), m4.RX(Math.PI / 2))), 0, 0, 0, 0.055, 0.055, 0.055, 0.055, 0.28, rimC, TEX_GUNMETAL, 10);
    }
    // Steering wheel inside buggy cockpit
    cylM(B, m4.mul(M, m4.mul(m4.T(-0.34, 0.98, -0.52), m4.RX(0.9))), 0, 0, 0, 0.14, 0.14, 0.14, 0.14, 0.03, trimC, TEX_POLYMER, 12);
    // Tubular roll cage
    for (const sx of [-0.75, 0.75]) {
      boxM(B, M, sx, 1.2, 0.1, 0.05, 0.48, 0.05, trimC, TEX_GUNMETAL);
      boxM(B, M, sx, 1.12, -0.55, 0.05, 0.42, 0.05, trimC, TEX_GUNMETAL);
      boxM(B, M, sx, 1.58, 0.12, 0.05, 0.05, 0.82, bodyC, bodyLayer);
      boxM(B, M, sx, 0.76, -1.74, 0.14, 0.08, 0.04, hl, TEX_GLASS);
    }
    boxM(B, M, 0, 1.58, 0.12, 0.76, 0.05, 0.05, bodyC, bodyLayer);
    boxM(B, M, 0, 1.58, -0.5, 0.76, 0.05, 0.05, bodyC, bodyLayer);
  }
}

export function drawAirplane(
  B: Batch,
  pl: { on: boolean; x: number; y: number; z: number; yaw: number },
  time: number,
): void {
  if (!pl.on) return;
  const M = m4.mul(m4.T(pl.x, pl.y, pl.z), m4.RY(pl.yaw));
  const fus = lin([0.74, 0.77, 0.79]);
  const wing = lin([0.62, 0.66, 0.68]);
  const stripe = lin([0.92, 0.56, 0.16]);
  const prop = lin([0.16, 0.18, 0.2]);

  cylM(B, m4.mul(M, m4.mul(m4.T(0, 0, 12.5), m4.RX(-Math.PI / 2))), 0, 0, 0, 1.9, 1.9, 2.2, 2.2, 25, fus, TEX_CERAKOTE, 20);
  sphereM(B, M, 0, 0, -12.5, 1.9, 1.85, 4.4, fus, TEX_CERAKOTE, 16, 10);
  sphereM(B, M, 0, 0.2, 12.5, 1.85, 1.7, 3.8, fus, TEX_CERAKOTE, 14, 8);
  boxM(B, M, 0, 0.78, -13.9, 1.38, 0.48, 1.0, PAL.glass, TEX_GLASS);
  // Cockpit frame mullions + dorsal comm antennas
  boxM(B, M, 0, 0.78, -14.92, 0.08, 0.52, 0.08, prop, TEX_GUNMETAL);
  boxM(B, M, 0, 2.25, -4.5, 0.08, 0.65, 0.35, prop, TEX_GUNMETAL);
  boxM(B, M, 0, 2.2, 3.2, 0.08, 0.52, 0.28, prop, TEX_GUNMETAL);
  // Swept military transport wing + racing stripe + winglets + nav lights
  boxM(B, M, 0, 0.7, -0.8, 15.8, 0.22, 2.35, wing, TEX_CERAKOTE);
  boxM(B, M, 0, 0.71, -0.8, 15.9, 0.24, 0.36, stripe, TEX_CERAKOTE);
  boxM(B, M, -15.8, 1.15, -0.4, 0.22, 0.9, 0.9, stripe, TEX_CERAKOTE);
  boxM(B, M, 15.8, 1.15, -0.4, 0.22, 0.9, 0.9, stripe, TEX_CERAKOTE);
  boxM(B, M, -15.95, 1.55, -0.4, 0.14, 0.14, 0.14, [2.6, 0.2, 0.2], TEX_SMOOTH); // port red nav
  boxM(B, M, 15.95, 1.55, -0.4, 0.14, 0.14, 0.14, [0.2, 2.6, 0.4], TEX_SMOOTH); // starboard green nav
  // Rear stabilizer & vertical tail fin
  boxM(B, M, 0, 0.9, 12.8, 5.8, 0.18, 1.35, wing, TEX_CERAKOTE);
  boxM(B, M, 0, 3.6, 12.8, 0.2, 2.8, 1.65, stripe, TEX_CERAKOTE);
  for (const sx of [-7.4, -3.8, 3.8, 7.4]) {
    cylM(B, m4.mul(M, m4.mul(m4.T(sx, 0.35, -0.7), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.56, 0.56, 0.56, 0.56, 3.1, prop, TEX_GUNMETAL, 14);
    sphereM(B, M, sx, 0.35, -3.9, 0.34, 0.34, 0.52, fus, TEX_GUNMETAL, 10, 6);
    const PM = m4.mul(M, m4.mul(m4.T(sx, 0.35, -3.85), m4.RZ(time * 26)));
    for (let b = 0; b < 3; b++) {
      boxM(B, m4.mul(PM, m4.RZ((b * Math.PI * 2) / 3)), 0, 0.85, 0, 0.11, 0.85, 0.04, prop, TEX_GUNMETAL);
    }
  }
}

export interface ViewModelInput {
  wk: string;
  bob: number;
  speedNow: number;
  ads: number;
  kick: number;
  swapT: number;
  reloading: boolean;
  reloadT: number;
  reloadDur: number;
  optic: number;
  slash: number;
  scopeLvl: number;
  sprint: number;
  healing?: boolean;
  healP?: number; // 0..1 medkit healing progress
  time?: number;
}

/** Exact point-to-point cylinder aligned from (x0,y0,z0) radius r0 to (x1,y1,z1) radius r1 in frame M. */
function sleeveBetween(
  B: Batch,
  M: Mat4,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  r0: number, r1: number,
  col: [number, number, number],
  layer = TEX_CERAKOTE,
  seg = 14,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz) || 0.01;
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;
  const rx = Math.abs(uy) > 0.9 ? 1 : 0;
  const ry = Math.abs(uy) > 0.9 ? 0 : 1;
  let xx = -uz * ry;
  let xy = uz * rx;
  let xz = ux * ry - uy * rx;
  const xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl;
  xy /= xl;
  xz /= xl;
  const zx = xy * uz - xz * uy;
  const zy = xz * ux - xx * uz;
  const zz = xx * uy - xy * ux;
  const lm: Mat4 = [
    xx, xy, xz, 0,
    ux, uy, uz, 0,
    zx, zy, zz, 0,
    x0, y0, z0, 1,
  ];
  cylM(B, m4.mul(M, lm), 0, 0, 0, r0, r0, r1, r1, len, col, layer, seg);
}

/**
 * High-detail 4-stage PUBG-style 3D First Aid Kit viewmodel animation:
 * - Hard-shell olive/medical-white case with chamfered lid, twin latches, handle & red cross emblem
 * - Hinged lid pops open revealing sterile gauze roll, scissors & pulsing bio-heal ampoule
 * - Left gloved forearm holds kit steady while right gloved hand wraps white sterile gauze directly around wrist
 */
function drawMedkitViewModel(B: Batch, vm: ViewModelInput): void {
  const mt = solveMedkitTimeline(vm.healP ?? 0);
  if (mt.kitLift <= 0.01) return;

  const moving = clamp(vm.speedNow / 5.3, 0, 1);
  const bx = Math.sin(vm.bob * 0.5) * 0.006 * moving;
  const by = Math.abs(Math.sin(vm.bob)) * 0.007 * moving;
  const breath = Math.sin((vm.time || 0) * 2.2) * 0.004;

  const white = lin([0.92, 0.91, 0.88]);
  const whiteDim = lin([0.74, 0.75, 0.72]);
  const caseOlive = lin([0.28, 0.34, 0.25]);
  const crossRed = lin([0.88, 0.14, 0.14]);
  const trayDark = lin([0.16, 0.17, 0.18]);
  const gauzeCol = lin([0.96, 0.95, 0.92]);
  const bioGlow: [number, number, number] = [0.22 + mt.ampoulePulse * 0.45, 0.95 + mt.ampoulePulse * 1.15, 0.52 + mt.ampoulePulse * 0.55];

  // Kit rises from bottom-center into comfortable chest inspection position
  const kx = -0.055 + bx;
  const ky = lerp(-0.34, -0.145, mt.kitLift) + by + breath;
  const kz = lerp(-0.26, -0.34, mt.kitLift);
  let K = m4.T(kx, ky, kz);
  K = m4.mul(K, m4.RY(0.24 - mt.wrapEnv * 0.06));
  K = m4.mul(K, m4.RX(lerp(0.65, 0.32, mt.kitLift)));
  K = m4.mul(K, m4.RZ(-0.08 + Math.sin(mt.wrapPhase * Math.PI * 4) * 0.015 * mt.wrapEnv));

  // Hard-shell bottom base + chamfered rubber corner bumpers + carry handle
  boxM(B, K, 0, -0.018, 0, 0.095, 0.022, 0.072, white, TEX_POLYMER, 2);
  boxM(B, K, 0, -0.002, 0, 0.090, 0.008, 0.067, trayDark, TEX_POLYMER);
  // Subtle recessed interior walls
  boxM(B, K, 0, 0.008, -0.066, 0.094, 0.012, 0.006, whiteDim, TEX_POLYMER);
  boxM(B, K, 0, 0.008, 0.066, 0.094, 0.012, 0.006, whiteDim, TEX_POLYMER);
  boxM(B, K, -0.089, 0.008, 0, 0.006, 0.012, 0.066, whiteDim, TEX_POLYMER);
  boxM(B, K, 0.089, 0.008, 0, 0.006, 0.012, 0.066, whiteDim, TEX_POLYMER);
  // Olive protective corner bumpers
  for (const sx of [-0.092, 0.092]) {
    for (const sz of [-0.068, 0.068]) {
      boxM(B, K, sx, -0.012, sz, 0.012, 0.028, 0.012, caseOlive, TEX_CERAKOTE);
    }
  }
  // Front metallic twin snap latches & red cross emblem on front lip
  for (const lx of [-0.048, 0.048]) {
    boxM(B, K, lx, 0.002, 0.076, 0.012, 0.016, 0.006, PAL.gunSteel, TEX_GUNMETAL);
  }
  boxM(B, K, 0, -0.015, 0.074, 0.006, 0.016, 0.003, crossRed, TEX_SMOOTH);
  boxM(B, K, 0, -0.015, 0.074, 0.016, 0.006, 0.003, crossRed, TEX_SMOOTH);
  // Carry handle loop on front edge
  boxM(B, K, 0, -0.016, 0.089, 0.032, 0.005, 0.005, PAL.gunDark, TEX_POLYMER);
  for (const hx of [-0.028, 0.028]) boxM(B, K, hx, -0.016, 0.080, 0.005, 0.005, 0.010, PAL.gunDark, TEX_POLYMER);

  // Interior medical supplies visible when lid pops open!
  // 1) Sterile white rolled gauze cylinder (slightly shrinks/shifts during bandage wrap)
  const rollShift = mt.wrapEnv * 0.022;
  cylM(B, m4.mul(K, m4.mul(m4.T(-0.042, 0.016 + rollShift, -0.01), m4.RZ(Math.PI / 2))), 0, -0.024, 0, 0.019, 0.019, 0.019, 0.019, 0.048, gauzeCol, TEX_SMOOTH, 16);
  // 2) Protective foam divider strip
  boxM(B, K, 0.005, 0.008, 0, 0.004, 0.014, 0.06, PAL.gunDark, TEX_POLYMER);
  // 3) Stainless steel medical scissors / hemostat
  boxM(B, m4.mul(K, m4.mul(m4.T(0.032, 0.012, -0.018), m4.RY(0.28))), 0, 0, 0, 0.005, 0.003, 0.036, PAL.gunChrome, TEX_GUNMETAL);
  boxM(B, m4.mul(K, m4.mul(m4.T(0.042, 0.012, -0.018), m4.RY(-0.22))), 0, 0, 0, 0.005, 0.003, 0.036, PAL.gunChrome, TEX_GUNMETAL);
  // 4) Emerald bio-heal glass ampoule / injector syringe (pulses warmly near completion)
  cylM(B, m4.mul(K, m4.mul(m4.T(0.056, 0.015, 0.024), m4.RZ(Math.PI / 2))), 0, -0.022, 0, 0.009, 0.009, 0.009, 0.009, 0.044, bioGlow, TEX_GLASS, 14);
  boxM(B, K, 0.026, 0.015, 0.024, 0.006, 0.006, 0.006, PAL.gunSteel, TEX_GUNMETAL);

  // Hinged Top Lid (pivots cleanly at back edge z = -0.070, opening UP & BACK away from view!)
  const hingeM = m4.mul(K, m4.T(0, 0.014, -0.070));
  const lidM = m4.mul(hingeM, m4.RX(-mt.lidOpen * 1.92)); // positive -X tilts back-up
  boxM(B, lidM, 0, 0.009, 0.070, 0.095, 0.012, 0.072, white, TEX_POLYMER, 2);
  boxM(B, lidM, 0, 0.022, 0.070, 0.076, 0.003, 0.052, caseOlive, TEX_CERAKOTE);
  // Raised crisp Red Cross emblem centered on top lid
  boxM(B, lidM, 0, 0.026, 0.070, 0.010, 0.003, 0.032, crossRed, TEX_SMOOTH);
  boxM(B, lidM, 0, 0.026, 0.070, 0.032, 0.003, 0.010, crossRed, TEX_SMOOTH);
  // Metallic hinge barrel knuckles
  for (const hx of [-0.055, 0, 0.055]) {
    cylM(B, m4.mul(hingeM, m4.mul(m4.T(hx, 0, 0), m4.RZ(Math.PI / 2))), 0, -0.012, 0, 0.006, 0.006, 0.006, 0.006, 0.024, PAL.gunSteel, TEX_GUNMETAL, 10);
  }

  // Left gloved hand holding First Aid Kit steady on left edge (attached seamlessly to shoulder sleeve)
  const lHandX = -0.105;
  const lHandY = -0.005;
  const lHandZ = 0.018;
  const LHM = m4.mul(K, m4.T(lHandX, lHandY, lHandZ));
  boxM(B, LHM, 0, 0, 0, 0.025, 0.027, 0.040, PAL.glove, TEX_POLYMER, 2);
  boxM(B, LHM, 0.016, 0.018, -0.006, 0.014, 0.008, 0.028, PAL.glove, TEX_POLYMER);
  const lWrist: [number, number, number] = [lHandX - 0.006, lHandY - 0.004, lHandZ + 0.032];
  const lElbow: [number, number, number] = [-0.29, -0.21, 0.25];
  sleeveBetween(B, K, lWrist[0], lWrist[1], lWrist[2], lElbow[0], lElbow[1], lElbow[2], 0.030, 0.046, PAL.olive, TEX_CERAKOTE, 14);
  // Dark ribbed tactical glove cuff sealing wrist joint
  const cuffEndX = lerp(lWrist[0], lElbow[0], 0.14);
  const cuffEndY = lerp(lWrist[1], lElbow[1], 0.14);
  const cuffEndZ = lerp(lWrist[2], lElbow[2], 0.14);
  sleeveBetween(B, K, lWrist[0], lWrist[1], lWrist[2], cuffEndX, cuffEndY, cuffEndZ, 0.032, 0.033, PAL.gunDark, TEX_POLYMER, 14);

  // Coaxial sterile bandage target anchor centered right along left forearm sleeve!
  const bAt = (t: number): [number, number, number] => [
    lerp(lWrist[0], lElbow[0], t),
    lerp(lWrist[1], lElbow[1], t),
    lerp(lWrist[2], lElbow[2], t),
  ];
  const bCenter = bAt(0.28);

  // Bandage wrapping animation orbiting tightly around the left forearm anchor
  const loopAng = mt.wrapPhase * Math.PI * 4; // 2 clean full wrapping loops
  const wrapX = lerp(0.115, bCenter[0] + 0.042 + Math.cos(loopAng) * 0.056, mt.wrapEnv);
  const wrapY = lerp(-0.042, bCenter[1] + 0.025 + Math.sin(loopAng) * 0.042, mt.wrapEnv);
  const wrapZ = lerp(0.058, bCenter[2] + Math.sin(loopAng) * 0.026, mt.wrapEnv);

  // Growing clean white bandage wrap coiled coaxially around the left forearm
  if (mt.wrapEnv > 0.05) {
    const wraps = Math.max(1, Math.round(1 + mt.wrapPhase * 2));
    for (let w = 0; w < wraps; w++) {
      const p0 = bAt(0.16 + w * 0.09);
      const p1 = bAt(0.24 + w * 0.09);
      const r = 0.036 + w * 0.0015;
      sleeveBetween(B, K, p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], r, r, gauzeCol, TEX_SMOOTH, 14);
    }
    // Live taut gauze ribbon stretched from coiled forearm directly to right gloved hand!
    const anchor = bAt(0.22 + mt.wrapPhase * 0.14);
    sleeveBetween(B, K, anchor[0], anchor[1], anchor[2], wrapX - 0.012, wrapY - 0.005, wrapZ - 0.01, 0.007, 0.007, gauzeCol, TEX_SMOOTH, 8);
  }

  // Right gloved hand gripping gauze roll & seamlessly connected to right shoulder sleeve
  let RHM = m4.mul(K, m4.T(wrapX, wrapY, wrapZ));
  RHM = m4.mul(RHM, m4.mul(m4.RZ(0.28 - Math.sin(loopAng) * 0.18), m4.RX(-0.18 + Math.cos(loopAng) * 0.12)));
  boxM(B, RHM, 0, 0, 0, 0.026, 0.028, 0.042, PAL.glove, TEX_POLYMER, 2);
  boxM(B, RHM, 0.006, 0.017, -0.008, 0.020, 0.006, 0.016, PAL.gunDark, TEX_GUNMETAL);
  if (mt.wrapEnv > 0.08) {
    cylM(B, m4.mul(RHM, m4.mul(m4.T(-0.024, -0.006, -0.016), m4.RZ(Math.PI / 2))), 0, -0.016, 0, 0.015, 0.015, 0.015, 0.015, 0.034, gauzeCol, TEX_SMOOTH, 12);
  }
  const rWrist: [number, number, number] = [wrapX + 0.010, wrapY - 0.006, wrapZ + 0.032];
  const rElbow: [number, number, number] = [0.27, -0.22, 0.27];
  sleeveBetween(B, K, rWrist[0], rWrist[1], rWrist[2], rElbow[0], rElbow[1], rElbow[2], 0.031, 0.047, PAL.olive, TEX_CERAKOTE, 14);
  sleeveBetween(B, K, rWrist[0], rWrist[1], rWrist[2], lerp(rWrist[0], rElbow[0], 0.14), lerp(rWrist[1], rElbow[1], 0.14), lerp(rWrist[2], rElbow[2], 0.14), 0.033, 0.034, PAL.gunDark, TEX_POLYMER, 14);
}

/**
 * High-detail PUBG-inspired first-person weapon viewmodel with:
 * - 4K-grade procedural PBR material layers (Brushed Gunmetal, Walnut Wood, Polymer Stipple, Cerakote, Glass)
 * - 4-stage tactical reload (cant, mag drop/seat, bolt/slide rack, tracking left hand)
 * - Full 3D First Aid Kit healing animation (hinged case, supplies, bandage wrap)
 */
export function drawViewModel(B: Batch, vm: ViewModelInput): void {
  const w = WEAPONS[vm.wk] || WEAPONS.ak;
  if (vm.scopeLvl > 0 && vm.ads >= 0.42 && !vm.healing) return;

  // Render First Aid Kit healing overlay & smoothly lower weapon out of frame
  let healHide = 0;
  if (vm.healing) {
    const mt = solveMedkitTimeline(vm.healP ?? 0);
    healHide = mt.gunHide;
    drawMedkitViewModel(B, vm);
    if (healHide >= 0.96) return;
  }

  const ads = vm.healing ? 0 : vm.ads;
  const moving = clamp(vm.speedNow / 5.3, 0, 1);
  const bx = Math.sin(vm.bob * 0.5) * 0.008 * moving * (1 - ads * 0.85);
  const by = Math.abs(Math.sin(vm.bob)) * 0.01 * moving * (1 - ads * 0.85);
  const swapDrop = vm.swapT > 0 ? Math.sin(clamp(vm.swapT / 0.42, 0, 1) * Math.PI * 0.5) * 0.35 : 0;
  const relF = vm.reloading ? clamp(1 - vm.reloadT / (vm.reloadDur || 2), 0, 1) : 0;
  const rt = vm.reloading ? solveReloadTimeline(relF) : null;
  const relDip = rt ? rt.dip * 0.085 - rt.seatBump * 0.022 : 0;
  const relRoll = rt ? rt.tilt * 0.52 + rt.boltPull * 0.14 : 0;
  const relPitch = rt ? -rt.tilt * 0.18 + rt.boltPull * 0.12 - rt.seatBump * 0.08 : 0;
  const boltShift = (vm.kick * 0.045) + (rt ? rt.boltPull * 0.068 : 0);
  const sp = vm.sprint * (1 - ads) * (1 - healHide);

  const tx = lerp(0.21 + bx - sp * 0.05 + healHide * 0.22 + (rt ? rt.tilt * -0.055 : 0), 0, ads);
  const ty = lerp(-0.155 + by - swapDrop - relDip - sp * 0.025 - healHide * 0.32, -0.142, ads);
  const tz = lerp(-0.37 + vm.kick * 0.05 + (rt ? rt.boltPull * 0.024 : 0), -0.32 + vm.kick * 0.028, ads);

  let M = m4.T(tx, ty, tz);
  M = m4.mul(M, m4.RY(sp * 0.38 - healHide * 0.42 + (rt ? rt.tilt * 0.18 : 0)));
  M = m4.mul(M, m4.RX(vm.kick * 0.1 + relPitch + sp * -0.12 - healHide * 0.38));
  M = m4.mul(M, m4.RZ(relRoll - sp * 0.24 - healHide * 0.25));

  if (w.melee) {
    const sl = vm.slash > 0 ? Math.sin(vm.slash * 12) : 0;
    const KM = m4.mul(M, m4.mul(m4.RX(-0.25 + sl * 0.7), m4.RY(-0.3 + sl * 0.9)));
    cylM(B, m4.mul(KM, m4.mul(m4.T(0, -0.02, -0.02), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.017, 0.022, 0.017, 0.022, 0.13, PAL.gunDark, TEX_POLYMER, 10);
    boxM(B, KM, 0, 0.0, -0.155, 0.038, 0.009, 0.012, PAL.gunDark, TEX_GUNMETAL);
    boxM(B, KM, 0, 0.0, -0.275, 0.005, 0.024, 0.115, PAL.gunChrome, TEX_GUNMETAL, 2);
    boxM(B, KM, 0, 0.022, -0.22, 0.006, 0.005, 0.055, PAL.gunSteel, TEX_GUNMETAL); // serrated spine
    boxM(B, KM, 0.018, -0.05, -0.02, 0.038, 0.042, 0.075, PAL.glove, TEX_POLYMER);
    return;
  }

  const isPistol = w.slot === 2;
  const isAk = vm.wk === 'ak';
  const isScar = vm.wk === 'scar';
  const isSniper = !!w.scope;
  const isLmg = vm.wk === 'lmg';
  const isSmg = vm.wk === 'smg';

  const bodyLayer = isAk ? TEX_GUNMETAL : isScar ? TEX_POLYMER : isSniper ? TEX_CERAKOTE : TEX_GUNMETAL;
  const bodyCol = isAk ? PAL.gun : isScar ? PAL.tan : isSniper ? PAL.olive : PAL.gun;
  const accentLayer = isAk ? TEX_WALNUT : isScar ? TEX_CERAKOTE : TEX_POLYMER;
  const accentCol = isAk ? PAL.wood : isScar ? PAL.tanDark : PAL.gunDark;
  const frame = PAL.gunDark;
  const steel = PAL.gunSteel;
  const chrome = PAL.gunChrome;

  if (isPistol) {
    // Lower polymer frame + accessory rail
    boxM(B, M, 0, 0.005, -0.05, 0.019, 0.018, 0.125, frame, TEX_POLYMER, 2);
    boxM(B, M, 0, -0.014, -0.11, 0.013, 0.006, 0.042, frame, TEX_GUNMETAL);
    // Machined brushed steel slide + serrations + ejection port (cycles on fire & reload rack!)
    boxM(B, M, 0, 0.036, -0.045 + boltShift, 0.021, 0.021, 0.132, vm.wk === 'deag' ? chrome : steel, TEX_GUNMETAL, 2.5);
    for (let i = 0; i < 6; i++) {
      boxM(B, M, 0, 0.036, 0.025 + i * 0.011 + boltShift, 0.0225, 0.015, 0.003, frame, TEX_GUNMETAL);
    }
    boxM(B, M, 0.016, 0.045, -0.04 + boltShift, 0.008, 0.012, 0.026, PAL.brass, TEX_GUNMETAL); // chambered brass
    // Barrel protruding slightly / suppressor on USP
    cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.036, -0.17), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.009, 0.009, 0.009, 0.009, vm.wk === 'usp' ? 0.15 : 0.025, frame, TEX_GUNMETAL, 12);
    // Angled checkered grip + removable reloadable magazine + tactical rail light + trigger guard
    const GM = m4.mul(M, m4.mul(m4.T(0, -0.045, 0.035), m4.RX(-0.22)));
    boxM(B, GM, 0, 0, 0, 0.018, 0.056, 0.028, frame, TEX_POLYMER, 3);
    const pMagDrop = rt ? rt.magDrop * 0.16 : 0;
    if (!rt || rt.magVisible > 0.5) {
      const PMG = m4.mul(GM, m4.T(0, -pMagDrop, pMagDrop * 0.25));
      boxM(B, PMG, 0, -0.058, 0, 0.02, 0.006, 0.031, steel, TEX_GUNMETAL);
      if (pMagDrop > 0.01) boxM(B, PMG, 0, -0.02, 0, 0.015, 0.036, 0.024, frame, TEX_GUNMETAL);
    }
    boxM(B, M, 0, -0.026, -0.032, 0.008, 0.004, 0.032, frame, TEX_GUNMETAL);
    boxM(B, M, 0, -0.012, -0.012, 0.003, 0.012, 0.004, steel, TEX_GUNMETAL);
    cylM(B, m4.mul(M, m4.mul(m4.T(0, -0.015, -0.105), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.011, 0.011, 0.011, 0.011, 0.05, frame, TEX_GUNMETAL, 14);
    cylM(B, m4.mul(M, m4.mul(m4.T(0, -0.015, -0.156), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.009, 0.009, 0.009, 0.009, 0.003, PAL.glass, TEX_GLASS, 12);
    // Fiber-optic iron sights (rear tracks slide boltShift cleanly)
    boxM(B, M, 0, 0.06, -0.16, 0.003, 0.007, 0.006, [0.35, 1.8, 0.5], TEX_SMOOTH);
    boxM(B, M, -0.01, 0.06, 0.072 + boltShift, 0.0035, 0.007, 0.005, [0.35, 1.8, 0.5], TEX_SMOOTH);
    boxM(B, M, 0.01, 0.06, 0.072 + boltShift, 0.0035, 0.007, 0.005, [0.35, 1.8, 0.5], TEX_SMOOTH);
  } else {
    const barrelLen = isSniper ? 0.38 : isSmg ? 0.14 : isLmg ? 0.3 : 0.25;

    // Multi-piece beveled upper & lower receiver + rivets & selector switch
    boxM(B, M, 0, 0.028, -0.055, 0.028, 0.032, 0.185, bodyCol, bodyLayer, 2.2);
    boxM(B, M, 0, -0.005, -0.04, 0.025, 0.018, 0.16, isScar ? PAL.tanDark : frame, TEX_GUNMETAL, 2);
    for (const rz of [-0.18, -0.09, 0.04, 0.11]) {
      boxM(B, M, 0.029, 0.008, rz, 0.0025, 0.004, 0.004, steel, TEX_GUNMETAL);
      boxM(B, M, -0.029, 0.008, rz, 0.0025, 0.004, 0.004, steel, TEX_GUNMETAL);
    }
    boxM(B, M, 0.03, 0.016, 0.035, 0.003, 0.007, 0.038, steel, TEX_GUNMETAL);
    cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.05, 0.125), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.026, 0.016, 0.026, 0.016, 0.36, bodyCol, bodyLayer, 16);
    // Ejection port + chrome bolt carrier + knurled charging handle (cycles on fire & reload rack!)
    boxM(B, M, 0.028, 0.034, -0.06 + boltShift, 0.004, 0.014, 0.048, chrome, TEX_GUNMETAL, 3);
    boxM(B, M, 0.044, 0.038, -0.035 + boltShift * 1.15, 0.016, 0.008, 0.012, steel, TEX_GUNMETAL);

    // 14-tooth Notched Picatinny top rail
    boxM(B, M, 0, 0.066, -0.08, 0.019, 0.006, 0.21, frame, TEX_GUNMETAL, 2);
    for (let i = 0; i < 14; i++) {
      boxM(B, M, 0, 0.073, 0.105 - i * 0.026, 0.018, 0.003, 0.008, steel, TEX_GUNMETAL);
    }

    // Sculpted Handguard / Wooden Forend with ventilation ribs
    boxM(B, M, 0, 0.016, -0.275, 0.026, 0.03, 0.105, accentCol, accentLayer, 2.5);
    if (!isAk) {
      for (let i = 0; i < 5; i++) {
        const rz = -0.2 - i * 0.036;
        boxM(B, M, 0.027, 0.022, rz, 0.004, 0.012, 0.012, frame, TEX_GUNMETAL);
        boxM(B, M, -0.027, 0.022, rz, 0.004, 0.012, 0.012, frame, TEX_GUNMETAL);
      }
      boxM(B, M, 0.036, 0.03, -0.31, 0.012, 0.014, 0.04, frame, TEX_POLYMER);
      boxM(B, M, 0.039, 0.032, -0.351, 0.004, 0.004, 0.002, [2.2, 0.25, 0.2], TEX_SMOOTH);
      cylM(B, m4.mul(M, m4.mul(m4.T(-0.036, 0.026, -0.31), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.01, 0.01, 0.01, 0.01, 0.065, frame, TEX_GUNMETAL, 12);
    } else {
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.052, -0.19), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.016, 0.014, 0.015, 0.013, 0.16, PAL.wood, TEX_WALNUT, 14);
      boxM(B, M, 0, 0.024, -0.378, 0.028, 0.034, 0.01, frame, TEX_GUNMETAL);
      boxM(B, M, 0, 0.024, -0.185, 0.028, 0.034, 0.01, frame, TEX_GUNMETAL);
      cylM(B, m4.mul(M, m4.mul(m4.T(0, -0.012, -0.38), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.0035, 0.0035, 0.0035, 0.0035, 0.22, steel, TEX_GUNMETAL, 8);
    }
    if (!isSniper && !isLmg) {
      const FGM = m4.mul(M, m4.mul(m4.T(0, -0.038, -0.265), m4.RX(0.28)));
      boxM(B, FGM, 0, 0, 0, 0.016, 0.034, 0.022, frame, TEX_POLYMER, 2);
    } else {
      for (const sx of [-0.022, 0.022]) {
        cylM(B, m4.mul(M, m4.mul(m4.T(sx, -0.02, -0.36), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.006, 0.006, 0.006, 0.006, 0.14, frame, TEX_GUNMETAL, 8);
        cylM(B, m4.mul(M, m4.mul(m4.T(sx, -0.02, -0.50), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.009, 0.009, 0.009, 0.009, 0.018, steel, TEX_POLYMER, 8);
      }
    }

    // High-segment fluted barrel + gas block + front sight post + muzzle brake/suppressor
    cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.028, -0.32), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.013, 0.013, 0.011, 0.011, barrelLen, steel, TEX_GUNMETAL, 20);
    boxM(B, M, 0, 0.044, -0.39, 0.012, 0.026, 0.016, frame, TEX_GUNMETAL);
    boxM(B, M, 0, 0.068, -0.39, 0.0028, 0.009, 0.003, steel, TEX_GUNMETAL);
    if (isSniper) {
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.028, -0.32 - barrelLen + 0.02), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.022, 0.022, 0.022, 0.022, 0.15, frame, TEX_GUNMETAL, 20);
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.028, -0.32 - barrelLen + 0.025), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.0235, 0.0235, 0.0235, 0.0235, 0.014, steel, TEX_GUNMETAL, 16);
    } else {
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.028, -0.32 - barrelLen), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.015, 0.015, 0.016, 0.016, 0.058, frame, TEX_GUNMETAL, 18);
      boxM(B, M, 0, 0.028, -0.32 - barrelLen - 0.026, 0.018, 0.005, 0.01, PAL.gunDark, TEX_GUNMETAL);
    }

    // 3-piece curved AK banana mag or tactical box/drum (4-stage eject/tilt/insert!)
    const magDrop = rt ? rt.magDrop * 0.21 : 0;
    const magTilt = rt ? rt.magTilt * 0.42 : 0;
    if (!rt || rt.magVisible > 0.5) {
      if (isLmg) {
        const lm = m4.mul(M, m4.mul(m4.T(0, -0.072 - magDrop, -0.11), m4.RX(magTilt * 0.5)));
        boxM(B, lm, 0, 0, 0, 0.056, 0.068, 0.068, PAL.olive, TEX_CERAKOTE, 2);
        boxM(B, M, -0.038, 0.005 - magDrop * 0.35, -0.08, 0.018, 0.012, 0.05, PAL.brass, TEX_GUNMETAL, 3);
      } else if (isAk) {
        const m1 = m4.mul(M, m4.mul(m4.T(0, -0.048 - magDrop, -0.125 - magDrop * 0.14), m4.RX(0.14 + magTilt)));
        boxM(B, m1, 0, 0, 0, 0.018, 0.032, 0.032, PAL.woodDark, TEX_WALNUT, 2);
        const m2 = m4.mul(m1, m4.mul(m4.T(0, -0.048, -0.012), m4.RX(0.22)));
        boxM(B, m2, 0, 0, 0, 0.0175, 0.032, 0.031, PAL.woodDark, TEX_WALNUT, 2);
        const m3 = m4.mul(m2, m4.mul(m4.T(0, -0.046, -0.018), m4.RX(0.28)));
        boxM(B, m3, 0, 0, 0, 0.017, 0.03, 0.029, PAL.woodDark, TEX_WALNUT, 2);
      } else {
        const m1 = m4.mul(M, m4.mul(m4.T(0, -0.075 - magDrop, -0.12 - magDrop * 0.12), m4.RX((isSmg ? 0.05 : 0.12) + magTilt)));
        boxM(B, m1, 0, 0, 0, isSniper ? 0.021 : 0.018, isSniper ? 0.052 : 0.072, isSniper ? 0.042 : 0.034, isScar ? PAL.tanDark : frame, TEX_POLYMER, 2);
      }
    }

    // Ergonomic grip + trigger guard + trigger + mag release latch
    const PG = m4.mul(M, m4.mul(m4.T(0, -0.056, 0.062), m4.RX(-0.28)));
    boxM(B, PG, 0, 0, 0, 0.018, 0.056, 0.024, frame, TEX_POLYMER, 3);
    boxM(B, M, 0, -0.026, -0.01, 0.008, 0.004, 0.042, frame, TEX_GUNMETAL);
    boxM(B, M, 0, -0.014, 0.008, 0.003, 0.012, 0.004, steel, TEX_GUNMETAL);
    boxM(B, M, 0, -0.022, -0.068, 0.009, 0.014, 0.005, steel, TEX_GUNMETAL);

    // Detailed Buttstock + adjustable cheek riser + recoil pad + sling loop
    boxM(B, M, 0, 0.014, 0.215, 0.024, 0.036, 0.115, accentCol, accentLayer, 2);
    boxM(B, M, 0, 0.006, 0.33, 0.026, 0.054, 0.016, frame, TEX_POLYMER);
    boxM(B, M, -0.028, 0.014, 0.28, 0.004, 0.014, 0.012, steel, TEX_GUNMETAL);
    if (isSniper) {
      boxM(B, M, 0, 0.055, 0.21, 0.022, 0.016, 0.062, frame, TEX_POLYMER);
    }

    // High-detail Mounted Optic (20-seg tubes, bolted rings, knurled turrets, reflective glass lens)
    if (w.scope) {
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.112, 0.08), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.024, 0.024, 0.022, 0.022, 0.14, frame, TEX_GUNMETAL, 20);
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.112, -0.06), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.022, 0.022, 0.036, 0.036, 0.18, frame, TEX_GUNMETAL, 20);
      boxM(B, M, 0, 0.086, -0.01, 0.028, 0.018, 0.016, steel, TEX_GUNMETAL);
      boxM(B, M, 0, 0.086, -0.11, 0.028, 0.018, 0.016, steel, TEX_GUNMETAL);
      cylM(B, M, 0, 0.132, -0.05, 0.014, 0.014, 0.014, 0.014, 0.024, steel, TEX_GUNMETAL, 14);
      cylM(B, m4.mul(M, m4.mul(m4.T(0.026, 0.112, -0.05), m4.RZ(-Math.PI / 2))), 0, 0, 0, 0.012, 0.012, 0.012, 0.012, 0.02, steel, TEX_GUNMETAL, 14);
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.112, 0.082), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.02, 0.02, 0.02, 0.02, 0.004, PAL.glass, TEX_GLASS, 20);
    } else if (vm.optic === 4) {
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.106, 0.04), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.024, 0.024, 0.03, 0.03, 0.18, frame, TEX_GUNMETAL, 20);
      boxM(B, M, 0, 0.136, -0.03, 0.006, 0.006, 0.05, [2.4, 0.35, 0.25], TEX_SMOOTH);
      boxM(B, M, 0, 0.085, -0.04, 0.02, 0.016, 0.05, steel, TEX_GUNMETAL);
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.106, 0.042), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.019, 0.019, 0.019, 0.019, 0.004, PAL.glass, TEX_GLASS, 20);
    } else if (vm.optic === 2) {
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.102, 0.03), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.022, 0.022, 0.024, 0.024, 0.12, frame, TEX_GUNMETAL, 20);
      cylM(B, m4.mul(M, m4.mul(m4.T(0, 0.102, 0.032), m4.RX(-Math.PI / 2))), 0, 0, 0, 0.018, 0.018, 0.018, 0.018, 0.004, PAL.glassGreen, TEX_GLASS, 20);
    } else {
      boxM(B, M, 0, 0.08, -0.02, 0.025, 0.007, 0.042, frame, TEX_GUNMETAL);
      boxM(B, M, -0.023, 0.102, -0.02, 0.004, 0.022, 0.03, frame, TEX_GUNMETAL);
      boxM(B, M, 0.023, 0.102, -0.02, 0.004, 0.022, 0.03, frame, TEX_GUNMETAL);
      boxM(B, M, 0, 0.124, -0.02, 0.027, 0.004, 0.03, frame, TEX_GUNMETAL);
      boxM(B, M, 0.027, 0.095, -0.022, 0.003, 0.007, 0.007, steel, TEX_GUNMETAL);
      boxM(B, M, 0, 0.102, -0.02, 0.0035, 0.0035, 0.002, [3.2, 0.35, 0.25], TEX_SMOOTH);
    }
  }

  // Detailed Tactical Gloved Hands (seamlessly joined cuffed sleeves tracking mag/bolt!)
  boxM(B, M, 0.03, -0.06, 0.065, 0.034, 0.036, 0.052, PAL.glove, TEX_POLYMER, 2);
  boxM(B, M, 0.054, -0.04, 0.045, 0.011, 0.020, 0.024, PAL.gunDark, TEX_GUNMETAL);
  sleeveBetween(B, M, 0.036, -0.072, 0.102, 0.145, -0.165, 0.34, 0.036, 0.050, PAL.olive, TEX_CERAKOTE, 14);
  sleeveBetween(B, M, 0.036, -0.072, 0.102, 0.053, -0.086, 0.138, 0.038, 0.039, PAL.gunDark, TEX_POLYMER, 14);

  if (!isPistol) {
    let lhx = -0.022, lhy = -0.018, lhz = -0.26;
    if (rt && rt.handMode === 'mag') {
      const b = rt.handBlend;
      lhx = lerp(-0.022, -0.012, b);
      lhy = lerp(-0.018, -0.095 - rt.magDrop * 0.18, b);
      lhz = lerp(-0.26, -0.12 - rt.magDrop * 0.08, b);
    } else if (rt && rt.handMode === 'bolt') {
      const b = rt.handBlend;
      lhx = lerp(-0.022, 0.048, b);
      lhy = lerp(-0.018, 0.036, b);
      lhz = lerp(-0.26, -0.035 + rt.boltPull * 0.075, b);
    }
    boxM(B, M, lhx, lhy, lhz, 0.032, 0.032, 0.044, PAL.glove, TEX_POLYMER, 2);
    for (let f = -1; f <= 1; f++) {
      boxM(B, M, lhx + 0.002, lhy + 0.012, lhz + f * 0.015, 0.034, 0.008, 0.006, PAL.gunDark, TEX_POLYMER);
    }
    boxM(B, M, lhx - 0.02, lhy, lhz - 0.005, 0.01, 0.020, 0.024, PAL.gunDark, TEX_GUNMETAL);
    const lwx = lhx - 0.016, lwy = lhy - 0.010, lwz = lhz + 0.036;
    const lex = -0.24, ley = -0.185, lez = 0.24;
    sleeveBetween(B, M, lwx, lwy, lwz, lex, ley, lez, 0.033, 0.048, PAL.olive, TEX_CERAKOTE, 14);
    sleeveBetween(B, M, lwx, lwy, lwz, lerp(lwx, lex, 0.12), lerp(lwy, ley, 0.12), lerp(lwz, lez, 0.12), 0.035, 0.036, PAL.gunDark, TEX_POLYMER, 14);
  } else if (rt && rt.handBlend > 0.02) {
    // Support hand & cuffed sleeve enter cleanly to swap pistol mag & rack slide!
    const b = rt.handBlend;
    const isBolt = rt.handMode === 'bolt';
    const plx = isBolt ? lerp(-0.14, 0.01, b) : lerp(-0.12, 0.005, b);
    const ply = isBolt ? lerp(-0.12, 0.04, b) : lerp(-0.14, -0.10 - rt.magDrop * 0.14, b);
    const plz = isBolt ? lerp(0.08, 0.03 + rt.boltPull * 0.068, b) : lerp(0.09, 0.045, b);
    boxM(B, M, plx, ply, plz, 0.030, 0.030, 0.040, PAL.glove, TEX_POLYMER, 2);
    sleeveBetween(B, M, plx - 0.014, ply - 0.008, plz + 0.030, -0.26, -0.20, 0.28, 0.031, 0.046, PAL.olive, TEX_CERAKOTE, 14);
  }
}
