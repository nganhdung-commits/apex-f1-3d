import * as THREE from 'three';

const targetPos = new THREE.Vector3();
const targetLook = new THREE.Vector3();
const smoothPos = new THREE.Vector3();
const smoothLook = new THREE.Vector3();
const _droneTarget = new THREE.Vector3();
const _droneCamPos = new THREE.Vector3();
const _droneStartPos = new THREE.Vector3();
const _droneStartLook = new THREE.Vector3();
const _droneDesiredPos = new THREE.Vector3();
const _droneDesiredLook = new THREE.Vector3();
const _droneFocus = { renderX: 0, renderY: 0, renderZ: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0 };

export function createCameraRig(aspect) {
  const BASE_FAR = 5200;
  const DRONE_FAR = 9500;
  const camera = new THREE.PerspectiveCamera(64, aspect, 0.08, BASE_FAR);
  const modes = ['T-CAM', 'COCKPIT', 'CHASE'];
  let modeIdx = 0;
  let trauma = 0;
  let initialized = false;
  let gLat = 0;
  let gLong = 0;
  let showroomAngle = 0.7;

  // Drone / Free Cam state (strictly separate from racing modes cycle)
  let droneActive = false;
  let savedFar = BASE_FAR;
  let savedFov = 64;
  let droneYaw = 0;
  let dronePitch = 0.56;
  let droneDist = 52;
  let droneEnterT = 1;
  let droneGroundFn = null;
  let droneDefaultY = 0;

  function addTrauma(amount) {
    trauma = Math.min(1, trauma + amount);
  }

  function enterDrone(focusCar, sampleGroundY = null) {
    if (!droneActive) {
      savedFar = camera.far || BASE_FAR;
      savedFov = camera.fov || 64;
      _droneStartPos.copy(camera.position);
      camera.getWorldDirection(_droneStartLook).multiplyScalar(25).add(camera.position);
    }
    droneActive = true;
    droneGroundFn = typeof sampleGroundY === 'function' ? sampleGroundY : null;
    if (camera.far !== DRONE_FAR) {
      camera.far = DRONE_FAR;
      camera.updateProjectionMatrix();
    }
    if (focusCar) {
      const gx = Number.isFinite(focusCar.renderX) ? focusCar.renderX : focusCar.x || 0;
      const gy = Number.isFinite(focusCar.renderY) ? focusCar.renderY : focusCar.y || 0;
      const gz = Number.isFinite(focusCar.renderZ) ? focusCar.renderZ : focusCar.z || 0;
      const h = Number.isFinite(focusCar.renderHeading) ? focusCar.renderHeading : focusCar.heading || 0;
      droneDefaultY = gy;
      _droneTarget.set(gx, gy + 1.2, gz);
      droneYaw = h + Math.PI * 0.18;
      dronePitch = 0.56;
      droneDist = 52;
    }
    droneEnterT = 0;
    syncDroneFocus();
  }

  function centerDrone(focusCar) {
    if (!focusCar) return;
    const gx = Number.isFinite(focusCar.renderX) ? focusCar.renderX : focusCar.x || 0;
    const gy = Number.isFinite(focusCar.renderY) ? focusCar.renderY : focusCar.y || 0;
    const gz = Number.isFinite(focusCar.renderZ) ? focusCar.renderZ : focusCar.z || 0;
    const h = Number.isFinite(focusCar.renderHeading) ? focusCar.renderHeading : focusCar.heading || 0;
    _droneTarget.set(gx, gy + 1.2, gz);
    droneYaw = h + Math.PI * 0.18;
    dronePitch = 0.56;
    droneDist = 52;
    droneEnterT = 0.45;
    syncDroneFocus();
  }

  function exitDrone() {
    if (!droneActive) return;
    droneActive = false;
    droneGroundFn = null;
    if (camera.far !== savedFar) {
      camera.far = savedFar;
    }
    camera.fov = savedFov;
    prevFov = savedFov;
    camera.updateProjectionMatrix();
    initialized = false;
  }

  function isDroneActive() {
    return droneActive;
  }

  function syncDroneFocus() {
    _droneFocus.renderX = _droneTarget.x;
    _droneFocus.renderY = _droneTarget.y;
    _droneFocus.renderZ = _droneTarget.z;
    _droneFocus.x = _droneTarget.x;
    _droneFocus.y = _droneTarget.y;
    _droneFocus.z = _droneTarget.z;
    return _droneFocus;
  }

  function getDroneFocus() {
    return syncDroneFocus();
  }

  function orbitDrone(dYaw, dPitch) {
    droneYaw -= dYaw;
    dronePitch = Math.max(0.06, Math.min(1.48, dronePitch + dPitch));
  }

  function zoomDrone(scaleFactor) {
    const f = Math.max(0.4, Math.min(2.5, scaleFactor || 1));
    droneDist = Math.max(3.5, Math.min(1450, droneDist * f));
  }

  function panDrone(rightAmount, fwdAmount, upAmount = 0) {
    const sinY = Math.sin(droneYaw);
    const cosY = Math.cos(droneYaw);
    // Horizontal forward points from camera toward target: (-sinY, 0, -cosY)
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;
    _droneTarget.x += rightX * rightAmount + fwdX * fwdAmount;
    _droneTarget.z += rightZ * rightAmount + fwdZ * fwdAmount;
    _droneTarget.y += upAmount;
    const minGround = droneGroundFn ? droneGroundFn(_droneTarget.x, _droneTarget.z) : droneDefaultY - 40;
    const safeMinY = Number.isFinite(minGround) ? minGround - 1.5 : -25;
    _droneTarget.y = Math.max(safeMinY, Math.min(720, _droneTarget.y));
  }

  function updateDrone(dt, moveRight = 0, moveFwd = 0, moveUp = 0, fast = false) {
    if (!droneActive) return;
    const safeDt = Math.max(0.001, Math.min(0.08, dt || 0.016));
    if (moveRight !== 0 || moveFwd !== 0 || moveUp !== 0) {
      const speed = Math.max(12, droneDist * 0.72) * (fast ? 2.5 : 1.0);
      panDrone(moveRight * speed * safeDt, moveFwd * speed * safeDt, moveUp * speed * 0.75 * safeDt);
    }

    const cosP = Math.cos(dronePitch);
    const sinP = Math.sin(dronePitch);
    const sinY = Math.sin(droneYaw);
    const cosY = Math.cos(droneYaw);
    _droneDesiredPos.set(
      _droneTarget.x + sinY * cosP * droneDist,
      _droneTarget.y + sinP * droneDist,
      _droneTarget.z + cosY * cosP * droneDist
    );

    const floorY = droneGroundFn ? droneGroundFn(_droneDesiredPos.x, _droneDesiredPos.z) : -35;
    if (Number.isFinite(floorY) && _droneDesiredPos.y < floorY + 1.2) {
      _droneDesiredPos.y = floorY + 1.2;
    }
    _droneDesiredLook.copy(_droneTarget);

    if (droneEnterT < 1) {
      droneEnterT = Math.min(1, droneEnterT + safeDt / 0.55);
      const ease = droneEnterT * droneEnterT * (3 - 2 * droneEnterT);
      _droneCamPos.lerpVectors(_droneStartPos, _droneDesiredPos, ease);
      targetLook.lerpVectors(_droneStartLook, _droneDesiredLook, ease);
      camera.position.copy(_droneCamPos);
      camera.lookAt(targetLook);
    } else {
      const k = 1 - Math.exp(-18 * safeDt);
      camera.position.lerp(_droneDesiredPos, k);
      camera.lookAt(_droneDesiredLook);
    }

    const targetFov = 58;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-7 * safeDt));
      prevFov = camera.fov;
      camera.updateProjectionMatrix();
    }
    syncDroneFocus();
  }

  function updateShowroom(car, dt) {
    if (!car) return;
    showroomAngle += dt * 0.28;
    const rad = 5.9;
    const h = 1.56 + Math.sin(showroomAngle * 0.7) * 0.2;
    const px = car.renderX + Math.sin(car.renderHeading + showroomAngle) * rad;
    const pz = car.renderZ + Math.cos(car.renderHeading + showroomAngle) * rad;
    camera.position.set(px, car.renderY + h, pz);

    // Offset lookAt gently toward camera-right so the car sits in the open left stage beside the Right Dock
    const dx = car.renderX - px;
    const dz = car.renderZ - pz;
    const invLen = 1 / Math.max(0.001, Math.hypot(dx, dz));
    const rightX = -dz * invLen;
    const rightZ = dx * invLen;
    const sideShift = camera.aspect >= 1.2 ? 1.15 : 0.22;
    camera.lookAt(
      car.renderX + rightX * sideShift,
      car.renderY + 0.5,
      car.renderZ + rightZ * sideShift
    );
    if (Math.abs(camera.fov - 50) > 0.1) {
      camera.fov += (50 - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }
  }

  function cycleMode() {
    modeIdx = (modeIdx + 1) % modes.length;
    initialized = false;
    return modes[modeIdx];
  }

  function setMode(idx) {
    modeIdx = ((idx | 0) % modes.length + modes.length) % modes.length;
    initialized = false;
    return modes[modeIdx];
  }

  function getMode() {
    return modeIdx;
  }

  function getModeName() {
    return modes[modeIdx];
  }

  let kerbShakeEnv = 0;
  let shakeTimeSec = 0;
  let prevFov = 64;

  function update(car, dt, lookBack = false) {
    if (!car) return;
    shakeTimeSec += dt;
    const sinH = Math.sin(car.renderHeading);
    const cosH = Math.cos(car.renderHeading);
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;
    const kmh = car.speed * 3.6;
    const speedNorm = Math.min(1, Math.max(0, kmh / 330));

    const targetGLat = Math.max(-1.6, Math.min(1.6, (car.ay || 0) * 0.012));
    const targetGLong = Math.max(-1.2, Math.min(1.2, (car.ax || 0) * 0.008));
    const gBlend = 1 - Math.exp(-8.5 * dt);
    gLat += (targetGLat - gLat) * gBlend;
    gLong += (targetGLong - gLong) * gBlend;

    // G-Force longitudinal offset: braking shifts forward <= 0.06m, accel back <= 0.05m
    const zShift = Math.max(-0.05, Math.min(0.06, -gLong * 0.05));
    const pitchTilt = Math.max(-0.014, Math.min(0.009, gLong * 0.012)); // ~ -0.8° on hard brake
    // Look-to-apex yaw & subtle roll inside cockpit / T-cam
    const apexYawShift = Math.max(-0.061, Math.min(0.061, car.steerAngle * 0.28 + gLat * 0.016)) * 22;
    const cornerRoll = Math.max(-0.021, Math.min(0.021, -gLat * 0.014)); // ~ 0.8°–1.2°

    if (lookBack) {
      targetPos.set(car.renderX + fwdX * 0.35, car.renderY + 1.38, car.renderZ + fwdZ * 0.35);
      targetLook.set(car.renderX - fwdX * 22, car.renderY + 0.9, car.renderZ - fwdZ * 22);
    } else if (modeIdx === 0) {
      // T-CAM: ~1.22m (~0.38m above driver eye), clear view over Halo to nose, front wheels & steering wheel
      targetPos.set(
        car.renderX - fwdX * (0.28 - zShift * 0.6) - rightX * (gLat * 0.05),
        car.renderY + 1.22 - Math.max(0, -gLong) * 0.018,
        car.renderZ - fwdZ * (0.28 - zShift * 0.6) - rightZ * (gLat * 0.05)
      );
      targetLook.set(
        car.renderX + fwdX * 22 + rightX * apexYawShift,
        car.renderY + 0.72 + pitchTilt * 14,
        car.renderZ + fwdZ * 22 + rightZ * apexYawShift
      );
    } else if (modeIdx === 1) {
      // COCKPIT: driver eye height with look-to-apex & G-force pitch/dive
      targetPos.set(
        car.renderX + fwdX * (-0.14 + zShift) - rightX * (gLat * 0.04),
        car.renderY + 0.92 - Math.max(0, -gLong) * 0.024 + gLong * 0.01,
        car.renderZ + fwdZ * (-0.14 + zShift) - rightZ * (gLat * 0.04)
      );
      targetLook.set(
        car.renderX + fwdX * 26 + rightX * (apexYawShift * 1.15),
        car.renderY + 0.76 + pitchTilt * 18,
        car.renderZ + fwdZ * 26 + rightZ * (apexYawShift * 1.15)
      );
    } else {
      const dist = 5.9 + speedNorm * 1.1;
      targetPos.set(car.renderX - fwdX * dist, car.renderY + 2.15 - gLong * 0.04, car.renderZ - fwdZ * dist);
      targetLook.set(car.renderX + fwdX * 14, car.renderY + 0.95 + gLong * 0.1, car.renderZ + fwdZ * 14);
    }

    if (initialized && !lookBack) {
      if (modeIdx === 2) {
        smoothPos.lerp(targetPos, 1 - Math.exp(-11 * dt));
        smoothLook.lerp(targetLook, 1 - Math.exp(-15 * dt));
      } else {
        smoothPos.copy(targetPos);
        smoothLook.copy(targetLook);
      }
    } else {
      smoothPos.copy(targetPos);
      smoothLook.copy(targetLook);
      initialized = true;
    }

    // Deterministic 2-layer micro-shake (NO Math.random)
    let shakeRoll = 0;
    if (!lookBack) {
      // Layer 1: High-speed aero vibration (>140 km/h, 17Hz + 29Hz sine waves, 0.002-0.006m)
      if (kmh > 140) {
        const sFrac = Math.min(1, (kmh - 140) / 180);
        const amp = 0.002 + sFrac * 0.004;
        const w1 = Math.sin(shakeTimeSec * 17 * Math.PI * 2);
        const w2 = Math.sin(shakeTimeSec * 29 * Math.PI * 2 + 1.1);
        smoothPos.y += (w1 * 0.65 + w2 * 0.35) * amp;
        smoothPos.x += Math.sin(shakeTimeSec * 23 * Math.PI * 2) * amp * 0.45;
      }

      // Layer 2: Kerb rumble (Y 0.012-0.025m + roll +-0.6°, freq speedMs * 2.2 Hz, decays in 100ms)
      const targetKerbEnv = car.onCurb ? Math.min(1, car.kerbDepth || 0.7) : 0;
      const kRate = targetKerbEnv > kerbShakeEnv ? 35 : 22; // ~100ms decay off kerb
      kerbShakeEnv += (targetKerbEnv - kerbShakeEnv) * (1 - Math.exp(-kRate * dt));
      if (kerbShakeEnv > 0.01 && car.speed > 4) {
        const kFreq = Math.max(4, car.speed * 2.2);
        const kWave = Math.sin(shakeTimeSec * kFreq * Math.PI * 2);
        const kAmp = 0.012 + Math.min(1, car.speed / 70) * 0.013;
        smoothPos.y += kWave * kAmp * kerbShakeEnv;
        shakeRoll = kWave * 0.0105 * kerbShakeEnv; // ±0.6°
      }
    }

    if (trauma > 0.001) {
      const shake = trauma * trauma * 0.12;
      smoothPos.x += Math.sin(shakeTimeSec * 41 * Math.PI * 2) * shake;
      smoothPos.y += Math.cos(shakeTimeSec * 37 * Math.PI * 2) * shake * 0.7;
      trauma = Math.max(0, trauma - dt * 2.4);
    }

    camera.position.copy(smoothPos);
    camera.lookAt(smoothLook);
    if (!lookBack && (modeIdx === 0 || modeIdx === 1)) {
      camera.rotation.z += cornerRoll + shakeRoll;
    }

    // Comfort-tuned Dynamic FOV (max +8.5° total excursion for zero motion sickness)
    const baseFov = modeIdx === 1 ? 68 : modeIdx === 0 ? 63 : 60;
    const speedFov = 6.2 * Math.pow(speedNorm, 1.35);
    const boostFov = car.drsActive || car.ersActive ? 1.5 : 0;
    const kerbFov = kerbShakeEnv > 0.05 ? kerbShakeEnv * 0.45 : 0;
    const bumpFov = trauma > 0.02 ? Math.min(0.8, trauma * 0.9) : 0;
    const desiredFov = Math.min(baseFov + 8.5, baseFov + speedFov + boostFov + kerbFov + bumpFov);
    camera.fov += (desiredFov - camera.fov) * (1 - Math.exp(-7.5 * dt));
    if (Math.abs(camera.fov - prevFov) > 0.03) {
      prevFov = camera.fov;
      camera.updateProjectionMatrix();
    }
  }

  function updateCountdownSweep(car, elapsedSec, dt) {
    if (!car) return;
    const t = Math.max(0, Math.min(1, elapsedSec / 1.5));
    const ease = t * t * (3 - 2 * t);
    const sinH = Math.sin(car.renderHeading);
    const cosH = Math.cos(car.renderHeading);
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;
    const heroX = car.renderX + fwdX * 5.2 + rightX * 3.8;
    const heroY = car.renderY + 1.85;
    const heroZ = car.renderZ + fwdZ * 5.2 + rightZ * 3.8;
    const endX = car.renderX - fwdX * 0.28;
    const endY = car.renderY + 1.22;
    const endZ = car.renderZ - fwdZ * 0.28;
    camera.position.set(
      heroX + (endX - heroX) * ease,
      heroY + (endY - heroY) * ease,
      heroZ + (endZ - heroZ) * ease
    );
    camera.lookAt(car.renderX + fwdX * (1.2 + ease * 18), car.renderY + 0.72, car.renderZ + fwdZ * (1.2 + ease * 18));
    const fov = 52 + (63 - 52) * ease;
    if (Math.abs(camera.fov - fov) > 0.1) {
      camera.fov = fov;
      prevFov = fov;
      camera.updateProjectionMatrix();
    }
  }

  return {
    camera,
    update,
    updateShowroom,
    updateCountdownSweep,
    addTrauma,
    cycleMode,
    setMode,
    getMode,
    getModeName,
    enterDrone,
    exitDrone,
    centerDrone,
    orbitDrone,
    zoomDrone,
    panDrone,
    updateDrone,
    isDroneActive,
    getDroneFocus,
    getDroneState: () => ({
      active: droneActive,
      yaw: droneYaw,
      pitch: dronePitch,
      dist: droneDist,
      far: camera.far,
      targetX: _droneTarget.x,
      targetY: _droneTarget.y,
      targetZ: _droneTarget.z,
    }),
  };
}
