import {
  generateDailyTrack,
  getTodayDateSeed,
  makeRandomDailySeed,
  sanitizeDailySeed,
  BIOME_LABELS,
} from '../tracks/dailyTrackGen.js';

export { getTodayDateSeed, makeRandomDailySeed, sanitizeDailySeed, BIOME_LABELS };

export const FIXED_DT = 1 / 120;
export const MAX_FRAME_DT = 0.1;

export const CAR_SPEC = {
  wheelRadius: 0.36,
  wheelbase: 3.34,
  frontAxleZ: 1.78,
  rearAxleZ: 1.56,
  halfTrackWidth: 0.92,
  cgHeight: 0.34,
  brakeBiasFront: 0.56,
  pitSpeedLimit: 22.22,
  idleRpm: 4200,
  maxRpm: 15000,
  finalDrive: 4.72,
  gearRatios: [0, 3.1, 2.46, 2, 1.66, 1.41, 1.23, 1.1, 1],
  compounds: {
    soft: {
      name: 'SOFT',
      short: 'S',
      hex: 0xd92626,
      color: '#ff3b30',
      grip: 1.07,
      raceLifeFrac: 0.62,
      optLow: 88,
      optHigh: 106,
    },
    medium: {
      name: 'MEDIUM',
      short: 'M',
      hex: 0xe5b91a,
      color: '#ffd600',
      grip: 1,
      raceLifeFrac: 0.94,
      optLow: 85,
      optHigh: 104,
    },
    hard: {
      name: 'HARD',
      short: 'H',
      hex: 0xd8dce2,
      color: '#f5f7fa',
      grip: 0.94,
      raceLifeFrac: 1.38,
      optLow: 82,
      optHigh: 102,
    },
    inter: {
      name: 'INTER',
      short: 'I',
      hex: 0x16a34a,
      color: '#22c55e',
      grip: 0.91,
      raceLifeFrac: 0.8,
      optLow: 75,
      optHigh: 96,
    },
    wet: {
      name: 'WET',
      short: 'W',
      hex: 0x2563eb,
      color: '#3b82f6',
      grip: 0.86,
      raceLifeFrac: 0.96,
      optLow: 68,
      optHigh: 90,
    },
  },
};

export const TEAMS = [
  {
    id: 'apex', name: 'Apex GP', driver: 'YOU', color: 0xe10600, css: '#e10600', accent: 0xf8fafc, skill: 1,
    livery: { primary: 0xe10600, secondary: 0x141821, suit: 0xb91c1c, helmet: 0xf8fafc, num: '01', code: 'APX', sponsor: 'APEX OIL', ink: '#ffffff', accent: '#ffd600' },
  },
  {
    id: 'rbr', name: 'Red Bull', driver: 'VER', color: 0x1e3b8a, css: '#1e3b8a', accent: 0xfacc15, skill: 1.015,
    livery: { primary: 0x1e3b8a, secondary: 0xfacc15, suit: 0x172554, helmet: 0xef4444, num: '33', code: 'RBR', sponsor: 'TURBO-X', ink: '#facc15', accent: '#ef4444' },
  },
  {
    id: 'fer', name: 'Ferrari', driver: 'LEC', color: 0xc80f2e, css: '#c80f2e', accent: 0xfef08a, skill: 1.005,
    livery: { primary: 0xc80f2e, secondary: 0x111317, suit: 0x991b1b, helmet: 0xfacc15, num: '16', code: 'FER', sponsor: 'VELOCE', ink: '#ffffff', accent: '#facc15' },
  },
  {
    id: 'mcl', name: 'McLaren', driver: 'NOR', color: 0xf97316, css: '#f97316', accent: 0x111827, skill: 1.008,
    livery: { primary: 0xff8000, secondary: 0x111827, suit: 0xea580c, helmet: 0xbee3f4, num: '04', code: 'MCL', sponsor: 'KRONOS', ink: '#0f172a', accent: '#38bdf8' },
  },
  {
    id: 'mer', name: 'Mercedes', driver: 'HAM', color: 0x14b8a6, css: '#14b8a6', accent: 0xe2e8f0, skill: 0.998,
    livery: { primary: 0x94a3b8, secondary: 0x00d2be, suit: 0x111827, helmet: 0xfacc15, num: '44', code: 'MER', sponsor: 'NOVA', ink: '#00e5cc', accent: '#0f172a' },
  },
  {
    id: 'ast', name: 'Aston Martin', driver: 'ALO', color: 0x047857, css: '#047857', accent: 0xa3e635, skill: 0.985,
    livery: { primary: 0x006f62, secondary: 0xcedc00, suit: 0x064e3b, helmet: 0x38bdf8, num: '14', code: 'AST', sponsor: 'AERO-X', ink: '#cedc00', accent: '#ffffff' },
  },
  {
    id: 'alp', name: 'Alpine', driver: 'GAS', color: 0x2563eb, css: '#2563eb', accent: 0xf472b6, skill: 0.975,
    livery: { primary: 0x0072ce, secondary: 0xf472b6, suit: 0x1d4ed8, helmet: 0xf472b6, num: '10', code: 'ALP', sponsor: 'CHRONO', ink: '#ffffff', accent: '#f472b6' },
  },
  {
    id: 'wil', name: 'Williams', driver: 'ALB', color: 0x0284c7, css: '#0284c7', accent: 0x38bdf8, skill: 0.97,
    livery: { primary: 0x005aff, secondary: 0x38bdf8, suit: 0x1e3b8a, helmet: 0xf8fafc, num: '23', code: 'WIL', sponsor: 'STRATOS', ink: '#ffffff', accent: '#38bdf8' },
  },
  {
    id: 'rb', name: 'VCARB', driver: 'TSU', color: 0x1d4ed8, css: '#1d4ed8', accent: 0xf8fafc, skill: 0.968,
    livery: { primary: 0x2563eb, secondary: 0xf8fafc, suit: 0x1e40af, helmet: 0xef4444, num: '22', code: 'VCB', sponsor: 'PULSAR', ink: '#ffffff', accent: '#ef4444' },
  },
  {
    id: 'haa', name: 'Haas', driver: 'HUL', color: 0xe2e8f0, css: '#e2e8f0', accent: 0xdc2626, skill: 0.962,
    livery: { primary: 0xe2e8f0, secondary: 0xdc2626, suit: 0x1f2937, helmet: 0xf97316, num: '27', code: 'HAS', sponsor: 'IGNITE', ink: '#dc2626', accent: '#111827' },
  },
  {
    id: 'sau', name: 'Kick Sauber', driver: 'BOT', color: 0x22c55e, css: '#22c55e', accent: 0x111827, skill: 0.958,
    livery: { primary: 0x22c55e, secondary: 0x090d16, suit: 0x14532d, helmet: 0x22c55e, num: '77', code: 'SAU', sponsor: 'KINETIC', ink: '#052e16', accent: '#ffffff' },
  },
  {
    id: 'and', name: 'Andretti GP', driver: 'COL', color: 0x9333ea, css: '#9333ea', accent: 0xf8fafc, skill: 0.954,
    livery: { primary: 0x9333ea, secondary: 0xf8fafc, suit: 0x581c87, helmet: 0x38bdf8, num: '43', code: 'AND', sponsor: 'ZENITH', ink: '#ffffff', accent: '#38bdf8' },
  },
];

export function getTeamById(id) {
  return TEAMS.find((t) => t.id === id) || TEAMS[0];
}

export function getTeamIndexById(id) {
  const idx = TEAMS.findIndex((t) => t.id === id);
  return idx >= 0 ? idx : 0;
}

export const APEX_GP_TRACK = {
  id: 'apex_gp',
  name: 'Apex International GP',
  shortName: 'APEX GP (4.5 km)',
  country: 'Grand Prix',
  type: 'circuit',
  trackWidth: 15,
  runoffLeft: 14.5,
  runoffRight: 14.5,
  runoffWidth: 32,
  totalLaps: 5,
  defaultTheme: 'sunset',
  pitRange: {
    startS: 0.018,
    endS: 0.168,
    boxS: 0.095,
    lateralOffset: -17.5,
    width: 13,
  },
  drsZones: [
    { detectS: 0.86, startS: 0.935, endS: 0.095 },
    { detectS: 0.42, startS: 0.48, endS: 0.635 },
  ],
  controlPoints: [
    [0, 0, 0],
    [0, 0, -302],
    [10, 0.3, -604],
    [80, 1.9, -850],
    [261, 4.8, -967],
    [486, 8.6, -921],
    [635, 11.8, -762],
    [691, 10.6, -527],
    [583, 7.4, -333],
    [466, 5.7, -169],
    [548, 6.9, 56],
    [732, 9.4, 230],
    [773, 8.6, 486],
    [614, 5.9, 676],
    [358, 4.1, 711],
    [154, 2.9, 635],
    [46, 2, 568],
    [-97, 0.8, 471],
    [-104, 0.1, 246],
    [-27, 0, 107],
  ],
};

const HANOI_SCALE = 0.829;
const HANOI_RAW_POINTS = [
  [0, 0, 0], [24, 0, 155], [44, 0, 256], [78, 0, 336], [126, 0.1, 338],
  [162, 0.15, 318], [198, 0.2, 336], [220, 0.4, 392], [202, 0.5, 448], [152, 0.45, 464],
  [102, 0.4, 436], [48, 0.2, 446], [-180, 0, 492], [-450, 0, 550], [-695, 0, 600],
  [-755, 0, 582], [-814, 0, 594], [-850, 0, 648], [-812, 0, 704], [-744, 0, 686],
  [-460, 0, 614], [-180, 0, 550], [85, 0.2, 496], [370, 0.5, 564], [675, 0.8, 646],
  [980, 1, 738], [1240, 0.8, 830], [1326, 0.5, 868], [1370, 0.4, 830], [1308, 0.5, 766],
  [985, 0.8, 672], [685, 0.6, 580], [385, 0.4, 496], [284, 0.3, 456], [298, 0.6, 376],
  [292, 0.9, 294], [322, 1.2, 214], [294, 1.5, 138], [274, 1.8, 65], [198, 2, -5],
  [194, 1.8, -98], [222, 1.4, -182], [154, 0.9, -242], [124, 0.5, -320], [122, 0.2, -408],
  [62, 0.1, -432], [-24, 0, -382], [-48, 0, -305], [-24, 0, -155],
];

const HANOI_PIT_POINTS = [
  [122, 0.85, -206], [94, 0.55, -248], [52, 0.25, -264], [10, 0.08, -242],
  [-6.5, 0, -182], [1.5, 0, -126], [19.5, 0, -3], [37.5, 0, 120],
  [56, 0.05, 194], [92, 0.12, 236], [134, 0.18, 258], [164, 0.2, 276],
];

export const HANOI_TRACK = {
  id: 'hanoi',
  name: 'Hanoi Street Circuit',
  shortName: 'HÀ NỘI (5.6 km)',
  country: 'Vietnam',
  type: 'street',
  trackWidth: 14.5,
  runoffLeft: 2.8,
  runoffRight: 2.8,
  runoffWidth: 20.1,
  totalLaps: 5,
  defaultTheme: 'night',
  pitRange: {
    hasCustomPitSpline: true,
    startS: 0.892,
    endS: 0.072,
    boxS: 0.996,
    boxFrac: 0.54,
    lateralOffset: -19.5,
    width: 11.2,
  },
  pitControlPoints: HANOI_PIT_POINTS,
  drsZones: [
    { detectS: 0.375, startS: 0.415, endS: 0.568 },
    { detectS: 0.922, startS: 0.952, endS: 0.042 },
    { detectS: 0.095, startS: 0.125, endS: 0.212 },
  ],
  controlPoints: HANOI_RAW_POINTS.map(([x, y, z]) => [
    Math.round(x * HANOI_SCALE * 10) / 10,
    y,
    Math.round(z * HANOI_SCALE * 10) / 10,
  ]),
};

export const RIVIERA_TRACK = {
  id: 'riviera',
  name: 'Riviera GP',
  shortName: 'RIVIERA GP (3.2 km)',
  country: 'Monaco',
  type: 'street',
  isStreetCircuit: true,
  curbStyle: 'monaco',
  trackWidth: 11.8,
  runoffLeft: 1.8,
  runoffRight: 1.8,
  runoffWidth: 15.4,
  totalLaps: 5,
  defaultTheme: 'day',
  pitRange: {
    startS: 0.965,
    endS: 0.145,
    boxS: 0.055,
    lateralOffset: 15.5,
    pitSide: 1,
    width: 10.4,
  },
  tunnels: [
    { startS: 0.595, endS: 0.699, height: 6.4, name: 'Fairmont Tunnel' },
  ],
  drsZones: [
    { detectS: 0.915, startS: 0.968, endS: 0.118 },
  ],
  controlPoints: [
    [0, 0.0, 95],        // s=0.000 Start/Finish (Boulevard Albert 1er)
    [0, 0.0, -115],      // Mid straight
    [4, 0.3, -345],      // Braking Sainte Devote
    [42, 2.0, -458],     // s=0.173 Sainte Devote
    [102, 7.5, -525],    // Beau Rivage uphill
    [178, 14.5, -605],   // Beau Rivage mid climb
    [262, 20.5, -638],   // Massenet entry
    [330, 22.8, -604],   // Massenet apex
    [410, 23.0, -562],   // s=0.316 Casino Square
    [452, 20.5, -488],   // Downhill from Casino
    [455, 17.5, -376],   // Mirabeau Haute
    [508, 15.0, -324],
    [588, 13.0, -335],   // Approach Fairmont Hairpin
    [632, 11.2, -296],
    [620, 9.6, -234],    // s=0.465 Fairmont (Grand Hotel) Hairpin
    [554, 8.2, -220],
    [495, 6.8, -182],    // Mirabeau Bas
    [526, 5.2, -120],    // Portier
    [582, 4.0, -64],
    [574, 3.2, 62],      // s=0.595 Fairmont Tunnel START
    [516, 2.2, 220],     // Fairmont Tunnel MID
    [432, 1.2, 366],     // s=0.699 Fairmont Tunnel END
    [332, 0.7, 458],     // Braking Nouvelle Chicane
    [275, 0.5, 444],     // s=0.761 Nouvelle Chicane
    [244, 0.4, 492],     // Port Hercule straight
    [160, 0.3, 550],
    [104, 0.3, 502],     // s=0.834 Tabac
    [95, 0.2, 415],      // Louis Chiron
    [122, 0.2, 348],     // s=0.884 Swimming Pool S-curve
    [106, 0.2, 274],
    [118, 0.1, 202],     // Approach La Rascasse
    [92, 0.1, 148],      // s=0.949 La Rascasse
    [44, 0.0, 178],      // Anthony Noghes
    [8, 0.0, 155],       // Exit onto Boulevard Albert 1er
  ],
};

export const MONACO_TRACK = {
  id: 'monaco',
  name: 'Monaco GP',
  shortName: 'MONACO (3.3 km)',
  country: 'Monaco',
  type: 'street',
  isStreetCircuit: true,
  curbStyle: 'monaco',
  trackWidth: 11.2,
  runoffLeft: 1.5,
  runoffRight: 1.5,
  runoffWidth: 14.2,
  totalLaps: 5,
  defaultTheme: 'day',
  pitRange: {
    startS: 0.905,
    endS: 0.058,
    boxS: 0.985,
    lateralOffset: 14.5,
    pitSide: 1,
    width: 9.8,
  },
  tunnels: [
    { startS: 0.488, endS: 0.556, height: 6.4, name: 'Fairmont Tunnel' },
  ],
  drsZones: [
    { detectS: 0.875, startS: 0.925, endS: 0.048 },
  ],
  controlPoints: [
    [0.0, 0.0, 0.0], [21.8, 0.0, -69.7], [69.7, 0.5, -143.9], [95.9, 2.0, -178.7],
    [170.0, 6.5, -161.3], [292.1, 13.5, -141.7], [422.8, 19.0, -122.1], [549.3, 22.5, -100.3],
    [623.4, 23.2, -113.3], [636.5, 23.0, -170.0], [623.4, 22.8, -248.5], [645.2, 21.5, -287.7],
    [723.6, 18.0, -335.7], [797.7, 15.0, -381.4], [815.2, 13.0, -353.1], [806.5, 10.6, -265.9],
    [845.7, 9.6, -257.2], [832.6, 8.2, -331.3], [858.8, 6.8, -342.2], [906.7, 4.8, -313.9],
    [876.2, 3.5, -252.8], [810.8, 2.6, -161.3], [728.0, 1.8, -87.2], [619.0, 1.0, -56.7],
    [488.2, 0.5, -56.7], [414.1, 0.4, -74.1], [379.3, 0.3, -61.0], [335.7, 0.2, -78.5],
    [226.7, 0.2, -113.3], [135.1, 0.2, -139.5], [87.2, 0.1, -91.5], [61.0, 0.1, -26.2],
    [69.7, 0.1, 26.2], [56.7, 0.1, 104.6], [39.2, 0.1, 152.6], [8.7, 0.1, 165.7],
    [8.7, 0.1, 235.4], [26.2, 0.0, 296.4], [52.3, 0.0, 335.7], [26.2, 0.0, 353.1],
    [-26.2, 0.0, 344.4], [-39.2, 0.0, 292.1], [-30.5, 0.0, 143.9],
  ],
};

export const INTERLAGOS_TRACK = {
  id: 'interlagos',
  name: 'Interlagos',
  shortName: 'INTERLAGOS (4.3 km)',
  country: 'Brazil',
  type: 'circuit',
  isStreetCircuit: false,
  curbStyle: 'interlagos',
  trackWidth: 14.2,
  runoffLeft: 6.5,
  runoffRight: 6.5,
  runoffWidth: 27.2,
  totalLaps: 5,
  defaultTheme: 'sunset',
  pitRange: {
    startS: 0.910,
    endS: 0.052,
    boxS: 0.990,
    lateralOffset: -16.5,
    pitSide: -1,
    width: 11.5,
  },
  tunnels: [],
  drsZones: [
    { detectS: 0.105, startS: 0.180, endS: 0.298 },
    { detectS: 0.760, startS: 0.932, endS: 0.046 },
  ],
  bankZones: [
    { sCenter: 0.076, halfSpan: 0.017, feather: 0.011, angleDeg: 4.5 },  // T1 Senna S (left)
    { sCenter: 0.097, halfSpan: 0.016, feather: 0.010, angleDeg: -3.5 }, // T2 Senna S (right)
    { sCenter: 0.144, halfSpan: 0.032, feather: 0.018, angleDeg: 5.0 },  // T3 Curva do Sol (left)
    { sCenter: 0.322, halfSpan: 0.026, feather: 0.015, angleDeg: 4.0 },  // T4 Descida do Lago (left)
    { sCenter: 0.495, halfSpan: 0.052, feather: 0.024, angleDeg: -5.0 }, // T6–T7 Ferradura & Laranjinha (right)
    { sCenter: 0.688, halfSpan: 0.030, feather: 0.016, angleDeg: 4.5 },  // T10–T11 Mergulho (left)
    { sCenter: 0.805, halfSpan: 0.072, feather: 0.028, angleDeg: 5.5 },  // T12 Junção → T14 Subida dos Boxes (left)
  ],
  widthZones: [
    { sCenter: 0.085, halfSpan: 0.034, feather: 0.018, targetWidth: 16.0 }, // Senna S (T1–T2) wide side-by-side zone
    { sCenter: 0.322, halfSpan: 0.028, feather: 0.016, targetWidth: 15.5 }, // T4 Descida do Lago overtaking zone
    { sCenter: 0.505, halfSpan: 0.060, feather: 0.024, targetWidth: 13.4 }, // Ferradura → Laranjinha technical infield
    { sCenter: 0.600, halfSpan: 0.055, feather: 0.022, targetWidth: 13.1 }, // Pinheirinho → Bico de Pato technical infield
  ],
  brakingZones: [
    { sNorm: 0.068, side: 1 }, // Before T1 Senna S (right outer wall)
    { sNorm: 0.310, side: 1 }, // Before T4 Descida do Lago (right outer wall)
    { sNorm: 0.552, side: 1 }, // Before T8 Pinheirinho (right outer wall)
    { sNorm: 0.740, side: 1 }, // Before T12 Junção (right outer wall)
  ],
  controlPoints: [
    [0.0, 32.0, 0.0], [-29.6, 32.3, 8.2], [-70.6, 32.5, 19.7], [-117.0, 32.7, 32.7],
    [-163.0, 32.5, 45.5], [-202.4, 31.8, 56.6], [-253.1, 30.6, 70.6], [-280.3, 28.8, 87.9],
    [-293.8, 26.4, 120.0], [-274.6, 23.7, 154.9], [-246.6, 20.8, 184.6], [-254.8, 18.0, 224.3],
    [-273.3, 15.3, 262.2], [-280.6, 13.0, 302.7], [-275.5, 10.9, 344.1], [-258.7, 9.2, 382.3],
    [-231.3, 7.7, 414.2], [-196.3, 6.5, 437.3], [-165.4, 5.6, 448.9], [-119.6, 5.0, 461.9],
    [-70.0, 4.5, 475.3], [-40.2, 4.1, 482.1], [5.1, 3.8, 492.8], [45.7, 3.4, 502.3],
    [84.8, 3.1, 511.0], [122.8, 2.8, 519.5], [168.1, 2.6, 530.1], [211.1, 2.4, 540.5],
    [257.0, 2.3, 551.6], [297.5, 2.2, 561.5], [337.4, 2.0, 571.2], [372.2, 1.9, 579.6],
    [414.7, 1.8, 589.9], [454.1, 1.8, 597.3], [487.2, 1.8, 575.0], [497.2, 1.9, 536.0],
    [505.4, 2.1, 490.3], [507.4, 2.5, 451.8], [496.7, 3.0, 411.5], [472.7, 3.7, 377.3],
    [444.4, 4.6, 353.6], [407.4, 5.7, 327.0], [365.8, 6.8, 297.5], [337.3, 7.9, 277.7],
    [302.7, 8.9, 254.6], [267.9, 9.7, 231.2], [233.9, 10.2, 206.5], [199.7, 10.6, 182.4],
    [167.4, 10.7, 156.4], [155.7, 10.7, 118.2], [159.5, 10.4, 75.0], [177.3, 10.0, 36.6],
    [210.3, 9.4, 13.2], [250.8, 8.8, 2.5], [291.5, 8.2, -5.8], [333.0, 7.7, -8.5],
    [359.0, 7.3, 12.7], [351.6, 6.9, 47.8], [334.7, 6.6, 85.4], [352.2, 6.5, 122.1],
    [391.7, 6.5, 130.5], [423.2, 6.8, 109.6], [456.1, 7.1, 74.5], [486.0, 7.5, 48.9],
    [524.2, 7.8, 34.0], [565.1, 8.0, 28.3], [591.4, 8.0, 43.8], [585.6, 7.7, 71.2],
    [553.7, 7.2, 102.7], [518.9, 6.6, 135.5], [501.2, 5.9, 166.3], [496.2, 5.2, 207.0],
    [506.5, 4.7, 247.6], [533.3, 4.4, 280.2], [567.7, 4.3, 302.7], [603.7, 4.3, 324.1],
    [640.3, 4.4, 344.9], [677.1, 4.7, 366.7], [715.1, 5.2, 377.3], [739.2, 6.0, 345.4],
    [752.9, 6.9, 305.6], [766.1, 8.0, 266.0], [764.2, 9.1, 223.6], [755.7, 10.4, 183.8],
    [744.9, 11.8, 145.0], [727.1, 13.2, 104.4], [707.2, 14.7, 67.7], [682.3, 16.2, 34.0],
    [651.6, 17.7, 6.3], [613.4, 19.1, -11.4], [573.0, 20.6, -22.1], [531.0, 22.1, -31.4],
    [490.6, 23.6, -38.2], [450.4, 25.0, -45.1], [408.0, 26.3, -55.5], [367.1, 27.6, -64.1],
    [326.8, 28.8, -71.2], [284.4, 29.8, -70.1], [243.9, 30.6, -64.1], [206.5, 31.2, -54.4],
    [170.0, 31.5, -44.5], [115.8, 31.7, -30.5], [71.1, 31.7, -19.0], [43.2, 31.8, -11.7],
  ],
};

export const DAILY_TRACK = generateDailyTrack(getTodayDateSeed());

export const TRACKS = {
  apex_gp: APEX_GP_TRACK,
  hanoi: HANOI_TRACK,
  monaco: MONACO_TRACK,
  interlagos: INTERLAGOS_TRACK,
  riviera: RIVIERA_TRACK,
  daily: DAILY_TRACK,
};

export function setDailyTrackSeed(seedStr) {
  const next = generateDailyTrack(seedStr);
  for (const k of Object.keys(DAILY_TRACK)) {
    delete DAILY_TRACK[k];
  }
  Object.assign(DAILY_TRACK, next);
  return DAILY_TRACK;
}

export function getTrackConfig(id) {
  return TRACKS[id] || APEX_GP_TRACK;
}

export function wrapNorm(s) {
  return ((s % 1) + 1) % 1;
}

export function normDiff(a, b) {
  return (((a - b) % 1) + 1) % 1;
}

export function metersToSamples(meters, track) {
  return Math.max(1, Math.round(meters / Math.max(0.5, track.sampleSpacing || 3.8)));
}

export function metersToNorm(meters, track) {
  return meters / Math.max(1, track.totalLength || 4500);
}
