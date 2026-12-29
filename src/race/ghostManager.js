import * as THREE from 'three';
import { TRACKS, TEAMS } from '../config/constants.js';
import { DELTA_BINS } from './raceRules.js';

const GHOST_PREFIX_V2 = 'G2-';
const GHOST_PREFIX_V1 = 'G1_';
const SAMPLE_INTERVAL = 1 / 12; // 12 Hz recording
const MAX_URL_LEN = 2800;
const MAX_G2_KEYFRAMES = 68;
const VALID_TRACKS = new Set(Object.keys(TRACKS));
const TRACK_LIST = Object.keys(TRACKS);
const VALID_TEAMS = new Set(TEAMS.map((t) => t.id));
const TEAM_LIST = TEAMS.map((t) => t.id);

const B62_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const B62_MAP = new Int8Array(128).fill(-1);
for (let i = 0; i < B62_CHARS.length; i++) B62_MAP[B62_CHARS.charCodeAt(i)] = i;

function bytesToBase62(bytes) {
  let digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      const val = digits[j] * 256 + carry;
      digits[j] = val % 62;
      carry = Math.floor(val / 62);
    }
    while (carry > 0) {
      digits.push(carry % 62);
      carry = Math.floor(carry / 62);
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) out += '0';
  for (let i = digits.length - 1; i >= 0; i--) out += B62_CHARS[digits[i]];
  return out;
}

function base62ToBytes(str) {
  if (!str || /[^0-9A-Za-z]/.test(str)) return null;
  let bytes = [0];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 128) return null;
    const digit = B62_MAP[code];
    if (digit < 0) return null;
    let carry = digit;
    for (let j = 0; j < bytes.length; j++) {
      const val = bytes[j] * 62 + carry;
      bytes[j] = val & 255;
      carry = val >> 8;
    }
    while (carry > 0) {
      bytes.push(carry & 255);
      carry >>= 8;
    }
  }
  let leadingZeros = 0;
  for (let i = 0; i < str.length && str[i] === '0'; i++) leadingZeros++;
  const out = new Uint8Array(leadingZeros + bytes.length);
  for (let i = 0; i < bytes.length; i++) out[leadingZeros + i] = bytes[bytes.length - 1 - i];
  return out;
}

function writeVarIntZigZag(arr, n) {
  let zz = (n << 1) ^ (n >> 31);
  zz >>>= 0;
  while (zz >= 0x80) {
    arr.push((zz & 0x7f) | 0x80);
    zz >>>= 7;
  }
  arr.push(zz);
}

function readVarIntZigZag(bytes, state) {
  let result = 0;
  let shift = 0;
  while (state.off < bytes.length && shift <= 28) {
    const b = bytes[state.off++];
    result |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return (result >>> 1) ^ -(result & 1);
    }
    shift += 7;
  }
  return null;
}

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

// Compact binary G2- encoder using pure Base62 [0-9A-Za-z] (ZERO underscores -> safe in Messenger/Zalo!)
// Quantizes samples coarsely (1m XZ, 0.25m Y, ~0.04rad yaw, ~0.1s dt) so full URL stays < 550 chars!
export function encodeGhostPayload(ghostData) {
  if (!ghostData || !Array.isArray(ghostData.samples) || ghostData.samples.length < 10) return '';
  const trackIdx = TRACK_LIST.indexOf(ghostData.trackId);
  if (trackIdx < 0) return '';
  const lapSec = Number(ghostData.lapSec);
  if (!Number.isFinite(lapSec) || lapSec <= 10 || lapSec >= 3600) return '';

  const teamIdx = Math.max(0, TEAM_LIST.indexOf(ghostData.teamId));
  const lapMs = Math.round(lapSec * 1000);
  const maxFullPayloadLen = 460; // Leaves ample room for https://.../apex-f1-3d/?track=apex_gp&ghost= < 550 chars!

  let maxPts = Math.min(MAX_G2_KEYFRAMES, ghostData.samples.length);
  while (maxPts >= 18) {
    const compact = downsampleSamples(ghostData.samples, maxPts);
    const bytes = [
      2, // version = 2
      (trackIdx & 0x0f) | ((teamIdx & 0x0f) << 4),
      (lapMs >>> 16) & 0xff,
      (lapMs >>> 8) & 0xff,
      lapMs & 0xff,
      compact.length & 0xff,
    ];
    let pt = 0, px = 0, py = 0, pz = 0, pyaw = 0;
    for (let i = 0; i < compact.length; i++) {
      const s = compact[i];
      // Quantize to compact integers to hit < 550 char full URL budget cleanly
      const t = Math.round(s[0] * 0.1);        // 0.1s units
      const x = Math.round(s[1] * 0.1);        // 1m units
      const y = Math.round(s[2] * 0.2);        // 0.5m units
      const z = Math.round(s[3] * 0.1);        // 1m units
      const yaw = Math.round(s[4] * 0.16);     // ~0.06 rad units
      if (i === 0) {
        writeVarIntZigZag(bytes, t);
        writeVarIntZigZag(bytes, x);
        writeVarIntZigZag(bytes, y);
        writeVarIntZigZag(bytes, z);
        writeVarIntZigZag(bytes, yaw);
      } else {
        writeVarIntZigZag(bytes, t - pt);
        writeVarIntZigZag(bytes, x - px);
        writeVarIntZigZag(bytes, y - py);
        writeVarIntZigZag(bytes, z - pz);
        writeVarIntZigZag(bytes, yaw - pyaw);
      }
      pt = t; px = x; py = y; pz = z; pyaw = yaw;
    }
    const encoded = GHOST_PREFIX_V2 + bytesToBase62(new Uint8Array(bytes));
    if (encoded.length <= maxFullPayloadLen) return encoded;
    maxPts = Math.floor(maxPts * 0.8);
  }
  return '';
}

function decodeG2(trimmed) {
  const bytes = base62ToBytes(trimmed.slice(GHOST_PREFIX_V2.length));
  if (!bytes || bytes.length < 16 || bytes[0] !== 2) return null;
  const meta = bytes[1];
  const trackId = TRACK_LIST[meta & 0x0f];
  const teamId = TEAM_LIST[(meta >> 4) & 0x0f] || 'apex';
  if (!trackId || !VALID_TRACKS.has(trackId)) return null;
  const lapMs = (bytes[2] << 16) | (bytes[3] << 8) | bytes[4];
  const lapSec = lapMs / 1000;
  const count = bytes[5];
  if (!Number.isFinite(lapSec) || lapSec <= 10 || lapSec >= 3600 || count < 10 || count > 200) return null;

  const st = { off: 6 };
  const samples = new Array(count);
  let t = 0, x = 0, y = 0, z = 0, yaw = 0;
  for (let i = 0; i < count; i++) {
    const dt = readVarIntZigZag(bytes, st);
    const dx = readVarIntZigZag(bytes, st);
    const dy = readVarIntZigZag(bytes, st);
    const dz = readVarIntZigZag(bytes, st);
    const dyaw = readVarIntZigZag(bytes, st);
    if (dt === null || dx === null || dy === null || dz === null || dyaw === null) return null;
    if (i === 0) {
      t = dt; x = dx; y = dy; z = dz; yaw = dyaw;
    } else {
      t += dt; x += dx; y += dy; z += dz; yaw += dyaw;
    }
    const sNorm = count > 1 ? i / (count - 1) : 0;
    samples[i] = [
      t * 10,                // back to 10ms units
      x * 10,                // back to 0.1m units
      y * 5,                 // back to 0.1m units
      z * 10,                // back to 0.1m units
      Math.round(yaw / 0.16), // back to 0.01 rad units
      Math.round(Math.max(0, Math.min(1, sNorm)) * 1000),
    ];
  }
  const splits = buildSplitsFromSamples(samples, lapSec);
  return {
    trackId,
    lapSec: Math.round(lapSec * 1000) / 1000,
    driverCode: 'GHT',
    teamId,
    samples,
    splits: Array.from(splits),
    codec: 'G2',
  };
}

export function decodeGhostPayload(rawStr) {
  try {
    if (typeof rawStr !== 'string') return null;
    const trimmed = rawStr.trim();
    if (trimmed.startsWith(GHOST_PREFIX_V2)) {
      if (trimmed.length > 1500) return null;
      return decodeG2(trimmed);
    }
    if (!trimmed.startsWith(GHOST_PREFIX_V1) || trimmed.length > 6000) return null;
    const json = base64UrlToUtf8(trimmed.slice(GHOST_PREFIX_V1.length));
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
      codec: 'G1',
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

  function updatePlayback(lapTime, visible, playerCar = null) {
    if (!visible || !activeGhost || !activeGhost.samples || activeGhost.samples.length < 2 || lapTime < 0) {
      ghostRoot.visible = false;
      return false;
    }
    const samples = activeGhost.samples;
    const tCs = lapTime * 100;
    const lastIdx = samples.length - 1;
    let x = 0;
    let y = 0;
    let z = 0;
    let yaw = 0;
    if (tCs >= samples[lastIdx][0]) {
      const s = samples[lastIdx];
      x = s[1] * 0.1;
      y = s[2] * 0.1;
      z = s[3] * 0.1;
      yaw = s[4] * 0.01;
    } else {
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

      x = (a[1] + (b[1] - a[1]) * frac) * 0.1;
      y = (a[2] + (b[2] - a[2]) * frac) * 0.1;
      z = (a[3] + (b[3] - a[3]) * frac) * 0.1;
      const yawA = a[4] * 0.01;
      const yawB = b[4] * 0.01;
      yaw = yawA + normalizeAngleDelta(yawA, yawB) * frac;
    }

    ghostRoot.position.set(x, y, z);
    ghostRoot.rotation.set(0, yaw, 0);

    // Proximity Fade so Ghost never obscures player view in T-CAM/COCKPIT
    if (playerCar && Number.isFinite(playerCar.x) && Number.isFinite(playerCar.z)) {
      const dx = x - playerCar.x;
      const dy = y - (playerCar.y || 0);
      const dz = z - playerCar.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 3.5) {
        ghostMat.opacity = 0;
        ghostRoot.visible = false;
        return false;
      } else if (dist < 8.0) {
        ghostMat.opacity = 0.06 + ((dist - 3.5) / 4.5) * 0.32;
        ghostRoot.visible = true;
        return true;
      }
    }
    ghostMat.opacity = 0.38;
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
