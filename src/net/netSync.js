const MAX_NET_BUFFER = 14;

export function wrapNetAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export function packCarState(car, nowMs = performance.now()) {
  return {
    playerId: car.playerId || `car_${car.id}`,
    id: car.id,
    t: Math.round(nowMs),
    x: Math.round(car.x * 1000) / 1000,
    y: Math.round(car.y * 1000) / 1000,
    z: Math.round(car.z * 1000) / 1000,
    vx: Math.round(car.vx * 100) / 100,
    vz: Math.round(car.vz * 100) / 100,
    heading: Math.round(wrapNetAngle(car.heading) * 10000) / 10000,
    yawRate: Math.round(car.yawRate * 1000) / 1000,
    steerAngle: Math.round(car.steerAngle * 1000) / 1000,
    speed: Math.round(car.speed * 100) / 100,
    gear: car.gear,
    rpm: Math.round(car.rpm),
    inThrottle: Math.round(car.inThrottle * 100) / 100,
    inBrake: Math.round(car.inBrake * 100) / 100,
    inReverse: !!car.inReverse,
    drsActive: !!car.drsActive,
    ersActive: !!car.ersActive,
    compound: car.compound,
    lap: car.lap,
    sNorm: Math.round(car.sNorm * 100000) / 100000,
    progress: Math.round(car.progress * 100000) / 100000,
    inPitLane: !!car.inPitLane,
    pitting: !!car.pitting,
    frontWing: Math.round(car.frontWing),
    puncturedWheel: car.puncturedWheel ?? -1,
  };
}

export function pushRemoteCarPacket(car, pkt, nowMs = performance.now()) {
  if (!car || !pkt) return;
  if (!car.netBuffer) car.netBuffer = [];
  const snap = {
    t: Number.isFinite(pkt.t) ? pkt.t : nowMs,
    rxAt: nowMs,
    x: Number.isFinite(pkt.x) ? pkt.x : car.x,
    y: Number.isFinite(pkt.y) ? pkt.y : car.y,
    z: Number.isFinite(pkt.z) ? pkt.z : car.z,
    vx: Number.isFinite(pkt.vx) ? pkt.vx : 0,
    vz: Number.isFinite(pkt.vz) ? pkt.vz : 0,
    heading: Number.isFinite(pkt.heading) ? wrapNetAngle(pkt.heading) : car.heading,
    yawRate: Number.isFinite(pkt.yawRate) ? pkt.yawRate : 0,
    steerAngle: Number.isFinite(pkt.steerAngle) ? pkt.steerAngle : 0,
    speed: Number.isFinite(pkt.speed) ? pkt.speed : 0,
    gear: pkt.gear ?? car.gear,
    rpm: pkt.rpm ?? car.rpm,
    inThrottle: pkt.inThrottle ?? 0,
    inBrake: pkt.inBrake ?? 0,
    inReverse: !!pkt.inReverse,
    drsActive: !!pkt.drsActive,
    ersActive: !!pkt.ersActive,
    compound: pkt.compound || car.compound,
    lap: pkt.lap ?? car.lap,
    sNorm: pkt.sNorm ?? car.sNorm,
    progress: pkt.progress ?? car.progress,
    inPitLane: !!pkt.inPitLane,
    pitting: !!pkt.pitting,
    frontWing: pkt.frontWing ?? car.frontWing,
    puncturedWheel: pkt.puncturedWheel ?? -1,
  };

  car.lastNetRxMs = nowMs;
  car.netBuffer.push(snap);
  if (car.netBuffer.length > MAX_NET_BUFFER) car.netBuffer.shift();

  if (snap.compound !== car.compound) {
    car.compound = snap.compound;
    car.setCompoundVisual?.(snap.compound);
  }
  car.gear = snap.gear;
  car.rpm = snap.rpm;
  car.inThrottle = snap.inThrottle;
  car.inBrake = snap.inBrake;
  car.inReverse = snap.inReverse;
  car.drsActive = snap.drsActive;
  car.ersActive = snap.ersActive;
  car.lap = snap.lap;
  car.sNorm = snap.sNorm;
  car.progress = snap.progress;
  car.inPitLane = snap.inPitLane;
  car.pitting = snap.pitting;
  car.frontWing = snap.frontWing;
  car.puncturedWheel = snap.puncturedWheel;
  car.punctured = snap.puncturedWheel >= 0;
}

export function stepRemoteInterpolation(car, dt, nowMs = performance.now(), interpDelayMs = 80) {
  if (!car || !car.netBuffer || car.netBuffer.length === 0) return;
  const renderT = nowMs - interpDelayMs;
  const buf = car.netBuffer;
  let a = buf[0];
  let b = buf[buf.length - 1];
  for (let i = 0; i < buf.length - 1; i++) {
    if (buf[i].rxAt <= renderT && buf[i + 1].rxAt >= renderT) {
      a = buf[i];
      b = buf[i + 1];
      break;
    }
  }

  if (renderT <= buf[0].rxAt) {
    car.x = buf[0].x;
    car.y = buf[0].y;
    car.z = buf[0].z;
    car.heading = buf[0].heading;
    car.yawRate = buf[0].yawRate;
    car.steerAngle = buf[0].steerAngle;
    car.vx = buf[0].vx;
    car.vz = buf[0].vz;
    car.speed = buf[0].speed;
  } else if (renderT >= b.rxAt) {
    const ext = Math.min(0.15, Math.max(0, (renderT - b.rxAt) * 0.001));
    car.x = b.x + b.vx * ext;
    car.y = b.y;
    car.z = b.z + b.vz * ext;
    car.heading = wrapNetAngle(b.heading + (b.yawRate || 0) * ext);
    car.yawRate = b.yawRate;
    car.steerAngle = b.steerAngle;
    car.vx = b.vx;
    car.vz = b.vz;
    car.speed = b.speed;
  } else {
    const span = Math.max(1, b.rxAt - a.rxAt);
    const t = Math.max(0, Math.min(1, (renderT - a.rxAt) / span));
    car.x = a.x + (b.x - a.x) * t;
    car.y = a.y + (b.y - a.y) * t;
    car.z = a.z + (b.z - a.z) * t;
    const dh = wrapNetAngle(b.heading - a.heading);
    car.heading = wrapNetAngle(a.heading + dh * t);
    car.yawRate = a.yawRate + (b.yawRate - a.yawRate) * t;
    car.steerAngle = a.steerAngle + (b.steerAngle - a.steerAngle) * t;
    car.vx = a.vx + (b.vx - a.vx) * t;
    car.vz = a.vz + (b.vz - a.vz) * t;
    car.speed = a.speed + (b.speed - a.speed) * t;
  }

  car.wheelSpin += (car.speed / 0.36) * dt;
  car.renderX = car.x;
  car.renderY = car.y;
  car.renderZ = car.z;
  car.renderHeading = car.heading;
}
