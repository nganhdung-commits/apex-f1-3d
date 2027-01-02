import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wrapNorm, normDiff, metersToNorm } from '../config/constants.js';

function buildRibbonGeometry(segmentCount, pointsRef, sampleFn, yOffset, vRepeat, skipSegmentFn = null, closed = true) {
  const positions = new Float32Array((segmentCount + 1) * 2 * 3);
  const uvs = new Float32Array((segmentCount + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= segmentCount; i++) {
    const idx = closed ? i % segmentCount : Math.min(i, pointsRef.length - 1);
    const s = sampleFn(idx);
    const y = Number.isFinite(s.y) ? s.y : pointsRef[idx] ? pointsRef[idx].y : 0;
    const yL = Number.isFinite(s.yL) ? s.yL : y;
    const yR = Number.isFinite(s.yR) ? s.yR : y;
    const pBase = i * 6;
    positions[pBase] = s.lx;
    positions[pBase + 1] = yL + yOffset;
    positions[pBase + 2] = s.lz;
    positions[pBase + 3] = s.rx;
    positions[pBase + 4] = yR + yOffset;
    positions[pBase + 5] = s.rz;

    const uBase = i * 4;
    const v = (i / Math.max(1, segmentCount)) * vRepeat;
    uvs[uBase] = 0;
    uvs[uBase + 1] = v;
    uvs[uBase + 2] = 1;
    uvs[uBase + 3] = v;

    if (i < segmentCount && (!skipSegmentFn || !skipSegmentFn(i))) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildClampedBoundary(points, rights, tangents, offsetFn, sideSign, closed = true) {
  const n = points.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const off = offsetFn(i);
    out[i] = {
      x: points[i].x + sideSign * rights[i].x * off,
      y: points[i].y,
      z: points[i].z + sideSign * rights[i].z * off,
    };
  }

  const limit = closed ? n : n - 1;
  for (let pass = 0; pass < 8; pass++) {
    let anyFold = false;
    for (let i = 0; i < limit; i++) {
      const next = (i + 1) % n;
      const dx = out[next].x - out[i].x;
      const dz = out[next].z - out[i].z;
      if (dx * tangents[i].x + dz * tangents[i].z <= 0.05) {
        anyFold = true;
        const back = 4;
        const start = closed ? (i - back + n) % n : Math.max(0, i - back);
        let end = next;
        let step = back + 1;
        while (step < Math.min(28, Math.floor(n * 0.15))) {
          const cand = closed ? (i + step) % n : Math.min(n - 1, i + step);
          const cdx = out[cand].x - out[start].x;
          const cdz = out[cand].z - out[start].z;
          if (cdx * tangents[i].x + cdz * tangents[i].z > 2.5) {
            end = cand;
            break;
          }
          step++;
        }
        const span = closed ? (end - start + n) % n : end - start;
        if (span >= 2) {
          const p0 = out[start];
          const p1 = out[end];
          for (let k = 1; k < span; k++) {
            const idx = closed ? (start + k) % n : start + k;
            const t = k / span;
            out[idx].x = p0.x + (p1.x - p0.x) * t;
            out[idx].z = p0.z + (p1.z - p0.z) * t;
          }
        }
      }
    }
    if (!anyFold) break;
  }
  return out;
}

function countBoundaryFolds(pts, tangents, closed = true) {
  const n = pts.length;
  const limit = closed ? n : n - 1;
  let folds = 0;
  for (let i = 0; i < limit; i++) {
    const next = (i + 1) % n;
    const dx = pts[next].x - pts[i].x;
    const dz = pts[next].z - pts[i].z;
    if (dx * tangents[i].x + dz * tangents[i].z <= 0) folds++;
  }
  return folds;
}

function createRacingLineTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 128);
  const grad = ctx.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.35)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.78, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(28, 12, 8, 28);
  ctx.fillRect(28, 76, 8, 28);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 320);
  tex.anisotropy = 4;
  return tex;
}

function createPitGuideTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = 'rgba(0, 229, 255, 0.34)';
  ctx.fillRect(12, 0, 104, 256);
  ctx.fillStyle = '#ffd600';
  ctx.fillRect(4, 0, 10, 180);
  ctx.fillRect(114, 0, 10, 180);
  ctx.fillStyle = '#00e5ff';
  for (let y = 18; y < 256; y += 128) {
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(106, y + 60);
    ctx.lineTo(86, y + 76);
    ctx.lineTo(64, y + 44);
    ctx.lineTo(42, y + 76);
    ctx.lineTo(22, y + 60);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStartLineTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const sz = 16;
  for (let y = 0; y < 64; y += sz) {
    for (let x = 0; x < 256; x += sz) {
      ctx.fillStyle = (x / sz + y / sz) % 2 === 0 ? '#f1f5f9' : '#0f172a';
      ctx.fillRect(x, y, sz, sz);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTrack(scene, assets, env, config) {
  const group = new THREE.Group();
  group.name = `track_${config.id}`;
  scene.add(group);

  const ctrlVectors = config.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(ctrlVectors, true, 'catmullrom', 0.45);
  const curveLen = curve.getLength();
  const samples = config.samples || Math.max(640, Math.min(2000, Math.round(curveLen / 3.7)));
  const trackWidth = config.trackWidth || 14.5;
  const baseHalfW = trackWidth * 0.5;
  const isStreet = config.type === 'street';
  const runoffLeft = config.runoffLeft ?? (isStreet ? 2.8 : 14.5);
  const runoffRight = config.runoffRight ?? (isStreet ? 2.8 : 14.5);
  const runoffWidth = config.runoffWidth || trackWidth + runoffLeft + runoffRight;
  const hasCustomPitSpline = !!(config.pitControlPoints && config.pitControlPoints.length >= 4);

  const points = [];
  const tangents = [];
  const rights = [];
  const curvatures = new Float32Array(samples);
  const halfWidths = new Float32Array(samples);
  const streetExtraRunoff = new Float32Array(samples);
  const recSpeeds = new Float32Array(samples);
  const optOffsets = new Float32Array(samples);
  const cumLen = new Float32Array(samples + 1);

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    points.push({ x: pt.x, y: pt.y, z: pt.z });
    tangents.push({ x: tan.x, z: tan.z });
    rights.push({ x: -tan.z, z: tan.x });
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  }

  let totalLength = 0;
  cumLen[0] = 0;
  for (let i = 0; i < samples; i++) {
    const a = points[i];
    const b = points[(i + 1) % samples];
    totalLength += Math.hypot(b.x - a.x, b.z - a.z);
    cumLen[i + 1] = totalLength;
  }

  const sampleSpacing = totalLength / samples;
  const curvStep = Math.max(2, Math.round(7.5 / sampleSpacing));
  for (let i = 0; i < samples; i++) {
    const tA = tangents[(i - curvStep + samples) % samples];
    const tB = tangents[(i + curvStep) % samples];
    const cross = tA.x * tB.z - tA.z * tB.x;
    const dot = Math.max(-1, Math.min(1, tA.x * tB.x + tA.z * tB.z));
    curvatures[i] = Math.atan2(cross, dot) / (2 * curvStep * sampleSpacing);
  }

  function smoothstep01(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  function circDist(a, b) {
    const d = Math.abs(wrapNorm(a) - wrapNorm(b));
    return d > 0.5 ? 1 - d : d;
  }

  const widthZones = Array.isArray(config.widthZones) && config.widthZones.length > 0 ? config.widthZones : null;
  const bankZones = Array.isArray(config.bankZones) && config.bankZones.length > 0 ? config.bankZones : null;
  const bankAngles = new Float32Array(samples);

  const smoothWin = Math.max(4, Math.round(28 / sampleSpacing));
  for (let i = 0; i < samples; i++) {
    let sum = 0;
    let wSum = 0;
    for (let k = -smoothWin; k <= smoothWin; k++) {
      const w = 1 - Math.abs(k) / (smoothWin + 1);
      sum += Math.abs(curvatures[(i + k + samples) % samples]) * w;
      wSum += w;
    }
    const avgCurv = sum / Math.max(1e-6, wSum);
    const t = Math.max(0, Math.min(1, (avgCurv - 0.0045) / 0.0155));
    const smooth = t * t * (3 - 2 * t);
    const widen = isStreet ? 1.5 : 1.35;
    let hw = baseHalfW + (widthZones ? 0 : smooth * widen);
    if (widthZones) {
      const s = i / samples;
      for (let zIdx = 0; zIdx < widthZones.length; zIdx++) {
        const z = widthZones[zIdx];
        const d = circDist(s, z.sCenter);
        if (d >= z.halfSpan) continue;
        const feather = Math.min(z.halfSpan, Math.max(0.015, Math.min(0.045, z.feather ?? z.halfSpan * 0.65)));
        const w = smoothstep01((z.halfSpan - d) / Math.max(1e-4, feather));
        hw += (z.targetWidth * 0.5 - hw) * w;
      }
    }
    halfWidths[i] = hw;
    streetExtraRunoff[i] = isStreet ? smooth * 0.7 : 0;

    if (bankZones) {
      const s = i / samples;
      let angDeg = 0;
      for (let zIdx = 0; zIdx < bankZones.length; zIdx++) {
        const z = bankZones[zIdx];
        const d = circDist(s, z.sCenter);
        if (d >= z.halfSpan) continue;
        const feather = Math.min(z.halfSpan, Math.max(0.015, Math.min(0.05, z.feather ?? z.halfSpan * 0.65)));
        const w = smoothstep01((z.halfSpan - d) / Math.max(1e-4, feather));
        angDeg += (z.angleDeg - angDeg) * w;
      }
      bankAngles[i] = (angDeg * Math.PI) / 180;
    }
  }

  function getTrackHalfWidth(sNorm) {
    const f = wrapNorm(sNorm) * samples;
    const i0 = Math.floor(f) % samples;
    const i1 = (i0 + 1) % samples;
    const frac = f - Math.floor(f);
    return halfWidths[i0] + (halfWidths[i1] - halfWidths[i0]) * frac;
  }

  function getBankAngle(sNorm) {
    if (!bankZones) return 0;
    const f = wrapNorm(sNorm) * samples;
    const i0 = Math.floor(f) % samples;
    const i1 = (i0 + 1) % samples;
    const frac = f - Math.floor(f);
    return bankAngles[i0] + (bankAngles[i1] - bankAngles[i0]) * frac;
  }

  function getBankOffsetY(sNorm, lateral) {
    if (!bankZones || !lateral) return 0;
    const bank = getBankAngle(sNorm);
    if (Math.abs(bank) < 1e-6) return 0;
    const hw = getTrackHalfWidth(sNorm);
    const absLat = Math.abs(lateral);
    const sign = lateral >= 0 ? 1 : -1;
    const fullZone = hw + 3.65;
    const effAbs = absLat <= fullZone ? absLat : fullZone + (absLat - fullZone) * 0.25;
    return sign * effAbs * Math.tan(bank);
  }

  function getStreetExtraRunoff(sNorm) {
    const f = wrapNorm(sNorm) * samples;
    const i0 = Math.floor(f) % samples;
    const i1 = (i0 + 1) % samples;
    const frac = f - Math.floor(f);
    return streetExtraRunoff[i0] + (streetExtraRunoff[i1] - streetExtraRunoff[i0]) * frac;
  }

  const optWin = Math.max(3, Math.round(18 / sampleSpacing));
  const rawOffsets = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    let sum = 0;
    for (let k = -optWin; k <= optWin; k++) {
      sum += curvatures[(i + k + samples) % samples];
    }
    sum /= optWin * 2 + 1;
    const maxLat = Math.max(1, halfWidths[i] - 2.4);
    rawOffsets[i] = Math.max(-maxLat, Math.min(maxLat, -sum * 215));
    const absCurv = Math.abs(sum);
    recSpeeds[i] = absCurv > 0.00045 ? Math.min(94, Math.sqrt(14.5 / absCurv)) : 94;
  }

  let offsetSrc = rawOffsets;
  const offsetSmoothWin = Math.max(3, Math.round(14 / sampleSpacing));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < samples; i++) {
      let sum = 0;
      for (let k = -offsetSmoothWin; k <= offsetSmoothWin; k++) {
        sum += offsetSrc[(i + k + samples) % samples];
      }
      const maxLat = Math.max(1, halfWidths[i] - 2.4);
      optOffsets[i] = Math.max(-maxLat, Math.min(maxLat, sum / (offsetSmoothWin * 2 + 1)));
    }
    if (pass === 0) offsetSrc = new Float32Array(optOffsets);
  }

  for (let pass = 0; pass < 3; pass++) {
    for (let i = samples - 1; i >= 0; i--) {
      const nextSpd = recSpeeds[(i + 1) % samples];
      const brkSpd = Math.sqrt(nextSpd * nextSpd + 2 * 12.5 * sampleSpacing);
      if (recSpeeds[i] > brkSpd) recSpeeds[i] = brkSpd;
    }
  }

  const pitRange = config.pitRange;
  const pitSide = pitRange.pitSide ?? (pitRange.lateralOffset >= 0 ? 1 : -1);
  const tunnels = Array.isArray(config.tunnels) ? config.tunnels : [];
  function isInTunnel(sNorm) {
    if (!tunnels.length) return false;
    const s = wrapNorm(sNorm);
    for (let i = 0; i < tunnels.length; i++) {
      const t = tunnels[i];
      if (t.startS > t.endS) {
        if (s >= t.startS || s <= t.endS) return true;
      } else if (s >= t.startS && s <= t.endS) {
        return true;
      }
    }
    return false;
  }
  const drsZones = config.drsZones || [];
  const pitNormSpan = normDiff(pitRange.endS, pitRange.startS);
  const pitSpanMeters = pitNormSpan * totalLength;

  function isInPitRange(sNorm) {
    const s = wrapNorm(sNorm);
    return pitRange.startS > pitRange.endS
      ? s >= pitRange.startS || s <= pitRange.endS
      : s >= pitRange.startS && s <= pitRange.endS;
  }

  const pitLimitStartFrac = 0.16;
  const pitLimitEndFrac = 0.86;
  const leftWallPitCut = new Uint8Array(samples);
  let leftCutRuns = [];
  let pitOuterStitchedPts = [];
  let pitInnerDividerPts = [];
  let pitOuterStitchStartM = 0;
  let pitOuterStitchEndM = 0;

  function isLeftWallCutAtIndex(idx) {
    return hasCustomPitSpline ? leftWallPitCut[((idx % samples) + samples) % samples] === 1 : false;
  }

  function isInPitEntryGate(sNorm) {
    if (!hasCustomPitSpline) return false;
    const s = wrapNorm(sNorm);
    const idx = Math.floor(s * samples) % samples;
    if (leftWallPitCut[idx] !== 1) return false;
    return normDiff(s, pitRange.startS) < 0.08 || normDiff(pitRange.startS, s) < 0.03;
  }

  function isInPitExitGate(sNorm) {
    if (!hasCustomPitSpline) return false;
    const s = wrapNorm(sNorm);
    const idx = Math.floor(s * samples) % samples;
    if (leftWallPitCut[idx] !== 1) return false;
    return normDiff(pitRange.endS, s) < 0.08 || normDiff(s, pitRange.endS) < 0.03;
  }

  const pitMaxOffset = Math.abs(pitRange.lateralOffset) + pitRange.width * 0.5 + 0.65;
  const entryLenM = Math.min(82, Math.max(66, pitSpanMeters * 0.16));
  const exitLenM = Math.min(72, Math.max(55, pitSpanMeters * 0.14));
  const entryNorm = entryLenM / totalLength;
  const exitNorm = exitLenM / totalLength;
  const gantryOffsetM = hasCustomPitSpline ? 0 : Math.min(entryLenM * 0.85, 68);
  const pitEntryGantryS = wrapNorm(pitRange.startS + gantryOffsetM / totalLength);

  function getPitWallExpansion(sNorm, base) {
    if (hasCustomPitSpline || !isInPitRange(sNorm)) return base;
    const fIn = normDiff(sNorm, pitRange.startS);
    const fOut = normDiff(pitRange.endS, sNorm);
    const tIn = Math.min(1, Math.max(0, fIn / Math.max(0.004, entryNorm)));
    const tOut = Math.min(1, Math.max(0, fOut / Math.max(0.004, exitNorm)));
    const easeIn = Math.pow(tIn, 0.68);
    const easeOut = tOut * tOut * (3 - 2 * tOut);
    const blend = Math.min(easeIn, easeOut);
    return Math.max(base, base + (pitMaxOffset - base) * blend);
  }

  function getInterlagosLeftRunoff(sNorm) {
    if (config.id !== 'interlagos') return runoffLeft;
    const s = wrapNorm(sNorm);
    let t = 0;
    let target = 4.4;
    if (s >= 0.585 && s <= 0.655) {
      t = Math.min(smoothstep01((s - 0.585) / 0.016), smoothstep01((0.655 - s) / 0.016));
      target = 4.4;
    } else if (s >= 0.815 && s <= 0.905) {
      t = Math.min(smoothstep01((s - 0.815) / 0.018), smoothstep01((0.905 - s) / 0.018));
      target = 4.2;
    }
    return runoffLeft + (target - runoffLeft) * t;
  }

  const runoffZones = Array.isArray(config.runoffZones) && config.runoffZones.length > 0 ? config.runoffZones : null;

  function getCustomSideRunoff(sNorm, side, baseRunoff) {
    if (!runoffZones) return baseRunoff;
    const s = wrapNorm(sNorm);
    let cur = baseRunoff;
    for (let i = 0; i < runoffZones.length; i++) {
      const z = runoffZones[i];
      if (z.side !== 'both' && z.side !== side) continue;
      const d = circDist(s, z.sCenter);
      if (d >= z.halfSpan) continue;
      const feather = Math.min(z.halfSpan, Math.max(0.015, Math.min(0.025, z.feather ?? 0.02)));
      const w = smoothstep01((z.halfSpan - d) / Math.max(1e-4, feather));
      cur += (z.targetRunoff - cur) * w;
    }
    return cur;
  }

  let clampedLeftBounds = null;
  let clampedRightBounds = null;

  function sampleBoundArray(arr, sNorm) {
    const f = wrapNorm(sNorm) * samples;
    const i0 = Math.floor(f) % samples;
    const i1 = (i0 + 1) % samples;
    const frac = f - Math.floor(f);
    return arr[i0] + (arr[i1] - arr[i0]) * frac;
  }

  function getRawLeftWallBound(sNorm) {
    const base = getTrackHalfWidth(sNorm) + getCustomSideRunoff(sNorm, 'left', getInterlagosLeftRunoff(sNorm)) + getStreetExtraRunoff(sNorm);
    return pitSide < 0 ? getPitWallExpansion(sNorm, base) : base;
  }

  function getRawRightWallBound(sNorm = 0) {
    const base = getTrackHalfWidth(sNorm) + getCustomSideRunoff(sNorm, 'right', runoffRight) + getStreetExtraRunoff(sNorm);
    return pitSide > 0 ? getPitWallExpansion(sNorm, base) : base;
  }

  function getLeftWallBound(sNorm) {
    return clampedLeftBounds ? sampleBoundArray(clampedLeftBounds, sNorm) : getRawLeftWallBound(sNorm);
  }

  function getRightWallBound(sNorm = 0) {
    return clampedRightBounds ? sampleBoundArray(clampedRightBounds, sNorm) : getRawRightWallBound(sNorm);
  }

  const dividerOffsetLat = pitSide * (baseHalfW + 1.9);
  function getDividerLat(sNorm) {
    return pitSide * (getTrackHalfWidth(sNorm) + 1.85);
  }

  const divStartNorm = (gantryOffsetM + 10) / totalLength;
  const divEndNorm = Math.max(exitLenM + 22, pitSpanMeters * 0.145) / totalLength;
  function isPitDividerActive(sNorm) {
    if (hasCustomPitSpline) {
      const s = wrapNorm(sNorm);
      return s >= 0.955 || s <= 0.045;
    }
    if (!isInPitRange(sNorm)) return false;
    return normDiff(sNorm, pitRange.startS) > divStartNorm && normDiff(pitRange.endS, sNorm) > divEndNorm;
  }

  function getPitEntryWidth() {
    if (hasCustomPitSpline) return Number(pitRange.width.toFixed(2));
    const wall = pitSide > 0 ? getRightWallBound(pitEntryGantryS) : getLeftWallBound(pitEntryGantryS);
    const hw = getTrackHalfWidth(pitEntryGantryS);
    return Number(Math.max(0, wall - hw).toFixed(2));
  }

  function isInDrsZone(sNorm) {
    const s = wrapNorm(sNorm);
    for (let i = 0; i < drsZones.length; i++) {
      const z = drsZones[i];
      if (z.startS > z.endS) {
        if (s >= z.startS || s <= z.endS) return true;
      } else if (s >= z.startS && s <= z.endS) {
        return true;
      }
    }
    return false;
  }

  function getPointAtNorm(sNorm, lateral, out) {
    const f = wrapNorm(sNorm) * samples;
    const i0 = Math.floor(f) % samples;
    const i1 = (i0 + 1) % samples;
    const frac = f - Math.floor(f);
    const p0 = points[i0];
    const p1 = points[i1];
    const r0 = rights[i0];
    const r1 = rights[i1];
    const t0 = tangents[i0];
    const t1 = tangents[i1];
    const rx = r0.x + (r1.x - r0.x) * frac;
    const rz = r0.z + (r1.z - r0.z) * frac;
    out.x = p0.x + (p1.x - p0.x) * frac + rx * lateral;
    out.y = p0.y + (p1.y - p0.y) * frac;
    out.z = p0.z + (p1.z - p0.z) * frac + rz * lateral;
    out.tx = t0.x + (t1.x - t0.x) * frac;
    out.tz = t0.z + (t1.z - t0.z) * frac;
    return out;
  }

  const pitPoints = [];
  let pitTotalLength = 0;
  let pitBoxDistAlong = 0;
  const pitBoxPt = { x: 0, y: 0, z: 0, tx: 0, tz: -1, yaw: 0, pitFrac: 0.5, distAlong: 0 };

  if (hasCustomPitSpline) {
    const pitVecs = config.pitControlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const pitCurve = new THREE.CatmullRomCurve3(pitVecs, false, 'catmullrom', 0.45);
    pitTotalLength = pitCurve.getLength();
    const pitSegs = Math.max(96, Math.round(pitTotalLength / 4.5));
    const pHalfW = pitRange.width * 0.5;
    let dist = 0;
    let prevPt = null;
    for (let i = 0; i <= pitSegs; i++) {
      const frac = i / pitSegs;
      const pt = pitCurve.getPointAt(frac);
      const tan = pitCurve.getTangentAt(frac).normalize();
      const rx = -tan.z;
      const rz = tan.x;
      if (prevPt) dist += Math.hypot(pt.x - prevPt.x, pt.z - prevPt.z);
      prevPt = pt;
      pitPoints.push({
        x: pt.x,
        y: pt.y,
        z: pt.z,
        lx: pt.x - rx * pHalfW,
        lz: pt.z - rz * pHalfW,
        rx: pt.x + rx * pHalfW,
        rz: pt.z + rz * pHalfW,
        tx: tan.x,
        tz: tan.z,
        rightX: rx,
        rightZ: rz,
        frac,
        distAlong: dist,
      });
    }
    pitTotalLength = dist;
    const boxFrac = pitRange.boxFrac ?? 0.54;
    const boxPos = pitCurve.getPointAt(boxFrac);
    const boxTan = pitCurve.getTangentAt(boxFrac).normalize();
    pitBoxDistAlong = boxFrac * pitTotalLength;
    pitBoxPt.x = boxPos.x;
    pitBoxPt.y = boxPos.y;
    pitBoxPt.z = boxPos.z;
    pitBoxPt.tx = boxTan.x;
    pitBoxPt.tz = boxTan.z;
    pitBoxPt.yaw = Math.atan2(-boxTan.x, -boxTan.z);
    pitBoxPt.pitFrac = boxFrac;
    pitBoxPt.distAlong = pitBoxDistAlong;
  } else {
    const pitSegs = Math.max(72, Math.round(pitSpanMeters / 5));
    const pHalfW = pitRange.width * 0.5;
    const latAbs = Math.abs(pitRange.lateralOffset);
    const outerLatAbs = latAbs + pHalfW;
    let dist = 0;
    let prevPos = null;
    for (let i = 0; i <= pitSegs; i++) {
      const frac = i / pitSegs;
      const s = (pitRange.startS + frac * pitNormSpan) % 1;
      const hw = getTrackHalfWidth(s);
      const innerLatAbs = Math.max(hw + 0.15, latAbs - pHalfW);
      const fIn = normDiff(s, pitRange.startS);
      const fOut = normDiff(pitRange.endS, s);
      const tIn = Math.min(1, Math.max(0, fIn / Math.max(0.004, entryNorm)));
      const tOut = Math.min(1, Math.max(0, fOut / Math.max(0.004, exitNorm)));
      const outerBlend = Math.min(Math.pow(tIn, 0.68), tOut * tOut * (3 - 2 * tOut));
      const innerBlend = Math.min(tIn * tIn, tOut * tOut);
      const innerLat = pitSide * (hw + (innerLatAbs - hw) * innerBlend);
      const outerLat = pitSide * (hw + (outerLatAbs - hw) * outerBlend);
      const leftLat = Math.min(innerLat, outerLat);
      const rightLat = Math.max(innerLat, outerLat);
      const midLat = 0.5 * (leftLat + rightLat);

      const midOut = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
      const leftOut = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
      const rightOut = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
      getPointAtNorm(s, midLat, midOut);
      getPointAtNorm(s, leftLat, leftOut);
      getPointAtNorm(s, rightLat, rightOut);
      if (prevPos) dist += Math.hypot(midOut.x - prevPos.x, midOut.z - prevPos.z);
      prevPos = { x: midOut.x, z: midOut.z };
      pitPoints.push({
        x: midOut.x,
        y: midOut.y,
        z: midOut.z,
        lx: leftOut.x,
        lz: leftOut.z,
        rx: rightOut.x,
        rz: rightOut.z,
        tx: midOut.tx,
        tz: midOut.tz,
        rightX: -midOut.tz,
        rightZ: midOut.tx,
        s,
        frac,
        distAlong: dist,
      });
    }
    pitTotalLength = dist;
    getPointAtNorm(pitRange.boxS, pitRange.lateralOffset, pitBoxPt);
    pitBoxPt.yaw = Math.atan2(-pitBoxPt.tx, -pitBoxPt.tz);
    const bFrac = normDiff(pitRange.boxS, pitRange.startS) / Math.max(1e-4, pitNormSpan);
    pitBoxDistAlong = bFrac * pitTotalLength;
    pitBoxPt.pitFrac = bFrac;
    pitBoxPt.distAlong = pitBoxDistAlong;
  }

  const pitBounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const pitBoundPad = (pitRange.width || 11) * 0.5 + 20;
  for (let i = 0; i < pitPoints.length; i++) {
    const p = pitPoints[i];
    if (p.x < pitBounds.minX) pitBounds.minX = p.x;
    if (p.x > pitBounds.maxX) pitBounds.maxX = p.x;
    if (p.z < pitBounds.minZ) pitBounds.minZ = p.z;
    if (p.z > pitBounds.maxZ) pitBounds.maxZ = p.z;
  }
  if (pitPoints.length > 0) {
    pitBounds.minX -= pitBoundPad;
    pitBounds.maxX += pitBoundPad;
    pitBounds.minZ -= pitBoundPad;
    pitBounds.maxZ += pitBoundPad;
  }

  function isNearPitBounds(x, z) {
    return x >= pitBounds.minX && x <= pitBounds.maxX && z >= pitBounds.minZ && z <= pitBounds.maxZ;
  }

  let pitSplineProjections = 0;
  function projectToPitSpline(wx, wz, out = {}) {
    pitSplineProjections++;
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < pitPoints.length; i++) {
      const p = pitPoints[i];
      const dx = wx - p.x;
      const dz = wz - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    const p = pitPoints[bestIdx];
    const dx = wx - p.x;
    const dz = wz - p.z;
    const along = dx * p.tx + dz * p.tz;
    const lateral = dx * p.rightX + dz * p.rightZ;
    const distAlong = Math.max(0, Math.min(pitTotalLength, p.distAlong + along));
    out.idx = bestIdx;
    out.dist = Math.sqrt(bestD2);
    out.lateral = lateral;
    out.pitFrac = pitTotalLength > 0 ? distAlong / pitTotalLength : 0;
    out.distAlong = distAlong;
    out.distToBox = pitBoxDistAlong - distAlong;
    out.x = p.x;
    out.y = p.y;
    out.z = p.z;
    out.tx = p.tx;
    out.tz = p.tz;
    out.rx = p.rightX;
    out.rz = p.rightZ;
    return out;
  }

  const boxProj = projectToPitSpline(pitBoxPt.x, pitBoxPt.z, {});
  pitBoxDistAlong = boxProj.distAlong;
  pitBoxPt.distAlong = pitBoxDistAlong;
  pitBoxPt.pitIdx = boxProj.idx;
  pitBoxPt.pitFrac = pitTotalLength > 0 ? pitBoxDistAlong / pitTotalLength : pitBoxPt.pitFrac;
  pitSplineProjections = 0;

  const leftWallPts = buildClampedBoundary(points, rights, tangents, (i) => getRawLeftWallBound(i / samples), -1, true);
  const rightWallPts = buildClampedBoundary(points, rights, tangents, (i) => getRawRightWallBound(i / samples), 1, true);
  clampedLeftBounds = new Float32Array(samples);
  clampedRightBounds = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const minBound = halfWidths[i] + 0.9;
    const latL = -((leftWallPts[i].x - points[i].x) * rights[i].x + (leftWallPts[i].z - points[i].z) * rights[i].z);
    if (latL < minBound) {
      leftWallPts[i].x = points[i].x - rights[i].x * minBound;
      leftWallPts[i].z = points[i].z - rights[i].z * minBound;
    }
    clampedLeftBounds[i] = Math.max(minBound, latL);

    const latR = (rightWallPts[i].x - points[i].x) * rights[i].x + (rightWallPts[i].z - points[i].z) * rights[i].z;
    if (latR < minBound) {
      rightWallPts[i].x = points[i].x + rights[i].x * minBound;
      rightWallPts[i].z = points[i].z + rights[i].z * minBound;
    }
    clampedRightBounds[i] = Math.max(minBound, latR);
    if (bankZones) {
      const s = i / samples;
      leftWallPts[i].y = points[i].y + getBankOffsetY(s, -clampedLeftBounds[i]);
      rightWallPts[i].y = points[i].y + getBankOffsetY(s, clampedRightBounds[i]);
    }
  }
  const localSearchWindow = Math.max(14, Math.min(45, Math.ceil(65 / sampleSpacing)));

  function auditWallFolds() {
    const leftFolds = countBoundaryFolds(leftWallPts, tangents, true);
    const rightFolds = countBoundaryFolds(rightWallPts, tangents, true);
    return {
      trackId: config.id,
      leftFolds,
      rightFolds,
      totalFolds: leftFolds + rightFolds,
    };
  }

  if (hasCustomPitSpline && pitPoints.length > 6) {
    const pHalfW = (pitRange.width || 11) * 0.5;
    const cutTol = pHalfW + 1.1;
    const tmpProj = {};
    for (let i = 0; i < samples; i++) {
      const lp = leftWallPts[i];
      projectToPitSpline(lp.x, lp.z, tmpProj);
      if (tmpProj.dist < cutTol) leftWallPitCut[i] = 1;
    }

    leftCutRuns = [];
    let firstUncut = -1;
    for (let i = 0; i < samples; i++) {
      if (leftWallPitCut[i] === 0) {
        firstUncut = i;
        break;
      }
    }
    if (firstUncut >= 0) {
      let curRun = null;
      for (let i = 0; i < samples; i++) {
        const idx = (firstUncut + i) % samples;
        if (leftWallPitCut[idx] === 1) {
          if (curRun) {
            curRun.endIdx = idx;
            curRun.count++;
          } else {
            curRun = { startIdx: idx, endIdx: idx, count: 1 };
          }
        } else if (curRun) {
          leftCutRuns.push(curRun);
          curRun = null;
        }
      }
      if (curRun) leftCutRuns.push(curRun);
    }

    const rawOuter = [];
    for (let i = 0; i < pitPoints.length; i++) {
      const p = pitPoints[i];
      rawOuter.push({
        x: p.x - p.rightX * (pHalfW + 0.3),
        y: p.y,
        z: p.z - p.rightZ * (pHalfW + 0.3),
      });
    }

    const findNearestWallEdge = (pt, isStart) => {
      let bestIdx = -1;
      let bestDist = Infinity;
      for (const run of leftCutRuns) {
        const cand = isStart ? (run.startIdx - 1 + samples) % samples : (run.endIdx + 1) % samples;
        const wp = leftWallPts[cand];
        const d = Math.hypot(wp.x - pt.x, wp.z - pt.z);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = cand;
        }
      }
      return bestIdx;
    };

    const startStitchIdx = findNearestWallEdge(rawOuter[0], true);
    const endStitchIdx = findNearestWallEdge(rawOuter[rawOuter.length - 1], false);
    let trimStart = 0;
    let trimEnd = rawOuter.length - 1;

    if (startStitchIdx >= 0) {
      const wp = leftWallPts[startStitchIdx];
      let bestI = 0;
      let bestD = Infinity;
      for (let i = 0; i < Math.min(20, rawOuter.length); i++) {
        const d = Math.hypot(rawOuter[i].x - wp.x, rawOuter[i].z - wp.z);
        if (d < bestD) {
          bestD = d;
          bestI = i;
        }
      }
      trimStart = bestI;
    }

    if (endStitchIdx >= 0) {
      const wp = leftWallPts[endStitchIdx];
      let bestI = rawOuter.length - 1;
      let bestD = Infinity;
      for (let i = Math.max(0, rawOuter.length - 20); i < rawOuter.length; i++) {
        const d = Math.hypot(rawOuter[i].x - wp.x, rawOuter[i].z - wp.z);
        if (d < bestD) {
          bestD = d;
          bestI = i;
        }
      }
      trimEnd = bestI;
    }

    pitOuterStitchedPts = [];
    if (startStitchIdx >= 0) {
      const wp = leftWallPts[startStitchIdx];
      pitOuterStitchedPts.push({ x: wp.x, y: wp.y, z: wp.z, stitchedToLeftIdx: startStitchIdx });
    }
    for (let i = trimStart; i <= trimEnd; i++) {
      const pt = rawOuter[i];
      const prev = pitOuterStitchedPts[pitOuterStitchedPts.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.z - prev.z) > 0.6) {
        pitOuterStitchedPts.push({ x: pt.x, y: pt.y, z: pt.z });
      }
    }
    if (endStitchIdx >= 0) {
      const wp = leftWallPts[endStitchIdx];
      const last = pitOuterStitchedPts[pitOuterStitchedPts.length - 1];
      if (!last || Math.hypot(wp.x - last.x, wp.z - last.z) > 0.25) {
        pitOuterStitchedPts.push({ x: wp.x, y: wp.y, z: wp.z, stitchedToLeftIdx: endStitchIdx });
      } else {
        last.x = wp.x;
        last.y = wp.y;
        last.z = wp.z;
        last.stitchedToLeftIdx = endStitchIdx;
      }
    }

    if (startStitchIdx >= 0 && pitOuterStitchedPts.length > 0) {
      const wp = leftWallPts[startStitchIdx];
      pitOuterStitchStartM = Number(Math.hypot(pitOuterStitchedPts[0].x - wp.x, pitOuterStitchedPts[0].z - wp.z).toFixed(3));
    }
    if (endStitchIdx >= 0 && pitOuterStitchedPts.length > 0) {
      const wp = leftWallPts[endStitchIdx];
      const last = pitOuterStitchedPts[pitOuterStitchedPts.length - 1];
      pitOuterStitchEndM = Number(Math.hypot(last.x - wp.x, last.z - wp.z).toFixed(3));
    }

    pitInnerDividerPts = [];
    const divProj = {};
    for (let i = 0; i < pitPoints.length; i++) {
      const p = pitPoints[i];
      const dx = p.x + p.rightX * (pHalfW + 0.25);
      const dz = p.z + p.rightZ * (pHalfW + 0.25);
      projectToTrack(dx, dz, -1, divProj);
      if (Math.abs(divProj.lateral) > divProj.halfW + 0.65) {
        pitInnerDividerPts.push({ x: dx, y: p.y, z: dz });
      }
    }
  }

  function auditWallContinuity() {
    const maxMainStep = Math.max(12, sampleSpacing * 3);
    const maxPitStep = 14;
    let wallGaps = 0;
    let maxMainWallStepM = 0;
    let maxPitWallStepM = 0;

    for (let i = 0; i < samples; i++) {
      const a = rightWallPts[i];
      const b = rightWallPts[(i + 1) % samples];
      const step = Math.hypot(b.x - a.x, b.z - a.z);
      if (step > maxMainWallStepM) maxMainWallStepM = step;
      if (step > maxMainStep) wallGaps++;
    }

    let leftCutVertices = 0;
    for (let i = 0; i < samples; i++) {
      if (hasCustomPitSpline && leftWallPitCut[i] === 1) {
        leftCutVertices++;
        continue;
      }
      const next = (i + 1) % samples;
      if (hasCustomPitSpline && leftWallPitCut[next] === 1) continue;
      const a = leftWallPts[i];
      const b = leftWallPts[next];
      const step = Math.hypot(b.x - a.x, b.z - a.z);
      if (step > maxMainWallStepM) maxMainWallStepM = step;
      if (step > maxMainStep) wallGaps++;
    }

    if (hasCustomPitSpline) {
      if (pitOuterStitchedPts.length < 4) {
        wallGaps++;
      } else {
        if (pitOuterStitchStartM > 0.2) wallGaps++;
        if (pitOuterStitchEndM > 0.2) wallGaps++;
        for (let i = 0; i < pitOuterStitchedPts.length - 1; i++) {
          const a = pitOuterStitchedPts[i];
          const b = pitOuterStitchedPts[i + 1];
          const step = Math.hypot(b.x - a.x, b.z - a.z);
          if (step > maxPitWallStepM) maxPitWallStepM = step;
          if (step > maxPitStep) wallGaps++;
        }
      }
      for (const run of leftCutRuns) {
        if (run.count * sampleSpacing > 45) wallGaps++;
      }
    }

    return {
      trackId: config.id,
      wallGaps,
      leftCutVertices,
      leftCutRuns: leftCutRuns.length,
      pitOuterStitchStartM,
      pitOuterStitchEndM,
      maxMainWallStepM: Number(maxMainWallStepM.toFixed(2)),
      maxPitWallStepM: Number(maxPitWallStepM.toFixed(2)),
      passed: wallGaps === 0,
    };
  }

  function projectToTrack(wx, wz, hintIdx = -1, out = {}, prevSNorm = -1) {
    const useHint = hintIdx >= 0;
    const baseIdx = useHint ? ((hintIdx % samples) + samples) % samples : 0;
    const win = useHint ? localSearchWindow : samples;
    let bestIdx = baseIdx;
    let bestD2 = Infinity;

    if (useHint) {
      for (let d = -win; d <= win; d++) {
        const idx = (baseIdx + d + samples) % samples;
        const pt = points[idx];
        const dx = wx - pt.x;
        const dz = wz - pt.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
      if (bestD2 > 75 * 75) {
        for (let idx = 0; idx < samples; idx++) {
          const pt = points[idx];
          const dx = wx - pt.x;
          const dz = wz - pt.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = idx;
          }
        }
      }
    } else {
      for (let idx = 0; idx < samples; idx++) {
        const pt = points[idx];
        const dx = wx - pt.x;
        const dz = wz - pt.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
    }

    const pt = points[bestIdx];
    const right = rights[bestIdx];
    const tan = tangents[bestIdx];
    const pNext = points[(bestIdx + 1) % samples];
    const pPrev = points[(bestIdx - 1 + samples) % samples];
    const dx = wx - pt.x;
    const dz = wz - pt.z;
    const along = dx * tan.x + dz * tan.z;
    const t = Math.max(-1, Math.min(1, along / sampleSpacing));
    const interpY = t >= 0 ? pt.y + (pNext.y - pt.y) * t : pt.y + (pPrev.y - pt.y) * -t;
    const lateral = dx * right.x + dz * right.z;
    let sNorm = ((bestIdx + along / sampleSpacing) / samples + 1) % 1;

    if (prevSNorm >= 0 && bestD2 < 50 * 50 && Math.min(normDiff(sNorm, prevSNorm), normDiff(prevSNorm, sNorm)) > 0.15) {
      const fallbackIdx = Math.floor(wrapNorm(prevSNorm) * samples) % samples;
      const fPt = points[fallbackIdx];
      const fRight = rights[fallbackIdx];
      const fTan = tangents[fallbackIdx];
      bestIdx = fallbackIdx;
      sNorm = prevSNorm;
      const fLat = (wx - fPt.x) * fRight.x + (wz - fPt.z) * fRight.z;
      const fBank = getBankAngle(sNorm);
      const fBankOff = getBankOffsetY(sNorm, fLat);
      out.idx = bestIdx;
      out.lateral = fLat;
      out.sNorm = sNorm;
      out.halfW = halfWidths[fallbackIdx];
      out.trackY = fPt.y;
      out.surfaceY = fPt.y + fBankOff + 0.16;
      out.y = out.surfaceY;
      out.slope = Math.atan2(points[(fallbackIdx + 1) % samples].y - points[(fallbackIdx - 1 + samples) % samples].y, 2 * sampleSpacing);
      out.bankAngle = fBank;
      out.tx = fTan.x;
      out.tz = fTan.z;
      out.rx = fRight.x;
      out.rz = fRight.z;
      out.tangent = fTan;
      out.right = fRight;
      out.center = fPt;
      return out;
    }

    const hw = getTrackHalfWidth(sNorm);
    const absLat = Math.abs(lateral);
    const inPitExpand = !hasCustomPitSpline && isInPitRange(sNorm) && lateral * pitSide > 0;
    let surfOff = 0.16;
    if (inPitExpand && absLat >= hw) {
      surfOff = 0.158;
    } else if (absLat <= hw - 0.3) {
      surfOff = 0.16;
    } else if (absLat < hw + 0.15) {
      surfOff = inPitExpand ? 0.16 : 0.16 + 0.02 * ((absLat - (hw - 0.3)) / 0.45);
    } else if (absLat <= hw + 1.25) {
      surfOff = 0.18;
    } else if (!isStreet && absLat <= hw + 3.65) {
      if (absLat < hw + 1.5) {
        const k = (absLat - (hw + 1.25)) / 0.25;
        surfOff = 0.18 + (0.09 - 0.18) * k;
      } else {
        surfOff = 0.09;
      }
    } else {
      surfOff = isStreet ? 0.155 : 0.03;
    }

    const safeY = Number.isFinite(interpY) ? interpY : pt.y;
    const bankAngle = inPitExpand && absLat >= hw ? 0 : getBankAngle(sNorm);
    const bankOffY = inPitExpand && absLat >= hw ? 0 : getBankOffsetY(sNorm, lateral);
    out.idx = bestIdx;
    out.lateral = lateral;
    out.sNorm = sNorm;
    out.halfW = hw;
    out.trackY = safeY;
    out.surfaceY = safeY + bankOffY + surfOff;
    out.y = out.surfaceY;
    out.slope = Math.atan2(pNext.y - pPrev.y, 2 * sampleSpacing);
    out.bankAngle = bankAngle;
    out.tx = tan.x;
    out.tz = tan.z;
    out.rx = right.x;
    out.rz = right.z;
    out.tangent = tan;
    out.right = right;
    out.center = pt;
    return out;
  }

  const skipLeftCurbFn = (idx) => {
    if (pitSide > 0) return false;
    const s0 = idx / samples;
    const s1 = ((idx + 1) % samples) / samples;
    return hasCustomPitSpline
      ? isInPitEntryGate(s0) || isInPitEntryGate(s1) || isInPitExitGate(s0) || isInPitExitGate(s1)
      : isInPitRange(s0) || isInPitRange(s1);
  };

  const skipRightCurbFn = (idx) => {
    if (pitSide <= 0 || hasCustomPitSpline) return false;
    const s0 = idx / samples;
    const s1 = ((idx + 1) % samples) / samples;
    return isInPitRange(s0) || isInPitRange(s1);
  };

  let pitEntryGantryIdx = 3;
  if (hasCustomPitSpline && pitPoints.length > 10) {
    const tmp = {};
    pitEntryGantryIdx = Math.min(14, pitPoints.length - 4);
    for (let i = 4; i < Math.min(pitPoints.length - 6, 36); i++) {
      const p = pitPoints[i];
      projectToTrack(p.x, p.z, -1, tmp);
      if (Math.abs(tmp.lateral) >= tmp.halfW + 4.5) {
        pitEntryGantryIdx = i;
        break;
      }
    }
  }

  const pitEntryGantryPos =
    hasCustomPitSpline && pitPoints[pitEntryGantryIdx]
      ? { x: pitPoints[pitEntryGantryIdx].x, z: pitPoints[pitEntryGantryIdx].z }
      : (() => {
          const out = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
          const hw = getTrackHalfWidth(pitEntryGantryS);
          const wall = pitSide > 0 ? getRightWallBound(pitEntryGantryS) : getLeftWallBound(pitEntryGantryS);
          getPointAtNorm(pitEntryGantryS, pitSide * (hw + Math.max(3.5, (wall - hw) * 0.5)), out);
          return { x: out.x, z: out.z };
        })();

  // Runoff / gravel surface (left + right shoulders merged so walls never bridge over asphalt on steep curves)
  const runoffParts = [];
  if (bankZones) {
    runoffParts.push(
      buildRibbonGeometry(
        samples,
        points,
        (i) => {
          const p = points[i];
          const r = rights[i];
          const s = i / samples;
          const hw = halfWidths[i];
          const inOff = Math.max(0, hw - 0.15);
          const midOff = Math.min(clampedLeftBounds[i], hw + 3.65);
          return {
            lx: p.x - r.x * midOff,
            lz: p.z - r.z * midOff,
            rx: p.x - r.x * inOff,
            rz: p.z - r.z * inOff,
            yL: p.y + getBankOffsetY(s, -midOff),
            yR: p.y + getBankOffsetY(s, -inOff),
          };
        },
        isStreet ? 0.14 : 0.02,
        1,
        null,
        true
      ),
      buildRibbonGeometry(
        samples,
        points,
        (i) => {
          const p = points[i];
          const r = rights[i];
          const s = i / samples;
          const hw = halfWidths[i];
          const midOff = Math.min(clampedLeftBounds[i], hw + 3.65);
          return {
            lx: leftWallPts[i].x,
            lz: leftWallPts[i].z,
            rx: p.x - r.x * midOff,
            rz: p.z - r.z * midOff,
            yL: leftWallPts[i].y,
            yR: p.y + getBankOffsetY(s, -midOff),
          };
        },
        isStreet ? 0.14 : 0.02,
        1,
        null,
        true
      ),
      buildRibbonGeometry(
        samples,
        points,
        (i) => {
          const p = points[i];
          const r = rights[i];
          const s = i / samples;
          const hw = halfWidths[i];
          const inOff = Math.max(0, hw - 0.15);
          const midOff = Math.min(clampedRightBounds[i], hw + 3.65);
          return {
            lx: p.x + r.x * inOff,
            lz: p.z + r.z * inOff,
            rx: p.x + r.x * midOff,
            rz: p.z + r.z * midOff,
            yL: p.y + getBankOffsetY(s, inOff),
            yR: p.y + getBankOffsetY(s, midOff),
          };
        },
        isStreet ? 0.14 : 0.02,
        1,
        null,
        true
      ),
      buildRibbonGeometry(
        samples,
        points,
        (i) => {
          const p = points[i];
          const r = rights[i];
          const s = i / samples;
          const hw = halfWidths[i];
          const midOff = Math.min(clampedRightBounds[i], hw + 3.65);
          return {
            lx: p.x + r.x * midOff,
            lz: p.z + r.z * midOff,
            rx: rightWallPts[i].x,
            rz: rightWallPts[i].z,
            yL: p.y + getBankOffsetY(s, midOff),
            yR: rightWallPts[i].y,
          };
        },
        isStreet ? 0.14 : 0.02,
        1,
        null,
        true
      )
    );
  } else {
    runoffParts.push(
      buildRibbonGeometry(
        samples,
        points,
        (i) => {
          const p = points[i];
          const r = rights[i];
          const inOff = Math.max(0, halfWidths[i] - 0.15);
          return {
            lx: leftWallPts[i].x,
            lz: leftWallPts[i].z,
            rx: p.x - r.x * inOff,
            rz: p.z - r.z * inOff,
            y: p.y,
          };
        },
        isStreet ? 0.14 : 0.02,
        1,
        null,
        true
      ),
      buildRibbonGeometry(
        samples,
        points,
        (i) => {
          const p = points[i];
          const r = rights[i];
          const inOff = Math.max(0, halfWidths[i] - 0.15);
          return {
            lx: p.x + r.x * inOff,
            lz: p.z + r.z * inOff,
            rx: rightWallPts[i].x,
            rz: rightWallPts[i].z,
            y: p.y,
          };
        },
        isStreet ? 0.14 : 0.02,
        1,
        null,
        true
      )
    );
  }
  const runoffGeo = mergeGeometries(runoffParts, false);
  for (let i = 0; i < runoffParts.length; i++) runoffParts[i].dispose();
  const runoffMat = isStreet
    ? new THREE.MeshStandardMaterial({ color: 0x353b45, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide })
    : assets.materials.gravel;
  const runoffMesh = new THREE.Mesh(runoffGeo, runoffMat);
  runoffMesh.receiveShadow = true;
  group.add(runoffMesh);

  if (!isStreet) {
    const gL = buildRibbonGeometry(
      samples,
      points,
      (i) => {
        const p = points[i];
        const r = rights[i];
        const s = i / samples;
        const hw = halfWidths[i];
        const inOff = hw + 1.15;
        const outOff = Math.max(hw + 1.2, Math.min(hw + 3.6, (clampedLeftBounds ? clampedLeftBounds[i] : hw + 3.6) - 0.05));
        return {
          lx: p.x - r.x * outOff,
          lz: p.z - r.z * outOff,
          rx: p.x - r.x * inOff,
          rz: p.z - r.z * inOff,
          y: p.y,
          yL: p.y + getBankOffsetY(s, -outOff),
          yR: p.y + getBankOffsetY(s, -inOff),
        };
      },
      0.08,
      1,
      skipLeftCurbFn,
      true
    );
    const gR = buildRibbonGeometry(
      samples,
      points,
      (i) => {
        const p = points[i];
        const r = rights[i];
        const s = i / samples;
        const hw = halfWidths[i];
        const inOff = hw + 1.15;
        const outOff = Math.max(hw + 1.2, Math.min(hw + 3.6, (clampedRightBounds ? clampedRightBounds[i] : hw + 3.6) - 0.05));
        return {
          lx: p.x + r.x * inOff,
          lz: p.z + r.z * inOff,
          rx: p.x + r.x * outOff,
          rz: p.z + r.z * outOff,
          y: p.y,
          yL: p.y + getBankOffsetY(s, inOff),
          yR: p.y + getBankOffsetY(s, outOff),
        };
      },
      0.08,
      1,
      skipRightCurbFn,
      true
    );
    const grassBorderMesh = new THREE.Mesh(
      mergeGeometries([gL, gR]),
      new THREE.MeshStandardMaterial({ color: 0x264a20, roughness: 0.9, metalness: 0, side: THREE.DoubleSide })
    );
    gL.dispose();
    gR.dispose();
    grassBorderMesh.receiveShadow = true;
    group.add(grassBorderMesh);
  }

  // Main asphalt road
  const roadGeo = buildRibbonGeometry(
    samples,
    points,
    (i) => {
      const p = points[i];
      const r = rights[i];
      const s = i / samples;
      const hw = halfWidths[i];
      return {
        lx: p.x - r.x * hw,
        lz: p.z - r.z * hw,
        rx: p.x + r.x * hw,
        rz: p.z + r.z * hw,
        y: p.y,
        yL: p.y + getBankOffsetY(s, -hw),
        yR: p.y + getBankOffsetY(s, hw),
      };
    },
    0.15,
    1,
    null,
    true
  );
  const roadMesh = new THREE.Mesh(roadGeo, assets.materials.asphalt);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Pit lane asphalt
  const pitRoadGeo = buildRibbonGeometry(
    pitPoints.length - 1,
    pitPoints,
    (i) => ({ lx: pitPoints[i].lx, lz: pitPoints[i].lz, rx: pitPoints[i].rx, rz: pitPoints[i].rz, y: pitPoints[i].y }),
    0.148,
    1,
    null,
    false
  );
  const pitRoadMesh = new THREE.Mesh(pitRoadGeo, assets.materials.asphalt);
  pitRoadMesh.receiveShadow = true;
  group.add(pitRoadMesh);

  // Pit guide line
  const pitGuideGeo = buildRibbonGeometry(
    pitPoints.length - 1,
    pitPoints,
    (i) => {
      const p = pitPoints[i];
      return { lx: p.x - p.rightX * 0.62, lz: p.z - p.rightZ * 0.62, rx: p.x + p.rightX * 0.62, rz: p.z + p.rightZ * 0.62, y: p.y };
    },
    0.1528,
    Math.max(12, Math.round(pitTotalLength / 18)),
    null,
    false
  );
  const pitGuideMat = new THREE.MeshBasicMaterial({
    map: createPitGuideTexture(),
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  const pitGuideMesh = new THREE.Mesh(pitGuideGeo, pitGuideMat);
  group.add(pitGuideMesh);

  function updatePitGuideLine(car, forceShow = false) {
    if (!pitGuideMesh) return;
    const active = !!(forceShow || (car && (car.inPitLane || car.punctured || car.frontWing < 70 || car.timePenalty > 0)));
    pitGuideMat.opacity = active ? 0.9 : 0.28;
  }

  // Pit entry chevron strip on main track
  const entryLeadM = 130;
  const entrySegs = 38;
  const entryStartS = wrapNorm(pitEntryGantryS - metersToNorm(entryLeadM, { totalLength }));
  const entryNormLen = metersToNorm(entryLeadM + (hasCustomPitSpline ? 8 : 22), { totalLength });
  const entrySamples = [];
  for (let i = 0; i <= entrySegs; i++) {
    const t = i / entrySegs;
    const s = wrapNorm(entryStartS + t * entryNormLen);
    const hw = getTrackHalfWidth(s);
    const lat = pitSide * (hasCustomPitSpline ? (hw - 2 + t * t * 3.8) : (hw - 1.8 + t * t * 5.2));
    const lPt = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
    const rPt = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
    getPointAtNorm(s, lat - 1.45, lPt);
    getPointAtNorm(s, lat + 1.45, rPt);
    const inPitExp = isInPitRange(s);
    entrySamples.push({
      lx: lPt.x,
      lz: lPt.z,
      rx: rPt.x,
      rz: rPt.z,
      y: lPt.y,
      yL: lPt.y + (inPitExp && Math.abs(lat - 1.45) >= hw ? 0 : getBankOffsetY(s, lat - 1.45)),
      yR: rPt.y + (inPitExp && Math.abs(lat + 1.45) >= hw ? 0 : getBankOffsetY(s, lat + 1.45)),
    });
  }
  const entryGeo = buildRibbonGeometry(entrySamples.length - 1, entrySamples, (i) => entrySamples[i], 0.1525, 12, null, false);
  const entryMesh = new THREE.Mesh(
    entryGeo,
    new THREE.MeshBasicMaterial({
      map: createPitGuideTexture(),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );
  group.add(entryMesh);

  // Curbs
  const curbL = buildRibbonGeometry(
    samples,
    points,
    (i) => {
      const p = points[i];
      const r = rights[i];
      const s = i / samples;
      const hw = halfWidths[i];
      return {
        lx: p.x - r.x * (hw + 1.3),
        lz: p.z - r.z * (hw + 1.3),
        rx: p.x - r.x * (hw - 0.12),
        rz: p.z - r.z * (hw - 0.12),
        y: p.y,
        yL: p.y + getBankOffsetY(s, -(hw + 1.3)),
        yR: p.y + getBankOffsetY(s, -(hw - 0.12)),
      };
    },
    0.195,
    1,
    skipLeftCurbFn,
    true
  );
  const curbR = buildRibbonGeometry(
    samples,
    points,
    (i) => {
      const p = points[i];
      const r = rights[i];
      const s = i / samples;
      const hw = halfWidths[i];
      return {
        lx: p.x + r.x * (hw - 0.12),
        lz: p.z + r.z * (hw - 0.12),
        rx: p.x + r.x * (hw + 1.3),
        rz: p.z + r.z * (hw + 1.3),
        y: p.y,
        yL: p.y + getBankOffsetY(s, hw - 0.12),
        yR: p.y + getBankOffsetY(s, hw + 1.3),
      };
    },
    0.195,
    1,
    skipRightCurbFn,
    true
  );
  const curbMat = config.curbStyle === 'interlagos' && assets.materials.curbBrazil ? assets.materials.curbBrazil : assets.materials.curb;
  const curbMesh = new THREE.Mesh(mergeGeometries([curbL, curbR]), curbMat);
  curbL.dispose();
  curbR.dispose();
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  // Rubbered-in racing groove
  const grooveGeo = buildRibbonGeometry(
    samples,
    points,
    (i) => {
      const p = points[i];
      const r = rights[i];
      const s = i / samples;
      const off = optOffsets[i];
      return {
        lx: p.x + r.x * (off - 1.75),
        lz: p.z + r.z * (off - 1.75),
        rx: p.x + r.x * (off + 1.75),
        rz: p.z + r.z * (off + 1.75),
        y: p.y,
        yL: p.y + getBankOffsetY(s, off - 1.75),
        yR: p.y + getBankOffsetY(s, off + 1.75),
      };
    },
    0.151,
    24,
    null,
    true
  );
  group.add(
    new THREE.Mesh(
      grooveGeo,
      new THREE.MeshBasicMaterial({
        color: 0x090b10,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    )
  );

  // Start/Finish checkered line
  const startLineW = halfWidths[0] * 2;
  const startLineMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(startLineW, 2.6),
    new THREE.MeshBasicMaterial({
      map: createStartLineTexture(),
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );
  startLineMesh.rotation.order = 'YZX';
  startLineMesh.rotation.y = Math.atan2(-tangents[0].x, -tangents[0].z);
  startLineMesh.rotation.z = bankAngles[0] || 0;
  startLineMesh.rotation.x = -Math.PI / 2;
  startLineMesh.position.set(points[0].x, points[0].y + 0.153, points[0].z);
  group.add(startLineMesh);

  // Green DRS activation lines (2.0m), detectS markers & roadside DRS boards
  const drsLineMat = new THREE.MeshBasicMaterial({
    color: 0x00e676,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const drsDetMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const drsBoardMat = new THREE.MeshBasicMaterial({ color: 0x00e676 });
  const drsPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

  const drsPostMats = [];
  const drsBoardMats = [];
  for (let i = 0; i < drsZones.length; i++) {
    const s = wrapNorm(drsZones[i].startS);
    const idx = Math.floor(s * samples) % samples;
    const p = points[idx];
    const r = rights[idx];
    const t = tangents[idx];
    const yaw = Math.atan2(-t.x, -t.z);

    const drsLine = new THREE.Mesh(new THREE.PlaneGeometry(halfWidths[idx] * 2, 2.0), drsLineMat);
    drsLine.rotation.order = 'YZX';
    drsLine.rotation.y = yaw;
    drsLine.rotation.z = bankAngles[idx] || 0;
    drsLine.rotation.x = -Math.PI / 2;
    drsLine.position.set(p.x, p.y + 0.154, p.z);
    group.add(drsLine);

    const dS = wrapNorm(drsZones[i].detectS);
    const dIdx = Math.floor(dS * samples) % samples;
    const dp = points[dIdx];
    const dt = tangents[dIdx];
    const detLine = new THREE.Mesh(new THREE.PlaneGeometry(halfWidths[dIdx] * 2, 0.75), drsDetMat);
    detLine.rotation.order = 'YZX';
    detLine.rotation.y = Math.atan2(-dt.x, -dt.z);
    detLine.rotation.z = bankAngles[dIdx] || 0;
    detLine.rotation.x = -Math.PI / 2;
    detLine.position.set(dp.x, dp.y + 0.1538, dp.z);
    group.add(detLine);

    // Collect roadside DRS standing boards on both sides at startS
    for (const side of [-1, 1]) {
      if (side < 0 && isLeftWallCutAtIndex(idx)) continue;
      const lat = (side > 0 ? getRightWallBound(s) : getLeftWallBound(s)) + 0.65;
      const bx = p.x + r.x * side * lat;
      const bz = p.z + r.z * side * lat;
      const baseY = p.y + getBankOffsetY(s, side * lat);
      drsPostMats.push({ x: bx, y: baseY + 1.2, z: bz, yaw: 0 });
      drsBoardMats.push({ x: bx, y: baseY + 2.35, z: bz, yaw });
    }
  }
  if (drsPostMats.length > 0) {
    const tmpObj = new THREE.Object3D();
    const postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 2.4, 0.16), drsPostMat, drsPostMats.length);
    const boardInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.75, 0.18), drsBoardMat, drsBoardMats.length);
    postInst.frustumCulled = false;
    boardInst.frustumCulled = false;
    for (let i = 0; i < drsPostMats.length; i++) {
      const pm = drsPostMats[i];
      tmpObj.position.set(pm.x, pm.y, pm.z);
      tmpObj.rotation.set(0, pm.yaw, 0);
      tmpObj.updateMatrix();
      postInst.setMatrixAt(i, tmpObj.matrix);

      const bm = drsBoardMats[i];
      tmpObj.position.set(bm.x, bm.y, bm.z);
      tmpObj.rotation.set(0, bm.yaw, 0);
      tmpObj.updateMatrix();
      boardInst.setMatrixAt(i, tmpObj.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    boardInst.instanceMatrix.needsUpdate = true;
    group.add(postInst, boardInst);
  }

  // 3D Dynamic Racing Line
  const rlPos = new Float32Array((samples + 1) * 2 * 3);
  const rlUv = new Float32Array((samples + 1) * 2 * 2);
  const rlCol = new Float32Array((samples + 1) * 2 * 3);
  const rlIdx = [];
  for (let i = 0; i <= samples; i++) {
    const idx = i % samples;
    const s = idx / samples;
    const p = points[idx];
    const r = rights[idx];
    const off = optOffsets[idx];
    const cx = p.x + r.x * off;
    const cz = p.z + r.z * off;
    const cyL = p.y + getBankOffsetY(s, off - 0.34) + 0.152;
    const cyR = p.y + getBankOffsetY(s, off + 0.34) + 0.152;
    const pBase = i * 6;
    rlPos[pBase] = cx - r.x * 0.34;
    rlPos[pBase + 1] = cyL;
    rlPos[pBase + 2] = cz - r.z * 0.34;
    rlPos[pBase + 3] = cx + r.x * 0.34;
    rlPos[pBase + 4] = cyR;
    rlPos[pBase + 5] = cz + r.z * 0.34;

    const uBase = i * 4;
    rlUv[uBase] = 0;
    rlUv[uBase + 1] = i / samples;
    rlUv[uBase + 2] = 1;
    rlUv[uBase + 3] = i / samples;

    rlCol[pBase] = 0;
    rlCol[pBase + 1] = 1;
    rlCol[pBase + 2] = 0.45;
    rlCol[pBase + 3] = 0;
    rlCol[pBase + 4] = 1;
    rlCol[pBase + 5] = 0.45;

    if (i < samples) {
      const a = i * 2;
      rlIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const rlGeo = new THREE.BufferGeometry();
  rlGeo.setAttribute('position', new THREE.BufferAttribute(rlPos, 3));
  rlGeo.setAttribute('uv', new THREE.BufferAttribute(rlUv, 2));
  rlGeo.setAttribute('color', new THREE.BufferAttribute(rlCol, 3));
  rlGeo.setIndex(rlIdx);

  const rlMat = new THREE.MeshBasicMaterial({
    map: createRacingLineTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const rlMesh = new THREE.Mesh(rlGeo, rlMat);
  group.add(rlMesh);
  env.setRacingLineMat(rlMat);

  let rlFullInit = false;
  function updateRacingLine(car, showOrMode) {
    const mode = showOrMode === false || showOrMode === 'off' ? 'off' : showOrMode === 'braking' ? 'braking' : 'full';
    const visible = mode !== 'off';
    rlMesh.visible = visible;
    if (!visible || !car) return;
    const spd = car.speed;
    const centerIdx = ((car.trackIdx || 0) % samples + samples) % samples;
    const win = rlFullInit ? 80 : samples;
    const startOff = rlFullInit ? -24 : 0;
    const endOff = rlFullInit ? win : samples;
    rlFullInit = true;

    for (let d = startOff; d <= endOff; d++) {
      const idx = (centerIdx + d + samples) % samples;
      const diff = spd - recSpeeds[idx];
      let r = 0.08;
      let g = 0.90;
      let b = 0.48;
      if (mode === 'braking' && diff <= -3.5) {
        // Dim flat-out straight sections in 'braking' mode so only braking/corner zones stand out
        r = 0.06;
        g = 0.09;
        b = 0.12;
      } else if (diff > -4) {
        const t = Math.min(1, (diff + 4) / 10);
        if (t < 0.5) {
          const u = t * 2;
          r = 0.08 + u * 0.92;
          g = 0.90 - u * 0.08;
          b = 0.48 * (1 - u);
        } else {
          const u = (t - 0.5) * 2;
          r = 1.0;
          g = 0.82 - u * 0.68;
          b = u * 0.14;
        }
      }
      const base = idx * 6;
      rlCol[base] = r;
      rlCol[base + 1] = g;
      rlCol[base + 2] = b;
      rlCol[base + 3] = r;
      rlCol[base + 4] = g;
      rlCol[base + 5] = b;
      if (idx === 0) {
        const lastBase = samples * 6;
        rlCol[lastBase] = r;
        rlCol[lastBase + 1] = g;
        rlCol[lastBase + 2] = b;
        rlCol[lastBase + 3] = r;
        rlCol[lastBase + 4] = g;
        rlCol[lastBase + 5] = b;
      }
    }
    rlGeo.attributes.color.needsUpdate = true;
  }

  function dispose() {
    const sharedMats = new Set(Object.values(assets.materials));
    scene.remove(group);
    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        const mat = obj.material;
        if (mat && !sharedMats.has(mat)) {
          mat.map?.dispose?.();
          mat.normalMap?.dispose?.();
          mat.roughnessMap?.dispose?.();
          mat.dispose?.();
        }
      }
    });
  }

  return {
    id: config.id,
    name: config.name,
    shortName: config.shortName || config.name,
    country: config.country,
    type: config.type || 'circuit',
    dailySeed: config.dailySeed || null,
    dailyBiome: config.dailyBiome || null,
    dailyBiomeLabel: config.dailyBiomeLabel || null,
    dailyTopo: config.dailyTopo || null,
    dailyStyle: config.dailyStyle || null,
    runoffZones: runoffZones || [],
    bankZones: bankZones || [],
    widthZones: widthZones || [],
    brakingZones: Array.isArray(config.brakingZones) ? config.brakingZones : null,
    defaultTheme: config.defaultTheme || null,
    hasCustomPitSpline,
    samples,
    sampleSpacing,
    trackWidth,
    halfWidths,
    bankAngles,
    runoffLeft,
    runoffRight,
    runoffWidth,
    totalLaps: config.totalLaps || 5,
    totalLength,
    points,
    tangents,
    rights,
    curvatures,
    recSpeeds,
    optOffsets,
    leftWallPts,
    rightWallPts,
    leftWallPitCut,
    pitOuterStitchedPts,
    pitInnerDividerPts,
    isLeftWallCutAtIndex,
    auditWallContinuity,
    pitRange,
    pitSide,
    tunnels,
    isInTunnel,
    curbStyle: config.curbStyle || 'default',
    pitPoints,
    pitTotalLength,
    pitBoxDistAlong,
    pitBoxPt,
    pitEntryGantryS,
    pitEntryGantryIdx,
    pitEntryGantryPos,
    pitLimitStartFrac,
    pitLimitEndFrac,
    updatePitGuideLine,
    dividerOffsetLat,
    drsZones,
    bounds: { minX, maxX, minZ, maxZ },
    getTrackHalfWidth,
    getBankAngle,
    getBankOffsetY,
    getDividerLat,
    getPitEntryWidth,
    isInPitRange,
    isInPitEntryGate,
    isInPitExitGate,
    isPitDividerActive,
    getLeftWallBound,
    getRightWallBound,
    isInDrsZone,
    getPointAtNorm,
    projectToTrack,
    projectToPitSpline,
    isNearPitBounds,
    getPitSplineProjections: () => pitSplineProjections,
    resetPitSplineProjections: () => { pitSplineProjections = 0; },
    auditWallFolds,
    updateRacingLine,
    dispose,
  };
}
