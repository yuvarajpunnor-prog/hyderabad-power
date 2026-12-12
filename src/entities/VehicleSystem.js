import * as THREE from 'three';
import { sharedAssets } from '../core/ModelLoader.js';

function applyCarMaterials(root, primaryColor, accentColor, type) {
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    metalness: type === 'ferrari' || type === 'sedan' ? 0.55 : 0.28,
    roughness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.15,
    roughness: 0.06,
    transparent: true,
    opacity: 0.62,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 2.1,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    if (!obj.material) return;
    const matName = (obj.material.name || '').toLowerCase();
    const nodeName = (obj.name || '').toLowerCase();

    if (
      matName === 'paint' ||
      matName === 'paintd' ||
      matName === 'body_color' ||
      (type === 'bus' && matName === 'azure')
    ) {
      obj.material = paintMat;
    } else if (type === 'auto' && matName === 'teal') {
      obj.material = new THREE.MeshPhysicalMaterial({
        color: 0x16a34a,
        metalness: 0.2,
        roughness: 0.35,
        clearcoat: 0.5,
      });
    } else if (type === 'auto' && matName === 'saffron') {
      obj.material = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    } else if (matName === 'accent' && accentColor !== undefined) {
      obj.material = new THREE.MeshStandardMaterial({
        color: accentColor,
        roughness: 0.35,
        metalness: 0.25,
      });
    } else if (matName.includes('glass')) {
      obj.material = glassMat;
    } else if (matName === 'lightwhite' || matName === 'light' || nodeName === 'lights') {
      obj.material = headlightMat;
    } else if (matName === 'lightred' || matName === 'taillight_glass' || nodeName === 'lights_red') {
      obj.material = taillightMat;
    } else if (matName === 'alloy' || matName === 'metal_chrome' || matName === 'chrome') {
      obj.material = new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.85, roughness: 0.18 });
    }
  });
}

function attachCampaignKit(root, accentColor, isBus = false) {
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.38,
    metalness: 0.2,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    metalness: 0.8,
    roughness: 0.22,
  });

  // Roof PA Speaker Rack
  const rack = new THREE.Group();
  rack.position.set(0, isBus ? 3.12 : 1.84, isBus ? 0.6 : -0.2);

  const bar = new THREE.Mesh(new THREE.BoxGeometry(isBus ? 1.5 : 1.05, 0.08, 0.22), metalMat);
  rack.add(bar);

  for (const sx of [-0.36, 0.36]) {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 0.34, 12), accentMat);
    horn.rotation.x = Math.PI * 0.5;
    horn.position.set(sx, 0.14, 0.06);
    horn.castShadow = true;
    rack.add(horn);
  }
  root.add(rack);

  // Front Hood/Roof Party Flag
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8), metalMat);
  pole.position.set(isBus ? -0.95 : -0.65, isBus ? 3.35 : 1.48, isBus ? 3.5 : 1.78);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.26, 0.42), accentMat);
  flag.position.set(pole.position.x, pole.position.y + 0.22, pole.position.z - 0.21);
  root.add(pole, flag);
}

export function buildVehicleMesh(type = 'fortuner', primaryColor = 0xffffff, accentColor = 0xf5b942, isCampaign = false) {
  const loader = sharedAssets.loader;
  const root = new THREE.Group();
  const wheels = [];
  const frontWheelSteerNodes = [];
  let steeringWheel = null;

  const modelKeyMap = {
    fortuner: 'suv',
    suv: 'suv_touring',
    jeep: 'jeep_4x4',
    sedan: 'sedan',
    ferrari: 'ferrari',
    bus: 'bus',
    auto: 'auto_rickshaw',
    motorcycle: 'motorcycle',
  };

  const key = modelKeyMap[type] || 'suv';
  const glbScene = loader?.cloneStatic(key);

  if (glbScene) {
    if (type === 'ferrari') {
      // Ferrari GLB faces -Z in Three.js examples; rotate PI to align +Z forward
      glbScene.rotation.y = Math.PI;
    } else if (type === 'bus') {
      glbScene.scale.setScalar(0.86);
    }

    applyCarMaterials(glbScene, primaryColor, accentColor, type);
    root.add(glbScene);

    // Collect wheel nodes for rolling & front steering
    glbScene.traverse((obj) => {
      const n = (obj.name || '').toLowerCase();
      if (n === 'steering' || n === 'steering_wheel' || n === 'handlebars') {
        steeringWheel = obj;
      }
      // Match wheel parent groups (avoid matching inner sub-meshes twice)
      if (
        n === 'wheel-front-right' ||
        n === 'wheel-front-left' ||
        n === 'wheel-rear-right' ||
        n === 'wheel-rear-left' ||
        n === 'wheel-front-l' ||
        n === 'wheel-front-r' ||
        n === 'wheel-rear-l' ||
        n === 'wheel-rear-r' ||
        n === 'wheel-front' ||
        n === 'wheel-rear' ||
        n === 'wheel_fl' ||
        n === 'wheel_fr' ||
        n === 'wheel_rl' ||
        n === 'wheel_rr'
      ) {
        wheels.push(obj);
        if (n.includes('front') || n.includes('_fl') || n.includes('_fr')) {
          frontWheelSteerNodes.push(obj);
        }
      }
    });

    if (isCampaign && (type === 'fortuner' || type === 'bus')) {
      attachCampaignKit(root, accentColor, type === 'bus');
    }

    return { root, wheels, frontWheelSteerNodes, steeringWheel };
  }

  return { root, wheels, frontWheelSteerNodes, steeringWheel };
}

export class VehicleSystem {
  constructor(engine, physics, input, audio) {
    this.engine = engine;
    this.physics = physics;
    this.input = input;
    this.audio = audio;
    this.vehicles = [];
    this.activeVehicle = null;

    // Headlight spotlight attached to whichever vehicle the player drives
    this.headlight = new THREE.SpotLight(0xfffbeb, 0, 52, Math.PI / 4.2, 0.45, 1.3);
    this.headlightTarget = new THREE.Object3D();
    this.engine.scene.add(this.headlight, this.headlightTarget);
    this.headlight.target = this.headlightTarget;
  }

  spawnFleet(leaderId) {
    for (const v of this.vehicles) {
      this.engine.scene.remove(v.mesh);
    }
    this.vehicles = [];
    this.activeVehicle = null;
    this.headlight.intensity = 0;

    const specs = [
      {
        name: 'Gulabi Campaign SUV',
        type: 'fortuner',
        isCampaign: true,
        x: -51, z: 9, yaw: 0,
        bodyColor: 0xdbe2eb, accentColor: 0xec3b83,
        maxSpeed: 33, accel: 23, turnRate: 2.3,
      },
      {
        name: 'Praja Campaign SUV',
        type: 'fortuner',
        isCampaign: true,
        x: 51, z: 71, yaw: Math.PI,
        bodyColor: 0xdbe2eb, accentColor: 0x2986ff,
        maxSpeed: 33, accel: 23, turnRate: 2.3,
      },
      {
        name: 'Prachara Ratham Coach',
        type: 'bus',
        isCampaign: true,
        x: -24, z: -52, yaw: Math.PI * 0.5,
        bodyColor: leaderId === 'kcr' ? 0xbe185d : 0x1d4ed8,
        accentColor: leaderId === 'kcr' ? 0xec3b83 : 0x2986ff,
        maxSpeed: 24, accel: 14, turnRate: 1.75,
      },
      {
        name: 'Hyderabad Auto-Rickshaw',
        type: 'auto',
        x: -24, z: 54, yaw: 0,
        bodyColor: 0x16a34a, accentColor: 0xfacc15,
        maxSpeed: 24, accel: 24, turnRate: 3.1,
      },
      {
        name: 'CyberSpire Luxury Coupe',
        type: 'ferrari',
        x: 134, z: -18, yaw: Math.PI,
        bodyColor: 0xdc2626, accentColor: 0xf5b942,
        maxSpeed: 40, accel: 30, turnRate: 2.6,
      },
      {
        name: 'Secretariat 4x4 Jeep',
        type: 'jeep',
        x: 52, z: -18, yaw: -Math.PI * 0.5,
        bodyColor: 0x1e293b, accentColor: 0xf5b942,
        maxSpeed: 31, accel: 22, turnRate: 2.4,
      },
      {
        name: 'Tank Bund Executive Sedan',
        type: 'sedan',
        x: -46, z: -22, yaw: 0,
        bodyColor: 0x334155, accentColor: 0x0ea5e9,
        maxSpeed: 35, accel: 25, turnRate: 2.4,
      },
      {
        name: 'Tank Bund Road Motorcycle',
        type: 'motorcycle',
        x: -36, z: 12, yaw: 0,
        bodyColor: 0x0f172a, accentColor: 0xf59e0b,
        maxSpeed: 36, accel: 28, turnRate: 3.0,
      },
    ];

    for (const s of specs) {
      const { root, wheels, frontWheelSteerNodes, steeringWheel } = buildVehicleMesh(
        s.type,
        s.bodyColor,
        s.accentColor,
        s.isCampaign
      );
      root.position.set(s.x, 0, s.z);
      root.rotation.y = s.yaw;
      this.engine.scene.add(root);

      const dims =
        s.type === 'bus' ? [1.15, 1.0, 3.6]
        : s.type === 'auto' ? [0.7, 0.75, 1.25]
        : s.type === 'motorcycle' ? [0.45, 0.6, 1.05]
        : [1.0, 0.8, 2.25];
      const phys = this.physics.createVehicleBody(s.x, dims[1], s.z, dims[0], dims[1], dims[2]);

      this.vehicles.push({
        ...s,
        mesh: root,
        wheels,
        frontWheelSteerNodes,
        steeringWheel,
        phys,
        halfHeight: dims[1],
        speed: 0,
        steerAngle: 0,
        radius: s.type === 'bus' ? 3.5 : s.type === 'motorcycle' ? 1.4 : 2.3,
        collisionCooldown: 0,
      });
    }
  }

  findNearestVehicle(pos, maxDist = 4.8) {
    let best = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      const d = v.mesh.position.distanceTo(pos);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  enterVehicle(v, player) {
    this.activeVehicle = v;
    player.enterVehicle(v);
    this.audio.playClick();
  }

  exitActiveVehicle(player) {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    const sideX = v.mesh.position.x - Math.cos(v.yaw) * 2.4;
    const sideZ = v.mesh.position.z + Math.sin(v.yaw) * 2.4;
    this.activeVehicle = null;
    this.headlight.intensity = 0;
    this.audio.updateVehicleEngine(false, 0);
    player.exitVehicle({ x: sideX, z: sideZ });
  }

  update(dt, allowControl = true, trafficCars = []) {
    for (const v of this.vehicles) {
      if (v.collisionCooldown > 0) v.collisionCooldown -= dt;

      const isDriven = v === this.activeVehicle;
      let targetSteer = 0;

      if (isDriven && allowControl) {
        const throttle =
          (this.input.isDown('KeyW') || this.input.isDown('ArrowUp') ? 1 : 0) -
          (this.input.isDown('KeyS') || this.input.isDown('ArrowDown') ? 1 : 0);
        const steer =
          (this.input.isDown('KeyA') || this.input.isDown('ArrowLeft') ? 1 : 0) -
          (this.input.isDown('KeyD') || this.input.isDown('ArrowRight') ? 1 : 0);
        const handbrake = this.input.isDown('Space');
        targetSteer = steer * 0.35;

        if (this.input.consumePress('KeyH')) {
          this.audio.playHorn();
          v.justHonked = 0.4;
        }

        if (handbrake) {
          v.speed *= Math.max(0, 1 - dt * 5.5);
        } else if (throttle !== 0) {
          const targetMax = throttle > 0 ? v.maxSpeed : -v.maxSpeed * 0.45;
          v.speed += throttle * v.accel * dt;
          if (throttle > 0 && v.speed > targetMax) v.speed = targetMax;
          if (throttle < 0 && v.speed < targetMax) v.speed = targetMax;
        } else {
          v.speed *= Math.max(0, 1 - dt * 2.1);
          if (Math.abs(v.speed) < 0.15) v.speed = 0;
        }

        if (Math.abs(v.speed) > 0.35 && steer !== 0) {
          const dir = v.speed >= 0 ? 1 : -1;
          const speedFactor = Math.min(1, Math.abs(v.speed) / 7);
          v.yaw += steer * v.turnRate * speedFactor * dir * dt;
        }
      } else {
        v.speed *= Math.max(0, 1 - dt * 4);
        if (Math.abs(v.speed) < 0.08) v.speed = 0;
      }

      v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, targetSteer, Math.min(1, dt * 10));
      if (v.steeringWheel) {
        v.steeringWheel.rotation.z = -v.steerAngle * 2.2;
      }

      if (v.justHonked > 0) v.justHonked = Math.max(0, v.justHonked - dt);

      if (Math.abs(v.speed) > 0.05) {
        const dx = Math.sin(v.yaw) * v.speed * dt;
        const dz = Math.cos(v.yaw) * v.speed * dt;

        const half = v.yaw * 0.5;
        v.phys.body.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });

        v.phys.controller.computeColliderMovement(v.phys.collider, { x: dx, y: -0.25, z: dz });
        const mov = v.phys.controller.computedMovement();
        const cur = v.phys.body.translation();
        const nx = cur.x + mov.x;
        const ny = Math.max(v.halfHeight, cur.y + mov.y);
        const nz = cur.z + mov.z;

        v.phys.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
        v.mesh.position.set(nx, ny - v.halfHeight, nz);

        const wantedDist = Math.hypot(dx, dz);
        const actualDist = Math.hypot(mov.x, mov.z);
        if (wantedDist > 0.05 && actualDist < wantedDist * 0.45) {
          if (v.collisionCooldown <= 0 && Math.abs(v.speed) > 5) {
            this.audio.playCollision(Math.abs(v.speed) / 10);
            v.collisionCooldown = 0.4;
          }
          v.speed *= 0.45;
        }

        const spinDir = v.type === 'ferrari' ? -1 : 1;
        for (const w of v.wheels) {
          w.rotation.x += v.speed * dt * 2.2 * spinDir;
        }
      }

      // Subtle motorcycle lean when turning
      if (v.type === 'motorcycle') {
        v.mesh.rotation.z = -v.steerAngle * Math.min(1, Math.abs(v.speed) / 12) * 0.45;
      }
      v.mesh.rotation.y = v.yaw;

      // Collision check against other vehicles & traffic
      if (isDriven && Math.abs(v.speed) > 1.2) {
        const allOthers = [...this.vehicles.filter((o) => o !== v), ...trafficCars];
        for (const other of allOthers) {
          if (Math.abs(v.mesh.position.y - other.mesh.position.y) > 2.5) continue;
          const ox = other.mesh.position.x;
          const oz = other.mesh.position.z;
          const vx = v.mesh.position.x;
          const vz = v.mesh.position.z;
          const dist = Math.hypot(vx - ox, vz - oz);
          const minD = v.radius + (other.radius || 2.1);
          if (dist < minD && dist > 0.01) {
            const push = (minD - dist) * 0.65;
            const px = ((vx - ox) / dist) * push;
            const pz = ((vz - oz) / dist) * push;
            v.mesh.position.x += px;
            v.mesh.position.z += pz;
            v.phys.body.setNextKinematicTranslation({
              x: v.mesh.position.x,
              y: v.mesh.position.y + v.halfHeight,
              z: v.mesh.position.z,
            });
            if (v.collisionCooldown <= 0) {
              this.audio.playCollision(1.2);
              v.collisionCooldown = 0.45;
            }
            v.speed *= -0.25;
            if (other.pauseTimer !== undefined) {
              other.pauseTimer = 1.8;
            }
          }
        }
      }
    }

    if (this.activeVehicle) {
      const av = this.activeVehicle;
      this.audio.updateVehicleEngine(true, Math.abs(av.speed) * 3.6);
      const beamOn = this.engine.isNight || this.engine.isRaining;
      this.headlight.intensity = beamOn ? 45 : 0;
      if (beamOn) {
        const fx = Math.sin(av.yaw);
        const fz = Math.cos(av.yaw);
        this.headlight.position.set(av.mesh.position.x + fx * 2.0, av.mesh.position.y + 1.0, av.mesh.position.z + fz * 2.0);
        this.headlightTarget.position.set(av.mesh.position.x + fx * 18, av.mesh.position.y + 0.1, av.mesh.position.z + fz * 18);
        this.headlightTarget.updateMatrixWorld();
      }
    } else {
      this.audio.updateVehicleEngine(false, 0);
      this.headlight.intensity = 0;
    }
  }
}
