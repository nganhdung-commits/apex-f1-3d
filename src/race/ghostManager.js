import * as THREE from 'three';
import { TRACKS, TEAMS } from '../config/constants.js';
import { DELTA_BINS } from './raceRules.js';

const GHOST_PREFIX = 'G1_';
const SAMPLE_INTERVAL = 1 / 12; // 12 Hz recording
const MAX_URL_LEN = 2800;
const MAX_URL_KEYFRAMES = 140;
const VALID_TRACKS = new Set(Object.keys(TRACKS));
const VALID_TEAMS = new Set(TEAMS.map((t) => t.id));

function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64u) {
  const padLen = (4 - (b64u.length % 4)) % 4;
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function normalizeAngleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function buildSplitsFromSamples(samples, lapSec) {
  const out = new Float32Array(DELTA_BINS);
  if (!Array.isArray(samples) || samples.length < 2) return out;
  let lastBin = -1;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const t = s[0] * 0.01;
    const sNorm = Math.max(0, Math.min(0.9999, s[5] * 0.001));
    const bin = Math.min(DELTA_BINS - 1, Math.floor(sNorm * DELTA_BINS));
    if (bin > lastBin) {
      const prevT = lastBin >= 0 ? out[lastBin] : 0;
      const span = bin - lastBin;
      for (let b = lastBin + 1; b <= bin; b++) {
        const frac = (b - lastBin) / span;
        out[b] = Math.round((prevT + (t - prevT) * frac) * 1000) / 1000;
      }
      lastBin = bin;
    }
  }
  if (lastBin >= 0 && lastBin < DELTA_BINS - 1 && lapSec > 0) {
    const prevT = out[lastBin];
    const span = DELTA_BINS - 1 - lastBin;
    for (let b = lastBin + 1; b < DELTA_BINS; b++) {
      const frac = (b - lastBin) / span;
      out[b] = Math.round((prevT + (lapSec - prevT) * frac) * 1000) / 1000;
    }
  }
  return out;
}

function downsampleSamples(samples, maxCount) {
  if (!Array.isArray(samples) || samples.length <= maxCount) return samples;
  const out = [];
  const step = (samples.length - 1) / (maxCount - 1);
  for (let i = 0; i < maxCount; i++) {
    out.push(samples[Math.round(i * step)]);
  }
  return out;
}

function packSamplesDelta(samples) {
  const flat = [];
  let pt = 0, px = 0, py = 0, pz = 0, pyaw = 0, ps = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const t = Math.round(s[0]);
    const x = Math.round(s[1]);
    const y = Math.round(s[2]);
    const z = Math.round(s[3]);
    const yaw = Math.round(s[4]);
    const sn = Math.round(s[5]);
    if (i === 0) {
      flat.push(t, x, y, z, yaw, sn);
    } else {
      flat.push(t - pt, x - px, y - py, z - pz, yaw - pyaw, sn - ps);
    }
    pt = t; px = x; py = y; pz = z; pyaw = yaw; ps = sn;
  }
  return flat;
}

function unpackSamplesDelta(flat) {
  if (!Array.isArray(flat) || flat.length < 60 || flat.length % 6 !== 0) return null;
  const count = flat.length / 6;
  const out = new Array(count);
  let t = 0, x = 0, y = 0, z = 0, yaw = 0, sn = 0;
  for (let i = 0; i < count; i++) {
    const base = i * 6;
    const dt = Number(flat[base]);
    const dx = Number(flat[base + 1]);
    const dy = Number(flat[base + 2]);
    const dz = Number(flat[base + 3]);
    const dyaw = Number(flat[base + 4]);
    const dsn = Number(flat[base + 5]);
    if (
      !Number.isFinite(dt) || !Number.isFinite(dx) || !Number.isFinite(dy) ||
      !Number.isFinite(dz) || !Number.isFinite(dyaw) || !Number.isFinite(dsn)
    ) {
      return null;
    }
    if (i === 0) {
      t = dt; x = dx; y = dy; z = dz; yaw = dyaw; sn = dsn;
    } else {
      t += dt; x += dx; y += dy; z += dz; yaw += dyaw; sn += dsn;
    }
    if (t < 0 || t > 360000 || sn < -10 || sn > 1010) return null;
    out[i] = [t, x, y, z, yaw, Math.max(0, Math.min(1000, sn))];
  }
  return out;
}

export function encodeGhostPayload(ghostData) {
  if (!ghostData || !Array.isArray(ghostData.samples) || ghostData.samples.length < 10) return '';
  if (!VALID_TRACKS.has(ghostData.trackId)) return '';
  const lapSec = Number(ghostData.lapSec);
  if (!Number.isFinite(lapSec) || lapSec <= 10 || lapSec >= 3600) return '';

  const driverCode = String(ghostData.driverCode || 'YOU').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'YOU';
  const teamId = VALID_TEAMS.has(ghostData.teamId) ? ghostData.teamId : 'apex';

  let maxPts = Math.min(MAX_URL_KEYFRAMES, ghostData.samples.length);
  while (maxPts >= 20) {
    const compact = downsampleSamples(ghostData.samples, maxPts);
    const payloadObj = {
      v: 1,
      tr: ghostData.trackId,
      l: Math.round(lapSec * 1000) / 1000,
      c: driverCode,
      tm: teamId,
      d: packSamplesDelta(compact),
    };
    const encoded = GHOST_PREFIX + utf8ToBase64Url(JSON.stringify(payloadObj));
    if (encoded.length <= MAX_URL_LEN) return encoded;
    maxPts = Math.floor(maxPts * 0.8);
  }
  return '';
}

export function decodeGhostPayload(rawStr) {
  try {
    if (typeof rawStr !== 'string') return null;
    const trimmed = rawStr.trim();
    if (!trimmed.startsWith(GHOST_PREFIX) || trimmed.length > 6000) return null;
    const json = base64UrlToUtf8(trimmed.slice(GHOST_PREFIX.length));
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return null;
    if (!VALID_TRACKS.has(parsed.tr)) return null;
    const lapSec = Number(parsed.l);
    if (!Number.isFinite(lapSec) || lapSec <= 10 || lapSec >= 3600) return null;
    const samples = unpackSamplesDelta(parsed.d);
    if (!samples || samples.length < 10) return null;

    const driverCode = String(parsed.c || 'GHT').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'GHT';
    const teamId = VALID_TEAMS.has(parsed.tm) ? parsed.tm : 'apex';
    const splits = buildSplitsFromSamples(samples, lapSec);

    return {
      trackId: parsed.tr,
      lapSec: Math.round(lapSec * 1000) / 1000,
      driverCode,
      teamId,
      samples,
      splits: Array.from(splits),
    };
  } catch {
    return null;
  }
}

export function formatGhostTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '--:--.---';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec * 1000) % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function createGhostManager({ scene, assets, saveStore }) {
  // Translucent cyan Ghost Car 3D mesh (outside cars[] -> 0 collision, 0 auditV14Glb impact)
  const ghostRoot = new THREE.Group();
  ghostRoot.name = 'ghost_car_3d';
  ghostRoot.visible = false;

  const ghostMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00b8d4,
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    roughness: 0.25,
    metalness: 0.15,
  });

  if (assets?.carModel) {
    const clone = assets.carModel.clone(true);
    clone.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.material = ghostMat;
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.frustumCulled = false;
    });
    ghostRoot.add(clone);
  } else {
    const fallbackBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 5.2), ghostMat);
    fallbackBody.position.y = 0.55;
    fallbackBody.castShadow = false;
    fallbackBody.receiveShadow = false;
    ghostRoot.add(fallbackBody);
  }
  scene.add(ghostRoot);

  let activeGhost = null;
  let activeSplits = null;
  let isChallengeGhost = false;

  // Recording state
  let recTrackId = '';
  let recSamples = [];
  let recAccum = 0;
  let recInvalid = false;
  let nextLapInvalid = false;
  let offTrackSec = 0;
  let lastWarns = 0;

  function resetRecording(trackId, car = null, { preserveNextInvalid = false } = {}) {
    recTrackId = trackId;
    recSamples = [];
    recAccum = SAMPLE_INTERVAL; // Capture sample immediately on t=0
    recInvalid = preserveNextInvalid ? nextLapInvalid : false;
    nextLapInvalid = false;
    offTrackSec = 0;
    lastWarns = car?.trackLimits || 0;
  }

  function onLapStart(trackId, car = null) {
    resetRecording(trackId, car, { preserveNextInvalid: true });
  }

  function recordSample(car, dt) {
    if (!car || car.inPitLane) return;
    const inFinalSection = (car.sNorm || 0) > 0.88;
    const checkCut = car.lap >= 1 || inFinalSection;
    if (checkCut) {
      let cutNow = false;
      if (car.offTrack) {
        offTrackSec += dt;
        if (offTrackSec > 1.2) cutNow = true;
      } else {
        offTrackSec = Math.max(0, offTrackSec - dt * 0.5);
      }
      if ((car.trackLimits || 0) > lastWarns) {
        cutNow = true;
        lastWarns = car.trackLimits || 0;
      }
      if (cutNow) {
        if (car.lap >= 1) recInvalid = true;
        if (inFinalSection) nextLapInvalid = true;
      }
    }

    if (car.lap < 1) return;
    recAccum += dt;
    if (recAccum < SAMPLE_INTERVAL) return;
    recAccum -= SAMPLE_INTERVAL;
    if (recSamples.length >= 2400) return; // Cap ~200s at 12Hz

    recSamples.push([
      Math.round(car.lapTime * 100), // 10ms units
      Math.round(car.x * 10),        // 0.1m units
      Math.round(car.y * 10),
      Math.round(car.z * 10),
      Math.round(car.heading * 100), // 0.01 rad
      Math.round(Math.max(0, Math.min(1, car.sNorm)) * 1000),
    ]);
  }

  function finishLap({ trackId, lapTime, splits, car }) {
    const wasInvalid = recInvalid;
    const valid = !wasInvalid && recSamples.length >= 10 && Number.isFinite(lapTime) && lapTime > 12 && lapTime < 3600;
    const savedSamples = valid ? recSamples.slice() : null;
    resetRecording(trackId, car, { preserveNextInvalid: true });

    if (!valid || !savedSamples) {
      return { saved: false, isNewPb: false, invalid: wasInvalid, ghostData: null };
    }

    // Ensure final sample closes the lap cleanly
    const last = savedSamples[savedSamples.length - 1];
    const lapCs = Math.round(lapTime * 100);
    if (last[0] < lapCs) {
      savedSamples.push([lapCs, last[1], last[2], last[3], last[4], 1000]);
    }

    const ghostData = {
      trackId,
      lapSec: Math.round(lapTime * 1000) / 1000,
      driverCode: car?.driverCode || 'YOU',
      teamId: car?.team?.id || 'apex',
      samples: savedSamples,
      splits: splits ? Array.from(splits) : Array.from(buildSplitsFromSamples(savedSamples, lapTime)),
    };

    const existing = saveStore?.getTrackGhost?.(trackId);
    const isNewPb = !existing || existing.lapSec <= 0 || ghostData.lapSec < existing.lapSec;
    if (isNewPb) {
      saveStore?.saveTrackGhost?.(trackId, ghostData);
      if (!isChallengeGhost || !activeGhost || ghostData.lapSec < activeGhost.lapSec) {
        setActiveGhost(ghostData, { isChallenge: false });
      }
      return { saved: true, isNewPb: true, invalid: false, ghostData };
    }
    return { saved: false, isNewPb: false, invalid: false, ghostData };
  }

  function setActiveGhost(ghostData, { isChallenge = false } = {}) {
    if (!ghostData || !Array.isArray(ghostData.samples) || ghostData.samples.length < 2) {
      activeGhost = null;
      activeSplits = null;
      isChallengeGhost = false;
      ghostRoot.visible = false;
      return false;
    }
    activeGhost = ghostData;
    isChallengeGhost = !!isChallenge;
    activeSplits =
      ghostData.splits && ghostData.splits.length === DELTA_BINS
        ? Float32Array.from(ghostData.splits)
        : buildSplitsFromSamples(ghostData.samples, ghostData.lapSec);
    return true;
  }

  function loadTrackGhost(trackId) {
    const saved = saveStore?.getTrackGhost?.(trackId);
    if (saved) return setActiveGhost(saved, { isChallenge: false });
    return setActiveGhost(null);
  }

  function clearGhost() {
    setActiveGhost(null);
  }

  function getActiveGhost() {
    return activeGhost;
  }

  function isChallenge() {
    return isChallengeGhost;
  }

  function getActiveSplits() {
    return activeSplits;
  }

  function updatePlayback(lapTime, visible) {
    if (!visible || !activeGhost || !activeGhost.samples || activeGhost.samples.length < 2 || lapTime < 0) {
      ghostRoot.visible = false;
      return false;
    }
    const samples = activeGhost.samples;
    const tCs = lapTime * 100;
    const lastIdx = samples.length - 1;
    if (tCs >= samples[lastIdx][0]) {
      const s = samples[lastIdx];
      ghostRoot.position.set(s[1] * 0.1, s[2] * 0.1, s[3] * 0.1);
      ghostRoot.rotation.set(0, s[4] * 0.01, 0);
      ghostRoot.visible = true;
      return true;
    }

    // Binary search for bracketing samples
    let lo = 0;
    let hi = lastIdx;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (samples[mid][0] <= tCs) lo = mid;
      else hi = mid;
    }
    const a = samples[lo];
    const b = samples[hi];
    const span = Math.max(0.001, b[0] - a[0]);
    const frac = Math.max(0, Math.min(1, (tCs - a[0]) / span));

    const x = (a[1] + (b[1] - a[1]) * frac) * 0.1;
    const y = (a[2] + (b[2] - a[2]) * frac) * 0.1;
    const z = (a[3] + (b[3] - a[3]) * frac) * 0.1;
    const yawA = a[4] * 0.01;
    const yawB = b[4] * 0.01;
    const yaw = yawA + normalizeAngleDelta(yawA, yawB) * frac;

    ghostRoot.position.set(x, y, z);
    ghostRoot.rotation.set(0, yaw, 0);
    ghostRoot.visible = true;
    return true;
  }

  function getLiveDelta(lapTime, sNorm) {
    if (!activeGhost || activeGhost.lapSec <= 0 || !Number.isFinite(sNorm) || sNorm <= 0.01) {
      return null;
    }
    if (activeSplits && activeSplits.length === DELTA_BINS) {
      const f = Math.min(DELTA_BINS - 1e-4, Math.max(0, sNorm * DELTA_BINS));
      const b0 = Math.floor(f);
      const b1 = Math.min(DELTA_BINS - 1, b0 + 1);
      const frac = f - b0;
      const t0 = activeSplits[b0];
      const t1 = b1 === b0 ? activeGhost.lapSec : activeSplits[b1];
      if (t0 > 0 && t1 > 0) {
        return lapTime - (t0 + (t1 - t0) * frac);
      }
    }
    return lapTime - activeGhost.lapSec * sNorm;
  }

  function buildChallengeUrl(trackId) {
    const src = (activeGhost && activeGhost.trackId === trackId ? activeGhost : null) || saveStore?.getTrackGhost?.(trackId);
    if (!src) return '';
    const payload = encodeGhostPayload(src);
    if (!payload) return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?track=${encodeURIComponent(trackId)}&ghost=${encodeURIComponent(payload)}`;
  }

  function getDebugInfo() {
    let matInfo = null;
    ghostRoot.traverse((obj) => {
      if (!matInfo && obj.isMesh && obj.material) {
        matInfo = {
          transparent: !!obj.material.transparent,
          opacity: obj.material.opacity,
          depthWrite: !!obj.material.depthWrite,
          color: '#' + obj.material.color.getHexString(),
          castShadow: !!obj.castShadow,
        };
      }
    });
    return {
      visible: ghostRoot.visible,
      hasActiveGhost: !!activeGhost,
      isChallenge: isChallengeGhost,
      activeLapSec: activeGhost?.lapSec || 0,
      sampleCount: activeGhost?.samples?.length || 0,
      recCount: recSamples.length,
      recInvalid,
      nextLapInvalid,
      position: ghostRoot.position.toArray().map((v) => Number(v.toFixed(2))),
      material: matInfo,
    };
  }

  function isLapInvalid() {
    return recInvalid;
  }

  function isNextLapInvalid() {
    return nextLapInvalid;
  }

  function dispose() {
    scene.remove(ghostRoot);
    ghostMat.dispose();
  }

  return {
    encodeGhostPayload,
    decodeGhostPayload,
    resetRecording,
    onLapStart,
    recordSample,
    finishLap,
    isLapInvalid,
    isNextLapInvalid,
    setActiveGhost,
    loadTrackGhost,
    clearGhost,
    getActiveGhost,
    getActiveSplits,
    isChallenge,
    updatePlayback,
    getLiveDelta,
    buildChallengeUrl,
    getDebugInfo,
    dispose,
  };
}
