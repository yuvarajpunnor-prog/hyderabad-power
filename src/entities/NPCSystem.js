import * as THREE from 'three';
import { buildCharacterRig, animateCharacterRig } from './CharacterModels.js';
import { FACTIONS } from '../gameplay/Factions.js';

export class NPCSystem {
  constructor(engine, audio) {
    this.engine = engine;
    this.audio = audio;
    this.pedestrians = [];
    this.supporters = [];
    this.interactables = [];
    this.followers = [];
    this.time = 0;
  }

  spawnAll(leaderId) {
    this.clear();
    const faction = FACTIONS[leaderId];
    const rival = FACTIONS[leaderId === 'kcr' ? 'revanth' : 'kcr'];

    // 1. Wandering Realistic Pedestrians along sidewalks & plazas
    const shirtPalette = [0x38bdf8, 0xfbbf24, 0x34d399, 0xf472b6, 0xa78bfa, 0xf87171, 0xf8fafc, 0x0f766e];
    const pedRoutes = [
      { ax: -34, az: -25, bx: -34, bz: 25 },   // Tank Bund Promenade
      { ax: -20, az: 52, bx: 20, bz: 52 },     // QuadMinar North Walk
      { ax: -22, az: 105, bx: 22, bz: 105 },   // QuadMinar South Bazaar
      { ax: 48, az: -25, bx: 48, bz: 25 },     // Secretariat Front Walk
      { ax: 132, az: -60, bx: 132, bz: 10 },   // CyberSpire Sidewalk
      { ax: -95, az: -65, bx: -65, bz: -65 },  // Lakeside Park Path
      { ax: -65, az: -95, bx: -65, bz: -65 },  // Park East Path
      { ax: -52, az: -15, bx: -52, bz: 25 },   // Gulabi Sector Walk
      { ax: 52, az: 55, bx: 52, bz: 95 },      // Praja Sector Walk
    ];

    pedRoutes.forEach((r, idx) => {
      for (let k = 0; k < 2; k++) {
        const isFemale = (idx + k) % 3 === 1;
        const rig = buildCharacterRig('citizen', {
          female: isFemale,
          shirtColor: shirtPalette[(idx + k) % shirtPalette.length],
          pantsColor: k % 2 === 0 ? 0x1e293b : 0x334155,
          keepBeard: !isFemale && idx % 2 === 0,
        });
        const t = k * 0.5 + 0.15;
        const x = THREE.MathUtils.lerp(r.ax, r.bx, t);
        const z = THREE.MathUtils.lerp(r.az, r.bz, t);
        rig.root.position.set(x, 0, z);
        this.engine.scene.add(rig.root);

        this.pedestrians.push({
          rig,
          route: r,
          t,
          dir: k === 0 ? 1 : -1,
          speed: 1.85 + (idx % 3) * 0.35,
          scaredTimer: 0,
          scareDir: new THREE.Vector3(),
        });
      }
    });

    // 2. Rally Supporters at Parade Ground (0, -80) & HQ entrances
    const addSupporter = (x, z, color, withFlag = true, female = false) => {
      const rig = buildCharacterRig('supporter', {
        female,
        factionColor: color,
        withFlag,
        shirtColor: 0xf8fafc,
      });
      rig.root.position.set(x, 0, z);
      rig.root.rotation.y = Math.atan2(-x, -95 - z);
      this.engine.scene.add(rig.root);
      this.supporters.push({
        rig,
        baseX: x,
        baseZ: z,
        phase: Math.random() * Math.PI * 2,
      });
    };

    for (let i = 0; i < 10; i++) {
      const rx = -14 + (i % 5) * 7 + (Math.random() - 0.5) * 2;
      const rz = -86 + Math.floor(i / 5) * 6;
      addSupporter(rx, rz, i % 2 === 0 ? faction.primaryColor : 0xf5b942, true, i % 4 === 2);
    }

    // Supporters outside Player HQ
    const hqFrontX = faction.hqPos.x + (faction.hqPos.x < 0 ? 19 : -19);
    for (let i = -1; i <= 1; i++) {
      addSupporter(hqFrontX, faction.hqPos.z + i * 4, faction.primaryColor, true, i === 0);
    }

    // 3. Interactive NPCs (Campaign Manager, Advisors, Rival Leader & Spokesperson, Bazaar Rep)
    const mgrDef = faction.teamMembers[0];
    const hqSpawnX = faction.spawnPos.x;
    const hqSpawnZ = faction.spawnPos.z;

    this._addInteractable({
      id: 'campaign_manager',
      type: 'advisor',
      name: `${mgrDef.name} (${mgrDef.role})`,
      badge: `${faction.factionName.toUpperCase()} HQ`,
      x: hqSpawnX - (hqSpawnX < 0 ? 2.5 : -2.5),
      z: hqSpawnZ - 2.5,
      yaw: hqSpawnX < 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      shirtColor: faction.primaryColor,
      interactType: 'hq_manager',
    });

    const advDef = faction.teamMembers[1];
    this._addInteractable({
      id: advDef.id,
      type: 'advisor',
      female: leaderId === 'kcr', // Dr. Madhavi
      name: `${advDef.name} (${advDef.role})`,
      badge: 'RECRUITABLE ADVISOR',
      x: hqSpawnX - (hqSpawnX < 0 ? 5.5 : -5.5),
      z: hqSpawnZ + 3,
      yaw: hqSpawnX < 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      shirtColor: 0x334155,
      interactType: 'recruit',
      memberId: advDef.id,
    });

    const secDef = faction.teamMembers[2];
    this._addInteractable({
      id: secDef.id,
      type: 'security',
      name: `${secDef.name} (${secDef.role})`,
      badge: 'RECRUITABLE SECURITY',
      x: hqSpawnX - (hqSpawnX < 0 ? 3 : -3),
      z: hqSpawnZ + 9,
      yaw: hqSpawnX < 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      shirtColor: 0x0f172a,
      interactType: 'recruit',
      memberId: secDef.id,
    });

    // Rival Leader physically in the world at Secretariat Debate Stage!
    this._addInteractable({
      id: 'rival_debater',
      type: rival.id,
      name: `${rival.leaderName} (${rival.factionName})`,
      badge: `${rival.factionName.toUpperCase()} RIVAL LEADER`,
      x: 56,
      z: -3,
      yaw: -Math.PI * 0.5,
      shirtColor: rival.primaryColor,
      interactType: 'debate',
    });

    // Old City Citizen Representative near QuadMinar (12, 65)
    this._addInteractable({
      id: 'bazaar_rep',
      type: 'citizen',
      name: 'Irfan Bhai (Bazaar Trader)',
      badge: 'LOCAL CITIZEN',
      x: 12,
      z: 65,
      yaw: Math.PI,
      shirtColor: 0xf59e0b,
      keepBeard: true,
      interactType: 'chat',
      quote: 'Arre Boss! Fix the signals near QuadMinar and give us extra chai stalls—my whole lane will vote for you!',
    });
  }

  _addInteractable(cfg) {
    const rig = buildCharacterRig(cfg.type, {
      shirtColor: cfg.shirtColor,
      female: cfg.female,
      keepBeard: cfg.keepBeard,
    });
    rig.root.position.set(cfg.x, 0, cfg.z);
    rig.root.rotation.y = cfg.yaw || 0;

    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({
        color: 0xf5b942,
        emissive: 0xf5b942,
        emissiveIntensity: 0.7,
        roughness: 0.25,
      })
    );
    marker.position.set(0, 2.25, 0);
    rig.root.add(marker);

    this.engine.scene.add(rig.root);
    this.interactables.push({ ...cfg, rig, marker });
  }

  spawnFollower(memberDef, factionColor, nearPos) {
    if (this.followers.some((f) => f.memberId === memberDef.id)) return;
    const isSec = memberDef.role.toLowerCase().includes('security') || memberDef.role.toLowerCase().includes('escort');
    const isFemale = memberDef.name.toLowerCase().includes('swathi') || memberDef.name.toLowerCase().includes('madhavi');
    const rig = buildCharacterRig(isSec ? 'security' : 'supporter', {
      female: isFemale,
      factionColor,
      withFlag: !isSec,
    });
    const angle = this.followers.length * 1.4;
    rig.root.position.set(nearPos.x + Math.cos(angle) * 2.2, 0, nearPos.z + Math.sin(angle) * 2.2);
    this.engine.scene.add(rig.root);
    this.followers.push({
      memberId: memberDef.id,
      rig,
      offsetAngle: angle,
    });
  }

  findNearestInteractable(pos, maxDist = 4.2) {
    let best = null;
    let bestD = maxDist;
    for (const npc of this.interactables) {
      const d = Math.hypot(npc.rig.root.position.x - pos.x, npc.rig.root.position.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = npc;
      }
    }
    return best;
  }

  triggerHonkReaction(hornPos, onReact) {
    let reacted = false;
    for (const p of this.pedestrians) {
      const pos = p.rig.root.position;
      const d = pos.distanceTo(hornPos);
      if (d < 13) {
        p.scaredTimer = 1.6;
        p.scareDir.subVectors(pos, hornPos).setY(0).normalize();
        reacted = true;
      }
    }
    if (reacted && onReact) {
      onReact('Pedestrians jumped aside at your campaign horn!');
    }
  }

  update(dt, playerPos, playerSpeed, isInVehicle, onReactToast) {
    this.time += dt;

    // Update pedestrians (with distance LOD on skinning animation)
    for (const p of this.pedestrians) {
      const pos = p.rig.root.position;
      const distPlayer = pos.distanceTo(playerPos);

      if (distPlayer < 2.2 && (playerSpeed > 7 || isInVehicle) && p.scaredTimer <= 0) {
        p.scaredTimer = 1.5;
        p.scareDir.subVectors(pos, playerPos).setY(0).normalize();
        if (onReactToast && Math.random() < 0.35) {
          onReactToast('Citizen: "Whoa! Easy there, Netaji!"');
        }
      }

      if (p.scaredTimer > 0) {
        p.scaredTimer -= dt;
        pos.x += p.scareDir.x * 4.8 * dt;
        pos.z += p.scareDir.z * 4.8 * dt;
        p.rig.root.rotation.y = Math.atan2(p.scareDir.x, p.scareDir.z);
        if (distPlayer < 130) animateCharacterRig(p.rig, 7.2, true, false, this.time, dt);
      } else {
        const r = p.route;
        const len = Math.max(1, Math.hypot(r.bx - r.ax, r.bz - r.az));
        p.t += (p.speed / len) * p.dir * dt;
        if (p.t >= 1) { p.t = 1; p.dir = -1; }
        if (p.t <= 0) { p.t = 0; p.dir = 1; }

        const nx = THREE.MathUtils.lerp(r.ax, r.bx, p.t);
        const nz = THREE.MathUtils.lerp(r.az, r.bz, p.t);
        const dx = nx - pos.x;
        const dz = nz - pos.z;
        pos.set(nx, 0, nz);
        if (Math.hypot(dx, dz) > 0.001) {
          p.rig.root.rotation.y = Math.atan2(dx, dz);
        }
        if (distPlayer < 130) animateCharacterRig(p.rig, p.speed, true, false, this.time, dt);
      }
    }

    // Update cheering supporters (distance LOD)
    for (const s of this.supporters) {
      if (s.rig.root.position.distanceTo(playerPos) < 120) {
        animateCharacterRig(s.rig, 0, true, true, this.time + s.phase, dt);
      }
    }

    // Spin interactable quest markers & idle animate
    for (const npc of this.interactables) {
      npc.marker.rotation.y += dt * 2.4;
      npc.marker.position.y = 2.25 + Math.sin(this.time * 3) * 0.1;
      if (npc.rig.root.position.distanceTo(playerPos) < 130) {
        animateCharacterRig(npc.rig, 0, true, false, this.time, dt);
      }
    }

    // Recruited squad followers follow player
    this.followers.forEach((f, idx) => {
      const fPos = f.rig.root.position;
      if (isInVehicle) {
        f.rig.root.visible = false;
        fPos.set(playerPos.x, 0, playerPos.z);
        return;
      }
      f.rig.root.visible = true;
      const targetX = playerPos.x - Math.cos(idx * 1.3) * 2.4;
      const targetZ = playerPos.z - Math.sin(idx * 1.3) * 2.4;
      const dx = targetX - fPos.x;
      const dz = targetZ - fPos.z;
      const d = Math.hypot(dx, dz);

      if (d > 1.4) {
        const spd = d > 6 ? 8.2 : 4.2;
        fPos.x += (dx / d) * spd * dt;
        fPos.z += (dz / d) * spd * dt;
        f.rig.root.rotation.y = Math.atan2(dx, dz);
        animateCharacterRig(f.rig, spd, true, false, this.time + idx, dt);
      } else {
        animateCharacterRig(f.rig, 0, true, false, this.time + idx, dt);
      }
    });
  }

  clear() {
    for (const p of this.pedestrians) this.engine.scene.remove(p.rig.root);
    for (const s of this.supporters) this.engine.scene.remove(s.rig.root);
    for (const n of this.interactables) this.engine.scene.remove(n.rig.root);
    for (const f of this.followers) this.engine.scene.remove(f.rig.root);
    this.pedestrians = [];
    this.supporters = [];
    this.interactables = [];
    this.followers = [];
  }
}
