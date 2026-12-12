import * as THREE from 'three';
import { SaveSystem } from './core/SaveSystem.js';
import { Engine } from './core/Engine.js';
import { ModelLoader, sharedAssets } from './core/ModelLoader.js';
import { PhysicsWorld } from './core/Physics.js';
import { InputManager } from './core/InputManager.js';
import { AudioManager } from './core/AudioManager.js';
import { CityBuilder } from './world/CityBuilder.js';
import { TrafficSystem } from './world/TrafficSystem.js';
import { PlayerController } from './entities/PlayerController.js';
import { VehicleSystem } from './entities/VehicleSystem.js';
import { NPCSystem } from './entities/NPCSystem.js';
import { FACTIONS } from './gameplay/Factions.js';
import { ElectionSystem } from './gameplay/ElectionSystem.js';
import { MissionSystem } from './gameplay/MissionSystem.js';
import { HUD } from './ui/HUD.js';
import { MenuUI } from './ui/MenuUI.js';
import { DialogUI } from './ui/DialogUI.js';

async function bootstrap() {
  const loadingBar = document.getElementById('loading-bar-fill');
  const loadingStatus = document.getElementById('loading-status');
  const setProgress = (pct, msg) => {
    loadingBar.style.width = `${pct}%`;
    loadingStatus.textContent = msg;
  };

  setProgress(12, 'Initializing WebGL PBR Engine & Sky...');
  const settings = SaveSystem.loadSettings();
  const canvas = document.getElementById('game-canvas');
  const engine = new Engine(canvas, settings);
  const audio = new AudioManager(settings);
  const input = new InputManager(canvas, settings);

  const modelLoader = new ModelLoader(engine.renderer.capabilities.getMaxAnisotropy());
  sharedAssets.loader = modelLoader;

  await modelLoader.preloadAll((frac, label) => {
    setProgress(14 + Math.round(frac * 46), label);
  });

  setProgress(66, 'Initializing Rapier 3D Physics WASM...');
  const physics = new PhysicsWorld();
  await physics.init();

  setProgress(80, 'Constructing Hyderabad Metropolis, Tank Bund & Flyover...');
  const city = new CityBuilder(engine, physics);
  city.build();

  const traffic = new TrafficSystem(engine, city);
  traffic.spawnTraffic();

  const player = new PlayerController(engine, physics, input, audio);
  const vehicles = new VehicleSystem(engine, physics, input, audio);
  const npcs = new NPCSystem(engine, audio);
  const election = new ElectionSystem();
  const hud = new HUD();

  let gameMode = 'menu'; // menu | playing | paused | modal
  let paused = false;

  const setGameplayInput = (enabled) => {
    input.setEnabled(enabled);
  };

  const missions = new MissionSystem(engine, city, election, audio, {
    onToast: (msg) => hud.showToast(msg),
    onMissionComplete: (def) => {
      hud.showToast(`COMPLETED ${def.title}! +₹${def.reward.money}L, +${def.reward.reputation} Rep, +${def.reward.support}% Support`, 4.8);
      SaveSystem.saveGame(election.exportState());
    },
    onAllMissionsComplete: () => {
      hud.showToast('ALL 5 MISSIONS COMPLETE! Press TAB to hold the Grand Election Finale!', 6.0);
      SaveSystem.saveGame(election.exportState());
    },
    onStartDebate: (doneCb) => {
      dialogs.startDebate(doneCb);
    },
  });

  const dialogs = new DialogUI(audio, election, npcs, missions, {
    onToast: (msg) => hud.showToast(msg),
    onModalOpened: () => {
      gameMode = 'modal';
      setGameplayInput(false);
    },
    onModalClosed: () => {
      if (gameMode !== 'menu') {
        gameMode = 'playing';
        paused = false;
        setGameplayInput(true);
      }
    },
    onSaveProgress: () => SaveSystem.saveGame(election.exportState()),
    getPlayerPos: () => player.position,
    onReturnToMenu: () => returnToMenu(),
  });

  const startPlaySession = (leaderId, savedState = null) => {
    audio.init();
    if (savedState) {
      election.loadState(savedState);
    } else {
      election.reset(leaderId);
      SaveSystem.saveGame(election.exportState());
    }

    const faction = FACTIONS[election.leaderId];
    player.spawn(election.leaderId, faction.spawnPos);
    vehicles.spawnFleet(election.leaderId);
    npcs.spawnAll(election.leaderId);

    for (const mid of election.recruitedIds) {
      const mDef = faction.teamMembers.find((m) => m.id === mid);
      if (mDef && mDef.canFollow) {
        npcs.spawnFollower(mDef, faction.primaryColor, faction.spawnPos);
      }
    }

    missions.syncFromSaved(election.completedMissions);

    menuUI.hideMenusForPlay();
    hud.setVisible(true);
    gameMode = 'playing';
    paused = false;
    setGameplayInput(true);

    hud.showToast(`Welcome, ${faction.leaderName}! Talk to your Campaign Manager (F) or follow the gold beacon!`, 5.0);
  };

  const returnToMenu = () => {
    SaveSystem.saveGame(election.exportState());
    audio.updateVehicleEngine(false, 0);
    hud.setVisible(false);
    dialogs.closeAll();
    gameMode = 'menu';
    paused = false;
    setGameplayInput(false);
    menuUI.showMainMenu();
  };

  const menuUI = new MenuUI(engine, audio, settings, {
    onStartNewGame: (leaderId) => startPlaySession(leaderId, null),
    onContinueGame: () => {
      const saved = SaveSystem.loadGame();
      if (saved) startPlaySession(saved.leaderId, saved);
    },
    onResume: () => {
      paused = false;
      gameMode = 'playing';
      menuUI.showPause(false);
      setGameplayInput(true);
    },
    onOpenDashboard: () => {
      menuUI.showPause(false);
      dialogs.openDashboard();
    },
    onSaveAndExit: () => returnToMenu(),
  });

  // Weather & Time Cycle Helpers
  const toggleWeather = () => {
    const rain = engine.toggleRain();
    settings.weather = rain ? 'rain' : 'clear';
    SaveSystem.saveSettings(settings);
    hud.showToast(rain ? 'Monsoon Rain Activated — Wet-road reflections ON' : 'Clear Hyderabad Sky Restored', 2.8);
  };

  const timePresets = [
    { hour: 11.0, label: 'Bright Daylight (11:00)' },
    { hour: 17.85, label: 'Golden Sunset (17:50)' },
    { hour: 21.5, label: 'Night City Lights (21:30)' },
  ];
  let presetIdx = 0;
  const cycleTimePreset = () => {
    presetIdx = (presetIdx + 1) % timePresets.length;
    const p = timePresets[presetIdx];
    settings.dayNightMode = 'normal';
    engine.setTimePreset(p.hour);
    hud.showToast(`Lighting: ${p.label}`, 2.6);
  };

  // HUD top-right buttons
  document.getElementById('hud-pause-btn').addEventListener('click', () => {
    if (gameMode === 'playing') togglePause();
  });
  document.getElementById('hud-dashboard-btn').addEventListener('click', () => {
    if (gameMode === 'playing') dialogs.openDashboard();
  });
  document.getElementById('hud-weather-btn').addEventListener('click', () => {
    if (gameMode === 'playing') toggleWeather();
  });
  document.getElementById('hud-time-btn').addEventListener('click', () => {
    if (gameMode === 'playing') cycleTimePreset();
  });

  const togglePause = () => {
    if (gameMode === 'menu') return;
    if (dialogs.isAnyModalOpen()) {
      dialogs.closeAll();
      return;
    }
    paused = !paused;
    gameMode = paused ? 'paused' : 'playing';
    menuUI.showPause(paused);
    setGameplayInput(!paused);
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (gameMode !== 'menu') {
        e.preventDefault();
        togglePause();
      }
    } else if (e.code === 'Tab' && (gameMode === 'playing' || dialogs.dashboardOverlay.classList.contains('active'))) {
      e.preventDefault();
      if (dialogs.dashboardOverlay.classList.contains('active')) {
        dialogs.closeAll();
      } else {
        dialogs.openDashboard();
      }
    }
  });

  setProgress(100, 'Ready! Launching Hyderabad Power...');
  setTimeout(() => menuUI.hideLoading(), 350);

  // Main Game Loop
  const clock = new THREE.Clock();
  const animate = () => {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);

    if (gameMode === 'menu') {
      engine.update(dt, new THREE.Vector3(0, 0, 0));
      city.update(dt, new THREE.Vector3(0, 0, 0));
      traffic.update(dt, null);
      menuUI.updateMenuCamera(dt);
      engine.render();
      return;
    }

    if (gameMode === 'playing') {
      const nearVehicle = !player.inVehicle ? vehicles.findNearestVehicle(player.position) : null;
      const nearNpc = !player.inVehicle ? npcs.findNearestInteractable(player.position) : null;
      const missionPrompt = missions.getActivePrompt(player.position);

      if (input.consumePress('KeyE')) {
        if (player.inVehicle) {
          vehicles.exitActiveVehicle(player);
        } else if (nearVehicle) {
          vehicles.enterVehicle(nearVehicle, player);
        }
      }

      if (input.consumePress('KeyF')) {
        if (missionPrompt) {
          missions.triggerInteract(player.position);
        } else if (nearNpc) {
          dialogs.openNPCInteraction(nearNpc);
        }
      }

      if (input.consumePress('KeyR')) toggleWeather();
      if (input.consumePress('KeyT')) cycleTimePreset();

      if (vehicles.activeVehicle && vehicles.activeVehicle.justHonked > 0.35) {
        npcs.triggerHonkReaction(vehicles.activeVehicle.mesh.position, (msg) => hud.showToast(msg, 2.2));
      }

      physics.step(dt);
      vehicles.update(dt, true, traffic.cars);
      player.update(dt, true);
      city.update(dt, player.position);
      traffic.update(dt, player.position);
      npcs.update(
        dt,
        player.position,
        player.inVehicle ? Math.abs(player.inVehicle.speed) : player.currentSpeed,
        Boolean(player.inVehicle),
        (msg) => hud.showToast(msg, 2.2)
      );
      missions.update(dt, player.position, Boolean(player.inVehicle));
      engine.update(dt, player.position);

      let prompt = null;
      if (missionPrompt) {
        prompt = { key: 'F', text: missionPrompt };
      } else if (nearNpc) {
        prompt = { key: 'F', text: `Talk to ${nearNpc.name}` };
      } else if (nearVehicle) {
        prompt = { key: 'E', text: `Drive ${nearVehicle.name}` };
      }

      hud.update(dt, {
        election,
        player,
        vehicle: vehicles.activeVehicle,
        missionHud: missions.getHudInfo(player.position),
        prompt,
        clockText: engine.getFormattedTime(),
        zoneName: city.getDistrictName(player.position.x, player.position.z),
        vehicles: vehicles.vehicles,
        missionTarget: missions.currentTarget,
      });

      input.endFrame();
    } else {
      engine.render();
      return;
    }

    engine.render();
  };

  animate();
}

bootstrap().catch((err) => {
  console.error('Failed to start HYDERABAD POWER:', err);
  const status = document.getElementById('loading-status');
  if (status) status.textContent = `Startup Error: ${err.message}`;
});
