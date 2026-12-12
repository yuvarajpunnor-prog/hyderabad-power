import * as THREE from 'three';
import { sharedAssets } from '../core/ModelLoader.js';
import { createFacadeTextureSet } from '../core/PBRMaterials.js';

function makeBox(w, h, d, mat, occluders = null) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  if (occluders) occluders.push(m);
  return m;
}

/**
 * Creates an Indo-Islamic pointed arch wall via ExtrudeGeometry for QuadMinar.
 */
function createArchFacade(width, height, depth, archW, archH, mat) {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height);
  shape.lineTo(-hw, height);
  shape.closePath();

  const hole = new THREE.Path();
  const ahw = archW * 0.5;
  hole.moveTo(-ahw, 0);
  hole.lineTo(ahw, 0);
  hole.lineTo(ahw, archH * 0.62);
  hole.quadraticCurveTo(ahw * 0.85, archH * 0.9, 0, archH);
  hole.quadraticCurveTo(-ahw * 0.85, archH * 0.9, -ahw, archH * 0.62);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 });
  geo.translate(0, 0, -depth * 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildLandmarks(scene, physics, nightMeshes, occluders) {
  const group = new THREE.Group();
  scene.add(group);

  const loader = sharedAssets.loader;
  const sandTex = loader?.getTextureSet('large_sandstone_blocks_01', 2, 3);
  const marbleTex = loader?.getTextureSet('marble_01', 2, 2);

  const sandstone = new THREE.MeshStandardMaterial({
    color: 0xe8d5b7,
    map: sandTex?.diff || null,
    normalMap: sandTex?.nor || null,
    roughnessMap: sandTex?.rough || null,
    roughness: 0.78,
  });
  const sandstoneTrim = new THREE.MeshStandardMaterial({
    color: 0xc9ae86,
    normalMap: sandTex?.nor || null,
    roughness: 0.82,
  });
  const marbleWhite = new THREE.MeshStandardMaterial({
    color: 0xf4f6f9,
    map: marbleTex?.diff || null,
    normalMap: marbleTex?.nor || null,
    roughness: 0.42,
    metalness: 0.05,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.24,
    metalness: 0.82,
  });

  const cyberFacade = createFacadeTextureSet('glass_tower', '#0f2847', '#38bdf8');
  cyberFacade.map.repeat.set(3, 5);
  cyberFacade.roughnessMap.repeat.set(3, 5);
  cyberFacade.emissiveMap.repeat.set(3, 5);
  const glassBlue = new THREE.MeshStandardMaterial({
    map: cyberFacade.map,
    roughnessMap: cyberFacade.roughnessMap,
    emissiveMap: cyberFacade.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    metalness: 0.78,
    roughness: 0.25,
    envMapIntensity: 1.5,
  });
  nightMeshes.push({ mat: glassBlue, dayIntensity: 0.12, nightIntensity: 0.95 });

  // 1. QUADMINAR HERITAGE ARCH (Charminar-inspired) at (0, 80)
  {
    const qm = new THREE.Group();
    qm.position.set(0, 0, 80);

    // 4 Corner Octagonal Minarets + Open Central Vaulted Walkway
    const cornerOffsets = [
      [-6.8, -6.8],
      [6.8, -6.8],
      [-6.8, 6.8],
      [6.8, 6.8],
    ];
    for (const [cx, cz] of cornerOffsets) {
      const basePed = makeBox(3.8, 3.5, 3.8, sandstoneTrim, occluders);
      basePed.position.set(cx, 1.75, cz);
      qm.add(basePed);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.72, 21.5, 8), sandstone);
      shaft.position.set(cx, 14.25, cz);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      occluders.push(shaft);
      qm.add(shaft);
      physics.addStaticBox(cx, 12, 80 + cz, 1.8, 12, 1.8);

      // Ornate carved balconies
      for (const by of [11.5, 17.5, 22.8]) {
        const balc = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 1.85, 0.85, 8), sandstoneTrim);
        balc.position.set(cx, by, cz);
        balc.castShadow = true;
        qm.add(balc);
      }

      // Lotus neck + Onion Dome + Gold Finial
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 1.2, 16), sandstoneTrim);
      drum.position.set(cx, 25.4, cz);
      qm.add(drum);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.75, 18, 14), marbleWhite);
      dome.scale.set(1, 1.15, 1);
      dome.position.set(cx, 27.1, cz);
      dome.castShadow = true;
      qm.add(dome);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.3, 10), goldMat);
      spire.position.set(cx, 29.7, cz);
      qm.add(spire);
    }

    // 4 Pointed Indo-Islamic Arched Facades (open walk-through center!)
    const archN = createArchFacade(13.6, 14.5, 1.4, 7.4, 10.2, sandstone);
    archN.position.set(0, 0, -6.5);
    const archS = archN.clone();
    archS.position.set(0, 0, 6.5);
    const archW = createArchFacade(13.6, 14.5, 1.4, 7.4, 10.2, sandstone);
    archW.rotation.y = Math.PI * 0.5;
    archW.position.set(-6.5, 0, 0);
    const archE = archW.clone();
    archE.position.set(6.5, 0, 0);
    qm.add(archN, archS, archW, archE);

    // Upper vaulted ceiling & gallery balustrade
    const deck = makeBox(14.6, 1.8, 14.6, sandstoneTrim, occluders);
    deck.position.set(0, 14.5, 0);
    qm.add(deck);

    const gallery = makeBox(12.2, 2.1, 12.2, sandstone);
    gallery.position.set(0, 16.4, 0);
    qm.add(gallery);

    // Heritage Bazaar Shopfronts around QuadMinar using real GLB stalls
    const stallPos = [
      [-18, -14, 0], [18, -14, 0], [-18, 14, Math.PI], [18, 14, Math.PI],
      [-22, 0, Math.PI * 0.5], [22, 0, -Math.PI * 0.5],
    ];
    stallPos.forEach(([sx, sz, rot]) => {
      const glbShop = loader?.cloneStatic('bazaar_shop');
      if (glbShop) {
        glbShop.position.set(sx, 0, sz);
        glbShop.rotation.y = rot;
        glbShop.traverse((o) => {
          if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        qm.add(glbShop);
      } else {
        const stall = makeBox(4.5, 2.8, 3.5, sandstoneTrim);
        stall.position.set(sx, 1.4, sz);
        qm.add(stall);
      }
      physics.addStaticBox(sx, 1.5, 80 + sz, 2.2, 1.5, 1.8);
    });

    // Colonnade Arches flanking Bazaar entrance
    for (const ax of [-13, 13]) {
      const glbArch = loader?.cloneStatic('bazaar_arch');
      if (glbArch) {
        glbArch.position.set(ax, 0, -21);
        glbArch.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        qm.add(glbArch);
      }
    }

    group.add(qm);
  }

  // 2. SAGAR WATERS MONUMENTAL STATUE on central rocky island at (0, 0)
  {
    const island = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      normalMap: sandTex?.nor || null,
      roughness: 0.9,
    });
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 8.2, 2.4, 14), rockMat);
    rock.position.set(0, 1.0, 0);
    rock.receiveShadow = true;
    island.add(rock);

    const lotusBase = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 1.1, 16), marbleWhite);
    lotusBase.position.set(0, 2.6, 0);
    island.add(lotusBase);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.7, 2.6, 16), marbleWhite);
    pedestal.position.set(0, 4.3, 0);
    island.add(pedestal);

    // Sculpted monolithic statue silhouette (draped robe, shoulders, serene head, golden aura)
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.55, 5.6, 16), marbleWhite);
    robe.position.set(0, 8.2, 0);
    robe.castShadow = true;
    island.add(robe);

    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 12), marbleWhite);
    shoulders.scale.set(1.3, 0.75, 0.75);
    shoulders.position.set(0, 10.6, 0);
    island.add(shoulders);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 14), marbleWhite);
    head.position.set(0, 12.1, 0);
    head.castShadow = true;
    island.add(head);

    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 12), marbleWhite);
    crown.position.set(0, 13.15, 0);
    island.add(crown);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.12, 10, 28), goldMat);
    halo.position.set(0, 12.1, -0.45);
    island.add(halo);

    group.add(island);
  }

  // 3. SECRETARIAT DOME COMPLEX at (80, 0) + DEBATE STAGE at (57, 0)
  {
    const sec = new THREE.Group();
    sec.position.set(80, 0, 0);

    const plinth = makeBox(38, 1.6, 44, sandstoneTrim);
    plinth.position.set(2, 0.8, 0);
    sec.add(plinth);

    const mainWing = makeBox(23, 15, 36, marbleWhite, occluders);
    mainWing.position.set(5, 8.8, 0);
    sec.add(mainWing);
    physics.addStaticBox(85, 8, 0, 11.5, 8, 18);

    // Recessed dark glass windows across Secretariat facade
    const secGlass = new THREE.Mesh(
      new THREE.BoxGeometry(23.2, 8.5, 32),
      new THREE.MeshPhysicalMaterial({ color: 0x1e3a5f, roughness: 0.12, metalness: 0.6, clearcoat: 0.8 })
    );
    secGlass.position.set(5, 9.2, 0);
    sec.add(secGlass);

    // Grand fluted front portico columns + pediment
    for (let z = -14; z <= 14; z += 4) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 14.5, 14), marbleWhite);
      col.position.set(-7.8, 8.2, z);
      col.castShadow = true;
      sec.add(col);
    }
    const cornice = makeBox(4.5, 1.4, 32, marbleWhite);
    cornice.position.set(-7.5, 15.8, 0);
    sec.add(cornice);

    // Central Grand Dome + 2 Flanking Chhatri Domes
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.6, 4.2, 24), marbleWhite);
    domeBase.position.set(4, 18.2, 0);
    sec.add(domeBase);
    const domeTop = new THREE.Mesh(new THREE.SphereGeometry(6.6, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), goldMat);
    domeTop.position.set(4, 20.2, 0);
    domeTop.castShadow = true;
    sec.add(domeTop);

    for (const dz of [-12, 12]) {
      const miniBase = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.6, 2.2, 14), marbleWhite);
      miniBase.position.set(4, 17.3, dz);
      const miniDome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), goldMat);
      miniDome.position.set(4, 18.4, dz);
      sec.add(miniBase, miniDome);
    }

    // Outdoor Satire TV Debate Stage at world (57, 0)
    const stage = makeBox(7.2, 1.0, 12.5, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }));
    stage.position.set(-23, 0.5, 0);
    sec.add(stage);
    const backdrop = makeBox(0.65, 4.8, 10.5, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
    backdrop.position.set(-20, 3.4, 0);
    sec.add(backdrop);
    const banner = makeBox(
      0.72,
      1.8,
      8.8,
      new THREE.MeshStandardMaterial({ color: 0xf5b942, emissive: 0xf5b942, emissiveIntensity: 0.42 })
    );
    banner.position.set(-20.1, 4.3, 0);
    sec.add(banner);
    physics.addStaticBox(60, 3, 0, 0.5, 3, 5);

    group.add(sec);
  }

  // 4. CYBERSPIRE IT DISTRICT at (165, -40) & (165, -80)
  {
    const cyber = new THREE.Group();

    // Cyber Towers-inspired Cylindrical Tech Hub at (165, -80)
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(13, 14.2, 32, 28), glassBlue);
    cyl.position.set(165, 16, -80);
    cyl.castShadow = true;
    occluders.push(cyl);
    cyber.add(cyl);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(13.6, 0.85, 10, 32), marbleWhite);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(165, 32, -80);
    cyber.add(crown);
    physics.addStaticBox(165, 16, -80, 13.5, 16, 13.5);

    // Twin Tiered Glass Skyscrapers at (165, -10) and (168, 16)
    const t1 = makeBox(16, 48, 16, glassBlue, occluders);
    t1.position.set(165, 24, -10);
    const t1Top = makeBox(11, 8, 11, glassBlue, occluders);
    t1Top.position.set(165, 52, -10);
    const t1Spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 9, 8), goldMat);
    t1Spire.position.set(165, 60, -10);
    cyber.add(t1, t1Top, t1Spire);
    physics.addStaticBox(165, 24, -10, 8, 24, 8);

    const t2 = makeBox(15, 38, 15, glassBlue, occluders);
    t2.position.set(168, 19, 16);
    const t2Top = makeBox(10, 6, 10, glassBlue, occluders);
    t2Top.position.set(168, 41, 16);
    cyber.add(t2, t2Top);
    physics.addStaticBox(168, 19, 16, 7.5, 19, 7.5);

    // Cyber Gateway Arch spanning x = 120 road at z = -40
    const legL = makeBox(2.4, 14.5, 2.4, marbleWhite, occluders);
    legL.position.set(111, 7.25, -40);
    const legR = makeBox(2.4, 14.5, 2.4, marbleWhite, occluders);
    legR.position.set(129, 7.25, -40);
    const span = makeBox(22, 2.6, 3.4, glassBlue);
    span.position.set(120, 15.0, -40);
    cyber.add(legL, legR, span);
    physics.addStaticBox(111, 7, -40, 1.2, 7, 1.2);
    physics.addStaticBox(129, 7, -40, 1.2, 7, 1.2);

    group.add(cyber);
  }

  // 5. PARTY HQs: GULABI BHAVAN (-80, 0) & PRAJA BHAVAN (80, 80)
  const buildHQ = (x, z, accentHex, flagColor) => {
    const hq = new THREE.Group();
    hq.position.set(x, 0, z);

    const plinth = makeBox(29, 0.8, 25, sandstoneTrim);
    plinth.position.set(0, 0.4, 0);
    hq.add(plinth);

    const base = makeBox(26, 9.5, 22, marbleWhite, occluders);
    base.position.set(0, 5.15, 0);
    hq.add(base);
    physics.addStaticBox(x, 5, z, 13, 5, 11);

    const hqGlass = makeBox(26.2, 3.2, 18, new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.7 }));
    hqGlass.position.set(0, 5.4, 0);
    hq.add(hqGlass);

    const accentMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.32,
      roughness: 0.35,
    });
    const band = makeBox(26.8, 1.6, 22.8, accentMat);
    band.position.set(0, 9.8, 0);
    hq.add(band);

    const porticoDir = x < 0 ? 1 : -1;
    const portico = makeBox(7.5, 0.8, 10.5, accentMat);
    portico.position.set(porticoDir * 15, 4.4, 0);
    hq.add(portico);
    for (const pz of [-4.2, 4.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 4.2, 10), marbleWhite);
      col.position.set(porticoDir * 17.8, 2.3, pz);
      col.castShadow = true;
      hq.add(col);
    }

    // Tall Flagpole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 14.5, 10), goldMat);
    pole.position.set(porticoDir * 17, 7.25, -9);
    hq.add(pole);
    const flag = makeBox(3.8, 2.2, 0.12, new THREE.MeshStandardMaterial({ color: flagColor, roughness: 0.6 }));
    flag.position.set(porticoDir * 18.9, 13.1, -9);
    hq.add(flag);

    group.add(hq);
  };

  buildHQ(-80, 0, 0xec3b83, 0xec3b83); // Gulabi Bhavan
  buildHQ(80, 80, 0x2986ff, 0x2986ff);  // Praja Bhavan

  // 6. GRAND PARADE RALLY GROUNDS at (0, -80)
  {
    const rally = new THREE.Group();
    rally.position.set(0, 0, -80);

    const groundTex = loader?.getTextureSet('forrest_ground_01', 6, 6);
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(56, 0.2, 56),
      new THREE.MeshStandardMaterial({
        color: 0x3b6e42,
        map: groundTex?.diff || null,
        normalMap: groundTex?.nor || null,
        roughness: 0.9,
      })
    );
    ground.position.set(0, 0.05, 0);
    ground.receiveShadow = true;
    rally.add(ground);

    const stage = makeBox(19, 1.5, 10.5, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }));
    stage.position.set(0, 0.75, -18);
    rally.add(stage);

    const screenFrame = makeBox(16.5, 7.8, 1.2, new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5, roughness: 0.4 }), occluders);
    screenFrame.position.set(0, 5.4, -22.5);
    rally.add(screenFrame);
    physics.addStaticBox(0, 4, -102.5, 8.2, 4, 0.7);

    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      emissive: 0xf5b942,
      emissiveIntensity: 0.6,
    });
    const led = makeBox(14.8, 6.4, 1.3, ledMat);
    led.position.set(0, 5.4, -22.4);
    rally.add(led);
    nightMeshes.push({ mat: ledMat, dayIntensity: 0.45, nightIntensity: 1.3 });

    const podium = makeBox(2.2, 1.3, 1.4, goldMat);
    podium.position.set(0, 2.15, -14.5);
    rally.add(podium);

    for (const [tx, tz] of [[-22, -22], [22, -22], [-22, 22], [22, 22]]) {
      const tower = makeBox(0.9, 14.5, 0.9, new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6 }));
      tower.position.set(tx, 7.25, tz);
      rally.add(tower);
      physics.addStaticBox(tx, 7, -80 + tz, 0.6, 7, 0.6);
    }

    group.add(rally);
  }

  return group;
}
