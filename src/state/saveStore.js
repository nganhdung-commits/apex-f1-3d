import { TEAMS, TRACKS, getTeamById, getTeamIndexById } from '../config/constants.js';

const SAVE_KEY = 'apex_f1_save_v1';
const GHOSTS_KEY = 'apex_f1_ghosts_v1';
const LEGACY_NAME_KEY = 'apex_f1_driver_name';
const LEGACY_TEAM_KEY = 'apex_f1_driver_team';
const EXPORT_PREFIX = 'APEX16:';
const SPLIT_BINS = 120;

const VALID_COMPOUNDS = new Set(['soft', 'medium', 'hard', 'inter', 'wet']);
const VALID_SESSIONS = new Set(['race', 'quali', 'timetrial']);
const VALID_DIFFS = new Set(['rookie', 'pro', 'ace', 'legend']);
const VALID_CONTROLS = new Set(['slider', 'buttons', 'gyro']);
const VALID_GEARBOX = new Set(['auto', 'manual']);
const VALID_ENGINES = new Set(['v6', 'v10']);
const VALID_QUALITIES = new Set(['low', 'med', 'high']);
const VALID_THEMES = new Set(['sunset', 'day', 'night', 'rain']);
const VALID_RACING_LINE_MODES = new Set(['full', 'braking', 'off']);
const VALID_TRACKS = new Set(Object.keys(TRACKS));
const VALID_TEAMS = new Set(TEAMS.map((t) => t.id));
const DAILY_SCOPED_RE = /^daily:[A-Za-z0-9_-]{1,24}$/;
const MAX_DAILY_ENTRIES = 7;
export const INTERLAGOS_STORAGE_KEY = 'interlagos:v17.5';
export const INTERLAGOS_GEO_VER = 'v17.5';

function isDailyScopedKey(k) {
  return typeof k === 'string' && DAILY_SCOPED_RE.test(k);
}

function isValidRecordKey(k) {
  if (k === INTERLAGOS_STORAGE_KEY) return true;
  if (k === 'interlagos' || k === 'daily') return false;
  return VALID_TRACKS.has(k) || isDailyScopedKey(k);
}

export function resolveTrackStorageKey(trackId) {
  if (trackId === 'interlagos' || trackId === INTERLAGOS_STORAGE_KEY) return INTERLAGOS_STORAGE_KEY;
  if (isDailyScopedKey(trackId)) return trackId;
  if (trackId === 'daily') {
    const seed =
      String(TRACKS.daily?.dailySeed || 'default')
        .trim()
        .replace(/[^A-Za-z0-9_-]/g, '')
        .slice(0, 24) || 'default';
    return `daily:${seed}`;
  }
  return trackId;
}

function pruneDailyMap(map, maxCount = MAX_DAILY_ENTRIES) {
  if (!map || typeof map !== 'object') return;
  const activeKey = resolveTrackStorageKey('daily');
  const dailyKeys = Object.keys(map).filter((k) => isDailyScopedKey(k));
  if (dailyKeys.length <= maxCount) return;
  dailyKeys.sort((a, b) => {
    if (a === activeKey) return -1;
    if (b === activeKey) return 1;
    const ta = Date.parse(map[a]?.updatedAt || map[a]?.savedAt || '') || 0;
    const tb = Date.parse(map[b]?.updatedAt || map[b]?.savedAt || '') || 0;
    return tb - ta;
  });
  for (let i = maxCount; i < dailyKeys.length; i++) {
    delete map[dailyKeys[i]];
  }
}

function createDefaultState() {
  return {
    schemaVersion: 1,
    profile: {
      driverName: 'YOU',
      driverCode: 'YOU',
      driverNumber: '01',
      teamId: 'apex',
    },
    settings: {
      trackId: 'apex_gp',
      totalLaps: 5,
      compound: 'soft',
      sessionMode: 'race',
      carCount: 10,
      aiDifficulty: 'pro',
      controlMode: 'slider',
      gearbox: 'auto',
      enginePreset: 'v6',
      haptics: true,
      radioEnabled: true,
      quality: 'med',
      theme: 'sunset',
      racingLine: true,
      racingLineMode: 'full',
      damageEnabled: true,
      gamepadDeadzone: 0.08,
      gamepadSensitivity: 1.0,
      abs: true,
      tc: true,
      brakeAssist: false,
    },
    records: {},
    stats: {
      racesStarted: 0,
      racesFinished: 0,
      wins: 0,
      podiums: 0,
      totalLaps: 0,
      totalKm: 0,
    },
  };
}

function safeReadStorage(key) {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeWriteStorage(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return true;
    }
  } catch {
    // Safari Private Mode or quota exceeded: stay in memory safely
  }
  return false;
}

function sanitizeName(raw) {
  const s = String(raw || '').trim().slice(0, 14);
  return s || 'YOU';
}

function sanitizeCode(raw, fallback = 'YOU') {
  const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  return s || String(fallback || 'YOU').slice(0, 3).toUpperCase();
}

function sanitizeNumber(raw, fallback = '01') {
  const s = String(raw || '').replace(/[^0-9]/g, '').slice(0, 2);
  if (!s) return String(fallback || '01').padStart(2, '0').slice(0, 2);
  return s.padStart(2, '0');
}

function sanitizeSplits(raw) {
  if (!raw || typeof raw.length !== 'number' || raw.length !== SPLIT_BINS) return null;
  const out = new Array(SPLIT_BINS);
  for (let i = 0; i < SPLIT_BINS; i++) {
    const v = Number(raw[i]);
    out[i] = Number.isFinite(v) && v >= 0 && v < 3600 ? Math.round(v * 1000) / 1000 : 0;
  }
  return out;
}

function sanitizeState(raw) {
  const def = createDefaultState();
  if (!raw || typeof raw !== 'object') return def;

  const p = raw.profile || {};
  const teamId = VALID_TEAMS.has(p.teamId) ? p.teamId : def.profile.teamId;
  const team = getTeamById(teamId);
  const profile = {
    driverName: sanitizeName(p.driverName ?? def.profile.driverName),
    driverCode: sanitizeCode(p.driverCode, team.livery?.code || 'YOU'),
    driverNumber: sanitizeNumber(p.driverNumber, team.livery?.num || '01'),
    teamId,
  };

  const s = raw.settings || {};
  const lapsNum = Number(s.totalLaps);
  const carsNum = Number(s.carCount);
  const settings = {
    trackId: VALID_TRACKS.has(s.trackId) ? s.trackId : def.settings.trackId,
    totalLaps: Number.isFinite(lapsNum) ? Math.max(1, Math.min(50, Math.round(lapsNum))) : def.settings.totalLaps,
    compound: VALID_COMPOUNDS.has(s.compound) ? s.compound : def.settings.compound,
    sessionMode: VALID_SESSIONS.has(s.sessionMode) ? s.sessionMode : def.settings.sessionMode,
    carCount: Number.isFinite(carsNum) ? Math.max(8, Math.min(TEAMS.length, Math.round(carsNum))) : def.settings.carCount,
    aiDifficulty: VALID_DIFFS.has(s.aiDifficulty) ? s.aiDifficulty : def.settings.aiDifficulty,
    controlMode: VALID_CONTROLS.has(s.controlMode) ? s.controlMode : def.settings.controlMode,
    gearbox: VALID_GEARBOX.has(s.gearbox) ? s.gearbox : def.settings.gearbox,
    enginePreset: VALID_ENGINES.has(s.enginePreset) ? s.enginePreset : def.settings.enginePreset,
    haptics: typeof s.haptics === 'boolean' ? s.haptics : def.settings.haptics,
    radioEnabled: typeof s.radioEnabled === 'boolean' ? s.radioEnabled : def.settings.radioEnabled,
    quality: VALID_QUALITIES.has(s.quality) ? s.quality : def.settings.quality,
    theme: VALID_THEMES.has(s.theme) ? s.theme : def.settings.theme,
    racingLine: typeof s.racingLine === 'boolean' ? s.racingLine : def.settings.racingLine,
    racingLineMode: VALID_RACING_LINE_MODES.has(s.racingLineMode)
      ? s.racingLineMode
      : s.racingLine === false
        ? 'off'
        : def.settings.racingLineMode,
    damageEnabled: typeof s.damageEnabled === 'boolean' ? s.damageEnabled : def.settings.damageEnabled,
    gamepadDeadzone: Number.isFinite(Number(s.gamepadDeadzone))
      ? Math.max(0.02, Math.min(0.3, Number(s.gamepadDeadzone)))
      : def.settings.gamepadDeadzone,
    gamepadSensitivity: Number.isFinite(Number(s.gamepadSensitivity))
      ? Math.max(0.5, Math.min(1.6, Number(s.gamepadSensitivity)))
      : def.settings.gamepadSensitivity,
    abs: typeof s.abs === 'boolean' ? s.abs : def.settings.abs,
    tc: typeof s.tc === 'boolean' ? s.tc : def.settings.tc,
    brakeAssist: typeof s.brakeAssist === 'boolean' ? s.brakeAssist : def.settings.brakeAssist,
  };

  const records = {};
  if (raw.records && typeof raw.records === 'object') {
    for (const tid of Object.keys(raw.records)) {
      if (!isValidRecordKey(tid)) continue;
      const r = raw.records[tid];
      if (!r || typeof r !== 'object') continue;
      const bestLap = Number(r.bestLapSec);
      const sec = Array.isArray(r.bestSectors) && r.bestSectors.length === 3
        ? r.bestSectors.map((v) => {
            const n = Number(v);
            return Number.isFinite(n) && n > 0 && n < 3600 ? Math.round(n * 1000) / 1000 : 0;
          })
        : [0, 0, 0];
      records[tid] = {
        bestLapSec: Number.isFinite(bestLap) && bestLap > 0 && bestLap < 3600 ? Math.round(bestLap * 1000) / 1000 : 0,
        bestSectors: sec,
        bestSplits: sanitizeSplits(r.bestSplits),
        teamId: VALID_TEAMS.has(r.teamId) ? r.teamId : 'apex',
        updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '',
      };
    }
    pruneDailyMap(records, MAX_DAILY_ENTRIES);
  }

  const st = raw.stats || {};
  const toInt = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  };
  const toFloat = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
  };
  const stats = {
    racesStarted: toInt(st.racesStarted),
    racesFinished: toInt(st.racesFinished),
    wins: toInt(st.wins),
    podiums: toInt(st.podiums),
    totalLaps: toInt(st.totalLaps),
    totalKm: toFloat(st.totalKm),
  };

  return { schemaVersion: 1, profile, settings, records, stats };
}

function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64u) {
  const padLen = (4 - (b64u.length % 4)) % 4;
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function createSaveStore() {
  let state = createDefaultState();

  function mirrorLegacyProfile() {
    safeWriteStorage(LEGACY_NAME_KEY, state.profile.driverName);
    safeWriteStorage(LEGACY_TEAM_KEY, String(getTeamIndexById(state.profile.teamId)));
  }

  function save() {
    try {
      const json = JSON.stringify(state);
      safeWriteStorage(SAVE_KEY, json);
    } catch {
      // Keep running in memory
    }
    return state;
  }

  function load() {
    const rawStr = safeReadStorage(SAVE_KEY);
    if (rawStr) {
      try {
        state = sanitizeState(JSON.parse(rawStr));
        return state;
      } catch {
        state = createDefaultState();
      }
    } else {
      state = createDefaultState();
      // Migrate legacy Online Lobby name & team on first v16.0 boot
      const legacyName = safeReadStorage(LEGACY_NAME_KEY);
      const legacyTeam = safeReadStorage(LEGACY_TEAM_KEY);
      if (legacyName && legacyName.trim()) {
        state.profile.driverName = sanitizeName(legacyName);
        state.profile.driverCode = sanitizeCode(legacyName, state.profile.driverCode);
      }
      if (legacyTeam !== null && legacyTeam !== '') {
        const idx = Number(legacyTeam);
        if (Number.isInteger(idx) && idx >= 0 && idx < TEAMS.length) {
          const team = TEAMS[idx];
          state.profile.teamId = team.id;
          state.profile.driverNumber = team.livery?.num || '01';
          if (!legacyName) state.profile.driverCode = team.livery?.code || 'YOU';
        }
      }
      save();
    }
    return state;
  }

  function getState() {
    return state;
  }

  function getProfile() {
    return { ...state.profile };
  }

  function setProfile(partial = {}) {
    if (partial.teamId !== undefined && VALID_TEAMS.has(partial.teamId)) {
      state.profile.teamId = partial.teamId;
    }
    if (partial.driverName !== undefined) {
      state.profile.driverName = sanitizeName(partial.driverName);
    }
    if (partial.driverCode !== undefined) {
      const team = getTeamById(state.profile.teamId);
      state.profile.driverCode = sanitizeCode(partial.driverCode, team.livery?.code || 'YOU');
    }
    if (partial.driverNumber !== undefined) {
      const team = getTeamById(state.profile.teamId);
      state.profile.driverNumber = sanitizeNumber(partial.driverNumber, team.livery?.num || '01');
    }
    mirrorLegacyProfile();
    save();
    return getProfile();
  }

  function getSettings() {
    return { ...state.settings };
  }

  function patchSettings(partial = {}) {
    const merged = { ...state.settings, ...partial };
    // Never persist ephemeral runtime flags
    delete merged.autoTestBot;
    delete merged.isOnlineRace;
    delete merged.onlineCollisionMode;
    state.settings = sanitizeState({ ...state, settings: merged }).settings;
    save();
    return getSettings();
  }

  function getTrackRecord(trackId) {
    const key = resolveTrackStorageKey(trackId);
    const r = state.records[key];
    if (!r) return null;
    return {
      bestLapSec: r.bestLapSec,
      bestSectors: r.bestSectors.slice(),
      bestSplits: r.bestSplits ? r.bestSplits.slice() : null,
      teamId: r.teamId,
      updatedAt: r.updatedAt,
    };
  }

  function recordLap(trackId, lapSec, sectorTimes = null, splitsFloat32 = null, teamId = null) {
    if (
      (!VALID_TRACKS.has(trackId) && !isDailyScopedKey(trackId) && trackId !== INTERLAGOS_STORAGE_KEY) ||
      !Number.isFinite(lapSec) ||
      lapSec <= 12 ||
      lapSec >= 3600
    ) {
      return { updated: false, isNewPb: false, newSectors: [false, false, false] };
    }
    const key = resolveTrackStorageKey(trackId);
    const existing = state.records[key] || {
      bestLapSec: 0,
      bestSectors: [0, 0, 0],
      bestSplits: null,
      teamId: state.profile.teamId,
      updatedAt: '',
    };
    let updated = false;
    let isNewPb = false;
    const newSectors = [false, false, false];

    const roundedLap = Math.round(lapSec * 1000) / 1000;
    if (existing.bestLapSec === 0 || roundedLap < existing.bestLapSec) {
      existing.bestLapSec = roundedLap;
      existing.teamId = VALID_TEAMS.has(teamId) ? teamId : state.profile.teamId;
      existing.updatedAt = new Date().toISOString();
      const cleanedSplits = sanitizeSplits(splitsFloat32);
      if (cleanedSplits) existing.bestSplits = cleanedSplits;
      isNewPb = true;
      updated = true;
    }

    if (Array.isArray(sectorTimes) && sectorTimes.length === 3) {
      for (let i = 0; i < 3; i++) {
        const st = Number(sectorTimes[i]);
        if (Number.isFinite(st) && st > 1.5 && st < 3600) {
          const rSt = Math.round(st * 1000) / 1000;
          if (existing.bestSectors[i] === 0 || rSt < existing.bestSectors[i]) {
            existing.bestSectors[i] = rSt;
            newSectors[i] = true;
            updated = true;
          }
        }
      }
    }

    if (updated) {
      if (!existing.updatedAt) existing.updatedAt = new Date().toISOString();
      state.records[key] = existing;
      pruneDailyMap(state.records, MAX_DAILY_ENTRIES);
      save();
    }
    return { updated, isNewPb, newSectors, record: getTrackRecord(key) };
  }

  function recordRaceStart() {
    state.stats.racesStarted++;
    save();
  }

  function recordRaceFinish({ pos = 99, laps = 0, km = 0 } = {}) {
    state.stats.racesFinished++;
    if (pos === 1) state.stats.wins++;
    if (pos >= 1 && pos <= 3) state.stats.podiums++;
    if (Number.isFinite(laps) && laps > 0) state.stats.totalLaps += Math.floor(laps);
    if (Number.isFinite(km) && km > 0) state.stats.totalKm = Math.round((state.stats.totalKm + km) * 10) / 10;
    save();
  }

  function exportSaveCode() {
    const json = JSON.stringify(state);
    return EXPORT_PREFIX + utf8ToBase64Url(json);
  }

  function importSaveCode(code) {
    try {
      const trimmed = String(code || '').trim();
      if (!trimmed.startsWith(EXPORT_PREFIX)) {
        return { ok: false, error: 'Mã sao lưu không hợp lệ (thiếu tiền tố APEX16:).' };
      }
      const json = base64UrlToUtf8(trimmed.slice(EXPORT_PREFIX.length));
      const parsed = JSON.parse(json);
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: 'Dữ liệu sao lưu không đọc được.' };
      }
      state = sanitizeState(parsed);
      mirrorLegacyProfile();
      save();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Không thể giải mã chuỗi sao lưu.' };
    }
  }

  function resetAll() {
    state = createDefaultState();
    mirrorLegacyProfile();
    save();
    return state;
  }

  let ghostCache = null;

  function loadGhosts() {
    if (ghostCache) return ghostCache;
    ghostCache = {};
    const raw = safeReadStorage(GHOSTS_KEY);
    if (!raw) return ghostCache;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const tid of Object.keys(parsed)) {
          if (!isValidRecordKey(tid)) continue;
          const g = parsed[tid];
          if (g && Array.isArray(g.samples) && g.samples.length >= 10 && Number.isFinite(g.lapSec) && g.lapSec > 10) {
            ghostCache[tid] = g;
          }
        }
        pruneDailyMap(ghostCache, MAX_DAILY_ENTRIES);
      }
    } catch {
      ghostCache = {};
    }
    return ghostCache;
  }

  function getTrackGhost(trackId) {
    const map = loadGhosts();
    return map[resolveTrackStorageKey(trackId)] || null;
  }

  function saveTrackGhost(trackId, ghostData) {
    if (
      (!VALID_TRACKS.has(trackId) && !isDailyScopedKey(trackId) && trackId !== INTERLAGOS_STORAGE_KEY) ||
      !ghostData ||
      !Array.isArray(ghostData.samples) ||
      ghostData.samples.length < 10
    ) {
      return false;
    }
    const key = resolveTrackStorageKey(trackId);
    const map = loadGhosts();
    map[key] = {
      ...ghostData,
      geoVer: key === INTERLAGOS_STORAGE_KEY ? INTERLAGOS_GEO_VER : ghostData.geoVer || null,
      dailySeed:
        trackId === 'daily'
          ? TRACKS.daily?.dailySeed || ghostData.dailySeed || null
          : isDailyScopedKey(trackId)
            ? trackId.slice(6)
            : null,
      savedAt: new Date().toISOString(),
    };
    pruneDailyMap(map, MAX_DAILY_ENTRIES);
    try {
      return safeWriteStorage(GHOSTS_KEY, JSON.stringify(map));
    } catch {
      return false;
    }
  }

  function clearTrackRecordAndGhost(trackId) {
    if (!VALID_TRACKS.has(trackId) && !isDailyScopedKey(trackId) && trackId !== INTERLAGOS_STORAGE_KEY) return false;
    const key = resolveTrackStorageKey(trackId);
    delete state.records[key];
    save();
    const map = loadGhosts();
    delete map[key];
    try {
      return safeWriteStorage(GHOSTS_KEY, JSON.stringify(map));
    } catch {
      return false;
    }
  }

  load();

  return {
    load,
    save,
    getState,
    getProfile,
    setProfile,
    getSettings,
    patchSettings,
    getTrackRecord,
    getTrackGhost,
    saveTrackGhost,
    clearTrackRecordAndGhost,
    recordLap,
    recordRaceStart,
    recordRaceFinish,
    exportSaveCode,
    importSaveCode,
    resetAll,
  };
}
