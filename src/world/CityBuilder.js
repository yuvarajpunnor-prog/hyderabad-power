import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { buildLandmarks } from './Landmarks.js';
import { sharedAssets } from '../core/ModelLoader.js';
import { createFacadeTextureSet, createWetPuddleRoughnessMap } from '../core/PBRMaterials.js';

export class CityBuilder {
  constructor(engine, physics) {
    this.engine = engine;
    this.physics = physics;
    this.scene = engine.scene;
    this.nightMeshes = [];
    this.trafficLights = [];
    this.lightTimer = 0;
    this.nsGreen = true;
    this.trafficPhase = 'NS_GREEN';
    this.civicZones = [];
    this.parkingBays = [];
    this.water = null;
    this.streetLampSpots = [];
    this.pooledLights = [];
    this.roadMat = null;
    this.sidewalkMat = null;
    this.puddleRoughMap = null;
    this.dryRoadRoughMap = null;

    this.engine.cameraOccluders = [];
  }

  build() {
    this._buildTerrainAndRoads();
    this._buildFlyover();
    this._buildLakeAndTankBund();
    this._buildCityBlocks();
    this._buildPark();
    this._buildStreetlights();
    this._buildTrafficSignals();
    this._buildParkingBays();
    buildLandmarks(this.scene, this.physics, this.nightMeshes, this.engine.cameraOccluders);

    this.engine.onNightChange((isNight) => {
      for (const item of this.nightMeshes) {
        item.mat.emissiveIntensity = isNight ? item.nightIntensity : item.dayIntensity;
      }
      for (const pl of this.pooledLights) {
        pl.intensity = isNight ? 28 : 0;
      }
    });

    this.engine.onWeatherChange((isRaining) => {
      this._applyWetRoads(isRaining);
    });
    if (this.engine.isRaining) {
      this._applyWetRoads(true);
    }
  }

  _applyWetRoads(isWet) {
    if (this.roadMat) {
      this.roadMat.roughness = isWet ? 0.22 : 0.85;
      this.roadMat.roughnessMap = isWet ? this.puddleRoughMap : this.dryRoadRoughMap;
      this.roadMat.clearcoat = isWet ? 0.88 : 0;
      this.roadMat.clearcoatRoughness = 0.12;
      this.roadMat.envMapIntensity = isWet ? 1.65 : 0.55;
      this.roadMat.color.setHex(isWet ? 0xb8c0cc : 0xffffff);
      this.roadMat.needsUpdate = true;
    }
    if (this.sidewalkMat) {
      this.sidewalkMat.roughness = isWet ? 0.34 : 0.88;
      this.sidewalkMat.clearcoat = isWet ? 0.55 : 0;
      this.sidewalkMat.envMapIntensity = isWet ? 1.25 : 0.5;
      this.sidewalkMat.needsUpdate = true;
    }
  }

  _buildTerrainAndRoads() {
    const loader = sharedAssets.loader;
    const asphaltNS = loader?.getTextureSet('asphalt_02', 2, 32);
    const asphaltEW = loader?.getTextureSet('asphalt_02', 32, 2);
    const concTex = loader?.getTextureSet('brushed_concrete', 4, 4);

    this.dryRoadRoughMap = asphaltNS?.rough || null;
    this.puddleRoughMap = createWetPuddleRoughnessMap();

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(540, 540),
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        map: concTex?.diff || null,
        normalMap: concTex?.nor || null,
        roughness: 0.94,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.roadMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: asphaltNS?.diff || null,
      normalMap: asphaltNS?.nor || null,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: this.dryRoadRoughMap,
      roughness: 0.85,
      metalness: 0.05,
    });

    const roadMatEW = this.roadMat;
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      normalMap: concTex?.nor || null,
      roughness: 0.82,
    });

    const roadCoords = [-120, -40, 40, 120];
    // North-South roads
    for (const rx of roadCoords) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 440), this.roadMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(rx, 0.02, 0);
      road.receiveShadow = true;
      this.scene.add(road);

      const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 440), yellowMat);
      centerLine.rotation.x = -Math.PI / 2;
      centerLine.position.set(rx, 0.032, 0);
      this.scene.add(centerLine);

      // Dashed lane dividers
      for (let z = -205; z <= 205; z += 12) {
        if (roadCoords.some((rc) => Math.abs(z - rc) < 10)) continue;
        for (const ox of [-3.5, 3.5]) {
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 4.5), lineMat);
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(rx + ox, 0.033, z);
          this.scene.add(dash);
        }
      }
    }

    // East-West roads
    for (const rz of roadCoords) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(440, 14), roadMatEW);
      road.rotation.x = -Math.PI / 2;
      road.position.set(0, 0.024, rz);
      road.receiveShadow = true;
      this.scene.add(road);

      const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(440, 0.28), yellowMat);
      centerLine.rotation.x = -Math.PI / 2;
      centerLine.position.set(0, 0.034, rz);
      this.scene.add(centerLine);
    }

    // Crosswalks & intersection asphalt hubs
    for (const ix of roadCoords) {
      for (const iz of roadCoords) {
        for (let s = -4; s <= 4; s += 2) {
          const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.8), lineMat);
          stripe.rotation.x = -Math.PI / 2;
          stripe.position.set(ix + s, 0.038, iz + 8.6);
          this.scene.add(stripe);

          const stripe2 = stripe.clone();
          stripe2.position.set(ix + s, 0.038, iz - 8.6);
          this.scene.add(stripe2);
        }
      }
    }

    // Raised block curbs along central avenues
    for (const bx of [-80, 0, 80]) {
      for (const bz of [-80, 0, 80]) {
        const curbRing = new THREE.Mesh(new THREE.BoxGeometry(60, 0.16, 0.5), curbMat);
        curbRing.position.set(bx, 0.08, bz + 30.25);
        curbRing.receiveShadow = true;
        this.scene.add(curbRing);
      }
    }
  }

  /**
   * Elevated Hyderabad Metro Flyover spanning x = -100..+100 along z = -120
   * Clears ground intersections at x = -40 and x = 40 cleanly overhead.
   */
  _buildFlyover() {
    const loader = sharedAssets.loader;
    const concTex = loader?.getTextureSet('brushed_concrete', 4, 2);
    const flyMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: concTex?.diff || null,
      normalMap: concTex?.nor || null,
      roughness: 0.78,
    });
    const parapetMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });

    const deckY = 6.2;
    const deckW = 8.4;
    const flatLen = 116; // x = -58 .. +58
    const rampLen = 34;  // x = -92..-58 and +58..+92
    const flyZ = -120;

    // Central Elevated Deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(flatLen, 0.7, deckW), flyMat);
    deck.position.set(0, deckY - 0.35, flyZ);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.scene.add(deck);
    this.physics.addStaticBox(0, deckY - 0.35, flyZ, flatLen * 0.5, 0.35, deckW * 0.5);

    // Road stripe on deck
    const deckRoad = new THREE.Mesh(new THREE.PlaneGeometry(flatLen, deckW - 1.0), this.roadMat);
    deckRoad.rotation.x = -Math.PI / 2;
    deckRoad.position.set(0, deckY + 0.02, flyZ);
    deckRoad.receiveShadow = true;
    this.scene.add(deckRoad);

    // Side safety parapets
    for (const sz of [-deckW * 0.5 + 0.25, deckW * 0.5 - 0.25]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(flatLen, 0.9, 0.45), parapetMat);
      wall.position.set(0, deckY + 0.45, flyZ + sz);
      wall.castShadow = true;
      this.scene.add(wall);
      this.physics.addStaticBox(0, deckY + 0.45, flyZ + sz, flatLen * 0.5, 0.45, 0.22);
    }

    // Sloped Entry/Exit Ramps
    const slopeAngle = Math.atan2(deckY, rampLen);
    const hypLen = Math.hypot(rampLen, deckY);
    for (const dir of [-1, 1]) {
      const cx = dir * (flatLen * 0.5 + rampLen * 0.5);
      const cy = deckY * 0.5 - 0.3;
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(hypLen, 0.6, deckW), flyMat);
      ramp.position.set(cx, cy, flyZ);
      ramp.rotation.z = -dir * slopeAngle;
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      this.scene.add(ramp);

      // Matching Rapier rotated ramp collider
      const desc = this.physics.RAPIER.ColliderDesc.cuboid(hypLen * 0.5, 0.3, deckW * 0.5)
        .setTranslation(cx, cy, flyZ)
        .setRotation({ x: 0, y: 0, z: Math.sin((-dir * slopeAngle) * 0.5), w: Math.cos((-dir * slopeAngle) * 0.5) });
      this.physics.world.createCollider(desc);
    }

    // Concrete Support Piers positioned outside traffic lanes
    for (const px of [-54, -22, 0, 22, 54]) {
      for (const pz of [flyZ - 4.7, flyZ + 4.7]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, deckY, 10), parapetMat);
        pier.position.set(px, deckY * 0.5, pz);
        pier.castShadow = true;
        this.scene.add(pier);
        this.physics.addStaticBox(px, deckY * 0.5, pz, 0.65, deckY * 0.5, 0.65);
      }
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 10.4), parapetMat);
      crossBeam.position.set(px, deckY - 0.7, flyZ);
      this.scene.add(crossBeam);
    }
  }

  _buildLakeAndTankBund() {
    const loader = sharedAssets.loader;
    const waterNormals = loader?.getRawTexture('waternormals');
    if (waterNormals) {
      waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping;
    }

    // Real Reflective Water.js for Hussain Sagar Lake
    const waterGeo = new THREE.PlaneGeometry(59, 59);
    if (waterNormals) {
      this.water = new Water(waterGeo, {
        textureWidth: 512,
        textureHeight: 512,
        waterNormals,
        sunDirection: new THREE.Vector3(0.5, 0.7, 0.4).normalize(),
        sunColor: 0xfff5e0,
        waterColor: 0x064e6b,
        distortionScale: 1.8,
        fog: true,
      });
      this.water.rotation.x = -Math.PI / 2;
      this.water.position.set(0, 0.14, 0);
      this.scene.add(this.water);
    } else {
      const fallbackWater = new THREE.Mesh(
        waterGeo,
        new THREE.MeshPhysicalMaterial({ color: 0x0369a1, roughness: 0.12, metalness: 0.4, clearcoat: 1 })
      );
      fallbackWater.rotation.x = -Math.PI / 2;
      fallbackWater.position.set(0, 0.12, 0);
      this.scene.add(fallbackWater);
    }

    const sandTex = loader?.getTextureSet('large_sandstone_blocks_01', 12, 1);
    const brickTex = loader?.getTextureSet('brick_pavement_02', 2, 14);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: sandTex?.diff || null,
      normalMap: sandTex?.nor || null,
      roughness: 0.8,
    });
    const curbSpecs = [
      [0, -30.5, 62, 1.4, 2.2],
      [0, 30.5, 62, 1.4, 2.2],
      [-30.5, 0, 2.2, 1.4, 62],
      [30.5, 0, 2.2, 1.4, 62],
    ];
    for (const [x, z, w, h, d] of curbSpecs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, h / 2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
      this.physics.addStaticBox(x, h / 2, z, w / 2, h / 2, d / 2);
    }

    // Tank Bund Brick Promenade along x = -32.2
    const prom = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.25, 64),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: brickTex?.diff || null,
        normalMap: brickTex?.nor || null,
        roughnessMap: brickTex?.rough || null,
        roughness: 0.85,
      })
    );
    prom.position.set(-32.2, 0.12, 0);
    prom.receiveShadow = true;
    this.scene.add(prom);

    // Tank Bund Bronze Heritage Statues
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.65, roughness: 0.32 });
    for (let z = -22; z <= 22; z += 14) {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), wallMat);
      ped.position.set(-31.8, 0.75, z);
      ped.castShadow = true;
      this.scene.add(ped);

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.45, 12), bronzeMat);
      torso.position.set(-31.8, 2.22, z);
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), bronzeMat);
      head.position.set(-31.8, 3.15, z);
      this.scene.add(torso, head);
    }
  }

  _buildCityBlocks() {
    const loader = sharedAssets.loader;
    const brickTex = loader?.getTextureSet('brick_pavement_02', 8, 8);
    this.sidewalkMat = new THREE.MeshPhysicalMaterial({
      color: 0xd1d5db,
      map: brickTex?.diff || null,
      normalMap: brickTex?.nor || null,
      roughnessMap: brickTex?.rough || null,
      roughness: 0.88,
    });

    // Rich PBR building facade styles
    const facadeStyles = [
      { type: 'glass_tower', base: '#1e3a5f', accent: '#7dd3fc' },
      { type: 'glass_tower', base: '#0f2942', accent: '#38bdf8' },
      { type: 'commercial', base: '#d6c7b2', accent: '#fde68a' },
      { type: 'commercial', base: '#b08968', accent: '#fed7aa' },
      { type: 'commercial', base: '#64748b', accent: '#e2e8f0' },
      { type: 'commercial', base: '#475569', accent: '#bae6fd' },
    ];

    const facadeMaterials = facadeStyles.map((fs) => {
      const maps = createFacadeTextureSet(fs.type, fs.base, fs.accent);
      const mat = new THREE.MeshStandardMaterial({
        map: maps.map,
        roughnessMap: maps.roughnessMap,
        emissiveMap: maps.emissiveMap,
        emissive: 0xffffff,
        emissiveIntensity: 0.08,
        metalness: fs.type === 'glass_tower' ? 0.65 : 0.12,
        roughness: fs.type === 'glass_tower' ? 0.35 : 0.78,
        envMapIntensity: fs.type === 'glass_tower' ? 1.45 : 0.6,
      });
      this.nightMeshes.push({ mat, dayIntensity: 0.08, nightIntensity: 0.92 });
      return mat;
    });

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const awningMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.6 });

    const specialBlocks = new Set([
      '0,0', '0,80', '80,0', '-80,0', '80,80', '0,-80', '-80,-80', '160,0', '160,-80',
    ]);

    const centers = [-160, -80, 0, 80, 160];
    for (const bx of centers) {
      for (const bz of centers) {
        if (specialBlocks.has(`${bx},${bz}`)) continue;

        const slab = new THREE.Mesh(new THREE.BoxGeometry(58, 0.16, 58), this.sidewalkMat);
        slab.position.set(bx, 0.08, bz);
        slab.receiveShadow = true;
        this.scene.add(slab);

        const isOuterIT = bx === 160;
        const isResidential = bx <= -80 && bz >= 80;
        const subOffsets = [[-14, -14], [14, -14], [-14, 14], [14, 14]];

        subOffsets.forEach(([ox, oz], idx) => {
          if ((bx + bz + idx) % 5 === 0) return;

          const w = 13 + (Math.abs(bx + idx * 7) % 6);
          const d = 13 + (Math.abs(bz + idx * 5) % 6);
          const h = isOuterIT
            ? 26 + (Math.abs(bx * idx + bz) % 20)
            : isResidential
              ? 9 + (Math.abs(bx + bz + idx * 3) % 9)
              : 14 + (Math.abs(bx * 2 + bz + idx * 4) % 20);

          const matIdx = isOuterIT
            ? (idx % 2)
            : 2 + (Math.abs(bx + bz + idx) % (facadeMaterials.length - 2));
          const bMat = facadeMaterials[matIdx];
          const wx = bx + ox;
          const wz = bz + oz;

          // Main tower body
          const bMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
          bMesh.position.set(wx, h / 2 + 0.16, wz);
          bMesh.castShadow = true;
          bMesh.receiveShadow = true;
          this.scene.add(bMesh);
          this.engine.cameraOccluders.push(bMesh);

          // Architectural roof parapet + setback crown + HVAC/water tank
          const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.65, d + 0.5), roofMat);
          parapet.position.set(wx, h + 0.45, wz);
          this.scene.add(parapet);

          if (h > 18) {
            const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, 3.2, d * 0.65), bMat);
            crown.position.set(wx, h + 2.0, wz);
            crown.castShadow = true;
            this.scene.add(crown);
          } else {
            // Ground-floor shopping awning on commercial/residential streets
            const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.25, d + 1.4), awningMat);
            canopy.position.set(wx, 3.3, wz);
            this.scene.add(canopy);
          }

          this.physics.addStaticBox(wx, h / 2, wz, w / 2, h / 2, d / 2);
        });
      }
    }
  }

  _buildPark() {
    const loader = sharedAssets.loader;
    const grassTex = loader?.getTextureSet('forrest_ground_01', 6, 6);

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(58, 0.2, 58),
      new THREE.MeshStandardMaterial({
        color: 0x4b8b4d,
        map: grassTex?.diff || null,
        normalMap: grassTex?.nor || null,
        roughness: 0.92,
      })
    );
    grass.position.set(-80, 0.1, -80);
    grass.receiveShadow = true;
    this.scene.add(grass);

    // Real GLB Broadleaf & Palm Trees
    const broadleafPositions = [
      [-98, -98], [-62, -98], [-98, -62], [-62, -62],
      [-80, -96], [-96, -80], [-64, -80], [-80, -64],
      [-50, -34], [50, -34], [-50, 34], [50, 34],
    ];
    for (const [tx, tz] of broadleafPositions) {
      const tree = loader?.cloneStatic('tree_broadleaf');
      if (tree) {
        tree.position.set(tx, 0, tz);
        tree.scale.setScalar(0.85 + ((Math.abs(tx + tz) % 5) * 0.08));
        tree.rotation.y = (tx * 0.7 + tz) % (Math.PI * 2);
        tree.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        this.scene.add(tree);
      }
      this.physics.addStaticBox(tx, 1.8, tz, 0.45, 1.8, 0.45);
    }

    // Coconut Palms along Tank Bund Promenade
    for (const [px, pz] of [[-33.5, -24], [-33.5, -8], [-33.5, 8], [-33.5, 24], [33.5, -18], [33.5, 18]]) {
      const palm = loader?.cloneStatic('tree_palm');
      if (palm) {
        palm.position.set(px, 0, pz);
        palm.scale.setScalar(0.95);
        palm.rotation.y = pz * 0.5;
        palm.traverse((o) => {
          if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        this.scene.add(palm);
      }
    }

    // Park Marble Fountain at (-80, -80)
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.6, 1.0, 20),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
    );
    basin.position.set(-80, 0.5, -80);
    basin.castShadow = true;
    const fountainWater = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.8, 0.1, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.1, clearcoat: 1 })
    );
    fountainWater.position.set(-80, 0.96, -80);
    this.scene.add(basin, fountainWater);
    this.physics.addStaticBox(-80, 0.6, -80, 4.2, 0.8, 4.2);
  }

  _buildStreetlights() {
    const loader = sharedAssets.loader;
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfde68a,
      emissiveIntensity: 0.1,
    });
    this.nightMeshes.push({ mat: bulbMat, dayIntensity: 0.1, nightIntensity: 2.2 });

    const spots = [];
    for (const rx of [-40, 40]) {
      for (let z = -100; z <= 100; z += 40) {
        if (Math.abs(z) === 40) continue;
        spots.push([rx - 8.2, z, Math.PI * 0.5]);
        spots.push([rx + 8.2, z, -Math.PI * 0.5]);
      }
    }
    for (const rz of [-40, 40]) {
      for (let x = -100; x <= 100; x += 40) {
        if (Math.abs(x) === 40) continue;
        spots.push([x, rz - 8.2, 0]);
      }
    }

    for (const [lx, lz, rot] of spots) {
      this.streetLampSpots.push(new THREE.Vector3(lx, 5.4, lz));
      const lamp = loader?.cloneStatic('street_lamp');
      if (lamp) {
        lamp.position.set(lx, 0, lz);
        lamp.rotation.y = rot;
        lamp.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            if ((o.material?.name || '').toLowerCase().includes('loot') || o.position.y > 4.5) {
              o.material = bulbMat;
            }
          }
        });
        this.scene.add(lamp);
      } else {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6), new THREE.MeshStandardMaterial({ color: 0x334155 }));
        pole.position.set(lx, 3.1, lz);
        this.scene.add(pole);
      }
    }

    // 4 pooled dynamic PointLights that follow nearest streetlamps around player at night
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xffdca8, 0, 28, 1.5);
      pl.position.set(0, 5.5, 0);
      this.scene.add(pl);
      this.pooledLights.push(pl);
    }
  }

  _buildTrafficSignals() {
    const loader = sharedAssets.loader;
    const intersections = [
      [-40, -40], [40, -40], [-40, 40], [40, 40],
      [-120, 0], [120, 0],
    ];
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

    for (const [ix, iz] of intersections) {
      const tlGlb = loader?.cloneStatic('traffic_light');
      if (tlGlb) {
        tlGlb.position.set(ix - 8.5, 0, iz - 8.5);
        tlGlb.scale.setScalar(1.35);
        this.scene.add(tlGlb);
      } else {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 5.2, 6), poleMat);
        pole.position.set(ix - 8.5, 2.6, iz - 8.5);
        this.scene.add(pole);
      }

      const nsMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.5 });
      const ewMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 });

      const nsLamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), nsMat);
      nsLamp.position.set(ix - 8.5, 4.9, iz - 8.1);
      this.scene.add(nsLamp);

      const ewLamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), ewMat);
      ewLamp.position.set(ix - 8.1, 4.9, iz - 8.5);
      this.scene.add(ewLamp);

      this.trafficLights.push({ x: ix, z: iz, nsMat, ewMat });
    }
  }

  _buildParkingBays() {
    const baySpecs = [
      { name: 'Gulabi HQ Parking', x: -50, z: 16 },
      { name: 'Praja HQ Parking', x: 50, z: 62 },
      { name: 'Parade Rally Parking', x: -24, z: -52 },
      { name: 'QuadMinar Bazaar Parking', x: -24, z: 54 },
      { name: 'CyberSpire Parking', x: 134, z: -18 },
    ];
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
    const borderMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    for (const bay of baySpecs) {
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 11), padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(bay.x, 0.04, bay.z);
      this.scene.add(pad);

      const border = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.5, 4), borderMat);
      border.rotation.x = -Math.PI / 2;
      border.rotation.z = Math.PI / 4;
      border.position.set(bay.x, 0.05, bay.z);
      this.scene.add(border);
      this.parkingBays.push(bay);
    }
  }

  update(dt, focusPos) {
    this.updateTrafficSignals(dt);

    // Animate Hussain Sagar Water waves & sun direction
    if (this.water && this.water.material?.uniforms) {
      this.water.material.uniforms.time.value += dt * 0.55;
      if (this.engine.sunVec) {
        this.water.material.uniforms.sunDirection.value.copy(this.engine.sunVec).normalize();
      }
    }

    // Snap pooled streetlamp lights to nearest poles at night
    if (this.engine.isNight && focusPos && this.streetLampSpots.length >= 4) {
      const nearest = this.streetLampSpots
        .map((p) => ({ p, d: (p.x - focusPos.x) ** 2 + (p.z - focusPos.z) ** 2 }))
        .sort((a, b) => a.d - b.d);
      for (let i = 0; i < this.pooledLights.length; i++) {
        this.pooledLights[i].position.copy(nearest[i].p);
      }
    }
  }

  updateTrafficSignals(dt) {
    this.lightTimer += dt;
    const t = this.lightTimer % 20;
    let phase = 'NS_GREEN';
    let nsHex = 0x22c55e;
    let ewHex = 0xef4444;

    if (t >= 8 && t < 10) {
      phase = 'NS_YELLOW';
      nsHex = 0xfacc15;
      ewHex = 0xef4444;
    } else if (t >= 10 && t < 18) {
      phase = 'EW_GREEN';
      nsHex = 0xef4444;
      ewHex = 0x22c55e;
    } else if (t >= 18) {
      phase = 'EW_YELLOW';
      nsHex = 0xef4444;
      ewHex = 0xfacc15;
    }

    if (phase !== this.trafficPhase) {
      this.trafficPhase = phase;
      for (const tl of this.trafficLights) {
        tl.nsMat.color.setHex(nsHex);
        tl.nsMat.emissive.setHex(nsHex);
        tl.ewMat.color.setHex(ewHex);
        tl.ewMat.emissive.setHex(ewHex);
      }
    }
  }

  spawnCivicUpgrade(type, x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5b942, emissive: 0xf5b942, emissiveIntensity: 0.45, metalness: 0.5 });
    const tealMat = new THREE.MeshStandardMaterial({ color: 0x14b8a6, emissive: 0x0d9488, emissiveIntensity: 0.35, roughness: 0.3 });

    if (type === 'solar') {
      for (let i = -3; i <= 3; i += 3) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 6, 10), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6 }));
        pole.position.set(i, 3, 0);
        g.add(pole);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 1.3), tealMat);
        panel.position.set(i, 6.2, 0);
        panel.rotation.x = 0.25;
        g.add(panel);
      }
    } else if (type === 'shelter') {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.35, 3.2), tealMat);
      roof.position.set(0, 3.2, 0);
      g.add(roof);
      const back = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.8, 0.2), new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, roughness: 0.1 }));
      back.position.set(0, 1.6, -1.3);
      g.add(back);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 0.8), goldMat);
      bench.position.set(0, 0.5, -0.5);
      g.add(bench);
    } else {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.8, 20), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 }));
      ring.position.set(0, 0.4, 0);
      g.add(ring);
      const jet = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.2, 16), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, transparent: true, opacity: 0.82 }));
      jet.position.set(0, 2.6, 0);
      g.add(jet);
    }

    this.scene.add(g);
    this.civicZones.push(g);
  }

  getDistrictName(x, z) {
    if (Math.hypot(x, z) < 42) return 'Hussain Sagar & Tank Bund';
    if (Math.hypot(x, z - 80) < 35) return 'QuadMinar Old City Bazaar';
    if (Math.hypot(x - 80, z) < 35) return 'Secretariat Dome Complex';
    if (x > 115 && z < 35) return 'CyberSpire IT District';
    if (Math.hypot(x, z + 80) < 35) return 'Grand Parade Rally Ground';
    if (Math.hypot(x + 80, z) < 35) return 'Gulabi Bhavan HQ';
    if (Math.hypot(x - 80, z - 80) < 35) return 'Praja Bhavan HQ';
    if (Math.hypot(x + 80, z + 80) < 35) return 'Lakeside Green Park';
    if (Math.abs(z + 120) < 12 && Math.abs(x) < 95) return 'Metro Express Flyover';
    return 'Hyderabad Metro Sector';
  }
}
