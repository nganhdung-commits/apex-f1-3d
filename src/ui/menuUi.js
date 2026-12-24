export function createMenuUi(settings, callbacks) {
  const menuOverlay = document.getElementById('menu-overlay');
  const resultsOverlay = document.getElementById('results-overlay');
  const assetStatusEl = document.getElementById('asset-status');
  const btnResume = document.getElementById('btn-resume');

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
    callbacks.onQualityChange?.(val);
  });
  bindChipGroup('theme-chips', 'theme', (val) => {
    settings.theme = val;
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
  bindChipGroup('gearbox-chips', 'gearbox', (val) => syncGearboxUi(val));

  bindChipGroup('engine-chips', 'engine', (val) => {
    settings.enginePreset = val === 'v10' ? 'v10' : 'v6';
    callbacks.onEnginePresetChange?.(settings.enginePreset);
  });

  const bindToggle = (btnId, key, onChange) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const sync = () => {
      btn.classList.toggle('on', !!settings[key]);
      btn.textContent = settings[key] ? 'BẬT' : 'TẮT';
    };
    sync();
    btn.addEventListener('click', () => {
      settings[key] = !settings[key];
      sync();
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
    if (next === 'gyro' && needsIosGyroPrompt()) {
      // Let click event trigger iOS permission prompt inside a user click gesture
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    lastCtrlSwitchMs = performance.now();
    syncControlModeUi(next);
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

  function syncTrackUi(trackId) {
    document.querySelectorAll('#track-chips .chip').forEach((c) => c.classList.toggle('active', c.dataset.track === trackId));
  }

  function syncTrackPreview(track) {
    const canvas = document.getElementById('menu-track-preview');
    const meta = document.getElementById('menu-track-meta');
    if (meta && track) {
      meta.textContent = `${track.shortName || track.name} • ${(track.totalLength / 1000).toFixed(1)} km • ${track.type === 'street' ? 'Street' : 'Circuit'}`;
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

    // Start/finish marker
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
  }

  function syncEnginePresetUi(preset) {
    document.querySelectorAll('#engine-chips .chip').forEach((c) => c.classList.toggle('active', c.dataset.engine === preset));
  }

  function hideOverlays() {
    if (menuOverlay) menuOverlay.style.display = 'none';
    const hud = document.getElementById('hud');
    if (hud) hud.style.display = 'block';
    if (resultsOverlay) resultsOverlay.style.display = 'none';
  }

  function showMenu(canResume = false) {
    if (btnResume) btnResume.style.display = canResume ? 'inline-block' : 'none';
    if (menuOverlay) menuOverlay.style.display = 'flex';
  }

  function setAssetStatus(loaded) {
    if (!assetStatusEl) return;
    if (loaded && loaded.length > 0) {
      assetStatusEl.textContent = `Assets Loaded: ${loaded.join(', ')}`;
      assetStatusEl.style.color = '#00e676';
    } else {
      assetStatusEl.textContent = 'Assets: Procedural PBR Ready (v15.1.1 Modular + P2P)';
    }
  }

  function syncCamLabel(label) {
    if (btnCam) btnCam.textContent = label;
  }

  return {
    hideOverlays,
    showMenu,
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
  };
}
