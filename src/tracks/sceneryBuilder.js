import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { metersToSamples, metersToNorm } from '../config/constants.js';
import { buildMonacoScenery, isMonacoWaterPoint } from './monacoScenery.js';
import { buildInterlagosScenery, isInterlagosLakePoint } from './interlagosScenery.js';
import { buildDailyScenery, getDailyCoastalSeaX } from './dailyScenery.js';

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
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#141a24';
  ctx.fillRect(0, 0, 1024, 320);

  const teams = [
    { name: 'APEX GP', num: '01', col: '#e10600' },
    { name: 'RED BULL', num: '02', col: '#1e3b8a' },
    { name: 'FERRARI', num: '03', col: '#c80f2e' },
    { name: 'McLAREN', num: '04', col: '#f97316' },
    { name: 'MERCEDES', num: '05', col: '#0d9488' },
    { name: 'ASTON', num: '06', col: '#047857' },
    { name: 'ALPINE', num: '07', col: '#2563eb' },
    { name: 'WILLIAMS', num: '08', col: '#0284c7' },
    { name: 'VCARB', num: '09', col: '#1d4ed8' },
    { name: 'HAAS', num: '10', col: '#dc2626' },
  ];

  // Upper Paddock Club VIP glass hospitality floor
  const glassGrad = ctx.createLinearGradient(0, 0, 0, 82);
  glassGrad.addColorStop(0, '#0b1e34');
  glassGrad.addColorStop(0.55, '#163656');
  glassGrad.addColorStop(1, '#0d1b2d');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(0, 0, 1024, 82);
  // Warm interior VIP lounge glow behind windows
  for (let x = 10; x < 1024; x += 64) {
    ctx.fillStyle = 'rgba(254, 243, 199, 0.22)';
    ctx.fillRect(x, 14, 48, 46);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
    ctx.fillRect(x + 4, 18, 16, 38);
  }
  // Balcony chrome railing & red F1 fascia line
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 74, 1024, 4);
  ctx.fillStyle = '#e10600';
  ctx.fillRect(0, 82, 1024, 6);

  const bayW = 1024 / 10;
  teams.forEach((t, i) => {
    const x = i * bayW;
    // Concrete structural divider column
    ctx.fillStyle = '#475569';
    ctx.fillRect(x, 88, 9, 232);
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 9, 88, 3, 232);

    // Team header fascia board
    ctx.fillStyle = t.col;
    ctx.fillRect(x + 12, 92, bayW - 14, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x + 12, 92, bayW - 14, 5);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.name, x + 12 + (bayW - 14) * 0.5, 110, bayW - 18);

    // Bay number badge
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 1, 95, 10, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 8px sans-serif';
    ctx.fillText(t.num, x + 6, 104);

    // Recessed open garage interior with warm overhead bay glow
    const bayX = x + 14;
    const bayInnerW = bayW - 18;
    const bayTop = 132;
    const bayH = 188;
    const intGrad = ctx.createLinearGradient(0, bayTop, 0, bayTop + bayH);
    intGrad.addColorStop(0, '#473d2e');
    intGrad.addColorStop(0.22, '#272932');
    intGrad.addColorStop(0.7, '#131924');
    intGrad.addColorStop(1, '#0b0f17');
    ctx.fillStyle = intGrad;
    ctx.fillRect(bayX, bayTop, bayInnerW, bayH);

    // Side shadow depth walls inside bay
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(bayX, bayTop, 6, bayH);
    ctx.fillRect(bayX + bayInnerW - 6, bayTop, 6, bayH);

    // Overhead bright LED worklight strip inside bay ceiling
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(bayX + 8, bayTop + 3, bayInnerW - 16, 6);
    ctx.fillStyle = 'rgba(254, 249, 195, 0.24)';
    ctx.fillRect(bayX + 5, bayTop + 9, bayInnerW - 10, 26);

    // Team wall livery stripe & telemetry monitor glow inside garage
    ctx.fillStyle = t.col;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(bayX + 8, bayTop + 76, bayInnerW - 16, 8);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(bayX + 12, bayTop + 98, 18, 12);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(bayX + 34, bayTop + 98, 14, 12);

    // Garage floor apron reflection
    ctx.fillStyle = '#263244';
    ctx.fillRect(bayX + 4, bayTop + bayH - 18, bayInnerW - 8, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(bayX + 10, bayTop + bayH - 14, bayInnerW - 20, 4);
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

// Exact 1:1 world-space facade texture: 4 floors per 256px = 14.0m (3.5m / floor)
function createGlassFacadeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 4; row++) {
    const y0 = row * 64;
    // Floor slab / spandrel band (22px = 1.2m)
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, y0, 256, 22);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, y0, 256, 4);
    // 4 wide glass bays per 14m (64px = 3.5m/bay, window height 38px = 2.1m)
    for (let col = 0; col < 4; col++) {
      const x0 = col * 64 + 6;
      const grad = ctx.createLinearGradient(x0, y0 + 24, x0 + 52, y0 + 60);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.55, '#0284c7');
      grad.addColorStop(1, '#0f2840');
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(x0, y0 + 24, 52, 36);
      ctx.globalAlpha = 1;
      // Subtle diagonal reflection sheen
      ctx.fillStyle = 'rgba(224, 242, 254, 0.24)';
      ctx.beginPath();
      ctx.moveTo(x0, y0 + 24);
      ctx.lineTo(x0 + 26, y0 + 24);
      ctx.lineTo(x0 + 10, y0 + 60);
      ctx.lineTo(x0, y0 + 60);
      ctx.closePath();
      ctx.fill();
      // Window mullion frame
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0, y0 + 24, 52, 36);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Exact 1:1 world-space concrete facade texture: 4 floors per 256px = 14.0m (3.5m / floor)
function createConcreteFacadeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 4; row++) {
    const y0 = row * 64;
    // Concrete floor slab + balcony ledge (22px = 1.2m)
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, y0, 256, 22);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, y0 + 18, 256, 4);
    for (let col = 0; col < 4; col++) {
      const x0 = col * 64 + 6;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x0, y0 + 24, 52, 36);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.fillRect(x0 + 3, y0 + 27, 22, 16);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0, y0 + 24, 52, 36);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Night window emissive map aligned 1:1 with the 4x4 floor/bay grid above
function createNightWindowEmissiveTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    const y0 = row * 64;
    for (let col = 0; col < 4; col++) {
      if ((row * 5 + col * 3) % 3 !== 0) {
        const x0 = col * 64 + 8;
        ctx.fillStyle = (row + col) % 3 === 0 ? '#7dd3fc' : '#fef08a';
        ctx.fillRect(x0, y0 + 26, 48, 32);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGrandstandSponsorTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1024, 96);
  const panels = [
    { bg: '#e10600', fg: '#ffffff', txt: 'APEX F1' },
    { bg: '#facc15', fg: '#111827', txt: 'PIRELLI' },
    { bg: '#065f46', fg: '#fde047', txt: 'ROLEX' },
    { bg: '#0f172a', fg: '#38bdf8', txt: 'HANOI GP' },
  ];
  const pw = 1024 / 4;
  panels.forEach((p, idx) => {
    ctx.fillStyle = p.bg;
    ctx.fillRect(idx * pw + 4, 8, pw - 8, 80);
    ctx.fillStyle = p.fg;
    ctx.font = '900 34px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.txt, idx * pw + pw / 2, 50);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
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

function applyFakeSss(mat, sunDirUniform, hexColor = 0xd9f99d, strength = 0.24) {
  if (!mat || !sunDirUniform) return mat;
  mat.userData.sssEnabled = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = sunDirUniform;
    shader.uniforms.uSssColor = { value: new THREE.Color(hexColor) };
    shader.uniforms.uSssStrength = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uSunDir;
uniform vec3 uSssColor;
uniform float uSssStrength;`
      )
      .replace(
        '#include <opaque_fragment>',
        `if (uSssStrength > 0.001) {
  vec3 viewBackDir = normalize(vViewPosition);
  vec3 lightView = normalize(mat3(viewMatrix) * (-uSunDir));
  float sss = pow(clamp(dot(viewBackDir, lightView), 0.0, 1.0), 3.0) * uSssStrength;
  outgoingLight += uSssColor * diffuseColor.rgb * sss;
}
#include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => `apex-sss-${hexColor}-${strength}`;
  return mat;
}

function extrudeBarrier(strip, yOffset, height, closed = true, uvScale = 0.08, bakeAo = false) {
  const n = strip.length;
  if (n < 2) return null;
  const segCount = closed ? n : n - 1;
  const pos = [];
  const uvs = [];
  const cols = bakeAo ? [] : null;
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

  const pushQuad = (x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, v0, v1, c0 = 1, c1 = 1, c2 = 1, c3 = 1) => {
    pos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x0, y0, z0, x2, y2, z2, x3, y3, z3);
    uvs.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
    if (cols) {
      cols.push(c0, c0, c0, c1, c1, c1, c2, c2, c2, c0, c0, c0, c2, c2, c2, c3, c3, c3);
    }
  };

  for (let i = 0; i < segCount; i++) {
    const a = rows[i];
    const b = rows[i + 1];
    // Darken bottom edge (0.64) where barrier meets asphalt/ground for zero-cost contact AO
    pushQuad(a.ix, a.y0, a.iz, a.ix, a.y1, a.iz, b.ix, b.y1, b.iz, b.ix, b.y0, b.iz, a.v, b.v, 0.64, 1.0, 1.0, 0.64);
    pushQuad(a.ix, a.y1, a.iz, a.ox, a.y1, a.oz, b.ox, b.y1, b.oz, b.ix, b.y1, b.iz, a.v, b.v, 1.0, 1.0, 1.0, 1.0);
    pushQuad(a.ox, a.y1, a.oz, a.ox, a.y0, a.oz, b.ox, b.y0, b.oz, b.ox, b.y1, b.oz, a.v, b.v, 0.96, 0.62, 0.62, 0.96);
  }

  if (!closed) {
    const a = rows[0];
    const b = rows[segCount];
    pushQuad(a.ox, a.y0, a.oz, a.ox, a.y1, a.oz, a.ix, a.y1, a.iz, a.ix, a.y0, a.iz, 0, 1, 0.64, 1.0, 1.0, 0.64);
    pushQuad(b.ix, b.y0, b.iz, b.ix, b.y1, b.iz, b.ox, b.y1, b.oz, b.ox, b.y0, b.oz, 0, 1, 0.64, 1.0, 1.0, 0.64);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (cols) geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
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

function makeObb(x, z, hx, hz, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    x,
    z,
    hx,
    hz,
    yaw,
    // Three.js rotation.y = yaw maps local +X -> (c, -s), local +Z -> (s, c)
    axX: c,
    axZ: -s,
    azX: s,
    azZ: c,
    radius: Math.hypot(hx, hz),
  };
}

function obbIntersectsObb(a, b, pad = 0) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const maxR = a.radius + b.radius + pad;
  if (dx * dx + dz * dz >= maxR * maxR) return false;
  const axes = [
    [a.axX, a.axZ],
    [a.azX, a.azZ],
    [b.axX, b.axZ],
    [b.azX, b.azZ],
  ];
  for (let i = 0; i < 4; i++) {
    const ux = axes[i][0];
    const uz = axes[i][1];
    const dist = Math.abs(dx * ux + dz * uz);
    const projA =
      a.hx * Math.abs(a.axX * ux + a.axZ * uz) +
      a.hz * Math.abs(a.azX * ux + a.azZ * uz);
    const projB =
      b.hx * Math.abs(b.axX * ux + b.axZ * uz) +
      b.hz * Math.abs(b.azX * ux + b.azZ * uz);
    if (dist >= projA + projB + pad) return false;
  }
  return true;
}

function isObbClearOfList(obb, list, pad = 2.5) {
  for (let i = 0; i < list.length; i++) {
    if (obbIntersectsObb(obb, list[i], pad)) return false;
  }
  return true;
}

function obbOverlapsTrack(obb, track, margin = 3.0) {
  const n = track.samples;
  const pitPts = track.pitPoints || [];
  const pHalfW = (track.pitRange?.width || 11) * 0.5;
  const stepX = Math.max(1, Math.ceil((obb.hx * 2) / 5));
  const stepZ = Math.max(1, Math.ceil((obb.hz * 2) / 5));

  // Sample perimeter + interior grid points of OBB against track & pit bounds
  for (let ix = 0; ix <= stepX; ix++) {
    const lx = -obb.hx + (ix / stepX) * (obb.hx * 2);
    for (let iz = 0; iz <= stepZ; iz++) {
      // Only perimeter + center needed when grid is fine
      if (ix > 0 && ix < stepX && iz > 0 && iz < stepZ && !(ix === Math.floor(stepX / 2) && iz === Math.floor(stepZ / 2))) {
        continue;
      }
      const lz = -obb.hz + (iz / stepZ) * (obb.hz * 2);
      const wx = obb.x + lx * obb.axX + lz * obb.azX;
      const wz = obb.z + lx * obb.axZ + lz * obb.azZ;

      for (let i = 0; i < n; i++) {
        const p = track.points[i];
        const dx = wx - p.x;
        const dz = wz - p.z;
        const s = i / n;
        const maxW = Math.max(track.getLeftWallBound(s), track.getRightWallBound(s));
        const minD = maxW + margin;
        if (dx * dx + dz * dz < minD * minD) return true;
      }
      const pMin = pHalfW + margin;
      const pMin2 = pMin * pMin;
      for (let i = 0; i < pitPts.length; i++) {
        const p = pitPts[i];
        const dx = wx - p.x;
        const dz = wz - p.z;
        if (dx * dx + dz * dz < pMin2) return true;
      }
    }
  }
  return false;
}

function isGrandstandBackClear(gx, gz, faceYaw, gsHalfD, L, track, minBackClear = 26) {
  const n = track.samples;
  const pitPts = track.pitPoints || [];
  const pHalfW = (track.pitRange?.width || 11) * 0.5;
  const cosY = Math.cos(faceYaw);
  const sinY = Math.sin(faceYaw);
  const backX = -gsHalfD;
  const zOffsets = [-L * 0.4, 0, L * 0.4];

  for (let zi = 0; zi < zOffsets.length; zi++) {
    const lz = zOffsets[zi];
    const wx = gx + backX * cosY + lz * sinY;
    const wz = gz - backX * sinY + lz * cosY;

    for (let i = 0; i < n; i++) {
      const p = track.points[i];
      const dx = wx - p.x;
      const dz = wz - p.z;
      const s = i / n;
      const maxW = Math.max(track.getLeftWallBound(s), track.getRightWallBound(s));
      const minD = maxW + minBackClear;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    const pMin = pHalfW + minBackClear;
    const pMin2 = pMin * pMin;
    for (let i = 0; i < pitPts.length; i++) {
      const p = pitPts[i];
      const dx = wx - p.x;
      const dz = wz - p.z;
      if (dx * dx + dz * dz < pMin2) return false;
    }
  }
  return true;
}

// Create a BoxGeometry whose side faces have exact world-space UVs (1 UV unit = 14.0m = 4 floors × 3.5m)
function createWorldUvBox(w, h, d, tileSize = 14.0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  // Three.js BoxGeometry face order: +X(0..3), -X(4..7), +Y(8..11), -Y(12..15), +Z(16..19), -Z(20..23)
  const scaleFace = (start, repU, repV) => {
    for (let i = start; i < start + 4; i++) {
      uv.setXY(i, uv.getX(i) * repU, uv.getY(i) * repV);
    }
  };
  scaleFace(0, d / tileSize, h / tileSize);
  scaleFace(4, d / tileSize, h / tileSize);
  // Roof/bottom cap mapped to slab color strip (top 14px of 256px) so roofs never show windows
  for (let i = 8; i < 16; i++) {
    uv.setXY(i, 0.02, 0.96);
  }
  scaleFace(16, w / tileSize, h / tileSize);
  scaleFace(20, w / tileSize, h / tileSize);
  uv.needsUpdate = true;
  return geo;
}

function paintGeoVertexColor(geo, hex, tmpColor) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (g.attributes.uv) g.deleteAttribute('uv');
  const cnt = g.attributes.position.count;
  const cols = new Float32Array(cnt * 3);
  tmpColor.setHex(hex);
  for (let i = 0; i < cnt; i++) {
    cols[i * 3] = tmpColor.r;
    cols[i * 3 + 1] = tmpColor.g;
    cols[i * 3 + 2] = tmpColor.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

// 2-layer 3D seated spectator geometry (facing local +X to match grandstand front orientation):
// 1) jerseyGeo: torso, rounded shoulders, sleeves, cap visor (tinted per-fan via setColorAt)
// 2) bodyGeo: skin head/neck/forearms + dark hair + dark jeans + shoes (vertexColors: true)
function buildSeatedHumanGeos(cheering) {
  const tmpC = new THREE.Color();
  const jerseyParts = [];
  const bodyParts = [];

  const thighL = new THREE.BoxGeometry(0.13, 0.11, 0.27); thighL.translate(-0.09, 0.35, 0.05);
  const thighR = new THREE.BoxGeometry(0.13, 0.11, 0.27); thighR.translate(0.09, 0.35, 0.05);
  bodyParts.push(
    paintGeoVertexColor(thighL, 0x243044, tmpC),
    paintGeoVertexColor(thighR, 0x243044, tmpC)
  );
  thighL.dispose(); thighR.dispose();

  const torso = new THREE.BoxGeometry(0.32, 0.42, 0.19); torso.translate(0, 0.59, -0.02);
  const shL = new THREE.BoxGeometry(0.11, 0.12, 0.15); shL.translate(-0.18, 0.74, -0.02);
  const shR = new THREE.BoxGeometry(0.11, 0.12, 0.15); shR.translate(0.18, 0.74, -0.02);
  const sleeveL = new THREE.BoxGeometry(0.095, 0.16, 0.095);
  const sleeveR = new THREE.BoxGeometry(0.095, 0.16, 0.095);
  const forearmL = new THREE.BoxGeometry(0.08, 0.18, 0.08);
  const forearmR = new THREE.BoxGeometry(0.08, 0.18, 0.08);
  if (cheering) {
    sleeveL.rotateZ(0.34); sleeveL.rotateX(-0.25); sleeveL.translate(-0.21, 0.83, 0.02);
    sleeveR.rotateZ(-0.34); sleeveR.rotateX(-0.25); sleeveR.translate(0.21, 0.83, 0.02);
    forearmL.rotateZ(0.32); forearmL.rotateX(-0.32); forearmL.translate(-0.26, 0.98, 0.06);
    forearmR.rotateZ(-0.32); forearmR.rotateX(-0.32); forearmR.translate(0.26, 0.98, 0.06);
  } else {
    sleeveL.rotateX(-0.28); sleeveL.translate(-0.20, 0.63, 0.02);
    sleeveR.rotateX(-0.28); sleeveR.translate(0.20, 0.63, 0.02);
    forearmL.rotateX(-0.48); forearmL.translate(-0.20, 0.49, 0.09);
    forearmR.rotateX(-0.48); forearmR.translate(0.20, 0.49, 0.09);
  }
  const cap = new THREE.BoxGeometry(0.17, 0.032, 0.13); cap.translate(0, 0.99, 0.07);
  [torso, shL, shR, sleeveL, sleeveR, cap].forEach((g) => {
    const ni = g.index ? g.toNonIndexed() : g.clone();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    if (ni.attributes.uv) ni.deleteAttribute('uv');
    jerseyParts.push(ni);
    g.dispose();
  });

  const neck = new THREE.BoxGeometry(0.08, 0.07, 0.08); neck.translate(0, 0.83, -0.01);
  const head = new THREE.IcosahedronGeometry(0.105, 0); head.translate(0, 0.94, 0.0);
  const hair = new THREE.BoxGeometry(0.19, 0.08, 0.19); hair.translate(0, 0.99, -0.015);
  bodyParts.push(
    paintGeoVertexColor(neck, 0xe8b896, tmpC),
    paintGeoVertexColor(head, 0xf1c5a4, tmpC),
    paintGeoVertexColor(forearmL, 0xe8b896, tmpC),
    paintGeoVertexColor(forearmR, 0xe8b896, tmpC),
    paintGeoVertexColor(hair, 0x1f1a17, tmpC)
  );
  neck.dispose(); head.dispose(); hair.dispose(); forearmL.dispose(); forearmR.dispose();

  const jerseyGeo = mergeGeometries(jerseyParts, false);
  jerseyParts.forEach((g) => g.dispose());
  const bodyGeo = mergeGeometries(bodyParts, false);
  bodyParts.forEach((g) => g.dispose());

  // Rotate +90° around Y so spectator faces local +X (directly toward track!)
  jerseyGeo.rotateY(Math.PI / 2);
  bodyGeo.rotateY(Math.PI / 2);
  return { jerseyGeo, bodyGeo };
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
  const pitSide = track.pitSide ?? -1;
  const tunnelLights = [];
  const dummy = new THREE.Object3D();
  const detailObjects = [];
  const buildingNightMats = [];
  const placedBounds = { buildings: [], grandstands: [], landmarks: [], trees: [], garage: null };
  const sharedSponsorBannerParts = [];
  let gsRoofMatRef = null;
  let ferrisWheelRotGroup = null;
  let detailEnabled = true;
  const crowdAnim = {
    stands: [],
    flagMesh: null,
    flagBases: [],
    lastUpdateSec: -1,
  };

  // Terrain mesh
  const centerX = (track.bounds.minX + track.bounds.maxX) * 0.5;
  const centerZ = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
  const spanX = Math.max(2400, track.bounds.maxX - track.bounds.minX + 1200);
  const spanZ = Math.max(2400, track.bounds.maxZ - track.bounds.minZ + 1200);
  const terrainSize = Math.max(spanX, spanZ);
  const isMonaco = track.id === 'monaco';
  const isRiviera = track.id === 'riviera';
  const isMonacoStyle = isMonaco || isRiviera;
  const isInterlagos = track.id === 'interlagos';
  const isDaily = track.id === 'daily';
  const dailyBiome = isDaily ? track.dailyBiome || 'alpine' : '';
  const dailyCoastalSeaX = isDaily && dailyBiome === 'coastal' ? getDailyCoastalSeaX(track) : Infinity;
  const terrainSegs = isMonacoStyle || isInterlagos || isDaily ? 80 : 64;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const vColors = new Float32Array(posAttr.count * 3);
  const colA = new THREE.Color(
    isMonacoStyle
      ? 0x475569
      : isDaily
        ? dailyBiome === 'desert'
          ? 0xd2a870
          : dailyBiome === 'coastal'
            ? 0x3d6e35
            : dailyBiome === 'city'
              ? 0x4b7049
              : 0x3d5c37
        : isStreet
          ? 0x262c36
          : isInterlagos
            ? 0x3a5a2c
            : 0x4b5f38
  );
  const colB = new THREE.Color(
    isMonacoStyle
      ? 0x526071
      : isDaily
        ? dailyBiome === 'desert'
          ? 0xe2bd86
          : dailyBiome === 'coastal'
            ? 0x4d8242
            : dailyBiome === 'city'
              ? 0x5c8258
              : 0x517347
        : isStreet
          ? 0x333b4a
          : isInterlagos
            ? 0x476b35
            : 0x5b6e42
  );
  const colUrbanA = new THREE.Color(0x363e4d);
  const colUrbanB = new THREE.Color(0x454f61);
  const colMid = new THREE.Color(
    isInterlagos
      ? 0x7c4328
      : isDaily
        ? dailyBiome === 'desert'
          ? 0xb88652
          : dailyBiome === 'coastal'
            ? 0x365c30
            : dailyBiome === 'city'
              ? 0x3b523e
              : 0x364a33
        : 0x2d3d25
  );
  const colRock = new THREE.Color(
    isMonacoStyle
      ? 0x948c7e
      : isInterlagos
        ? 0x8c4a2f
        : isDaily
          ? dailyBiome === 'desert'
            ? 0x98683c
            : dailyBiome === 'alpine'
              ? 0x747d8a
              : 0x6b5f4c
          : 0x6b5f4c
  );
  const colPeak = new THREE.Color(
    isMonacoStyle
      ? 0x5c6b4b
      : isDaily
        ? dailyBiome === 'desert'
          ? 0x805430
          : dailyBiome === 'alpine'
            ? 0xdce5f0
            : 0x757168
        : 0x757168
  );
  const colWaterBed = new THREE.Color(isMonacoStyle ? 0x1e3a4c : 0x1c353d);
  const colSand = new THREE.Color(0xe6cb96);
  const tmpCol = new THREE.Color();
  const step = Math.max(1, Math.floor(n / 600));
  const pitPts = track.pitPoints || [];
  const pitStep = pitPts.length > 0 ? Math.max(1, Math.floor(pitPts.length / 200)) : 1;
  const cellSize = terrainSize / terrainSegs;
  const clampRadius = Math.max(46, cellSize * 1.45);
  const clampR2 = clampRadius * clampRadius;
  const terrainHeights = new Float32Array(posAttr.count);
  const trackLowY = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const bank = track.bankAngles ? track.bankAngles[k] : 0;
    if (bank !== 0) {
      const s = k / n;
      const maxB = Math.max(track.getLeftWallBound(s), track.getRightWallBound(s));
      trackLowY[k] = track.points[k].y - Math.abs(maxB * Math.tan(bank));
    } else {
      trackLowY[k] = track.points[k].y;
    }
  }

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i) + centerX;
    const vz = posAttr.getZ(i) + centerZ;
    posAttr.setX(i, vx);
    posAttr.setZ(i, vz);

    let bestD2 = Infinity;
    let nearestY = 0;
    let minNearbyY = Infinity;
    for (let k = 0; k < n; k += step) {
      const p = track.points[k];
      const lowY = trackLowY[k];
      const dx = vx - p.x;
      const dz = vz - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        nearestY = lowY;
      }
      if (d2 < clampR2 && lowY < minNearbyY) {
        minNearbyY = lowY;
      }
    }
    for (let k = 0; k < pitPts.length; k += pitStep) {
      const p = pitPts[k];
      const dx = vx - p.x;
      const dz = vz - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < clampR2 && p.y < minNearbyY) {
        minNearbyY = p.y;
      }
    }
    const dist = Math.sqrt(bestD2);
    let vy = nearestY - 0.52;

    if (isMonacoStyle) {
      if (isMonacoWaterPoint(vx, vz, isRiviera)) {
        vy = -3.0;
        tmpCol.copy(colWaterBed);
      } else if (isRiviera) {
        if ((vz < -420 || (vx < -35 && vz < 170)) && dist > 26) {
          const slopeT = Math.min(1, (dist - 26) / 140);
          const ridge = Math.max(0, (-420 - vz) * 0.06) + Math.max(0, (-35 - vx) * 0.09);
          vy = nearestY - 0.4 + slopeT * Math.min(54, 10 + ridge);
          tmpCol.copy(colRock).lerp(colPeak, Math.min(1, Math.max(0, (vy - 20) / 30)));
        } else if (vx < 55 && vz > 185 && dist > 22) {
          const cliffT = Math.min(1, (dist - 22) / 90);
          vy = nearestY - 0.4 + cliffT * 32;
          tmpCol.copy(colRock).lerp(colA, 0.25);
        } else {
          tmpCol.copy(colA).lerp(colB, (Math.sin(vx * 0.02 + vz * 0.02) * 0.5 + 0.5) * 0.45);
        }
      } else {
        if (vz < -195 && dist > 32) {
          const slopeT = Math.min(1, (dist - 32) / 140);
          const ridge = Math.max(0, (-195 - vz) * 0.08);
          vy = nearestY - 0.4 + slopeT * Math.min(48, 10 + ridge);
          tmpCol.copy(colRock).lerp(colPeak, Math.min(1, Math.max(0, (vy - 18) / 28)));
        } else if (vx < -75 && vz > 40 && vz < 380 && dist > 32) {
          const cliffT = Math.min(1, (dist - 32) / 90);
          vy = nearestY - 0.4 + cliffT * 30;
          tmpCol.copy(colRock).lerp(colA, 0.25);
        } else {
          tmpCol.copy(colA).lerp(colB, (Math.sin(vx * 0.02 + vz * 0.02) * 0.5 + 0.5) * 0.45);
        }
      }
    } else if (isInterlagos) {
      if (isInterlagosLakePoint(vx, vz)) {
        vy = -4.2;
        tmpCol.copy(colWaterBed);
      } else {
        const inSlopeZone = (vx < -160 && vz > 60) || (vx > 600 && vz < 340);
        if (dist >= 48) {
          const noise = Math.sin(vx * 0.0055) * Math.cos(vz * 0.005) * 0.5 + 0.5;
          const bowl = Math.min(1, (dist - 48) / 320);
          vy = nearestY - 0.5 + bowl * (10 + noise * 22);
        }
        const clayMix =
          inSlopeZone && dist > 18 && dist < 120
            ? Math.min(0.85, (dist - 18) / 48)
            : Math.max(0, Math.min(0.55, (Math.abs(vy - nearestY) - 1.5) / 14));
        tmpCol.copy(colA).lerp(colB, (Math.sin(vx * 0.025 + vz * 0.02) * 0.5 + 0.5) * 0.4);
        if (clayMix > 0.02) tmpCol.lerp(colRock, clayMix * 0.72);
      }
    } else if (isDaily && dailyBiome === 'coastal' && vx >= dailyCoastalSeaX - 32) {
      if (vx >= dailyCoastalSeaX) {
        vy = -3.4;
        tmpCol.copy(colWaterBed);
      } else {
        const bt = (vx - (dailyCoastalSeaX - 32)) / 32;
        vy = vy * (1 - bt) + -0.8 * bt;
        tmpCol.copy(colA).lerp(colSand, Math.min(1, bt * 1.3));
      }
    } else {
      if ((!isStreet || isDaily) && dist >= 55) {
        const noise = Math.sin(vx * 0.006) * Math.cos(vz * 0.005) * 0.5 + 0.5;
        const hill = Math.min(1, (dist - 55) / 300);
        const hillBase = isDaily
          ? dailyBiome === 'city'
            ? 4 + noise * 9
            : dailyBiome === 'desert'
              ? 10 + noise * 22
              : dailyBiome === 'coastal'
                ? 14 + noise * 28
                : 22 + noise * 48
          : 18 + noise * 44;
        vy = nearestY - 0.5 + hill * hill * hillBase;
      }
      if (isStreet && !isDaily) {
        tmpCol.copy(colA).lerp(colB, (Math.sin(vx * 0.02 + vz * 0.02) * 0.5 + 0.5) * 0.45);
      } else {
        if (vy < 8) {
          tmpCol.copy(colA).lerp(colB, (Math.sin(vx * 0.03 + vz * 0.025) * 0.5 + 0.5) * 0.4);
        } else if (vy < 22) {
          tmpCol.copy(colB).lerp(colMid, (vy - 8) / 14);
        } else if (vy < 42) {
          tmpCol.copy(colMid).lerp(colRock, (vy - 22) / 20);
        } else {
          tmpCol.copy(colRock).lerp(colPeak, Math.min(1, (vy - 42) / 30));
        }
        if (isDaily && isStreet && dist < 44) {
          const urbanMix = Math.max(0, Math.min(1, (44 - dist) / 20));
          const uBase = (Math.sin(vx * 0.025 + vz * 0.025) * 0.5 + 0.5) * 0.45;
          const ur = colUrbanA.r + (colUrbanB.r - colUrbanA.r) * uBase;
          const ug = colUrbanA.g + (colUrbanB.g - colUrbanA.g) * uBase;
          const ub = colUrbanA.b + (colUrbanB.b - colUrbanA.b) * uBase;
          tmpCol.r += (ur - tmpCol.r) * urbanMix;
          tmpCol.g += (ug - tmpCol.g) * urbanMix;
          tmpCol.b += (ub - tmpCol.b) * urbanMix;
        }
      }
    }

    if (minNearbyY < Infinity) {
      vy = Math.min(vy, minNearbyY - 0.9);
    }

    terrainHeights[i] = vy;
    posAttr.setY(i, vy);
    vColors[i * 3] = tmpCol.r;
    vColors[i * 3 + 1] = tmpCol.g;
    vColors[i * 3 + 2] = tmpCol.b;
  }

  const terrainStride = terrainSegs + 1;
  const terrainMinX = centerX - terrainSize * 0.5;
  const terrainMinZ = centerZ - terrainSize * 0.5;
  function sampleTerrainY(x, z) {
    const gx = Math.max(0, Math.min(terrainSegs, (x - terrainMinX) / cellSize));
    const gz = Math.max(0, Math.min(terrainSegs, (z - terrainMinZ) / cellSize));
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const x1 = Math.min(terrainSegs, x0 + 1);
    const z1 = Math.min(terrainSegs, z0 + 1);
    const fx = gx - x0;
    const fz = gz - z0;
    const h00 = terrainHeights[z0 * terrainStride + x0];
    const h10 = terrainHeights[z0 * terrainStride + x1];
    const h01 = terrainHeights[z1 * terrainStride + x0];
    const h11 = terrainHeights[z1 * terrainStride + x1];
    const hx0 = h00 + (h10 - h00) * fx;
    const hx1 = h01 + (h11 - h01) * fx;
    return hx0 + (hx1 - hx0) * fz;
  }

  function isGarageOpening(sNorm) {
    if (hasCustomPit || !track.pitRange) return false;
    const boxS = track.pitRange.boxS;
    const d = Math.min(Math.abs(sNorm - boxS), 1 - Math.abs(sNorm - boxS)) * track.totalLength;
    return d <= 40.5;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(vColors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMat =
    isStreet || (isDaily && (dailyBiome === 'desert' || dailyBiome === 'coastal'))
      ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.02 })
      : assets.materials.grass;
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Track barriers (merged into 1 wall draw call + 1 stripe draw call + retaining skirt for hilly tracks)
  const wallThick = 0.55;
  const wallHeight = 1.2;
  const wallMat = new THREE.MeshStandardMaterial({
    color: isStreet ? 0x9ca3af : 0xb8bfc8,
    vertexColors: true,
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

  const wallParts = [];
  const stripeParts = [];
  const pushBarrierRun = (pts, sideSign, thick, closed, tapered, inset, yOff, h, addStripe) => {
    const strip = computeBarrierStrip(pts, sideSign, thick, closed, tapered, inset);
    const geo = extrudeBarrier(strip, yOff, h, closed, 0.08, true);
    if (geo) wallParts.push(geo);
    if (addStripe && isStreet && stripeMat) {
      const sStrip = computeBarrierStrip(pts, sideSign, thick + 0.04, closed, tapered, inset - 0.02);
      const sGeo = extrudeBarrier(sStrip, h, 0.22, closed, 0.12, false);
      if (sGeo) stripeParts.push(sGeo);
    }
    return strip;
  };

  const leftMaskFn = (i) =>
    hasCustomPit ? track.isLeftWallCutAtIndex(i) : pitSide < 0 && isGarageOpening(i / n);
  const rightMaskFn = (i) => !hasCustomPit && pitSide > 0 && isGarageOpening(i / n);

  const leftRuns = splitMaskedRuns(n, leftMaskFn);
  if (leftRuns) {
    for (const run of leftRuns) {
      pushBarrierRun(run.map((idx) => track.leftWallPts[idx]), -1, wallThick, false, true, 0, 0, wallHeight, true);
    }
  } else {
    pushBarrierRun(track.leftWallPts, -1, wallThick, true, false, 0, 0, wallHeight, true);
  }

  const rightRuns = splitMaskedRuns(n, rightMaskFn);
  if (rightRuns) {
    for (const run of rightRuns) {
      pushBarrierRun(run.map((idx) => track.rightWallPts[idx]), 1, wallThick, false, true, 0, 0, wallHeight, true);
    }
  } else {
    pushBarrierRun(track.rightWallPts, 1, wallThick, true, false, 0, 0, wallHeight, true);
  }

  if (isMonacoStyle || isInterlagos || isDaily) {
    const skirtPos = [];
    const skirtUv = [];
    const skirtCol = [];
    const pushSkirtSide = (pts, sideSign, maskFn) => {
      const strip = computeBarrierStrip(pts, sideSign, wallThick, true, false, 0);
      for (let i = 0; i < n; i++) {
        const nextIdx = (i + 1) % n;
        if (maskFn(i) || maskFn(nextIdx)) continue;
        const a = strip[i];
        const b = strip[nextIdx];
        const dropA = a.y - sampleTerrainY(a.ox, a.oz);
        const dropB = b.y - sampleTerrainY(b.ox, b.oz);
        if (Math.max(dropA, dropB) <= 0.6) continue;
        const ay0 = a.y - 7.5;
        const ay1 = a.y + 0.05;
        const by0 = b.y - 7.5;
        const by1 = b.y + 0.05;
        skirtPos.push(
          a.ox, ay0, a.oz,
          a.ox, ay1, a.oz,
          b.ox, by1, b.oz,
          a.ox, ay0, a.oz,
          b.ox, by1, b.oz,
          b.ox, by0, b.oz
        );
        skirtUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
        skirtCol.push(0.54, 0.54, 0.54, 0.88, 0.88, 0.88, 0.88, 0.88, 0.88, 0.54, 0.54, 0.54, 0.88, 0.88, 0.88, 0.54, 0.54, 0.54);
      }
    };
    pushSkirtSide(track.leftWallPts, -1, leftMaskFn);
    pushSkirtSide(track.rightWallPts, 1, rightMaskFn);
    if (skirtPos.length > 0) {
      const skirtGeo = new THREE.BufferGeometry();
      skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
      skirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(skirtUv, 2));
      skirtGeo.setAttribute('color', new THREE.Float32BufferAttribute(skirtCol, 3));
      skirtGeo.computeVertexNormals();
      wallParts.push(skirtGeo);
    }
  }

  if (hasCustomPit && track.pitPoints && track.pitPoints.length > 6) {
    const outerPts = track.pitOuterStitchedPts || [];
    if (outerPts.length >= 2) {
      pushBarrierRun(outerPts, -1, wallThick, false, false, 0, 0, wallHeight, true);
    }
    const divPts = track.pitInnerDividerPts || [];
    if (divPts.length >= 2) {
      pushBarrierRun(divPts, 1, 0.45, false, true, 0, 0, 0.98, false);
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
        const lat = track.getDividerLat(s);
        divPts.push({ x: p.x + r.x * lat, y: p.y, z: p.z + r.z * lat });
      } else if (divPts.length > 0) {
        break;
      }
    }
    if (divPts.length >= 2) {
      pushBarrierRun(divPts, pitSide, 0.52, false, true, -0.26, 0, 0.96, false);
    }
  }

  if (wallParts.length > 0) {
    const mergedWalls = mergeGeometries(wallParts, false);
    wallParts.forEach((g) => g.dispose());
    group.add(new THREE.Mesh(mergedWalls, wallMat));
  }
  if (stripeParts.length > 0 && stripeMat) {
    const mergedStripes = mergeGeometries(stripeParts, false);
    stripeParts.forEach((g) => g.dispose());
    group.add(new THREE.Mesh(mergedStripes, stripeMat));
  }

  // Grandstands — Approved 1:1 F1 78m (or 60m) Living Grandstands with 3D Multi-Layer Spectators
  const gsNorms = isRiviera
    ? [0.03, 0.17, 0.86]
    : isMonaco
      ? [0.02, 0.65, 0.82]
      : isInterlagos
        ? [0.36, 0.56, 0.72]
        : [0.028, 0.16, 0.34, 0.54, 0.76];
  const gsTiers = 10;
  const gsStepH = 0.52;
  const gsStepD = 0.86;
  const gsBaseH = 1.65;
  const gsTotalD = gsTiers * gsStepD + 1.2; // 9.8m
  const gsTopTierY = gsBaseH + gsTiers * gsStepH; // 6.85m
  const gsRoofBackY = gsTopTierY + 2.6; // 9.45m
  const gsRoofFrontY = gsTopTierY + 3.8; // 10.65m
  const gsHalfD = gsTotalD * 0.5;
  const grandstands = [];

  const rcSide = -pitSide;
  const p0Rc = track.points[0];
  const r0Rc = track.rights[0];
  const rcWall0 = rcSide > 0 ? track.getRightWallBound(0) : track.getLeftWallBound(0);
  const rcObbGs = makeObb(
    p0Rc.x + r0Rc.x * rcSide * (rcWall0 + 12),
    p0Rc.z + r0Rc.z * rcSide * (rcWall0 + 12),
    8.5,
    8.5,
    0
  );

  for (let i = 0; i < gsNorms.length; i++) {
    const baseS = gsNorms[i];
    const prefSide = i % 2 === 0 ? 1 : -1;
    let placed = null;

    for (const sShift of [0, 0.03, -0.03, 0.06, -0.06]) {
      const s = (baseS + sShift + 1) % 1;
      if (track.isInTunnel?.(s)) continue;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const yaw = Math.atan2(t.x, t.z);

      const gsLengths = isDaily && isStreet ? [78, 60, 48] : [78, 60];
      const gsWallPad = isDaily && isStreet ? 2.6 : 3.8;
      const gsTrackMargin = isDaily && isStreet ? 2.2 : 3.0;
      for (const L of gsLengths) {
        for (const side of [prefSide, -prefSide]) {
          const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
          const faceYaw = side > 0 ? yaw : yaw + Math.PI;
          for (let stepIdx = 0; stepIdx <= 4; stepIdx++) {
            const off = bound + gsHalfD + gsWallPad + stepIdx * 4.5;
            const gx = p.x + r.x * off * side;
            const gz = p.z + r.z * off * side;
            if (isMonacoStyle && isMonacoWaterPoint(gx, gz, isRiviera)) continue;
            if (isInterlagos && isInterlagosLakePoint(gx, gz)) continue;
            if (isDaily && dailyBiome === 'coastal' && gx > dailyCoastalSeaX - 28) continue;
            const terrY = sampleTerrainY(gx, gz);
            if ((isDaily || isInterlagos) && Math.abs(terrY - p.y) > 4.5) continue;
            const obb = makeObb(gx, gz, gsHalfD + 0.6, L * 0.5 + 0.6, faceYaw);
            if (obbOverlapsTrack(obb, track, gsTrackMargin)) continue;
            if (!isObbClearOfList(obb, placedBounds.grandstands, 3.0)) continue;
            if (obbIntersectsObb(obb, rcObbGs, 3.0)) continue;
            if (!isGrandstandBackClear(gx, gz, faceYaw, gsHalfD, L, track, 26)) continue;
            const standY = isDaily || isInterlagos ? terrY : p.y;
            const standPlinth = isDaily ? 2.8 : isInterlagos ? 3.8 : 0;
            placed = {
              gx,
              gz,
              y: standY,
              yaw,
              faceYaw,
              side,
              L,
              obb: {
                ...obb,
                faceYaw,
                gsHalfD,
                L,
                trackPtX: p.x,
                trackPtZ: p.z,
                baseY: standY - standPlinth,
                terrainY: terrY,
              },
            };
            break;
          }
          if (placed) break;
        }
        if (placed) break;
      }
      if (placed) break;
    }

    if (placed) {
      grandstands.push(placed);
      placedBounds.grandstands.push(placed.obb);
    }
  }

  if (grandstands.length > 0) {
    const gsConcreteParts = [];
    const gsFasciaParts = [];
    const gsRoofParts = [];
    const gsMat4 = new THREE.Matrix4();
    const gsQuat = new THREE.Quaternion();
    const gsPos = new THREE.Vector3();
    const gsScale = new THREE.Vector3(1, 1, 1);
    const gsYAxis = new THREE.Vector3(0, 1, 0);

    const pushWorldPart = (geo, targetArr, mat4) => {
      geo.applyMatrix4(mat4);
      targetArr.push(geo);
    };

    const gsStandData = [];
    const flagBases = [];

    const pickFanColor = (zNorm, seed) => {
      const rv = Math.sin(seed * 91.7) * 0.5 + 0.5;
      if (zNorm < 0.26 && rv < 0.62) return 0xc81e1e; // Ferrari Red
      if (zNorm >= 0.26 && zNorm < 0.52 && rv < 0.55) return 0x1e3a8a; // Red Bull Navy
      if (zNorm >= 0.52 && zNorm < 0.76 && rv < 0.55) return 0xea580c; // McLaren Papaya
      const neutral = [0xf1f5f9, 0x334155, 0x1e293b, 0x0f766e, 0xca8a04, 0x991b1b, 0x475569, 0xe2e8f0];
      return neutral[Math.floor(rv * neutral.length) % neutral.length];
    };

    grandstands.forEach((gs, gIdx) => {
      const L = gs.L;
      const frontX = gsHalfD;
      const backX = -gsHalfD;
      const aisleZs = [-L * 0.28, 0, L * 0.28];

      gsPos.set(gs.gx, gs.y, gs.gz);
      gsQuat.setFromAxisAngle(gsYAxis, gs.faceYaw);
      gsMat4.compose(gsPos, gsQuat, gsScale);

      // 1. Stepped Concrete Body + 3 Yellow Stair Aisles + Rear Wall + Side Cheeks (merged 1 DC, baked vertex AO!)
      const gsPlinth = isDaily ? 2.8 : isInterlagos ? 3.8 : 0;
      const baseGeo = new THREE.BoxGeometry(gsTotalD, gsBaseH + gsPlinth, L);
      baseGeo.translate(0, (gsBaseH - gsPlinth) * 0.5, 0);
      const basePainted = paintGeoVertexColor(baseGeo, 0x64748b, tmpCol);
      baseGeo.dispose();
      {
        const bp = basePainted.attributes.position;
        const bc = basePainted.attributes.color;
        for (let vi = 0; vi < bp.count; vi++) {
          const ao = bp.getY(vi) < gsBaseH * 0.5 ? 0.62 : 1.0;
          bc.setXYZ(vi, bc.getX(vi) * ao, bc.getY(vi) * ao, bc.getZ(vi) * ao);
        }
      }
      pushWorldPart(basePainted, gsConcreteParts, gsMat4);
      basePainted.dispose();

      for (let r = 0; r < gsTiers; r++) {
        const tierH = gsStepH * (r + 1);
        const xC = frontX - (r + 0.5) * gsStepD - 0.3;
        const tierGeo = new THREE.BoxGeometry(gsStepD + 0.04, tierH, L - 0.6);
        tierGeo.translate(xC, gsBaseH + tierH * 0.5, 0);
        const tierPainted = paintGeoVertexColor(tierGeo, r % 2 === 0 ? 0x475569 : 0x526277, tmpCol);
        tierGeo.dispose();
        // Subtle canopy occlusion deepening toward upper rear seating rows
        const rowAo = 1.0 - (r / gsTiers) * 0.24;
        const tc = tierPainted.attributes.color;
        for (let vi = 0; vi < tc.count; vi++) {
          tc.setXYZ(vi, tc.getX(vi) * rowAo, tc.getY(vi) * rowAo, tc.getZ(vi) * rowAo);
        }
        pushWorldPart(tierPainted, gsConcreteParts, gsMat4);
        tierPainted.dispose();
      }

      const rearH = gsTopTierY + 1.5;
      const rearWall = new THREE.BoxGeometry(0.55, rearH, L);
      rearWall.translate(backX, rearH * 0.5, 0);
      const rearPainted = paintGeoVertexColor(rearWall, 0x64748b, tmpCol);
      rearWall.dispose();
      {
        const rp = rearPainted.attributes.position;
        const rc = rearPainted.attributes.color;
        for (let vi = 0; vi < rp.count; vi++) {
          const yn = rp.getY(vi) / Math.max(0.1, rearH);
          const ao = yn < 0.2 ? 0.6 : yn > 0.78 ? 0.7 : 1.0;
          rc.setXYZ(vi, rc.getX(vi) * ao, rc.getY(vi) * ao, rc.getZ(vi) * ao);
        }
      }
      pushWorldPart(rearPainted, gsConcreteParts, gsMat4);
      rearPainted.dispose();

      for (const sz of [-1, 1]) {
        const cheek = new THREE.BoxGeometry(gsTotalD, gsTopTierY + 0.4, 0.45);
        cheek.translate(0, (gsTopTierY + 0.4) * 0.5, sz * (L * 0.5 - 0.22));
        pushWorldPart(paintGeoVertexColor(cheek, 0x64748b, tmpCol), gsConcreteParts, gsMat4);
        cheek.dispose();
      }

      // 3 Yellow-Marked Stair Aisles
      for (const az of aisleZs) {
        for (let r = 0; r < gsTiers; r++) {
          const xC = frontX - (r + 0.5) * gsStepD - 0.3;
          const st = new THREE.BoxGeometry(gsStepD + 0.02, 0.06, 1.5);
          st.translate(xC, gsBaseH + (r + 1) * gsStepH + 0.03, az);
          pushWorldPart(paintGeoVertexColor(st, 0xeab308, tmpCol), gsConcreteParts, gsMat4);
          st.dispose();
        }
      }

      // 2. Front Sponsor Fascia Board (APEX F1 / PIRELLI / ROLEX / HANOI GP)
      const fasciaGeo = new THREE.BoxGeometry(0.14, 1.15, L - 0.4);
      const fUv = fasciaGeo.attributes.uv;
      const repZ = Math.max(2, Math.round(L / 26));
      for (let k = 0; k < fUv.count; k++) {
        fUv.setX(k, fUv.getX(k) * repZ);
      }
      fUv.needsUpdate = true;
      fasciaGeo.translate(frontX + 0.08, gsBaseH - 0.3, 0);
      pushWorldPart(fasciaGeo, sharedSponsorBannerParts, gsMat4);

      // 3. Exposed Steel Columns + Cantilever Roof Beams + Diagonal Braces + Front Handrail (merged into gsConcreteParts!)
      const colCount = Math.max(5, Math.round(L / 11));
      const armLen = gsTotalD + 1.4;
      const slopeAngle = Math.atan2(gsRoofFrontY - gsRoofBackY, armLen);
      for (let c = 0; c < colCount; c++) {
        const cz = -L * 0.5 + 2.5 + (c / (colCount - 1)) * (L - 5);
        const colH = gsRoofBackY + 0.3;
        const col = new THREE.BoxGeometry(0.42, colH, 0.42);
        col.translate(backX + 0.45, colH * 0.5, cz);
        pushWorldPart(paintGeoVertexColor(col, 0x1e293b, tmpCol), gsConcreteParts, gsMat4);
        col.dispose();

        const arm = new THREE.BoxGeometry(armLen, 0.36, 0.28);
        arm.rotateZ(slopeAngle);
        arm.translate(0.3, (gsRoofBackY + gsRoofFrontY) * 0.5 - 0.18, cz);
        pushWorldPart(paintGeoVertexColor(arm, 0x1e293b, tmpCol), gsConcreteParts, gsMat4);
        arm.dispose();

        const brace = new THREE.BoxGeometry(3.2, 0.24, 0.24);
        brace.rotateZ(0.62);
        brace.translate(backX + 1.6, gsRoofBackY - 0.85, cz);
        pushWorldPart(paintGeoVertexColor(brace, 0x1e293b, tmpCol), gsConcreteParts, gsMat4);
        brace.dispose();
      }
      const rail = new THREE.BoxGeometry(0.1, 0.1, L - 0.8);
      rail.translate(frontX - 0.08, gsBaseH + 0.85, 0);
      pushWorldPart(paintGeoVertexColor(rail, 0x1e293b, tmpCol), gsConcreteParts, gsMat4);
      rail.dispose();

      // 4. Canopy Roof — Bright Light-Grey Underside (#cbd5e1, NEVER black!) + F1 Red Edge (#e10600)
      const roofLen = gsTotalD + 1.8;
      const roofSlope = Math.atan2(gsRoofFrontY - gsRoofBackY, roofLen);
      const roofMidY = (gsRoofBackY + gsRoofFrontY) * 0.5;
      const roofTop = new THREE.BoxGeometry(roofLen, 0.18, L + 1.2);
      roofTop.rotateZ(roofSlope);
      roofTop.translate(0.35, roofMidY + 0.08, 0);
      pushWorldPart(paintGeoVertexColor(roofTop, 0xe2e8f0, tmpCol), gsRoofParts, gsMat4);
      roofTop.dispose();

      const roofUnder = new THREE.BoxGeometry(roofLen - 0.1, 0.14, L + 1.1);
      roofUnder.rotateZ(roofSlope);
      roofUnder.translate(0.35, roofMidY - 0.08, 0);
      pushWorldPart(paintGeoVertexColor(roofUnder, 0xcbd5e1, tmpCol), gsRoofParts, gsMat4);
      roofUnder.dispose();

      const roofEdge = new THREE.BoxGeometry(0.26, 0.42, L + 1.25);
      roofEdge.translate(0.35 + roofLen * 0.5 * Math.cos(roofSlope), gsRoofFrontY + 0.02, 0);
      pushWorldPart(paintGeoVertexColor(roofEdge, 0xe10600, tmpCol), gsRoofParts, gsMat4);
      roofEdge.dispose();

      // 5. Spectators placement (~86% density, 0.78m seat width, leaving 3 yellow aisles clear)
      const standSeated = [];
      const standCheer = [];
      const cosY = Math.cos(gs.faceYaw);
      const sinY = Math.sin(gs.faceYaw);
      const seatSpacing = 0.78;
      const cols = Math.floor((L - 2.4) / seatSpacing);
      for (let r = 0; r < gsTiers; r++) {
        const ySeat = gs.y + gsBaseH + (r + 1) * gsStepH;
        const lx = frontX - (r + 0.5) * gsStepD - 0.3;
        for (let c = 0; c < cols; c++) {
          const lz = -L * 0.5 + 1.2 + c * seatSpacing + Math.sin(r * 17 + c * 31) * 0.05;
          if (aisleZs.some((az) => Math.abs(lz - az) < 1.05)) continue;
          const hash = Math.abs(Math.sin(r * 127.1 + c * 311.7 + gIdx * 19.3));
          if (hash > 0.86) continue;
          const zNorm = (lz + L * 0.5) / L;
          const hex = pickFanColor(zNorm, r * 100 + c + gIdx * 37);
          const scY = 0.9 + hash * 0.18;
          const wx = gs.gx + lx * cosY + lz * sinY;
          const wz = gs.gz - lx * sinY + lz * cosY;
          const yawFan = gs.faceYaw + Math.sin(c * 3 + r) * 0.14;
          const item = { x: wx, y: ySeat, z: wz, yaw: yawFan, scY, hex, phase: zNorm * Math.PI * 3.5 + r * 0.35 + gIdx };
          if ((r * 7 + c * 13 + gIdx) % 6 === 0) standCheer.push(item);
          else standSeated.push(item);
        }
      }
      gsStandData.push({ gs, seated: standSeated, cheer: standCheer });

      // 6. Waving Team Flags distributed across tiers
      const flagCount = Math.max(10, Math.round(L / 5.2));
      const flagColors = [0xdc2626, 0x1e3a8a, 0xea580c, 0x22c55e, 0xfacc15];
      for (let f = 0; f < flagCount; f++) {
        const r = 1 + (f * 3) % Math.max(2, gsTiers - 1);
        const lz = -L * 0.5 + 4 + (f / Math.max(1, flagCount - 1)) * (L - 8);
        const lx = frontX - (r + 0.5) * gsStepD - 0.15;
        const wy = gs.y + gsBaseH + (r + 1) * gsStepH + 1.08;
        const wx = gs.gx + lx * cosY + lz * sinY;
        const wz = gs.gz - lx * sinY + lz * cosY;
        flagBases.push({
          cx: gs.gx,
          cz: gs.gz,
          x: wx,
          y: wy,
          z: wz,
          yaw: gs.faceYaw,
          phase: f * 1.1 + gIdx * 2.3,
          hex: flagColors[(f + gIdx) % flagColors.length],
        });
      }
    });

    const gsBodyMesh = new THREE.Mesh(
      mergeGeometries(gsConcreteParts, false),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.12 })
    );
    gsConcreteParts.forEach((g) => g.dispose());
    gsBodyMesh.receiveShadow = true;

    gsRoofMatRef = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.1,
      emissive: 0x334155,
      emissiveIntensity: 0.32,
    });
    const gsRoofMesh = new THREE.Mesh(mergeGeometries(gsRoofParts, false), gsRoofMatRef);
    gsRoofParts.forEach((g) => g.dispose());

    group.add(gsBodyMesh, gsRoofMesh);

    // 2-Layer 3D Spectators — Per-grandstand InstancedMeshes with explicit boundingSphere for Frustum Culling!
    const geoSeated = buildSeatedHumanGeos(false);
    const geoCheer = buildSeatedHumanGeos(true);
    const matJersey = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.74, metalness: 0.04 });
    const matBody = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
    const cTmp = new THREE.Color();

    const setupCulledCrowd = (mesh, center, radius) => {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = true;
      mesh.boundingSphere = new THREE.Sphere(center.clone(), radius);
      group.add(mesh);
      detailObjects.push(mesh);
    };

    for (let sIdx = 0; sIdx < gsStandData.length; sIdx++) {
      const { gs, seated, cheer } = gsStandData[sIdx];
      const bCenter = new THREE.Vector3(gs.gx, gs.y + 5.0, gs.gz);
      const bRadius = Math.hypot(gsHalfD + 2.0, gs.L * 0.5 + 2.0, 7.0);

      let mSeatedJersey = null;
      let mSeatedBody = null;
      if (seated.length > 0) {
        mSeatedJersey = new THREE.InstancedMesh(geoSeated.jerseyGeo, matJersey, seated.length);
        mSeatedBody = new THREE.InstancedMesh(geoSeated.bodyGeo, matBody, seated.length);
        for (let i = 0; i < seated.length; i++) {
          const it = seated[i];
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, it.yaw, 0);
          dummy.scale.set(1, it.scY, 1);
          dummy.updateMatrix();
          mSeatedJersey.setMatrixAt(i, dummy.matrix);
          mSeatedBody.setMatrixAt(i, dummy.matrix);
          mSeatedJersey.setColorAt(i, cTmp.setHex(it.hex));
        }
        mSeatedJersey.instanceMatrix.needsUpdate = true;
        mSeatedBody.instanceMatrix.needsUpdate = true;
        if (mSeatedJersey.instanceColor) mSeatedJersey.instanceColor.needsUpdate = true;
        setupCulledCrowd(mSeatedJersey, bCenter, bRadius);
        setupCulledCrowd(mSeatedBody, bCenter, bRadius);
      }

      let mCheerJersey = null;
      let mCheerBody = null;
      if (cheer.length > 0) {
        mCheerJersey = new THREE.InstancedMesh(geoCheer.jerseyGeo, matJersey, cheer.length);
        mCheerBody = new THREE.InstancedMesh(geoCheer.bodyGeo, matBody, cheer.length);
        for (let i = 0; i < cheer.length; i++) {
          const it = cheer[i];
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, it.yaw, 0);
          dummy.scale.set(1, it.scY, 1);
          dummy.updateMatrix();
          mCheerJersey.setMatrixAt(i, dummy.matrix);
          mCheerBody.setMatrixAt(i, dummy.matrix);
          mCheerJersey.setColorAt(i, cTmp.setHex(it.hex));
        }
        mCheerJersey.instanceMatrix.needsUpdate = true;
        mCheerBody.instanceMatrix.needsUpdate = true;
        if (mCheerJersey.instanceColor) mCheerJersey.instanceColor.needsUpdate = true;
        setupCulledCrowd(mCheerJersey, bCenter, bRadius);
        setupCulledCrowd(mCheerBody, bCenter, bRadius);
      }

      crowdAnim.stands.push({
        cx: gs.gx,
        cz: gs.gz,
        seatedJersey: mSeatedJersey,
        seatedBody: mSeatedBody,
        cheerJersey: mCheerJersey,
        cheerBody: mCheerBody,
        cheerList: cheer,
      });
    }

    // Animated Waving Team Flags (1 shared InstancedMesh across all grandstands to save draw calls)
    if (flagBases.length > 0) {
      const flagGeo = new THREE.PlaneGeometry(1.15, 0.72);
      flagGeo.translate(0.58, 0.36, 0);
      const flagMat = applyFakeSss(
        new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.6 }),
        env.sunDirUniform,
        0xfff3c4,
        0.28
      );
      const flagMesh = new THREE.InstancedMesh(flagGeo, flagMat, flagBases.length);
      flagMesh.frustumCulled = false;
      flagMesh.castShadow = false;
      flagMesh.receiveShadow = false;
      for (let i = 0; i < flagBases.length; i++) {
        const f = flagBases[i];
        dummy.position.set(f.x, f.y, f.z);
        dummy.rotation.set(0, f.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        flagMesh.setMatrixAt(i, dummy.matrix);
        flagMesh.setColorAt(i, cTmp.setHex(f.hex));
      }
      flagMesh.instanceMatrix.needsUpdate = true;
      if (flagMesh.instanceColor) flagMesh.instanceColor.needsUpdate = true;
      group.add(flagMesh);
      detailObjects.push(flagMesh);
      crowdAnim.flagMesh = flagMesh;
      crowdAnim.flagBases = flagBases;
    }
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
      if (track.isInTunnel?.(s)) continue;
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
      adMesh.frustumCulled = false;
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

  // City buildings + My Dinh Stadium (hanoi only) or Horizon Mountains + Blimp + Trees (apex_gp only)
  if (track.id === 'hanoi') {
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
      const trGeo = new THREE.CylinderGeometry(0.28, 0.38, 4.0, 5);
      trGeo.translate(0, 2.0, 0);
      const crGeo = new THREE.DodecahedronGeometry(2.2, 0);
      crGeo.translate(0, 4.8, 0);
      const stMergedGeo = mergeGeometries(
        [paintGeoVertexColor(trGeo, 0x4b3b2c, tmpCol), paintGeoVertexColor(crGeo, 0x2f5e32, tmpCol)],
        false
      );
      trGeo.dispose();
      crGeo.dispose();
      const sTreeInst = new THREE.InstancedMesh(
        stMergedGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.91 }),
        sTrees.length
      );
      sTreeInst.frustumCulled = false;
      sTrees.forEach((tr, i) => {
        dummy.position.set(tr.tx, tr.y, tr.tz);
        dummy.rotation.set(0, i, 0);
        dummy.scale.setScalar(tr.sc);
        dummy.updateMatrix();
        sTreeInst.setMatrixAt(i, dummy.matrix);
      });
      sTreeInst.instanceMatrix.needsUpdate = true;
      group.add(sTreeInst);
      detailObjects.push(sTreeInst);
    }
    const rcApproxX = track.points[0].x + track.rights[0].x * (track.getRightWallBound(0) + 14);
    const rcApproxZ = track.points[0].z + track.rights[0].z * (track.getRightWallBound(0) + 14);
    const rcObb = makeObb(rcApproxX, rcApproxZ, 12, 12, 0);
    const pitObb = track.pitBoxPt ? makeObb(track.pitBoxPt.x, track.pitBoxPt.z, 18, 22, 0) : null;
    const bldgs = [];

    // 1:1 Hanoi buildings: 28m-70m tall (8-20 floors × 3.5m), >=18m behind safety barrier, OBB-checked
    for (let i = 0; i < 120; i++) {
      const idx = Math.floor((i / 120) * n);
      const s = idx / n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const yaw = Math.atan2(t.x, t.z);
      const style = i % 4;
      const bw = style === 3 ? 21 + (i % 3) * 3.5 : 17.5 + (i % 4) * 3.5;
      const bd = style === 3 ? 17.5 + (i % 3) * 3.5 : 17.5 + ((i * 3) % 3) * 3.5;
      // Snap height to exact multiples of 3.5m (8-20 floors => 28m-70m)
      const floors =
        style === 3
          ? 8 + (i % 3) // 28m - 35m (8-10 floors)
          : style === 0
            ? 15 + (i % 6) // 52.5m - 70m (15-20 floors)
            : style === 2
              ? 13 + (i % 6) // 45.5m - 63m (13-18 floors)
              : 11 + (i % 6); // 38.5m - 56m (11-16 floors)
      const bh = floors * 3.5;
      const prefSide = i % 2 === 0 ? 1 : -1;
      let placed = null;

      for (const side of [prefSide, -prefSide]) {
        const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
        for (let k = 0; k < 8; k++) {
          // Always >= 18m from front face of building to safety barrier (and behind grandstands)
          const off = bound + bw * 0.5 + 18 + (i % 4) * 9 + k * 14;
          const bx = p.x + r.x * side * off;
          const bz = p.z + r.z * side * off;
          const obb = makeObb(bx, bz, bw * 0.5, bd * 0.5, yaw);

          if (obbIntersectsObb(obb, rcObb, 4.0)) continue;
          if (pitObb && obbIntersectsObb(obb, pitObb, 4.0)) continue;
          if (placedBounds.garage && obbIntersectsObb(obb, placedBounds.garage, 4.0)) continue;
          if (obbOverlapsTrack(obb, track, 14.0)) continue;
          if (!isObbClearOfList(obb, placedBounds.grandstands, 4.0)) continue;
          if (!isObbClearOfList(obb, placedBounds.buildings, 2.5)) continue;

          placed = { bx, bz, y: p.y, bw, bh, bd, yaw, style, obb };
          break;
        }
        if (placed) break;
      }
      if (placed) {
        bldgs.push(placed);
        placedBounds.buildings.push(placed.obb);
      }
    }

    if (bldgs.length > 0) {
      const glassTex = createGlassFacadeTexture();
      const concreteTex = createConcreteFacadeTexture();
      const nightWinTex = createNightWindowEmissiveTexture();

      const glassTowerMat = new THREE.MeshStandardMaterial({
        map: glassTex,
        emissiveMap: nightWinTex,
        emissive: 0xbae6fd,
        emissiveIntensity: 0.0,
        roughness: 0.18,
        metalness: 0.68,
        envMapIntensity: 1.25,
      });
      const concreteMat = new THREE.MeshStandardMaterial({
        map: concreteTex,
        emissiveMap: nightWinTex,
        emissive: 0xfde68a,
        emissiveIntensity: 0.0,
        roughness: 0.78,
        metalness: 0.1,
      });
      const twinMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        map: glassTex,
        emissiveMap: nightWinTex,
        emissive: 0x93c5fd,
        emissiveIntensity: 0.0,
        roughness: 0.28,
        metalness: 0.62,
        envMapIntensity: 1.1,
      });
      const podiumMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        map: concreteTex,
        emissiveMap: nightWinTex,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.0,
        roughness: 0.58,
        metalness: 0.28,
      });
      buildingNightMats.push(glassTowerMat, concreteMat, twinMat, podiumMat);

      const styleParts = [[], [], [], []];
      const ledBandParts = [];
      const bMat4 = new THREE.Matrix4();
      const bQuat = new THREE.Quaternion();
      const bPos = new THREE.Vector3();
      const bScale = new THREE.Vector3(1, 1, 1);
      const bYAxis = new THREE.Vector3(0, 1, 0);

      const addSubBox = (arr, w, h, d, lx, ly, lz, mat4) => {
        const g = createWorldUvBox(w, h, d, 14.0);
        g.translate(lx, ly, lz);
        g.applyMatrix4(mat4);
        arr.push(g);
      };

      for (let i = 0; i < bldgs.length; i++) {
        const b = bldgs[i];
        bPos.set(b.bx, b.y, b.bz);
        bQuat.setFromAxisAngle(bYAxis, b.yaw);
        bMat4.compose(bPos, bQuat, bScale);

        if (b.style === 0) {
          // Glass Tower: main shaft + setback crown (exact 3.5m floor multiples!)
          const hMain = Math.max(21, Math.round((b.bh * 0.82) / 3.5) * 3.5);
          const hCrown = Math.max(7, b.bh - hMain);
          addSubBox(styleParts[0], b.bw * 0.94, hMain, b.bd * 0.94, 0, hMain * 0.5, 0, bMat4);
          addSubBox(styleParts[0], b.bw * 0.74, hCrown, b.bd * 0.74, 0, hMain + hCrown * 0.5, 0, bMat4);
        } else if (b.style === 1) {
          // Stepped Concrete Apartment/Office: base + mid + top (each >= 7m, exact 3.5m/floor)
          const hBase = Math.max(14, Math.round((b.bh * 0.55) / 3.5) * 3.5);
          const hMid = Math.max(10.5, Math.round((b.bh * 0.30) / 3.5) * 3.5);
          const hTop = Math.max(7, b.bh - hBase - hMid);
          addSubBox(styleParts[1], b.bw, hBase, b.bd, 0, hBase * 0.5, 0, bMat4);
          addSubBox(styleParts[1], b.bw * 0.84, hMid, b.bd * 0.84, 0, hBase + hMid * 0.5, 0, bMat4);
          addSubBox(styleParts[1], b.bw * 0.68, hTop, b.bd * 0.68, 0, hBase + hMid + hTop * 0.5, 0, bMat4);
        } else if (b.style === 2) {
          // Modern Twin Towers on Podium
          const hPod = 10.5; // 3 floors
          const hT1 = Math.max(21, b.bh - hPod);
          const hT2 = Math.max(17.5, hT1 - 7);
          addSubBox(styleParts[2], b.bw, hPod, b.bd, 0, hPod * 0.5, 0, bMat4);
          addSubBox(styleParts[2], b.bw * 0.42, hT1, b.bd * 0.72, -b.bw * 0.25, hPod + hT1 * 0.5, 0, bMat4);
          addSubBox(styleParts[2], b.bw * 0.42, hT2, b.bd * 0.72, b.bw * 0.25, hPod + hT2 * 0.5, 0, bMat4);
        } else {
          // Commercial Building with Minimalist LED Fascia Band
          addSubBox(styleParts[3], b.bw, b.bh, b.bd, 0, b.bh * 0.5, 0, bMat4);
          const led = new THREE.BoxGeometry(b.bw + 0.4, 0.85, b.bd + 0.4);
          led.translate(0, b.bh - 1.2, 0);
          led.applyMatrix4(bMat4);
          ledBandParts.push(led);
        }
      }

      const styleMats = [glassTowerMat, concreteMat, twinMat, podiumMat];
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        if (styleParts[sIdx].length === 0) continue;
        const merged = mergeGeometries(styleParts[sIdx], false);
        styleParts[sIdx].forEach((g) => g.dispose());
        const mesh = new THREE.Mesh(merged, styleMats[sIdx]);
        group.add(mesh);
      }

      if (ledBandParts.length > 0) {
        const ledMerged = mergeGeometries(ledBandParts, false);
        ledBandParts.forEach((g) => g.dispose());
        const ledBandMesh = new THREE.Mesh(
          ledMerged,
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
        );
        group.add(ledBandMesh);
      }
    }
  }

  // Continuous street catch-fence mesh along outer barriers (1 InstancedMesh draw call)
  if (isStreet) {
    const fenceTex = createCatchFenceTexture();
    const fenceSegs = [];
    for (let i = 0; i < n; i++) {
      const nextIdx = (i + 1) % n;
      const s = i / n;
      const sNext = nextIdx / n;
      if (track.isInTunnel?.(s) || track.isInTunnel?.(sNext)) continue;
      const pushFenceSeg = (a, b, sideSign) => {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const rawLen = Math.hypot(dx, dz);
        if (rawLen <= 0.5 || rawLen >= 25) return;
        const nx = -(dz / rawLen) * sideSign;
        const nz = (dx / rawLen) * sideSign;
        fenceSegs.push({
          x: (a.x + b.x) * 0.5 + nx * 0.25,
          y: (a.y + b.y) * 0.5 + 2.1,
          z: (a.z + b.z) * 0.5 + nz * 0.25,
          yaw: Math.atan2(dx, dz),
          len: rawLen * 1.04,
        });
      };
      if (!leftMaskFn(i) && !leftMaskFn(nextIdx)) {
        pushFenceSeg(track.leftWallPts[i], track.leftWallPts[nextIdx], -1);
      }
      if (!rightMaskFn(i) && !rightMaskFn(nextIdx)) {
        pushFenceSeg(track.rightWallPts[i], track.rightWallPts[nextIdx], 1);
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
      catchFenceMesh.frustumCulled = false;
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
  }

  if (track.id === 'apex_gp' || (isDaily && dailyBiome === 'alpine')) {
    // Sculpted undulating horizon hill ridges (1 merged draw call)
    const isAlpineDaily = isDaily && dailyBiome === 'alpine';
    const hillConfigs = [
      { rad: Math.max(spanX, spanZ) * 0.44, baseH: isAlpineDaily ? 86 : 72, amp: isAlpineDaily ? 34 : 28, phase: 0.2, rough: 0.96, baseY: -4 },
      { rad: Math.max(spanX, spanZ) * 0.56, baseH: isAlpineDaily ? 148 : 128, amp: isAlpineDaily ? 54 : 46, phase: 1.7, rough: 0.94, baseY: -6 },
    ];
    const tmpColor = new THREE.Color();
    const hillGeos = [];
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
        // Elevation gradient: dark meadow green -> olive/slate -> earth or alpine snow crest
        if (yNorm < 0.42) {
          tmpColor.setRGB(0.2 + yNorm * 0.22, 0.32 + yNorm * 0.2, 0.18 + yNorm * 0.1);
        } else if (yNorm < 0.76) {
          const t = (yNorm - 0.42) / 0.34;
          if (isAlpineDaily) {
            tmpColor.setRGB(0.26 + t * 0.22, 0.35 + t * 0.15, 0.28 + t * 0.26);
          } else {
            tmpColor.setRGB(0.29 + t * 0.12, 0.4 - t * 0.04, 0.22 + t * 0.06);
          }
        } else {
          const t = (yNorm - 0.76) / 0.24;
          if (isAlpineDaily) {
            tmpColor.setRGB(0.48 + t * 0.4, 0.5 + t * 0.4, 0.54 + t * 0.4);
          } else {
            tmpColor.setRGB(0.41 + t * 0.09, 0.36 + t * 0.08, 0.28 + t * 0.15);
          }
        }
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
      hGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      hGeo.computeVertexNormals();
      const nonIdx = hGeo.index ? hGeo.toNonIndexed() : hGeo;
      if (nonIdx.attributes.uv) nonIdx.deleteAttribute('uv');
      hillGeos.push(nonIdx);
      if (nonIdx !== hGeo) hGeo.dispose();
    }
    const mergedHillGeo = mergeGeometries(hillGeos, false);
    hillGeos.forEach((g) => g.dispose());
    const ridge = new THREE.Mesh(
      mergedHillGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.95,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );
    ridge.position.set(centerX, 0, centerZ);
    group.add(ridge);
  }

  if (track.id === 'apex_gp') {
    // Distant aerial camera blimp (1 merged vertex-colored mesh)
    const hullGeo = new THREE.SphereGeometry(1, 12, 8);
    hullGeo.scale(16, 5.5, 5.5);
    const bannerGeo = new THREE.BoxGeometry(11, 2.6, 11.4);
    const blimpParts = [
      paintGeoVertexColor(hullGeo, 0xe2e8f0, tmpCol),
      paintGeoVertexColor(bannerGeo, 0xe10600, tmpCol),
    ];
    hullGeo.dispose();
    bannerGeo.dispose();
    blimpGroup = new THREE.Mesh(
      mergeGeometries(blimpParts, false),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2 })
    );
    blimpParts.forEach((g) => g.dispose());
    blimpGroup.position.set(centerX, 82, centerZ);
    group.add(blimpGroup);
    detailObjects.push(blimpGroup);

    // === APEX GP CIRCUIT LANDMARKS (OBB-checked, merged for minimal draw calls) ===
    {
      const lmMat4 = new THREE.Matrix4();
      const lmQuat = new THREE.Quaternion();
      const lmPos = new THREE.Vector3();
      const lmScale = new THREE.Vector3(1, 1, 1);
      const lmYAxis = new THREE.Vector3(0, 1, 0);
      const apexStaticParts = [];

      // 1. Sponsor Gantry Bridges (3 bridges across straights, clearance >= 7.2m)
      const bridgeNorms = [0.22, 0.52, 0.82];
      const bridgeBannerParts = [];
      for (const bs of bridgeNorms) {
        if (track.isInPitRange(bs)) continue;
        const bIdx = Math.floor(bs * n) % n;
        const bp = track.points[bIdx];
        const br = track.rights[bIdx];
        const bt = track.tangents[bIdx];
        const byaw = Math.atan2(-bt.x, -bt.z);
        const lBound = track.getLeftWallBound(bs) + 3.6;
        const rBound = track.getRightWallBound(bs) + 3.6;
        const lPierX = bp.x - br.x * lBound;
        const lPierZ = bp.z - br.z * lBound;
        const rPierX = bp.x + br.x * rBound;
        const rPierZ = bp.z + br.z * rBound;
        const lObb = makeObb(lPierX, lPierZ, 1.3, 1.3, byaw);
        const rObb = makeObb(rPierX, rPierZ, 1.3, 1.3, byaw);
        if (
          obbOverlapsTrack(lObb, track, 2.5) ||
          obbOverlapsTrack(rObb, track, 2.5) ||
          !isObbClearOfList(lObb, placedBounds.grandstands, 2.5) ||
          !isObbClearOfList(rObb, placedBounds.grandstands, 2.5) ||
          !isObbClearOfList(lObb, placedBounds.landmarks, 2.5) ||
          !isObbClearOfList(rObb, placedBounds.landmarks, 2.5)
        ) {
          continue;
        }
        placedBounds.landmarks.push(lObb, rObb);

        const span = lBound + rBound;
        const midLat = (rBound - lBound) * 0.5;
        const mx = bp.x + br.x * midLat;
        const mz = bp.z + br.z * midLat;
        lmPos.set(mx, bp.y, mz);
        lmQuat.setFromAxisAngle(lmYAxis, byaw);
        lmMat4.compose(lmPos, lmQuat, lmScale);

        for (const sx of [-1, 1]) {
          const pier = new THREE.BoxGeometry(1.1, 9.8, 1.2);
          pier.translate(sx * (span * 0.5), 4.9, 0);
          pier.applyMatrix4(lmMat4);
          apexStaticParts.push(paintGeoVertexColor(pier, 0x1e293b, tmpCol));
          pier.dispose();
        }
        const topBeam = new THREE.BoxGeometry(span + 1.2, 0.55, 1.4);
        topBeam.translate(0, 9.7, 0);
        topBeam.applyMatrix4(lmMat4);
        apexStaticParts.push(paintGeoVertexColor(topBeam, 0x1e293b, tmpCol));
        topBeam.dispose();

        const botBeam = new THREE.BoxGeometry(span + 1.2, 0.45, 1.4);
        botBeam.translate(0, 7.45, 0);
        botBeam.applyMatrix4(lmMat4);
        apexStaticParts.push(paintGeoVertexColor(botBeam, 0x1e293b, tmpCol));
        botBeam.dispose();

        const banner = new THREE.BoxGeometry(span - 0.8, 1.85, 1.55);
        banner.translate(0, 8.6, 0);
        banner.applyMatrix4(lmMat4);
        sharedSponsorBannerParts.push(banner);
      }

      // 2. Trackside Giant LED Screens (opposite main grandstands & major corners)
      const ledNorms = [0.06, 0.28, 0.46, 0.72];
      const ledFaceParts = [];
      for (let i = 0; i < ledNorms.length; i++) {
        const ls = ledNorms[i];
        const lIdx = Math.floor(ls * n) % n;
        const lp = track.points[lIdx];
        const lr = track.rights[lIdx];
        const lt = track.tangents[lIdx];
        const lyaw = Math.atan2(lt.x, lt.z);
        const prefSide = i % 2 === 0 ? -1 : 1;
        let placedLed = null;
        for (const side of [prefSide, -prefSide]) {
          const bound = side > 0 ? track.getRightWallBound(ls) : track.getLeftWallBound(ls);
          const faceYaw = side > 0 ? lyaw : lyaw + Math.PI;
          for (let stepIdx = 0; stepIdx <= 3; stepIdx++) {
            const off = bound + 6.5 + stepIdx * 5;
            const lx = lp.x + lr.x * side * off;
            const lz = lp.z + lr.z * side * off;
            const obb = makeObb(lx, lz, 2.2, 6.2, faceYaw);
            if (obbOverlapsTrack(obb, track, 3.2)) continue;
            if (!isObbClearOfList(obb, placedBounds.grandstands, 3.5)) continue;
            if (!isObbClearOfList(obb, placedBounds.landmarks, 3.0)) continue;
            placedLed = { lx, lz, y: lp.y, faceYaw, obb };
            break;
          }
          if (placedLed) break;
        }
        if (!placedLed) continue;
        placedBounds.landmarks.push(placedLed.obb);

        lmPos.set(placedLed.lx, placedLed.y, placedLed.lz);
        lmQuat.setFromAxisAngle(lmYAxis, placedLed.faceYaw);
        lmMat4.compose(lmPos, lmQuat, lmScale);

        const postA = new THREE.BoxGeometry(0.65, 9.6, 0.65);
        postA.translate(-0.2, 4.8, -3.6);
        postA.applyMatrix4(lmMat4);
        const postB = new THREE.BoxGeometry(0.65, 9.6, 0.65);
        postB.translate(-0.2, 4.8, 3.6);
        postB.applyMatrix4(lmMat4);
        const bezel = new THREE.BoxGeometry(0.75, 5.6, 11.4);
        bezel.translate(0, 7.6, 0);
        bezel.applyMatrix4(lmMat4);
        apexStaticParts.push(
          paintGeoVertexColor(postA, 0x0f172a, tmpCol),
          paintGeoVertexColor(postB, 0x0f172a, tmpCol),
          paintGeoVertexColor(bezel, 0x0f172a, tmpCol)
        );
        postA.dispose(); postB.dispose(); bezel.dispose();

        const face = new THREE.PlaneGeometry(10.6, 4.8);
        face.rotateY(Math.PI / 2);
        face.translate(0.42, 7.6, 0);
        face.applyMatrix4(lmMat4);
        ledFaceParts.push(face);
      }

      if (ledFaceParts.length > 0) {
        const lpGeo = mergeGeometries(ledFaceParts, false);
        ledFaceParts.forEach((g) => g.dispose());
        const ledScreenTex = createSignTexture('APEX GP • LIVE TIMING', '#070b12', '#38bdf8', '#e10600', 22);
        group.add(new THREE.Mesh(lpGeo, new THREE.MeshBasicMaterial({ map: ledScreenTex })));
      }

      // 3. Paddock & Hospitality Village behind Pit Straight (tents + team transporter trucks)
      const padNorms = [0.92, 0.945, 0.97, 0.992];
      const teamColors = [0xdc0000, 0x1e3a8a, 0xea580c, 0x0f766e];
      for (let i = 0; i < padNorms.length; i++) {
        const ps = padNorms[i];
        const pIdx = Math.floor(ps * n) % n;
        const pp = track.points[pIdx];
        const pr = track.rights[pIdx];
        const pt = track.tangents[pIdx];
        const pyaw = Math.atan2(pt.x, pt.z);
        let placedPad = null;
        for (const side of [-1, 1]) {
          const bound = side > 0 ? track.getRightWallBound(ps) : track.getLeftWallBound(ps);
          for (let k = 0; k < 4; k++) {
            const off = bound + 26 + k * 10;
            const px = pp.x + pr.x * side * off;
            const pz = pp.z + pr.z * side * off;
            const obb = makeObb(px, pz, 8.5, 11.5, pyaw);
            if (obbOverlapsTrack(obb, track, 6.0)) continue;
            if (!isObbClearOfList(obb, placedBounds.grandstands, 4.0)) continue;
            if (!isObbClearOfList(obb, placedBounds.landmarks, 3.0)) continue;
            placedPad = { px, pz, y: pp.y, pyaw, obb };
            break;
          }
          if (placedPad) break;
        }
        if (!placedPad) continue;
        placedBounds.landmarks.push(placedPad.obb);

        lmPos.set(placedPad.px, placedPad.y, placedPad.pz);
        lmQuat.setFromAxisAngle(lmYAxis, placedPad.pyaw);
        lmMat4.compose(lmPos, lmQuat, lmScale);

        const tentWall = new THREE.BoxGeometry(9.2, 4.2, 11.0);
        tentWall.translate(0, 2.1, -3.5);
        tentWall.applyMatrix4(lmMat4);
        apexStaticParts.push(paintGeoVertexColor(tentWall, 0xf1f5f9, tmpCol));
        tentWall.dispose();

        const tentRoof = new THREE.ConeGeometry(8.2, 2.8, 4);
        tentRoof.rotateY(Math.PI / 4);
        tentRoof.translate(0, 5.6, -3.5);
        tentRoof.applyMatrix4(lmMat4);
        apexStaticParts.push(paintGeoVertexColor(tentRoof, i % 2 === 0 ? 0xe10600 : 0x1e293b, tmpCol));
        tentRoof.dispose();

        const trailer = new THREE.BoxGeometry(2.6, 3.8, 12.2);
        trailer.translate(5.8, 2.3, 1.5);
        trailer.applyMatrix4(lmMat4);
        apexStaticParts.push(paintGeoVertexColor(trailer, teamColors[i % teamColors.length], tmpCol));
        trailer.dispose();

        const cab = new THREE.BoxGeometry(2.5, 3.1, 2.6);
        cab.translate(5.8, 1.95, 9.0);
        cab.applyMatrix4(lmMat4);
        apexStaticParts.push(paintGeoVertexColor(cab, 0xe2e8f0, tmpCol));
        cab.dispose();
      }

      // 4. Iconic Rotating Ferris Wheel (Suzuka/COTA style landmark)
      const fwCandidates = [0.1, 0.38, 0.62, 0.88];
      let fwPlaced = null;
      for (const fs of fwCandidates) {
        const fIdx = Math.floor(fs * n) % n;
        const fp = track.points[fIdx];
        const fr = track.rights[fIdx];
        const ft = track.tangents[fIdx];
        const fyaw = Math.atan2(ft.x, ft.z);
        for (const side of [1, -1]) {
          const bound = side > 0 ? track.getRightWallBound(fs) : track.getLeftWallBound(fs);
          for (let k = 0; k < 4; k++) {
            const off = bound + 38 + k * 14;
            const fx = fp.x + fr.x * side * off;
            const fz = fp.z + fr.z * side * off;
            const obb = makeObb(fx, fz, 10, 20, fyaw);
            if (obbOverlapsTrack(obb, track, 12.0)) continue;
            if (!isObbClearOfList(obb, placedBounds.grandstands, 8.0)) continue;
            if (!isObbClearOfList(obb, placedBounds.landmarks, 8.0)) continue;
            fwPlaced = { fx, fz, y: fp.y, fyaw, obb };
            break;
          }
          if (fwPlaced) break;
        }
        if (fwPlaced) break;
      }

      if (fwPlaced) {
        placedBounds.landmarks.push(fwPlaced.obb);
        const hubY = 25;
        const wheelR = 18;
        lmPos.set(fwPlaced.fx, fwPlaced.y, fwPlaced.fz);
        lmQuat.setFromAxisAngle(lmYAxis, fwPlaced.fyaw);
        lmMat4.compose(lmPos, lmQuat, lmScale);

        for (const sx of [-4.2, 4.2]) {
          for (const sz of [-1, 1]) {
            const leg = new THREE.BoxGeometry(0.95, 29, 0.95);
            leg.rotateX(sz * 0.34);
            leg.translate(sx, hubY * 0.5, sz * 5.2);
            leg.applyMatrix4(lmMat4);
            apexStaticParts.push(paintGeoVertexColor(leg, 0xe2e8f0, tmpCol));
            leg.dispose();
          }
        }
        const axle = new THREE.CylinderGeometry(0.85, 0.85, 9.6, 8);
        axle.rotateZ(Math.PI / 2);
        axle.translate(0, hubY, 0);
        axle.applyMatrix4(lmMat4);
        apexStaticParts.push(paintGeoVertexColor(axle, 0xe10600, tmpCol));
        axle.dispose();

        // Rotating wheel rim + spokes + 16 colorful cabins (1 draw call!)
        const rotParts = [];
        for (const rx of [-2.0, 2.0]) {
          const rim = new THREE.TorusGeometry(wheelR, 0.42, 6, 28);
          rim.rotateY(Math.PI / 2);
          rim.translate(rx, 0, 0);
          rotParts.push(paintGeoVertexColor(rim, 0xf8fafc, tmpCol));
          rim.dispose();
        }
        const cabinColors = [0xe10600, 0x38bdf8, 0xfacc15, 0x22c55e, 0xf97316, 0x6366f1];
        const cabinCount = 16;
        for (let c = 0; c < cabinCount; c++) {
          const ang = (c / cabinCount) * Math.PI * 2;
          const spoke = new THREE.BoxGeometry(0.28, wheelR * 2, 0.28);
          spoke.rotateX(ang);
          if (c < cabinCount / 2) {
            rotParts.push(paintGeoVertexColor(spoke, 0x94a3b8, tmpCol));
          }
          spoke.dispose();

          const cy = Math.sin(ang) * wheelR;
          const cz = Math.cos(ang) * wheelR;
          const cab = new THREE.BoxGeometry(3.4, 2.2, 2.0);
          cab.translate(0, cy, cz);
          rotParts.push(paintGeoVertexColor(cab, cabinColors[c % cabinColors.length], tmpCol));
          cab.dispose();
        }
        ferrisWheelRotGroup = new THREE.Mesh(
          mergeGeometries(rotParts, false),
          new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 })
        );
        rotParts.forEach((g) => g.dispose());
        ferrisWheelRotGroup.position.set(fwPlaced.fx, fwPlaced.y + hubY, fwPlaced.fz);
        ferrisWheelRotGroup.rotation.y = fwPlaced.fyaw;
        group.add(ferrisWheelRotGroup);
      }

      // 5. Trackside Marshal Posts (8 FIA orange-roof huts at corners)
      for (let i = 0; i < 8; i++) {
        const ms = (i + 0.5) / 8;
        if (track.isInPitRange(ms)) continue;
        const mIdx = Math.floor(ms * n) % n;
        const mp = track.points[mIdx];
        const mr = track.rights[mIdx];
        const mt = track.tangents[mIdx];
        const myaw = Math.atan2(mt.x, mt.z);
        const side = i % 2 === 0 ? 1 : -1;
        const bound = side > 0 ? track.getRightWallBound(ms) : track.getLeftWallBound(ms);
        const mx = mp.x + mr.x * side * (bound + 4.8);
        const mz = mp.z + mr.z * side * (bound + 4.8);
        const obb = makeObb(mx, mz, 1.8, 1.8, myaw);
        if (obbOverlapsTrack(obb, track, 2.5)) continue;
        if (!isObbClearOfList(obb, placedBounds.grandstands, 2.5)) continue;
        if (!isObbClearOfList(obb, placedBounds.landmarks, 2.5)) continue;
        placedBounds.landmarks.push(obb);

        lmPos.set(mx, mp.y, mz);
        lmQuat.setFromAxisAngle(lmYAxis, myaw);
        lmMat4.compose(lmPos, lmQuat, lmScale);

        const hut = new THREE.BoxGeometry(2.4, 2.6, 2.4);
        hut.translate(0, 1.3, 0);
        hut.applyMatrix4(lmMat4);
        apexStaticParts.push(paintGeoVertexColor(hut, 0xe2e8f0, tmpCol));
        hut.dispose();

        const roof = new THREE.BoxGeometry(2.8, 0.35, 2.8);
        roof.translate(0, 2.75, 0);
        roof.applyMatrix4(lmMat4);
        apexStaticParts.push(paintGeoVertexColor(roof, 0xf97316, tmpCol));
        roof.dispose();
      }

      if (apexStaticParts.length > 0) {
        const mergedLm = mergeGeometries(apexStaticParts, false);
        apexStaticParts.forEach((g) => g.dispose());
        group.add(new THREE.Mesh(mergedLm, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25 })));
      }
    }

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
        const tObb = makeObb(tx, tz, rad, rad, 0);
        if (
          isClearOfTrack(tx, tz, rad, track, 4) &&
          isObbClearOfList(tObb, placedBounds.grandstands, 2.5) &&
          isObbClearOfList(tObb, placedBounds.landmarks, 2.5)
        ) {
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
      trunkMesh.frustumCulled = false;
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

      const crownMat = applyFakeSss(
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0 }),
        env.sunDirUniform,
        0xcdf07a,
        0.26
      );
      const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, trees.length);
      crownMesh.frustumCulled = false;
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

  if (sharedSponsorBannerParts.length > 0) {
    const spBannerGeo = mergeGeometries(sharedSponsorBannerParts, false);
    sharedSponsorBannerParts.forEach((g) => g.dispose());
    const spBannerTex = createGrandstandSponsorTexture();
    group.add(new THREE.Mesh(spBannerGeo, new THREE.MeshStandardMaterial({ map: spBannerTex, roughness: 0.42, metalness: 0.08 })));
  }

  // Braking distance boards (150m, 100m, 50m) — reusable config.brakingZones + grounded InstancedMesh posts (<= 2 DCs)
  const brkMarkers = [
    { label: '150', meters: 150 },
    { label: '100', meters: 100 },
    { label: '50', meters: 50 },
  ];
  const boardGeo = new THREE.BoxGeometry(1.9, 1.25, 0.16);
  const customBrkZones = Array.isArray(track.brakingZones) && track.brakingZones.length > 0 ? track.brakingZones : null;
  const resolvedBrkZones = customBrkZones
    ? customBrkZones.map((z) => ({
        sNorm: ((Number(z.sNorm) % 1) + 1) % 1,
        side: z.side === -1 ? -1 : 1,
        custom: true,
      }))
    : detectBrakingZones(track).map((zIdx) => ({
        zIdx,
        sNorm: zIdx / n,
        side: track.curvatures[zIdx] > 0 ? -1 : 1,
        custom: false,
      }));
  const pitCheckNorm = metersToNorm(45, track);

  const brkAtlas = document.createElement('canvas');
  brkAtlas.width = 256;
  brkAtlas.height = 112 * brkMarkers.length;
  const brkCtx = brkAtlas.getContext('2d');
  const brkParts = [];
  const brkPosts = [];
  const brkMat4 = new THREE.Matrix4();
  const brkQuat = new THREE.Quaternion();
  const brkPos = new THREE.Vector3();
  const brkScl = new THREE.Vector3(1, 1, 1);
  const brkYAxis = new THREE.Vector3(0, 1, 0);

  brkMarkers.forEach((bm, rowIdx) => {
    const y0 = rowIdx * 112;
    brkCtx.fillStyle = '#f8fafc';
    brkCtx.fillRect(0, y0, 256, 112);
    brkCtx.strokeStyle = '#e10600';
    brkCtx.lineWidth = 10;
    brkCtx.strokeRect(5, y0 + 5, 246, 102);
    brkCtx.fillStyle = '#0f172a';
    brkCtx.font = '900 54px sans-serif';
    brkCtx.textAlign = 'center';
    brkCtx.textBaseline = 'middle';
    brkCtx.fillText(bm.label, 128, y0 + 58, 224);

    const vStart = (brkMarkers.length - 1 - rowIdx) / brkMarkers.length;
    const vSpan = 1 / brkMarkers.length;
    const offSamples = metersToSamples(bm.meters, track);
    const offNorm = metersToNorm(bm.meters, track);
    resolvedBrkZones.forEach((bzEntry) => {
      const s = bzEntry.custom
        ? (((bzEntry.sNorm - offNorm) % 1) + 1) % 1
        : ((bzEntry.zIdx - offSamples + n) % n) / n;
      const idx = Math.floor(s * n) % n;
      if (track.isInTunnel?.(s)) return;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      let side = bzEntry.side;
      if (!bzEntry.custom) {
        const nearPit =
          track.isInPitRange(s) ||
          track.isInPitRange((s + pitCheckNorm) % 1) ||
          track.isInPitRange((s - pitCheckNorm + 1) % 1);
        if (side === pitSide && nearPit) side = -pitSide;
      } else if (side === pitSide && track.isLeftWallCutAtIndex?.(idx)) {
        side = -pitSide;
      }
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      const lat = bound + 1.35;
      const bx = p.x + r.x * side * lat;
      const bz = p.z + r.z * side * lat;
      let hitsOtherSection = false;
      for (let k = 0; k < n; k += 2) {
        const pk = track.points[k];
        const dxk = bx - pk.x;
        const dzk = bz - pk.z;
        if (dxk * dxk + dzk * dzk > 1600) continue;
        const tk = track.tangents[k];
        if (Math.abs(dxk * tk.x + dzk * tk.z) > track.sampleSpacing * 2.4) continue;
        const rk = track.rights[k];
        const latk = dxk * rk.x + dzk * rk.z;
        const sk = k / n;
        const bk = latk >= 0 ? track.getRightWallBound(sk) : track.getLeftWallBound(sk);
        if (Math.abs(latk) < bk + 0.45) {
          hitsOtherSection = true;
          break;
        }
      }
      if (hitsOtherSection) return;

      const wallY = p.y + (track.getBankOffsetY?.(s, side * lat) || 0);
      const terrY = sampleTerrainY(bx, bz);
      const boardY = wallY + 2.25;
      const botY = Math.min(terrY, wallY) - 1.8;
      const yaw = Math.atan2(-t.x, -t.z);

      const g = boardGeo.clone();
      const uvAttr = g.attributes.uv;
      for (let u = 0; u < uvAttr.count; u++) {
        uvAttr.setY(u, vStart + uvAttr.getY(u) * vSpan);
      }
      brkPos.set(bx, boardY, bz);
      brkQuat.setFromAxisAngle(brkYAxis, yaw);
      brkMat4.compose(brkPos, brkQuat, brkScl);
      g.applyMatrix4(brkMat4);
      brkParts.push(g);
      brkPosts.push({ bx, bz, topY: boardY, botY, yaw, terrY });
    });
  });
  boardGeo.dispose();
  if (brkParts.length > 0) {
    const brkTex = new THREE.CanvasTexture(brkAtlas);
    brkTex.colorSpace = THREE.SRGBColorSpace;
    const mergedBrk = mergeGeometries(brkParts, false);
    brkParts.forEach((g) => g.dispose());
    group.add(new THREE.Mesh(mergedBrk, new THREE.MeshBasicMaterial({ map: brkTex })));

    const brkPostInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.18, 1.0, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.65 }),
      brkPosts.length
    );
    brkPostInst.frustumCulled = false;
    for (let i = 0; i < brkPosts.length; i++) {
      const bp = brkPosts[i];
      const h = Math.max(1.5, bp.topY - bp.botY);
      dummy.position.set(bp.bx, bp.botY + h * 0.5, bp.bz);
      dummy.rotation.set(0, bp.yaw, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      brkPostInst.setMatrixAt(i, dummy.matrix);
    }
    dummy.scale.set(1, 1, 1);
    brkPostInst.instanceMatrix.needsUpdate = true;
    group.add(brkPostInst);
  }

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
  const gSolidParts = gStaticParts.map((g) => {
    const out = paintGeoVertexColor(g, 0x1e293b, tmpCol);
    if (out !== g) g.dispose();
    return out;
  });
  const glassGeo = new THREE.BoxGeometry(spanW - 1.2, 0.52, 1.14);
  glassGeo.translate(0, 7.32, 0);
  gSolidParts.push(paintGeoVertexColor(glassGeo, 0x38bdf8, tmpCol));
  glassGeo.dispose();
  const redGeo = new THREE.BoxGeometry(spanW - 0.4, 0.22, 1.2);
  redGeo.translate(0, 7.98, 0);
  gSolidParts.push(paintGeoVertexColor(redGeo, 0xe10600, tmpCol));
  redGeo.dispose();
  const upperBeamGeo = new THREE.BoxGeometry(spanW, 0.24, 1.12);
  upperBeamGeo.translate(0, 7.75, 0);
  gSolidParts.push(paintGeoVertexColor(upperBeamGeo, 0x475569, tmpCol));
  upperBeamGeo.dispose();
  const trussCount = 10;
  for (let i = 0; i < trussCount; i++) {
    const x = -spanW * 0.44 + (i / (trussCount - 1)) * (spanW * 0.88);
    const bar = new THREE.BoxGeometry(0.11, 1.05, 0.11);
    bar.rotateZ(i % 2 === 0 ? 0.55 : -0.55);
    bar.translate(x, 7.25, 0.55);
    gSolidParts.push(paintGeoVertexColor(bar, 0x475569, tmpCol));
    bar.dispose();
  }
  const gStaticGeo = mergeGeometries(gSolidParts, false);
  gSolidParts.forEach((p) => p.dispose());
  gantry.add(new THREE.Mesh(gStaticGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 })));

  const gantryTitleMap = {
    hanoi: 'HÀ NỘI',
    monaco: 'MONACO',
    interlagos: 'INTERLAGOS',
    riviera: 'RIVIERA GP',
    apex_gp: 'APEX GP',
    daily:
      dailyBiome === 'desert'
        ? 'DESERT GP'
        : dailyBiome === 'coastal'
          ? 'COASTAL GP'
          : dailyBiome === 'city'
            ? 'CITY GP'
            : 'ALPINE GP',
  };
  const gantryLed = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 1.55),
    new THREE.MeshBasicMaterial({
      map: createSignTexture(`${gantryTitleMap[track.id] || 'APEX GP'} • START`, '#070b14', '#f8fafc', '#e10600', 28),
      side: THREE.DoubleSide,
    })
  );
  gantryLed.position.set(0, 6.72, 0.58);
  gantry.add(gantryLed);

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
    gridMesh.frustumCulled = false;
    const tmpPt = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
    for (let i = 0; i < 12; i++) {
      let s = poleS - i * slotSpacing;
      while (s < 0) s += 1;
      const lat = i % 2 === 0 ? -2.4 : 2.4;
      track.getPointAtNorm(s, lat, tmpPt);
      const bankOff = track.getBankOffsetY?.(s, lat) || 0;
      const bankAng = track.getBankAngle?.(s) || 0;
      dummy.position.set(tmpPt.x, tmpPt.y + bankOff + 0.155, tmpPt.z);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(0, Math.atan2(-tmpPt.tx, -tmpPt.tz), bankAng);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dummy.rotation.order = 'XYZ';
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
        const bank = track.bankAngles ? track.bankAngles[i] : 0;
        rubberPts.push({
          x: p.x + r.x * (off - 0.82),
          y: p.y + (track.getBankOffsetY?.(s, off - 0.82) || 0) + 0.152,
          z: p.z + r.z * (off - 0.82),
          yaw,
          bank,
        });
        rubberPts.push({
          x: p.x + r.x * (off + 0.82),
          y: p.y + (track.getBankOffsetY?.(s, off + 0.82) || 0) + 0.152,
          z: p.z + r.z * (off + 0.82),
          yaw,
          bank,
        });
      }
      if (curvHere > 0.0055 && i % 8 === 0) {
        const s = i / n;
        if (!track.isInTunnel?.(s)) {
          const p = track.points[i];
          const r = track.rights[i];
          const t = track.tangents[i];
          const side = track.curvatures[i] > 0 ? -1 : 1;
          if (!(side === pitSide && track.isLeftWallCutAtIndex(i))) {
            const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 0.55;
            tecProPts.push({
              x: p.x + r.x * side * bound,
              y: p.y + (track.getBankOffsetY?.(s, side * bound) || 0) + 0.6,
              z: p.z + r.z * side * bound,
              yaw: Math.atan2(-t.x, -t.z),
              red: (tecProPts.length % 2) === 0,
            });
          }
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
      rubberMesh.frustumCulled = false;
      dummy.rotation.order = 'YXZ';
      rubberPts.forEach((rp, idx) => {
        dummy.position.set(rp.x, rp.y, rp.z);
        dummy.rotation.set(0, rp.yaw, rp.bank || 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rubberMesh.setMatrixAt(idx, dummy.matrix);
      });
      dummy.rotation.order = 'XYZ';
      rubberMesh.instanceMatrix.needsUpdate = true;
      group.add(rubberMesh);
    }
    if (tecProPts.length > 0) {
      const tpGeo = new THREE.BoxGeometry(0.85, 1.15, 3.2);
      const tpMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 });
      const tecProMesh = new THREE.InstancedMesh(tpGeo, tpMat, tecProPts.length);
      tecProMesh.frustumCulled = false;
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
  const rcTmpCol = new THREE.Color();
  const rcSolidParts = [];
  const rcPlinth = isDaily ? 1.5 : isInterlagos ? 2.5 : 0;
  const rcPodiumGeo = new THREE.BoxGeometry(10.6, 5.2 + rcPlinth, 10.6);
  rcPodiumGeo.translate(0, (5.2 - rcPlinth) * 0.5, 0);
  rcSolidParts.push(paintGeoVertexColor(rcPodiumGeo, 0x1e2532, rcTmpCol));
  const rcMidCoreGeo = new THREE.BoxGeometry(8.8, 10.6, 8.8);
  rcMidCoreGeo.translate(0, 10.5, 0);
  rcSolidParts.push(paintGeoVertexColor(rcMidCoreGeo, 0x263143, rcTmpCol));
  for (const sx of [-4.95, 4.95]) {
    for (const sz of [-4.95, 4.95]) {
      const col = new THREE.BoxGeometry(0.42, 20.6, 0.42);
      col.translate(sx, 10.3, sz);
      rcSolidParts.push(paintGeoVertexColor(col, 0x0f172a, rcTmpCol));
    }
  }
  const midSlab = new THREE.BoxGeometry(10.8, 0.5, 10.8);
  midSlab.translate(0, 15.65, 0);
  rcSolidParts.push(paintGeoVertexColor(midSlab, 0x0f172a, rcTmpCol));
  const rcRoofGeo = new THREE.BoxGeometry(12.6, 0.9, 12.6);
  rcRoofGeo.translate(0, 20.15, 0);
  rcSolidParts.push(paintGeoVertexColor(rcRoofGeo, 0x111827, rcTmpCol));
  const rcRoofTrimGeo = new THREE.BoxGeometry(12.8, 0.22, 12.8);
  rcRoofTrimGeo.translate(0, 20.68, 0);
  rcSolidParts.push(paintGeoVertexColor(rcRoofTrimGeo, 0xe2e8f0, rcTmpCol));
  const rcLowerGlassGeo = new THREE.BoxGeometry(9.6, 3.2, 9.6);
  rcLowerGlassGeo.translate(0, 12.2, 0);
  rcSolidParts.push(paintGeoVertexColor(rcLowerGlassGeo, 0x1e3a5f, rcTmpCol));
  rcLowerGlassGeo.dispose();
  const rcUpperGlassGeo = new THREE.BoxGeometry(11.0, 3.8, 11.0);
  rcUpperGlassGeo.translate(0, 17.8, 0);
  rcSolidParts.push(paintGeoVertexColor(rcUpperGlassGeo, 0x0ea5e9, rcTmpCol));
  rcUpperGlassGeo.dispose();
  const rcBodyGeo = mergeGeometries(rcSolidParts, false);
  rcSolidParts.forEach((p) => p.dispose());
  const rcBodyMesh = new THREE.Mesh(
    rcBodyGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.62, envMapIntensity: 1.2 })
  );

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
  rcTower.add(rcBodyMesh, rcSign);

  const rcRadius = 7.2;
  let rcOffset = (rcSide > 0 ? track.getRightWallBound(0) : track.getLeftWallBound(0)) + rcRadius + 5;
  for (let i = 0; i < 6; i++) {
    const cx = track.points[0].x + track.rights[0].x * rcSide * (rcOffset + i * 8);
    const cz = track.points[0].z + track.rights[0].z * rcSide * (rcOffset + i * 8);
    if (isClearOfTrack(cx, cz, rcRadius, track, 4)) {
      rcOffset += i * 8;
      break;
    }
  }
  rcTower.position.set(
    track.points[0].x + track.rights[0].x * rcSide * rcOffset,
    track.points[0].y,
    track.points[0].z + track.rights[0].z * rcSide * rcOffset
  );
  rcTower.rotation.y = Math.atan2(-track.tangents[0].x, -track.tangents[0].z);
  group.add(rcTower);

  // Pit garage building (10-team recessed bay facade + cantilevered canopy + overhead LED fascia + paddock sign)
  const garageW = 14;
  const garageH = 10.2;
  const garageL = 78;
  const garageFacadeTex = createPitGarageTexture();
  const gWallSideMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.64, metalness: 0.28 });
  const gFacadeMat = new THREE.MeshStandardMaterial({
    map: garageFacadeTex,
    emissiveMap: garageFacadeTex,
    roughness: 0.44,
    metalness: 0.28,
    emissive: 0xfff3db,
    emissiveIntensity: 0.32,
  });

  // Merge main garage shell + 3D concrete bay pilasters + cantilevered pit overhang canopy + parapet
  const gStructParts = [];
  const gPlinth = isDaily ? 1.5 : isInterlagos ? 2.5 : 0;
  const gCore = new THREE.BoxGeometry(garageW, garageH + gPlinth, garageL);
  if (gPlinth > 0) gCore.translate(0, -gPlinth * 0.5, 0);
  gStructParts.push(paintGeoVertexColor(gCore, 0x222938, rcTmpCol));
  // Cantilevered pit-lane roof canopy overhang on both sides for architectural depth
  const gCanopy = new THREE.BoxGeometry(garageW + 3.2, 0.55, garageL + 1.2);
  gCanopy.translate(0, garageH * 0.5 - 0.1, 0);
  gStructParts.push(paintGeoVertexColor(gCanopy, 0x334155, rcTmpCol));
  // Upper VIP deck cornice ledge
  const gLedge = new THREE.BoxGeometry(garageW + 1.1, 0.36, garageL + 0.5);
  gLedge.translate(0, 2.35, 0);
  gStructParts.push(paintGeoVertexColor(gLedge, 0x475569, rcTmpCol));
  // 11 protruding concrete bay divider pilasters (creating recessed depth between all 10 team bays)
  for (let i = 0; i <= 10; i++) {
    const pz = -garageL * 0.5 + (i / 10) * garageL;
    const pilR = new THREE.BoxGeometry(0.55, 7.2, 0.48);
    pilR.translate(garageW * 0.5 + 0.22, -1.5, pz);
    gStructParts.push(paintGeoVertexColor(pilR, 0x475569, rcTmpCol));
    const pilL = new THREE.BoxGeometry(0.55, 7.2, 0.48);
    pilL.translate(-(garageW * 0.5 + 0.22), -1.5, pz);
    gStructParts.push(paintGeoVertexColor(pilL, 0x475569, rcTmpCol));
  }
  // Roof Paddock Club sign support frame (facing the track)
  const signBackX = -pitSide * (garageW * 0.5 + 0.85);
  const signBack = new THREE.BoxGeometry(0.45, 2.5, 22);
  signBack.translate(signBackX, garageH * 0.5 + 1.55, 0);
  gStructParts.push(paintGeoVertexColor(signBack, 0x0f172a, rcTmpCol));

  const garageStructGeo = mergeGeometries(gStructParts, false);
  gStructParts.forEach((p) => p.dispose());
  const garageMesh = new THREE.Mesh(garageStructGeo, gWallSideMat);

  let garageFacadeGeo;
  if (pitSide > 0) {
    garageFacadeGeo = new THREE.PlaneGeometry(garageL, garageH);
    garageFacadeGeo.rotateY(-Math.PI / 2);
    garageFacadeGeo.translate(-(garageW * 0.5 + 0.04), 0, 0);
  } else {
    garageFacadeGeo = new THREE.PlaneGeometry(garageL, garageH);
    garageFacadeGeo.rotateY(Math.PI / 2);
    garageFacadeGeo.translate(garageW * 0.5 + 0.04, 0, 0);
  }
  const garageFacadeMesh = new THREE.Mesh(garageFacadeGeo, gFacadeMat);

  // Overhead pit roof LED fascia + F1 red trim merged into 1 mesh
  const gLedParts = [];
  const gLedWhite = new THREE.BoxGeometry(garageW + 3.45, 0.26, garageL + 1.45);
  gLedWhite.translate(0, garageH * 0.5 - 0.35, 0);
  gLedParts.push(paintGeoVertexColor(gLedWhite, 0xe0f2fe, rcTmpCol));
  const gLedRed = new THREE.BoxGeometry(garageW + 3.48, 0.2, garageL + 1.48);
  gLedRed.translate(0, garageH * 0.5 + 0.2, 0);
  gLedParts.push(paintGeoVertexColor(gLedRed, 0xe10600, rcTmpCol));
  const gLedGeo = mergeGeometries(gLedParts, false);
  gLedParts.forEach((p) => p.dispose());
  const gLedStrip = new THREE.Mesh(gLedGeo, new THREE.MeshBasicMaterial({ vertexColors: true }));

  // Crisp Paddock Club & Pit Lane roof signboard
  const dailyGantryLabel =
    dailyBiome === 'desert'
      ? 'DESERT GP'
      : dailyBiome === 'coastal'
        ? 'COASTAL GP'
        : dailyBiome === 'city'
          ? 'CITY GP'
          : 'ALPINE GP';
  const paddockTitleMap = {
    hanoi: 'HANOI PADDOCK CLUB • PIT LANE',
    monaco: 'MONACO PADDOCK CLUB • PIT LANE',
    interlagos: 'INTERLAGOS PADDOCK CLUB • PIT LANE',
    riviera: 'RIVIERA GP PADDOCK CLUB • PIT LANE',
    apex_gp: 'APEX GP PADDOCK CLUB • PIT LANE',
    daily: `${dailyGantryLabel} PADDOCK CLUB • PIT LANE`,
  };
  const paddockSignTex = createSignTexture(
    paddockTitleMap[track.id] || 'APEX GP PADDOCK CLUB • PIT LANE',
    '#0b1220',
    '#f8fafc',
    '#e10600',
    22
  );
  const pSignR = new THREE.PlaneGeometry(21.4, 2.2);
  pSignR.rotateY(Math.PI / 2);
  pSignR.translate(signBackX + 0.25, garageH * 0.5 + 1.55, 0);
  const pSignL = new THREE.PlaneGeometry(21.4, 2.2);
  pSignL.rotateY(-Math.PI / 2);
  pSignL.translate(signBackX - 0.25, garageH * 0.5 + 1.55, 0);
  const pSignGeo = mergeGeometries([pSignR, pSignL], false);
  pSignR.dispose();
  pSignL.dispose();
  const paddockSignMesh = new THREE.Mesh(pSignGeo, new THREE.MeshBasicMaterial({ map: paddockSignTex }));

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
      const cx = pb.x + rx * pitSide * candOff;
      const cz = pb.z + rz * pitSide * candOff;
      if (!overlapsTrack(cx, cz, garageRad, track)) {
        off = candOff;
        break;
      }
    }
    gx = pb.x + rx * pitSide * off;
    gz = pb.z + rz * pitSide * off;
    gy = pb.y;
  } else {
    const pb = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
    track.getPointAtNorm(track.pitRange.boxS, 0, pb);
    const right = { x: -pb.tz, z: pb.tx };
    let off = Math.abs(track.pitRange.lateralOffset) + track.pitRange.width * 0.5 + garageW * 0.5 + 3.2;
    for (let i = 0; i < 6; i++) {
      const candOff = off + i * 4;
      const cx = pb.x + right.x * pitSide * candOff;
      const cz = pb.z + right.z * pitSide * candOff;
      if (!overlapsTrack(cx, cz, garageRad, track)) {
        off = candOff;
        break;
      }
    }
    gx = pb.x + right.x * pitSide * off;
    gz = pb.z + right.z * pitSide * off;
    gy = pb.y;
  }
  const garageCenterY = gy + garageH * 0.5;
  garageMesh.position.set(gx, garageCenterY, gz);
  garageMesh.rotation.y = track.pitBoxPt.yaw;
  garageFacadeMesh.position.set(gx, garageCenterY, gz);
  garageFacadeMesh.rotation.y = track.pitBoxPt.yaw;
  gLedStrip.position.set(gx, garageCenterY, gz);
  gLedStrip.rotation.y = track.pitBoxPt.yaw;
  paddockSignMesh.position.set(gx, garageCenterY, gz);
  paddockSignMesh.rotation.y = track.pitBoxPt.yaw;
  group.add(garageMesh, garageFacadeMesh, gLedStrip, paddockSignMesh);
  placedBounds.garage = makeObb(gx, gz, garageW * 0.5, garageL * 0.5, track.pitBoxPt.yaw);

  const sunShaftObjects = [];
  let updateDailyFn = null;
  // Track-specific signature scenery modules (placed after garage OBB for 0 overlap)
  if (isMonacoStyle || isInterlagos || isDaily) {
    const sceneryHelpers = {
      makeObb,
      obbIntersectsObb,
      obbOverlapsTrack,
      isObbClearOfList,
      isClearOfTrack,
      isGrandstandBackClear,
      paintGeoVertexColor,
      createSignTexture,
      sampleTerrainY,
      applyFakeSss,
      sunDirUniform: env.sunDirUniform,
      sunShaftObjects,
      detailObjects,
      buildingNightMats,
      tunnelLights,
      rcObbGs,
    };
    if (isMonacoStyle) {
      buildMonacoScenery(group, track, placedBounds, sceneryHelpers);
    } else if (isInterlagos) {
      buildInterlagosScenery(group, track, placedBounds, sceneryHelpers);
    } else if (isDaily) {
      updateDailyFn = buildDailyScenery(group, track, placedBounds, sceneryHelpers);
    }
  }

  // Pit entry signs & gantry (merged into 1 atlas draw call, positioned outside barrier)
  const pitArrowChar = pitSide > 0 ? '▶' : '◀';
  const pitEntryS = track.pitEntryGantryS;
  const pitSignCfgs = [
    { meters: -150, label: `PIT 150m ${pitArrowChar}`, bg: '#0b1220', fg: '#ffd600' },
    { meters: -100, label: `PIT 100m ${pitArrowChar}`, bg: '#0b1220', fg: '#00e5ff' },
    { meters: -45, label: `PIT IN ${pitArrowChar}`, bg: '#00e5ff', fg: '#070b12' },
  ];
  const pitSignAtlas = document.createElement('canvas');
  pitSignAtlas.width = 256;
  pitSignAtlas.height = 112 * pitSignCfgs.length;
  const psCtx = pitSignAtlas.getContext('2d');
  const pitSignBaseGeo = new THREE.BoxGeometry(3.8, 1.65, 0.24);
  const pitSignParts = [];
  const psMat4 = new THREE.Matrix4();
  const psQuat = new THREE.Quaternion();
  const psPos = new THREE.Vector3();
  const psScl = new THREE.Vector3(1, 1, 1);
  const psYAxis = new THREE.Vector3(0, 1, 0);
  pitSignCfgs.forEach((cfg, rowIdx) => {
    const y0 = rowIdx * 112;
    psCtx.fillStyle = cfg.bg;
    psCtx.fillRect(0, y0, 256, 112);
    psCtx.strokeStyle = '#00e5ff';
    psCtx.lineWidth = 10;
    psCtx.strokeRect(5, y0 + 5, 246, 102);
    psCtx.fillStyle = cfg.fg;
    psCtx.font = '900 34px sans-serif';
    psCtx.textAlign = 'center';
    psCtx.textBaseline = 'middle';
    psCtx.fillText(cfg.label, 128, y0 + 58, 224);

    const vStart = (pitSignCfgs.length - 1 - rowIdx) / pitSignCfgs.length;
    const vSpan = 1 / pitSignCfgs.length;
    const s = (pitEntryS + metersToNorm(cfg.meters, track) + 1) % 1;
    const idx = Math.floor(s * n) % n;
    const p = track.points[idx];
    const r = track.rights[idx];
    const t = track.tangents[idx];
    const lat = (pitSide > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 1.2;
    const g = pitSignBaseGeo.clone();
    const uvAttr = g.attributes.uv;
    for (let u = 0; u < uvAttr.count; u++) {
      uvAttr.setY(u, vStart + uvAttr.getY(u) * vSpan);
    }
    psPos.set(p.x + r.x * pitSide * lat, p.y + 2.4, p.z + r.z * pitSide * lat);
    psQuat.setFromAxisAngle(psYAxis, Math.atan2(-t.x, -t.z));
    psMat4.compose(psPos, psQuat, psScl);
    g.applyMatrix4(psMat4);
    pitSignParts.push(g);
  });
  pitSignBaseGeo.dispose();
  if (pitSignParts.length > 0) {
    const pitSignTex = new THREE.CanvasTexture(pitSignAtlas);
    pitSignTex.colorSpace = THREE.SRGBColorSpace;
    const mergedPitSigns = mergeGeometries(pitSignParts, false);
    pitSignParts.forEach((g) => g.dispose());
    group.add(new THREE.Mesh(mergedPitSigns, new THREE.MeshBasicMaterial({ map: pitSignTex })));
  }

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
    const bound = pitSide > 0 ? track.getRightWallBound(pitEntryS) : track.getLeftWallBound(pitEntryS);
    pgWidth = Math.max(7, bound - hw);
    const lat = hw + pgWidth * 0.5;
    pgX = p.x + r.x * pitSide * lat;
    pgY = p.y;
    pgZ = p.z + r.z * pitSide * lat;
    pgYaw = Math.atan2(-t.x, -t.z);
  }
  const sharedGantryPostParts = [];
  const sharedPitLineParts = [];
  const gPostMat4 = new THREE.Matrix4();
  const gPostQuat = new THREE.Quaternion();
  const gPostPos = new THREE.Vector3();
  const gPostScale = new THREE.Vector3(1, 1, 1);
  const gPostYAxis = new THREE.Vector3(0, 1, 0);
  const gPostColorTmp = new THREE.Color();

  const pgPostLGeo = new THREE.BoxGeometry(0.65, 5.8, 0.65);
  pgPostLGeo.translate(-pgWidth * 0.5, 2.9, 0);
  const pgPostRGeo = new THREE.BoxGeometry(0.65, 5.8, 0.65);
  pgPostRGeo.translate(pgWidth * 0.5, 2.9, 0);
  gPostPos.set(pgX, pgY, pgZ);
  gPostQuat.setFromAxisAngle(gPostYAxis, pgYaw);
  gPostMat4.compose(gPostPos, gPostQuat, gPostScale);
  for (const raw of [pgPostLGeo, pgPostRGeo]) {
    const ni = raw.index ? raw.toNonIndexed() : raw;
    ni.applyMatrix4(gPostMat4);
    sharedGantryPostParts.push(ni);
    if (ni !== raw) raw.dispose();
  }
  const pgBeam = new THREE.Mesh(
    new THREE.BoxGeometry(pgWidth + 1.2, 1.85, 0.4),
    new THREE.MeshBasicMaterial({ map: createSignTexture(`${pitArrowChar} PIT ENTRY ${pitArrowChar}`, '#041222', '#00e5ff', '#ffd600', 40) })
  );
  pgBeam.position.set(0, 5.5, 0);
  pitGantry.add(pgBeam);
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
  pitArrowInst.frustumCulled = false;
  for (let i = 0; i < 6; i++) {
    const mOff = -135 + i * 26;
    const s = (pitEntryS + metersToNorm(mOff, track) + 1) % 1;
    const idx = Math.floor(s * n) % n;
    const p = track.points[idx];
    const r = track.rights[idx];
    const t = track.tangents[idx];
    const hw = track.getTrackHalfWidth(s);
    const lat = pitSide * (hw - 1.9 + Math.max(0, i - 3) * 1.1);
    const inPitExp = track.isInPitRange(s) && Math.abs(lat) >= hw;
    const bankOff = inPitExp ? 0 : track.getBankOffsetY?.(s, lat) || 0;
    const bankAng = inPitExp ? 0 : track.getBankAngle?.(s) || 0;
    dummy.position.set(p.x + r.x * lat, p.y + bankOff + 0.1535, p.z + r.z * lat);
    dummy.rotation.order = 'YXZ';
    dummy.rotation.set(0, Math.atan2(-t.x, -t.z) - pitSide * 0.14, bankAng);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dummy.rotation.order = 'XYZ';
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

    const lineRaw = new THREE.PlaneGeometry(width, 0.95);
    lineRaw.rotateX(-Math.PI / 2);
    gPostPos.set(pp.x, pp.y + 0.1535, pp.z);
    gPostQuat.setFromAxisAngle(gPostYAxis, yaw);
    gPostMat4.compose(gPostPos, gPostQuat, gPostScale);
    lineRaw.applyMatrix4(gPostMat4);
    sharedPitLineParts.push(paintGeoVertexColor(lineRaw, lineCol, gPostColorTmp));
    lineRaw.dispose();

    const g = new THREE.Group();
    const pLGeo = new THREE.BoxGeometry(0.45, 4.8, 0.45);
    pLGeo.translate(-width * 0.5, 2.4, 0);
    const pRGeo = new THREE.BoxGeometry(0.45, 4.8, 0.45);
    pRGeo.translate(width * 0.5, 2.4, 0);
    gPostPos.set(pp.x, pp.y, pp.z);
    gPostQuat.setFromAxisAngle(gPostYAxis, yaw);
    gPostMat4.compose(gPostPos, gPostQuat, gPostScale);
    for (const raw of [pLGeo, pRGeo]) {
      const ni = raw.index ? raw.toNonIndexed() : raw;
      ni.applyMatrix4(gPostMat4);
      sharedGantryPostParts.push(ni);
      if (ni !== raw) raw.dispose();
    }
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.8, 1.35, 0.32),
      new THREE.MeshBasicMaterial({ map: createSignTexture(title, bg, fg, border, 32) })
    );
    sign.position.set(0, 4.5, 0);
    g.add(sign);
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
  if (sharedPitLineParts.length > 0) {
    const mergedPitLines = mergeGeometries(sharedPitLineParts, false);
    sharedPitLineParts.forEach((p) => p.dispose());
    group.add(
      new THREE.Mesh(
        mergedPitLines,
        new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })
      )
    );
  }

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
  crewMesh.frustumCulled = false;
  pitBoxGroup.add(crewMesh);

  // Curved wrap-around dark reflective helmet visors hugging each helmet sphere
  const visorGeo = new THREE.CylinderGeometry(0.162, 0.162, 0.092, 12, 1, true, -Math.PI * 0.36, Math.PI * 0.72);
  visorGeo.rotateY(Math.PI);
  visorGeo.translate(0, 1.045, -0.13);
  const visorMesh = new THREE.InstancedMesh(visorGeo, visorMat, crewSlots.length);
  visorMesh.frustumCulled = false;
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
  const bYaw = Math.atan2(-bTan.x, -bTan.z);
  gPostPos.set(bPt.x, bPt.y, bPt.z);
  gPostQuat.setFromAxisAngle(gPostYAxis, bYaw);
  gPostMat4.compose(gPostPos, gPostQuat, gPostScale);
  for (const raw of [bPostLGeo, bPostRGeo]) {
    const ni = raw.index ? raw.toNonIndexed() : raw;
    ni.applyMatrix4(gPostMat4);
    sharedGantryPostParts.push(ni);
    if (ni !== raw) raw.dispose();
  }
  if (sharedGantryPostParts.length > 0) {
    const mergedPosts = mergeGeometries(sharedGantryPostParts, false);
    sharedGantryPostParts.forEach((p) => p.dispose());
    group.add(new THREE.Mesh(mergedPosts, gantryMat));
  }
  const bSign = new THREE.Mesh(new THREE.BoxGeometry(bHalfW * 2 + 3.6, 2, 0.8), new THREE.MeshBasicMaterial({ map: ledTex }));
  bSign.position.set(0, 7.4, 0);
  bridgeGroup.add(bSign);
  bridgeGroup.position.set(bPt.x, bPt.y, bPt.z);
  bridgeGroup.rotation.y = bYaw;
  group.add(bridgeGroup);

  // Track floodlights
  const lightCount = isStreet ? 48 : 28;
  const poleHeight = isStreet ? 14 : 22;
  const lightPosts = [];
  for (let i = 0; i < lightCount; i++) {
    const idx = Math.floor((i / lightCount) * n);
    const s = idx / n;
    if (track.isInTunnel?.(s)) continue;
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
        side,
        inwardX: -r.x * side,
        inwardZ: -r.z * side,
        yaw: Math.atan2(-r.x * side, -r.z * side),
        roadYaw: Math.atan2(-t.x, -t.z),
        roadPitch,
      });
    }
  }
  const postCount = Math.max(1, lightPosts.length);
  const poleColorTmp = new THREE.Color();
  const polePartRaw = new THREE.CylinderGeometry(0.2, 0.32, poleHeight, 6);
  const polePartGeo = paintGeoVertexColor(polePartRaw, 0x525e70, poleColorTmp);
  polePartRaw.dispose();
  const headPartRaw = new THREE.BoxGeometry(isStreet ? 2.6 : 4.2, isStreet ? 0.7 : 1.4, 0.8);
  headPartRaw.rotateX(-0.35);
  headPartRaw.translate(0, poleHeight * 0.5 + 0.2, 0.45);
  const headPartGeo = paintGeoVertexColor(headPartRaw, 0xfff5db, poleColorTmp);
  headPartRaw.dispose();
  const poleHeadGeo = mergeGeometries([polePartGeo, headPartGeo], false);
  polePartGeo.dispose();
  headPartGeo.dispose();
  const poleHeadMesh = new THREE.InstancedMesh(
    poleHeadGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.42 }),
    postCount
  );
  poleHeadMesh.frustumCulled = false;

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
  poolMesh.frustumCulled = false;

  // Soft bulb halo + subtle crossed volumetric floodlight beams (0 extra draw calls, preserves UVs)
  const hPlane1 = new THREE.PlaneGeometry(4.2, 4.2);
  hPlane1.translate(0, 0, 0.45);
  const hPlane2 = new THREE.PlaneGeometry(4.2, 4.2);
  hPlane2.rotateY(Math.PI / 2);
  hPlane2.translate(0, 0, 0.45);
  const beamH = poleHeight * 0.88;
  const bPlane1 = new THREE.PlaneGeometry(5.6, beamH);
  bPlane1.translate(0, -beamH * 0.5, 0);
  bPlane1.rotateX(-0.24);
  bPlane1.translate(0, 0, 0.45);
  const bPlane2 = new THREE.PlaneGeometry(5.6, beamH);
  bPlane2.translate(0, -beamH * 0.5, 0);
  bPlane2.rotateY(Math.PI / 2);
  bPlane2.rotateX(-0.24);
  bPlane2.translate(0, 0, 0.45);
  for (const hg of [hPlane1, hPlane2]) {
    const cnt = hg.attributes.position.count;
    const hc = new Float32Array(cnt * 3);
    hc.fill(1.0);
    hg.setAttribute('color', new THREE.BufferAttribute(hc, 3));
  }
  for (const bg of [bPlane1, bPlane2]) {
    const bp = bg.attributes.position;
    const bc = new Float32Array(bp.count * 3);
    for (let vi = 0; vi < bp.count; vi++) {
      const f = bp.getY(vi) > -1.0 ? 0.28 : 0.0;
      bc[vi * 3] = f;
      bc[vi * 3 + 1] = f;
      bc[vi * 3 + 2] = f;
    }
    bg.setAttribute('color', new THREE.BufferAttribute(bc, 3));
  }
  const haloGeo = mergeGeometries([hPlane1, hPlane2, bPlane1, bPlane2], false);
  hPlane1.dispose();
  hPlane2.dispose();
  bPlane1.dispose();
  bPlane2.dispose();
  const haloMesh = new THREE.InstancedMesh(
    haloGeo,
    new THREE.MeshBasicMaterial({
      map: poolTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    postCount
  );
  haloMesh.frustumCulled = false;

  lightPosts.forEach((lp, i) => {
    dummy.position.set(lp.lx, lp.py + poleHeight * 0.5, lp.lz);
    dummy.rotation.set(0, lp.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleHeadMesh.setMatrixAt(i, dummy.matrix);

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
  poleHeadMesh.instanceMatrix.needsUpdate = true;
  haloMesh.instanceMatrix.needsUpdate = true;
  poolMesh.instanceMatrix.needsUpdate = true;

  function auditFloodlights() {
    const posAttrHalo = haloMesh.geometry.attributes.position;
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    let bottomCnt = 0;
    const yThresh = -beamH * 0.5;
    for (let vi = 0; vi < posAttrHalo.count; vi++) {
      const vy = posAttrHalo.getY(vi);
      if (vy < yThresh) {
        sumX += posAttrHalo.getX(vi);
        sumY += vy;
        sumZ += posAttrHalo.getZ(vi);
        bottomCnt++;
      }
    }
    const localBottom =
      bottomCnt > 0
        ? new THREE.Vector3(sumX / bottomCnt, sumY / bottomCnt, sumZ / bottomCnt)
        : new THREE.Vector3(0, -beamH * Math.cos(0.24), 0.45 + beamH * Math.sin(0.24));

    const instMat = new THREE.Matrix4();
    const worldPt = new THREE.Vector3();
    let inwardCount = 0;
    let sidePosCount = 0;
    let sideNegCount = 0;
    let minDot = Infinity;
    let maxDot = -Infinity;

    for (let i = 0; i < lightPosts.length; i++) {
      const lp = lightPosts[i];
      haloMesh.getMatrixAt(i, instMat);
      worldPt.copy(localBottom).applyMatrix4(instMat);
      const dx = worldPt.x - lp.lx;
      const dz = worldPt.z - lp.lz;
      const dot = dx * lp.inwardX + dz * lp.inwardZ;
      if (dot > 0) inwardCount++;
      if (lp.side > 0) sidePosCount++;
      else sideNegCount++;
      if (dot < minDot) minDot = dot;
      if (dot > maxDot) maxDot = dot;
    }

    const total = lightPosts.length;
    return {
      trackId: track.id,
      isStreet,
      totalPosts: total,
      sidePosCount,
      sideNegCount,
      inwardCount,
      inwardRatio: total > 0 ? Number((inwardCount / total).toFixed(4)) : 0,
      minDot: total > 0 ? Number(minDot.toFixed(4)) : 0,
      maxDot: total > 0 ? Number(maxDot.toFixed(4)) : 0,
      localBottomZ: Number(localBottom.z.toFixed(4)),
      passed: total > 0 && inwardCount === total && minDot > 0 && sidePosCount > 0 && sideNegCount > 0,
    };
  }
  poleHeadMesh.userData.nightOnly = !isStreet;
  haloMesh.userData.nightOnly = !isStreet;
  poolMesh.userData.nightOnly = !isStreet;
  group.add(poleHeadMesh, haloMesh, poolMesh);
  env.registerNightObject(poleHeadMesh);
  env.registerNightObject(haloMesh);
  env.registerNightObject(poolMesh);

  // 2 dynamic PointLights that follow the 2 nearest lampposts to the player car
  const dynLights = [
    new THREE.PointLight(isStreet ? 0xffe4ad : 0xdbeafe, 0, 38, 1.7),
    new THREE.PointLight(isStreet ? 0xffe4ad : 0xdbeafe, 0, 38, 1.7),
  ];
  group.add(dynLights[0], dynLights[1]);

  function updateDynamicLights(car, active, inTunnel = false) {
    if (!car) {
      dynLights[0].intensity = 0;
      dynLights[1].intensity = 0;
      return;
    }
    if (inTunnel && tunnelLights.length > 0) {
      dynLights[0].color.setHex(0xffe8a3);
      dynLights[1].color.setHex(0xffe8a3);
      let b1 = -1;
      let d1 = Infinity;
      let b2 = -1;
      let d2 = Infinity;
      for (let i = 0; i < tunnelLights.length; i++) {
        const tl = tunnelLights[i];
        const dx = tl.x - car.renderX;
        const dz = tl.z - car.renderZ;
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
        const tl1 = tunnelLights[b1];
        dynLights[0].position.set(tl1.x, tl1.y, tl1.z);
        dynLights[0].intensity = 28;
      }
      if (b2 >= 0) {
        const tl2 = tunnelLights[b2];
        dynLights[1].position.set(tl2.x, tl2.y, tl2.z);
        dynLights[1].intensity = 22;
      }
      return;
    }
    if (!active || lightPosts.length === 0) {
      dynLights[0].intensity = 0;
      dynLights[1].intensity = 0;
      return;
    }
    const baseHex = isStreet ? 0xffe4ad : 0xdbeafe;
    dynLights[0].color.setHex(baseHex);
    dynLights[1].color.setHex(baseHex);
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
  let liveSparks = 0;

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
  let liveSmokes = 0;

  function spawnBillboard(x, y, z, vx, vz, col, maxLife = 0.55, baseScale = 1, vyBase = 1.0) {
    const s = smokes[smokeCursor];
    const idx = smokeCursor;
    smokeCursor = (smokeCursor + 1) % smokeCap;
    if (s.life <= 0) liveSmokes++;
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
        if (s.life <= 0) liveSparks++;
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
    spawnDebris(x, y, z, vx, vz, count = 4) {
      const nCount = Math.min(8, Math.max(1, count | 0));
      for (let i = 0; i < nCount; i++) {
        const s = sparks[sparkCursor];
        sparkCursor = (sparkCursor + 1) % sparkMax;
        if (s.life <= 0) liveSparks++;
        s.life = 0.55;
        s.maxLife = 0.55;
        s.x = x;
        s.y = y + 0.1;
        s.z = z;
        s.vx = vx * 0.4 + (Math.random() - 0.5) * 8.5;
        s.vy = 2.2 + Math.random() * 3.6;
        s.vz = vz * 0.4 + (Math.random() - 0.5) * 8.5;
        s.yaw = Math.random() * Math.PI * 2;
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
      if (liveSparks > 0) {
        let sparkDirty = false;
        let alive = 0;
        for (let i = 0; i < sparkMax; i++) {
          const s = sparks[i];
          if (s.life > 0) {
            s.life -= dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.z += s.vz * dt;
            s.vy -= 9.8 * dt;
            const sc = Math.max(0, s.life / s.maxLife);
            if (s.life > 0) alive++;
            tmpQuat.setFromAxisAngle(upAxis, s.yaw);
            tmpPos.set(s.x, s.y, s.z);
            tmpScale.set(sc, sc, sc);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            sparkMesh.setMatrixAt(i, tmpMat);
            sparkDirty = true;
          }
        }
        liveSparks = alive;
        if (sparkDirty) sparkMesh.instanceMatrix.needsUpdate = true;
      }

      if (liveSmokes > 0) {
        let smokeDirty = false;
        let alive = 0;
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
            if (s.life > 0) alive++;
            tmpPos.set(s.x, s.y, s.z);
            tmpScale.set(sc, sc, sc);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            smokeMesh.setMatrixAt(i, tmpMat);
            smokeDirty = true;
          }
        }
        liveSmokes = alive;
        if (smokeDirty) smokeMesh.instanceMatrix.needsUpdate = true;
      }
    },
  };

  function auditSceneryOverlaps() {
    let buildingHits = 0;
    let grandstandHits = 0;
    let grandstandBackHits = 0;
    let grandstandFacingHits = 0;
    let treeHits = 0;
    let buildingGrandstandHits = 0;
    let buildingBuildingHits = 0;
    let landmarkHits = 0;

    for (let i = 0; i < placedBounds.buildings.length; i++) {
      const b = placedBounds.buildings[i];
      if (obbOverlapsTrack(b, track, 0.5)) buildingHits++;
      for (let j = 0; j < placedBounds.grandstands.length; j++) {
        if (obbIntersectsObb(b, placedBounds.grandstands[j], 0)) buildingGrandstandHits++;
      }
      for (let k = i + 1; k < placedBounds.buildings.length; k++) {
        if (obbIntersectsObb(b, placedBounds.buildings[k], 0)) buildingBuildingHits++;
      }
    }
    for (let i = 0; i < placedBounds.grandstands.length; i++) {
      const g = placedBounds.grandstands[i];
      if (obbOverlapsTrack(g, track, 0.5)) grandstandHits++;
      if (!isGrandstandBackClear(g.x, g.z, g.faceYaw, g.gsHalfD, g.L, track, 20)) grandstandBackHits++;
      const toX = g.trackPtX - g.x;
      const toZ = g.trackPtZ - g.z;
      const toLen = Math.hypot(toX, toZ) || 1;
      const frontX = Math.cos(g.faceYaw);
      const frontZ = -Math.sin(g.faceYaw);
      const dot = (frontX * toX + frontZ * toZ) / toLen;
      if (dot <= 0.7) grandstandFacingHits++;
    }
    for (let i = 0; i < placedBounds.landmarks.length; i++) {
      const lm = placedBounds.landmarks[i];
      if (obbOverlapsTrack(lm, track, 0.5)) landmarkHits++;
      for (let j = 0; j < placedBounds.grandstands.length; j++) {
        if (obbIntersectsObb(lm, placedBounds.grandstands[j], 0)) landmarkHits++;
      }
      for (let j = 0; j < placedBounds.buildings.length; j++) {
        if (obbIntersectsObb(lm, placedBounds.buildings[j], 0)) landmarkHits++;
      }
      for (let k = i + 1; k < placedBounds.landmarks.length; k++) {
        if (obbIntersectsObb(lm, placedBounds.landmarks[k], 0)) landmarkHits++;
      }
    }
    for (const t of placedBounds.trees) if (overlapsTrack(t.x, t.z, t.radius, track)) treeHits++;
    const garageHit = placedBounds.garage && obbOverlapsTrack(placedBounds.garage, track, 0.5) ? 1 : 0;
    return {
      buildingHits,
      grandstandHits,
      grandstandBackHits,
      grandstandFacingHits,
      treeHits,
      garageHit,
      buildingGrandstandHits,
      buildingBuildingHits,
      landmarkHits,
      counts: {
        buildings: placedBounds.buildings.length,
        grandstands: placedBounds.grandstands.length,
        landmarks: placedBounds.landmarks.length,
        trees: placedBounds.trees.length,
      },
      passed:
        buildingHits === 0 &&
        grandstandHits === 0 &&
        grandstandBackHits === 0 &&
        grandstandFacingHits === 0 &&
        treeHits === 0 &&
        garageHit === 0 &&
        buildingGrandstandHits === 0 &&
        buildingBuildingHits === 0 &&
        landmarkHits === 0,
    };
  }

  function updateBridgeLed(leader, totalLaps) {
    ledCtx.fillStyle = '#070b12';
    ledCtx.fillRect(0, 0, 256, 64);
    ledCtx.fillStyle = leader ? '#ffd600' : '#38bdf8';
    ledCtx.font = 'bold 24px monospace';
    ledCtx.textAlign = 'center';
    if (!leader) {
      ledCtx.fillText(`APEX F1 • ${totalLaps || 5} LAPS`, 128, 40);
    } else {
      const drv = leader.controllerType === 'local' ? 'YOU' : leader.team.driver;
      ledCtx.fillText(`P1 ${drv} • L${Math.min(leader.lap, totalLaps)}`, 128, 42);
    }
    ledTex.needsUpdate = true;
  }
  updateBridgeLed(null, track.totalLaps || 5);

  let lastThemeIsSun = true;
  function setQuality(quality) {
    const show = quality !== 'low';
    detailEnabled = show;
    smokeCap = quality === 'low' ? 32 : quality === 'med' ? 64 : smokeMax;
    for (let i = 0; i < detailObjects.length; i++) {
      detailObjects[i].visible = show;
    }
    for (let i = 0; i < sunShaftObjects.length; i++) {
      sunShaftObjects[i].visible = show && lastThemeIsSun;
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

  function updateAmbient(tSec, playerPos = null) {
    if (blimpGroup && blimpGroup.visible) {
      const ang = tSec * 0.045;
      blimpGroup.position.set(blimpCenter.x + Math.cos(ang) * 280, 82 + Math.sin(tSec * 0.4) * 3, blimpCenter.z + Math.sin(ang) * 280);
      blimpGroup.rotation.y = -ang;
    }
    if (ferrisWheelRotGroup) {
      ferrisWheelRotGroup.rotation.x = tSec * 0.14;
    }
    if (updateDailyFn) {
      updateDailyFn(tSec, !lastThemeIsSun);
    }
    const hasPos = playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z);
    const px = hasPos ? playerPos.x : 0;
    const pz = hasPos ? playerPos.z : 0;

    // Distance-based visibility culling for spectators (saves draw calls & sub-pixel rasterization on iPhone XS)
    if (hasPos && detailEnabled) {
      const seatedD2 = 185 * 185;
      const cheerD2 = 125 * 125;
      for (let sIdx = 0; sIdx < crowdAnim.stands.length; sIdx++) {
        const st = crowdAnim.stands[sIdx];
        const dx = st.cx - px;
        const dz = st.cz - pz;
        const d2 = dx * dx + dz * dz;
        const showSeated = d2 < seatedD2;
        const showCheer = d2 < cheerD2;
        if (st.seatedJersey) st.seatedJersey.visible = showSeated;
        if (st.seatedBody) st.seatedBody.visible = showSeated;
        if (st.cheerJersey) st.cheerJersey.visible = showCheer;
        if (st.cheerBody) st.cheerBody.visible = showCheer;
      }
    }

    // Animate cheering spectators (Mexican wave) & waving team flags at 20Hz within <120m of player car
    if (tSec - crowdAnim.lastUpdateSec >= 0.05) {
      crowdAnim.lastUpdateSec = tSec;
      const maxD2 = 120 * 120;

      for (let sIdx = 0; sIdx < crowdAnim.stands.length; sIdx++) {
        const st = crowdAnim.stands[sIdx];
        if (!st.cheerJersey || !st.cheerJersey.visible || st.cheerList.length === 0) continue;
        if (hasPos) {
          const dx = st.cx - px;
          const dz = st.cz - pz;
          if (dx * dx + dz * dz >= maxD2) continue;
        }
        const list = st.cheerList;
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          const hop = Math.max(0, Math.sin(tSec * 2.8 - it.phase)) * 0.18;
          dummy.position.set(it.x, it.y + hop, it.z);
          dummy.rotation.set(0, it.yaw + Math.sin(tSec * 2.0 + i) * 0.1, 0);
          dummy.scale.set(1, it.scY, 1);
          dummy.updateMatrix();
          st.cheerJersey.setMatrixAt(i, dummy.matrix);
          if (st.cheerBody) st.cheerBody.setMatrixAt(i, dummy.matrix);
        }
        st.cheerJersey.instanceMatrix.needsUpdate = true;
        if (st.cheerBody) st.cheerBody.instanceMatrix.needsUpdate = true;
      }

      if (crowdAnim.flagMesh && crowdAnim.flagMesh.visible && crowdAnim.flagBases.length > 0) {
        const flags = crowdAnim.flagBases;
        let flagDirty = false;
        for (let i = 0; i < flags.length; i++) {
          const f = flags[i];
          if (hasPos) {
            const dx = f.cx - px;
            const dz = f.cz - pz;
            if (dx * dx + dz * dz >= maxD2) continue;
          }
          dummy.position.set(f.x, f.y, f.z);
          dummy.rotation.set(0, f.yaw + Math.sin(tSec * 4.5 + f.phase) * 0.42, Math.cos(tSec * 3.2 + f.phase) * 0.12);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          crowdAnim.flagMesh.setMatrixAt(i, dummy.matrix);
          flagDirty = true;
        }
        if (flagDirty) crowdAnim.flagMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  function setTheme(theme) {
    const isNight = theme === 'night';
    const isRain = theme === 'rain';
    const isSunset = theme === 'sunset';
    lastThemeIsSun = !isNight && !isRain;
    const emissiveInt = isNight ? 0.55 : isRain ? 0.32 : isSunset ? 0.08 : 0.0;
    for (let i = 0; i < buildingNightMats.length; i++) {
      buildingNightMats[i].emissiveIntensity = emissiveInt;
    }
    if (gsRoofMatRef) {
      gsRoofMatRef.emissive.setHex(isNight ? 0x64748b : 0x334155);
      gsRoofMatRef.emissiveIntensity = isNight ? 0.55 : 0.32;
    }
    for (let i = 0; i < sunShaftObjects.length; i++) {
      sunShaftObjects[i].visible = detailEnabled && lastThemeIsSun;
    }
  }

  // Trackside LED marshaling flag panels (1 InstancedMesh synced to yellowSectors/vscActive)
  const flagPanels = [];
  const flagPanelCount = 24;
  for (let i = 0; i < flagPanelCount; i++) {
    const idx = Math.floor((i / flagPanelCount) * n);
    const s = idx / n;
    if (track.isInPitRange(s) || track.isInTunnel?.(s)) continue;
    const p = track.points[idx];
    const r = track.rights[idx];
    const t = track.tangents[idx];
    const side = i % 2 === 0 ? 1 : -1;
    const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 0.55;
    flagPanels.push({
      x: p.x + r.x * side * bound,
      y: p.y + (track.getBankOffsetY?.(s, side * bound) || 0) + 2.3,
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
    flagPanelMesh.frustumCulled = false;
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
      if (track.isInTunnel?.(s)) continue;
      const side = track.curvatures[i] > 0 ? -1 : 1;
      if (side === pitSide && track.isLeftWallCutAtIndex(i)) continue;
      const p = track.points[i];
      const r = track.rights[i];
      const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 0.65;
      tireStacks.push({
        x: p.x + r.x * side * bound,
        y: p.y + (track.getBankOffsetY?.(s, side * bound) || 0) + 0.55,
        z: p.z + r.z * side * bound,
      });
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
    tireMesh.frustumCulled = false;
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
    if (track.isInPitRange(s) || track.isInTunnel?.(s)) continue;
    const p = track.points[i];
    const r = track.rights[i];
    const t = track.tangents[i];
    const side = (i / 22) % 2 === 0 ? 1 : -1;
    const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 0.55;
    spBoards.push({
      x: p.x + r.x * side * bound,
      y: p.y + (track.getBankOffsetY?.(s, side * bound) || 0) + 1.55,
      z: p.z + r.z * side * bound,
      yaw: Math.atan2(-t.x, -t.z),
    });
  }
  if (spBoards.length > 0) {
    const spTex = createSponsorBoardTexture();
    const spMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.18, 1.05, 8.2),
      new THREE.MeshBasicMaterial({ map: spTex }),
      spBoards.length
    );
    spMesh.frustumCulled = false;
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
    terrainMesh,
    placedBounds,
    sampleTerrainY,
    updatePitCrew,
    updateFlagPanels,
    updateBridgeLed,
    updateDynamicLights,
    updateAmbient,
    auditSceneryOverlaps,
    auditFloodlights,
    setQuality,
    setTheme,
    dispose,
  };
}
