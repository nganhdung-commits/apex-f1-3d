export function createDiagPanel() {
  const panelEl = document.getElementById('diag-panel');
  const fpsTag = document.getElementById('fps-tag');
  const fields = {
    status: document.getElementById('diag-status'),
    fps: document.getElementById('d-fps'),
    ms: document.getElementById('d-ms'),
    low: document.getElementById('d-low'),
    dpr: document.getElementById('d-dpr'),
    peak: document.getElementById('d-peak'),
    calls: document.getElementById('d-calls'),
    latg: document.getElementById('d-latg'),
    brkg: document.getElementById('d-brkg'),
    slip: document.getElementById('d-slip'),
    nan: document.getElementById('d-nan'),
  };

  const winSize = 120;
  const frameTimes = new Float32Array(winSize);
  const sortedTimes = new Float32Array(winSize);
  let cursor = 0;
  let filled = 0;
  let visible = false;
  let lastUpdateMs = 0;

  const data = {
    fps: 0,
    frameMs: 16.67,
    dpr: 1,
    low1: 0,
    drawCalls: 0,
    peakKmh: 0,
    maxLatG: 0,
    maxBrkG: 0,
    slipDeg: 0,
    nanFixes: 0,
  };

  function resetStats() {
    data.peakKmh = 0;
    data.maxLatG = 0;
    data.maxBrkG = 0;
    data.slipDeg = 0;
    data.nanFixes = 0;
  }

  function toggle() {
    visible = !visible;
    if (panelEl) panelEl.style.display = visible ? 'block' : 'none';
    return visible;
  }

  function recordFrame(dtSec, renderer, nowMs, currentDpr = 0) {
    const ms = Math.max(0.5, Math.min(2000, dtSec * 1000));
    frameTimes[cursor] = ms;
    cursor = (cursor + 1) % winSize;
    if (filled < winSize) filled++;
    if (nowMs - lastUpdateMs < 250) return;
    lastUpdateMs = nowMs;

    let sum = 0;
    for (let i = 0; i < filled; i++) {
      sum += frameTimes[i];
      sortedTimes[i] = frameTimes[i];
    }
    const avgMs = sum / Math.max(1, filled);
    data.frameMs = avgMs;
    data.fps = 1000 / Math.max(0.5, avgMs);
    if (currentDpr > 0) data.dpr = currentDpr;

    for (let i = 1; i < filled; i++) {
      const key = sortedTimes[i];
      let j = i - 1;
      while (j >= 0 && sortedTimes[j] > key) {
        sortedTimes[j + 1] = sortedTimes[j];
        j--;
      }
      sortedTimes[j + 1] = key;
    }

    const p99Idx = Math.min(filled - 1, Math.floor(filled * 0.99));
    data.low1 = 1000 / Math.max(0.5, sortedTimes[p99Idx]);
    data.drawCalls = renderer?.info?.render?.calls ?? 0;

    if (fpsTag) {
      fpsTag.textContent = `${data.fps.toFixed(0)} FPS • ${data.frameMs.toFixed(1)}ms • ${data.dpr.toFixed(2)}x`;
    }
    if (!visible) return;

    if (fields.fps) fields.fps.textContent = data.fps.toFixed(1);
    if (fields.ms) fields.ms.textContent = `${data.frameMs.toFixed(1)}ms`;
    if (fields.low) fields.low.textContent = data.low1.toFixed(1);
    if (fields.dpr) fields.dpr.textContent = `${data.dpr.toFixed(2)}x`;
    if (fields.peak) fields.peak.textContent = `${Math.round(data.peakKmh)} km/h`;
    if (fields.calls) {
      fields.calls.textContent = String(data.drawCalls);
      fields.calls.style.color = data.drawCalls <= 120 ? '#00e676' : '#ff9f0a';
    }
    if (fields.latg) fields.latg.textContent = `${data.maxLatG.toFixed(1)}G`;
    if (fields.brkg) fields.brkg.textContent = `${data.maxBrkG.toFixed(1)}G`;
    if (fields.slip) fields.slip.textContent = `${data.slipDeg.toFixed(1)}°`;
    if (fields.nan) {
      fields.nan.textContent = String(data.nanFixes);
      fields.nan.style.color = data.nanFixes === 0 ? '#00e676' : '#ff3b30';
    }
    if (fields.status) {
      const stable = data.nanFixes === 0 && data.drawCalls <= 120;
      fields.status.textContent = stable ? 'STABLE' : 'WARN';
      fields.status.style.color = stable ? '#00e676' : '#ffd600';
    }
  }

  return { data, toggle, resetStats, recordFrame };
}
