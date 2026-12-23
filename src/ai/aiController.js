import { CAR_SPEC, metersToNorm, metersToSamples, normDiff } from '../config/constants.js';
import { wrapAngle } from '../physics/carPhysics.js';

const targetPt = { x: 0, z: 0 };
const pitProjOut = {};

function estimateTirePaceFactor(car, isRain) {
  const comp = CAR_SPEC.compounds[car.compound] || CAR_SPEC.compounds.soft;
  const avgWear = (car.tireWear[0] + car.tireWear[1] + car.tireWear[2] + car.tireWear[3]) * 0.25;
  const cliff = avgWear < 35 ? (35 - avgWear) * 0.011 : 0;
  const wearFac = Math.max(0.5, 0.8 + 0.2 * (avgWear / 100) - cliff);
  const avgTemp = (car.tireTemp[0] + car.tireTemp[1] + car.tireTemp[2] + car.tireTemp[3]) * 0.25;
  let tempFac = 1;
  if (avgTemp > comp.optHigh + 10) tempFac = 1 - Math.min(0.18, (avgTemp - (comp.optHigh + 10)) * 0.008);
  let weatherFac = 1;
  if (isRain) weatherFac = car.compound === 'wet' ? 0.94 : car.compound === 'inter' ? 0.9 : 0.62;
  const wingFac = 0.72 + 0.28 * (car.frontWing / 100);
  const puncFac = car.punctured ? 0.55 : 1;
  return Math.max(0.45, Math.min(1.06, Math.sqrt(comp.grip * wearFac * tempFac * weatherFac) * wingFac * puncFac));
}

function resetStuckCar(car, track) {
  const n = track.samples;
  const idx = ((car.trackIdx % n) + n) % n;
  const p = track.points[idx];
  const t = track.tangents[idx];
  car.x = p.x;
  car.y = p.y + 0.16;
  car.z = p.z;
  car.prevX = car.x;
  car.prevY = car.y;
  car.prevZ = car.z;
  car.heading = wrapAngle(Math.atan2(-t.x, -t.z));
  car.prevHeading = car.heading;
  car.vx = t.x * 12;
  car.vz = t.z * 12;
  car.vLong = 12;
  car.vLat = 0;
  car.speed = 12;
  car.lateral = 0;
  car.prevLateral = 0;
  car.yawRate = 0;
  car.aiReversing = false;
  car.inReverse = false;
  car.stuckTimer = 0;
  car.stuckReverseTimer = 0;
  car.stuckReverseElapsed = 0;
  car.stuckRepeats = 0;
  car.hsCheatResets = (car.hsCheatResets || 0) + 1;
  car.ghostTimer = 1.5;
  car.inThrottle = 0.7;
  car.inBrake = 0;
  car.inSteer = 0;
}

function computeMaxAheadCurvature(pitPoints, idx, windowCount = 8) {
  let maxCurv = 0;
  const maxIdx = pitPoints.length - 1;
  const end = Math.min(maxIdx - 1, idx + windowCount);
  for (let i = Math.max(1, idx); i < end; i++) {
    const a = pitPoints[i - 1];
    const b = pitPoints[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len > 0.5) {
      const cross = a.tx * b.tz - a.tz * b.tx;
      const dot = Math.max(-1, Math.min(1, a.tx * b.tx + a.tz * b.tz));
      const curv = Math.abs(Math.atan2(cross, dot)) / len;
      if (curv > maxCurv) maxCurv = curv;
    }
  }
  return maxCurv;
}

export function stepAiDriver(car, dt, track, cars, raceState, settings) {
  if (raceState.phase === 'countdown') {
    car.inThrottle = 0;
    car.inBrake = 1;
    car.inSteer = 0;
    car.aiReversing = false;
    car.stuckTimer = 0;
    car.stuckReverseTimer = 0;
    car.stuckReverseElapsed = 0;
    car.stuckRepeats = 0;
    return;
  }

  if (car.finished) {
    car.inThrottle = 0.22;
    car.inBrake = car.speed > 35 ? 0.5 : 0;
    car.inSteer = 0;
    car.aiReversing = false;
    return;
  }

  const n = track.samples;
  const idx = ((car.trackIdx % n) + n) % n;
  const tan = track.tangents[idx];
  const fwdProjSpd = car.vx * tan.x + car.vz * tan.z;
  const wallL = track.getLeftWallBound(car.sNorm);
  const wallR = track.getRightWallBound(car.sNorm);
  const minWallClear = Math.min(wallL + car.lateral, wallR - car.lateral);
  const trackYaw = Math.atan2(-tan.x, -tan.z);
  const headingErr = wrapAngle(trackYaw - car.heading);
  const headingErrDeg = Math.abs(headingErr) * 57.2958;

  if (!car.inPitLane && !car.pitting && raceState.raceElapsed > 2.5) {
    if (car.stuckReverseTimer > 0) {
      car.stuckReverseTimer -= dt;
      car.stuckReverseElapsed = (car.stuckReverseElapsed || 0) + dt;
      car.aiReversing = true;
      car.inThrottle = 0;
      car.inBrake = 0.92;
      const closerRight = wallR - car.lateral < wallL + car.lateral;
      car.inSteer = closerRight ? 0.85 : -0.85;
      car.ersActive = false;
      if (car.stuckReverseElapsed >= 2.6) {
        resetStuckCar(car, track);
        return;
      }
      const recovered = minWallClear > 2.5 && headingErrDeg < 35;
      if (car.stuckReverseTimer <= 0 && !recovered && car.stuckReverseElapsed < 2.5) {
        car.stuckReverseTimer = 0.25;
      }
      if (car.stuckReverseTimer <= 0) {
        car.aiReversing = false;
        car.stuckReverseElapsed = 0;
      }
      return;
    }

    car.aiReversing = false;
    car.stuckReverseElapsed = 0;
    const pinnedWall = minWallClear < 1.35 && fwdProjSpd < 10;
    if (fwdProjSpd < 5 || pinnedWall) {
      car.stuckTimer = (car.stuckTimer || 0) + dt;
      const thresh = pinnedWall ? 1.1 : 1.4;
      if (car.stuckTimer > thresh) {
        const nearNorm = metersToNorm(25, track);
        const sDist = car.lastStuckS >= 0 ? Math.min(normDiff(car.sNorm, car.lastStuckS), normDiff(car.lastStuckS, car.sNorm)) : 1;
        const tDiff = raceState.raceElapsed - (car.lastStuckTime ?? -99);
        if (sDist < nearNorm && tDiff < 15) car.stuckRepeats = (car.stuckRepeats || 0) + 1;
        else car.stuckRepeats = 1;
        car.lastStuckS = car.sNorm;
        car.lastStuckTime = raceState.raceElapsed;
        if (car.stuckRepeats >= 2) {
          resetStuckCar(car, track);
          return;
        }
        car.stuckReverseTimer = 1.4 + Math.random() * 0.4;
        car.stuckTimer = 0;
        car.aiReversing = true;
        car.inThrottle = 0;
        car.inBrake = 0.92;
        const closerRight = wallR - car.lateral < wallL + car.lateral;
        car.inSteer = closerRight ? 0.85 : -0.85;
        car.ersActive = false;
        return;
      }
    } else {
      car.stuckTimer = Math.max(0, (car.stuckTimer || 0) - dt * 2.5);
    }
  } else {
    car.aiReversing = false;
    car.stuckTimer = 0;
  }

  const speed = car.speed;
  const isRain = settings.theme === 'rain';
  const avgWear = (car.tireWear[0] + car.tireWear[1] + car.tireWear[2] + car.tireWear[3]) * 0.25;
  const hasPen = car.timePenalty > 0 || (car.controllerType === 'local' && raceState.jumpStartPenalty > 0);
  const wantPit =
    !car.pitServicedThisLap &&
    raceState.raceElapsed > 12 &&
    (car.forcePit || car.punctured || avgWear < 28 || car.frontWing < 60 || (car.controllerType === 'local' && settings.autoTestBot && hasPen));

  if (wantPit) {
    car.nextCompound = isRain ? (car.id % 2 === 0 ? 'wet' : 'inter') : car.compound === 'soft' ? 'medium' : 'hard';
  }

  const hasPitSpline = !!(track.pitPoints && track.pitPoints.length > 4);
  const distToPitStart = normDiff(track.pitRange.startS, car.sNorm) * track.totalLength;
  const distPastPitStart = normDiff(car.sNorm, track.pitRange.startS) * track.totalLength;
  const inMainPitEntry = !track.hasCustomPitSpline && track.isInPitRange(car.sNorm) && distPastPitStart <= 76;
  const followPitSpline = hasPitSpline && (car.inPitLane || (wantPit && (track.isInPitEntryGate(car.sNorm) || inMainPitEntry || distToPitStart < 55)));

  let angleErr = 0;
  let targetSpd = 60;
  const pitLimStart = track.pitLimitStartFrac ?? 0.16;
  const pitLimEnd = track.pitLimitEndFrac ?? 0.86;

  if (followPitSpline) {
    const pProj = track.projectToPitSpline(car.x, car.z, pitProjOut);
    const lookStep = Math.max(2, Math.min(5, Math.round(2 + speed * 0.08)));
    const pIdx = Math.min(track.pitPoints.length - 1, pProj.idx + lookStep);
    const pp = track.pitPoints[pIdx];
    const dx = pp.x - car.x;
    const dz = pp.z - car.z;
    angleErr = wrapAngle(Math.atan2(-dx, -dz) - car.heading);
    const steerCmd = Math.max(-1, Math.min(1, -angleErr * 3.2));
    car.inSteer += (steerCmd - car.inSteer) * Math.min(1, dt * 16);

    const pitLen = track.pitTotalLength || 680;
    if (pProj.pitFrac < pitLimStart) {
      const distToLim = Math.max(0, (pitLimStart - pProj.pitFrac) * pitLen);
      targetSpd = Math.min(34, Math.sqrt(20.2 * 20.2 + 2 * 11.5 * distToLim));
    } else if (pProj.pitFrac <= pitLimEnd) {
      targetSpd = 20.5;
      if (!car.pitServicedThisLap && pProj.distToBox > 0 && pProj.distToBox < 26) {
        targetSpd = Math.min(targetSpd, Math.max(7.5, pProj.distToBox * 0.85));
      }
    } else {
      targetSpd = 42;
    }

    const pitCurv = computeMaxAheadCurvature(track.pitPoints, pProj.idx, 8);
    if (pitCurv > 0.008) targetSpd = Math.min(targetSpd, Math.sqrt(8.5 / pitCurv));
    if (Math.abs(angleErr) > 0.22) targetSpd *= 0.82;
  } else {
    const lookM = Math.max(10, Math.min(38, 10 + speed * 0.38));
    const lookSamples = metersToSamples(lookM, track);
    const targetIdx = (idx + lookSamples) % n;
    const p = track.points[targetIdx];
    const r = track.rights[targetIdx];
    const targetS = targetIdx / n;
    const targetHw = track.getTrackHalfWidth(targetS);
    const curHw = track.getTrackHalfWidth(car.sNorm);
    const maxOffset = Math.max(1.5, targetHw - 2.95);

    let desiredLat = track.optOffsets[targetIdx] * 0.85 + car.aiLaneBias * 0.22;
    const checkAhead = metersToNorm(85, track);
    const checkSide = metersToNorm(14, track);
    const defendDist = metersToNorm(Math.max(12, speed * 0.5), track);
    let avoid = 0;

    for (let i = 0; i < cars.length; i++) {
      const other = cars[i];
      if (other === car || !other.active || other.inPitLane || other.ghostTimer > 0) continue;
      const aheadN = normDiff(other.sNorm, car.sNorm);
      const behindN = normDiff(car.sNorm, other.sNorm);
      const sideBySide = aheadN < checkSide || behindN < checkSide;

      // Inside-line defense when challenged < 0.5s behind
      if (behindN > 0.0002 && behindN < defendDist && Math.abs(track.curvatures[(idx + 12) % n]) > 0.002) {
        const insideSign = track.optOffsets[targetIdx] !== 0 ? Math.sign(track.optOffsets[targetIdx]) : 1;
        avoid = insideSign * 1.25;
      }

      if ((aheadN > 0.0004 && aheadN < checkAhead) || sideBySide) {
        const dLat = other.lateral - car.lateral;
        const minGap = other.controllerType === 'local' ? 2.3 : 2.05;
        if (aheadN > metersToNorm(26, track) && aheadN < metersToNorm(62, track) && Math.abs(angleErr) < 0.14) {
          // Draft behind car ahead on straight
          avoid = Math.max(-1.6, Math.min(1.6, (other.lateral - desiredLat) * 0.75));
          break;
        } else if (Math.abs(dLat) < minGap) {
          const roomR = maxOffset - other.lateral;
          const roomL = other.lateral - -maxOffset;
          let dir = dLat < 0 ? 1 : -1;
          if (!track.hasCustomPitSpline && track.isInPitRange(targetS)) dir = 1;
          else if (dir > 0 && roomR < 2 && roomL >= 2) dir = -1;
          else if (dir < 0 && roomL < 2 && roomR >= 2) dir = 1;
          avoid = dir * 2.25;
          break;
        }
      }
    }

    car.aiAvoid += (avoid - car.aiAvoid) * Math.min(1, dt * 5.8);
    car.aiAvoid = Math.max(-2.25, Math.min(2.25, car.aiAvoid));
    desiredLat = Math.max(-maxOffset, Math.min(maxOffset, desiredLat + car.aiAvoid));

    if (wantPit && distToPitStart < 140) {
      const blend = 1 - distToPitStart / 140;
      const pitSideLat = -(targetHw - 2.6);
      desiredLat = desiredLat + (pitSideLat - desiredLat) * blend;
      desiredLat = Math.max(-maxOffset, Math.min(maxOffset, desiredLat));
    }

    let edgeSlow = 1;
    if (Math.abs(car.lateral) > curHw - 2.6 && !(wantPit && distToPitStart < 80)) {
      desiredLat = Math.max(-maxOffset, Math.min(maxOffset, desiredLat - Math.sign(car.lateral) * 1.4));
      edgeSlow = 0.82;
    }

    targetPt.x = p.x + r.x * desiredLat;
    targetPt.z = p.z + r.z * desiredLat;
    const dx = targetPt.x - car.x;
    const dz = targetPt.z - car.z;
    angleErr = wrapAngle(Math.atan2(-dx, -dz) - car.heading);
    const steerCmd = Math.max(-1, Math.min(1, -angleErr * 3.05));
    car.inSteer += (steerCmd - car.inSteer) * Math.min(1, dt * 15);

    const brkLookM = Math.min(220, 25 + speed * 2.1);
    const brkSamples = Math.max(6, metersToSamples(brkLookM, track));
    let minRecSpd = track.recSpeeds[idx];
    for (let k = 1; k <= brkSamples; k += 2) {
      const s = track.recSpeeds[(idx + k) % n];
      if (s < minRecSpd) minRecSpd = s;
    }

    const paceFac = estimateTirePaceFactor(car, isRain);
    const diff = settings.aiDifficulty || 'pro';
    const diffMult = diff === 'rookie' ? 0.82 : diff === 'ace' ? 0.95 : diff === 'legend' ? 1.0 : 0.89;
    const cornerSafeMult = minRecSpd < 42 ? Math.min(diffMult, 0.87) : diffMult;
    const finalMult = car.controllerType === 'local' && settings.autoTestBot ? Math.min(cornerSafeMult, 0.86) : cornerSafeMult;
    targetSpd = minRecSpd * Math.min(1, car.skill) * paceFac * finalMult * edgeSlow;

    if (wantPit && distToPitStart < 220) {
      const distLim = distToPitStart + (track.pitTotalLength || 680) * pitLimStart;
      const pitEntrySpd = Math.sqrt(20.2 * 20.2 + 2 * 11.5 * Math.max(0, distLim));
      targetSpd = Math.min(targetSpd, pitEntrySpd);
    }
    if (Math.abs(angleErr) > 0.24) targetSpd *= 0.82;
  }

  car.lastAngleErr = angleErr;
  if (speed > targetSpd + 1.2) {
    car.inThrottle = 0;
    car.inBrake = Math.min(1, (speed - targetSpd) * 0.32);
  } else if (speed > targetSpd - 1.2) {
    car.inThrottle = 0.45;
    car.inBrake = 0;
  } else {
    car.inThrottle = 1;
    car.inBrake = 0;
  }

  const wantErs =
    !car.inPitLane &&
    !followPitSpline &&
    !car.punctured &&
    car.inThrottle > 0.9 &&
    Math.abs(angleErr) < 0.12 &&
    car.ers > 28 &&
    speed > 42 &&
    car.fuelKg > 0.5;
  car.ersMode = wantErs ? 'overtake' : 'balanced';
  car.ersActive = wantErs;
}
