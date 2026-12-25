import * as THREE from 'three';

const targetPos = new THREE.Vector3();
const targetLook = new THREE.Vector3();
const smoothPos = new THREE.Vector3();
const smoothLook = new THREE.Vector3();

export function createCameraRig(aspect) {
  const camera = new THREE.PerspectiveCamera(64, aspect, 0.08, 5200);
  const modes = ['T-CAM', 'COCKPIT', 'CHASE'];
  let modeIdx = 0;
  let trauma = 0;
  let initialized = false;
  let gLat = 0;
  let gLong = 0;
  let showroomAngle = 0.7;

  function addTrauma(amount) {
    trauma = Math.min(1, trauma + amount);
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

  function update(car, dt, lookBack = false) {
    if (!car) return;
    const sinH = Math.sin(car.renderHeading);
    const cosH = Math.cos(car.renderHeading);
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;
    const speedNorm = Math.min(1, car.speed / 95);

    const targetGLat = Math.max(-1.6, Math.min(1.6, (car.ay || 0) * 0.012));
    const targetGLong = Math.max(-1.2, Math.min(1.2, (car.ax || 0) * 0.008));
    const gBlend = Math.min(1, dt * 8.5);
    gLat += (targetGLat - gLat) * gBlend;
    gLong += (targetGLong - gLong) * gBlend;

    if (lookBack) {
      targetPos.set(car.renderX + fwdX * 0.35, car.renderY + 1.38, car.renderZ + fwdZ * 0.35);
      targetLook.set(car.renderX - fwdX * 22, car.renderY + 0.9, car.renderZ - fwdZ * 22);
    } else if (modeIdx === 0) {
      targetPos.set(
        car.renderX - fwdX * (0.28 + gLong * 0.035) - rightX * (gLat * 0.055),
        car.renderY + 1.15 - gLong * 0.015,
        car.renderZ - fwdZ * (0.28 + gLong * 0.035) - rightZ * (gLat * 0.055)
      );
      targetLook.set(
        car.renderX + fwdX * 22 + rightX * (car.steerAngle * 3.5 + gLat * 0.35),
        car.renderY + 0.72 + gLong * 0.09,
        car.renderZ + fwdZ * 22 + rightZ * (car.steerAngle * 3.5 + gLat * 0.35)
      );
    } else if (modeIdx === 1) {
      // Natural driver eye height showing center Halo pillar + front wheels cleanly (no clipping)
      targetPos.set(
        car.renderX + fwdX * (-0.14 - gLong * 0.045) - rightX * (gLat * 0.04),
        car.renderY + 0.92 - Math.max(0, -gLong) * 0.022 + gLong * 0.01,
        car.renderZ + fwdZ * (-0.14 - gLong * 0.045) - rightZ * (gLat * 0.04)
      );
      targetLook.set(
        car.renderX + fwdX * 26 + rightX * (car.steerAngle * 3.6 + gLat * 0.45),
        car.renderY + 0.76 + gLong * 0.14,
        car.renderZ + fwdZ * 26 + rightZ * (car.steerAngle * 3.6 + gLat * 0.45)
      );
    } else {
      const dist = 5.9 + speedNorm * 1.1;
      targetPos.set(car.renderX - fwdX * dist, car.renderY + 2.15 - gLong * 0.04, car.renderZ - fwdZ * dist);
      targetLook.set(car.renderX + fwdX * 14, car.renderY + 0.95 + gLong * 0.1, car.renderZ + fwdZ * 14);
    }

    if (initialized && !lookBack) {
      if (modeIdx === 2) {
        smoothPos.lerp(targetPos, Math.min(1, dt * 11));
        smoothLook.lerp(targetLook, Math.min(1, dt * 15));
      } else {
        smoothPos.copy(targetPos);
        smoothLook.copy(targetLook);
      }
    } else {
      smoothPos.copy(targetPos);
      smoothLook.copy(targetLook);
      initialized = true;
    }

    if (car.speed > 77.8 && !lookBack) {
      // Subtle floor micro-vibration at 280+ km/h (±0.004m)
      const vibAmp = Math.min(1, (car.speed - 77.8) / 18) * 0.004;
      const t = performance.now() * 0.08;
      smoothPos.y += Math.sin(t) * vibAmp;
      smoothPos.x += Math.cos(t * 1.37) * vibAmp * 0.5;
    }

    if (trauma > 0.001) {
      const shake = trauma * trauma * 0.14;
      smoothPos.x += (Math.random() - 0.5) * shake;
      smoothPos.y += (Math.random() - 0.5) * shake * 0.7;
      trauma = Math.max(0, trauma - dt * 2.4);
    }

    camera.position.copy(smoothPos);
    camera.lookAt(smoothLook);

    const highSpdWarp = car.speed > 77.8 && (car.drsActive || car.ersActive) ? 3.5 : car.drsActive ? 2.5 : 0;
    const desiredFov = (modeIdx === 1 ? 68 : modeIdx === 0 ? 63 : 60) + speedNorm * 11.5 + highSpdWarp;
    if (Math.abs(camera.fov - desiredFov) > 0.05) {
      camera.fov += (desiredFov - camera.fov) * Math.min(1, dt * 7);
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
    const endY = car.renderY + 1.15;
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
      camera.updateProjectionMatrix();
    }
  }

  return { camera, update, updateShowroom, updateCountdownSweep, addTrauma, cycleMode, setMode, getMode, getModeName };
}
