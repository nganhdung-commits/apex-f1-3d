import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Preserved v17.0.0 polygons for Riviera GP (bonus track)
const PORT_HERCULE_POLY = [
  [138, 128],
  [468, 128],
  [449, 242],
  [381, 356],
  [275, 411],
  [195, 468],
  [138, 468],
];

const OPEN_SEA_POLY = [
  [602, 25],
  [1350, 25],
  [1350, 1350],
  [-350, 1350],
  [-350, 575],
  [185, 575],
  [465, 375],
];

// 1:1 FIA Monaco Mediterranean Sea & Port Hercule coastline polygon (X: 85..1400, Z: -320..650)
const MONACO11_SEA_POLY = [
  [85, 385], [85, 290], [76, 195], [88, 105], [92, 25], [90, -35],
  [120, -90], [175, -100], [265, -75], [365, -38], [485, -34], [635, -34],
  [745, -62], [832, -145], [900, -242], [935, -320], [1400, -320], [1400, 650], [85, 650],
];

const MONACO11_QUAY_EDGE = [
  [85, 385], [85, 290], [76, 195], [88, 105], [92, 25], [90, -35],
  [120, -90], [175, -100], [265, -75], [365, -38], [485, -34], [635, -34],
];

function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function isMonacoPortHercule(x, z, isRiviera = false) {
  if (isRiviera) return pointInPoly(x, z, PORT_HERCULE_POLY);
  return pointInPoly(x, z, MONACO11_SEA_POLY) && x >= 110 && x <= 560 && z >= -45 && z <= 270;
}

export function isMonacoOpenSea(x, z, isRiviera = false) {
  if (!isRiviera) return pointInPoly(x, z, MONACO11_SEA_POLY);
  if (z > 575) return true;
  if (z < 25) return false;
  const xMin =
    z < 375
      ? 602 + (465 - 602) * ((z - 25) / 350)
      : 465 + (185 - 465) * ((z - 375) / 200);
  return x > xMin;
}

export function isMonacoWaterPoint(x, z, isRiviera = false) {
  if (!isRiviera) return pointInPoly(x, z, MONACO11_SEA_POLY);
  return isMonacoPortHercule(x, z, true) || isMonacoOpenSea(x, z, true);
}

function createRivieraFacadeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  // Warm cream plaster stucco base (tinted per-instance by Riviera palette)
  ctx.fillStyle = '#f8f1e1';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal stone stringcourses (4 floors per tile)
  const floorH = 64;
  for (let r = 0; r < 4; r++) {
    const yBase = r * floorH;
    ctx.fillStyle = 'rgba(130, 110, 88, 0.22)';
    ctx.fillRect(0, yBase + floorH - 5, 256, 5);
    ctx.fillStyle = 'rgba(255, 252, 244, 0.35)';
    ctx.fillRect(0, yBase, 256, 2);

    // 4 arched/tall French windows with wooden louvered shutters & wrought-iron balconies
    for (let c = 0; c < 4; c++) {
      const wx = 18 + c * 62;
      const wy = yBase + 14;
      ctx.fillStyle = '#2c353f';
      ctx.fillRect(wx, wy, 28, 38);
      ctx.strokeStyle = '#efe6d5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx + 14, wy);
      ctx.lineTo(wx + 14, wy + 38);
      ctx.moveTo(wx, wy + 18);
      ctx.lineTo(wx + 28, wy + 18);
      ctx.stroke();

      ctx.fillStyle = '#5a4636';
      ctx.fillRect(wx - 7, wy, 6, 38);
      ctx.fillRect(wx + 29, wy, 6, 38);

      ctx.fillStyle = '#1f2933';
      ctx.fillRect(wx - 3, wy + 36, 34, 4);
      ctx.fillRect(wx - 2, wy + 27, 32, 2);
      for (let b = 0; b <= 4; b++) {
        ctx.fillRect(wx - 1 + b * 7, wy + 27, 2, 10);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFlatPolyGeo(poly, y) {
  const shape = new THREE.Shape();
  for (let i = 0; i < poly.length; i++) {
    const px = poly[i][0];
    const pz = poly[i][1];
    // Shape XY rotated by -PI/2 around X maps (x, y) -> (x, 0, -y)
    if (i === 0) shape.moveTo(px, -pz);
    else shape.lineTo(px, -pz);
  }
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  const ni = g.index ? g.toNonIndexed() : g;
  if (ni !== g) g.dispose();
  if (!ni.attributes.normal) ni.computeVertexNormals();
  return ni;
}

export function buildMonacoScenery(group, track, placedBounds, helpers) {
  const {
    makeObb,
    obbOverlapsTrack,
    isObbClearOfList,
    isClearOfTrack,
    paintGeoVertexColor,
    createSignTexture,
    sampleTerrainY,
    applyFakeSss,
    sunDirUniform,
    sunShaftObjects,
    detailObjects,
    tunnelLights,
    rcObbGs,
  } = helpers;

  const isRiviera = track.id === 'riviera';
  const n = track.samples;
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3(1, 1, 1);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const staticSolidParts = [];

  // 1. Mediterranean Sea & Port Hercule Basin (y = -2.2m) + white limestone quay wall
  let seaGeo;
  if (isRiviera) {
    const harborGeo = makeFlatPolyGeo(PORT_HERCULE_POLY, -2.2);
    const openSeaGeo = makeFlatPolyGeo(OPEN_SEA_POLY, -2.2);
    seaGeo = mergeGeometries([harborGeo, openSeaGeo], false);
    harborGeo.dispose();
    openSeaGeo.dispose();
  } else {
    seaGeo = makeFlatPolyGeo(MONACO11_SEA_POLY, -2.2);
  }
  const seaMesh = new THREE.Mesh(
    seaGeo,
    new THREE.MeshStandardMaterial({
      color: 0x0c6b9c,
      roughness: 0.22,
      metalness: 0.18,
    })
  );
  seaMesh.name = isRiviera ? 'riviera_mediterranean_sea' : 'monaco_mediterranean_sea';
  group.add(seaMesh);

  // White limestone quay wall bordering Port Hercule edges
  const quayEdge = isRiviera ? PORT_HERCULE_POLY : MONACO11_QUAY_EDGE;
  const quayEdgeCount = isRiviera ? quayEdge.length : quayEdge.length - 1;
  for (let i = 0; i < quayEdgeCount; i++) {
    const a = quayEdge[i];
    const b = quayEdge[(i + 1) % quayEdge.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const mx = (a[0] + b[0]) * 0.5;
    const mz = (a[1] + b[1]) * 0.5;
    const seg = new THREE.BoxGeometry(2.8, 2.75, len + 2.4);
    quat.setFromAxisAngle(yAxis, Math.atan2(dx, dz));
    pos.set(mx, -1.05, mz);
    mat4.compose(pos, quat, scl);
    seg.applyMatrix4(mat4);
    staticSolidParts.push(paintGeoVertexColor(seg, 0xe5e1d8, tmpCol));
    seg.dispose();
  }

  // 2. Superyachts moored inside Port Hercule (2 InstancedMesh draw calls)
  const yachtCandidates = isRiviera
    ? [
        [176, 172, 0.05], [218, 172, 0.04], [260, 172, -0.02], [304, 172, 0.02], [348, 172, -0.04], [392, 174, 0.08],
        [182, 240, 0.02], [228, 240, -0.03], [274, 240, 0.04], [320, 240, 0.0], [366, 240, -0.06], [412, 232, 0.14],
        [182, 312, 0.05], [228, 312, -0.04], [274, 312, 0.02], [320, 310, 0.08], [360, 304, 0.18],
        [192, 382, -0.08], [242, 382, 0.06], [292, 372, 0.22],
      ]
    : [
        [165, 10, 0.04], [215, 5, -0.02], [265, 0, 0.03], [320, 0, 0.0], [375, 0, -0.04], [435, 0, 0.06], [495, 5, -0.03],
        [175, 85, 0.02], [235, 85, -0.03], [295, 85, 0.04], [355, 85, -0.01], [415, 85, 0.05], [475, 85, -0.06],
        [185, 165, -0.04], [250, 165, 0.03], [320, 165, -0.02], [390, 165, 0.05], [460, 165, -0.04],
        [205, 230, 0.06], [285, 230, -0.05],
      ];
  const yachts = [];
  for (let i = 0; i < yachtCandidates.length && yachts.length < 20; i++) {
    const [yx, yz, yyaw] = yachtCandidates[i];
    if (!isMonacoPortHercule(yx, yz, isRiviera)) continue;
    if (!isClearOfTrack(yx, yz, isRiviera ? 12 : 14, track, isRiviera ? 6 : 10)) continue;
    if (!isRiviera && Math.hypot(yx - 104, yz - 158) <= 40) continue;
    yachts.push({ x: yx, z: yz, yaw: yyaw, sc: 0.82 + (i % 4) * 0.11 });
  }
  if (yachts.length > 0) {
    const hullParts = [];
    const hullMain = new THREE.BoxGeometry(7.2, 2.2, 22.0);
    hullMain.translate(0, 0.9, 0);
    hullParts.push(paintGeoVertexColor(hullMain, 0xf8fafc, tmpCol));
    hullMain.dispose();

    const bow = new THREE.ConeGeometry(5.1, 7.5, 4);
    bow.rotateY(Math.PI / 4);
    bow.rotateX(-Math.PI / 2);
    bow.scale(1.0, 0.44, 1.0);
    bow.translate(0, 0.95, -14.6);
    hullParts.push(paintGeoVertexColor(bow, 0xf8fafc, tmpCol));
    bow.dispose();

    const stripe = new THREE.BoxGeometry(7.45, 0.52, 23.0);
    stripe.translate(0, 0.35, -0.8);
    hullParts.push(paintGeoVertexColor(stripe, 0x1e3a5f, tmpCol));
    stripe.dispose();

    const deck1 = new THREE.BoxGeometry(5.8, 2.0, 14.5);
    deck1.translate(0, 2.9, 1.2);
    hullParts.push(paintGeoVertexColor(deck1, 0xf8fafc, tmpCol));
    deck1.dispose();

    const deck2 = new THREE.BoxGeometry(4.4, 1.75, 9.6);
    deck2.translate(0, 4.7, 1.8);
    hullParts.push(paintGeoVertexColor(deck2, 0xf1f5f9, tmpCol));
    deck2.dispose();

    const arch = new THREE.BoxGeometry(0.45, 2.8, 0.9);
    arch.translate(0, 6.8, 2.6);
    hullParts.push(paintGeoVertexColor(arch, 0xe2e8f0, tmpCol));
    arch.dispose();

    const win1 = new THREE.BoxGeometry(6.0, 0.95, 11.4);
    win1.translate(0, 3.05, 0.9);
    hullParts.push(paintGeoVertexColor(win1, 0x0f172a, tmpCol));
    win1.dispose();
    const win2 = new THREE.BoxGeometry(4.6, 0.82, 6.8);
    win2.translate(0, 4.82, 1.3);
    hullParts.push(paintGeoVertexColor(win2, 0x0f172a, tmpCol));
    win2.dispose();

    const yachtHullGeo = mergeGeometries(hullParts, false);
    hullParts.forEach((g) => g.dispose());

    const hullInst = new THREE.InstancedMesh(
      yachtHullGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30, metalness: 0.22 }),
      yachts.length
    );
    hullInst.frustumCulled = false;
    yachts.forEach((yt, idx) => {
      dummy.position.set(yt.x, -2.0, yt.z);
      dummy.rotation.set(0, yt.yaw, 0);
      dummy.scale.setScalar(yt.sc);
      dummy.updateMatrix();
      hullInst.setMatrixAt(idx, dummy.matrix);
    });
    hullInst.instanceMatrix.needsUpdate = true;
    group.add(hullInst);
    detailObjects.push(hullInst);
  }

  // 3. Real Fairmont Tunnel (reads track.tunnels[0]: 0.488..0.556 on Monaco 1:1, 0.595..0.699 on Riviera)
  // NOTE: At Fairmont Tunnel heading SW, +right points INLAND/MOUNTAIN (NW) -> solid concrete wall;
  //       -right points SEAWARD (SE) -> open colonnade pillars overlooking Mediterranean Sea!
  const tunnel = (track.tunnels && track.tunnels[0]) || { startS: 0.488, endS: 0.556, height: 6.4 };
  const tunnelH = tunnel.height || 6.4;
  const tunParts = [];
  const portalParts = [];
  const ledPositions = [];

  const startIdx = Math.floor(tunnel.startS * n);
  const endIdx = Math.floor(tunnel.endS * n);
  const stepIdx = 2;
  let distAlong = 0;
  let nextColDist = 0;
  let nextLedDist = 4;

  for (let i = startIdx; i < endIdx; i += stepIdx) {
    const iNext = Math.min(endIdx, i + stepIdx);
    const pA = track.points[i % n];
    const pB = track.points[iNext % n];
    const rA = track.rights[i % n];
    const rB = track.rights[iNext % n];
    const sA = (i % n) / n;
    const sB = (iNext % n) / n;
    const segLen = Math.hypot(pB.x - pA.x, pB.z - pA.z);
    if (segLen < 0.2) continue;

    const midX = (pA.x + pB.x) * 0.5;
    const midY = (pA.y + pB.y) * 0.5;
    const midZ = (pA.z + pB.z) * 0.5;
    const rx = (rA.x + rB.x) * 0.5;
    const rz = (rA.z + rB.z) * 0.5;
    const rLen = Math.hypot(rx, rz) || 1;
    const nrX = rx / rLen;
    const nrZ = rz / rLen;
    const segYaw = Math.atan2(pB.x - pA.x, pB.z - pA.z);
    const bL = (track.getLeftWallBound(sA) + track.getLeftWallBound(sB)) * 0.5 + 0.85;
    const bR = (track.getRightWallBound(sA) + track.getRightWallBound(sB)) * 0.5 + 0.85;
    const spanW = bL + bR + 2.4;
    const roofCenterLat = (bR - bL) * 0.5;

    // Ceiling slab (solid dark concrete with subtle edge AO)
    const roof = new THREE.BoxGeometry(spanW, 0.72, segLen + 0.55);
    quat.setFromAxisAngle(yAxis, segYaw);
    pos.set(midX + nrX * roofCenterLat, midY + tunnelH + 0.36, midZ + nrZ * roofCenterLat);
    mat4.compose(pos, quat, scl);
    roof.applyMatrix4(mat4);
    tunParts.push(paintGeoVertexColor(roof, 0x1e293b, tmpCol));
    roof.dispose();

    // Solid mountain wall on +right (NW inland side) with base-to-ceiling AO darkening
    const mWallRaw = new THREE.BoxGeometry(1.15, tunnelH + 0.8, segLen + 0.55);
    const mWall = paintGeoVertexColor(mWallRaw, 0x475569, tmpCol);
    mWallRaw.dispose();
    {
      const wp = mWall.attributes.position;
      const wc = mWall.attributes.color;
      for (let vi = 0; vi < wp.count; vi++) {
        const yNorm = Math.max(0, Math.min(1, (wp.getY(vi) + tunnelH * 0.5) / tunnelH));
        const ao = yNorm < 0.2 ? 0.58 + yNorm * 2.1 : yNorm > 0.82 ? 1.0 - (yNorm - 0.82) * 1.75 : 1.0;
        wc.setXYZ(vi, wc.getX(vi) * ao, wc.getY(vi) * ao, wc.getZ(vi) * ao);
      }
    }
    pos.set(midX + nrX * (bR + 0.55), midY + tunnelH * 0.5 - 0.1, midZ + nrZ * (bR + 0.55));
    mat4.compose(pos, quat, scl);
    mWall.applyMatrix4(mat4);
    tunParts.push(mWall);

    // Seaward side (-right, SE): low parapet + continuous upper lintel beam
    const parapetRaw = new THREE.BoxGeometry(0.95, 1.3, segLen + 0.55);
    const parapet = paintGeoVertexColor(parapetRaw, 0x64748b, tmpCol);
    parapetRaw.dispose();
    {
      const pp = parapet.attributes.position;
      const pc = parapet.attributes.color;
      for (let vi = 0; vi < pp.count; vi++) {
        const ao = pp.getY(vi) < 0 ? 0.62 : 1.0;
        pc.setXYZ(vi, pc.getX(vi) * ao, pc.getY(vi) * ao, pc.getZ(vi) * ao);
      }
    }
    pos.set(midX - nrX * (bL + 0.45), midY + 0.45, midZ - nrZ * (bL + 0.45));
    mat4.compose(pos, quat, scl);
    parapet.applyMatrix4(mat4);
    tunParts.push(parapet);

    const lintel = new THREE.BoxGeometry(1.1, 1.25, segLen + 0.55);
    pos.set(midX - nrX * (bL + 0.45), midY + tunnelH - 0.45, midZ - nrZ * (bL + 0.45));
    mat4.compose(pos, quat, scl);
    lintel.applyMatrix4(mat4);
    tunParts.push(paintGeoVertexColor(lintel, 0x334155, tmpCol));
    lintel.dispose();

    // Open concrete columns every 10m on seaward side (-right)
    if (distAlong >= nextColDist) {
      const colRaw = new THREE.BoxGeometry(1.05, tunnelH + 0.4, 1.8);
      const col = paintGeoVertexColor(colRaw, 0x94a3b8, tmpCol);
      colRaw.dispose();
      {
        const cp = col.attributes.position;
        const cc = col.attributes.color;
        for (let vi = 0; vi < cp.count; vi++) {
          const ao = Math.abs(cp.getY(vi)) > tunnelH * 0.35 ? 0.64 : 1.0;
          cc.setXYZ(vi, cc.getX(vi) * ao, cc.getY(vi) * ao, cc.getZ(vi) * ao);
        }
      }
      pos.set(midX - nrX * (bL + 0.45), midY + tunnelH * 0.5, midZ - nrZ * (bL + 0.45));
      mat4.compose(pos, quat, scl);
      col.applyMatrix4(mat4);
      tunParts.push(col);
      nextColDist = distAlong + 10.0;
    }

    // Warm rectangular ceiling LED lights every 12m
    if (distAlong >= nextLedDist) {
      ledPositions.push({ x: midX, y: midY + tunnelH - 0.08, z: midZ, yaw: segYaw });
      if (tunnelLights) tunnelLights.push({ x: midX, y: midY + 5.6, z: midZ });
      nextLedDist = distAlong + 12.0;
    }

    distAlong += segLen;
  }

  // Entry & Exit portal thick concrete lintels + "TUNNEL • MONTE-CARLO" signs
  for (const ps of [tunnel.startS, tunnel.endS]) {
    const pIdx = Math.floor(ps * n) % n;
    const p = track.points[pIdx];
    const r = track.rights[pIdx];
    const t = track.tangents[pIdx];
    const pyaw = Math.atan2(-t.x, -t.z);
    const bL = track.getLeftWallBound(ps) + 0.85;
    const bR = track.getRightWallBound(ps) + 0.85;
    const spanW = bL + bR + 3.2;
    const cLat = (bR - bL) * 0.5;
    quat.setFromAxisAngle(yAxis, pyaw);
    pos.set(p.x + r.x * cLat, p.y + tunnelH + 1.05, p.z + r.z * cLat);
    mat4.compose(pos, quat, scl);
    const pBeamRaw = new THREE.BoxGeometry(spanW, 2.2, 2.4);
    const pBeam = paintGeoVertexColor(pBeamRaw, 0x334155, tmpCol);
    pBeamRaw.dispose();
    {
      const bp = pBeam.attributes.position;
      const bc = pBeam.attributes.color;
      for (let vi = 0; vi < bp.count; vi++) {
        const ao = bp.getY(vi) < 0 ? 0.56 : 1.0;
        bc.setXYZ(vi, bc.getX(vi) * ao, bc.getY(vi) * ao, bc.getZ(vi) * ao);
      }
    }
    pBeam.applyMatrix4(mat4);
    tunParts.push(pBeam);

    const signPlane = new THREE.PlaneGeometry(Math.min(13.5, spanW - 2.0), 1.65);
    const isStart = ps === tunnel.startS;
    if (!isStart) signPlane.rotateY(Math.PI);
    signPlane.translate(0, 0, isStart ? 1.25 : -1.25);
    signPlane.applyMatrix4(mat4);
    portalParts.push(signPlane);

    // Fake Volumetric Light Shafts at tunnel EXIT portal (1 draw call, day/sunset only, smooth view-angle + dual-end fade)
    if (!isStart) {
      const shaftParts = [];
      for (let si = 0; si < 3; si++) {
        const sg = new THREE.PlaneGeometry(5.5 + si * 2.2, 16.5);
        sg.rotateX(-0.78);
        sg.rotateY((si - 1) * 0.24);
        sg.translate((si - 1) * 3.1, -3.2, -5.8 - si * 1.4);
        const ni = sg.index ? sg.toNonIndexed() : sg;
        if (ni !== sg) sg.dispose();
        shaftParts.push(ni);
      }
      const shaftGeo = mergeGeometries(shaftParts, false);
      shaftParts.forEach((g) => g.dispose());
      const shaftMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(0xfff1c9) },
          uOpacity: { value: 0.22 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNView;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNView = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vNView;
          varying vec3 vViewDir;
          void main() {
            float edgeX = sin(vUv.x * 3.14159265);
            float fadeY = smoothstep(0.0, 0.24, vUv.y) * pow(1.0 - vUv.y, 1.5);
            float viewFade = pow(abs(dot(normalize(vNView), normalize(vViewDir))), 1.35);
            float a = edgeX * edgeX * fadeY * viewFade * uOpacity;
            gl_FragColor = vec4(uColor * a, a);
          }
        `,
      });
      const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
      shaftMesh.position.set(p.x + r.x * cLat, p.y + tunnelH + 0.1, p.z + r.z * cLat);
      shaftMesh.rotation.y = pyaw;
      shaftMesh.renderOrder = 4;
      group.add(shaftMesh);
      if (sunShaftObjects) sunShaftObjects.push(shaftMesh);
      detailObjects.push(shaftMesh);
    }
  }

  if (tunParts.length > 0) {
    for (const g of tunParts) staticSolidParts.push(g);
  }
  if (portalParts.length > 0) {
    const portalGeo = mergeGeometries(portalParts, false);
    portalParts.forEach((g) => g.dispose());
    const portalTex = createSignTexture('TUNNEL • MONTE-CARLO', '#0b1220', '#fde68a', '#e10600', 28);
    group.add(new THREE.Mesh(portalGeo, new THREE.MeshBasicMaterial({ map: portalTex, side: THREE.DoubleSide })));
  }
  if (ledPositions.length > 0) {
    const ledInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.15, 0.14, 3.2),
      new THREE.MeshBasicMaterial({ color: 0xfde68a }),
      ledPositions.length
    );
    ledInst.frustumCulled = false;
    ledPositions.forEach((lp, i) => {
      dummy.position.set(lp.x, lp.y, lp.z);
      dummy.rotation.set(0, lp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ledInst.setMatrixAt(i, dummy.matrix);
    });
    ledInst.instanceMatrix.needsUpdate = true;
    group.add(ledInst);
  }

  // 4. Iconic Monaco Landmarks (Casino de Monte-Carlo, Fairmont Hotel Hairpin, Swimming Pool)
  const landmarkParts = [];

  function tryPlaceLandmark(s, prefSide, hx, hz, baseOff, maxSteps, stepM) {
    const idx = Math.floor(s * n) % n;
    const p = track.points[idx];
    const r = track.rights[idx];
    const t = track.tangents[idx];
    const yaw = Math.atan2(t.x, t.z);
    for (const side of [prefSide, -prefSide]) {
      const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
      for (let k = 0; k < maxSteps; k++) {
        const off = bound + baseOff + k * stepM;
        const lx = p.x + r.x * side * off;
        const lz = p.z + r.z * side * off;
        if (isMonacoWaterPoint(lx, lz, isRiviera)) continue;
        const obb = makeObb(lx, lz, hx, hz, yaw);
        if (obbOverlapsTrack(obb, track, 3.5)) continue;
        if (placedBounds.garage && helpers.obbIntersectsObb(obb, placedBounds.garage, 4.0)) continue;
        if (rcObbGs && helpers.obbIntersectsObb(obb, rcObbGs, 4.0)) continue;
        if (!isObbClearOfList(obb, placedBounds.grandstands, 4.0)) continue;
        if (!isObbClearOfList(obb, placedBounds.landmarks, 3.0)) continue;
        const ly = sampleTerrainY ? sampleTerrainY(lx, lz) - 2.0 : p.y;
        return { x: lx, y: ly, z: lz, yaw, side, obb };
      }
    }
    return null;
  }

  // (a) Casino de Monte-Carlo (s=0.228 on 1:1 Monaco, s=0.316 on Riviera)
  const casino = tryPlaceLandmark(isRiviera ? 0.316 : 0.228, -1, 22, 26, 26, 6, 6);
  if (casino) {
    placedBounds.landmarks.push(casino.obb);
    pos.set(casino.x, casino.y, casino.z);
    quat.setFromAxisAngle(yAxis, casino.yaw + (casino.side > 0 ? 0 : Math.PI));
    mat4.compose(pos, quat, scl);

    const body = new THREE.BoxGeometry(24, 17, 46);
    body.translate(0, 8.5, 0);
    body.applyMatrix4(mat4);
    landmarkParts.push(paintGeoVertexColor(body, 0xefe3c8, tmpCol));
    body.dispose();

    const cornice = new THREE.BoxGeometry(26, 1.8, 48);
    cornice.translate(0, 17.5, 0);
    cornice.applyMatrix4(mat4);
    landmarkParts.push(paintGeoVertexColor(cornice, 0xf8f3e6, tmpCol));
    cornice.dispose();

    for (const dz of [-15, 15]) {
      const drum = new THREE.CylinderGeometry(5.6, 5.8, 4.2, 12);
      drum.translate(-2, 19.6, dz);
      drum.applyMatrix4(mat4);
      landmarkParts.push(paintGeoVertexColor(drum, 0xe8dcc0, tmpCol));
      drum.dispose();

      const dome = new THREE.SphereGeometry(5.8, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
      dome.translate(-2, 21.4, dz);
      dome.applyMatrix4(mat4);
      landmarkParts.push(paintGeoVertexColor(dome, 0x2f7d6c, tmpCol));
      dome.dispose();
    }

    const portico = new THREE.BoxGeometry(5.5, 11.5, 15);
    portico.translate(13.8, 5.75, 0);
    portico.applyMatrix4(mat4);
    landmarkParts.push(paintGeoVertexColor(portico, 0xf3ead4, tmpCol));
    portico.dispose();

    const plaza = new THREE.CylinderGeometry(5.0, 5.4, 0.45, 16);
    plaza.translate(16.2, 0.2, 0);
    plaza.applyMatrix4(mat4);
    landmarkParts.push(paintGeoVertexColor(plaza, 0x3f7540, tmpCol));
    plaza.dispose();
  }

  // (b) Fairmont (Grand Hotel) Hairpin (s=0.384 on 1:1 Monaco, s=0.465 on Riviera)
  const fairmont = tryPlaceLandmark(isRiviera ? 0.465 : 0.384, -1, 14, 28, 18, 6, 5);
  if (fairmont) {
    placedBounds.landmarks.push(fairmont.obb);
    pos.set(fairmont.x, fairmont.y, fairmont.z);
    quat.setFromAxisAngle(yAxis, fairmont.yaw + (fairmont.side > 0 ? 0 : Math.PI));
    mat4.compose(pos, quat, scl);

    const hCore = new THREE.BoxGeometry(22, 22, 52);
    hCore.translate(0, 11, 0);
    hCore.applyMatrix4(mat4);
    landmarkParts.push(paintGeoVertexColor(hCore, 0x1e293b, tmpCol));
    hCore.dispose();

    for (let fl = 0; fl < 6; fl++) {
      const slab = new THREE.BoxGeometry(24.8, 1.35, 54.4);
      slab.translate(0, 2.2 + fl * 3.55, 0);
      slab.applyMatrix4(mat4);
      landmarkParts.push(paintGeoVertexColor(slab, 0xf1ece1, tmpCol));
      slab.dispose();
    }
    const hRoof = new THREE.BoxGeometry(25.2, 1.6, 54.8);
    hRoof.translate(0, 23.0, 0);
    hRoof.applyMatrix4(mat4);
    landmarkParts.push(paintGeoVertexColor(hRoof, 0xe7dfd0, tmpCol));
    hRoof.dispose();
  }

  // (c) Swimming Pool Complex (Piscine)
  if (isRiviera) {
    const poolLoc = tryPlaceLandmark(0.884, 1, 10, 20, 12, 5, 4);
    if (poolLoc) {
      placedBounds.landmarks.push(poolLoc.obb);
      pos.set(poolLoc.x, poolLoc.y, poolLoc.z);
      quat.setFromAxisAngle(yAxis, poolLoc.yaw);
      mat4.compose(pos, quat, scl);

      const deck = new THREE.BoxGeometry(17.5, 0.9, 36);
      deck.translate(0, 0.3, 0);
      deck.applyMatrix4(mat4);
      landmarkParts.push(paintGeoVertexColor(deck, 0xf8fafc, tmpCol));
      deck.dispose();

      const water = new THREE.BoxGeometry(12.2, 0.25, 29);
      water.translate(0, 0.72, 0);
      water.applyMatrix4(mat4);
      landmarkParts.push(paintGeoVertexColor(water, 0x22d3ee, tmpCol));
      water.dispose();

      const dive = new THREE.BoxGeometry(2.6, 5.2, 2.6);
      dive.translate(0, 2.9, -15.5);
      dive.applyMatrix4(mat4);
      landmarkParts.push(paintGeoVertexColor(dive, 0xe2e8f0, tmpCol));
      dive.dispose();
    }
  } else {
    // 1:1 FIA Piscine directly east of Swimming Pool chicane at X=104, Z=158, Y=-0.15 (26m x 60m)
    const pObb = makeObb(104, 158, 13, 30, 0);
    if (!obbOverlapsTrack(pObb, track, 3.5)) {
      placedBounds.landmarks.push(pObb);
      pos.set(104, -0.15, 158);
      quat.setFromAxisAngle(yAxis, 0);
      mat4.compose(pos, quat, scl);

      // Quay foundation extending into Port Hercule (-2.4m up to deck)
      const plinth = new THREE.BoxGeometry(26, 2.5, 60);
      plinth.translate(0, -1.0, 0);
      plinth.applyMatrix4(mat4);
      landmarkParts.push(paintGeoVertexColor(plinth, 0xf1f5f9, tmpCol));
      plinth.dispose();

      // Vivid cyan Olympic pool water surface
      const water = new THREE.BoxGeometry(18.5, 0.28, 48);
      water.translate(0, 0.34, 0);
      water.applyMatrix4(mat4);
      landmarkParts.push(paintGeoVertexColor(water, 0x06b6d4, tmpCol));
      water.dispose();

      // White lane divider strips
      for (const lx of [-6.0, -2.0, 2.0, 6.0]) {
        const lane = new THREE.BoxGeometry(0.25, 0.32, 46);
        lane.translate(lx, 0.36, 0);
        lane.applyMatrix4(mat4);
        landmarkParts.push(paintGeoVertexColor(lane, 0xe0f2fe, tmpCol));
        lane.dispose();
      }

      // Diving tower
      const dive = new THREE.BoxGeometry(3.2, 5.6, 3.2);
      dive.translate(0, 3.0, -26.5);
      dive.applyMatrix4(mat4);
      landmarkParts.push(paintGeoVertexColor(dive, 0xe2e8f0, tmpCol));
      dive.dispose();
    }
  }

  if (landmarkParts.length > 0) {
    for (const g of landmarkParts) staticSolidParts.push(g);
  }
  if (staticSolidParts.length > 0) {
    const mergedSolidGeo = mergeGeometries(staticSolidParts, false);
    staticSolidParts.forEach((g) => g.dispose());
    group.add(
      new THREE.Mesh(
        mergedSolidGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.06, side: THREE.DoubleSide })
      )
    );
  }

  // 5. Terraced Riviera Hillside Townhouses & Le Rocher (55-60 InstancedMesh buildings, terracotta roofs)
  const rivBldgs = [];
  if (isRiviera) {
    for (let i = 0; i < 110 && rivBldgs.length < 60; i++) {
      const s = (i / 110) * 1.0;
      if (track.isInTunnel?.(s)) continue;
      const idx = Math.floor(s * n) % n;
      const p = track.points[idx];
      const r = track.rights[idx];
      const t = track.tangents[idx];
      const yaw = Math.atan2(t.x, t.z);
      const bw = 13 + (i % 4) * 3.2;
      const bd = 14 + ((i * 3) % 4) * 3.4;
      const bh = 12 + (i % 5) * 4.5 + (s > 0.14 && s < 0.5 ? 8 : 0) + 2.5;
      const prefSide = s > 0.14 && s < 0.52 ? -1 : i % 2 === 0 ? -1 : 1;
      let placed = null;

      for (const side of [prefSide, -prefSide]) {
        const bound = side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s);
        for (let k = 0; k < 6; k++) {
          const off = bound + bw * 0.5 + 14 + (i % 3) * 10 + k * 14;
          const bx = p.x + r.x * side * off;
          const bz = p.z + r.z * side * off;
          if (isMonacoWaterPoint(bx, bz, true)) continue;
          if (isMonacoPortHercule(bx - 12, bz, true) || isMonacoPortHercule(bx + 12, bz, true)) continue;
          const obb = makeObb(bx, bz, bw * 0.5, bd * 0.5, yaw);
          if (obbOverlapsTrack(obb, track, 6.0)) continue;
          if (placedBounds.garage && helpers.obbIntersectsObb(obb, placedBounds.garage, 4.0)) continue;
          if (rcObbGs && helpers.obbIntersectsObb(obb, rcObbGs, 4.0)) continue;
          if (!isObbClearOfList(obb, placedBounds.grandstands, 4.0)) continue;
          if (!isObbClearOfList(obb, placedBounds.landmarks, 3.0)) continue;
          if (!isObbClearOfList(obb, placedBounds.buildings, 2.5)) continue;
          const baseY = sampleTerrainY ? sampleTerrainY(bx, bz) - 2.5 : p.y - 2.5;
          placed = { bx, bz, y: baseY, bw, bh, bd, yaw, obb };
          break;
        }
        if (placed) break;
      }
      if (placed) {
        rivBldgs.push(placed);
        placedBounds.buildings.push(placed.obb);
      }
    }
  } else {
    // 1:1 FIA Monaco: ~44 terraced townhouses along North hillside (Z < -195, X: -80..950)
    // + ~16 townhouses along Le Rocher West cliff (X < -75, Z: 40..380)
    for (let i = 0; i < 120 && rivBldgs.length < 44; i++) {
      const h1 = Math.sin(i * 19.31) * 43758.5453;
      const h2 = Math.sin(i * 73.17 + 0.9) * 24634.6345;
      const u = h1 - Math.floor(h1);
      const v = h2 - Math.floor(h2);
      const bx = -80 + u * 1030;
      const bz = -205 - v * 280;
      if (isMonacoWaterPoint(bx, bz, false)) continue;
      const bw = 14 + (i % 4) * 3.5;
      const bd = 14 + ((i * 3) % 4) * 3.2;
      const bh = 14 + (i % 5) * 4.5 + 2.5;
      const yaw = ((i % 7) - 3) * 0.08;
      const obb = makeObb(bx, bz, bw * 0.5, bd * 0.5, yaw);
      if (obbOverlapsTrack(obb, track, 6.0)) continue;
      if (placedBounds.garage && helpers.obbIntersectsObb(obb, placedBounds.garage, 4.0)) continue;
      if (rcObbGs && helpers.obbIntersectsObb(obb, rcObbGs, 4.0)) continue;
      if (!isObbClearOfList(obb, placedBounds.grandstands, 4.0)) continue;
      if (!isObbClearOfList(obb, placedBounds.landmarks, 3.0)) continue;
      if (!isObbClearOfList(obb, placedBounds.buildings, 2.5)) continue;
      const baseY = sampleTerrainY ? sampleTerrainY(bx, bz) - 2.5 : 0;
      rivBldgs.push({ bx, bz, y: baseY, bw, bh, bd, yaw, obb });
      placedBounds.buildings.push(obb);
    }

    for (let i = 0; i < 60 && rivBldgs.length < 60; i++) {
      const h1 = Math.sin((i + 150) * 14.77) * 43758.5453;
      const h2 = Math.sin((i + 150) * 61.43 + 1.2) * 24634.6345;
      const u = h1 - Math.floor(h1);
      const v = h2 - Math.floor(h2);
      const bx = -90 - u * 165;
      const bz = 40 + v * 340;
      if (isMonacoWaterPoint(bx, bz, false)) continue;
      const bw = 13 + (i % 4) * 3.0;
      const bd = 14 + ((i * 2) % 4) * 3.0;
      const bh = 13 + (i % 5) * 4.0 + 2.5;
      const yaw = ((i % 5) - 2) * 0.1;
      const obb = makeObb(bx, bz, bw * 0.5, bd * 0.5, yaw);
      if (obbOverlapsTrack(obb, track, 6.0)) continue;
      if (placedBounds.garage && helpers.obbIntersectsObb(obb, placedBounds.garage, 4.0)) continue;
      if (rcObbGs && helpers.obbIntersectsObb(obb, rcObbGs, 4.0)) continue;
      if (!isObbClearOfList(obb, placedBounds.grandstands, 4.0)) continue;
      if (!isObbClearOfList(obb, placedBounds.landmarks, 3.0)) continue;
      if (!isObbClearOfList(obb, placedBounds.buildings, 2.5)) continue;
      const baseY = sampleTerrainY ? sampleTerrainY(bx, bz) - 2.5 : 0;
      rivBldgs.push({ bx, bz, y: baseY, bw, bh, bd, yaw, obb });
      placedBounds.buildings.push(obb);
    }
  }

  if (rivBldgs.length > 0) {
    const rivTex = createRivieraFacadeTexture();
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const rGeo = new THREE.ConeGeometry(0.76, 1, 4);
    rGeo.rotateY(Math.PI / 4);
    const bMat = new THREE.MeshStandardMaterial({ map: rivTex, roughness: 0.78, metalness: 0.04 });
    const rMat = new THREE.MeshStandardMaterial({ color: 0xb85d3b, roughness: 0.85, metalness: 0.02 });
    const bInst = new THREE.InstancedMesh(bGeo, bMat, rivBldgs.length);
    bInst.frustumCulled = false;
    const rInst = new THREE.InstancedMesh(rGeo, rMat, rivBldgs.length);
    rInst.frustumCulled = false;
    const palette = [0xf3e5ab, 0xe6c280, 0xe8b4a0, 0xefe5d8];

    rivBldgs.forEach((b, i) => {
      dummy.position.set(b.bx, b.y + b.bh * 0.5, b.bz);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.bw, b.bh, b.bd);
      dummy.updateMatrix();
      bInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(palette[i % palette.length]);
      bInst.setColorAt(i, tmpCol);

      const roofH = Math.min(4.8, b.bw * 0.24);
      dummy.position.set(b.bx, b.y + b.bh + roofH * 0.5, b.bz);
      dummy.scale.set(b.bw * 1.06, roofH, b.bd * 1.06);
      dummy.updateMatrix();
      rInst.setMatrixAt(i, dummy.matrix);
    });
    bInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    rInst.instanceMatrix.needsUpdate = true;
    group.add(bInst, rInst);
  }

  // 6. Mediterranean Palm Trees (2 InstancedMesh draw calls)
  const palms = [];
  for (let i = 0; i < 64 && palms.length < 52; i++) {
    const s = (i / 64) * 1.0;
    if (track.isInTunnel?.(s)) continue;
    const idx = Math.floor(s * n) % n;
    const p = track.points[idx];
    const r = track.rights[idx];
    const side = i % 2 === 0 ? 1 : -1;
    const bound = (side > 0 ? track.getRightWallBound(s) : track.getLeftWallBound(s)) + 5.8;
    const tx = p.x + r.x * side * bound;
    const tz = p.z + r.z * side * bound;
    if (isMonacoWaterPoint(tx, tz, isRiviera)) continue;
    const tObb = makeObb(tx, tz, 2.5, 2.5, 0);
    if (
      isClearOfTrack(tx, tz, 2.5, track, 2.2) &&
      isObbClearOfList(tObb, placedBounds.grandstands, 2.0) &&
      isObbClearOfList(tObb, placedBounds.landmarks, 1.5) &&
      isObbClearOfList(tObb, placedBounds.buildings, 1.5) &&
      (!placedBounds.garage || !helpers.obbIntersectsObb(tObb, placedBounds.garage, 2.0)) &&
      (!rcObbGs || !helpers.obbIntersectsObb(tObb, rcObbGs, 2.0))
    ) {
      const palmY = sampleTerrainY ? sampleTerrainY(tx, tz) - 0.25 : p.y;
      palms.push({ tx, tz, y: palmY, sc: 0.8 + (i % 4) * 0.14 });
      placedBounds.trees.push({ x: tx, z: tz, radius: 2.5 });
    }
  }
  if (palms.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 6.4, 5);
    trunkGeo.translate(0, 3.2, 0);
    const frondParts = [paintGeoVertexColor(trunkGeo, 0x6b533b, tmpCol)];
    trunkGeo.dispose();
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const blade = new THREE.BoxGeometry(0.65, 0.12, 3.1);
      blade.translate(0, 0, 1.45);
      blade.rotateX(0.32);
      blade.rotateY(ang);
      blade.translate(0, 6.4, 0);
      frondParts.push(paintGeoVertexColor(blade, 0x3b7a3d, tmpCol));
      blade.dispose();
    }
    const palmGeo = mergeGeometries(frondParts, false);
    frondParts.forEach((g) => g.dispose());

    const palmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
    if (applyFakeSss && sunDirUniform) applyFakeSss(palmMat, sunDirUniform, 0xd9f99d, 0.24);
    const palmInst = new THREE.InstancedMesh(palmGeo, palmMat, palms.length);
    palmInst.frustumCulled = false;
    palms.forEach((pm, i) => {
      dummy.position.set(pm.tx, pm.y, pm.tz);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.setScalar(pm.sc);
      dummy.updateMatrix();
      palmInst.setMatrixAt(i, dummy.matrix);
    });
    palmInst.instanceMatrix.needsUpdate = true;
    group.add(palmInst);
    detailObjects.push(palmInst);
  }
}
