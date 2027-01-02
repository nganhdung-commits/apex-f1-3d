import { TEAMS, getTeamById, metersToNorm } from '../config/constants.js';
import { formatLapTime, DELTA_BINS } from './raceRules.js';

export function createCarState(index, team, controllerType = 'ai', playerId = null) {
  const isPlayer = controllerType === 'local';
  return {
    id: index,
    playerId: playerId || (isPlayer ? 'local_player' : `ai_${team.id}_${index}`),
    controllerType,
    isPlayer,
    team,
    active: true,
    skill: isPlayer ? 1.01 : team.skill,
    x: 0,
    y: 0,
    z: 0,
    prevX: 0,
    prevY: 0,
    prevZ: 0,
    renderX: 0,
    renderY: 0,
    renderZ: 0,
    vx: 0,
    vz: 0,
    vLong: 0,
    vLat: 0,
    speed: 0,
    ax: 0,
    ay: 0,
    heading: 0,
    prevHeading: 0,
    renderHeading: 0,
    yawRate: 0,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
    inThrottle: 0,
    inBrake: 0,
    inSteer: 0,
    inReverse: false,
    aiLaneBias: (index % 2 === 0 ? -1.1 : 1.1) * (0.4 + (index % 3) * 0.2),
    aiAvoid: 0,
    aiReversing: false,
    stuckTimer: 0,
    stuckReverseTimer: 0,
    stuckReverseElapsed: 0,
    stuckRepeats: 0,
    lastStuckS: -1,
    lastStuckTime: -99,
    reverseHoldTimer: 0,
    ghostTimer: 0,
    gear: 1,
    rpm: 4200,
    shiftCooldown: 0,
    manualShiftReq: 0,
    prevThrottle: 0,
    ers: 100,
    ersMode: 'balanced',
    ersActive: false,
    ersHarvesting: false,
    drsAvail: false,
    drsActive: false,
    drsGapAhead: 99,
    drsDetected: [],
    slipstream: 0,
    dirtyAir: 0,
    fuelKg: 13.5,
    lowFuelWarned: false,
    limpModeWarned: false,
    frontWing: 100,
    compound: 'soft',
    nextCompound: 'medium',
    compoundsUsed: ['soft'],
    pitStops: 0,
    tireTemp: [84, 84, 84, 84],
    tireWear: [100, 100, 100, 100],
    wheelSurfaceY: [0.16, 0.16, 0.16, 0.16],
    flatSpot: 0,
    punctured: false,
    puncturedWheel: -1,
    slipRatio: 0,
    slipDeg: 0,
    trackIdx: 0,
    lateral: 0,
    prevLateral: 0,
    sNorm: 0,
    lastSNorm: 0,
    progress: 0,
    nextCheckpoint: 0,
    onCurb: false,
    kerbSide: 0,
    kerbDepth: 0,
    kerbPhase: 0,
    roadSlope: 0,
    roadBank: 0,
    suspensionBump: 0,
    offTrack: false,
    inPitLane: false,
    pitting: false,
    pitSpeedZone: false,
    pitLimiterActive: false,
    pitSpeedPenalized: false,
    forcePit: false,
    driverName: team.driver,
    driverCode: team.livery?.code || team.driver,
    driverNumber: team.livery?.num || String(index + 1).padStart(2, '0'),
    isRemoteHuman: false,
    showNameTag: false,
    lastNetRxMs: 0,
    wallHits: 0,
    pitWallHits: 0,
    hsCheatResets: 0,
    lastAngleErr: 0,
    pitState: 'none',
    pitTimer: 0,
    pitDuration: 0,
    pitBrakeTimer: 0,
    pitServicedThisLap: false,
    pitServicedThisVisit: false,
    pos: index + 1,
    lap: 0,
    lapTime: 0,
    lastLapTime: 0,
    bestLap: 0,
    refBestLap: 0,
    lapDelta: 0,
    curLapSplits: new Float32Array(DELTA_BINS),
    bestLapSplits: new Float32Array(DELTA_BINS),
    refBestSplits: new Float32Array(DELTA_BINS),
    lastSplitBin: -1,
    sectorStartTime: 0,
    sectorTimes: [0, 0, 0],
    bestSectorTimes: [0, 0, 0],
    sectorColors: ['', '', ''],
    blueFlag: false,
    trackLimits: 0,
    tlTimer: 0,
    tlCooldownDist: 0,
    wallHitTimer: 0,
    timePenalty: 0,
    finished: false,
    finishTime: 0,
    netBuffer: [],
    mesh: null,
    setCompoundVisual: null,
    updateVisuals: null,
  };
}

export function computeFuelLoad(track, totalLaps, sessionMode) {
  const km = Math.max(2, (track.totalLength || 4500) / 1000);
  if (sessionMode === 'quali') return Math.round(km * 2.5 * 2.4 * 10) / 10;
  const dist = km * Math.max(1, totalLaps || 5);
  return Math.round(dist * 2 * 1.1 * 10) / 10;
}

export function createRaceManager(initialTrack, audio, initialLightMats, onBanner) {
  let track = initialTrack;
  let gantryLightMats = initialLightMats;
  const cars = TEAMS.map((team, i) => createCarState(i, team, i === 0 ? 'local' : 'ai'));
  const sortedStandings = [];

  const state = {
    phase: 'menu',
    paused: false,
    sessionMode: 'race',
    totalLaps: initialTrack.totalLaps || 5,
    activeCarCount: 10,
    countdownTimer: 0,
    lightsLit: 0,
    lightsOutDelay: 0.75,
    raceElapsed: 0,
    jumpStartPenalty: 0,
    sessionBestSectors: [0, 0, 0],
    qualiGridOrder: null,
    ttReady: false,
    ttRolling: false,
    ttRollTimer: 0,
    ttRollLastCount: 4,
  };

  const lightsEl = document.getElementById('start-lights');
  const lightPods = lightsEl ? Array.from(lightsEl.querySelectorAll('.light-pod')) : [];

  function getLocalCar() {
    for (let i = 0; i < cars.length; i++) {
      if (cars[i].controllerType === 'local') return cars[i];
    }
    return cars[0];
  }

  function setTrackRef(newTrack, newLightMats) {
    track = newTrack;
    gantryLightMats = newLightMats;
  }

  function setLightsLit(count) {
    for (let i = 0; i < 5; i++) {
      const on = i < count;
      if (lightPods[i]) lightPods[i].classList.toggle('on', on);
      if (gantryLightMats && gantryLightMats[i]) gantryLightMats[i].emissiveIntensity = on ? 3.2 : 0.1;
    }
  }

  function applyPlayerTeam(teamId, profile = {}) {
    const targetTeam = getTeamById(teamId);
    const localCar = cars[0];
    const prevTeam = localCar.team;
    const swapIdx = cars.findIndex((c, idx) => idx > 0 && c.team?.id === targetTeam.id);

    localCar.team = targetTeam;
    localCar.driverName = profile.driverName || 'YOU';
    localCar.driverCode = profile.driverCode || targetTeam.livery?.code || 'YOU';
    localCar.driverNumber = profile.driverNumber || targetTeam.livery?.num || '01';
    localCar.applyTeamLivery?.(targetTeam, { num: localCar.driverNumber, code: localCar.driverCode });

    if (swapIdx > 0) {
      const otherCar = cars[swapIdx];
      const replacementTeam = prevTeam.id === targetTeam.id ? getTeamById('apex') : prevTeam;
      otherCar.team = replacementTeam;
      otherCar.skill = replacementTeam.skill;
      otherCar.driverName = replacementTeam.driver;
      otherCar.driverCode = replacementTeam.livery?.code || replacementTeam.driver;
      otherCar.driverNumber = replacementTeam.livery?.num || String(swapIdx + 1).padStart(2, '0');
      otherCar.applyTeamLivery?.(replacementTeam);
    }
  }

  function restoreDefaultTeams() {
    for (let i = 0; i < cars.length; i++) {
      const t = TEAMS[i];
      const c = cars[i];
      c.team = t;
      c.skill = c.controllerType === 'local' ? 1.01 : t.skill;
      c.driverName = t.driver;
      c.driverCode = t.livery?.code || t.driver;
      c.driverNumber = t.livery?.num || String(i + 1).padStart(2, '0');
      c.applyTeamLivery?.(t);
    }
  }

  function resetGrid(settings, customOrder = null, savedTrackRecord = null) {
    const isTT = settings.sessionMode === 'timetrial';
    state.sessionMode = settings.sessionMode;
    state.totalLaps = isTT ? 999 : settings.sessionMode === 'quali' ? 2 : Number(settings.totalLaps) || track.totalLaps || 5;
    const minCars = settings.isOnlineRace || isTT ? 1 : 8;
    state.activeCarCount = isTT ? 1 : Math.max(minCars, Math.min(cars.length, Number(settings.carCount) || 10));
    state.phase = isTT ? 'racing' : 'countdown';
    state.paused = false;
    state.countdownTimer = 0;
    state.lightsLit = 0;
    state.lightsOutDelay = 0.6 + Math.random() * 0.55;
    state.raceElapsed = 0;
    state.jumpStartPenalty = 0;
    state.sessionBestSectors = [0, 0, 0];
    state.ttReady = isTT;
    state.ttRolling = false;
    state.ttRollTimer = 0;
    state.ttRollLastCount = 4;
    if (lightsEl) lightsEl.style.display = isTT ? 'none' : 'flex';
    setLightsLit(0);

    const slotSpacing = metersToNorm(8.5, track);
    const poleS = isTT ? 1 - metersToNorm(220, track) : 1 - metersToNorm(18, track);
    const nCars = state.activeCarCount;
    const isRain = settings.theme === 'rain';
    const fuelKg = isTT ? 10 : computeFuelLoad(track, state.totalLaps, state.sessionMode);
    const tmpProj = { idx: 0, sNorm: 0, lateral: 0, y: 0, surfaceY: 0, trackY: 0, slope: 0, tx: 0, tz: -1, rx: 1, rz: 0 };

    sortedStandings.length = 0;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const active = i < nCars;
      car.active = active;
      if (car.mesh) car.mesh.visible = active;
      if (!active) {
        car.x = 9999;
        car.z = 9999;
        car.vx = 0;
        car.vz = 0;
        car.speed = 0;
        continue;
      }

      let gridSlot;
      if (customOrder && Array.isArray(customOrder)) {
        const pos = customOrder.indexOf(car.id);
        gridSlot = pos >= 0 ? pos : i;
      } else if (settings.sessionMode === 'quali' || isTT) {
        gridSlot = i;
      } else {
        gridSlot = car.controllerType === 'local' ? Math.min(4, nCars - 1) : i <= 4 ? i - 1 : i;
      }

      let s = poleS - gridSlot * slotSpacing;
      while (s < 0) s += 1;
      const lat = isTT ? 0 : gridSlot % 2 === 0 ? -2.4 : 2.4;
      const pt = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
      track.getPointAtNorm(s, lat, pt);
      const hint = Math.floor(s * track.samples) % track.samples;
      track.projectToTrack(pt.x, pt.z, hint, tmpProj);
      const sy = Number.isFinite(tmpProj.surfaceY) ? tmpProj.surfaceY : pt.y + 0.16;

      car.x = pt.x;
      car.y = sy;
      car.z = pt.z;
      car.prevX = car.x;
      car.prevY = car.y;
      car.prevZ = car.z;
      car.renderX = car.x;
      car.renderY = car.y;
      car.renderZ = car.z;
      car.heading = Math.atan2(-pt.tx, -pt.tz);
      car.prevHeading = car.heading;
      car.renderHeading = car.heading;
      car.roadSlope = Number.isFinite(tmpProj.slope) ? tmpProj.slope : 0;
      car.roadBank = Number.isFinite(tmpProj.bankAngle) ? tmpProj.bankAngle : 0;
      car.wheelSurfaceY = [sy, sy, sy, sy];
      car.vx = 0;
      car.vz = 0;
      car.vLong = 0;
      car.vLat = 0;
      car.speed = 0;
      car.ax = 0;
      car.ay = 0;
      car.yawRate = 0;
      car.steerAngle = 0;
      car.pitch = 0;
      car.roll = 0;
      car.suspensionBump = 0;
      car.inReverse = false;
      car.inThrottle = 0;
      car.inBrake = 0;
      car.inSteer = 0;
      car.aiAvoid = 0;
      car.aiState = 'CRUISE';
      car.aiCommitTimer = 0;
      car.aiCommitSide = 0;
      car.aiCommitAmp = 0;
      car.aiTargetId = -1;
      car.aiReversing = false;
      car.stuckTimer = 0;
      car.stuckReverseTimer = 0;
      car.stuckReverseElapsed = 0;
      car.stuckRepeats = 0;
      car.lastStuckS = -1;
      car.lastStuckTime = -99;
      car.reverseHoldTimer = 0;
      car.ghostTimer = 0;
      car.gear = 1;
      car.rpm = 4200;
      car.shiftCooldown = 0;
      car.manualShiftReq = 0;
      car.prevThrottle = 0;
      car.ers = 100;
      car.ersMode = 'balanced';
      car.ersActive = false;
      car.ersHarvesting = false;
      car.drsAvail = false;
      car.drsActive = false;
      car.drsGapAhead = 99;
      car.drsDetected = [];
      car.fuelKg = fuelKg;
      car.lowFuelWarned = false;
      car.limpModeWarned = false;
      car.frontWing = 100;
      if (car.controllerType === 'local') {
        car.compound = settings.compound;
      } else if (isRain) {
        car.compound = i % 2 === 0 ? 'inter' : 'wet';
      } else {
        car.compound = i % 3 === 0 ? 'soft' : i % 3 === 1 ? 'medium' : 'hard';
      }
      car.nextCompound = isRain ? (i % 2 === 0 ? 'wet' : 'inter') : car.compound === 'soft' ? 'medium' : 'hard';
      car.compoundsUsed = [car.compound];
      car.pitStops = 0;
      car.tireTemp = isTT ? [88, 88, 88, 88] : [84, 84, 84, 84];
      car.tireWear = [100, 100, 100, 100];
      car.flatSpot = 0;
      car.punctured = false;
      car.puncturedWheel = -1;
      car.slipRatio = 0;
      car.slipDeg = 0;
      car.setCompoundVisual?.(car.compound);
      car.trackIdx = tmpProj.idx;
      car.lateral = lat;
      car.prevLateral = lat;
      car.sNorm = s;
      car.lastSNorm = s;
      car.lap = 0;
      car.nextCheckpoint = 0;
      car.progress = car.lap + s;
      car.inPitLane = false;
      car.pitting = false;
      car.pitSpeedZone = false;
      car.pitLimiterActive = false;
      car.pitSpeedPenalized = false;
      car.forcePit = false;
      car.wallHits = 0;
      car.pitWallHits = 0;
      car.hsCheatResets = 0;
      car.lastAngleErr = 0;
      car.pitState = 'none';
      car.pitTimer = 0;
      car.pitDuration = 0;
      car.pitBrakeTimer = 0;
      car.pitServicedThisLap = false;
      car.pitServicedThisVisit = false;
      car.lapTime = 0;
      car.lastLapTime = 0;
      car.bestLap = 0;
      car.lapDelta = 0;
      car.lastSplitBin = -1;
      car.curLapSplits.fill(0);
      car.bestLapSplits.fill(0);
      if (car.controllerType === 'local' && savedTrackRecord?.bestLapSec > 0 && savedTrackRecord.bestSplits?.length === DELTA_BINS) {
        car.refBestLap = savedTrackRecord.bestLapSec;
        car.refBestSplits.set(savedTrackRecord.bestSplits);
      } else {
        car.refBestLap = 0;
        car.refBestSplits.fill(0);
      }
      car.sectorStartTime = 0;
      car.sectorTimes = [0, 0, 0];
      car.bestSectorTimes = [0, 0, 0];
      car.sectorColors = ['', '', ''];
      car.blueFlag = false;
      car.trackLimits = 0;
      car.tlTimer = 0;
      car.tlCooldownDist = 0;
      car.wallHitTimer = 0;
      car.timePenalty = 0;
      car.ttLapInvalid = false;
      car.finished = false;
      car.finishTime = 0;
      car.netBuffer = [];
      sortedStandings.push(car);
    }

    updateStandings();
    const penBadge = document.getElementById('penalty-badge');
    if (penBadge) penBadge.style.display = 'none';
    const pitPanel = document.getElementById('pit-panel');
    if (pitPanel) pitPanel.style.display = 'none';
    const bfBadge = document.getElementById('blue-flag-badge');
    if (bfBadge) bfBadge.style.display = 'none';

    if (!isTT) {
      const localCar = getLocalCar();
      const msg = customOrder
        ? `ĐUA CHÍNH (XUẤT PHÁT P${localCar.pos}) — CHỜ ĐÈN ĐỎ TẮT!`
        : `${track.shortName} • ${state.totalLaps} LAP — CHỜ ĐÈN ĐỎ TẮT!`;
      onBanner?.(msg, 2.5, '#ffd600');
    }
  }

  function startMainRaceFromQuali(settings) {
    const order = state.qualiGridOrder ? state.qualiGridOrder.slice() : sortedStandings.map((c) => c.id);
    settings.sessionMode = 'race';
    resetGrid(settings, order);
  }

  function stepCountdown(dt) {
    if (state.phase !== 'countdown') return;
    state.countdownTimer += dt;
    if (state.lightsLit < 5) {
      const lit = Math.min(5, Math.floor(state.countdownTimer / 0.65) + 1);
      if (lit > state.lightsLit) {
        state.lightsLit = lit;
        setLightsLit(state.lightsLit);
        audio?.beep(440, 0.12);
      }
    } else if (state.countdownTimer >= 5 * 0.65 + state.lightsOutDelay) {
      state.phase = 'racing';
      setLightsLit(0);
      if (lightsEl) lightsEl.style.display = 'none';
      audio?.beep(880, 0.22);
      onBanner?.('LIGHTS OUT AND AWAY WE GO!', 1.8, '#00e676');
    }
  }

  function resolveCarCollisions(particles, onTrauma, mode = 'normal', onHaptic = null) {
    const halfL = 2.65;
    const halfW = 0.96;

    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (!a.active || a.pitState === 'servicing' || a.ghostTimer > 0) continue;
      const fwdAx = -Math.sin(a.heading);
      const fwdAz = -Math.cos(a.heading);
      const rightAx = Math.cos(a.heading);
      const rightAz = -Math.sin(a.heading);

      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (!b.active || b.pitState === 'servicing' || b.ghostTimer > 0) continue;
        if (mode === 'ghost' && (a.controllerType === 'remote' || b.controllerType === 'remote')) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= 0.0001 || d2 >= 36) continue;

        const fwdBx = -Math.sin(b.heading);
        const fwdBz = -Math.cos(b.heading);
        const rightBx = Math.cos(b.heading);
        const rightBz = -Math.sin(b.heading);

        // 4 SAT axes: A forward, A right, B forward, B right
        let minPen = Infinity;
        let nx = 0;
        let nz = 0;
        let separated = false;

        for (let axis = 0; axis < 4; axis++) {
          const ax = axis === 0 ? fwdAx : axis === 1 ? rightAx : axis === 2 ? fwdBx : rightBx;
          const az = axis === 0 ? fwdAz : axis === 1 ? rightAz : axis === 2 ? fwdBz : rightBz;

          const rA = halfL * Math.abs(ax * fwdAx + az * fwdAz) + halfW * Math.abs(ax * rightAx + az * rightAz);
          const rB = halfL * Math.abs(ax * fwdBx + az * fwdBz) + halfW * Math.abs(ax * rightBx + az * rightBz);
          const proj = dx * ax + dz * az;
          const pen = rA + rB - Math.abs(proj);
          if (pen <= 0) {
            separated = true;
            break;
          }
          if (pen < minPen) {
            minPen = pen;
            const sign = proj < 0 ? -1 : 1;
            nx = ax * sign;
            nz = az * sign;
          }
        }

        if (separated) continue;

        const push = minPen * 0.52;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const relVn = rvx * nx + rvz * nz;
        if (relVn < 0) {
          const impact = Math.abs(relVn);
          const scale = mode === 'light' && (a.controllerType === 'remote' || b.controllerType === 'remote') ? 0.45 : 1;
          const impulse = -relVn * (impact > 14 ? 0.68 : 0.58) * scale;
          a.vx -= nx * impulse;
          a.vz -= nz * impulse;
          b.vx += nx * impulse;
          b.vz += nz * impulse;

          const spinA = fwdAx * nz - fwdAz * nx;
          const spinB = fwdBx * -nz - fwdBz * -nx;
          const spinScale = Math.min(2.4, impact * 0.11);
          a.yawRate += spinA * spinScale;
          b.yawRate += spinB * spinScale;

          if (impact > 5) {
            const dmg = Math.min(22, impact * 0.85);
            a.frontWing = Math.max(25, a.frontWing - dmg);
            b.frontWing = Math.max(25, b.frontWing - dmg);
            particles?.spawnSpark((a.x + b.x) * 0.5, a.y + 0.4, (a.z + b.z) * 0.5, a.vx, a.vz, a.heading);
            if (a.controllerType === 'local' || b.controllerType === 'local') {
              onTrauma?.(Math.min(0.65, impact * 0.035));
              audio?.impact(Math.min(0.9, impact * 0.045), impact > 16);
              onHaptic?.(impact > 16 ? [30, 20, 40] : 22);
            }
          }
        }
      }
    }
  }

  function updateStandings() {
    if (state.sessionMode === 'quali') {
      sortedStandings.sort((a, b) =>
        a.bestLap > 0 && b.bestLap > 0 ? a.bestLap - b.bestLap : a.bestLap > 0 ? -1 : b.bestLap > 0 ? 1 : b.progress - a.progress
      );
    } else {
      sortedStandings.sort((a, b) =>
        a.finished && b.finished ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.progress - a.progress
      );
    }
    for (let i = 0; i < sortedStandings.length; i++) {
      sortedStandings[i].pos = i + 1;
    }
  }

  function showResults() {
    state.phase = 'finished';
    state.paused = false;
    updateStandings();

    const overlay = document.getElementById('results-overlay');
    const titleEl = document.getElementById('results-title');
    const summaryEl = document.getElementById('res-summary');
    const bodyEl = document.getElementById('results-body');
    const btnMainRace = document.getElementById('btn-start-main-race');
    const localCar = getLocalCar();

    if (state.sessionMode === 'quali') {
      state.qualiGridOrder = sortedStandings.map((c) => c.id);
      if (btnMainRace) {
        btnMainRace.style.display = 'inline-block';
        btnMainRace.textContent = `▶ VÀO ĐUA CHÍNH (XUẤT PHÁT P${localCar.pos})`;
      }
    } else if (btnMainRace) {
      btnMainRace.style.display = 'none';
    }

    if (titleEl) {
      titleEl.textContent = state.sessionMode === 'quali' ? `KẾT QUẢ PHÂN HẠNG Q1 — ${track.name}` : `KẾT QUẢ CHẶNG ĐUA — ${track.name}`;
    }

    if (summaryEl) {
      const compsStr = (localCar.compoundsUsed || [localCar.compound]).map((c) => c.toUpperCase()).join(' → ');
      const bestStr = localCar.bestLap > 0 ? formatLapTime(localCar.bestLap) : '--:--.---';
      const timeStr = formatLapTime(localCar.finishTime || state.raceElapsed);
      summaryEl.innerHTML = `<span>VỊ TRÍ: <b>P${localCar.pos}/${sortedStandings.length}</b></span><span>BEST LAP: <b>${bestStr}</b></span><span>THỜI GIAN: <b>${timeStr}</b></span><span>LỐP ĐÃ DÙNG: <b>${compsStr}</b> (${localCar.pitStops || 0} PIT)</span>`;
    }

    if (bodyEl) {
      bodyEl.innerHTML = '';
      const leader = sortedStandings[0];
      for (let i = 0; i < sortedStandings.length; i++) {
        const c = sortedStandings[i];
        const tr = document.createElement('tr');
        if (c.controllerType === 'local') tr.className = 'player-row';
        let gapStr = '--';
        if (state.sessionMode === 'quali') {
          gapStr = c.bestLap > 0 ? formatLapTime(c.bestLap) : 'NO TIME';
        } else if (i === 0) {
          gapStr = formatLapTime(c.finishTime || state.raceElapsed);
        } else if (c.finished && leader.finished) {
          gapStr = `+${Math.max(0, c.finishTime - leader.finishTime).toFixed(2)}s`;
        } else {
          const estGap =
            (Math.max(0, leader.progress - c.progress) * track.totalLength) / 62 +
            c.timePenalty +
            (c.controllerType === 'local' ? state.jumpStartPenalty : 0);
          gapStr = `+${estGap.toFixed(2)}s`;
        }
        const comps = (c.compoundsUsed || [c.compound]).map((x) => x[0].toUpperCase()).join('/');
        const bestStr = c.bestLap > 0 ? formatLapTime(c.bestLap) : '--:--.---';
        tr.innerHTML = `<td>P${i + 1}</td><td>${c.driverName || c.team.driver}</td><td>${c.team.name}</td><td>${comps}</td><td>${bestStr}</td><td>${gapStr}</td>`;
        bodyEl.appendChild(tr);
      }
    }

    if (overlay) overlay.style.display = 'flex';
  }

  return {
    cars,
    getLocalCar,
    sortedStandings,
    state,
    setTrackRef,
    applyPlayerTeam,
    restoreDefaultTeams,
    resetGrid,
    startMainRaceFromQuali,
    stepCountdown,
    resolveCarCollisions,
    updateStandings,
    showResults,
  };
}
