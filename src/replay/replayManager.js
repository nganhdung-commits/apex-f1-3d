const REPLAY_DB_NAME = 'apex_f1_replays_v1';
const REPLAY_STORE = 'replays';
const MAX_SAVED_REPLAYS = 15;
const RECORD_STEP_SEC = 0.05;
const FLOATS_PER_CAR = 15;
const MAX_RECORD_FRAMES = 20 * 600;
const COMPOUND_LIST = ['soft', 'medium', 'hard', 'inter', 'wet'];

function openReplayDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(REPLAY_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(REPLAY_STORE)) {
        db.createObjectStore(REPLAY_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function listSavedReplays() {
  try {
    const db = await openReplayDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(REPLAY_STORE, 'readonly').objectStore(REPLAY_STORE).getAll();
      req.onsuccess = () => {
        const items = (req.result || []).map((r) => ({
          id: r.id,
          title: r.title,
          dateIso: r.dateIso,
          trackId: r.trackId,
          trackName: r.trackName,
          theme: r.theme,
          totalLaps: r.totalLaps,
          carCount: r.carCount,
          durationSec: r.durationSec,
          frameCount: r.frameCount,
          localPos: r.localPos,
          bestLapSec: r.bestLapSec,
        }));
        items.sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getReplayById(id) {
  const db = await openReplayDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(REPLAY_STORE, 'readonly').objectStore(REPLAY_STORE).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveReplayRecord(record) {
  const db = await openReplayDb();
  const existing = await listSavedReplays();
  if (existing.length >= MAX_SAVED_REPLAYS) {
    const toDelete = existing.slice(MAX_SAVED_REPLAYS - 1);
    await new Promise((resolve, reject) => {
      const tx = db.transaction(REPLAY_STORE, 'readwrite');
      const store = tx.objectStore(REPLAY_STORE);
      for (const item of toDelete) store.delete(item.id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REPLAY_STORE, 'readwrite');
    tx.objectStore(REPLAY_STORE).put(record);
    tx.oncomplete = () => resolve(record.id);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteReplayById(id) {
  const db = await openReplayDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(REPLAY_STORE, 'readwrite');
    tx.objectStore(REPLAY_STORE).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

function packCarFlags(car) {
  const drs = car.drsActive ? 1 : 0;
  const brk = car.inBrake > 0.15 ? 1 : 0;
  const comp = Math.max(0, COMPOUND_LIST.indexOf(car.compound || 'soft')) & 7;
  const pit = car.inPitLane || car.pitting ? 1 : 0;
  const lap = Math.min(31, Math.max(1, car.lap || 1)) & 31;
  const pos = Math.min(15, Math.max(1, car.pos || 1)) & 15;
  const curb = car.onCurb ? 1 : 0;
  return drs | (brk << 1) | (comp << 2) | (pit << 5) | (lap << 6) | (pos << 11) | (curb << 15);
}

function unpackCarFlags(packed) {
  const v = packed | 0;
  return {
    drsActive: (v & 1) !== 0,
    braking: ((v >> 1) & 1) !== 0,
    compound: COMPOUND_LIST[(v >> 2) & 7] || 'soft',
    inPitLane: ((v >> 5) & 1) !== 0,
    lap: (v >> 6) & 31,
    pos: (v >> 11) & 15,
    onCurb: ((v >> 15) & 1) !== 0,
  };
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function createReplayManager(callbacks) {
  let recording = false;
  let accumDt = 0;
  let recCarCount = 10;
  let recTimes = [];
  let recFrames = [];
  let recMeta = null;
  let lastFinished = null;
  let lastSavedId = null;

  let playing = false;
  let paused = false;
  let playTime = 0;
  let playSpeed = 1;
  let activeReplay = null;
  let followIdx = 0;
  let camMode = 0;
  let hideUi = false;
  const tvAnchor = { x: 0, y: 4, z: 0, valid: false, lastAnchorT: -999 };
  let returnTarget = 'menu';

  let mediaRecorder = null;
  let recChunks = [];
  let isVideoRec = false;
  let videoRecStartMs = 0;
  let videoTimer = null;
  let recStream = null;

  const camLabels = ['T-CAM', 'COCKPIT', 'CHASE', 'TV CAM', 'HELI CAM'];

  function beginAutoRecord() {
    if (playing) return;
    const cars = callbacks.getCars();
    const track = callbacks.getTrack();
    const cfg = callbacks.getConfig();
    recCarCount = Math.min(cars.length, cfg.activeCarCount || cars.length || 10);
    recTimes = [];
    recFrames = [];
    accumDt = 0;
    lastSavedId = null;
    recording = true;
    recMeta = {
      trackId: track.id,
      trackName: track.shortName || track.name,
      theme: cfg.theme || 'day',
      totalLaps: cfg.totalLaps || 5,
      carCount: recCarCount,
      carsMeta: cars.slice(0, recCarCount).map((c) => ({
        name: c.driverName || c.team?.driver || 'AI',
        code: c.team?.code || 'F1',
        num: c.team?.num || '01',
      })),
    };
  }

  function recordTick(dt, elapsed) {
    if (!recording || playing || !recMeta || recFrames.length >= MAX_RECORD_FRAMES) return;
    accumDt += dt;
    if (recFrames.length > 0 && accumDt < RECORD_STEP_SEC) return;
    accumDt = 0;

    const cars = callbacks.getCars();
    const frame = new Float32Array(recCarCount * FLOATS_PER_CAR);
    for (let i = 0; i < recCarCount; i++) {
      const c = cars[i];
      if (!c) continue;
      const off = i * FLOATS_PER_CAR;
      frame[off] = c.x;
      frame[off + 1] = c.y;
      frame[off + 2] = c.z;
      frame[off + 3] = c.heading;
      frame[off + 4] = c.steerAngle || 0;
      frame[off + 5] = c.wheelSpin || 0;
      frame[off + 6] = c.speed || 0;
      frame[off + 7] = c.rpm || 5500;
      frame[off + 8] = packCarFlags(c);
      frame[off + 9] = c.gear || 1;
      frame[off + 10] = c.inThrottle || 0;
      frame[off + 11] = c.inBrake || 0;
      frame[off + 12] = c.ers ?? 100;
      frame[off + 13] = c.pitch || 0;
      frame[off + 14] = c.roll || 0;
    }
    recTimes.push(elapsed);
    recFrames.push(frame);
  }

  function finalizeRecording() {
    if (!recording || !recMeta || recFrames.length < 2) {
      recording = false;
      return lastFinished;
    }
    recording = false;
    const player = callbacks.getCars()[0];
    const frameCount = recFrames.length;
    const packedFrames = new Float32Array(frameCount * recCarCount * FLOATS_PER_CAR);
    for (let i = 0; i < frameCount; i++) {
      packedFrames.set(recFrames[i], i * recCarCount * FLOATS_PER_CAR);
    }
    const times = new Float32Array(recTimes);
    const dur = times[frameCount - 1] - times[0];
    const pos = player?.pos || 1;
    const bestLap = player && Number.isFinite(player.bestLap) && player.bestLap < 9000 ? player.bestLap : 0;

    lastFinished = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${recMeta.trackName} · P${pos}`,
      dateIso: new Date().toISOString(),
      trackId: recMeta.trackId,
      trackName: recMeta.trackName,
      theme: recMeta.theme,
      totalLaps: recMeta.totalLaps,
      carCount: recCarCount,
      floatsPerCar: FLOATS_PER_CAR,
      carsMeta: recMeta.carsMeta,
      durationSec: Math.max(0.1, dur),
      frameCount,
      localPos: pos,
      bestLapSec: bestLap,
      times,
      frames: packedFrames,
    };
    return lastFinished;
  }

  function getLastFinishedReplay() {
    return recording && recFrames.length >= 2 ? finalizeRecording() : lastFinished;
  }

  async function saveCurrentReplay() {
    const rep = getLastFinishedReplay();
    if (!rep) return { ok: false, reason: 'no_replay' };
    if (lastSavedId === rep.id) return { ok: true, id: rep.id, alreadySaved: true };
    try {
      const id = await saveReplayRecord(rep);
      lastSavedId = id;
      return { ok: true, id };
    } catch (err) {
      return { ok: false, reason: err?.message || 'save_failed' };
    }
  }

  function applyFrameAtTime(t) {
    if (!activeReplay) return null;
    const { times, frames, frameCount, carCount } = activeReplay;
    if (!frameCount || frameCount < 1) return null;
    const fpc = activeReplay.floatsPerCar || 9;

    const t0 = times[0];
    const tEnd = times[frameCount - 1];
    const targetT = Math.min(tEnd, Math.max(t0, t0 + t));

    let lo = 0;
    let hi = frameCount - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= targetT) lo = mid;
      else hi = mid;
    }

    const f0 = lo;
    const f1 = Math.min(frameCount - 1, lo + 1);
    const span = Math.max(1e-5, times[f1] - times[f0]);
    const alpha = f0 === f1 ? 0 : Math.min(1, Math.max(0, (targetT - times[f0]) / span));

    const cars = callbacks.getCars();
    const stride = carCount * fpc;
    const base0 = f0 * stride;
    const base1 = f1 * stride;

    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (i >= carCount) {
        c.active = false;
        if (c.mesh) c.mesh.visible = false;
        continue;
      }
      c.active = true;
      if (c.mesh) c.mesh.visible = true;

      const o0 = base0 + i * fpc;
      const o1 = base1 + i * fpc;
      const x = frames[o0] + (frames[o1] - frames[o0]) * alpha;
      const y = frames[o0 + 1] + (frames[o1 + 1] - frames[o0 + 1]) * alpha;
      const z = frames[o0 + 2] + (frames[o1 + 2] - frames[o0 + 2]) * alpha;
      const h = lerpAngle(frames[o0 + 3], frames[o1 + 3], alpha);
      const steer = frames[o0 + 4] + (frames[o1 + 4] - frames[o0 + 4]) * alpha;
      const spin = frames[o0 + 5] + (frames[o1 + 5] - frames[o0 + 5]) * alpha;
      const spd = frames[o0 + 6] + (frames[o1 + 6] - frames[o0 + 6]) * alpha;
      const rpm = frames[o0 + 7] + (frames[o1 + 7] - frames[o0 + 7]) * alpha;
      const flags = unpackCarFlags(frames[o0 + 8]);

      c.x = c.prevX = c.renderX = x;
      c.y = c.prevY = c.renderY = y;
      c.z = c.prevZ = c.renderZ = z;
      c.heading = c.prevHeading = c.renderHeading = h;
      c.steerAngle = steer;
      c.inSteer = 0; // Drive cockpit steering wheel cleanly from recorded steerAngle
      c.inReverse = false;
      c.wheelSpin = spin;
      c.speed = spd;
      c.rpm = rpm;
      c.drsActive = flags.drsActive;
      c.onCurb = flags.onCurb;
      c.inPitLane = flags.inPitLane;
      c.lap = flags.lap;
      c.pos = flags.pos;

      if (fpc >= 15) {
        c.gear = Math.max(1, Math.min(8, Math.round(frames[o0 + 9])));
        c.inThrottle = frames[o0 + 10] + (frames[o1 + 10] - frames[o0 + 10]) * alpha;
        c.inBrake = frames[o0 + 11] + (frames[o1 + 11] - frames[o0 + 11]) * alpha;
        c.ers = frames[o0 + 12] + (frames[o1 + 12] - frames[o0 + 12]) * alpha;
        c.pitch = frames[o0 + 13] + (frames[o1 + 13] - frames[o0 + 13]) * alpha;
        c.roll = frames[o0 + 14] + (frames[o1 + 14] - frames[o0 + 14]) * alpha;
      } else {
        c.inBrake = flags.braking ? 0.8 : 0;
        const estG = Math.max(1, Math.min(8, Math.floor((spd * 3.6) / 42) + 1));
        c.gear = estG;
      }

      if (c.compound !== flags.compound) {
        c.compound = flags.compound;
        c.setCompoundVisual?.(flags.compound);
      }
    }
    return cars[Math.min(followIdx, carCount - 1)] || cars[0];
  }

  function updateReplayCamera(camera, car, dt) {
    if (!car) return false;
    if (camMode === 4) {
      // HELI CAM: sweeping aerial broadcast tracking shot
      const angle = playTime * 0.22;
      const hx = car.renderX + Math.cos(angle) * 26;
      const hz = car.renderZ + Math.sin(angle) * 26;
      const hy = car.renderY + 18;
      camera.position.set(hx, hy, hz);
      camera.lookAt(car.renderX, car.renderY + 0.6, car.renderZ);
      const fov = 50;
      if (Math.abs(camera.fov - fov) > 0.1) {
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-6 * dt));
        camera.updateProjectionMatrix();
      }
      return true;
    }
    if (camMode !== 3) return false;
    const dx = car.renderX - tvAnchor.x;
    const dz = car.renderZ - tvAnchor.z;
    if (!tvAnchor.valid || dx * dx + dz * dz > 75 * 75 || Math.abs(playTime - tvAnchor.lastAnchorT) > 4.2) {
      const fwdX = -Math.sin(car.renderHeading);
      const fwdZ = -Math.cos(car.renderHeading);
      const rightX = Math.cos(car.renderHeading);
      const rightZ = -Math.sin(car.renderHeading);
      const side = Math.floor(playTime / 4) % 2 === 0 ? 1 : -1;
      const lead = Math.max(18, Math.min(48, (car.speed || 30) * 0.72));
      tvAnchor.x = car.renderX + fwdX * lead + rightX * (side * 11.5);
      tvAnchor.y = car.renderY + 4.4;
      tvAnchor.z = car.renderZ + fwdZ * lead + rightZ * (side * 11.5);
      tvAnchor.valid = true;
      tvAnchor.lastAnchorT = playTime;
    }

    camera.position.set(tvAnchor.x, tvAnchor.y, tvAnchor.z);
    camera.lookAt(car.renderX, car.renderY + 0.75, car.renderZ);
    const dist = Math.sqrt(Math.max(1, (car.renderX - tvAnchor.x) ** 2 + (car.renderZ - tvAnchor.z) ** 2));
    const fov = Math.max(24, Math.min(54, 52 - dist * 0.36));
    if (Math.abs(camera.fov - fov) > 0.08) {
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-6 * dt));
      camera.updateProjectionMatrix();
    }
    return true;
  }

  function syncBarUi() {
    const bar = document.getElementById('replay-bar');
    const restoreBtn = document.getElementById('btn-rep-restore-ui');
    if (!bar) return;
    if (!playing) {
      bar.style.display = 'none';
      if (restoreBtn) restoreBtn.style.display = 'none';
      return;
    }
    bar.style.display = hideUi ? 'none' : 'flex';
    if (restoreBtn) restoreBtn.style.display = hideUi ? 'block' : 'none';

    const dur = activeReplay?.durationSec || 1;
    const timeline = document.getElementById('rep-timeline');
    if (timeline) {
      timeline.max = String(dur.toFixed(2));
      timeline.value = String(playTime.toFixed(2));
    }
    const timeEl = document.getElementById('rep-time');
    if (timeEl) timeEl.textContent = `${formatClock(playTime)} / ${formatClock(dur)}`;
    const playBtn = document.getElementById('btn-rep-play');
    if (playBtn) playBtn.textContent = paused ? '▶' : '⏸';
    const spdBtn = document.getElementById('btn-rep-speed');
    if (spdBtn) spdBtn.textContent = `${playSpeed}×`;
    const camBtn = document.getElementById('btn-rep-cam');
    if (camBtn) camBtn.textContent = camLabels[camMode] || 'T-CAM';

    const carLabel = document.getElementById('rep-car-label');
    if (carLabel && activeReplay) {
      const meta = activeReplay.carsMeta?.[followIdx];
      const c = callbacks.getCars()[followIdx];
      const kmh = Math.round((c?.speed || 0) * 3.6);
      const pos = c?.pos || followIdx + 1;
      const lap = c?.lap || 1;
      carLabel.textContent = `P${pos} · ${meta?.num || '01'} ${meta?.code || 'F1'} · L${lap} · ${kmh} km/h`;
    }

    const recBtn = document.getElementById('btn-rep-rec');
    if (recBtn) {
      recBtn.classList.toggle('recording', isVideoRec);
      if (isVideoRec) {
        const sec = Math.floor((Date.now() - videoRecStartMs) / 1000);
        recBtn.textContent = `⏹ ${formatClock(sec)}`;
      } else {
        recBtn.textContent = '⏺ QUAY VIDEO';
      }
    }
  }

  function startPlayback(rep, backTo = 'menu') {
    if (!rep || !rep.frameCount || rep.frameCount < 2) return false;
    if (!(rep.times instanceof Float32Array)) rep.times = new Float32Array(rep.times);
    if (!(rep.frames instanceof Float32Array)) rep.frames = new Float32Array(rep.frames);

    const track = callbacks.getTrack();
    if (track && rep.trackId && track.id !== rep.trackId) {
      callbacks.onSwitchTrack?.(rep.trackId);
    }

    activeReplay = rep;
    returnTarget = backTo;
    playing = true;
    paused = false;
    playTime = 0;
    playSpeed = 1;
    followIdx = 0;
    camMode = 2;
    hideUi = false;
    tvAnchor.valid = false;
    callbacks.onSyncCameraMode?.(2);

    const hud = document.getElementById('hud');
    if (hud) hud.style.display = 'none';
    const menu = document.getElementById('menu-overlay');
    if (menu) menu.style.display = 'none';
    const res = document.getElementById('results-overlay');
    if (res) res.style.display = 'none';
    const gal = document.getElementById('replay-gallery-overlay');
    if (gal) gal.style.display = 'none';

    applyFrameAtTime(0);
    syncBarUi();
    return true;
  }

  function stopPlayback() {
    if (isVideoRec) stopVideoRecording();
    playing = false;
    paused = false;
    hideUi = false;
    activeReplay = null;
    const bar = document.getElementById('replay-bar');
    if (bar) bar.style.display = 'none';
    const restoreBtn = document.getElementById('btn-rep-restore-ui');
    if (restoreBtn) restoreBtn.style.display = 'none';
    const hud = document.getElementById('hud');
    if (hud) hud.style.display = '';
    if (returnTarget === 'results') callbacks.onShowResults?.();
    else callbacks.onShowMenu?.();
  }

  function stepPlayback(dt) {
    if (!playing || !activeReplay) return null;
    if (!paused) {
      playTime += dt * playSpeed;
      if (playTime >= activeReplay.durationSec) {
        playTime = activeReplay.durationSec;
        paused = true;
        if (isVideoRec) stopVideoRecording();
      }
    }
    const car = applyFrameAtTime(playTime);
    syncBarUi();
    return car;
  }

  function pickPreferredMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const mimes = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    for (const m of mimes) {
      try {
        if (MediaRecorder.isTypeSupported(m)) return m;
      } catch {}
    }
    return '';
  }

  function showToast(msg) {
    const el = document.getElementById('rep-toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(el._tid);
    el._tid = setTimeout(() => {
      el.style.display = 'none';
    }, 2800);
  }

  function startVideoRecording() {
    if (isVideoRec) return false;
    const canvas = callbacks.getRendererCanvas?.();
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      showToast('Trình duyệt không hỗ trợ quay trực tiếp — hãy dùng Quay màn hình iPhone.');
      return false;
    }
    try {
      const tracks = [...canvas.captureStream(30).getVideoTracks()];
      const aStream = callbacks.getAudio?.()?.getRecordStream?.();
      if (aStream) {
        for (const t of aStream.getAudioTracks()) tracks.push(t);
      }
      recStream = new MediaStream(tracks);
      const mime = pickPreferredMime();
      const opts = mime ? { mimeType: mime, videoBitsPerSecond: 3500000 } : { videoBitsPerSecond: 3500000 };
      recChunks = [];
      mediaRecorder = new MediaRecorder(recStream, opts);
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
      };
      mediaRecorder.onstop = async () => {
        const finalMime = mediaRecorder?.mimeType || mime || 'video/webm';
        const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(recChunks, { type: finalMime });
        recChunks = [];
        if (recStream) {
          recStream.getTracks().forEach((t) => t.stop());
          recStream = null;
        }
        const filename = `apex_f1_replay_${Date.now()}.${ext}`;
        if (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') && navigator.share && typeof File !== 'undefined') {
          try {
            const file = new File([blob], filename, { type: finalMime });
            if (!navigator.canShare || navigator.canShare({ files: [file] })) {
              await navigator.share({ files: [file], title: 'APEX F1 3D Replay' });
              showToast('Đã mở bảng chia sẻ video!');
              return;
            }
          } catch {}
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        showToast(`Đã tải video ${filename}`);
      };
      mediaRecorder.start(400);
      isVideoRec = true;
      videoRecStartMs = Date.now();
      clearInterval(videoTimer);
      videoTimer = setInterval(() => syncBarUi(), 500);
      if (paused) paused = false;
      syncBarUi();
      showToast('Đang quay highlight (30 FPS)...');
      return true;
    } catch (err) {
      showToast('Không thể bắt đầu quay: ' + (err?.message || 'lỗi trình duyệt'));
      return false;
    }
  }

  function stopVideoRecording() {
    if (!isVideoRec) return;
    isVideoRec = false;
    clearInterval(videoTimer);
    videoTimer = null;
    try {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
    } catch {}
    syncBarUi();
  }

  async function openGallery() {
    const overlay = document.getElementById('replay-gallery-overlay');
    const listEl = document.getElementById('replay-gallery-list');
    if (!overlay || !listEl) return;
    overlay.style.display = 'flex';
    listEl.innerHTML = '<div class="rep-empty">Đang tải danh sách ván đua...</div>';
    const items = await listSavedReplays();
    if (!items.length) {
      listEl.innerHTML =
        '<div class="rep-empty">Chưa có ván đua nào được lưu.<br>Hãy đua xong 1 chặng và bấm <b>💾 LƯU VÁN ĐUA</b> ở màn hình kết quả!</div>';
      return;
    }
    listEl.innerHTML = '';
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'rep-item';
      const dateStr = item.dateIso
        ? new Date(item.dateIso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
        : '';
      const bestStr = item.bestLapSec > 0 ? ` · Best ${formatClock(item.bestLapSec)}` : '';
      row.innerHTML = `
        <div class="rep-item-info">
          <div class="rep-item-title">${item.title || item.trackName}</div>
          <div class="rep-item-sub">${dateStr} · ${formatClock(item.durationSec)} · ${item.totalLaps} Lap${bestStr}</div>
        </div>
        <div class="rep-item-actions">
          <button class="rep-btn-play" type="button">▶ XEM</button>
          <button class="rep-btn-del" type="button">🗑</button>
        </div>
      `;
      row.querySelector('.rep-btn-play').addEventListener('click', async () => {
        const full = await getReplayById(item.id);
        if (full) startPlayback(full, 'menu');
      });
      row.querySelector('.rep-btn-del').addEventListener('click', async () => {
        await deleteReplayById(item.id);
        openGallery();
      });
      listEl.appendChild(row);
    }
  }

  function bindUi() {
    document.getElementById('btn-open-replays')?.addEventListener('click', () => openGallery());
    document.getElementById('btn-close-replays')?.addEventListener('click', () => {
      const gal = document.getElementById('replay-gallery-overlay');
      if (gal) gal.style.display = 'none';
    });
    document.getElementById('btn-res-replay')?.addEventListener('click', () => {
      const rep = getLastFinishedReplay();
      if (rep) startPlayback(rep, 'results');
    });
    document.getElementById('btn-res-save-replay')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      const res = await saveCurrentReplay();
      if (res.ok && btn) {
        btn.textContent = '✓ ĐÃ LƯU';
        btn.disabled = true;
      }
    });
    document.getElementById('btn-rep-play')?.addEventListener('click', () => {
      if (!playing) return;
      if (playTime >= (activeReplay?.durationSec || 0)) playTime = 0;
      paused = !paused;
      syncBarUi();
    });
    document.getElementById('btn-rep-rew')?.addEventListener('click', () => {
      if (!playing) return;
      playTime = Math.max(0, playTime - 5);
      tvAnchor.valid = false;
      applyFrameAtTime(playTime);
      syncBarUi();
    });
    document.getElementById('btn-rep-fwd')?.addEventListener('click', () => {
      if (!playing || !activeReplay) return;
      playTime = Math.min(activeReplay.durationSec, playTime + 5);
      tvAnchor.valid = false;
      applyFrameAtTime(playTime);
      syncBarUi();
    });
    document.getElementById('btn-rep-speed')?.addEventListener('click', () => {
      const speeds = [0.5, 1, 2];
      playSpeed = speeds[(speeds.indexOf(playSpeed) + 1) % speeds.length];
      syncBarUi();
    });
    document.getElementById('btn-rep-cam')?.addEventListener('click', () => {
      camMode = (camMode + 1) % camLabels.length;
      tvAnchor.valid = false;
      if (camMode < 3) callbacks.onSyncCameraMode?.(camMode);
      syncBarUi();
    });
    document.getElementById('btn-rep-prev-car')?.addEventListener('click', () => {
      if (!activeReplay) return;
      followIdx = (followIdx - 1 + activeReplay.carCount) % activeReplay.carCount;
      tvAnchor.valid = false;
      syncBarUi();
    });
    document.getElementById('btn-rep-next-car')?.addEventListener('click', () => {
      if (!activeReplay) return;
      followIdx = (followIdx + 1) % activeReplay.carCount;
      tvAnchor.valid = false;
      syncBarUi();
    });
    document.getElementById('rep-timeline')?.addEventListener('input', (ev) => {
      if (!playing || !activeReplay) return;
      playTime = Math.min(activeReplay.durationSec, Math.max(0, Number(ev.target.value) || 0));
      tvAnchor.valid = false;
      applyFrameAtTime(playTime);
      syncBarUi();
    });
    document.getElementById('btn-rep-hide-ui')?.addEventListener('click', () => {
      hideUi = true;
      syncBarUi();
    });
    document.getElementById('btn-rep-restore-ui')?.addEventListener('click', () => {
      hideUi = false;
      syncBarUi();
    });
    document.getElementById('btn-rep-rec')?.addEventListener('click', () => {
      if (isVideoRec) stopVideoRecording();
      else startVideoRecording();
    });
    document.getElementById('btn-rep-exit')?.addEventListener('click', () => stopPlayback());
  }

  function resetResultsSaveButton() {
    const saveBtn = document.getElementById('btn-res-save-replay');
    const playBtn = document.getElementById('btn-res-replay');
    const hasRec = !!((recording && recFrames.length >= 2) || lastFinished);
    if (playBtn) playBtn.style.display = hasRec ? '' : 'none';
    if (saveBtn) {
      saveBtn.style.display = hasRec ? '' : 'none';
      saveBtn.textContent = '💾 LƯU VÁN ĐUA';
      saveBtn.disabled = false;
    }
  }

  return {
    bindUi,
    beginAutoRecord,
    recordTick,
    finalizeRecording,
    getLastFinishedReplay,
    saveCurrentReplay,
    startPlayback,
    stopPlayback,
    stepPlayback,
    updateReplayCamera,
    openGallery,
    resetResultsSaveButton,
    startVideoRecording,
    stopVideoRecording,
    isPlaying: () => playing,
    isRecording: () => recording,
    isVideoRecording: () => isVideoRec,
    getCamMode: () => camMode,
    getFollowCar: () => {
      const cars = callbacks.getCars();
      return cars[Math.min(followIdx, Math.max(0, cars.length - 1))] || cars[0];
    },
    getDebugState: () => ({
      recording,
      recordedFrames: recFrames.length,
      hasLastFinished: !!lastFinished,
      playing,
      paused,
      playTime: Number(playTime.toFixed(2)),
      playSpeed,
      camMode: camLabels[camMode],
      followIdx,
      isVideoRecording: isVideoRec,
      mediaRecorderSupported: typeof MediaRecorder !== 'undefined',
      preferredMime: pickPreferredMime(),
    }),
  };
}
