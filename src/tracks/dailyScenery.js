import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hashString, mulberry32 } from './dailyTrackGen.js';

export function getDailyCoastalSeaX(track) {
  return track.bounds.maxX + 115;
}

function createCitySkylineTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 256);

  // Roof/slab band at top (mapped to +Y/-Y caps)
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 16);

  const rows = 12;
  const cols = 8;
  const cellH = (256 - 16) / rows;
  const cellW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const y0 = 16 + r * cellH;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, y0, 256, 3);
    for (let c = 0; c < cols; c++) {
      const x0 = c * cellW + 4;
      const hash = ((r * 31 + c * 17) * 73) & 255;
      if (hash > 72) {
        ctx.fillStyle = hash > 215 ? '#fde68a' : hash > 150 ? '#bae6fd' : '#38bdf8';
      } else {
        ctx.fillStyle = '#172554';
      }
      ctx.fillRect(x0, y0 + 4, cellW - 8, cellH - 7);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTowerUnitBox() {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0); // Base at y = 0, top at y = 1
  const uv = geo.attributes.uv;
  // Map +Y (8..11) and -Y (12..15) caps to dark roof strip at top of canvas (v ~ 0.97)
  for (let i = 8; i < 16; i++) {
    uv.setXY(i, 0.1, 0.97);
  }
  const scaleSide = (start, repU, repV) => {
    for (let i = start; i < start + 4; i++) {
      uv.setXY(i, uv.getX(i) * repU, Math.min(0.92, uv.getY(i) * repV));
    }
  };
  scaleSide(0, 2, 3);
  scaleSide(4, 2, 3);
  scaleSide(16, 2, 3);
  scaleSide(20, 2, 3);
  uv.needsUpdate = true;
  return geo;
}

function buildPalmGeometries(paintGeoVertexColor, tmpCol) {
  const trunkSegs = [];
  const segCount = 5;
  for (let s = 0; s < segCount; s++) {
    const t0 = s / segCount;
    const t1 = (s + 1) / segCount;
    const h = 1.45;
    const rBot = 0.32 * (1 - t0 * 0.48);
    const rTop = 0.32 * (1 - t1 * 0.48);
    const seg = new THREE.CylinderGeometry(rTop, rBot, h + 0.08, 6);
    const bend = t0 * t0 * 0.65;
    seg.rotateZ(-t0 * 0.14);
    seg.translate(bend, s * h + h * 0.5, 0);
    trunkSegs.push(paintGeoVertexColor(seg, s % 2 === 0 ? 0x6b4f35 : 0x5c432c, tmpCol));
    seg.dispose();
  }
  const trunkGeo = mergeGeometries(trunkSegs, false);
  trunkSegs.forEach((g) => g.dispose());

  const frondParts = [];
  const frondCount = 7;
  for (let f = 0; f < frondCount; f++) {
    const ang = (f / frondCount) * Math.PI * 2;
    const blade1 = new THREE.BoxGeometry(1.75, 0.08, 0.52);
    blade1.rotateZ(-0.22);
    blade1.translate(0.95, 0.18, 0);
    blade1.rotateY(ang);
    const blade2 = new THREE.BoxGeometry(1.55, 0.07, 0.38);
    blade2.rotateZ(-0.56);
    blade2.translate(2.3, -0.35, 0);
    blade2.rotateY(ang);
    const ni1 = blade1.index ? blade1.toNonIndexed() : blade1;
    const ni2 = blade2.index ? blade2.toNonIndexed() : blade2;
    if (ni1.attributes.uv) ni1.deleteAttribute('uv');
    if (ni2.attributes.uv) ni2.deleteAttribute('uv');
    frondParts.push(ni1, ni2);
    if (ni1 !== blade1) blade1.dispose();
    if (ni2 !== blade2) blade2.dispose();
  }
  const frondGeo = mergeGeometries(frondParts, false);
  frondParts.forEach((g) => g.dispose());
  frondGeo.translate(0.65, 7.25, 0);

  return { trunkGeo, frondGeo };
}

export function buildDailyScenery(group, track, placedBounds, helpers) {
  const {
    makeObb,
    obbIntersectsObb,
    obbOverlapsTrack,
    isObbClearOfList,
    paintGeoVertexColor,
    createSignTexture,
    sampleTerrainY,
    applyFakeSss,
    sunDirUniform,
    detailObjects,
    buildingNightMats,
    rcObbGs,
  } = helpers;

  const biome = track.dailyBiome || 'alpine';
  const isDailyStreet = track.type === 'street';
  const defaultMinCenter = isDailyStreet ? 17 : 26;
  const defaultWallMargin = isDailyStreet ? 2.6 : 4.5;
  const defaultObbTrackMargin = isDailyStreet ? 2.2 : 4.0;
  const rng = mulberry32(hashString(`${track.dailySeed || 'daily'}:${biome}:${track.dailyStyle || 'gp'}:scenery`));
  const n = track.samples;
  const pitPts = track.pitPoints || [];
  const pitHalfW = (track.pitRange?.width || 13) * 0.5;
  const coastalSeaX = getDailyCoastalSeaX(track);

  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3(1, 1, 1);
  const yAxis = new THREE.Vector3(0, 1, 0);

  // Strict safety check: >= minCenterDist (17m street / 26m circuit) AND >= wBound + radius + wallMargin on every road & Pit Lane point
  function isSafeFromRoadAndPit(x, z, radius = 2.0, minCenterDist = defaultMinCenter, wallMargin = defaultWallMargin) {
    if (biome === 'coastal' && x > coastalSeaX - 18 - radius) return false;
    const minC = minCenterDist + radius * 0.35;
    const minC2 = minC * minC;
    for (let i = 0; i < n; i++) {
      const p = track.points[i];
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minC2) return false;
      const s = i / n;
      const wBound = Math.max(track.getLeftWallBound(s), track.getRightWallBound(s));
      const req = wBound + radius + wallMargin;
      if (d2 < req * req) return false;
    }
    const pReq = Math.max(minCenterDist, pitHalfW + radius + (isDailyStreet ? 4.5 : 7.5));
    const pReq2 = pReq * pReq;
    for (let i = 0; i < pitPts.length; i++) {
      const pp = pitPts[i];
      const dx = x - pp.x;
      const dz = z - pp.z;
      if (dx * dx + dz * dz < pReq2) return false;
    }
    return true;
  }

  function isObbSafeAll(obb, trackMargin = defaultObbTrackMargin) {
    if (obbOverlapsTrack(obb, track, trackMargin)) return false;
    if (placedBounds.garage && obbIntersectsObb(obb, placedBounds.garage, isDailyStreet ? 2.8 : 4.0)) return false;
    if (rcObbGs && obbIntersectsObb(obb, rcObbGs, isDailyStreet ? 2.8 : 4.0)) return false;
    const pad = isDailyStreet ? 2.2 : 3.5;
    if (!isObbClearOfList(obb, placedBounds.grandstands, pad)) return false;
    if (!isObbClearOfList(obb, placedBounds.landmarks, pad)) return false;
    if (!isObbClearOfList(obb, placedBounds.buildings, pad)) return false;
    return true;
  }

  // Find clean straight sample indices outside Pit corridor for overhead bridges/arches
  function findStraightBridgeSpots(maxCount = 2) {
    const spots = [];
    const candidates = [0.22, 0.31, 0.42, 0.53, 0.64, 0.75, 0.84];
    for (const baseS of candidates) {
      let bestIdx = -1;
      let bestCurv = 0.0028;
      for (let sh = -10; sh <= 10; sh += 2) {
        const idx = (Math.floor(baseS * n) + sh + n) % n;
        const s = idx / n;
        if (s < 0.14 || s > 0.91 || track.isInPitRange(s)) continue;
        const c =
          Math.abs(track.curvatures[idx]) +
          Math.abs(track.curvatures[(idx + 4) % n]) * 0.5 +
          Math.abs(track.curvatures[(idx - 4 + n) % n]) * 0.5;
        if (c < bestCurv) {
          bestCurv = c;
          bestIdx = idx;
        }
      }
      if (bestIdx < 0) continue;
      if (spots.some((prevIdx) => Math.min(Math.abs(bestIdx - prevIdx), n - Math.abs(bestIdx - prevIdx)) < n * 0.16)) {
        continue;
      }

      const bs = bestIdx / n;
      const bp = track.points[bestIdx];
      const br = track.rights[bestIdx];
      const bt = track.tangents[bestIdx];
      const byaw = Math.atan2(-bt.x, -bt.z);
      // Piers strictly outside outer barriers
      const minPierOff = isDailyStreet ? 14.5 : 23.5;
      const wallPad = isDailyStreet ? 3.2 : 4.2;
      const lOff = Math.max(minPierOff, track.getLeftWallBound(bs) + wallPad);
      const rOff = Math.max(minPierOff, track.getRightWallBound(bs) + wallPad);
      const lx = bp.x - br.x * lOff;
      const lz = bp.z - br.z * lOff;
      const rx = bp.x + br.x * rOff;
      const rz = bp.z + br.z * rOff;

      const lObb = makeObb(lx, lz, 2.2, 2.4, byaw);
      const rObb = makeObb(rx, rz, 2.2, 2.4, byaw);
      if (!isObbSafeAll(lObb, isDailyStreet ? 2.0 : 3.0) || !isObbSafeAll(rObb, isDailyStreet ? 2.0 : 3.0)) continue;
      if (
        !isSafeFromRoadAndPit(lx, lz, 1.8, isDailyStreet ? 14.0 : 22.0, isDailyStreet ? 2.4 : 2.8) ||
        !isSafeFromRoadAndPit(rx, rz, 1.8, isDailyStreet ? 14.0 : 22.0, isDailyStreet ? 2.4 : 2.8)
      ) {
        continue;
      }

      const lTerrY = sampleTerrainY(lx, lz);
      const rTerrY = sampleTerrainY(rx, rz);
      lObb.baseY = lTerrY - 3.2;
      lObb.terrainY = lTerrY;
      rObb.baseY = rTerrY - 3.2;
      rObb.terrainY = rTerrY;
      placedBounds.landmarks.push(lObb, rObb);

      spots.push({
        idx: bestIdx,
        bs,
        bp,
        br,
        bt,
        byaw,
        lOff,
        rOff,
        lx,
        lz,
        rx,
        rz,
        lTerrY,
        rTerrY,
      });
      if (spots.length >= maxCount) break;
    }
    return spots;
  }

  const pushPainted = (arr, geo, hex, worldMat4 = null) => {
    if (worldMat4) geo.applyMatrix4(worldMat4);
    const painted = paintGeoVertexColor(geo, hex, tmpCol);
    if (painted !== geo) geo.dispose();
    arr.push(painted);
  };

  let ferrisRotMesh = null;
  let desertLedMat = null;

  // =========================================================================
  // BIOME 1: ALPINE VALLEY (Steel Arch Bridge + Control Chalet + Chalets + Pines)
  // =========================================================================
  if (biome === 'alpine') {
    const staticParts = [];
    const bridgeSpots = findStraightBridgeSpots(1);

    if (bridgeSpots.length > 0) {
      const sp = bridgeSpots[0];
      const deckClearY = sp.bp.y + 9.2; // >= 8.5m overhead clearance
      const span = sp.lOff + sp.rOff;
      const midLat = (sp.rOff - sp.lOff) * 0.5;
      const mx = sp.bp.x + sp.br.x * midLat;
      const mz = sp.bp.z + sp.br.z * midLat;

      // Grounded left & right concrete/stone bridge abutments down to sampleTerrainY - 3.2m
      for (const pier of [
        { x: sp.lx, z: sp.lz, ty: sp.lTerrY },
        { x: sp.rx, z: sp.rz, ty: sp.rTerrY },
      ]) {
        const botY = Math.min(pier.ty - 3.2, sp.bp.y - 3.2);
        const h = Math.max(6, deckClearY + 1.2 - botY);
        pos.set(pier.x, botY + h * 0.5, pier.z);
        quat.setFromAxisAngle(yAxis, sp.byaw);
        mat4.compose(pos, quat, scl);
        pushPainted(staticParts, new THREE.BoxGeometry(3.6, h, 4.2), 0x475569, mat4);
      }

      pos.set(mx, deckClearY, mz);
      quat.setFromAxisAngle(yAxis, sp.byaw);
      mat4.compose(pos, quat, scl);

      // Steel deck truss (bottom at deckClearY = bp.y + 9.2m)
      const deck = new THREE.BoxGeometry(span + 2.4, 0.9, 3.6);
      deck.translate(0, 0.45, 0);
      pushPainted(staticParts, deck, 0x1e293b, mat4);

      // Parabolic twin steel arch ribs + vertical suspender cables
      const archSegs = 10;
      const archRise = 8.4;
      for (const zOff of [-1.45, 1.45]) {
        for (let a = 0; a < archSegs; a++) {
          const t0 = a / archSegs;
          const t1 = (a + 1) / archSegs;
          const x0 = (t0 - 0.5) * span;
          const x1 = (t1 - 0.5) * span;
          const y0 = 0.8 + Math.sin(t0 * Math.PI) * archRise;
          const y1 = 0.8 + Math.sin(t1 * Math.PI) * archRise;
          const segL = Math.hypot(x1 - x0, y1 - y0);
          const rib = new THREE.BoxGeometry(segL + 0.25, 0.55, 0.52);
          rib.rotateZ(Math.atan2(y1 - y0, x1 - x0));
          rib.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, zOff);
          pushPainted(staticParts, rib, 0xe10600, mat4);

          if (a > 0) {
            const hangerH = Math.max(0.5, y0 - 0.8);
            const hanger = new THREE.BoxGeometry(0.16, hangerH, 0.16);
            hanger.translate(x0, 0.8 + hangerH * 0.5, zOff);
            pushPainted(staticParts, hanger, 0xcbd5e1, mat4);
          }
        }
      }

      // Bridge overhead signboard (1 DC)
      const signGeo = new THREE.BoxGeometry(Math.min(22, span * 0.48), 1.85, 3.85);
      signGeo.translate(0, 1.35, 0);
      signGeo.applyMatrix4(mat4);
      const signTex = createSignTexture('ALPINE VALLEY GP', '#0f172a', '#f8fafc', '#e10600', 26);
      group.add(new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ map: signTex })));
    }

    // Timber & Glass Alpine Control Lodge overlooking a corner (>= 32m from centerline)
    for (const sTry of [0.16, 0.36, 0.58, 0.78]) {
      const idx = Math.floor(sTry * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const yaw = Math.atan2(t.x, t.z);
      let placedLodge = false;
      for (const side of [1, -1]) {
        const off = Math.max(34, (side > 0 ? track.getRightWallBound(sTry) : track.getLeftWallBound(sTry)) + 14);
        const lx = p.x + r.x * side * off;
        const lz = p.z + r.z * side * off;
        if (!isSafeFromRoadAndPit(lx, lz, 9.5, 32, 8)) continue;
        const obb = makeObb(lx, lz, 8.0, 9.5, yaw);
        if (!isObbSafeAll(obb, 5.0)) continue;
        const ty = sampleTerrainY(lx, lz);
        obb.baseY = ty - 3.2;
        obb.terrainY = ty;
        placedBounds.landmarks.push(obb);

        pos.set(lx, ty, lz);
        quat.setFromAxisAngle(yAxis, side > 0 ? yaw : yaw + Math.PI);
        mat4.compose(pos, quat, scl);

        const plinth = new THREE.BoxGeometry(14.0, 6.2, 16.5);
        plinth.translate(0, -0.1, 0); // -3.2m to +3.0m
        pushPainted(staticParts, plinth, 0x64748b, mat4);

        const timberCore = new THREE.BoxGeometry(12.4, 6.8, 15.0);
        timberCore.translate(0, 6.4, 0);
        pushPainted(staticParts, timberCore, 0x7c4a27, mat4);

        const glassDeck = new THREE.BoxGeometry(13.6, 3.6, 16.0);
        glassDeck.translate(0, 11.6, 0);
        pushPainted(staticParts, glassDeck, 0x38bdf8, mat4);

        const roof = new THREE.ConeGeometry(12.2, 4.8, 4);
        roof.rotateY(Math.PI / 4);
        roof.translate(0, 15.8, 0);
        pushPainted(staticParts, roof, 0x334155, mat4);

        placedLodge = true;
        break;
      }
      if (placedLodge) break;
    }

    // Steep-Roof Alpine Chalets around outer hillsides (street mode: tighter street-aligned alpine village corridor)
    let chaletsPlaced = 0;
    const maxChalets = isDailyStreet ? 24 : 12;
    const chaletAttempts = isDailyStreet ? 64 : 32;
    for (let i = 0; i < chaletAttempts && chaletsPlaced < maxChalets; i++) {
      const s = ((i + 0.35) / chaletAttempts) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      const off = isDailyStreet
        ? Math.max(17, bound + 7.2 + 2.8 + (i % 3) * 5.5)
        : Math.max(40, bound + 24 + (i % 4) * 14);
      const cx = p.x + r.x * side * off;
      const cz = p.z + r.z * side * off;
      const cyaw = isDailyStreet ? Math.atan2(t.x, t.z) : rng() * Math.PI * 2;
      if (!isSafeFromRoadAndPit(cx, cz, isDailyStreet ? 7.0 : 8.5, isDailyStreet ? 17 : 38, isDailyStreet ? 2.6 : 10)) continue;
      const obb = makeObb(cx, cz, 6.4, 7.2, cyaw);
      if (!isObbSafeAll(obb, isDailyStreet ? 2.2 : 6.0)) continue;
      const ty = sampleTerrainY(cx, cz);
      obb.baseY = ty - 3.0;
      obb.terrainY = ty;
      placedBounds.buildings.push(obb);
      chaletsPlaced++;

      pos.set(cx, ty, cz);
      quat.setFromAxisAngle(yAxis, cyaw);
      mat4.compose(pos, quat, scl);

      const stoneBase = new THREE.BoxGeometry(10.8, 4.6, 12.6);
      stoneBase.translate(0, -0.7, 0); // -3.0m to +1.6m
      pushPainted(staticParts, stoneBase, 0x64748b, mat4);

      const walls = new THREE.BoxGeometry(10.2, 5.4, 12.0);
      walls.translate(0, 4.3, 0);
      pushPainted(staticParts, walls, i % 2 === 0 ? 0x854d27 : 0xe2dcd0, mat4);

      const gableRoof = new THREE.ConeGeometry(9.6, 4.6, 4);
      gableRoof.rotateY(Math.PI / 4);
      gableRoof.translate(0, 9.3, 0);
      pushPainted(staticParts, gableRoof, i % 3 === 0 ? 0x7f1d1d : 0x334155, mat4);
    }

    if (staticParts.length > 0) {
      const merged = mergeGeometries(staticParts, false);
      staticParts.forEach((g) => g.dispose());
      group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.18 })));
    }

    // Alpine Pine / Spruce Forest (2 InstancedMesh DCs, grounded at sampleTerrainY - 0.30)
    const pines = [];
    for (let i = 0; i < 150 && pines.length < 110; i++) {
      const s = ((i * 0.618034) % 1 + 1) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const sc = 0.85 + (i % 5) * 0.16;
      const rad = 3.2 * sc;
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      for (let k = 0; k < 3; k++) {
        const off = isDailyStreet
          ? Math.max(17, bound + rad + 2.8) + (i % 5) * 7.5 + k * 10
          : Math.max(28, bound + 12) + (i % 6) * 9 + k * 12;
        const tx = p.x + r.x * side * off;
        const tz = p.z + r.z * side * off;
        if (!isSafeFromRoadAndPit(tx, tz, rad, defaultMinCenter, defaultWallMargin)) continue;
        const tObb = makeObb(tx, tz, rad, rad, 0);
        if (!isObbSafeAll(tObb, isDailyStreet ? 2.0 : 3.0)) continue;
        const ty = sampleTerrainY(tx, tz);
        pines.push({ x: tx, y: ty - 0.3, z: tz, sc, rot: i * 1.3 });
        placedBounds.trees.push({ x: tx, z: tz, radius: rad, baseY: ty - 0.3, terrainY: ty });
        break;
      }
    }

    if (pines.length > 0) {
      const trGeo = new THREE.CylinderGeometry(0.28, 0.46, 4.2, 6);
      trGeo.translate(0, 2.1, 0);
      const trunkInst = new THREE.InstancedMesh(
        trGeo,
        new THREE.MeshStandardMaterial({ color: 0x4a3728, roughness: 0.94 }),
        pines.length
      );
      trunkInst.frustumCulled = false;

      const c1 = new THREE.ConeGeometry(3.2, 4.8, 7);
      c1.translate(0, 5.2, 0);
      const c2 = new THREE.ConeGeometry(2.5, 4.2, 7);
      c2.translate(0, 7.8, 0);
      const c3 = new THREE.ConeGeometry(1.7, 3.4, 7);
      c3.translate(0, 10.1, 0);
      const pineCrownGeo = mergeGeometries([c1, c2, c3], false);
      c1.dispose();
      c2.dispose();
      c3.dispose();

      const pineMat = applyFakeSss(
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.02 }),
        sunDirUniform,
        0xa7f3d0,
        0.22
      );
      const crownInst = new THREE.InstancedMesh(pineCrownGeo, pineMat, pines.length);
      crownInst.frustumCulled = false;
      const palette = [0x1b4332, 0x234e38, 0x2d6a4f, 0x1e3f2f];

      pines.forEach((pt, idx) => {
        dummy.position.set(pt.x, pt.y, pt.z);
        dummy.rotation.set(0, pt.rot, 0);
        dummy.scale.setScalar(pt.sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        crownInst.setMatrixAt(idx, dummy.matrix);
        tmpCol.setHex(palette[idx % palette.length]);
        crownInst.setColorAt(idx, tmpCol);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
      group.add(trunkInst, crownInst);
      detailObjects.push(trunkInst, crownInst);
    }
  }

  // =========================================================================
  // BIOME 2: DESERT NIGHT GP (Ferris Wheel + Illuminated Hotel Tower + VIP Tents + Oasis Palms)
  // =========================================================================
  else if (biome === 'desert') {
    const staticParts = [];
    const ledParts = [];

    // 1. Giant Ferris Wheel in largest open space (>= 48m from track & Pit)
    let fwSpot = null;
    for (const fs of [0.24, 0.44, 0.62, 0.80, 0.14]) {
      const idx = Math.floor(fs * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const yaw = Math.atan2(t.x, t.z);
      for (const side of [-1, 1]) {
        const bound = side > 0 ? track.getRightWallBound(fs) : track.getLeftWallBound(fs);
        for (let k = 0; k < 4; k++) {
          const off = Math.max(52, bound + 34) + k * 16;
          const fx = p.x + r.x * side * off;
          const fz = p.z + r.z * side * off;
          if (!isSafeFromRoadAndPit(fx, fz, 21, 46, 14)) continue;
          const obb = makeObb(fx, fz, 11, 21, yaw);
          if (!isObbSafeAll(obb, 10.0)) continue;
          const ty = sampleTerrainY(fx, fz);
          obb.baseY = ty - 3.6;
          obb.terrainY = ty;
          placedBounds.landmarks.push(obb);
          fwSpot = { fx, fz, ty, yaw };
          break;
        }
        if (fwSpot) break;
      }
      if (fwSpot) break;
    }

    if (fwSpot) {
      const hubY = 26.5;
      const wheelR = 19.5;
      pos.set(fwSpot.fx, fwSpot.ty, fwSpot.fz);
      quat.setFromAxisAngle(yAxis, fwSpot.yaw);
      mat4.compose(pos, quat, scl);

      // Grounded A-frame legs extending down to ty - 3.6m
      for (const sx of [-4.4, 4.4]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.BoxGeometry(1.05, 32.5, 1.05);
          leg.rotateX(sz * 0.34);
          leg.translate(sx, hubY * 0.5 - 1.8, sz * 5.6);
          pushPainted(staticParts, leg, 0xe2e8f0, mat4);
        }
      }
      const plinth = new THREE.BoxGeometry(12.0, 4.2, 18.0);
      plinth.translate(0, -1.6, 0); // -3.7m to +0.5m
      pushPainted(staticParts, plinth, 0x475569, mat4);

      const axle = new THREE.CylinderGeometry(0.95, 0.95, 10.2, 8);
      axle.rotateZ(Math.PI / 2);
      axle.translate(0, hubY, 0);
      pushPainted(staticParts, axle, 0xf59e0b, mat4);

      // LED glow ring on Ferris support hub
      const hubGlow = new THREE.TorusGeometry(4.2, 0.38, 6, 20);
      hubGlow.rotateY(Math.PI / 2);
      hubGlow.translate(2.5, hubY, 0);
      hubGlow.applyMatrix4(mat4);
      const hubGlowNi = hubGlow.index ? hubGlow.toNonIndexed() : hubGlow;
      if (hubGlowNi.attributes.uv) hubGlowNi.deleteAttribute('uv');
      ledParts.push(hubGlowNi);
      if (hubGlowNi !== hubGlow) hubGlow.dispose();

      // Rotating Ferris Wheel mesh (1 DC)
      const rotParts = [];
      for (const rx of [-2.1, 2.1]) {
        const rim = new THREE.TorusGeometry(wheelR, 0.45, 6, 28);
        rim.rotateY(Math.PI / 2);
        rim.translate(rx, 0, 0);
        pushPainted(rotParts, rim, 0xf8fafc);
      }
      const cabPalette = [0x38bdf8, 0xf59e0b, 0xec4899, 0x22c55e, 0xe10600, 0xa855f7];
      const cabCount = 16;
      for (let c = 0; c < cabCount; c++) {
        const ang = (c / cabCount) * Math.PI * 2;
        if (c < cabCount / 2) {
          const spoke = new THREE.BoxGeometry(0.3, wheelR * 2, 0.3);
          spoke.rotateX(ang);
          pushPainted(rotParts, spoke, 0x94a3b8);
        }
        const cab = new THREE.BoxGeometry(3.6, 2.3, 2.1);
        cab.translate(0, Math.sin(ang) * wheelR, Math.cos(ang) * wheelR);
        pushPainted(rotParts, cab, cabPalette[c % cabPalette.length]);
      }
      ferrisRotMesh = new THREE.Mesh(
        mergeGeometries(rotParts, false),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.32, emissive: 0x1e293b, emissiveIntensity: 0.25 })
      );
      rotParts.forEach((g) => g.dispose());
      ferrisRotMesh.position.set(fwSpot.fx, fwSpot.ty + hubY, fwSpot.fz);
      ferrisRotMesh.rotation.y = fwSpot.yaw;
      group.add(ferrisRotMesh);
    }

    // 2. Iconic Sakhir / Yas Marina Illuminated Hotel Tower (>= 40m from track & Pit)
    let hotelPlaced = false;
    for (const hs of [0.52, 0.34, 0.72, 0.16]) {
      const idx = Math.floor(hs * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const yaw = Math.atan2(t.x, t.z);
      for (const side of [1, -1]) {
        const bound = side > 0 ? track.getRightWallBound(hs) : track.getLeftWallBound(hs);
        const off = Math.max(44, bound + 26);
        const hx = p.x + r.x * side * off;
        const hz = p.z + r.z * side * off;
        if (!isSafeFromRoadAndPit(hx, hz, 16, 40, 12)) continue;
        const obb = makeObb(hx, hz, 13, 16, yaw);
        if (!isObbSafeAll(obb, 8.0)) continue;
        const ty = sampleTerrainY(hx, hz);
        obb.baseY = ty - 3.6;
        obb.terrainY = ty;
        placedBounds.landmarks.push(obb);

        pos.set(hx, ty, hz);
        quat.setFromAxisAngle(yAxis, yaw);
        mat4.compose(pos, quat, scl);

        const podium = new THREE.BoxGeometry(22, 7.6, 28);
        podium.translate(0, 0.2, 0); // -3.6m to +4.0m
        pushPainted(staticParts, podium, 0xd6c3a5, mat4);

        const towerCore = new THREE.BoxGeometry(14.5, 42, 20.5);
        towerCore.translate(0, 25, 0); // +4.0m to +46.0m
        pushPainted(staticParts, towerCore, 0x0f2942, mat4);

        const crown = new THREE.CylinderGeometry(8.5, 10.5, 5.5, 8);
        crown.translate(0, 48.5, 0);
        pushPainted(staticParts, crown, 0xe2e8f0, mat4);

        // Color-shifting horizontal LED light bands wrapping the hotel facade & crown
        for (let lv = 0; lv < 7; lv++) {
          const ly = 8.5 + lv * 5.8;
          const band = new THREE.BoxGeometry(15.2, 0.65, 21.2);
          band.translate(0, ly, 0);
          band.applyMatrix4(mat4);
          const ni = band.index ? band.toNonIndexed() : band;
          if (ni.attributes.uv) ni.deleteAttribute('uv');
          ledParts.push(ni);
          if (ni !== band) band.dispose();
        }
        const haloCrown = new THREE.TorusGeometry(9.6, 0.45, 6, 16);
        haloCrown.rotateX(Math.PI / 2);
        haloCrown.translate(0, 51.2, 0);
        haloCrown.applyMatrix4(mat4);
        const hNi = haloCrown.index ? haloCrown.toNonIndexed() : haloCrown;
        if (hNi.attributes.uv) hNi.deleteAttribute('uv');
        ledParts.push(hNi);
        if (hNi !== haloCrown) haloCrown.dispose();

        hotelPlaced = true;
        break;
      }
      if (hotelPlaced) break;
    }

    // 3. Cluster of White Domed VIP Desert Tents / Street Pavilions
    let tents = 0;
    const maxTents = isDailyStreet ? 16 : 7;
    const tentAttempts = isDailyStreet ? 48 : 24;
    for (let i = 0; i < tentAttempts && tents < maxTents; i++) {
      const s = ((0.08 + i * (0.9 / tentAttempts)) % 1 + 1) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const yaw = Math.atan2(t.x, t.z);
      const side = i % 2 === 0 ? 1 : -1;
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      const off = isDailyStreet
        ? Math.max(17, bound + 7.4 + 2.8 + (i % 3) * 6)
        : Math.max(34, bound + 18 + (i % 3) * 10);
      const vx = p.x + r.x * side * off;
      const vz = p.z + r.z * side * off;
      if (!isSafeFromRoadAndPit(vx, vz, isDailyStreet ? 7.2 : 8.5, isDailyStreet ? 17 : 32, isDailyStreet ? 2.6 : 8)) continue;
      const obb = makeObb(vx, vz, 7.0, 7.0, yaw);
      if (!isObbSafeAll(obb, isDailyStreet ? 2.2 : 5.0)) continue;
      const ty = sampleTerrainY(vx, vz);
      obb.baseY = ty - 2.8;
      obb.terrainY = ty;
      placedBounds.landmarks.push(obb);
      tents++;

      pos.set(vx, ty, vz);
      quat.setFromAxisAngle(yAxis, yaw);
      mat4.compose(pos, quat, scl);

      const deck = new THREE.BoxGeometry(12.5, 3.6, 12.5);
      deck.translate(0, -1.0, 0); // -2.8m to +0.8m
      pushPainted(staticParts, deck, 0xc2a882, mat4);

      const wall = new THREE.CylinderGeometry(5.6, 5.8, 3.6, 8);
      wall.translate(0, 2.6, 0);
      pushPainted(staticParts, wall, 0xf8fafc, mat4);

      const dome = new THREE.ConeGeometry(6.6, 3.8, 8);
      dome.translate(0, 6.2, 0);
      pushPainted(staticParts, dome, 0xffffff, mat4);
    }

    // 4. Sculpted Red Sandstone Buttes in outer desert (>= 80m from track)
    let buttes = 0;
    for (let i = 0; i < 16 && buttes < 5; i++) {
      const s = (i / 16 + 0.03) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const bx = p.x + r.x * side * (115 + (i % 4) * 35);
      const bz = p.z + r.z * side * (115 + (i % 4) * 35);
      if (!isSafeFromRoadAndPit(bx, bz, 28, 85, 35)) continue;
      const ty = sampleTerrainY(bx, bz);
      pos.set(bx, ty - 4.0, bz);
      quat.setFromAxisAngle(yAxis, i * 0.9);
      mat4.compose(pos, quat, scl);
      const mesa = new THREE.CylinderGeometry(14 + (i % 3) * 4, 24 + (i % 3) * 5, 22 + (i % 3) * 6, 7);
      mesa.translate(0, 11, 0);
      pushPainted(staticParts, mesa, 0xa86c43, mat4);
      buttes++;
    }

    if (staticParts.length > 0) {
      const merged = mergeGeometries(staticParts, false);
      staticParts.forEach((g) => g.dispose());
      group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.2 })));
    }

    if (ledParts.length > 0) {
      const ledMerged = mergeGeometries(ledParts, false);
      ledParts.forEach((g) => g.dispose());
      desertLedMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      group.add(new THREE.Mesh(ledMerged, desertLedMat));
    }

    // Desert Oasis Date Palms (2 InstancedMesh DCs, grounded at sampleTerrainY - 0.28)
    const palms = [];
    for (let i = 0; i < 110 && palms.length < 68; i++) {
      const s = ((i * 0.618034) % 1 + 1) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const sc = 0.86 + (i % 4) * 0.14;
      const rad = 3.0 * sc;
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      const off = isDailyStreet
        ? Math.max(17, bound + rad + 2.8) + (i % 5) * 7.5
        : Math.max(28, bound + 12) + (i % 5) * 10;
      const px = p.x + r.x * side * off;
      const pz = p.z + r.z * side * off;
      if (!isSafeFromRoadAndPit(px, pz, rad, defaultMinCenter, defaultWallMargin)) continue;
      const pObb = makeObb(px, pz, rad, rad, 0);
      if (!isObbSafeAll(pObb, isDailyStreet ? 2.0 : 3.0)) continue;
      const ty = sampleTerrainY(px, pz);
      palms.push({ x: px, y: ty - 0.28, z: pz, sc, rot: i * 1.7 });
      placedBounds.trees.push({ x: px, z: pz, radius: rad, baseY: ty - 0.28, terrainY: ty });
    }

    if (palms.length > 0) {
      const { trunkGeo, frondGeo } = buildPalmGeometries(paintGeoVertexColor, tmpCol);
      const trunkInst = new THREE.InstancedMesh(
        trunkGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }),
        palms.length
      );
      trunkInst.frustumCulled = false;
      const frondMat = applyFakeSss(
        new THREE.MeshStandardMaterial({ color: 0x3f7036, roughness: 0.84, metalness: 0.02 }),
        sunDirUniform,
        0xd9f99d,
        0.28
      );
      const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palms.length);
      frondInst.frustumCulled = false;

      palms.forEach((pl, idx) => {
        dummy.position.set(pl.x, pl.y, pl.z);
        dummy.rotation.set(0, pl.rot, 0);
        dummy.scale.setScalar(pl.sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        frondInst.setMatrixAt(idx, dummy.matrix);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      frondInst.instanceMatrix.needsUpdate = true;
      group.add(trunkInst, frondInst);
      detailObjects.push(trunkInst, frondInst);
    }
  }

  // =========================================================================
  // BIOME 3: COASTAL GP (Distant Ocean + Yachts + Modern Arch + Coastal Palms)
  // =========================================================================
  else if (biome === 'coastal') {
    // 1. Distant Azure Ocean strictly outside track bounding box (x >= coastalSeaX - 4, 1 DC)
    const seaWidth = 1700;
    const seaLen = Math.max(2800, track.bounds.maxZ - track.bounds.minZ + 1600);
    const midZ = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
    const seaGeo = new THREE.PlaneGeometry(seaWidth, seaLen);
    seaGeo.rotateX(-Math.PI / 2);
    seaGeo.translate(coastalSeaX - 4 + seaWidth * 0.5, -1.8, midZ);
    const seaMesh = new THREE.Mesh(
      seaGeo,
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2, metalness: 0.22 })
    );
    seaMesh.name = 'daily_coastal_ocean';
    group.add(seaMesh);

    const staticParts = [];

    // 2. Modern Cantilevered White Arch Gateway across a straight
    const bridgeSpots = findStraightBridgeSpots(1);
    if (bridgeSpots.length > 0) {
      const sp = bridgeSpots[0];
      const deckClearY = sp.bp.y + 9.0;
      const span = sp.lOff + sp.rOff;
      const midLat = (sp.rOff - sp.lOff) * 0.5;
      const mx = sp.bp.x + sp.br.x * midLat;
      const mz = sp.bp.z + sp.br.z * midLat;

      for (const pier of [
        { x: sp.lx, z: sp.lz, ty: sp.lTerrY },
        { x: sp.rx, z: sp.rz, ty: sp.rTerrY },
      ]) {
        const botY = Math.min(pier.ty - 3.2, sp.bp.y - 3.2);
        const h = Math.max(6, deckClearY + 1.4 - botY);
        pos.set(pier.x, botY + h * 0.5, pier.z);
        quat.setFromAxisAngle(yAxis, sp.byaw);
        mat4.compose(pos, quat, scl);
        pushPainted(staticParts, new THREE.BoxGeometry(3.4, h, 3.8), 0xf8fafc, mat4);
      }

      pos.set(mx, deckClearY, mz);
      quat.setFromAxisAngle(yAxis, sp.byaw);
      mat4.compose(pos, quat, scl);

      const sleekBeam = new THREE.BoxGeometry(span + 2.6, 0.85, 3.2);
      sleekBeam.translate(0, 0.45, 0);
      pushPainted(staticParts, sleekBeam, 0xf8fafc, mat4);

      const archSegs = 10;
      for (let a = 0; a < archSegs; a++) {
        const t0 = a / archSegs;
        const t1 = (a + 1) / archSegs;
        const x0 = (t0 - 0.5) * span;
        const x1 = (t1 - 0.5) * span;
        const y0 = 0.7 + Math.sin(t0 * Math.PI) * 7.2;
        const y1 = 0.7 + Math.sin(t1 * Math.PI) * 7.2;
        const segL = Math.hypot(x1 - x0, y1 - y0);
        const arch = new THREE.BoxGeometry(segL + 0.25, 0.62, 1.4);
        arch.rotateZ(Math.atan2(y1 - y0, x1 - x0));
        arch.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0);
        pushPainted(staticParts, arch, a % 2 === 0 ? 0xf8fafc : 0x0ea5e9, mat4);
      }

      const signGeo = new THREE.BoxGeometry(Math.min(22, span * 0.48), 1.8, 3.5);
      signGeo.translate(0, 1.35, 0);
      signGeo.applyMatrix4(mat4);
      const signTex = createSignTexture('COASTAL RIVIERA GP', '#0c4a6e', '#f8fafc', '#38bdf8', 25);
      group.add(new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ map: signTex })));
    }

    // 3. Coastal Lighthouse & Seaside Resort Villas (grounded to sampleTerrainY - 3.0m)
    const lhX = coastalSeaX - 42;
    const lhZ = midZ;
    if (isSafeFromRoadAndPit(lhX, lhZ, 8, 34, 8)) {
      const lhObb = makeObb(lhX, lhZ, 6.5, 6.5, 0);
      if (isObbSafeAll(lhObb, 5.0)) {
        const ty = sampleTerrainY(lhX, lhZ);
        lhObb.baseY = ty - 3.0;
        lhObb.terrainY = ty;
        placedBounds.landmarks.push(lhObb);

        pos.set(lhX, ty, lhZ);
        quat.identity();
        mat4.compose(pos, quat, scl);

        const base = new THREE.BoxGeometry(10, 4.6, 10);
        base.translate(0, -0.7, 0);
        pushPainted(staticParts, base, 0x64748b, mat4);

        const shaft1 = new THREE.CylinderGeometry(3.2, 4.2, 14, 10);
        shaft1.translate(0, 8.5, 0);
        pushPainted(staticParts, shaft1, 0xf8fafc, mat4);

        const stripe = new THREE.CylinderGeometry(2.9, 3.25, 5, 10);
        stripe.translate(0, 18.0, 0);
        pushPainted(staticParts, stripe, 0xe10600, mat4);

        const lantern = new THREE.CylinderGeometry(2.6, 2.6, 3.4, 10);
        lantern.translate(0, 22.2, 0);
        pushPainted(staticParts, lantern, 0xfef08a, mat4);
      }
    }

    let villas = 0;
    const maxVillas = isDailyStreet ? 26 : 8;
    const villaAttempts = isDailyStreet ? 68 : 24;
    const streetPalette = [0xf8fafc, 0xfef3c7, 0xfde68a, 0xfed7aa, 0xe2e8f0];
    for (let i = 0; i < villaAttempts && villas < maxVillas; i++) {
      const s = ((i * (0.94 / villaAttempts) + 0.05) % 1 + 1) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const side = i % 2 === 0 ? -1 : 1;
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      const off = isDailyStreet
        ? Math.max(17, bound + 7.0 + 2.8 + (i % 3) * 5.2)
        : Math.max(36, bound + 20 + (i % 3) * 12);
      const vx = p.x + r.x * side * off;
      const vz = p.z + r.z * side * off;
      const vyaw = isDailyStreet ? Math.atan2(t.x, t.z) : i * 0.7;
      if (!isSafeFromRoadAndPit(vx, vz, isDailyStreet ? 7.0 : 8.5, isDailyStreet ? 17 : 34, isDailyStreet ? 2.6 : 8)) continue;
      const obb = makeObb(vx, vz, 6.2, 7.2, vyaw);
      if (!isObbSafeAll(obb, isDailyStreet ? 2.2 : 5.0)) continue;
      const ty = sampleTerrainY(vx, vz);
      obb.baseY = ty - 3.0;
      obb.terrainY = ty;
      placedBounds.buildings.push(obb);
      villas++;

      pos.set(vx, ty, vz);
      quat.setFromAxisAngle(yAxis, vyaw);
      mat4.compose(pos, quat, scl);

      const plinth = new THREE.BoxGeometry(11.4, 4.4, 13.4);
      plinth.translate(0, -0.8, 0);
      pushPainted(staticParts, plinth, 0xcbd5e1, mat4);

      const bodyH = isDailyStreet ? 8.4 + (i % 4) * 3.6 : 6.4;
      const body = new THREE.BoxGeometry(10.8, bodyH, 12.8);
      body.translate(0, 1.4 + bodyH * 0.5, 0);
      pushPainted(staticParts, body, isDailyStreet ? streetPalette[i % streetPalette.length] : 0xf8fafc, mat4);

      const roof = new THREE.ConeGeometry(9.6, 3.2, 4);
      roof.rotateY(Math.PI / 4);
      roof.translate(0, 1.4 + bodyH + 1.6, 0);
      pushPainted(staticParts, roof, i % 2 === 0 ? 0xea580c : 0x0284c7, mat4);
    }

    // 4. 6 Offshore Superyachts moored on open sea (x > coastalSeaX + 60, y = -1.8m)
    for (let yIdx = 0; yIdx < 6; yIdx++) {
      const yx = coastalSeaX + 65 + (yIdx % 2) * 58;
      const yz = midZ - 420 + yIdx * 168;
      const yyaw = (yIdx % 2 === 0 ? 0.08 : -0.06);
      pos.set(yx, -1.85, yz);
      quat.setFromAxisAngle(yAxis, yyaw);
      mat4.compose(pos, quat, scl);

      const hull = new THREE.BoxGeometry(8.2, 2.6, 26.0);
      hull.translate(0, 1.2, 0);
      pushPainted(staticParts, hull, 0xf8fafc, mat4);

      const bow = new THREE.ConeGeometry(5.8, 8.5, 4);
      bow.rotateY(Math.PI / 4);
      bow.rotateX(-Math.PI / 2);
      bow.scale(1, 0.45, 1);
      bow.translate(0, 1.25, -17.0);
      pushPainted(staticParts, bow, 0xf8fafc, mat4);

      const cabin = new THREE.BoxGeometry(6.4, 2.4, 16.0);
      cabin.translate(0, 3.6, 1.5);
      pushPainted(staticParts, cabin, 0x0f172a, mat4);

      const topDeck = new THREE.BoxGeometry(5.2, 1.6, 10.5);
      topDeck.translate(0, 5.5, 2.6);
      pushPainted(staticParts, topDeck, 0xf8fafc, mat4);
    }

    if (staticParts.length > 0) {
      const merged = mergeGeometries(staticParts, false);
      staticParts.forEach((g) => g.dispose());
      group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.2 })));
    }

    // 5. Coastal Palm Avenue (2 InstancedMesh DCs, grounded at sampleTerrainY - 0.26 + SSS)
    const palms = [];
    for (let i = 0; i < 140 && palms.length < 92; i++) {
      const s = ((i * 0.618034) % 1 + 1) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const sc = 0.88 + (i % 4) * 0.14;
      const rad = 3.0 * sc;
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      const off = isDailyStreet
        ? Math.max(17, bound + rad + 2.8) + (i % 5) * 6.5
        : Math.max(27, bound + 10) + (i % 5) * 8.5;
      const px = p.x + r.x * side * off;
      const pz = p.z + r.z * side * off;
      if (!isSafeFromRoadAndPit(px, pz, rad, defaultMinCenter, defaultWallMargin)) continue;
      const pObb = makeObb(px, pz, rad, rad, 0);
      if (!isObbSafeAll(pObb, isDailyStreet ? 2.0 : 3.0)) continue;
      const ty = sampleTerrainY(px, pz);
      palms.push({ x: px, y: ty - 0.26, z: pz, sc, rot: i * 1.9 });
      placedBounds.trees.push({ x: px, z: pz, radius: rad, baseY: ty - 0.26, terrainY: ty });
    }

    if (palms.length > 0) {
      const { trunkGeo, frondGeo } = buildPalmGeometries(paintGeoVertexColor, tmpCol);
      const trunkInst = new THREE.InstancedMesh(
        trunkGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
        palms.length
      );
      trunkInst.frustumCulled = false;
      const frondMat = applyFakeSss(
        new THREE.MeshStandardMaterial({ color: 0x2f7a3e, roughness: 0.8, metalness: 0.02 }),
        sunDirUniform,
        0xbef264,
        0.3
      );
      const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palms.length);
      frondInst.frustumCulled = false;

      palms.forEach((pl, idx) => {
        dummy.position.set(pl.x, pl.y, pl.z);
        dummy.rotation.set(0, pl.rot, 0);
        dummy.scale.setScalar(pl.sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        frondInst.setMatrixAt(idx, dummy.matrix);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      frondInst.instanceMatrix.needsUpdate = true;
      group.add(trunkInst, frondInst);
      detailObjects.push(trunkInst, frondInst);
    }
  }

  // =========================================================================
  // BIOME 4: CITY PARK GP (Skyline High-Rises + 2 Neon Light-Arch Bridges + Urban Trees)
  // =========================================================================
  else {
    const staticParts = [];
    const neonParts = [];

    // 1. Two Singapore/Vegas-Style Light-Arch Bridges across straights
    const bridgeSpots = findStraightBridgeSpots(2);
    bridgeSpots.forEach((sp, bIdx) => {
      const deckClearY = sp.bp.y + 9.0;
      const span = sp.lOff + sp.rOff;
      const midLat = (sp.rOff - sp.lOff) * 0.5;
      const mx = sp.bp.x + sp.br.x * midLat;
      const mz = sp.bp.z + sp.br.z * midLat;

      for (const pier of [
        { x: sp.lx, z: sp.lz, ty: sp.lTerrY },
        { x: sp.rx, z: sp.rz, ty: sp.rTerrY },
      ]) {
        const botY = Math.min(pier.ty - 3.2, sp.bp.y - 3.2);
        const h = Math.max(6, deckClearY + 1.6 - botY);
        pos.set(pier.x, botY + h * 0.5, pier.z);
        quat.setFromAxisAngle(yAxis, sp.byaw);
        mat4.compose(pos, quat, scl);
        pushPainted(staticParts, new THREE.BoxGeometry(3.2, h, 3.6), 0x0f172a, mat4);
      }

      pos.set(mx, deckClearY, mz);
      quat.setFromAxisAngle(yAxis, sp.byaw);
      mat4.compose(pos, quat, scl);

      const portalBeam = new THREE.BoxGeometry(span + 2.4, 1.1, 2.8);
      portalBeam.translate(0, 0.55, 0);
      pushPainted(staticParts, portalBeam, 0x0f172a, mat4);

      const archSegs = 10;
      const neonHex = bIdx % 2 === 0 ? 0x00e5ff : 0xf43f5e;
      for (let a = 0; a < archSegs; a++) {
        const t0 = a / archSegs;
        const t1 = (a + 1) / archSegs;
        const x0 = (t0 - 0.5) * span;
        const x1 = (t1 - 0.5) * span;
        const y0 = 0.9 + Math.sin(t0 * Math.PI) * 6.8;
        const y1 = 0.9 + Math.sin(t1 * Math.PI) * 6.8;
        const segL = Math.hypot(x1 - x0, y1 - y0);
        const ang = Math.atan2(y1 - y0, x1 - x0);

        const frame = new THREE.BoxGeometry(segL + 0.2, 0.55, 1.6);
        frame.rotateZ(ang);
        frame.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0);
        pushPainted(staticParts, frame, 0x1e293b, mat4);

        const tube = new THREE.BoxGeometry(segL + 0.25, 0.36, 1.85);
        tube.rotateZ(ang);
        tube.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.35, 0);
        pushPainted(neonParts, tube, neonHex, mat4);
      }

      const underStrip = new THREE.BoxGeometry(span - 0.8, 0.28, 3.05);
      underStrip.translate(0, 0.15, 0);
      pushPainted(neonParts, underStrip, bIdx % 2 === 0 ? 0xec4899 : 0x38bdf8, mat4);
    });

    if (staticParts.length > 0) {
      const merged = mergeGeometries(staticParts, false);
      staticParts.forEach((g) => g.dispose());
      group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.55 })));
    }
    if (neonParts.length > 0) {
      const neonMerged = mergeGeometries(neonParts, false);
      neonParts.forEach((g) => g.dispose());
      group.add(new THREE.Mesh(neonMerged, new THREE.MeshBasicMaterial({ vertexColors: true })));
    }

    // 2. Skyline High-Rise Towers (1 InstancedMesh DC, base grounded at sampleTerrainY - 3.4m)
    const towers = [];
    const maxTowers = isDailyStreet ? 58 : 38;
    const towerAttempts = isDailyStreet ? 128 : 84;
    for (let i = 0; i < towerAttempts && towers.length < maxTowers; i++) {
      const s = ((i * 0.618034 + 0.04) % 1 + 1) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const yaw = Math.atan2(t.x, t.z) + (isDailyStreet ? 0 : ((i % 3) - 1) * 0.12);
      const side = i % 2 === 0 ? 1 : -1;
      const bw = isDailyStreet ? 13 + (i % 4) * 3.5 : 18 + (i % 4) * 5;
      const bd = isDailyStreet ? 15 + ((i + 2) % 4) * 4 : 18 + ((i + 2) % 4) * 5;
      const bh = isDailyStreet ? 32 + (i % 6) * 12 : 38 + (i % 6) * 14;
      const rad = Math.hypot(bw * 0.5, bd * 0.5);
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);

      for (let k = 0; k < 3; k++) {
        const off = isDailyStreet
          ? Math.max(17, bound + bw * 0.5 + 3.0) + k * 14 + (i % 3) * 5
          : Math.max(44, bound + rad + 14) + k * 24 + (i % 3) * 14;
        const bx = p.x + r.x * side * off;
        const bz = p.z + r.z * side * off;
        if (!isSafeFromRoadAndPit(bx, bz, isDailyStreet ? bw * 0.5 + 0.5 : rad, isDailyStreet ? 17 : 38, isDailyStreet ? 2.6 : 12)) continue;
        const obb = makeObb(bx, bz, bw * 0.5 + (isDailyStreet ? 0.8 : 1.5), bd * 0.5 + (isDailyStreet ? 0.8 : 1.5), yaw);
        if (!isObbSafeAll(obb, isDailyStreet ? 2.2 : 6.0)) continue;
        const ty = sampleTerrainY(bx, bz);
        obb.baseY = ty - 3.4;
        obb.terrainY = ty;
        placedBounds.buildings.push(obb);
        towers.push({ x: bx, baseY: ty - 3.4, z: bz, bw, bh: bh + 3.4, bd, yaw });
        break;
      }
    }

    if (towers.length > 0) {
      const towerTex = createCitySkylineTexture();
      const towerMat = new THREE.MeshStandardMaterial({
        map: towerTex,
        emissiveMap: towerTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.45,
        roughness: 0.32,
        metalness: 0.52,
      });
      if (buildingNightMats) buildingNightMats.push(towerMat);
      const unitBox = buildTowerUnitBox();
      const towerInst = new THREE.InstancedMesh(unitBox, towerMat, towers.length);
      towerInst.frustumCulled = false;
      const tints = [0xe2e8f0, 0xbae6fd, 0xcbd5e1, 0xfef3c7];

      towers.forEach((tw, idx) => {
        dummy.position.set(tw.x, tw.baseY, tw.z);
        dummy.rotation.set(0, tw.yaw, 0);
        dummy.scale.set(tw.bw, tw.bh, tw.bd);
        dummy.updateMatrix();
        towerInst.setMatrixAt(idx, dummy.matrix);
        tmpCol.setHex(tints[idx % tints.length]);
        towerInst.setColorAt(idx, tmpCol);
      });
      towerInst.instanceMatrix.needsUpdate = true;
      if (towerInst.instanceColor) towerInst.instanceColor.needsUpdate = true;
      group.add(towerInst);
    }

    // 3. Urban Park Broadleaf Trees (2 InstancedMesh DCs, grounded at sampleTerrainY - 0.28 + SSS)
    const trees = [];
    for (let i = 0; i < 130 && trees.length < 86; i++) {
      const s = ((i * 0.618034) % 1 + 1) % 1;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const sc = 0.8 + (i % 4) * 0.14;
      const rad = 3.0 * sc;
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      const off = isDailyStreet
        ? Math.max(17, bound + rad + 2.8) + (i % 4) * 6.5
        : Math.max(27, bound + 10) + (i % 4) * 8;
      const tx = p.x + r.x * side * off;
      const tz = p.z + r.z * side * off;
      if (!isSafeFromRoadAndPit(tx, tz, rad, defaultMinCenter, defaultWallMargin)) continue;
      const tObb = makeObb(tx, tz, rad, rad, 0);
      if (!isObbSafeAll(tObb, isDailyStreet ? 2.0 : 3.0)) continue;
      const ty = sampleTerrainY(tx, tz);
      trees.push({ x: tx, y: ty - 0.28, z: tz, sc, rot: i * 1.4 });
      placedBounds.trees.push({ x: tx, z: tz, radius: rad, baseY: ty - 0.28, terrainY: ty });
    }

    if (trees.length > 0) {
      const trGeo = new THREE.CylinderGeometry(0.32, 0.48, 4.2, 6);
      trGeo.translate(0, 2.1, 0);
      const trunkInst = new THREE.InstancedMesh(
        trGeo,
        new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.94 }),
        trees.length
      );
      trunkInst.frustumCulled = false;

      const c1 = new THREE.DodecahedronGeometry(2.7, 0);
      c1.scale(1.1, 0.88, 1.1);
      c1.translate(0, 5.2, 0);
      const c2 = new THREE.DodecahedronGeometry(2.0, 0);
      c2.translate(0.35, 7.1, -0.25);
      const crownGeo = mergeGeometries([c1, c2], false);
      c1.dispose();
      c2.dispose();

      const crownMat = applyFakeSss(
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }),
        sunDirUniform,
        0xd9f99d,
        0.26
      );
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, trees.length);
      crownInst.frustumCulled = false;
      const palette = [0x2d5a27, 0x3a6b33, 0x467a39, 0x31572c];

      trees.forEach((tr, idx) => {
        dummy.position.set(tr.x, tr.y, tr.z);
        dummy.rotation.set(0, tr.rot, 0);
        dummy.scale.setScalar(tr.sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        crownInst.setMatrixAt(idx, dummy.matrix);
        tmpCol.setHex(palette[idx % palette.length]);
        crownInst.setColorAt(idx, tmpCol);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
      group.add(trunkInst, crownInst);
      detailObjects.push(trunkInst, crownInst);
    }
  }

  return function updateDailyScenery(tSec, isDarkTheme) {
    if (ferrisRotMesh) {
      ferrisRotMesh.rotation.x = tSec * 0.14;
    }
    if (desertLedMat) {
      // Zero-allocation gentle hue cycle across cyan -> magenta -> gold
      const hue = ((0.52 + Math.sin(tSec * 0.35) * 0.36) % 1 + 1) % 1;
      desertLedMat.color.setHSL(hue, isDarkTheme ? 0.92 : 0.65, isDarkTheme ? 0.62 : 0.54);
    }
  };
}
