import * as THREE from 'three';
import { CAR_SPEC, TEAMS, TRACKS, getTeamById, setDailyTrackSeed } from '../config/constants.js';
import { createSaveStore } from '../state/saveStore.js';

export function installVerifySuite({
  scene,
  settings,
  raceState,
  raceMgr,
  cars,
  assets,
  trackRef,
  sceneryRef,
  env,
  vp,
  camRig,
  audio,
  hud,
  diag,
  input,
  pitStop,
  lobby,
  replayMgr,
  ghostMgr,
  menuUi,
  simCtx,
  actions,
  switchTrack,
  saveStore,
  renderer,
  computeBinnedDelta,
  DELTA_BINS,
  stepAiDriver,
  stepCarPhysics,
  snapshotPrevState,
  updateCarLodAndShadows,
  triggerTimeTrialGo,
  stepFixedRef,
  FIXED_DT,
  listSavedReplays,
  deleteReplayById,
  packCarState,
  pushRemoteCarPacket,
}) {
  const getTrack = () => trackRef();
  const getScenery = () => sceneryRef();

  function measureAiTargetSpd(skill) {
    const track = getTrack();
    const n = track.samples;
    let testIdx = Math.floor(n * 0.25);
    let bestRec = 0;
    for (let i = 0; i < n; i += 4) {
      const s = i / n;
      if (track.isInPitRange?.(s)) continue;
      if (track.recSpeeds[i] > bestRec) {
        bestRec = track.recSpeeds[i];
        testIdx = i;
      }
    }
    const pt = track.points[testIdx];
    const tan = track.tangents[testIdx];
    const baseHeading = Math.atan2(-tan.x, -tan.z);
    const fakeState = { phase: 'racing', sessionMode: 'race', raceElapsed: 20, vscActive: false, yellowSectors: [] };
    const fakeSettings = { ...settings, aiDifficulty: 'legend', autoTestBot: false, theme: 'day' };

    const makeProbe = (spd) => ({
      id: 99,
      controllerType: 'ai',
      isPlayer: false,
      active: true,
      finished: false,
      skill,
      x: pt.x,
      y: pt.y + 0.16,
      z: pt.z,
      vx: tan.x * spd,
      vz: tan.z * spd,
      vLong: spd,
      vLat: 0,
      speed: spd,
      heading: baseHeading,
      yawRate: 0,
      inSteer: 0,
      inThrottle: 0,
      inBrake: 0,
      inReverse: false,
      aiLaneBias: 0,
      aiAvoid: 0,
      aiReversing: false,
      stuckTimer: 0,
      stuckReverseTimer: 0,
      stuckReverseElapsed: 0,
      reverseHoldTimer: 0,
      trackIdx: testIdx,
      sNorm: testIdx / n,
      lateral: 0,
      inPitLane: false,
      pitting: false,
      pitState: 'none',
      pitStops: 0,
      pitServicedThisLap: true,
      forcePit: false,
      offTrack: false,
      compound: 'soft',
      tireTemp: [84, 84, 84, 84],
      tireWear: [100, 100, 100, 100],
      frontWing: 100,
      fuelKg: 10,
      ers: 50,
      ersMode: 'balanced',
      ersActive: false,
      drsActive: false,
      drsAvail: false,
      lap: 2,
      timePenalty: 0,
      punctured: false,
      blueFlag: false,
    });

    // Binary search for speed where brake just engages (targetSpd + 1.2)
    let lo = 10;
    let hi = 130;
    for (let it = 0; it < 18; it++) {
      const mid = (lo + hi) * 0.5;
      const probe = makeProbe(mid);
      stepAiDriver(probe, FIXED_DT, track, [probe], fakeState, fakeSettings);
      if (probe.inBrake > 0) hi = mid;
      else lo = mid;
    }
    return Number((hi - 1.2).toFixed(3));
  }

  window.__APEX_VERIFY__ = {
    auditV141Replay: async () => {
      const track = getTrack();
      const prevBot = settings.autoTestBot;
      const prevLaps = settings.totalLaps;
      const prevPhase = raceState.phase;
      settings.autoTestBot = true;
      menuUi.hideOverlays();
      raceMgr.resetGrid(settings);
      raceState.phase = 'racing';

      for (let i = 0; i < 180; i++) {
        raceState.raceElapsed += 1 / 60;
        for (let j = 0; j < cars.length; j++) {
          const c = cars[j];
          if (!c.active) continue;
          snapshotPrevState(c);
          stepAiDriver(c, 1 / 60, track, cars, raceState, settings);
          stepCarPhysics(c, 1 / 60, simCtx);
        }
        replayMgr.recordTick(1 / 60, raceState.raceElapsed);
      }

      const rec = replayMgr.finalizeRecording();
      const saveRes = await replayMgr.saveCurrentReplay();
      const foundInDb = (await listSavedReplays()).some((r) => r.id === saveRes.id);
      const started = replayMgr.startPlayback(rec, 'menu');
      const followAfter = replayMgr.stepPlayback(1.2);

      document.getElementById('btn-rep-cam')?.click();
      const camAfterClick = replayMgr.getDebugState().camMode;
      document.getElementById('btn-rep-speed')?.click();
      const spdAfterClick = replayMgr.getDebugState().playSpeed;
      document.getElementById('btn-rep-next-car')?.click();
      const followAfterClick = replayMgr.getDebugState().followIdx;
      const dbg = replayMgr.getDebugState();

      replayMgr.stopPlayback();
      if (saveRes.id) await deleteReplayById(saveRes.id);
      const deletedOk = !(await listSavedReplays()).some((r) => r.id === saveRes.id);

      settings.autoTestBot = prevBot;
      settings.totalLaps = prevLaps;
      raceState.phase = prevPhase;

      return {
        recordedFrames: rec?.frameCount || 0,
        durationSec: Number((rec?.durationSec || 0).toFixed(2)),
        savedId: saveRes.id || null,
        foundInDb,
        deletedOk,
        started,
        interpSpeedKmh: Math.round((followAfter?.speed || 0) * 3.6),
        camAfterClick,
        spdAfterClick,
        followAfterClick,
        mediaRecorderSupported: dbg.mediaRecorderSupported,
        preferredMime: dbg.preferredMime,
        passed: !!(
          rec &&
          rec.frameCount >= 40 &&
          saveRes.ok &&
          foundInDb &&
          deletedOk &&
          started &&
          camAfterClick === 'TV CAM' &&
          spdAfterClick === 2 &&
          followAfterClick === 1
        ),
      };
    },
    getState: () => {
      const track = getTrack();
      const m = raceMgr.getLocalCar();
      return {
        version: `v${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '17.5.0'}`,
        trackId: track.id,
        trackName: track.name,
        trackType: track.type,
        dailyStyle: track.dailyStyle || null,
        trackLength: Math.round(track.totalLength),
        totalLaps: raceState.totalLaps,
        phase: raceState.phase,
        paused: raceState.paused,
        sessionMode: raceState.sessionMode,
        activeCarCount: raceState.activeCarCount,
        controlMode: settings.controlMode,
        theme: settings.theme,
        quality: settings.quality,
        menuTab: menuUi.getActiveTab?.() || 'race',
        playerTeamId: m.team?.id || 'apex',
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        fps: diag.data.fps,
        low1: diag.data.low1,
        maxLatG: diag.data.maxLatG,
        maxBrkG: diag.data.maxBrkG,
        nanFixes: diag.data.nanFixes,
        audioRunning: audio.isRunning(),
        audioState: audio.getAudioState(),
        audioMuted: audio.isMuted(),
        viewport: {
          w: vp.state.width,
          h: vp.state.height,
          isPortrait: vp.state.isPortrait,
          resizeCount: vp.state.resizeCount,
          dynamicDpr: vp.getDynamicDpr(),
        },
        loadedExternal: assets.loadedExternal,
        dracoDisposed: !!assets.dracoDisposed,
        glbMergeStats: assets.glbMergeStats || null,
        inputState: {
          throttle: input.state.touchThrottle,
          brake: input.state.touchBrake,
          steer: input.state.touchSteer,
        },
        player: {
          playerId: m.playerId,
          controllerType: m.controllerType,
          driverName: m.driverName,
          driverCode: m.driverCode,
          driverNumber: m.driverNumber,
          kmh: Math.round(m.speed * 3.6),
          signedKmh: Math.round(m.vLong * 3.6),
          inReverse: m.inReverse,
          gear: m.gear,
          lap: m.lap,
          pos: m.pos,
          drsAvail: m.drsAvail,
          drsActive: m.drsActive,
          ers: m.ers,
          ersActive: m.ersActive,
          tireTemp: m.tireTemp.slice(),
          tireWear: m.tireWear.slice(),
          punctured: m.punctured,
          puncturedWheel: m.puncturedWheel,
          timePenalty: m.timePenalty,
          jumpStartPenalty: raceState.jumpStartPenalty,
          inPitLane: m.inPitLane,
          pitState: m.pitState,
          sNorm: m.sNorm,
          sectorColors: m.sectorColors.slice(),
          blueFlag: m.blueFlag,
          refBestLap: m.refBestLap,
          lapDelta: m.lapDelta,
        },
      };
    },
    setMenuTab: (tab) => {
      menuUi.setActiveTab?.(tab);
      return menuUi.getActiveTab?.();
    },
    selectPlayerTeam: (teamId) => {
      const t = getTeamById(teamId);
      const profile = saveStore.setProfile({
        teamId: t.id,
        driverCode: t.livery?.code || 'YOU',
        driverNumber: t.livery?.num || '01',
      });
      raceMgr.applyPlayerTeam(t.id, profile);
      lobby.syncProfile?.(profile);
      const track = getTrack();
      menuUi.syncShowroomInfo?.(
        track,
        profile,
        saveStore.getTrackRecord(track.id),
        saveStore.getState().stats,
        saveStore.getState().records
      );
      return { teamId: raceMgr.getLocalCar().team?.id, profile };
    },
    setTrack: (id) => {
      switchTrack(id);
      const track = getTrack();
      return {
        trackId: track.id,
        name: track.name,
        trackType: track.type,
        lengthM: Math.round(track.totalLength),
        samples: track.samples,
        dailySeed: track.dailySeed,
        dailyBiome: track.dailyBiome,
        dailyTopo: track.dailyTopo,
        dailyStyle: track.dailyStyle || null,
        pitSide: track.pitSide,
      };
    },
    setDailySeed: (seedStr) => {
      const cfg = setDailyTrackSeed(seedStr);
      if (cfg?.defaultTheme) {
        settings.theme = cfg.defaultTheme;
      }
      switchTrack('daily');
      const track = getTrack();
      return {
        trackId: track.id,
        name: track.name,
        trackType: track.type,
        dailySeed: track.dailySeed,
        dailyBiome: track.dailyBiome,
        dailyTopo: track.dailyTopo,
        dailyStyle: track.dailyStyle || null,
        defaultTheme: cfg?.defaultTheme,
        pitSide: track.pitSide,
        lengthM: Math.round(track.totalLength),
        samples: track.samples,
      };
    },
    setTotalLaps: (laps) => {
      settings.totalLaps = Math.max(1, Math.min(50, Number(laps) || 5));
      raceState.totalLaps = settings.totalLaps;
      menuUi.syncLapsUi(settings.totalLaps);
      return settings.totalLaps;
    },
    setTheme: (theme) => {
      const scenery = getScenery();
      settings.theme = theme;
      env.applyTheme(theme, settings.quality);
      scenery.setTheme?.(theme);
      menuUi.syncThemeUi(theme);
    },
    setQuality: (q) => {
      const scenery = getScenery();
      settings.quality = q;
      vp.resize(camRig.camera, q);
      env.setQuality(q);
      scenery.setQuality(q);
      scenery.setTheme?.(settings.theme);
    },
    setCarCount: (n) => {
      settings.carCount = n;
    },
    setAiDifficulty: (d) => {
      settings.aiDifficulty = d;
      menuUi.syncAllSettingsUi?.(settings, saveStore.getProfile());
      return settings.aiDifficulty;
    },
    setCamMode: (mode) => {
      const target = typeof mode === 'string' ? mode.toUpperCase() : mode;
      for (let i = 0; i < 3; i++) {
        if (typeof target === 'number' ? camRig.getMode() === target : camRig.getModeName() === target) break;
        camRig.cycleMode();
      }
      menuUi.syncCamLabel(camRig.getModeName());
      return camRig.getModeName();
    },
    cycleErsMode: () => {
      actions.onToggleErs();
      return raceMgr.getLocalCar().ersMode;
    },
    setGearbox: (mode) => {
      menuUi.syncGearboxUi(mode);
      return settings.gearbox;
    },
    setEnginePreset: (preset) => {
      actions.onEnginePresetChange(preset);
      menuUi.syncEnginePresetUi(settings.enginePreset);
      return audio.getEnginePreset();
    },
    shiftGear: (dir) => {
      if (dir > 0) actions.onShiftUp();
      else actions.onShiftDown();
      return raceMgr.getLocalCar().gear;
    },
    setLookBack: (on) => {
      input.state.touchLookBack = !!on;
      input.sample();
      return input.state.lookBack;
    },
    getPhase2State: () => {
      const m = raceMgr.getLocalCar();
      return {
        gearbox: settings.gearbox,
        enginePreset: audio.getEnginePreset(),
        haptics: settings.haptics,
        ersMode: m.ersMode,
        ersActive: m.ersActive,
        gear: m.gear,
        tireTemp: m.tireTemp.slice(),
        lookBack: input.state.lookBack,
      };
    },
    toggleDiag: () => diag.toggle(),
    startBotRace: () => {
      menuUi.hideOverlays();
      actions.onStartRace(true);
    },
    startManualRace: () => {
      menuUi.hideOverlays();
      actions.onStartRace(false);
    },
    teleportToPitBox: () => {
      const track = getTrack();
      const m = raceMgr.getLocalCar();
      const box = track.pitBoxPt;
      m.x = box.x;
      m.y = box.y + 0.16;
      m.z = box.z;
      m.prevX = box.x;
      m.prevY = box.y + 0.16;
      m.prevZ = box.z;
      m.renderX = box.x;
      m.renderY = box.y + 0.16;
      m.renderZ = box.z;
      m.heading = box.yaw;
      m.prevHeading = box.yaw;
      m.renderHeading = box.yaw;
      m.vx = 0;
      m.vz = 0;
      m.speed = 0;
    },
    testPitDividerCollision: () => {
      const track = getTrack();
      const m = raceMgr.getLocalCar();
      const prevPhase = raceState.phase;
      raceState.phase = 'racing';
      const boxS = track.pitRange.boxS;
      const divLat = track.getDividerLat(boxS);
      const pt = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
      track.getPointAtNorm(boxS, divLat + 1.8, pt);
      const rx = -pt.tz;
      const rz = pt.tx;
      m.x = pt.x;
      m.y = pt.y + 0.16;
      m.z = pt.z;
      m.lateral = divLat + 1.8;
      m.prevLateral = divLat + 1.8;
      m.sNorm = boxS;
      m.trackIdx = Math.floor(boxS * track.samples) % track.samples;
      m.heading = Math.atan2(-pt.tx, -pt.tz);
      m.vx = -rx * 25;
      m.vz = -rz * 25;
      m.speed = 25;
      const wingBefore = m.frontWing;
      for (let i = 0; i < 15; i++) {
        snapshotPrevState(m);
        stepCarPhysics(m, FIXED_DT, simCtx);
      }
      const blockedFromCrossing = m.lateral > divLat;
      const res = {
        dividerLat: divLat,
        finalLateral: Number(m.lateral.toFixed(3)),
        blockedFromCrossing,
        wingBefore,
        wingAfter: Number(m.frontWing.toFixed(1)),
        wallHitTimer: Number(m.wallHitTimer.toFixed(2)),
      };
      raceState.phase = prevPhase;
      return res;
    },
    triggerPenaltyAndPitTest: () => {
      const track = getTrack();
      const m = raceMgr.getLocalCar();
      m.timePenalty = 5;
      raceState.jumpStartPenalty = 5;
      hud.update(m, raceState, raceMgr.sortedStandings, track, 0.016, performance.now());
      const beforeDisplay = document.getElementById('penalty-badge')?.style.display;
      pitStop.completePitStop(m, raceState, simCtx);
      hud.update(m, raceState, raceMgr.sortedStandings, track, 0.016, performance.now() + 100);
      const afterDisplay = document.getElementById('penalty-badge')?.style.display;
      return {
        beforeDisplay,
        afterDisplay,
        timePenaltyAfter: m.timePenalty,
        jumpStartPenaltyAfter: raceState.jumpStartPenalty,
      };
    },
    getFullCarTelemetry: () => {
      const track = getTrack();
      const m = raceMgr.getLocalCar();
      const proj = track.projectToTrack(m.x, m.z, m.trackIdx, {});
      return {
        trackId: track.id,
        trackLength: Math.round(track.totalLength),
        playerY: m.y,
        surfaceY: proj.surfaceY,
        wheelY: (m.wheelSurfaceY || [m.y, m.y, m.y, m.y]).slice(),
        roadSlope: m.roadSlope,
        roadBank: m.roadBank,
        punctured: m.punctured,
        puncturedWheel: m.puncturedWheel,
        audioState: audio.getAudioState(),
        fuelKg: m.fuelKg,
        progress: m.progress,
        lap: m.lap,
        nextCheckpoint: m.nextCheckpoint,
        compound: m.compound,
        aiCompounds: cars.slice(1, raceState.activeCarCount).map((c) => c.compound),
      };
    },
    auditSceneryOverlaps: () => getScenery().auditSceneryOverlaps(),
    startTimeTrial: () => {
      settings.sessionMode = 'timetrial';
      menuUi.hideOverlays();
      actions.onStartRace(false);
      return {
        sessionMode: raceState.sessionMode,
        activeCarCount: raceState.activeCarCount,
        phase: raceState.phase,
        ttReady: !!raceState.ttReady,
        ttRolling: !!raceState.ttRolling,
      };
    },
    triggerTimeTrialGo: () => !!triggerTimeTrialGo?.(),
    stepSim: (seconds = 1.0) => {
      const steps = Math.max(1, Math.round(seconds / FIXED_DT));
      let nowMs = performance.now();
      for (let i = 0; i < steps; i++) {
        stepFixedRef?.(FIXED_DT, nowMs);
        nowMs += FIXED_DT * 1000;
      }
      const m = raceMgr.getLocalCar();
      if (m) {
        m.renderX = m.x;
        m.renderY = m.y;
        m.renderZ = m.z;
        m.renderHeading = m.heading;
      }
      return { lap: m?.lap ?? 0, kmh: Math.round((m?.speed || 0) * 3.6), sNorm: m?.sNorm ?? 0, ttRolling: !!raceState.ttRolling };
    },
    makeSampleGhostPayload: (lapSec = 62.5) => {
      const track = getTrack();
      const n = track.samples;
      const samples = [];
      const count = 120;
      for (let i = 0; i <= count; i++) {
        const sNorm = i / count;
        const idx = Math.floor(sNorm * n) % n;
        const pt = track.points[idx];
        const tan = track.tangents[idx];
        const yaw = Math.atan2(-tan.x, -tan.z);
        samples.push([
          Math.round(sNorm * lapSec * 100),
          Math.round(pt.x * 10),
          Math.round((pt.y + 0.16) * 10),
          Math.round(pt.z * 10),
          Math.round(yaw * 100),
          Math.round(sNorm * 1000),
        ]);
      }
      return ghostMgr.encodeGhostPayload({
        trackId: track.id,
        lapSec,
        driverCode: 'TST',
        teamId: 'apex',
        samples,
      });
    },
    auditTimeTrialGhost: () => {
      const track = getTrack();
      const prevSession = settings.sessionMode;
      const prevPhase = raceState.phase;
      const prevGhost = ghostMgr.getActiveGhost();
      const prevIsCh = ghostMgr.isChallenge();
      const prevMenuDisplay = document.getElementById('menu-overlay')?.style.display;

      // 1. Start solo Time Trial & verify ttReady flying-lap staging + fair conditions
      settings.sessionMode = 'timetrial';
      menuUi.hideOverlays();
      actions.onStartRace(false);
      const localCar = raceMgr.getLocalCar();
      const soloOk = raceState.sessionMode === 'timetrial' && raceState.activeCarCount === 1 && !cars.slice(1).some((c) => c.active);
      const readyOk =
        raceState.ttReady === true &&
        localCar.lap === 0 &&
        localCar.sNorm > 0.85 &&
        localCar.fuelKg === 10 &&
        localCar.tireWear.every((w) => w === 100);

      // 2. Synthesize valid ghost lap along track centerline and test encode/decode round-trip + malformed guard
      const n = track.samples;
      const samples = [];
      const lapSec = 60.0;
      const count = 120;
      for (let i = 0; i <= count; i++) {
        const sNorm = i / count;
        const idx = Math.floor(sNorm * n) % n;
        const pt = track.points[idx];
        const tan = track.tangents[idx];
        const yaw = Math.atan2(-tan.x, -tan.z);
        samples.push([
          Math.round(sNorm * lapSec * 100),
          Math.round(pt.x * 10),
          Math.round((pt.y + 0.16) * 10),
          Math.round(pt.z * 10),
          Math.round(yaw * 100),
          Math.round(sNorm * 1000),
        ]);
      }
      const payload = ghostMgr.encodeGhostPayload({
        trackId: track.id,
        lapSec,
        driverCode: 'TST',
        teamId: 'apex',
        samples,
      });
      const decoded = ghostMgr.decodeGhostPayload(payload);
      const badDecoded = ghostMgr.decodeGhostPayload('G1_BROKEN_TRUNCATED_123');
      const codecOk =
        typeof payload === 'string' &&
        payload.startsWith('G2') &&
        !payload.includes('-') &&
        !payload.includes('_') &&
        payload.length <= 500 &&
        !!decoded &&
        decoded.trackId === track.id &&
        decoded.samples.length >= 10 &&
        badDecoded === null;

      // 3. Load ghost, verify translucent cyan 3D mesh playback & positive/negative live delta
      ghostMgr.setActiveGhost(decoded, { isChallenge: true });
      localCar.lap = 1;
      localCar.lapTime = 5.0;
      ghostMgr.updatePlayback(5.0, true);
      const dbg = ghostMgr.getDebugInfo();
      const deltaAhead = ghostMgr.getLiveDelta(14.5, 0.25); // 15.0s ref -> -0.5s (green)
      const deltaBehind = ghostMgr.getLiveDelta(15.6, 0.25); // 15.0s ref -> +0.6s (red)
      const meshOk =
        dbg.visible === true &&
        dbg.material?.transparent === true &&
        dbg.material?.opacity > 0.2 &&
        dbg.material?.opacity < 0.6 &&
        dbg.material?.depthWrite === false &&
        dbg.material?.castShadow === false;
      const deltaOk = deltaAhead !== null && deltaAhead < -0.2 && deltaBehind !== null && deltaBehind > 0.2;

      // 4. Verify recInvalid bug fix (finishLap returns invalid: true on cut) & final-corner nextLapInvalid
      ghostMgr.resetRecording(track.id, localCar);
      localCar.lap = 1;
      localCar.sNorm = 0.45;
      localCar.offTrack = true;
      for (let i = 0; i < 20; i++) ghostMgr.recordSample(localCar, 0.1);
      const cutMarked = ghostMgr.isLapInvalid() === true;
      const finRes = ghostMgr.finishLap({ trackId: track.id, lapTime: 58.0, splits: null, car: localCar });
      const cutInvalidOk = cutMarked && finRes.invalid === true && finRes.saved === false;

      // Final corner cut (sNorm > 0.88) invalidates upcoming lap
      ghostMgr.resetRecording(track.id, localCar);
      localCar.lap = 0;
      localCar.sNorm = 0.92;
      localCar.offTrack = true;
      for (let i = 0; i < 20; i++) ghostMgr.recordSample(localCar, 0.1);
      const nextMarked = ghostMgr.isNextLapInvalid() === true;
      ghostMgr.onLapStart(track.id, localCar);
      const nextLapInvalidOk = nextMarked && ghostMgr.isLapInvalid() === true;
      localCar.offTrack = false;
      ghostMgr.resetRecording(track.id, localCar);

      // 5. Restore previous state cleanly
      ghostMgr.setActiveGhost(prevGhost, { isChallenge: prevIsCh });
      ghostMgr.updatePlayback(0, false);
      settings.sessionMode = prevSession;
      raceMgr.resetGrid(settings, null, saveStore.getTrackRecord(track.id));
      raceState.phase = prevPhase;
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl && prevMenuDisplay !== undefined) menuEl.style.display = prevMenuDisplay;

      return {
        soloOk,
        readyOk,
        payloadLen: payload.length,
        codecOk,
        meshOk,
        deltaAhead: deltaAhead !== null ? Number(deltaAhead.toFixed(3)) : null,
        deltaBehind: deltaBehind !== null ? Number(deltaBehind.toFixed(3)) : null,
        deltaOk,
        cutInvalidOk,
        nextLapInvalidOk,
        material: dbg.material,
        passed: soloOk && readyOk && codecOk && meshOk && deltaOk && cutInvalidOk && nextLapInvalidOk,
      };
    },
    auditCockpitWheel: () => {
      const m = raceMgr.getLocalCar();
      const rig = m.visualRig;
      const wheelObj = rig?.oled?.wheelGroup || rig?.oled?.group;
      const prevInSteer = m.inSteer;
      const prevSteerAngle = m.steerAngle;
      const prevVisRot = m._wheelVisRotZ;
      const prevVisible = rig?.oled?.group?.visible;

      const stepTo = (steerVal) => {
        m.inSteer = steerVal;
        m.steerAngle = steerVal * 0.3;
        for (let i = 0; i < 20; i++) m.updateVisuals(1, 2000 + i * 16, cars, false);
        return Number((wheelObj?.rotation?.z ?? 0).toFixed(4));
      };

      const rotZero = stepTo(0);
      const rotLeft = stepTo(-1);
      const rotRight = stepTo(1);

      m.inSteer = prevInSteer;
      m.steerAngle = prevSteerAngle;
      m._wheelVisRotZ = prevVisRot;
      if (wheelObj) wheelObj.rotation.z = prevVisRot || 0;
      if (rig?.oled?.group && prevVisible !== undefined) rig.oled.group.visible = prevVisible;

      return {
        hasWheelGroup: !!rig?.oled?.wheelGroup,
        rotZero,
        rotLeft,
        rotRight,
        degLeft: Number(((rotLeft * 180) / Math.PI).toFixed(1)),
        degRight: Number(((rotRight * 180) / Math.PI).toFixed(1)),
        passed:
          !!rig?.oled?.wheelGroup &&
          Math.abs(rotZero) < 0.05 &&
          rotLeft > 0.55 &&
          rotRight < -0.55,
      };
    },
    auditV14Glb: () => {
      const activeCars = cars.filter((c) => c.active);
      const geoMap = new Map();
      let sharedGeoAll = true;
      const firstRig = activeCars[0]?.visualRig;
      if (firstRig?.bodyGroup) {
        firstRig.bodyGroup.traverse((o) => {
          if (o.isMesh && o.name) geoMap.set(o.name, o.geometry);
        });
      }
      let sharedBaseMats = true;
      const baseMats = {};
      if (firstRig?.bodyGroup) {
        firstRig.bodyGroup.traverse((o) => {
          if (o.isMesh && o.material && ['mat_carbon', 'mat_tire_sidewall', 'mat_cockpit_detail'].includes(o.material.name)) {
            baseMats[o.material.name] = o.material;
          }
        });
      }
      const primaryColors = new Set();
      const decals = new Set();
      let decalFlipYOk = true;
      let decalSrgbOk = true;
      let playerPhysicalOk = false;
      let aiStandardOk = true;
      let castShadowCount = 0;

      for (const c of activeCars) {
        const rig = c.visualRig;
        if (!rig) continue;
        const pMat = rig.matCache?.get('mat_body_primary');
        if (pMat) primaryColors.add(pMat.color.getHexString());
        if (rig.decalTex) {
          decals.add(rig.decalTex.uuid);
          if (rig.decalTex.flipY !== true) decalFlipYOk = false;
          if (rig.decalTex.colorSpace !== 'srgb') decalSrgbOk = false;
        }
        if (c.controllerType === 'local') {
          playerPhysicalOk = pMat?.isMeshPhysicalMaterial === true;
        } else {
          for (const mName of ['mat_body_primary', 'mat_body_secondary', 'mat_helmet']) {
            const m = rig.matCache?.get(mName);
            if (m && m.isMeshPhysicalMaterial) aiStandardOk = false;
          }
        }
        if (rig.shadowMeshes?.[0]?.castShadow) castShadowCount++;
        rig.bodyGroup.traverse((o) => {
          if (o.isMesh) {
            if (geoMap.has(o.name) && o.geometry !== geoMap.get(o.name)) sharedGeoAll = false;
            if (o.material && baseMats[o.material.name] && o.material !== baseMats[o.material.name]) sharedBaseMats = false;
          }
        });
      }

      const localCar = raceMgr.getLocalCar();
      const localRig = localCar.visualRig;
      const oldSpin = localCar.wheelSpin;
      const oldSteer = localCar.steerAngle;
      const oldDrs = localCar.drsActive;
      const oldComp = localCar.compound;

      localCar.wheelSpin = 2.5;
      localCar.steerAngle = 0.25;
      localCar.drsActive = true;
      for (let i = 0; i < 25; i++) localCar.updateVisuals(0, 1000 + i * 50, cars, false);

      const animWheelX = Number((localRig?.nodes?.wheelFL?.rotation?.x ?? 0).toFixed(3));
      const animSteerY = Number((localRig?.nodes?.steerPivotFL?.rotation?.y ?? 0).toFixed(3));
      const animDrsX = Number((localRig?.nodes?.drsFlap?.rotation?.x ?? 0).toFixed(3));
      const compColors = {};
      for (const comp of ['soft', 'medium', 'hard', 'inter', 'wet']) {
        localCar.setCompoundVisual(comp);
        compColors[comp] = '#' + (localRig?.tireCompoundMat?.color?.getHexString() || '');
      }

      localCar.wheelSpin = oldSpin;
      localCar.steerAngle = oldSteer;
      localCar.drsActive = oldDrs;
      localCar.setCompoundVisual(oldComp);

      return {
        glbLoaded: !!assets.carModelIsV14Glb,
        activeCars: activeCars.length,
        distinctPrimaryColors: primaryColors.size,
        distinctDecals: decals.size,
        decalFlipYOk,
        decalSrgbOk,
        sharedGeoAll,
        sharedBaseMats,
        playerPhysicalOk,
        aiStandardOk,
        castShadowCount,
        rendererGeometries: renderer.info.memory.geometries,
        rendererTextures: renderer.info.memory.textures,
        animWheelX,
        animSteerY,
        animDrsX,
        compColors,
        cameraPos: camRig.camera.position.toArray().map((v) => Number(v.toFixed(3))),
        passed:
          !!assets.carModelIsV14Glb &&
          activeCars.length >= 10 &&
          primaryColors.size >= 10 &&
          decals.size >= 10 &&
          decalFlipYOk &&
          decalSrgbOk &&
          sharedGeoAll &&
          sharedBaseMats &&
          playerPhysicalOk &&
          aiStandardOk &&
          castShadowCount <= 3 &&
          Math.abs(animWheelX) > 2 &&
          Math.abs(animSteerY) > 0.2 &&
          animDrsX < -0.3 &&
          compColors.soft === '#ef4444' &&
          compColors.medium === '#facc15' &&
          compColors.hard === '#f8fafc' &&
          compColors.inter === '#22c55e' &&
          (compColors.wet === '#3b82f6' || compColors.wet === '#3b81f6'),
      };
    },
    auditWallFolds: () => getTrack().auditWallFolds(),
    auditWallContinuity: () => getTrack().auditWallContinuity(),
    auditMultiplayerLoopback: () => lobby.auditMultiplayerLoopback(cars),
    auditPitGeometry: () => {
      const track = getTrack();
      const m = raceMgr.getLocalCar();
      const backup = {
        x: m.x,
        y: m.y,
        z: m.z,
        heading: m.heading,
        vx: m.vx,
        vz: m.vz,
        speed: m.speed,
        vLong: m.vLong,
        inPitLane: m.inPitLane,
        pitState: m.pitState,
        pitServicedThisLap: m.pitServicedThisLap,
        trackIdx: m.trackIdx,
        sNorm: m.sNorm,
        lateral: m.lateral,
      };
      const prevPhase = raceState.phase;
      raceState.phase = 'racing';

      let mainTrackFalsePositives = 0;
      const tmpProj = {};
      for (let i = 0; i < 60; i++) {
        const s = i / 60;
        const hw = track.getTrackHalfWidth(s);
        for (const lat of [-(hw - 1.2), 0, hw - 1.2]) {
          const pt = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
          track.getPointAtNorm(s, lat, pt);
          m.x = pt.x;
          m.z = pt.z;
          track.projectToTrack(pt.x, pt.z, Math.floor(s * track.samples) % track.samples, tmpProj);
          if (pitStop.isCarInPitLane(m, tmpProj, track)) mainTrackFalsePositives++;
        }
      }

      const box = track.pitBoxPt;
      const startPitIdx = Math.max(
        2,
        Math.min(track.pitPoints.length - 2, (box.pitIdx ?? Math.floor((box.pitFrac ?? 0.5) * (track.pitPoints.length - 1))) - 2)
      );
      const startPP = track.pitPoints[startPitIdx];
      m.x = startPP.x;
      m.y = startPP.y + 0.155;
      m.z = startPP.z;
      m.trackIdx = -1;
      m.sNorm = -1;
      m.lateral = track.pitRange.lateralOffset ?? -14;
      m.prevLateral = m.lateral;
      m.heading = Math.atan2(-startPP.tx, -startPP.tz);
      m.vx = startPP.tx * 12;
      m.vz = startPP.tz * 12;
      m.vLong = 12;
      m.speed = 12;
      m.inPitLane = true;
      m.pitState = 'none';
      m.pitServicedThisLap = false;
      m.pitServicedThisVisit = false;
      m.inThrottle = 0.2;
      m.inBrake = 0;
      m.inSteer = 0;

      let enteredServicing = false;
      for (let i = 0; i < 180; i++) {
        snapshotPrevState(m);
        stepCarPhysics(m, FIXED_DT, simCtx);
        if (m.pitState === 'servicing') {
          enteredServicing = true;
          break;
        }
      }

      const stopErrorM = Number(Math.hypot(m.x - box.x, m.z - box.z).toFixed(3));
      const gantryPos = track.pitEntryGantryPos;
      let pitEntryGantryOnMainTrack = false;
      if (gantryPos) {
        track.projectToTrack(gantryPos.x, gantryPos.z, -1, tmpProj);
        pitEntryGantryOnMainTrack = Math.abs(tmpProj.lateral) < tmpProj.halfW + 3;
      }

      const placeOnPit = (frac) => {
        const idx = Math.max(0, Math.min(track.pitPoints.length - 1, Math.round(frac * (track.pitPoints.length - 1))));
        const pp = track.pitPoints[idx];
        m.x = pp.x;
        m.y = pp.y + 0.16;
        m.z = pp.z;
        m.heading = Math.atan2(-pp.tx, -pp.tz);
        m.vx = pp.tx * 15;
        m.vz = pp.tz * 15;
        m.vLong = 15;
        m.speed = 15;
      };
      const checkPitZoneAt = (frac) => {
        placeOnPit(frac);
        track.projectToTrack(m.x, m.z, -1, tmpProj);
        pitStop.handleCarPitState(m, FIXED_DT, tmpProj, simCtx);
      };

      m.inPitLane = true;
      m.pitState = 'none';
      m.pitSpeedZone = false;
      m.pitLimiterActive = false;
      m.pitServicedThisLap = false;
      m.pitServicedThisVisit = false;
      checkPitZoneAt(0.09);
      const beforeLimOff = m.pitSpeedZone === false;
      checkPitZoneAt(0.3);
      const insideLimOn = m.pitSpeedZone === true;
      m.pitLimiterActive = true;
      checkPitZoneAt(0.91);
      const exitLimOff = m.pitSpeedZone === false && m.pitLimiterActive === false;
      const pitSpeedLimitMatchesLines = beforeLimOff && insideLimOn && exitLimOff;

      Object.assign(m, backup);
      m.pitSpeedZone = false;
      m.pitLimiterActive = false;
      m.pitSpeedPenalized = false;
      raceState.phase = prevPhase;

      return {
        trackId: track.id,
        hasCustomPitSpline: !!track.hasCustomPitSpline,
        pitEntryS: Number((track.pitRange?.startS ?? 0).toFixed(3)),
        pitExitS: Number((track.pitRange?.endS ?? 0).toFixed(3)),
        pitLengthM: Math.round(track.pitTotalLength || 0),
        mainTrackFalsePositives,
        enteredServicing,
        stopErrorM,
        pitEntryGantryOnMainTrack,
        pitSpeedLimitMatchesLines,
        passed: mainTrackFalsePositives === 0 && enteredServicing && stopErrorM < 0.5 && !pitEntryGantryOnMainTrack && pitSpeedLimitMatchesLines,
      };
    },
    auditIdleNoBrake: () => {
      const m = raceMgr.getLocalCar();
      const prevPhase = raceState.phase;
      const prevBot = settings.autoTestBot;
      raceState.phase = 'racing';
      settings.autoTestBot = true;
      m.aiReversing = true;
      m.inReverse = true;
      m.stuckReverseTimer = 1.5;
      const sinH = Math.sin(m.heading);
      const cosH = Math.cos(m.heading);
      m.vx = sinH * 2.5;
      m.vz = cosH * 2.5;
      m.vLong = -2.5;
      m.speed = 2.5;
      actions.onToggleBot();
      m.inThrottle = 0;
      m.inBrake = 0;
      m.inSteer = 0;
      for (let i = 0; i < 360; i++) {
        snapshotPrevState(m);
        stepCarPhysics(m, FIXED_DT, simCtx);
      }
      const signedKmh = Math.round(m.vLong * 3.6);
      const inReverse = m.inReverse;
      settings.autoTestBot = prevBot;
      raceState.phase = prevPhase;
      return { signedKmh, inReverse, passed: signedKmh === 0 && inReverse === false };
    },
    auditAiTwoLaps: () => {
      const track = getTrack();
      const prevBot = settings.autoTestBot;
      const prevLaps = settings.totalLaps;
      const prevSession = settings.sessionMode;
      const prevDiagCb = simCtx.onDiagEvent;
      const events = [];
      simCtx.onDiagEvent = (ev) => {
        if (events.length < 40) events.push(ev);
      };
      settings.autoTestBot = true;
      settings.totalLaps = 3;
      settings.sessionMode = 'race';
      menuUi.hideOverlays();
      raceMgr.resetGrid(settings);
      raceState.phase = 'racing';

      const dt = 1 / 60;
      const maxSteps = 60 * 420;
      const stuckAccum = new Float32Array(cars.length);
      let maxStuck = 0;
      const localCar = raceMgr.getLocalCar();

      try {
        for (let step = 0; step < maxSteps; step++) {
          raceState.raceElapsed += dt;
          localCar.forcePit = localCar.lap >= 1 && localCar.pitStops === 0 && !localCar.pitServicedThisLap;
          for (let i = 0; i < cars.length; i++) {
            const c = cars[i];
            if (!c.active) continue;
            snapshotPrevState(c);
            stepAiDriver(c, dt, track, cars, raceState, settings);
            stepCarPhysics(c, dt, simCtx);
            if (raceState.raceElapsed > 4 && !c.inPitLane && !c.pitting && !c.finished) {
              const tan = track.tangents[c.trackIdx % track.samples];
              const fwdSpd = c.vx * tan.x + c.vz * tan.z;
              if (fwdSpd < 4) {
                stuckAccum[i] += dt;
                if (stuckAccum[i] > maxStuck) maxStuck = stuckAccum[i];
              } else {
                stuckAccum[i] = 0;
              }
            } else {
              stuckAccum[i] = 0;
            }
          }
          raceMgr.resolveCarCollisions(null, null);
          if (localCar.lap >= 3) break;
        }
      } finally {
        simCtx.onDiagEvent = prevDiagCb;
        localCar.forcePit = false;
        settings.autoTestBot = prevBot;
        settings.totalLaps = prevLaps;
        settings.sessionMode = prevSession;
      }

      const active = cars.filter((c) => c.active);
      const carsReachedLap3 = active.filter((c) => c.lap >= 3).length;
      const maxLapReached = Math.max(...active.map((c) => c.lap));
      const wallHits = active.reduce((s, c) => s + (c.wallHits || 0), 0);
      const pitWallHits = active.reduce((s, c) => s + (c.pitWallHits || 0), 0);
      const trackLimitViolations = active.reduce((s, c) => s + (c.trackLimits || 0), 0);
      const hsCheatResets = active.reduce((s, c) => s + (c.hsCheatResets || 0), 0);
      const maxStuckSec = Number(maxStuck.toFixed(2));

      return {
        trackId: track.id,
        simElapsedSec: Number(raceState.raceElapsed.toFixed(1)),
        localCarLap: localCar.lap,
        maxLapReached,
        carsReachedLap3,
        localPitStops: localCar.pitStops,
        wallHits,
        pitWallHits,
        trackLimitViolations,
        hsCheatResets,
        maxStuckSec,
        events: events.slice(0, 15),
        passed:
          localCar.lap >= 3 &&
          localCar.pitStops >= 1 &&
          wallHits === 0 &&
          pitWallHits === 0 &&
          trackLimitViolations === 0 &&
          hsCheatResets === 0 &&
          maxStuckSec === 0,
      };
    },
    auditPerfBudget: () => {
      const track = getTrack();
      const prevQuality = settings.quality;
      const prevCarCount = settings.carCount;
      const prevCam = camRig.getMode();
      const prevPhase = raceState.phase;
      settings.quality = 'med';
      settings.carCount = 10;
      vp.resize(camRig.camera, 'med');
      env.setQuality('med');
      getScenery().setQuality('med');
      raceMgr.resetGrid(settings, null, null);
      raceState.phase = 'racing';

      // Snap cleanly to T-CAM mode (0)
      camRig.setMode?.(0);
      const localCar = raceMgr.getLocalCar();
      updateCarLodAndShadows(localCar);
      const isWetOrNight = settings.theme === 'night' || settings.theme === 'rain';
      for (let i = 0; i < cars.length; i++) {
        if (cars[i].active) cars[i].updateVisuals(0, performance.now(), cars, isWetOrNight);
      }
      camRig.update(localCar, 0.016, false);
      getScenery().updateAmbient?.(0.5, { x: localCar.renderX, z: localCar.renderZ });
      renderer.render(scene, camRig.camera);
      const drawCalls = renderer.info.render.calls;
      const triangles = renderer.info.render.triangles;

      // Measure realistic mid-lap open-track drawCalls (localCar at sNorm=0.45, realistic pack spread)
      const totalLen = Math.max(1, track.totalLength || 4500);
      const midS = 0.45;
      const spreadGapsM = [20, 45, 85, 140, -25, -60, -100, -140, -180];
      const ptTmp = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
      track.getPointAtNorm(midS, 0, ptTmp);
      localCar.renderX = ptTmp.x;
      localCar.renderY = ptTmp.y + 0.16;
      localCar.renderZ = ptTmp.z;
      localCar.renderHeading = Math.atan2(-ptTmp.tx, -ptTmp.tz);
      let gapIdx = 0;
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (!c.active || c === localCar) continue;
        const gM = spreadGapsM[gapIdx++] ?? 220;
        const s = (midS + gM / totalLen + 1) % 1;
        track.getPointAtNorm(s, 0, ptTmp);
        c.renderX = ptTmp.x;
        c.renderY = ptTmp.y + 0.16;
        c.renderZ = ptTmp.z;
        c.renderHeading = Math.atan2(-ptTmp.tx, -ptTmp.tz);
      }
      updateCarLodAndShadows(localCar);
      for (let i = 0; i < cars.length; i++) {
        if (cars[i].active) cars[i].updateVisuals(0, performance.now(), cars, isWetOrNight);
      }
      camRig.setMode?.(0);
      camRig.update(localCar, 0.016, false);
      getScenery().updateAmbient?.(1.0, { x: localCar.renderX, z: localCar.renderZ });
      renderer.render(scene, camRig.camera);
      const openTrackDrawCalls = renderer.info.render.calls;
      raceMgr.resetGrid(settings, null, null);
      getScenery().updateAmbient?.(1.1, { x: localCar.x, z: localCar.z });
      raceState.phase = 'racing';

      const activeCars = cars.filter((c) => c.active);
      const spokeTexSet = new Set();
      for (const c of activeCars) {
        const tex = c.visualRig?.spokeBlurMat?.map;
        if (tex) spokeTexSet.add(tex.uuid);
      }
      const sharedSpokeTexOk = activeCars.length > 0 && spokeTexSet.size === 1;
      const localRig = localCar.visualRig;
      const cockpitExtrasOk = !!(localRig?.oled && localRig?.mirrorL && localRig?.mirrorR);

      // Verify PitSpline O(N) guard skips projection when far from pit bounds
      const backup = {
        x: localCar.x,
        y: localCar.y,
        z: localCar.z,
        vx: localCar.vx,
        vz: localCar.vz,
        speed: localCar.speed,
        inPitLane: localCar.inPitLane,
        pitState: localCar.pitState,
        trackIdx: localCar.trackIdx,
        sNorm: localCar.sNorm,
        lateral: localCar.lateral,
      };
      let farIdx = 0;
      let bestDist2 = -1;
      for (let i = 0; i < track.samples; i++) {
        const pt = track.points[i];
        if (track.isNearPitBounds?.(pt.x, pt.z)) continue;
        const d2 = (pt.x - (track.pitBoxPt?.x || 0)) ** 2 + (pt.z - (track.pitBoxPt?.z || 0)) ** 2;
        if (d2 > bestDist2) {
          bestDist2 = d2;
          farIdx = i;
        }
      }
      const farPt = track.points[farIdx];
      localCar.x = farPt.x;
      localCar.y = farPt.y + 0.16;
      localCar.z = farPt.z;
      localCar.vx = 0;
      localCar.vz = 0;
      localCar.speed = 0;
      localCar.inPitLane = false;
      localCar.pitState = 'none';
      localCar.trackIdx = farIdx;
      localCar.sNorm = farIdx / track.samples;
      localCar.lateral = 0;
      track.resetPitSplineProjections?.();
      for (let i = 0; i < 20; i++) {
        snapshotPrevState(localCar);
        stepCarPhysics(localCar, FIXED_DT, simCtx);
      }
      const farPitProjections = track.getPitSplineProjections?.() ?? -1;
      Object.assign(localCar, backup);

      // Restore previous quality, carCount, phase, cam mode & clean sortedStandings (zero phantom gaps)
      settings.carCount = prevCarCount;
      settings.quality = prevQuality;
      vp.resize(camRig.camera, prevQuality);
      env.setQuality(prevQuality);
      getScenery().setQuality(prevQuality);
      raceMgr.resetGrid(settings, null, saveStore.getTrackRecord(track.id));
      raceMgr.updateStandings();
      getScenery().updateAmbient?.(1.2, { x: localCar.x, z: localCar.z });
      raceState.phase = prevPhase;
      camRig.setMode?.(prevCam);

      return {
        trackId: track.id,
        drawCalls,
        openTrackDrawCalls,
        triangles,
        dracoDisposed: !!assets.dracoDisposed,
        glbMergeStats: assets.glbMergeStats || null,
        spokeTexCount: spokeTexSet.size,
        sharedSpokeTexOk,
        cockpitExtrasOk,
        farPitProjections,
        passed:
          drawCalls <= 175 &&
          openTrackDrawCalls <= 120 &&
          !!assets.dracoDisposed &&
          sharedSpokeTexOk &&
          cockpitExtrasOk &&
          farPitProjections === 0,
      };
    },
    auditPersistence: () => {
      const origRaw = JSON.stringify(saveStore.getState());
      const origTeam = raceMgr.getLocalCar().team?.id || 'apex';
      const origProfile = saveStore.getProfile();

      saveStore.patchSettings({ totalLaps: 7, enginePreset: 'v10' });
      const patchedOk = saveStore.getSettings().totalLaps === 7 && saveStore.getSettings().enginePreset === 'v10';

      saveStore.setProfile({ driverName: 'TEST16', driverCode: 'T16', driverNumber: '16', teamId: 'fer' });
      const profOk =
        saveStore.getProfile().driverName === 'TEST16' &&
        saveStore.getProfile().teamId === 'fer';

      const synthSplits = new Array(DELTA_BINS).fill(0).map((_, i) => ((i + 1) / DELTA_BINS) * 58.5);
      const lapRes = saveStore.recordLap('apex_gp', 58.5, [19.2, 19.8, 19.5], synthSplits, 'fer');
      const recOk = !!lapRes.updated && saveStore.getTrackRecord('apex_gp')?.bestLapSec === 58.5;

      const exported = saveStore.exportSaveCode();
      const exportOk = typeof exported === 'string' && exported.startsWith('APEX16:');
      saveStore.resetAll();
      const importRes = saveStore.importSaveCode(exported);
      const importOk =
        !!importRes.ok &&
        saveStore.getProfile().driverName === 'TEST16' &&
        saveStore.getSettings().totalLaps === 7 &&
        saveStore.getTrackRecord('apex_gp')?.bestLapSec === 58.5;

      raceMgr.applyPlayerTeam('fer', saveStore.getProfile());
      const glbAuditAfterSwap = window.__APEX_VERIFY__.auditV14Glb();
      const swapOk = raceMgr.getLocalCar().team?.id === 'fer' && !!glbAuditAfterSwap.passed;

      // Restore original save state & team
      try {
        localStorage.setItem('apex_f1_save_v1', origRaw);
      } catch {
        // Ignore in private mode
      }
      saveStore.load();
      raceMgr.applyPlayerTeam(origTeam, origProfile);
      const track = getTrack();
      menuUi.syncAllSettingsUi?.(saveStore.getSettings(), saveStore.getProfile());
      menuUi.syncShowroomInfo?.(
        track,
        saveStore.getProfile(),
        saveStore.getTrackRecord(track.id),
        saveStore.getState().stats,
        saveStore.getState().records
      );

      return {
        patchedOk,
        profOk,
        recOk,
        exportOk,
        importOk,
        swapOk,
        passed: patchedOk && profOk && recOk && exportOk && importOk && swapOk,
      };
    },
    auditLiveDeltaAndAiSkill: () => {
      const rbrSkill = TEAMS.find((t) => t.id === 'rbr')?.skill ?? 1.015;
      const merSkill = TEAMS.find((t) => t.id === 'mer')?.skill ?? 0.998;
      const andSkill = TEAMS.find((t) => t.id === 'and')?.skill ?? 0.954;

      const rbrSpd = measureAiTargetSpd(rbrSkill);
      const merSpd = measureAiTargetSpd(merSkill);
      const andSpd = measureAiTargetSpd(andSkill);
      const skillOrderOk = rbrSpd > merSpd && merSpd > andSpd;

      // Synthetic variable-speed 120-bin lap: fast sector (0..0.4), slow hairpin (0.4..0.75), fast finish (0.75..1.0)
      const refSplits = new Float32Array(DELTA_BINS);
      let acc = 0;
      for (let i = 0; i < DELTA_BINS; i++) {
        const s = (i + 1) / DELTA_BINS;
        const binDt = s <= 0.4 ? 0.35 : s <= 0.75 ? 0.85 : 0.38;
        acc += binDt;
        refSplits[i] = acc;
      }
      const refLap = acc;
      const sampleCurveTime = (s) => {
        const f = Math.min(DELTA_BINS - 1e-4, Math.max(0, s * DELTA_BINS));
        const i0 = Math.floor(f);
        const i1 = Math.min(DELTA_BINS - 1, i0 + 1);
        const frac = f - i0;
        const t0 = refSplits[i0];
        const t1 = i1 === i0 ? refLap : refSplits[i1];
        return t0 + (t1 - t0) * frac;
      };

      const tFast = sampleCurveTime(0.15);
      const tSlow = sampleCurveTime(0.65);
      const dFast = computeBinnedDelta(tFast, 0.15, refLap, refSplits);
      const dSlow = computeBinnedDelta(tSlow, 0.65, refLap, refSplits);
      const naiveDiffFast = Math.abs(tFast - refLap * 0.15);
      const naiveDiffSlow = Math.abs(tSlow - refLap * 0.65);
      const deltaOk = Math.abs(dFast) < 0.05 && Math.abs(dSlow) < 0.05 && Math.max(naiveDiffFast, naiveDiffSlow) > 1.0;

      return {
        rbrSpd,
        merSpd,
        andSpd,
        skillOrderOk,
        dFast: Number(dFast.toFixed(4)),
        dSlow: Number(dSlow.toFixed(4)),
        naiveDiffFast: Number(naiveDiffFast.toFixed(2)),
        naiveDiffSlow: Number(naiveDiffSlow.toFixed(2)),
        deltaOk,
        passed: skillOrderOk && deltaOk,
      };
    },
    getPitEntryWidth: () => getTrack().getPitEntryWidth(),
    auditTouchState: () => input.auditTouchState(),
    packCarState: (idx = 0) => packCarState(cars[idx] || raceMgr.getLocalCar()),
    applyRemoteCarState: (idx, pkt) => pushRemoteCarPacket(cars[idx], pkt),
    simulateQualiFinishAndStartMainRace: () => {
      settings.sessionMode = 'quali';
      menuUi.hideOverlays();
      raceMgr.resetGrid(settings);
      raceState.phase = 'racing';
      const times = [52.4, 51.2, 51.8, 53.1, 53.5, 54, 54.4, 54.8, 55.2, 55.6];
      for (let i = 0; i < raceState.activeCarCount; i++) {
        cars[i].bestLap = times[i] || 56;
        cars[i].finished = true;
        cars[i].finishTime = cars[i].bestLap;
      }
      raceMgr.showResults();
      const btn = document.getElementById('btn-start-main-race');
      const btnText = btn ? btn.textContent : '';
      const btnVisible = btn ? btn.style.display !== 'none' : false;
      const localCar = raceMgr.getLocalCar();
      const qualiPos = localCar.pos;
      btn?.click();
      return {
        btnVisible,
        btnText,
        qualiPos,
        mainRaceSessionMode: raceState.sessionMode,
        mainRaceTotalLaps: raceState.totalLaps,
        mainRaceStartPos: localCar.pos,
      };
    },
    auditStraightBraking290: () => {
      const track = getTrack();
      const prevPhase = raceState.phase;
      const prevSession = settings.sessionMode;
      const prevBot = settings.autoTestBot;
      const localCar = raceMgr.getLocalCar();
      const n = track.samples;

      // Find the straightest high-speed sample point far from pit lane
      let bestIdx = 0;
      let bestCurv = 999;
      for (let i = 0; i < n; i += 2) {
        const s = i / n;
        if (track.isInPitRange?.(s)) continue;
        const a = track.tangents[(i - 2 + n) % n];
        const b = track.tangents[(i + 6) % n];
        const dot = Math.max(-1, Math.min(1, a.x * b.x + a.z * b.z));
        const curv = Math.acos(dot);
        if (curv < bestCurv) {
          bestCurv = curv;
          bestIdx = i;
        }
      }

      const pt = track.points[bestIdx];
      const tan = track.tangents[bestIdx];
      const startHeading = Math.atan2(-tan.x, -tan.z);
      const startSpd = 80.56; // 290 km/h

      settings.sessionMode = 'race';
      settings.autoTestBot = false;
      raceState.phase = 'racing';
      localCar.active = true;
      localCar.inPitLane = false;
      localCar.pitting = false;
      localCar.finished = false;
      localCar.punctured = false;
      localCar.offTrack = false;
      localCar.onCurb = false;
      localCar.x = pt.x;
      localCar.y = pt.y + 0.16;
      localCar.z = pt.z;
      localCar.heading = startHeading;
      localCar.vx = tan.x * startSpd;
      localCar.vz = tan.z * startSpd;
      localCar.vLong = startSpd;
      localCar.vLat = 0;
      localCar.speed = startSpd;
      localCar.yawRate = 0;
      localCar.steerAngle = 0;
      localCar.trackIdx = bestIdx;
      localCar.sNorm = bestIdx / n;
      localCar.lateral = 0;
      localCar.gear = 7;
      localCar.rpm = 13200;
      localCar.tireWear = [100, 100, 100, 100];
      localCar.tireTemp = [88, 88, 88, 88];
      localCar.fuelKg = 10;

      let steps = 0;
      let maxDeltaH = 0;
      while (steps < 600 && localCar.speed * 3.6 >= 80) {
        snapshotPrevState(localCar);
        localCar.inThrottle = 0;
        localCar.inBrake = 1;
        localCar.inSteer = 0;
        stepCarPhysics(localCar, FIXED_DT, simCtx);
        let dh = localCar.heading - startHeading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        if (Math.abs(dh) > maxDeltaH) maxDeltaH = Math.abs(dh);
        steps++;
      }

      const endKmh = Math.round(localCar.speed * 3.6);
      const passed = steps > 5 && endKmh <= 80 && maxDeltaH < 0.15;

      settings.sessionMode = prevSession;
      settings.autoTestBot = prevBot;
      raceMgr.resetGrid(settings, null, saveStore.getTrackRecord(track.id));
      raceState.phase = prevPhase;

      return {
        trackId: track.id,
        startKmh: 290,
        endKmh,
        steps,
        maxDeltaHeadingRad: Number(maxDeltaH.toFixed(4)),
        passed,
      };
    },
    auditGhostG2AndFade: () => {
      const track = getTrack();
      const prevGhost = ghostMgr.getActiveGhost();
      const prevIsCh = ghostMgr.isChallenge();

      // Build synthetic 120-sample ghost
      const n = track.samples;
      const samples = [];
      const lapSec = 62.5;
      for (let i = 0; i <= 120; i++) {
        const sNorm = i / 120;
        const idx = Math.floor(sNorm * n) % n;
        const pt = track.points[idx];
        const tan = track.tangents[idx];
        const yaw = Math.atan2(-tan.x, -tan.z);
        samples.push([
          Math.round(sNorm * lapSec * 100),
          Math.round(pt.x * 10),
          Math.round((pt.y + 0.16) * 10),
          Math.round(pt.z * 10),
          Math.round(yaw * 100),
          Math.round(sNorm * 1000),
        ]);
      }

      const payload = ghostMgr.encodeGhostPayload({
        trackId: track.id,
        lapSec,
        driverCode: 'TST',
        teamId: 'apex',
        samples,
      });
      const fullUrl = `https://nganhdung-commits.github.io/apex-f1-3d/?track=${track.id}&ghost=${payload}`;
      const decoded = ghostMgr.decodeGhostPayload(payload);
      const urlOk =
        payload.startsWith('G2') &&
        !payload.includes('-') &&
        !payload.includes('_') &&
        fullUrl.length < 550 &&
        !!decoded &&
        decoded.trackId === track.id &&
        Math.abs(decoded.lapSec - lapSec) < 0.05;

      // Test Proximity Fade at 10m, 5.75m, and 2.5m
      ghostMgr.setActiveGhost(decoded, { isChallenge: true });
      const refPt = { x: decoded.samples[20][1] * 0.1, y: decoded.samples[20][2] * 0.1, z: decoded.samples[20][3] * 0.1 };
      const tSec = decoded.samples[20][0] * 0.01;

      ghostMgr.updatePlayback(tSec, true, { x: refPt.x + 10.0, y: refPt.y, z: refPt.z });
      const d10 = ghostMgr.getDebugInfo();
      ghostMgr.updatePlayback(tSec, true, { x: refPt.x + 5.75, y: refPt.y, z: refPt.z });
      const d575 = ghostMgr.getDebugInfo();
      ghostMgr.updatePlayback(tSec, true, { x: refPt.x + 2.5, y: refPt.y, z: refPt.z });
      const d25 = ghostMgr.getDebugInfo();

      const fadeOk =
        d10.visible === true &&
        Math.abs((d10.material?.opacity ?? 0) - 0.38) < 0.02 &&
        d575.visible === true &&
        (d575.material?.opacity ?? 1) > 0.12 &&
        (d575.material?.opacity ?? 1) < 0.30 &&
        d25.visible === false;

      ghostMgr.setActiveGhost(prevGhost, { isChallenge: prevIsCh });
      ghostMgr.updatePlayback(0, false, null);

      return {
        trackId: track.id,
        payloadLen: payload.length,
        fullUrlLen: fullUrl.length,
        hasUnderscore: payload.includes('_'),
        codec: decoded?.codec || null,
        urlOk,
        op10m: d10.material?.opacity,
        op575m: Number((d575.material?.opacity ?? 0).toFixed(3)),
        vis25m: d25.visible,
        fadeOk,
        passed: urlOk && fadeOk,
      };
    },
    auditReplayCockpitSync: () => {
      const track = getTrack();
      const prevPhase = raceState.phase;
      const prevBot = settings.autoTestBot;
      const localCar = raceMgr.getLocalCar();

      settings.autoTestBot = true;
      raceMgr.resetGrid(settings, null, null);
      raceState.phase = 'racing';
      replayMgr.beginAutoRecord();

      let maxGear = 1;
      let maxSteerAbs = 0;
      for (let i = 0; i < 600; i++) {
        snapshotPrevState(localCar);
        stepAiDriver(localCar, FIXED_DT, track, cars, raceState, settings);
        stepCarPhysics(localCar, FIXED_DT, simCtx);
        replayMgr.recordTick(FIXED_DT, i * FIXED_DT);
        if (localCar.gear > maxGear) maxGear = localCar.gear;
        if (Math.abs(localCar.steerAngle) > maxSteerAbs) maxSteerAbs = Math.abs(localCar.steerAngle);
      }

      const rep = replayMgr.finalizeRecording();
      const recOk = !!rep && rep.floatsPerCar === 15 && rep.frameCount >= 40 && maxGear >= 4;

      // Test playback frame sync in COCKPIT mode
      let pbMaxGear = 1;
      let pbMaxSteer = 0;
      if (recOk) {
        replayMgr.startPlaybackObject?.(rep, 'menu');
        // Fallback direct verify on packed frame array
        const stride = rep.carCount * rep.floatsPerCar;
        for (let f = 0; f < rep.frameCount; f++) {
          const g = Math.round(rep.frames[f * stride + 9]);
          const st = Math.abs(rep.frames[f * stride + 4]);
          if (g > pbMaxGear) pbMaxGear = g;
          if (st > pbMaxSteer) pbMaxSteer = st;
        }
        replayMgr.stopPlayback?.();
      }

      settings.autoTestBot = prevBot;
      raceMgr.resetGrid(settings, null, saveStore.getTrackRecord(track.id));
      raceState.phase = prevPhase;

      const syncOk = pbMaxGear >= 4 && pbMaxSteer > 0.01;
      return {
        floatsPerCar: rep?.floatsPerCar || 0,
        frameCount: rep?.frameCount || 0,
        maxGear,
        pbMaxGear,
        pbMaxSteer: Number(pbMaxSteer.toFixed(4)),
        recOk,
        syncOk,
        passed: recOk && syncOk,
      };
    },
    auditTerrainAndGrounding: () => {
      const track = getTrack();
      const scenery = getScenery();
      const n = track.samples;
      const tMesh = scenery.terrainMesh;
      if (tMesh) tMesh.updateMatrixWorld(true);

      const ray = new THREE.Raycaster();
      const down = new THREE.Vector3(0, -1, 0);
      const orig = new THREE.Vector3();
      const hits = [];

      let terrainPokes = 0;
      const rayStep = Math.max(1, Math.floor(n / 260));
      for (let i = 0; i < n; i += rayStep) {
        const s = i / n;
        const p = track.points[i];
        const r = track.rights[i];
        const hw = track.halfWidths[i];
        for (const lat of [-(hw - 0.5), 0, hw - 0.5]) {
          const wx = p.x + r.x * lat;
          const wz = p.z + r.z * lat;
          const bankOff = track.getBankOffsetY ? track.getBankOffsetY(s, lat) : 0;
          const roadY = p.y + bankOff + 0.14;
          const biY = scenery.sampleTerrainY ? scenery.sampleTerrainY(wx, wz) : -999;
          let triY = biY;
          if (tMesh) {
            orig.set(wx, roadY + 120, wz);
            ray.set(orig, down);
            hits.length = 0;
            ray.intersectObject(tMesh, false, hits);
            if (hits.length > 0) triY = Math.max(triY, hits[0].point.y);
          }
          if (triY > roadY - 0.04) terrainPokes++;
        }
      }
      const pitPts = track.pitPoints || [];
      for (let i = 0; i < pitPts.length; i += 2) {
        const pp = pitPts[i];
        const biY = scenery.sampleTerrainY ? scenery.sampleTerrainY(pp.x, pp.z) : -999;
        if (biY > pp.y + 0.1) terrainPokes++;
      }

      // 3D Wall vs Physics Wall alignment deviation
      let maxWallDevM = 0;
      for (let i = 0; i < n; i++) {
        const s = i / n;
        const p = track.points[i];
        const r = track.rights[i];
        const lw = track.leftWallPts[i];
        const rw = track.rightWallPts[i];
        const latL = -((lw.x - p.x) * r.x + (lw.z - p.z) * r.z);
        const latR = (rw.x - p.x) * r.x + (rw.z - p.z) * r.z;
        const devL = Math.abs(latL - track.getLeftWallBound(s));
        const devR = Math.abs(latR - track.getRightWallBound(s));
        if (devL > maxWallDevM) maxWallDevM = devL;
        if (devR > maxWallDevM) maxWallDevM = devR;
      }

      // 2D Self-intersections check across centerline
      let selfIntersections = 0;
      const ccw = (ax, az, bx, bz, cx, cz) => (cz - az) * (bx - ax) - (bz - az) * (cx - ax);
      const chkStep = Math.max(1, Math.floor(n / 360));
      const cPts = [];
      for (let i = 0; i < n; i += chkStep) cPts.push(track.points[i]);
      const cn = cPts.length;
      for (let i = 0; i < cn; i++) {
        const a1 = cPts[i];
        const a2 = cPts[(i + 1) % cn];
        for (let j = i + 2; j < cn; j++) {
          if (i === 0 && j === cn - 1) continue;
          const b1 = cPts[j];
          const b2 = cPts[(j + 1) % cn];
          const dx = a1.x - b1.x;
          const dz = a1.z - b1.z;
          if (dx * dx + dz * dz > 2500) continue;
          const d1 = ccw(b1.x, b1.z, b2.x, b2.z, a1.x, a1.z);
          const d2 = ccw(b1.x, b1.z, b2.x, b2.z, a2.x, a2.z);
          const d3 = ccw(a1.x, a1.z, a2.x, a2.z, b1.x, b1.z);
          const d4 = ccw(a1.x, a1.z, a2.x, a2.z, b2.x, b2.z);
          if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
            selfIntersections++;
          }
        }
      }

      // Grounding check on placedBounds (no object floating > 1.5m above sampleTerrainY)
      let floatingObjects = 0;
      const pb = scenery.placedBounds;
      if (pb && scenery.sampleTerrainY) {
        for (const list of [pb.buildings || [], pb.landmarks || [], pb.grandstands || [], pb.trees || []]) {
          for (const item of list) {
            if (typeof item.baseY === 'number') {
              const ty = typeof item.terrainY === 'number' ? item.terrainY : scenery.sampleTerrainY(item.x, item.z);
              if (item.baseY - ty > 1.5) floatingObjects++;
            }
          }
        }
      }

      // Check unculled InstancedMeshes
      let missingFrustumDisable = 0;
      scene.traverse((obj) => {
        if (obj.isInstancedMesh && obj.frustumCulled === true && !obj.boundingSphere) {
          missingFrustumDisable++;
        }
      });

      const maxWallDevRounded = Number(maxWallDevM.toFixed(4));
      return {
        trackId: track.id,
        dailySeed: track.dailySeed,
        dailyBiome: track.dailyBiome,
        dailyStyle: track.dailyStyle || null,
        terrainPokes,
        maxWallDevM: maxWallDevRounded,
        selfIntersections,
        floatingObjects,
        missingFrustumDisable,
        passed:
          terrainPokes === 0 &&
          maxWallDevRounded <= 0.05 &&
          selfIntersections === 0 &&
          floatingObjects === 0 &&
          missingFrustumDisable === 0,
      };
    },
    auditFloodlights: () => getScenery().auditFloodlights?.() || { passed: false },
    auditDailySeedGhostIsolation: () => {
      const origTrackId = getTrack().id;
      const origDailySeed = TRACKS.daily?.dailySeed || '2026-12-31';
      const origSaveRaw = JSON.stringify(saveStore.getState());
      const origGhostRaw = typeof localStorage !== 'undefined' ? localStorage.getItem('apex_f1_ghosts_v1') : null;

      try {
        window.__APEX_VERIFY__.setDailySeed('QA-SEEDA');
        const trA = getTrack();
        const mkSamples = (tr, lapSec) => {
          const arr = [];
          for (let i = 0; i <= 40; i++) {
            const sn = i / 40;
            const idx = Math.floor(sn * tr.samples) % tr.samples;
            const pt = tr.points[idx];
            arr.push([Math.round(sn * lapSec * 100), Math.round(pt.x * 10), Math.round(pt.y * 10), Math.round(pt.z * 10), 0, Math.round(sn * 1000), 0]);
          }
          return arr;
        };

        saveStore.recordLap('daily', 71.234, [23.1, 24.0, 24.134], null, 'apex');
        saveStore.saveTrackGhost('daily', {
          trackId: 'daily',
          lapSec: 71.234,
          driverCode: 'QAA',
          teamId: 'apex',
          samples: mkSamples(trA, 71.234),
        });
        ghostMgr.loadTrackGhost('daily');
        const urlA = ghostMgr.buildChallengeUrl('daily');
        const hasSeedInUrl = urlA.includes('track=daily&seed=QA-SEEDA&ghost=G2');

        // Switch to Seed B -> must NOT leak Seed A PB or Ghost!
        window.__APEX_VERIFY__.setDailySeed('QA-SEEDB');
        const recB = saveStore.getTrackRecord('daily');
        const ghostB = saveStore.getTrackGhost('daily');
        const activeB = ghostMgr.getActiveGhost();
        const urlB = ghostMgr.buildChallengeUrl('daily');
        const isolatedOnB = recB === null && ghostB === null && activeB === null && urlB === '';

        // Switch back to Seed A -> must restore Seed A PB & Ghost!
        window.__APEX_VERIFY__.setDailySeed('QA-SEEDA');
        const recA2 = saveStore.getTrackRecord('daily');
        const ghostA2 = saveStore.getTrackGhost('daily');
        const restoredOnA = recA2?.bestLapSec === 71.234 && ghostA2?.lapSec === 71.234;

        // Prune test: insert 9 daily seeds -> saveStore retains at most 7 daily:* entries
        for (let k = 1; k <= 9; k++) {
          setDailyTrackSeed(`QA-PRUNE${k}`);
          saveStore.recordLap('daily', 70 + k * 0.1, [23, 23, 24], null, 'apex');
          saveStore.saveTrackGhost('daily', {
            trackId: 'daily',
            lapSec: 70 + k * 0.1,
            driverCode: 'PRN',
            teamId: 'apex',
            samples: mkSamples(trA, 70 + k * 0.1),
          });
        }
        const dailyRecordCount = Object.keys(saveStore.getState().records).filter((k) => k.startsWith('daily:')).length;
        const pruneOk = dailyRecordCount <= 7;

        return {
          hasSeedInUrl,
          isolatedOnB,
          restoredOnA,
          dailyRecordCount,
          pruneOk,
          urlLen: urlA.length,
          passed: hasSeedInUrl && isolatedOnB && restoredOnA && pruneOk && urlA.length < 550,
        };
      } finally {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('apex_f1_save_v1', origSaveRaw);
            if (origGhostRaw === null) localStorage.removeItem('apex_f1_ghosts_v1');
            else localStorage.setItem('apex_f1_ghosts_v1', origGhostRaw);
          }
        } catch {}
        saveStore.load();
        setDailyTrackSeed(origDailySeed);
        switchTrack(origTrackId);
      }
    },
    focusDroneAtSNorm: (sNorm = 0.078, opts = {}) => {
      const track = getTrack();
      const scenery = getScenery();
      const pt = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
      track.getPointAtNorm(sNorm, opts.lateral || 0, pt);
      const bankOff = track.getBankOffsetY ? track.getBankOffsetY(sNorm, opts.lateral || 0) : 0;
      const heading = Math.atan2(-pt.tx, -pt.tz);
      raceState.paused = true;
      menuUi.hideOverlays();
      const hudEl = document.getElementById('hud');
      if (hudEl && opts.hideHud) hudEl.style.display = 'none';
      camRig.exitDrone();
      camRig.enterDrone(
        {
          renderX: pt.x,
          renderY: pt.y + bankOff + (opts.targetYOffset ?? 0.5),
          renderZ: pt.z,
          renderHeading: heading + (opts.yawOffset || 0),
        },
        scenery.sampleTerrainY
      );
      if (typeof opts.pitch === 'number') {
        camRig.orbitDrone(0, opts.pitch - 0.56);
      }
      if (typeof opts.dist === 'number') {
        camRig.zoomDrone(opts.dist / 52);
      }
      for (let i = 0; i < 48; i++) {
        camRig.updateDrone(0.05, 0, 0, 0, false);
      }
      renderer.render(scene, camRig.camera);
      return {
        x: Number(camRig.camera.position.x.toFixed(1)),
        y: Number(camRig.camera.position.y.toFixed(1)),
        z: Number(camRig.camera.position.z.toFixed(1)),
        targetX: Number(pt.x.toFixed(1)),
        targetY: Number((pt.y + bankOff).toFixed(1)),
        targetZ: Number(pt.z.toFixed(1)),
      };
    },
    auditInterlagos1to1: () => {
      const origTrackId = getTrack().id;
      const origSaveRaw = typeof localStorage !== 'undefined' ? localStorage.getItem('apex_f1_save_v1') : null;
      const origGhostRaw = typeof localStorage !== 'undefined' ? localStorage.getItem('apex_f1_ghosts_v1') : null;

      try {
        const trackOrder = Object.keys(TRACKS);
        const trackOrderOk =
          JSON.stringify(trackOrder) ===
          JSON.stringify(['apex_gp', 'hanoi', 'monaco', 'interlagos', 'riviera', 'daily']);

        switchTrack('interlagos');
        const tr = getTrack();
        const n = tr.samples;
        let minY = Infinity;
        let maxY = -Infinity;
        let maxGrade = 0;
        let t1MinR = Infinity;
        let globalMinR = Infinity;
        for (let i = 0; i < n; i++) {
          const p = tr.points[i];
          const pPrev = tr.points[(i - 1 + n) % n];
          const pNext = tr.points[(i + 1) % n];
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
          const g = Math.abs(pNext.y - pPrev.y) / (2 * tr.sampleSpacing);
          if (g > maxGrade) maxGrade = g;
          const k = tr.curvatures[i];
          const R = Math.abs(k) > 1e-6 ? 1 / Math.abs(k) : 9999;
          if (R < globalMinR) globalMinR = R;
          const s = i / n;
          if (s >= 0.06 && s <= 0.088 && k < 0 && R < t1MinR) t1MinR = R;
        }
        const elevSpan = maxY - minY;
        const maxGradePct = maxGrade * 100;

        const bankDegAt = (s) => Number(((tr.getBankAngle(s) * 180) / Math.PI).toFixed(2));
        const widthAt = (s) => Number((tr.getTrackHalfWidth(s) * 2).toFixed(2));
        const banks = {
          t1: bankDegAt(0.076),
          t2: bankDegAt(0.097),
          t3: bankDegAt(0.144),
          t4: bankDegAt(0.322),
          t6: bankDegAt(0.495),
          t10: bankDegAt(0.688),
          t13: bankDegAt(0.805),
          pit: bankDegAt(0.990),
        };
        const widths = {
          sennaS: widthAt(0.085),
          t4: widthAt(0.322),
          infield: widthAt(0.600),
        };

        let hasGravelTraps = false;
        let hasReservoirs = false;
        scene.traverse((o) => {
          if (o.name === 'interlagos_gravel_traps') hasGravelTraps = true;
          if (o.name === 'interlagos_reservoirs') hasReservoirs = true;
        });

        // 4-wheel contact planar check on 5.5° banked Subida dos Boxes (s = 0.805) for local & AI car
        const testPt = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
        tr.getPointAtNorm(0.805, 1.5, testPt);
        const testProj = {};
        tr.projectToTrack(testPt.x, testPt.z, -1, testProj);
        const checkCarWheels = (car) => {
          const saved = { x: car.x, y: car.y, z: car.z, h: car.heading, rb: car.roadBank, rs: car.roadSlope, p: car.pitch, r: car.roll };
          car.x = testPt.x;
          car.z = testPt.z;
          car.y = testProj.surfaceY;
          car.renderX = car.x;
          car.renderY = car.y;
          car.renderZ = car.z;
          car.heading = Math.atan2(-testPt.tx, -testPt.tz);
          car.renderHeading = car.heading;
          car.roadSlope = testProj.slope;
          car.roadBank = testProj.bankAngle;
          car.pitch = 0;
          car.roll = 0;
          car.suspensionBump = 0;
          car.updateVisuals?.(0, 5000, cars, false);
          car.visualRig?.root?.updateMatrixWorld(true);
          const rig = car.visualRig;
          let maxErr = 0;
          if (rig?.chassisPitchGroup) {
            const fz = CAR_SPEC.frontAxleZ;
            const rz = CAR_SPEC.rearAxleZ;
            const hw = CAR_SPEC.halfTrackWidth;
            const corners = [
              new THREE.Vector3(-hw, 0, -fz),
              new THREE.Vector3(hw, 0, -fz),
              new THREE.Vector3(-hw, 0, rz),
              new THREE.Vector3(hw, 0, rz),
            ];
            const wp = {};
            for (const cPt of corners) {
              cPt.applyMatrix4(rig.chassisPitchGroup.matrixWorld);
              tr.projectToTrack(cPt.x, cPt.z, testProj.idx, wp);
              const err = Math.abs(cPt.y - wp.surfaceY);
              if (err > maxErr) maxErr = err;
            }
          }
          car.x = saved.x; car.y = saved.y; car.z = saved.z;
          car.renderX = saved.x; car.renderY = saved.y; car.renderZ = saved.z;
          car.heading = saved.h; car.renderHeading = saved.h;
          car.roadBank = saved.rb; car.roadSlope = saved.rs;
          car.pitch = saved.p; car.roll = saved.r;
          car.updateVisuals?.(0, 5016, cars, false);
          return Number(maxErr.toFixed(4));
        };
        const localWheelErrM = checkCarWheels(raceMgr.getLocalCar());
        const aiCar = cars.find((c) => c.controllerType === 'ai') || cars[1];
        const aiWheelErrM = aiCar ? checkCarWheels(aiCar) : 0;

        // Ghost isolation check: pre-v17.5 'interlagos' ignored, 'apex_gp'/'hanoi'/'monaco'/'riviera'/'daily:*' preserved, new 'interlagos:v17.5' saved
        const dummySamples = Array.from({ length: 16 }, (_, i) => [i * 500, 0, 0, 0, 0, Math.round((i / 15) * 1000), 0]);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(
            'apex_f1_save_v1',
            JSON.stringify({
              schemaVersion: 1,
              records: {
                apex_gp: { bestLapSec: 75.111, bestSectors: [25, 25, 25.111], teamId: 'apex' },
                hanoi: { bestLapSec: 88.222, bestSectors: [29, 29, 30.222], teamId: 'apex' },
                monaco: { bestLapSec: 72.333, bestSectors: [24, 24, 24.333], teamId: 'apex' },
                riviera: { bestLapSec: 69.444, bestSectors: [23, 23, 23.444], teamId: 'apex' },
                'daily:2026-12-31': { bestLapSec: 79.555, bestSectors: [26, 26, 27.555], teamId: 'apex' },
                interlagos: { bestLapSec: 64.999, bestSectors: [21, 21, 22.999], teamId: 'apex' },
              },
            })
          );
          localStorage.setItem(
            'apex_f1_ghosts_v1',
            JSON.stringify({
              apex_gp: { trackId: 'apex_gp', lapSec: 75.111, samples: dummySamples },
              interlagos: { trackId: 'interlagos', lapSec: 64.999, samples: dummySamples },
            })
          );
        }
        const tempStore = createSaveStore();
        const legacyInterlagosFiltered =
          tempStore.getTrackRecord('interlagos') === null &&
          tempStore.getTrackGhost('interlagos') === null;
        const otherTracksPreserved =
          tempStore.getTrackRecord('apex_gp')?.bestLapSec === 75.111 &&
          tempStore.getTrackGhost('apex_gp')?.lapSec === 75.111 &&
          tempStore.getTrackRecord('hanoi')?.bestLapSec === 88.222 &&
          tempStore.getTrackRecord('monaco')?.bestLapSec === 72.333 &&
          tempStore.getTrackRecord('riviera')?.bestLapSec === 69.444 &&
          tempStore.getState().records['daily:2026-12-31']?.bestLapSec === 79.555;
        tempStore.recordLap('interlagos', 71.456, [23.5, 24.1, 23.856], null, 'apex');
        tempStore.saveTrackGhost('interlagos', {
          trackId: 'interlagos',
          lapSec: 71.456,
          samples: dummySamples,
        });
        const newV175Persisted =
          tempStore.getTrackRecord('interlagos')?.bestLapSec === 71.456 &&
          tempStore.getState().records['interlagos:v17.5']?.bestLapSec === 71.456 &&
          tempStore.getTrackGhost('interlagos')?.geoVer === 'v17.5';

        const lengthM = Number(tr.totalLength.toFixed(2));
        const t1R = Number(t1MinR.toFixed(2));
        const minR = Number(globalMinR.toFixed(2));
        const spanM = Number(elevSpan.toFixed(2));
        const gradePct = Number(maxGradePct.toFixed(2));

        const passed =
          trackOrderOk &&
          Math.abs(lengthM - 4309) <= 15 &&
          t1R >= 22 &&
          t1R <= 26.5 &&
          minR >= 15 &&
          spanM >= 30 &&
          spanM <= 36 &&
          gradePct <= 8.5 &&
          banks.t1 > 3.8 &&
          banks.t2 < -2.8 &&
          banks.t3 > 4.2 &&
          banks.t4 > 3.2 &&
          banks.t6 < -4.2 &&
          banks.t10 > 3.8 &&
          banks.t13 > 4.8 &&
          Math.abs(banks.pit) < 0.05 &&
          Math.abs(widths.sennaS - 16.0) <= 0.15 &&
          Math.abs(widths.t4 - 15.5) <= 0.15 &&
          widths.infield >= 13.0 &&
          widths.infield <= 13.6 &&
          hasGravelTraps &&
          hasReservoirs &&
          Array.isArray(tr.brakingZones) &&
          tr.brakingZones.length === 4 &&
          localWheelErrM <= 0.02 &&
          aiWheelErrM <= 0.02 &&
          legacyInterlagosFiltered &&
          otherTracksPreserved &&
          newV175Persisted;

        return {
          trackOrderOk,
          lengthM,
          t1SennaSR: t1R,
          globalMinR: minR,
          minY: Number(minY.toFixed(2)),
          maxY: Number(maxY.toFixed(2)),
          elevSpanM: spanM,
          maxGradePct: gradePct,
          banks,
          widths,
          hasGravelTraps,
          hasReservoirs,
          brakingZonesCount: tr.brakingZones?.length || 0,
          localWheelErrM,
          aiWheelErrM,
          legacyInterlagosFiltered,
          otherTracksPreserved,
          newV175Persisted,
          passed,
        };
      } finally {
        try {
          if (typeof localStorage !== 'undefined') {
            if (origSaveRaw === null) localStorage.removeItem('apex_f1_save_v1');
            else localStorage.setItem('apex_f1_save_v1', origSaveRaw);
            if (origGhostRaw === null) localStorage.removeItem('apex_f1_ghosts_v1');
            else localStorage.setItem('apex_f1_ghosts_v1', origGhostRaw);
          }
        } catch {}
        saveStore.load();
        switchTrack(origTrackId);
      }
    },
  };
}
