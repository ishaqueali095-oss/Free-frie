import { clamp } from './math';

/** Exact skeletal segment lengths matching drawHuman() in models.ts. */
export const HIP_OFFSET_Y = 0.04; // Distance from pelvis pivot down to hip ball joint
export const THIGH_LEN = 0.41;
export const SHIN_LEN = 0.39;
export const SOLE_OFFSET = 0.068; // Distance from ankle pivot down to bottom of boot sole
export const KNEE_CLEAR_MARGIN = 0.0;

export interface LegPose {
  hipX: number; // Pitch forward/back (+ = forward swing in RX convention)
  hipZ: number; // Abduction for athletic stance / strafe
  kneeX: number; // Bend backward (negative or positive matching RX convention; see below)
  ankleX: number; // Counter-pitch so sole plants flat on stance and toes off on push
}

export interface HumanPose {
  hipY: number;
  pelvisX: number; // Lateral weight shift
  pelvisYaw: number;
  pelvisPitch: number;
  pelvisRoll: number;
  legL: LegPose;
  legR: LegPose;
  torsoX: number; // Forward/back lean
  torsoY: number; // Spine counter-twist
  torsoZ: number; // Strafe/hit lateral lean
  headX: number; // Counter-pitch tracking aim
  headY: number; // Idle scan / turn lead
  headZ: number;
  breath: number; // Subtle ribcage rise (0..1)
  armRecoil: number; // Shoulder kick back when firing
  reloadDip: number; // Weapon/arm drop while reloading (0..1)
  sprintCarry: number; // Tactical low-ready weapon tuck while sprinting (0..1)
  healAmt: number; // Third-person medkit bandaging posture (0..1)
  hitFlinch: number; // Torso snap when struck (0..1)
  deathProg: number; // 0..1 collapse progression
  deathRootY: number; // Exact flat height on ground during collapse
  deathTiltX: number; // Full body fall pitch
  deathKneeBend: number; // Bent knees during collapse
  deathArmSpread: number; // Arms splaying naturally
  shadowScale: number;
  shadowAlpha: number;
}

export interface HumanAnimInput {
  alive: boolean;
  speedNow: number;
  animT: number;
  crouch: number;
  pitch: number;
  yaw: number;
  vx?: number;
  vz?: number;
  para?: number; // 0=ground, 1=freefall, 2=chute, 3=plane
  onGround?: boolean;
  landT?: number; // 0..1 damped landing knee compression
  hitT?: number;
  flashT?: number;
  reloading?: boolean;
  reloadP?: number; // 0..1 reload progress
  healing?: boolean;
  healP?: number; // 0..1 medkit progress
  deathT?: number;
  groundDist?: number; // Height above ground for contact shadow fade
  seed?: number;
}

/**
 * Exact vertical reach from hip joint down to bottom of boot sole
 * using the exact Right-Handed RX rotation convention of models.ts:
 * m4.RX(a) rotates (0, -L, 0) -> (0, -L*cos(a), -L*sin(a)).
 * Note: positive hipPitch swings thigh forward (+Z -> -Z in local forward = -Z! Check RX:
 * y' = y*cos - z*sin, z' = y*sin + z*cos.
 * For vector (0, -L, 0):
 *   y' = -L * cos(a)
 *   z' = -L * sin(a)
 * So +a swings the leg FORWARD (-Z is character facing direction!),
 * and -b at the knee bends the shin BACKWARD (+Z).
 */
export function legVerticalReach(hipX: number, kneeX: number, ankleX: number): number {
  const th = hipX;
  const sh = hipX + kneeX;
  const ft = sh + ankleX;
  const yThigh = THIGH_LEN * Math.cos(th);
  const yShin = SHIN_LEN * Math.cos(sh);
  // Boot extends forward (-Z, ~0.13m toe) and back (+Z, ~0.065m heel).
  // Under column-major m4.RX(ft), (0, 0, -L) -> (0, +L*sin(ft), -L*cos(ft)):
  // ft > 0 lifts toe UP (heel-strike); ft < 0 points toe DOWN (toe-off).
  const toeDrop = Math.max(0, -0.13 * Math.sin(ft));
  const heelDrop = Math.max(0, 0.065 * Math.sin(ft));
  const soleProj = SOLE_OFFSET * Math.max(0.75, Math.abs(Math.cos(ft))) + Math.max(toeDrop, heelDrop) * 0.65;
  return yThigh + yShin + soleProj;
}

function solveWalkLeg(phase: number, strideAmt: number, sprintAmt: number, crouchAmt: number, strafeAmt: number, side: number): LegPose {
  // Normalized cycle [0, 2*PI):
  // 0..PI    = STANCE phase (heel-strike -> mid-stance -> toe-off push behind body)
  // PI..2PI  = SWING phase (knee lifts cleanly off ground -> reaches forward -> prepares strike)
  const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const t = p / Math.PI; // 0..2

  const maxHip = (0.48 + 0.24 * sprintAmt) * strideAmt;
  let hip = 0;
  let knee = 0;
  let ankle = 0;

  if (t < 1.0) {
    // STANCE: sweeps smoothly from +maxHip (front contact) to -maxHip * 0.92 (rear toe-off)
    const s = t;
    hip = maxHip * (1 - 2 * s * 0.96);
    // Subtle weight-bearing knee absorption on mid-stance, straighter at heel strike & push-off
    const absorb = Math.sin(s * Math.PI);
    knee = -(0.06 + 0.16 * absorb * (0.6 + 0.4 * sprintAmt)) * strideAmt;
    // Ankle: heel-strike toes-up (+), mid-stance flat, toe-off toes-down (-)
    if (s < 0.22) {
      ankle = -(hip + knee) + 0.18 * (1 - s / 0.22) * strideAmt;
    } else if (s < 0.72) {
      ankle = -(hip + knee); // Flat planted boot!
    } else {
      const push = (s - 0.72) / 0.28;
      ankle = -(hip + knee) - 0.34 * push * strideAmt; // Crisp push-off
    }
  } else {
    // SWING: smooth return forward with high-clearance knee bend (never drags through ground!)
    const s = t - 1.0; // 0..1
    const smooth = s * s * (3 - 2 * s);
    hip = -maxHip * 0.92 + (maxHip * 1.92) * smooth;
    // Peak knee flexion right after toe-off through mid-swing
    const lift = Math.sin(Math.pow(s, 0.78) * Math.PI);
    knee = -(0.12 + (0.72 + 0.32 * sprintAmt) * lift) * strideAmt;
    // Keep toes gently lifted (+) during swing so boot clears ground smoothly
    ankle = -(hip + knee) * 0.35 + 0.14 * lift * strideAmt;
  }

  // Blend in athletic tactical crouch (deep stable bend, flat feet)
  const cHip = 0.56 * crouchAmt;
  const cKnee = -0.96 * crouchAmt;
  hip = hip * (1 - 0.32 * crouchAmt) + cHip;
  knee = knee * (1 - 0.32 * crouchAmt) + cKnee;

  // When crouching heavily, keep boot soles squarely level against the ground
  if (crouchAmt > 0.05) {
    ankle = ankle * (1 - crouchAmt * 0.85) + (-(hip + knee)) * (crouchAmt * 0.85);
  }

  // Athletic lateral stance / strafe abduction
  const baseAbduct = side * (0.045 + 0.03 * crouchAmt);
  const strafeStep = Math.sin(phase) * strafeAmt * 0.19;
  const hipZ = baseAbduct + strafeStep;

  return { hipX: hip, hipZ, kneeX: knee, ankleX: ankle };
}

/**
 * Full grounded human procedural pose solver.
 * Mathematically ensures planted boot soles always contact y = 0 (no floating, no sinking).
 */
export function solveHumanPose(input: HumanAnimInput): HumanPose {
  const para = input.para || 0;
  const crouchAmt = clamp(input.crouch || 0, 0, 1);
  const landAmt = clamp(input.landT || 0, 0, 1);
  const speed = Math.max(0, input.speedNow || 0);
  const ph = input.animT || 0;
  const seed = input.seed || 0;

  // Subtle alive breathing oscillation
  const breath = Math.sin(ph * 0.38 + seed * 1.7) * 0.5 + 0.5;
  const breathWave = Math.sin(ph * 0.38 + seed * 1.7);

  // Decompose velocity into forward & strafe relative to character facing (-sin(yaw), -cos(yaw))
  let fwdRatio = 1;
  let strafeRatio = 0;
  if (input.vx !== undefined && input.vz !== undefined && speed > 0.25) {
    const fx = -Math.sin(input.yaw);
    const fz = -Math.cos(input.yaw);
    const rx = Math.cos(input.yaw);
    const rz = -Math.sin(input.yaw);
    const fDot = (input.vx * fx + input.vz * fz) / speed;
    const rDot = (input.vx * rx + input.vz * rz) / speed;
    fwdRatio = clamp(fDot, -1, 1);
    strafeRatio = clamp(rDot, -1, 1);
  }

  // Grounded collapse death animation (two-stage buckle & slump — zero flying!)
  if (!input.alive) {
    const dt = Math.max(0, input.deathT || 0);
    const p = clamp(dt / 0.58, 0, 1);
    // Stage 1 (0..0.38): knees buckle quickly; Stage 2 (0.25..1): torso settles flat on ground
    const buckle = clamp(p / 0.42, 0, 1);
    const buckleE = 1 - Math.pow(1 - buckle, 2);
    const fall = clamp((p - 0.12) / 0.88, 0, 1);
    const fallE = fall < 0.72
      ? Math.pow(fall / 0.72, 2) * 0.94
      : 0.94 + Math.sin(((fall - 0.72) / 0.28) * Math.PI * 0.5) * 0.06;

    const legL: LegPose = {
      hipX: 0.22 * buckleE - 0.12 * fallE,
      hipZ: -0.14 * fallE,
      kneeX: -0.68 * buckleE + 0.26 * fallE,
      ankleX: 0.32 * fallE,
    };
    const legR: LegPose = {
      hipX: 0.16 * buckleE + 0.06 * fallE,
      hipZ: 0.18 * fallE,
      kneeX: -0.52 * buckleE + 0.18 * fallE,
      ankleX: 0.26 * fallE,
    };

    const reach = Math.max(
      legVerticalReach(legL.hipX, legL.kneeX, legL.ankleX),
      legVerticalReach(legR.hipX, legR.kneeX, legR.ankleX),
    );
    const hipY = (reach + HIP_OFFSET_Y) * (1 - fallE) + 0.11 * fallE;

    return {
      hipY,
      pelvisX: 0,
      pelvisYaw: 0,
      pelvisPitch: 0,
      pelvisRoll: 0.08 * fallE,
      legL,
      legR,
      torsoX: -0.14 * buckleE,
      torsoY: 0.18 * fallE,
      torsoZ: 0.08 * fallE,
      headX: 0.15 * fallE,
      headY: 0.32 * fallE,
      headZ: 0.12 * fallE,
      breath: 0,
      armRecoil: 0,
      reloadDip: 0,
      sprintCarry: 0,
      healAmt: 0,
      hitFlinch: 0,
      deathProg: p,
      deathRootY: 0.1 * fallE,
      deathTiltX: fallE * (Math.PI * 0.49),
      deathKneeBend: buckleE,
      deathArmSpread: fallE,
      shadowScale: 1.0 + 0.55 * fallE,
      shadowAlpha: 0.42,
    };
  }

  // Parachuting / Freefall poses
  if (para === 1) {
    const legL: LegPose = { hipX: -0.18, hipZ: -0.18, kneeX: -0.48, ankleX: 0.2 };
    const legR: LegPose = { hipX: -0.14, hipZ: 0.18, kneeX: -0.44, ankleX: 0.2 };
    return {
      hipY: 0.88, pelvisX: 0, pelvisYaw: 0, pelvisPitch: 0, pelvisRoll: 0,
      legL, legR, torsoX: 0.12, torsoY: 0, torsoZ: 0,
      headX: 0.42, headY: 0, headZ: 0, breath: 0,
      armRecoil: 0, reloadDip: 0, sprintCarry: 0, healAmt: 0, hitFlinch: 0,
      deathProg: 0, deathRootY: 0, deathTiltX: 0, deathKneeBend: 0, deathArmSpread: 0,
      shadowScale: 0.45, shadowAlpha: 0.12,
    };
  }
  if (para === 2) {
    const sway = Math.sin(ph * 0.9 + seed) * 0.06;
    const legL: LegPose = { hipX: 0.16, hipZ: -0.07, kneeX: -0.34, ankleX: 0.15 };
    const legR: LegPose = { hipX: 0.12, hipZ: 0.07, kneeX: -0.3, ankleX: 0.15 };
    return {
      hipY: 0.88, pelvisX: 0, pelvisYaw: sway, pelvisPitch: 0, pelvisRoll: sway * 0.6,
      legL, legR, torsoX: -0.06, torsoY: 0, torsoZ: sway * 0.4,
      headX: -0.1, headY: 0, headZ: 0, breath: 0,
      armRecoil: 0, reloadDip: 0, sprintCarry: 0, healAmt: 0, hitFlinch: 0,
      deathProg: 0, deathRootY: 0, deathTiltX: 0, deathKneeBend: 0, deathArmSpread: 0,
      shadowScale: clamp(1 - (input.groundDist || 0) / 45, 0.25, 0.95),
      shadowAlpha: clamp(0.35 - (input.groundDist || 0) / 140, 0.06, 0.35),
    };
  }

  // On-ground / Jumping locomotion
  const airborne = input.onGround === false;
  const moving = !airborne && speed > 0.28;
  const strideAmt = moving ? clamp((speed - 0.15) / 3.8, 0, 1) : 0;
  const sprintAmt = moving ? clamp((speed - 4.4) / 3.2, 0, 1) * (1 - crouchAmt) : 0;

  let legL: LegPose;
  let legR: LegPose;

  if (airborne) {
    // Athletic jump tuck (leading knee slightly higher, rear trailing)
    legL = { hipX: 0.42, hipZ: -0.05, kneeX: -0.68, ankleX: 0.22 };
    legR = { hipX: 0.16, hipZ: 0.05, kneeX: -0.42, ankleX: 0.28 };
  } else if (moving) {
    // Reverse gait cycle cleanly when walking backwards
    const dirSign = fwdRatio < -0.25 ? -1 : 1;
    const effPhase = dirSign * ph;
    const absStrafe = Math.abs(strafeRatio) * strideAmt;
    legL = solveWalkLeg(effPhase, strideAmt, sprintAmt, crouchAmt, strafeRatio > 0 ? absStrafe : -absStrafe, -1);
    legR = solveWalkLeg(effPhase + Math.PI, strideAmt, sprintAmt, crouchAmt, strafeRatio > 0 ? absStrafe : -absStrafe, 1);
  } else {
    // Poised athletic combat-ready idle stance (slightly staggered feet + flat planted soles!)
    const idleShift = Math.sin(ph * 0.28 + seed) * 0.015;
    const cHip = 0.56 * crouchAmt;
    const cKnee = -0.96 * crouchAmt;
    const lHip = 0.12 + cHip + idleShift;
    const lKnee = -0.18 + cKnee;
    const rHip = -0.10 + cHip - idleShift;
    const rKnee = -0.06 + cKnee;
    legL = { hipX: lHip, hipZ: -0.075 - crouchAmt * 0.03, kneeX: lKnee, ankleX: -(lHip + lKnee) };
    legR = { hipX: rHip, hipZ: 0.075 + crouchAmt * 0.03, kneeX: rKnee, ankleX: -(rHip + rKnee) };
  }

  // Apply crisp landing knee-compression squash right after touching down
  if (landAmt > 0.01 && !airborne) {
    const sq = Math.sin(landAmt * Math.PI);
    legL.hipX += 0.34 * sq;
    legL.kneeX -= 0.62 * sq;
    legL.ankleX = -(legL.hipX + legL.kneeX);
    legR.hipX += 0.34 * sq;
    legR.kneeX -= 0.62 * sq;
    legR.ankleX = -(legR.hipX + legR.kneeX);
  }

  // Exact ground-locked hip height: lowest planted boot sole always touches y = 0.00!
  const reachL = legVerticalReach(legL.hipX, legL.kneeX, legL.ankleX);
  const reachR = legVerticalReach(legR.hipX, legR.kneeX, legR.ankleX);
  const hipY = Math.max(reachL, reachR) + HIP_OFFSET_Y;

  // Natural grounded weight transfer & counter-twist
  const pelvisYaw = moving ? Math.sin(ph) * (0.09 + 0.06 * sprintAmt) * strideAmt : 0;
  const pelvisX = moving ? Math.sin(ph) * 0.022 * strideAmt : Math.sin(ph * 0.28 + seed) * 0.012;
  const pelvisRoll = moving ? Math.sin(ph) * 0.04 * strideAmt : 0;
  // Negative RX tilts +Y torso/pelvis FORWARD (-Z)
  const pelvisPitch = -(crouchAmt * 0.08 + sprintAmt * 0.08);

  // Combat feedback: recoil, hit flinch, reload, healing
  const armRecoil = input.flashT && input.flashT > 0 ? clamp(input.flashT / 0.08, 0, 1) : 0;
  const hitFlinch = input.hitT && input.hitT > 0 ? clamp(input.hitT / 0.18, 0, 1) : 0;
  const reloadDip = input.reloading ? Math.sin(clamp(input.reloadP || 0.5, 0, 1) * Math.PI) : 0;
  const healAmt = input.healing ? Math.sin(clamp(input.healP ?? 0.5, 0, 1) * Math.PI) : 0;
  const sprintCarry = sprintAmt * (1 - armRecoil) * (1 - reloadDip) * (1 - healAmt);

  // Torso forward lean (-RX), counter-twist, breathing, recoil (+RX kickback), flinch
  const torsoX = -(
    0.04 +
    crouchAmt * 0.26 +
    healAmt * 0.16 +
    (moving ? (0.06 + 0.16 * sprintAmt) * strideAmt * Math.max(0.2, fwdRatio) : 0) +
    (landAmt > 0 ? Math.sin(landAmt * Math.PI) * 0.18 : 0) -
    armRecoil * 0.06 -
    hitFlinch * 0.18 +
    breathWave * 0.012
  );
  const torsoY = -pelvisYaw * 0.85 + (hitFlinch * 0.22 * ((seed % 2 === 0) ? 1 : -1));
  const torsoZ = -strafeRatio * 0.09 * strideAmt + hitFlinch * 0.12;

  // Head tracks aim steadily with subtle idle scan (negative RX tilts down to watch reload/medkit)
  const headX = clamp(input.pitch * 0.45, -0.45, 0.45) - torsoX * 0.65 - reloadDip * 0.22 - healAmt * 0.34;
  const headY = -torsoY * 0.45 + (!moving ? Math.sin(ph * 0.22 + seed * 2.1) * 0.08 : 0);
  const headZ = -torsoZ * 0.4;

  // Ground contact shadow fades smoothly with jump height
  const gd = Math.max(0, input.groundDist || 0);
  const shadowScale = airborne ? clamp(1.0 - gd * 0.18, 0.42, 1.0) : (1.0 + crouchAmt * 0.14 + landAmt * 0.1 + healAmt * 0.06);
  const shadowAlpha = airborne ? clamp(0.68 - gd * 0.16, 0.12, 0.68) : 0.68;

  return {
    hipY,
    pelvisX,
    pelvisYaw,
    pelvisPitch,
    pelvisRoll,
    legL,
    legR,
    torsoX,
    torsoY,
    torsoZ,
    headX,
    headY,
    headZ,
    breath,
    armRecoil,
    reloadDip,
    sprintCarry,
    healAmt,
    hitFlinch,
    deathProg: 0,
    deathRootY: 0,
    deathTiltX: 0,
    deathKneeBend: 0,
    deathArmSpread: 0,
    shadowScale,
    shadowAlpha,
  };
}

export interface PlayerCamMotionInput {
  bob: number;
  speedNow: number;
  sprint: number;
  crouch: number;
  onGround: boolean;
  landT: number; // 0..1 damped landing knee compression
  strafeInput: number; // -1..1 lateral input for subtle grounded bank roll
  ads: number;
  time: number;
  healing?: boolean;
  healP?: number; // 0..1 medkit progress
}

export interface PlayerCamMotion {
  offX: number;
  offY: number;
  roll: number;
  pitchOff: number;
}

/** Smooth hermite interpolation on [0, 1]. */
export function smoothstep01(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export interface MedkitTimeline {
  gunHide: number; // 0 = weapon ready, 1 = weapon tucked away
  kitLift: number; // 0 = kit out of view, 1 = kit held in center-left view
  lidOpen: number; // 0 = closed, 1 = hinged lid open revealing supplies
  wrapPhase: number; // 0..1 bandage wrapping loop progress
  wrapEnv: number; // 0..1 active bandage wrapping hand blend
  ampoulePulse: number; // 0..1 subtle bio-heal glow
  headNod: number; // 0..1 downward glance inspecting bandage
}

/**
 * 4-stage PUBG-style First Aid Kit healing timeline (progress 0..1):
 * - 0.00..0.18: weapon lowers smoothly out of sight
 * - 0.10..0.28: First Aid Kit rises cleanly into view
 * - 0.22..0.36: hinged lid snaps open revealing sterile supplies
 * - 0.34..0.76: gloved right hand wraps white gauze bandage around left forearm
 * - 0.74..0.84: lid snaps shut
 * - 0.80..0.94: kit lowers away as weapon returns smoothly to ready (0.84..1.00)
 */
export function solveMedkitTimeline(healP: number): MedkitTimeline {
  const p = clamp(healP, 0, 1);
  const gunDown = smoothstep01(p / 0.18);
  const gunUp = smoothstep01((p - 0.84) / 0.16);
  const gunHide = p < 0.84 ? gunDown : 1 - gunUp;

  const liftIn = smoothstep01((p - 0.08) / 0.20);
  const liftOut = smoothstep01((p - 0.80) / 0.15);
  const kitLift = p < 0.80 ? liftIn : 1 - liftOut;

  const openIn = smoothstep01((p - 0.22) / 0.14);
  const openOut = smoothstep01((p - 0.74) / 0.10);
  const lidOpen = p < 0.74 ? openIn : 1 - openOut;

  const wrapPhase = clamp((p - 0.34) / 0.42, 0, 1);
  const wrapIn = smoothstep01((p - 0.31) / 0.08);
  const wrapOut = smoothstep01((p - 0.74) / 0.07);
  const wrapEnv = p < 0.74 ? wrapIn : 1 - wrapOut;

  const ampoulePulse = lidOpen * (0.55 + 0.45 * Math.sin(p * Math.PI * 10)) * clamp(0.4 + p * 0.8, 0, 1);
  const headNod = kitLift * (0.75 + 0.25 * wrapEnv);

  return { gunHide, kitLift, lidOpen, wrapPhase, wrapEnv, ampoulePulse, headNod };
}

export interface ReloadTimeline {
  tilt: number; // 0..1 weapon cant showing off magwell
  dip: number; // 0..1 gentle weapon dip during reload
  magDrop: number; // 0..1 downward offset of magazine (0 = seated)
  magTilt: number; // 0..1 magazine release angle
  magVisible: number; // 0 or 1 (hides empty mag briefly during swap)
  boltPull: number; // 0..1 charging handle / pistol slide rearward pull
  seatBump: number; // 0..1 crisp upward bump as fresh mag locks in
  handMode: 'guard' | 'mag' | 'bolt';
  handBlend: number; // 0..1 how far left hand moved off handguard
}

/**
 * 4-stage tactical reload timeline (progress 0..1):
 * - 0.00..0.18: cant weapon & reach for magazine
 * - 0.16..0.38: eject/drop old magazine
 * - 0.42..0.68: insert & lock fresh magazine with crisp upward seat bump
 * - 0.72..0.92: pull & snap charging handle / slide forward
 */
export function solveReloadTimeline(relF: number): ReloadTimeline {
  const p = clamp(relF, 0, 1);
  const tiltIn = smoothstep01(p / 0.18);
  const tiltOut = smoothstep01((p - 0.84) / 0.16);
  const tilt = p < 0.84 ? tiltIn : 1 - tiltOut;
  const dip = Math.sin(p * Math.PI);

  let magDrop = 0;
  let magTilt = 0;
  let magVisible = 1;
  if (p >= 0.16 && p < 0.38) {
    const u = (p - 0.16) / 0.22;
    magDrop = u * u;
    magTilt = u;
  } else if (p >= 0.38 && p < 0.43) {
    magDrop = 1;
    magTilt = 1;
    magVisible = 0;
  } else if (p >= 0.43 && p < 0.66) {
    const u = 1 - (p - 0.43) / 0.23;
    magDrop = u * u;
    magTilt = u * 0.65;
  }

  // Crisp mag seat bump right at p = 0.66
  const seatBump = p >= 0.64 && p <= 0.74
    ? Math.sin(((p - 0.64) / 0.10) * Math.PI)
    : 0;

  // Bolt / charging handle / pistol slide pull & snap release
  let boltPull = 0;
  if (p >= 0.72 && p < 0.84) {
    boltPull = smoothstep01((p - 0.72) / 0.12);
  } else if (p >= 0.84 && p < 0.92) {
    boltPull = 1 - smoothstep01((p - 0.84) / 0.08);
  }

  let handMode: 'guard' | 'mag' | 'bolt' = 'guard';
  let handBlend = 0;
  if (p >= 0.08 && p < 0.70) {
    handMode = 'mag';
    handBlend = p < 0.20 ? smoothstep01((p - 0.08) / 0.12) : p > 0.60 ? 1 - smoothstep01((p - 0.60) / 0.10) : 1;
  } else if (p >= 0.70 && p < 0.95) {
    handMode = 'bolt';
    handBlend = p < 0.78 ? smoothstep01((p - 0.70) / 0.08) : 1 - smoothstep01((p - 0.86) / 0.09);
  }

  return { tilt, dip, magDrop, magTilt, magVisible, boltPull, seatBump, handMode, handBlend };
}

/**
 * First-person grounded body feel (natural stride dip, lateral weight shift,
 * subtle strafe bank, idle breathing, landing knee-compression squash, and healing nod).
 */
export function playerCameraMotion(inp: PlayerCamMotionInput): PlayerCamMotion {
  const adsAtten = 1 - clamp(inp.ads, 0, 1) * 0.85;
  const moveAmt = inp.onGround ? clamp(inp.speedNow / 5.3, 0, 1.35) : 0;
  const sp = clamp(inp.sprint, 0, 1);

  // Subtle vertical stride bob (lowest on heel strike, slight rise on pass — never floaty!)
  const strideY = moveAmt > 0.04
    ? -Math.abs(Math.sin(inp.bob)) * (0.032 + 0.024 * sp) * Math.min(1, moveAmt) * adsAtten
    : 0;
  const strideX = moveAmt > 0.04
    ? Math.cos(inp.bob * 0.5) * (0.018 + 0.012 * sp) * Math.min(1, moveAmt) * adsAtten
    : 0;

  // Gentle organic breathing while standing still
  const breathY = Math.sin(inp.time * 1.75) * 0.006 * adsAtten;

  // Heavy grounded landing knee compression
  const landDip = inp.landT > 0.001
    ? -Math.sin(clamp(inp.landT, 0, 1) * Math.PI) * 0.14
    : 0;
  const landPitch = inp.landT > 0.001
    ? -Math.sin(clamp(inp.landT, 0, 1) * Math.PI) * 0.038
    : 0;

  // Healing head-nod down to check bandage wrap + gentle reassuring breathing tilt
  let healPitch = 0;
  let healRoll = 0;
  let healDip = 0;
  if (inp.healing) {
    const mt = solveMedkitTimeline(inp.healP ?? 0.5);
    healPitch = -0.11 * mt.headNod;
    healDip = -0.045 * mt.kitLift;
    healRoll = Math.sin(mt.wrapPhase * Math.PI * 4) * 0.018 * mt.wrapEnv + 0.02 * mt.kitLift;
  }

  // Subtle lateral bank while strafing & tiny forward sprint cadence nod
  const roll = (-clamp(inp.strafeInput, -1, 1) * 0.018 * moveAmt + strideX * 0.25) * adsAtten + healRoll;
  const pitchOff = landPitch + healPitch + (moveAmt > 0.04 ? Math.sin(inp.bob * 2) * 0.003 * sp * adsAtten : 0);

  return {
    offX: strideX,
    offY: strideY + breathY + landDip + healDip,
    roll,
    pitchOff,
  };
}
