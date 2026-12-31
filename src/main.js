import * as THREE from 'three';
import { FIXED_DT, MAX_FRAME_DT, TRACKS, getTrackConfig, getTeamById, setDailyTrackSeed, sanitizeDailySeed } from './config/constants.js';
import { createEventBus } from './core/eventBus.js';
import { createSaveStore } from './state/saveStore.js';
import { installVerifySuite } from './verify/verifySuite.js';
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
import { createGhostManager, formatGhostTime } from './race/ghostManager.js';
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
  const appVer = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '16.1.1';
  document.title = `APEX F1 3D — World Championship (v${appVer})`;
  const appVerTagEl = document.getElementById('app-ver-tag');
  if (appVerTagEl) appVerTagEl.textContent = `v${appVer}`;

  const stageEl = document.getElementById('stage');
  const canvasEl = document.getElementById('gl-canvas');

  const eventBus = createEventBus();
  const saveStore = createSaveStore();

  const settings = {
    ...saveStore.getSettings(),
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
      input?.rumbleGamepad?.(0.25, 0.45, typeof pattern === 'number' ? pattern * 4 : 85);
    } catch {
      // Ignore unsupported/blocked haptics (iOS Safari)
    }
  }

  const vp = createRendererAndViewport(canvasEl, stageEl);
  const { renderer } = vp;
  const scene = new THREE.Scene();
  const assets = await loadGameAssets(renderer);
  const env = createEnvironment(scene, renderer, assets);

  try {
    const bootParams = new URLSearchParams(window.location.search);
    const bootSeed = bootParams.get('seed');
    const bootTrack = bootParams.get('track');
    if (bootSeed) {
      const dailyCfg = setDailyTrackSeed(sanitizeDailySeed(bootSeed));
      if (bootTrack === 'daily') {
        settings.trackId = 'daily';
        if (dailyCfg?.defaultTheme) settings.theme = dailyCfg.defaultTheme;
      }
    }
  } catch {
    // Ignore malformed query string
  }

  let track = buildTrack(scene, assets, env, getTrackConfig(settings.trackId));
  let scenery = buildScenery(scene, track, assets, env);
  env.applyTheme(settings.theme, settings.quality);
  scenery.setQuality(settings.quality);
  scenery.setTheme?.(settings.theme);

  const audio = createAudioEngine();
  audio.setEnginePreset?.(settings.enginePreset);
  audio.setRadioEnabled?.(settings.radioEnabled);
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
  const initProfile = saveStore.getProfile();
  const ghostMgr = createGhostManager({ scene, assets, saveStore });
  raceMgr.applyPlayerTeam(initProfile.teamId, initProfile);
  raceMgr.resetGrid(settings, null, saveStore.getTrackRecord(track.id));
  raceState.phase = 'menu';
  raceState.paused = false;

  function syncGhostShareBtn() {
    const shareBtn = document.getElementById('btn-copy-ghost-link');
    if (shareBtn) {
      const show = settings.sessionMode === 'timetrial';
      shareBtn.style.display = show ? 'block' : 'none';
      const hasG = !!(ghostMgr.getActiveGhost() || saveStore.getTrackGhost(track.id));
      shareBtn.textContent = hasG
        ? `🔗 COPY LINK THÁCH ĐẤU (${formatGhostTime((ghostMgr.getActiveGhost() || saveStore.getTrackGhost(track.id)).lapSec)})`
        : '🔗 COPY LINK THÁCH ĐẤU (CHƯA CÓ PB)';
    }
    const clearBtn = document.getElementById('btn-tt-clear-pb');
    if (clearBtn) {
      const rec = saveStore.getTrackRecord(track.id);
      const hasPb = !!(rec && Number.isFinite(rec.bestLapSec) && rec.bestLapSec > 0);
      const hasGhost = !!(ghostMgr.getActiveGhost() || saveStore.getTrackGhost(track.id));
      clearBtn.style.display = hasPb || hasGhost ? 'block' : 'none';
    }
  }

  function applyActiveGhostToCar(car) {
    const g = ghostMgr.getActiveGhost();
    if (!car || !g) return;
    const sp = ghostMgr.getActiveSplits();
    car.refBestLap = g.lapSec;
    if (sp && car.refBestSplits) car.refBestSplits.set(sp);
  }

  function copyGhostChallengeLink() {
    const url = ghostMgr.buildChallengeUrl(track.id);
    if (!url) {
      hud.showBanner('HÃY HOÀN THÀNH 1 VÒNG HỢP LỆ TRƯỚC KHI CHIA SẺ GHOST!', 2.4, '#ff9f0a');
      return;
    }
    const shareGhost = ghostMgr.getShareableGhost?.(track.id) || saveStore.getTrackGhost(track.id);
    const okMsg = shareGhost
      ? `ĐÃ COPY LINK GHOST ${formatGhostTime(shareGhost.lapSec)}`
      : 'ĐÃ COPY LINK GHOST';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => hud.showBanner(okMsg, 2.8, '#00e5ff'))
        .catch(() => {
          const ta = document.createElement('textarea');
          ta.value = url;
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch {}
          document.body.removeChild(ta);
          hud.showBanner(okMsg, 2.8, '#00e5ff');
        });
    } else {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch {}
      document.body.removeChild(ta);
      hud.showBanner(okMsg, 2.8, '#00e5ff');
    }
  }

  function syncShowroomPanel() {
    menuUi?.syncShowroomInfo?.(
      track,
      saveStore.getProfile(),
      saveStore.getTrackRecord(track.id),
      saveStore.getState().stats,
      saveStore.getState().records
    );
    syncGhostShareBtn();
  }

  eventBus.on('lap:complete', ({ car, lapTime, sectorTimes, splits }) => {
    if (settings.isOnlineRace || settings.autoTestBot || replayMgr.isPlaying()) return;
    if (raceState.sessionMode === 'timetrial') {
      const gRes = ghostMgr.finishLap({ trackId: track.id, lapTime, splits, car });
      if (gRes.invalid) {
        hud.showBanner('VÒNG KHÔNG HỢP LỆ (CẮT CUA / ĐI PIT) — KHÔNG TÍNH KỶ LỤC', 2.8, '#ff9f0a');
        syncShowroomPanel();
        return;
      }
      if (gRes.isNewPb) {
        applyActiveGhostToCar(car);
        hud.showBanner(`GHOST PB MỚI: ${formatGhostTime(lapTime)} — SẴN SÀNG CHIA SẺ!`, 3.0, '#00e5ff');
      }
    }
    const res = saveStore.recordLap(track.id, lapTime, sectorTimes, splits, car?.team?.id || saveStore.getProfile().teamId);
    if (res.isNewPb && raceState.sessionMode !== 'timetrial') {
      hud.showBanner(`KỶ LỤC CÁ NHÂN MỚI (PB): ${raceRules.formatLapTime(lapTime)}`, 2.8, '#c084fc');
    }
    if (res.updated || raceState.sessionMode === 'timetrial') syncShowroomPanel();
  });

  eventBus.on('race:finish', ({ pos, laps, km }) => {
    if (settings.sessionMode !== 'race' || settings.autoTestBot || replayMgr.isPlaying()) return;
    saveStore.recordRaceFinish({ pos, laps, km });
    syncShowroomPanel();
  });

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
    onLapComplete: (payload) => {
      eventBus.emit('lap:complete', payload);
    },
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
      const localCar = raceMgr.getLocalCar();
      const completedLaps = Math.max(0, (localCar?.lap || 1) - 1);
      const km = completedLaps * ((track.totalLength || 0) / 1000);
      eventBus.emit('race:finish', { pos: localCar?.pos || 99, laps: completedLaps, km });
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
    const curAg = ghostMgr.getActiveGhost();
    const keepChallenge =
      ghostMgr.isChallenge() &&
      curAg?.trackId === track.id &&
      (track.id !== 'daily' || !curAg.dailySeed || curAg.dailySeed === track.dailySeed);
    if (!keepChallenge) {
      ghostMgr.loadTrackGhost(track.id);
    }
    raceMgr.resetGrid(settings, null, saveStore.getTrackRecord(track.id));
    if (settings.sessionMode === 'timetrial') applyActiveGhostToCar(raceMgr.getLocalCar());

    if (raceState.phase === 'countdown' && document.getElementById('menu-overlay')?.style.display !== 'none') {
      raceState.phase = 'menu';
    }
    track.updateRacingLine(raceMgr.getLocalCar(), settings.racingLine);
    track.updatePitGuideLine?.(raceMgr.getLocalCar(), false);
    menuUi.syncTrackUi(cfg.id);
    menuUi.syncTrackPreview(track);
    syncShowroomPanel();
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
      const cfg = getTrackConfig(id);
      if (cfg?.defaultTheme) {
        settings.theme = cfg.defaultTheme;
        saveStore.patchSettings({ theme: cfg.defaultTheme });
        menuUi.syncThemeUi(cfg.defaultTheme);
      }
      const metaEl = document.getElementById('menu-track-meta');
      if (metaEl) metaEl.textContent = 'Đang chuyển chặng...';
      clearTimeout(pendingTrackTimer);
      pendingTrackTimer = setTimeout(() => {
        requestAnimationFrame(() => switchTrack(id));
      }, 60);
    },
    onDailySeedChange(seedStr) {
      const cfg = setDailyTrackSeed(seedStr);
      settings.trackId = 'daily';
      if (cfg?.defaultTheme) {
        settings.theme = cfg.defaultTheme;
        saveStore.patchSettings({ trackId: 'daily', theme: cfg.defaultTheme });
        menuUi.syncThemeUi(cfg.defaultTheme);
      } else {
        saveStore.patchSettings({ trackId: 'daily' });
      }
      ghostMgr.clearGhost();
      const metaEl = document.getElementById('menu-track-meta');
      if (metaEl) metaEl.textContent = 'Đang sinh đường đua mới...';
      clearTimeout(pendingTrackTimer);
      pendingTrackTimer = setTimeout(() => {
        requestAnimationFrame(() => switchTrack('daily'));
      }, 40);
    },
    onOpenOnline() {
      lobby.openLobby();
    },
    onOpenHudEditor() {
      hudEditor.open();
    },
    onStartRace(isBot) {
      if (camRig.isDroneActive()) exitDroneMode(true);
      audio.init();
      diag.resetStats();
      input.resetTouch();
      settings.isOnlineRace = false;
      settings.onlineCollisionMode = 'normal';
      settings.autoTestBot = !!isBot;
      const profile = saveStore.getProfile();
      for (let i = 0; i < cars.length; i++) {
        cars[i].controllerType = i === 0 ? 'local' : 'ai';
        cars[i].isPlayer = i === 0;
        cars[i].isRemoteHuman = false;
        cars[i].showNameTag = false;
        cars[i].setDriverLabel?.('', '#ffffff', false);
        if (i > 0) cars[i].driverName = cars[i].team.driver;
      }
      raceMgr.applyPlayerTeam(profile.teamId, profile);
      const isTT = settings.sessionMode === 'timetrial';
      if (!isBot && !isTT) saveStore.recordRaceStart();
      if (isTT) {
        const ag = ghostMgr.getActiveGhost();
        const sameChallenge =
          ghostMgr.isChallenge() &&
          ag?.trackId === track.id &&
          (track.id !== 'daily' || !ag.dailySeed || ag.dailySeed === track.dailySeed);
        if (!sameChallenge) {
          ghostMgr.loadTrackGhost(track.id);
        }
      }
      raceMgr.resetGrid(settings, null, saveStore.getTrackRecord(track.id));
      const localCar = raceMgr.getLocalCar();
      if (isTT) {
        ghostMgr.resetRecording(track.id, localCar);
        applyActiveGhostToCar(localCar);
        const ag = ghostMgr.getActiveGhost();
        if (ag) {
          const tag = ghostMgr.isChallenge() ? 'Đang đua với Ghost thách đấu' : 'Đang đua với Ghost PB';
          hud.showBanner(`${tag} — PB: ${formatGhostTime(ag.lapSec)}`, 3.2, '#00e5ff');
        } else {
          hud.showBanner('TIME TRIAL — HOÀN THÀNH 1 VÒNG ĐỂ TẠO GHOST!', 2.6, '#38bdf8');
        }
      }
      syncGhostShareBtn();
      mfdUi.selectCompound(localCar.nextCompound);
    },
    onSettingChanged(key, val) {
      saveStore.patchSettings({ [key]: val });
      if (key === 'sessionMode') syncGhostShareBtn();
    },
    onSelectTeam(teamId) {
      const t = getTeamById(teamId);
      const profile = saveStore.setProfile({
        teamId: t.id,
        driverCode: t.livery?.code || 'YOU',
        driverNumber: t.livery?.num || '01',
      });
      if (!settings.isOnlineRace) raceMgr.applyPlayerTeam(t.id, profile);
      lobby.syncProfile?.(profile);
      syncShowroomPanel();
      hud.showBanner(`ĐÃ CHỌN ĐỘI: ${t.name}`, 1.6, t.css);
    },
    onProfileChange(partial) {
      const profile = saveStore.setProfile(partial);
      if (!settings.isOnlineRace) raceMgr.applyPlayerTeam(profile.teamId, profile);
      lobby.syncProfile?.(profile);
      syncShowroomPanel();
    },
    onExportSave() {
      return saveStore.exportSaveCode();
    },
    onImportSave(code) {
      const res = saveStore.importSaveCode(code);
      if (!res?.ok) return res;
      const loaded = saveStore.getSettings();
      const loadedProfile = saveStore.getProfile();
      Object.assign(settings, loaded);
      audio.setEnginePreset?.(settings.enginePreset);
      audio.setRadioEnabled?.(settings.radioEnabled);
      input.setControlMode(settings.controlMode);
      vp.resize(camRig.camera, settings.quality);
      env.applyTheme(settings.theme, settings.quality);
      scenery.setQuality(settings.quality);
      scenery.setTheme?.(settings.theme);
      if (track.id !== settings.trackId) switchTrack(settings.trackId);
      if (!settings.isOnlineRace) raceMgr.applyPlayerTeam(loadedProfile.teamId, loadedProfile);
      lobby.syncProfile?.(loadedProfile);
      menuUi.syncAllSettingsUi(settings, loadedProfile);
      syncShowroomPanel();
      return res;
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
      if (camRig.isDroneActive()) {
        exitDroneMode();
        return camRig.getModeName();
      }
      const label = camRig.cycleMode();
      menuUi.syncCamLabel(label);
      return label;
    },
    onOpenDroneFromPause() {
      enterDroneMode(true);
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
      if (camRig.isDroneActive()) {
        exitDroneMode();
        return;
      }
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
    onProfileChange(partial) {
      const profile = saveStore.setProfile(partial);
      if (!settings.isOnlineRace) raceMgr.applyPlayerTeam(profile.teamId, profile);
      syncShowroomPanel();
    },
    onStartOnlineRace({ role, localSlotIdx, players: olPlayers, roomSettings }) {
      if (camRig.isDroneActive()) exitDroneMode(true);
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
      raceMgr.restoreDefaultTeams();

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

      raceMgr.resetGrid(settings, null, null);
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
  menuUi.syncAllSettingsUi(settings, initProfile);
  menuUi.setAssetStatus(assets.loadedExternal);
  menuUi.syncTrackPreview(track);
  syncShowroomPanel();
  lobby.syncProfile?.(initProfile);
  input.setControlMode(settings.controlMode);
  input.setGamepadConfig?.({ deadzone: settings.gamepadDeadzone, sensitivity: settings.gamepadSensitivity });
  const initRlMode = settings.racingLineMode || (settings.racingLine ? 'full' : 'off');
  track.updateRacingLine(raceMgr.getLocalCar(), initRlMode);

  // Live MFD Brake Bias (50%-65%) wired directly to localCar.brakeBiasFront
  const bbValEl = document.getElementById('mfd-bb-val');
  const adjustBrakeBias = (delta) => {
    const lCar = raceMgr.getLocalCar();
    if (!lCar) return;
    const cur = lCar.brakeBiasFront ?? 0.56;
    const next = Math.max(0.50, Math.min(0.65, Math.round((cur + delta) * 100) / 100));
    lCar.brakeBiasFront = next;
    if (bbValEl) bbValEl.textContent = `${Math.round(next * 100)}%`;
    hud.showBanner(`BRAKE BIAS: ${Math.round(next * 100)}% FRONT`, 1.2, '#38bdf8');
  };
  document.getElementById('btn-bb-down')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    adjustBrakeBias(-0.01);
  });
  document.getElementById('btn-bb-up')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    adjustBrakeBias(0.01);
  });

  // Showroom Settings: Front Wing Damage toggle & 3-mode Racing Line chips
  const togDmgEl = document.getElementById('tog-damage');
  const syncDmgBtn = () => {
    if (!togDmgEl) return;
    const on = settings.damageEnabled !== false;
    togDmgEl.classList.toggle('on', on);
    togDmgEl.textContent = on ? 'BẬT' : 'TẮT';
  };
  syncDmgBtn();
  togDmgEl?.addEventListener('click', () => {
    settings.damageEnabled = settings.damageEnabled === false;
    saveStore.patchSettings({ damageEnabled: settings.damageEnabled });
    syncDmgBtn();
  });

  const rlModeChips = Array.from(document.querySelectorAll('#rl-mode-chips .chip'));
  const syncRlModeChips = () => {
    const cur = settings.racingLineMode || (settings.racingLine ? 'full' : 'off');
    rlModeChips.forEach((btn) => btn.classList.toggle('active', btn.dataset.rlmode === cur));
  };
  syncRlModeChips();
  rlModeChips.forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.rlmode || 'full';
      settings.racingLineMode = m;
      settings.racingLine = m !== 'off';
      saveStore.patchSettings({ racingLineMode: m, racingLine: m !== 'off' });
      syncRlModeChips();
      track.updateRacingLine(raceMgr.getLocalCar(), m);
    });
  });

  // === DRONE / FREE CAM CONTROLLER (v17.2) ===
  const btnDroneEl = document.getElementById('btn-drone');
  const btnDroneCenterEl = document.getElementById('btn-drone-center');
  const btnDroneHudEl = document.getElementById('btn-drone-hud');
  const btnDroneExitEl = document.getElementById('btn-drone-exit');
  let wasPausedBeforeDrone = false;
  let droneFromPauseMenu = false;
  let droneHudHidden = false;

  const sampleDroneFloorY = (x, z) => {
    if (scenery?.sampleTerrainY) return scenery.sampleTerrainY(x, z);
    return raceMgr.getLocalCar()?.y ?? 0;
  };

  function toggleDroneHud() {
    droneHudHidden = !droneHudHidden;
    stageEl?.classList.toggle('drone-hide-hud', droneHudHidden);
    if (btnDroneHudEl) btnDroneHudEl.textContent = droneHudHidden ? 'SHOW HUD' : 'HIDE HUD';
  }

  function enterDroneMode(fromPause = false) {
    const localCar = raceMgr.getLocalCar();
    if (!localCar) return;
    if (!camRig.isDroneActive()) {
      wasPausedBeforeDrone = raceState.paused;
      droneFromPauseMenu = !!fromPause;
      if (!settings.isOnlineRace && (raceState.phase === 'countdown' || raceState.phase === 'racing')) {
        raceState.paused = true;
      }
    }
    droneHudHidden = false;
    stageEl?.classList.add('drone-mode');
    stageEl?.classList.remove('drone-hide-hud');
    if (btnDroneEl) btnDroneEl.classList.add('active');
    if (btnDroneHudEl) btnDroneHudEl.textContent = 'HIDE HUD';
    camRig.enterDrone(localCar, sampleDroneFloorY);
    input.setDroneMode(true, {
      onOrbit: (dYaw, dPitch) => camRig.orbitDrone(dYaw, dPitch),
      onZoom: (factor) => camRig.zoomDrone(factor),
      onPan: (r, f, u) => camRig.panDrone(r, f, u),
      getDist: () => camRig.getDroneState().dist,
      onExit: () => exitDroneMode(false),
      onToggleHud: toggleDroneHud,
    });
  }

  function exitDroneMode(silent = false) {
    if (!camRig.isDroneActive()) return;
    const reopenPause = !silent && droneFromPauseMenu && (raceState.phase === 'countdown' || raceState.phase === 'racing');
    camRig.exitDrone();
    input.setDroneMode(false);
    droneHudHidden = false;
    stageEl?.classList.remove('drone-mode', 'drone-hide-hud');
    if (btnDroneEl) btnDroneEl.classList.remove('active');
    if (btnDroneHudEl) btnDroneHudEl.textContent = 'HIDE HUD';
    if (!silent) {
      if (reopenPause) {
        raceState.paused = true;
        menuUi.showMenu(true);
      } else {
        raceState.paused = wasPausedBeforeDrone;
      }
    }
    droneFromPauseMenu = false;
  }

  btnDroneEl?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (camRig.isDroneActive()) exitDroneMode(false);
    else enterDroneMode(false);
  });
  btnDroneCenterEl?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    camRig.centerDrone(raceMgr.getLocalCar());
  });
  btnDroneHudEl?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    toggleDroneHud();
  });
  btnDroneExitEl?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    exitDroneMode(false);
  });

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
  raceMgr.resetGrid = (cfg, order = null, savedTrackRecord = undefined) => {
    const rec = savedTrackRecord === undefined ? saveStore.getTrackRecord(track.id) : savedTrackRecord;
    const res = origResetGrid(cfg, order, rec);
    if (!replayMgr.isPlaying()) replayMgr.beginAutoRecord();
    return res;
  };

  function triggerTimeTrialGo() {
    if (raceState.sessionMode !== 'timetrial' || raceState.phase !== 'racing' || !raceState.ttReady) return false;
    audio.unlock?.();
    raceState.ttReady = false;
    raceState.ttRolling = true;
    raceState.ttRollTimer = 2.5;
    raceState.ttRollLastCount = 4;
    const lCar = raceMgr.getLocalCar();
    if (lCar && track?.samples) {
      const idx = ((lCar.trackIdx % track.samples) + track.samples) % track.samples;
      const tan = track.tangents[idx];
      const safeSpd = Math.max(24, Math.min(44, (track.recSpeeds?.[idx] || 42) * 0.78));
      lCar.vx = tan.x * safeSpd;
      lCar.vz = tan.z * safeSpd;
      lCar.vLong = safeSpd;
      lCar.vLat = 0;
      lCar.speed = safeSpd;
      lCar.gear = 4;
      lCar.rpm = 10200;
      lCar.inBrake = 0;
    }
    const readyEl = document.getElementById('tt-ready-overlay');
    if (readyEl) readyEl.style.display = 'none';
    hud.showBanner('LẤY ĐÀ FLYING LAP — 3', 0.9, '#38bdf8');
    audio.beep?.(520, 0.1);
    return true;
  }

  installVerifySuite({
    scene,
    settings,
    raceState,
    raceMgr,
    cars,
    assets,
    trackRef: () => track,
    sceneryRef: () => scenery,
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
    computeBinnedDelta: raceRules.computeBinnedDelta,
    DELTA_BINS: raceRules.DELTA_BINS,
    stepAiDriver,
    stepCarPhysics,
    snapshotPrevState,
    updateCarLodAndShadows,
    triggerTimeTrialGo,
    stepFixedRef: (dt, nowMs) => stepFixed(dt, nowMs),
    FIXED_DT,
    listSavedReplays,
    deleteReplayById,
    packCarState,
    pushRemoteCarPacket,
  });

  // Wire Time Trial buttons (Ready Go, Restart Lap & Copy Challenge Link)
  document.getElementById('btn-tt-go')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    triggerTimeTrialGo();
  });
  window.addEventListener('keydown', (ev) => {
    if (
      raceState.sessionMode === 'timetrial' &&
      raceState.phase === 'racing' &&
      raceState.ttReady &&
      !raceState.paused &&
      (ev.code === 'Space' || ev.code === 'Enter')
    ) {
      ev.preventDefault();
      triggerTimeTrialGo();
    }
  });
  document.getElementById('btn-tt-restart')?.addEventListener('click', () => {
    if (raceState.sessionMode !== 'timetrial') return;
    actions.onStartRace(false);
    hud.showBanner('ĐÃ ĐẶT LẠI VÒNG TIME TRIAL — CHẠM ĐỂ CHẠY', 1.6, '#38bdf8');
  });
  document.getElementById('btn-tt-share')?.addEventListener('click', copyGhostChallengeLink);
  document.getElementById('btn-copy-ghost-link')?.addEventListener('click', copyGhostChallengeLink);
  const clearPbBtn = document.getElementById('btn-tt-clear-pb');
  let clearPbTimer = null;
  let clearPbArmed = false;
  clearPbBtn?.addEventListener('click', () => {
    if (!clearPbArmed) {
      clearPbArmed = true;
      clearPbBtn.textContent = 'Xác nhận xóa?';
      if (clearPbTimer) clearTimeout(clearPbTimer);
      clearPbTimer = setTimeout(() => {
        clearPbArmed = false;
        clearPbBtn.textContent = '🗑 XÓA KỶ LỤC PB & GHOST MAP NÀY';
      }, 3000);
      return;
    }
    if (clearPbTimer) {
      clearTimeout(clearPbTimer);
      clearPbTimer = null;
    }
    clearPbArmed = false;
    clearPbBtn.textContent = '🗑 XÓA KỶ LỤC PB & GHOST MAP NÀY';
    saveStore.clearTrackRecordAndGhost(track.id);
    ghostMgr.clearGhost();
    const localCar = raceMgr.getLocalCar();
    if (localCar) {
      localCar.refBestLap = 0;
      localCar.bestLap = Infinity;
    }
    syncShowroomPanel();
    hud.showBanner('ĐÃ XÓA KỶ LỤC & GHOST CŨ!', 2.6, '#ff9f0a');
  });
  syncGhostShareBtn();

  // Handle ?track=<id>&seed=<seed>&ghost=<payload> challenge links safely (never crashes on malformed/truncated URL)
  try {
    const params = new URLSearchParams(window.location.search);
    const ghostParam = params.get('ghost');
    const trackParam = params.get('track');
    const seedParam = params.get('seed');
    if (ghostParam) {
      const decoded = ghostMgr.decodeGhostPayload(ghostParam);
      if (decoded) {
        const targetTrackId = trackParam && getTrackConfig(trackParam)?.id === trackParam ? trackParam : decoded.trackId;
        if (targetTrackId === 'daily' && seedParam) {
          const dailyCfg = setDailyTrackSeed(sanitizeDailySeed(seedParam));
          if (dailyCfg?.defaultTheme) {
            settings.theme = dailyCfg.defaultTheme;
          }
        }
        if (targetTrackId === 'daily') {
          decoded.dailySeed = TRACKS.daily?.dailySeed || null;
        }
        settings.sessionMode = 'timetrial';
        if (track.id !== targetTrackId || (targetTrackId === 'daily' && track.dailySeed !== TRACKS.daily?.dailySeed)) {
          switchTrack(targetTrackId);
        }
        ghostMgr.setActiveGhost(decoded, { isChallenge: true });
        menuUi.syncAllSettingsUi?.(settings, saveStore.getProfile());
        menuUi.hideOverlays();
        actions.onStartRace(false);
        hud.showBanner(`Đang đua với Ghost thách đấu — PB: ${formatGhostTime(decoded.lapSec)}`, 4.0, '#00e5ff');
      }
    } else if (trackParam === 'daily' && seedParam) {
      if (track.id !== 'daily' || track.dailySeed !== TRACKS.daily?.dailySeed) {
        switchTrack('daily');
      }
      menuUi.syncAllSettingsUi?.(settings, saveStore.getProfile());
    }
  } catch {
    // Ignore malformed query strings safely
  }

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

      c.setLodLevel?.(d2 < 225 ? 0 : d2 < 2500 ? 1 : 2);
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
    else if (raceState.phase === 'racing') {
      if (raceState.sessionMode === 'timetrial' && raceState.ttReady) {
        const lCar = raceMgr.getLocalCar();
        if (lCar) {
          snapshotPrevState(lCar);
          lCar.vx = 0;
          lCar.vz = 0;
          lCar.vLong = 0;
          lCar.vLat = 0;
          lCar.speed = 0;
          lCar.inThrottle = 0;
          lCar.inBrake = 1;
          lCar.inSteer = 0;
          lCar.rpm = 4600;
          lCar.gear = 1;
          lCar.fuelKg = 10;
          lCar.ers = 100;
        }
        return;
      }
      raceState.raceElapsed += dt;
    }

    const isTtRolling = raceState.sessionMode === 'timetrial' && raceState.phase === 'racing' && raceState.ttRolling;
    if (isTtRolling) {
      raceState.ttRollTimer = Math.max(0, raceState.ttRollTimer - dt);
      const cnt = Math.ceil(raceState.ttRollTimer);
      if (cnt < raceState.ttRollLastCount && cnt >= 1 && cnt <= 2) {
        raceState.ttRollLastCount = cnt;
        hud.showBanner(`LẤY ĐÀ — ${cnt}`, 0.85, '#38bdf8');
        audio.beep?.(cnt === 1 ? 640 : 580, 0.1);
      }
    }

    const inp = input.sample(dt);
    const localCarBefore = raceMgr.getLocalCar();
    const prevLocalLap = localCarBefore ? localCarBefore.lap : 0;

    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      if (!car.active) continue;
      if (car.controllerType === 'remote') {
        stepRemoteInterpolation(car, dt, nowMs);
        continue;
      }
      snapshotPrevState(car);
      if (car.controllerType === 'local' && !settings.autoTestBot && !isTtRolling) {
        car.inThrottle = inp.throttle;
        car.inBrake = inp.brake;
        car.inSteer = inp.steer;
      } else {
        stepAiDriver(car, dt, track, cars, raceState, settings);
      }
      stepCarPhysics(car, dt, simCtx);
    }

    if (isTtRolling) {
      const lCar = raceMgr.getLocalCar();
      if (raceState.ttRollTimer <= 0 || (lCar && lCar.lap >= 1)) {
        raceState.ttRolling = false;
        hud.showBanner('GO! ĐẠP GA VÀO FLYING LAP!', 1.5, '#00e676');
        audio.beep?.(940, 0.18);
      }
    }

    if (raceState.phase === 'racing') {
      replayMgr.recordTick(dt, raceState.raceElapsed);
      if (raceState.sessionMode === 'timetrial') {
        const lCar = raceMgr.getLocalCar();
        if (lCar) {
          if (prevLocalLap === 0 && lCar.lap >= 1) {
            ghostMgr.onLapStart(track.id, lCar);
          }
          ghostMgr.recordSample(lCar, dt);
          lCar.ttLapInvalid = ghostMgr.isLapInvalid();
          if (lCar.lap >= 1) {
            const gd = ghostMgr.getLiveDelta(lCar.lapTime, lCar.sNorm);
            if (gd !== null) lCar.lapDelta = gd;
          }
        }
      }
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
      scenery.updateAmbient?.(nowMs * 0.001, localCar);
      scenery.updateDynamicLights?.(localCar, (settings.theme === 'night' || settings.theme === 'rain') && settings.quality !== 'low');
      ghostMgr.updatePlayback(0, false, null);
      env.update(localCar, menuDt, false);
      camRig.updateShowroom(localCar, menuDt);
      audio.update(5500, 0, 0, 0, 0, false);
      vp.renderFrame(scene, camRig.camera, settings.quality);
      diag.recordFrame(menuDt, renderer, nowMs, vp.getDynamicDpr());
      return;
    }

    const clampedDt = Math.min(MAX_FRAME_DT, rawDt);

    if (replayMgr.isPlaying()) {
      const followCar = replayMgr.stepPlayback(clampedDt) || raceMgr.getLocalCar();
      const inTunnel = !!track.isInTunnel?.(followCar.sNorm);
      const isWetOrNight = settings.theme === 'night' || settings.theme === 'rain';
      const camMode = replayMgr.getCamMode();
      updateCarLodAndShadows(followCar);
      for (let i = 0; i < cars.length; i++) {
        if (cars[i].active) cars[i].updateVisuals(camMode < 3 ? camMode : 2, nowMs, cars, isWetOrNight);
      }
      scenery.updateDynamicLights?.(followCar, (isWetOrNight && settings.quality !== 'low') || inTunnel, inTunnel);
      env.update(followCar, clampedDt, inTunnel);
      if (!replayMgr.updateReplayCamera(camRig.camera, followCar, clampedDt)) camRig.update(followCar, clampedDt, false);
      vp.updateMirrors(scene, followCar, settings.quality, camMode, nowMs);
      const rSpd = replayMgr.getPlaySpeed?.() || 1;
      audio.update(
        (followCar.rpm || 6000) * Math.max(0.55, Math.min(1.4, rSpd)),
        followCar.inThrottle ?? (followCar.speed > 3 ? 0.7 : 0),
        0,
        followCar.onCurb ? 0.6 : 0,
        (followCar.speed || 0) * rSpd,
        true,
        {
          drsActive: followCar.drsActive,
          offTrack: followCar.offTrack,
          isRain: settings.theme === 'rain',
          ersActive: followCar.ersActive,
          inTunnel,
        }
      );
      audio.updateSpatialAi(followCar, cars);
      vp.renderFrame(scene, camRig.camera, settings.quality);
      diag.recordFrame(rawDt, renderer, nowMs, vp.getDynamicDpr());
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
    const droneOn = camRig.isDroneActive();
    if (droneOn) {
      const dm = input.sampleDroneMove();
      camRig.updateDrone(clampedDt, dm.right, dm.fwd, dm.up, dm.fast);
    }
    const focusObj = droneOn ? camRig.getDroneFocus() : localCar;
    const inTunnel = droneOn ? false : !!track.isInTunnel?.(localCar.sNorm);
    const isWetOrNight = settings.theme === 'night' || settings.theme === 'rain';
    const camMode = camRig.getMode();
    if (stageEl) stageEl.classList.toggle('cockpit-mode', !droneOn && camMode === 1 && raceState.phase !== 'menu');
    updateCarLodAndShadows(focusObj);
    for (let i = 0; i < cars.length; i++) {
      if (cars[i].active) cars[i].updateVisuals(droneOn ? 2 : camMode, nowMs, cars, isWetOrNight);
    }

    if (!raceState.paused || droneOn) {
      const pScale = vp.getParticleDensityScale ? vp.getParticleDensityScale(settings.quality) : 1;
      if (!droneOn && simActive && settings.theme === 'rain' && !inTunnel && localCar.speed > 18 && Math.random() < 0.45 * pScale) {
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
      if (!raceState.paused) {
        scenery.particles.update(clampedDt, camRig.camera.quaternion);
      }
      const nearPit =
        localCar.inPitLane ||
        localCar.pitState !== 'none' ||
        (track.pitBoxPt && Math.hypot(focusObj.x - track.pitBoxPt.x, focusObj.z - track.pitBoxPt.z) < 70);
      scenery.updatePitCrew(localCar.pitState === 'servicing', nowMs * 0.001, nearPit);
      scenery.updateFlagPanels?.(raceState.yellowSectors, raceState.vscActive);
      scenery.updateAmbient?.(nowMs * 0.001, focusObj);
    }
    ghostMgr.updatePlayback(
      localCar.lapTime,
      raceState.sessionMode === 'timetrial' && raceState.phase === 'racing' && localCar.lap >= 1,
      localCar,
      track
    );
    scenery.updateDynamicLights?.(focusObj, ((settings.theme === 'night' || settings.theme === 'rain') && settings.quality !== 'low') || inTunnel, inTunnel);
    env.update(focusObj, clampedDt, inTunnel);
    if (raceState.phase === 'countdown' && !raceState.paused) {
      raceState._cdSweepSec = (raceState._cdSweepSec || 0) + clampedDt;
    } else if (raceState.phase !== 'countdown') {
      raceState._cdSweepSec = 0;
    }
    if (!droneOn) {
      if (raceState.phase === 'menu') {
        camRig.updateShowroom(localCar, clampedDt);
      } else if (raceState.phase === 'countdown' && !settings.autoTestBot && raceState._cdSweepSec < 1.5 && camMode !== 1) {
        camRig.updateCountdownSweep?.(localCar, raceState._cdSweepSec, clampedDt);
      } else {
        camRig.update(localCar, clampedDt, input.state.lookBack);
      }
    }

    if (simActive && !droneOn) {
      if (localCar.onCurb && localCar.speed > 18) triggerHaptic(8);
      audio.update(localCar.rpm, localCar.inThrottle, localCar.slipRatio, localCar.onCurb ? localCar.kerbDepth || 0.5 : 0, localCar.speed, true, {
        drsActive: localCar.drsActive,
        offTrack: localCar.offTrack,
        isRain: settings.theme === 'rain',
        ersActive: localCar.ersActive,
        inTunnel,
      });
      audio.updateSpatialAi(localCar, cars);
      hud.update(localCar, raceState, raceMgr.sortedStandings, track, clampedDt, nowMs, cars, () => audio.beep(980, 0.08));
      minimap.update(cars, nowMs);
      racingLineAccum += clampedDt;
      if (racingLineAccum >= 0.1) {
        racingLineAccum = 0;
        const rlMode = settings.racingLineMode || (settings.racingLine ? 'full' : 'off');
        track.updateRacingLine(localCar, rlMode);
        const avgWear = (localCar.tireWear[0] + localCar.tireWear[1] + localCar.tireWear[2] + localCar.tireWear[3]) * 0.25;
        const needPit = localCar.inPitLane || localCar.forcePit || avgWear < 42 || localCar.frontWing < 75 || localCar.timePenalty > 0;
        track.updatePitGuideLine?.(localCar, rlMode !== 'off' && needPit);
      }
      vp.stepDynamicResolution(diag.data.fps, settings.quality, clampedDt, nowMs, (msg) => {
        hud.showBanner(msg, 3.2, '#ff9f0a');
      }, rawDt * 1000, true);
    } else {
      audio.update(5500, 0, 0, 0, 0, false);
    }

    if (!droneOn) vp.updateMirrors(scene, localCar, settings.quality, camMode, nowMs);
    vp.renderFrame(scene, camRig.camera, settings.quality);
    diag.recordFrame(rawDt, renderer, nowMs, vp.getDynamicDpr());
  }

  window.addEventListener('beforeunload', () => {
    for (let i = 0; i < cars.length; i++) cars[i].disposeVisuals?.();
    ghostMgr.dispose?.();
  });

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  console.error('APEX F1 3D bootstrap error:', err);
});
