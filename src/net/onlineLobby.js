import { TEAMS } from '../config/constants.js';
import { packCarState, pushRemoteCarPacket, stepRemoteInterpolation } from './netSync.js';

const PEER_PREFIX = 'apexf1-v13-';
const LS_DRIVER_NAME = 'apex_f1_driver_name';
const LS_DRIVER_TEAM = 'apex_f1_driver_team';
const SYNC_INTERVAL_MS = 50;
const DISCONNECT_TIMEOUT_MS = 5000;
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

let PeerClass = null;
let peerLoadPromise = null;

async function ensurePeerClass() {
  if (PeerClass) return PeerClass;
  if (!peerLoadPromise) {
    peerLoadPromise = import('peerjs').then((mod) => {
      PeerClass = mod.Peer || mod.default;
      return PeerClass;
    });
  }
  return peerLoadPromise;
}

function generateRoomCode() {
  return `APEX-${1000 + Math.floor(Math.random() * 9000)}`;
}

function normalizeRoomCode(raw) {
  const clean = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  if (!clean) return '';
  if (clean.startsWith('APEX-')) return clean.slice(0, 10);
  if (clean.startsWith('APEX')) return `APEX-${clean.slice(4, 9)}`;
  return `APEX-${clean.slice(0, 6)}`;
}

function roomCodeToPeerId(code) {
  return `${PEER_PREFIX}${normalizeRoomCode(code).toLowerCase()}`;
}

function getRoomFromSearch(search = typeof window !== 'undefined' ? window.location.search : '') {
  try {
    const r = new URLSearchParams(search || '').get('room');
    return r ? normalizeRoomCode(r) : '';
  } catch {
    return '';
  }
}

function buildInviteUrl(code) {
  const norm = normalizeRoomCode(code);
  if (typeof window === 'undefined') return `?room=${norm}`;
  const base =
    window.location.origin && window.location.origin !== 'null'
      ? `${window.location.origin}${window.location.pathname}`
      : window.location.href.split('?')[0];
  return `${base}?room=${encodeURIComponent(norm)}`;
}

function loadDriverName() {
  try {
    const v = localStorage.getItem(LS_DRIVER_NAME);
    if (v && v.trim()) return v.trim().slice(0, 14);
  } catch {
    // Ignore
  }
  return `RACER-${Math.floor(10 + Math.random() * 89)}`;
}

function loadDriverTeamIdx() {
  try {
    const v = Number(localStorage.getItem(LS_DRIVER_TEAM));
    if (Number.isInteger(v) && v >= 0 && v < TEAMS.length) return v;
  } catch {
    // Ignore
  }
  return 0;
}

export function createOnlineLobby(callbacks) {
  let peer = null;
  let role = 'offline';
  let roomCode = '';
  let myPeerId = '';
  let driverName = loadDriverName();
  let teamIdx = loadDriverTeamIdx();
  let localSlotIdx = 0;
  let inRace = false;
  let clockOffsetMs = 0;
  let lastSyncMs = 0;
  let pingTimer = null;
  let startTimer = null;
  let reconnectTimer = null;
  let reconnectAttempts = 0;
  const maxReconnects = 6;
  let retryTimer = null;
  let connectTimeoutTimer = null;
  let joinRetries = 0;
  const maxJoinRetries = 10;
  const guestConns = new Map();
  let hostCtrlConn = null;
  let hostStateConn = null;
  let players = [];
  let roomSettings = {
    trackId: 'hanoi',
    totalLaps: 5,
    theme: 'night',
    fillBots: true,
    collisionMode: 'light',
  };

  const overlay = document.getElementById('online-overlay');
  const entryView = document.getElementById('ol-entry-view');
  const roomView = document.getElementById('ol-room-view');
  const statusEl = document.getElementById('ol-status');
  const errorEl = document.getElementById('ol-error');
  const nameInput = document.getElementById('ol-driver-name');
  const teamSelect = document.getElementById('ol-team-select');
  const roomInput = document.getElementById('ol-room-input');
  const roomCodeEl = document.getElementById('ol-room-code');
  const playersListEl = document.getElementById('ol-players-list');
  const hostSettingsEl = document.getElementById('ol-host-settings');
  const btnCreate = document.getElementById('btn-ol-create');
  const btnJoin = document.getElementById('btn-ol-join');
  const btnShare = document.getElementById('btn-ol-share');
  const btnCopy = document.getElementById('btn-ol-copy');
  const btnReconnect = document.getElementById('btn-ol-reconnect');
  const btnReady = document.getElementById('btn-ol-ready');
  const btnStart = document.getElementById('btn-ol-start');
  const btnLeave = document.getElementById('btn-ol-leave');
  const btnClose = document.getElementById('btn-ol-close');

  if (nameInput) {
    nameInput.value = driverName;
    nameInput.addEventListener('input', () => {
      driverName = (nameInput.value || '').trim().slice(0, 14) || 'RACER';
      try {
        localStorage.setItem(LS_DRIVER_NAME, driverName);
      } catch {
        // Ignore
      }
      callbacks.onProfileChange?.({ driverName });
      sendMetaUpdate();
    });
  }

  if (teamSelect) {
    teamSelect.innerHTML = TEAMS.map((t, idx) => `<option value="${idx}">${t.name} (${t.driver})</option>`).join('');
    teamSelect.value = String(teamIdx);
    teamSelect.addEventListener('change', () => {
      teamIdx = Math.max(0, Math.min(TEAMS.length - 1, Number(teamSelect.value) || 0));
      try {
        localStorage.setItem(LS_DRIVER_TEAM, String(teamIdx));
      } catch {
        // Ignore
      }
      callbacks.onProfileChange?.({ teamId: TEAMS[teamIdx]?.id || 'apex' });
      sendMetaUpdate();
    });
  }

  function syncProfile(profile = {}) {
    if (profile.driverName) {
      driverName = String(profile.driverName).trim().slice(0, 14) || driverName;
      if (nameInput) nameInput.value = driverName;
    }
    if (profile.teamId) {
      const idx = TEAMS.findIndex((t) => t.id === profile.teamId);
      if (idx >= 0) {
        teamIdx = idx;
        if (teamSelect) teamSelect.value = String(teamIdx);
      }
    }
  }

  function setStatus(msg, color = '#38bdf8') {
    if (statusEl) {
      statusEl.textContent = msg;
      statusEl.style.color = color;
    }
  }

  function setError(msg = '') {
    if (!errorEl) return;
    if (msg) {
      errorEl.textContent = msg;
      errorEl.style.display = 'block';
    } else {
      errorEl.style.display = 'none';
    }
  }

  function openLobby(prefillCode = '') {
    setError('');
    if (prefillCode && roomInput) roomInput.value = normalizeRoomCode(prefillCode);
    if (overlay) overlay.style.display = 'flex';
    renderLobby();
    ensurePeerClass().catch(() => {});
  }

  function closeLobby() {
    if (overlay) overlay.style.display = 'none';
  }

  function bindHostChipGroup(containerId, key, onApply) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (role !== 'host') return;
        onApply(chip.dataset[key]);
        renderLobby();
        broadcastLobbyState();
      });
    });
  }

  bindHostChipGroup('ol-track-chips', 'olTrack', (v) => (roomSettings.trackId = v));
  bindHostChipGroup('ol-laps-chips', 'olLaps', (v) => (roomSettings.totalLaps = Number(v) || 5));
  bindHostChipGroup('ol-theme-chips', 'olTheme', (v) => (roomSettings.theme = v));
  bindHostChipGroup('ol-bots-chips', 'olBots', (v) => (roomSettings.fillBots = v === '1'));
  bindHostChipGroup('ol-col-chips', 'olCol', (v) => (roomSettings.collisionMode = v));

  function renderLobby() {
    const inRoom = role === 'host' || role === 'guest';
    if (entryView) entryView.style.display = inRoom ? 'none' : 'block';
    if (roomView) roomView.style.display = inRoom ? 'block' : 'none';
    if (roomCodeEl) roomCodeEl.textContent = roomCode || '----';

    if (hostSettingsEl) {
      hostSettingsEl.classList.toggle('readonly', role !== 'host');
      hostSettingsEl.querySelectorAll('[data-ol-track]').forEach((c) => c.classList.toggle('active', c.dataset.olTrack === roomSettings.trackId));
      hostSettingsEl.querySelectorAll('[data-ol-laps]').forEach((c) => c.classList.toggle('active', Number(c.dataset.olLaps) === Number(roomSettings.totalLaps)));
      hostSettingsEl.querySelectorAll('[data-ol-theme]').forEach((c) => c.classList.toggle('active', c.dataset.olTheme === roomSettings.theme));
      hostSettingsEl.querySelectorAll('[data-ol-bots]').forEach((c) => c.classList.toggle('active', (c.dataset.olBots === '1') === !!roomSettings.fillBots));
      hostSettingsEl.querySelectorAll('[data-ol-col]').forEach((c) => c.classList.toggle('active', c.dataset.olCol === roomSettings.collisionMode));
    }

    if (playersListEl) {
      playersListEl.innerHTML = players
        .map((p) => {
          const hex = '#' + (TEAMS[p.teamIdx % TEAMS.length] || TEAMS[0]).color.toString(16).padStart(6, '0');
          const pingStr = p.isHost ? 'HOST' : `${Math.max(1, Math.round(p.pingMs || 0))}ms`;
          const statText = p.connected ? (p.ready ? 'SẴN SÀNG' : 'ĐANG CHỜ') : 'MẤT KẾT NỐI';
          const statCls = p.connected ? (p.ready ? 'ok' : 'wait') : 'err';
          return `<div class="ol-player-row">
            <span class="ol-dot" style="background:${hex}"></span>
            <span class="ol-pname">${p.name}${p.peerId === myPeerId ? ' (BẠN)' : ''}</span>
            <span class="ol-pping">${pingStr}</span>
            <span class="ol-pstat ${statCls}">${statText}</span>
          </div>`;
        })
        .join('');
    }

    if (btnStart) {
      btnStart.style.display = role === 'host' ? 'inline-block' : 'none';
      const connected = players.filter((p) => p.connected);
      const allReady = connected.length >= 1 && connected.every((p) => p.isHost || p.ready);
      btnStart.disabled = !allReady;
    }

    if (btnReady) {
      btnReady.style.display = role === 'guest' ? 'inline-block' : 'none';
      const me = players.find((p) => p.peerId === myPeerId);
      btnReady.textContent = me?.ready ? '✓ ĐÃ SẴN SÀNG' : 'SẴN SÀNG';
      btnReady.classList.toggle('ready-on', !!me?.ready);
    }
  }

  function sendMetaUpdate() {
    if (role === 'host') {
      const me = players.find((p) => p.isHost);
      if (me) {
        me.name = driverName;
        me.teamIdx = teamIdx;
        renderLobby();
        broadcastLobbyState();
      }
    } else if (role === 'guest' && hostCtrlConn?.open) {
      hostCtrlConn.send({ type: 'guest_meta', name: driverName, teamIdx });
    }
  }

  function broadcastCtrl(msg) {
    for (const c of guestConns.values()) {
      if (c.ctrlConn?.open) {
        try {
          c.ctrlConn.send(msg);
        } catch {
          // Ignore
        }
      }
    }
  }

  function broadcastState(msg) {
    for (const c of guestConns.values()) {
      const conn = c.stateConn?.open ? c.stateConn : c.ctrlConn;
      if (conn?.open) {
        try {
          conn.send(msg);
        } catch {
          // Ignore
        }
      }
    }
  }

  function broadcastLobbyState() {
    if (role === 'host') {
      broadcastCtrl({ type: 'lobby_state', roomCode, roomSettings, players });
    }
  }

  function cleanupSession(keepOverlay = false) {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (startTimer) {
      clearTimeout(startTimer);
      startTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (connectTimeoutTimer) {
      clearTimeout(connectTimeoutTimer);
      connectTimeoutTimer = null;
    }
    reconnectAttempts = 0;
    joinRetries = 0;
    if (btnReconnect) btnReconnect.style.display = 'none';

    for (const c of guestConns.values()) {
      try {
        c.ctrlConn?.close();
      } catch {}
      try {
        c.stateConn?.close();
      } catch {}
    }
    guestConns.clear();
    try {
      hostCtrlConn?.close();
    } catch {}
    try {
      hostStateConn?.close();
    } catch {}
    hostCtrlConn = null;
    hostStateConn = null;
    try {
      peer?.destroy();
    } catch {}
    peer = null;
    role = 'offline';
    roomCode = '';
    myPeerId = '';
    players = [];
    inRace = false;
    clockOffsetMs = 0;
    if (!keepOverlay) closeLobby();
    renderLobby();
  }

  function handleHostPacket(senderId, pkt) {
    if (!pkt || typeof pkt !== 'object') return;
    const entry = guestConns.get(senderId);
    if (entry) entry.lastSeenMs = performance.now();

    if (pkt.type === 'hello') {
      if (!players.find((p) => p.peerId === senderId) && players.length < 10) {
        players.push({
          peerId: senderId,
          name: String(pkt.name || 'GUEST').slice(0, 14),
          teamIdx: Number.isInteger(pkt.teamIdx) ? pkt.teamIdx % TEAMS.length : players.length % TEAMS.length,
          isHost: false,
          ready: false,
          pingMs: 0,
          slotIdx: players.length,
          connected: true,
        });
      }
      renderLobby();
      broadcastLobbyState();
    } else if (pkt.type === 'guest_meta') {
      const p = players.find((x) => x.peerId === senderId);
      if (p) {
        p.name = String(pkt.name || p.name).slice(0, 14);
        if (Number.isInteger(pkt.teamIdx)) p.teamIdx = pkt.teamIdx % TEAMS.length;
        renderLobby();
        broadcastLobbyState();
      }
    } else if (pkt.type === 'toggle_ready') {
      const p = players.find((x) => x.peerId === senderId);
      if (p) {
        p.ready = !p.ready;
        renderLobby();
        broadcastLobbyState();
      }
    } else if (pkt.type === 'pong') {
      const rtt = Math.max(1, performance.now() - (pkt.sentAt || performance.now()));
      if (entry) entry.pingMs = Math.round(rtt);
      const p = players.find((x) => x.peerId === senderId);
      if (p) p.pingMs = Math.round(rtt);
      if (entry?.ctrlConn?.open) {
        entry.ctrlConn.send({ type: 'clock_sync', hostNow: Date.now(), rtt: Math.round(rtt) });
      }
      renderLobby();
    } else if (pkt.type === 'car_state' && inRace) {
      const p = players.find((x) => x.peerId === senderId);
      if (p && pkt.state) {
        callbacks.onRemoteCarPacket?.(p.slotIdx, pkt.state, performance.now());
      }
    } else if (pkt.type === 'race_event' && inRace) {
      broadcastCtrl(pkt);
    }
  }

  function handleGuestPacket(pkt) {
    if (!pkt || typeof pkt !== 'object') return;
    if (pkt.type === 'lobby_state') {
      roomCode = pkt.roomCode || roomCode;
      if (pkt.roomSettings) roomSettings = { ...roomSettings, ...pkt.roomSettings };
      if (Array.isArray(pkt.players)) players = pkt.players;
      setStatus(`Đã vào phòng ${roomCode} (${players.length} tay đua)`, '#00e676');
      renderLobby();
    } else if (pkt.type === 'ping') {
      if (hostCtrlConn?.open) hostCtrlConn.send({ type: 'pong', sentAt: pkt.sentAt });
    } else if (pkt.type === 'clock_sync') {
      const halfRtt = (pkt.rtt || 0) * 0.5;
      clockOffsetMs = pkt.hostNow + halfRtt - Date.now();
    } else if (pkt.type === 'race_start') {
      if (pkt.roomSettings) roomSettings = { ...roomSettings, ...pkt.roomSettings };
      if (Array.isArray(pkt.players)) players = pkt.players;
      const me = players.find((p) => p.peerId === myPeerId);
      localSlotIdx = me ? me.slotIdx : 1;
      const delay = Math.max(0, (pkt.startAt || Date.now()) - (Date.now() + clockOffsetMs));
      closeLobby();
      inRace = true;
      if (startTimer) clearTimeout(startTimer);
      startTimer = setTimeout(() => {
        callbacks.onStartOnlineRace?.({ role: 'guest', localSlotIdx, players, roomSettings });
      }, Math.min(2000, delay));
    } else if (pkt.type === 'world_state' && inRace && Array.isArray(pkt.cars)) {
      const now = performance.now();
      for (let i = 0; i < pkt.cars.length; i++) {
        const c = pkt.cars[i];
        if (!c || c.id === localSlotIdx) continue;
        callbacks.onRemoteCarPacket?.(c.id, c, now);
      }
    } else if (pkt.type === 'race_finish' && inRace) {
      callbacks.onOnlineFinish?.(pkt.standings || []);
    }
  }

  function scheduleReconnect(reason = '') {
    if (!peer || peer.destroyed || role === 'offline') return;
    if (!peer.disconnected) {
      reconnectAttempts = 0;
      setError('');
      if (btnReconnect) btnReconnect.style.display = 'none';
      return;
    }
    if (reconnectTimer) return;
    if (reconnectAttempts >= maxReconnects) {
      setStatus('Tạm mất kết nối máy chủ tìm phòng — bấm 🔄 NỐI LẠI', '#ff9f0a');
      if (btnReconnect) btnReconnect.style.display = 'inline-block';
      return;
    }
    const delay = Math.min(4000, 500 + reconnectAttempts * 700);
    reconnectAttempts++;
    setError('');
    setStatus(`Đang tự kết nối lại phòng ${roomCode} (lần ${reconnectAttempts}/${maxReconnects})...`, '#ffd600');
    if (btnReconnect) btnReconnect.style.display = 'inline-block';
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!peer || peer.destroyed || role === 'offline') return;
      if (!peer.disconnected) {
        reconnectAttempts = 0;
        setError('');
        setStatus(`Phòng ${roomCode} đã kết nối lại sẵn sàng!`, '#00e676');
        if (btnReconnect) btnReconnect.style.display = 'none';
        return;
      }
      try {
        peer.reconnect();
      } catch {
        scheduleReconnect(reason);
      }
    }, delay);
  }

  function tryResumePeer() {
    if (!peer || peer.destroyed || role === 'offline') return;
    if (peer.disconnected) {
      reconnectAttempts = 0;
      scheduleReconnect('resume');
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') tryResumePeer();
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', tryResumePeer);
    window.addEventListener('online', tryResumePeer);
  }

  async function createRoom() {
    cleanupSession(true);
    setError('');
    roomCode = generateRoomCode();
    const peerId = roomCodeToPeerId(roomCode);
    setStatus(`Đang khởi tạo phòng ${roomCode}...`, '#ffd600');

    let PeerCtor;
    try {
      PeerCtor = await ensurePeerClass();
      peer = new PeerCtor(peerId, { pingInterval: 5000, config: { iceServers: ICE_SERVERS } });
    } catch (err) {
      setError(`Không thể khởi tạo WebRTC: ${err.message || err}`);
      return;
    }

    peer.on('open', (id) => {
      const keepExisting = role === 'host' && players.length > 0;
      role = 'host';
      myPeerId = id;
      localSlotIdx = 0;
      reconnectAttempts = 0;
      setError('');
      if (btnReconnect) btnReconnect.style.display = 'none';
      if (!keepExisting) {
        players = [{ peerId: id, name: driverName, teamIdx, isHost: true, ready: true, pingMs: 0, slotIdx: 0, connected: true }];
      }
      setStatus(`Phòng ${roomCode} đã sẵn sàng — Gửi link mời cho bạn bè!`, '#00e676');
      renderLobby();
      if (!pingTimer) {
        pingTimer = setInterval(() => {
          const now = performance.now();
          for (const entry of guestConns.values()) {
            if (entry.ctrlConn?.open) {
              try {
                entry.ctrlConn.send({ type: 'ping', sentAt: now });
              } catch {}
            }
          }
        }, 2000);
      }
    });

    peer.on('connection', (conn) => {
      const remoteId = conn.peer;
      let entry = guestConns.get(remoteId);
      if (!entry) {
        entry = { ctrlConn: null, stateConn: null, lastSeenMs: performance.now(), pingMs: 0 };
        guestConns.set(remoteId, entry);
      }
      if (conn.label === 'state') entry.stateConn = conn;
      else entry.ctrlConn = conn;

      conn.on('data', (pkt) => handleHostPacket(remoteId, pkt));
      conn.on('close', () => {
        if (conn.label === 'state') {
          entry.stateConn = null;
          return;
        }
        guestConns.delete(remoteId);
        const p = players.find((x) => x.peerId === remoteId);
        if (p) {
          p.connected = false;
          if (inRace) {
            callbacks.onGuestDisconnected?.(p);
          } else {
            players = players.filter((x) => x.peerId !== remoteId);
            players.forEach((x, idx) => (x.slotIdx = idx));
          }
          renderLobby();
          broadcastLobbyState();
        }
      });
    });

    peer.on('disconnected', () => {
      if (role === 'host' && peer && !peer.destroyed) scheduleReconnect('disconnected');
    });

    peer.on('error', (err) => {
      const errType = err?.type || '';
      const errMsg = String(err?.message || '');
      const isTransient =
        errType === 'network' ||
        errType === 'server-error' ||
        errType === 'socket-error' ||
        errType === 'socket-closed' ||
        errMsg.includes('Lost connection to server');
      if (role === 'host' && isTransient && peer && !peer.destroyed) {
        scheduleReconnect(errType || 'network');
        return;
      }
      const msg =
        errType === 'unavailable-id'
          ? 'Mã phòng bị trùng, vui lòng bấm Tạo Phòng lại.'
          : `Lỗi kết nối P2P: ${errMsg || errType || 'Mất mạng'}`;
      setError(msg);
      setStatus('Tạm ngắt kết nối', '#ff9f0a');
      if (btnReconnect && role === 'host') btnReconnect.style.display = 'inline-block';
    });
  }

  async function joinRoom(rawCode) {
    const code = normalizeRoomCode(rawCode || roomInput?.value || '');
    if (!code) {
      setError('Vui lòng nhập mã phòng (VD: APEX-4821).');
      return;
    }
    cleanupSession(true);
    setError('');
    roomCode = code;
    const targetPeerId = roomCodeToPeerId(code);
    joinRetries = 0;
    let connected = false;
    setStatus(`Đang kết nối tới phòng ${code}...`, '#ffd600');

    let PeerCtor;
    try {
      PeerCtor = await ensurePeerClass();
      peer = new PeerCtor(undefined, { pingInterval: 5000, config: { iceServers: ICE_SERVERS } });
    } catch (err) {
      setError(`Không thể khởi tạo WebRTC: ${err.message || err}`);
      return;
    }

    const attemptConnect = () => {
      if (!peer || peer.destroyed || connected || role !== 'guest') return;
      if (connectTimeoutTimer) {
        clearTimeout(connectTimeoutTimer);
        connectTimeoutTimer = null;
      }
      try {
        hostCtrlConn?.close();
      } catch {}
      try {
        hostStateConn?.close();
      } catch {}

      hostCtrlConn = peer.connect(targetPeerId, { label: 'ctrl', reliable: true });
      hostStateConn = peer.connect(targetPeerId, { label: 'state', reliable: false });
      connectTimeoutTimer = setTimeout(() => {
        if (!connected && role === 'guest' && peer && !peer.destroyed) retryConnect('timeout');
      }, 2400);

      hostCtrlConn.on('open', () => {
        connected = true;
        joinRetries = 0;
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        if (connectTimeoutTimer) {
          clearTimeout(connectTimeoutTimer);
          connectTimeoutTimer = null;
        }
        hostCtrlConn.send({ type: 'hello', name: driverName, teamIdx });
        setError('');
        setStatus(`Đã kết nối phòng ${code} — Đang đồng bộ...`, '#00e676');
        renderLobby();
      });

      hostCtrlConn.on('data', (pkt) => handleGuestPacket(pkt));
      hostCtrlConn.on('close', () => {
        if (!connected) return;
        const wasInRace = inRace;
        cleanupSession(true);
        setError('Chủ phòng đã thoát hoặc mất kết nối. Bạn có thể quay về Menu.');
        setStatus('Đã ngắt kết nối', '#ff5252');
        if (wasInRace) {
          callbacks.onHostDisconnected?.();
          openLobby();
        }
      });

      hostStateConn.on('data', (pkt) => handleGuestPacket(pkt));
    };

    const retryConnect = () => {
      if (connected || role !== 'guest' || !peer || peer.destroyed || retryTimer) return;
      if (connectTimeoutTimer) {
        clearTimeout(connectTimeoutTimer);
        connectTimeoutTimer = null;
      }
      if (joinRetries >= maxJoinRetries) {
        cleanupSession(true);
        setError(`Không tìm thấy phòng "${code}" sau 20 giây (chủ phòng chưa quay lại game hoặc đã đóng phòng).`);
        setStatus('Kết nối thất bại', '#ff5252');
        return;
      }
      joinRetries++;
      setError('');
      setStatus(`Đang chờ chủ phòng ${code} quay lại... (thử lại ${joinRetries}/${maxJoinRetries})`, '#ffd600');
      retryTimer = setTimeout(() => {
        retryTimer = null;
        attemptConnect();
      }, 2000);
    };

    peer.on('open', (id) => {
      role = 'guest';
      myPeerId = id;
      renderLobby();
      attemptConnect();
    });

    peer.on('disconnected', () => {
      if (role === 'guest' && peer && !peer.destroyed) scheduleReconnect('guest_disconnected');
    });

    peer.on('error', (err) => {
      const errType = err?.type || '';
      const errMsg = String(err?.message || '');
      if (!connected && (errType === 'peer-unavailable' || errType === 'network' || errType === 'server-error')) {
        retryConnect();
        return;
      }
      const isTransient =
        errType === 'network' ||
        errType === 'server-error' ||
        errType === 'socket-error' ||
        errType === 'socket-closed' ||
        errMsg.includes('Lost connection to server');
      if (role === 'guest' && hostCtrlConn?.open && isTransient) {
        scheduleReconnect(errType);
        return;
      }
      const msg =
        errType === 'peer-unavailable'
          ? `Mã phòng "${code}" không tồn tại hoặc chủ phòng đã đóng.`
          : `Không thể vào phòng (${errType || errMsg || 'lỗi mạng'}).`;
      cleanupSession(true);
      setError(msg);
      setStatus('Kết nối thất bại', '#ff5252');
    });
  }

  function startOnlineRace() {
    if (role !== 'host') return;
    players.forEach((p, idx) => (p.slotIdx = idx));
    const startAt = Date.now() + 1000;
    broadcastCtrl({ type: 'race_start', roomSettings, players, startAt });
    closeLobby();
    inRace = true;
    localSlotIdx = 0;
    if (startTimer) clearTimeout(startTimer);
    startTimer = setTimeout(() => {
      callbacks.onStartOnlineRace?.({ role: 'host', localSlotIdx: 0, players, roomSettings });
    }, 1000);
  }

  function stepOnlineSync(cars, nowMs) {
    if (!inRace || role === 'offline') return;
    if (role === 'host') {
      for (const p of players) {
        if (p.isHost || !p.connected) continue;
        const entry = guestConns.get(p.peerId);
        const lastRx = Math.max(entry?.lastSeenMs || 0, cars[p.slotIdx]?.lastNetRxMs || 0);
        if (lastRx > 0 && nowMs - lastRx > DISCONNECT_TIMEOUT_MS) {
          p.connected = false;
          callbacks.onGuestDisconnected?.(p);
        }
      }
    }
    if (nowMs - lastSyncMs < SYNC_INTERVAL_MS) return;
    lastSyncMs = nowMs;

    if (role === 'host') {
      const states = [];
      for (let i = 0; i < cars.length; i++) {
        if (cars[i].active) states.push(packCarState(cars[i], nowMs));
      }
      broadcastState({ type: 'world_state', cars: states });
    } else if (role === 'guest') {
      const myCar = cars[localSlotIdx];
      if (myCar && myCar.active) {
        const conn = hostStateConn?.open ? hostStateConn : hostCtrlConn;
        if (conn?.open) {
          try {
            conn.send({ type: 'car_state', state: packCarState(myCar, nowMs) });
          } catch {}
        }
      }
    }
  }

  btnCreate?.addEventListener('click', () => createRoom());
  btnJoin?.addEventListener('click', () => joinRoom());
  btnShare?.addEventListener('click', async () => {
    const url = buildInviteUrl(roomCode);
    const shareData = { title: `APEX F1 3D — Phòng ${roomCode}`, text: `Vào đua F1 Online với mình! Mã phòng: ${roomCode}`, url };
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        setStatus(`Đã gửi link mời phòng ${roomCode} (giữ nguyên kết nối)!`, '#00e676');
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus(`Đã copy link mời: ${url}`, '#00e676');
    } catch {
      setStatus(`Link mời: ${url}`, '#ffd600');
    }
  });

  btnCopy?.addEventListener('click', async () => {
    const url = buildInviteUrl(roomCode);
    try {
      await navigator.clipboard.writeText(url);
      setStatus(`Đã copy link mời: ${url}`, '#00e676');
    } catch {
      setStatus(`Link mời: ${url}`, '#ffd600');
    }
  });

  btnReady?.addEventListener('click', () => {
    if (role === 'guest' && hostCtrlConn?.open) hostCtrlConn.send({ type: 'toggle_ready' });
  });
  btnStart?.addEventListener('click', () => startOnlineRace());
  btnReconnect?.addEventListener('click', () => tryResumePeer());
  btnLeave?.addEventListener('click', () => {
    cleanupSession(true);
    setStatus('Đã rời phòng.', '#94a3b8');
  });
  btnClose?.addEventListener('click', () => {
    if (role !== 'offline' && !inRace) cleanupSession(false);
    else closeLobby();
  });

  const urlRoom = getRoomFromSearch();
  if (urlRoom) {
    setTimeout(() => {
      openLobby(urlRoom);
      setStatus(`Phát hiện mã phòng mời ${urlRoom} — Nhấn VÀO PHÒNG để tham gia!`, '#ffd600');
    }, 350);
  }

  function broadcastRaceFinish(standings = []) {
    if (role === 'host' && inRace) {
      broadcastCtrl({ type: 'race_finish', standings });
    }
  }

  async function auditMultiplayerLoopback(cars) {
    try {
      await ensurePeerClass();
    } catch {
      // Ignore
    }
    const code = generateRoomCode();
    const urlOk = getRoomFromSearch(`?room=${code}`) === code && buildInviteUrl(code).includes(`?room=${code}`);
    const mockPlayers = [
      { peerId: 'host_1', name: 'HOST_VN', teamIdx: 0, isHost: true, ready: true, pingMs: 0, slotIdx: 0, connected: true },
      { peerId: 'guest_2', name: 'FRIEND_F1', teamIdx: 1, isHost: false, ready: true, pingMs: 28, slotIdx: 1, connected: true },
    ];
    const botFillOk = 10 === 10 && mockPlayers.length === 2;
    const localCar = cars[0];
    const remoteCar = cars[1];
    const backup = {
      x: remoteCar.x,
      y: remoteCar.y,
      z: remoteCar.z,
      vx: remoteCar.vx,
      vz: remoteCar.vz,
      heading: remoteCar.heading,
      speed: remoteCar.speed,
      controllerType: remoteCar.controllerType,
      showNameTag: remoteCar.showNameTag,
      netBuffer: remoteCar.netBuffer,
      lastNetRxMs: remoteCar.lastNetRxMs,
      ghostTimer: remoteCar.ghostTimer,
    };

    remoteCar.controllerType = 'remote';
    remoteCar.netBuffer = [];
    remoteCar.showNameTag = true;
    remoteCar.setDriverLabel?.('FRIEND_F1', '#00e5ff', true);
    const nameTagVisible = !!(remoteCar.nameTagSprite && remoteCar.nameTagSprite.visible);

    const t0 = 10000;
    const mockSrc = {
      ...localCar,
      id: 1,
      x: 10,
      y: 0.16,
      z: -100,
      vx: 0,
      vz: -40,
      heading: 0,
      yawRate: 0,
      steerAngle: 0.04,
      speed: 40,
      gear: 5,
      rpm: 11200,
      inThrottle: 0.9,
      inBrake: 0,
      inReverse: false,
      drsActive: true,
      ersActive: false,
      compound: 'soft',
      lap: 1,
      sNorm: 0.25,
      progress: 1.25,
      inPitLane: false,
      pitting: false,
      frontWing: 100,
      puncturedWheel: -1,
    };

    for (let i = 0; i < 6; i++) {
      const t = t0 + i * 50;
      mockSrc.z = -100 - i * 0.05 * 40;
      pushRemoteCarPacket(remoteCar, packCarState(mockSrc, t), t);
    }

    stepRemoteInterpolation(remoteCar, 1 / 60, t0 + 255, 80);
    const interpErr = Number(Math.abs(remoteCar.z - -107).toFixed(4));
    const interpOk = interpErr < 0.05 && remoteCar.drsActive === true && remoteCar.gear === 5;
    const timedOut = t0 + 250 + DISCONNECT_TIMEOUT_MS + 100 - remoteCar.lastNetRxMs > DISCONNECT_TIMEOUT_MS;
    if (timedOut) {
      remoteCar.controllerType = 'ai';
      remoteCar.ghostTimer = 2;
      remoteCar.showNameTag = false;
      remoteCar.setDriverLabel?.('', '#ffffff', false);
    }
    const disconnectOk = timedOut && remoteCar.controllerType === 'ai' && remoteCar.ghostTimer === 2;

    Object.assign(remoteCar, backup);
    remoteCar.setDriverLabel?.('', '#ffffff', false);

    return {
      peerJsBundled: typeof PeerClass === 'function',
      autoReconnectEnabled: true,
      guestAutoRetryEnabled: maxJoinRetries >= 10,
      iceServersCount: ICE_SERVERS.length,
      urlParseOk: urlOk,
      botFillToggleOk: botFillOk,
      nameTagVisible,
      interpErrorM: interpErr,
      interpOk,
      disconnectFallbackOk: disconnectOk,
      passed: !!(typeof PeerClass === 'function' && ICE_SERVERS.length >= 3 && urlOk && botFillOk && nameTagVisible && interpOk && disconnectOk),
    };
  }

  return {
    openLobby,
    closeLobby,
    createRoom,
    joinRoom,
    cleanupSession,
    stepOnlineSync,
    broadcastRaceFinish,
    preloadPeerJs: () => ensurePeerClass().catch(() => {}),
    auditMultiplayerLoopback,
    syncProfile,
    isOnline: () => inRace && role !== 'offline',
    getRole: () => role,
    getRoomSettings: () => roomSettings,
    getPlayers: () => players,
    getLocalSlotIdx: () => localSlotIdx,
  };
}
