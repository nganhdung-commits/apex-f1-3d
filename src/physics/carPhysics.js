import { CAR_SPEC } from '../config/constants.js';
import { metersToSamples } from '../config/constants.js';

const projCenter = { idx: 0, sNorm: 0, lateral: 0, y: 0, surfaceY: 0, trackY: 0, slope: 0, tx: 0, tz: -1, rx: 1, rz: 0 };
const projFL = { idx: 0, sNorm: 0, lateral: 0, y: 0, surfaceY: 0, trackY: 0, slope: 0, tx: 0, tz: -1, rx: 1, rz: 0 };
const projFR = { idx: 0, sNorm: 0, lateral: 0, y: 0, surfaceY: 0, trackY: 0, slope: 0, tx: 0, tz: -1, rx: 1, rz: 0 };
const projRL = { idx: 0, sNorm: 0, lateral: 0, y: 0, surfaceY: 0, trackY: 0, slope: 0, tx: 0, tz: -1, rx: 1, rz: 0 };
const projRR = { idx: 0, sNorm: 0, lateral: 0, y: 0, surfaceY: 0, trackY: 0, slope: 0, tx: 0, tz: -1, rx: 1, rz: 0 };
const projPit = {};
const aeroOut = { wingAero: 1, downforce: 0, dragForce: 0 };
const surfOut = { surfaceY: 0.16, roadSlope: 0, roadBank: 0 };
const gripOut = { mu: 1.9, avgWear: 100, avgTemp: 84, comp: null };
const fuelOut = { mass: 810, ersPowerW: 0, fuelEmpty: false };

export function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function computeWheelSurfacePlane(car, track, centerProj, fwdX, fwdZ, rightX, rightZ, isLocal) {
  const baseY = Number.isFinite(centerProj.surfaceY) ? centerProj.surfaceY : centerProj.center ? centerProj.center.y + 0.16 : 0.16;
  if (!isLocal) {
    const tSlope = Number.isFinite(centerProj.slope) ? Math.tan(centerProj.slope) : 0;
    const tBank = Number.isFinite(centerProj.bankAngle) ? Math.tan(centerProj.bankAngle) : 0;
    const tx = centerProj.tx || 0;
    const tz = centerProj.tz ?? -1;
    const rx = centerProj.rx ?? 1;
    const rz = centerProj.rz || 0;
    const dYdFwd = (fwdX * tx + fwdZ * tz) * tSlope + (fwdX * rx + fwdZ * rz) * tBank;
    const dYdRight = (rightX * tx + rightZ * tz) * tSlope + (rightX * rx + rightZ * rz) * tBank;
    const fz = CAR_SPEC.frontAxleZ;
    const raz = CAR_SPEC.rearAxleZ;
    const hw = CAR_SPEC.halfTrackWidth;
    const flY = baseY + fz * dYdFwd - hw * dYdRight;
    const frY = baseY + fz * dYdFwd + hw * dYdRight;
    const rlY = baseY - raz * dYdFwd - hw * dYdRight;
    const rrY = baseY - raz * dYdFwd + hw * dYdRight;
    if (car.wheelSurfaceY) {
      car.wheelSurfaceY[0] = flY;
      car.wheelSurfaceY[1] = frY;
      car.wheelSurfaceY[2] = rlY;
      car.wheelSurfaceY[3] = rrY;
    } else {
      car.wheelSurfaceY = [flY, frY, rlY, rrY];
    }
    surfOut.surfaceY = baseY;
    surfOut.roadSlope = Math.atan(dYdFwd);
    surfOut.roadBank = Math.atan(dYdRight);
    return surfOut;
  }

  const fz = CAR_SPEC.frontAxleZ;
  const rz = CAR_SPEC.rearAxleZ;
  const hw = CAR_SPEC.halfTrackWidth;

  track.projectToTrack(car.x + fwdX * fz - rightX * hw, car.z + fwdZ * fz - rightZ * hw, centerProj.idx, projFL, centerProj.sNorm);
  track.projectToTrack(car.x + fwdX * fz + rightX * hw, car.z + fwdZ * fz + rightZ * hw, centerProj.idx, projFR, centerProj.sNorm);
  track.projectToTrack(car.x - fwdX * rz - rightX * hw, car.z - fwdZ * rz - rightZ * hw, centerProj.idx, projRL, centerProj.sNorm);
  track.projectToTrack(car.x - fwdX * rz + rightX * hw, car.z - fwdZ * rz + rightZ * hw, centerProj.idx, projRR, centerProj.sNorm);

  const flY = Number.isFinite(projFL.surfaceY) ? projFL.surfaceY : baseY;
  const frY = Number.isFinite(projFR.surfaceY) ? projFR.surfaceY : baseY;
  const rlY = Number.isFinite(projRL.surfaceY) ? projRL.surfaceY : baseY;
  const rrY = Number.isFinite(projRR.surfaceY) ? projRR.surfaceY : baseY;

  if (car.wheelSurfaceY) {
    car.wheelSurfaceY[0] = flY;
    car.wheelSurfaceY[1] = frY;
    car.wheelSurfaceY[2] = rlY;
    car.wheelSurfaceY[3] = rrY;
  } else {
    car.wheelSurfaceY = [flY, frY, rlY, rrY];
  }

  const frontY = 0.5 * (flY + frY);
  const rearY = 0.5 * (rlY + rrY);
  const leftY = 0.5 * (flY + rlY);
  const rightY = 0.5 * (frY + rrY);
  const avgY = 0.25 * (flY + frY + rlY + rrY);

  surfOut.surfaceY = Math.max(baseY - 0.01, avgY);
  surfOut.roadSlope = Math.atan2(frontY - rearY, CAR_SPEC.wheelbase);
  surfOut.roadBank = Math.atan2(rightY - leftY, hw * 2);
  return surfOut;
}

function computeTireGrip(car, isRain) {
  const comp = CAR_SPEC.compounds[car.compound] || CAR_SPEC.compounds.soft;
  const avgWear = (car.tireWear[0] + car.tireWear[1] + car.tireWear[2] + car.tireWear[3]) * 0.25;
  const cliffLoss = avgWear < 32 ? (32 - avgWear) * 0.011 : 0;
  const wearFactor = Math.max(0.48, 0.78 + 0.22 * (avgWear / 100) - cliffLoss);
  const avgTemp = (car.tireTemp[0] + car.tireTemp[1] + car.tireTemp[2] + car.tireTemp[3]) * 0.25;

  let tempFactor = 1;
  if (avgTemp < comp.optLow) {
    tempFactor = 1 - Math.min(0.12, (comp.optLow - avgTemp) * 0.004);
  } else if (avgTemp > comp.optHigh + 10) {
    tempFactor = 1 - Math.min(0.16, (avgTemp - (comp.optHigh + 10)) * 0.007);
  }

  let weatherFactor = 1;
  if (isRain) {
    if (car.compound === 'wet') weatherFactor = 1.14;
    else if (car.compound === 'inter') weatherFactor = 1.04;
    else weatherFactor = 0.62;
  }

  const surfFactor = car.offTrack ? 0.60 : car.onCurb ? 0.88 - 0.06 * (car.kerbDepth || 0) : 1.0;
  const puncFactor = car.punctured ? 0.78 : 1;

  gripOut.mu = 1.9 * comp.grip * wearFactor * tempFactor * surfFactor * weatherFactor * puncFactor;
  gripOut.avgWear = avgWear;
  gripOut.avgTemp = avgTemp;
  gripOut.comp = comp;
  return gripOut;
}

function updateTireWearAndTemp(car, dt, speed, throttle, brake, absOn, isRain, track, raceState, onPuncture) {
  if (raceState?.sessionMode === 'timetrial') {
    car.tireWear[0] = 100;
    car.tireWear[1] = 100;
    car.tireWear[2] = 100;
    car.tireWear[3] = 100;
    car.tireTemp[0] = 88;
    car.tireTemp[1] = 88;
    car.tireTemp[2] = 88;
    car.tireTemp[3] = 88;
    car.punctured = false;
    car.puncturedWheel = -1;
    car.flatSpot = 0;
    return;
  }
  if (speed <= 1) return;
  const comp = CAR_SPEC.compounds[car.compound] || CAR_SPEC.compounds.soft;
  const excessSlip = Math.max(0, car.slipRatio - 0.14);
  const baseHeat = (speed / 74) * 3.9 + throttle * 0.85;
  const latSlipHeat = Math.min(4.2, Math.abs(car.ay) * 0.075) + Math.min(7.5, excessSlip * 11);
  const latLoadHeat = Math.max(-0.35, Math.min(0.35, (car.ay / 30) * 0.35));
  const heatFL = baseHeat + latSlipHeat * (1 + latLoadHeat) + brake * 1.85;
  const heatFR = baseHeat + latSlipHeat * (1 - latLoadHeat) + brake * 1.85;
  const heatRL = baseHeat + latSlipHeat * (1 + latLoadHeat * 0.85) + throttle * 0.95;
  const heatRR = baseHeat + latSlipHeat * (1 - latLoadHeat * 0.85) + throttle * 0.95;

  let avgTemp = 0;
  for (let i = 0; i < 4; i++) {
    const h = i === 0 ? heatFL : i === 1 ? heatFR : i === 2 ? heatRL : heatRR;
    const cool = (car.tireTemp[i] - 32) * (0.048 + (speed / 94) * 0.044);
    car.tireTemp[i] = Math.max(40, Math.min(132, car.tireTemp[i] + (h - cool) * dt));
    avgTemp += car.tireTemp[i];
  }
  avgTemp *= 0.25;

  const distM = speed * dt;
  const lapsDenom = Math.max(2, raceState.sessionMode === 'quali' ? 6 : raceState.totalLaps || 5);
  const lifeDist = Math.max(6000, lapsDenom * track.totalLength) * comp.raceLifeFrac;
  const overheatMul = avgTemp > 116 ? 1.28 : 1;
  const wrongWetMul = !isRain && (car.compound === 'wet' || car.compound === 'inter') ? 1.45 : 1;
  const wearMul = Math.min(
    1.75,
    (1 + Math.max(0, car.slipRatio - 0.25) * 1.15 + Math.min(0.28, Math.abs(car.ay) * 0.008)) * overheatMul * wrongWetMul
  );
  const baseWear = (95 / Math.max(2000, lifeDist)) * distM * wearMul;
  const latLoad = Math.max(-0.08, Math.min(0.08, car.ay * 0.003));
  const fMul = 1 + brake * 0.12 - throttle * 0.05;
  const rMul = 1 + throttle * 0.12 - brake * 0.05;

  car.tireWear[0] = Math.max(5, car.tireWear[0] - baseWear * (fMul + latLoad));
  car.tireWear[1] = Math.max(5, car.tireWear[1] - baseWear * (fMul - latLoad));
  car.tireWear[2] = Math.max(5, car.tireWear[2] - baseWear * (rMul + latLoad * 0.7));
  car.tireWear[3] = Math.max(5, car.tireWear[3] - baseWear * (rMul - latLoad * 0.7));

  if (!car.punctured) {
    for (let i = 0; i < 4; i++) {
      if (car.tireWear[i] <= 5.05) {
        car.punctured = true;
        car.puncturedWheel = i;
        onPuncture?.(car, i);
        break;
      }
    }
  }

  if (car.controllerType === 'local' && !absOn && brake > 0.65 && car.slipRatio > 0.5 && speed > 18) {
    car.flatSpot = Math.min(1, car.flatSpot + dt * 0.35);
  }
}

function computeAero(car, allCars, fwdX, fwdZ, rightX, rightZ, speed, out) {
  let slipstream = 0;
  let dirtyAir = 0;
  if (speed > 20 && allCars.length > 1) {
    for (let i = 0; i < allCars.length; i++) {
      const other = allCars[i];
      if (other === car || other.pitting || !other.active) continue;
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 3600 && d2 > 9) {
        const ahead = dx * fwdX + dz * fwdZ;
        const lat = Math.abs(dx * rightX + dz * rightZ);
        if (ahead > 3 && ahead < 60 && lat < 2.8) {
          const strength = (1 - ahead / 60) * (1 - lat / 2.8);
          if (strength > slipstream) slipstream = strength;
          if (ahead < 24 && Math.abs(car.ay) > 4.5) {
            const da = 1 - ahead / 24;
            if (da > dirtyAir) dirtyAir = da;
          }
        }
      }
    }
  }

  car.slipstream = slipstream;
  car.dirtyAir = dirtyAir;
  const wingAero = 0.65 + 0.35 * (car.frontWing / 100);
  const dfCoef = (car.drsActive ? 2.25 : 3.35) * (1 - dirtyAir * 0.18);
  const ersTopSpeedDrag = car.ersActive ? 0.89 : 1.0;
  const dragCoef = (car.drsActive ? 0.68 : 0.88) * (1 - slipstream * 0.24) * ersTopSpeedDrag;
  const v2 = speed * speed;

  out.wingAero = wingAero;
  out.downforce = dfCoef * v2;
  out.dragForce = dragCoef * v2;
  return out;
}

function updateFuelAndErs(car, dt, speed, throttle, brake, isRacing, isTimeTrial = false) {
  if (isTimeTrial) {
    car.fuelKg = 10;
  } else if (isRacing && !car.pitting && !car.finished) {
    const burn = ((speed * dt) / 1000) * (0.55 + throttle * 1.65) + 0.004 * dt;
    car.fuelKg = Math.max(0, car.fuelKg - burn);
  }
  const fuelEmpty = car.fuelKg <= 0.001;
  const mode = car.ersMode || (car.ersActive ? 'overtake' : 'balanced');
  const harvestRate = mode === 'off' ? 24 : 14;
  const liftHarvest = mode === 'off' && throttle < 0.1 && speed > 22 ? 4.0 * dt : 0;
  car.ersHarvesting = (brake > 0.12 && speed > 12 && car.ers < 100) || (liftHarvest > 0 && car.ers < 100);
  if (car.ersHarvesting) {
    car.ers = Math.min(100, car.ers + brake * harvestRate * dt + liftHarvest);
  }

  let ersPowerW = 0;
  if (!fuelEmpty && mode === 'overtake' && throttle > 0.25 && car.ers > 0.5) {
    ersPowerW = 145000;
    car.ers = Math.max(0, car.ers - 7.5 * dt);
    if (car.ers <= 0.5) {
      car.ersMode = 'balanced';
      car.ersActive = false;
    } else {
      car.ersActive = true;
    }
  } else if (!fuelEmpty && mode === 'balanced' && throttle > 0.5 && speed > 22 && car.ers > 10) {
    ersPowerW = 55000;
    car.ers = Math.max(0, car.ers - 2.0 * dt);
    car.ersActive = false;
  } else {
    car.ersActive = false;
  }

  fuelOut.mass = 798 + car.fuelKg;
  fuelOut.ersPowerW = ersPowerW;
  fuelOut.fuelEmpty = fuelEmpty;
  return fuelOut;
}

export function resolveWallImpact(car, wallSide, nx, nz, tx, tz, ctx, isPitWall = false) {
  const { particles, audio, onTrauma, onBanner, onDiagEvent, track } = ctx;
  const isLocal = car.controllerType === 'local';
  const vn = car.vx * nx + car.vz * nz;
  const impactSpd = Math.max(0, vn);
  const vt = car.vx * tx + car.vz * tz;
  const tangSpd = Math.abs(vt);
  if (impactSpd <= 0.2) return false;

  if (isPitWall || car.inPitLane) car.pitWallHits = (car.pitWallHits || 0) + 1;
  else car.wallHits = (car.wallHits || 0) + 1;

  onDiagEvent?.({
    type: isPitWall || car.inPitLane ? 'pitWallHit' : 'wallHit',
    trackId: track?.id,
    carId: car.id,
    lap: car.lap,
    sNorm: Number((car.sNorm || 0).toFixed(4)),
    lateral: Number((car.lateral || 0).toFixed(2)),
    speedKmh: Math.round(car.speed * 3.6),
    angleErr: Number((car.lastAngleErr || 0).toFixed(3)),
    inPitLane: !!car.inPitLane,
  });

  car.wallHitTimer = 3;
  const angleDeg = Math.atan2(impactSpd, Math.max(0.1, tangSpd)) * 57.2958;
  let tangKeep = 0.9;
  let bounceFrac = 0.08;
  const wallHeading = Math.atan2(-tx, -tz);
  const alignErr = wrapAngle(wallHeading - car.heading);

  if (angleDeg < 18) {
    tangKeep = 0.88 + Math.max(0, 1 - impactSpd / 18) * 0.04;
    bounceFrac = 0.08;
    if (!car.inReverse && Math.abs(alignErr) < 1.2) {
      car.heading = wrapAngle(car.heading + Math.max(-0.1, Math.min(0.1, alignErr * 0.3)));
    }
    const yawAlign = Math.max(-0.85, Math.min(0.85, alignErr * 0.9));
    car.yawRate = car.yawRate * 0.45 + yawAlign * 0.45;
    if (tangSpd > 20) particles?.spawnSpark(car.x + nx * 0.85, car.y + 0.3, car.z + nz * 0.85, car.vx, car.vz, car.heading);
    const dmgOn = ctx.settings?.damageEnabled !== false;
    if (impactSpd >= 3.2) {
      if (dmgOn) car.frontWing = Math.max(30, car.frontWing - (impactSpd - 3.2) * 0.6);
      if (isLocal) {
        onTrauma?.(Math.min(0.24, impactSpd * 0.022));
        audio?.impact(Math.min(0.45, impactSpd * 0.032), false);
      }
    }
  } else if (angleDeg <= 45) {
    tangKeep = 0.82 + (1 - (angleDeg - 18) / 27) * 0.08;
    bounceFrac = 0.14 + ((angleDeg - 18) / 27) * 0.08;
    if (!car.inReverse && Math.abs(alignErr) < 1.35) {
      car.heading = wrapAngle(car.heading + Math.max(-0.16, Math.min(0.16, alignErr * 0.38)));
    }
    const deflect = wallSide * Math.min(0.85, 0.25 + impactSpd * 0.028);
    const dampedYaw = car.yawRate * wallSide < 0 ? car.yawRate * 0.15 : car.yawRate * 0.4;
    car.yawRate = Math.max(-0.85, Math.min(0.85, dampedYaw + (car.inReverse ? 0 : deflect * 0.55)));
    if (ctx.settings?.damageEnabled !== false) {
      car.frontWing = Math.max(25, car.frontWing - Math.min(26, impactSpd * impactSpd * 0.038));
    }
    if (impactSpd > 5.5) particles?.spawnSpark(car.x + nx * 0.85, car.y + 0.35, car.z + nz * 0.85, car.vx, car.vz, car.heading);
    if (impactSpd > 14) particles?.spawnDebris?.(car.x + nx * 0.8, car.y + 0.35, car.z + nz * 0.8, car.vx * 0.3, car.vz * 0.3, 4);
    if (isLocal) {
      onTrauma?.(Math.min(0.55, impactSpd * 0.026));
      audio?.impact(Math.min(0.78, impactSpd * 0.042), false);
    }
  } else {
    tangKeep = 1 - (0.65 + Math.min(0.2, (impactSpd / 34) * 0.2));
    bounceFrac = 0.24;
    car.yawRate *= 0.2;
    car.pitch = Math.max(-0.09, car.pitch - Math.min(0.068, impactSpd * 0.0024));
    if (ctx.settings?.damageEnabled !== false && impactSpd > 8) {
      const dmg = impactSpd > 25 ? Math.max(28, Math.min(55, impactSpd * impactSpd * 0.062)) : Math.min(35, impactSpd * impactSpd * 0.048);
      car.frontWing = Math.max(20, car.frontWing - dmg);
      if (isLocal && impactSpd > 25) {
        onBanner?.('HƯ HẠI CÁNH TRƯỚC! VÀO PIT ĐỂ SỬA', 2.4, '#ff9f0a');
      }
    }
    if (ctx.settings?.damageEnabled !== false && impactSpd > 38 && !car.punctured) {
      const wheelIdx = wallSide > 0 ? 1 : 0;
      car.tireWear[wheelIdx] = Math.min(car.tireWear[wheelIdx], 5);
      car.punctured = true;
      car.puncturedWheel = wheelIdx;
      if (isLocal) onBanner?.('VA CHẠM CỰC MẠNH! THỦNG LỐP TRƯỚC — LẾT VỀ PIT (120 KM/H)!', 3.2, '#ff3b30');
    }
    if (impactSpd > 11) {
      for (let i = 0; i < 3; i++) {
        particles?.spawnSpark(car.x + nx * 0.8, car.y + 0.35, car.z + nz * 0.8, car.vx * 0.4, car.vz * 0.4, car.heading);
      }
      particles?.spawnDebris?.(car.x + nx * 0.8, car.y + 0.35, car.z + nz * 0.8, car.vx * 0.25, car.vz * 0.25, 8);
    }
    if (isLocal) {
      onTrauma?.(Math.min(0.95, 0.25 + impactSpd * 0.032));
      audio?.impact(Math.min(1, 0.35 + impactSpd * 0.038), true);
    }
  }

  const bounce = Math.min(12, Math.max(1.2, impactSpd * bounceFrac));
  car.vx = tx * (vt * tangKeep) - nx * bounce;
  car.vz = tz * (vt * tangKeep) - nz * bounce;
  car.speed = Math.hypot(car.vx, car.vz);
  return true;
}

export function snapshotPrevState(car) {
  car.prevX = car.x;
  car.prevY = car.y;
  car.prevZ = car.z;
  car.prevHeading = car.heading;
  car.prevLateral = car.lateral;
}

export function interpolateRenderState(car, alpha) {
  car.renderX = car.prevX + (car.x - car.prevX) * alpha;
  car.renderY = car.prevY + (car.y - car.prevY) * alpha;
  car.renderZ = car.prevZ + (car.z - car.prevZ) * alpha;
  const dh = wrapAngle(car.heading - car.prevHeading);
  car.renderHeading = wrapAngle(car.prevHeading + dh * alpha);
}

export function sanitizeCarState(car, track, diag) {
  if (
    !Number.isFinite(car.x) ||
    !Number.isFinite(car.z) ||
    !Number.isFinite(car.vx) ||
    !Number.isFinite(car.vz) ||
    !Number.isFinite(car.heading)
  ) {
    const idx = ((car.trackIdx % track.samples) + track.samples) % track.samples;
    const pt = track.points[idx];
    const tan = track.tangents[idx];
    car.x = pt.x;
    car.y = pt.y + 0.16;
    car.z = pt.z;
    car.vx = 0;
    car.vz = 0;
    car.yawRate = 0;
    car.heading = Math.atan2(-tan.x, -tan.z);
    if (diag) diag.nanFixes++;
  }
}

export function stepCarPhysics(car, dt, ctx) {
  if (!car.active) return;
  const { track, cars, state, settings, rules, pitStop, particles, diag, audio } = ctx;
  const isLocal = car.controllerType === 'local';
  const isRain = settings.theme === 'rain';

  if (car.ghostTimer > 0) car.ghostTimer = Math.max(0, car.ghostTimer - dt);

  const sinH = Math.sin(car.heading);
  const cosH = Math.cos(car.heading);
  const fwdX = -sinH;
  const fwdZ = -cosH;
  const rightX = cosH;
  const rightZ = -sinH;

  let vLong = car.vx * fwdX + car.vz * fwdZ;
  let vLat = car.vx * rightX + car.vz * rightZ;
  const speed = Math.hypot(car.vx, car.vz);
  let throttle = car.inThrottle;
  let brake = car.inBrake;
  const steerIn = car.inSteer;

  if (state.phase === 'countdown') {
    car.rpm += (CAR_SPEC.idleRpm + throttle * 6500 - car.rpm) * Math.min(1, dt * 12);
    if (isLocal && throttle > 0.35 && state.lightsLit >= 1 && state.jumpStartPenalty === 0 && !settings.autoTestBot) {
      state.jumpStartPenalty = 5;
      ctx.onBanner?.('XUẤT PHÁT SỚM! +5.0s PENALTY (VÀO PIT ĐỂ TRẢ)', 2.8, '#ff3b30');
      audio?.beep(240, 0.3);
    }
    car.vx = 0;
    car.vz = 0;
    car.speed = 0;
    car.vLong = 0;
    car.vLat = 0;
    car.inReverse = false;
    car.reverseHoldTimer = 0;
    car.drsAvail = false;
    car.drsActive = false;
    return;
  }

  const prevLateral = Number.isFinite(car.prevLateral) ? car.prevLateral : car.lateral;
  track.projectToTrack(car.x, car.z, car.trackIdx, projCenter, car.sNorm);
  car.trackIdx = projCenter.idx;
  car.sNorm = projCenter.sNorm;
  car.lateral = projCenter.lateral;

  const surf = computeWheelSurfacePlane(car, track, projCenter, fwdX, fwdZ, rightX, rightZ, isLocal);
  car.y = surf.surfaceY;

  if (pitStop.handleCarPitState(car, dt, projCenter, ctx)) {
    car.prevX = car.x;
    car.prevZ = car.z;
    car.prevY = car.y;
    return;
  }

  const hw = track.getTrackHalfWidth(projCenter.sNorm);
  const absLat = Math.abs(projCenter.lateral);
  const pitSide = track.pitSide ?? -1;
  const inPitArea =
    (!track.hasCustomPitSpline && track.isInPitRange(projCenter.sNorm) && projCenter.lateral * pitSide > 0) ||
    (track.hasCustomPitSpline &&
      (car.inPitLane || ((track.isInPitEntryGate(projCenter.sNorm) || track.isInPitExitGate(projCenter.sNorm)) && projCenter.lateral * pitSide > hw - 0.5)));

  car.onCurb = !car.inPitLane && !inPitArea && absLat > hw - 0.18 && absLat < hw + 1.38;
  car.offTrack = !car.inPitLane && !inPitArea && absLat > hw + 1.4;

  if (car.onCurb) {
    car.kerbSide = projCenter.lateral >= 0 ? 1 : -1;
    if (absLat < hw + 0.48) car.kerbDepth = Math.max(0, Math.min(1, (absLat - (hw - 0.18)) / 0.66));
    else if (absLat <= hw + 1.05) car.kerbDepth = 1;
    else car.kerbDepth = Math.max(0, Math.min(1, (hw + 1.38 - absLat) / 0.33));

    const freq = speed / 0.52;
    car.kerbPhase = (car.kerbPhase + dt * freq * Math.PI * 2) % (Math.PI * 2);
    const amp = Math.min(0.056, 0.012 + speed * 0.00062) * car.kerbDepth;
    const bump = Math.sin(car.kerbPhase) * amp;
    car.suspensionBump += (bump - car.suspensionBump) * Math.min(1, dt * 42);
    if (isLocal && speed > 10) ctx.onTrauma?.(Math.min(0.085, car.kerbDepth * speed * 0.00095));
  } else {
    car.kerbSide = 0;
    car.kerbDepth = 0;
    const puncBump = car.punctured && speed > 4 ? Math.sin(car.wheelSpin * 2) * Math.min(0.024, speed * 0.0007) : 0;
    car.suspensionBump += (puncBump - car.suspensionBump) * Math.min(1, dt * 20);
  }

  if (isLocal && !settings.autoTestBot && settings.brakeAssist && !car.inPitLane) {
    const lookM = Math.max(25, Math.min(125, speed * 1.45));
    const aheadIdx = (car.trackIdx + metersToSamples(lookM, track)) % track.samples;
    const recSpd = track.recSpeeds[aheadIdx];
    if (vLong > recSpd + 2.8) {
      brake = Math.max(brake, Math.min(1, (vLong - recSpd) * 0.15));
      throttle *= 0.15;
    }
  }

  rules.updateCarDrs(car, brake, speed, cars, track, state, settings);

  const highSpdSteer = speed > 50 ? 1 + (speed - 50) * 0.013 : 1;
  const maxSteer = 0.46 / ((1 + speed * 0.025) * highSpdSteer);
  let targetSteer = steerIn * maxSteer;
  if (Math.abs(steerIn) < 0.04 && speed > 6) {
    // Self-aligning torque: stabilize yaw rate instead of feeding back into spin
    targetSteer += car.yawRate * Math.min(0.06, speed * 0.0008);
  }
  if (car.punctured && car.puncturedWheel >= 0 && speed > 6) {
    const pullSign = car.puncturedWheel === 0 || car.puncturedWheel === 2 ? -1 : 1;
    targetSteer += pullSign * Math.min(0.035, speed * 0.0008);
  }
  const steerReturnRate = Math.abs(steerIn) < 0.04 ? 17 : 13;
  car.steerAngle += (targetSteer - car.steerAngle) * (1 - Math.exp(-steerReturnRate * dt));

  const { mass, ersPowerW, fuelEmpty } = updateFuelAndErs(
    car,
    dt,
    speed,
    throttle,
    brake,
    state.phase === 'racing',
    state.sessionMode === 'timetrial'
  );
  const aero = computeAero(car, cars, fwdX, fwdZ, rightX, rightZ, speed, aeroOut);
  const totalDownLoad = mass * 9.81 + aero.downforce;
  const longTransfer = Math.max(-2800, Math.min(2800, car.ax * mass * 0.095));
  const frontLoad = Math.max(1500, totalDownLoad * 0.46 * aero.wingAero - longTransfer);
  const rearLoad = Math.max(1500, totalDownLoad * 0.54 + longTransfer);

  const latTransfer = Math.max(-totalDownLoad * 0.28, Math.min(totalDownLoad * 0.28, (mass * car.ay * CAR_SPEC.cgHeight) / (CAR_SPEC.halfTrackWidth * 2)));
  const frontInnerLoad = Math.max(400, frontLoad * 0.5 - Math.abs(latTransfer) * 0.48);
  const frontOuterLoad = frontLoad - frontInnerLoad;
  const latSensitivity = 1 - Math.min(0.11, (Math.abs(latTransfer) / Math.max(1, totalDownLoad)) * 0.34);

  const { mu, avgTemp } = computeTireGrip(car, isRain);
  const lf = 1.65;
  const lr = 1.65;
  const isManualLocal = isLocal && !settings.autoTestBot;

  if (isManualLocal && vLong < 0.35 && brake > 0.35 && throttle < 0.05) {
    car.reverseHoldTimer = (car.reverseHoldTimer || 0) + dt;
  } else {
    car.reverseHoldTimer = 0;
  }

  const manualRev = isManualLocal && (car.reverseHoldTimer >= 0.35 || (vLong < -0.25 && brake > 0.25 && throttle < 0.05));
  const aiRev = !isManualLocal && !!car.aiReversing && vLong < 2.5;
  const wantReverse = manualRev || aiRev;
  car.inReverse = wantReverse || vLong < -0.45;

  const absOn = !isLocal || settings.abs || settings.autoTestBot;
  let brakeForce = 0;
  let reverseForce = 0;
  let frontLockRatio = 0;
  let actualF = 0;
  let actualR = 0;

  if (wantReverse) {
    if (vLong > -6.94) reverseForce = -Math.max(0.6, brake) * 5800;
  } else if (brake > 0.02) {
    const bias = Math.max(0.50, Math.min(0.65, car.brakeBiasFront ?? CAR_SPEC.brakeBiasFront));
    const reqBrk = brake * Math.min(45000, totalDownLoad * 1.52);
    const reqF = reqBrk * bias;
    const reqR = reqBrk * (1 - bias);
    const maxFIn = mu * frontInnerLoad * 1.18;
    const maxF = maxFIn + mu * frontOuterLoad * 1.18;
    const maxR = mu * rearLoad * 1.16;

    actualF = Math.min(reqF, maxF);
    actualR = Math.min(reqR, maxR);
    const innerLock = reqF * 0.5 > maxFIn * 1.05;
    if (!absOn && (reqF > maxF * 0.96 || (innerLock && Math.abs(car.steerAngle) > 0.04))) {
      frontLockRatio = Math.min(1, (reqF - maxFIn * 1.8) / Math.max(1000, maxF));
      actualF = maxF * 0.8;
      car.slipRatio = Math.max(car.slipRatio, 0.45 + frontLockRatio * 0.22);
    }
    if (!absOn && reqR > maxR * 1.02) {
      actualR = maxR * 0.82;
      car.slipRatio = Math.max(car.slipRatio, 0.42);
    }
    brakeForce = actualF + actualR;
  }

  let latForceF = 0;
  let latForceR = 0;
  const tcOn = !isLocal || settings.tc || settings.autoTestBot;

  if (speed > 0.5) {
    const vxSafe = Math.max(Math.abs(vLong), 2.5);
    const dirSign = vLong >= -0.2 ? 1 : -1;
    const alphaF = Math.atan2(vLat - car.yawRate * lf, vxSafe) - car.steerAngle * dirSign;
    const alphaR = Math.atan2(vLat + car.yawRate * lr, vxSafe);
    const offTrackGrip = car.offTrack && speed < 26 ? 1.24 : 1;

    let kerbSpinGrip = 1;
    if (car.onCurb && throttle > 0.7 && Math.abs(car.steerAngle) > 0.022 && speed > 14) {
      const steerFac = Math.min(1, Math.abs(car.steerAngle) * 7.8);
      const thrFac = (throttle - 0.65) / 0.35;
      const spdFac = Math.min(1.25, speed / 48);
      kerbSpinGrip = 1 - Math.min(0.46, car.kerbDepth * steerFac * thrFac * spdFac * (tcOn ? 0.72 : 1.25));
    }

    // 4-wheel Friction Circle combined slip capacity
    const frontLongUtil = Math.min(0.88, actualF / Math.max(1, mu * frontLoad * 1.22));
    const rearBrkUtil = Math.min(0.88, actualR / Math.max(1, mu * rearLoad * 1.38));
    const rearThrUtil = Math.min(0.75, throttle * 0.55 * (tcOn ? 0.65 : 1));
    const frontCircleScale = Math.sqrt(Math.max(0.30, 1 - frontLongUtil * frontLongUtil * 0.72));
    const rearLongUtil = Math.max(rearBrkUtil, rearThrUtil);
    const rearCircleScale = Math.sqrt(Math.max(0.24, 1 - rearLongUtil * rearLongUtil * 0.62));

    const lockGrip = 1 - frontLockRatio * 0.38;
    const peakF = mu * frontLoad * 1.20 * offTrackGrip * latSensitivity * lockGrip * frontCircleScale;
    const peakR = mu * rearLoad * 1.38 * (avgTemp > 118 ? 0.93 : 1) * latSensitivity * kerbSpinGrip * rearCircleScale;

    latForceF = -peakF * Math.sin(1.42 * Math.atan(4.4 * alphaF));
    latForceR = -peakR * Math.sin(1.42 * Math.atan(4.9 * alphaR));
    car.slipRatio = Math.max(Math.abs(alphaF), Math.abs(alphaR));
    car.slipDeg = car.slipRatio * 57.2958;
  } else {
    car.slipRatio = 0;
    car.slipDeg = 0;
  }

  if (car.shiftCooldown > 0) car.shiftCooldown -= dt;
  const wheelRpm = (Math.abs(vLong) / (2 * Math.PI * CAR_SPEC.wheelRadius)) * 60;
  const totalRatio = CAR_SPEC.gearRatios[Math.max(1, car.gear)] * CAR_SPEC.finalDrive;
  const targetRpm = Math.max(CAR_SPEC.idleRpm, Math.min(CAR_SPEC.maxRpm, wheelRpm * totalRatio + throttle * 420));
  car.rpm += (targetRpm - car.rpm) * (1 - Math.exp(-16 * dt));

  const manualBox = isManualLocal && settings.gearbox === 'manual';
  const upshiftKmh = [0, 105, 145, 185, 225, 260, 292, 322, 350];
  const curKmh = Math.max(0, vLong * 3.6);
  if (!car.inReverse && car.shiftCooldown <= 0) {
    if (manualBox) {
      if (car.manualShiftReq > 0 && car.gear < 8) {
        car.gear++;
        car.shiftCooldown = 0.13;
        car.manualShiftReq = 0;
        audio?.shiftPop(true);
        ctx.onHaptic?.(14);
      } else if (car.manualShiftReq < 0 && car.gear > 1) {
        car.gear--;
        car.shiftCooldown = 0.11;
        car.manualShiftReq = 0;
        audio?.shiftPop(false);
        ctx.onHaptic?.(12);
      } else if (speed < 1.5 && car.gear > 1) {
        car.gear = 1;
      }
      car.manualShiftReq = 0;
    } else if (car.gear < 8 && vLong > 10 && (curKmh >= upshiftKmh[car.gear] || car.rpm > 13900)) {
      car.gear++;
      car.shiftCooldown = 0.13;
      if (isLocal) {
        audio?.shiftPop(true);
        ctx.onHaptic?.(12);
      }
    } else if (car.gear > 1 && (curKmh < upshiftKmh[car.gear - 1] * 0.78 || car.rpm < 8600)) {
      car.gear--;
      car.shiftCooldown = 0.11;
      if (isLocal) {
        audio?.shiftPop(false);
        ctx.onHaptic?.(10);
      }
    }
  } else {
    car.manualShiftReq = 0;
  }

  if (isLocal && car.prevThrottle > 0.45 && throttle < 0.12 && car.rpm > 9500) {
    audio?.exhaustPop?.();
  }
  car.prevThrottle = throttle;

  const rpmNorm = Math.max(0, Math.min(1, (car.rpm - 3500) / 11500));
  const baseTorque = (fuelEmpty ? 155 : 435) * (0.86 + 0.18 * Math.sin(rpmNorm * Math.PI * 0.88));
  const shiftCut = car.shiftCooldown > 0.08 ? 0.38 : 1; // ~50ms upshift torque cut
  const revLimiter = car.rpm > 14700 ? Math.max(0, 1 - (car.rpm - 14700) / 300) : 1;
  const wheelDriveF = (baseTorque * totalRatio * 0.9) / CAR_SPEC.wheelRadius;
  const ersDriveF = ersPowerW / Math.max(speed, 15);
  const maxDriveF = Math.min(fuelEmpty ? 4200 : 12200, wheelDriveF + ersDriveF);

  let driveForce = throttle * maxDriveF * shiftCut * revLimiter;
  let engBrake = 0;
  if (!car.inReverse && throttle < 0.08 && vLong > 4) {
    engBrake = (1 - throttle / 0.08) * rpmNorm * totalRatio * 145;
  }

  if (fuelEmpty && vLong > 33.33) {
    driveForce = 0;
    brakeForce = Math.max(brakeForce, Math.min(1, (vLong - 33.33) * 0.28) * 14000);
  }
  if (car.punctured && vLong > 33.8) {
    driveForce = 0;
    brakeForce = Math.max(brakeForce, Math.min(1, (vLong - 33.8) * 0.3) * 12000);
  }
  if ((car.pitLimiterActive || (car.pitSpeedZone && (!isLocal || settings.autoTestBot))) && vLong > CAR_SPEC.pitSpeedLimit) {
    driveForce = 0;
    brakeForce = Math.max(brakeForce, Math.min(1, (vLong - CAR_SPEC.pitSpeedLimit) * 0.38) * 18000);
  }
  if (isLocal && !settings.autoTestBot && car.pitSpeedZone && !car.pitSpeedPenalized && vLong > CAR_SPEC.pitSpeedLimit + 1.8) {
    car.pitSpeedPenalized = true;
    car.timePenalty += 5;
    ctx.onBanner?.('QUÁ TỐC ĐỘ PIT (>80 KM/H)! +5.0s PENALTY', 2.6, '#ff3b30');
    audio?.beep(260, 0.25);
  }

  const maxTraction = mu * rearLoad * 1.38;
  if (driveForce > maxTraction) {
    if (tcOn) {
      driveForce = maxTraction * (car.onCurb ? 0.94 : 0.985);
    } else {
      car.slipRatio = Math.max(car.slipRatio, 0.36);
      driveForce = maxTraction * 0.88;
    }
  }

  const revDrag = !wantReverse && vLong < -0.05 ? 4500 : 0;
  const rollRes = (car.offTrack ? 1650 : 280) + (car.offTrack ? speed * 45 : 0) + revDrag;
  const dir = Math.abs(vLong) < 0.05 ? 0 : Math.sign(vLong);
  const fDrag = dir * aero.dragForce;
  const fRoll = dir * rollRes;
  const fBrk = dir * (brakeForce + (vLong > 0 ? engBrake : 0));

  let longForce = driveForce + reverseForce - fDrag - fRoll - fBrk;
  if (!wantReverse && throttle < 0.05 && Math.abs(vLong) < 0.45) {
    longForce = 0;
    vLong = 0;
    vLat *= 0.2;
    car.yawRate = 0;
    car.inReverse = false;
  }

  const totalLatForce = latForceF * Math.cos(car.steerAngle) + latForceR;
  const izz = 1950;
  const tcYawDamp = tcOn && !car.offTrack && speed >= 8 ? -car.yawRate * (car.onCurb ? 620 : 1320) : 0;
  let kerbTorque = 0;
  if (car.onCurb && speed > 10) {
    if (brake > 0.55) {
      const k = car.kerbDepth * ((brake - 0.5) / 0.5);
      car.slipRatio = Math.max(car.slipRatio, Math.min(0.68, car.slipRatio + k * 0.22));
      const assistScale = absOn || tcOn ? 0.5 : 1.0;
      kerbTorque += car.kerbSide * k * Math.min(850, speed * 14) * assistScale;
    }
    if (throttle > 0.65) {
      const k = car.kerbDepth * ((throttle - 0.6) / 0.4);
      kerbTorque -= car.kerbSide * k * Math.min(1800, speed * 26);
    }
  }

  const totalYawTorque = -lf * latForceF * Math.cos(car.steerAngle) + lr * latForceR + tcYawDamp + kerbTorque;
  const ax = longForce / mass;
  const ay = totalLatForce / mass;

  const accBlend = 1 - Math.exp(-12 * dt);
  car.ax += (ax - car.ax) * accBlend;
  car.ay += (ay - car.ay) * accBlend;

  if (isLocal && state.phase === 'racing') {
    const kmh = speed * 3.6;
    if (kmh > diag.peakKmh) diag.peakKmh = kmh;
    const latG = Math.abs(car.ay) / 9.81;
    if (latG > diag.maxLatG) diag.maxLatG = latG;
    const brkG = Math.max(0, -car.ax) / 9.81;
    if (brkG > diag.maxBrkG) diag.maxBrkG = brkG;
    diag.slipDeg = car.slipDeg;
  }

  vLong += (ax - vLat * car.yawRate) * dt;
  vLat += (ay + vLong * car.yawRate) * dt;

  if (!wantReverse && throttle < 0.05 && Math.abs(vLong) < 0.45) {
    vLong = 0;
    vLat = 0;
    car.inReverse = false;
  }
  if (Math.abs(vLong) < 1.2 && !wantReverse) vLat *= Math.pow(0.05, dt);
  if (vLong < -6.94) vLong = -6.94;
  if (fuelEmpty && vLong > 33.33) vLong = 33.33;
  if (car.punctured && vLong > 34.5) vLong = 34.5;

  const yawDampRate = car.offTrack || speed < 10 ? 1.8 : 3.4;
  car.yawRate += (totalYawTorque / izz) * dt;
  car.yawRate *= Math.exp(-dt * yawDampRate);
  if (Math.abs(vLong) < 0.35) car.yawRate = 0;
  car.heading = wrapAngle(car.heading + car.yawRate * dt);

  const nSin = Math.sin(car.heading);
  const nCos = Math.cos(car.heading);
  const nFwdX = -nSin;
  const nFwdZ = -nCos;
  const nRightX = nCos;
  const nRightZ = -nSin;

  car.vx = nFwdX * vLong + nRightX * vLat;
  car.vz = nFwdZ * vLong + nRightZ * vLat;
  car.vLong = vLong;
  car.vLat = vLat;
  car.speed = Math.hypot(car.vx, car.vz);
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  car.wheelSpin += (vLong / CAR_SPEC.wheelRadius) * dt;

  track.projectToTrack(car.x, car.z, car.trackIdx, projCenter, car.sNorm);
  car.trackIdx = projCenter.idx;
  car.sNorm = projCenter.sNorm;
  car.lateral = projCenter.lateral;

  const nextSurf = computeWheelSurfacePlane(car, track, projCenter, nFwdX, nFwdZ, nRightX, nRightZ, isLocal);
  car.y = nextSurf.surfaceY;
  car.roadSlope += (nextSurf.roadSlope - car.roadSlope) * Math.min(1, dt * 48);
  car.roadBank += (nextSurf.roadBank - car.roadBank) * Math.min(1, dt * 36);

  const targetPitch = Math.max(-0.048, Math.min(0.048, car.ax * 0.0012));
  car.pitch += (targetPitch - car.pitch) * Math.min(1, dt * 11);

  const kerbRoll = car.onCurb ? -car.kerbSide * car.kerbDepth * (0.036 + Math.abs(Math.sin(car.kerbPhase)) * 0.026) : 0;
  const targetRoll = Math.max(-0.075, Math.min(0.075, car.ay * 0.0015 + kerbRoll));
  car.roll += (targetRoll - car.roll) * Math.min(1, dt * 13);

  // Wall & Pit divider collisions
  if (track.hasCustomPitSpline) {
    const pHalfW = (track.pitRange.width || 11) * 0.5;
    const inGate = track.isInPitEntryGate(projCenter.sNorm) || track.isInPitExitGate(projCenter.sNorm);
    const checkPit = car.inPitLane || inGate || (track.isNearPitBounds ? track.isNearPitBounds(car.x, car.z) : true);
    const pitP = checkPit ? track.projectToPitSpline(car.x, car.z, projPit) : null;
    if (pitP && (car.inPitLane || (inGate && pitP.dist <= pHalfW + 3 && projCenter.lateral * pitSide > hw - 0.5))) {
      car.y = pitP.y + 0.155;
      const bound = pHalfW - 0.95;
      if (Math.abs(pitP.lateral) > bound) {
        const side = pitP.lateral > bound ? 1 : -1;
        const clamped = Math.max(-bound, Math.min(bound, pitP.lateral));
        const push = Math.abs(clamped - pitP.lateral) + 0.35;
        car.x -= pitP.rx * side * push;
        car.z -= pitP.rz * side * push;
        resolveWallImpact(car, side, pitP.rx * side, pitP.rz * side, pitP.tx, pitP.tz, ctx, true);
      }
    } else {
      const boundL = track.getLeftWallBound(projCenter.sNorm) - 0.95;
      const boundR = track.getRightWallBound(projCenter.sNorm) - 0.95;
      const hitL = !inGate && projCenter.lateral < -boundL;
      const hitR = projCenter.lateral > boundR;
      if (hitL || hitR) {
        const side = hitR ? 1 : -1;
        const bound = hitR ? boundR : -boundL;
        const delta = bound - projCenter.lateral - side * 0.35;
        car.x += projCenter.rx * delta;
        car.z += projCenter.rz * delta;
        car.lateral = bound - side * 0.35;
        resolveWallImpact(car, side, projCenter.rx * side, projCenter.rz * side, projCenter.tx, projCenter.tz, ctx, false);
      }
    }
  } else {
    if (track.isPitDividerActive(projCenter.sNorm)) {
      const divLat = track.getDividerLat(projCenter.sNorm);
      const margin = 1.28;
      if (prevLateral >= divLat && projCenter.lateral < divLat + margin) {
        const push = divLat + margin + 0.35 - projCenter.lateral;
        car.x += projCenter.rx * push;
        car.z += projCenter.rz * push;
        car.lateral = divLat + margin + 0.35;
        resolveWallImpact(car, -1, -projCenter.rx, -projCenter.rz, projCenter.tx, projCenter.tz, ctx, pitSide > 0);
      } else if (prevLateral < divLat && projCenter.lateral > divLat - margin) {
        const push = divLat - margin - 0.35 - projCenter.lateral;
        car.x += projCenter.rx * push;
        car.z += projCenter.rz * push;
        car.lateral = divLat - margin - 0.35;
        resolveWallImpact(car, 1, projCenter.rx, projCenter.rz, projCenter.tx, projCenter.tz, ctx, pitSide < 0);
      }
    }
    const boundL = track.getLeftWallBound(projCenter.sNorm) - 0.95;
    const boundR = track.getRightWallBound(projCenter.sNorm) - 0.95;
    if (projCenter.lateral < -boundL || projCenter.lateral > boundR) {
      const side = projCenter.lateral > boundR ? 1 : -1;
      const clamped = Math.max(-boundL, Math.min(boundR, projCenter.lateral));
      const delta = clamped - projCenter.lateral - side * 0.35;
      car.x += projCenter.rx * delta;
      car.z += projCenter.rz * delta;
      car.lateral = clamped - side * 0.35;
      resolveWallImpact(car, side, projCenter.rx * side, projCenter.rz * side, projCenter.tx, projCenter.tz, ctx, !!car.inPitLane);
    }
  }

  updateTireWearAndTemp(car, dt, car.speed, throttle, brake, absOn, isRain, track, state, (c, wIdx) => {
    if (c.controllerType === 'local') {
      const names = ['TRƯỚC TRÁI', 'TRƯỚC PHẢI', 'SAU TRÁI', 'SAU PHẢI'];
      ctx.onBanner?.(`NỔ LỐP ${names[wIdx] || ''}! LẾT VỀ PIT (MAX 120 KM/H)!`, 3.2, '#ff3b30');
    }
  });

  if ((car.slipRatio > 0.24 || (brake > 0.72 && car.speed > 24)) && car.speed > 10 && Math.random() < 0.55) {
    const rx = car.x - nFwdX * 1.5;
    const rz = car.z - nFwdZ * 1.5;
    particles?.spawnSkidmark(rx - nRightX * 0.9, car.y, rz - nRightZ * 0.9, car.heading);
    particles?.spawnSkidmark(rx + nRightX * 0.9, car.y, rz + nRightZ * 0.9, car.heading);
    if (car.slipRatio > 0.3 || brake > 0.8) {
      particles?.spawnSmoke(rx, car.y + 0.25, rz, car.vx, car.vz);
    }
    if ((brake > 0.78 || car._aiLockupSmoke) && car.speed > 20 && Math.random() < 0.5) {
      const fx = car.x + nFwdX * 1.55;
      const fz = car.z + nFwdZ * 1.55;
      particles?.spawnSmoke(fx - nRightX * 0.75, car.y + 0.24, fz - nRightZ * 0.75, car.vx, car.vz);
      particles?.spawnSmoke(fx + nRightX * 0.75, car.y + 0.24, fz + nRightZ * 0.75, car.vx, car.vz);
    }
  }

  if (car.offTrack && car.speed > 5 && Math.random() < 0.52) {
    particles?.spawnDust(car.x - nFwdX * 1.5, car.y + 0.22, car.z - nFwdZ * 1.5, car.vx, car.vz);
  }

  if (
    ((car.speed > 69.4 && aero.downforce > 10500 && Math.random() < 0.36) ||
      (car.onCurb && car.speed > 52 && (aero.downforce > 8500 || brake > 0.65) && car.kerbDepth > 0.4 && Math.random() < 0.48)) &&
    !car.offTrack
  ) {
    particles?.spawnSpark(car.x - nFwdX * 1.8, car.y + 0.08, car.z - nFwdZ * 1.8, car.vx, car.vz, car.heading);
  }

  const prevTl = car.trackLimits;
  rules.updateTrackLimits(car, dt, track, ctx.onBanner, audio);
  if (car.trackLimits > prevTl) {
    ctx.onDiagEvent?.({
      type: 'trackLimit',
      trackId: track?.id,
      carId: car.id,
      lap: car.lap,
      sNorm: Number((car.sNorm || 0).toFixed(4)),
      lateral: Number((car.lateral || 0).toFixed(2)),
      speedKmh: Math.round(car.speed * 3.6),
      angleErr: Number((car.lastAngleErr || 0).toFixed(3)),
      inPitLane: !!car.inPitLane,
    });
  }
  rules.updateLapAndProgress(car, dt, state, ctx.onBanner, ctx.onRaceFinish, audio, ctx.onLapComplete);
  sanitizeCarState(car, track, diag);
}
