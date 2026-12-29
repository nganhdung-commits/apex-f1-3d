import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const GUARAPIRANGA_LAKE = { cx: -830, cz: 180, rx: 122, rz: 148 };
const BILLINGS_LAKE = { cx: -330, cz: 675, rx: 160, rz: 122 };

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
      // Warm balcony parapet strip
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

export function buildInterlagosScenery(group, track, placedBounds, helpers) {
  const {
    makeObb,
    obbOverlapsTrack,
    isObbClearOfList,
    isClearOfTrack,
    isGrandstandBackClear,
    paintGeoVertexColor,
    detailObjects,
  } = helpers;

  const n = track.samples;
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3(1, 1, 1);
  const yAxis = new THREE.Vector3(0, 1, 0);

  // 1. Two Reservoirs: Guarapiranga (West) & Billings (SE) at y = -1.5m (1 draw call)
  const lakeParts = [];
  for (const lk of [GUARAPIRANGA_LAKE, BILLINGS_LAKE]) {
    const cGeo = new THREE.CircleGeometry(1, 32);
    cGeo.rotateX(-Math.PI / 2);
    cGeo.scale(lk.rx, 1, lk.rz);
    cGeo.translate(lk.cx, -1.5, lk.cz);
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

  // 2. Iconic White Tensile-Roof Interlagos Grandstands (Main Straight right + Senna S hill)
  const gsTiers = 9;
  const gsStepH = 0.54;
  const gsStepD = 0.88;
  const gsBaseH = 1.65;
  const gsTotalD = gsTiers * gsStepD + 1.4;
  const gsHalfD = gsTotalD * 0.5;
  const gsTopY = gsBaseH + gsTiers * gsStepH;
  const gsRoofY = gsTopY + 3.6;

  const targetStands = [
    { baseS: 0.965, prefSide: 1 },
    { baseS: 0.025, prefSide: 1 },
    { baseS: 0.085, prefSide: 1 },
    { baseS: 0.175, prefSide: 1 },
    { baseS: 0.225, prefSide: 1 },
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
          const off = bound + gsHalfD + 5.2 + stepIdx * 4.8;
          const gx = p.x + r.x * side * off;
          const gz = p.z + r.z * side * off;
          if (isInterlagosLakePoint(gx, gz)) continue;
          const obb = makeObb(gx, gz, gsHalfD + 0.6, L * 0.5 + 0.6, faceYaw);
          if (obbOverlapsTrack(obb, track, 3.0)) continue;
          if (placedBounds.garage && helpers.obbIntersectsObb(obb, placedBounds.garage, 3.5)) continue;
          if (!isObbClearOfList(obb, placedBounds.grandstands, 3.5)) continue;
          if (!isGrandstandBackClear(gx, gz, faceYaw, gsHalfD, L, track, 26)) continue;
          const toX = p.x - gx;
          const toZ = p.z - gz;
          const toLen = Math.hypot(toX, toZ) || 1;
          const dot = (Math.cos(faceYaw) * toX + -Math.sin(faceYaw) * toZ) / toLen;
          if (dot <= 0.7) continue;
          placed = {
            gx,
            gz,
            y: p.y,
            faceYaw,
            L,
            obb: { ...obb, faceYaw, gsHalfD, L, trackPtX: p.x, trackPtZ: p.z },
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

  if (tensileStands.length > 0) {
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

      // Base concrete plinth
      const base = new THREE.BoxGeometry(gsTotalD, gsBaseH, gs.L);
      base.translate(0, gsBaseH * 0.5, 0);
      base.applyMatrix4(mat4);
      concreteParts.push(paintGeoVertexColor(base, 0x64748b, tmpCol));
      base.dispose();

      // Stepped seating tiers facing local +X
      for (let tier = 0; tier < gsTiers; tier++) {
        const tierD = gsTotalD - tier * gsStepD;
        const step = new THREE.BoxGeometry(tierD, gsStepH, gs.L);
        step.translate(-tier * gsStepD * 0.5, gsBaseH + (tier + 0.5) * gsStepH, 0);
        step.applyMatrix4(mat4);
        concreteParts.push(paintGeoVertexColor(step, tier % 2 === 0 ? 0x475569 : 0x3f4c5d, tmpCol));
        step.dispose();

        // Populate Brazilian fan dots across tiers (every 2.1m)
        const seatX = gsHalfD - (tier + 0.5) * gsStepD;
        const seatY = gsBaseH + (tier + 1) * gsStepH + 0.35;
        for (let z = -gs.L * 0.44; z <= gs.L * 0.44; z += 2.2) {
          if ((tier + Math.round(z)) % 7 === 0) continue;
          const v = new THREE.Vector3(seatX, seatY, z).applyMatrix4(mat4);
          fanMatrices.push({ x: v.x, y: v.y, z: v.z, yaw: gs.faceYaw });
          fanColors.push(fanPalette[Math.abs(si * 5 + tier * 3 + Math.round(z)) % fanPalette.length]);
        }
      }

      // Rear wall + side walls
      const rear = new THREE.BoxGeometry(0.55, gsTopY + 1.4, gs.L);
      rear.translate(-gsHalfD + 0.25, (gsTopY + 1.4) * 0.5, 0);
      rear.applyMatrix4(mat4);
      concreteParts.push(paintGeoVertexColor(rear, 0xcbd5e1, tmpCol));
      rear.dispose();

      // White triangular steel A-frame trusses + scalloped tensile canopy roof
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

        // Scalloped white tensioned-fabric roof peak bay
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

      // Brazilian green-yellow-blue front fascia banner
      const ban = new THREE.PlaneGeometry(gs.L - 0.4, 1.3);
      ban.rotateY(Math.PI / 2);
      ban.translate(gsHalfD + 0.08, gsBaseH * 0.52, 0);
      ban.applyMatrix4(mat4);
      bannerParts.push(ban);
    }

    if (concreteParts.length > 0) {
      const cGeo = mergeGeometries(concreteParts, false);
      concreteParts.forEach((g) => g.dispose());
      group.add(
        new THREE.Mesh(
          cGeo,
          new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.12 })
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
          new THREE.MeshBasicMaterial({ map: createBrazilBannerTexture() })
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
  }

  // 3. Tropical Infield Palms & outer grassy hills (2 InstancedMesh draw calls)
  const palms = [];
  for (let i = 0; i < 190 && palms.length < 100; i++) {
    // Deterministic pseudo-random distribution across infield bowl and perimeter
    const h1 = Math.sin(i * 12.9898) * 43758.5453;
    const h2 = Math.sin(i * 78.233 + 1.4) * 24634.6345;
    const u = h1 - Math.floor(h1);
    const v = h2 - Math.floor(h2);
    const isInfield = i < 120;
    const tx = isInfield ? -560 + u * 450 : -920 + u * 1160;
    const tz = isInfield ? -380 + v * 820 : -680 + v * 1380;
    if (isInterlagosLakePoint(tx, tz)) continue;
    const rad = 3.2;
    const tObb = makeObb(tx, tz, rad, rad, 0);
    if (
      !isClearOfTrack(tx, tz, rad, track, 8) ||
      !isObbClearOfList(tObb, placedBounds.grandstands, 3.0) ||
      !isObbClearOfList(tObb, placedBounds.landmarks, 3.0) ||
      (placedBounds.garage && helpers.obbIntersectsObb(tObb, placedBounds.garage, 4.0))
    ) {
      continue;
    }
    // Sample nearest track elevation so palms rest on terrain cleanly
    let bestY = 6;
    let bestD2 = Infinity;
    for (let k = 0; k < n; k += 12) {
      const pt = track.points[k];
      const d2 = (tx - pt.x) ** 2 + (tz - pt.z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestY = pt.y;
      }
    }
    palms.push({ tx, tz, y: bestY, sc: 0.85 + (i % 4) * 0.16 });
    placedBounds.trees.push({ x: tx, z: tz, radius: rad });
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
    const frondInst = new THREE.InstancedMesh(
      frondGeo,
      new THREE.MeshStandardMaterial({ color: 0x2f6b2e, roughness: 0.86, side: THREE.DoubleSide }),
      palms.length
    );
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

  // 4. Distant São Paulo Residential Apartment Skyline (>130m outside North/East, beige/terracotta — NO blue glass)
  const spBldgs = [];
  for (let i = 0; i < 85 && spBldgs.length < 52; i++) {
    const north = i % 2 === 0;
    const u = ((i * 37) % 100) / 100;
    const bx = north ? -640 + u * 860 : 175 + ((i * 19) % 210);
    const bz = north ? -720 - ((i * 13) % 160) : -600 + u * 1080;
    if (isInterlagosLakePoint(bx, bz)) continue;
    const bw = 20 + (i % 4) * 5;
    const bd = 18 + ((i * 3) % 4) * 4;
    const bh = 28 + (i % 6) * 9.5;
    const obb = makeObb(bx, bz, bw * 0.5, bd * 0.5, 0);
    if (obbOverlapsTrack(obb, track, 120)) continue;
    if (!isObbClearOfList(obb, placedBounds.grandstands, 12)) continue;
    if (!isObbClearOfList(obb, placedBounds.buildings, 5.0)) continue;
    spBldgs.push({ bx, bz, bw, bd, bh, obb });
    placedBounds.buildings.push(obb);
  }
  if (spBldgs.length > 0) {
    const spTex = createSaoPauloFacadeTexture();
    const bInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ map: spTex, roughness: 0.86, metalness: 0.02 }),
      spBldgs.length
    );
    const capInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.45, 3.2, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xa89b8b, roughness: 0.9 }),
      spBldgs.length
    );
    const spPalette = [0xd6c7b2, 0xc9b59c, 0xb5654d, 0xe0d5c1];
    spBldgs.forEach((b, i) => {
      dummy.position.set(b.bx, b.bh * 0.5 + 8, b.bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.bw, b.bh, b.bd);
      dummy.updateMatrix();
      bInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(spPalette[i % spPalette.length]);
      bInst.setColorAt(i, tmpCol);

      dummy.position.set(b.bx, b.bh + 9.4, b.bz);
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
  const rimRad = 1150;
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
    // Green tropical hills blending softly to Brazilian red earth crests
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
  rimMesh.position.set(-340, 0, 20);
  group.add(rimMesh);
}
