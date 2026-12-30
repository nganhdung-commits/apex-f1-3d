export function createMinimap(initialTrack) {
  const canvas = document.getElementById('minimap');
  if (!canvas) {
    return {
      update() {},
      rebuild() {},
    };
  }

  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const pad = 10;

  let toX = (x) => x;
  let toY = (z) => z;

  const offscreen = document.createElement('canvas');
  offscreen.width = w;
  offscreen.height = h;
  const offCtx = offscreen.getContext('2d');

  function rebuild(track) {
    const { minX, maxX, minZ, maxZ } = track.bounds;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const ox = (w - spanX * scale) * 0.5;
    const oy = (h - spanZ * scale) * 0.5;

    toX = (x) => ox + (x - minX) * scale;
    toY = (z) => oy + (z - minZ) * scale;

    offCtx.clearRect(0, 0, w, h);
    offCtx.lineCap = 'round';
    offCtx.lineJoin = 'round';
    offCtx.beginPath();
    const step = Math.max(2, Math.floor(track.samples / 260));
    for (let i = 0; i < track.samples; i += step) {
      const p = track.points[i];
      if (i === 0) offCtx.moveTo(toX(p.x), toY(p.z));
      else offCtx.lineTo(toX(p.x), toY(p.z));
    }
    offCtx.closePath();
    offCtx.strokeStyle = 'rgba(255,255,255,0.38)';
    offCtx.lineWidth = 4.2;
    offCtx.stroke();

    if (track.pitPoints && track.pitPoints.length > 1) {
      offCtx.beginPath();
      for (let i = 0; i < track.pitPoints.length; i++) {
        const p = track.pitPoints[i];
        if (i === 0) offCtx.moveTo(toX(p.x), toY(p.z));
        else offCtx.lineTo(toX(p.x), toY(p.z));
      }
      offCtx.strokeStyle = 'rgba(0,229,255,0.65)';
      offCtx.lineWidth = 2;
      offCtx.stroke();
    }

    offCtx.strokeStyle = '#00e676';
    offCtx.lineWidth = 2.8;
    const zones = track.drsZones || [];
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const sIdx = Math.floor((z.startS ?? 0) * track.samples) % track.samples;
      let eIdx = Math.floor((z.endS ?? 0) * track.samples) % track.samples;
      if (eIdx < sIdx) eIdx += track.samples;
      offCtx.beginPath();
      for (let k = sIdx; k <= eIdx; k += step) {
        const p = track.points[k % track.samples];
        if (k === sIdx) offCtx.moveTo(toX(p.x), toY(p.z));
        else offCtx.lineTo(toX(p.x), toY(p.z));
      }
      offCtx.stroke();
    }

    if (track.pitBoxPt) {
      offCtx.fillStyle = '#00e5ff';
      offCtx.fillRect(toX(track.pitBoxPt.x) - 2, toY(track.pitBoxPt.z) - 2, 4, 4);
    }
    const startPt = track.points[0];
    offCtx.fillStyle = '#ffffff';
    offCtx.fillRect(toX(startPt.x) - 2.5, toY(startPt.z) - 2.5, 5, 5);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(offscreen, 0, 0);
  }

  rebuild(initialTrack);
  let lastDrawMs = 0;

  function update(cars, nowMs) {
    if (nowMs - lastDrawMs < 65) return;
    lastDrawMs = nowMs;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(offscreen, 0, 0);
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i];
      if (!c.active) continue;
      const cx = toX(c.renderX);
      const cy = toY(c.renderZ);
      const isLocal = c.controllerType === 'local';
      const isRemote = !!c.isRemoteHuman;
      ctx.beginPath();
      ctx.arc(cx, cy, isLocal ? 4 : isRemote ? 3.4 : 2.3, 0, Math.PI * 2);
      ctx.fillStyle = isLocal ? '#ff2a2a' : '#' + c.team.color.toString(16).padStart(6, '0');
      ctx.fill();
      if (isLocal || isRemote) {
        ctx.strokeStyle = isLocal ? '#ffffff' : '#00e5ff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  return { update, rebuild };
}
