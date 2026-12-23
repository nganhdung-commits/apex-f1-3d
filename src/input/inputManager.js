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
    controlMode: 'slider',
  };

  window.addEventListener('keydown', (ev) => {
    keys[ev.code] = true;
    if (ev.repeat) return;
    if (ev.code === 'KeyE') callbacks.onToggleErs?.();
    else if (ev.code === 'KeyR') callbacks.onToggleDrs?.();
    else if (ev.code === 'KeyL') callbacks.onTogglePitLimiter?.();
    else if (ev.code === 'KeyC') callbacks.onCycleCamera?.();
    else if (ev.code === 'KeyT') callbacks.onToggleBot?.();
    else if (ev.code === 'Digit1') callbacks.onSelectTire?.('soft');
    else if (ev.code === 'Digit2') callbacks.onSelectTire?.('medium');
    else if (ev.code === 'Digit3') callbacks.onSelectTire?.('hard');
    else if (ev.code === 'Digit4') callbacks.onSelectTire?.('inter');
    else if (ev.code === 'Digit5') callbacks.onSelectTire?.('wet');
    else if (ev.code === 'Escape') callbacks.onMenu?.();
  });

  window.addEventListener('keyup', (ev) => {
    keys[ev.code] = false;
  });

  const buttonHolders = [];
  let sliderPtrId = null;
  const sliderPad = document.getElementById('steer-slider-pad');
  const sliderKnob = document.getElementById('steer-knob');

  const clearSlider = (ptrId = null) => {
    if (ptrId === null || ptrId === sliderPtrId) {
      sliderPtrId = null;
      state.touchSteer = 0;
      if (sliderKnob) sliderKnob.style.left = '50%';
    }
  };

  if (sliderPad && sliderKnob) {
    const stageEl = document.getElementById('stage');
    const updateSlider = (clientX, clientY) => {
      const rect = sliderPad.getBoundingClientRect();
      const t = stageEl?.classList.contains('force-landscape')
        ? (clientY - rect.top) / Math.max(1, rect.height)
        : (clientX - rect.left) / Math.max(1, rect.width);
      const val = Math.max(-1, Math.min(1, t * 2 - 1));
      state.touchSteer = val;
      sliderKnob.style.left = `${50 + val * 38}%`;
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

  const blockDefault = (ev) => {
    if (ev.cancelable) ev.preventDefault();
  };

  ['stage', 'controls-left', 'controls-right', 'steer-slider-pad', 'btn-steer-l', 'btn-steer-r', 'btn-gas', 'btn-brake', 'btn-ers', 'btn-drs'].forEach((id) => {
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

  window.addEventListener('deviceorientation', (ev) => {
    if (state.controlMode !== 'gyro') return;
    const beta = ev.beta != null ? ev.beta : 0;
    state.gyroSteer = Math.max(-1, Math.min(1, beta / 30));
  });

  function setControlMode(mode) {
    state.controlMode = mode;
    const sPad = document.getElementById('steer-slider-pad');
    const bPad = document.getElementById('steer-buttons-pad');
    const tInd = document.getElementById('tilt-indicator');
    if (sPad) sPad.style.display = mode === 'slider' ? 'flex' : 'none';
    if (bPad) bPad.style.display = mode === 'buttons' ? 'flex' : 'none';
    if (tInd) tInd.style.display = mode === 'gyro' ? 'block' : 'none';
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

  function sample() {
    const kThr = keys.KeyW || keys.ArrowUp ? 1 : 0;
    const kBrk = keys.KeyS || keys.ArrowDown || keys.Space ? 1 : 0;
    const kSteer = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);

    let touchSteer = 0;
    if (state.controlMode === 'slider') touchSteer = state.touchSteer;
    else if (state.controlMode === 'buttons') touchSteer = (state.btnSteerR ? 1 : 0) - (state.btnSteerL ? 1 : 0);
    else if (state.controlMode === 'gyro') touchSteer = state.gyroSteer;

    state.throttle = Math.max(kThr, state.touchThrottle);
    state.brake = Math.max(kBrk, state.touchBrake);
    state.steer = kSteer !== 0 ? kSteer : touchSteer;
    return state;
  }

  return {
    state,
    sample,
    setControlMode,
    resetTouch,
    getActivePointerCount,
    auditTouchState,
  };
}
