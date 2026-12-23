export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let osc1 = null;
  let osc2 = null;
  let oscWhine = null;
  let bpFilter = null;
  let engGain = null;
  let whineGain = null;
  let skidGain = null;
  let kerbOsc = null;
  let kerbFilter = null;
  let kerbGain = null;
  let muted = false;
  let unlocked = false;
  let recDest = null;

  function setTarget(param, val, t, tc) {
    if (param && Number.isFinite(val) && Number.isFinite(t) && Number.isFinite(tc)) {
      try {
        param.setTargetAtTime(val, t, tc);
      } catch {
        // Ignore invalid audio param scheduling
      }
    }
  }

  function setValue(param, val, t) {
    if (param && Number.isFinite(val) && Number.isFinite(t)) {
      try {
        param.setValueAtTime(val, t);
      } catch {
        // Ignore
      }
    }
  }

  function playSilentKick() {
    if (!ctx) return;
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore
    }
  }

  function ensureResumed() {
    if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
      playSilentKick();
      ctx.resume().catch(() => {});
    }
  }

  function setupGraph() {
    if (ctx) {
      ensureResumed();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      ctx = new AudioCtx();
      ctx.onstatechange = () => {
        if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted') && !document.hidden) {
          ensureResumed();
        }
      };

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.28;
      masterGain.connect(ctx.destination);

      osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 95;

      osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 142;

      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.55;

      bpFilter = ctx.createBiquadFilter();
      bpFilter.type = 'bandpass';
      bpFilter.frequency.value = 460;
      bpFilter.Q.value = 1.65;

      const lpFilter = ctx.createBiquadFilter();
      lpFilter.type = 'lowpass';
      lpFilter.frequency.value = 1950;

      engGain = ctx.createGain();
      engGain.gain.value = 0;

      osc1.connect(bpFilter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(bpFilter);
      bpFilter.connect(lpFilter);
      lpFilter.connect(engGain);
      engGain.connect(masterGain);

      oscWhine = ctx.createOscillator();
      oscWhine.type = 'sine';
      oscWhine.frequency.value = 1200;
      whineGain = ctx.createGain();
      whineGain.gain.value = 0;
      oscWhine.connect(whineGain);
      whineGain.connect(masterGain);

      osc1.start();
      osc2.start();
      oscWhine.start();

      const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1750;
      skidFilter.Q.value = 5.5;

      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noiseSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(masterGain);
      noiseSrc.start();

      kerbOsc = ctx.createOscillator();
      kerbOsc.type = 'sawtooth';
      kerbOsc.frequency.value = 46;
      kerbFilter = ctx.createBiquadFilter();
      kerbFilter.type = 'lowpass';
      kerbFilter.frequency.value = 190;
      kerbGain = ctx.createGain();
      kerbGain.gain.value = 0;
      kerbOsc.connect(kerbFilter);
      kerbFilter.connect(kerbGain);
      kerbGain.connect(masterGain);
      kerbOsc.start();

      ensureResumed();
    } catch {
      ctx = null;
    }
  }

  function unlock() {
    unlocked = true;
    if (ctx) ensureResumed();
    else setupGraph();
  }

  function onVisibility() {
    if (unlocked && !document.hidden) {
      if (ctx) ensureResumed();
      else setupGraph();
    }
  }

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pageshow', onVisibility);
  window.addEventListener('focus', onVisibility);

  function init() {
    if (unlocked) setupGraph();
  }

  function setMuted(isMuted) {
    muted = !!isMuted;
    if (masterGain && ctx) {
      setTarget(masterGain.gain, muted ? 0 : 0.28, ctx.currentTime, 0.04);
    }
  }

  function update(rpm, throttle, slipRatio, kerbDepth, speed, active) {
    if (!ctx || !engGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (!Number.isFinite(now)) return;

    if (!active) {
      setTarget(engGain.gain, 0, now, 0.06);
      setTarget(whineGain.gain, 0, now, 0.06);
      setTarget(skidGain.gain, 0, now, 0.05);
      setTarget(kerbGain.gain, 0, now, 0.05);
      return;
    }

    const safeRpm = Number.isFinite(rpm) ? rpm : 4200;
    const safeThr = Number.isFinite(throttle) ? Math.max(0, Math.min(1, throttle)) : 0;
    const safeSlip = Number.isFinite(slipRatio) ? Math.max(0, slipRatio) : 0;
    const safeSpd = Number.isFinite(speed) ? Math.max(0, speed) : 0;

    const rpmNorm = Math.max(0, Math.min(1, (safeRpm - 3500) / 11500));
    const baseFreq = 68 + rpmNorm * 355;

    setTarget(osc1.frequency, baseFreq, now, 0.025);
    setTarget(osc2.frequency, baseFreq * 1.502, now, 0.025);
    setTarget(bpFilter.frequency, 280 + rpmNorm * 1450 + safeThr * 260, now, 0.03);
    setTarget(engGain.gain, 0.18 + safeThr * 0.28 + rpmNorm * 0.1, now, 0.035);
    setTarget(oscWhine.frequency, 950 + rpmNorm * 2600, now, 0.04);
    setTarget(whineGain.gain, safeThr * rpmNorm * 0.055, now, 0.05);

    const skidVol = safeSlip > 0.22 && safeSpd > 10 ? Math.min(0.32, (safeSlip - 0.22) * 0.72) : 0;
    setTarget(skidGain.gain, skidVol, now, 0.03);

    const kDepth = typeof kerbDepth === 'number' ? kerbDepth : kerbDepth ? 1 : 0;
    if (kerbOsc && kerbFilter) {
      setTarget(kerbOsc.frequency, Math.max(18, Math.min(165, safeSpd / 0.52)), now, 0.02);
      setTarget(kerbFilter.frequency, 150 + Math.min(260, safeSpd * 3.2), now, 0.025);
    }
    const kerbVol = kDepth > 0.02 && safeSpd > 4 ? Math.min(0.36, (0.065 + safeSpd * 0.0045) * kDepth) : 0;
    setTarget(kerbGain.gain, kerbVol, now, 0.02);
  }

  function beep(freq = 640, dur = 0.14) {
    if (!ctx || muted || ctx.state !== 'running' || !Number.isFinite(freq) || !Number.isFinite(dur) || dur <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = freq;
    setValue(g.gain, 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur);
  }

  function shiftPop(up = true) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    setValue(osc.frequency, up ? 190 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(up ? 75 : 130, now + 0.065);
    setValue(g.gain, 0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  function pitGun() {
    if (!ctx || muted || ctx.state !== 'running') return;
    for (let i = 0; i < 2; i++) {
      const now = ctx.currentTime + i * 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      setValue(osc.frequency, 840, now);
      osc.frequency.linearRampToValueAtTime(1180, now + 0.11);
      setValue(g.gain, 0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.125);
    }
  }

  function impact(strength = 0.6, heavy = false) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const s = Number.isFinite(strength) ? Math.max(0.25, Math.min(1.2, strength)) : 0.6;
    const now = ctx.currentTime;
    const dur = (heavy ? 0.24 : 0.12) * s + (heavy ? 0.1 : 0.05);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = heavy ? 'triangle' : 'sine';
    setValue(osc.frequency, heavy ? 78 : 115, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 32 : 55, now + dur);
    setValue(g.gain, Math.min(0.45, (heavy ? 0.36 : 0.22) * s), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  function getRecordStream() {
    if (!ctx || !masterGain || typeof ctx.createMediaStreamDestination !== 'function') return null;
    if (!recDest) {
      recDest = ctx.createMediaStreamDestination();
      try {
        masterGain.connect(recDest);
      } catch {
        // Ignore
      }
    }
    return recDest.stream;
  }

  return {
    init,
    ensureResumed,
    setMuted,
    isMuted: () => muted,
    isRunning: () => !!(ctx && ctx.state === 'running'),
    getAudioState: () => (ctx ? ctx.state : 'uninitialized'),
    getRecordStream,
    update,
    beep,
    shiftPop,
    pitGun,
    impact,
  };
}
