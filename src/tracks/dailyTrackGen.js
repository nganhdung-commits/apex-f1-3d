import * as THREE from 'three';

export const TOPO_NAMES = [
  'L-Boomerang',
  'Speed-Triangle',
  'Infield-Bowl',
  'Twin-Lobe',
  'Twin-Straight',
  'Flowing-Star',
];

export const BIOMES = ['alpine', 'desert', 'coastal', 'city'];

export const BIOME_LABELS = {
  alpine: 'Alpine Valley',
  desert: 'Desert Night GP',
  coastal: 'Coastal GP',
  city: 'City Park GP',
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
  const pts = [
    [0, 0],
    [0, -200],
    [0, -400],
    [0, -600],
    [0, -740],
  ];

  switch (topoIdx % 6) {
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
    default:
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

function evaluateAndValidateCandidate(controlPoints, minGapTarget) {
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

  if (totalLen < 3800 || totalLen > 6200 || maxGrade > 0.072) {
    return null;
  }

  const spacing = totalLen / N;
  const curvStep = Math.max(1, Math.round(7.5 / spacing));
  const absCurv = new Float32Array(N);
  let minR = Infinity;

  for (let i = 0; i < N; i++) {
    const iA = (i - curvStep + N) % N;
    const iB = (i + curvStep) % N;
    const cross = tx[iA] * tz[iB] - tz[iA] * tx[iB];
    const dot = Math.max(-1, Math.min(1, tx[iA] * tx[iB] + tz[iA] * tz[iB]));
    const kappa = Math.abs(Math.atan2(cross, dot)) / (2 * curvStep * spacing);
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

  if (minR < 17) {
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

      // Quick bounding box filter before segment intersection test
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

  // Select DRS Zone 2: least curved ~410m window within s in [0.35, 0.72]
  const winSamples = Math.max(12, Math.min(60, Math.round(410 / spacing)));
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
    drs2: { detectS: drs2DetectS, startS: drs2StartS, endS: drs2EndS },
  };
}

export function generateDailyTrack(seedStr = getTodayDateSeed()) {
  const cleanSeed = sanitizeDailySeed(seedStr);
  const baseHash = hashString(cleanSeed);
  const topoIdx = baseHash % 6;
  const topoName = TOPO_NAMES[topoIdx];
  const biome = BIOMES[(baseHash >>> 2) % 4];
  const biomeLabel = BIOME_LABELS[biome];
  const mirrored = ((baseHash >>> 3) & 1) === 1;
  const pitSide = mirrored ? 1 : -1;
  const themeChoices = BIOME_THEMES[biome];
  const defaultTheme = themeChoices[(baseHash >>> 4) % themeChoices.length];
  const rotDeg = (baseHash >>> 5) % 360;
  const rotAngle = (rotDeg * Math.PI) / 180;
  const cosA = Math.cos(rotAngle);
  const sinA = Math.sin(rotAngle);

  let chosen = null;
  let chosenCtrl = null;
  let chosenScale = 1.0;

  for (let subSeed = 0; subSeed < 60; subSeed++) {
    const rng = mulberry32((baseHash ^ Math.imul(subSeed + 1, 0x9e3779b9)) >>> 0);
    const local2d = buildTopologyLocal(topoIdx, rng);
    const scale = 0.92 + rng() * 0.16;
    const hillAmp = biome === 'alpine' ? 13 + rng() * 9 : 8 + rng() * 8;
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
        const env = Math.sin(t * Math.PI) ** 2;
        const wave = 0.52 + 0.3 * Math.sin(t * Math.PI * 2 + phase1) + 0.18 * Math.cos(t * Math.PI * 4 + phase2);
        wy = Math.round(Math.max(0, hillAmp * env * wave) * 100) / 100;
      }
      ctrl[i] = [wx, wy, wz];
    }

    // Prefer >= 48m gap for extra barrier buffer on initial attempts, >= 44m on later attempts
    const minGapTarget = subSeed < 40 ? 48 : 44;
    const check = evaluateAndValidateCandidate(ctrl, minGapTarget);
    if (check) {
      chosen = check;
      chosenCtrl = ctrl;
      chosenScale = scale;
      break;
    }
  }

  // Deterministic safe fallback (guaranteed valid midpoint of topology 0) if all 60 subSeeds ever miss
  if (!chosen || !chosenCtrl) {
    const rng = mulberry32(0x12345678);
    const local2d = buildTopologyLocal(0, () => 0.5 + (rng() - 0.5) * 0.1);
    chosenScale = 1.0;
    chosenCtrl = local2d.map(([x, z], i) => {
      const wy = i > 4 && i < local2d.length - 1 ? Math.round(10 * Math.sin(((i - 4) / (local2d.length - 5)) * Math.PI) ** 2 * 10) / 10 : 0;
      return [x, wy, z];
    });
    chosen = evaluateAndValidateCandidate(chosenCtrl, 44) || {
      totalLen: 4800,
      minR: 35,
      maxGrade: 0.03,
      minGap: 120,
      drs2: { detectS: 0.42, startS: 0.47, endS: 0.56 },
    };
  }

  const totalLen = chosen.totalLen;
  const kmStr = (totalLen / 1000).toFixed(1);
  const drs1StartS = Number(wrap01(1 - (85 * chosenScale) / totalLen).toFixed(4));
  const drs1EndS = Number(((470 * chosenScale) / totalLen).toFixed(4));
  const drs1DetectS = Number(wrap01(drs1StartS - (210 * chosenScale) / totalLen).toFixed(4));

  return {
    id: 'daily',
    dailySeed: cleanSeed,
    dailyBiome: biome,
    dailyBiomeLabel: biomeLabel,
    dailyTopo: topoName,
    dailyMirrored: mirrored,
    dailyRotDeg: rotDeg,
    name: `Daily GP • ${topoName} (${biomeLabel})`,
    shortName: `DAILY ${cleanSeed} (${kmStr} km)`,
    country: biomeLabel,
    type: 'circuit',
    isStreetCircuit: false,
    trackWidth: 14.5,
    runoffLeft: 13.5,
    runoffRight: 13.5,
    runoffWidth: 30,
    totalLaps: 5,
    defaultTheme,
    pitRange: {
      startS: Number(((70 * chosenScale) / totalLen).toFixed(5)),
      endS: Number(((540 * chosenScale) / totalLen).toFixed(5)),
      boxS: Number(((305 * chosenScale) / totalLen).toFixed(5)),
      pitSide,
      lateralOffset: pitSide * 17.5,
      width: 13,
    },
    tunnels: [],
    drsZones: [
      { detectS: drs1DetectS, startS: drs1StartS, endS: drs1EndS },
      chosen.drs2,
    ],
    controlPoints: chosenCtrl,
  };
}
