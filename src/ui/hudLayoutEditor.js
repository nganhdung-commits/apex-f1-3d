const isMobileDevice = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches;
const HUD_LAYOUT_KEY = isMobileDevice ? 'apex_f1_hud_layout_mobile_v1' : 'apex_f1_hud_layout_desktop_v1';
const EDITABLE_ITEMS = [
  { id: 'controls-left', label: 'Cụm Lái (Trượt / Nút)' },
  { id: 'pedal-row', label: 'Chân Ga & Phanh' },
  { id: 'boost-row', label: 'Nút ERS & DRS' },
  { id: 'hud-dash', label: 'Đồng hồ Tốc độ' },
  { id: 'minimap-wrap', label: 'Bản đồ (Minimap)' },
  { id: 'proximity-radar', label: 'Radar Xe Gần' },
  { id: 'input-telemetry', label: 'Thanh Ga/Phanh/Lái' },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function loadSavedLayout() {
  try {
    const raw = localStorage.getItem(HUD_LAYOUT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLayout(layout) {
  try {
    localStorage.setItem(HUD_LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // Ignore storage quota errors
  }
}

export function createHudLayoutEditor(stageEl, { onOpen, onClose } = {}) {
  const editBar = document.getElementById('hud-edit-bar');
  const selectedEl = document.getElementById('hud-edit-selected');
  const scaleInput = document.getElementById('hud-edit-scale');
  const scaleValEl = document.getElementById('hud-edit-scale-val');
  const btnReset = document.getElementById('btn-hud-edit-reset');
  const btnDone = document.getElementById('btn-hud-edit-done');

  let layout = loadSavedLayout();
  let editing = false;
  let selectedId = null;
  let dragState = null;

  function getTransform(id) {
    const entry = layout[id];
    return {
      dx: Number.isFinite(entry?.dx) ? entry.dx : 0,
      dy: Number.isFinite(entry?.dy) ? entry.dy : 0,
      scale: Number.isFinite(entry?.scale) ? clamp(entry.scale, 0.7, 1.35) : 1,
    };
  }

  function applyTransform(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const entry = layout[id];
    if (!entry || (entry.dx === 0 && entry.dy === 0 && entry.scale === 1)) {
      el.style.translate = '';
      el.style.scale = '';
    } else {
      el.style.translate = `${Math.round(entry.dx)}px ${Math.round(entry.dy)}px`;
      el.style.scale = String(Number(entry.scale.toFixed(2)));
    }
  }

  function applySavedLayout() {
    for (const item of EDITABLE_ITEMS) applyTransform(item.id);
  }

  function selectItem(id) {
    selectedId = id;
    for (const item of EDITABLE_ITEMS) {
      const el = document.getElementById(item.id);
      if (el) el.classList.toggle('hud-selected', item.id === id);
    }
    const meta = EDITABLE_ITEMS.find((item) => item.id === id);
    if (selectedEl) {
      selectedEl.textContent = meta ? `Đang chọn: ${meta.label}` : 'Chạm & kéo nút để di chuyển';
    }
    if (scaleInput && scaleValEl) {
      const tf = id ? getTransform(id) : { scale: 1 };
      const pct = Math.round(tf.scale * 100);
      scaleInput.value = String(pct);
      scaleInput.disabled = !id;
      scaleValEl.textContent = `${pct}%`;
    }
  }

  function open() {
    if (editing) return;
    editing = true;
    if (stageEl) stageEl.classList.add('hud-editing');
    const hud = document.getElementById('hud');
    if (hud) hud.style.display = 'block';
    for (const item of EDITABLE_ITEMS) {
      const el = document.getElementById(item.id);
      if (el) el.classList.add('hud-editable');
    }
    if (editBar) editBar.style.display = 'flex';
    selectItem('pedal-row');
    onOpen?.();
  }

  function close() {
    if (!editing) return;
    editing = false;
    dragState = null;
    if (stageEl) stageEl.classList.remove('hud-editing');
    for (const item of EDITABLE_ITEMS) {
      const el = document.getElementById(item.id);
      if (el) el.classList.remove('hud-editable', 'hud-selected');
    }
    if (editBar) editBar.style.display = 'none';
    saveLayout(layout);
    onClose?.();
  }

  function resetAll() {
    layout = {};
    try {
      localStorage.removeItem(HUD_LAYOUT_KEY);
    } catch {
      // Ignore
    }
    applySavedLayout();
    selectItem(selectedId || 'pedal-row');
  }

  scaleInput?.addEventListener('input', () => {
    if (!selectedId) return;
    const pct = clamp(Number(scaleInput.value) || 100, 70, 135);
    const tf = getTransform(selectedId);
    tf.scale = pct / 100;
    layout[selectedId] = tf;
    applyTransform(selectedId);
    if (scaleValEl) scaleValEl.textContent = `${pct}%`;
    saveLayout(layout);
  });

  btnReset?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    resetAll();
  });

  btnDone?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    close();
  });

  function findEditableId(target) {
    let cur = target;
    while (cur && cur !== stageEl) {
      if (cur.id && EDITABLE_ITEMS.some((item) => item.id === cur.id)) return cur.id;
      cur = cur.parentElement;
    }
    return null;
  }

  if (stageEl) {
    stageEl.addEventListener(
      'pointerdown',
      (ev) => {
        if (!editing || (editBar && editBar.contains(ev.target))) return;
        const id = findEditableId(ev.target);
        if (!id) return;
        ev.preventDefault();
        ev.stopPropagation();
        selectItem(id);
        const tf = getTransform(id);
        dragState = {
          id,
          pointerId: ev.pointerId,
          startClientX: ev.clientX,
          startClientY: ev.clientY,
          startDx: tf.dx,
          startDy: tf.dy,
          scale: tf.scale,
        };
        try {
          stageEl.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore
        }
      },
      true
    );

    stageEl.addEventListener(
      'pointermove',
      (ev) => {
        if (!editing || !dragState || ev.pointerId !== dragState.pointerId) return;
        ev.preventDefault();
        ev.stopPropagation();
        const rawDx = ev.clientX - dragState.startClientX;
        const rawDy = ev.clientY - dragState.startClientY;
        const isForceLand = stageEl.classList.contains('force-landscape');
        const dx = isForceLand ? rawDy : rawDx;
        const dy = isForceLand ? -rawDx : rawDy;
        const maxDx = Math.max(220, Math.round((stageEl.clientWidth || 700) * 0.55));
        const maxDy = Math.max(160, Math.round((stageEl.clientHeight || 390) * 0.65));
        layout[dragState.id] = {
          dx: clamp(dragState.startDx + dx, -maxDx, maxDx),
          dy: clamp(dragState.startDy + dy, -maxDy, maxDy),
          scale: dragState.scale,
        };
        applyTransform(dragState.id);
      },
      true
    );

    const endDrag = (ev) => {
      if (!dragState || ev.pointerId !== dragState.pointerId) return;
      ev.preventDefault();
      ev.stopPropagation();
      dragState = null;
      saveLayout(layout);
    };
    stageEl.addEventListener('pointerup', endDrag, true);
    stageEl.addEventListener('pointercancel', endDrag, true);
  }

  applySavedLayout();
  return { open, close, resetAll, applySavedLayout, isEditing: () => editing };
}
