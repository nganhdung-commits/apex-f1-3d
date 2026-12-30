import { CAR_SPEC, normDiff } from '../config/constants.js';
import { formatLapTime } from '../race/raceRules.js';

export function createHudUi() {
  const els = {
    speedLines: document.getElementById('speed-lines'),
    pos: document.getElementById('hud-pos'),
    lap: document.getElementById('hud-lap'),
    sectors: [document.getElementById('sec-1'), document.getElementById('sec-2'), document.getElementById('sec-3')],
    lapTime: document.getElementById('hud-laptime'),
    bestLap: document.getElementById('hud-bestlap'),
    delta: document.getElementById('hud-delta'),
    gaps: document.getElementById('hud-gaps'),
    wing: document.getElementById('hud-wing-val'),
    tl: document.getElementById('hud-tl-val'),
    fuel: document.getElementById('fuel-lbl'),
    pitLimBadge: document.getElementById('pit-limiter-badge'),
    penalty: document.getElementById('penalty-badge'),
    blueFlag: document.getElementById('blue-flag-badge'),
    banner: document.getElementById('race-banner'),
    pitEntryBadge: document.getElementById('pit-entry-hud-badge'),
    rpmLeds: document.getElementById('rpm-leds'),
    dashDriver: document.getElementById('dash-driver'),
    tireFills: [
      document.getElementById('tf-0'),
      document.getElementById('tf-1'),
      document.getElementById('tf-2'),
      document.getElementById('tf-3'),
    ],
    tireTemp: document.getElementById('tire-temp-lbl'),
    speed: document.getElementById('speed-display'),
    gear: document.getElementById('gear-display'),
    ersPct: document.getElementById('ers-pct'),
    ersFill: document.getElementById('ers-fill'),
    drsInd: document.getElementById('drs-ind'),
    btnErs: document.getElementById('btn-ers'),
    btnDrs: document.getElementById('btn-drs'),
    btnPitLim: document.getElementById('btn-pitlim'),
    qualiBoard: document.getElementById('quali-board'),
    qbRows: document.getElementById('qb-rows'),
    radar: document.getElementById('proximity-radar'),
    timingTower: document.getElementById('timing-tower'),
    ttHead: document.getElementById('tt-head'),
    ttVsc: document.getElementById('tt-vsc'),
    ttRows: document.getElementById('tt-rows'),
    ttToolbar: document.getElementById('tt-toolbar'),
    ttStatusBadge: document.getElementById('tt-status-badge'),
    ttReadyOverlay: document.getElementById('tt-ready-overlay'),
    btnTower: document.getElementById('btn-tower'),
    itBrk: document.getElementById('it-brk'),
    itThr: document.getElementById('it-thr'),
    itStr: document.getElementById('it-str'),
  };

  const radarCtx = els.radar ? els.radar.getContext('2d') : null;
  const stageEl = document.getElementById('stage');
  let towerManualOverride = null;
  function applyTowerVisibility(visible) {
    if (els.timingTower) els.timingTower.style.display = visible ? 'block' : 'none';
    if (els.btnTower) els.btnTower.classList.toggle('bot-on', visible);
  }
  function isWideViewport() {
    return window.innerWidth >= 1024 && !stageEl?.classList.contains('force-landscape');
  }
  let towerVisible = isWideViewport();
  applyTowerVisibility(towerVisible);
  function syncTowerResponsive() {
    if (towerManualOverride !== null && isWideViewport()) {
      towerVisible = towerManualOverride;
    } else if (!isWideViewport()) {
      towerVisible = false;
      towerManualOverride = null;
    } else {
      towerVisible = true;
    }
    applyTowerVisibility(towerVisible);
  }
  window.addEventListener('resize', syncTowerResponsive);
  window.addEventListener('orientationchange', () => setTimeout(syncTowerResponsive, 60));
  els.ttHead?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    els.timingTower?.classList.toggle('collapsed');
  });
  els.btnTower?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    towerVisible = !towerVisible;
    towerManualOverride = towerVisible;
    applyTowerVisibility(towerVisible);
  });

  const leds = [];
  if (els.rpmLeds) {
    els.rpmLeds.innerHTML = '';
    for (let i = 0; i < 15; i++) {
      const led = document.createElement('div');
      led.className = 'rpm-led';
      els.rpmLeds.appendChild(led);
      leds.push(led);
    }
  }

  // Pooled Timing Tower DOM rows (zero innerHTML churn per frame)
  const MAX_TOWER_ROWS = 8;
  const ttRowPool = [];
  if (els.ttRows) {
    els.ttRows.innerHTML = '';
    for (let i = 0; i < MAX_TOWER_ROWS; i++) {
      const row = document.createElement('div');
      row.className = 'tt-row';
      row.style.display = 'none';
      const posEl = document.createElement('span');
      posEl.className = 'tt-pos';
      const barEl = document.createElement('span');
      barEl.className = 'tt-bar';
      const drvEl = document.createElement('span');
      drvEl.className = 'tt-drv';
      const badgeEl = document.createElement('span');
      badgeEl.className = 'tt-badge';
      badgeEl.style.display = 'none';
      const dotEl = document.createElement('span');
      dotEl.className = 'tt-dot';
      const gapEl = document.createElement('span');
      gapEl.className = 'tt-gap';
      row.append(posEl, barEl, drvEl, badgeEl, dotEl, gapEl);
      els.ttRows.appendChild(row);
      ttRowPool.push({ row, posEl, barEl, drvEl, badgeEl, dotEl, gapEl });
    }
  }

  let bannerTimer = 0;
  let lastHudMs = 0;
  let lastQualiMs = 0;
  let lastTowerMs = 0;
  let lastRadarMs = 0;
  let prevDrsAvail = false;
  let lastSpeedLineOp = -1;
  let lastLitCount = -1;
  let lastDashDriver = '';

  function showBanner(text, duration = 2.2, color = '#ffffff') {
    if (!els.banner) return;
    els.banner.textContent = text;
    els.banner.style.color = color;
    els.banner.style.display = 'block';
    bannerTimer = duration;
  }

  function update(car, raceState, standings, track, dt, nowMs, allCars = null, onDrsReadyBeep = null) {
    if (!car) return;
    const kmh = Math.round(Math.abs(car.speed) * 3.6);

    if (car.drsAvail && !prevDrsAvail && car.controllerType === 'local') {
      onDrsReadyBeep?.();
    }
    prevDrsAvail = !!car.drsAvail;

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0 && els.banner) els.banner.style.display = 'none';
    }

    if (raceState.phase === 'racing' && car.controllerType === 'local') {
      if (car.fuelKg <= 0.001 && !car.limpModeWarned) {
        car.limpModeWarned = true;
        showBanner('HẾT NHIÊN LIỆU — LIMP MODE (MAX 120 KM/H)!', 3.4, '#ff3b30');
      } else if (car.fuelKg < 1.5 && car.fuelKg > 0.001 && !car.lowFuelWarned) {
        car.lowFuelWarned = true;
        showBanner('CẢNH BÁO: LOW FUEL (< 1.5 KG)!', 2.6, '#ff9f0a');
      }
    }

    if (els.speedLines) {
      const inDrone = !!stageEl?.classList.contains('drone-mode');
      const highSpd = !inDrone && !car.inReverse && kmh > 220 ? (kmh - 220) / 130 : 0;
      const boostBoost = !inDrone && !car.inReverse && kmh > 150 && (car.drsActive || car.ersActive) ? 0.16 : 0;
      const op = Math.min(0.5, highSpd * 0.44 + boostBoost);
      if (Math.abs(op - lastSpeedLineOp) >= 0.01) {
        lastSpeedLineOp = op;
        els.speedLines.style.opacity = op.toFixed(2);
      }
    }

    const totalPenalty = car.timePenalty + (car.controllerType === 'local' ? raceState.jumpStartPenalty : 0);
    if (els.penalty) {
      if (totalPenalty > 0) {
        els.penalty.style.display = 'block';
        els.penalty.textContent = `+${totalPenalty.toFixed(1)}s PENALTY`;
      } else {
        els.penalty.style.display = 'none';
      }
    }

    if (els.blueFlag) els.blueFlag.style.display = car.blueFlag ? 'block' : 'none';

    if (els.pitLimBadge) {
      els.pitLimBadge.style.display = car.pitLimiterActive || car.pitSpeedZone ? 'block' : 'none';
      els.pitLimBadge.textContent = car.pitLimiterActive ? 'PIT LIMITER 80 KM/H' : 'VÙNG PIT 80 KM/H';
    }

    if (els.pitEntryBadge) {
      const gantryS = track.pitEntryGantryS != null ? track.pitEntryGantryS : track.pitRange.startS;
      const distM = normDiff(gantryS, car.sNorm) * track.totalLength;
      if (raceState.phase === 'racing' && !car.inPitLane && !car.pitServicedThisLap && !car.finished && distM > 5 && distM <= 180) {
        const avgWear = (car.tireWear[0] + car.tireWear[1] + car.tireWear[2] + car.tireWear[3]) * 0.25;
        const urgent = car.punctured || avgWear < 35 || car.frontWing < 70 || totalPenalty > 0;
        els.pitEntryBadge.style.display = 'block';
        els.pitEntryBadge.classList.toggle('urgent', urgent);
        const pitArrow = (track.pitSide ?? -1) > 0 ? '▶' : '◀';
        els.pitEntryBadge.textContent = urgent
          ? `${pitArrow} BOX NOW! PIT ENTRY (${Math.round(distM)}m)`
          : `${pitArrow} PIT ENTRY (${Math.round(distM)}m)`;
      } else {
        els.pitEntryBadge.style.display = 'none';
      }
    }

    if (els.btnPitLim) els.btnPitLim.classList.toggle('on', car.pitLimiterActive);

    if (nowMs - lastHudMs < 48) return;
    lastHudMs = nowMs;

    if (els.speed) els.speed.textContent = String(kmh);
    if (els.gear) {
      if (car.inReverse) {
        els.gear.textContent = 'R';
        els.gear.style.color = '#ff5252';
      } else {
        els.gear.textContent = kmh < 3 && car.inThrottle < 0.05 ? 'N' : String(car.gear);
        els.gear.style.color = '#ffd600';
      }
    }
    const isTT = raceState.sessionMode === 'timetrial';
    if (els.pos) els.pos.textContent = isTT ? 'TT' : `${car.pos}/${standings.length}`;
    if (els.lap) {
      els.lap.textContent = isTT
        ? `${Math.max(1, car.lap)}/∞`
        : `${Math.max(1, Math.min(car.lap, raceState.totalLaps))}/${raceState.totalLaps}`;
    }
    if (els.ttToolbar) {
      els.ttToolbar.style.display = isTT && raceState.phase === 'racing' ? 'inline-flex' : 'none';
    }
    if (els.ttReadyOverlay) {
      els.ttReadyOverlay.style.display = isTT && raceState.phase === 'racing' && raceState.ttReady ? 'flex' : 'none';
    }
    if (els.ttStatusBadge && isTT) {
      if (car.lap < 1) {
        els.ttStatusBadge.textContent = 'LẤY ĐÀ';
        els.ttStatusBadge.className = 'tt-badge tt-warmup';
      } else if (car.ttLapInvalid) {
        els.ttStatusBadge.textContent = 'HỦY VÒNG';
        els.ttStatusBadge.className = 'tt-badge tt-invalid';
      } else {
        els.ttStatusBadge.textContent = 'HỢP LỆ';
        els.ttStatusBadge.className = 'tt-badge tt-valid';
      }
    }
    if (isTT && els.timingTower) {
      els.timingTower.style.display = 'none';
    }

    for (let i = 0; i < 3; i++) {
      const chip = els.sectors[i];
      if (!chip) continue;
      const sc = car.sectorColors ? car.sectorColors[i] : '';
      chip.className = 'sec-chip' + (sc ? ` ${sc}` : '');
    }

    if (els.lapTime) els.lapTime.textContent = formatLapTime(car.lapTime);
    if (els.bestLap) els.bestLap.textContent = `BEST ${formatLapTime(car.bestLap)}`;

    if (els.dashDriver) {
      const lbl = `${car.driverNumber || car.team?.livery?.num || '01'} ${car.driverCode || car.team?.livery?.code || 'APEX'}`;
      if (lbl !== lastDashDriver) {
        lastDashDriver = lbl;
        els.dashDriver.textContent = lbl;
      }
    }

    if (els.delta) {
      const hasRef = car.refBestLap > 0 || car.bestLap > 0;
      if (hasRef) {
        const sign = car.lapDelta >= 0 ? '+' : '';
        const digits = isTT ? 3 : 2;
        els.delta.textContent = `Δ ${sign}${car.lapDelta.toFixed(digits)}s`;
        els.delta.style.color = car.lapDelta <= 0 ? '#00e676' : '#ff5252';
      } else {
        els.delta.textContent = isTT ? 'Δ --.---s' : 'Δ --.--s';
        els.delta.style.color = '#94a3b8';
      }
    }

    if (els.gaps) {
      if (isTT) {
        els.gaps.textContent = car.refBestLap > 0 ? `GHOST ${formatLapTime(car.refBestLap)}` : 'NO GHOST YET';
      } else if (raceState.phase === 'countdown') {
        els.gaps.textContent = 'LIGHTS WAIT';
      } else if (car.pos === 1) {
        els.gaps.textContent = 'LEADER';
      } else {
        const ahead = standings[car.pos - 2];
        const gapSec = ((ahead ? Math.max(0, ahead.progress - car.progress) : 0) * track.totalLength) / Math.max(Math.abs(car.speed), 45);
        els.gaps.textContent = `GAP +${gapSec.toFixed(2)}s`;
      }
    }

    if (els.wing) {
      els.wing.textContent = `WING ${Math.round(car.frontWing)}%`;
      els.wing.style.color = car.frontWing < 70 ? '#ff5252' : '#e2e8f0';
    }
    if (els.tl) {
      els.tl.textContent = `TL ${car.trackLimits}/3`;
      els.tl.style.color = car.trackLimits >= 2 ? '#ff9f0a' : '#e2e8f0';
    }
    if (els.fuel) {
      if (car.fuelKg <= 0.001) {
        els.fuel.textContent = '0.0kg LIMP';
        els.fuel.style.color = '#ff3b30';
      } else if (car.fuelKg < 1.5) {
        els.fuel.textContent = `${car.fuelKg.toFixed(1)}kg LOW FUEL`;
        els.fuel.style.color = '#ff9f0a';
      } else {
        els.fuel.textContent = `${car.fuelKg.toFixed(1)}kg`;
        els.fuel.style.color = '#e2e8f0';
      }
    }

    const rpmFrac = Math.max(0, Math.min(1, (car.rpm - 5500) / 9000));
    const litCount = Math.round(rpmFrac * leds.length);
    if (litCount !== lastLitCount) {
      lastLitCount = litCount;
      for (let i = 0; i < leds.length; i++) {
        if (i < litCount) {
          leds[i].className = i < 5 ? 'rpm-led lit-g' : i < 10 ? 'rpm-led lit-r' : 'rpm-led lit-b';
        } else {
          leds[i].className = 'rpm-led';
        }
      }
    }

    let avgTemp = 0;
    const comp = CAR_SPEC.compounds[car.compound] || CAR_SPEC.compounds.soft;
    for (let i = 0; i < 4; i++) {
      avgTemp += car.tireTemp[i];
      const fill = els.tireFills[i];
      if (fill) {
        const wear = Math.max(0, Math.min(100, car.tireWear[i]));
        fill.style.height = wear.toFixed(0) + '%';
        fill.style.background = car.puncturedWheel === i || wear < 25 ? '#ff3b30' : wear < 50 ? '#ffd600' : comp.color;
      }
    }
    avgTemp *= 0.25;
    if (els.tireTemp) {
      els.tireTemp.textContent = `${Math.round(avgTemp)}°C ${comp.short}${car.punctured ? '!' : ''}`;
      els.tireTemp.style.color = car.punctured
        ? '#ff3b30'
        : avgTemp >= comp.optLow && avgTemp <= comp.optHigh
          ? '#00e676'
          : avgTemp > comp.optHigh
            ? '#ff5252'
            : '#38bdf8';
    }

    const ersPct = Math.round(car.ers);
    const ersMode = car.ersMode || (car.ersActive ? 'overtake' : 'balanced');
    if (els.ersPct) els.ersPct.textContent = `${ersPct}%`;
    if (els.ersFill) {
      els.ersFill.style.width = `${ersPct}%`;
      els.ersFill.style.background =
        ersMode === 'overtake' && car.ersActive ? '#38bdf8' : ersMode === 'off' ? '#64748b' : '#ffd600';
    }
    if (els.btnErs) {
      els.btnErs.classList.toggle('ers-on', car.ersActive);
      els.btnErs.classList.toggle('ers-balanced', ersMode === 'balanced');
      els.btnErs.classList.toggle('ers-overtake', ersMode === 'overtake');
      els.btnErs.textContent = ersMode === 'overtake' ? 'ERS: OVT' : ersMode === 'off' ? 'ERS: OFF' : 'ERS: BAL';
    }
    if (els.btnDrs) {
      els.btnDrs.classList.toggle('drs-ready', car.drsAvail && !car.drsActive);
      els.btnDrs.classList.toggle('drs-on', car.drsActive);
    }
    if (els.drsInd) {
      els.drsInd.classList.toggle('ready', car.drsAvail && !car.drsActive);
      els.drsInd.classList.toggle('active', car.drsActive);
    }

    if (els.itBrk) els.itBrk.style.width = `${Math.round(Math.max(0, Math.min(1, car.inBrake || 0)) * 100)}%`;
    if (els.itThr) els.itThr.style.width = `${Math.round(Math.max(0, Math.min(1, car.inThrottle || 0)) * 100)}%`;
    if (els.itStr) {
      const st = Math.max(-1, Math.min(1, car.inSteer || 0));
      els.itStr.style.left = `${50 + st * 42}%`;
    }

    if (radarCtx && allCars && nowMs - lastRadarMs > 50) {
      lastRadarMs = nowMs;
      const w = 84;
      const cx = 42;
      const cy = 42;
      radarCtx.clearRect(0, 0, w, w);
      radarCtx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      radarCtx.lineWidth = 1;
      radarCtx.beginPath();
      radarCtx.arc(cx, cy, 36, 0, Math.PI * 2);
      radarCtx.stroke();
      radarCtx.beginPath();
      radarCtx.arc(cx, cy, 18, 0, Math.PI * 2);
      radarCtx.stroke();

      // Player car center chevron
      radarCtx.fillStyle = '#ffffff';
      radarCtx.fillRect(cx - 2.5, cy - 4.5, 5, 9);

      const sinH = Math.sin(car.heading);
      const cosH = Math.cos(car.heading);
      const fwdX = -sinH;
      const fwdZ = -cosH;
      const rightX = cosH;
      const rightZ = -sinH;
      const maxRange = 24;

      for (let i = 0; i < allCars.length; i++) {
        const o = allCars[i];
        if (!o.active || o === car) continue;
        const dx = o.x - car.x;
        const dz = o.z - car.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > maxRange * maxRange) continue;
        const dist = Math.sqrt(d2);
        const relRight = dx * rightX + dz * rightZ;
        const relFwd = dx * fwdX + dz * fwdZ;
        const px = cx + (relRight / maxRange) * 36;
        const py = cy - (relFwd / maxRange) * 36;
        radarCtx.fillStyle = dist < 7 ? '#ff3b30' : dist < 14 ? '#ffd600' : '#38bdf8';
        radarCtx.beginPath();
        radarCtx.arc(px, py, dist < 9 ? 3.5 : 2.8, 0, Math.PI * 2);
        radarCtx.fill();
      }
    }

    if (els.ttVsc) {
      const hasYellow = !!(raceState.yellowSectors && (raceState.yellowSectors[0] || raceState.yellowSectors[1] || raceState.yellowSectors[2]));
      if (raceState.vscActive) {
        els.ttVsc.style.display = 'inline-block';
        els.ttVsc.textContent = 'VSC';
      } else if (hasYellow) {
        els.ttVsc.style.display = 'inline-block';
        els.ttVsc.textContent = 'YEL';
      } else {
        els.ttVsc.style.display = 'none';
      }
    }

    if (towerVisible && ttRowPool.length > 0 && nowMs - lastTowerMs > 250) {
      lastTowerMs = nowMs;
      const leaderProg = standings[0]?.progress || 0;
      const maxRows = window.innerWidth >= 1024 ? 5 : 8;
      const count = Math.min(maxRows, standings.length, ttRowPool.length);
      for (let i = 0; i < ttRowPool.length; i++) {
        const slot = ttRowPool[i];
        if (i >= count) {
          slot.row.style.display = 'none';
          continue;
        }
        const c = standings[i];
        const compCol = (CAR_SPEC.compounds[c.compound] || CAR_SPEC.compounds.soft).color;
        const gapSec =
          i === 0
            ? 'LDR'
            : `+${(((leaderProg - c.progress) * track.totalLength) / Math.max(45, Math.abs(c.speed))).toFixed(1)}s`;
        slot.row.style.display = 'flex';
        slot.row.className = c.controllerType === 'local' ? 'tt-row me' : 'tt-row';
        slot.posEl.textContent = String(i + 1);
        slot.barEl.style.background = c.team.css || '#94a3b8';
        slot.drvEl.textContent = c.controllerType === 'local' ? (c.driverCode || c.team.driver) : c.team.driver;
        if (c.inPitLane || c.pitState !== 'none') {
          slot.badgeEl.style.display = 'inline-block';
          slot.badgeEl.className = 'tt-badge pit';
          slot.badgeEl.textContent = 'PIT';
        } else if (c.drsActive) {
          slot.badgeEl.style.display = 'inline-block';
          slot.badgeEl.className = 'tt-badge drs';
          slot.badgeEl.textContent = 'DRS';
        } else {
          slot.badgeEl.style.display = 'none';
        }
        slot.dotEl.style.background = compCol;
        slot.gapEl.textContent = gapSec;
      }
    }

    if (els.qualiBoard) {
      const showQuali = raceState.sessionMode === 'quali' && raceState.phase === 'racing';
      if (!showQuali) {
        els.qualiBoard.style.display = 'none';
      } else {
        els.qualiBoard.style.display = 'block';
        if (els.qbRows && nowMs - lastQualiMs > 400) {
          lastQualiMs = nowMs;
          let html = '';
          const count = Math.min(5, standings.length);
          for (let i = 0; i < count; i++) {
            const c = standings[i];
            const tStr = c.bestLap > 0 ? formatLapTime(c.bestLap) : '--:--.---';
            html += `<div class="qb-row${c.controllerType === 'local' ? ' me' : ''}"><span>P${i + 1} ${c.team.driver}</span><span>${tStr}</span></div>`;
          }
          els.qbRows.innerHTML = html;
        }
      }
    }
  }

  return { update, showBanner };
}

export function createMfdUi(onSelectCompound, onTogglePitLimiter) {
  const mfdBox = document.getElementById('mfd-box');
  const mfdToggle = document.getElementById('btn-mfd-toggle');
  const btns = Array.from(document.querySelectorAll('.mfd-btn[data-mfd]'));
  const pitLimBtn = document.getElementById('btn-pitlim');

  mfdToggle?.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const collapsed = mfdBox?.classList.toggle('mfd-collapsed');
    mfdToggle.textContent = collapsed ? 'MFD ▾' : 'MFD ▴';
  });

  function selectCompound(compound) {
    btns.forEach((b) => b.classList.toggle('active', b.dataset.mfd === compound));
  }

  btns.forEach((btn) => {
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const comp = btn.dataset.mfd;
      if (comp && CAR_SPEC.compounds[comp]) {
        selectCompound(comp);
        onSelectCompound?.(comp);
        if (mfdBox && !mfdBox.classList.contains('mfd-collapsed')) {
          mfdBox.classList.add('mfd-collapsed');
          if (mfdToggle) mfdToggle.textContent = 'MFD ▾';
        }
      }
    });
  });

  if (pitLimBtn) {
    pitLimBtn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      onTogglePitLimiter?.();
    });
  }

  return { selectCompound };
}
