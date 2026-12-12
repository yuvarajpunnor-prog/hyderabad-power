import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { sharedAssets } from '../core/ModelLoader.js';
import { createFabricTexture } from '../core/PBRMaterials.js';

let fabricTex = null;
const retargetedCache = new Map();

function getFabricTex() {
  if (!fabricTex) fabricTex = createFabricTexture();
  return fabricTex;
}

function findLargestSkinnedMesh(root) {
  let best = null;
  let bestCount = -1;
  root.traverse((obj) => {
    if (obj.isSkinnedMesh && obj.skeleton) {
      const count = obj.skeleton.bones.length;
      if (count > bestCount) {
        bestCount = count;
        best = obj;
      }
    }
  });
  return best;
}

/**
 * Retargets Soldier.glb's Idle/Walk/Run clips onto a throwaway clone of targetKey
 * so actual spawned characters keep their exact rest pose and feet on y=0.
 */
function getRetargetedClips(targetKey) {
  if (retargetedCache.has(targetKey)) {
    return retargetedCache.get(targetKey);
  }
  const loader = sharedAssets.loader;
  if (!loader || !loader.has('soldier') || !loader.has(targetKey)) return {};

  const soldierAnims = loader.getAnimations('soldier');
  if (!soldierAnims.length) return {};

  // Soldier.glb faces -Z natively; rotate PI on Y so its +Z matches RPM and Michelle
  const sourceWrapper = new THREE.Group();
  const sourceModel = loader.cloneSkinned('soldier');
  sourceModel.rotation.y = Math.PI;
  sourceWrapper.add(sourceModel);
  sourceWrapper.updateMatrixWorld(true);

  const targetClone = loader.cloneSkinned(targetKey);
  targetClone.updateMatrixWorld(true);

  const sourceMesh = findLargestSkinnedMesh(sourceModel);
  const targetMesh = findLargestSkinnedMesh(targetClone);
  if (!sourceMesh || !targetMesh) return {};

  const isRPM = targetKey === 'rpm_human';
  const options = {
    hip: 'mixamorig:Hips',
    hipInfluence: new THREE.Vector3(0, 0.2, 0),
    preserveBoneMatrix: true,
    preserveBonePositions: true,
    useTargetMatrix: false,
    useFirstFramePosition: true,
    getBoneName: (bone) => (isRPM ? `mixamorig:${bone.name}` : bone.name),
  };

  const result = {};
  for (const clipName of ['Idle', 'Walk', 'Run']) {
    const srcClip = soldierAnims.find((a) => a.name === clipName);
    if (!srcClip) continue;
    try {
      const retargeted = SkeletonUtils.retargetClip(targetMesh, sourceMesh, srcClip, options);
      retargeted.tracks = retargeted.tracks.map((tr) => {
        const m = tr.name.match(/^\.bones\[(.+?)\]\.(.+)$/);
        if (m) {
          tr.name = `${m[1]}.${m[2]}`;
        }
        return tr;
      });
      retargeted.name = clipName;
      result[clipName] = retargeted;
    } catch (e) {
      console.warn(`Retarget ${clipName} -> ${targetKey} failed:`, e);
    }
  }

  retargetedCache.set(targetKey, result);
  return result;
}

/**
 * Sculpted realistic layered 3D hair cap mounted to Head bone.
 * Coordinates verified from RPM Head/LeftEye/HeadTop_End bone local space:
 * LeftEye=(+0.030, +0.088, +0.082), HeadTop_End=(0, +0.226, +0.037).
 */
function createHairStyle(style = 'swept', colorHex = 0x18181b) {
  const g = new THREE.Group();
  const hairMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.72,
    metalness: 0.04,
  });

  // Main cranial hair cap
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.108, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  crown.scale.set(0.95, 1.02, 1.12);
  crown.position.set(0, 0.125, -0.004);
  crown.rotation.x = -0.18;
  crown.castShadow = true;
  g.add(crown);

  // Back-of-head occipital hair volume
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.102, 18, 14), hairMat);
  back.scale.set(0.92, 0.96, 0.75);
  back.position.set(0, 0.095, -0.044);
  g.add(back);

  // Side temple sweeps & sideburns
  for (const side of [-1, 1]) {
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.075, 0.078), hairMat);
    temple.position.set(side * 0.086, 0.102, 0.008);
    temple.rotation.z = side * -0.12;
    g.add(temple);
  }

  if (style === 'kcr') {
    // Swept-back distinguished silver-grey hair wave
    const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), hairMat);
    sweep.scale.set(1.06, 0.56, 1.05);
    sweep.position.set(-0.008, 0.172, 0.022);
    sweep.rotation.x = -0.25;
    sweep.rotation.z = 0.08;
    g.add(sweep);
  } else if (style === 'revanth') {
    // Full thick combed-back dark hair with natural front volume
    const pompadour = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), hairMat);
    pompadour.scale.set(1.02, 0.62, 1.08);
    pompadour.position.set(0.01, 0.176, 0.028);
    pompadour.rotation.x = -0.22;
    g.add(pompadour);
  }

  return g;
}

/**
 * Curved dark-rimmed eyeglasses aligned directly over RPM LeftEye/RightEye (+-0.030, +0.088, +0.108).
 */
function createSpectacles() {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.28,
    metalness: 0.45,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.05,
    metalness: 0.05,
    transmission: 0.6,
    transparent: true,
    opacity: 0.38,
  });

  const rimGeo = new THREE.TorusGeometry(0.021, 0.0026, 8, 22);
  const lensGeo = new THREE.CircleGeometry(0.02, 18);

  const eyeY = 0.088;
  const eyeZ = 0.108;

  const rimL = new THREE.Mesh(rimGeo, frameMat);
  rimL.position.set(-0.03, eyeY, eyeZ);
  const rimR = new THREE.Mesh(rimGeo, frameMat);
  rimR.position.set(0.03, eyeY, eyeZ);

  const lensL = new THREE.Mesh(lensGeo, lensMat);
  lensL.position.set(-0.03, eyeY, eyeZ);
  const lensR = new THREE.Mesh(lensGeo, lensMat);
  lensR.position.set(0.03, eyeY, eyeZ);

  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.02, 6), frameMat);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, eyeY + 0.003, eyeZ + 0.002);

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.0035, 0.095), frameMat);
  armL.position.set(-0.052, eyeY + 0.002, eyeZ - 0.048);
  const armR = armL.clone();
  armR.position.x = 0.052;

  g.add(rimL, rimR, lensL, lensR, bridge, armL, armR);
  return g;
}

/**
 * Sculpted moustache aligned cleanly on upper lip (y=+0.044, z=+0.112).
 */
function createMoustache(color = 0x18181b) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.026, 0.041, 0.104),
    new THREE.Vector3(-0.013, 0.047, 0.114),
    new THREE.Vector3(0, 0.048, 0.117),
    new THREE.Vector3(0.013, 0.047, 0.114),
    new THREE.Vector3(0.026, 0.041, 0.104),
  ]);
  const geo = new THREE.TubeGeometry(curve, 14, 0.0038, 6, false);
  const m = new THREE.Mesh(geo, mat);
  g.add(m);
  return g;
}

/**
 * Sculpted draped silk shawl / sash attached to Spine2 bone.
 */
function createDrapedShawl(primaryHex, secondaryHex = null, thirdHex = null) {
  const g = new THREE.Group();
  const tex = getFabricTex();
  const mat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.65,
    bumpMap: tex,
    bumpScale: 0.004,
    side: THREE.DoubleSide,
  });

  // Collar wrap around neck/shoulders
  const collarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.13, 0.16, 0.04),
    new THREE.Vector3(-0.10, 0.20, -0.09),
    new THREE.Vector3(0, 0.21, -0.11),
    new THREE.Vector3(0.10, 0.20, -0.09),
    new THREE.Vector3(0.13, 0.16, 0.05),
  ]);
  const collar = new THREE.Mesh(new THREE.TubeGeometry(collarCurve, 18, 0.028, 8, false), mat);
  collar.castShadow = true;
  g.add(collar);

  // Front draped panel
  const drapeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.13, 0.16, 0.05),
    new THREE.Vector3(-0.115, 0.04, 0.128),
    new THREE.Vector3(-0.10, -0.14, 0.132),
    new THREE.Vector3(-0.09, -0.28, 0.12),
  ]);
  const drape = new THREE.Mesh(new THREE.TubeGeometry(drapeCurve, 14, 0.036, 6, false), mat);
  drape.scale.set(1.2, 1, 0.42);
  drape.castShadow = true;
  g.add(drape);

  if (secondaryHex !== null) {
    const trimMat = new THREE.MeshStandardMaterial({
      color: secondaryHex,
      roughness: 0.58,
      bumpMap: tex,
      bumpScale: 0.003,
    });
    const sashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.13, 0.17, 0.05),
      new THREE.Vector3(0.05, 0.04, 0.132),
      new THREE.Vector3(-0.05, -0.10, 0.132),
      new THREE.Vector3(-0.12, -0.22, 0.09),
    ]);
    const sash = new THREE.Mesh(new THREE.TubeGeometry(sashCurve, 16, 0.024, 6, false), trimMat);
    sash.scale.set(1.3, 1, 0.35);
    g.add(sash);
  }

  if (thirdHex !== null) {
    const greenMat = new THREE.MeshStandardMaterial({ color: thirdHex, roughness: 0.58 });
    const greenCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.10, 0.17, 0.055),
      new THREE.Vector3(0.02, 0.04, 0.136),
      new THREE.Vector3(-0.08, -0.10, 0.134),
    ]);
    const greenStripe = new THREE.Mesh(new THREE.TubeGeometry(greenCurve, 14, 0.015, 6, false), greenMat);
    greenStripe.scale.set(1.2, 1, 0.3);
    g.add(greenStripe);
  }

  return g;
}

export function buildCharacterRig(type = 'citizen', options = {}) {
  const loader = sharedAssets.loader;

  // Use Soldier.glb natively for security escorts
  if (type === 'security' && loader?.has('soldier')) {
    const root = new THREE.Group();
    const model = loader.cloneSkinned('soldier');
    model.rotation.y = Math.PI;
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material = obj.material.clone();
          if (obj.name.includes('visor')) {
            obj.material.color.setHex(0x090d16);
            obj.material.metalness = 0.9;
            obj.material.roughness = 0.1;
          } else {
            obj.material.color.setHex(0x1f2937);
            obj.material.roughness = 0.68;
          }
        }
      }
    });
    root.add(model);

    const mixer = new THREE.AnimationMixer(model);
    const anims = loader.getAnimations('soldier');
    const actions = {};
    for (const name of ['Idle', 'Walk', 'Run']) {
      const clip = anims.find((a) => a.name === name);
      if (clip) actions[name] = mixer.clipAction(clip);
    }
    if (actions.Idle) actions.Idle.play();

    return {
      root,
      model,
      mixer,
      actions,
      activeAction: actions.Idle || null,
      morphMeshes: [],
      isGLB: true,
    };
  }

  // Use Michelle.glb for female advisors/supporters/citizens
  if (options.female && loader?.has('michelle')) {
    const root = new THREE.Group();
    const model = loader.cloneSkinned('michelle');
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material = obj.material.clone();
          if (options.shirtColor) {
            obj.material.color.lerp(new THREE.Color(options.shirtColor), 0.35);
          }
        }
      }
    });
    root.add(model);

    const mixer = new THREE.AnimationMixer(model);
    const clips = getRetargetedClips('michelle');
    const actions = {};
    for (const [k, clip] of Object.entries(clips)) {
      actions[k] = mixer.clipAction(clip);
    }
    const dance = loader.getAnimations('michelle').find((a) => a.name === 'SambaDance');
    if (dance) actions.Cheer = mixer.clipAction(dance);
    if (actions.Idle) actions.Idle.play();

    return {
      root,
      model,
      mixer,
      actions,
      activeAction: actions.Idle || null,
      morphMeshes: [],
      isGLB: true,
    };
  }

  // Primary Realistic Human Avatar: Ready Player Me GLB
  if (loader?.has('rpm_human')) {
    const root = new THREE.Group();
    const model = loader.cloneSkinned('rpm_human');
    const tex = getFabricTex();
    const morphMeshes = [];

    const isKCR = type === 'kcr';
    const isRevanth = type === 'revanth';

    const skinTint = new THREE.Color(
      options.skinColor ?? (isKCR ? 0xd4a17a : isRevanth ? 0xcf9970 : 0xc9966e)
    );
    // Natural off-white cotton albedo (avoids HDR white bloom!)
    const topColor = new THREE.Color(
      isKCR ? 0xdce2ea : isRevanth ? 0xe2e8f0 : (options.shirtColor ?? 0xdbe4f0)
    );
    const bottomColor = new THREE.Color(
      isKCR ? 0xdce2ea : isRevanth ? 0x1e293b : (options.pantsColor ?? 0x1e293b)
    );
    const hairColorHex = isKCR ? 0xcbd5e1 : isRevanth ? 0x18181b : (options.hairColor ?? 0x1e293b);

    let headBone = null;
    let spine2Bone = null;
    let rightHandBone = null;
    let hipsBone = null;

    model.traverse((obj) => {
      if (obj.isBone) {
        if (obj.name === 'Head') headBone = obj;
        else if (obj.name === 'Spine2') spine2Bone = obj;
        else if (obj.name === 'RightHand') rightHandBone = obj;
        else if (obj.name === 'Hips') hipsBone = obj;
      }

      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
        morphMeshes.push(obj);
      }

      if (obj.name === 'Wolf3D_Headwear') {
        obj.visible = Boolean(options.keepCap);
      }
      if (obj.name === 'Wolf3D_Beard') {
        obj.visible = Boolean(options.keepBeard);
      }

      if (!obj.material) return;
      obj.material = obj.material.clone();
      const matName = obj.material.name || obj.name;

      if (matName.includes('Skin') || matName.includes('Body')) {
        obj.material.color.copy(skinTint);
        obj.material.roughness = 0.6;
        obj.material.metalness = 0.02;
      } else if (matName.includes('Outfit_Top')) {
        obj.material.map = null;
        obj.material.color.copy(topColor);
        obj.material.roughness = 0.82;
        obj.material.metalness = 0.0;
        obj.material.bumpMap = tex;
        obj.material.bumpScale = 0.004;
      } else if (matName.includes('Outfit_Bottom')) {
        obj.material.map = null;
        obj.material.color.copy(bottomColor);
        obj.material.roughness = 0.84;
        obj.material.metalness = 0.0;
        obj.material.bumpMap = tex;
        obj.material.bumpScale = 0.004;
      } else if (matName.includes('Outfit_Footwear')) {
        obj.material.map = null;
        obj.material.color.setHex(0x111827);
        obj.material.roughness = 0.45;
      } else if (obj.name === 'Mesh' || matName.includes('Hair')) {
        obj.material.color.setHex(hairColorHex);
        obj.material.roughness = 0.68;
      } else if (matName.includes('Beard')) {
        obj.material.color.setHex(hairColorHex);
      } else if (matName.includes('Eye')) {
        obj.material.roughness = 0.14;
        obj.material.metalness = 0.05;
      }
      obj.material.needsUpdate = true;
    });

    // Attach realistic sculpted hair & facial features to Head bone
    if (headBone && !options.keepCap) {
      headBone.add(createHairStyle(isKCR ? 'kcr' : isRevanth ? 'revanth' : 'swept', hairColorHex));
    }

    if (isKCR) {
      if (headBone) headBone.add(createSpectacles());
      if (spine2Bone) spine2Bone.add(createDrapedShawl(0xec3b83, null, null));
      if (hipsBone) {
        const kurtaHem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.165, 0.21, 0.26, 16, 1, true),
          new THREE.MeshStandardMaterial({
            color: 0xdce2ea,
            roughness: 0.82,
            bumpMap: tex,
            bumpScale: 0.004,
            side: THREE.DoubleSide,
          })
        );
        kurtaHem.position.set(0, -0.07, 0);
        kurtaHem.castShadow = true;
        hipsBone.add(kurtaHem);
      }
    } else if (isRevanth) {
      if (headBone) headBone.add(createMoustache(0x18181b));
      if (spine2Bone) spine2Bone.add(createDrapedShawl(0x2986ff, 0xf97316, 0x16a34a));
    } else if (type === 'supporter' && options.factionColor && spine2Bone) {
      spine2Bone.add(createDrapedShawl(options.factionColor, null, null));
    }

    // Optional party flag for rally supporters
    if (type === 'supporter' && options.withFlag && options.factionColor && rightHandBone) {
      const flagGroup = new THREE.Group();
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 1.05, 8),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.4, roughness: 0.3 })
      );
      stick.position.set(0, 0.42, 0.04);
      stick.rotation.x = 0.22;
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.34, 0.48),
        new THREE.MeshStandardMaterial({ color: options.factionColor, roughness: 0.65 })
      );
      flag.position.set(0, 0.78, 0.32);
      flagGroup.add(stick, flag);
      rightHandBone.add(flagGroup);
    }

    root.add(model);

    const mixer = new THREE.AnimationMixer(model);
    const clips = getRetargetedClips('rpm_human');
    const actions = {};
    for (const [k, clip] of Object.entries(clips)) {
      actions[k] = mixer.clipAction(clip);
    }
    if (actions.Idle) actions.Idle.play();

    return {
      root,
      model,
      mixer,
      actions,
      activeAction: actions.Idle || null,
      morphMeshes,
      headBone,
      rightArmBone: model.getObjectByName('RightArm'),
      leftArmBone: model.getObjectByName('LeftArm'),
      isGLB: true,
    };
  }

  return { root: new THREE.Group(), actions: {}, morphMeshes: [], isGLB: false };
}

function crossFade(rig, nextName, duration = 0.22) {
  const next = rig.actions?.[nextName];
  if (!next || next === rig.activeAction) return;
  next.reset();
  next.enabled = true;
  next.setEffectiveWeight(1);
  next.play();
  if (rig.activeAction) {
    rig.activeAction.crossFadeTo(next, duration, true);
  }
  rig.activeAction = next;
}

export function animateCharacterRig(rig, speed, isGrounded, isCheering, time, dt = 0.016) {
  if (!rig || !rig.mixer) return;

  if (isCheering) {
    if (rig.actions.Cheer) {
      crossFade(rig, 'Cheer', 0.25);
    } else {
      crossFade(rig, 'Idle', 0.25);
    }
    rig.mixer.update(dt);
    if (rig.rightArmBone && !rig.actions.Cheer) {
      rig.rightArmBone.rotation.z = -1.9 + Math.sin(time * 7.5) * 0.28;
      rig.rightArmBone.rotation.x = -0.35;
    }
    rig.model.position.y = Math.abs(Math.sin(time * 5.2)) * 0.08;
  } else if (!isGrounded) {
    crossFade(rig, 'Run', 0.14);
    if (rig.actions.Run) rig.actions.Run.setEffectiveTimeScale(0.35);
    rig.mixer.update(dt);
  } else if (speed > 6.5) {
    crossFade(rig, 'Run', 0.18);
    if (rig.actions.Run) rig.actions.Run.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 7.2, 0.85, 1.45));
    rig.mixer.update(dt);
    rig.model.position.y = 0;
  } else if (speed > 0.45) {
    crossFade(rig, 'Walk', 0.2);
    if (rig.actions.Walk) rig.actions.Walk.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 3.6, 0.75, 1.45));
    rig.mixer.update(dt);
    rig.model.position.y = 0;
  } else {
    crossFade(rig, 'Idle', 0.24);
    rig.mixer.update(dt);
    rig.model.position.y = 0;
  }

  // Natural facial expressions (smile & subtle speech/cheer animation)
  if (rig.morphMeshes?.length) {
    const smileVal = isCheering ? 0.85 : 0.2 + Math.sin(time * 0.9) * 0.08;
    const openVal = isCheering ? Math.max(0, Math.sin(time * 6.5) * 0.45) : 0;
    for (const m of rig.morphMeshes) {
      const dict = m.morphTargetDictionary;
      if (dict.mouthSmile !== undefined) m.morphTargetInfluences[dict.mouthSmile] = smileVal;
      if (dict.mouthOpen !== undefined) m.morphTargetInfluences[dict.mouthOpen] = openVal;
    }
  }
}
