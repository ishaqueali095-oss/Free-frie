import test from 'node:test';
import assert from 'node:assert/strict';
import {
  angDiff,
  BR_POIS,
  calculateDamage,
  clamp,
  dirFrom,
  formatTime,
  isRoad,
  isValidRoomCode,
  levelFromXp,
  normalizeRoomCode,
  rawTerrain,
  rayBox,
  xpProgress,
  ZONE_PHASES,
} from './math';
import { calcWeaponSpread, WEAPONS } from './weapons';

test('angDiff wraps cleanly across -PI..PI', () => {
  assert.ok(Math.abs(angDiff(0, Math.PI / 2) - Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(angDiff(Math.PI - 0.1, -Math.PI + 0.1) - 0.2) < 1e-6);
  assert.ok(Math.abs(angDiff(-Math.PI + 0.1, Math.PI - 0.1) + 0.2) < 1e-6);
});

test('dirFrom points along -Z at zero yaw/pitch', () => {
  const [x, y, z] = dirFrom(0, 0);
  assert.ok(Math.abs(x) < 1e-6);
  assert.ok(Math.abs(y) < 1e-6);
  assert.ok(Math.abs(z + 1) < 1e-6);
});

test('rayBox hits and misses accurately', () => {
  const hit = rayBox(0, 1, 5, 0, 0, -1, -1, 0, -1, 1, 2, 1, 20);
  assert.ok(Math.abs(hit - 4) < 1e-6);
  const miss = rayBox(5, 1, 5, 0, 0, -1, -1, 0, -1, 1, 2, 1, 20);
  assert.equal(miss, -1);
});

test('calculateDamage applies headshot multiplier and armor penetration', () => {
  const body = calculateDamage({
    baseDamage: WEAPONS.ak.dmg,
    headMult: WEAPONS.ak.head,
    pen: WEAPONS.ak.pen,
    rangeFalloff: WEAPONS.ak.range,
    dist: 0,
    zone: 'body',
    armor: 100,
    hp: 100,
  });
  assert.ok(body.hpDamage > 27 && body.hpDamage < 29);
  assert.equal(body.killed, false);
  assert.ok(body.nextArmor < 100);

  const head = calculateDamage({
    baseDamage: WEAPONS.ak.dmg,
    headMult: WEAPONS.ak.head,
    pen: WEAPONS.ak.pen,
    rangeFalloff: WEAPONS.ak.range,
    dist: 0,
    zone: 'head',
    armor: 100,
    hp: 100,
  });
  assert.equal(head.killed, true);
  assert.equal(head.nextHp, 0);
});

test('calcWeaponSpread improves when crouching and ADS, zero for knife', () => {
  const stand = calcWeaponSpread({
    weapon: WEAPONS.ak,
    speed: 0,
    runSpeed: 5.3,
    scoped: false,
    ads: 0,
    crouch: 0,
    onGround: true,
    fireGrow: 0,
  });
  const crouchAds = calcWeaponSpread({
    weapon: WEAPONS.ak,
    speed: 0,
    runSpeed: 5.3,
    scoped: false,
    ads: 1,
    crouch: 1,
    onGround: true,
    fireGrow: 0,
  });
  assert.ok(crouchAds < stand);
  assert.equal(
    calcWeaponSpread({
      weapon: WEAPONS.knife,
      speed: 5,
      runSpeed: 5.3,
      scoped: false,
      ads: 0,
      crouch: 0,
      onGround: true,
      fireGrow: 0,
    }),
    0,
  );
});

test('terrain flattens near POIs and roads cross origin', () => {
  const dt = BR_POIS[0];
  assert.ok(Math.abs(rawTerrain(dt.x, dt.z, 2026) - dt.h) < 0.1);
  assert.equal(isRoad(0, 0), true);
  assert.equal(isRoad(0, 200), true);
  assert.equal(isRoad(200, 0), true);
  assert.equal(isRoad(150, 150), false);
});

test('XP level progression and room code validation', () => {
  assert.equal(levelFromXp(0), 1);
  assert.equal(levelFromXp(120), 2);
  assert.equal(xpProgress(0).pct, 0);
  assert.equal(clamp(xpProgress(60).pct, 0, 100), 50);

  assert.equal(normalizeRoomCode('ab-12 cd'), 'AB12CD');
  assert.equal(isValidRoomCode('4829'), true);
  assert.equal(isValidRoomCode('12'), false);
  assert.equal(formatTime(95), '1:35');
  assert.equal(ZONE_PHASES.length, 6);
  assert.equal(ZONE_PHASES[ZONE_PHASES.length - 1].r, 0);
});

test('touch layout preset cloning and clamping stay inside viewport bounds', async () => {
  const { clampBtnLayout, clonePreset } = await import('./settings');
  const p = clonePreset('claw4');
  assert.equal(p.preset, 'claw4');
  assert.ok(p.btns.fire.x >= 4 && p.btns.fire.x <= 96);
  const clamped = clampBtnLayout({ x: -10, y: 120, s: 250 });
  assert.deepEqual(clamped, { x: 4, y: 95, s: 160 });
});

test('solveHumanPose keeps lowest boot sole grounded across all locomotion states', async () => {
  const { HIP_OFFSET_Y, legVerticalReach, solveHumanPose } = await import('./anim');
  const states = [
    { speedNow: 0, crouch: 0, landT: 0 },
    { speedNow: 3.0, crouch: 0, landT: 0 },
    { speedNow: 5.5, crouch: 0, landT: 0 },
    { speedNow: 7.8, crouch: 0, landT: 0 },
    { speedNow: 0, crouch: 1, landT: 0 },
    { speedNow: 2.4, crouch: 1, landT: 0 },
    { speedNow: 0, crouch: 0, landT: 0.5 },
  ];
  for (const st of states) {
    for (let i = 0; i < 32; i++) {
      const pose = solveHumanPose({
        alive: true,
        speedNow: st.speedNow,
        animT: (i / 32) * Math.PI * 2,
        crouch: st.crouch,
        pitch: 0,
        yaw: 0,
        onGround: true,
        landT: st.landT,
      });
      const rL = legVerticalReach(pose.legL.hipX, pose.legL.kneeX, pose.legL.ankleX);
      const rR = legVerticalReach(pose.legR.hipX, pose.legR.kneeX, pose.legR.ankleX);
      const lowestBootY = (pose.hipY - HIP_OFFSET_Y) - Math.max(rL, rR);
      assert.ok(Math.abs(lowestBootY) < 0.005, `boot drifted ${lowestBootY} at ${JSON.stringify(st)}`);
    }
  }
});

test('solveHumanPose leans forward on sprint/crouch and collapses flat on death', async () => {
  const { solveHumanPose } = await import('./anim');
  const sprint = solveHumanPose({ alive: true, speedNow: 7.5, animT: 0.4, crouch: 0, pitch: 0, yaw: 0, onGround: true });
  const crouch = solveHumanPose({ alive: true, speedNow: 0, animT: 0, crouch: 1, pitch: 0, yaw: 0, onGround: true });
  assert.ok(sprint.torsoX < -0.1, 'sprint should lean forward (-RX)');
  assert.ok(crouch.torsoX < -0.2, 'crouch should lean forward (-RX)');

  // Opposite-phase thigh swing while moving
  assert.ok(sprint.legL.hipX * sprint.legR.hipX < 0, 'moving legs should swing opposite each other');

  const dead = solveHumanPose({ alive: false, speedNow: 0, animT: 0, crouch: 0, pitch: 0, yaw: 0, deathT: 1.0 });
  assert.ok(dead.deathRootY <= 0.12 && dead.hipY <= 0.15, 'fallen body should stay flat on ground');
  assert.ok(dead.deathTiltX > 1.4, 'fallen body should lie down');
  assert.ok(dead.deathArmSpread > 0.9, 'fallen arms should splay outward naturally');
});

test('playerCameraMotion provides grounded stride dip, breathing, strafe bank, and landing squash', async () => {
  const { playerCameraMotion } = await import('./anim');
  const idle = playerCameraMotion({ bob: 0, speedNow: 0, sprint: 0, crouch: 0, onGround: true, landT: 0, strafeInput: 0, ads: 0, time: 0.5 });
  assert.ok(Math.abs(idle.offX) < 1e-6 && Math.abs(idle.offY) < 0.01);

  const run = playerCameraMotion({ bob: Math.PI / 2, speedNow: 7.0, sprint: 1, crouch: 0, onGround: true, landT: 0, strafeInput: 1, ads: 0, time: 0 });
  assert.ok(run.offY < -0.04, 'stride should dip downward naturally');
  assert.ok(run.roll < 0, 'strafing right should bank slightly right');

  const land = playerCameraMotion({ bob: 0, speedNow: 0, sprint: 0, crouch: 0, onGround: true, landT: 0.5, strafeInput: 0, ads: 0, time: 0 });
  assert.ok(land.offY < -0.1, 'landing should compress camera downward');
  assert.ok(land.pitchOff < -0.02, 'landing should dip pitch briefly');
});

test('solveMedkitTimeline executes full 4-stage open/wrap/close sequence smoothly', async () => {
  const { solveMedkitTimeline } = await import('./anim');
  const start = solveMedkitTimeline(0);
  const open = solveMedkitTimeline(0.36);
  const wrap = solveMedkitTimeline(0.55);
  const closing = solveMedkitTimeline(0.79);
  const end = solveMedkitTimeline(1);

  assert.equal(start.gunHide, 0);
  assert.equal(start.kitLift, 0);
  assert.equal(start.lidOpen, 0);
  assert.equal(start.wrapEnv, 0);

  assert.equal(open.gunHide, 1, 'weapon should be tucked away while opening kit');
  assert.equal(open.kitLift, 1, 'kit should be fully raised');
  assert.equal(open.lidOpen, 1, 'lid should be open');

  assert.ok(wrap.wrapEnv > 0.9, 'gauze wrapping should be fully active mid-heal');
  assert.ok(wrap.wrapPhase > 0.4 && wrap.wrapPhase < 0.6);
  assert.ok(wrap.ampoulePulse > 0, 'bio-heal ampoule should pulse while lid is open');

  assert.ok(closing.lidOpen > 0 && closing.lidOpen < 1, 'lid should smoothly close');
  assert.equal(end.gunHide, 0, 'weapon returns cleanly after healing');
  assert.equal(end.kitLift, 0, 'kit stows cleanly after healing');
  assert.equal(end.lidOpen, 0, 'lid finishes closed');
});

test('solveReloadTimeline drops mag, hides briefly, seats fresh mag, pulls bolt, and guides left hand', async () => {
  const { solveReloadTimeline } = await import('./anim');
  const start = solveReloadTimeline(0);
  const eject = solveReloadTimeline(0.30);
  const swapped = solveReloadTimeline(0.40);
  const seat = solveReloadTimeline(0.69);
  const bolt = solveReloadTimeline(0.84);
  const end = solveReloadTimeline(1);

  assert.equal(start.magDrop, 0);
  assert.equal(start.magVisible, 1);
  assert.equal(start.handMode, 'guard');

  assert.ok(eject.magDrop > 0.3 && eject.magTilt > 0.5, 'empty mag should tilt and drop');
  assert.equal(eject.handMode, 'mag');

  assert.equal(swapped.magVisible, 0, 'empty mag should disappear briefly during swap');
  assert.ok(seat.seatBump > 0.8, 'fresh mag should bump upward as it locks in');

  assert.equal(bolt.handMode, 'bolt', 'left hand should move to rack charging handle/slide');
  assert.ok(bolt.boltPull > 0.9, 'charging handle/slide should pull fully back');

  assert.equal(end.magDrop, 0);
  assert.equal(end.boltPull, 0);
  assert.equal(end.tilt, 0);
  assert.equal(end.handMode, 'guard');
});

test('healing lowers human head posture and dips first-person camera downward', async () => {
  const { solveHumanPose, playerCameraMotion } = await import('./anim');
  const idlePose = solveHumanPose({ alive: true, speedNow: 0, animT: 0, crouch: 0, pitch: 0, yaw: 0, onGround: true });
  const healPose = solveHumanPose({ alive: true, speedNow: 0, animT: 0, crouch: 0, pitch: 0, yaw: 0, onGround: true, healing: true, healP: 0.5 });

  assert.ok(healPose.healAmt > 0.95);
  assert.ok(healPose.torsoX < idlePose.torsoX, 'operator should lean forward slightly while healing');
  assert.ok(healPose.headX < idlePose.headX, 'operator should look down toward bandage');
  assert.equal(healPose.sprintCarry, 0, 'sprint carry should be suppressed while healing');

  const idleCam = playerCameraMotion({ bob: 0, speedNow: 0, sprint: 0, crouch: 0, onGround: true, landT: 0, strafeInput: 0, ads: 0, time: 0 });
  const healCam = playerCameraMotion({ bob: 0, speedNow: 0, sprint: 0, crouch: 0, onGround: true, landT: 0, strafeInput: 0, ads: 0, time: 0, healing: true, healP: 0.5 });
  assert.ok(healCam.pitchOff < idleCam.pitchOff - 0.08, 'camera should nod down to inspect medkit');
  assert.ok(healCam.offY < idleCam.offY - 0.03, 'camera should dip slightly during heal');
});


