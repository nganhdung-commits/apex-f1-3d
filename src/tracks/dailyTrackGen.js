import * as THREE from 'three';

export const TOPO_NAMES = [
  'L-Boomerang',
  'Speed-Triangle',
  'Infield-Bowl',
  'Twin-Lobe',
  'Twin-Straight',
  'Flowing-Star',
  'Harbor-Tight',
  'OldTown-Chicane',
];

export const BIOMES = ['alpine', 'desert', 'coastal', 'city'];

export const BIOME_LABELS = {
  alpine: 'Alpine Valley',
  desert: 'Desert Night GP',
  coastal: 'Coastal GP',
  city: 'City Park GP',
};

export const DAILY_STYLES = ['street', 'hybrid', 'circuit'];

export const DAILY_STYLE_LABELS = {
  street: 'Street',
  hybrid: 'Hybrid',
  circuit: 'GP',
};

const BIOME_THEMES = {
  alpine: ['day', 'day', 'day', 'rain'],
  desert: ['sunset', 'night'],
  coastal: ['day', 'sunset'],
  city: ['night', 'sunset'],
};

export function hashString(str) {
  const s = String(str || '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayDateSeed(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function makeRandomDailySeed(excludeSeed = '') {
  const chars = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 16; attempt++) {
    let code = 'RND-';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (code !== excludeSeed) return code;
  }
  return `RND-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function sanitizeDailySeed(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 24);
  return cleaned || getTodayDateSeed();
}

export function buildTopologyLocal(topoIdx, rng) {
  const r = (lo, hi) => lo + rng() * (hi - lo);
  const idx = ((topoIdx % TOPO_NAMES.length) + TOPO_NAMES.length) % TOPO_NAMES.length;

  // Harbor-Tight uses a shorter Monaco-style start/finish harbor straight
  if (idx === 6) {
    return [
      [0, 0],
      [0, -160],
      [0, -320],
      [0, -480],
      [0, -610],
      // T1 Sainte-Devote 90-deg right & uphill climb toward Casino Square
      [r(75, 115), r(-725, -675)],
      [r(215, 275), r(-765, -705)],
      [r(390, 470), r(-820, -740)],
      [r(560, 645), r(-780, -700)],
      // Mirabeau downhill into sharp Fairmont-style hairpin
      [r(660, 740), r(-625, -545)],
      [r(545, 620), r(-520, -445)],
      [r(665, 735), r(-430, -370)],
      [r(660, 725), r(-325, -270)],
      // Portier & harborfront straight
      [r(525, 595), r(-245, -180)],
      [r(640, 725), r(-90, -15)],
      [r(650, 735), r(95, 175)],
      // Wall-hugging harbor chicane & Swimming Pool S-complex
      [r(515, 585), r(205, 275)],
      [r(435, 500), r(145, 210)],
      [r(345, 415), r(235, 305)],
      [r(225, 290), r(285, 355)],
      [r(155, 215), r(185, 245)],
      [r(95, 145), r(255, 315)],
      // Rascasse exit back onto main straight
      [r(60, 95), r(185, 235)],
      [0, 120],
    ];
  }

  const pts = [
    [0, 0],
    [0, -200],
    [0, -400],
    [0, -600],
    [0, -740],
  ];

  switch (idx) {
    case 0: // L-Boomerang
      pts.push(
        [r(100, 160), r(-940, -860)],
        [r(280, 380), r(-1040, -940)],
        [r(460, 560), r(-860, -760)],
        [r(360, 440), r(-660, -560)],
        [r(520, 640), r(-480, -380)],
        [r(440, 540), r(-280, -180)],
        [r(760, 940), r(-140, -40)],
        [r(1080, 1280), r(20, 140)],
        [r(1120, 1300), r(240, 340)],
        [r(820, 980), r(340, 440)],
        [r(520, 660), r(220, 300)],
        [r(260, 380), r(360, 460)],
        [r(110, 170), r(280, 360)]
      );
      break;
    case 1: // Speed-Triangle
      pts.push(
        [r(100, 160), r(-890, -830)],
        [r(210, 270), r(-840, -780)],
        [r(290, 370), r(-970, -900)],
        [r(640, 780), r(-780, -680)],
        [r(980, 1140), r(-560, -460)],
        [r(1160, 1320), r(-360, -240)],
        [r(1020, 1160), r(-140, -40)],
        [r(840, 960), r(-20, 60)],
        [r(860, 980), r(130, 210)],
        [r(540, 680), r(290, 390)],
        [r(240, 340), r(390, 480)],
        [r(105, 160), r(290, 360)]
      );
      break;
    case 2: // Infield-Bowl
      pts.push(
        [r(110, 170), r(-880, -820)],
        [r(340, 460), r(-960, -880)],
        [r(680, 820), r(-880, -780)],
        [r(920, 1080), r(-620, -500)],
        [r(720, 840), r(-440, -340)],
        [r(340, 450), r(-420, -320)],
        [r(290, 380), r(-240, -160)],
        [r(660, 780), r(-160, -80)],
        [r(860, 1020), r(20, 120)],
        [r(560, 680), r(180, 260)],
        [r(340, 460), r(340, 440)],
        [r(120, 190), r(290, 360)]
      );
      break;
    case 3: // Twin-Lobe
      pts.push(
        [r(120, 190), r(-920, -840)],
        [r(420, 540), r(-1060, -960)],
        [r(820, 980), r(-980, -860)],
        [r(940, 1100), r(-680, -560)],
        [r(620, 740), r(-500, -400)],
        [r(260, 360), r(-360, -260)],
        [r(280, 380), r(-120, -20)],
        [r(640, 780), r(40, 140)],
        [r(860, 1020), r(260, 380)],
        [r(640, 780), r(520, 640)],
        [r(320, 440), r(520, 620)],
        [r(120, 185), r(340, 420)]
      );
      break;
    case 4: // Twin-Straight
      pts.push(
        [r(120, 180), r(-900, -840)],
        [r(340, 440), r(-900, -840)],
        [r(440, 520), r(-740, -660)],
        [r(420, 500), r(-460, -380)],
        [r(440, 540), r(-160, -80)],
        [r(660, 800), r(-60, 40)],
        [r(820, 980), r(120, 220)],
        [r(760, 900), r(360, 460)],
        [r(500, 620), r(440, 540)],
        [r(320, 420), r(260, 340)],
        [r(180, 260), r(360, 440)],
        [r(95, 145), r(270, 340)]
      );
      break;
    case 5: // Flowing-Star
      pts.push(
        [r(140, 220), r(-920, -840)],
        [r(440, 580), r(-860, -760)],
        [r(680, 820), r(-1020, -920)],
        [r(980, 1140), r(-840, -720)],
        [r(920, 1060), r(-520, -400)],
        [r(1160, 1340), r(-280, -160)],
        [r(1040, 1200), r(40, 160)],
        [r(720, 860), r(120, 220)],
        [r(680, 820), r(380, 500)],
        [r(380, 500), r(460, 560)],
        [r(220, 320), r(260, 340)],
        [r(110, 175), r(310, 390)]
      );
      break;
    case 7: // OldTown-Chicane (Baku/Singapore-style: 2 high-speed straights + 90-110 deg corner grid)
    default:
      pts.push(
        [r(95, 145), r(-865, -815)],
        [r(260, 330), r(-875, -815)],
        [r(340, 410), r(-765, -700)],
        [r(350, 420), r(-590, -520)],
        [r(465, 545), r(-515, -450)],
        [r(635, 725), r(-525, -455)],
        [r(740, 835), r(-625, -555)],
        [r(895, 995), r(-565, -490)],
        // High-speed 2nd avenue straight
        [r(965, 1065), r(-360, -280)],
        [r(975, 1075), r(-100, -10)],
        [r(970, 1070), r(170, 260)],
        [r(935, 1030), r(365, 445)],
        // Old-town 90-110 deg chicane return complex
        [r(755, 845), r(455, 535)],
        [r(620, 705), r(345, 415)],
        [r(475, 555), r(435, 510)],
        [r(325, 405), r(325, 395)],
        [r(205, 275), r(415, 485)],
        [r(95, 145), r(315, 375)]
      );
      break;
  }

  pts.push([0, 180]);
  return pts;
}

function segmentsIntersect2D(ax, az, bx, bz, cx, cz, dx, dz) {
  const ccw = (p1x, p1z, p2x, p2z, p3x, p3z) =>
    (p3z - p1z) * (p2x - p1x) - (p2z - p1z) * (p3x - p1x);
  const d1 = ccw(cx, cz, dx, dz, ax, az);
  const d2 = ccw(cx, cz, dx, dz, bx, bz);
  const d3 = ccw(ax, az, bx, bz, cx, cz);
  const d4 = ccw(ax, az, bx, bz, dx, dz);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function wrap01(s) {
  return ((s % 1) + 1) % 1;
}

function circDist01(a, b) {
  const d = Math.abs(wrap01(a) - wrap01(b));
  return d > 0.5 ? 1 - d : d;
}

function pickDailyStyle(topoIdx, biome, rng) {
  const roll = rng();
  if (topoIdx >= 6) {
    // Dedicated street topologies strongly favor Monaco-style street barriers
    if (roll < 0.78) return 'street';
    if (roll < 0.94) return 'hybrid';
    return 'circuit';
  }
  if (biome === 'city' || biome === 'coastal') {
    if (roll < 0.38) return 'street';
    if (roll < 0.74) return 'hybrid';
    return 'circuit';
  }
  // alpine / desert: full mix of circuit + hybrid + mountain-pass/old-town street
  if (roll < 0.17) return 'street';
  if (roll < 0.5) return 'hybrid';
  return 'circuit';
}

function evaluateAndValidateCandidate(controlPoints, gate) {
  const {
    minLen = 3800,
    maxLen = 6200,
    minRTarget = 17,
    minGapTarget = 44,
    maxGradeTarget = 0.072,
  } = gate;

  const N = 450;
  const ctrlVecs = controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(ctrlVecs, true, 'catmullrom', 0.45);
  const pts = new Array(N);
  for (let i = 0; i < N; i++) {
    pts[i] = curve.getPointAt(i / N);
  }

  let totalLen = 0;
  let maxGrade = 0;
  const segLen = new Float32Array(N);
  const tx = new Float32Array(N);
  const tz = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % N];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    segLen[i] = d;
    totalLen += d;
    const inv = 1 / Math.max(1e-6, d);
    tx[i] = dx * inv;
    tz[i] = dz * inv;
    const grade = Math.abs(b.y - a.y) / Math.max(0.5, d);
    if (grade > maxGrade) maxGrade = grade;
  }

  if (totalLen < minLen || totalLen > maxLen || maxGrade > maxGradeTarget) {
    return null;
  }

  const spacing = totalLen / N;
  const curvStep = Math.max(1, Math.round(7.5 / spacing));
  const signedCurv = new Float32Array(N);
  const absCurv = new Float32Array(N);
  let minR = Infinity;

  for (let i = 0; i < N; i++) {
    const iA = (i - curvStep + N) % N;
    const iB = (i + curvStep) % N;
    const cross = tx[iA] * tz[iB] - tz[iA] * tx[iB];
    const dot = Math.max(-1, Math.min(1, tx[iA] * tx[iB] + tz[iA] * tz[iB]));
    const kappaSigned = Math.atan2(cross, dot) / (2 * curvStep * spacing);
    const kappa = Math.abs(kappaSigned);
    signedCurv[i] = kappaSigned;
    absCurv[i] = kappa;
    if (kappa > 1e-6) {
      const r = 1 / kappa;
      if (r < minR) minR = r;
    }

    // Also check local 3-point circumradius to catch any tight local kink
    const p0 = pts[(i - 1 + N) % N];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % N];
    const abx = p1.x - p0.x;
    const abz = p1.z - p0.z;
    const bcx = p2.x - p1.x;
    const bcz = p2.z - p1.z;
    const acx = p2.x - p0.x;
    const acz = p2.z - p0.z;
    const area2 = Math.abs(abx * acz - abz * acx);
    if (area2 > 1e-4) {
      const rLocal = (Math.hypot(abx, abz) * Math.hypot(bcx, bcz) * Math.hypot(acx, acz)) / (2 * area2);
      if (rLocal < minR) minR = rLocal;
    }
  }

  if (minR < minRTarget) {
    return null;
  }

  // Check minGap for |ds| > 0.058 and 0 self-intersections
  const gapMinSamples = Math.ceil(0.058 * N);
  const minGap2 = minGapTarget * minGapTarget;
  let minGapFound2 = Infinity;

  for (let i = 0; i < N; i++) {
    const ai = pts[i];
    const bi = pts[(i + 1) % N];
    for (let j = i + 2; j < N; j++) {
      if (i === 0 && j === N - 1) continue;
      const aj = pts[j];
      const bj = pts[(j + 1) % N];

      const dxCenter = ai.x - aj.x;
      const dzCenter = ai.z - aj.z;
      const d2 = dxCenter * dxCenter + dzCenter * dzCenter;

      const circDiff = Math.min(j - i, N - (j - i));
      if (circDiff > gapMinSamples) {
        if (d2 < minGap2) return null;
        if (d2 < minGapFound2) minGapFound2 = d2;
      }

      if (d2 < 1600) {
        if (segmentsIntersect2D(ai.x, ai.z, bi.x, bi.z, aj.x, aj.z, bj.x, bj.z)) {
          return null;
        }
      }
    }
  }

  // Select DRS Zone 2: least curved ~380-410m window within s in [0.35, 0.72]
  const drsTargetM = totalLen < 3800 ? 320 : 410;
  const winSamples = Math.max(12, Math.min(60, Math.round(drsTargetM / spacing)));
  const sStartIdx = Math.floor(0.35 * N);
  const sEndIdx = Math.floor(0.72 * N) - winSamples;
  let bestStartIdx = Math.floor(0.46 * N);
  let bestCurvSum = Infinity;
  for (let i = sStartIdx; i <= Math.max(sStartIdx, sEndIdx); i++) {
    let sum = 0;
    for (let k = 0; k < winSamples; k++) sum += absCurv[(i + k) % N];
    if (sum < bestCurvSum) {
      bestCurvSum = sum;
      bestStartIdx = i;
    }
  }

  const drs2StartS = Number((bestStartIdx / N).toFixed(4));
  const drs2EndS = Number(((bestStartIdx + winSamples) / N).toFixed(4));
  const drs2DetectS = Number(wrap01(drs2StartS - 200 / totalLen).toFixed(4));

  return {
    totalLen,
    minR,
    maxGrade,
    minGap: Math.sqrt(minGapFound2),
    signedCurv,
    absCurv,
    drs2: { detectS: drs2DetectS, startS: drs2StartS, endS: drs2EndS },
  };
}

function buildVariableRunoffZones(dailyStyle, chosen, pitRange, zoneRng) {
  const r = (lo, hi) => lo + zoneRng() * (hi - lo);
  const absCurv = chosen.absCurv;
  const signedCurv = chosen.signedCurv;
  const N = absCurv ? absCurv.length : 0;
  if (!N) return [];

  const pitStart = pitRange.startS;
  const pitEnd = pitRange.endS;
  const pitSideName = (pitRange.pitSide ?? -1) > 0 ? 'right' : 'left';
  const isNearPit = (sNorm, pad = 0.03) => {
    const s = wrap01(sNorm);
    const a = wrap01(pitStart - pad);
    const b = wrap01(pitEnd + pad);
    return a > b ? s >= a || s <= b : s >= a && s <= b;
  };

  // Smooth curvature magnitude to detect crisp braking corners and straight corridors
  const smAbs = new Float32Array(N);
  const smSigned = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let aSum = 0;
    let sSum = 0;
    for (let k = -3; k <= 3; k++) {
      const idx = (i + k + N) % N;
      aSum += absCurv[idx];
      sSum += signedCurv[idx];
    }
    smAbs[i] = aSum / 7;
    smSigned[i] = sSum / 7;
  }

  // Collect well-separated corner peaks (highest braking severity)
  const rawPeaks = [];
  for (let i = 0; i < N; i++) {
    const c = smAbs[i];
    if (c < 0.0055) continue;
    if (c >= smAbs[(i - 1 + N) % N] && c >= smAbs[(i + 1) % N]) {
      rawPeaks.push({ idx: i, s: i / N, absC: c, signedC: smSigned[i] });
    }
  }
  rawPeaks.sort((a, b) => b.absC - a.absC);
  const cornerPeaks = [];
  for (const pk of rawPeaks) {
    if (cornerPeaks.some((o) => circDist01(o.s, pk.s) < 0.115)) continue;
    cornerPeaks.push(pk);
    if (cornerPeaks.length >= 6) break;
  }

  // Collect low-curvature straight/fast corridors (outside pit lane)
  const rawStraights = [];
  for (let i = 0; i < N; i += 6) {
    const s = i / N;
    if (isNearPit(s, 0.05)) continue;
    rawStraights.push({ idx: i, s, absC: smAbs[i] });
  }
  rawStraights.sort((a, b) => a.absC - b.absC);
  const straightSpots = [];
  for (const st of rawStraights) {
    if (straightSpots.some((o) => circDist01(o.s, st.s) < 0.15)) continue;
    if (cornerPeaks.slice(0, 4).some((pk) => circDist01(pk.s, st.s) < 0.065)) continue;
    straightSpots.push(st);
    if (straightSpots.length >= 4) break;
  }

  const zones = [];
  const pushZone = (sCenter, halfSpan, side, targetRunoff, feather) => {
    const sc = Number(wrap01(sCenter).toFixed(4));
    // Never shrink pitSide inside pit corridor
    if (isNearPit(sc, halfSpan + 0.01) && (side === pitSideName || side === 'both')) {
      side = pitSideName === 'left' ? 'right' : 'left';
    }
    zones.push({
      sCenter: sc,
      halfSpan: Number(halfSpan.toFixed(4)),
      side,
      targetRunoff: Number(targetRunoff.toFixed(2)),
      feather: Number(feather.toFixed(4)),
    });
  };

  // Sign convention: signedCurv > 0 => right-hand turn => 'left' is outside, 'right' is inside apex
  if (dailyStyle === 'street') {
    const escapeCount = Math.min(cornerPeaks.length, 2 + Math.floor(zoneRng() * 3)); // 2-4 escape pockets
    for (let i = 0; i < escapeCount; i++) {
      const pk = cornerPeaks[i];
      const outsideSide = pk.signedC >= 0 ? 'left' : 'right';
      const insideSide = outsideSide === 'left' ? 'right' : 'left';
      // Outside braking/run-wide escape road (5.2 - 8.5m)
      pushZone(
        wrap01(pk.s - 0.007),
        r(0.032, 0.046),
        outsideSide,
        r(5.2, 8.5),
        r(0.017, 0.023)
      );
      // Keep inside apex hugging the curb tightly (1.8 - 2.6m)
      pushZone(pk.s, r(0.026, 0.038), insideSide, r(1.8, 2.6), r(0.016, 0.021));
    }
    // Keep 1-2 straight corridors tightly walled (1.8 - 2.7m)
    const tightStraightCount = Math.min(straightSpots.length, 1 + Math.floor(zoneRng() * 2));
    for (let i = 0; i < tightStraightCount; i++) {
      const st = straightSpots[i];
      pushZone(st.s, r(0.035, 0.052), 'both', r(1.8, 2.7), r(0.018, 0.024));
    }
  } else if (dailyStyle === 'hybrid') {
    // 4-6 zones total: 2-3 wide outside braking zones (10.5 - 14.0m) + 2-3 Wall-of-Champions tight walls (2.4 - 4.0m)
    const wideCount = Math.min(cornerPeaks.length, 2 + Math.floor(zoneRng() * 2)); // 2-3
    const tightCount = 2 + Math.floor(zoneRng() * 2); // 2-3
    for (let i = 0; i < wideCount; i++) {
      const pk = cornerPeaks[i];
      const outsideSide = pk.signedC >= 0 ? 'left' : 'right';
      pushZone(
        wrap01(pk.s - 0.008),
        r(0.038, 0.054),
        outsideSide,
        r(10.5, 14.0),
        r(0.019, 0.025)
      );
    }
    for (let i = 0; i < tightCount; i++) {
      if (i < straightSpots.length && (i === 0 || zoneRng() < 0.65)) {
        const st = straightSpots[i];
        const side = zoneRng() < 0.45 ? 'both' : zoneRng() < 0.5 ? 'left' : 'right';
        pushZone(st.s, r(0.036, 0.052), side, r(2.4, 4.0), r(0.018, 0.024));
      } else if (i < cornerPeaks.length) {
        const pk = cornerPeaks[i];
        const insideSide = pk.signedC >= 0 ? 'right' : 'left';
        pushZone(pk.s, r(0.032, 0.046), insideSide, r(2.4, 4.0), r(0.018, 0.024));
      }
    }
  } else {
    // 'circuit': 4-6 zones total: 2-3 wide outside braking traps (13.0 - 15.5m) + 2-3 tighter straight/slow walls (4.5 - 6.5m)
    const wideCount = Math.min(cornerPeaks.length, 2 + Math.floor(zoneRng() * 2)); // 2-3
    const tightCount = 2 + Math.floor(zoneRng() * 2); // 2-3
    for (let i = 0; i < wideCount; i++) {
      const pk = cornerPeaks[i];
      const outsideSide = pk.signedC >= 0 ? 'left' : 'right';
      pushZone(
        wrap01(pk.s - 0.008),
        r(0.04, 0.058),
        outsideSide,
        r(13.0, 15.5),
        r(0.02, 0.025)
      );
    }
    for (let i = 0; i < tightCount; i++) {
      if (i < straightSpots.length && (i === 0 || zoneRng() < 0.65)) {
        const st = straightSpots[i];
        const side = zoneRng() < 0.45 ? 'both' : zoneRng() < 0.5 ? 'left' : 'right';
        pushZone(st.s, r(0.038, 0.054), side, r(4.5, 6.5), r(0.019, 0.025));
      } else if (i < cornerPeaks.length) {
        const pk = cornerPeaks[i];
        const insideSide = pk.signedC >= 0 ? 'right' : 'left';
        pushZone(pk.s, r(0.034, 0.048), insideSide, r(4.5, 6.5), r(0.019, 0.025));
      }
    }
  }

  return zones;
}

export function generateDailyTrack(seedStr = getTodayDateSeed()) {
  const cleanSeed = sanitizeDailySeed(seedStr);
  const baseHash = hashString(cleanSeed);

  // Independent PRNG eliminates bit-3 overlap between biome and mirrored direction
  const metaRng = mulberry32((baseHash ^ 0x51f2a3c7) >>> 0);
  const topoIdx = Math.floor(metaRng() * TOPO_NAMES.length);
  const topoName = TOPO_NAMES[topoIdx];
  const biome = BIOMES[Math.floor(metaRng() * BIOMES.length)];
  const biomeLabel = BIOME_LABELS[biome];
  const dailyStyle = pickDailyStyle(topoIdx, biome, metaRng);
  const isStreet = dailyStyle === 'street';
  const mirrored = metaRng() < 0.5;
  const pitSide = mirrored ? 1 : -1;
  const themeChoices = BIOME_THEMES[biome];
  const defaultTheme = themeChoices[Math.floor(metaRng() * themeChoices.length)];
  const rotDeg = Math.floor(metaRng() * 360);
  const rotAngle = (rotDeg * Math.PI) / 180;
  const cosA = Math.cos(rotAngle);
  const sinA = Math.sin(rotAngle);

  const styleRng = mulberry32((baseHash ^ 0x2c1b3c6d) >>> 0);
  const sr = (lo, hi) => lo + styleRng() * (hi - lo);

  let trackWidth;
  let runoffLeft;
  let runoffRight;
  let minLenGate;
  let maxLenGate;
  let minRGate;
  let minGapPref;
  let minGapMin;

  if (dailyStyle === 'street') {
    trackWidth = Number(sr(11.2, 12.6).toFixed(2));
    runoffLeft = Number(sr(1.8, 3.2).toFixed(2));
    runoffRight = Number(sr(1.8, 3.2).toFixed(2));
    minLenGate = 3200;
    maxLenGate = 5600;
    minRGate = 13.5;
    minGapPref = 34;
    minGapMin = 30;
  } else if (dailyStyle === 'hybrid') {
    trackWidth = Number(sr(12.8, 13.8).toFixed(2));
    runoffLeft = Number(sr(4.2, 7.5).toFixed(2));
    runoffRight = Number(sr(4.2, 7.5).toFixed(2));
    minLenGate = 3800;
    maxLenGate = 6200;
    minRGate = 15.5;
    minGapPref = 44;
    minGapMin = 40;
  } else {
    trackWidth = Number(sr(13.8, 15.0).toFixed(2));
    runoffLeft = Number(sr(7.5, 11.5).toFixed(2));
    runoffRight = Number(sr(7.5, 11.5).toFixed(2));
    minLenGate = 3800;
    maxLenGate = 6200;
    minRGate = 17.0;
    minGapPref = 48;
    minGapMin = 44;
  }

  let chosen = null;
  let chosenCtrl = null;
  let chosenScale = 1.0;

  for (let subSeed = 0; subSeed < 64; subSeed++) {
    const rng = mulberry32((baseHash ^ Math.imul(subSeed + 1, 0x9e3779b9)) >>> 0);
    const local2d = buildTopologyLocal(topoIdx, rng);
    let scale;
    if (topoIdx === 6) {
      // Harbor-Tight: 3.3-4.1 km on street, 4.0-4.7 km on hybrid/circuit
      scale = isStreet ? 0.9 + rng() * 0.16 : 1.08 + rng() * 0.16;
    } else if (isStreet) {
      scale = 0.84 + rng() * 0.18;
    } else {
      scale = 0.92 + rng() * 0.16;
    }
    const hillAmp =
      topoIdx === 6
        ? 14 + rng() * 7
        : biome === 'alpine'
          ? 13 + rng() * 9
          : 8 + rng() * 8;
    const phase1 = rng() * Math.PI * 2;
    const phase2 = rng() * Math.PI * 2;

    const mLen = local2d.length;
    const span = mLen - 1 - 4;
    const ctrl = new Array(mLen);

    for (let i = 0; i < mLen; i++) {
      const lx = (mirrored ? -local2d[i][0] : local2d[i][0]) * scale;
      const lz = local2d[i][1] * scale;
      const wx = Math.round((lx * cosA - lz * sinA) * 10) / 10;
      const wz = Math.round((lx * sinA + lz * cosA) * 10) / 10;
      let wy = 0;
      if (i > 4 && i < mLen - 1) {
        const t = (i - 4) / span;
        if (topoIdx === 6) {
          // Monaco-like Casino uphill crest in early sector, descending to flat harborfront
          const hillProfile = Math.exp(-Math.pow((t - 0.27) / 0.21, 2));
          const env = Math.sin(t * Math.PI);
          wy = Math.round(Math.max(0, hillAmp * hillProfile * env) * 100) / 100;
        } else {
          const env = Math.sin(t * Math.PI) ** 2;
          const wave = 0.52 + 0.3 * Math.sin(t * Math.PI * 2 + phase1) + 0.18 * Math.cos(t * Math.PI * 4 + phase2);
          wy = Math.round(Math.max(0, hillAmp * env * wave) * 100) / 100;
        }
      }
      ctrl[i] = [wx, wy, wz];
    }

    const minGapTarget = subSeed < 40 ? minGapPref : minGapMin;
    const check = evaluateAndValidateCandidate(ctrl, {
      minLen: minLenGate,
      maxLen: maxLenGate,
      minRTarget: minRGate,
      minGapTarget,
    });
    if (check) {
      chosen = check;
      chosenCtrl = ctrl;
      chosenScale = scale;
      break;
    }
  }

  // Deterministic safe fallback if all 64 subSeeds ever miss
  if (!chosen || !chosenCtrl) {
    const rng = mulberry32(0x12345678);
    const local2d = buildTopologyLocal(0, () => 0.5 + (rng() - 0.5) * 0.1);
    chosenScale = 1.0;
    chosenCtrl = local2d.map(([x, z], i) => {
      const lx = mirrored ? -x : x;
      const wx = Math.round((lx * cosA - z * sinA) * 10) / 10;
      const wz = Math.round((lx * sinA + z * cosA) * 10) / 10;
      const wy =
        i > 4 && i < local2d.length - 1
          ? Math.round(10 * Math.sin(((i - 4) / (local2d.length - 5)) * Math.PI) ** 2 * 10) / 10
          : 0;
      return [wx, wy, wz];
    });
    chosen = evaluateAndValidateCandidate(chosenCtrl, {
      minLen: 3200,
      maxLen: 6400,
      minRTarget: 13.5,
      minGapTarget: 30,
    }) || {
      totalLen: 4800,
      minR: 35,
      maxGrade: 0.03,
      minGap: 120,
      signedCurv: new Float32Array(450),
      absCurv: new Float32Array(450),
      drs2: { detectS: 0.42, startS: 0.47, endS: 0.56 },
    };
  }

  const totalLen = chosen.totalLen;
  const kmStr = (totalLen / 1000).toFixed(1);
  const isShortStraight = topoIdx === 6;
  const pitStartM = (isShortStraight ? 52 : 70) * chosenScale;
  const pitEndM = (isShortStraight ? 470 : 540) * chosenScale;
  const pitBoxM = (pitStartM + pitEndM) * 0.5;
  const pitLatOffset =
    dailyStyle === 'street'
      ? Number((pitSide * (trackWidth * 0.5 + 8.5)).toFixed(2))
      : dailyStyle === 'hybrid'
        ? Number((pitSide * (trackWidth * 0.5 + 9.6)).toFixed(2))
        : pitSide * 17.5;
  const pitWidth = dailyStyle === 'street' ? 11.5 : dailyStyle === 'hybrid' ? 12.2 : 13;

  const pitRange = {
    startS: Number((pitStartM / totalLen).toFixed(5)),
    endS: Number((pitEndM / totalLen).toFixed(5)),
    boxS: Number((pitBoxM / totalLen).toFixed(5)),
    pitSide,
    lateralOffset: pitLatOffset,
    width: pitWidth,
  };

  const zoneRng = mulberry32((baseHash ^ 0x7f4a7c15) >>> 0);
  const runoffZones = buildVariableRunoffZones(dailyStyle, chosen, pitRange, zoneRng);

  const drs1LeadM = (isShortStraight ? 72 : 85) * chosenScale;
  const drs1EndM = (isShortStraight ? 415 : 470) * chosenScale;
  const drs1StartS = Number(wrap01(1 - drs1LeadM / totalLen).toFixed(4));
  const drs1EndS = Number((drs1EndM / totalLen).toFixed(4));
  const drs1DetectS = Number(wrap01(drs1StartS - (200 * chosenScale) / totalLen).toFixed(4));

  const stylePrefix =
    dailyStyle === 'street' ? 'Daily Street' : dailyStyle === 'hybrid' ? 'Daily Hybrid' : 'Daily GP';
  const runoffWidth = Number((trackWidth + runoffLeft + runoffRight).toFixed(2));

  return {
    id: 'daily',
    dailySeed: cleanSeed,
    dailyBiome: biome,
    dailyBiomeLabel: biomeLabel,
    dailyTopo: topoName,
    dailyStyle,
    dailyMirrored: mirrored,
    dailyRotDeg: rotDeg,
    name: `${stylePrefix} • ${topoName} (${biomeLabel})`,
    shortName: `DAILY ${cleanSeed} (${kmStr} km)`,
    country: biomeLabel,
    type: isStreet ? 'street' : 'circuit',
    isStreetCircuit: isStreet,
    trackWidth,
    runoffLeft,
    runoffRight,
    runoffWidth,
    runoffZones,
    totalLaps: 5,
    defaultTheme,
    pitRange,
    tunnels: [],
    drsZones: [
      { detectS: drs1DetectS, startS: drs1StartS, endS: drs1EndS },
      chosen.drs2,
    ],
    controlPoints: chosenCtrl,
  };
}
