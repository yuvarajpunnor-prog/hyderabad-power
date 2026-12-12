import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { N8AOPass } from 'n8ao';

export class Engine {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: settings.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8ec5fc);
    this.scene.fog = new THREE.FogExp2(0xa5c9e8, 0.0018);

    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.2,
      650
    );
    this.camera.position.set(0, 35, 70);

    // Physical Atmospheric Sky
    this.sky = new Sky();
    this.sky.scale.setScalar(1200);
    this.scene.add(this.sky);
    this.sunVec = new THREE.Vector3();

    // Dynamic PMREM Environment Reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    this.envScene = new THREE.Scene();
    this.envSky = new Sky();
    this.envSky.scale.setScalar(100);
    this.envScene.add(this.envSky);
    this.envTarget = null;
    this._lastEnvBucket = -999;

    // Night Starfield Dome
    this._buildStarfield();

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdff0ff, 0x3b4252, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4dd, 2.5);
    this.sunLight.position.set(80, 120, 60);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 320;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Volumetric-style soft high-altitude cloud layer
    this.clouds = [];
    this.cloudGroup = new THREE.Group();
    this.scene.add(this.cloudGroup);
    this._buildClouds();

    // Rain Particle System
    this.isRaining = settings.weather === 'rain';
    this.rainIntensity = this.isRaining ? 1 : 0;
    this.weatherListeners = [];
    this._buildRain();

    // Time of day (hours 0..24), starts at crisp morning 10:00
    this.timeOfDay = 10.2;
    this.isNight = false;
    this.nightListeners = [];

    // Post-Processing Composer
    this.composer = null;
    this.n8aoPass = null;
    this.bloomPass = null;
    this.useComposer = false;
    this._initPostProcessing();

    this.applyQuality(settings.quality || 'medium');
    this._updateEnvironmentMap(true);

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  _buildStarfield() {
    const count = 700;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.12 + Math.random() * 0.88);
      const r = 460;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 1.8,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.stars = new THREE.Points(geo, this.starMat);
    this.scene.add(this.stars);
  }

  _buildClouds() {
    // Soft translucent multi-layered billboard-like cloud decks (much cleaner than sphere puffs)
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.5, 'rgba(241,245,249,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const cloudTex = new THREE.CanvasTexture(canvas);

    this.cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const planeGeo = new THREE.PlaneGeometry(54, 34);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(planeGeo, this.cloudMat);
      m.rotation.x = Math.PI * 0.5;
      m.rotation.z = Math.random() * Math.PI;
      m.position.set(
        (Math.random() - 0.5) * 480,
        96 + (i % 4) * 9,
        (Math.random() - 0.5) * 480
      );
      m.scale.setScalar(0.9 + Math.random() * 1.1);
      m.userData.speed = 1.1 + Math.random() * 1.4;
      this.clouds.push(m);
      this.cloudGroup.add(m);
    }
  }

  _buildRain() {
    this.rainCount = 1800;
    const positions = new Float32Array(this.rainCount * 6);
    this.rainSeeds = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      const x = (Math.random() - 0.5) * 90;
      const y = Math.random() * 44;
      const z = (Math.random() - 0.5) * 90;
      this.rainSeeds[i * 3] = x;
      this.rainSeeds[i * 3 + 1] = y;
      this.rainSeeds[i * 3 + 2] = z;
      const idx = i * 6;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
      positions[idx + 3] = x - 0.14;
      positions[idx + 4] = y - 1.35;
      positions[idx + 5] = z - 0.08;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = this.isRaining;
    this.scene.add(this.rainLines);
  }

  _initPostProcessing() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    try {
      this.n8aoPass = new N8AOPass(this.scene, this.camera, w, h);
      this.n8aoPass.configuration.aoRadius = 1.8;
      this.n8aoPass.configuration.distanceFalloff = 1.0;
      this.n8aoPass.configuration.intensity = 1.65;
      this.n8aoPass.configuration.aoSamples = 8;
      this.n8aoPass.configuration.denoiseSamples = 4;
      this.composer.addPass(this.n8aoPass);
    } catch (e) {
      console.warn('N8AOPass unavailable, skipping AO:', e);
      this.n8aoPass = null;
    }

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.15, 0.35, 1.85);
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  applyQuality(quality) {
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.renderer.setPixelRatio(Math.min(dpr, 1));
      this.renderer.shadowMap.enabled = false;
      this.camera.far = 420;
      this.useComposer = false;
    } else if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.camera.far = 680;
      this.useComposer = true;
      if (this.n8aoPass) this.n8aoPass.enabled = true;
      if (this.bloomPass) this.bloomPass.enabled = true;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.shadow.mapSize.set(1536, 1536);
      this.camera.far = 580;
      this.useComposer = true;
      if (this.n8aoPass) this.n8aoPass.enabled = false;
      if (this.bloomPass) this.bloomPass.enabled = true;
    }

    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.camera.updateProjectionMatrix();
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
    }
    if (this.n8aoPass && this.n8aoPass.setSize) {
      this.n8aoPass.setSize(w, h);
    }
  }

  onNightChange(cb) {
    this.nightListeners.push(cb);
  }

  onWeatherChange(cb) {
    this.weatherListeners.push(cb);
  }

  setRaining(flag) {
    this.isRaining = Boolean(flag);
    this.rainLines.visible = this.isRaining;
    for (const cb of this.weatherListeners) cb(this.isRaining);
  }

  toggleRain() {
    this.setRaining(!this.isRaining);
    return this.isRaining;
  }

  setTimePreset(hour) {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this._updateEnvironmentMap(true);
  }

  _updateEnvironmentMap(force = false) {
    const bucket = Math.floor(this.timeOfDay * 2); // refresh at most twice per simulated hour
    if (!force && bucket === this._lastEnvBucket) return;
    this._lastEnvBucket = bucket;

    const u = this.sky.material.uniforms;
    const eu = this.envSky.material.uniforms;
    eu.turbidity.value = u.turbidity.value;
    eu.rayleigh.value = u.rayleigh.value;
    eu.mieCoefficient.value = u.mieCoefficient.value;
    eu.mieDirectionalG.value = u.mieDirectionalG.value;
    eu.sunPosition.value.copy(u.sunPosition.value);

    const newEnv = this.pmrem.fromScene(this.envScene, 0.04);
    if (this.envTarget) this.envTarget.dispose();
    this.envTarget = newEnv;
    this.scene.environment = newEnv.texture;
  }

  update(dt, focusPos) {
    const cx = focusPos ? focusPos.x : 0;
    const cz = focusPos ? focusPos.z : 0;

    // Move clouds
    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 260) c.position.x = -260;
    }

    // Smooth rain intensity
    const targetRain = this.isRaining ? 1 : 0;
    this.rainIntensity = THREE.MathUtils.lerp(this.rainIntensity, targetRain, Math.min(1, dt * 2.5));
    if (this.isRaining) {
      this.rainLines.position.set(cx, 0, cz);
      const posArr = this.rainLines.geometry.attributes.position.array;
      for (let i = 0; i < this.rainCount; i++) {
        let y = this.rainSeeds[i * 3 + 1] - 34 * dt;
        if (y < 0) y += 44;
        this.rainSeeds[i * 3 + 1] = y;
        const x = this.rainSeeds[i * 3];
        const z = this.rainSeeds[i * 3 + 2];
        const idx = i * 6;
        posArr[idx] = x;
        posArr[idx + 1] = y;
        posArr[idx + 2] = z;
        posArr[idx + 3] = x - 0.16;
        posArr[idx + 4] = y - 1.4;
        posArr[idx + 5] = z - 0.08;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Day/Night cycle
    const mode = this.settings.dayNightMode || 'normal';
    if (mode === 'frozen-day') {
      this.timeOfDay = 12.5;
    } else if (mode === 'frozen-sunset') {
      this.timeOfDay = 17.85;
    } else if (mode === 'frozen-night') {
      this.timeOfDay = 21.5;
    } else {
      const speed = mode === 'fast' ? 0.35 : 0.065;
      this.timeOfDay = (this.timeOfDay + dt * speed) % 24;
    }

    // Physical Sun & Sky Angles
    const angle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunSin = Math.sin(angle);
    const sunCos = Math.cos(angle);
    const elevationDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(sunSin, -0.95, 0.95)));
    const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
    const theta = THREE.MathUtils.degToRad(150);

    this.sunVec.setFromSphericalCoords(1, phi, theta);
    const skyU = this.sky.material.uniforms;
    skyU.sunPosition.value.copy(this.sunVec);

    const daylight = THREE.MathUtils.clamp((sunSin + 0.12) / 0.95, 0, 1);
    const sunset = THREE.MathUtils.clamp(1 - Math.abs(sunSin) * 3.4, 0, 1) * (this.timeOfDay > 5 && this.timeOfDay < 20 ? 1 : 0);

    // Tune sky scattering for daylight, sunset, and rainy overcast
    skyU.turbidity.value = THREE.MathUtils.lerp(2.8, 12.0, Math.max(sunset * 0.85, this.rainIntensity * 0.95));
    skyU.rayleigh.value = THREE.MathUtils.lerp(1.4, 3.6, sunset) * (1 - this.rainIntensity * 0.65);
    skyU.mieCoefficient.value = THREE.MathUtils.lerp(0.004, 0.025, sunset);
    skyU.mieDirectionalG.value = 0.82;

    // Position directional sun/moon light over player focus
    const lightY = Math.max(sunSin * 140, 22);
    this.sunLight.position.set(cx + sunCos * 120, lightY, cz + 55);
    this.sunLight.target.position.set(cx, 0, cz);
    this.sunLight.target.updateMatrixWorld();

    // Fog & Ambient tuning
    const dayFog = new THREE.Color(0x9fc4e6);
    const sunsetFog = new THREE.Color(0xd98057);
    const nightFog = new THREE.Color(0x091124);
    const rainFog = new THREE.Color(0x475569);

    const fogColor = nightFog.clone().lerp(dayFog, daylight);
    if (sunset > 0.05) fogColor.lerp(sunsetFog, sunset * 0.52);
    if (this.rainIntensity > 0.02) fogColor.lerp(rainFog, this.rainIntensity * 0.65 * daylight + 0.15);

    this.scene.fog.color.copy(fogColor);
    this.scene.fog.density = THREE.MathUtils.lerp(0.0028, 0.0014, daylight) + this.rainIntensity * 0.0024;
    this.scene.background.copy(fogColor);

    const rainDim = 1 - this.rainIntensity * 0.42;
    this.sunLight.intensity = THREE.MathUtils.lerp(0.28, 1.85, daylight) * rainDim;
    this.sunLight.color.setHex(
      sunset > 0.25 ? 0xffae6e : daylight < 0.2 ? 0x7c9ae6 : 0xfff5e4
    );
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.32, 0.58, daylight);
    this.hemiLight.color.setHex(daylight < 0.25 ? 0x3b4f7a : 0xdff0ff);

    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.06, 0.88, daylight) * (1 - this.rainIntensity * 0.08);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.28, 0.62, daylight);

    this.cloudMat.opacity = THREE.MathUtils.lerp(0.22, 0.62, daylight) + this.rainIntensity * 0.25;
    this.cloudMat.color.setHex(this.isRaining ? 0x64748b : sunset > 0.3 ? 0xfdba74 : 0xffffff);

    this.starMat.opacity = THREE.MathUtils.clamp((0.22 - daylight) * 4.5, 0, 0.85) * (1 - this.rainIntensity);
    this.stars.position.set(cx, 0, cz);
    this.sky.position.set(cx, 0, cz);

    this._updateEnvironmentMap(false);

    const nowNight = daylight < 0.26;
    if (nowNight !== this.isNight) {
      this.isNight = nowNight;
      for (const cb of this.nightListeners) cb(this.isNight);
    }
  }

  getFormattedTime() {
    const hrs = Math.floor(this.timeOfDay) % 24;
    const mins = Math.floor((this.timeOfDay % 1) * 60);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  render() {
    if (this.useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
