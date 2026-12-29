export function createAudioEngine() {
  let ctx = null;
  let compressor = null;
  let masterGain = null;
  let osc1 = null;
  let osc2 = null;
  let osc3 = null;
  let oscWhine = null;
  let bpFilter = null;
  let lpFilter = null;
  let engGain = null;
  let engShaper = null;
  let engLoopSrc = null;
  let engLoopGain = null;
  let engBufV6 = null;
  let engBufV10 = null;
  let whineGain = null;
  let skidFilter = null;
  let skidGain = null;
  let windFilter = null;
  let windGain = null;
  let gravelGain = null;
  let kerbOsc = null;
  let kerbFilter = null;
  let kerbGain = null;
  let tunnelDelay = null;
  let tunnelFilter = null;
  let tunnelFeedback = null;
  let tunnelWetGain = null;
  let noiseBuf = null;
  let aiVoices = [];
  let muted = false;
  let unlocked = false;
  let recDest = null;
  let enginePreset = 'v6';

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

  function makeRaspCurve(amount = 18) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  // Seamless periodic multi-cylinder F1 combustion + exhaust resonance buffer (baked once at init)
  function createEngineLoopBuffer(audioCtx, preset = 'v6') {
    const sr = audioCtx.sampleRate || 44100;
    const isV10 = preset === 'v10';
    // Choose integer sample count matching integer cycles at reference firing freq so loop is click-free
    const refFreq = isV10 ? 220 : 165;
    const cycles = 40;
    const len = Math.max(2048, Math.round((sr * cycles) / refFreq));
    const buf = audioCtx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    const cylCount = isV10 ? 5 : 3; // firings per crank rev (4-stroke)
    const twoPi = Math.PI * 2;
    for (let i = 0; i < len; i++) {
      const phase = (i / len) * cycles * twoPi;
      const crank = phase / cylCount;
      // Primary combustion harmonic + uneven exhaust manifold resonance + high-order scream
      let s =
        Math.sin(phase) * 0.42 +
        Math.sin(phase * 2 + 0.35) * 0.24 +
        Math.sin(phase * 3 + 0.9) * (isV10 ? 0.2 : 0.12) +
        Math.sin(phase * 4 + 1.4) * (isV10 ? 0.14 : 0.08) +
        Math.sin(phase * 5 + 0.2) * (isV10 ? 0.09 : 0.04) +
        Math.sin(crank * (isV10 ? 2 : 1.5)) * 0.16;
      // Gentle pulse shaping for mechanical firing bark
      s += Math.tanh(Math.sin(phase * 0.5) * 2.2) * 0.12;
      // Soft exhaust grit (seeded deterministic ripple, zero Math.random seam)
      s += Math.sin(phase * 11.0) * 0.03 + Math.sin(phase * 17.0) * 0.02;
      ch[i] = Math.max(-0.98, Math.min(0.98, s * 0.62));
    }
    return buf;
  }

  function startEngineLoopSource(preset) {
    if (!ctx || !engShaper) return;
    if (engLoopSrc) {
      try {
        engLoopSrc.stop();
        engLoopSrc.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      engLoopSrc = null;
    }
    const buf = preset === 'v10' ? engBufV10 : engBufV6;
    if (!buf) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = 1.0;
      src.connect(engLoopGain || engShaper);
      src.start(0);
      engLoopSrc = src;
    } catch {
      engLoopSrc = null;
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

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -8;
      compressor.knee.value = 12;
      compressor.ratio.value = 10;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.15;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.3;
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      let waveV6 = null;
      let waveV10 = null;
      if (typeof ctx.createPeriodicWave === 'function') {
        const realV6 = new Float32Array([0, 0.9, 0.45, 0.28, 0.16, 0.08, 0.04]);
        const imagV6 = new Float32Array([0, 0.12, 0.35, 0.14, 0.08, 0.05, 0.02]);
        waveV6 = ctx.createPeriodicWave(realV6, imagV6);
        const realV10 = new Float32Array([0, 0.8, 0.62, 0.5, 0.34, 0.24, 0.16, 0.1, 0.06]);
        const imagV10 = new Float32Array([0, 0.15, 0.25, 0.38, 0.22, 0.12, 0.08, 0.04, 0.02]);
        waveV10 = ctx.createPeriodicWave(realV10, imagV10);
      }

      osc1 = ctx.createOscillator();
      if (waveV6 && waveV10) osc1.setPeriodicWave(enginePreset === 'v10' ? waveV10 : waveV6);
      else osc1.type = 'sawtooth';
      osc1.frequency.value = 95;
      osc1.__waveV6 = waveV6;
      osc1.__waveV10 = waveV10;

      osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 142;

      osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      osc3.frequency.value = 190;

      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.52;
      const osc3Gain = ctx.createGain();
      osc3Gain.gain.value = 0.32;

      engShaper = ctx.createWaveShaper();
      engShaper.curve = makeRaspCurve(16);
      engShaper.oversample = '2x';

      bpFilter = ctx.createBiquadFilter();
      bpFilter.type = 'bandpass';
      bpFilter.frequency.value = 460;
      bpFilter.Q.value = 1.4;

      lpFilter = ctx.createBiquadFilter();
      lpFilter.type = 'lowpass';
      lpFilter.frequency.value = 2300;

      engGain = ctx.createGain();
      engGain.gain.value = 0;

      engLoopGain = ctx.createGain();
      engLoopGain.gain.value = 0.85;
      engLoopGain.connect(engShaper);

      osc1.connect(engShaper);
      osc2.connect(osc2Gain);
      osc2Gain.connect(engShaper);
      osc3.connect(osc3Gain);
      osc3Gain.connect(engShaper);
      engShaper.connect(bpFilter);
      bpFilter.connect(lpFilter);
      lpFilter.connect(engGain);
      engGain.connect(compressor);

      engBufV6 = createEngineLoopBuffer(ctx, 'v6');
      engBufV10 = createEngineLoopBuffer(ctx, 'v10');
      startEngineLoopSource(enginePreset);

      oscWhine = ctx.createOscillator();
      oscWhine.type = 'sine';
      oscWhine.frequency.value = 1200;
      whineGain = ctx.createGain();
      whineGain.gain.value = 0;
      oscWhine.connect(whineGain);
      whineGain.connect(compressor);

      if (typeof ctx.createDelay === 'function') {
        tunnelDelay = ctx.createDelay(0.2);
        tunnelDelay.delayTime.value = 0.045;
        tunnelFilter = ctx.createBiquadFilter();
        tunnelFilter.type = 'bandpass';
        tunnelFilter.frequency.value = 900;
        tunnelFilter.Q.value = 0.85;
        tunnelFeedback = ctx.createGain();
        tunnelFeedback.gain.value = 0.28;
        tunnelWetGain = ctx.createGain();
        tunnelWetGain.gain.value = 0;

        engGain.connect(tunnelDelay);
        whineGain.connect(tunnelDelay);
        tunnelDelay.connect(tunnelFilter);
        tunnelFilter.connect(tunnelFeedback);
        tunnelFeedback.connect(tunnelDelay);
        tunnelFilter.connect(tunnelWetGain);
        tunnelWetGain.connect(compressor);
      }

      osc1.start();
      osc2.start();
      osc3.start();
      oscWhine.start();

      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1750;
      skidFilter.Q.value = 5.5;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noiseSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(compressor);

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 460;
      windFilter.Q.value = 0.85;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      noiseSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(compressor);

      const gravelFilter = ctx.createBiquadFilter();
      gravelFilter.type = 'lowpass';
      gravelFilter.frequency.value = 780;
      gravelGain = ctx.createGain();
      gravelGain.gain.value = 0;
      noiseSrc.connect(gravelFilter);
      gravelFilter.connect(gravelGain);
      gravelGain.connect(compressor);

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
      kerbGain.connect(compressor);
      kerbOsc.start();

      // 3-slot Spatial Audio pool for nearest AI cars
      aiVoices = [];
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 120;
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 1150;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
        osc.connect(filt);
        filt.connect(gain);
        if (panner) {
          gain.connect(panner);
          panner.connect(compressor);
        } else {
          gain.connect(compressor);
        }
        osc.start();
        aiVoices.push({ osc, filt, gain, panner });
      }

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
      setTarget(masterGain.gain, muted ? 0 : 0.3, ctx.currentTime, 0.04);
    }
  }

  function setEnginePreset(preset) {
    enginePreset = preset === 'v10' ? 'v10' : 'v6';
    if (osc1 && osc1.__waveV6 && osc1.__waveV10) {
      try {
        osc1.setPeriodicWave(enginePreset === 'v10' ? osc1.__waveV10 : osc1.__waveV6);
      } catch {
        // Ignore if unsupported
      }
    }
    if (ctx && engShaper) {
      startEngineLoopSource(enginePreset);
    }
  }

  function update(rpm, throttle, slipRatio, kerbDepth, speed, active, extra = {}) {
    if (!ctx || !engGain || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      if (!Number.isFinite(now)) return;

      if (!active) {
        setTarget(engGain.gain, 0, now, 0.06);
        if (whineGain) setTarget(whineGain.gain, 0, now, 0.06);
        if (skidGain) setTarget(skidGain.gain, 0, now, 0.05);
        if (kerbGain) setTarget(kerbGain.gain, 0, now, 0.05);
        if (windGain) setTarget(windGain.gain, 0, now, 0.05);
        if (gravelGain) setTarget(gravelGain.gain, 0, now, 0.05);
        if (tunnelWetGain) setTarget(tunnelWetGain.gain, 0, now, 0.05);
        return;
      }

      const safeRpm = Number.isFinite(rpm) ? rpm : 4200;
      const safeThr = Number.isFinite(throttle) ? Math.max(0, Math.min(1, throttle)) : 0;
      const safeSlip = Number.isFinite(slipRatio) ? Math.max(0, slipRatio) : 0;
      const safeSpd = Number.isFinite(speed) ? Math.max(0, speed) : 0;

      const rpmNorm = Math.max(0, Math.min(1, (safeRpm - 3500) / 11500));
      const isV10 = enginePreset === 'v10';
      const baseFreq = isV10 ? 92 + rpmNorm * 495 : 68 + rpmNorm * 355;

      if (engLoopSrc && engLoopSrc.playbackRate) {
        const refFreq = isV10 ? 220 : 165;
        const rate = Math.max(0.45, Math.min(2.35, baseFreq / refFreq));
        setTarget(engLoopSrc.playbackRate, rate, now, 0.025);
      }
      if (engLoopGain) {
        setTarget(engLoopGain.gain, 0.72 + safeThr * 0.38, now, 0.03);
      }
      if (osc1) setTarget(osc1.frequency, baseFreq * 0.5, now, 0.025);
      if (osc2) setTarget(osc2.frequency, baseFreq, now, 0.025);
      if (osc3) setTarget(osc3.frequency, baseFreq * 2.0, now, 0.025);
      if (bpFilter) setTarget(bpFilter.frequency, (isV10 ? 220 : 185) + rpmNorm * (isV10 ? 60 : 35), now, 0.04); // Peaking 120–250Hz resonance
      if (lpFilter) setTarget(lpFilter.frequency, 700 + safeThr * 3800, now, 0.045); // 700Hz off-throttle -> 4500Hz full throttle
      setTarget(engGain.gain, (isV10 ? 0.16 : 0.18) + safeThr * 0.25 + rpmNorm * 0.1, now, 0.035);

      const ersBoost = extra.ersActive ? 1.35 : 1.0;
      if (oscWhine) setTarget(oscWhine.frequency, (isV10 ? 1200 : 950) + rpmNorm * 2600 * ersBoost, now, 0.04);
      const whineVol = (isV10 ? 0.018 : 0.055) * (extra.ersActive ? 1.6 : 1.0) * safeThr * rpmNorm;
      if (whineGain) setTarget(whineGain.gain, whineVol, now, 0.05);

      const skidVol = safeSlip > 0.2 && safeSpd > 10 ? Math.min(0.32, (safeSlip - 0.2) * 0.72) : 0;
      if (skidFilter && skidVol > 0.01) {
        setTarget(skidFilter.frequency, 900 + Math.min(500, safeSlip * 850), now, 0.03); // 900–1400 Hz
      }
      if (skidGain) setTarget(skidGain.gain, skidVol, now, 0.03);

      if (windGain && windFilter) {
        const kmh = safeSpd * 3.6;
        const windNorm = kmh > 120 ? Math.min(1, (kmh - 120) / 210) : 0;
        const drsMult = extra.drsActive ? 1.45 : 1.0;
        setTarget(windFilter.frequency, 350 + windNorm * 750 + (extra.drsActive ? 220 : 0), now, 0.05); // 350–1100 Hz
        setTarget(windGain.gain, Math.pow(windNorm, 1.35) * 0.18 * drsMult, now, 0.05);
      }

      if (gravelGain) {
        const spdNorm = Math.min(1, safeSpd / 65);
        const gravVol = extra.offTrack ? Math.min(0.22, spdNorm * 0.22) : extra.isRain ? Math.min(0.11, spdNorm * 0.11) : 0;
        setTarget(gravelGain.gain, gravVol, now, 0.05);
      }

      const kDepth = typeof kerbDepth === 'number' ? kerbDepth : kerbDepth ? 1 : 0;
      if (kerbOsc && kerbFilter) {
        setTarget(kerbOsc.frequency, Math.max(50, Math.min(120, 50 + safeSpd * 2.2)), now, 0.025);
        setTarget(kerbFilter.frequency, Math.max(60, Math.min(140, 65 + safeSpd * 1.1)), now, 0.025);
      }
      const kerbVol = kDepth > 0.02 && safeSpd > 5 ? Math.min(0.30, (0.06 + safeSpd * 0.004) * kDepth) : 0;
      if (kerbGain) setTarget(kerbGain.gain, kerbVol, now, 0.02);

      if (tunnelWetGain) {
        const inTun = !!extra.inTunnel;
        setTarget(tunnelWetGain.gain, inTun ? 0.26 : 0, now, inTun ? 0.05 : 0.067);
      }
    } catch {
      // Never let a Web Audio edge case abort the render/HUD loop
    }
  }

  function updateSpatialAi(localCar, cars) {
    if (!ctx || !aiVoices.length || ctx.state !== 'running' || !localCar || !cars) return;
    try {
      const now = ctx.currentTime;
      if (!Number.isFinite(now)) return;

      const rightX = Math.cos(localCar.heading);
      const rightZ = -Math.sin(localCar.heading);

      // Zero-GC top-3 nearest active AI cars within 45m
      let c0 = null, d0 = 2025, dx0 = 0, dz0 = 0;
      let c1 = null, d1 = 2025, dx1 = 0, dz1 = 0;
      let c2 = null, d2 = 2025, dx2 = 0, dz2 = 0;

      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (!c.active || c === localCar || c.pitState === 'servicing') continue;
        const dx = c.x - localCar.x;
        const dz = c.z - localCar.z;
        const dist2 = dx * dx + dz * dz;
        if (dist2 > 2025 || dist2 < 0.01) continue;
        if (dist2 < d0) {
          c2 = c1; d2 = d1; dx2 = dx1; dz2 = dz1;
          c1 = c0; d1 = d0; dx1 = dx0; dz1 = dz0;
          c0 = c; d0 = dist2; dx0 = dx; dz0 = dz;
        } else if (dist2 < d1) {
          c2 = c1; d2 = d1; dx2 = dx1; dz2 = dz1;
          c1 = c; d1 = dist2; dx1 = dx; dz1 = dz;
        } else if (dist2 < d2) {
          c2 = c; d2 = dist2; dx2 = dx; dz2 = dz;
        }
      }

      const isV10 = enginePreset === 'v10';
      for (let slot = 0; slot < aiVoices.length; slot++) {
        const v = aiVoices[slot];
        const c = slot === 0 ? c0 : slot === 1 ? c1 : c2;
        if (!c) {
          setTarget(v.gain.gain, 0, now, 0.06);
          continue;
        }
        const dx = slot === 0 ? dx0 : slot === 1 ? dx1 : dx2;
        const dz = slot === 0 ? dz0 : slot === 1 ? dz1 : dz2;
        const dist = Math.sqrt(slot === 0 ? d0 : slot === 1 ? d1 : d2);
        const pan = Math.max(-0.95, Math.min(0.95, ((dx * rightX + dz * rightZ) / Math.max(4, dist)) * 1.1));
        const relVx = (localCar.vx - c.vx) * (dx / dist);
        const relVz = (localCar.vz - c.vz) * (dz / dist);
        const radialSpeed = relVx + relVz;
        const doppler = Math.max(0.78, Math.min(1.28, 1 + radialSpeed / 340));
        const rpmNorm = Math.max(0, Math.min(1, ((c.rpm || 6000) - 3500) / 11500));
        const freq = ((isV10 ? 95 : 72) + rpmNorm * (isV10 ? 440 : 320)) * doppler;
        const vol = Math.min(0.14, (1 / (1 + dist * 0.095)) * 0.16);

        setTarget(v.osc.frequency, freq, now, 0.03);
        setTarget(v.filt.frequency, Math.max(450, 1500 - dist * 16), now, 0.04);
        setTarget(v.gain.gain, vol, now, 0.04);
        if (v.panner) setTarget(v.panner.pan, pan, now, 0.04);
      }
    } catch {
      // Never let a Web Audio edge case abort the render/HUD loop
    }
  }

  function exhaustPop() {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    setValue(osc.frequency, 115 + Math.random() * 45, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.065);
    setValue(g.gain, 0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(compressor);
    osc.start(now);
    osc.stop(now + 0.075);

    if (noiseBuf) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = noiseBuf;
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 620;
      const ng = ctx.createGain();
      setValue(ng.gain, 0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      nSrc.connect(nf);
      nf.connect(ng);
      ng.connect(compressor);
      nSrc.start(now);
      nSrc.stop(now + 0.06);
    }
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
    g.connect(compressor);
    osc.start(now);
    osc.stop(now + dur);
  }

  function shiftPop(up = true) {
    if (!ctx || muted || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      if (!Number.isFinite(now)) return;
      if (up) {
        // Upshift: engine gain dips to ~35% for 45ms + ignition-cut noise burst (55ms, 180–400 Hz)
        if (engGain) {
          const cur = Math.max(0.08, engGain.gain.value || 0.25);
          setValue(engGain.gain, cur * 0.35, now);
          setTarget(engGain.gain, cur, now + 0.045, 0.02);
        }
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        setValue(osc.frequency, 220, now);
        osc.frequency.exponentialRampToValueAtTime(64, now + 0.055);
        setValue(g.gain, 0.26, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(g);
        g.connect(compressor);
        osc.start(now);
        osc.stop(now + 0.065);
        if (noiseBuf) {
          const nSrc = ctx.createBufferSource();
          nSrc.buffer = noiseBuf;
          const nf = ctx.createBiquadFilter();
          nf.type = 'bandpass';
          nf.frequency.value = 290; // 180–400 Hz band
          nf.Q.value = 1.4;
          const ng = ctx.createGain();
          setValue(ng.gain, 0.22, now);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
          nSrc.connect(nf);
          nf.connect(ng);
          ng.connect(compressor);
          nSrc.start(now);
          nSrc.stop(now + 0.06);
        }
      } else {
        // Downshift: 70ms RPM blip + 2–3 exhaust pops (250–600 Hz, 40–80ms apart)
        if (engLoopSrc?.playbackRate) {
          const curRate = engLoopSrc.playbackRate.value || 1;
          setValue(engLoopSrc.playbackRate, Math.min(2.4, curRate * 1.18), now);
          setTarget(engLoopSrc.playbackRate, curRate, now + 0.07, 0.03);
        }
        const bursts = Math.random() > 0.4 ? 3 : 2;
        for (let i = 0; i < bursts; i++) {
          const t = now + i * (0.042 + Math.random() * 0.035);
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          setValue(osc.frequency, 280 - i * 38 + Math.random() * 30, t);
          osc.frequency.exponentialRampToValueAtTime(84, t + 0.048);
          setValue(g.gain, 0.2 - i * 0.035, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.054);
          osc.connect(g);
          g.connect(compressor);
          osc.start(t);
          osc.stop(t + 0.058);
          if (noiseBuf) {
            const nSrc = ctx.createBufferSource();
            nSrc.buffer = noiseBuf;
            const nf = ctx.createBiquadFilter();
            nf.type = 'bandpass';
            nf.frequency.value = 260 + Math.random() * 320; // 250–600 Hz
            const ng = ctx.createGain();
            setValue(ng.gain, 0.14 - i * 0.025, t);
            ng.gain.exponentialRampToValueAtTime(0.001, t + 0.042);
            nSrc.connect(nf);
            nf.connect(ng);
            ng.connect(compressor);
            nSrc.start(t);
            nSrc.stop(t + 0.048);
          }
        }
      }
    } catch {
      // Never let a Web Audio edge case abort the render/HUD loop
    }
  }

  function pitGun() {
    if (!ctx || muted || ctx.state !== 'running') return;
    for (let i = 0; i < 3; i++) {
      const now = ctx.currentTime + i * 0.13;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      setValue(osc.frequency, 920 + i * 90, now);
      osc.frequency.linearRampToValueAtTime(1420 + i * 110, now + 0.095);
      setValue(g.gain, 0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
      osc.connect(g);
      g.connect(compressor);
      osc.start(now);
      osc.stop(now + 0.11);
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
    setValue(g.gain, Math.min(0.42, (heavy ? 0.34 : 0.22) * s), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(compressor);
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

  let radioEnabled = true;
  let lastRadioMs = 0;

  function setRadioEnabled(on) {
    radioEnabled = !!on;
  }

  function speakRadio(text) {
    if (!radioEnabled || muted || !text) return;
    const nowMs = performance.now();
    if (nowMs - lastRadioMs < 2400) return;
    lastRadioMs = nowMs;
    beep(1240, 0.055);
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US';
        u.rate = 1.08;
        u.pitch = 0.94;
        u.volume = 0.85;
        window.speechSynthesis.speak(u);
      } else {
        setTimeout(() => beep(980, 0.07), 90);
      }
    } catch {
      setTimeout(() => beep(980, 0.07), 90);
    }
  }

  return {
    init,
    ensureResumed,
    setMuted,
    setEnginePreset,
    setRadioEnabled,
    isRadioEnabled: () => radioEnabled,
    speakRadio,
    isMuted: () => muted,
    isRunning: () => !!(ctx && ctx.state === 'running'),
    getAudioState: () => (ctx ? ctx.state : 'uninitialized'),
    getEnginePreset: () => enginePreset,
    getRecordStream,
    update,
    updateSpatialAi,
    exhaustPop,
    beep,
    shiftPop,
    pitGun,
    impact,
  };
}
