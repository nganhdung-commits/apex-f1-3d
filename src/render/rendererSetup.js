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
  };

  let lastW = -1;
  let lastH = -1;
  let lastDpr = -1;
  let lastQuality = '';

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
    if (quality) activeQuality = quality;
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
    renderer.shadowMap.enabled = quality !== 'low';
    renderer.setSize(w, h, false);

    if (camera) {
      camera.aspect = Math.max(0.4, w / Math.max(1, h));
      camera.updateProjectionMatrix();
    }
    return true;
  }

  let dynamicDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let lowFpsAccum = 0;
  let highFpsAccum = 0;
  let lastDynAdjustMs = 0;

  function stepDynamicResolution(fps, quality, dtSec, nowMs) {
    if (!fps || fps <= 0 || nowMs - lastDynAdjustMs < 2500) return;
    const maxCap = quality === 'low' ? 1 : quality === 'high' ? 2 : 1.5;
    const maxDpr = Math.min(window.devicePixelRatio || 1, maxCap);
    const minDpr = 0.75;

    if (fps < 46) {
      highFpsAccum = 0;
      lowFpsAccum += dtSec;
      if (lowFpsAccum >= 1.8 && dynamicDpr > minDpr) {
        lowFpsAccum = 0;
        dynamicDpr = Math.max(minDpr, Number((dynamicDpr - 0.2).toFixed(2)));
        lastDynAdjustMs = nowMs;
        renderer.setPixelRatio(dynamicDpr);
        renderer.setSize(state.width, state.height, false);
      }
    } else if (fps > 57) {
      lowFpsAccum = 0;
      highFpsAccum += dtSec;
      if (highFpsAccum >= 3.0 && dynamicDpr < maxDpr) {
        highFpsAccum = 0;
        dynamicDpr = Math.min(maxDpr, Number((dynamicDpr + 0.15).toFixed(2)));
        lastDynAdjustMs = nowMs;
        renderer.setPixelRatio(dynamicDpr);
        renderer.setSize(state.width, state.height, false);
      }
    } else {
      lowFpsAccum = 0;
      highFpsAccum = 0;
    }
  }

  return { renderer, state, resize, stepDynamicResolution, getDynamicDpr: () => dynamicDpr };
}
