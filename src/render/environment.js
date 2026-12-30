import * as THREE from 'three';

function createSkyDome() {
  const geo = new THREE.SphereGeometry(2600, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(-0.62, 0.24, -0.74).normalize() },
      uLowCol: { value: new THREE.Color(0.98, 0.74, 0.45) },
      uMidCol: { value: new THREE.Color(0.76, 0.72, 0.68) },
      uZenCol: { value: new THREE.Color(0.2, 0.42, 0.7) },
      uNight: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uLowCol;
      uniform vec3 uMidCol;
      uniform vec3 uZenCol;
      uniform float uNight;
      varying vec3 vDir;
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uLowCol, uMidCol, smoothstep(0.0, 0.18, h));
        col = mix(col, uZenCol, pow(smoothstep(0.08, 0.85, h), 0.72));
        if (dir.y > 0.04) {
          vec2 cuv = dir.xz / (dir.y + 0.22) * 1.35;
          float n = vnoise(cuv * 1.4) * 0.6 + vnoise(cuv * 3.1 + vec2(4.2, 1.7)) * 0.4;
          float cloud = smoothstep(0.56, 0.82, n) * smoothstep(0.04, 0.22, dir.y) * (1.0 - smoothstep(0.55, 0.95, dir.y));
          float sunLit = 0.55 + 0.45 * max(dot(dir, uSunDir), 0.0);
          vec3 dayCloud = mix(vec3(0.84, 0.80, 0.76), vec3(0.96, 0.86, 0.70), sunLit);
          vec3 nightCloud = vec3(0.06, 0.09, 0.16);
          col = mix(col, mix(dayCloud, nightCloud, uNight), cloud * mix(0.46, 0.24, uNight));
        }
        float dayMask = 1.0 - uNight;
        float sunDot = max(dot(dir, uSunDir), 0.0);
        col += vec3(1.0, 0.82, 0.55) * pow(sunDot, 6.0) * 0.26 * dayMask;
        col += vec3(1.0, 0.90, 0.70) * pow(sunDot, 36.0) * 0.58 * dayMask;
        col += vec3(1.0, 0.97, 0.88) * smoothstep(0.9972, 0.9994, sunDot) * 1.5 * dayMask;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(geo, mat);
  skyMesh.frustumCulled = false;

  const starCanvas = document.createElement('canvas');
  starCanvas.width = 32;
  starCanvas.height = 32;
  const sCtx = starCanvas.getContext('2d');
  const sGrad = sCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
  sGrad.addColorStop(0, 'rgba(255,255,255,1.0)');
  sGrad.addColorStop(0.45, 'rgba(215,230,255,0.65)');
  sGrad.addColorStop(1, 'rgba(180,210,255,0.0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 32, 32);

  const starTex = new THREE.CanvasTexture(starCanvas);
  const starCount = 440;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const az = Math.random() * Math.PI * 2;
    const el = 0.16 + Math.pow(Math.random(), 0.72) * (Math.PI * 0.5 - 0.18);
    const r = 2200;
    starPos[i * 3] = Math.cos(el) * Math.cos(az) * r;
    starPos[i * 3 + 1] = Math.sin(el) * r;
    starPos[i * 3 + 2] = Math.cos(el) * Math.sin(az) * r;
    const b = 0.55 + Math.random() * 0.45;
    starCol[i * 3] = b * 0.9;
    starCol[i * 3 + 1] = b * 0.94;
    starCol[i * 3 + 2] = b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));

  const starMat = new THREE.PointsMaterial({
    size: 2.3,
    sizeAttenuation: false,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
  });

  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  starPoints.visible = false;
  skyMesh.add(starPoints);

  return { skyMesh, starPoints };
}

function createRainSystem() {
  const dropCount = 480;
  let activeDrops = 320;
  const positions = new Float32Array(dropCount * 6);
  const drops = [];
  for (let i = 0; i < dropCount; i++) {
    const x = (Math.random() - 0.5) * 64;
    const y = Math.random() * 22;
    const z = (Math.random() - 0.5) * 64;
    const spd = 24 + Math.random() * 10;
    drops.push({ x, y, z, spd });
    const base = i * 6;
    positions[base] = x;
    positions[base + 1] = y;
    positions[base + 2] = z;
    positions[base + 3] = x - 0.12;
    positions[base + 4] = y - 1.15;
    positions[base + 5] = z - 0.12;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setDrawRange(0, activeDrops * 2);
  const mat = new THREE.LineBasicMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;

  function setQuality(quality) {
    activeDrops = quality === 'low' ? 140 : quality === 'med' ? 300 : dropCount;
    geo.setDrawRange(0, activeDrops * 2);
  }

  function updateRain(cx, cy, cz, dt, vx = 0, vz = 0) {
    if (!mesh.visible) return;
    const step = Math.min(0.05, dt || 0.016);
    mesh.position.set(cx, cy, cz);
    const tiltX = Math.max(-1.4, Math.min(1.4, -vx * 0.028)) - 0.12;
    const tiltZ = Math.max(-1.4, Math.min(1.4, -vz * 0.028)) - 0.12;
    for (let i = 0; i < activeDrops; i++) {
      const d = drops[i];
      d.y -= d.spd * step;
      if (d.y < -1) {
        d.y = 21 + Math.random() * 3;
        d.x = (Math.random() - 0.5) * 64;
        d.z = (Math.random() - 0.5) * 64;
      }
      const base = i * 6;
      positions[base] = d.x;
      positions[base + 1] = d.y;
      positions[base + 2] = d.z;
      positions[base + 3] = d.x + tiltX;
      positions[base + 4] = d.y - 1.15;
      positions[base + 5] = d.z + tiltZ;
    }
    geo.attributes.position.needsUpdate = true;
  }

  return { mesh, updateRain, setQuality };
}

export function createEnvironment(scene, renderer, assets) {
  scene.fog = new THREE.FogExp2(0xd9c8b2, 0.00075);
  scene.background = new THREE.Color(0xd9c4a3);
  scene.environment = assets.hdriDay ? assets.hdriDay.envMap : assets.fallbackEnvMap;

  const hemiLight = new THREE.HemisphereLight(0xffeeb0, 0x3b492f, 0.92);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffe3a2, 2.5);
  sunLight.position.set(-42, 46, -48);
  sunLight.castShadow = false;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 185;
  sunLight.shadow.camera.left = -48;
  sunLight.shadow.camera.right = 48;
  sunLight.shadow.camera.top = 48;
  sunLight.shadow.camera.bottom = -48;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.028;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const fillLight = new THREE.DirectionalLight(0x8bb6e8, 0.45);
  fillLight.position.set(120, 58, 130);
  scene.add(fillLight);

  const { skyMesh, starPoints } = createSkyDome();
  scene.add(skyMesh);

  const rain = createRainSystem();
  scene.add(rain.mesh);

  const sunDirUniform = { value: new THREE.Vector3(-0.62, 0.28, -0.74).normalize() };
  let currentTheme = 'sunset';
  let shadowsEnabled = false;
  let shadowMapDim = 1024;
  let baseSunIntensity = 2.85;
  let baseHemiIntensity = 1.05;
  let baseRainVisible = false;
  let tunnelBlend = 0;
  let tunnelExitGlare = 0;
  let prevInTunnel = false;
  let tunnelModActive = false;
  const nightObjects = [];
  let racingLineMat = null;
  const pmremCache = Object.create(null);

  function getThemeEnvMap(theme) {
    if (theme === 'day' && assets.hdriDay?.envMap) return assets.hdriDay.envMap;
    if (theme === 'night' && assets.hdriNight?.envMap) return assets.hdriNight.envMap;
    if (pmremCache[theme]) return pmremCache[theme].tex;
    if (!assets.pmrem) return assets.fallbackEnvMap;

    const envScene = new THREE.Scene();
    const u = skyMesh.material.uniforms;
    const domeGeo = new THREE.SphereGeometry(50, 20, 14);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uSunDir: { value: u.uSunDir.value.clone() },
        uLowCol: { value: u.uLowCol.value.clone() },
        uMidCol: { value: u.uMidCol.value.clone() },
        uZenCol: { value: u.uZenCol.value.clone() },
        uNight: { value: u.uNight.value },
      },
      vertexShader: skyMesh.material.vertexShader,
      fragmentShader: skyMesh.material.fragmentShader,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);

    const sunDiscGeo = new THREE.CircleGeometry(theme === 'sunset' ? 8.5 : 7, 16);
    const sunDiscMat = new THREE.MeshBasicMaterial({
      color: theme === 'night' ? 0x60a5fa : theme === 'sunset' ? 0xffcf7a : theme === 'rain' ? 0xcbd5e1 : 0xfff8dc,
      side: THREE.DoubleSide,
    });
    const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
    sunDisc.position.copy(u.uSunDir.value).multiplyScalar(32);
    sunDisc.lookAt(0, 0, 0);
    envScene.add(sunDisc);

    // Subtle ground bounce matching track asphalt & surrounding landscape per theme
    const gnd = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 100),
      new THREE.MeshBasicMaterial({
        color: theme === 'night' ? 0x0a1120 : theme === 'rain' ? 0x263447 : theme === 'sunset' ? 0x3b352a : 0x2f382d,
        side: THREE.DoubleSide,
      })
    );
    gnd.rotation.x = -Math.PI / 2;
    gnd.position.y = -2;
    envScene.add(gnd);

    const rt = assets.pmrem.fromScene(envScene, 0.035);
    domeGeo.dispose();
    domeMat.dispose();
    sunDiscGeo.dispose();
    sunDiscMat.dispose();
    gnd.geometry.dispose();
    gnd.material.dispose();
    pmremCache[theme] = { tex: rt.texture, rt };
    return rt.texture;
  }

  function disposeEnvCache() {
    for (const key of Object.keys(pmremCache)) {
      pmremCache[key]?.rt?.dispose?.();
      delete pmremCache[key];
    }
  }

  function registerNightObject(obj) {
    nightObjects.push(obj);
  }

  function clearNightObjects() {
    nightObjects.length = 0;
  }

  function setRacingLineMat(mat) {
    racingLineMat = mat;
  }

  function applyTheme(theme, quality) {
    currentTheme = theme;
    const isNight = theme === 'night';
    const isDay = theme === 'day';
    const isRain = theme === 'rain';
    const isSunset = theme === 'sunset';
    const uniforms = skyMesh.material.uniforms;

    if (isNight) {
      uniforms.uSunDir.value.set(-0.2, -0.35, -0.8).normalize();
      uniforms.uLowCol.value.setRGB(0.06, 0.1, 0.2);
      uniforms.uMidCol.value.setRGB(0.03, 0.05, 0.13);
      uniforms.uZenCol.value.setRGB(0.012, 0.022, 0.06);
      uniforms.uNight.value = 1;
      scene.fog = new THREE.FogExp2(0x060b18, 0.00078);
      scene.background = assets.hdriNight ? assets.hdriNight.background : new THREE.Color(0x030612);
      skyMesh.visible = !assets.hdriNight;
      sunLight.color.setHex(0x93c5fd);
      sunLight.intensity = quality === 'low' ? 1.45 : 1.28;
      hemiLight.color.setHex(0x47669e);
      hemiLight.groundColor.setHex(0x111827);
      hemiLight.intensity = quality === 'low' ? 0.72 : 0.56;
      fillLight.intensity = quality === 'low' ? 0.48 : 0.36;
      renderer.toneMappingExposure = 1.18;
    } else if (isRain) {
      uniforms.uSunDir.value.set(-0.35, 0.45, -0.52).normalize();
      uniforms.uLowCol.value.setRGB(0.38, 0.45, 0.54);
      uniforms.uMidCol.value.setRGB(0.25, 0.31, 0.4);
      uniforms.uZenCol.value.setRGB(0.15, 0.2, 0.28);
      uniforms.uNight.value = 0.68;
      scene.fog = new THREE.FogExp2(0x3f4e61, 0.00145);
      scene.background = new THREE.Color(0x334155);
      skyMesh.visible = true;
      sunLight.color.setHex(0xe2e8f0);
      sunLight.intensity = 1.3;
      hemiLight.color.setHex(0xa3b3c6);
      hemiLight.groundColor.setHex(0x1e293b);
      hemiLight.intensity = 0.82;
      fillLight.intensity = 0.38;
      renderer.toneMappingExposure = 1.04;
    } else if (isDay) {
      uniforms.uSunDir.value.set(-0.42, 0.33, -0.84).normalize();
      uniforms.uLowCol.value.setRGB(0.82, 0.93, 1.0);
      uniforms.uMidCol.value.setRGB(0.48, 0.76, 0.98);
      uniforms.uZenCol.value.setRGB(0.16, 0.46, 0.88);
      uniforms.uNight.value = 0;
      scene.fog = new THREE.FogExp2(0xcbe7fa, 0.00034);
      scene.background = assets.hdriDay ? assets.hdriDay.background : new THREE.Color(0x93c5fd);
      skyMesh.visible = !assets.hdriDay;
      sunLight.color.setHex(0xfffdf5);
      sunLight.intensity = 3.15;
      hemiLight.color.setHex(0xe0f2fe);
      hemiLight.groundColor.setHex(0x465836);
      hemiLight.intensity = 1.15;
      fillLight.intensity = 0.58;
      renderer.toneMappingExposure = 1.1;
    } else {
      uniforms.uSunDir.value.set(-0.62, 0.28, -0.74).normalize();
      uniforms.uLowCol.value.setRGB(1.0, 0.78, 0.48);
      uniforms.uMidCol.value.setRGB(0.78, 0.76, 0.74);
      uniforms.uZenCol.value.setRGB(0.24, 0.48, 0.78);
      uniforms.uNight.value = 0;
      scene.fog = new THREE.FogExp2(0xe8cfb0, 0.00044);
      scene.background = assets.hdriDay ? assets.hdriDay.background : new THREE.Color(0xe2ceb2);
      skyMesh.visible = !assets.hdriDay;
      sunLight.color.setHex(0xffebb8);
      sunLight.intensity = 2.85;
      hemiLight.color.setHex(0xfff3c4);
      hemiLight.groundColor.setHex(0x435235);
      hemiLight.intensity = 1.05;
      fillLight.intensity = 0.54;
      renderer.toneMappingExposure = 1.16;
    }

    sunDirUniform.value.copy(uniforms.uSunDir.value);
    scene.environment = getThemeEnvMap(theme);
    starPoints.visible = isNight && !assets.hdriNight;
    rain.mesh.visible = isRain;
    rain.setQuality(quality);

    if (assets.materials.asphalt) {
      assets.materials.asphalt.roughness = isRain ? 0.22 : isNight ? 0.52 : 0.88;
      assets.materials.asphalt.metalness = isRain ? 0.28 : isNight ? 0.12 : 0.05;
      assets.materials.asphalt.envMapIntensity = isRain ? 1.55 : isNight ? 1.18 : 0.82;
      if (assets.materials.asphalt.normalScale) {
        assets.materials.asphalt.normalScale.set(isRain ? 0.48 : 0.68, isRain ? 0.48 : 0.68);
      }
      assets.materials.asphalt.color.setHex(isRain ? 0x94a8bd : 0xffffff);
      assets.materials.asphalt.needsUpdate = true;
    }

    if (assets.materials.grandstand) {
      assets.materials.grandstand.color.setHex(isNight ? 0x3b4252 : isRain ? 0x94a3b8 : 0xffffff);
    }

    if (racingLineMat) {
      racingLineMat.opacity = isNight ? 0.48 : isRain ? 0.65 : 0.82;
    }

    const showLights = isNight || isRain || isSunset;
    for (let i = 0; i < nightObjects.length; i++) {
      const obj = nightObjects[i];
      if (obj.userData?.nightOnly) {
        obj.visible = isNight || isRain;
      } else {
        obj.visible = showLights;
      }
    }

    baseSunIntensity = sunLight.intensity;
    baseHemiIntensity = hemiLight.intensity;
    baseRainVisible = isRain;
  }

  function setQuality(quality) {
    shadowsEnabled = quality !== 'low';
    sunLight.castShadow = shadowsEnabled;
    const nextDim = quality === 'high' ? 2048 : 1024;
    if (nextDim !== shadowMapDim) {
      shadowMapDim = nextDim;
      sunLight.shadow.mapSize.set(nextDim, nextDim);
      sunLight.shadow.map?.dispose?.();
      sunLight.shadow.map = null;
    }
    rain.setQuality(quality);
    applyTheme(currentTheme, quality);
  }

  function update(car, dt = 0.016, inTunnel = false) {
    if (!car) return;
    skyMesh.position.set(car.renderX, 0, car.renderZ);
    rain.updateRain(car.renderX, car.renderY, car.renderZ, dt, car.vx || 0, car.vz || 0);
    if (shadowsEnabled) {
      const texel = 96 / shadowMapDim;
      const sx = Math.round(car.renderX / texel) * texel;
      const sy = Math.round(car.renderY / texel) * texel;
      const sz = Math.round(car.renderZ / texel) * texel;
      sunLight.position.set(sx - 56, sy + 64, sz - 62);
      sunLight.target.position.set(sx, sy, sz);
      sunLight.target.updateMatrixWorld();
    }

    const nowInTunnel = !!inTunnel;
    if (prevInTunnel && !nowInTunnel && (currentTheme === 'day' || currentTheme === 'sunset')) {
      tunnelExitGlare = 1.0;
    }
    prevInTunnel = nowInTunnel;

    const targetTunnel = nowInTunnel ? 1 : 0;
    if (tunnelBlend !== targetTunnel) {
      tunnelBlend += (targetTunnel - tunnelBlend) * Math.min(1, dt * 6);
      if (Math.abs(tunnelBlend - targetTunnel) < 0.001) tunnelBlend = targetTunnel;
    }
    if (tunnelExitGlare > 0) {
      tunnelExitGlare = Math.max(0, tunnelExitGlare - dt / 0.38);
    }

    if (tunnelBlend > 0.001 || tunnelExitGlare > 0.001) {
      const sunFactor = (1 - tunnelBlend * 0.82) * (1 + 0.35 * tunnelExitGlare);
      const hemiFactor = 1 - tunnelBlend * 0.55;
      sunLight.intensity = baseSunIntensity * sunFactor;
      hemiLight.intensity = baseHemiIntensity * hemiFactor;
      if (currentTheme === 'rain') rain.mesh.visible = tunnelBlend < 0.35;
      tunnelModActive = true;
    } else if (tunnelModActive) {
      sunLight.intensity = baseSunIntensity;
      hemiLight.intensity = baseHemiIntensity;
      rain.mesh.visible = baseRainVisible;
      tunnelModActive = false;
    }
  }

  return {
    applyTheme,
    setQuality,
    registerNightObject,
    clearNightObjects,
    setRacingLineMat,
    sunDirUniform,
    update,
    disposeEnvCache,
  };
}
