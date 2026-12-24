import * as THREE from 'three';
import { FIXED_DT, MAX_FRAME_DT, getTrackConfig } from './config/constants.js';
import { loadGameAssets } from './assets/assetLoader.js';
import { createRendererAndViewport } from './render/rendererSetup.js';
import { createEnvironment } from './render/environment.js';
import { createCameraRig } from './render/cameraRig.js';
import { buildTrack } from './tracks/trackBuilder.js';
import { buildScenery } from './tracks/sceneryBuilder.js';
import { attachCarVisuals } from './cars/carModel.js';
import { stepCarPhysics, snapshotPrevState, interpolateRenderState } from './physics/carPhysics.js';
import { stepAiDriver } from './ai/aiController.js';
import * as raceRules from './race/raceRules.js';
import { createPitStopSystem } from './race/pitStop.js';
import { createRaceManager } from './race/raceManager.js';
import { createAudioEngine } from './audio/audioEngine.js';
import { createInputManager } from './input/inputManager.js';
import { createHudUi, createMfdUi } from './ui/hudUi.js';
import { createMinimap } from './ui/minimap.js';
import { createMenuUi } from './ui/menuUi.js';
import { createDiagPanel } from './ui/diagPanel.js';
import { createHudLayoutEditor } from './ui/hudLayoutEditor.js';
import { packCarState, pushRemoteCarPacket, stepRemoteInterpolation } from './net/netSync.js';
import { createOnlineLobby } from './net/onlineLobby.js';
import { createReplayManager, listSavedReplays, deleteReplayById } from './replay/replayManager.js';

async function bootstrap() {
  const stageEl = document.getElementById('stage');
  const canvasEl = document.getElementById('gl-canvas');

  const settings = {
    trackId: 'apex_gp',
    totalLaps: 5,
    compound: 'soft',
    sessionMode: 'race',
    carCount: 10,
    aiDifficulty: 'pro',
    controlMode: 'slider',
    gearbox: 'auto',
    enginePreset: 'v6',
    haptics: true,
    radioEnabled: true,
    quality: 'med',
    theme: 'sunset',
    racingLine: true,
    abs: true,
    tc: true,
    brakeAssist: false,
    autoTestBot: false,
    isOnlineRace: false,
    onlineCollisionMode: 'normal',
  };

  let lastHapticMs = 0;
  function triggerHaptic(pattern) {
    if (!settings.haptics) return;
    const nowMs = performance.now();
    if (nowMs - lastHapticMs < 80) return;
    lastHapticMs = nowMs;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Ignore unsupported/blocked haptics (iOS Safari)
    }
  }

  const vp = createRendererAndViewport(canvasEl, stageEl);
  const { renderer } = vp;
  const scene = new THREE.Scene();
  const assets = await loadGameAssets(renderer);
  const env = createEnvironment(scene, renderer, assets);

  let track = buildTrack(scene, assets, env, getTrackConfig(settings.trackId));
  let scenery = buildScenery(scene, track, assets, env);
  env.applyTheme(settings.theme, settings.quality);
  scenery.setQuality(settings.quality);
  scenery.setTheme?.(settings.theme);

  const audio = createAudioEngine();
  const hud = createHudUi();

  let wasMenuOpenBeforeHudEdit = false;
  const hudEditor = createHudLayoutEditor(stageEl, {
    onOpen() {
      wasMenuOpenBeforeHudEdit = document.getElementById('menu-overlay')?.style.display !== 'none';
      if (raceState.phase === 'countdown' || raceState.phase === 'racing') {
        raceState.paused = true;
      }
      input?.resetTouch?.();
      const menu = document.getElementById('menu-overlay');
      if (menu) menu.style.display = 'none';
    },
    onClose() {
      const canResume = raceState.phase === 'countdown' || raceState.phase === 'racing';
      if (wasMenuOpenBeforeHudEdit || !canResume) menuUi.showMenu(canResume);
      else raceState.paused = false;
      hud.showBanner('ĐÃ LƯU VỊ TRÍ & CỠ NÚT ĐIỀU KHIỂN', 1.8, '#00e676');
    },
  });

  const diag = createDiagPanel();
  const minimap = createMinimap(track);
  const pitStop = createPitStopSystem();
  const camRig = createCameraRig(stageEl.clientWidth / Math.max(1, stageEl.clientHeight));
  vp.resize(camRig.camera, settings.quality);

  const raceMgr = createRaceManager(track, audio, scenery.gantryLightMats, hud.showBanner);
  const { cars, state: raceState } = raceMgr;

  for (let i = 0; i < cars.length; i++) {
    attachCarVisuals(cars[i], scene, assets);
  }
  raceMgr.resetGrid(settings);
  raceState.phase = 'menu';
  raceState.paused = false;

  const simCtx = {
    track,
    cars,
    state: raceState,
    settings,
    rules: raceRules,
    pitStop,
    particles: scenery.particles,
    diag: diag.data,
    audio,
    onBanner: hud.showBanner,
    onTrauma: camRig.addTrauma,
    onHaptic: triggerHaptic,
    onRaceFinish: () => {
      if (lobby.isOnline() && lobby.getRole() === 'host') {
        const list = raceMgr.sortedStandings.map((c) => ({
          id: c.id,
          pos: c.pos,
          driver: c.driverName || c.team.driver,
          finishTime: c.finishTime,
          timePenalty: c.timePenalty,
        }));
        lobby.broadcastRaceFinish?.(list);
      }
      raceMgr.showResults();
    },
  };

  function switchTrack(trackId) {
    const cfg = getTrackConfig(trackId);
    settings.trackId = cfg.id;
    scenery.dispose();
    track.dispose();
    env.clearNightObjects();

    track = buildTrack(scene, assets, env, cfg);
    scenery = buildScenery(scene, track, assets, env);
    simCtx.track = track;
    simCtx.particles = scenery.particles;
    raceMgr.setTrackRef(track, scenery.gantryLightMats);
    minimap.rebuild(track);
    scenery.setQuality(settings.quality);
    scenery.setTheme?.(settings.theme);
    env.applyTheme(settings.theme, settings.quality);
    raceMgr.resetGrid(settings);

    if (raceState.phase === 'countdown' && document.getElementById('menu-overlay')?.style.display !== 'none') {
      raceState.phase = 'menu';
    }
    track.updateRacingLine(raceMgr.getLocalCar(), settings.racingLine);
    track.updatePitGuideLine?.(raceMgr.getLocalCar(), false);
    menuUi.syncTrackUi(cfg.id);
    menuUi.syncTrackPreview(track);
    hud.showBanner(`ĐÃ CHỌN CHẶNG: ${track.name} (${(track.totalLength / 1000).toFixed(3)} km)`, 2.2, '#38bdf8');
  }

  const mfdUi = createMfdUi(
    (compound) => {
      const localCar = raceMgr.getLocalCar();
      localCar.nextCompound = compound;
      hud.showBanner(`CHỌN LỐP PIT TIẾP THEO: ${compound.toUpperCase()}`, 1.8, '#38bdf8');
    },
    () => {
      const localCar = raceMgr.getLocalCar();
      localCar.pitLimiterActive = !localCar.pitLimiterActive;
      hud.showBanner(
        localCar.pitLimiterActive ? 'PIT LIMITER: BẬT (80 KM/H)' : 'PIT LIMITER: TẮT',
        1.5,
        localCar.pitLimiterActive ? '#ffd600' : '#94a3b8'
      );
    }
  );

  let pendingTrackTimer = 0;
  let pendingQualityTimer = 0;
  let pendingThemeTimer = 0;

  const actions = {
    onTrackChange(id) {
      const metaEl = document.getElementById('menu-track-meta');
      if (metaEl) metaEl.textContent = 'Đang chuyển chặng...';
      clearTimeout(pendingTrackTimer);
      pendingTrackTimer = setTimeout(() => {
        requestAnimationFrame(() => switchTrack(id));
      }, 60);
    },
    onOpenOnline() {
      lobby.openLobby();
    },
    onOpenHudEditor() {
      hudEditor.open();
    },
    onStartRace(isBot) {
      audio.init();
      diag.resetStats();
      input.resetTouch();
      settings.isOnlineRace = false;
      settings.onlineCollisionMode = 'normal';
      settings.autoTestBot = !!isBot;
      for (let i = 0; i < cars.length; i++) {
        cars[i].controllerType = i === 0 ? 'local' : 'ai';
        cars[i].isPlayer = i === 0;
        cars[i].isRemoteHuman = false;
        cars[i].showNameTag = false;
        cars[i].driverName = cars[i].team.driver;
        cars[i].setDriverLabel?.('', '#ffffff', false);
      }
      raceMgr.resetGrid(settings);
      mfdUi.selectCompound(raceMgr.getLocalCar().nextCompound);
    },
    onStartMainRaceFromQuali() {
      audio.init();
      diag.resetStats();
      input.resetTouch();
      raceMgr.startMainRaceFromQuali(settings);
      mfdUi.selectCompound(raceMgr.getLocalCar().nextCompound);
    },
    onResumeRace() {
      if (raceState.phase === 'countdown' || raceState.phase === 'racing') {
        raceState.paused = false;
        audio.ensureResumed();
      }
    },
    onQualityChange(q) {
      clearTimeout(pendingQualityTimer);
      pendingQualityTimer = setTimeout(() => {
        requestAnimationFrame(() => {
          vp.resize(camRig.camera, q);
          env.setQuality(q);
          scenery.setQuality(q);
        });
      }, 60);
    },
    onThemeChange(t) {
      clearTimeout(pendingThemeTimer);
      pendingThemeTimer = setTimeout(() => {
        requestAnimationFrame(() => {
          env.applyTheme(t, settings.quality);
          scenery.setTheme?.(t);
        });
      }, 60);
    },
    onRacingLineToggle(show) {
      track.updateRacingLine(raceMgr.getLocalCar(), show);
    },
    onRadioToggle(on) {
      audio.setRadioEnabled?.(on);
    },
    onCycleCamera() {
      const label = camRig.cycleMode();
      menuUi.syncCamLabel(label);
      return label;
    },
    onControlModeChange(mode) {
      input.setControlMode(mode);
    },
    onToggleBot() {
      settings.autoTestBot = !settings.autoTestBot;
      const localCar = raceMgr.getLocalCar();
      if (localCar) {
        localCar.aiReversing = false;
        localCar.stuckTimer = 0;
        localCar.stuckReverseTimer = 0;
        localCar.stuckReverseElapsed = 0;
        localCar.reverseHoldTimer = 0;
      }
      hud.showBanner(
        settings.autoTestBot ? 'AUTO-TEST BOT: ĐANG LÁI' : 'CHẾ ĐỘ LÁI THỦ CÔNG',
        1.8,
        settings.autoTestBot ? '#38bdf8' : '#00e676'
      );
    },
    onToggleDiag() {
      return diag.toggle();
    },
    onToggleAudio() {
      audio.init();
      const nextMute = !audio.isMuted();
      audio.setMuted(nextMute);
      return nextMute;
    },
    onToggleErs() {
      const localCar = raceMgr.getLocalCar();
      const modes = ['off', 'balanced', 'overtake'];
      const cur = localCar.ersMode || 'balanced';
      const next = modes[(modes.indexOf(cur) + 1) % modes.length];
      localCar.ersMode = next;
      localCar.ersActive = next === 'overtake' && localCar.ers > 2;
      hud.showBanner(
        next === 'overtake' ? 'ERS: OVERTAKE (MAX BOOST)' : next === 'off' ? 'ERS: OFF (SẠC TỐI ĐA)' : 'ERS: BALANCED',
        1.4,
        next === 'overtake' ? '#38bdf8' : next === 'off' ? '#94a3b8' : '#ffd600'
      );
    },
    onShiftUp() {
      if (settings.gearbox !== 'manual') return;
      const localCar = raceMgr.getLocalCar();
      if (localCar) localCar.manualShiftReq = 1;
    },
    onShiftDown() {
      if (settings.gearbox !== 'manual') return;
      const localCar = raceMgr.getLocalCar();
      if (localCar) localCar.manualShiftReq = -1;
    },
    onGearboxChange(mode) {
      settings.gearbox = mode === 'manual' ? 'manual' : 'auto';
      hud.showBanner(settings.gearbox === 'manual' ? 'HỘP SỐ: SỐ SÀN (Q/Z)' : 'HỘP SỐ: TỰ ĐỘNG', 1.6, '#38bdf8');
    },
    onEnginePresetChange(preset) {
      settings.enginePreset = preset === 'v10' ? 'v10' : 'v6';
      audio.setEnginePreset(settings.enginePreset);
      hud.showBanner(settings.enginePreset === 'v10' ? 'ĐỘNG CƠ: V10 CLASSIC' : 'ĐỘNG CƠ: V6 HYBRID', 1.6, '#38bdf8');
    },
    onRequestGyroPermission() {
      return input.requestGyroPermission();
    },
    hasGyroPermission() {
      return input.hasGyroPermission?.() ?? false;
    },
    onGyroDenied() {
      hud.showBanner('CẦN CẤP QUYỀN CẢM BIẾN (MOTION & ORIENTATION) TRÊN SAFARI/iOS!', 3.2, '#ff3b30');
    },
    onCalibrateGyro() {
      input.calibrateGyro();
      hud.showBanner('ĐÃ HIỆU CHUẨN GYRO 0°', 1.4, '#00e676');
    },
    onToggleDrs() {
      const localCar = raceMgr.getLocalCar();
      if (localCar.drsAvail) {
        localCar.drsActive = !localCar.drsActive;
      } else {
        const msg =
          raceState.sessionMode === 'race' && localCar.lap < 2
            ? 'DRS BỊ KHÓA Ở VÒNG 1 (LUẬT FIA)'
            : raceState.sessionMode === 'race' && localCar.pos === 1
              ? 'DRS KHÓA: ĐANG DẪN ĐẦU (CẦN BÁM XE TRƯỚC ≤ 1.5S)'
              : 'DRS CHƯA ĐỦ ĐIỀU KIỆN (VÒNG 2+, ≥115 KM/H, VÙNG DRS, ≤1.5S)';
        hud.showBanner(msg, 2.0, '#ff9f0a');
      }
    },
    onTogglePitLimiter() {
      const localCar = raceMgr.getLocalCar();
      localCar.pitLimiterActive = !localCar.pitLimiterActive;
      hud.showBanner(
        localCar.pitLimiterActive ? 'PIT LIMITER: BẬT (80 KM/H)' : 'PIT LIMITER: TẮT',
        1.5,
        localCar.pitLimiterActive ? '#ffd600' : '#94a3b8'
      );
    },
    onSelectTire(comp) {
      const localCar = raceMgr.getLocalCar();
      localCar.nextCompound = comp;
      mfdUi.selectCompound(comp);
      hud.showBanner(`CHỌN LỐP PIT TIẾP THEO: ${comp.toUpperCase()}`, 1.8, '#38bdf8');
    },
    onMenu() {
      const canResume = raceState.phase === 'countdown' || raceState.phase === 'racing';
      if (canResume) {
        if (raceState.paused) {
          raceState.paused = false;
          menuUi.hideOverlays();
          return;
        }
        raceState.paused = true;
        input.resetTouch();
      }
      menuUi.showMenu(canResume);
    },
  };

  const lobby = createOnlineLobby({
    onStartOnlineRace({ role, localSlotIdx, players: olPlayers, roomSettings }) {
      audio.init();
      diag.resetStats();
      input.resetTouch();
      settings.isOnlineRace = true;
      settings.onlineCollisionMode = roomSettings.collisionMode || 'light';
      settings.autoTestBot = false;
      settings.sessionMode = 'race';
      settings.totalLaps = Number(roomSettings.totalLaps) || 5;
      settings.theme = roomSettings.theme || 'night';
      settings.carCount = roomSettings.fillBots ? 10 : Math.max(1, olPlayers.length);

      if (track.id !== roomSettings.trackId) switchTrack(roomSettings.trackId);
      env.applyTheme(settings.theme, settings.quality);
      menuUi.hideOverlays();

      for (let i = 0; i < cars.length; i++) {
        const p = olPlayers.find((x) => x.slotIdx === i);
        if (p) {
          const isMe = i === localSlotIdx;
          cars[i].controllerType = isMe ? 'local' : 'remote';
          cars[i].isPlayer = isMe;
          cars[i].isRemoteHuman = !isMe;
          cars[i].driverName = p.name;
          cars[i].showNameTag = !isMe;
          const hex = '#' + cars[i].team.color.toString(16).padStart(6, '0');
          cars[i].setDriverLabel?.(p.name, hex, !isMe);
        } else {
          cars[i].controllerType = role === 'host' ? 'ai' : 'remote';
          cars[i].isPlayer = false;
          cars[i].isRemoteHuman = false;
          cars[i].driverName = cars[i].team.driver;
          cars[i].showNameTag = false;
          cars[i].setDriverLabel?.('', '#ffffff', false);
        }
      }

      raceMgr.resetGrid(settings);
      mfdUi.selectCompound(raceMgr.getLocalCar().nextCompound);
      hud.showBanner(`ONLINE P2P • ${olPlayers.length} TAY ĐUA — SẴN SÀNG!`, 2.2, '#38bdf8');
    },
    onRemoteCarPacket(slotIdx, pkt, rxMs) {
      const car = cars[slotIdx];
      if (car && car.controllerType === 'remote') {
        pushRemoteCarPacket(car, pkt, rxMs);
      }
    },
    onGuestDisconnected(player) {
      const car = cars[player.slotIdx];
      if (car && car.active) {
        car.controllerType = 'ai';
        car.isRemoteHuman = false;
        car.ghostTimer = 2;
        car.showNameTag = false;
        car.setDriverLabel?.('', '#ffffff', false);
        hud.showBanner(`${player.name} mất kết nối — Bot AI tiếp quản!`, 2.6, '#ff9f0a');
      }
    },
    onHostDisconnected() {
      settings.isOnlineRace = false;
      raceState.paused = true;
      hud.showBanner('MẤT KẾT NỐI CHỦ PHÒNG — QUAY VỀ MENU', 3, '#ff3b30');
    },
  });

  // Preload PeerJS chunk in background after boot so initial load stays fast while loopback audit works synchronously
  setTimeout(() => lobby.preloadPeerJs?.(), 1000);

  const input = createInputManager(actions);
  const menuUi = createMenuUi(settings, actions);
  menuUi.setAssetStatus(assets.loadedExternal);
  menuUi.syncTrackPreview(track);
  input.setControlMode(settings.controlMode);
  track.updateRacingLine(raceMgr.getLocalCar(), settings.racingLine);

  let resizeRaf = 0;
  let resizeTimer = null;
  const doResize = () => vp.resize(camRig.camera, settings.quality);
  const scheduleResize = () => {
    if (!resizeRaf) {
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        doResize();
      });
    }
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      doResize();
    }, 150);
  };

  if (typeof ResizeObserver !== 'undefined' && stageEl) {
    new ResizeObserver(scheduleResize).observe(stageEl);
  }
  window.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', scheduleResize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleResize);
  }

  const replayMgr = createReplayManager({
    getCars: () => cars,
    getTrack: () => track,
    getConfig: () => settings,
    getRaceState: () => raceState,
    getAudio: () => audio,
    getRendererCanvas: () => renderer.domElement,
    onSwitchTrack: (id) => switchTrack(id),
    onShowMenu: () => {
      raceState.phase = 'menu';
      raceState.paused = false;
      menuUi.showMenu();
    },
    onShowResults: () => {
      raceState.phase = 'finished';
      raceState.paused = false;
      origShowResults();
      replayMgr.resetResultsSaveButton();
    },
    onSyncCameraMode: (m) => camRig.setMode?.(m),
  });
  replayMgr.bindUi();

  const origShowResults = raceMgr.showResults;
  raceMgr.showResults = () => {
    replayMgr.finalizeRecording();
    origShowResults();
    replayMgr.resetResultsSaveButton();
  };

  const origResetGrid = raceMgr.resetGrid;
  raceMgr.resetGrid = (cfg, order = null) => {
    const res = origResetGrid(cfg, order);
    if (!replayMgr.isPlaying()) replayMgr.beginAutoRecord();
    return res;
  };

  window.__APEX_VERIFY__ = {
    auditV141Replay: async () => {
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
        passed: !!(rec && rec.frameCount >= 40 && saveRes.ok && foundInDb && deletedOk && started && camAfterClick === 'TV CAM' && spdAfterClick === 2 && followAfterClick === 1),
      };
    },
    getState: () => {
      const m = raceMgr.getLocalCar();
      return {
        version: 'v15.2',
        trackId: track.id,
        trackName: track.name,
        trackType: track.type,
        trackLength: Math.round(track.totalLength),
        totalLaps: raceState.totalLaps,
        phase: raceState.phase,
        paused: raceState.paused,
        sessionMode: raceState.sessionMode,
        activeCarCount: raceState.activeCarCount,
        controlMode: settings.controlMode,
        theme: settings.theme,
        quality: settings.quality,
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
        inputState: {
          throttle: input.state.touchThrottle,
          brake: input.state.touchBrake,
          steer: input.state.touchSteer,
        },
        player: {
          playerId: m.playerId,
          controllerType: m.controllerType,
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
        },
      };
    },
    setTrack: (id) => {
      switchTrack(id);
      return { trackId: track.id, name: track.name, lengthM: Math.round(track.totalLength), samples: track.samples };
    },
    setTotalLaps: (laps) => {
      settings.totalLaps = Math.max(1, Math.min(50, Number(laps) || 5));
      raceState.totalLaps = settings.totalLaps;
      menuUi.syncLapsUi(settings.totalLaps);
      return settings.totalLaps;
    },
    setTheme: (theme) => {
      settings.theme = theme;
      env.applyTheme(theme, settings.quality);
      scenery.setTheme?.(theme);
      menuUi.syncThemeUi(theme);
    },
    setQuality: (q) => {
      settings.quality = q;
      vp.resize(camRig.camera, q);
      env.setQuality(q);
      scenery.setQuality(q);
      scenery.setTheme?.(settings.theme);
    },
    setCarCount: (n) => {
      settings.carCount = n;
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
    auditSceneryOverlaps: () => scenery.auditSceneryOverlaps(),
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
    auditWallFolds: () => track.auditWallFolds(),
    auditWallContinuity: () => track.auditWallContinuity(),
    auditMultiplayerLoopback: () => lobby.auditMultiplayerLoopback(cars),
    auditPitGeometry: () => {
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
      const startPitIdx = Math.max(2, Math.min(track.pitPoints.length - 2, Math.floor((box.pitFrac ?? 0.5) * (track.pitPoints.length - 1)) - 2));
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
    getPitEntryWidth: () => track.getPitEntryWidth(),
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
  };

  let lastFrameMs = performance.now();
  let physAccum = 0;
  let standingsAccum = 0;
  let racingLineAccum = 0;

  function updateCarLodAndShadows(focusCar) {
    const allowShadow = settings.quality !== 'low';
    let best1Idx = -1;
    let best1D2 = 625;
    let best2Idx = -1;
    let best2D2 = 625;

    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c.active) continue;
      if (c === focusCar) {
        c.setCastShadowEnabled?.(allowShadow);
        c.setLodLevel?.(0);
        continue;
      }
      const dx = c.renderX - focusCar.renderX;
      const dz = c.renderZ - focusCar.renderZ;
      const d2 = dx * dx + dz * dz;

      c.setLodLevel?.(d2 < 1225 ? 0 : d2 < 8100 ? 1 : 2);
      c.setCastShadowEnabled?.(false);

      if (allowShadow) {
        if (d2 < best1D2) {
          best2Idx = best1Idx;
          best2D2 = best1D2;
          best1Idx = i;
          best1D2 = d2;
        } else if (d2 < best2D2) {
          best2Idx = i;
          best2D2 = d2;
        }
      }
    }

    if (allowShadow && best1Idx >= 0) cars[best1Idx].setCastShadowEnabled?.(true);
    if (allowShadow && best2Idx >= 0) cars[best2Idx].setCastShadowEnabled?.(true);
  }

  function stepFixed(dt, nowMs) {
    if (raceState.paused || raceState.phase === 'menu' || raceState.phase === 'finished') return;
    if (raceState.phase === 'countdown') raceMgr.stepCountdown(dt);
    else if (raceState.phase === 'racing') raceState.raceElapsed += dt;

    const inp = input.sample();
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      if (!car.active) continue;
      if (car.controllerType === 'remote') {
        stepRemoteInterpolation(car, dt, nowMs);
        continue;
      }
      snapshotPrevState(car);
      if (car.controllerType === 'local' && !settings.autoTestBot) {
        car.inThrottle = inp.throttle;
        car.inBrake = inp.brake;
        car.inSteer = inp.steer;
      } else {
        stepAiDriver(car, dt, track, cars, raceState, settings);
      }
      stepCarPhysics(car, dt, simCtx);
    }

    if (raceState.phase === 'racing') {
      replayMgr.recordTick(dt, raceState.raceElapsed);
      raceMgr.resolveCarCollisions(
        scenery.particles,
        camRig.addTrauma,
        settings.isOnlineRace ? settings.onlineCollisionMode : 'normal',
        triggerHaptic
      );
      standingsAccum += dt;
      if (standingsAccum >= 0.12) {
        standingsAccum = 0;
        raceMgr.updateStandings();
        const lCar = raceMgr.getLocalCar();
        raceRules.checkBlueFlag(lCar, cars, track, raceState);
        raceRules.updateYellowAndVsc(cars, raceState, dt, hud.showBanner, audio.speakRadio);
        if (lCar && raceState.phase === 'racing') {
          if (lCar.drsAvail && !lCar._radioDrs) {
            lCar._radioDrs = true;
            audio.speakRadio('DRS enabled');
          }
          if (lCar.frontWing < 65 && !lCar._radioWing) {
            lCar._radioWing = true;
            audio.speakRadio('Check your wing');
          }
          const avgW = (lCar.tireWear[0] + lCar.tireWear[1] + lCar.tireWear[2] + lCar.tireWear[3]) * 0.25;
          if ((avgW < 32 || lCar.forcePit) && !lCar._radioBox) {
            lCar._radioBox = true;
            audio.speakRadio('Box this lap');
          }
        }
        scenery.updateBridgeLed(raceMgr.sortedStandings[0], raceState.totalLaps);
      }
      lobby.stepOnlineSync(cars, nowMs);
    }
  }

  let menuRenderAccum = 0;

  function frame(nowMs) {
    window.__APEX_MARK_BOOTED__?.();
    requestAnimationFrame(frame);

    const rawDt = Math.max(0.0001, (nowMs - lastFrameMs) * 0.001);
    lastFrameMs = nowMs;

    if (raceState.phase === 'menu' && !replayMgr.isPlaying()) {
      menuRenderAccum += rawDt;
      if (menuRenderAccum < 1 / 30) return;
      const menuDt = Math.min(MAX_FRAME_DT, menuRenderAccum);
      menuRenderAccum = 0;
      const localCar = raceMgr.getLocalCar();
      updateCarLodAndShadows(localCar);
      const isWetOrNight = settings.theme === 'night' || settings.theme === 'rain';
      for (let i = 0; i < cars.length; i++) {
        if (cars[i].active) cars[i].updateVisuals(camRig.getMode(), nowMs, cars, isWetOrNight);
      }
      scenery.updateAmbient?.(nowMs * 0.001);
      scenery.updateDynamicLights?.(localCar, (settings.theme === 'night' || settings.theme === 'rain') && settings.quality !== 'low');
      env.update(localCar, menuDt);
      camRig.updateShowroom(localCar, menuDt);
      audio.update(5500, 0, 0, 0, 0, false);
      renderer.render(scene, camRig.camera);
      diag.recordFrame(menuDt, renderer, nowMs);
      return;
    }

    const clampedDt = Math.min(MAX_FRAME_DT, rawDt);

    if (replayMgr.isPlaying()) {
      const followCar = replayMgr.stepPlayback(clampedDt) || raceMgr.getLocalCar();
      const isWetOrNight = settings.theme === 'night' || settings.theme === 'rain';
      const camMode = replayMgr.getCamMode();
      updateCarLodAndShadows(followCar);
      for (let i = 0; i < cars.length; i++) {
        if (cars[i].active) cars[i].updateVisuals(camMode < 3 ? camMode : 2, nowMs, cars, isWetOrNight);
      }
      env.update(followCar, clampedDt);
      if (!replayMgr.updateReplayCamera(camRig.camera, followCar, clampedDt)) camRig.update(followCar, clampedDt, false);
      audio.update(followCar.rpm || 6000, followCar.speed > 3 ? 0.7 : 0, 0, 0, followCar.speed || 0, true, {
        drsActive: followCar.drsActive,
        offTrack: followCar.offTrack,
        isRain: settings.theme === 'rain',
        ersActive: followCar.ersActive,
      });
      audio.updateSpatialAi(followCar, cars);
      renderer.render(scene, camRig.camera);
      diag.recordFrame(rawDt, renderer, nowMs);
      return;
    }

    const simActive = !raceState.paused && (raceState.phase === 'countdown' || raceState.phase === 'racing');
    if (simActive) {
      physAccum += clampedDt;
      while (physAccum >= FIXED_DT) {
        stepFixed(FIXED_DT, nowMs);
        physAccum -= FIXED_DT;
      }
      const alpha = physAccum / FIXED_DT;
      for (let i = 0; i < cars.length; i++) {
        if (cars[i].active && cars[i].controllerType !== 'remote') {
          interpolateRenderState(cars[i], alpha);
        }
      }
    }

    const localCar = raceMgr.getLocalCar();
    const isWetOrNight = settings.theme === 'night' || settings.theme === 'rain';
    const camMode = camRig.getMode();
    if (stageEl) stageEl.classList.toggle('cockpit-mode', camMode === 1 && raceState.phase !== 'menu');
    updateCarLodAndShadows(localCar);
    for (let i = 0; i < cars.length; i++) {
      if (cars[i].active) cars[i].updateVisuals(camMode, nowMs, cars, isWetOrNight);
    }

    if (!raceState.paused) {
      if (simActive && settings.theme === 'rain' && localCar.speed > 18 && Math.random() < 0.45) {
        const fwdX = -Math.sin(localCar.heading);
        const fwdZ = -Math.cos(localCar.heading);
        scenery.particles.spawnRainSpray(
          localCar.x - fwdX * 2.2,
          localCar.y + 0.2,
          localCar.z - fwdZ * 2.2,
          localCar.vx,
          localCar.vz
        );
      }
      scenery.particles.update(clampedDt, camRig.camera.quaternion);
      const nearPit =
        localCar.inPitLane ||
        localCar.pitState !== 'none' ||
        (track.pitBoxPt && Math.hypot(localCar.x - track.pitBoxPt.x, localCar.z - track.pitBoxPt.z) < 70);
      scenery.updatePitCrew(localCar.pitState === 'servicing', nowMs * 0.001, nearPit);
      scenery.updateFlagPanels?.(raceState.yellowSectors, raceState.vscActive);
      scenery.updateAmbient?.(nowMs * 0.001);
    }
    scenery.updateDynamicLights?.(localCar, (settings.theme === 'night' || settings.theme === 'rain') && settings.quality !== 'low');
    env.update(localCar, clampedDt);
    if (raceState.phase === 'countdown') {
      raceState._cdSweepSec = (raceState._cdSweepSec || 0) + clampedDt;
    } else {
      raceState._cdSweepSec = 0;
    }
    if (raceState.phase === 'menu') {
      camRig.updateShowroom(localCar, clampedDt);
    } else if (raceState.phase === 'countdown' && !settings.autoTestBot && raceState._cdSweepSec < 1.5 && camMode !== 1) {
      camRig.updateCountdownSweep?.(localCar, raceState._cdSweepSec, clampedDt);
    } else {
      camRig.update(localCar, clampedDt, input.state.lookBack);
    }

    if (simActive) {
      if (localCar.onCurb && localCar.speed > 18) triggerHaptic(8);
      audio.update(localCar.rpm, localCar.inThrottle, localCar.slipRatio, localCar.onCurb ? localCar.kerbDepth || 0.5 : 0, localCar.speed, true, {
        drsActive: localCar.drsActive,
        offTrack: localCar.offTrack,
        isRain: settings.theme === 'rain',
        ersActive: localCar.ersActive,
      });
      audio.updateSpatialAi(localCar, cars);
      hud.update(localCar, raceState, raceMgr.sortedStandings, track, clampedDt, nowMs, cars, () => audio.beep(980, 0.08));
      minimap.update(cars, nowMs);
      racingLineAccum += clampedDt;
      if (racingLineAccum >= 0.1) {
        racingLineAccum = 0;
        track.updateRacingLine(localCar, settings.racingLine);
        const avgWear = (localCar.tireWear[0] + localCar.tireWear[1] + localCar.tireWear[2] + localCar.tireWear[3]) * 0.25;
        const needPit = localCar.inPitLane || localCar.forcePit || avgWear < 42 || localCar.frontWing < 75 || localCar.timePenalty > 0;
        track.updatePitGuideLine?.(localCar, settings.racingLine && needPit);
      }
      vp.stepDynamicResolution(diag.data.fps, settings.quality, clampedDt, nowMs);
    } else {
      audio.update(5500, 0, 0, 0, 0, false);
    }

    renderer.render(scene, camRig.camera);
    diag.recordFrame(rawDt, renderer, nowMs);
  }

  window.addEventListener('beforeunload', () => {
    for (let i = 0; i < cars.length; i++) cars[i].disposeVisuals?.();
  });

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  console.error('APEX F1 3D bootstrap error:', err);
});
