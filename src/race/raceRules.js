import { metersToNorm, normDiff } from '../config/constants.js';

export function computeGapAheadSeconds(car, allCars, track) {
  let minGap = 99;
  for (let i = 0; i < allCars.length; i++) {
    const other = allCars[i];
    if (other === car || other.finished || !other.active) continue;
    const dp = other.progress - car.progress;
    if (dp > 0 && dp < 0.35) {
      const gap = (dp * track.totalLength) / Math.max(car.speed, 35);
      if (gap < minGap) minGap = gap;
    }
  }
  return minGap;
}

function isInNormRange(s, startS, endS) {
  return startS <= endS ? s >= startS && s <= endS : s >= startS || s <= endS;
}

export function updateCarDrs(car, brake, speed, allCars, track, raceState, settings) {
  const kmh = speed * 3.6;
  const zones = track.drsZones || [];
  if (!car.drsDetected || car.drsDetected.length !== zones.length) {
    car.drsDetected = new Array(zones.length).fill(false);
  }

  const detectWin = Math.max(0.012, metersToNorm(85, track));
  if (raceState.phase === 'racing' && !car.inPitLane && car.lap >= 2 && raceState.sessionMode === 'race') {
    for (let i = 0; i < zones.length; i++) {
      const detS = zones[i].detectS;
      if (Math.min(normDiff(car.sNorm, detS), normDiff(detS, car.sNorm)) < detectWin) {
        const gap = computeGapAheadSeconds(car, allCars, track);
        car.drsGapAhead = gap;
        car.drsDetected[i] = gap <= 1.0;
      }
    }
  } else if (car.lap < 2) {
    for (let i = 0; i < car.drsDetected.length; i++) car.drsDetected[i] = false;
  }

  let activeZoneIdx = -1;
  for (let i = 0; i < zones.length; i++) {
    if (isInNormRange(car.sNorm, zones[i].startS, zones[i].endS)) {
      activeZoneIdx = i;
      break;
    }
  }

  let avail = false;
  if (raceState.phase === 'racing' && !car.inPitLane && activeZoneIdx >= 0 && kmh >= 115) {
    if (raceState.sessionMode === 'quali' || raceState.sessionMode === 'timetrial') {
      avail = true;
    } else if (car.lap >= 2) {
      if (!car.drsDetected[activeZoneIdx]) {
        const liveGap = computeGapAheadSeconds(car, allCars, track);
        if (liveGap <= 1.0) car.drsDetected[activeZoneIdx] = true;
      }
      avail = !!car.drsDetected[activeZoneIdx];
    }
  }

  car.drsAvail = avail;
  if (!avail || brake > 0.08 || car.slipRatio > 0.24) {
    car.drsActive = false;
    return;
  }
  if ((car.controllerType !== 'local' || settings.autoTestBot) && brake < 0.04 && car.slipRatio < 0.16) {
    car.drsActive = true;
  }
}

export function updateTrackLimits(car, dt, track, onBanner, audio) {
  if (car.inPitLane || car.finished) return;
  if (car.tlCooldownDist > 0) car.tlCooldownDist = Math.max(0, car.tlCooldownDist - Math.max(0, car.vLong) * dt);
  if (car.wallHitTimer > 0) car.wallHitTimer = Math.max(0, car.wallHitTimer - dt);

  const hw = track.getTrackHalfWidth(car.sNorm);
  const inPitSide = track.isInPitRange(car.sNorm) && car.lateral * (track.pitSide ?? -1) > 0;
  if (!inPitSide && Math.abs(car.lateral) > hw + 0.95 && car.speed >= 25 && car.slipDeg <= 22 && car.wallHitTimer <= 0 && !car.punctured) {
    car.tlTimer += dt;
    if (car.tlTimer > 0.32 && car.tlCooldownDist <= 0) {
      car.tlTimer = 0;
      car.tlCooldownDist = 180;
      car.trackLimits++;
      if (car.controllerType === 'local') {
        if (car.trackLimits < 3) {
          onBanner?.(`CẢNH BÁO TRACK LIMITS (${car.trackLimits}/3)`, 2.2, '#ff9f0a');
        } else {
          car.timePenalty += 5;
          onBanner?.(`PHẠT +5.0s TRACK LIMITS (${car.trackLimits} LẦN)!`, 2.8, '#ff3b30');
          audio?.beep(260, 0.35);
        }
      } else if (car.trackLimits >= 3) {
        car.timePenalty += 5;
      }
    }
  } else {
    car.tlTimer = Math.max(0, car.tlTimer - dt * 2.5);
  }
}

function recordSector(car, sectorIdx, time, raceState) {
  if (time <= 1.5) return;
  car.sectorTimes[sectorIdx] = time;
  const sessBest = raceState.sessionBestSectors[sectorIdx];
  const carBest = car.bestSectorTimes[sectorIdx];
  if (sessBest === 0 || time < sessBest) {
    raceState.sessionBestSectors[sectorIdx] = time;
    car.bestSectorTimes[sectorIdx] = time;
    car.sectorColors[sectorIdx] = 'purple';
  } else if (carBest === 0 || time < carBest) {
    car.bestSectorTimes[sectorIdx] = time;
    car.sectorColors[sectorIdx] = 'green';
  } else {
    car.sectorColors[sectorIdx] = 'yellow';
  }
}

export const DELTA_BINS = 120;

export function computeBinnedDelta(lapTime, sNorm, refLap, refSplits) {
  if (!refLap || refLap <= 0 || !Number.isFinite(sNorm) || sNorm <= 0.015) return 0;
  if (refSplits && refSplits.length === DELTA_BINS) {
    const f = Math.min(DELTA_BINS - 1e-4, Math.max(0, sNorm * DELTA_BINS));
    const b0 = Math.floor(f);
    const b1 = Math.min(DELTA_BINS - 1, b0 + 1);
    const frac = f - b0;
    const t0 = refSplits[b0];
    const t1 = b1 === b0 ? refLap : refSplits[b1];
    if (t0 > 0 && t1 > 0) {
      return lapTime - (t0 + (t1 - t0) * frac);
    }
  }
  return lapTime - refLap * sNorm;
}

export function updateLapAndProgress(car, dt, raceState, onBanner, onRaceFinish, audio, onLapComplete = null) {
  if (raceState.phase !== 'racing' || car.finished) return;
  if (car.lap >= 1) car.lapTime += dt;

  const prevS = car.lastSNorm;
  const s = car.sNorm;

  if (car.lap >= 1) {
    if (car.nextCheckpoint === 0 && s >= 0.22 && s <= 0.42) car.nextCheckpoint = 1;
    else if (car.nextCheckpoint === 1 && s >= 0.55 && s <= 0.75) car.nextCheckpoint = 2;
    else if (car.nextCheckpoint === 2 && s >= 0.8 && s <= 0.95) car.nextCheckpoint = 3;

    if (prevS < 0.333 && s >= 0.333 && s < 0.6) {
      const sec1 = car.lapTime;
      car.sectorStartTime = car.lapTime;
      recordSector(car, 0, sec1, raceState);
    }
    if (prevS < 0.667 && s >= 0.667 && s < 0.9) {
      const sec2 = car.lapTime - (car.sectorStartTime || 0);
      car.sectorStartTime = car.lapTime;
      recordSector(car, 1, sec2, raceState);
    }

    if (car.curLapSplits && car.curLapSplits.length === DELTA_BINS) {
      const bin = Math.min(DELTA_BINS - 1, Math.max(0, Math.floor(s * DELTA_BINS)));
      const prevBin = car.lastSplitBin ?? -1;
      if (bin >= prevBin && bin - prevBin <= 6) {
        const startFill = Math.max(0, prevBin + 1);
        for (let b = startFill; b <= bin; b++) {
          car.curLapSplits[b] = car.lapTime;
        }
        car.lastSplitBin = bin;
      }
    }
  }

  if (prevS > 0.85 && s < 0.15) {
    if (car.lap === 0) {
      car.lap = 1;
      car.lapTime = 0;
      car.sectorStartTime = 0;
      car.nextCheckpoint = 0;
      if (car.curLapSplits) car.curLapSplits.fill(0);
      car.lastSplitBin = -1;
      if (raceState.sessionMode === 'timetrial') car.ers = 100;
    } else if (car.nextCheckpoint >= 3 && car.lapTime > 12) {
      const sec3 = car.lapTime - (car.sectorStartTime || 0);
      recordSector(car, 2, sec3, raceState);
      car.sectorStartTime = 0;
      const completedLap = car.lapTime;
      car.lastLapTime = completedLap;

      let isSessionBest = false;
      if (car.bestLap === 0 || completedLap < car.bestLap) {
        car.bestLap = completedLap;
        isSessionBest = true;
        if (car.bestLapSplits && car.curLapSplits) car.bestLapSplits.set(car.curLapSplits);
        if (car.controllerType === 'local') {
          onBanner?.(`VÒNG NHANH NHẤT MỚI: ${formatLapTime(car.bestLap)}`, 2.4, '#a855f7');
          audio?.beep(960, 0.14);
          audio?.speakRadio?.('Fastest lap');
        }
      }
      if (car.refBestLap === 0 || completedLap < car.refBestLap) {
        car.refBestLap = completedLap;
        if (car.refBestSplits && car.curLapSplits) car.refBestSplits.set(car.curLapSplits);
      }

      if (onLapComplete && car.controllerType === 'local') {
        onLapComplete({
          car,
          lapTime: completedLap,
          isSessionBest,
          sectorTimes: car.sectorTimes.slice(),
          splits: car.curLapSplits ? new Float32Array(car.curLapSplits) : null,
        });
      }

      if (car.curLapSplits) car.curLapSplits.fill(0);
      car.lastSplitBin = -1;
      car.lapTime = 0;
      car.lap++;
      car.nextCheckpoint = 0;
      if (raceState.sessionMode === 'timetrial') {
        car.ers = 100;
        car.frontWing = 100;
      }
      if (!car.inPitLane) car.pitServicedThisLap = false;
      car.pitSpeedPenalized = false;

      if (car.controllerType === 'local' && raceState.sessionMode === 'race' && car.lap === 2) {
        onBanner?.('VÒNG 2 — DRS ĐÃ ĐƯỢC KÍCH HOẠT!', 2.4, '#00e676');
      }

      if (raceState.sessionMode === 'quali' && car.lap > 2) {
        car.finished = true;
        car.finishTime = car.bestLap || car.lastLapTime;
        if (car.controllerType === 'local') onRaceFinish?.();
      } else if (raceState.sessionMode === 'race' && car.lap > raceState.totalLaps) {
        car.finished = true;
        car.finishTime = raceState.raceElapsed + car.timePenalty + (car.controllerType === 'local' ? raceState.jumpStartPenalty : 0);
        if (car.controllerType === 'local') onRaceFinish?.();
      }
      // In 'timetrial' mode, laps continue indefinitely until player restarts or returns to menu.
    }
  }

  car.lastSNorm = s;
  car.progress = car.lap + s;
  const refLap = car.refBestLap > 0 ? car.refBestLap : car.bestLap;
  const refSplits = car.refBestLap > 0 ? car.refBestSplits : car.bestLapSplits;
  car.lapDelta = car.lap >= 1 ? computeBinnedDelta(car.lapTime, s, refLap, refSplits) : 0;
}

export function checkBlueFlag(car, allCars, track, raceState) {
  if (!car || raceState.phase !== 'racing' || raceState.sessionMode !== 'race' || car.lap < 1 || car.inPitLane || car.finished) {
    if (car) car.blueFlag = false;
    return false;
  }
  const win = metersToNorm(160, track);
  let flag = false;
  for (let i = 0; i < allCars.length; i++) {
    const other = allCars[i];
    if (other === car || !other.active || other.finished || other.inPitLane) continue;
    if (other.progress - car.progress > 0.72) {
      const aheadDist = normDiff(car.sNorm, other.sNorm);
      if (aheadDist > 0 && aheadDist < win) {
        flag = true;
        break;
      }
    }
  }
  car.blueFlag = flag;
  return flag;
}

export function updateYellowAndVsc(cars, raceState, dt, onBanner, onRadio) {
  if (!raceState || raceState.phase !== 'racing' || raceState.raceElapsed < 6) {
    if (raceState) {
      raceState.yellowSectors = [false, false, false];
      raceState.vscActive = false;
      raceState.vscTimer = 0;
    }
    return;
  }
  if (!raceState.yellowSectors) raceState.yellowSectors = [false, false, false];
  if (!raceState.yellowTimers) raceState.yellowTimers = [0, 0, 0];

  let incidentCount = 0;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (!c.active || c.finished || c.inPitLane || c.pitState !== 'none' || c.lap < 1) continue;
    const isSlowOrSpun = c.speed < 4.2 || Math.abs(c.yawRate || 0) > 2.4;
    if (isSlowOrSpun) {
      c._slowIncidentSec = (c._slowIncidentSec || 0) + dt;
      if (c._slowIncidentSec > 0.65) {
        const sec = Math.min(2, Math.floor((c.sNorm || 0) * 3));
        if (!raceState.yellowSectors[sec]) {
          raceState.yellowSectors[sec] = true;
          onBanner?.(`CỜ VÀNG SECTOR ${sec + 1} — CHÚ Ý PHÍA TRƯỚC`, 2.2, '#ffd600');
          onRadio?.('Yellow flag ahead');
        }
        raceState.yellowTimers[sec] = 4.2;
        incidentCount++;
      }
    } else {
      c._slowIncidentSec = 0;
    }
  }

  for (let s = 0; s < 3; s++) {
    if (raceState.yellowTimers[s] > 0) {
      raceState.yellowTimers[s] = Math.max(0, raceState.yellowTimers[s] - dt);
      if (raceState.yellowTimers[s] <= 0) raceState.yellowSectors[s] = false;
    }
  }

  if (incidentCount >= 2 && !raceState.vscActive && (raceState.vscCooldown || 0) <= 0) {
    raceState.vscActive = true;
    raceState.vscTimer = 5.0;
    raceState.vscCooldown = 18.0;
    onBanner?.('VIRTUAL SAFETY CAR (VSC) — GIẢM TỐC ĐỘ', 3.0, '#ffd600');
    onRadio?.('Virtual Safety Car deployed');
  }
  if (raceState.vscTimer > 0) {
    raceState.vscTimer = Math.max(0, raceState.vscTimer - dt);
    if (raceState.vscTimer <= 0) {
      raceState.vscActive = false;
      onBanner?.('GREEN FLAG — VSC KẾT THÚC', 2.0, '#00e676');
    }
  }
  if ((raceState.vscCooldown || 0) > 0) {
    raceState.vscCooldown = Math.max(0, raceState.vscCooldown - dt);
  }
}

export function formatLapTime(sec) {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '--:--.---';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec - Math.floor(sec)) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}
