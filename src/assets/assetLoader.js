import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function mergeStaticCarGroup(rootScene, targetName, sourceNames) {
  const target = rootScene.getObjectByName(targetName);
  if (!target || !target.isMesh || !target.geometry) return false;
  const sources = [];
  for (let i = 0; i < sourceNames.length; i++) {
    const obj = rootScene.getObjectByName(sourceNames[i]);
    if (!obj || !obj.isMesh || !obj.geometry || obj === target) continue;
    sources.push(obj);
  }
  if (sources.length === 0) return false;

  rootScene.updateMatrixWorld(true);
  const invTargetWorld = new THREE.Matrix4().copy(target.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const allMeshes = [target, ...sources];

  // Determine common attributes present on every geometry
  const firstAttrKeys = Object.keys(allMeshes[0].geometry.attributes);
  const commonKeys = firstAttrKeys.filter((k) =>
    allMeshes.every((m) => !!m.geometry.attributes[k])
  );
  if (!commonKeys.includes('position')) return false;

  const hasAllIndexed = allMeshes.every((m) => !!m.geometry.index);
  const prepared = [];
  try {
    for (let i = 0; i < allMeshes.length; i++) {
      const m = allMeshes[i];
      let g = m.geometry.clone();
      if (!hasAllIndexed && g.index) {
        const ni = g.toNonIndexed();
        g.dispose();
        g = ni;
      }
      // Bake transform relative to target mesh local space so parent transforms are preserved
      if (m !== target) {
        relMat.multiplyMatrices(invTargetWorld, m.matrixWorld);
        g.applyMatrix4(relMat);
      }
      for (const k of Object.keys(g.attributes)) {
        if (!commonKeys.includes(k)) g.deleteAttribute(k);
      }
      prepared.push(g);
    }

    const merged = mergeGeometries(prepared, false);
    if (!merged) {
      prepared.forEach((g) => g.dispose());
      return false;
    }

    const oldGeo = target.geometry;
    target.geometry = merged;
    oldGeo.dispose();
    prepared.forEach((g) => g.dispose());

    for (let i = 0; i < sources.length; i++) {
      const src = sources[i];
      const oldSrcGeo = src.geometry;
      src.parent?.remove(src);
      oldSrcGeo.dispose();
    }
    return true;
  } catch (err) {
    prepared.forEach((g) => g.dispose());
    console.warn('[APEX v16] Prototype merge skipped for', targetName, err);
    return false;
  }
}

function optimizeCarGlbPrototype(rootScene) {
  if (!rootScene) return { mergedPrimary: false, mergedCarbon: false };
  // Merge static body primary meshes (drsFlapMesh stays separate for DRS animation)
  const mergedPrimary = mergeStaticCarGroup(rootScene, 'chassisPrimaryMesh', ['frontWingMesh', 'rearWingMesh']);
  // Merge static carbon meshes (brakeCaliperFL/FR stay separate on steerPivotFL/FR)
  const mergedCarbon = mergeStaticCarGroup(rootScene, 'floorBargeboardsMesh', ['suspensionMesh']);
  return { mergedPrimary, mergedCarbon };
}

async function fetchExternalManifest() {
  try {
    const res = await fetch('./assets/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return new Set();
    if ((res.headers.get('content-type') || '').includes('text/html')) return new Set();
    const data = await res.json();
    return Array.isArray(data?.files) ? new Set(data.files) : new Set();
  } catch {
    return new Set();
  }
}

function heightCanvasToNormalTexture(canvas, strength = 2) {
  const w = canvas.width;
  const h = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const ctx = outCanvas.getContext('2d');
  const imgData = ctx.createImageData(w, h);
  const dst = imgData.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const dz = 1;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function tileableHash(ix, iy, period) {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const s = Math.sin(px * 127.1 + py * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function tileableValueNoise(x, y, period) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = tileableHash(ix, iy, period);
  const b = tileableHash(ix + 1, iy, period);
  const c = tileableHash(ix, iy + 1, period);
  const d = tileableHash(ix + 1, iy + 1, period);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileableFbm(u, v) {
  const n1 = tileableValueNoise(u * 4, v * 4, 4) * 0.52;
  const n2 = tileableValueNoise(u * 12, v * 12, 12) * 0.28;
  const n3 = tileableValueNoise(u * 32, v * 32, 32) * 0.20;
  return n1 + n2 + n3;
}

function createAsphaltTextures(maxAniso = 8) {
  const sizeA = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = sizeA;
  albedoCanvas.height = sizeA;
  const ctx = albedoCanvas.getContext('2d');
  const img = ctx.createImageData(sizeA, sizeA);
  const data = img.data;

  // Multi-octave FBM asphalt albedo with rubbered racing line & subtle aggregate grain
  for (let y = 0; y < sizeA; y++) {
    const v = y / sizeA;
    for (let x = 0; x < sizeA; x++) {
      const u = x / sizeA;
      const macro = tileableFbm(u, v); // 0..1
      const patch = tileableValueNoise(u * 3 + 1.7, v * 3 + 2.3, 3);
      const grain = (tileableHash(x, y, sizeA) - 0.5) * 26;
      const speck = tileableHash(x + 173, y + 91, sizeA) > 0.94 ? 14 : 0;

      // Twin wheel-track wear bands around u = 0.36 & 0.64
      const dL = (u - 0.36) / 0.11;
      const dR = (u - 0.64) / 0.11;
      const lineWear = Math.max(0, Math.min(1, Math.exp(-dL * dL) + Math.exp(-dR * dR)));
      const wearDark = lineWear * 13;

      const base = 42 + (macro - 0.5) * 22 + (patch - 0.5) * 10 + grain * 0.65 + speck - wearDark;
      const val = Math.max(20, Math.min(78, base));
      const idx = (y * sizeA + x) * 4;
      data[idx] = val - 2;
      data[idx + 1] = val;
      data[idx + 2] = val + 4;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle shoulder rubber gradient & crisp white track edge lines
  const grad = ctx.createLinearGradient(0, 0, sizeA, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.24, 'rgba(10,12,16,0.22)');
  grad.addColorStop(0.38, 'rgba(6,7,10,0.42)');
  grad.addColorStop(0.5, 'rgba(14,16,20,0.18)');
  grad.addColorStop(0.62, 'rgba(6,7,10,0.42)');
  grad.addColorStop(0.76, 'rgba(10,12,16,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, sizeA, sizeA);
  ctx.fillStyle = '#e6eaef';
  ctx.fillRect(6, 0, 11, sizeA);
  ctx.fillRect(sizeA - 17, 0, 11, sizeA);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 260);
  map.anisotropy = Math.min(8, Math.max(1, maxAniso));
  map.colorSpace = THREE.SRGBColorSpace;

  // Synchronized 256x256 height canvas (for Sobel normalMap) & high-contrast roughness canvas
  const sizeR = 256;
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = sizeR;
  heightCanvas.height = sizeR;
  const hCtx = heightCanvas.getContext('2d');
  const hImg = hCtx.createImageData(sizeR, sizeR);
  const hData = hImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = sizeR;
  roughCanvas.height = sizeR;
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(sizeR, sizeR);
  const rData = rImg.data;

  for (let y = 0; y < sizeR; y++) {
    const v = y / sizeR;
    for (let x = 0; x < sizeR; x++) {
      const u = x / sizeR;
      const macro = tileableFbm(u, v);
      const fine = tileableHash(x, y, sizeR);
      const hVal = Math.max(0, Math.min(255, Math.round(macro * 165 + fine * 90)));

      // Racing line / polished damp patches: low roughness (0.14–0.28 => 36–72)
      // Dry matte outer asphalt: high roughness (0.76–0.94 => 194–240)
      const dL = (u - 0.36) / 0.14;
      const dR = (u - 0.64) / 0.14;
      const linePolish = Math.max(0, Math.min(1, Math.exp(-dL * dL) + Math.exp(-dR * dR)));
      const dampPatch = macro > 0.59 ? Math.min(1, (macro - 0.59) * 3.8) : 0;
      const sheen = Math.max(linePolish * 0.85, dampPatch * 0.72);
      const dryRough = 198 + Math.round(macro * 32 + fine * 14);
      const wetRough = 38 + Math.round(fine * 30);
      const rVal = Math.max(32, Math.min(244, Math.round(dryRough + (wetRough - dryRough) * sheen)));

      const idx = (y * sizeR + x) * 4;
      hData[idx] = hVal;
      hData[idx + 1] = hVal;
      hData[idx + 2] = hVal;
      hData[idx + 3] = 255;

      rData[idx] = rVal;
      rData[idx + 1] = rVal;
      rData[idx + 2] = rVal;
      rData[idx + 3] = 255;
    }
  }
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 260);
  roughnessMap.anisotropy = Math.min(4, Math.max(1, maxAniso));

  // Normal map generated directly from synchronized heightCanvas via Sobel derivative filter
  const normalMap = heightCanvasToNormalTexture(heightCanvas, 2.55);
  normalMap.repeat.set(1, 260);
  normalMap.anisotropy = Math.min(4, Math.max(1, maxAniso));

  return { map, normalMap, roughnessMap };
}

function createCarbonTextures() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#171b22';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const even = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = even ? '#2a303c' : '#101319';
      ctx.fillRect(x, y, 7, 7);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 8);
  map.colorSpace = THREE.SRGBColorSpace;

  const normalMap = heightCanvasToNormalTexture(canvas, 1.9);
  normalMap.repeat.set(8, 8);
  return { map, normalMap };
}

function createCurbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#bd2320';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#e4e8ee';
  ctx.fillRect(0, 64, 64, 64);
  // Subtle ribbed bevel edges and rubber tire scuff marks
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 0, 6, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(58, 0, 6, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 62, 64, 4);
  ctx.fillRect(0, 124, 64, 4);
  ctx.fillStyle = 'rgba(14,16,20,0.46)';
  for (let i = 0; i < 240; i++) {
    ctx.fillRect((Math.random() * 58) | 0, (Math.random() * 124) | 0, 2 + ((Math.random() * 5) | 0), 6 + ((Math.random() * 8) | 0));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 300);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrazilCurbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  // 3 equal repeating Brazilian stripes: Green, White, Yellow
  ctx.fillStyle = '#009739';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 64, 64, 64);
  ctx.fillStyle = '#fedd00';
  ctx.fillRect(0, 128, 64, 64);
  // Subtle bevel edges and seam lines
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 0, 6, 192);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(58, 0, 6, 192);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 62, 64, 4);
  ctx.fillRect(0, 126, 64, 4);
  ctx.fillRect(0, 188, 64, 4);
  // Light rubber tire scuff noise
  ctx.fillStyle = 'rgba(14,16,20,0.40)';
  for (let i = 0; i < 300; i++) {
    ctx.fillRect((Math.random() * 58) | 0, (Math.random() * 188) | 0, 2 + ((Math.random() * 5) | 0), 6 + ((Math.random() * 8) | 0));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 200);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGravelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(256, 256);
  const data = img.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const rake = Math.sin(x * 0.24) * 7;
      const n = ((Math.random() * 48) | 0) - 24 + rake;
      data[i] = Math.min(255, Math.max(0, 152 + n));
      data[i + 1] = Math.min(255, Math.max(0, 138 + n));
      data[i + 2] = Math.min(255, Math.max(0, 110 + n));
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Scattered multi-tone pebbles
  for (let i = 0; i < 520; i++) {
    const shade = (Math.random() * 60) | 0;
    ctx.fillStyle = Math.random() > 0.45 ? `rgba(${185 + shade * 0.4},${172 + shade * 0.35},${144 + shade * 0.3},0.65)` : `rgba(${90 + shade * 0.4},${82 + shade * 0.35},${66 + shade * 0.3},0.55)`;
    ctx.fillRect((Math.random() * 254) | 0, (Math.random() * 254) | 0, 2 + ((Math.random() * 3) | 0), 2 + ((Math.random() * 3) | 0));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 240);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGrassTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(256, 256);
  const data = img.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const stripe = ((x >> 4) & 1) === 0 ? 5 : -5;
      const patch = Math.sin(x * 0.05) * Math.cos(y * 0.05) * 9;
      const n = ((Math.random() * 36) | 0) - 18 + stripe + patch;
      data[i] = Math.min(255, Math.max(0, 96 + n));
      data[i + 1] = Math.min(255, Math.max(0, 122 + n));
      data[i + 2] = Math.min(255, Math.max(0, 74 + n));
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Fine organic grass blades / dry turf flecks
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = Math.random() > 0.35 ? 'rgba(62,92,46,0.35)' : 'rgba(136,148,88,0.28)';
    ctx.fillRect((Math.random() * 255) | 0, (Math.random() * 255) | 0, 1, 3 + ((Math.random() * 4) | 0));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(64, 64);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGrandstandTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a1f28';
  ctx.fillRect(0, 0, 512, 256);
  const crowdColors = ['#8f3338', '#9ea6b2', '#3a547a', '#9c8248', '#3c4554', '#2e5d5b', '#2b313c', '#7a454d', '#495a4b'];
  for (let row = 0; row < 11; row++) {
    const y = 10 + row * 19.5;
    ctx.fillStyle = '#2c3340';
    ctx.fillRect(0, y + 13, 512, 5);
    for (let col = 0; col < 64; col++) {
      if (col === 15 || col === 16 || col === 47 || col === 48) {
        ctx.fillStyle = '#6c7482';
        ctx.fillRect(col * 8, y + 2, 8, 15);
        continue;
      }
      ctx.fillStyle = crowdColors[(row * 29 + col * 13) % crowdColors.length];
      ctx.fillRect(col * 8 + 1, y + 4, 6, 9);
      ctx.fillStyle = '#b49a84';
      ctx.fillRect(col * 8 + 2, y, 4, 4);
    }
  }
  const shade = ctx.createLinearGradient(0, 0, 0, 128);
  shade.addColorStop(0, 'rgba(6,8,14,0.80)');
  shade.addColorStop(0.55, 'rgba(6,8,14,0.42)');
  shade.addColorStop(1, 'rgba(6,8,14,0.0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#12161f';
  ctx.fillRect(0, 224, 512, 32);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 224, 512, 4);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('APEX F1 GRAND PRIX   •   GRANDSTAND   •   APEX F1', 18, 246);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlobShadowTexture() {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Soft outer penumbra
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(1.0, 1.92);
  const outer = ctx.createRadialGradient(0, 0, 18, 0, 0, 118);
  outer.addColorStop(0, 'rgba(0,0,0,0.68)');
  outer.addColorStop(0.55, 'rgba(0,0,0,0.40)');
  outer.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tight dark core under flat floor & diffuser
  ctx.save();
  ctx.translate(w * 0.5, h * 0.52);
  ctx.scale(0.52, 1.48);
  const core = ctx.createRadialGradient(0, 0, 10, 0, 0, 108);
  core.addColorStop(0, 'rgba(0,0,0,0.72)');
  core.addColorStop(0.7, 'rgba(0,0,0,0.38)');
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4-wheel contact AO patches (FL, FR, RL, RR)
  const wheels = [
    [48, 128, 34, 48],
    [208, 128, 34, 48],
    [44, 378, 38, 52],
    [212, 378, 38, 52],
  ];
  for (const [wx, wy, rx, ry] of wheels) {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.scale(rx / 40, ry / 40);
    const wg = ctx.createRadialGradient(0, 0, 4, 0, 0, 40);
    wg.addColorStop(0, 'rgba(0,0,0,0.82)');
    wg.addColorStop(0.65, 'rgba(0,0,0,0.36)');
    wg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export async function loadGameAssets(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const manifestFiles = await fetchExternalManifest();
  const loadedExternal = [];
  const texLoader = new THREE.TextureLoader();
  const rgbeLoader = new RGBELoader();
  const gltfLoader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('./assets/draco/');
  gltfLoader.setDRACOLoader(dracoLoader);

  async function loadTex(relPath, rx, ry, isSrgb = true) {
    if (!manifestFiles.has(relPath)) return null;
    try {
      const tex = await texLoader.loadAsync('./assets/' + relPath);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.anisotropy = 8;
      if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
      loadedExternal.push(relPath.split('/').pop());
      return tex;
    } catch {
      return null;
    }
  }

  async function loadHdri(relPath) {
    if (!manifestFiles.has(relPath)) return null;
    try {
      const hdr = await rgbeLoader.loadAsync('./assets/' + relPath);
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const env = pmrem.fromEquirectangular(hdr);
      loadedExternal.push(relPath.split('/').pop());
      return { envMap: env.texture, background: hdr };
    } catch {
      return null;
    }
  }

  async function loadGlb(relPath) {
    if (!manifestFiles.has(relPath)) return null;
    try {
      const gltf = await gltfLoader.loadAsync('./assets/' + relPath);
      loadedExternal.push(relPath.split('/').pop());
      return gltf.scene;
    } catch {
      return null;
    }
  }

  const v14GlbPath = './models/f1_2020_clean_base_apex_f1.glb';
  async function loadPrimaryCarGlb() {
    try {
      const gltf = await gltfLoader.loadAsync(v14GlbPath);
      loadedExternal.push('f1_2020_clean_base_apex_f1.glb');
      return gltf.scene;
    } catch (err) {
      console.warn('[APEX v14] GLB load fallback:', err);
      return null;
    }
  }

  let v14CarScene = null;
  let legacyCarScene = null;
  let wheelModel = null;
  let asphaltAlbedo = null;
  let asphaltNormal = null;
  let asphaltRoughness = null;
  let carbonNormal = null;
  let carbonRoughness = null;
  let grassAlbedo = null;
  let gravelAlbedo = null;
  let hdriDay = null;
  let hdriNight = null;
  let dracoDisposed = false;
  let glbMergeStats = { mergedPrimary: false, mergedCarbon: false };

  try {
    [
      v14CarScene,
      legacyCarScene,
      wheelModel,
      asphaltAlbedo,
      asphaltNormal,
      asphaltRoughness,
      carbonNormal,
      carbonRoughness,
      grassAlbedo,
      gravelAlbedo,
      hdriDay,
      hdriNight,
    ] = await Promise.all([
      loadPrimaryCarGlb(),
      loadGlb('models/f1_car.glb'),
      loadGlb('models/steering_wheel.glb'),
      loadTex('textures/asphalt_albedo.jpg', 1, 260, true),
      loadTex('textures/asphalt_normal.jpg', 2, 260, false),
      loadTex('textures/asphalt_roughness.jpg', 2, 260, false),
      loadTex('textures/carbon_normal.jpg', 8, 8, false),
      loadTex('textures/carbon_roughness.jpg', 8, 8, false),
      loadTex('textures/grass_albedo.jpg', 64, 64, true),
      loadTex('textures/gravel_albedo.jpg', 4, 240, true),
      loadHdri('hdri/sky_day.hdr'),
      loadHdri('hdri/sky_night.hdr'),
    ]);
  } finally {
    dracoLoader.dispose();
    dracoDisposed = true;
  }

  let carModel = null;
  let carModelIsV14Glb = false;
  if (v14CarScene) {
    glbMergeStats = optimizeCarGlbPrototype(v14CarScene);
    carModel = v14CarScene;
    carModelIsV14Glb = true;
  } else if (legacyCarScene) {
    const box = new THREE.Box3().setFromObject(legacyCarScene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const scale = 5.6 / Math.max(size.x, size.z, 0.001);
    legacyCarScene.scale.setScalar(scale);
    legacyCarScene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    carModel = new THREE.Group();
    carModel.add(legacyCarScene);
  }

  const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() || 8;
  const asphaltProc = createAsphaltTextures(maxAniso);
  const carbonProc = createCarbonTextures();
  const roomEnv = new RoomEnvironment();
  const fallbackEnvMap = pmrem.fromScene(roomEnv, 0.04).texture;
  roomEnv.dispose();

  const materials = {
    asphalt: new THREE.MeshStandardMaterial({
      map: asphaltAlbedo || asphaltProc.map,
      normalMap: asphaltNormal || asphaltProc.normalMap,
      normalScale: new THREE.Vector2(0.68, 0.68),
      roughnessMap: asphaltRoughness || asphaltProc.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    carbon: new THREE.MeshStandardMaterial({
      map: carbonProc.map,
      normalMap: carbonNormal || carbonProc.normalMap,
      roughnessMap: carbonRoughness || null,
      roughness: 0.44,
      metalness: 0.16,
      envMapIntensity: 1.15,
    }),
    curb: new THREE.MeshStandardMaterial({
      map: createCurbTexture(),
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    curbBrazil: new THREE.MeshStandardMaterial({
      map: createBrazilCurbTexture(),
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    gravel: new THREE.MeshStandardMaterial({
      map: gravelAlbedo || createGravelTexture(),
      roughness: 0.96,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
    grass: new THREE.MeshStandardMaterial({
      map: grassAlbedo || createGrassTexture(),
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
    }),
    grandstand: new THREE.MeshStandardMaterial({
      map: createGrandstandTexture(),
      roughness: 0.88,
      metalness: 0.04,
    }),
    blobShadow: new THREE.MeshBasicMaterial({
      map: createBlobShadowTexture(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  };

  return {
    carModel,
    carModelIsV14Glb,
    glbMergeStats,
    dracoDisposed,
    wheelModel,
    hdriDay,
    hdriNight,
    fallbackEnvMap,
    materials,
    loadedExternal,
    pmrem,
  };
}
