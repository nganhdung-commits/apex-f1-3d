export function createInputManager(callbacks) {
  const keys = Object.create(null);
  const state = {
    throttle: 0,
    brake: 0,
    steer: 0,
    touchThrottle: 0,
    touchBrake: 0,
    touchSteer: 0,
    btnSteerL: false,
    btnSteerR: false,
    gyroSteer: 0,
    gyroZero: 0,
    gyroCalibrated: false,
    touchLookBack: false,
    lookBack: false,
    controlMode: 'slider',
  };

  let lastRawGyro = 0;
  const prevGpButtons = new Array(16).fill(false);

  function isTypingTarget() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  let droneMode = false;
  let droneHooks = null;
  const droneMoveOut = { right: 0, fwd: 0, up: 0, fast: false };

  window.addEventListener('keydown', (ev) => {
    if (isTypingTarget()) return;
    keys[ev.code] = true;
    if (ev.repeat) return;
    if (droneMode) {
      if (ev.code === 'Escape') droneHooks?.onExit?.();
      else if (ev.code === 'KeyH') droneHooks?.onToggleHud?.();
      return;
    }
    if (ev.code === 'KeyE') callbacks.onToggleErs?.();
    else if (ev.code === 'KeyR') callbacks.onToggleDrs?.();
    else if (ev.code === 'KeyL') callbacks.onTogglePitLimiter?.();
    else if (ev.code === 'KeyC') callbacks.onCycleCamera?.();
    else if (ev.code === 'KeyT') callbacks.onToggleBot?.();
    else if (ev.code === 'KeyQ' || ev.code === 'ShiftRight') callbacks.onShiftUp?.();
    else if (ev.code === 'KeyZ' || ev.code === 'ControlRight') callbacks.onShiftDown?.();
    else if (ev.code === 'Digit1') callbacks.onSelectTire?.('soft');
    else if (ev.code === 'Digit2') callbacks.onSelectTire?.('medium');
    else if (ev.code === 'Digit3') callbacks.onSelectTire?.('hard');
    else if (ev.code === 'Digit4') callbacks.onSelectTire?.('inter');
    else if (ev.code === 'Digit5') callbacks.onSelectTire?.('wet');
    else if (ev.code === 'Escape') callbacks.onMenu?.();
  });

  window.addEventListener('keyup', (ev) => {
    if (isTypingTarget()) return;
    keys[ev.code] = false;
  });

  const buttonHolders = [];
  let sliderPtrId = null;
  const sliderPad = document.getElementById('steer-slider-pad');
  const sliderKnob = document.getElementById('steer-knob');
  const stageEl = document.getElementById('stage');

  const clearSlider = (ptrId = null) => {
    if (ptrId === null || ptrId === sliderPtrId) {
      sliderPtrId = null;
      state.touchSteer = 0;
      if (sliderKnob) sliderKnob.style.left = '50%';
    }
  };

  if (sliderPad && sliderKnob) {
    const updateSlider = (clientX, clientY) => {
      const rect = sliderPad.getBoundingClientRect();
      const t = stageEl?.classList.contains('force-landscape')
        ? (clientY - rect.top) / Math.max(1, rect.height)
        : (clientX - rect.left) / Math.max(1, rect.width);
      const raw = Math.max(-1, Math.min(1, t * 2 - 1));
      // Non-linear progressive steering curve for fine center precision
      state.touchSteer = Math.sign(raw) * Math.pow(Math.abs(raw), 1.6);
      sliderKnob.style.left = `${50 + raw * 38}%`;
    };

    sliderPad.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      sliderPtrId = ev.pointerId;
      try {
        sliderPad.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore
      }
      updateSlider(ev.clientX, ev.clientY);
    });

    sliderPad.addEventListener('pointermove', (ev) => {
      if (ev.pointerId === sliderPtrId) {
        ev.preventDefault();
        updateSlider(ev.clientX, ev.clientY);
      }
    });

    const endSlider = (ev) => clearSlider(ev.pointerId);
    sliderPad.addEventListener('pointerup', endSlider);
    sliderPad.addEventListener('pointercancel', endSlider);
    sliderPad.addEventListener('lostpointercapture', endSlider);
  }

  const bindHoldButton = (id, onState) => {
    const el = document.getElementById(id);
    if (!el) return;
    const ptrs = new Set();
    buttonHolders.push({ id, el, ptrs, onState });

    el.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      ptrs.add(ev.pointerId);
      try {
        el.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore
      }
      el.classList.add('pressed');
      onState(true);
    });

    const release = (ev) => {
      if (ptrs.has(ev.pointerId)) {
        ptrs.delete(ev.pointerId);
        if (ptrs.size === 0) {
          el.classList.remove('pressed');
          onState(false);
        }
      }
    };

    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  };

  bindHoldButton('btn-steer-l', (down) => {
    state.btnSteerL = down;
  });
  bindHoldButton('btn-steer-r', (down) => {
    state.btnSteerR = down;
  });
  bindHoldButton('btn-gas', (down) => {
    state.touchThrottle = down ? 1 : 0;
  });
  bindHoldButton('btn-brake', (down) => {
    state.touchBrake = down ? 1 : 0;
  });
  bindHoldButton('btn-look-back', (down) => {
    state.touchLookBack = down;
  });

  const blockDefault = (ev) => {
    if (ev.cancelable) ev.preventDefault();
  };

  [
    'stage',
    'controls-left',
    'controls-right',
    'steer-slider-pad',
    'btn-steer-l',
    'btn-steer-r',
    'btn-gas',
    'btn-brake',
    'btn-ers',
    'btn-drs',
    'btn-look-back',
    'btn-shift-up',
    'btn-shift-down',
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (id !== 'stage') {
      el.addEventListener('touchstart', blockDefault, { passive: false });
      el.addEventListener('touchmove', blockDefault, { passive: false });
    }
    el.addEventListener('contextmenu', blockDefault);
    el.addEventListener('selectstart', blockDefault);
    el.addEventListener('gesturestart', blockDefault, { passive: false });
    el.addEventListener('gesturechange', blockDefault, { passive: false });
  });

  const glCanvas = document.getElementById('gl-canvas');
  const dronePtrs = new Map();
  let lastPinchDist = 0;
  let lastMidX = 0;
  let lastMidY = 0;

  function toStageDelta(dx, dy) {
    if (stageEl?.classList.contains('force-landscape')) {
      return { dx: dy, dy: -dx };
    }
    return { dx, dy };
  }

  function clearDronePointers() {
    dronePtrs.clear();
    lastPinchDist = 0;
  }

  if (glCanvas) {
    glCanvas.addEventListener('touchstart', blockDefault, { passive: false });
    glCanvas.addEventListener('touchmove', blockDefault, { passive: false });
    glCanvas.addEventListener('contextmenu', blockDefault);

    glCanvas.addEventListener('pointerdown', (ev) => {
      if (!droneMode || !droneHooks) return;
      ev.preventDefault();
      try {
        glCanvas.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore
      }
      dronePtrs.set(ev.pointerId, {
        x: ev.clientX,
        y: ev.clientY,
        button: ev.button,
        shift: ev.shiftKey,
      });
      if (dronePtrs.size === 2) {
        const it = dronePtrs.values();
        const a = it.next().value;
        const b = it.next().value;
        lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
        lastMidX = (a.x + b.x) * 0.5;
        lastMidY = (a.y + b.y) * 0.5;
      }
    });

    glCanvas.addEventListener('pointermove', (ev) => {
      if (!droneMode || !droneHooks || !dronePtrs.has(ev.pointerId)) return;
      ev.preventDefault();
      const prev = dronePtrs.get(ev.pointerId);
      const rawDx = ev.clientX - prev.x;
      const rawDy = ev.clientY - prev.y;
      prev.x = ev.clientX;
      prev.y = ev.clientY;
      prev.shift = ev.shiftKey;

      if (dronePtrs.size >= 2) {
        const it = dronePtrs.values();
        const a = it.next().value;
        const b = it.next().value;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const midX = (a.x + b.x) * 0.5;
        const midY = (a.y + b.y) * 0.5;
        if (lastPinchDist > 8 && dist > 8) {
          droneHooks.onZoom?.(lastPinchDist / dist);
        }
        const md = toStageDelta(midX - lastMidX, midY - lastMidY);
        const panScale = (droneHooks.getDist?.() || 50) * 0.0022;
        droneHooks.onPan?.(-md.dx * panScale, md.dy * panScale, 0);
        lastPinchDist = dist;
        lastMidX = midX;
        lastMidY = midY;
        return;
      }

      const d = toStageDelta(rawDx, rawDy);
      if (prev.button === 2 || prev.button === 1 || ev.buttons === 2 || ev.buttons === 4 || prev.shift) {
        const panScale = (droneHooks.getDist?.() || 50) * 0.0022;
        droneHooks.onPan?.(-d.dx * panScale, d.dy * panScale, 0);
      } else {
        droneHooks.onOrbit?.(d.dx * 0.0065, d.dy * 0.0055);
      }
    });

    const endDronePtr = (ev) => {
      if (!dronePtrs.has(ev.pointerId)) return;
      dronePtrs.delete(ev.pointerId);
      if (dronePtrs.size < 2) lastPinchDist = 0;
    };
    glCanvas.addEventListener('pointerup', endDronePtr);
    glCanvas.addEventListener('pointercancel', endDronePtr);
    glCanvas.addEventListener('lostpointercapture', endDronePtr);

    glCanvas.addEventListener(
      'wheel',
      (ev) => {
        if (!droneMode || !droneHooks) return;
        ev.preventDefault();
        const factor = ev.deltaY > 0 ? 1.12 : 0.89;
        droneHooks.onZoom?.(factor);
      },
      { passive: false }
    );
  }

  function resetTouch() {
    clearDronePointers();
    clearSlider(null);
    for (let i = 0; i < buttonHolders.length; i++) {
      const h = buttonHolders[i];
      h.ptrs.clear();
      h.el.classList.remove('pressed');
      h.onState(false);
    }
    state.touchThrottle = 0;
    state.touchBrake = 0;
    state.touchSteer = 0;
    state.btnSteerL = false;
    state.btnSteerR = false;
    state.touchLookBack = false;
    if (sliderKnob) sliderKnob.style.left = '50%';
  }

  const onGlobalPointerUp = (ev) => {
    clearSlider(ev.pointerId);
    for (let i = 0; i < buttonHolders.length; i++) {
      const h = buttonHolders[i];
      if (h.ptrs.has(ev.pointerId)) {
        h.ptrs.delete(ev.pointerId);
        if (h.ptrs.size === 0) {
          h.el.classList.remove('pressed');
          h.onState(false);
        }
      }
    }
  };

  window.addEventListener('pointerup', onGlobalPointerUp);
  window.addEventListener('pointercancel', onGlobalPointerUp);
  window.addEventListener('blur', resetTouch);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetTouch();
  });

  const onTouchEnd = (ev) => {
    if (!ev.touches || ev.touches.length === 0) resetTouch();
  };
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchEnd, { passive: true });

  function getScreenAngle() {
    if (typeof window.screen?.orientation?.angle === 'number') return window.screen.orientation.angle;
    if (typeof window.orientation === 'number') return window.orientation;
    return 0;
  }

  const tiltBar = document.getElementById('tilt-bar');
  const DEG_TO_RAD = Math.PI / 180;
  const GYRO_FULL_LOCK_RAD = 32 * DEG_TO_RAD;
  const GYRO_ALPHA = 0.22;
  let filteredTiltRad = 0;
  let gyroPermGranted = false;

  function onDeviceMotion(ev) {
    const g = ev.accelerationIncludingGravity;
    if (!g || g.x == null || g.y == null || g.z == null) return;
    const ax = g.x;
    const ay = g.y;
    const az = g.z;
    const angle = getScreenAngle();
    const isForceLand = !!stageEl?.classList.contains('force-landscape');

    // Determine lateral, forward, and up gravity components for current orientation
    let gLat = 0;
    let gFwd = 0;
    let gUp = az;
    if (angle === 90) {
      gLat = ay;
      gFwd = -ax;
    } else if (angle === -90 || angle === 270) {
      gLat = -ay;
      gFwd = ax;
    } else if (angle === 180) {
      gLat = -ax;
      gFwd = -ay;
    } else if (isForceLand) {
      // Portrait locked screen rotated 90deg clockwise into virtual landscape
      gLat = -ay;
      gFwd = ax;
    } else {
      gLat = ax;
      gFwd = ay;
    }

    const tiltRad = Math.atan2(gLat, Math.hypot(gFwd, gUp));
    if (!Number.isFinite(tiltRad)) return;
    filteredTiltRad += (tiltRad - filteredTiltRad) * GYRO_ALPHA;
    lastRawGyro = filteredTiltRad;

    if (state.controlMode !== 'gyro') return;
    if (!state.gyroCalibrated) {
      state.gyroZero = filteredTiltRad;
      state.gyroCalibrated = true;
    }

    const rel = filteredTiltRad - state.gyroZero;
    const norm = Math.max(-1, Math.min(1, rel / GYRO_FULL_LOCK_RAD));
    const dz = Math.abs(norm) < 0.06 ? 0 : (norm - Math.sign(norm) * 0.06) / 0.94;
    state.gyroSteer = Math.sign(dz) * Math.pow(Math.abs(dz), 1.25);
    if (tiltBar) {
      tiltBar.style.left = `${50 + state.gyroSteer * 42}%`;
    }
  }

  window.addEventListener('devicemotion', onDeviceMotion, { passive: true });

  window.addEventListener('orientationchange', () => {
    state.gyroCalibrated = false;
  });

  async function requestGyroPermission() {
    if (gyroPermGranted) return 'granted';
    const hasMotionReq = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
    const hasOrientReq = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
    if (!hasMotionReq && !hasOrientReq) {
      gyroPermGranted = true;
      return 'granted';
    }
    try {
      const checks = [];
      if (hasMotionReq) checks.push(DeviceMotionEvent.requestPermission());
      if (hasOrientReq) checks.push(DeviceOrientationEvent.requestPermission());
      const results = await Promise.allSettled(checks);
      const granted = results.some((r) => r.status === 'fulfilled' && r.value === 'granted');
      if (granted) {
        gyroPermGranted = true;
        return 'granted';
      }
      return 'denied';
    } catch {
      return 'denied';
    }
  }

  function hasGyroPermission() {
    return gyroPermGranted;
  }

  function calibrateGyro() {
    state.gyroZero = lastRawGyro;
    state.gyroCalibrated = true;
    state.gyroSteer = 0;
    if (tiltBar) tiltBar.style.left = '50%';
  }

  function setControlMode(mode) {
    state.controlMode = mode;
    if (mode === 'gyro') {
      calibrateGyro();
    }
    const sPad = document.getElementById('steer-slider-pad');
    const bPad = document.getElementById('steer-buttons-pad');
    const gyroRow = document.getElementById('gyro-row');
    const tInd = document.getElementById('tilt-indicator');
    const calBtn = document.getElementById('btn-gyro-cal');
    if (sPad) sPad.style.display = mode === 'slider' ? 'flex' : 'none';
    if (bPad) bPad.style.display = mode === 'buttons' ? 'flex' : 'none';
    if (gyroRow) gyroRow.style.display = mode === 'gyro' ? 'flex' : 'none';
    if (tInd) tInd.style.display = mode === 'gyro' ? 'block' : 'none';
    if (calBtn) calBtn.style.display = mode === 'gyro' ? 'inline-flex' : 'none';
  }

  function getActivePointerCount() {
    let count = sliderPtrId !== null ? 1 : 0;
    for (let i = 0; i < buttonHolders.length; i++) {
      count += buttonHolders[i].ptrs.size;
    }
    return count;
  }

  function auditTouchState() {
    const gas = buttonHolders.find((h) => h.id === 'btn-gas');
    const brk = buttonHolders.find((h) => h.id === 'btn-brake');
    if (gas) {
      gas.ptrs.add(9901);
      gas.el.classList.add('pressed');
      gas.onState(true);
    }
    if (brk) {
      brk.ptrs.add(9902);
      brk.el.classList.add('pressed');
      brk.onState(true);
    }
    sliderPtrId = 9903;
    state.touchSteer = 0.75;
    const activeBeforeReset = getActivePointerCount();
    resetTouch();
    const activeAfterReset = getActivePointerCount();
    return {
      activeBeforeReset,
      activeAfterReset,
      touchThrottle: state.touchThrottle,
      touchBrake: state.touchBrake,
      touchSteer: state.touchSteer,
      btnSteerL: state.btnSteerL,
      btnSteerR: state.btnSteerR,
      allCleared:
        activeAfterReset === 0 &&
        state.touchThrottle === 0 &&
        state.touchBrake === 0 &&
        state.touchSteer === 0,
    };
  }

  let gpDeadzone = 0.08;
  let gpSensitivity = 1.0;
  let lastGamepad = null;

  function setGamepadConfig({ deadzone, sensitivity } = {}) {
    if (Number.isFinite(Number(deadzone))) gpDeadzone = Math.max(0.02, Math.min(0.3, Number(deadzone)));
    if (Number.isFinite(Number(sensitivity))) gpSensitivity = Math.max(0.5, Math.min(1.6, Number(sensitivity)));
  }

  function rumbleGamepad(weakMag = 0.25, strongMag = 0.45, durationMs = 90) {
    const act = lastGamepad?.vibrationActuator;
    if (!act || typeof act.playEffect !== 'function') return;
    try {
      act.playEffect('dual-rumble', {
        startDelay: 0,
        duration: Math.max(20, Math.min(400, durationMs)),
        weakMagnitude: Math.max(0, Math.min(1, weakMag)),
        strongMagnitude: Math.max(0, Math.min(1, strongMag)),
      }).catch(() => {});
    } catch {
      // Ignore unsupported vibration actuator
    }
  }

  function applySteerCurve(x) {
    const clamped = Math.max(-1, Math.min(1, x));
    return Math.sign(clamped) * Math.pow(Math.abs(clamped), 1.6);
  }

  const gpOut = { gpSteer: 0, gpThr: 0, gpBrk: 0, gpLookBack: false };

  function pollGamepad() {
    const gps = navigator.getGamepads?.();
    if (!gps) {
      lastGamepad = null;
      return null;
    }
    let gp = null;
    for (let i = 0; i < gps.length; i++) {
      if (gps[i] && gps[i].connected) {
        gp = gps[i];
        break;
      }
    }
    lastGamepad = gp;
    if (!gp) return null;

    const rawAxis = gp.axes[0] || 0;
    const absA = Math.abs(rawAxis);
    const normAxis = absA < gpDeadzone ? 0 : (rawAxis - Math.sign(rawAxis) * gpDeadzone) / Math.max(0.1, 1 - gpDeadzone);
    const gpSteer = applySteerCurve(normAxis * gpSensitivity);
    const gpThr = gp.buttons[7]?.value || (gp.buttons[0]?.pressed ? 1 : 0);
    const gpBrk = gp.buttons[6]?.value || 0;
    const gpLookBack = !!(gp.buttons[10]?.pressed || gp.buttons[11]?.pressed);

    const edge = (idx) => {
      const pressed = !!gp.buttons[idx]?.pressed;
      const fired = pressed && !prevGpButtons[idx];
      prevGpButtons[idx] = pressed;
      return fired;
    };

    if (edge(4)) callbacks.onShiftDown?.();
    if (edge(5)) callbacks.onShiftUp?.();
    if (edge(1)) callbacks.onToggleErs?.();
    if (edge(2)) callbacks.onToggleDrs?.();
    if (edge(3)) callbacks.onCycleCamera?.();
    if (edge(9)) callbacks.onMenu?.();

    gpOut.gpSteer = gpSteer;
    gpOut.gpThr = gpThr;
    gpOut.gpBrk = gpBrk;
    gpOut.gpLookBack = gpLookBack;
    return gpOut;
  }

  let keyThrSmooth = 0;
  let keyBrkSmooth = 0;
  let keySteerSmooth = 0;
  let btnSteerSmooth = 0;

  function setDroneMode(enabled, hooks = null) {
    droneMode = !!enabled;
    droneHooks = droneMode ? hooks : null;
    resetTouch();
    if (droneMode) {
      state.throttle = 0;
      state.brake = 0;
      state.steer = 0;
      state.lookBack = false;
      keyThrSmooth = 0;
      keyBrkSmooth = 0;
      keySteerSmooth = 0;
      btnSteerSmooth = 0;
    }
  }

  function sampleDroneMove() {
    droneMoveOut.right = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    droneMoveOut.fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    droneMoveOut.up = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
    droneMoveOut.fast = !!(keys.ShiftLeft || keys.ShiftRight);
    return droneMoveOut;
  }

  function sample(dt = 1 / 120) {
    if (droneMode) {
      state.throttle = 0;
      state.brake = 0;
      state.steer = 0;
      state.lookBack = false;
      return state;
    }
    const safeDt = Math.max(0.001, Math.min(0.05, dt || 1 / 120));
    const kThrTarget = keys.KeyW || keys.ArrowUp ? 1 : 0;
    const kBrkTarget = keys.KeyS || keys.ArrowDown || keys.Space ? 1 : 0;
    const kSteerTarget = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);

    // FPS-independent progressive ramps for PC keyboard & touch buttons
    keyThrSmooth += (kThrTarget - keyThrSmooth) * (1 - Math.exp(-(kThrTarget > keyThrSmooth ? 18 : 34) * safeDt));
    keyBrkSmooth += (kBrkTarget - keyBrkSmooth) * (1 - Math.exp(-(kBrkTarget > keyBrkSmooth ? 21 : 38) * safeDt));
    keySteerSmooth += (kSteerTarget - keySteerSmooth) * (1 - Math.exp(-(kSteerTarget !== 0 ? 15 : 30) * safeDt));
    if (Math.abs(keyThrSmooth) < 0.01) keyThrSmooth = 0;
    if (Math.abs(keyBrkSmooth) < 0.01) keyBrkSmooth = 0;
    if (Math.abs(keySteerSmooth) < 0.01) keySteerSmooth = 0;

    const btnTarget = (state.btnSteerR ? 1 : 0) - (state.btnSteerL ? 1 : 0);
    btnSteerSmooth += (btnTarget - btnSteerSmooth) * (1 - Math.exp(-(btnTarget !== 0 ? 14 : 28) * safeDt));
    if (Math.abs(btnSteerSmooth) < 0.01) btnSteerSmooth = 0;

    let touchSteer = 0;
    if (state.controlMode === 'slider') touchSteer = state.touchSteer;
    else if (state.controlMode === 'buttons') touchSteer = applySteerCurve(btnSteerSmooth);
    else if (state.controlMode === 'gyro') touchSteer = state.gyroSteer;

    const gp = pollGamepad();
    const gpThr = gp ? gp.gpThr : 0;
    const gpBrk = gp ? gp.gpBrk : 0;
    const gpSteer = gp ? gp.gpSteer : 0;

    const keyCurved = applySteerCurve(keySteerSmooth);
    state.throttle = Math.max(keyThrSmooth, state.touchThrottle, gpThr);
    state.brake = Math.max(keyBrkSmooth, state.touchBrake, gpBrk);
    state.steer = kSteerTarget !== 0 || Math.abs(keySteerSmooth) > 0.02 ? keyCurved : gpSteer !== 0 ? gpSteer : touchSteer;
    state.lookBack = !!(keys.KeyB || state.touchLookBack || (gp && gp.gpLookBack));
    return state;
  }

  return {
    state,
    sample,
    setDroneMode,
    sampleDroneMove,
    setControlMode,
    setGamepadConfig,
    rumbleGamepad,
    requestGyroPermission,
    hasGyroPermission,
    calibrateGyro,
    resetTouch,
    getActivePointerCount,
    auditTouchState,
  };
}
