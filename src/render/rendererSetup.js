import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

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

  let composer = null;
  let bloomPass = null;
  let renderPass = null;
  let dynamicDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let lowFpsAccum = 0;
  let criticalFpsAccum = 0;
  let highFpsAccum = 0;
  let lastDynAdjustMs = 0;

  // Dual lightweight rear-view mirror RenderTargets (256x64 POT for Safari iOS RepeatWrapping, rendered alternately at ~20Hz in COCKPIT on Med/High)
  const mirrorRtL = new THREE.WebGLRenderTarget(256, 64, { depthBuffer: true, stencilBuffer: false });
  const mirrorRtR = new THREE.WebGLRenderTarget(256, 64, { depthBuffer: true, stencilBuffer: false });
  const mirrorCamL = new THREE.PerspectiveCamera(52, 0.118 / 0.032, 0.85, 220);
  const mirrorCamR = new THREE.PerspectiveCamera(52, 0.118 / 0.032, 0.85, 220);
  let mirrorToggle = false;
  let lastMirrorMs = 0;

  function ensureComposer(scene, camera) {
    if (composer) {
      if (renderPass) {
        renderPass.scene = scene;
        renderPass.camera = camera;
      }
      return composer;
    }
    try {
      composer = new EffectComposer(renderer);
      renderPass = new RenderPass(scene, camera);
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, state.width), Math.max(1, state.height)),
        0.34,
        0.35,
        0.93
      );
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.setPixelRatio(dynamicDpr);
      composer.setSize(state.width, state.height);
    } catch {
      composer = null;
      bloomPass = null;
      renderPass = null;
    }
    return composer;
  }

  function renderFrame(scene, camera, quality = activeQuality) {
    const useBloom = quality === 'high' && !state.bloomAutoDisabled;
    if (useBloom) {
      const comp = ensureComposer(scene, camera);
      if (comp) {
        comp.render();
        return;
      }
    }
    renderer.render(scene, camera);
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
    if (nowMs - lastMirrorMs < 50) return;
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
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
    }

    if (camera) {
      camera.aspect = Math.max(0.4, w / Math.max(1, h));
      camera.updateProjectionMatrix();
    }
    return true;
  }

  function stepDynamicResolution(fps, quality, dtSec, nowMs, onAutoDowngrade = null) {
    if (!fps || fps <= 0) return;

    if (fps < 35) {
      criticalFpsAccum += dtSec;
      if (criticalFpsAccum >= 5.0) {
        criticalFpsAccum = 0;
        let changed = false;
        if (!state.bloomAutoDisabled && quality === 'high') {
          state.bloomAutoDisabled = true;
          changed = true;
        } else if (!state.mirrorsAutoDisabled && quality !== 'low') {
          state.mirrorsAutoDisabled = true;
          changed = true;
        }
        if (changed) onAutoDowngrade?.('FPS < 35 quá 5s: tự động tắt Bloom/Gương để giữ mượt');
      }
    } else {
      criticalFpsAccum = Math.max(0, criticalFpsAccum - dtSec * 0.5);
    }

    if (nowMs - lastDynAdjustMs < 2500) return;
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
        if (composer) composer.setPixelRatio(dynamicDpr);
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
        if (composer) composer.setPixelRatio(dynamicDpr);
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
  };
}
