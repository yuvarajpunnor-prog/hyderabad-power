import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const ASSET_MANIFEST = {
  // Characters
  rpm_human: './assets/models/readyplayer.me.glb',
  soldier: './assets/models/Soldier.glb',
  michelle: './assets/models/Michelle.glb',

  // Vehicles
  suv: './assets/models/suv.glb',
  suv_touring: './assets/models/suv_touring.glb',
  jeep_4x4: './assets/models/jeep_4x4.glb',
  sedan: './assets/models/sedan.glb',
  ferrari: './assets/models/ferrari.glb',
  bus: './assets/models/bus.glb',
  auto_rickshaw: './assets/models/auto_rickshaw.glb',
  motorcycle: './assets/models/motorcycle.glb',

  // City & Environment Props
  tree_broadleaf: './assets/models/tree_broadleaf.glb',
  tree_palm: './assets/models/tree_palm.glb',
  street_lamp: './assets/models/street_lamp.glb',
  traffic_light: './assets/models/traffic_light.glb',
  bazaar_arch: './assets/models/bazaar_arch.glb',
  bazaar_shop: './assets/models/bazaar_shop.glb',
};

export const TEXTURE_MANIFEST = [
  'asphalt_02',
  'large_sandstone_blocks_01',
  'brushed_concrete',
  'marble_01',
  'forrest_ground_01',
  'brick_pavement_02',
];

export class ModelLoader {
  constructor(maxAnisotropy = 4) {
    this.draco = new DRACOLoader();
    this.draco.setDecoderPath('./libs/draco/');

    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.draco);

    this.texLoader = new THREE.TextureLoader();
    this.maxAnisotropy = Math.min(maxAnisotropy, 8);

    this.gltfs = new Map();
    this.textures = new Map();
  }

  async preloadAll(onProgress) {
    const modelEntries = Object.entries(ASSET_MANIFEST);
    const total = modelEntries.length + TEXTURE_MANIFEST.length + 1;
    let done = 0;

    const tick = (label) => {
      done++;
      if (onProgress) onProgress(done / total, label);
    };

    // Load water normals
    await this._loadTexture('./assets/textures/waternormals.jpg', true, 1, 1, false)
      .then((t) => this.textures.set('waternormals', t))
      .catch(() => {});
    tick('Loading Hussain Sagar water normals...');

    // Load PBR texture sets in parallel batches
    await Promise.all(
      TEXTURE_MANIFEST.map(async (id) => {
        try {
          const [diff, nor, rough] = await Promise.all([
            this._loadTexture(`./assets/textures/${id}/diff.jpg`, true, 1, 1, true),
            this._loadTexture(`./assets/textures/${id}/nor.jpg`, true, 1, 1, false),
            this._loadTexture(`./assets/textures/${id}/rough.jpg`, true, 1, 1, false),
          ]);
          this.textures.set(id, { diff, nor, rough });
        } catch (err) {
          console.warn(`Texture set ${id} failed:`, err);
        }
        tick(`Loading PBR texture: ${id}...`);
      })
    );

    // Load GLB models in parallel
    await Promise.all(
      modelEntries.map(async ([key, url]) => {
        try {
          const gltf = await this.loader.loadAsync(url);
          this.gltfs.set(key, gltf);
        } catch (err) {
          console.warn(`GLB ${key} (${url}) failed:`, err);
        }
        tick(`Loading 3D asset: ${key}...`);
      })
    );
  }

  _loadTexture(url, repeat, rx, ry, isColor) {
    return new Promise((resolve, reject) => {
      this.texLoader.load(
        url,
        (tex) => {
          tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
          tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
          tex.repeat.set(rx, ry);
          tex.anisotropy = this.maxAnisotropy;
          tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        reject
      );
    });
  }

  getTextureSet(id, rx = 1, ry = 1) {
    const base = this.textures.get(id);
    if (!base) return null;
    if (rx === 1 && ry === 1) return base;
    const cloneWithRepeat = (t) => {
      if (!t) return null;
      const c = t.clone();
      c.repeat.set(rx, ry);
      c.needsUpdate = true;
      return c;
    };
    return {
      diff: cloneWithRepeat(base.diff),
      nor: cloneWithRepeat(base.nor),
      rough: cloneWithRepeat(base.rough),
    };
  }

  getRawTexture(id) {
    return this.textures.get(id) || null;
  }

  has(key) {
    return this.gltfs.has(key);
  }

  getAnimations(key) {
    return this.gltfs.get(key)?.animations || [];
  }

  cloneStatic(key) {
    const gltf = this.gltfs.get(key);
    if (!gltf) return null;
    return gltf.scene.clone(true);
  }

  cloneSkinned(key) {
    const gltf = this.gltfs.get(key);
    if (!gltf) return null;
    return SkeletonUtils.clone(gltf.scene);
  }

  async loadOrFallback(url, fallbackBuilder) {
    try {
      const gltf = await this.loader.loadAsync(url);
      return gltf.scene.clone(true);
    } catch {
      return fallbackBuilder();
    }
  }
}

export const sharedAssets = {
  loader: null,
};
