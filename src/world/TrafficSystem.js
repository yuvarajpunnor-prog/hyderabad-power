import * as THREE from 'three';
import { buildVehicleMesh } from '../entities/VehicleSystem.js';

export class TrafficSystem {
  constructor(engine, city) {
    this.engine = engine;
    this.city = city;
    this.cars = [];
  }

  spawnTraffic() {
    for (const c of this.cars) {
      this.engine.scene.remove(c.mesh);
    }
    this.cars = [];

    const types = ['sedan', 'auto', 'suv', 'auto', 'bus', 'sedan'];
    const colors = [0x94a3b8, 0x1d4ed8, 0xd97706, 0x0f766e, 0xe11d48, 0x334155];
    const roadCoords = [-120, -40, 40, 120];

    // 8 North-South traffic vehicles
    for (let i = 0; i < 8; i++) {
      const rx = roadCoords[i % roadCoords.length];
      const dir = i % 2 === 0 ? 1 : -1;
      const laneX = rx + (dir > 0 ? 3.3 : -3.3);
      const t = types[i % types.length];
      const { root, wheels } = buildVehicleMesh(t, colors[i % colors.length], 0xf8fafc, false);
      const z = -170 + i * 48;
      root.position.set(laneX, 0, z);
      root.rotation.y = dir > 0 ? 0 : Math.PI;
      this.engine.scene.add(root);

      this.cars.push({
        mesh: root,
        wheels,
        axis: 'z',
        dir,
        speed: 10.5 + (i % 3) * 2.4,
        radius: t === 'bus' ? 3.3 : 2.1,
        pauseTimer: 0,
      });
    }

    // 8 East-West traffic vehicles
    for (let i = 0; i < 8; i++) {
      const rz = roadCoords[i % roadCoords.length];
      const dir = i % 2 === 0 ? 1 : -1;
      const laneZ = rz + (dir > 0 ? -3.3 : 3.3);
      const t = types[(i + 1) % types.length];
      const { root, wheels } = buildVehicleMesh(t, colors[(i + 2) % colors.length], 0xfacc15, false);
      const x = -170 + i * 48;
      root.position.set(x, 0, laneZ);
      root.rotation.y = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      this.engine.scene.add(root);

      this.cars.push({
        mesh: root,
        wheels,
        axis: 'x',
        dir,
        speed: 10 + (i % 3) * 2.2,
        radius: t === 'bus' ? 3.3 : 2.1,
        pauseTimer: 0,
      });
    }
  }

  update(dt, playerPos) {
    const phase = this.city.trafficPhase;
    const intersections = [-120, -40, 40, 120];

    for (const c of this.cars) {
      if (c.pauseTimer > 0) {
        c.pauseTimer -= dt;
        continue;
      }

      const pos = c.mesh.position;
      let shouldStop = false;

      if (playerPos && pos.distanceTo(playerPos) < 6.5) {
        shouldStop = true;
      }

      // Keep safe following distance behind traffic vehicle ahead in same lane
      if (!shouldStop) {
        for (const other of this.cars) {
          if (other === c || other.axis !== c.axis || other.dir !== c.dir) continue;
          const opos = other.mesh.position;
          const lateral = c.axis === 'z' ? Math.abs(opos.x - pos.x) : Math.abs(opos.z - pos.z);
          if (lateral > 2.2) continue;
          const ahead = ((c.axis === 'z' ? opos.z - pos.z : opos.x - pos.x)) * c.dir;
          if (ahead > 0 && ahead < 8.5) {
            shouldStop = true;
            break;
          }
        }
      }

      const coord = c.axis === 'z' ? pos.z : pos.x;
      const isGreen = c.axis === 'z' ? phase === 'NS_GREEN' : phase === 'EW_GREEN';

      if (!isGreen) {
        for (const ic of intersections) {
          const distToLine = (ic - coord) * c.dir;
          if (distToLine > 7 && distToLine < 13) {
            shouldStop = true;
            break;
          }
        }
      }

      if (!shouldStop) {
        const move = c.speed * c.dir * dt;
        if (c.axis === 'z') {
          pos.z += move;
          if (pos.z > 210) pos.z = -210;
          if (pos.z < -210) pos.z = 210;
        } else {
          pos.x += move;
          if (pos.x > 210) pos.x = -210;
          if (pos.x < -210) pos.x = 210;
        }
        for (const w of c.wheels) {
          w.rotation.x += c.speed * dt * 2.1;
        }
      }
    }
  }
}
