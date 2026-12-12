import { FACTIONS, LANDMARKS } from '../gameplay/Factions.js';

export class HUD {
  constructor() {
    this.root = document.getElementById('hud');
    this.minimap = document.getElementById('minimap-canvas');
    this.ctx = this.minimap.getContext('2d');

    this.elPlayerName = document.getElementById('hud-player-name');
    this.elFactionName = document.getElementById('hud-faction-name');
    this.elFactionDot = document.getElementById('hud-faction-dot');
    this.elHealthFill = document.getElementById('hud-health-fill');
    this.elHealthText = document.getElementById('hud-health-text');
    this.elMoney = document.getElementById('hud-money');
    this.elRep = document.getElementById('hud-rep');
    this.elSupport = document.getElementById('hud-support');
    this.elClock = document.getElementById('hud-clock');

    this.elMissionTitle = document.getElementById('hud-mission-title');
    this.elMissionObj = document.getElementById('hud-mission-obj');
    this.elMissionDist = document.getElementById('hud-mission-dist');
    this.elMissionTimer = document.getElementById('hud-mission-timer');

    this.elPrompt = document.getElementById('hud-prompt');
    this.elPromptKey = document.getElementById('hud-prompt-key');
    this.elPromptText = document.getElementById('hud-prompt-text');
    this.elToast = document.getElementById('hud-toast');
    this.elZoneName = document.getElementById('hud-zone-name');

    this.elSquad = document.getElementById('hud-squad-pill');
    this.elVehiclePanel = document.getElementById('hud-vehicle-panel');
    this.elVehicleName = document.getElementById('hud-vehicle-name');
    this.elSpeed = document.getElementById('hud-speed');

    this.toastTimer = 0;
  }

  setVisible(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  showToast(text, duration = 3.6) {
    this.elToast.textContent = text;
    this.elToast.classList.remove('hidden');
    this.toastTimer = duration;
  }

  update(dt, state) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.elToast.classList.add('hidden');
      }
    }

    const {
      election,
      player,
      vehicle,
      missionHud,
      prompt,
      clockText,
      zoneName,
      vehicles,
      missionTarget,
    } = state;

    const faction = FACTIONS[election.leaderId];
    this.elPlayerName.textContent = faction.leaderName;
    this.elFactionName.textContent = faction.factionName;
    this.elFactionDot.style.background = faction.primaryHex;

    this.elHealthFill.style.width = `${player.health}%`;
    this.elHealthText.textContent = `HP ${player.health}`;
    this.elMoney.textContent = `${election.money.toFixed(1)}L`;
    this.elRep.textContent = `${election.reputation}`;
    this.elSupport.textContent = `${election.publicSupport}%`;
    this.elClock.textContent = clockText;
    this.elZoneName.textContent = zoneName;
    this.elSquad.innerHTML = `Team Squad: <strong>${Math.max(0, election.recruitedIds.length - 1)}</strong>`;

    // Mission box
    this.elMissionTitle.textContent = missionHud.title;
    this.elMissionObj.textContent = missionHud.objective;
    this.elMissionDist.textContent = missionHud.distanceText;
    if (missionHud.timerText) {
      this.elMissionTimer.textContent = missionHud.timerText;
      this.elMissionTimer.classList.remove('hidden');
    } else {
      this.elMissionTimer.classList.add('hidden');
    }

    // Prompt
    if (prompt) {
      this.elPromptKey.textContent = prompt.key;
      this.elPromptText.textContent = prompt.text;
      this.elPrompt.classList.remove('hidden');
    } else {
      this.elPrompt.classList.add('hidden');
    }

    // Vehicle speedometer
    if (vehicle) {
      this.elVehiclePanel.classList.remove('hidden');
      this.elVehicleName.textContent = vehicle.name;
      this.elSpeed.textContent = `${Math.round(Math.abs(vehicle.speed) * 3.6)}`;
    } else {
      this.elVehiclePanel.classList.add('hidden');
    }

    this._drawMinimap(player, vehicle, vehicles, missionTarget, faction.primaryHex);
  }

  _drawMinimap(player, activeVehicle, vehicles, missionTarget, factionHex) {
    const ctx = this.ctx;
    const w = this.minimap.width;
    const h = this.minimap.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = 0.52; // pixels per meter

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0e1726';
    ctx.fillRect(0, 0, w, h);

    const px = player.position.x;
    const pz = player.position.z;

    const toMap = (wx, wz) => ({
      x: cx + (wx - px) * scale,
      y: cy + (wz - pz) * scale,
    });

    // Lake (Sagar Waters)
    const lakeTL = toMap(-30, -30);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(lakeTL.x, lakeTL.y, 60 * scale, 60 * scale);

    // Road Grid
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 7 * scale * 2;
    const roads = [-120, -40, 40, 120];
    for (const r of roads) {
      const a = toMap(r, -220);
      const b = toMap(r, 220);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const c = toMap(-220, r);
      const d = toMap(220, r);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }

    // Landmarks
    for (const lm of LANDMARKS) {
      const p = toMap(lm.x, lm.z);
      ctx.fillStyle = lm.id === 'gulabi_hq' ? '#ec3b83' : lm.id === 'praja_hq' ? '#2986ff' : '#94a3b8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Parked vehicles
    for (const v of vehicles) {
      if (v === activeVehicle) continue;
      const vp = toMap(v.mesh.position.x, v.mesh.position.z);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(vp.x - 2.2, vp.y - 2.2, 4.4, 4.4);
    }

    // Mission Waypoint
    if (missionTarget) {
      const mp = toMap(missionTarget.x, missionTarget.z);
      const dx = mp.x - cx;
      const dy = mp.y - cy;
      const dist = Math.hypot(dx, dy);
      const maxR = cx - 10;
      const drawX = dist > maxR ? cx + (dx / dist) * maxR : mp.x;
      const drawY = dist > maxR ? cy + (dy / dist) * maxR : mp.y;

      ctx.strokeStyle = '#f5b942';
      ctx.fillStyle = '#f5b942';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(drawX, drawY, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Arrow at center
    const yaw = activeVehicle ? activeVehicle.yaw : player.yaw;
    ctx.save();
    ctx.translate(cx, cy);
    // In Three.js: forward at yaw=0 is +Z (down on map). Rotate canvas accordingly:
    ctx.rotate(-yaw);
    ctx.fillStyle = factionHex;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.lineTo(-5, -5);
    ctx.lineTo(0, -2.5);
    ctx.lineTo(5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
