import { TEAMS, TRACKS, getTeamById, getTodayDateSeed, makeRandomDailySeed, BIOME_LABELS } from '../config/constants.js';
import { formatLapTime } from '../race/raceRules.js';

export function createMenuUi(settings, callbacks) {
  const menuOverlay = document.getElementById('menu-overlay');
  const resultsOverlay = document.getElementById('results-overlay');
  const assetStatusEl = document.getElementById('asset-status');
  const btnResume = document.getElementById('btn-resume');
  const btnPauseDrone = document.getElementById('btn-pause-drone');

  // Showroom Hub tabs
  const shTabs = Array.from(document.querySelectorAll('.sh-tab[data-sh-tab]'));
  const shPanels = Array.from(document.querySelectorAll('.sh-tab-panel[data-sh-panel]'));
  let activeTab = 'race';

  function setActiveTab(tab) {
    const valid = ['race', 'garage', 'settings'].includes(tab) ? tab : 'race';
    activeTab = valid;
    shTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.shTab === valid));
    shPanels.forEach((panel) => panel.classList.toggle('active', panel.dataset.shPanel === valid));
    const scrollBox = document.querySelector('.sh-dock-scroll');
    if (scrollBox) scrollBox.scrollTop = 0;
  }

  shTabs.forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.shTab));
  });

  // Dynamic 12-team Garage Grid
  const teamGridEl = document.getElementById('garage-team-grid');
  const teamCardMap = new Map();
  if (teamGridEl) {
    teamGridEl.innerHTML = '';
    for (const team of TEAMS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'garage-team-card';
      card.dataset.teamId = team.id;
      const pacePct = Math.max(70, Math.min(100, Math.round(80 + (team.skill - 0.95) * 300)));
      const num = team.livery?.num || '01';
      card.innerHTML =
        `<span class="gt-bar" style="background:${team.css}"></span>` +
        `<span class="gt-info">` +
        `<span class="gt-name">${team.name}</span>` +
        `<span class="gt-meta">#${num} • ${team.livery?.code || team.driver}</span>` +
        `<span class="gt-pace"><span class="gt-pace-fill" style="width:${pacePct}%;background:${team.css}"></span></span>` +
        `</span>`;
      card.addEventListener('click', () => {
        callbacks.onSelectTeam?.(team.id);
      });
      teamGridEl.appendChild(card);
      teamCardMap.set(team.id, card);
    }
  }

  // Profile inputs in Garage
  const nameInput = document.getElementById('sh-driver-name');
  const codeInput = document.getElementById('sh-driver-code');
  const numInput = document.getElementById('sh-driver-num');

  nameInput?.addEventListener('change', () => {
    const val = (nameInput.value || '').trim().slice(0, 14) || 'YOU';
    nameInput.value = val;
    callbacks.onProfileChange?.({ driverName: val });
  });
  codeInput?.addEventListener('change', () => {
    const val = (codeInput.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'YOU';
    codeInput.value = val;
    callbacks.onProfileChange?.({ driverCode: val });
  });
  numInput?.addEventListener('change', () => {
    const raw = (numInput.value || '').replace(/[^0-9]/g, '').slice(0, 2);
    const val = (raw || '01').padStart(2, '0');
    numInput.value = val;
    callbacks.onProfileChange?.({ driverNumber: val });
  });

  // Save Backup Export / Import
  const backupMsgEl = document.getElementById('sh-backup-msg');
  function showBackupMsg(text, ok = true) {
    if (!backupMsgEl) return;
    backupMsgEl.textContent = text;
    backupMsgEl.style.color = ok ? '#4ade80' : '#f87171';
    backupMsgEl.style.display = 'block';
    clearTimeout(backupMsgEl._tid);
    backupMsgEl._tid = setTimeout(() => {
      backupMsgEl.style.display = 'none';
    }, 3500);
  }

  document.getElementById('btn-save-export')?.addEventListener('click', async () => {
    const code = callbacks.onExportSave?.();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      showBackupMsg('Đã sao chép mã sao lưu vào bộ nhớ tạm!', true);
    } catch {
      window.prompt('Sao chép mã lưu trữ của bạn:', code);
      showBackupMsg('Đã xuất mã sao lưu.', true);
    }
  });

  document.getElementById('btn-save-import')?.addEventListener('click', () => {
    const code = window.prompt('Dán mã sao lưu (bắt đầu bằng APEX16:):');
    if (!code) return;
    const res = callbacks.onImportSave?.(code);
    if (res?.ok) {
      showBackupMsg('Đã khôi phục dữ liệu thành công!', true);
    } else {
      showBackupMsg(res?.error || 'Mã sao lưu không hợp lệ.', false);
    }
  });

  const bindChipGroup = (containerId, dataKey, onSelect) => {
    const el = document.getElementById(containerId);
    if (!el) return;
    const chips = Array.from(el.querySelectorAll('.chip'));
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        chips.forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        onSelect(chip.dataset[dataKey]);
      });
    });
  };

  bindChipGroup('track-chips', 'track', (val) => {
    settings.trackId = val;
    callbacks.onSettingChanged?.('trackId', val);
    callbacks.onTrackChange?.(val);
  });
  bindChipGroup('laps-chips', 'laps', (val) => {
    settings.totalLaps = Number(val) || 5;
    callbacks.onSettingChanged?.('totalLaps', settings.totalLaps);
  });
  bindChipGroup('compound-chips', 'compound', (val) => {
    settings.compound = val;
    callbacks.onSettingChanged?.('compound', val);
  });
  bindChipGroup('session-chips', 'session', (val) => {
    settings.sessionMode = val;
    callbacks.onSettingChanged?.('sessionMode', val);
  });
  bindChipGroup('grid-chips', 'cars', (val) => {
    settings.carCount = Number(val) || 10;
    callbacks.onSettingChanged?.('carCount', settings.carCount);
  });
  bindChipGroup('diff-chips', 'diff', (val) => {
    settings.aiDifficulty = val || 'pro';
    callbacks.onSettingChanged?.('aiDifficulty', settings.aiDifficulty);
  });
  bindChipGroup('quality-chips', 'quality', (val) => {
    settings.quality = val;
    callbacks.onSettingChanged?.('quality', val);
    callbacks.onQualityChange?.(val);
  });
  bindChipGroup('theme-chips', 'theme', (val) => {
    settings.theme = val;
    if (lastPreviewTrack?.id === 'daily') updateTrackMetaText(lastPreviewTrack);
    callbacks.onSettingChanged?.('theme', val);
    callbacks.onThemeChange?.(val);
  });

  const ctrlModes = ['slider', 'buttons', 'gyro'];
  const ctrlLabels = { slider: 'TRƯỢT', buttons: 'NÚT', gyro: 'GYRO' };
  const btnCtrl = document.getElementById('btn-ctrl');
  const ctrlChips = document.getElementById('ctrl-chips');

  function syncControlModeUi(mode) {
    settings.controlMode = mode;
    if (btnCtrl) btnCtrl.textContent = ctrlLabels[mode] || 'TRƯỢT';
    if (ctrlChips) {
      ctrlChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.ctrl === mode));
    }
    callbacks.onControlModeChange?.(mode);
  }

  bindChipGroup('ctrl-chips', 'ctrl', async (val) => {
    const prevMode = settings.controlMode || 'slider';
    if (val === 'gyro') {
      const perm = await callbacks.onRequestGyroPermission?.();
      if (perm === 'denied') {
        syncControlModeUi(prevMode);
        callbacks.onGyroDenied?.();
        return;
      }
    }
    syncControlModeUi(val);
    callbacks.onSettingChanged?.('controlMode', val);
  });

  const btnShiftUp = document.getElementById('btn-shift-up');
  const btnShiftDown = document.getElementById('btn-shift-down');
  function syncGearboxUi(mode) {
    settings.gearbox = mode === 'manual' ? 'manual' : 'auto';
    const show = settings.gearbox === 'manual';
    if (btnShiftUp) btnShiftUp.style.display = show ? 'inline-flex' : 'none';
    if (btnShiftDown) btnShiftDown.style.display = show ? 'inline-flex' : 'none';
    document.getElementById('gearbox-chips')?.querySelectorAll('.chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.gearbox === settings.gearbox);
    });
    callbacks.onGearboxChange?.(settings.gearbox);
  }
  bindChipGroup('gearbox-chips', 'gearbox', (val) => {
    syncGearboxUi(val);
    callbacks.onSettingChanged?.('gearbox', settings.gearbox);
  });

  bindChipGroup('engine-chips', 'engine', (val) => {
    settings.enginePreset = val === 'v10' ? 'v10' : 'v6';
    callbacks.onSettingChanged?.('enginePreset', settings.enginePreset);
    callbacks.onEnginePresetChange?.(settings.enginePreset);
  });

  const toggleSyncFns = [];
  const bindToggle = (btnId, key, onChange) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const sync = () => {
      btn.classList.toggle('on', !!settings[key]);
      btn.textContent = settings[key] ? 'BẬT' : 'TẮT';
    };
    sync();
    toggleSyncFns.push(sync);
    btn.addEventListener('click', () => {
      settings[key] = !settings[key];
      sync();
      callbacks.onSettingChanged?.(key, settings[key]);
      onChange?.(settings[key]);
    });
  };

  bindToggle('tog-line', 'racingLine', (v) => callbacks.onRacingLineToggle?.(v));
  bindToggle('tog-abs', 'abs');
  bindToggle('tog-tc', 'tc');
  bindToggle('tog-ba', 'brakeAssist');
  bindToggle('tog-haptics', 'haptics');
  bindToggle('tog-radio', 'radioEnabled', (v) => callbacks.onRadioToggle?.(v));

  const btnStartRace = document.getElementById('btn-start-race');
  const btnStartBot = document.getElementById('btn-start-bot');
  document.getElementById('btn-open-online')?.addEventListener('click', () => callbacks.onOpenOnline?.());
  document.getElementById('btn-edit-hud')?.addEventListener('click', () => callbacks.onOpenHudEditor?.());

  const btnResMenu = document.getElementById('btn-res-menu');
  const btnResRestart = document.getElementById('btn-res-restart');
  const btnStartMainRace = document.getElementById('btn-start-main-race');

  btnResume?.addEventListener('click', () => {
    hideOverlays();
    callbacks.onResumeRace?.();
  });

  btnPauseDrone?.addEventListener('click', () => {
    hideOverlays();
    callbacks.onOpenDroneFromPause?.();
  });

  btnStartRace?.addEventListener('click', () => {
    settings.autoTestBot = false;
    syncBotButton();
    hideOverlays();
    callbacks.onStartRace?.(false);
  });

  btnStartBot?.addEventListener('click', () => {
    settings.autoTestBot = true;
    syncBotButton();
    hideOverlays();
    callbacks.onStartRace?.(true);
  });

  btnResMenu?.addEventListener('click', () => {
    if (resultsOverlay) resultsOverlay.style.display = 'none';
    showMenu(false);
  });

  btnResRestart?.addEventListener('click', () => {
    hideOverlays();
    callbacks.onStartRace?.(settings.autoTestBot);
  });

  btnStartMainRace?.addEventListener('click', () => {
    hideOverlays();
    callbacks.onStartMainRaceFromQuali?.();
  });

  const btnCam = document.getElementById('btn-cam');
  const btnBot = document.getElementById('btn-bot');
  const btnDiag = document.getElementById('btn-diag');
  const btnSfx = document.getElementById('btn-sfx');
  const btnMenu = document.getElementById('btn-menu');
  const btnErs = document.getElementById('btn-ers');
  const btnDrs = document.getElementById('btn-drs');

  btnCam?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const label = callbacks.onCycleCamera?.();
    if (label && btnCam) btnCam.textContent = label;
  });

  const needsIosGyroPrompt = () =>
    !callbacks.hasGyroPermission?.() &&
    ((typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') ||
      (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function'));

  let lastCtrlSwitchMs = 0;
  btnCtrl?.addEventListener('pointerdown', (ev) => {
    const prevMode = settings.controlMode || 'slider';
    const next = ctrlModes[(ctrlModes.indexOf(prevMode) + 1) % ctrlModes.length];
    if (next === 'gyro' && needsIosGyroPrompt()) return;
    ev.preventDefault();
    ev.stopPropagation();
    lastCtrlSwitchMs = performance.now();
    syncControlModeUi(next);
    callbacks.onSettingChanged?.('controlMode', next);
  });

  btnCtrl?.addEventListener('click', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (performance.now() - lastCtrlSwitchMs < 300) return;
    const prevMode = settings.controlMode || 'slider';
    const next = ctrlModes[(ctrlModes.indexOf(prevMode) + 1) % ctrlModes.length];
    if (next === 'gyro' && needsIosGyroPrompt()) {
      const perm = await callbacks.onRequestGyroPermission?.();
      if (perm === 'denied') {
        callbacks.onGyroDenied?.();
        return;
      }
    }
    lastCtrlSwitchMs = performance.now();
    syncControlModeUi(next);
    callbacks.onSettingChanged?.('controlMode', next);
  });

  document.getElementById('btn-gyro-cal')?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    callbacks.onCalibrateGyro?.();
  });

  btnShiftUp?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    callbacks.onShiftUp?.();
  });

  btnShiftDown?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    callbacks.onShiftDown?.();
  });

  function syncBotButton() {
    if (btnBot) {
      btnBot.classList.toggle('on', !!settings.autoTestBot);
      btnBot.textContent = settings.autoTestBot ? 'BẬT' : 'TẮT';
    }
  }

  btnBot?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    callbacks.onToggleBot?.();
    syncBotButton();
  });

  btnDiag?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const on = callbacks.onToggleDiag?.();
    if (btnDiag) {
      btnDiag.classList.toggle('on', !!on);
      btnDiag.textContent = on ? 'BẬT' : 'TẮT';
    }
  });

  btnSfx?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const muted = callbacks.onToggleAudio?.();
    if (btnSfx) btnSfx.textContent = muted ? 'MUTE' : 'SFX';
  });

  btnMenu?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    callbacks.onMenu?.();
  });

  btnErs?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    callbacks.onToggleErs?.();
  });

  btnDrs?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    callbacks.onToggleDrs?.();
  });

  const dailySeedActionsEl = document.getElementById('daily-seed-actions');
  const btnDailyToday = document.getElementById('btn-daily-today');
  const btnDailyRandom = document.getElementById('btn-daily-random');
  let lastPreviewTrack = null;

  const themeLabels = {
    sunset: 'Hoàng hôn',
    day: 'Ban ngày',
    night: 'Đua Đêm',
    rain: 'Trời Mưa',
  };

  function updateTrackMetaText(track) {
    const meta = document.getElementById('menu-track-meta');
    if (!meta || !track) return;
    if (track.id === 'daily') {
      const bLbl = track.dailyBiomeLabel || BIOME_LABELS[track.dailyBiome] || track.dailyBiome || 'Daily';
      const sLbl =
        track.dailyStyle === 'street' ? 'Đường phố' : track.dailyStyle === 'hybrid' ? 'Hybrid' : 'GP';
      const tLbl = themeLabels[settings.theme] || settings.theme;
      meta.textContent = `${sLbl} • ${track.dailyTopo || 'Circuit'} • ${bLbl} • ${(track.totalLength / 1000).toFixed(2)} km • ${tLbl} [${track.dailySeed || ''}]`;
    } else {
      meta.textContent = `${track.name} • ${(track.totalLength / 1000).toFixed(2)} km • ${track.type === 'street' ? 'Đường phố' : 'Trường đua'}`;
    }
  }

  btnDailyToday?.addEventListener('click', (ev) => {
    ev.preventDefault();
    callbacks.onDailySeedChange?.(getTodayDateSeed());
  });

  btnDailyRandom?.addEventListener('click', (ev) => {
    ev.preventDefault();
    callbacks.onDailySeedChange?.(makeRandomDailySeed(TRACKS.daily?.dailySeed || ''));
  });

  function syncTrackUi(trackId) {
    document.querySelectorAll('#track-chips .chip').forEach((c) => c.classList.toggle('active', c.dataset.track === trackId));
    if (dailySeedActionsEl) {
      dailySeedActionsEl.style.display = trackId === 'daily' ? 'flex' : 'none';
    }
  }

  function syncTrackPreview(track) {
    lastPreviewTrack = track || null;
    const canvas = document.getElementById('menu-track-preview');
    if (track) {
      updateTrackMetaText(track);
      if (dailySeedActionsEl) {
        dailySeedActionsEl.style.display = track.id === 'daily' ? 'flex' : 'none';
      }
      if (btnDailyToday && track.id === 'daily') {
        btnDailyToday.classList.toggle('active', track.dailySeed === getTodayDateSeed());
      }
    }
    if (!canvas || !track || !track.points || track.points.length < 4) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const b = track.bounds;
    const spanX = Math.max(1, b.maxX - b.minX);
    const spanZ = Math.max(1, b.maxZ - b.minZ);
    const pad = 8;
    const sc = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const ox = (w - spanX * sc) * 0.5 - b.minX * sc;
    const oz = (h - spanZ * sc) * 0.5 - b.minZ * sc;

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const pts = track.points;
    for (let i = 0; i < pts.length; i += 2) {
      const px = pts[i].x * sc + ox;
      const py = pts[i].z * sc + oz;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(pts[0].x * sc + ox, pts[0].z * sc + oz, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function syncLapsUi(laps) {
    document.querySelectorAll('#laps-chips .chip').forEach((c) => c.classList.toggle('active', Number(c.dataset.laps) === Number(laps)));
  }

  function syncThemeUi(theme) {
    document.querySelectorAll('#theme-chips .chip').forEach((c) => c.classList.toggle('active', c.dataset.theme === theme));
    if (lastPreviewTrack?.id === 'daily') updateTrackMetaText(lastPreviewTrack);
  }

  function syncEnginePresetUi(preset) {
    document.querySelectorAll('#engine-chips .chip').forEach((c) => c.classList.toggle('active', c.dataset.engine === preset));
  }

  function syncAllSettingsUi(cfg, profile) {
    syncTrackUi(cfg.trackId);
    syncLapsUi(cfg.totalLaps);
    document.querySelectorAll('#compound-chips .chip').forEach((c) => c.classList.toggle('active', c.dataset.compound === cfg.compound));
    document.querySelectorAll('#session-chips .chip').forEach((c) => c.classList.toggle('active', c.dataset.session === cfg.sessionMode));
    document.querySelectorAll('#grid-chips .chip').forEach((c) => c.classList.toggle('active', Number(c.dataset.cars) === Number(cfg.carCount)));
    document.querySelectorAll('#diff-chips .chip').forEach((c) => c.classList.toggle('active', c.dataset.diff === cfg.aiDifficulty));
    document.querySelectorAll('#quality-chips .chip').forEach((c) => c.classList.toggle('active', c.dataset.quality === cfg.quality));
    syncThemeUi(cfg.theme);
    if (btnCtrl) btnCtrl.textContent = ctrlLabels[cfg.controlMode] || 'TRƯỢT';
    if (ctrlChips) ctrlChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.ctrl === cfg.controlMode));
    const showShift = cfg.gearbox === 'manual';
    if (btnShiftUp) btnShiftUp.style.display = showShift ? 'inline-flex' : 'none';
    if (btnShiftDown) btnShiftDown.style.display = showShift ? 'inline-flex' : 'none';
    document.getElementById('gearbox-chips')?.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.gearbox === cfg.gearbox));
    syncEnginePresetUi(cfg.enginePreset);
    toggleSyncFns.forEach((fn) => fn());
    if (profile) syncProfileInputs(profile);
  }

  function syncProfileInputs(profile) {
    if (nameInput && document.activeElement !== nameInput) nameInput.value = profile.driverName || 'YOU';
    if (codeInput && document.activeElement !== codeInput) codeInput.value = profile.driverCode || 'YOU';
    if (numInput && document.activeElement !== numInput) numInput.value = profile.driverNumber || '01';
    teamCardMap.forEach((el, tid) => el.classList.toggle('active', tid === profile.teamId));
  }

  function syncShowroomInfo(track, profile, trackRecord, stats, allRecords = {}) {
    const team = getTeamById(profile?.teamId);
    const barEl = document.getElementById('sh-team-bar');
    const nameEl = document.getElementById('sh-team-name');
    const badgeEl = document.getElementById('sh-driver-badge');
    const pbEl = document.getElementById('sh-track-pb');
    const secEl = document.getElementById('sh-track-sectors');
    const statsEl = document.getElementById('sh-career-stats');
    const recListEl = document.getElementById('garage-records-list');

    if (barEl) barEl.style.background = team.css;
    if (nameEl) nameEl.textContent = team.name;
    if (badgeEl) badgeEl.textContent = `#${profile?.driverNumber || team.livery?.num || '01'} • ${profile?.driverName || 'YOU'}`;

    if (pbEl) {
      pbEl.textContent = trackRecord?.bestLapSec > 0 ? formatLapTime(trackRecord.bestLapSec) : 'CHƯA CÓ PB';
    }
    if (secEl) {
      const secs = trackRecord?.bestSectors || [0, 0, 0];
      secEl.innerHTML = secs
        .map((v, i) => `<span>S${i + 1} ${v > 0 ? v.toFixed(1) + 's' : '--.-'}</span>`)
        .join('');
    }
    if (statsEl && stats) {
      statsEl.textContent = `${stats.wins || 0} THẮNG • ${stats.podiums || 0} PODIUM • ${Math.round(stats.totalKm || 0)} KM`;
    }

    if (recListEl) {
      recListEl.innerHTML = Object.keys(TRACKS)
        .map((tid) => {
          const tCfg = TRACKS[tid];
          const rec =
            tid === 'daily'
              ? allRecords[`daily:${TRACKS.daily?.dailySeed || ''}`] || allRecords.daily
              : tid === 'interlagos'
                ? allRecords['interlagos:v17.5']
                : allRecords[tid];
          const pbStr = rec?.bestLapSec > 0 ? formatLapTime(rec.bestLapSec) : '--:--.---';
          const tTeam = rec?.teamId ? getTeamById(rec.teamId) : null;
          return (
            `<div class="gr-row">` +
            `<span class="gr-track">${tCfg.shortName || tCfg.name}</span>` +
            `<span class="gr-pb">${pbStr}${tTeam ? ` <em>${tTeam.livery?.code || ''}</em>` : ''}</span>` +
            `</div>`
          );
        })
        .join('');
    }

    if (profile) syncProfileInputs(profile);
  }

  function hideOverlays() {
    if (menuOverlay) menuOverlay.style.display = 'none';
    const hud = document.getElementById('hud');
    if (hud) hud.style.display = 'block';
    if (resultsOverlay) resultsOverlay.style.display = 'none';
  }

  function showMenu(canResume = false) {
    if (btnResume) btnResume.style.display = canResume ? 'inline-flex' : 'none';
    if (btnPauseDrone) btnPauseDrone.style.display = canResume ? 'inline-flex' : 'none';
    if (menuOverlay) menuOverlay.style.display = 'flex';
  }

  function setAssetStatus(loaded) {
    if (!assetStatusEl) return;
    if (loaded && loaded.length > 0) {
      assetStatusEl.textContent = `Assets Loaded: ${loaded.join(', ')}`;
      assetStatusEl.style.color = '#00e676';
    } else {
      const appVer = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '17.5.0';
      assetStatusEl.textContent = `Assets: Procedural PBR Ready (v${appVer})`;
    }
  }

  function syncCamLabel(label) {
    if (btnCam) btnCam.textContent = label;
  }

  return {
    hideOverlays,
    showMenu,
    setActiveTab,
    getActiveTab: () => activeTab,
    setAssetStatus,
    syncBotButton,
    syncCamLabel,
    syncControlModeUi,
    syncGearboxUi,
    syncEnginePresetUi,
    syncTrackUi,
    syncTrackPreview,
    syncLapsUi,
    syncThemeUi,
    syncAllSettingsUi,
    syncShowroomInfo,
    syncProfileInputs,
  };
}
