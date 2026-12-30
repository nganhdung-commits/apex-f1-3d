import * as THREE from 'three';

export function createRendererAndViewport(canvas, stageEl) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  const state = {
    width: window.innerWidth,
    height: window.innerHeight,
    isPortrait: window.innerHeight > window.innerWidth,
    forceLandscape: true,
    portraitDismissed: true,
    resizeCount: 0,
    bloomAutoDisabled: false,
    mirrorsAutoDisabled: false,
  };

  let lastW = -1;
  let lastH = -1;
  let lastDpr = -1;
  let lastQuality = '';

  let dynamicDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let emaFrameMs = 16.67;
  let lowFpsAccum = 0;
  let criticalFpsAccum = 0;
  let highFpsAccum = 0;
  let lastDynAdjustMs = 0;
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);
  // Zero-cost future desktop High-only hook (never runs on Low/Med/mobile)
  let highDesktopPostHook = null;

  // Dual lightweight rear-view mirror RenderTargets (256x64 POT for Safari iOS RepeatWrapping, rendered alternately in COCKPIT on Med/High)
  const mirrorRtL = new THREE.WebGLRenderTarget(256, 64, { depthBuffer: true, stencilBuffer: false });
  const mirrorRtR = new THREE.WebGLRenderTarget(256, 64, { depthBuffer: true, stencilBuffer: false });
  const mirrorCamL = new THREE.PerspectiveCamera(52, 0.118 / 0.032, 0.85, 220);
  const mirrorCamR = new THREE.PerspectiveCamera(52, 0.118 / 0.032, 0.85, 220);
  let mirrorToggle = false;
  let lastMirrorMs = 0;

  function renderFrame(scene, camera, quality = activeQuality) {
    if (highDesktopPostHook && quality === 'high' && !isTouchDevice) {
      highDesktopPostHook(renderer, scene, camera);
      return;
    }
    renderer.render(scene, camera);
  }

  function getMirrorIntervalMs() {
    return emaFrameMs > 18.2 ? 85 : 50;
  }

  function getParticleDensityScale(quality = activeQuality) {
    if (quality === 'low') return 0.45;
    if (emaFrameMs > 20.5) return 0.55;
    if (emaFrameMs > 18.5) return 0.78;
    return 1.0;
  }

  function updateMirrors(scene, localCar, quality, camMode, nowMs) {
    const wantLive = camMode === 1 && quality !== 'low' && !state.mirrorsAutoDisabled;
    const rig = localCar?.visualRig;
    if (!rig?.mirrorL || !rig?.mirrorR) return;
    if (!wantLive) {
      rig.mirrorL.setLiveTexture?.(null);
      rig.mirrorR.setLiveTexture?.(null);
      return;
    }
    rig.mirrorL.setLiveTexture?.(mirrorRtL.texture);
    rig.mirrorR.setLiveTexture?.(mirrorRtR.texture);
    if (nowMs - lastMirrorMs < getMirrorIntervalMs()) return;
    lastMirrorMs = nowMs;

    const sinH = Math.sin(localCar.renderHeading);
    const cosH = Math.cos(localCar.renderHeading);
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;

    const side = mirrorToggle ? 1 : -1;
    mirrorToggle = !mirrorToggle;
    const cam = side < 0 ? mirrorCamL : mirrorCamR;
    const rt = side < 0 ? mirrorRtL : mirrorRtR;

    cam.position.set(
      localCar.renderX + rightX * (side * 0.78) - fwdX * 0.15,
      localCar.renderY + 0.78,
      localCar.renderZ + rightZ * (side * 0.78) - fwdZ * 0.15
    );
    cam.lookAt(
      cam.position.x - fwdX * 18 + rightX * (side * 1.4),
      cam.position.y - 0.1,
      cam.position.z - fwdZ * 18 + rightZ * (side * 1.4)
    );

    const prevTarget = renderer.getRenderTarget();
    const prevAutoUpdate = renderer.shadowMap.autoUpdate;
    const prevRootVis = rig.root ? rig.root.visible : true;
    renderer.shadowMap.autoUpdate = false;
    if (rig.root) rig.root.visible = false;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    if (rig.root) rig.root.visible = prevRootVis;
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevAutoUpdate;
  }

  const portraitBanner = document.getElementById('portrait-banner');
  const btnPlayPortrait = document.getElementById('btn-play-portrait');
  const btnRotToggle = document.getElementById('btn-rot-toggle');
  let activeCamera = null;
  let activeQuality = 'med';

  const tryLockLandscape = () => {
    try {
      if (screen?.orientation?.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // Ignore orientation lock failures
    }
  };

  window.addEventListener('pointerdown', tryLockLandscape, { once: true, passive: true });

  if (btnPlayPortrait) {
    btnPlayPortrait.addEventListener('click', () => {
      state.forceLandscape = false;
      state.portraitDismissed = true;
      if (portraitBanner) portraitBanner.style.display = 'none';
      resize(activeCamera, activeQuality);
    });
  }

  if (btnRotToggle) {
    btnRotToggle.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      state.forceLandscape = !state.forceLandscape;
      tryLockLandscape();
      resize(activeCamera, activeQuality);
    });
  }

  function resize(camera, quality) {
    if (camera) activeCamera = camera;
    if (quality) {
      if (quality !== activeQuality) {
        state.bloomAutoDisabled = false;
        state.mirrorsAutoDisabled = false;
      }
      activeQuality = quality;
    }
    const vv = window.visualViewport;
    const vw = Math.max(1, Math.round((vv ? vv.width : window.innerWidth) || window.innerWidth));
    const vh = Math.max(1, Math.round((vv ? vv.height : window.innerHeight) || window.innerHeight));
    const portrait = vh > vw;
    const forceLand = portrait && state.forceLandscape;

    if (stageEl) {
      stageEl.classList.toggle('force-landscape', forceLand);
      if (forceLand) {
        stageEl.style.width = `${vh}px`;
        stageEl.style.height = `${vw}px`;
        stageEl.style.left = `${vw}px`;
        stageEl.style.top = '0px';
      } else {
        stageEl.style.width = '';
        stageEl.style.height = '';
        stageEl.style.left = '';
        stageEl.style.top = '';
      }
    }

    if (btnRotToggle) {
      btnRotToggle.style.display = portrait ? 'inline-block' : 'none';
      btnRotToggle.textContent = forceLand ? 'DỌC' : 'NGANG';
    }

    const w = forceLand ? vh : Math.max(1, Math.round(stageEl?.clientWidth || vw));
    const h = forceLand ? vw : Math.max(1, Math.round(stageEl?.clientHeight || vh));
    const maxDpr = quality === 'low' ? 1 : quality === 'high' ? 2 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    state.width = w;
    state.height = h;
    state.isPortrait = h > w;
    if (portraitBanner) portraitBanner.style.display = 'none';

    if (w === lastW && h === lastH && dpr === lastDpr && quality === lastQuality) {
      return false;
    }

    lastW = w;
    lastH = h;
    lastDpr = dpr;
    lastQuality = quality;
    state.resizeCount++;
    dynamicDpr = dpr;
    lastDynAdjustMs = performance.now();

    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);

    if (camera) {
      camera.aspect = Math.max(0.4, w / Math.max(1, h));
      camera.updateProjectionMatrix();
    }
    return true;
  }

  function stepDynamicResolution(fps, quality, dtSec, nowMs, onAutoDowngrade = null, rawFrameMs = 0, isRacing = true) {
    if (!isRacing) return;
    const sampleMs = rawFrameMs > 0 ? Math.min(120, Math.max(4, rawFrameMs)) : fps > 0 ? 1000 / fps : 16.67;
    emaFrameMs += (sampleMs - emaFrameMs) * 0.08;

    if (emaFrameMs > 28.5) {
      criticalFpsAccum += dtSec;
      if (criticalFpsAccum >= 4.5) {
        criticalFpsAccum = 0;
        let changed = false;
        if (!state.mirrorsAutoDisabled && quality !== 'low') {
          state.mirrorsAutoDisabled = true;
          changed = true;
        }
        if (changed) onAutoDowngrade?.('FPS thấp kéo dài: tự động giảm tải Gương để giữ mượt');
      }
    } else {
      criticalFpsAccum = Math.max(0, criticalFpsAccum - dtSec * 0.5);
    }

    if (nowMs - lastDynAdjustMs < 2200) return;
    const maxCap = quality === 'low' ? 1 : quality === 'high' ? 2 : 1.5;
    const maxDpr = Math.min(window.devicePixelRatio || 1, maxCap);
    const minDpr = Math.min(maxDpr, quality === 'low' ? 0.85 : 1.0);

    // Hysteresis: drop smoothly if sustained < ~52 FPS (>19.2ms), raise only if sustained > ~67 FPS headroom (<14.8ms)
    if (emaFrameMs > 19.2) {
      highFpsAccum = 0;
      lowFpsAccum += dtSec;
      if (lowFpsAccum >= 1.2 && dynamicDpr > minDpr) {
        lowFpsAccum = 0;
        dynamicDpr = Math.max(minDpr, Number((dynamicDpr - 0.1).toFixed(2)));
        lastDynAdjustMs = nowMs;
        renderer.setPixelRatio(dynamicDpr);
        renderer.setSize(state.width, state.height, false);
      }
    } else if (emaFrameMs < 14.8) {
      lowFpsAccum = 0;
      highFpsAccum += dtSec;
      if (highFpsAccum >= 3.5 && dynamicDpr < maxDpr) {
        highFpsAccum = 0;
        dynamicDpr = Math.min(maxDpr, Number((dynamicDpr + 0.1).toFixed(2)));
        lastDynAdjustMs = nowMs;
        renderer.setPixelRatio(dynamicDpr);
        renderer.setSize(state.width, state.height, false);
      }
    } else {
      lowFpsAccum = Math.max(0, lowFpsAccum - dtSec * 0.5);
      highFpsAccum = Math.max(0, highFpsAccum - dtSec * 0.5);
    }
  }

  return {
    renderer,
    state,
    resize,
    renderFrame,
    updateMirrors,
    stepDynamicResolution,
    getDynamicDpr: () => dynamicDpr,
    getAvgFrameMs: () => emaFrameMs,
    getMirrorIntervalMs,
    getParticleDensityScale,
    setHighDesktopPostHook: (fn) => {
      highDesktopPostHook = typeof fn === 'function' ? fn : null;
    },
  };
}
