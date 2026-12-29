import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAR_SPEC, getTeamById } from '../config/constants.js';

const tmpColor = new THREE.Color();

let sharedLod2BodyGeo = null;
let sharedLod2CarbonGeo = null;
let sharedLod2CarbonMat = null;
let sharedBrakeDiscGeo = null;
let sharedBlobShadowGeo = null;
let sharedSpokeGeo = null;
let sharedSpokeTex = null;

function getSharedSpokeBlurAssets() {
  if (!sharedSpokeGeo) {
    sharedSpokeGeo = new THREE.RingGeometry(0.065, 0.215, 18);
    sharedSpokeGeo.rotateY(Math.PI / 2);
  }
  if (!sharedSpokeTex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.translate(64, 64);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      const grad = ctx.createLinearGradient(0, -5, 58, 5);
      grad.addColorStop(0, 'rgba(226, 232, 240, 0.05)');
      grad.addColorStop(0.6, 'rgba(148, 163, 184, 0.45)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.05)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(16, -3);
      ctx.lineTo(58, -9);
      ctx.lineTo(58, 9);
      ctx.lineTo(16, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    sharedSpokeTex = new THREE.CanvasTexture(c);
    sharedSpokeTex.colorSpace = THREE.SRGBColorSpace;
  }
  return { geo: sharedSpokeGeo, tex: sharedSpokeTex };
}

function createGlbFlatOled() {
  const steerPivot = new THREE.Group();
  steerPivot.name = 'cockpitSteerPivot';
  steerPivot.position.set(0, 0.630, -0.466);
  steerPivot.rotation.x = -0.38;
  steerPivot.visible = false;

  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'steeringWheelMeshGroup';
  steerPivot.add(wheelGroup);

  const ownedGeometries = [];
  const ownedMaterials = [];
  const ownedTextures = [];

  // 1. Carbon butterfly steering wheel body (center + top/bottom wing shoulders)
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x151821, roughness: 0.42, metalness: 0.28 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1e222c, roughness: 0.88, metalness: 0.05 });
  ownedMaterials.push(carbonMat, gripMat);

  const centerPlateGeo = new THREE.BoxGeometry(0.228, 0.106, 0.020);
  const topArchGeo = new THREE.BoxGeometry(0.156, 0.026, 0.020);
  topArchGeo.translate(0, 0.058, 0);
  const botWingLGeo = new THREE.BoxGeometry(0.058, 0.040, 0.020);
  botWingLGeo.rotateZ(-0.22);
  botWingLGeo.translate(-0.088, -0.052, 0);
  const botWingRGeo = new THREE.BoxGeometry(0.058, 0.040, 0.020);
  botWingRGeo.rotateZ(0.22);
  botWingRGeo.translate(0.088, -0.052, 0);
  const carbonGeo = mergeGeometries([centerPlateGeo, topArchGeo, botWingLGeo, botWingRGeo], false);
  centerPlateGeo.dispose();
  topArchGeo.dispose();
  botWingLGeo.dispose();
  botWingRGeo.dispose();
  ownedGeometries.push(carbonGeo);
  wheelGroup.add(new THREE.Mesh(carbonGeo, carbonMat));

  // 2. Ergonomic black rubber side grips
  const gripLGeo = new THREE.BoxGeometry(0.036, 0.134, 0.028);
  gripLGeo.translate(-0.122, -0.004, 0.004);
  const gripRGeo = new THREE.BoxGeometry(0.036, 0.134, 0.028);
  gripRGeo.translate(0.122, -0.004, 0.004);
  const gripsGeo = mergeGeometries([gripLGeo, gripRGeo], false);
  gripLGeo.dispose();
  gripRGeo.dispose();
  ownedGeometries.push(gripsGeo);
  wheelGroup.add(new THREE.Mesh(gripsGeo, gripMat));

  // 3. F1 rotary knobs & push buttons (red, yellow, cyan, green)
  const btnSpecs = [
    { x: -0.082, y: 0.028, col: 0xef4444 },
    { x: -0.082, y: -0.004, col: 0xfacc15 },
    { x: 0.082, y: 0.028, col: 0x38bdf8 },
    { x: 0.082, y: -0.004, col: 0x22c55e },
    { x: -0.044, y: -0.044, col: 0xfacc15 },
    { x: 0.044, y: -0.044, col: 0xef4444 },
  ];
  const btnGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.010, 8);
  btnGeo.rotateX(Math.PI / 2);
  ownedGeometries.push(btnGeo);
  for (const b of btnSpecs) {
    const bMat = new THREE.MeshStandardMaterial({ color: b.col, roughness: 0.35, metalness: 0.18 });
    ownedMaterials.push(bMat);
    const btn = new THREE.Mesh(btnGeo, bMat);
    btn.position.set(b.x, b.y, 0.013);
    wheelGroup.add(btn);
  }

  // 3b. Low-poly gloved hands + forearms gripping left/right wheel handles (rotate synchronously with steerAngle)
  const gloveGeoParts = [];
  for (const s of [-1, 1]) {
    const palm = new THREE.BoxGeometry(0.036, 0.068, 0.032);
    palm.translate(s * 0.118, -0.008, 0.006);
    gloveGeoParts.push(palm);
    const thumb = new THREE.BoxGeometry(0.022, 0.020, 0.018);
    thumb.translate(s * 0.098, 0.010, 0.016);
    gloveGeoParts.push(thumb);
    const arm = new THREE.CylinderGeometry(0.020, 0.026, 0.17, 8);
    arm.rotateX(Math.PI * 0.56);
    arm.rotateZ(s * 0.34);
    arm.translate(s * 0.165, -0.095, 0.095);
    gloveGeoParts.push(arm);
  }
  const glovesGeo = mergeGeometries(gloveGeoParts, false);
  gloveGeoParts.forEach((g) => g.dispose());
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.08 });
  const glovesMesh = new THREE.Mesh(glovesGeo, gloveMat);
  glovesMesh.name = 'driverGlovedHands';
  wheelGroup.add(glovesMesh);
  ownedGeometries.push(glovesGeo);
  ownedMaterials.push(gloveMat);

  // 4. Centered 512x256 LCD telemetry screen mounted flush on wheel face
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;

  const geo = new THREE.PlaneGeometry(0.128, 0.068);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const screen = new THREE.Mesh(geo, mat);
  screen.position.set(0, 0.008, 0.012);
  wheelGroup.add(screen);
  ownedTextures.push(tex);
  ownedMaterials.push(mat);
  ownedGeometries.push(geo);

  let lastUpdateMs = 0;
  let lastGearStr = '';
  function updateOled(car, nowMs) {
    const gearStr = car.inReverse ? 'R' : car.speed < 0.8 && car.inThrottle < 0.05 ? 'N' : String(car.gear);
    const gearChanged = gearStr !== lastGearStr;
    if (!gearChanged && nowMs - lastUpdateMs < 40) return; // ~25 Hz or instant on gear change
    lastUpdateMs = nowMs;
    lastGearStr = gearStr;

    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 506, 250);

    // 15 RPM shift LEDs: 5 green (65-78%), 5 red (79-90%), 5 blue (91-100%), flash 10Hz at >96%
    const rpmPct = Math.max(0, Math.min(1, (car.rpm - 4200) / 10800));
    const flashOn = rpmPct <= 0.96 || Math.floor(nowMs / 50) % 2 === 0;
    for (let i = 0; i < 15; i++) {
      const thresh = 0.56 + i * 0.029;
      const isOn = rpmPct >= thresh && flashOn;
      ctx.fillStyle = isOn ? (i < 5 ? '#00e676' : i < 10 ? '#ff3b30' : '#38bdf8') : '#182235';
      ctx.fillRect(22 + i * 31.5, 16, 24, 24);
    }

    // Divider line
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(16, 52, 480, 3);

    // Center Gear (>= 45% height)
    ctx.fillStyle = car.inReverse ? '#ff5252' : '#ffffff';
    ctx.font = '900 132px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gearStr, 256, 134);

    // Left: Speed (KM/H)
    const kmhStr = String(Math.round(car.speed * 3.6)).padStart(3, ' ');
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('KM/H', 28, 90);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 46px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(kmhStr.trim(), 28, 144);

    // Right: ERS % & DRS
    const ersPct = Math.round(Math.max(0, Math.min(100, car.ers || 0)));
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`ERS ${ersPct}%`, 484, 90);
    ctx.fillStyle = car.drsActive ? '#00e676' : car.drsAvail ? '#ffd600' : '#475569';
    ctx.font = '900 38px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(car.drsActive ? 'DRS ON' : 'DRS', 484, 144);

    // Bottom ERS battery bar
    ctx.fillStyle = '#182235';
    ctx.fillRect(24, 198, 464, 30);
    ctx.fillStyle = car.ersActive ? '#38bdf8' : car.ersHarvesting ? '#00e676' : '#ffd600';
    ctx.fillRect(24, 198, Math.round(464 * (ersPct / 100)), 30);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 198, 464, 30);
    tex.needsUpdate = true;
  }

  return {
    group: steerPivot,
    wheelGroup,
    updateOled,
    ownedTextures,
    ownedMaterials,
    ownedGeometries,
    rotateWithSteer: true,
  };
}

function createGlbMirrorOverlay(sideSign) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 36;
  const ctx = canvas.getContext('2d');
  const radarTex = new THREE.CanvasTexture(canvas);
  radarTex.colorSpace = THREE.SRGBColorSpace;

  const holder = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.118, 0.032);
  const mat = new THREE.MeshBasicMaterial({
    map: radarTex,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const face = new THREE.Mesh(geo, mat);
  holder.add(face);
  // Seated flush inside decoded GLB cockpitDetailMesh side mirror glass (x: +-0.433..0.551, y: 0.636..0.666, z: -0.495..-0.491)
  holder.position.set(sideSign * 0.492, 0.651, -0.488);
  holder.rotation.y = -sideSign * 0.042;
  holder.visible = false;

  let usingLiveTex = false;
  function setLiveTexture(liveTex) {
    if (liveTex && !usingLiveTex) {
      mat.map = liveTex;
      mat.needsUpdate = true;
      face.scale.x = -1; // True mirror horizontal flip
      usingLiveTex = true;
    } else if (!liveTex && usingLiveTex) {
      mat.map = radarTex;
      mat.needsUpdate = true;
      face.scale.x = 1;
      usingLiveTex = false;
    }
  }

  let lastMs = 0;
  function updateMirror(threat, dist, nowMs) {
    if (usingLiveTex) return;
    if (nowMs - lastMs < 90) return;
    lastMs = nowMs;
    ctx.fillStyle = threat === 2 ? '#3f0c12' : threat === 1 ? '#362809' : '#0b1220';
    ctx.fillRect(0, 0, 128, 36);
    ctx.strokeStyle = threat === 2 ? '#ff3b30' : threat === 1 ? '#ffd600' : '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 124, 32);
    if (threat > 0) {
      const barW = Math.max(20, Math.min(104, (1 - Math.min(25, Math.max(0, dist)) / 25) * 104));
      ctx.fillStyle = threat === 2 ? 'rgba(255,59,48,0.35)' : 'rgba(255,214,0,0.3)';
      ctx.fillRect(12, 13, barW, 10);
      ctx.fillStyle = threat === 2 ? '#ff3b30' : '#ffd600';
      ctx.beginPath();
      ctx.arc(sideSign < 0 ? 18 : 110, 18, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.max(1, Math.round(dist))}m`, 64, 19);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CLEAR', 64, 19);
    }
    radarTex.needsUpdate = true;
  }

  return {
    holder,
    updateMirror,
    setLiveTexture,
    ownedTextures: [radarTex],
    ownedMaterials: [mat],
    ownedGeometries: [geo],
  };
}

function getSharedBrakeDiscGeo() {
  if (!sharedBrakeDiscGeo) {
    sharedBrakeDiscGeo = new THREE.RingGeometry(0.1, 0.2, 14);
    sharedBrakeDiscGeo.rotateY(Math.PI / 2);
  }
  return sharedBrakeDiscGeo;
}

function getSharedBlobShadowGeo() {
  if (!sharedBlobShadowGeo) {
    sharedBlobShadowGeo = new THREE.PlaneGeometry(2.55, 5.6);
  }
  return sharedBlobShadowGeo;
}

function getSharedLod2Assets(assets) {
  if (!sharedLod2BodyGeo) {
    const b1 = new THREE.BoxGeometry(0.72, 0.34, 3.6);
    b1.translate(0, 0.42, 0);
    const b2 = new THREE.BoxGeometry(1.88, 0.08, 0.42);
    b2.translate(0, 0.16, -2.55);
    const b3 = new THREE.BoxGeometry(1.08, 0.12, 0.36);
    b3.translate(0, 0.88, 2.25);
    const b4 = new THREE.BoxGeometry(1.45, 0.28, 1.45);
    b4.translate(0, 0.4, 0.2);
    sharedLod2BodyGeo = mergeGeometries([b1, b2, b3, b4], false);
    b1.dispose();
    b2.dispose();
    b3.dispose();
    b4.dispose();
  }
  if (!sharedLod2CarbonGeo) {
    const parts = [];
    const fl = new THREE.BoxGeometry(0.36, 0.72, 0.72);
    fl.translate(-0.92, 0.36, -1.78);
    parts.push(fl);
    const fr = new THREE.BoxGeometry(0.36, 0.72, 0.72);
    fr.translate(0.92, 0.36, -1.78);
    parts.push(fr);
    const rl = new THREE.BoxGeometry(0.42, 0.72, 0.72);
    rl.translate(-0.94, 0.36, 1.56);
    parts.push(rl);
    const rr = new THREE.BoxGeometry(0.42, 0.72, 0.72);
    rr.translate(0.94, 0.36, 1.56);
    parts.push(rr);
    const floor = new THREE.BoxGeometry(1.68, 0.06, 3.8);
    floor.translate(0, 0.12, 0.1);
    parts.push(floor);
    sharedLod2CarbonGeo = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
  }
  if (!sharedLod2CarbonMat) {
    sharedLod2CarbonMat = assets?.materials?.carbon || new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.75 });
  }
  return { bodyGeo: sharedLod2BodyGeo, carbonGeo: sharedLod2CarbonGeo, carbonMat: sharedLod2CarbonMat };
}

function paintGeometryVertexColors(geo, hex) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  const count = nonIdx.attributes.position.count;
  const cols = new Float32Array(count * 3);
  tmpColor.setHex(hex);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = tmpColor.r;
    cols[i * 3 + 1] = tmpColor.g;
    cols[i * 3 + 2] = tmpColor.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return nonIdx;
}

function createWheelGeometry(isFront, ringHex) {
  const r = CAR_SPEC.wheelRadius;
  const width = isFront ? 0.34 : 0.42;

  const tire = new THREE.CylinderGeometry(r, r, width, 20, 1);
  tire.rotateZ(Math.PI / 2);
  const tireColored = paintGeometryVertexColors(tire, 0x181a1f);
  tire.dispose();

  const rim = new THREE.CylinderGeometry(r * 0.6, r * 0.6, width + 0.014, 16, 1);
  rim.rotateZ(Math.PI / 2);
  const rimColored = paintGeometryVertexColors(rim, 0x5f6676);
  rim.dispose();

  const hub = new THREE.CylinderGeometry(r * 0.24, r * 0.24, width + 0.026, 10, 1);
  hub.rotateZ(Math.PI / 2);
  const hubColored = paintGeometryVertexColors(hub, 0xcbd5e1);
  hub.dispose();

  const ringOut = new THREE.TorusGeometry(r * 0.78, 0.024, 6, 20);
  ringOut.rotateY(Math.PI / 2);
  ringOut.translate(width * 0.505, 0, 0);
  const ringOutColored = paintGeometryVertexColors(ringOut, ringHex);
  ringOut.dispose();

  const ringIn = new THREE.TorusGeometry(r * 0.78, 0.024, 6, 20);
  ringIn.rotateY(Math.PI / 2);
  ringIn.translate(-width * 0.505, 0, 0);
  const ringInColored = paintGeometryVertexColors(ringIn, ringHex);
  ringIn.dispose();

  const ringStartVert =
    tireColored.attributes.position.count +
    rimColored.attributes.position.count +
    hubColored.attributes.position.count;

  const merged = mergeGeometries([tireColored, rimColored, hubColored, ringOutColored, ringInColored], false);
  tireColored.dispose();
  rimColored.dispose();
  hubColored.dispose();
  ringOutColored.dispose();
  ringInColored.dispose();
  merged.userData.ringStartVert = ringStartVert;
  return merged;
}

function setWheelCompoundColor(mesh, hex) {
  const geo = mesh.geometry;
  const start = geo.userData.ringStartVert;
  if (start == null || !geo.attributes.color) return;
  const colAttr = geo.attributes.color;
  tmpColor.setHex(hex);
  for (let i = start; i < colAttr.count; i++) {
    colAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
  }
  colAttr.needsUpdate = true;
}

function createSteeringWheelOled() {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x14171e, roughness: 0.42, metalness: 0.3 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.85, metalness: 0.05 });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.145, 0.028), bodyMat);
  const gripL = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.165, 0.036), gripMat);
  gripL.position.set(-0.155, -0.005, 0.004);
  const gripR = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.165, 0.036), gripMat);
  gripR.position.set(0.155, -0.005, 0.004);
  group.add(plate, gripL, gripR);

  const btnErs = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 8), new THREE.MeshStandardMaterial({ color: 0xff3b30 }));
  btnErs.rotation.x = Math.PI / 2;
  btnErs.position.set(-0.105, -0.035, 0.018);

  const btnDrs = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 8), new THREE.MeshStandardMaterial({ color: 0x00e676 }));
  btnDrs.rotation.x = Math.PI / 2;
  btnDrs.position.set(0.105, -0.035, 0.018);
  group.add(btnErs, btnDrs);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.092), new THREE.MeshBasicMaterial({ map: tex }));
  screen.position.set(0, 0.008, 0.016);
  group.add(screen);

  group.position.set(0, 0.66, -0.46);
  group.scale.setScalar(0.82);
  group.rotation.x = -0.26;

  let lastUpdateMs = 0;
  function updateOled(car, nowMs) {
    if (nowMs - lastUpdateMs < 65) return;
    lastUpdateMs = nowMs;
    ctx.fillStyle = '#06090f';
    ctx.fillRect(0, 0, 256, 128);
    const rpmFrac = Math.max(0, Math.min(1, (car.rpm - 5500) / 9000));
    const lit = Math.round(rpmFrac * 12);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i < lit ? (i < 4 ? '#00e676' : i < 8 ? '#ff3b30' : '#38bdf8') : '#1f2937';
      ctx.fillRect(14 + i * 19, 8, 14, 12);
    }
    const gearStr = car.inReverse ? 'R' : car.speed < 0.8 && car.inThrottle < 0.05 ? 'N' : String(car.gear);
    ctx.fillStyle = car.inReverse ? '#ff5252' : '#ffffff';
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(gearStr, 128, 78);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 21px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(Math.round(car.speed * 3.6)), 14, 72);

    ctx.fillStyle = car.drsActive ? '#00e676' : car.drsAvail ? '#ffd600' : '#475569';
    ctx.textAlign = 'right';
    ctx.fillText('DRS', 242, 72);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(14, 98, 228, 16);
    ctx.fillStyle = car.ersActive ? '#38bdf8' : '#ffd600';
    ctx.fillRect(14, 98, Math.round(228 * (car.ers / 100)), 16);
    tex.needsUpdate = true;
  }

  return { group, updateOled };
}

function createSideMirror(sideSign) {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const holder = new THREE.Group();
  const stalkGeo = new THREE.BoxGeometry(0.14, 0.025, 0.03);
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.45, metalness: 0.25 });
  const stalk = new THREE.Mesh(stalkGeo, stalkMat);
  stalk.position.set(-sideSign * 0.09, -0.02, 0);
  const housingGeo = new THREE.BoxGeometry(0.19, 0.088, 0.045);
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.4, metalness: 0.28 });
  const housing = new THREE.Mesh(housingGeo, housingMat);
  const faceGeo = new THREE.PlaneGeometry(0.165, 0.07);
  const faceMat = new THREE.MeshBasicMaterial({ map: tex });
  const mirrorFace = new THREE.Mesh(faceGeo, faceMat);
  mirrorFace.position.z = 0.024;
  holder.add(stalk, housing, mirrorFace);
  holder.position.set(sideSign * 0.5, 0.72, -0.52);
  holder.scale.setScalar(0.76);
  holder.rotation.y = sideSign * -0.26;
  holder.visible = false;

  let lastMs = 0;
  function updateMirror(threat, dist, nowMs) {
    if (nowMs - lastMs < 90) return;
    lastMs = nowMs;
    ctx.fillStyle = threat === 2 ? '#3f0c12' : threat === 1 ? '#362809' : '#0b1220';
    ctx.fillRect(0, 0, 96, 48);
    ctx.strokeStyle = threat === 2 ? '#ff3b30' : threat === 1 ? '#ffd600' : '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 92, 44);
    if (threat > 0) {
      const cy = Math.max(10, Math.min(38, 10 + (dist / 25) * 26));
      ctx.fillStyle = threat === 2 ? '#ff3b30' : '#ffd600';
      ctx.beginPath();
      ctx.arc(48, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CLEAR', 48, 28);
    }
    tex.needsUpdate = true;
  }

  return {
    holder,
    updateMirror,
    ownedTextures: [tex],
    ownedMaterials: [stalkMat, housingMat, faceMat],
    ownedGeometries: [stalkGeo, housingGeo, faceGeo],
  };
}

function buildProceduralF1Car(car, assets) {
  const root = new THREE.Group();
  const chassisPitchGroup = new THREE.Group();
  root.add(chassisPitchGroup);
  const bodyGroup = new THREE.Group();
  chassisPitchGroup.add(bodyGroup);

  const primaryHex = car.team.color;
  const accentHex = car.team.accent;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.35,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.3,
  });

  const paintGeos = [];
  const addPaintPart = (geo, hex, x, y, z, rx = 0, ry = 0, rz = 0) => {
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    if (rz) geo.rotateZ(rz);
    geo.translate(x, y, z);
    paintGeos.push(paintGeometryVertexColors(geo, hex));
    geo.dispose();
  };

  addPaintPart(new THREE.BoxGeometry(0.68, 0.34, 1.95), primaryHex, 0, 0.44, -0.15);
  addPaintPart(new THREE.BoxGeometry(0.46, 0.24, 1.05), primaryHex, 0, 0.36, -1.55, 0.07);
  addPaintPart(new THREE.BoxGeometry(0.28, 0.16, 0.78), primaryHex, 0, 0.27, -2.35, 0.11);
  addPaintPart(new THREE.BoxGeometry(0.18, 0.1, 0.36), accentHex, 0, 0.2, -2.82, 0.14);
  addPaintPart(new THREE.BoxGeometry(0.56, 0.32, 1.55), primaryHex, -0.58, 0.44, 0.18);
  addPaintPart(new THREE.BoxGeometry(0.56, 0.32, 1.55), primaryHex, 0.58, 0.44, 0.18);
  addPaintPart(new THREE.BoxGeometry(0.42, 0.26, 0.95), primaryHex, -0.44, 0.4, 1.25, 0, 0.16);
  addPaintPart(new THREE.BoxGeometry(0.42, 0.26, 0.95), primaryHex, 0.44, 0.4, 1.25, 0, -0.16);
  addPaintPart(new THREE.BoxGeometry(0.58, 0.065, 1.48), accentHex, -0.58, 0.6, 0.2);
  addPaintPart(new THREE.BoxGeometry(0.58, 0.065, 1.48), accentHex, 0.58, 0.6, 0.2);
  addPaintPart(new THREE.BoxGeometry(0.46, 0.44, 1.6), primaryHex, 0, 0.66, 0.96);
  addPaintPart(new THREE.BoxGeometry(0.05, 0.32, 1.22), accentHex, 0, 0.92, 1.12);
  addPaintPart(new THREE.BoxGeometry(0.26, 0.24, 0.56), primaryHex, 0, 0.96, 0.3);
  addPaintPart(new THREE.BoxGeometry(1.96, 0.045, 0.34), primaryHex, 0, 0.14, -2.7);
  addPaintPart(new THREE.BoxGeometry(1.9, 0.04, 0.22), accentHex, 0, 0.19, -2.52, 0.16);
  addPaintPart(new THREE.BoxGeometry(1.82, 0.036, 0.16), primaryHex, 0, 0.24, -2.38, 0.24);
  addPaintPart(new THREE.BoxGeometry(1.12, 0.055, 0.34), primaryHex, 0, 0.88, 2.28);
  addPaintPart(new THREE.BoxGeometry(0.96, 0.045, 0.22), accentHex, 0, 0.44, 2.26, 0.18);
  addPaintPart(new THREE.BoxGeometry(0.42, 0.055, 0.14), accentHex, 0, 1.15, 0.28);

  const bodyMesh = new THREE.Mesh(mergeGeometries(paintGeos, false), bodyMat);
  paintGeos.forEach((g) => g.dispose());
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  const carbonGeos = [];
  const addCarbonPart = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    if (rz) geo.rotateZ(rz);
    geo.translate(x, y, z);
    carbonGeos.push(geo.index ? geo.toNonIndexed() : geo.clone());
    geo.dispose();
  };

  addCarbonPart(new THREE.BoxGeometry(1.7, 0.055, 3.68), 0, 0.11, 0.24);
  addCarbonPart(new THREE.BoxGeometry(1.18, 0.22, 0.65), 0, 0.21, 2.02, -0.22);
  addCarbonPart(new THREE.BoxGeometry(0.48, 0.22, 0.08), -0.58, 0.45, -0.58);
  addCarbonPart(new THREE.BoxGeometry(0.48, 0.22, 0.08), 0.58, 0.45, -0.58);
  addCarbonPart(new THREE.BoxGeometry(0.045, 0.28, 0.56), -0.97, 0.25, -2.56);
  addCarbonPart(new THREE.BoxGeometry(0.045, 0.28, 0.56), 0.97, 0.25, -2.56);
  addCarbonPart(new THREE.BoxGeometry(0.045, 0.56, 0.58), -0.58, 0.78, 2.28);
  addCarbonPart(new THREE.BoxGeometry(0.045, 0.56, 0.58), 0.58, 0.78, 2.28);
  addCarbonPart(new THREE.BoxGeometry(1.66, 0.032, 0.1), 0, 0.39, -1.78);
  addCarbonPart(new THREE.BoxGeometry(1.66, 0.032, 0.1), 0, 0.26, -1.78);
  addCarbonPart(new THREE.BoxGeometry(1.68, 0.035, 0.12), 0, 0.36, 1.56);

  const carbonMesh = new THREE.Mesh(mergeGeometries(carbonGeos, false), assets.materials.carbon);
  carbonGeos.forEach((g) => g.dispose());
  carbonMesh.castShadow = true;
  carbonMesh.receiveShadow = true;
  bodyGroup.add(carbonMesh);

  const haloGeos = [];
  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.7, 0.16),
    new THREE.Vector3(-0.38, 0.9, -0.14),
    new THREE.Vector3(-0.24, 0.96, -0.42),
    new THREE.Vector3(0, 0.97, -0.52),
    new THREE.Vector3(0.24, 0.96, -0.42),
    new THREE.Vector3(0.38, 0.9, -0.14),
    new THREE.Vector3(0.34, 0.7, 0.16),
  ]);
  haloGeos.push(new THREE.TubeGeometry(haloCurve, 24, 0.021, 8, false));

  const haloPillar = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.58, -0.58),
    new THREE.Vector3(0, 0.78, -0.55),
    new THREE.Vector3(0, 0.97, -0.52),
  ]);
  haloGeos.push(new THREE.TubeGeometry(haloPillar, 8, 0.018, 8, false));
  const haloMesh = new THREE.Mesh(mergeGeometries(haloGeos, false), assets.materials.carbon);
  haloGeos.forEach((g) => g.dispose());
  bodyGroup.add(haloMesh);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 12, 10),
    new THREE.MeshPhysicalMaterial({ color: accentHex, roughness: 0.18, metalness: 0.25, clearcoat: 0.9 })
  );
  helmet.position.set(0, 0.75, 0.06);
  bodyGroup.add(helmet);

  const blobShadow = new THREE.Mesh(getSharedBlobShadowGeo(), assets.materials.blobShadow);
  blobShadow.rotation.x = -Math.PI / 2;
  blobShadow.position.set(0, 0.012, 0);
  chassisPitchGroup.add(blobShadow);

  const drsPivot = new THREE.Group();
  drsPivot.position.set(0, 1.02, 2.34);
  const drsFlap = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.045, 0.22),
    new THREE.MeshPhysicalMaterial({ color: accentHex, metalness: 0.35, roughness: 0.24, clearcoat: 0.9, envMapIntensity: 1.3 })
  );
  drsFlap.position.set(0, 0, -0.08);
  drsFlap.rotation.x = 0.22;
  drsPivot.add(drsFlap);
  bodyGroup.add(drsPivot);

  const rainLightMat = new THREE.MeshStandardMaterial({ color: 0xff1f1f, emissive: 0xff0000, emissiveIntensity: 0.4, roughness: 0.2 });
  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.05), rainLightMat);
  rainLight.position.set(0, 0.36, 2.42);
  const rainHalo = new THREE.Mesh(
    new THREE.CircleGeometry(0.18, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2222, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  rainHalo.position.set(0, 0, 0.04);
  rainLight.add(rainHalo);
  bodyGroup.add(rainLight);

  const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.2 });
  const ringHex = CAR_SPEC.compounds[car.compound]?.hex ?? 0xd92626;
  const wheelCoords = [
    { x: -0.92, y: CAR_SPEC.wheelRadius, z: -1.78, front: true },
    { x: 0.92, y: CAR_SPEC.wheelRadius, z: -1.78, front: true },
    { x: -0.94, y: CAR_SPEC.wheelRadius, z: 1.56, front: false },
    { x: 0.94, y: CAR_SPEC.wheelRadius, z: 1.56, front: false },
  ];
  const wheels = [];
  const frontSteerPivots = [];
  for (let i = 0; i < 4; i++) {
    const wc = wheelCoords[i];
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);
    const wMesh = new THREE.Mesh(createWheelGeometry(wc.front, ringHex), wheelMat);
    wMesh.castShadow = true;
    pivot.add(wMesh);
    chassisPitchGroup.add(pivot);
    wheels.push(wMesh);
    if (wc.front) frontSteerPivots.push(pivot);
  }

  let oled = null;
  let mirrorL = null;
  let mirrorR = null;
  if (car.controllerType === 'local') {
    oled = createSteeringWheelOled();
    bodyGroup.add(oled.group);
    mirrorL = createSideMirror(-1);
    mirrorR = createSideMirror(1);
    bodyGroup.add(mirrorL.holder, mirrorR.holder);
  }

  return {
    root,
    chassisPitchGroup,
    bodyGroup,
    lod2Group: null,
    lod1HiddenNodes: [],
    haloNodes: [haloMesh],
    helmet,
    blobShadow,
    drsPivot,
    rainLightMat,
    wheels,
    frontSteerPivots,
    oled,
    mirrorL,
    mirrorR,
  };
}

const COMPOUND_RING_HEX = {
  soft: 0xef4444,
  medium: 0xfacc15,
  hard: 0xf8fafc,
  inter: 0x22c55e,
  wet: 0x3b82f6,
};

function resolveTeamLivery(team, fallbackIndex = 0, overrides = {}) {
  const srcTeam = team?.livery ? team : getTeamById(team?.id);
  const base = srcTeam?.livery || {
    primary: team?.color ?? 0xe10600,
    secondary: team?.accent ?? 0x141821,
    suit: team?.color ?? 0xb91c1c,
    helmet: team?.accent ?? 0xf8fafc,
    num: String(fallbackIndex + 1).padStart(2, '0'),
    code: (team?.driver || 'F1').slice(0, 3).toUpperCase(),
    sponsor: 'APEX OIL',
    ink: '#ffffff',
    accent: '#ffd600',
  };
  return {
    ...base,
    ...(overrides.num ? { num: String(overrides.num).padStart(2, '0').slice(0, 2) } : {}),
    ...(overrides.code ? { code: String(overrides.code).slice(0, 3).toUpperCase() } : {}),
  };
}

const TEAM_MAT_NAMES = new Set([
  'mat_body_primary',
  'mat_body_secondary',
  'mat_driver_suit',
  'mat_helmet',
  'mat_tire_compound',
  'mat_team_decal',
  'mat_rain_light',
]);
const AI_STANDARD_MAT_NAMES = new Set(['mat_body_primary', 'mat_body_secondary', 'mat_helmet']);
const LOD1_HIDE_NAMES = new Set([
  'cockpitDetailMesh',
  'driverSuitMesh',
  'brakeCaliperFL',
  'brakeCaliperFR',
  'liveryDecalsMesh',
  'wheelFLCompoundRing',
  'wheelFRCompoundRing',
  'wheelRLCompoundRing',
  'wheelRRCompoundRing',
]);
const SHADOW_CASTER_LOCAL = new Set([
  'chassisPrimaryMesh',
  'floorBargeboardsMesh',
  'wheelFLMesh',
  'wheelFRMesh',
  'wheelRLMesh',
  'wheelRRMesh',
]);
const SHADOW_CASTER_AI = new Set([
  'chassisPrimaryMesh',
  'floorBargeboardsMesh',
]);

function createTeamDecalTexture(livery) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  const secHex = '#' + (livery.secondary || 0x141821).toString(16).padStart(6, '0');
  const accHex = livery.accent || '#ffd600';
  const motifHash = (livery.code || 'APX').charCodeAt(0) % 4;

  // Distinct per-team geometric motifs (0 extra draw calls)
  if (motifHash === 0) {
    // Twin diagonal speed stripes
    ctx.fillStyle = accHex;
    ctx.beginPath();
    ctx.moveTo(32, 314);
    ctx.lineTo(480, 286);
    ctx.lineTo(466, 308);
    ctx.lineTo(18, 336);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = secHex;
    ctx.beginPath();
    ctx.moveTo(46, 342);
    ctx.lineTo(462, 316);
    ctx.lineTo(450, 332);
    ctx.lineTo(34, 358);
    ctx.closePath();
    ctx.fill();
  } else if (motifHash === 1) {
    // Bold racing chevron
    ctx.fillStyle = accHex;
    ctx.beginPath();
    ctx.moveTo(48, 344);
    ctx.lineTo(256, 288);
    ctx.lineTo(464, 344);
    ctx.lineTo(436, 358);
    ctx.lineTo(256, 312);
    ctx.lineTo(76, 358);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = secHex;
    ctx.fillRect(96, 342, 320, 10);
  } else if (motifHash === 2) {
    // Checkered wing trim bar
    const sq = 20;
    for (let x = 56; x < 456; x += sq) {
      ctx.fillStyle = ((x / sq) | 0) % 2 === 0 ? accHex : secHex;
      ctx.fillRect(x, 304, sq, 16);
      ctx.fillStyle = ((x / sq) | 0) % 2 === 0 ? secHex : accHex;
      ctx.fillRect(x, 320, sq, 14);
    }
  } else {
    // Tapered aero slash & sidebars
    ctx.fillStyle = secHex;
    ctx.fillRect(28, 304, 456, 28);
    ctx.fillStyle = accHex;
    ctx.beginPath();
    ctx.moveTo(28, 332);
    ctx.lineTo(484, 304);
    ctx.lineTo(484, 318);
    ctx.lineTo(28, 346);
    ctx.closePath();
    ctx.fill();
  }

  // Fictional F1 sponsor wordmark
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = "900 44px system-ui, -apple-system, 'Arial Black', sans-serif";
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(8,12,20,0.9)';
  const sponsor = livery.sponsor || 'APEX OIL';
  ctx.strokeText(sponsor, 256, 62);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(sponsor, 256, 62);

  // Subtle wing trim accent under sponsor
  ctx.fillStyle = accHex;
  ctx.fillRect(146, 88, 220, 6);

  // Car number
  ctx.font = "900 italic 194px system-ui, -apple-system, 'Arial Black', sans-serif";
  ctx.lineWidth = 22;
  ctx.strokeStyle = 'rgba(8,12,20,0.9)';
  ctx.strokeText(livery.num, 256, 188);
  ctx.fillStyle = livery.ink || '#ffffff';
  ctx.fillText(livery.num, 256, 188);

  // 3-letter team/driver code
  ctx.font = "900 96px system-ui, -apple-system, 'Arial Black', sans-serif";
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(8,12,20,0.9)';
  ctx.strokeText(livery.code, 256, 418);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(livery.code, 256, 418);

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function toStandardMaterial(srcMat) {
  return new THREE.MeshStandardMaterial({
    name: srcMat.name,
    color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff),
    metalness: srcMat.metalness ?? 0.14,
    roughness: srcMat.roughness ?? 0.36,
    map: srcMat.map || null,
    normalMap: srcMat.normalMap || null,
    roughnessMap: srcMat.roughnessMap || null,
    metalnessMap: srcMat.metalnessMap || null,
    envMapIntensity: srcMat.envMapIntensity ?? 1.15,
  });
}

function buildGlbF1Car(car, assets) {
  const root = new THREE.Group();
  const chassisPitchGroup = new THREE.Group();
  root.add(chassisPitchGroup);
  const bodyGroup = assets.carModel.clone(true);
  chassisPitchGroup.add(bodyGroup);

  const isLocal = car.controllerType === 'local' || car.isPlayer;
  const livery = resolveTeamLivery(car.team, car.id || 0);

  const matCache = new Map();
  const ownedMaterials = [];
  const ownedTextures = [];
  const ownedGeometries = [];
  const shadowMeshes = [];
  const lod1HiddenNodes = [];
  let decalTex = null;
  let tireCompoundMat = null;
  let rainLightMat = null;

  bodyGroup.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.receiveShadow = true;
    const isShadowCaster = (isLocal ? SHADOW_CASTER_LOCAL : SHADOW_CASTER_AI).has(obj.name);
    obj.castShadow = isLocal && isShadowCaster;
    if (isShadowCaster) shadowMeshes.push(obj);
    if (!isLocal && LOD1_HIDE_NAMES.has(obj.name)) {
      lod1HiddenNodes.push(obj);
    }

    const srcMat = obj.material;
    if (!srcMat || !srcMat.name) return;
    const matName = srcMat.name;
    if (!TEAM_MAT_NAMES.has(matName)) return;

    let mat = matCache.get(matName);
    if (!mat) {
      mat = !isLocal && AI_STANDARD_MAT_NAMES.has(matName) ? toStandardMaterial(srcMat) : srcMat.clone();
      if (matName === 'mat_body_primary') {
        mat.color.setHex(livery.primary);
      } else if (matName === 'mat_body_secondary') {
        mat.color.setHex(livery.secondary);
      } else if (matName === 'mat_driver_suit') {
        mat.color.setHex(livery.suit);
      } else if (matName === 'mat_helmet') {
        mat.color.setHex(livery.helmet);
      } else if (matName === 'mat_tire_compound') {
        mat.color.setHex(COMPOUND_RING_HEX[car.compound] || 0xef4444);
        tireCompoundMat = mat;
      } else if (matName === 'mat_team_decal') {
        decalTex = createTeamDecalTexture(livery);
        ownedTextures.push(decalTex);
        mat.map = decalTex;
        mat.transparent = true;
        mat.opacity = 1;
        mat.alphaTest = 0.02;
        mat.depthWrite = false;
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = -2;
        mat.needsUpdate = true;
      } else if (matName === 'mat_rain_light') {
        mat.emissive = new THREE.Color(0xff0000);
        mat.emissiveIntensity = 0.35;
        rainLightMat = mat;
      }
      matCache.set(matName, mat);
      ownedMaterials.push(mat);
    }
    obj.material = mat;
  });

  // Lightweight 2-draw-call LOD2 proxy for far AI cars (>= 70m)
  let lod2Group = null;
  if (!isLocal) {
    const lod2Assets = getSharedLod2Assets(assets);
    const lod2BodyMat = matCache.get('mat_body_primary') || new THREE.MeshStandardMaterial({ color: livery.primary, roughness: 0.4 });
    lod2Group = new THREE.Group();
    lod2Group.visible = false;
    lod2Group.add(new THREE.Mesh(lod2Assets.bodyGeo, lod2BodyMat));
    lod2Group.add(new THREE.Mesh(lod2Assets.carbonGeo, lod2Assets.carbonMat));
    chassisPitchGroup.add(lod2Group);
  }

  // Keep Cockpit OLED & Radar Mirrors in a sibling group outside bodyGroup
  // so auditV14Glb's bodyGroup traversal (sharedGeoAll/sharedBaseMats) stays pure.
  let cockpitExtrasGroup = null;
  let oled = null;
  let mirrorL = null;
  let mirrorR = null;
  if (isLocal) {
    cockpitExtrasGroup = new THREE.Group();
    cockpitExtrasGroup.name = 'cockpitExtrasGroup';
    chassisPitchGroup.add(cockpitExtrasGroup);

    oled = createGlbFlatOled();
    cockpitExtrasGroup.add(oled.group);
    ownedTextures.push(...oled.ownedTextures);
    ownedMaterials.push(...oled.ownedMaterials);
    ownedGeometries.push(...oled.ownedGeometries);

    mirrorL = createGlbMirrorOverlay(-1);
    mirrorR = createGlbMirrorOverlay(1);
    cockpitExtrasGroup.add(mirrorL.holder, mirrorR.holder);
    for (const mir of [mirrorL, mirrorR]) {
      ownedTextures.push(...mir.ownedTextures);
      ownedMaterials.push(...mir.ownedMaterials);
      ownedGeometries.push(...mir.ownedGeometries);
    }
  }

  const wheelFL = bodyGroup.getObjectByName('wheelFL');
  const wheelFR = bodyGroup.getObjectByName('wheelFR');
  const wheelRL = bodyGroup.getObjectByName('wheelRL');
  const wheelRR = bodyGroup.getObjectByName('wheelRR');
  const steerPivotFL = bodyGroup.getObjectByName('steerPivotFL');
  const steerPivotFR = bodyGroup.getObjectByName('steerPivotFR');
  const drsFlap = bodyGroup.getObjectByName('drsFlap');
  const helmet = bodyGroup.getObjectByName('driverHelmetMesh');

  const wheels = [wheelFL, wheelFR, wheelRL, wheelRR].filter(Boolean);
  const frontSteerPivots = [steerPivotFL, steerPivotFR].filter(Boolean);

  // Motion-blur spoke discs on wheels (> 120 km/h) using module-scoped shared assets
  const spokeAssets = getSharedSpokeBlurAssets();
  const spokeBlurMat = new THREE.MeshBasicMaterial({
    map: spokeAssets.tex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ownedMaterials.push(spokeBlurMat);
  const spokeBlurs = [];
  const wheelSideSign = [
    { w: wheelFL, sx: -0.155 },
    { w: wheelFR, sx: 0.155 },
    { w: wheelRL, sx: -0.185 },
    { w: wheelRR, sx: 0.185 },
  ];
  for (let i = 0; i < wheelSideSign.length; i++) {
    const { w, sx } = wheelSideSign[i];
    if (!w) continue;
    const disc = new THREE.Mesh(spokeAssets.geo, spokeBlurMat);
    disc.position.set(sx, 0, 0);
    disc.visible = false;
    w.add(disc);
    spokeBlurs.push(disc);
  }

  const haloNodes = [];
  bodyGroup.traverse((child) => {
    if (child.name && child.name.toLowerCase().includes('halo')) {
      haloNodes.push(child);
    }
  });

  const blobShadow = new THREE.Mesh(getSharedBlobShadowGeo(), assets.materials.blobShadow);
  blobShadow.rotation.x = -Math.PI / 2;
  blobShadow.position.set(0, 0.025, 0);
  blobShadow.renderOrder = 1;
  chassisPitchGroup.add(blobShadow);

  // Upgrade body/halo/helmet physical clearcoat for crisp PBR reflections
  if (matCache) {
    for (const key of ['mat_body_primary', 'mat_body_secondary', 'mat_helmet']) {
      const m = matCache.get(key);
      if (m && m.isMeshPhysicalMaterial) {
        m.clearcoat = 1.0;
        m.clearcoatRoughness = 0.12;
        if (key !== 'mat_body_secondary') m.metalness = Math.max(0.25, Math.min(0.4, m.metalness || 0.28));
      }
    }
  }

  if (!rainLightMat) {
    rainLightMat = new THREE.MeshStandardMaterial({ color: 0xff1f1f, emissive: 0xff0000, emissiveIntensity: 0.4 });
    ownedMaterials.push(rainLightMat);
    const fbGeo = new THREE.BoxGeometry(0.08, 0.14, 0.05);
    ownedGeometries.push(fbGeo);
    const fallbackLight = new THREE.Mesh(fbGeo, rainLightMat);
    fallbackLight.position.set(0, 0.36, 2.55);
    bodyGroup.add(fallbackLight);
  }

  return {
    root,
    chassisPitchGroup,
    cockpitExtrasGroup,
    bodyGroup,
    lod2Group,
    lod1HiddenNodes,
    haloNodes,
    helmet: helmet || null,
    blobShadow,
    drsPivot: drsFlap || null,
    rainLightMat,
    tireCompoundMat,
    wheels,
    spokeBlurs,
    spokeBlurMat,
    frontSteerPivots,
    oled,
    mirrorL,
    mirrorR,
    isV14Glb: !!assets.carModelIsV14Glb,
    livery,
    matCache,
    ownedMaterials,
    ownedTextures,
    ownedGeometries,
    shadowMeshes,
    decalTex,
    nodes: {
      wheelFL,
      wheelFR,
      wheelRL,
      wheelRR,
      steerPivotFL,
      steerPivotFR,
      drsFlap,
      rainLight: bodyGroup.getObjectByName('rainLight'),
    },
  };
}

export function attachCarVisuals(car, scene, assets) {
  const rig = assets.carModel ? buildGlbF1Car(car, assets) : buildProceduralF1Car(car, assets);
  scene.add(rig.root);

  let labelCanvas = null;
  let labelCtx = null;
  let labelTex = null;
  let spriteMat = null;
  let nameTagSprite = null;

  function ensureNameTagSprite() {
    if (nameTagSprite) return nameTagSprite;
    labelCanvas = document.createElement('canvas');
    labelCanvas.width = 256;
    labelCanvas.height = 64;
    labelCtx = labelCanvas.getContext('2d');
    labelTex = new THREE.CanvasTexture(labelCanvas);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    spriteMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false, depthWrite: false });
    nameTagSprite = new THREE.Sprite(spriteMat);
    nameTagSprite.position.set(0, 1.72, 0);
    nameTagSprite.scale.set(2.5, 0.62, 1);
    nameTagSprite.visible = false;
    nameTagSprite.renderOrder = 10;
    rig.root.add(nameTagSprite);
    car.nameTagSprite = nameTagSprite;
    return nameTagSprite;
  }

  car.nameTagSprite = null;
  car.visualRig = rig;
  rig._lod = 0;

  if (rig.wheels && rig.wheels.length > 0) {
    const discGeo = getSharedBrakeDiscGeo();
    rig.brakeGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff4d00,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    rig.brakeDiscs = [];
    for (let i = 0; i < rig.wheels.length; i++) {
      const disc = new THREE.Mesh(discGeo, rig.brakeGlowMat);
      disc.visible = false;
      rig.wheels[i].add(disc);
      rig.brakeDiscs.push(disc);
    }
    if (rig.ownedMaterials) rig.ownedMaterials.push(rig.brakeGlowMat);
  }

  car.setDriverLabel = (name, color = '#00e5ff', show = false) => {
    if (!show || !name) {
      if (nameTagSprite) nameTagSprite.visible = false;
      return;
    }
    const sprite = ensureNameTagSprite();
    sprite.visible = true;
    labelCtx.clearRect(0, 0, 256, 64);
    labelCtx.fillStyle = 'rgba(7, 11, 20, 0.82)';
    labelCtx.fillRect(10, 10, 236, 44);
    labelCtx.fillStyle = color;
    labelCtx.fillRect(10, 10, 8, 44);
    labelCtx.strokeStyle = 'rgba(255,255,255,0.28)';
    labelCtx.lineWidth = 2;
    labelCtx.strokeRect(10, 10, 236, 44);
    labelCtx.fillStyle = '#f8fafc';
    labelCtx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    labelCtx.textAlign = 'center';
    labelCtx.textBaseline = 'middle';
    labelCtx.fillText(String(name).slice(0, 14), 132, 33);
    labelTex.needsUpdate = true;
  };

  car.mesh = rig.root;

  car.setCompoundVisual = (compound) => {
    const hex = COMPOUND_RING_HEX[compound] ?? CAR_SPEC.compounds[compound]?.hex ?? 0xef4444;
    if (rig.tireCompoundMat) {
      rig.tireCompoundMat.color.setHex(hex);
      rig.tireCompoundMat.needsUpdate = true;
    } else {
      for (let i = 0; i < rig.wheels.length; i++) {
        setWheelCompoundColor(rig.wheels[i], hex);
      }
    }
  };

  car.setCastShadowEnabled = (enabled) => {
    if (rig._shadowOn === enabled) return;
    rig._shadowOn = enabled;
    if (rig.shadowMeshes) {
      for (let i = 0; i < rig.shadowMeshes.length; i++) {
        rig.shadowMeshes[i].castShadow = enabled;
      }
    }
    if (rig.blobShadow) {
      rig.blobShadow.visible = !enabled || car.controllerType === 'local';
    }
  };

  car.setLodLevel = (lod) => {
    if (rig._lod === lod || car.controllerType === 'local' || !rig.lod2Group) return;
    rig._lod = lod;
    const isLod2 = lod >= 2;
    rig.bodyGroup.visible = !isLod2;
    rig.lod2Group.visible = isLod2;
    if (!isLod2 && rig.lod1HiddenNodes && rig.lod1HiddenNodes.length > 0) {
      const showDetail = lod === 0;
      for (let i = 0; i < rig.lod1HiddenNodes.length; i++) {
        rig.lod1HiddenNodes[i].visible = showDetail;
      }
    }
    if (lod >= 1) {
      if (rig.spokeBlurs) {
        for (let i = 0; i < rig.spokeBlurs.length; i++) rig.spokeBlurs[i].visible = false;
      }
      if (rig.brakeDiscs) {
        for (let i = 0; i < rig.brakeDiscs.length; i++) rig.brakeDiscs[i].visible = false;
      }
    }
  };

  car.applyTeamLivery = (team, opts = {}) => {
    if (!team) return;
    car.team = team;
    const nextLivery = resolveTeamLivery(team, car.id || 0, opts);
    rig.livery = nextLivery;

    if (rig.matCache) {
      const pMat = rig.matCache.get('mat_body_primary');
      if (pMat) pMat.color.setHex(nextLivery.primary);
      const sMat = rig.matCache.get('mat_body_secondary');
      if (sMat) sMat.color.setHex(nextLivery.secondary);
      const suMat = rig.matCache.get('mat_driver_suit');
      if (suMat) suMat.color.setHex(nextLivery.suit);
      const hMat = rig.matCache.get('mat_helmet');
      if (hMat) hMat.color.setHex(nextLivery.helmet);
      const dMat = rig.matCache.get('mat_team_decal');
      if (dMat) {
        const oldTex = rig.decalTex;
        const newTex = createTeamDecalTexture(nextLivery);
        dMat.map = newTex;
        dMat.needsUpdate = true;
        rig.decalTex = newTex;
        if (rig.ownedTextures) {
          const oldIdx = oldTex ? rig.ownedTextures.indexOf(oldTex) : -1;
          if (oldIdx >= 0) rig.ownedTextures.splice(oldIdx, 1);
          rig.ownedTextures.push(newTex);
        }
        oldTex?.dispose?.();
      }
    } else if (rig.bodyGroup) {
      // Procedural fallback rig: update first mesh vertex/material color safely if present
      rig.bodyGroup.traverse((obj) => {
        if (obj.isMesh && obj.material && obj.material.isMeshPhysicalMaterial && !obj.material.vertexColors) {
          obj.material.color.setHex(nextLivery.primary);
        }
      });
    }
  };

  car.disposeVisuals = () => {
    if (rig.ownedTextures) {
      for (let i = 0; i < rig.ownedTextures.length; i++) rig.ownedTextures[i]?.dispose?.();
      rig.ownedTextures.length = 0;
    }
    if (rig.ownedMaterials) {
      for (let i = 0; i < rig.ownedMaterials.length; i++) rig.ownedMaterials[i]?.dispose?.();
      rig.ownedMaterials.length = 0;
    }
    if (rig.ownedGeometries) {
      for (let i = 0; i < rig.ownedGeometries.length; i++) rig.ownedGeometries[i]?.dispose?.();
      rig.ownedGeometries.length = 0;
    }
    labelTex?.dispose();
    spriteMat?.dispose();
  };

  const wheelRadiusRatio = rig.isV14Glb ? CAR_SPEC.wheelRadius / 0.337 : 1;

  car.updateVisuals = (camMode, nowMs, allCars, isWetOrNight) => {
    const dtSec = car._lastVisMs ? Math.min(0.05, Math.max(0.001, (nowMs - car._lastVisMs) * 0.001)) : 0.016;
    car._lastVisMs = nowMs;
    rig.root.position.set(car.renderX, car.renderY + (car.suspensionBump || 0), car.renderZ);
    rig.root.rotation.y = car.renderHeading;
    rig.chassisPitchGroup.rotation.x = car.roadSlope || 0;
    rig.chassisPitchGroup.rotation.z = car.roadBank || 0;
    rig.bodyGroup.rotation.x = car.pitch;
    rig.bodyGroup.rotation.z = car.roll;

    if (rig._lod < 2) {
      const spinX = -car.wheelSpin * wheelRadiusRatio;
      for (let i = 0; i < rig.wheels.length; i++) {
        rig.wheels[i].rotation.x = spinX;
      }
      if (rig._lod === 0 && rig.spokeBlurMat && rig.spokeBlurs) {
        const kmh = car.speed * 3.6;
        const blurOp = kmh > 120 ? Math.min(0.65, ((kmh - 120) / 160) * 0.65) : 0;
        rig.spokeBlurMat.opacity = blurOp;
        const showBlur = blurOp > 0.02;
        for (let i = 0; i < rig.spokeBlurs.length; i++) {
          rig.spokeBlurs[i].visible = showBlur;
        }
      }
      for (let i = 0; i < rig.frontSteerPivots.length; i++) {
        rig.frontSteerPivots[i].rotation.y = -car.steerAngle;
      }
      if (rig.drsPivot) {
        const targetDrs = car.drsActive ? -0.52 : 0; // ~30° DRS flap opening in ~150ms
        const drsBlend = 1 - Math.exp(-18 * dtSec);
        rig.drsPivot.rotation.x += (targetDrs - rig.drsPivot.rotation.x) * drsBlend;
      }

      const blinkLight =
        isWetOrNight ||
        car.compound === 'inter' ||
        car.compound === 'wet' ||
        car.inBrake > 0.35 ||
        car.inPitLane ||
        car.ers < 25 ||
        (!car.ersActive && car.ers < 95 && car.inThrottle < 0.2);

      if (rig.rainLightMat) {
        rig.rainLightMat.emissiveIntensity = blinkLight ? (Math.sin(nowMs * 0.022) > 0 ? 3.4 : 0.25) : 0.2;
      }

      if (rig._lod === 0 && rig.brakeGlowMat && rig.brakeDiscs) {
        const heating = car.inBrake > 0.25 && car.speed > 14 ? car.inBrake * Math.min(1, car.speed / 55) * 0.14 : 0;
        car._brakeHeat = Math.max(0, Math.min(1, (car._brakeHeat || 0) * Math.exp(-4.5 * dtSec) + heating));
        const showGlow = car._brakeHeat > 0.04;
        rig.brakeGlowMat.opacity = car._brakeHeat * 0.88;
        for (let i = 0; i < rig.brakeDiscs.length; i++) {
          rig.brakeDiscs[i].visible = showGlow;
        }
      }
    }

    if (car.controllerType === 'local') {
      const isCockpit = camMode === 1;
      if (rig.helmet) rig.helmet.visible = !isCockpit;
      if (rig.oled) {
        rig.oled.group.visible = isCockpit;
        if (isCockpit) {
          const rawTarget =
            Math.abs(car.inSteer || 0) > 0.01 ? -car.inSteer * 0.72 : -car.steerAngle * 2.4;
          const clampedTarget = Math.max(-0.785, Math.min(0.785, rawTarget));
          car._wheelVisRotZ = (car._wheelVisRotZ || 0) + (clampedTarget - (car._wheelVisRotZ || 0)) * (1 - Math.exp(-20 * dtSec));
          if (rig.oled.wheelGroup) {
            rig.oled.wheelGroup.rotation.z = car._wheelVisRotZ;
          } else if (rig.oled.rotateWithSteer !== false) {
            rig.oled.group.rotation.z = car._wheelVisRotZ;
          }
          rig.oled.updateOled(car, nowMs);
        }
      }
      if (rig.mirrorL && rig.mirrorR) {
        rig.mirrorL.holder.visible = isCockpit;
        rig.mirrorR.holder.visible = isCockpit;
        if (isCockpit) {
          const sinH = Math.sin(car.renderHeading);
          const cosH = Math.cos(car.renderHeading);
          const fwdX = -sinH;
          const fwdZ = -cosH;
          const rightX = cosH;
          const rightZ = -sinH;
          let threatL = 0;
          let distL = 25;
          let threatR = 0;
          let distR = 25;

          for (let i = 0; i < allCars.length; i++) {
            const other = allCars[i];
            if (other === car || !other.active) continue;
            const dx = other.renderX - car.renderX;
            const dz = other.renderZ - car.renderZ;
            const along = dx * fwdX + dz * fwdZ;
            if (along < -1 && along > -25) {
              const lat = dx * rightX + dz * rightZ;
              const d = -along;
              const lvl = d < 9 ? 2 : 1;
              if (lat <= 0.5 && d < distL) {
                distL = d;
                threatL = lvl;
              }
              if (lat >= -0.5 && d < distR) {
                distR = d;
                threatR = lvl;
              }
            }
          }
          rig.mirrorL.updateMirror(threatL, distL, nowMs);
          rig.mirrorR.updateMirror(threatR, distR, nowMs);
        }
      }
    }
  };

  return rig;
}
