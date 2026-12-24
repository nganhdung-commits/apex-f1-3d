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

  window.addEventListener('keydown', (ev) => {
    if (isTypingTarget()) return;
    keys[ev.code] = true;
    if (ev.repeat) return;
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
  if (glCanvas) {
    glCanvas.addEventListener('touchstart', blockDefault, { passive: false });
    glCanvas.addEventListener('touchmove', blockDefault, { passive: false });
  }

  function resetTouch() {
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
  window.addEventListener('deviceorientation', (ev) => {
    const beta = ev.beta != null ? ev.beta : 0;
    const gamma = ev.gamma != null ? ev.gamma : 0;
    const angle = getScreenAngle();

    let raw = 0;
    if (angle === 90) raw = beta;
    else if (angle === -90 || angle === 270) raw = -beta;
    else if (angle === 180) raw = -gamma;
    else raw = stageEl?.classList.contains('force-landscape') ? -beta : gamma;

    lastRawGyro = raw;
    if (state.controlMode !== 'gyro') return;
    if (!state.gyroCalibrated) {
      state.gyroZero = raw;
      state.gyroCalibrated = true;
    }

    const rel = raw - state.gyroZero;
    const norm = Math.max(-1, Math.min(1, rel / 28));
    const dz = Math.abs(norm) < 0.04 ? 0 : (norm - Math.sign(norm) * 0.04) / 0.96;
    state.gyroSteer = Math.sign(dz) * Math.pow(Math.abs(dz), 1.15);
    if (tiltBar) {
      tiltBar.style.left = `${50 + state.gyroSteer * 42}%`;
    }
  });

  window.addEventListener('orientationchange', () => {
    state.gyroCalibrated = false;
  });

  async function requestGyroPermission() {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        return res === 'granted' ? 'granted' : 'denied';
      } catch {
        return 'denied';
      }
    }
    return 'granted';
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
    const tInd = document.getElementById('tilt-indicator');
    const calBtn = document.getElementById('btn-gyro-cal');
    if (sPad) sPad.style.display = mode === 'slider' ? 'flex' : 'none';
    if (bPad) bPad.style.display = mode === 'buttons' ? 'flex' : 'none';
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

  function pollGamepad() {
    const gps = navigator.getGamepads?.();
    if (!gps) return null;
    let gp = null;
    for (let i = 0; i < gps.length; i++) {
      if (gps[i] && gps[i].connected) {
        gp = gps[i];
        break;
      }
    }
    if (!gp) return null;

    const rawAxis = gp.axes[0] || 0;
    const gpSteer = Math.abs(rawAxis) < 0.12 ? 0 : (rawAxis - Math.sign(rawAxis) * 0.12) / 0.88;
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

    return { gpSteer, gpThr, gpBrk, gpLookBack };
  }

  let keyThrSmooth = 0;
  let keyBrkSmooth = 0;
  let keySteerSmooth = 0;

  function sample() {
    const kThrTarget = keys.KeyW || keys.ArrowUp ? 1 : 0;
    const kBrkTarget = keys.KeyS || keys.ArrowDown || keys.Space ? 1 : 0;
    const kSteerTarget = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);

    // Progressive ramp for PC keyboard (~100ms ramp at 120Hz)
    keyThrSmooth += (kThrTarget - keyThrSmooth) * (kThrTarget > keyThrSmooth ? 0.14 : 0.25);
    keyBrkSmooth += (kBrkTarget - keyBrkSmooth) * (kBrkTarget > keyBrkSmooth ? 0.16 : 0.28);
    keySteerSmooth += (kSteerTarget - keySteerSmooth) * (kSteerTarget !== 0 ? 0.12 : 0.22);
    if (Math.abs(keyThrSmooth) < 0.01) keyThrSmooth = 0;
    if (Math.abs(keyBrkSmooth) < 0.01) keyBrkSmooth = 0;
    if (Math.abs(keySteerSmooth) < 0.01) keySteerSmooth = 0;

    let touchSteer = 0;
    if (state.controlMode === 'slider') touchSteer = state.touchSteer;
    else if (state.controlMode === 'buttons') touchSteer = (state.btnSteerR ? 1 : 0) - (state.btnSteerL ? 1 : 0);
    else if (state.controlMode === 'gyro') touchSteer = state.gyroSteer;

    const gp = pollGamepad();
    const gpThr = gp ? gp.gpThr : 0;
    const gpBrk = gp ? gp.gpBrk : 0;
    const gpSteer = gp ? gp.gpSteer : 0;

    state.throttle = Math.max(keyThrSmooth, state.touchThrottle, gpThr);
    state.brake = Math.max(keyBrkSmooth, state.touchBrake, gpBrk);
    state.steer = kSteerTarget !== 0 || Math.abs(keySteerSmooth) > 0.02 ? keySteerSmooth : gpSteer !== 0 ? gpSteer : touchSteer;
    state.lookBack = !!(keys.KeyB || state.touchLookBack || (gp && gp.gpLookBack));
    return state;
  }

  return {
    state,
    sample,
    setControlMode,
    requestGyroPermission,
    calibrateGyro,
    resetTouch,
    getActivePointerCount,
    auditTouchState,
  };
}
