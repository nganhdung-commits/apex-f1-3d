import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// 1:1 FIA Interlagos reservoirs (X: -290..770, Z: -90..580)
const GUARAPIRANGA_LAKE = { cx: -430, cz: 560, rx: 215, rz: 215 };
const BILLINGS_LAKE = { cx: 920, cz: 540, rx: 215, rz: 215 };

export function isInterlagosLakePoint(x, z) {
  const gdx = (x - GUARAPIRANGA_LAKE.cx) / GUARAPIRANGA_LAKE.rx;
  const gdz = (z - GUARAPIRANGA_LAKE.cz) / GUARAPIRANGA_LAKE.rz;
  if (gdx * gdx + gdz * gdz <= 1.0) return true;
  const bdx = (x - BILLINGS_LAKE.cx) / BILLINGS_LAKE.rx;
  const bdz = (z - BILLINGS_LAKE.cz) / BILLINGS_LAKE.rz;
  return bdx * bdx + bdz * bdz <= 1.0;
}

function createBrazilBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#009739';
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = '#fedd00';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 54, 512, 10);
  ctx.fillStyle = '#002776';
  ctx.fillRect(190, 10, 132, 44);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('INTERLAGOS • SÃO PAULO GP', 256, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSaoPauloFacadeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  // Warm beige/terracotta plaster (tinted per-instance, NO blue glass)
  ctx.fillStyle = '#ece3d5';
  ctx.fillRect(0, 0, 256, 256);
  const floorH = 32;
  for (let r = 0; r < 8; r++) {
    const y = r * floorH;
    ctx.fillStyle = 'rgba(110, 92, 74, 0.22)';
    ctx.fillRect(0, y + floorH - 3, 256, 3);
    for (let c = 0; c < 4; c++) {
      const x = 14 + c * 62;
      ctx.fillStyle = '#3c3631';
      ctx.fillRect(x, y + 6, 38, 17);
      ctx.fillStyle = 'rgba(245, 238, 224, 0.72)';
      ctx.fillRect(x - 3, y + 19, 44, 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGravelTrapTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d4be94';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 640; i++) {
    const h1 = Math.sin(i * 19.31) * 43758.5453;
    const h2 = Math.sin(i * 73.17 + 2.1) * 21943.3127;
    const x = Math.floor((h1 - Math.floor(h1)) * 128);
    const y = Math.floor((h2 - Math.floor(h2)) * 128);
    ctx.fillStyle = i % 3 === 0 ? '#e7d7b6' : i % 3 === 1 ? '#b89f74' : '#9f875e';
    ctx.fillRect(x, y, 2, 2);
  }
  for (let r = 0; r < 128; r += 8) {
    ctx.fillStyle = 'rgba(130, 108, 74, 0.16)';
    ctx.fillRect(0, r, 128, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildInterlagosScenery(group, track, placedBounds, helpers) {
  const {
    makeObb,
    obbOverlapsTrack,
    isObbClearOfList,
    isClearOfTrack,
    isGrandstandBackClear,
    paintGeoVertexColor,
    sampleTerrainY,
    applyFakeSss,
    sunDirUniform,
    detailObjects,
    rcObbGs,
  } = helpers;

  const n = track.samples;
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3(1, 1, 1);
  const yAxis = new THREE.Vector3(0, 1, 0);

  // 1. Two Reservoirs: Guarapiranga (SW) & Billings (SE) at y = -2.2m (below ~1.8m bowl floor, 1 draw call)
  const lakeParts = [];
  for (const lk of [GUARAPIRANGA_LAKE, BILLINGS_LAKE]) {
    const cGeo = new THREE.CircleGeometry(1, 32);
    cGeo.rotateX(-Math.PI / 2);
    cGeo.scale(lk.rx, 1, lk.rz);
    cGeo.translate(lk.cx, -2.2, lk.cz);
    const ni = cGeo.index ? cGeo.toNonIndexed() : cGeo;
    if (ni !== cGeo) cGeo.dispose();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    lakeParts.push(ni);
  }
  const lakesGeo = mergeGeometries(lakeParts, false);
  lakeParts.forEach((g) => g.dispose());
  const lakesMesh = new THREE.Mesh(
    lakesGeo,
    new THREE.MeshStandardMaterial({
      color: 0x164e63,
      roughness: 0.24,
      metalness: 0.16,
    })
  );
  lakesMesh.name = 'interlagos_reservoirs';
  group.add(lakesMesh);

  // 1B. Distinct Bright Gravel Traps outside T4 Descida do Lago & T12 Junção hugging slope + banking (1 merged draw call)
  {
    const gravelDefs = [
      { startS: 0.303, endS: 0.345, side: 1 }, // Outside T4 Descida do Lago
      { startS: 0.731, endS: 0.768, side: 1 }, // Outside T12 Junção
    ];
    const gPos = [];
    const gUv = [];
    const gIdx = [];
    let vBase = 0;

    for (const gd of gravelDefs) {
      const iStart = Math.floor(gd.startS * n);
      const iEnd = Math.ceil(gd.endS * n);
      const count = Math.max(4, iEnd - iStart);
      let accLen = 0;
      for (let k = 0; k <= count; k++) {
        const idx = (iStart + k) % n;
        const s = idx / n;
        const t = k / count;
        const taper = Math.min(1, Math.min(t / 0.16, (1 - t) / 0.16));
        const p = track.points[idx];
        const r = track.rights[idx];
        const hw = track.getTrackHalfWidth(s);
        const wallB = gd.side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
        const inAbs = hw + 1.26;
        const maxOut = Math.max(inAbs + 0.8, wallB - 0.35);
        const outAbs = inAbs + (maxOut - inAbs) * (0.35 + 0.65 * taper);
        const latA = gd.side > 0 ? inAbs : -outAbs;
        const latB = gd.side > 0 ? outAbs : -inAbs;
        const yA = p.y + (track.getBankOffsetY?.(s, latA) || 0) + 0.095;
        const yB = p.y + (track.getBankOffsetY?.(s, latB) || 0) + 0.095;
        if (k > 0) {
          const prevP = track.points[(idx - 1 + n) % n];
          accLen += Math.hypot(p.x - prevP.x, p.z - prevP.z);
        }
        gPos.push(
          p.x + r.x * latA, yA, p.z + r.z * latA,
          p.x + r.x * latB, yB, p.z + r.z * latB
        );
        gUv.push(0, accLen * 0.14, Math.max(1, (outAbs - inAbs) * 0.18), accLen * 0.14);
        if (k < count) {
          const a = vBase + k * 2;
          gIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      vBase += (count + 1) * 2;
    }

    if (gPos.length > 0) {
      const gravelGeo = new THREE.BufferGeometry();
      gravelGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
      gravelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUv, 2));
      gravelGeo.setIndex(gIdx);
      gravelGeo.computeVertexNormals();
      const gravelMesh = new THREE.Mesh(
        gravelGeo,
        new THREE.MeshStandardMaterial({
          map: createGravelTrapTexture(),
          roughness: 0.96,
          metalness: 0.0,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      gravelMesh.name = 'interlagos_gravel_traps';
      gravelMesh.receiveShadow = true;
      group.add(gravelMesh);
    }
  }

  // 2. Iconic White Tensile-Roof Interlagos Grandstands (Sector A / G / M) + Sausage Kerbs + Overtrack Footbridges
  const gsTiers = 9;
  const gsStepH = 0.54;
  const gsStepD = 0.88;
  const gsBaseH = 1.65;
  const gsPlinth = 3.8;
  const gsTotalD = gsTiers * gsStepD + 1.4;
  const gsHalfD = gsTotalD * 0.5;
  const gsTopY = gsBaseH + gsTiers * gsStepH;
  const gsRoofY = gsTopY + 3.6;

  const targetStands = [
    { baseS: 0.896, prefSide: 1 }, // Sector A (Subida dos Boxes)
    { baseS: 0.932, prefSide: 1 }, // Arquibancadas
    { baseS: 0.968, prefSide: 1 }, // Sector M (Main Straight North)
    { baseS: 0.025, prefSide: 1 }, // Main Straight towards Senna S
    { baseS: 0.212, prefSide: 1 }, // Sector G (Reta Oposta)
  ];
  const tensileStands = [];

  for (const ts of targetStands) {
    let placed = null;
    for (const sShift of [0, 0.015, -0.015, 0.03, -0.03]) {
      const s = (ts.baseS + sShift + 1) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const yaw = Math.atan2(t.x, t.z);
      for (const L of [74, 58]) {
        const side = ts.prefSide;
        const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
        const faceYaw = side > 0 ? yaw : yaw + Math.PI;
        for (let stepIdx = 0; stepIdx <= 5; stepIdx++) {
          const off = Math.max(24, bound + gsHalfD + 5.2) + stepIdx * 4.8;
          const gx = p.x + r.x * side * off;
          const gz = p.z + r.z * side * off;
          if (isInterlagosLakePoint(gx, gz)) continue;
          const terrY = sampleTerrainY ? sampleTerrainY(gx, gz) : p.y - 0.8;
          if (Math.abs(terrY - p.y) > 5.0) continue;
          const obb = makeObb(gx, gz, gsHalfD + 0.6, L * 0.5 + 0.6, faceYaw);
          if (obbOverlapsTrack(obb, track, 3.0)) continue;
          if (placedBounds.garage && helpers.obbIntersectsObb(obb, placedBounds.garage, 3.5)) continue;
          if (rcObbGs && helpers.obbIntersectsObb(obb, rcObbGs, 3.5)) continue;
          if (!isObbClearOfList(obb, placedBounds.grandstands, 3.5)) continue;
          if (!isGrandstandBackClear(gx, gz, faceYaw, gsHalfD, L, track, 26)) continue;
          const toX = p.x - gx;
          const toZ = p.z - gz;
          const toLen = Math.hypot(toX, toZ) || 1;
          const dot = (Math.cos(faceYaw) * toX + -Math.sin(faceYaw) * toZ) / toLen;
          if (dot <= 0.7) continue;
          const standY = terrY;
          placed = {
            gx,
            gz,
            y: standY,
            faceYaw,
            L,
            obb: {
              ...obb,
              faceYaw,
              gsHalfD,
              L,
              trackPtX: p.x,
              trackPtZ: p.z,
              baseY: standY - gsPlinth,
              terrainY: terrY,
            },
          };
          break;
        }
        if (placed) break;
      }
      if (placed) break;
    }
    if (placed) {
      tensileStands.push(placed);
      placedBounds.grandstands.push(placed.obb);
    }
  }

  const concreteParts = [];
  const roofParts = [];
  const bannerParts = [];
  const fanMatrices = [];
  const fanColors = [];
  const fanPalette = [0x009739, 0xfedd00, 0x002776, 0xf8fafc, 0xe10600, 0x1e3a8a];

  for (let si = 0; si < tensileStands.length; si++) {
    const gs = tensileStands[si];
    pos.set(gs.gx, gs.y, gs.gz);
    quat.setFromAxisAngle(yAxis, gs.faceYaw);
    mat4.compose(pos, quat, scl);

    const base = new THREE.BoxGeometry(gsTotalD, gsBaseH + gsPlinth, gs.L);
    base.translate(0, (gsBaseH - gsPlinth) * 0.5, 0);
    base.applyMatrix4(mat4);
    concreteParts.push(paintGeoVertexColor(base, 0x64748b, tmpCol));
    base.dispose();

    for (let tier = 0; tier < gsTiers; tier++) {
      const tierD = gsTotalD - tier * gsStepD;
      const step = new THREE.BoxGeometry(tierD, gsStepH, gs.L);
      step.translate(-tier * gsStepD * 0.5, gsBaseH + (tier + 0.5) * gsStepH, 0);
      step.applyMatrix4(mat4);
      concreteParts.push(paintGeoVertexColor(step, tier % 2 === 0 ? 0x475569 : 0x3f4c5d, tmpCol));
      step.dispose();

      const seatX = gsHalfD - (tier + 0.5) * gsStepD;
      const seatY = gsBaseH + (tier + 1) * gsStepH + 0.35;
      for (let z = -gs.L * 0.44; z <= gs.L * 0.44; z += 2.2) {
        if ((tier + Math.round(z)) % 7 === 0) continue;
        const v = new THREE.Vector3(seatX, seatY, z).applyMatrix4(mat4);
        fanMatrices.push({ x: v.x, y: v.y, z: v.z, yaw: gs.faceYaw });
        fanColors.push(fanPalette[Math.abs(si * 5 + tier * 3 + Math.round(z)) % fanPalette.length]);
      }
    }

    const rear = new THREE.BoxGeometry(0.55, gsTopY + 1.4, gs.L);
    rear.translate(-gsHalfD + 0.25, (gsTopY + 1.4) * 0.5, 0);
    rear.applyMatrix4(mat4);
    concreteParts.push(paintGeoVertexColor(rear, 0xcbd5e1, tmpCol));
    rear.dispose();

    const bays = Math.max(4, Math.round(gs.L / 14));
    for (let b = 0; b <= bays; b++) {
      const bz = -gs.L * 0.48 + (b / bays) * (gs.L * 0.96);
      const legBack = new THREE.BoxGeometry(0.42, gsRoofY + 0.6, 0.42);
      legBack.translate(-gsHalfD + 0.9, (gsRoofY + 0.6) * 0.5, bz);
      legBack.applyMatrix4(mat4);
      concreteParts.push(paintGeoVertexColor(legBack, 0xe2e8f0, tmpCol));
      legBack.dispose();

      const diag = new THREE.BoxGeometry(0.32, gsTotalD * 1.08, 0.32);
      diag.rotateZ(1.36);
      diag.translate(0.4, gsRoofY - 0.1, bz);
      diag.applyMatrix4(mat4);
      concreteParts.push(paintGeoVertexColor(diag, 0xf1f5f9, tmpCol));
      diag.dispose();

      if (b < bays) {
        const segL = (gs.L * 0.96) / bays;
        const roofBay = new THREE.BoxGeometry(gsTotalD + 2.4, 0.36, segL + 0.25);
        roofBay.rotateZ(0.11);
        roofBay.translate(0.7, gsRoofY + 0.35 + (b % 2 === 0 ? 0.25 : 0), bz + segL * 0.5);
        roofBay.applyMatrix4(mat4);
        roofParts.push(paintGeoVertexColor(roofBay, 0xf8fafc, tmpCol));
        roofBay.dispose();
      }
    }

    const ban = new THREE.PlaneGeometry(gs.L - 0.4, 1.3);
    ban.rotateY(Math.PI / 2);
    ban.translate(gsHalfD + 0.08, gsBaseH * 0.52, 0);
    ban.applyMatrix4(mat4);
    bannerParts.push(ban);
  }

  // 2B. Brazil Green-Yellow-White Sausage Kerbs (~0.10m height, merged into concreteParts = 0 extra DCs)
  {
    const sausageZones = [
      { startS: 0.072, endS: 0.083, side: -1 }, // T1 Senna S inside left apex
      { startS: 0.091, endS: 0.102, side: 1 },  // T2 Senna S inside right apex
      { startS: 0.553, endS: 0.566, side: -1 }, // T8 Pinheirinho inside left apex
    ];
    const sPalette = [0x009739, 0xfedd00, 0xf8fafc];
    const skEuler = new THREE.Euler(0, 0, 0, 'YXZ');

    for (const sz of sausageZones) {
      const i0 = Math.floor(sz.startS * n);
      const i1 = Math.ceil(sz.endS * n);
      const segs = Math.max(4, i1 - i0);
      for (let k = 0; k < segs; k++) {
        const idxA = (i0 + k) % n;
        const idxB = (i0 + k + 1) % n;
        const sMid = ((idxA + 0.5) / n) % 1;
        const pA = track.points[idxA];
        const pB = track.points[idxB];
        const rMid = track.rights[idxA];
        const tMid = track.tangents[idxA];
        const hw = track.getTrackHalfWidth(sMid);
        const lat = sz.side * (hw + 0.62);
        const mx = (pA.x + pB.x) * 0.5 + rMid.x * lat;
        const mz = (pA.z + pB.z) * 0.5 + rMid.z * lat;
        const segLen = Math.max(1.2, Math.hypot(pB.x - pA.x, pB.z - pA.z) * 0.96);
        const frac = (k + 0.5) / segs;
        const taper = Math.min(1, Math.min(frac / 0.2, (1 - frac) / 0.2));
        const h = 0.03 + 0.07 * taper; // max height 0.10m
        const bankAng = track.getBankAngle?.(sMid) || 0;
        const surfY = (pA.y + pB.y) * 0.5 + (track.getBankOffsetY?.(sMid, lat) || 0) + 0.195;
        const roadSlope = Math.atan2(pB.y - pA.y, segLen);

        const skBox = new THREE.BoxGeometry(0.46, h, segLen);
        skEuler.set(roadSlope, Math.atan2(-tMid.x, -tMid.z), bankAng);
        quat.setFromEuler(skEuler);
        pos.set(mx, surfY + h * 0.5 - 0.01, mz);
        mat4.compose(pos, quat, scl);
        skBox.applyMatrix4(mat4);
        concreteParts.push(paintGeoVertexColor(skBox, sPalette[k % 3], tmpCol));
        skBox.dispose();
      }
    }
  }

  // 2C. Overtrack Footbridges / Sponsor Gantries at Reta Oposta & Subida dos Boxes (>= 7.4m clear height, 0 extra DCs)
  {
    const footbridgeNorms = [0.242, 0.875];
    for (const bs of footbridgeNorms) {
      if (track.isInPitRange(bs)) continue;
      const bIdx = Math.floor(bs * n) % n;
      const bp = track.points[bIdx];
      const br = track.rights[bIdx];
      const bt = track.tangents[bIdx];
      const byaw = Math.atan2(-bt.x, -bt.z);
      const maxSideWall = Math.max(track.getLeftWallBound(bs), track.getRightWallBound(bs));
      const lBound = maxSideWall + 4.6;
      const rBound = maxSideWall + 4.6;
      const lPierX = bp.x - br.x * lBound;
      const lPierZ = bp.z - br.z * lBound;
      const rPierX = bp.x + br.x * rBound;
      const rPierZ = bp.z + br.z * rBound;
      const lObb = makeObb(lPierX, lPierZ, 1.35, 1.45, byaw);
      const rObb = makeObb(rPierX, rPierZ, 1.35, 1.45, byaw);
      if (
        obbOverlapsTrack(lObb, track, 2.2) ||
        obbOverlapsTrack(rObb, track, 2.2) ||
        !isObbClearOfList(lObb, placedBounds.grandstands, 2.0) ||
        !isObbClearOfList(rObb, placedBounds.grandstands, 2.0) ||
        !isObbClearOfList(lObb, placedBounds.landmarks, 2.0) ||
        !isObbClearOfList(rObb, placedBounds.landmarks, 2.0)
      ) {
        continue;
      }

      const lTerrY = sampleTerrainY ? sampleTerrainY(lPierX, lPierZ) : bp.y - 1.0;
      const rTerrY = sampleTerrainY ? sampleTerrainY(rPierX, rPierZ) : bp.y - 1.0;
      const highEdgeY =
        bp.y +
        Math.max(
          0,
          track.getBankOffsetY?.(bs, -track.getTrackHalfWidth(bs)) || 0,
          track.getBankOffsetY?.(bs, track.getTrackHalfWidth(bs)) || 0
        ) +
        0.16;
      const deckBotY = highEdgeY + 7.4; // >= 6.5m vertical clearance
      const topBeamY = deckBotY + 2.35;
      const lBotY = Math.min(lTerrY, bp.y) - 2.6;
      const rBotY = Math.min(rTerrY, bp.y) - 2.6;

      placedBounds.landmarks.push(
        { ...lObb, baseY: lBotY, terrainY: lTerrY },
        { ...rObb, baseY: rBotY, terrainY: rTerrY }
      );

      const span = lBound + rBound;
      const midLat = (rBound - lBound) * 0.5;
      const mx = bp.x + br.x * midLat;
      const mz = bp.z + br.z * midLat;
      pos.set(mx, 0, mz);
      quat.setFromAxisAngle(yAxis, byaw);
      mat4.compose(pos, quat, scl);

      const pierSpecs = [
        { x: -span * 0.5, botY: lBotY },
        { x: span * 0.5, botY: rBotY },
      ];
      for (const ps of pierSpecs) {
        const pH = topBeamY + 0.4 - ps.botY;
        const pier = new THREE.BoxGeometry(1.25, pH, 2.2);
        pier.translate(ps.x, ps.botY + pH * 0.5, 0);
        pier.applyMatrix4(mat4);
        concreteParts.push(paintGeoVertexColor(pier, 0x334155, tmpCol));
        pier.dispose();

        const stairTower = new THREE.BoxGeometry(2.1, pH * 0.86, 2.6);
        stairTower.translate(ps.x + (ps.x < 0 ? -1.4 : 1.4), ps.botY + pH * 0.43, 0);
        stairTower.applyMatrix4(mat4);
        concreteParts.push(paintGeoVertexColor(stairTower, 0x475569, tmpCol));
        stairTower.dispose();
      }

      const walkway = new THREE.BoxGeometry(span + 1.6, 0.52, 2.4);
      walkway.translate(0, deckBotY + 0.26, 0);
      walkway.applyMatrix4(mat4);
      concreteParts.push(paintGeoVertexColor(walkway, 0x1e293b, tmpCol));
      walkway.dispose();

      const roofChord = new THREE.BoxGeometry(span + 1.6, 0.42, 2.5);
      roofChord.translate(0, topBeamY, 0);
      roofChord.applyMatrix4(mat4);
      concreteParts.push(paintGeoVertexColor(roofChord, 0xe2e8f0, tmpCol));
      roofChord.dispose();

      const frontBan = new THREE.PlaneGeometry(span - 0.8, 1.65);
      frontBan.translate(0, deckBotY + 1.35, 1.28);
      frontBan.applyMatrix4(mat4);
      bannerParts.push(frontBan);

      const backBan = new THREE.PlaneGeometry(span - 0.8, 1.65);
      backBan.rotateY(Math.PI);
      backBan.translate(0, deckBotY + 1.35, -1.28);
      backBan.applyMatrix4(mat4);
      bannerParts.push(backBan);
    }
  }

  if (concreteParts.length > 0) {
    const cGeo = mergeGeometries(concreteParts, false);
    concreteParts.forEach((g) => g.dispose());
    group.add(
      new THREE.Mesh(
        cGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.12 })
      )
    );
  }
  if (roofParts.length > 0) {
    const rGeo = mergeGeometries(roofParts, false);
    roofParts.forEach((g) => g.dispose());
    group.add(
      new THREE.Mesh(
        rGeo,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.62,
          metalness: 0.05,
          emissive: 0x334155,
          emissiveIntensity: 0.28,
        })
      )
    );
  }
  if (bannerParts.length > 0) {
    const bGeo = mergeGeometries(bannerParts, false);
    bannerParts.forEach((g) => g.dispose());
    group.add(
      new THREE.Mesh(
        bGeo,
        new THREE.MeshBasicMaterial({ map: createBrazilBannerTexture(), side: THREE.DoubleSide })
      )
    );
  }
  if (fanMatrices.length > 0) {
    const fanGeo = new THREE.BoxGeometry(0.42, 0.72, 0.44);
    const fanInst = new THREE.InstancedMesh(
      fanGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
      fanMatrices.length
    );
    fanInst.frustumCulled = false;
    fanMatrices.forEach((fm, i) => {
      dummy.position.set(fm.x, fm.y, fm.z);
      dummy.rotation.set(0, fm.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fanInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(fanColors[i]);
      fanInst.setColorAt(i, tmpCol);
    });
    fanInst.instanceMatrix.needsUpdate = true;
    if (fanInst.instanceColor) fanInst.instanceColor.needsUpdate = true;
    group.add(fanInst);
    detailObjects.push(fanInst);
  }

  // 3. Tropical Infield Palms & outer grassy hills (2 InstancedMesh draw calls)
  const palms = [];
  for (let i = 0; i < 200 && palms.length < 100; i++) {
    const h1 = Math.sin(i * 12.9898) * 43758.5453;
    const h2 = Math.sin(i * 78.233 + 1.4) * 24634.6345;
    const u = h1 - Math.floor(h1);
    const v = h2 - Math.floor(h2);
    const isInfield = i < 120;
    const tx = isInfield ? -220 + u * 900 : -580 + u * 1650;
    const tz = isInfield ? -30 + v * 540 : -240 + v * 980;
    if (isInterlagosLakePoint(tx, tz)) continue;
    const rad = 3.2;
    const tObb = makeObb(tx, tz, rad, rad, 0);
    if (
      !isClearOfTrack(tx, tz, rad, track, 8) ||
      !isObbClearOfList(tObb, placedBounds.grandstands, 3.0) ||
      !isObbClearOfList(tObb, placedBounds.landmarks, 3.0) ||
      (placedBounds.garage && helpers.obbIntersectsObb(tObb, placedBounds.garage, 4.0)) ||
      (rcObbGs && helpers.obbIntersectsObb(tObb, rcObbGs, 4.0))
    ) {
      continue;
    }
    const tTerrY = sampleTerrainY ? sampleTerrainY(tx, tz) : 6.25;
    const baseY = tTerrY - 0.35;
    palms.push({ tx, tz, y: baseY, sc: 0.85 + (i % 4) * 0.16 });
    placedBounds.trees.push({ x: tx, z: tz, radius: rad, baseY, terrainY: tTerrY });
  }
  if (palms.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 7.6, 5);
    const frondParts = [];
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const blade = new THREE.BoxGeometry(0.75, 0.14, 3.4);
      blade.translate(0, 0, 1.6);
      blade.rotateX(0.32);
      blade.rotateY(ang);
      frondParts.push(blade);
    }
    const frondGeo = mergeGeometries(frondParts, false);
    frondParts.forEach((g) => g.dispose());

    const trunkInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92 }),
      palms.length
    );
    trunkInst.frustumCulled = false;
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x2f6b2e, roughness: 0.86, side: THREE.DoubleSide });
    if (applyFakeSss && sunDirUniform) applyFakeSss(frondMat, sunDirUniform, 0xd9f99d, 0.26);
    const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palms.length);
    frondInst.frustumCulled = false;
    palms.forEach((pm, i) => {
      dummy.position.set(pm.tx, pm.y + 3.6 * pm.sc, pm.tz);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.scale.setScalar(pm.sc);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pm.tx, pm.y + 7.2 * pm.sc, pm.tz);
      dummy.updateMatrix();
      frondInst.setMatrixAt(i, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    frondInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst, frondInst);
    detailObjects.push(trunkInst, frondInst);
  }

  // 4. Distant São Paulo Residential Apartment Skyline (North arc Z < -260, X: -400..950, beige/terracotta)
  const spBldgs = [];
  for (let i = 0; i < 95 && spBldgs.length < 52; i++) {
    const u = ((i * 37) % 100) / 100;
    const bx = -400 + u * 1350;
    const bz = -275 - ((i * 19) % 190);
    if (isInterlagosLakePoint(bx, bz)) continue;
    const bw = 20 + (i % 4) * 5;
    const bd = 18 + ((i * 3) % 4) * 4;
    const bh = 28 + (i % 6) * 9.5;
    const obb = makeObb(bx, bz, bw * 0.5, bd * 0.5, 0);
    if (obbOverlapsTrack(obb, track, 110)) continue;
    if (!isObbClearOfList(obb, placedBounds.grandstands, 12)) continue;
    if (!isObbClearOfList(obb, placedBounds.buildings, 5.0)) continue;
    const bTerrY = sampleTerrainY ? sampleTerrainY(bx, bz) : 18;
    const baseY = bTerrY - 2.0;
    spBldgs.push({ bx, bz, y: baseY, bw, bd, bh, obb });
    placedBounds.buildings.push({ ...obb, baseY, terrainY: bTerrY });
  }
  if (spBldgs.length > 0) {
    const spTex = createSaoPauloFacadeTexture();
    const bInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ map: spTex, roughness: 0.86, metalness: 0.02 }),
      spBldgs.length
    );
    bInst.frustumCulled = false;
    const capInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.45, 3.2, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xa89b8b, roughness: 0.9 }),
      spBldgs.length
    );
    capInst.frustumCulled = false;
    const spPalette = [0xd6c7b2, 0xc9b59c, 0xb5654d, 0xe0d5c1];
    spBldgs.forEach((b, i) => {
      dummy.position.set(b.bx, b.y + b.bh * 0.5, b.bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.bw, b.bh, b.bd);
      dummy.updateMatrix();
      bInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(spPalette[i % spPalette.length]);
      bInst.setColorAt(i, tmpCol);

      dummy.position.set(b.bx, b.y + b.bh + 1.4, b.bz);
      dummy.scale.set(b.bw * 0.42, 1, b.bd * 0.42);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    });
    bInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    group.add(bInst, capInst);
  }

  // 5. Soft Distant Rolling Horizon Rim outside both reservoirs (1 draw call)
  const rimRad = 1280;
  const hGeo = new THREE.CylinderGeometry(rimRad * 0.96, rimRad * 1.15, 62, 48, 2, true);
  const posAttr = hGeo.attributes.position;
  const cols = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const ang = Math.atan2(vz, vx);
    const yNorm = Math.max(0, Math.min(1, (vy + 31) / 62));
    const wave = Math.sin(ang * 5 + 0.4) * 14 + Math.cos(ang * 8 - 1.1) * 8;
    posAttr.setXYZ(i, vx, yNorm * (62 + wave) - 4, vz);
    tmpCol.setRGB(0.24 + yNorm * 0.16, 0.36 + yNorm * 0.04, 0.19 + yNorm * 0.04);
    cols[i * 3] = tmpCol.r;
    cols[i * 3 + 1] = tmpCol.g;
    cols[i * 3 + 2] = tmpCol.b;
  }
  hGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  hGeo.computeVertexNormals();
  const rimMesh = new THREE.Mesh(
    hGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.02, side: THREE.DoubleSide })
  );
  rimMesh.position.set(240, 0, 245);
  group.add(rimMesh);
}
