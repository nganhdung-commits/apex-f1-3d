import * as THREE from 'three';
import { TRACKS, TEAMS } from '../config/constants.js';
import { DELTA_BINS } from './raceRules.js';

const GHOST_PREFIX_V2 = 'G2';
const GHOST_PREFIX_V2_LEGACY = 'G2-';
const GHOST_PREFIX_V1 = 'G1_';
const SAMPLE_INTERVAL = 1 / 12; // 12 Hz recording
const MAX_URL_LEN = 2800;
const MAX_G2_KEYFRAMES = 150;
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
  const n = samples.length;
  if (maxCount <= 2) return [samples[0], samples[n - 1]];

  // Always keep endpoints; score interior points by yaw/lateral/heading curvature change so corners stay crisp
  const scores = new Float32Array(n);
  scores[0] = Infinity;
  scores[n - 1] = Infinity;
  for (let i = 1; i < n - 1; i++) {
    const prev = samples[i - 1];
    const curr = samples[i];
    const next = samples[i + 1];
    const dYaw = Math.abs(normalizeAngleDelta((prev[4] || 0) * 0.01, (next[4] || 0) * 0.01));
    const latPrev = prev.length >= 7 ? prev[6] * 0.1 : 0;
    const latCurr = curr.length >= 7 ? curr[6] * 0.1 : 0;
    const latNext = next.length >= 7 ? next[6] * 0.1 : 0;
    const dLat = Math.abs(latCurr - 0.5 * (latPrev + latNext));
    const tSpan = Math.max(0.05, ((next[0] || 0) - (prev[0] || 0)) * 0.01);
    // Base weight ensures straights never collapse into huge time gaps
    scores[i] = 0.08 + dYaw * 14 + dLat * 3.5 + tSpan * 0.25;
  }

  // Distribute quota via cumulative importance sampling (deterministic, O(N), zero wall-clip drift)
  const cum = new Float32Array(n);
  cum[0] = 0;
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + scores[i];
  const total = cum[n - 1];
  const chosen = [0];
  let cursor = 1;
  for (let k = 1; k < maxCount - 1; k++) {
    const target = (total * k) / (maxCount - 1);
    while (cursor < n - 2 && cum[cursor] < target) cursor++;
    const last = chosen[chosen.length - 1];
    const pick = cursor <= last ? Math.min(n - 2, last + 1) : cursor;
    chosen.push(pick);
  }
  chosen.push(n - 1);
  return chosen.map((idx) => samples[idx]);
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

// Compact binary G2 encoder (payload version 3: track-relative t, sNorm, lateral) using pure Base62 [0-9A-Za-z]
// Zero hyphens or underscores -> safe in Messenger/Zalo; full URL stays well under 500 chars!
export function encodeGhostPayload(ghostData) {
  if (!ghostData || !Array.isArray(ghostData.samples) || ghostData.samples.length < 10) return '';
  const trackIdx = TRACK_LIST.indexOf(ghostData.trackId);
  if (trackIdx < 0) return '';
  const lapSec = Number(ghostData.lapSec);
  if (!Number.isFinite(lapSec) || lapSec <= 10 || lapSec >= 3600) return '';

  const teamIdx = Math.max(0, TEAM_LIST.indexOf(ghostData.teamId));
  const lapMs = Math.round(lapSec * 1000);
  const maxFullPayloadLen = 460;

  let maxPts = Math.min(MAX_G2_KEYFRAMES, ghostData.samples.length);
  while (maxPts >= 18) {
    const compact = downsampleSamples(ghostData.samples, maxPts);
    const bytes = [
      3, // version = 3 (track-relative: t, sNorm, lateral)
      (trackIdx & 0x0f) | ((teamIdx & 0x0f) << 4),
      (lapMs >>> 16) & 0xff,
      (lapMs >>> 8) & 0xff,
      lapMs & 0xff,
      compact.length & 0xff,
    ];
    let pt = 0, psn = 0, plat = 0;
    for (let i = 0; i < compact.length; i++) {
      const s = compact[i];
      const t = Math.round((s[0] || 0) * 0.1); // 0.1s units
      const snNorm = Math.max(0, Math.min(1, (s[5] || 0) * 0.001));
      const sn = Math.round(snNorm * 10000); // 0..10000
      const latMeters = s.length >= 7 && Number.isFinite(s[6]) ? s[6] * 0.1 : 0;
      const lat = Math.round(latMeters * 5); // 0.2m units
      if (i === 0) {
        writeVarIntZigZag(bytes, t);
        writeVarIntZigZag(bytes, sn);
        writeVarIntZigZag(bytes, lat);
      } else {
        writeVarIntZigZag(bytes, t - pt);
        writeVarIntZigZag(bytes, sn - psn);
        writeVarIntZigZag(bytes, lat - plat);
      }
      pt = t; psn = sn; plat = lat;
    }
    const encoded = GHOST_PREFIX_V2 + bytesToBase62(new Uint8Array(bytes));
    if (encoded.length <= maxFullPayloadLen) return encoded;
    maxPts = Math.floor(maxPts * 0.8);
  }
  return '';
}

function decodeG2(trimmed, prefixLen = GHOST_PREFIX_V2.length) {
  const bytes = base62ToBytes(trimmed.slice(prefixLen));
  if (!bytes || bytes.length < 16) return null;
  const ver = bytes[0];
  if (ver !== 2 && ver !== 3) return null;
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

  if (ver === 3) {
    let t = 0, sn = 0, lat = 0;
    for (let i = 0; i < count; i++) {
      const dt = readVarIntZigZag(bytes, st);
      const dsn = readVarIntZigZag(bytes, st);
      const dlat = readVarIntZigZag(bytes, st);
      if (dt === null || dsn === null || dlat === null) return null;
      if (i === 0) {
        t = dt; sn = dsn; lat = dlat;
      } else {
        t += dt; sn += dsn; lat += dlat;
      }
      const clampedSn = Math.max(0, Math.min(10000, sn));
      samples[i] = [
        t * 10,             // back to 10ms units
        0, 0, 0, 0,         // derived from track spline during playback
        clampedSn * 0.1,    // 0..1000 scale (0.0001 precision)
        lat * 2,            // 0.2m units -> 0.1m units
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
      codec: 'G3',
    };
  }

  // Legacy v2 XYZ payload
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
    if (trimmed.startsWith(GHOST_PREFIX_V2_LEGACY)) {
      if (trimmed.length > 1500) return null;
      return decodeG2(trimmed, GHOST_PREFIX_V2_LEGACY.length);
    }
    if (trimmed.startsWith(GHOST_PREFIX_V2)) {
      if (trimmed.length > 1500) return null;
      return decodeG2(trimmed, GHOST_PREFIX_V2.length);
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
  let lastValidLocalGhost = null;

  // Reused scratch objects (zero allocation inside requestAnimationFrame)
  const tmpTrackPt = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
  const tmpProj = { idx: 0, sNorm: 0, lateral: 0, dist: 0 };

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
    if (!car) return;
    const inPitShortcut = !!(car.inPitLane || car.pitSpeedZone || car.pitSpeedPenalized || (car.pitState && car.pitState !== 'none'));
    if (inPitShortcut) {
      if (car.lap >= 1) recInvalid = true;
      if ((car.sNorm || 0) > 0.88 || (car.sNorm || 0) < 0.12) nextLapInvalid = true;
      return;
    }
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
      Math.round((car.lateral || 0) * 10), // 0.1m lateral offset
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
      savedSamples.push([lapCs, last[1], last[2], last[3], last[4], 1000, last.length >= 7 ? last[6] : 0]);
    }

    const ghostData = {
      trackId,
      geoVer: trackId === 'interlagos' ? 'v17.5' : null,
      dailySeed: trackId === 'daily' ? TRACKS.daily?.dailySeed || null : null,
      lapSec: Math.round(lapTime * 1000) / 1000,
      driverCode: car?.driverCode || 'YOU',
      teamId: car?.team?.id || 'apex',
      samples: savedSamples,
      splits: splits ? Array.from(splits) : Array.from(buildSplitsFromSamples(savedSamples, lapTime)),
    };

    lastValidLocalGhost = ghostData;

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

  function matchesTrackAndSeed(g, trackId) {
    if (!g || g.trackId !== trackId) return false;
    if (trackId === 'interlagos' && g.geoVer && g.geoVer !== 'v17.5') return false;
    if (trackId === 'daily') {
      return !g.dailySeed || g.dailySeed === (TRACKS.daily?.dailySeed || '');
    }
    return true;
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
    if (lastValidLocalGhost && !matchesTrackAndSeed(lastValidLocalGhost, trackId)) {
      lastValidLocalGhost = null;
    }
    const saved = saveStore?.getTrackGhost?.(trackId);
    if (saved && matchesTrackAndSeed(saved, trackId)) {
      return setActiveGhost(saved, { isChallenge: false });
    }
    return setActiveGhost(null);
  }

  function clearGhost() {
    lastValidLocalGhost = null;
    setActiveGhost(null);
  }

  function getActiveGhost() {
    return activeGhost;
  }

  function getShareableGhost(trackId) {
    const saved = saveStore?.getTrackGhost?.(trackId);
    if (saved && matchesTrackAndSeed(saved, trackId)) return saved;
    if (matchesTrackAndSeed(lastValidLocalGhost, trackId)) return lastValidLocalGhost;
    if (!isChallengeGhost && matchesTrackAndSeed(activeGhost, trackId)) return activeGhost;
    return null;
  }

  function isChallenge() {
    return isChallengeGhost;
  }

  function getActiveSplits() {
    return activeSplits;
  }

  function updatePlayback(lapTime, visible, playerCar = null, track = null) {
    if (!visible || !activeGhost || !activeGhost.samples || activeGhost.samples.length < 2 || lapTime < 0) {
      ghostRoot.visible = false;
      return false;
    }
    const samples = activeGhost.samples;
    const tCs = lapTime * 100;
    const lastIdx = samples.length - 1;
    let lo = lastIdx;
    let hi = lastIdx;
    let frac = 0;

    if (tCs < samples[lastIdx][0]) {
      // Binary search for bracketing samples
      lo = 0;
      hi = lastIdx;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (samples[mid][0] <= tCs) lo = mid;
        else hi = mid;
      }
      const span = Math.max(0.001, samples[hi][0] - samples[lo][0]);
      frac = Math.max(0, Math.min(1, (tCs - samples[lo][0]) / span));
    }

    const a = samples[lo];
    const b = samples[hi];
    let x = 0;
    let y = 0;
    let z = 0;
    let yaw = 0;

    let ghostBank = 0;
    const hasTrackCoords = activeGhost.codec === 'G3' || (a && a.length >= 7);
    if (hasTrackCoords && track && typeof track.getPointAtNorm === 'function') {
      const snA = Math.max(0, Math.min(1, (a[5] || 0) * 0.001));
      const snB = Math.max(0, Math.min(1, (b[5] || 0) * 0.001));
      let ds = snB - snA;
      if (ds > 0.5) ds -= 1;
      else if (ds < -0.5) ds += 1;
      const sNorm = ((snA + ds * frac) % 1 + 1) % 1;
      const latA = a.length >= 7 ? a[6] * 0.1 : 0;
      const latB = b.length >= 7 ? b[6] * 0.1 : 0;
      const lat = latA + (latB - latA) * frac;
      const hw = typeof track.getTrackHalfWidth === 'function' ? track.getTrackHalfWidth(sNorm) : 6.0;
      const maxLat = Math.max(0.5, hw - 1.0);
      const clampedLat = Math.max(-maxLat, Math.min(maxLat, lat));
      track.getPointAtNorm(sNorm, clampedLat, tmpTrackPt);
      const bankOff = typeof track.getBankOffsetY === 'function' ? track.getBankOffsetY(sNorm, clampedLat) : 0;
      ghostBank = typeof track.getBankAngle === 'function' ? track.getBankAngle(sNorm) : 0;
      x = tmpTrackPt.x;
      y = tmpTrackPt.y + bankOff + 0.15;
      z = tmpTrackPt.z;
      yaw = Math.atan2(-tmpTrackPt.tx, -tmpTrackPt.tz);
    } else {
      x = (a[1] + (b[1] - a[1]) * frac) * 0.1;
      y = (a[2] + (b[2] - a[2]) * frac) * 0.1;
      z = (a[3] + (b[3] - a[3]) * frac) * 0.1;
      const yawA = a[4] * 0.01;
      const yawB = b[4] * 0.01;
      yaw = yawA + normalizeAngleDelta(yawA, yawB) * frac;

      if (track && typeof track.projectToTrack === 'function' && typeof track.getPointAtNorm === 'function') {
        track.projectToTrack(x, z, -1, tmpProj);
        ghostBank = Number.isFinite(tmpProj.bankAngle) ? tmpProj.bankAngle : 0;
        const hw = typeof track.getTrackHalfWidth === 'function' ? track.getTrackHalfWidth(tmpProj.sNorm) : 6.0;
        const limit = Math.max(0.5, hw - 0.9);
        if (Math.abs(tmpProj.lateral) > limit) {
          const clampedLat = Math.max(-limit, Math.min(limit, tmpProj.lateral));
          track.getPointAtNorm(tmpProj.sNorm, clampedLat, tmpTrackPt);
          const bankOff = typeof track.getBankOffsetY === 'function' ? track.getBankOffsetY(tmpProj.sNorm, clampedLat) : 0;
          x = tmpTrackPt.x;
          y = tmpTrackPt.y + bankOff + 0.15;
          z = tmpTrackPt.z;
        }
      }
    }

    ghostRoot.position.set(x, y, z);
    ghostRoot.rotation.order = 'YXZ';
    ghostRoot.rotation.set(0, yaw, ghostBank);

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
    const src = getShareableGhost(trackId);
    if (!src) return '';
    const payload = encodeGhostPayload(src);
    if (!payload) return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    const seedPart =
      trackId === 'daily' && TRACKS.daily?.dailySeed
        ? `&seed=${encodeURIComponent(TRACKS.daily.dailySeed)}`
        : '';
    return `${base}?track=${encodeURIComponent(trackId)}${seedPart}&ghost=${encodeURIComponent(payload)}`;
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
    getShareableGhost,
    getActiveSplits,
    isChallenge,
    updatePlayback,
    getLiveDelta,
    buildChallengeUrl,
    getDebugInfo,
    dispose,
  };
}
