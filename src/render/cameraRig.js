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

  function addTrauma(amount) {
    trauma = Math.min(1, trauma + amount);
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

  function update(car, dt) {
    if (!car) return;
    const sinH = Math.sin(car.renderHeading);
    const cosH = Math.cos(car.renderHeading);
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;
    const speedNorm = Math.min(1, car.speed / 95);

    if (modeIdx === 0) {
      targetPos.set(car.renderX - fwdX * 0.28, car.renderY + 1.15, car.renderZ - fwdZ * 0.28);
      targetLook.set(
        car.renderX + fwdX * 22 + rightX * (car.steerAngle * 3.5),
        car.renderY + 0.72,
        car.renderZ + fwdZ * 22 + rightZ * (car.steerAngle * 3.5)
      );
    } else if (modeIdx === 1) {
      targetPos.set(car.renderX + fwdX * 0.02, car.renderY + 0.84, car.renderZ + fwdZ * 0.02);
      targetLook.set(
        car.renderX + fwdX * 26 + rightX * (car.steerAngle * 3.6),
        car.renderY + 0.76,
        car.renderZ + fwdZ * 26 + rightZ * (car.steerAngle * 3.6)
      );
    } else {
      const dist = 5.9 + speedNorm * 1.1;
      targetPos.set(car.renderX - fwdX * dist, car.renderY + 2.15, car.renderZ - fwdZ * dist);
      targetLook.set(car.renderX + fwdX * 14, car.renderY + 0.95, car.renderZ + fwdZ * 14);
    }

    if (initialized) {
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

    if (trauma > 0.001) {
      const shake = trauma * trauma * 0.14;
      smoothPos.x += (Math.random() - 0.5) * shake;
      smoothPos.y += (Math.random() - 0.5) * shake * 0.7;
      trauma = Math.max(0, trauma - dt * 2.4);
    }

    camera.position.copy(smoothPos);
    camera.lookAt(smoothLook);

    const desiredFov = (modeIdx === 1 ? 68 : modeIdx === 0 ? 63 : 60) + speedNorm * 11 + (car.drsActive ? 2.5 : 0);
    if (Math.abs(camera.fov - desiredFov) > 0.05) {
      camera.fov += (desiredFov - camera.fov) * Math.min(1, dt * 7);
      camera.updateProjectionMatrix();
    }
  }

  return { camera, update, addTrauma, cycleMode, setMode, getMode, getModeName };
}
