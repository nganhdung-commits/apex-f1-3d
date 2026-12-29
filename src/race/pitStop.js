import { CAR_SPEC } from '../config/constants.js';
import { wrapAngle } from '../physics/carPhysics.js';

const pitProjTmp = {};

export function createPitStopSystem() {
  const panelEl = document.getElementById('pit-panel');
  const titleEl = document.getElementById('pit-title');
  const subEl = document.getElementById('pit-sub');
  const fillEl = document.getElementById('pit-progress-fill');
  const penaltyBadge = document.getElementById('penalty-badge');

  function completePitStop(car, raceState, ctx) {
    const isLocal = car.controllerType === 'local';
    car.pitState = 'none';
    car.pitting = false;
    car.pitTimer = 0;
    car.pitDuration = 0;
    car.pitBrakeTimer = 0;
    car.pitServicedThisLap = true;
    car.pitServicedThisVisit = true;
    car.pitSpeedPenalized = false;
    car.pitStops = (car.pitStops || 0) + 1;

    const comp = car.nextCompound || car.compound;
    car.compound = comp;
    if (car.compoundsUsed && !car.compoundsUsed.includes(comp)) car.compoundsUsed.push(comp);
    car.tireWear[0] = 100;
    car.tireWear[1] = 100;
    car.tireWear[2] = 100;
    car.tireWear[3] = 100;
    car.tireTemp[0] = 88;
    car.tireTemp[1] = 88;
    car.tireTemp[2] = 88;
    car.tireTemp[3] = 88;
    car.flatSpot = 0;
    car.punctured = false;
    car.puncturedWheel = -1;
    car.frontWing = 100;
    car.setCompoundVisual?.(comp);

    const hadPenalty = car.timePenalty > 0 || (isLocal && raceState.jumpStartPenalty > 0);
    car.timePenalty = 0;
    if (isLocal) {
      raceState.jumpStartPenalty = 0;
      if (penaltyBadge) penaltyBadge.style.display = 'none';
      if (panelEl) panelEl.style.display = 'none';
      const cName = CAR_SPEC.compounds[comp]?.name || comp.toUpperCase();
      ctx.onBanner?.(
        hadPenalty ? `PIT HOÀN TẤT — LỐP ${cName} & ĐÃ TRẢ HẾT ÁN PHẠT!` : `PIT HOÀN TẤT — LỐP ${cName} MỚI 100%!`,
        2.6,
        '#00e676'
      );
      ctx.audio?.beep(880, 0.16);
    }
  }

  function isCarInPitLane(car, proj, track) {
    const hw = proj.halfW ?? track.getTrackHalfWidth(proj.sNorm);
    if (track.hasCustomPitSpline) {
      if (Math.abs(proj.lateral) <= hw + 1.8) return false;
      const pProj = track.projectToPitSpline(car.x, car.z, pitProjTmp);
      const pHalfW = (track.pitRange?.width || 11) * 0.5;
      return pProj.dist <= pHalfW + 1.5 && pProj.pitFrac >= 0.04 && pProj.pitFrac <= 0.96;
    }
    const pitSide = track.pitSide ?? -1;
    return track.isInPitRange(proj.sNorm) && proj.lateral * pitSide > hw + 2.4;
  }

  function handleCarPitState(car, dt, proj, ctx) {
    const { track, state, audio, particles } = ctx;
    const isLocal = car.controllerType === 'local';
    const inPit = isCarInPitLane(car, proj, track);
    const pProj = inPit || car.inPitLane ? track.projectToPitSpline(car.x, car.z, pitProjTmp) : null;
    const limStart = track.pitLimitStartFrac ?? 0.16;
    const limEnd = track.pitLimitEndFrac ?? 0.86;

    if (inPit && !car.inPitLane) {
      car.inPitLane = true;
      car.pitSpeedPenalized = false;
      if (isLocal) ctx.onBanner?.('VÀO ĐƯỜNG PIT — GIẢM TỐC TRƯỚC VẠCH 80 KM/H', 2, '#00e5ff');
    } else if (!inPit && car.inPitLane && car.pitState === 'none') {
      car.inPitLane = false;
      car.pitSpeedZone = false;
      car.pitServicedThisVisit = false;
      if (isLocal && car.pitLimiterActive) car.pitLimiterActive = false;
    }

    const inSpeedZone = !!(car.inPitLane && pProj && pProj.pitFrac >= limStart && pProj.pitFrac <= limEnd);
    if (inSpeedZone && !car.pitSpeedZone) {
      car.pitSpeedZone = true;
      car.pitSpeedPenalized = false;
      if (isLocal) ctx.onBanner?.('GIỚI HẠN 80 KM/H (TRONG VÙNG PIT)', 2.2, '#ffd600');
    } else if (!inSpeedZone && car.pitSpeedZone) {
      car.pitSpeedZone = false;
      car.pitLimiterActive = false;
      if (isLocal && pProj && pProj.pitFrac > limEnd) {
        ctx.onBanner?.('RỜI VÙNG PIT — HẾT GIỚI HẠN 80 KM/H (TĂNG TỐC!)', 2.2, '#00e676');
      }
    }

    if (car.pitState === 'braking') {
      car.pitting = true;
      const brakeDur = 0.42;
      car.pitBrakeTimer = (car.pitBrakeTimer || 0) + dt;
      const t = Math.min(1, car.pitBrakeTimer / brakeDur);
      const smooth = t * t * (3 - 2 * t);
      const box = track.pitBoxPt;
      if (box) {
        const sx = car.pitStartX ?? car.x;
        const sz = car.pitStartZ ?? car.z;
        const sh = car.pitStartHeading ?? car.heading;
        const dh = wrapAngle(box.yaw - sh);
        car.x = sx + (box.x - sx) * smooth;
        car.z = sz + (box.z - sz) * smooth;
        car.y = box.y + 0.155;
        car.heading = wrapAngle(sh + dh * smooth);
      }
      car.vx *= Math.pow(0.04, dt / brakeDur);
      car.vz *= Math.pow(0.04, dt / brakeDur);
      car.speed = Math.hypot(car.vx, car.vz) * (1 - t);
      car.vLong = car.speed;
      car.vLat = 0;
      car.yawRate = 0;
      car.rpm = CAR_SPEC.idleRpm + (1 - t) * 1500;
      if (t >= 1) {
        if (box) {
          car.x = box.x;
          car.z = box.z;
          car.y = box.y + 0.155;
          car.heading = wrapAngle(box.yaw);
        }
        car.pitState = 'servicing';
        car.vx = 0;
        car.vz = 0;
        car.speed = 0;
        car.vLong = 0;
        car.vLat = 0;
        car.yawRate = 0;
        if (isLocal) {
          audio?.pitGun();
          if (panelEl) panelEl.style.display = 'flex';
        }
      }
      return true;
    }

    if (car.pitState === 'servicing') {
      car.pitting = true;
      car.vx = 0;
      car.vz = 0;
      car.speed = 0;
      car.vLong = 0;
      car.vLat = 0;
      car.yawRate = 0;
      car.rpm = CAR_SPEC.idleRpm + 800;
      car.pitTimer += dt;
      if (isLocal && Math.random() < 0.32) {
        const sx = car.x + (Math.random() > 0.5 ? 1.15 : -1.15);
        const sz = car.z + (Math.random() > 0.5 ? 1.55 : -1.55);
        particles?.spawnSpark(sx, car.y + 0.38, sz, 0, 0, car.heading);
      }
      if (isLocal && panelEl) {
        panelEl.style.display = 'flex';
        const penT = car.pitPenaltyPhaseTime || 0;
        const wingT = car.pitWingRepair || 0;
        const compName = CAR_SPEC.compounds[car.nextCompound || car.compound]?.name || 'SOFT';
        const wingSuffix = wingT > 0 ? ' + SỬA CÁNH GIÓ' : '';
        if (penT > 0 && car.pitTimer < penT) {
          const pct = Math.min(100, (car.pitTimer / Math.max(0.1, penT)) * 100);
          if (fillEl) {
            fillEl.style.width = pct.toFixed(1) + '%';
            fillEl.style.background = '#f59e0b';
          }
          if (titleEl) titleEl.textContent = `PIT STOP — ${Math.max(0, car.pitDuration - car.pitTimer).toFixed(1)}s`;
          if (subEl) subEl.textContent = `PHA 1/2: TRẢ PHẠT ${penT.toFixed(1)}s`;
        } else {
          const workDur = Math.max(0.1, car.pitDuration - penT);
          const workElapsed = Math.max(0, car.pitTimer - penT);
          const pct = Math.min(100, (workElapsed / workDur) * 100);
          if (fillEl) {
            fillEl.style.width = pct.toFixed(1) + '%';
            fillEl.style.background = '#00e676';
          }
          if (titleEl) titleEl.textContent = `PIT STOP — ${Math.max(0, car.pitDuration - car.pitTimer).toFixed(1)}s`;
          if (subEl) {
            subEl.textContent =
              penT > 0
                ? `PHA 2/2: THAY LỐP ${compName}${wingSuffix}`
                : `THAY LỐP ${compName}${wingSuffix}`;
          }
        }
      }
      if (car.pitTimer >= car.pitDuration) {
        completePitStop(car, state, ctx);
        const sinH = Math.sin(car.heading);
        const cosH = Math.cos(car.heading);
        car.vx = -sinH * 14;
        car.vz = -cosH * 14;
      }
      return true;
    }

    if (
      car.inPitLane &&
      !car.pitServicedThisLap &&
      !car.pitServicedThisVisit &&
      track.pitBoxPt &&
      car.speed <= 25.5 &&
      pProj &&
      pProj.distToBox > -0.8 &&
      pProj.distToBox <= 4.5 &&
      Math.abs(pProj.lateral) < 3.5
    ) {
      const penTime = car.timePenalty + (isLocal ? state.jumpStartPenalty : 0);
      const wingRepair = car.frontWing < 95 ? 2.2 : 0;
      car.pitState = 'braking';
      car.pitBrakeTimer = 0;
      car.pitStartX = car.x;
      car.pitStartZ = car.z;
      car.pitStartHeading = car.heading;
      car.pitting = true;
      car.pitTimer = 0;
      car.pitPenaltyPhaseTime = penTime;
      car.pitWingRepair = wingRepair;
      car.pitDuration = 2.4 + wingRepair + penTime;
      if (isLocal && subEl) {
        const compName = CAR_SPEC.compounds[car.nextCompound || car.compound]?.name || 'SOFT';
        const wingSuffix = wingRepair > 0 ? ' + SỬA CÁNH GIÓ' : '';
        subEl.textContent =
          penTime > 0
            ? `PHA 1/2: TRẢ PHẠT ${penTime.toFixed(1)}s`
            : `THAY LỐP ${compName}${wingSuffix}`;
      }
      if (isLocal && fillEl) {
        fillEl.style.background = penTime > 0 ? '#f59e0b' : '#00e676';
      }
      return true;
    }

    return false;
  }

  return { handleCarPitState, completePitStop, isCarInPitLane };
}
