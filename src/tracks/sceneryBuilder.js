import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { metersToSamples, metersToNorm } from '../config/constants.js';

function createSignTexture(text, bg = '#f8fafc', fg = '#0f172a', border = '#e10600', fontSize = 42) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 112);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 102);
  ctx.fillStyle = fg;
  ctx.font = `900 ${fontSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 58, 224);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPitGarageTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#181e29';
  ctx.fillRect(0, 0, 1024, 256);

  const teams = [
    { name: 'APEX GP', col: '#e10600' },
    { name: 'RED BULL', col: '#1e3b8a' },
    { name: 'FERRARI', col: '#c80f2e' },
    { name: 'McLAREN', col: '#f97316' },
    { name: 'MERCEDES', col: '#14b8a6' },
    { name: 'ASTON', col: '#047857' },
    { name: 'ALPINE', col: '#2563eb' },
    { name: 'WILLIAMS', col: '#0284c7' },
    { name: 'VCARB', col: '#1d4ed8' },
    { name: 'HAAS', col: '#dc2626' },
  ];

  // Upper glass hospitality floor strip
  ctx.fillStyle = '#0f2840';
  ctx.fillRect(0, 0, 1024, 58);
  ctx.fillStyle = 'rgba(125, 211, 252, 0.25)';
  for (let x = 8; x < 1024; x += 64) {
    ctx.fillRect(x, 8, 50, 42);
  }

  const bayW = 1024 / 10;
  teams.forEach((t, i) => {
    const x = i * bayW;
    // Dividing concrete pillar
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, 58, 7, 198);
    // Team header fascia sign
    ctx.fillStyle = t.col;
    ctx.fillRect(x + 7, 60, bayW - 9, 28);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.name, x + 7 + (bayW - 9) * 0.5, 74, bayW - 14);
    // Recessed roller shutter door
    ctx.fillStyle = '#0b1019';
    ctx.fillRect(x + 11, 94, bayW - 17, 158);
    ctx.fillStyle = '#1e293b';
    for (let y = 100; y < 248; y += 10) {
      ctx.fillRect(x + 13, y, bayW - 21, 5);
    }
    // Overhead garage LED bar
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(x + 16, 91, bayW - 27, 4);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSponsorBoardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const panels = [
    { txt: 'APEX OIL', bg: '#e10600', fg: '#ffffff' },
    { txt: 'KRONOS', bg: '#0f172a', fg: '#38bdf8' },
    { txt: 'VELOCE', bg: '#facc15', fg: '#0f172a' },
    { txt: 'NOVA', bg: '#047857', fg: '#f8fafc' },
  ];
  const pw = 512 / panels.length;
  panels.forEach((p, i) => {
    const x = i * pw;
    ctx.fillStyle = p.bg;
    ctx.fillRect(x, 0, pw, 128);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 2, 2, pw - 4, 124);
    ctx.fillStyle = p.fg;
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.txt, x + pw * 0.5, 64, pw - 14);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBarrierStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 128, 64, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPitEntryArrowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = '#00e5ff';
  ctx.beginPath();
  ctx.moveTo(64, 16);
  ctx.lineTo(112, 92);
  ctx.lineTo(82, 92);
  ctx.lineTo(82, 165);
  ctx.lineTo(46, 165);
  ctx.lineTo(46, 92);
  ctx.lineTo(16, 92);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd600';
  ctx.font = '900 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIT', 64, 214);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlassFacadeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1e4e79');
  grad.addColorStop(0.5, '#163b5c');
  grad.addColorStop(1, '#0f2840');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // ~21 floors per repeat (~3.2-3.5m/floor on 55-95m towers)
  for (let y = 0; y < 256; y += 12) {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(0, y + 3, 256, 2);
  }
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 2, 256);
  }
  // Diagonal sky reflection sheen
  ctx.fillStyle = 'rgba(224, 242, 254, 0.10)';
  ctx.beginPath();
  ctx.moveTo(0, 40);
  ctx.lineTo(256, 130);
  ctx.lineTo(256, 180);
  ctx.lineTo(0, 90);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createConcreteFacadeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 256, 256);

  // ~13 floors per repeat (~3.2-3.5m/floor on 18-68m buildings)
  for (let y = 0; y < 256; y += 20) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, y, 256, 7);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, y + 7, 256, 9);
    ctx.fillStyle = '#475569';
    for (let x = 8; x < 256; x += 32) {
      ctx.fillRect(x, y + 7, 18, 9);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNightWindowEmissiveTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 6; y < 256; y += 20) {
    for (let x = 6; x < 256; x += 32) {
      if (((y * 5 + x * 3) % 13) < 4) {
        ctx.fillStyle = (x + y) % 3 === 0 ? '#7dd3fc' : '#fde68a';
        ctx.fillRect(x, y, 20, 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftParticleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.52)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCatchFenceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)';
  ctx.lineWidth = 2;
  for (let i = -64; i < 128; i += 12) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 64, 64);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 64, 0);
    ctx.lineTo(i, 64);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
  ctx.fillRect(0, 0, 4, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function extrudeBarrier(strip, yOffset, height, closed = true, uvScale = 0.08) {
  const n = strip.length;
  if (n < 2) return null;
  const segCount = closed ? n : n - 1;
  const pos = [];
  const uvs = [];
  const rows = new Array(segCount + 1);
  let dist = 0;

  for (let i = 0; i <= segCount; i++) {
    const p = closed ? strip[i % n] : strip[i];
    if (i > 0) {
      const prev = rows[i - 1];
      dist += Math.hypot(p.ix - prev.ix, p.iz - prev.iz);
    }
    rows[i] = {
      ix: p.ix,
      iz: p.iz,
      ox: p.ox,
      oz: p.oz,
      y0: p.y + yOffset,
      y1: p.y + yOffset + height,
      v: dist * uvScale,
    };
  }

  const pushQuad = (x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, v0, v1) => {
    pos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x0, y0, z0, x2, y2, z2, x3, y3, z3);
    uvs.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
  };

  for (let i = 0; i < segCount; i++) {
    const a = rows[i];
    const b = rows[i + 1];
    pushQuad(a.ix, a.y0, a.iz, a.ix, a.y1, a.iz, b.ix, b.y1, b.iz, b.ix, b.y0, b.iz, a.v, b.v);
    pushQuad(a.ix, a.y1, a.iz, a.ox, a.y1, a.oz, b.ox, b.y1, b.oz, b.ix, b.y1, b.iz, a.v, b.v);
    pushQuad(a.ox, a.y1, a.oz, a.ox, a.y0, a.oz, b.ox, b.y0, b.oz, b.ox, b.y1, b.oz, a.v, b.v);
  }

  if (!closed) {
    const a = rows[0];
    const b = rows[segCount];
    pushQuad(a.ox, a.y0, a.oz, a.ox, a.y1, a.oz, a.ix, a.y1, a.iz, a.ix, a.y0, a.iz, 0, 1);
    pushQuad(b.ix, b.y0, b.iz, b.ix, b.y1, b.iz, b.ox, b.y1, b.oz, b.ox, b.y0, b.oz, 0, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function computeBarrierStrip(pts, sideSign, thickness, closed = true, taperedEnds = false, inset = 0) {
  const n = pts.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const cur = pts[i];
    const next = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz * sideSign;
    const nz = tx * sideSign;
    let w = thickness;
    if (taperedEnds && !closed) {
      const edgeDist = Math.min(i, n - 1 - i);
      if (edgeDist === 0) w = Math.max(0.14, thickness * 0.28);
      else if (edgeDist === 1) w = Math.max(0.24, thickness * 0.62);
    }
    const ix = cur.x + nx * inset;
    const iz = cur.z + nz * inset;
    out[i] = { ix, iz, ox: ix + nx * w, oz: iz + nz * w, y: cur.y };
  }
  return out;
}

function splitMaskedRuns(count, isMaskedFn) {
  const runs = [];
  let start = -1;
  for (let i = 0; i < count; i++) {
    if (isMaskedFn(i)) {
      start = i;
      break;
    }
  }
  if (start < 0) return null;
  let cur = [];
  for (let i = 0; i < count; i++) {
    const idx = (start + i) % count;
    if (isMaskedFn(idx)) {
      if (cur.length >= 2) runs.push(cur);
      cur = [];
    } else {
      cur.push(idx);
    }
  }
  if (cur.length >= 2) runs.push(cur);
  return runs;
}

function isClearOfTrack(x, z, radius, track, margin = 4) {
  const n = track.samples;
  for (let i = 0; i < n; i++) {
    const p = track.points[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const s = i / n;
    const maxW = Math.max(track.getLeftWallBound(s), track.getRightWallBound(s));
    const minDist = radius + maxW + margin;
    if (dx * dx + dz * dz < minDist * minDist) return false;
  }
  const pitPts = track.pitPoints || [];
  const pHalfW = (track.pitRange?.width || 11) * 0.5;
  const pMinDist = radius + pHalfW + margin;
  const pMinD2 = pMinDist * pMinDist;
  for (let i = 0; i < pitPts.length; i++) {
    const p = pitPts[i];
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz < pMinD2) return false;
  }
  return true;
}

function overlapsTrack(x, z, radius, track) {
  const n = track.samples;
  for (let i = 0; i < n; i++) {
    const p = track.points[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const s = i / n;
    const maxW = Math.max(track.getLeftWallBound(s), track.getRightWallBound(s));
    const minDist = radius + maxW + 0.5;
    if (dx * dx + dz * dz < minDist * minDist) return true;
  }
  const pitPts = track.pitPoints || [];
  const pHalfW = (track.pitRange?.width || 11) * 0.5;
  const pMinDist = radius + pHalfW + 0.5;
  const pMinD2 = pMinDist * pMinDist;
  for (let i = 0; i < pitPts.length; i++) {
    const p = pitPts[i];
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz < pMinD2) return true;
  }
  return false;
}

function detectBrakingZones(track) {
  const zones = [];
  const n = track.samples;
  const minSep = metersToSamples(240, track);
  for (let i = 0; i < n; i++) {
    const prev = track.recSpeeds[(i - 2 + n) % n];
    const cur = track.recSpeeds[i];
    const next = track.recSpeeds[(i + 2) % n];
    if (
      cur < 46 &&
      cur <= prev &&
      cur <= next &&
      (zones.length === 0 || (i - zones[zones.length - 1] > minSep && n - i + zones[0] > minSep))
    ) {
      zones.push(i);
      if (zones.length >= 6) break;
    }
  }
  return zones.length > 0 ? zones : [Math.floor(n * 0.12), Math.floor(n * 0.45), Math.floor(n * 0.78)];
}

export function buildScenery(scene, track, assets, env) {
  const group = new THREE.Group();
  group.name = `scenery_${track.id}`;
  scene.add(group);

  const n = track.samples;
  const baseHalfW = track.getTrackHalfWidth(0);
  const isStreet = track.type === 'street';
  const hasCustomPit = !!track.hasCustomPitSpline;
  const dummy = new THREE.Object3D();
  const detailObjects = [];
  const buildingNightMats = [];
  const placedBounds = { buildings: [], grandstands: [], trees: [], garage: null };

  // Terrain mesh
  const centerX = (track.bounds.minX + track.bounds.maxX) * 0.5;
  const centerZ = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
  const spanX = Math.max(2400, track.bounds.maxX - track.bounds.minX + 1200);
  const spanZ = Math.max(2400, track.bounds.maxZ - track.bounds.minZ + 1200);
  const terrainSize = Math.max(spanX, spanZ);
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 64, 64);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const vColors = new Float32Array(posAttr.count * 3);
  const colA = new THREE.Color(isStreet ? 0x262c36 : 0x4b5f38);
  const colB = new THREE.Color(isStreet ? 0x333b4a : 0x5b6e42);
  const colMid = new THREE.Color(0x2d3d25);
  const colRock = new THREE.Color(0x6b5f4c);
  const colPeak = new THREE.Color(0x757168);
  const tmpCol = new THREE.Color();
  const step = Math.max(4, Math.floor(n / 180));

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i) + centerX;
    const vz = posAttr.getZ(i) + centerZ;
    posAttr.setX(i, vx);
    posAttr.setZ(i, vz);

    let bestD2 = Infinity;
    let nearestY = 0;
    for (let k = 0; k < n; k += step) {
      const p = track.points[k];
      const dx = vx - p.x;
      const dz = vz - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        nearestY = p.y;
      }
    }
    const dist = Math.sqrt(bestD2);
    let vy = nearestY - 0.52;
    if (!isStreet && dist >= 55) {
      const noise = Math.sin(vx * 0.006) * Math.cos(vz * 0.005) * 0.5 + 0.5;
      const hill = Math.min(1, (dist - 55) / 300);
      vy = nearestY - 0.5 + hill * hill * (18 + noise * 44);
    }
    posAttr.setY(i, vy);

    if (isStreet) {
      tmpCol.copy(colA).lerp(colB, (Math.sin(vx * 0.02 + vz * 0.02) * 0.5 + 0.5) * 0.45);
    } else if (vy < 8) {
      tmpCol.copy(colA).lerp(colB, (Math.sin(vx * 0.03 + vz * 0.025) * 0.5 + 0.5) * 0.4);
    } else if (vy < 22) {
      tmpCol.copy(colB).lerp(colMid, (vy - 8) / 14);
    } else if (vy < 42) {
      tmpCol.copy(colMid).lerp(colRock, (vy - 22) / 20);
    } else {
      tmpCol.copy(colRock).lerp(colPeak, Math.min(1, (vy - 42) / 30));
    }

    vColors[i * 3] = tmpCol.r;
    vColors[i * 3 + 1] = tmpCol.g;
    vColors[i * 3 + 2] = tmpCol.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(vColors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMat = isStreet
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 })
    : assets.materials.grass;
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Track barriers
  const wallThick = 0.55;
  const wallHeight = 1.2;
  const wallMat = new THREE.MeshStandardMaterial({
    color: isStreet ? 0x9ca3af : 0xb8bfc8,
    roughness: 0.86,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const stripeMat = isStreet
    ? new THREE.MeshStandardMaterial({
        map: createBarrierStripeTexture(),
        roughness: 0.55,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
    : null;

  if (hasCustomPit) {
    const runs = splitMaskedRuns(n, (i) => track.isLeftWallCutAtIndex(i));
    if (runs) {
      for (const run of runs) {
        const pts = run.map((idx) => track.leftWallPts[idx]);
        const strip = computeBarrierStrip(pts, -1, wallThick, false, true, 0);
        const geo = extrudeBarrier(strip, 0, wallHeight, false);
        if (geo) group.add(new THREE.Mesh(geo, wallMat));
        if (isStreet && stripeMat) {
          const sStrip = computeBarrierStrip(pts, -1, wallThick + 0.04, false, true, -0.02);
          const sGeo = extrudeBarrier(sStrip, wallHeight, 0.22, false, 0.12);
          if (sGeo) group.add(new THREE.Mesh(sGeo, stripeMat));
        }
      }
    }
  } else {
    const strip = computeBarrierStrip(track.leftWallPts, -1, wallThick, true, false, 0);
    const geo = extrudeBarrier(strip, 0, wallHeight, true);
    if (geo) group.add(new THREE.Mesh(geo, wallMat));
    if (isStreet && stripeMat) {
      const sStrip = computeBarrierStrip(track.leftWallPts, -1, wallThick + 0.04, true, false, -0.02);
      const sGeo = extrudeBarrier(sStrip, wallHeight, 0.22, true, 0.12);
      if (sGeo) group.add(new THREE.Mesh(sGeo, stripeMat));
    }
  }

  const rStrip = computeBarrierStrip(track.rightWallPts, 1, wallThick, true, false, 0);
  const rGeo = extrudeBarrier(rStrip, 0, wallHeight, true);
  if (rGeo) group.add(new THREE.Mesh(rGeo, wallMat));
  if (isStreet && stripeMat) {
    const rsStrip = computeBarrierStrip(track.rightWallPts, 1, wallThick + 0.04, true, false, -0.02);
    const rsGeo = extrudeBarrier(rsStrip, wallHeight, 0.22, true, 0.12);
    if (rsGeo) group.add(new THREE.Mesh(rsGeo, stripeMat));
  }

  if (hasCustomPit && track.pitPoints && track.pitPoints.length > 6) {
    const outerPts = track.pitOuterStitchedPts || [];
    if (outerPts.length >= 2) {
      const strip = computeBarrierStrip(outerPts, -1, wallThick, false, false, 0);
      const geo = extrudeBarrier(strip, 0, wallHeight, false);
      if (geo) group.add(new THREE.Mesh(geo, wallMat));
      if (isStreet && stripeMat) {
        const sStrip = computeBarrierStrip(outerPts, -1, wallThick + 0.04, false, false, -0.02);
        const sGeo = extrudeBarrier(sStrip, wallHeight, 0.22, false, 0.12);
        if (sGeo) group.add(new THREE.Mesh(sGeo, stripeMat));
      }
    }
    const divPts = track.pitInnerDividerPts || [];
    if (divPts.length >= 2) {
      const dStrip = computeBarrierStrip(divPts, 1, 0.45, false, true, 0);
      const dGeo = extrudeBarrier(dStrip, 0, 0.98, false);
      if (dGeo) group.add(new THREE.Mesh(dGeo, wallMat));
    }
  } else {
    const startIdx = Math.floor(track.pitRange.startS * n) % n;
    const divPts = [];
    for (let i = 0; i < n; i++) {
      const idx = (startIdx + i) % n;
      const s = idx / n;
      if (track.isPitDividerActive(s)) {
        const p = track.points[idx];
        const r = track.rights[idx];
        const lat = Math.abs(track.getDividerLat(s));
        divPts.push({ x: p.x - r.x * lat, y: p.y, z: p.z - r.z * lat });
      } else if (divPts.length > 0) {
        break;
      }
    }
    if (divPts.length >= 2) {
      const dStrip = computeBarrierStrip(divPts, -1, 0.52, false, true, -0.26);
      const dGeo = extrudeBarrier(dStrip, 0, 0.96, false);
      if (dGeo) group.add(new THREE.Mesh(dGeo, wallMat));
    }
  }

  // Grandstands (1:1 F1 scale: ~7.2m deep, 7.8-8.2m total roof height)
  const gsNorms = [0.025, 0.14, 0.3, 0.48, 0.66, 0.82];
  const gsRadius = Math.hypot(3.8, 21);
  const grandstands = [];
  for (let i = 0; i < gsNorms.length; i++) {
    const s = gsNorms[i];
    const idx = Math.floor(s * n) % n;
    const p = track.points[idx];
    const r = track.rights[idx];
    const t = track.tangents[idx];
    const prefSide = i % 2 === 0 ? 1 : -1;
    let placed = null;
    for (const side of [prefSide, -prefSide]) {
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      for (let stepIdx = 0; stepIdx <= 5; stepIdx++) {
        const off = bound + gsRadius + 5.5 + stepIdx * 12;
        const gx = p.x + r.x * off * side;
        const gz = p.z + r.z * off * side;
        if (isClearOfTrack(gx, gz, gsRadius, track, 4)) {
          placed = { gx, gz, y: p.y, yaw: Math.atan2(t.x, t.z), side, off, p, r };
          break;
        }
      }
      if (placed) break;
    }
    if (placed) {
      grandstands.push(placed);
      placedBounds.grandstands.push({ x: placed.gx, z: placed.gz, radius: gsRadius });
    }
  }

  if (grandstands.length > 0) {
    const paintGeoColor = (geo, hex) => {
      const count = geo.attributes.position.count;
      const cols = new Float32Array(count * 3);
      tmpCol.setHex(hex);
      for (let i = 0; i < count; i++) {
        cols[i * 3] = tmpCol.r;
        cols[i * 3 + 1] = tmpCol.g;
        cols[i * 3 + 2] = tmpCol.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      return geo;
    };

    // 1. Stepped concrete grandstand body (1.6m base + 6x0.55m tiers + 6.2m rear wall + 2 side cheeks)
    const gsParts = [];
    const baseGeo = paintGeoColor(new THREE.BoxGeometry(7.2, 1.6, 42), 0x64748b);
    baseGeo.translate(0, 0.8, 0);
    gsParts.push(baseGeo);

    const tierCount = 6;
    for (let tIdx = 0; tIdx < tierCount; tIdx++) {
      const yTop = 1.6 + (tIdx + 1) * 0.55;
      const h = yTop - 1.4;
      const cx = 2.55 - tIdx * 0.95;
      const tierGeo = paintGeoColor(new THREE.BoxGeometry(1.02, h, 41.4), 0x334155);
      tierGeo.translate(cx, 1.4 + h * 0.5, 0);
      gsParts.push(tierGeo);
    }

    const rearWallGeo = paintGeoColor(new THREE.BoxGeometry(0.45, 6.2, 42), 0x64748b);
    rearWallGeo.translate(-3.38, 3.1, 0);
    gsParts.push(rearWallGeo);

    for (const zSide of [-1, 1]) {
      const sideLow = paintGeoColor(new THREE.BoxGeometry(7.0, 2.2, 0.4), 0x64748b);
      sideLow.translate(0, 1.1, zSide * 20.8);
      gsParts.push(sideLow);
      const sideHigh = paintGeoColor(new THREE.BoxGeometry(4.2, 3.0, 0.4), 0x64748b);
      sideHigh.translate(-1.5, 3.7, zSide * 20.8);
      gsParts.push(sideHigh);
    }

    const gsBodyGeo = mergeGeometries(gsParts, false);
    gsParts.forEach((g) => g.dispose());
    const gsBodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 });
    const gsBody = new THREE.InstancedMesh(gsBodyGeo, gsBodyMat, grandstands.length);

    // 2. Exposed 0.42m steel columns in front of rear wall + cantilevered roof beams + front rail
    const frameParts = [];
    const colZ = [-19.2, -9.6, 0, 9.6, 19.2];
    for (const cz of colZ) {
      const colGeo = new THREE.BoxGeometry(0.42, 7.2, 0.42);
      colGeo.translate(-2.92, 3.6, cz);
      frameParts.push(colGeo);

      const armGeo = new THREE.BoxGeometry(7.6, 0.28, 0.34);
      armGeo.rotateZ(0.14);
      armGeo.translate(0.2, 7.6, cz);
      frameParts.push(armGeo);

      const braceGeo = new THREE.BoxGeometry(0.24, 1.9, 0.24);
      braceGeo.rotateZ(-0.68);
      braceGeo.translate(-2.15, 6.65, cz);
      frameParts.push(braceGeo);
    }
    const frontRailGeo = new THREE.BoxGeometry(0.12, 0.48, 41.4);
    frontRailGeo.translate(3.32, 2.35, 0);
    frameParts.push(frontRailGeo);

    const frameGeo = mergeGeometries(frameParts, false);
    frameParts.forEach((g) => g.dispose());
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.68 });
    const gsFrame = new THREE.InstancedMesh(frameGeo, frameMat, grandstands.length);

    // 3. Bright metallic F1-trimmed canopy roof (7.8-8.2m height, lit underside)
    const roofCanvas = document.createElement('canvas');
    roofCanvas.width = 128;
    roofCanvas.height = 64;
    const rCtx = roofCanvas.getContext('2d');
    rCtx.fillStyle = '#cbd5e1';
    rCtx.fillRect(0, 0, 128, 64);
    rCtx.fillStyle = '#e10600';
    rCtx.fillRect(0, 0, 128, 12);
    rCtx.fillStyle = '#ffffff';
    rCtx.fillRect(0, 12, 128, 7);
    const roofTex = new THREE.CanvasTexture(roofCanvas);
    roofTex.colorSpace = THREE.SRGBColorSpace;

    const roofBodyGeo = new THREE.BoxGeometry(8.6, 0.34, 43.0);
    roofBodyGeo.rotateZ(0.14);
    roofBodyGeo.translate(0.3, 7.75, 0);
    const roofTrimGeo = new THREE.BoxGeometry(0.28, 0.52, 43.1);
    roofTrimGeo.translate(4.55, 8.32, 0);
    const gsRoofGeo = mergeGeometries([roofBodyGeo, roofTrimGeo], false);
    roofBodyGeo.dispose();
    roofTrimGeo.dispose();
    const gsRoofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.65,
      metalness: 0.15,
      emissive: 0x334155,
      emissiveIntensity: 0.35,
    });
    const gsRoof = new THREE.InstancedMesh(gsRoofGeo, gsRoofMat, grandstands.length);

    grandstands.forEach((gs, i) => {
      const faceYaw = gs.side > 0 ? gs.yaw : gs.yaw + Math.PI;
      dummy.position.set(gs.gx, gs.y, gs.gz);
      dummy.rotation.set(0, faceYaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      gsBody.setMatrixAt(i, dummy.matrix);
      gsFrame.setMatrixAt(i, dummy.matrix);
      gsRoof.setMatrixAt(i, dummy.matrix);
    });
    gsBody.instanceMatrix.needsUpdate = true;
    gsFrame.instanceMatrix.needsUpdate = true;
    gsRoof.instanceMatrix.needsUpdate = true;
    group.add(gsBody, gsFrame, gsRoof);

    // 4. Grandstand 3D spectators seated ON TOP of each stepped tier (~1.05m spacing, natural muted palette)
    const colsPerStand = 38;
    const dotsPerStand = tierCount * colsPerStand;
    const crowdMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.36, 0.58, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.04 }),
      grandstands.length * dotsPerStand
    );
    const crowdPalette = [0xf1f5f9, 0x334155, 0x1e3a8a, 0x991b1b, 0x18181b, 0x3f6212, 0xb45309, 0x475569];
    const cTmp = new THREE.Color();
    let cIdx = 0;
    grandstands.forEach((gs, gIdx) => {
      const faceYaw = gs.side > 0 ? gs.yaw : gs.yaw + Math.PI;
      const cosY = Math.cos(faceYaw);
      const sinY = Math.sin(faceYaw);
      for (let row = 0; row < tierCount; row++) {
        const lx = 2.55 - row * 0.95;
        const ySeat = gs.y + 1.6 + (row + 1) * 0.55 + 0.29;
        for (let col = 0; col < colsPerStand; col++) {
          const jitter = ((col * 13 + row * 7 + gIdx * 5) % 5 - 2) * 0.08;
          const lz = -19.8 + col * (39.6 / (colsPerStand - 1)) + jitter;
          dummy.position.set(gs.gx + lx * cosY + lz * sinY, ySeat, gs.gz - lx * sinY + lz * cosY);
          dummy.rotation.set(0, faceYaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          crowdMesh.setMatrixAt(cIdx, dummy.matrix);
          cTmp.setHex(crowdPalette[(col * 5 + row * 3 + gIdx * 11) % crowdPalette.length]);
          crowdMesh.setColorAt(cIdx, cTmp);
          cIdx++;
        }
      }
    });
    crowdMesh.instanceMatrix.needsUpdate = true;
    if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
    group.add(crowdMesh);
    detailObjects.push(crowdMesh);
  }

  // Trackside Sponsor Ad Billboards (1 InstancedMesh draw call, glows at night)
  {
    const adTex = createSignTexture('APEX F1 • PIRELLI • ROLEX', '#0f172a', '#f8fafc', '#e10600', 18);
    const adMat = new THREE.MeshStandardMaterial({
      map: adTex,
      emissiveMap: adTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
      roughness: 0.45,
    });
    const adList = [];
    for (let i = 0; i < 24; i++) {
      const idx = Math.floor((i / 24) * n);
      const s = idx / n;
      const side = i % 2 === 0 ? 1 : -1;
      if (side < 0 && track.isLeftWallCutAtIndex(idx)) continue;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 1.25;
      const ax = p.x + r.x * side * bound;
      const az = p.z + r.z * side * bound;
      if (!overlapsTrack(ax, az, 1.0, track)) {
        adList.push({ x: ax, y: p.y + 1.45, z: az, yaw: Math.atan2(-r.x * side, -r.z * side) });
      }
    }
    if (adList.length > 0) {
      const adMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(8.2, 1.5, 0.25), adMat, adList.length);
      adList.forEach((a, i) => {
        dummy.position.set(a.x, a.y, a.z);
        dummy.rotation.set(0, a.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        adMesh.setMatrixAt(i, dummy.matrix);
      });
      adMesh.instanceMatrix.needsUpdate = true;
      group.add(adMesh);
      detailObjects.push(adMesh);
    }
  }

  let blimpGroup = null;
  let blimpCenter = { x: centerX, z: centerZ };

  // City buildings + My Dinh Stadium (street) or Horizon Mountains + Blimp + Trees (circuit)
  if (isStreet) {
    // Iconic My Dinh National Stadium landmark placed safely outside the street track
    const stRad = 52;
    let stPlaced = null;
    for (let i = 0; i < 12 && !stPlaced; i++) {
      const idx = Math.floor(((0.18 + i * 0.06) % 1) * n);
      const s = idx / n;
      const p = track.points[idx];
      const r = track.rights[idx];
      for (const side of [1, -1]) {
        const off = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + stRad + 16;
        const sx = p.x + r.x * side * off;
        const sz = p.z + r.z * side * off;
        if (isClearOfTrack(sx, sz, stRad, track, 8)) {
          stPlaced = { x: sx, y: p.y, z: sz, yaw: Math.atan2(track.tangents[idx].x, track.tangents[idx].z) };
          break;
        }
      }
    }
    if (stPlaced) {
      const stGroup = new THREE.Group();
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(46, 40, 18, 24, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.2, side: THREE.DoubleSide })
      );
      bowl.position.y = 9;
      const roof = new THREE.Mesh(
        new THREE.TorusGeometry(42, 4.2, 8, 28, Math.PI * 1.45),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x38bdf8, emissiveIntensity: 0.28, roughness: 0.35 })
      );
      roof.rotation.x = Math.PI / 2;
      roof.position.y = 18.5;
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(44, 1.5, 6, 24, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xe10600, emissive: 0xff2a2a, emissiveIntensity: 0.35, roughness: 0.3 })
      );
      arch.position.y = 18;
      stGroup.add(bowl, roof, arch);
      stGroup.position.set(stPlaced.x, stPlaced.y, stPlaced.z);
      stGroup.rotation.y = stPlaced.yaw;
      group.add(stGroup);
    }

    // Sidewalk urban trees along Hanoi streets
    const sTrees = [];
    for (let i = 0; i < 44; i++) {
      const idx = Math.floor((i / 44) * n);
      const s = idx / n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const side = i % 2 === 0 ? 1 : -1;
      if (side < 0 && track.isLeftWallCutAtIndex(idx)) continue;
      const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 4.8;
      const tx = p.x + r.x * side * bound;
      const tz = p.z + r.z * side * bound;
      if (isClearOfTrack(tx, tz, 2.6, track, 2.2)) {
        sTrees.push({ tx, tz, y: p.y, sc: 0.72 + (i % 3) * 0.14 });
        placedBounds.trees.push({ x: tx, z: tz, radius: 2.6 });
      }
    }
    if (sTrees.length > 0) {
      const stTrunk = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.28, 0.38, 4.0, 5),
        new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.92 }),
        sTrees.length
      );
      const stCrown = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(2.2, 0),
        new THREE.MeshStandardMaterial({ color: 0x2f5e32, roughness: 0.9 }),
        sTrees.length
      );
      sTrees.forEach((tr, i) => {
        dummy.position.set(tr.tx, tr.y + 2.0 * tr.sc, tr.tz);
        dummy.rotation.set(0, i, 0);
        dummy.scale.setScalar(tr.sc);
        dummy.updateMatrix();
        stTrunk.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tr.tx, tr.y + 4.8 * tr.sc, tr.tz);
        dummy.updateMatrix();
        stCrown.setMatrixAt(i, dummy.matrix);
      });
      stTrunk.instanceMatrix.needsUpdate = true;
      stCrown.instanceMatrix.needsUpdate = true;
      group.add(stTrunk, stCrown);
      detailObjects.push(stTrunk, stCrown);
    }
    const rcApproxX = track.points[0].x + track.rights[0].x * (track.getRightWallBound(0) + 14);
    const rcApproxZ = track.points[0].z + track.rights[0].z * (track.getRightWallBound(0) + 14);
    const bldgs = [];
    for (let i = 0; i < 110; i++) {
      const idx = Math.floor((i / 110) * n);
      const s = idx / n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const style = i % 4;
      const bw = style === 3 ? 22 + (i % 3) * 5 : 16 + (i % 4) * 4.5;
      const bh =
        style === 3
          ? 18 + (i % 3) * 4
          : style === 0
            ? 55 + (i % 5) * 10
            : 36 + (i % 5) * 8;
      const bd = style === 3 ? 18 + (i % 3) * 4 : 16 + ((i * 3) % 4) * 4.5;
      const rad = Math.hypot(bw * 0.5, bd * 0.5);
      const prefSide = i % 2 === 0 ? 1 : -1;
      let placed = null;
      for (const side of [prefSide, -prefSide]) {
        const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
        for (let k = 0; k < 8; k++) {
          const off = bound + rad + 16 + (i % 4) * 10 + k * 14;
          const bx = p.x + r.x * side * off;
          const bz = p.z + r.z * side * off;
          if (Math.hypot(bx - rcApproxX, bz - rcApproxZ) < rad + 26) continue;
          if (!isClearOfTrack(bx, bz, rad, track, 4)) continue;

          let blocked = false;
          for (let gIdx = 0; gIdx < placedBounds.grandstands.length; gIdx++) {
            const g = placedBounds.grandstands[gIdx];
            if (Math.hypot(bx - g.x, bz - g.z) < rad + g.radius + 6) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          for (let bIdx = 0; bIdx < placedBounds.buildings.length; bIdx++) {
            const b = placedBounds.buildings[bIdx];
            if (Math.hypot(bx - b.x, bz - b.z) < rad + b.radius + 3) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          if (
            track.pitBoxPt &&
            Math.hypot(bx - track.pitBoxPt.x, bz - track.pitBoxPt.z) < rad + 28
          ) {
            continue;
          }
          if (
            placedBounds.garage &&
            Math.hypot(bx - placedBounds.garage.x, bz - placedBounds.garage.z) < rad + placedBounds.garage.radius + 4
          ) {
            continue;
          }

          placed = { bx, bz, y: p.y, bw, bh, bd, yaw: Math.atan2(t.x, t.z), radius: rad, style };
          break;
        }
        if (placed) break;
      }
      if (placed) {
        bldgs.push(placed);
        placedBounds.buildings.push({ x: placed.bx, z: placed.bz, radius: placed.radius });
      }
    }
    if (bldgs.length > 0) {
      const glassTex = createGlassFacadeTexture();
      const concreteTex = createConcreteFacadeTexture();
      const nightWinTex = createNightWindowEmissiveTexture();

      // 1. Blue Reflective Glass Tower (unit height 1, centered at y=0.5)
      const gMain = new THREE.BoxGeometry(0.92, 0.86, 0.92);
      gMain.translate(0, 0.43, 0);
      const gCrown = new THREE.BoxGeometry(0.76, 0.14, 0.76);
      gCrown.translate(0, 0.93, 0);
      const glassTowerGeo = mergeGeometries([gMain, gCrown], false);
      gMain.dispose();
      gCrown.dispose();
      const glassTowerMat = new THREE.MeshStandardMaterial({
        map: glassTex,
        emissiveMap: nightWinTex,
        emissive: 0xbae6fd,
        emissiveIntensity: 0.0,
        roughness: 0.14,
        metalness: 0.82,
        envMapIntensity: 1.35,
      });

      // 2. Stepped Gray Concrete Building with Balconies
      const cBase = new THREE.BoxGeometry(1.0, 0.55, 1.0);
      cBase.translate(0, 0.275, 0);
      const cMid = new THREE.BoxGeometry(0.86, 0.30, 0.86);
      cMid.translate(0, 0.70, 0);
      const cTop = new THREE.BoxGeometry(0.68, 0.15, 0.68);
      cTop.translate(0, 0.925, 0);
      const concreteGeo = mergeGeometries([cBase, cMid, cTop], false);
      cBase.dispose();
      cMid.dispose();
      cTop.dispose();
      const concreteMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        emissiveMap: nightWinTex,
        emissive: 0xfde68a,
        emissiveIntensity: 0.0,
        roughness: 0.78,
        metalness: 0.12,
      });

      // 3. Modern Chamfered Twin Towers on Podium
      const twPod = new THREE.BoxGeometry(1.0, 0.18, 0.96);
      twPod.translate(0, 0.09, 0);
      const twL = new THREE.CylinderGeometry(0.24, 0.26, 0.82, 8);
      twL.translate(-0.24, 0.59, 0);
      const twR = new THREE.CylinderGeometry(0.24, 0.26, 0.74, 8);
      twR.translate(0.24, 0.55, 0);
      const twinGeo = mergeGeometries([twPod, twL, twR], false);
      twPod.dispose();
      twL.dispose();
      twR.dispose();
      const twinMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        map: glassTex,
        emissiveMap: nightWinTex,
        emissive: 0x93c5fd,
        emissiveIntensity: 0.0,
        roughness: 0.28,
        metalness: 0.70,
        envMapIntensity: 1.15,
      });

      // 4. Commercial Podium with Minimalist LED Band
      const pBody = new THREE.BoxGeometry(1.0, 0.88, 1.0);
      pBody.translate(0, 0.44, 0);
      const pRoof = new THREE.BoxGeometry(1.04, 0.12, 1.04);
      pRoof.translate(0, 0.94, 0);
      const podiumGeo = mergeGeometries([pBody, pRoof], false);
      pBody.dispose();
      pRoof.dispose();
      const podiumMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        map: concreteTex,
        emissiveMap: nightWinTex,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.0,
        roughness: 0.55,
        metalness: 0.35,
      });

      buildingNightMats.push(glassTowerMat, concreteMat, twinMat, podiumMat);

      const styleGroups = [[], [], [], []];
      bldgs.forEach((b) => styleGroups[b.style].push(b));
      const styleDefs = [
        { geo: glassTowerGeo, mat: glassTowerMat, list: styleGroups[0] },
        { geo: concreteGeo, mat: concreteMat, list: styleGroups[1] },
        { geo: twinGeo, mat: twinMat, list: styleGroups[2] },
        { geo: podiumGeo, mat: podiumMat, list: styleGroups[3] },
      ];
      styleDefs.forEach(({ geo, mat, list }) => {
        if (list.length === 0) {
          geo.dispose();
          return;
        }
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((b, idx) => {
          dummy.position.set(b.bx, b.y, b.bz);
          dummy.rotation.set(0, b.yaw, 0);
          dummy.scale.set(b.bw, b.bh, b.bd);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        group.add(mesh);
      });

      // Minimalist LED fascia strips on commercial podiums (1 InstancedMesh)
      if (styleGroups[3].length > 0) {
        const ledBandGeo = new THREE.BoxGeometry(1.05, 0.06, 1.05);
        const ledBandMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
        const ledBandMesh = new THREE.InstancedMesh(ledBandGeo, ledBandMat, styleGroups[3].length);
        styleGroups[3].forEach((b, idx) => {
          dummy.position.set(b.bx, b.y + b.bh * 0.86, b.bz);
          dummy.rotation.set(0, b.yaw, 0);
          dummy.scale.set(b.bw, b.bh, b.bd);
          dummy.updateMatrix();
          ledBandMesh.setMatrixAt(idx, dummy.matrix);
        });
        ledBandMesh.instanceMatrix.needsUpdate = true;
        group.add(ledBandMesh);
      }
    }

    // Continuous street catch-fence mesh along outer barriers (1 InstancedMesh draw call)
    const fenceTex = createCatchFenceTexture();
    const fenceSegs = [];
    for (let i = 0; i < n; i++) {
      const nextIdx = (i + 1) % n;
      const s = i / n;
      const p = track.points[i];
      const pNext = track.points[nextIdx];
      const r = track.rights[i];
      const rNext = track.rights[nextIdx];
      const sNext = nextIdx / n;
      if (!track.isLeftWallCutAtIndex(i) && !track.isLeftWallCutAtIndex(nextIdx)) {
        const lA = track.getLeftWallBound(s) + 0.3;
        const lB = track.getLeftWallBound(sNext) + 0.3;
        const ax = p.x - r.x * lA;
        const az = p.z - r.z * lA;
        const bx = pNext.x - rNext.x * lB;
        const bz = pNext.z - rNext.z * lB;
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz) * 1.04;
        if (len > 0.5 && len < 25) {
          fenceSegs.push({
            x: (ax + bx) * 0.5,
            y: (p.y + pNext.y) * 0.5 + 2.1,
            z: (az + bz) * 0.5,
            yaw: Math.atan2(dx, dz),
            len,
          });
        }
      }
      const rA = track.getRightWallBound(s) + 0.3;
      const rB = track.getRightWallBound(sNext) + 0.3;
      const ax = p.x + r.x * rA;
      const az = p.z + r.z * rA;
      const bx = pNext.x + rNext.x * rB;
      const bz = pNext.z + rNext.z * rB;
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) * 1.04;
      if (len > 0.5 && len < 25) {
        fenceSegs.push({
          x: (ax + bx) * 0.5,
          y: (p.y + pNext.y) * 0.5 + 2.1,
          z: (az + bz) * 0.5,
          yaw: Math.atan2(dx, dz),
          len,
        });
      }
    }
    if (fenceSegs.length > 0) {
      const fBox = new THREE.PlaneGeometry(1, 1.9);
      fBox.rotateY(Math.PI / 2);
      const fMat = new THREE.MeshBasicMaterial({
        map: fenceTex,
        transparent: true,
        alphaTest: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const catchFenceMesh = new THREE.InstancedMesh(fBox, fMat, fenceSegs.length);
      fenceSegs.forEach((fg, i) => {
        dummy.position.set(fg.x, fg.y, fg.z);
        dummy.rotation.set(0, fg.yaw, 0);
        dummy.scale.set(1, 1, fg.len);
        dummy.updateMatrix();
        catchFenceMesh.setMatrixAt(i, dummy.matrix);
      });
      catchFenceMesh.instanceMatrix.needsUpdate = true;
      group.add(catchFenceMesh);
    }
  } else {
    // Sculpted undulating horizon hill ridges (2 draw calls, replaces flat cones)
    const hillConfigs = [
      { rad: Math.max(spanX, spanZ) * 0.44, baseH: 72, amp: 28, phase: 0.2, rough: 0.96, baseY: -4 },
      { rad: Math.max(spanX, spanZ) * 0.56, baseH: 128, amp: 46, phase: 1.7, rough: 0.94, baseY: -6 },
    ];
    const tmpColor = new THREE.Color();
    for (const hc of hillConfigs) {
      const hGeo = new THREE.CylinderGeometry(hc.rad * 0.96, hc.rad * 1.18, hc.baseH, 48, 3, true);
      const pos = hGeo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const yNorm = Math.max(0, Math.min(1, (vy + hc.baseH * 0.5) / hc.baseH));
        const wave =
          Math.sin(ang * 5 + hc.phase) * hc.amp * 0.52 +
          Math.cos(ang * 9 - hc.phase * 1.4) * hc.amp * 0.3 +
          Math.sin(ang * 14 + hc.phase * 0.7) * hc.amp * 0.18;
        const newY = yNorm * (hc.baseH + wave);
        const radRipple = 1 + Math.sin(ang * 7 + hc.phase) * 0.04 * yNorm;
        pos.setXYZ(i, vx * radRipple, newY + hc.baseY, vz * radRipple);
        // Elevation gradient: dark meadow green -> olive -> warm earth/slate crest
        if (yNorm < 0.42) {
          tmpColor.setRGB(0.2 + yNorm * 0.22, 0.32 + yNorm * 0.2, 0.18 + yNorm * 0.1);
        } else if (yNorm < 0.78) {
          const t = (yNorm - 0.42) / 0.36;
          tmpColor.setRGB(0.29 + t * 0.12, 0.4 - t * 0.04, 0.22 + t * 0.06);
        } else {
          const t = (yNorm - 0.78) / 0.22;
          tmpColor.setRGB(0.41 + t * 0.09, 0.36 + t * 0.08, 0.28 + t * 0.15);
        }
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
      hGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      hGeo.computeVertexNormals();
      const hMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: hc.rough,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
      const ridge = new THREE.Mesh(hGeo, hMat);
      ridge.position.set(centerX, 0, centerZ);
      group.add(ridge);
    }

    // Distant aerial camera blimp
    blimpGroup = new THREE.Group();
    const blimpHull = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.25 })
    );
    blimpHull.scale.set(16, 5.5, 5.5);
    const blimpBanner = new THREE.Mesh(
      new THREE.BoxGeometry(11, 2.6, 11.4),
      new THREE.MeshBasicMaterial({ color: 0xe10600 })
    );
    blimpGroup.add(blimpHull, blimpBanner);
    blimpGroup.position.set(centerX, 82, centerZ);
    group.add(blimpGroup);
    detailObjects.push(blimpGroup);

    const trees = [];
    for (let i = 0; i < 160; i++) {
      const idx = Math.floor((i / 160) * n);
      const s = idx / n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const sc = 0.8 + (i % 5) * 0.16;
      const rad = 3.6 * sc;
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      for (let k = 0; k < 4; k++) {
        const off = bound + 14 + (i % 7) * 9 + k * 12;
        const tx = p.x + r.x * side * off;
        const tz = p.z + r.z * side * off;
        if (isClearOfTrack(tx, tz, rad, track, 4)) {
          trees.push({ tx, tz, y: p.y, sc, rot: i, radius: rad });
          placedBounds.trees.push({ x: tx, z: tz, radius: rad });
          break;
        }
      }
    }
    if (trees.length > 0) {
      const trunkMesh = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.4, 0.6, 5.5, 6),
        new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.95 }),
        trees.length
      );
      const c1 = new THREE.DodecahedronGeometry(3.1, 0);
      c1.scale(1.15, 0.85, 1.15);
      c1.translate(0, -1.6, 0);
      const c2 = new THREE.DodecahedronGeometry(2.5, 0);
      c2.scale(1.05, 0.92, 1.05);
      c2.translate(0.4, 1.2, -0.3);
      const c3 = new THREE.DodecahedronGeometry(1.75, 0);
      c3.scale(1, 0.95, 1);
      c3.translate(-0.25, 3.4, 0.25);
      const crownGeo = mergeGeometries([c1, c2, c3], false);
      c1.dispose();
      c2.dispose();
      c3.dispose();

      const crownMesh = new THREE.InstancedMesh(
        crownGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0 }),
        trees.length
      );
      const foliagePalette = [0x2d4a26, 0x3b5c2d, 0x46632f, 0x314e2e, 0x526b32];
      const fColor = new THREE.Color();
      trees.forEach((tr, i) => {
        dummy.position.set(tr.tx, tr.y + 2.6 * tr.sc, tr.tz);
        dummy.rotation.set(0, tr.rot, 0);
        dummy.scale.setScalar(tr.sc);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tr.tx, tr.y + 8 * tr.sc, tr.tz);
        dummy.updateMatrix();
        crownMesh.setMatrixAt(i, dummy.matrix);
        fColor.setHex(foliagePalette[(i * 3) % foliagePalette.length]);
        crownMesh.setColorAt(i, fColor);
      });
      trunkMesh.instanceMatrix.needsUpdate = true;
      crownMesh.instanceMatrix.needsUpdate = true;
      if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
      group.add(trunkMesh, crownMesh);
      detailObjects.push(trunkMesh, crownMesh);
    }
  }

  // Braking distance boards (150, 100, 50)
  const brkMarkers = [
    { label: '150', meters: 150 },
    { label: '100', meters: 100 },
    { label: '50', meters: 50 },
  ];
  const boardGeo = new THREE.BoxGeometry(1.8, 1.2, 0.16);
  const brkZones = detectBrakingZones(track);
  const pitCheckNorm = metersToNorm(45, track);

  brkMarkers.forEach((bm) => {
    const offSamples = metersToSamples(bm.meters, track);
    const items = [];
    brkZones.forEach((zIdx) => {
      const idx = (zIdx - offSamples + n) % n;
      const s = idx / n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      let side = track.curvatures[zIdx] > 0 ? -1 : 1;
      const nearPit = track.isInPitRange(s) || track.isInPitRange((s + pitCheckNorm) % 1) || track.isInPitRange((s - pitCheckNorm + 1) % 1);
      if (side < 0 && nearPit) side = 1;
      const lat = track.getTrackHalfWidth(s) + (isStreet ? 1.8 : 3);
      items.push({ x: p.x + r.x * side * lat, y: p.y + 1.4, z: p.z + r.z * side * lat, yaw: Math.atan2(-t.x, -t.z) });
    });
    if (items.length > 0) {
      const mesh = new THREE.InstancedMesh(
        boardGeo,
        new THREE.MeshBasicMaterial({ map: createSignTexture(bm.label, '#f8fafc', '#0f172a', '#e10600', 54) }),
        items.length
      );
      items.forEach((it, idx) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      group.add(mesh);
    }
  });

  // Start gantry & FIA 5 lights (steel truss + reflective glass + LED track board)
  const gantry = new THREE.Group();
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x262d3d, roughness: 0.42, metalness: 0.78 });
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.38, metalness: 0.82 });
  const spanW = baseHalfW * 2 + 4.8;
  const gStaticParts = [];
  const postLGeo = new THREE.BoxGeometry(0.95, 7.6, 0.95);
  postLGeo.translate(-baseHalfW - 1.6, 3.8, 0);
  gStaticParts.push(postLGeo);
  const postRGeo = new THREE.BoxGeometry(0.95, 7.6, 0.95);
  postRGeo.translate(baseHalfW + 1.6, 3.8, 0);
  gStaticParts.push(postRGeo);
  const beamGeo = new THREE.BoxGeometry(spanW, 0.85, 1.05);
  beamGeo.translate(0, 6.75, 0);
  gStaticParts.push(beamGeo);
  for (let i = 0; i < 5; i++) {
    const podGeo = new THREE.BoxGeometry(0.82, 0.82, 0.4);
    podGeo.translate((i - 2) * 1.45, 5.65, 0.2);
    gStaticParts.push(podGeo);
  }
  const gStaticGeo = mergeGeometries(gStaticParts, false);
  gStaticParts.forEach((p) => p.dispose());
  gantry.add(new THREE.Mesh(gStaticGeo, gantryMat));

  const glassStrip = new THREE.Mesh(
    new THREE.BoxGeometry(spanW - 1.2, 0.52, 1.14),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.88, envMapIntensity: 1.3 })
  );
  glassStrip.position.set(0, 7.32, 0);
  const redStrip = new THREE.Mesh(
    new THREE.BoxGeometry(spanW - 0.4, 0.22, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xe10600, roughness: 0.35 })
  );
  redStrip.position.set(0, 7.98, 0);
  const gantryLed = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 1.55),
    new THREE.MeshBasicMaterial({
      map: createSignTexture(`${track.id === 'hanoi' ? 'HÀ NỘI' : 'APEX GP'} • START`, '#070b14', '#f8fafc', '#e10600', 28),
      side: THREE.DoubleSide,
    })
  );
  gantryLed.position.set(0, 6.72, 0.58);
  gantry.add(glassStrip, redStrip, gantryLed);

  // Upper beam + thin steel truss diagonals (1 merged mesh)
  const trussParts = [];
  const upperBeamGeo = new THREE.BoxGeometry(spanW, 0.24, 1.12);
  upperBeamGeo.translate(0, 7.75, 0);
  trussParts.push(upperBeamGeo);
  const trussCount = 10;
  for (let i = 0; i < trussCount; i++) {
    const x = -spanW * 0.44 + (i / (trussCount - 1)) * (spanW * 0.88);
    const bar = new THREE.BoxGeometry(0.11, 1.05, 0.11);
    bar.rotateZ(i % 2 === 0 ? 0.55 : -0.55);
    bar.translate(x, 7.25, 0.55);
    trussParts.push(bar);
  }
  const trussGeo = mergeGeometries(trussParts, false);
  trussParts.forEach((p) => p.dispose());
  gantry.add(new THREE.Mesh(trussGeo, trussMat));

  const gantryLightMats = [];
  const sharedBulbGeo = new THREE.SphereGeometry(0.28, 14);
  for (let i = 0; i < 5; i++) {
    const lMat = new THREE.MeshStandardMaterial({ color: 0x1a0505, emissive: 0xff1111, emissiveIntensity: 0.1 });
    const bulb = new THREE.Mesh(sharedBulbGeo, lMat);
    bulb.position.set((i - 2) * 1.45, 5.65, 0.42);
    gantry.add(bulb);
    gantryLightMats.push(lMat);
  }
  gantry.position.set(track.points[0].x, track.points[0].y, track.points[0].z);
  gantry.rotation.y = Math.atan2(-track.tangents[0].x, -track.tangents[0].z);
  group.add(gantry);

  // Starting Grid Boxes (12 slots, 1 InstancedMesh draw call)
  {
    const slotSpacing = metersToNorm(8.5, track);
    const poleS = 1 - metersToNorm(18, track);
    const gLeft = new THREE.BoxGeometry(0.14, 0.015, 3.2);
    gLeft.translate(-1.12, 0, 0);
    const gRight = new THREE.BoxGeometry(0.14, 0.015, 3.2);
    gRight.translate(1.12, 0, 0);
    const gFront = new THREE.BoxGeometry(2.38, 0.015, 0.16);
    gFront.translate(0, 0, -1.6);
    const gridGeo = mergeGeometries([gLeft, gRight, gFront], false);
    gLeft.dispose();
    gRight.dispose();
    gFront.dispose();
    const gridMesh = new THREE.InstancedMesh(
      gridGeo,
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85, depthWrite: false }),
      12
    );
    const tmpPt = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
    for (let i = 0; i < 12; i++) {
      let s = poleS - i * slotSpacing;
      while (s < 0) s += 1;
      const lat = i % 2 === 0 ? -2.4 : 2.4;
      track.getPointAtNorm(s, lat, tmpPt);
      dummy.position.set(tmpPt.x, tmpPt.y + 0.155, tmpPt.z);
      dummy.rotation.set(0, Math.atan2(-tmpPt.tx, -tmpPt.tz), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      gridMesh.setMatrixAt(i, dummy.matrix);
    }
    gridMesh.instanceMatrix.needsUpdate = true;
    group.add(gridMesh);
  }

  // Braking-zone rubber marks & corner TecPro barriers (1 InstancedMesh each)
  {
    const rubberPts = [];
    const tecProPts = [];
    for (let i = 0; i < n; i += 4) {
      const nextIdx = (i + 8) % n;
      const curvAhead = Math.abs(track.curvatures[nextIdx]);
      const curvHere = Math.abs(track.curvatures[i]);
      if (curvAhead > 0.0052 && curvHere < 0.0045) {
        const s = i / n;
        const p = track.points[i];
        const r = track.rights[i];
        const t = track.tangents[i];
        const off = track.optOffsets[i] * 0.7;
        const yaw = Math.atan2(-t.x, -t.z);
        rubberPts.push({ x: p.x + r.x * (off - 0.82), y: p.y + 0.152, z: p.z + r.z * (off - 0.82), yaw });
        rubberPts.push({ x: p.x + r.x * (off + 0.82), y: p.y + 0.152, z: p.z + r.z * (off + 0.82), yaw });
      }
      if (curvHere > 0.0055 && i % 8 === 0) {
        const s = i / n;
        const p = track.points[i];
        const r = track.rights[i];
        const t = track.tangents[i];
        const side = track.curvatures[i] > 0 ? -1 : 1;
        if (!(side < 0 && track.isLeftWallCutAtIndex(i))) {
          const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 0.55;
          tecProPts.push({
            x: p.x + r.x * side * bound,
            y: p.y + 0.6,
            z: p.z + r.z * side * bound,
            yaw: Math.atan2(-t.x, -t.z),
            red: (tecProPts.length % 2) === 0,
          });
        }
      }
    }
    if (rubberPts.length > 0) {
      const rGeo = new THREE.PlaneGeometry(0.42, 4.4);
      rGeo.rotateX(-Math.PI / 2);
      const rubberMesh = new THREE.InstancedMesh(
        rGeo,
        new THREE.MeshBasicMaterial({ color: 0x07080c, transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        rubberPts.length
      );
      rubberPts.forEach((rp, idx) => {
        dummy.position.set(rp.x, rp.y, rp.z);
        dummy.rotation.set(0, rp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rubberMesh.setMatrixAt(idx, dummy.matrix);
      });
      rubberMesh.instanceMatrix.needsUpdate = true;
      group.add(rubberMesh);
    }
    if (tecProPts.length > 0) {
      const tpGeo = new THREE.BoxGeometry(0.85, 1.15, 3.2);
      const tpMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 });
      const tecProMesh = new THREE.InstancedMesh(tpGeo, tpMat, tecProPts.length);
      const cRed = new THREE.Color(0xdc2626);
      const cWhite = new THREE.Color(0xf1f5f9);
      tecProPts.forEach((tp, idx) => {
        dummy.position.set(tp.x, tp.y, tp.z);
        dummy.rotation.set(0, tp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tecProMesh.setMatrixAt(idx, dummy.matrix);
        tecProMesh.setColorAt(idx, tp.red ? cRed : cWhite);
      });
      tecProMesh.instanceMatrix.needsUpdate = true;
      if (tecProMesh.instanceColor) tecProMesh.instanceColor.needsUpdate = true;
      group.add(tecProMesh);
      detailObjects.push(tecProMesh);
    }
  }

  // Multi-tier Race Control tower (podium + steel frame + dual glass decks + high-contrast fascia)
  const rcTower = new THREE.Group();
  const rcPodium = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 5.2, 10.6),
    new THREE.MeshStandardMaterial({ color: 0x1e2532, roughness: 0.72, metalness: 0.18 })
  );
  rcPodium.position.y = 2.6;
  const rcMidCore = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 10.6, 8.8),
    new THREE.MeshStandardMaterial({ color: 0x263143, roughness: 0.56, metalness: 0.28 })
  );
  rcMidCore.position.y = 10.5;
  const rcLowerGlass = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 3.2, 9.6),
    new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.14, metalness: 0.85, envMapIntensity: 1.3 })
  );
  rcLowerGlass.position.y = 12.2;
  const rcUpperGlass = new THREE.Mesh(
    new THREE.BoxGeometry(11.0, 3.8, 11.0),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.08, metalness: 0.92, envMapIntensity: 1.55 })
  );
  rcUpperGlass.position.y = 17.8;

  const rcRibParts = [];
  for (const sx of [-4.95, 4.95]) {
    for (const sz of [-4.95, 4.95]) {
      const col = new THREE.BoxGeometry(0.42, 20.6, 0.42);
      col.translate(sx, 10.3, sz);
      rcRibParts.push(col);
    }
  }
  const midSlab = new THREE.BoxGeometry(10.8, 0.5, 10.8);
  midSlab.translate(0, 15.65, 0);
  rcRibParts.push(midSlab);
  const rcRibGeo = mergeGeometries(rcRibParts, false);
  rcRibParts.forEach((p) => p.dispose());
  const rcSteelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38, metalness: 0.82 });
  const rcRibMesh = new THREE.Mesh(rcRibGeo, rcSteelMat);

  const rcRoof = new THREE.Mesh(
    new THREE.BoxGeometry(12.6, 0.9, 12.6),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.32, metalness: 0.6 })
  );
  rcRoof.position.y = 20.15;
  const rcRoofTrim = new THREE.Mesh(
    new THREE.BoxGeometry(12.8, 0.22, 12.8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.88 })
  );
  rcRoofTrim.position.y = 20.68;

  const rcSignTex = createSignTexture('RACE CONTROL', '#090f1d', '#f8fafc', '#38bdf8', 32);
  const rcFrontGeo = new THREE.PlaneGeometry(9.4, 2.2);
  rcFrontGeo.translate(0, 15.05, 5.55);
  const rcBackGeo = new THREE.PlaneGeometry(9.4, 2.2);
  rcBackGeo.rotateY(Math.PI);
  rcBackGeo.translate(0, 15.05, -5.55);
  const rcSignGeo = mergeGeometries([rcFrontGeo, rcBackGeo], false);
  rcFrontGeo.dispose();
  rcBackGeo.dispose();
  const rcSign = new THREE.Mesh(rcSignGeo, new THREE.MeshBasicMaterial({ map: rcSignTex, side: THREE.DoubleSide }));
  rcTower.add(rcPodium, rcMidCore, rcLowerGlass, rcUpperGlass, rcRibMesh, rcRoof, rcRoofTrim, rcSign);

  const rcRadius = 7.2;
  let rcOffset = track.getRightWallBound(0) + rcRadius + 5;
  for (let i = 0; i < 6; i++) {
    const cx = track.points[0].x + track.rights[0].x * (rcOffset + i * 8);
    const cz = track.points[0].z + track.rights[0].z * (rcOffset + i * 8);
    if (isClearOfTrack(cx, cz, rcRadius, track, 4)) {
      rcOffset += i * 8;
      break;
    }
  }
  rcTower.position.set(track.points[0].x + track.rights[0].x * rcOffset, track.points[0].y, track.points[0].z + track.rights[0].z * rcOffset);
  rcTower.rotation.y = Math.atan2(-track.tangents[0].x, -track.tangents[0].z);
  group.add(rcTower);

  // Pit garage building (10-team facade + overhead LED roof fascia)
  const garageW = 14;
  const garageL = 78;
  const garageFacadeTex = createPitGarageTexture();
  const gWallSideMat = new THREE.MeshStandardMaterial({ color: 0x222938, roughness: 0.72, metalness: 0.25 });
  const gRoofMat = new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.78, metalness: 0.2 });
  const gFacadeMat = new THREE.MeshStandardMaterial({
    map: garageFacadeTex,
    roughness: 0.48,
    metalness: 0.32,
    emissive: 0x0f172a,
    emissiveIntensity: 0.15,
  });
  const garageMesh = new THREE.Mesh(new THREE.BoxGeometry(garageW, 9.5, garageL), gWallSideMat);
  const gFacL = new THREE.PlaneGeometry(garageL, 9.5);
  gFacL.rotateY(-Math.PI / 2);
  gFacL.translate(-(garageW * 0.5 + 0.03), 0, 0);
  const gFacR = new THREE.PlaneGeometry(garageL, 9.5);
  gFacR.rotateY(Math.PI / 2);
  gFacR.translate(garageW * 0.5 + 0.03, 0, 0);
  const garageFacadeGeo = mergeGeometries([gFacL, gFacR], false);
  gFacL.dispose();
  gFacR.dispose();
  const garageFacadeMesh = new THREE.Mesh(garageFacadeGeo, gFacadeMat);
  const garageRad = garageW * 0.5;
  let gx = 0;
  let gz = 0;
  let gy = track.pitBoxPt.y;

  if (hasCustomPit) {
    const pb = track.pitBoxPt;
    const rx = -pb.tz;
    const rz = pb.tx;
    let off = (track.pitRange.width || 11) * 0.5 + garageW * 0.5 + 3.5;
    for (let i = 0; i < 8; i++) {
      const candOff = off + i * 4;
      const cx = pb.x - rx * candOff;
      const cz = pb.z - rz * candOff;
      if (!overlapsTrack(cx, cz, garageRad, track)) {
        off = candOff;
        break;
      }
    }
    gx = pb.x - rx * off;
    gz = pb.z - rz * off;
    gy = pb.y;
  } else {
    const pb = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
    track.getPointAtNorm(track.pitRange.boxS, 0, pb);
    const right = { x: -pb.tz, z: pb.tx };
    let off = Math.abs(track.pitRange.lateralOffset) + track.pitRange.width * 0.5 + garageW * 0.5 + 3.2;
    for (let i = 0; i < 6; i++) {
      const candOff = off + i * 4;
      const cx = pb.x - right.x * candOff;
      const cz = pb.z - right.z * candOff;
      if (!overlapsTrack(cx, cz, garageRad, track)) {
        off = candOff;
        break;
      }
    }
    gx = pb.x - right.x * off;
    gz = pb.z - right.z * off;
    gy = pb.y;
  }
  garageMesh.position.set(gx, gy + 4.75, gz);
  garageMesh.rotation.y = track.pitBoxPt.yaw;
  garageFacadeMesh.position.set(gx, gy + 4.75, gz);
  garageFacadeMesh.rotation.y = track.pitBoxPt.yaw;
  group.add(garageMesh, garageFacadeMesh);
  const gLedStrip = new THREE.Mesh(
    new THREE.BoxGeometry(garageW + 0.5, 0.36, garageL + 0.5),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
  );
  gLedStrip.position.set(gx, gy + 9.45, gz);
  gLedStrip.rotation.y = track.pitBoxPt.yaw;
  group.add(gLedStrip);
  placedBounds.garage = { x: gx, z: gz, radius: garageRad };

  // Pit entry signs & gantry
  const pitEntryS = track.pitEntryGantryS;
  [
    { meters: -150, label: 'PIT 150m ◀', bg: '#0b1220', fg: '#ffd600' },
    { meters: -100, label: 'PIT 100m ◀', bg: '#0b1220', fg: '#00e5ff' },
    { meters: -45, label: 'PIT IN ◀', bg: '#00e5ff', fg: '#070b12' },
  ].forEach((cfg) => {
    const s = (pitEntryS + metersToNorm(cfg.meters, track) + 1) % 1;
    const idx = Math.floor(s * n) % n;
    const p = track.points[idx];
    const r = track.rights[idx];
    const t = track.tangents[idx];
    const lat = track.getLeftWallBound(s) - 0.5;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 1.65, 0.24),
      new THREE.MeshBasicMaterial({ map: createSignTexture(cfg.label, cfg.bg, cfg.fg, '#00e5ff', 34) })
    );
    sign.position.set(p.x - r.x * lat, p.y + 2.1, p.z - r.z * lat);
    sign.rotation.y = Math.atan2(-t.x, -t.z);
    group.add(sign);
  });

  const pitGantry = new THREE.Group();
  let pgWidth = 10.5;
  let pgX = 0;
  let pgY = 0;
  let pgZ = 0;
  let pgYaw = 0;
  if (hasCustomPit && track.pitPoints && track.pitPoints.length > 4) {
    const idx = Math.max(2, Math.min(track.pitPoints.length - 3, track.pitEntryGantryIdx ?? 12));
    const pp = track.pitPoints[idx];
    pgWidth = Math.max(9, (track.pitRange.width || 11) + 1);
    pgX = pp.x;
    pgY = pp.y;
    pgZ = pp.z;
    pgYaw = Math.atan2(-pp.tx, -pp.tz);
  } else {
    const idx = Math.floor(pitEntryS * n) % n;
    const p = track.points[idx];
    const r = track.rights[idx];
    const t = track.tangents[idx];
    const hw = track.getTrackHalfWidth(pitEntryS);
    const bound = track.getLeftWallBound(pitEntryS);
    pgWidth = Math.max(7, bound - hw);
    const lat = hw + pgWidth * 0.5;
    pgX = p.x - r.x * lat;
    pgY = p.y;
    pgZ = p.z - r.z * lat;
    pgYaw = Math.atan2(-t.x, -t.z);
  }
  const pgPostLGeo = new THREE.BoxGeometry(0.65, 5.8, 0.65);
  pgPostLGeo.translate(-pgWidth * 0.5, 2.9, 0);
  const pgPostRGeo = new THREE.BoxGeometry(0.65, 5.8, 0.65);
  pgPostRGeo.translate(pgWidth * 0.5, 2.9, 0);
  const pgPostsGeo = mergeGeometries([pgPostLGeo, pgPostRGeo], false);
  pgPostLGeo.dispose();
  pgPostRGeo.dispose();
  const pgPosts = new THREE.Mesh(pgPostsGeo, gantryMat);
  const pgBeam = new THREE.Mesh(
    new THREE.BoxGeometry(pgWidth + 1.2, 1.85, 0.4),
    new THREE.MeshBasicMaterial({ map: createSignTexture('◀ PIT ENTRY ◀', '#041222', '#00e5ff', '#ffd600', 40) })
  );
  pgBeam.position.set(0, 5.5, 0);
  pitGantry.add(pgPosts, pgBeam);
  pitGantry.position.set(pgX, pgY, pgZ);
  pitGantry.rotation.y = pgYaw;
  group.add(pitGantry);

  // Pit entry road painted arrows
  const pitArrowMat = new THREE.MeshBasicMaterial({
    map: createPitEntryArrowTexture(),
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  const pitArrowGeo = new THREE.PlaneGeometry(3.1, 6.2);
  pitArrowGeo.rotateX(-Math.PI / 2);
  const pitArrowInst = new THREE.InstancedMesh(pitArrowGeo, pitArrowMat, 6);
  for (let i = 0; i < 6; i++) {
    const mOff = -135 + i * 26;
    const s = (pitEntryS + metersToNorm(mOff, track) + 1) % 1;
    const idx = Math.floor(s * n) % n;
    const p = track.points[idx];
    const r = track.rights[idx];
    const t = track.tangents[idx];
    const lat = -(track.getTrackHalfWidth(s) - 1.9 + Math.max(0, i - 3) * 1.1);
    dummy.position.set(p.x + r.x * lat, p.y + 0.1535, p.z + r.z * lat);
    dummy.rotation.set(0, Math.atan2(-t.x, -t.z) + 0.14, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pitArrowInst.setMatrixAt(i, dummy.matrix);
  }
  pitArrowInst.instanceMatrix.needsUpdate = true;
  group.add(pitArrowInst);

  function addPitSpeedGantry(frac, lineCol, title, bg, fg, border, sideTitle, sideBg, sideFg) {
    if (!track.pitPoints || track.pitPoints.length < 4) return;
    const idx = Math.max(2, Math.min(track.pitPoints.length - 3, Math.round(frac * (track.pitPoints.length - 1))));
    const pp = track.pitPoints[idx];
    const width = Math.max(9, (track.pitRange.width || 11) + 0.8);
    const yaw = Math.atan2(-pp.tx, -pp.tz);

    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 0.95),
      new THREE.MeshBasicMaterial({ color: lineCol, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })
    );
    line.rotation.order = 'YXZ';
    line.rotation.y = yaw;
    line.rotation.x = -Math.PI / 2;
    line.position.set(pp.x, pp.y + 0.1535, pp.z);
    group.add(line);

    const g = new THREE.Group();
    const pLGeo = new THREE.BoxGeometry(0.45, 4.8, 0.45);
    pLGeo.translate(-width * 0.5, 2.4, 0);
    const pRGeo = new THREE.BoxGeometry(0.45, 4.8, 0.45);
    pRGeo.translate(width * 0.5, 2.4, 0);
    const postsGeo = mergeGeometries([pLGeo, pRGeo], false);
    pLGeo.dispose();
    pRGeo.dispose();
    const posts = new THREE.Mesh(postsGeo, gantryMat);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.8, 1.35, 0.32),
      new THREE.MeshBasicMaterial({ map: createSignTexture(title, bg, fg, border, 32) })
    );
    sign.position.set(0, 4.5, 0);
    g.add(posts, sign);
    g.position.set(pp.x, pp.y, pp.z);
    g.rotation.y = yaw;
    group.add(g);

    const sideMat = new THREE.MeshBasicMaterial({ map: createSignTexture(sideTitle, sideBg, sideFg, border, 40) });
    const sbL = new THREE.BoxGeometry(2.8, 1.4, 0.22);
    sbL.translate(-(width * 0.5 + 0.6), 1.9, 0);
    const sbR = new THREE.BoxGeometry(2.8, 1.4, 0.22);
    sbR.translate(width * 0.5 + 0.6, 1.9, 0);
    const sbGeo = mergeGeometries([sbL, sbR], false);
    sbL.dispose();
    sbR.dispose();
    const sbMesh = new THREE.Mesh(sbGeo, sideMat);
    g.add(sbMesh);
  }

  addPitSpeedGantry(track.pitLimitStartFrac ?? 0.16, 0xff3b30, '80 KM/H • PIT SPEED LIMIT', '#111827', '#ffd600', '#ff3b30', '80 KM/H', '#f8fafc', '#dc2626');
  addPitSpeedGantry(track.pitLimitEndFrac ?? 0.86, 0x00e676, 'PIT EXIT • END 80 KM/H', '#052e16', '#4ade80', '#00e676', 'END 80', '#052e16', '#4ade80');

  // Pit box & upgraded kneeling 3D Pit Crew + STOP/GO gantry
  const pitBoxGroup = new THREE.Group();
  const pitPad = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 8.8),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  );
  pitPad.rotation.x = -Math.PI / 2;
  const pitStopBar = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 0.7),
    new THREE.MeshBasicMaterial({ color: 0xff3b30, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  );
  pitStopBar.rotation.x = -Math.PI / 2;
  pitStopBar.position.set(0, 0.005, -4.1);
  pitBoxGroup.add(pitPad, pitStopBar);

  // Merged kneeling mechanic silhouette with rounded, connected joints (1 InstancedMesh draw call)
  const kLegL = new THREE.CylinderGeometry(0.088, 0.075, 0.44, 8);
  kLegL.rotateX(0.35);
  kLegL.translate(-0.11, 0.22, 0.04);
  const kLegR = new THREE.CylinderGeometry(0.088, 0.075, 0.44, 8);
  kLegR.rotateX(1.25);
  kLegR.translate(0.11, 0.16, -0.06);
  const kHip = new THREE.SphereGeometry(0.145, 8, 6);
  kHip.scale(1.35, 0.85, 0.95);
  kHip.translate(0, 0.4, 0.02);
  const kTorso = new THREE.CylinderGeometry(0.19, 0.16, 0.5, 10);
  kTorso.scale(1.12, 1, 0.78);
  kTorso.rotateX(0.28);
  kTorso.translate(0, 0.64, -0.06);
  const kShoulderL = new THREE.SphereGeometry(0.078, 8, 6);
  kShoulderL.translate(-0.2, 0.84, -0.09);
  const kShoulderR = new THREE.SphereGeometry(0.078, 8, 6);
  kShoulderR.translate(0.2, 0.84, -0.09);
  const kHead = new THREE.SphereGeometry(0.156, 12, 9);
  kHead.translate(0, 1.04, -0.13);
  const kArmR = new THREE.CylinderGeometry(0.062, 0.052, 0.42, 8);
  kArmR.rotateX(Math.PI * 0.44);
  kArmR.translate(0.21, 0.73, -0.27);
  const kArmL = new THREE.CylinderGeometry(0.06, 0.05, 0.4, 8);
  kArmL.rotateX(Math.PI * 0.42);
  kArmL.rotateZ(-0.45);
  kArmL.translate(-0.1, 0.73, -0.26);
  const kGun = new THREE.CylinderGeometry(0.068, 0.055, 0.28, 8);
  kGun.rotateX(Math.PI * 0.5);
  kGun.translate(0.18, 0.68, -0.49);
  const kneelingParts = [kLegL, kLegR, kHip, kTorso, kShoulderL, kShoulderR, kHead, kArmR, kArmL, kGun];
  const kneelingGeo = mergeGeometries(kneelingParts, false);
  kneelingParts.forEach((g) => g.dispose());

  const suitMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.46, metalness: 0.14 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.58 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x060b14,
    roughness: 0.08,
    metalness: 0.9,
    side: THREE.DoubleSide,
  });
  const crewSlots = [
    { x: -1.62, z: -1.65, side: -1, yaw: -Math.PI * 0.5 }, // FL wheel gun
    { x: -1.68, z: 1.48, side: -1, yaw: -Math.PI * 0.5 },  // RL wheel gun
    { x: 1.62, z: -1.65, side: 1, yaw: Math.PI * 0.5 },    // FR wheel gun
    { x: 1.68, z: 1.48, side: 1, yaw: Math.PI * 0.5 },     // RR wheel gun
    { x: -1.82, z: -0.08, side: -1, yaw: -Math.PI * 0.5 }, // Left stabilizer
    { x: 1.82, z: -0.08, side: 1, yaw: Math.PI * 0.5 },    // Right stabilizer
  ];
  const crewMesh = new THREE.InstancedMesh(kneelingGeo, suitMat, crewSlots.length);
  pitBoxGroup.add(crewMesh);

  // Curved wrap-around dark reflective helmet visors hugging each helmet sphere
  const visorGeo = new THREE.CylinderGeometry(0.162, 0.162, 0.092, 12, 1, true, -Math.PI * 0.36, Math.PI * 0.72);
  visorGeo.rotateY(Math.PI);
  visorGeo.translate(0, 1.045, -0.13);
  const visorMesh = new THREE.InstancedMesh(visorGeo, visorMat, crewSlots.length);
  pitBoxGroup.add(visorMesh);

  // Front-jack operator with rounded shoulders, arms, curved visor, lever handle + STOP/GO overhead gantry
  const jackMan = new THREE.Group();
  const jmLegLGeo = new THREE.CylinderGeometry(0.09, 0.075, 0.72, 8);
  jmLegLGeo.translate(-0.11, 0.36, 0);
  const jmLegRGeo = new THREE.CylinderGeometry(0.09, 0.075, 0.72, 8);
  jmLegRGeo.translate(0.11, 0.36, 0);
  const jmTorsoGeo = new THREE.CylinderGeometry(0.2, 0.17, 0.62, 10);
  jmTorsoGeo.scale(1.12, 1, 0.78);
  jmTorsoGeo.translate(0, 1.0, 0);
  const jmArmLGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.55, 8);
  jmArmLGeo.rotateX(Math.PI * 0.36);
  jmArmLGeo.rotateZ(-0.22);
  jmArmLGeo.translate(-0.16, 0.96, 0.2);
  const jmArmRGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.55, 8);
  jmArmRGeo.rotateX(Math.PI * 0.36);
  jmArmRGeo.rotateZ(0.22);
  jmArmRGeo.translate(0.16, 0.96, 0.2);
  const jmSuitParts = [jmLegLGeo, jmLegRGeo, jmTorsoGeo, jmArmLGeo, jmArmRGeo];
  const jmSuitGeo = mergeGeometries(jmSuitParts, false);
  jmSuitParts.forEach((g) => g.dispose());
  const jmSuitMesh = new THREE.Mesh(jmSuitGeo, suitMat);

  const jmHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 9), helmetMat);
  jmHead.position.y = 1.46;
  const jmVisor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.166, 0.166, 0.094, 12, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
    visorMat
  );
  jmVisor.position.y = 1.465;
  const jackArm = new THREE.Group();
  jackArm.position.set(0, 0.22, 0.18);
  const jackMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.85 });
  const jackPadGeo = new THREE.BoxGeometry(0.42, 0.07, 0.65);
  jackPadGeo.translate(0, -0.1, 1.25);
  const jackLeverGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.45, 8);
  jackLeverGeo.rotateX(Math.PI * 0.5 + 0.32);
  jackLeverGeo.translate(0, 0.18, 0.65);
  const jackArmGeo = mergeGeometries([jackPadGeo, jackLeverGeo], false);
  jackPadGeo.dispose();
  jackLeverGeo.dispose();
  jackArm.add(new THREE.Mesh(jackArmGeo, jackMat));
  jackMan.add(jmSuitMesh, jmHead, jmVisor, jackArm);
  jackMan.position.set(0, 0, -4.25);
  pitBoxGroup.add(jackMan);

  // Overhead STOP / GO Pit Gantry
  const pGantryParts = [];
  const sgPostL = new THREE.BoxGeometry(0.18, 3.6, 0.18);
  sgPostL.translate(-2.45, 1.8, -3.9);
  const sgPostR = new THREE.BoxGeometry(0.18, 3.6, 0.18);
  sgPostR.translate(2.45, 1.8, -3.9);
  const sgBeam = new THREE.BoxGeometry(5.1, 0.24, 0.24);
  sgBeam.translate(0, 3.55, -3.9);
  pGantryParts.push(sgPostL, sgPostR, sgBeam);
  const pGantryGeo = mergeGeometries(pGantryParts, false);
  pGantryParts.forEach((g) => g.dispose());
  pitBoxGroup.add(new THREE.Mesh(pGantryGeo, gantryMat));

  const stopTex = createSignTexture('STOP', '#dc2626', '#ffffff', '#ffd600', 44);
  const goTex = createSignTexture('GO', '#16a34a', '#ffffff', '#4ade80', 46);
  const stopGoMat = new THREE.MeshBasicMaterial({ map: goTex });
  const stopGoSign = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.56, 0.16), stopGoMat);
  stopGoSign.position.set(0, 3.18, -3.9);
  pitBoxGroup.add(stopGoSign);

  pitBoxGroup.position.set(track.pitBoxPt.x, track.pitBoxPt.y + 0.153, track.pitBoxPt.z);
  pitBoxGroup.rotation.y = track.pitBoxPt.yaw;
  pitBoxGroup.visible = false;
  group.add(pitBoxGroup);

  let crewBlend = 0;
  let lastStopState = null;
  function updatePitCrew(active, tSec, nearPit = true) {
    const show = active || nearPit;
    pitBoxGroup.visible = show;
    if (!show) return;
    crewBlend += ((active ? 1 : 0) - crewBlend) * 0.2;
    for (let i = 0; i < crewSlots.length; i++) {
      const m = crewSlots[i];
      const stepIn = crewBlend * 0.42;
      const osc = active ? Math.sin(tSec * 16 + i * 1.4) : 0;
      dummy.position.set(
        m.x - m.side * (stepIn + osc * 0.035) + m.side * 0.25 * (1 - crewBlend),
        Math.abs(osc) * 0.025,
        m.z
      );
      dummy.rotation.set(0, m.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crewMesh.setMatrixAt(i, dummy.matrix);
      visorMesh.setMatrixAt(i, dummy.matrix);
    }
    crewMesh.instanceMatrix.needsUpdate = true;
    visorMesh.instanceMatrix.needsUpdate = true;
    jackArm.rotation.x = crewBlend * -0.14;
    jackMan.position.z = -4.25 + crewBlend * 0.35;
    if (active !== lastStopState) {
      lastStopState = active;
      stopGoMat.map = active ? stopTex : goTex;
      stopGoMat.needsUpdate = true;
    }
  }

  // Bridge LED board
  const ledCanvas = document.createElement('canvas');
  ledCanvas.width = 256;
  ledCanvas.height = 64;
  const ledCtx = ledCanvas.getContext('2d');
  const ledTex = new THREE.CanvasTexture(ledCanvas);
  const bridgeGroup = new THREE.Group();
  const bIdx = Math.min(n - 1, metersToSamples(115, track));
  const bPt = track.points[bIdx];
  const bTan = track.tangents[bIdx];
  const bHalfW = track.getTrackHalfWidth(bIdx / n);
  const bPostLGeo = new THREE.BoxGeometry(0.9, 8.2, 0.9);
  bPostLGeo.translate(-bHalfW - 1.4, 4.1, 0);
  const bPostRGeo = new THREE.BoxGeometry(0.9, 8.2, 0.9);
  bPostRGeo.translate(bHalfW + 1.4, 4.1, 0);
  const bPostsGeo = mergeGeometries([bPostLGeo, bPostRGeo], false);
  bPostLGeo.dispose();
  bPostRGeo.dispose();
  const bPosts = new THREE.Mesh(bPostsGeo, gantryMat);
  const bSign = new THREE.Mesh(new THREE.BoxGeometry(bHalfW * 2 + 3.6, 2, 0.8), new THREE.MeshBasicMaterial({ map: ledTex }));
  bSign.position.set(0, 7.4, 0);
  bridgeGroup.add(bPosts, bSign);
  bridgeGroup.position.set(bPt.x, bPt.y, bPt.z);
  bridgeGroup.rotation.y = Math.atan2(-bTan.x, -bTan.z);
  group.add(bridgeGroup);

  // Track floodlights
  const lightCount = isStreet ? 48 : 28;
  const poleHeight = isStreet ? 14 : 22;
  const lightPosts = [];
  for (let i = 0; i < lightCount; i++) {
    const idx = Math.floor((i / lightCount) * n);
    const s = idx / n;
    const p = track.points[idx];
    const r = track.rights[idx];
    const side = i % 2 === 0 ? 1 : -1;
    const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + (isStreet ? 1.4 : 4.5);
    const lx = p.x + r.x * side * bound;
    const lz = p.z + r.z * side * bound;
    if (!overlapsTrack(lx, lz, 0.5, track)) {
      const pPrev = track.points[(idx - 1 + n) % n];
      const pNext = track.points[(idx + 1) % n];
      const run = Math.max(1, Math.hypot(pNext.x - pPrev.x, pNext.z - pPrev.z));
      const roadPitch = Math.atan2(pNext.y - pPrev.y, run);
      const t = track.tangents[idx];
      lightPosts.push({
        lx,
        lz,
        px: p.x,
        py: p.y,
        pz: p.z,
        yaw: Math.atan2(-r.x * side, -r.z * side),
        roadYaw: Math.atan2(-t.x, -t.z),
        roadPitch,
      });
    }
  }
  const postCount = Math.max(1, lightPosts.length);
  const poleMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.32, poleHeight, 6), gantryMat, postCount);
  const headMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(isStreet ? 2.6 : 4.2, isStreet ? 0.7 : 1.4, 0.8),
    new THREE.MeshBasicMaterial({ color: isStreet ? 0xfff3d1 : 0xfff7e6 }),
    postCount
  );

  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = 128;
  poolCanvas.height = 128;
  const poolCtx = poolCanvas.getContext('2d');
  const poolGrad = poolCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  poolGrad.addColorStop(0, isStreet ? 'rgba(255,240,190,0.82)' : 'rgba(230,242,255,0.84)');
  poolGrad.addColorStop(0.45, isStreet ? 'rgba(255,215,140,0.34)' : 'rgba(180,215,255,0.34)');
  poolGrad.addColorStop(1, 'rgba(140,180,255,0.0)');
  poolCtx.fillStyle = poolGrad;
  poolCtx.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(poolCanvas);

  const poolGeo = new THREE.PlaneGeometry(26, 26);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMesh = new THREE.InstancedMesh(
    poolGeo,
    new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    postCount
  );

  const hPlane1 = new THREE.PlaneGeometry(4.2, 4.2);
  const hPlane2 = new THREE.PlaneGeometry(4.2, 4.2);
  hPlane2.rotateY(Math.PI / 2);
  const haloGeo = mergeGeometries([hPlane1, hPlane2], false);
  hPlane1.dispose();
  hPlane2.dispose();
  const haloMesh = new THREE.InstancedMesh(
    haloGeo,
    new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    postCount
  );

  lightPosts.forEach((lp, i) => {
    dummy.position.set(lp.lx, lp.py + poleHeight * 0.5, lp.lz);
    dummy.rotation.set(0, lp.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.lx, lp.py + poleHeight + 0.2, lp.lz);
    dummy.rotation.set(0.35, lp.yaw, 0);
    dummy.updateMatrix();
    headMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.lx, lp.py + poleHeight - 0.1, lp.lz);
    dummy.rotation.set(0, lp.yaw, 0);
    dummy.updateMatrix();
    haloMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.px, lp.py + 0.19, lp.pz);
    dummy.rotation.order = 'YXZ';
    dummy.rotation.set(lp.roadPitch, lp.roadYaw, 0);
    dummy.updateMatrix();
    dummy.rotation.order = 'XYZ';
    poolMesh.setMatrixAt(i, dummy.matrix);
  });
  poleMesh.instanceMatrix.needsUpdate = true;
  headMesh.instanceMatrix.needsUpdate = true;
  haloMesh.instanceMatrix.needsUpdate = true;
  poolMesh.instanceMatrix.needsUpdate = true;
  poleMesh.userData.nightOnly = !isStreet;
  headMesh.userData.nightOnly = !isStreet;
  haloMesh.userData.nightOnly = !isStreet;
  poolMesh.userData.nightOnly = !isStreet;
  group.add(poleMesh, headMesh, haloMesh, poolMesh);
  env.registerNightObject(poleMesh);
  env.registerNightObject(headMesh);
  env.registerNightObject(haloMesh);
  env.registerNightObject(poolMesh);

  // 2 dynamic PointLights that follow the 2 nearest lampposts to the player car
  const dynLights = [
    new THREE.PointLight(isStreet ? 0xffe4ad : 0xdbeafe, 0, 38, 1.7),
    new THREE.PointLight(isStreet ? 0xffe4ad : 0xdbeafe, 0, 38, 1.7),
  ];
  group.add(dynLights[0], dynLights[1]);

  function updateDynamicLights(car, active) {
    if (!active || !car || lightPosts.length === 0) {
      dynLights[0].intensity = 0;
      dynLights[1].intensity = 0;
      return;
    }
    let b1 = -1;
    let d1 = Infinity;
    let b2 = -1;
    let d2 = Infinity;
    for (let i = 0; i < lightPosts.length; i++) {
      const lp = lightPosts[i];
      const dx = lp.lx - car.renderX;
      const dz = lp.lz - car.renderZ;
      const dist2 = dx * dx + dz * dz;
      if (dist2 < d1) {
        d2 = d1;
        b2 = b1;
        d1 = dist2;
        b1 = i;
      } else if (dist2 < d2) {
        d2 = dist2;
        b2 = i;
      }
    }
    if (b1 >= 0) {
      const lp1 = lightPosts[b1];
      dynLights[0].position.set(lp1.lx, lp1.py + poleHeight - 2.0, lp1.lz);
      dynLights[0].intensity = 24;
    }
    if (b2 >= 0) {
      const lp2 = lightPosts[b2];
      dynLights[1].position.set(lp2.lx, lp2.py + poleHeight - 2.0, lp2.lz);
      dynLights[1].intensity = 20;
    }
  }

  // Particles: Continuous Skidmarks, Sparks, Instanced Soft Billboard Sprites (Smoke / Dust / Rain Spray)
  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const tmpQuat = new THREE.Quaternion();
  const upAxis = new THREE.Vector3(0, 1, 0);

  const skidMax = 420;
  const skidGeo = new THREE.PlaneGeometry(0.42, 1.85);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMesh = new THREE.InstancedMesh(
    skidGeo,
    new THREE.MeshBasicMaterial({ color: 0x090a0e, transparent: true, opacity: 0.48, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    skidMax
  );
  skidMesh.frustumCulled = false;
  for (let i = 0; i < skidMax; i++) {
    tmpMat.makeScale(0, 0, 0);
    skidMesh.setMatrixAt(i, tmpMat);
  }
  group.add(skidMesh);
  let skidCursor = 0;

  const sparkMax = 140;
  const sparkMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.065, 0.055, 0.72),
    new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }),
    sparkMax
  );
  sparkMesh.frustumCulled = false;
  const sparks = Array.from({ length: sparkMax }, () => ({ life: 0, maxLife: 0.28, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 }));
  group.add(sparkMesh);
  let sparkCursor = 0;

  const smokeMax = 96;
  let smokeCap = 64;
  const softParticleTex = createSoftParticleTexture();
  const smokeMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: softParticleTex, transparent: true, opacity: 0.46, depthWrite: false }),
    smokeMax
  );
  smokeMesh.frustumCulled = false;
  const smokeColors = {
    smoke: new THREE.Color(0xe2e8f0),
    dust: new THREE.Color(0xb89f7d),
    spray: new THREE.Color(0xcbd5e1),
  };
  for (let i = 0; i < smokeMax; i++) {
    tmpMat.makeScale(0, 0, 0);
    smokeMesh.setMatrixAt(i, tmpMat);
    smokeMesh.setColorAt(i, smokeColors.smoke);
  }
  if (smokeMesh.instanceColor) smokeMesh.instanceColor.needsUpdate = true;
  const smokes = Array.from({ length: smokeMax }, () => ({ life: 0, maxLife: 0.55, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, baseScale: 1 }));
  group.add(smokeMesh);
  let smokeCursor = 0;

  function spawnBillboard(x, y, z, vx, vz, col, maxLife = 0.55, baseScale = 1, vyBase = 1.0) {
    const s = smokes[smokeCursor];
    const idx = smokeCursor;
    smokeCursor = (smokeCursor + 1) % smokeCap;
    s.life = maxLife;
    s.maxLife = maxLife;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = vx * 0.22 + (Math.random() - 0.5) * 1.6;
    s.vy = vyBase + Math.random() * 1.1;
    s.vz = vz * 0.22 + (Math.random() - 0.5) * 1.6;
    s.baseScale = baseScale;
    smokeMesh.setColorAt(idx, col);
    if (smokeMesh.instanceColor) smokeMesh.instanceColor.needsUpdate = true;
  }

  const particles = {
    spawnSkidmark(x, y, z, yaw) {
      tmpQuat.setFromAxisAngle(upAxis, yaw);
      tmpPos.set(x, (y || 0) + 0.004, z);
      tmpScale.set(1, 1, 1);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      skidMesh.setMatrixAt(skidCursor, tmpMat);
      skidCursor = (skidCursor + 1) % skidMax;
      skidMesh.instanceMatrix.needsUpdate = true;
    },
    spawnSpark(x, y, z, vx, vz, yaw) {
      for (let i = 0; i < 2; i++) {
        const s = sparks[sparkCursor];
        sparkCursor = (sparkCursor + 1) % sparkMax;
        s.life = 0.28;
        s.maxLife = 0.28;
        s.x = x;
        s.y = y;
        s.z = z;
        s.vx = vx * 0.32 + (Math.random() - 0.5) * 4.5;
        s.vy = 1.4 + Math.random() * 2.4;
        s.vz = vz * 0.32 + (Math.random() - 0.5) * 4.5;
        s.yaw = yaw;
      }
    },
    spawnSmoke(x, y, z, vx, vz) {
      spawnBillboard(x, y, z, vx, vz, smokeColors.smoke, 0.55, 1.0, 1.0);
    },
    spawnDust(x, y, z, vx, vz) {
      spawnBillboard(x, y, z, vx, vz, smokeColors.dust, 0.6, 1.15, 0.9);
    },
    spawnRainSpray(x, y, z, vx, vz) {
      spawnBillboard(x, y + 0.15, z, vx * 0.35, vz * 0.35, smokeColors.spray, 0.38, 1.25, 0.75);
    },
    update(dt, camQuat = null) {
      let sparkDirty = false;
      for (let i = 0; i < sparkMax; i++) {
        const s = sparks[i];
        if (s.life > 0) {
          s.life -= dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.z += s.vz * dt;
          s.vy -= 9.8 * dt;
          const sc = Math.max(0, s.life / s.maxLife);
          tmpQuat.setFromAxisAngle(upAxis, s.yaw);
          tmpPos.set(s.x, s.y, s.z);
          tmpScale.set(sc, sc, sc);
          tmpMat.compose(tmpPos, tmpQuat, tmpScale);
          sparkMesh.setMatrixAt(i, tmpMat);
          sparkDirty = true;
        }
      }
      if (sparkDirty) sparkMesh.instanceMatrix.needsUpdate = true;

      let smokeDirty = false;
      if (camQuat) tmpQuat.copy(camQuat);
      else tmpQuat.identity();

      for (let i = 0; i < smokeMax; i++) {
        const s = smokes[i];
        if (s.life > 0) {
          s.life -= dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.z += s.vz * dt;
          const sc = s.life > 0 ? s.baseScale * (1.6 - (s.life / s.maxLife) * 0.9) : 0;
          tmpPos.set(s.x, s.y, s.z);
          tmpScale.set(sc, sc, sc);
          tmpMat.compose(tmpPos, tmpQuat, tmpScale);
          smokeMesh.setMatrixAt(i, tmpMat);
          smokeDirty = true;
        }
      }
      if (smokeDirty) smokeMesh.instanceMatrix.needsUpdate = true;
    },
  };

  function auditSceneryOverlaps() {
    let buildingHits = 0;
    let grandstandHits = 0;
    let treeHits = 0;
    let buildingGrandstandHits = 0;
    let buildingBuildingHits = 0;
    for (let i = 0; i < placedBounds.buildings.length; i++) {
      const b = placedBounds.buildings[i];
      if (overlapsTrack(b.x, b.z, b.radius, track)) buildingHits++;
      for (let j = 0; j < placedBounds.grandstands.length; j++) {
        const g = placedBounds.grandstands[j];
        if (Math.hypot(b.x - g.x, b.z - g.z) < b.radius + g.radius) buildingGrandstandHits++;
      }
      for (let k = i + 1; k < placedBounds.buildings.length; k++) {
        const b2 = placedBounds.buildings[k];
        if (Math.hypot(b.x - b2.x, b.z - b2.z) < b.radius + b2.radius) buildingBuildingHits++;
      }
    }
    for (const g of placedBounds.grandstands) if (overlapsTrack(g.x, g.z, g.radius, track)) grandstandHits++;
    for (const t of placedBounds.trees) if (overlapsTrack(t.x, t.z, t.radius, track)) treeHits++;
    const garageHit = placedBounds.garage && overlapsTrack(placedBounds.garage.x, placedBounds.garage.z, placedBounds.garage.radius, track) ? 1 : 0;
    return {
      buildingHits,
      grandstandHits,
      treeHits,
      garageHit,
      buildingGrandstandHits,
      buildingBuildingHits,
      counts: {
        buildings: placedBounds.buildings.length,
        grandstands: placedBounds.grandstands.length,
        trees: placedBounds.trees.length,
      },
      passed:
        buildingHits === 0 &&
        grandstandHits === 0 &&
        treeHits === 0 &&
        garageHit === 0 &&
        buildingGrandstandHits === 0 &&
        buildingBuildingHits === 0,
    };
  }

  function updateBridgeLed(leader, totalLaps) {
    if (!leader) return;
    ledCtx.fillStyle = '#070b12';
    ledCtx.fillRect(0, 0, 256, 64);
    ledCtx.fillStyle = '#ffd600';
    ledCtx.font = 'bold 26px monospace';
    ledCtx.textAlign = 'center';
    const drv = leader.controllerType === 'local' ? 'YOU' : leader.team.driver;
    ledCtx.fillText(`P1 ${drv} • L${Math.min(leader.lap, totalLaps)}`, 128, 42);
    ledTex.needsUpdate = true;
  }

  function setQuality(quality) {
    const show = quality !== 'low';
    smokeCap = quality === 'low' ? 32 : quality === 'med' ? 64 : smokeMax;
    for (let i = 0; i < detailObjects.length; i++) {
      detailObjects[i].visible = show;
    }
  }

  function dispose() {
    const sharedMats = new Set(Object.values(assets.materials));
    const disposedTex = new Set();
    const safeTexDispose = (t) => {
      if (t && !disposedTex.has(t)) {
        disposedTex.add(t);
        t.dispose?.();
      }
    };
    scene.remove(group);
    group.traverse((obj) => {
      if (obj.isMesh || obj.isInstancedMesh) {
        obj.geometry?.dispose();
        const mat = obj.material;
        if (mat && !sharedMats.has(mat)) {
          safeTexDispose(mat.map);
          safeTexDispose(mat.emissiveMap);
          safeTexDispose(mat.normalMap);
          safeTexDispose(mat.roughnessMap);
          mat.dispose?.();
        }
      }
    });
  }

  function updateAmbient(tSec) {
    if (!blimpGroup || !blimpGroup.visible) return;
    const ang = tSec * 0.045;
    blimpGroup.position.set(blimpCenter.x + Math.cos(ang) * 280, 82 + Math.sin(tSec * 0.4) * 3, blimpCenter.z + Math.sin(ang) * 280);
    blimpGroup.rotation.y = -ang;
  }

  function setTheme(theme) {
    const isNight = theme === 'night';
    const isRain = theme === 'rain';
    const isSunset = theme === 'sunset';
    const emissiveInt = isNight ? 0.55 : isRain ? 0.32 : isSunset ? 0.08 : 0.0;
    for (let i = 0; i < buildingNightMats.length; i++) {
      buildingNightMats[i].emissiveIntensity = emissiveInt;
    }
  }

  // Trackside LED marshaling flag panels (1 InstancedMesh synced to yellowSectors/vscActive)
  const flagPanels = [];
  const flagPanelCount = 24;
  for (let i = 0; i < flagPanelCount; i++) {
    const idx = Math.floor((i / flagPanelCount) * n);
    const s = idx / n;
    if (track.isInPitRange(s)) continue;
    const p = track.points[idx];
    const r = track.rights[idx];
    const t = track.tangents[idx];
    const side = i % 2 === 0 ? 1 : -1;
    const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 0.55;
    flagPanels.push({
      x: p.x + r.x * side * bound,
      y: p.y + 2.3,
      z: p.z + r.z * side * bound,
      yaw: Math.atan2(-t.x, -t.z),
      sector: Math.min(2, Math.floor(s * 3)),
    });
  }
  const fpColorGreen = new THREE.Color(0x0f172a);
  const fpColorYellow = new THREE.Color(0xffd600);
  const fpColorVsc = new THREE.Color(0xfacc15);
  let flagPanelMesh = null;
  if (flagPanels.length > 0) {
    flagPanelMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.18, 0.95, 1.35),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      flagPanels.length
    );
    flagPanels.forEach((fp, idx) => {
      dummy.position.set(fp.x, fp.y, fp.z);
      dummy.rotation.set(0, fp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      flagPanelMesh.setMatrixAt(idx, dummy.matrix);
      flagPanelMesh.setColorAt(idx, fpColorGreen);
    });
    flagPanelMesh.instanceMatrix.needsUpdate = true;
    if (flagPanelMesh.instanceColor) flagPanelMesh.instanceColor.needsUpdate = true;
    group.add(flagPanelMesh);
  }

  let lastFlagSig = '';
  function updateFlagPanels(yellowSectors, vscActive) {
    if (!flagPanelMesh) return;
    const y0 = !!(yellowSectors && yellowSectors[0]);
    const y1 = !!(yellowSectors && yellowSectors[1]);
    const y2 = !!(yellowSectors && yellowSectors[2]);
    const sig = `${vscActive ? 1 : 0}${y0 ? 1 : 0}${y1 ? 1 : 0}${y2 ? 1 : 0}`;
    if (sig === lastFlagSig) return;
    lastFlagSig = sig;
    for (let i = 0; i < flagPanels.length; i++) {
      const sec = flagPanels[i].sector;
      const isYel = vscActive || (sec === 0 ? y0 : sec === 1 ? y1 : y2);
      flagPanelMesh.setColorAt(i, vscActive ? fpColorVsc : isYel ? fpColorYellow : fpColorGreen);
    }
    if (flagPanelMesh.instanceColor) flagPanelMesh.instanceColor.needsUpdate = true;
  }

  // Corner tire barriers (1 InstancedMesh of stacked tires at sharp corners)
  const tireStacks = [];
  for (let i = 0; i < n; i += 6) {
    if (Math.abs(track.curvatures[i]) > 0.0068) {
      const s = i / n;
      const side = track.curvatures[i] > 0 ? -1 : 1;
      if (side < 0 && track.isLeftWallCutAtIndex(i)) continue;
      const p = track.points[i];
      const r = track.rights[i];
      const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 0.65;
      tireStacks.push({ x: p.x + r.x * side * bound, y: p.y + 0.55, z: p.z + r.z * side * bound });
    }
  }
  if (tireStacks.length > 0) {
    const tBot = new THREE.CylinderGeometry(0.45, 0.45, 0.36, 10);
    tBot.translate(0, -0.32, 0);
    const tMid = new THREE.CylinderGeometry(0.45, 0.45, 0.36, 10);
    const tTop = new THREE.CylinderGeometry(0.45, 0.45, 0.36, 10);
    tTop.translate(0, 0.32, 0);
    const tireGeo = mergeGeometries([tBot, tMid, tTop], false);
    tBot.dispose();
    tMid.dispose();
    tTop.dispose();
    const tireMesh = new THREE.InstancedMesh(
      tireGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.08 }),
      tireStacks.length
    );
    const tireColor = new THREE.Color();
    tireStacks.forEach((ts, idx) => {
      dummy.position.set(ts.x, ts.y, ts.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tireMesh.setMatrixAt(idx, dummy.matrix);
      tireColor.setHex(idx % 2 === 0 ? 0xdc2626 : 0xf1f5f9);
      tireMesh.setColorAt(idx, tireColor);
    });
    tireMesh.instanceMatrix.needsUpdate = true;
    if (tireMesh.instanceColor) tireMesh.instanceColor.needsUpdate = true;
    group.add(tireMesh);
    detailObjects.push(tireMesh);
  }

  // Trackside fictional sponsor boards (1 InstancedMesh)
  const spBoards = [];
  for (let i = 0; i < n; i += 22) {
    const s = i / n;
    if (track.isInPitRange(s)) continue;
    const p = track.points[i];
    const r = track.rights[i];
    const t = track.tangents[i];
    const side = (i / 22) % 2 === 0 ? 1 : -1;
    const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 0.55;
    spBoards.push({ x: p.x + r.x * side * bound, y: p.y + 1.55, z: p.z + r.z * side * bound, yaw: Math.atan2(-t.x, -t.z) });
  }
  if (spBoards.length > 0) {
    const spTex = createSponsorBoardTexture();
    const spMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.18, 1.05, 8.2),
      new THREE.MeshBasicMaterial({ map: spTex }),
      spBoards.length
    );
    spBoards.forEach((sb, idx) => {
      dummy.position.set(sb.x, sb.y, sb.z);
      dummy.rotation.set(0, sb.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      spMesh.setMatrixAt(idx, dummy.matrix);
    });
    spMesh.instanceMatrix.needsUpdate = true;
    group.add(spMesh);
  }

  return {
    gantryLightMats,
    particles,
    updatePitCrew,
    updateFlagPanels,
    updateBridgeLed,
    updateDynamicLights,
    updateAmbient,
    auditSceneryOverlaps,
    setQuality,
    setTheme,
    dispose,
  };
}
