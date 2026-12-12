import * as THREE from 'three';
import { buildCharacterRig, animateCharacterRig } from '../entities/CharacterModels.js';
import { FACTIONS } from '../gameplay/Factions.js';
import { SaveSystem } from '../core/SaveSystem.js';

export class MenuUI {
  constructor(engine, audio, settings, callbacks) {
    this.engine = engine;
    this.audio = audio;
    this.settings = settings;
    this.cb = callbacks;

    this.selectedLeader = 'kcr';
    this.currentScreen = 'main'; // main | charselect | playing | paused
    this.returnFromSettings = 'main';

    // 3D Character Preview Stage (elevated scenic overlook above Tank Bund)
    this.previewStage = new THREE.Group();
    this.previewStage.position.set(-40, 26, 20);
    this.previewStage.visible = false;
    this.engine.scene.add(this.previewStage);

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.35, 0.35, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.25 })
    );
    ped.position.y = -0.175;
    this.previewStage.add(ped);

    this.previewSpot = new THREE.PointLight(0xfff4e0, 1.45, 12);
    this.previewSpot.position.set(1.4, 2.3, 2.4);
    this.previewRim = new THREE.PointLight(0x38bdf8, 0.75, 10);
    this.previewRim.position.set(-1.5, 2.0, -1.8);
    this.previewStage.add(this.previewSpot, this.previewRim);

    this.previewModels = {
      kcr: buildCharacterRig('kcr'),
      revanth: buildCharacterRig('revanth'),
    };
    this.previewStage.add(this.previewModels.kcr.root);
    this.previewStage.add(this.previewModels.revanth.root);

    this.previewRot = 0;
    this.menuOrbitAngle = 0;

    this._bindButtons();
    this.refreshContinueButton();
    this.selectLeader('kcr');
  }

  _bindButtons() {
    this.screens = {
      loading: document.getElementById('loading-screen'),
      main: document.getElementById('main-menu'),
      charselect: document.getElementById('character-select'),
      settings: document.getElementById('settings-screen'),
      howto: document.getElementById('howto-screen'),
      pause: document.getElementById('pause-screen'),
    };

    document.getElementById('btn-new-game').addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onStartNewGame(this.selectedLeader);
    });

    document.getElementById('btn-select-leader').addEventListener('click', () => {
      this.audio.playClick();
      this.showCharacterSelect();
    });

    document.getElementById('btn-continue').addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onContinueGame();
    });

    document.getElementById('btn-settings').addEventListener('click', () => {
      this.audio.playClick();
      this.openSettings('main');
    });

    document.getElementById('btn-how-to-play').addEventListener('click', () => {
      this.audio.playClick();
      this.screens.howto.classList.add('active');
    });

    document.getElementById('btn-howto-close').addEventListener('click', () => {
      this.audio.playClick();
      this.screens.howto.classList.remove('active');
    });
    document.getElementById('btn-howto-ok').addEventListener('click', () => {
      this.audio.playClick();
      this.screens.howto.classList.remove('active');
    });

    // Character Select Cards
    document.querySelectorAll('[data-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playClick();
        this.selectLeader(btn.dataset.select);
      });
    });
    document.getElementById('card-kcr').addEventListener('click', () => this.selectLeader('kcr'));
    document.getElementById('card-revanth').addEventListener('click', () => this.selectLeader('revanth'));

    document.getElementById('btn-char-back').addEventListener('click', () => {
      this.audio.playClick();
      this.showMainMenu();
    });

    document.getElementById('btn-char-start').addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onStartNewGame(this.selectedLeader);
    });

    // Settings Controls
    const qSel = document.getElementById('set-quality');
    const volRange = document.getElementById('set-volume');
    const sensRange = document.getElementById('set-sensitivity');
    const dnSel = document.getElementById('set-daynight');
    const wSel = document.getElementById('set-weather');

    qSel.value = this.settings.quality;
    volRange.value = this.settings.volume;
    sensRange.value = this.settings.sensitivity;
    dnSel.value = this.settings.dayNightMode;
    if (wSel) wSel.value = this.settings.weather || 'clear';

    const saveSettings = () => {
      this.settings.quality = qSel.value;
      this.settings.volume = Number(volRange.value);
      this.settings.sensitivity = Number(sensRange.value);
      this.settings.dayNightMode = dnSel.value;
      if (wSel) {
        this.settings.weather = wSel.value;
        this.engine.setRaining(wSel.value === 'rain');
      }
      SaveSystem.saveSettings(this.settings);
      this.engine.applyQuality(this.settings.quality);
      this.audio.applyVolume();
      this.screens.settings.classList.remove('active');
      if (this.returnFromSettings === 'pause') {
        this.screens.pause.classList.add('active');
      }
    };

    document.getElementById('btn-settings-save').addEventListener('click', () => {
      this.audio.playClick();
      saveSettings();
    });
    document.getElementById('btn-settings-close').addEventListener('click', () => {
      this.audio.playClick();
      this.screens.settings.classList.remove('active');
      if (this.returnFromSettings === 'pause') {
        this.screens.pause.classList.add('active');
      }
    });

    // Pause Buttons
    document.getElementById('btn-resume').addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onResume();
    });
    document.getElementById('btn-open-dashboard').addEventListener('click', () => {
      this.audio.playClick();
      this.screens.pause.classList.remove('active');
      this.cb.onOpenDashboard();
    });
    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      this.audio.playClick();
      this.screens.pause.classList.remove('active');
      this.openSettings('pause');
    });
    document.getElementById('btn-save-exit').addEventListener('click', () => {
      this.audio.playClick();
      this.cb.onSaveAndExit();
    });
  }

  hideLoading() {
    this.screens.loading.classList.remove('active');
    this.showMainMenu();
  }

  refreshContinueButton() {
    const btn = document.getElementById('btn-continue');
    const meta = document.getElementById('continue-meta');
    const saved = SaveSystem.loadGame();
    if (saved && saved.leaderId) {
      btn.disabled = false;
      const f = FACTIONS[saved.leaderId] || FACTIONS.kcr;
      const doneCount = (saved.completedMissions || []).length;
      meta.textContent = `${f.leaderName} • ${doneCount}/5 Missions`;
    } else {
      btn.disabled = true;
      meta.textContent = '';
    }
  }

  selectLeader(id) {
    this.selectedLeader = id;
    document.getElementById('card-kcr').classList.toggle('selected', id === 'kcr');
    document.getElementById('card-revanth').classList.toggle('selected', id === 'revanth');

    const f = FACTIONS[id];
    document.getElementById('menu-leader-name').textContent = `${f.leaderName} (${f.factionName})`;
    document.getElementById('preview-leader-label').textContent = `${f.leaderName} — ${f.factionName}`;

    this.previewModels.kcr.root.visible = id === 'kcr';
    this.previewModels.revanth.root.visible = id === 'revanth';
  }

  showMainMenu() {
    this.currentScreen = 'main';
    this.previewStage.visible = false;
    this.screens.charselect.classList.remove('active');
    this.screens.pause.classList.remove('active');
    this.screens.main.classList.add('active');
    this.refreshContinueButton();
  }

  showCharacterSelect() {
    this.currentScreen = 'charselect';
    this.screens.main.classList.remove('active');
    this.screens.charselect.classList.add('active');
    this.previewStage.visible = true;
  }

  hideMenusForPlay() {
    this.currentScreen = 'playing';
    this.previewStage.visible = false;
    this.screens.main.classList.remove('active');
    this.screens.charselect.classList.remove('active');
    this.screens.pause.classList.remove('active');
    this.screens.settings.classList.remove('active');
    this.screens.howto.classList.remove('active');
  }

  showPause(flag) {
    this.currentScreen = flag ? 'paused' : 'playing';
    this.screens.pause.classList.toggle('active', flag);
  }

  openSettings(from) {
    this.returnFromSettings = from;
    this.screens.settings.classList.add('active');
  }

  updateMenuCamera(dt) {
    if (this.currentScreen === 'main') {
      // Sweeping cinematic drone flyover above Hussain Sagar, QuadMinar, and Secretariat
      this.menuOrbitAngle += dt * 0.14;
      const r = 108;
      const cx = Math.cos(this.menuOrbitAngle) * r;
      const cz = Math.sin(this.menuOrbitAngle) * r + 15;
      this.engine.camera.position.set(cx, 44 + Math.sin(this.menuOrbitAngle * 2) * 5, cz);
      this.engine.camera.lookAt(0, 8, 16);
    } else if (this.currentScreen === 'charselect') {
      this.previewRot += dt * 0.72;
      const activeRig = this.previewModels[this.selectedLeader];
      activeRig.root.rotation.y = Math.sin(this.previewRot * 0.85) * 0.65;
      animateCharacterRig(activeRig, 0, true, false, this.previewRot, dt);
      this.engine.camera.position.set(-40, 27.18, 22.7);
      this.engine.camera.lookAt(-40, 26.92, 20);
    }
  }
}
