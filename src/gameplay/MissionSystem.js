import * as THREE from 'three';
import { FACTIONS } from './Factions.js';

export const MISSION_DEFS = [
  {
    id: 1,
    code: 'M1',
    title: 'MISSION 1: CITY EXPLORER',
    summary: 'Tour 4 iconic Hyderabad-inspired landmarks to survey public mood.',
    reward: { money: 12, reputation: 80, influence: 40, support: 8 },
  },
  {
    id: 2,
    code: 'M2',
    title: 'MISSION 2: CAMPAIGN DELIVERY',
    summary: 'Load Manifesto & Biryani Boxes at HQ and deliver them in a vehicle to 3 booths.',
    reward: { money: 15, reputation: 100, influence: 55, support: 9 },
  },
  {
    id: 3,
    code: 'M3',
    title: 'MISSION 3: RALLY TIME',
    summary: 'Race to the Grand Parade Rally Stage before the timer expires and address the crowd!',
    reward: { money: 18, reputation: 140, influence: 70, support: 12 },
  },
  {
    id: 4,
    code: 'M4',
    title: 'MISSION 4: OPPOSITION CHALLENGE',
    summary: 'Face the rival spokesperson at the Secretariat Debate Stage in a live satire TV debate!',
    reward: { money: 20, reputation: 160, influence: 85, support: 12 },
  },
  {
    id: 5,
    code: 'M5',
    title: 'MISSION 5: CITY DEVELOPMENT',
    summary: 'Construct 3 civic upgrades across the city to boost public support.',
    reward: { money: 25, reputation: 200, influence: 100, support: 14 },
  },
];

export const DEBATE_ROUNDS = [
  {
    question: 'CyberSpire IT engineers complain outer junctions jam at 6 PM. What is your satirical masterplan?',
    rivalQuip: 'Rival: "We will simply declare 6 PM to be legally 4 PM—problem solved!"',
    options: [
      { text: 'Build AI-timed Smart Signals & Double-Decker Metro Shuttles!', score: 22, reaction: 'Tech crowd erupts in applause!' },
      { text: 'Serve free Irani Chai at every traffic signal so nobody minds waiting.', score: 15, reaction: 'Audience laughs & cheers warmly!' },
      { text: 'Blame the rival party for inventing Monday mornings.', score: 6, reaction: 'Mixed chuckles from the panel.' },
    ],
  },
  {
    question: 'How will you keep Sagar Waters Lake sparkling and tourist-friendly?',
    rivalQuip: 'Rival: "We promised floating biryani barges—beat that!"',
    options: [
      { text: 'Launch solar lake skimmers, Tank Bund gardens & evening laser shows!', score: 24, reaction: 'Standing ovation from citizens!' },
      { text: 'Host an annual Rubber-Duck Political Boat Race every Sunday.', score: 16, reaction: 'Viral meme potential unlocked!' },
      { text: 'Install giant fans to blow clouds toward the lake.', score: 5, reaction: 'Moderator raises an eyebrow.' },
    ],
  },
  {
    question: 'Final Round: Why should voters trust your leadership for the city?',
    rivalQuip: 'Rival: "Our manifesto has 101 promises in size-48 bold font!"',
    options: [
      { text: 'Look at the solar grids, bus shelters & parks we built across the map!', score: 25, reaction: 'Massive studio cheer! Undecided voters swing!' },
      { text: 'Because we actually drove across town without skipping a single traffic stop!', score: 18, reaction: 'Respectable humor lands well!' },
      { text: 'Just vote for the cooler convoy lights, honestly.', score: 8, reaction: 'Light laughter, low policy points.' },
    ],
  },
];

export class MissionSystem {
  constructor(engine, city, election, audio, uiCallbacks) {
    this.engine = engine;
    this.city = city;
    this.election = election;
    this.audio = audio;
    this.cb = uiCallbacks;

    this.activeMissionId = 1;
    this.stepIndex = 0;
    this.timer = 0;
    this.hasTimer = false;
    this.allDone = false;

    // 3D Waypoint Beacon
    this.beacon = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 3.2, 24),
      new THREE.MeshBasicMaterial({ color: 0xf5b942, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.9, 28, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf5b942,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    beam.position.y = 14;
    this.beacon.add(ring, beam);
    this.engine.scene.add(this.beacon);

    this.currentTarget = null;
    this.pulseTime = 0;
  }

  startMission(missionId) {
    if (missionId > 5) {
      this.allDone = true;
      this.beacon.visible = false;
      this.currentTarget = null;
      return;
    }
    this.activeMissionId = missionId;
    this.stepIndex = 0;
    this.allDone = false;
    this.hasTimer = missionId === 3;
    this.timer = missionId === 3 ? 95 : 0;
    this._setupStep();
  }

  syncFromSaved(completedMissions) {
    const next = [1, 2, 3, 4, 5].find((id) => !completedMissions.includes(id));
    if (!next) {
      this.allDone = true;
      this.activeMissionId = 5;
      this.beacon.visible = false;
      this.currentTarget = null;
    } else {
      this.startMission(next);
    }
  }

  _setupStep() {
    const hqVeh = FACTIONS[this.election.leaderId].vehicleSpawnPos;
    const m = this.activeMissionId;
    const s = this.stepIndex;

    if (m === 1) {
      const stops = [
        { x: 0, z: 62, label: 'Visit QuadMinar Heritage Arch (1/4)', radius: 7, autoTrigger: true },
        { x: -33, z: 0, label: 'Walk along Sagar Waters & Tank Bund (2/4)', radius: 7, autoTrigger: true },
        { x: 56, z: 0, label: 'Inspect Secretariat Complex Plaza (3/4)', radius: 7, autoTrigger: true },
        { x: 142, z: -40, label: 'Survey CyberSpire IT District (4/4)', radius: 8, autoTrigger: true },
      ];
      this.currentTarget = stops[s];
    } else if (m === 2) {
      const stops = [
        { x: hqVeh.x, z: hqVeh.z, label: 'Board a vehicle & pick up Campaign Kits at HQ (0/3)', radius: 7, requireVehicle: true, autoTrigger: true },
        { x: -22, z: 54, label: 'Drive & deliver kits to QuadMinar Booth (1/3)', radius: 6.5, requireVehicle: true, autoTrigger: true },
        { x: -48, z: -62, label: 'Deliver kits to Lakeside Park Booth (2/3)', radius: 6.5, requireVehicle: true, autoTrigger: true },
        { x: 134, z: -18, label: 'Final delivery at CyberSpire Plaza (3/3)', radius: 7, requireVehicle: true, autoTrigger: true },
      ];
      this.currentTarget = stops[s];
    } else if (m === 3) {
      const stops = [
        { x: 0, z: -94, label: 'Reach Grand Parade Rally Stage before timer ends!', radius: 7.5, autoTrigger: true },
        { x: 0, z: -94, label: 'Press F on Podium to deliver Rally Speech!', radius: 5.5, interactPrompt: 'Deliver Satire Rally Speech', autoTrigger: false },
      ];
      this.currentTarget = stops[s];
    } else if (m === 4) {
      this.currentTarget = {
        x: 56, z: 0,
        label: 'Go to Secretariat Debate Stage & press F to debate Rival!',
        radius: 6,
        interactPrompt: 'Start Live TV Debate',
        autoTrigger: false,
      };
    } else if (m === 5) {
      const stops = [
        { x: -49, z: -65, label: 'Press F to install Solar Streetlight Grid (1/3)', radius: 5.5, interactPrompt: 'Build Solar Streetlights', buildType: 'solar', autoTrigger: false },
        { x: 33, z: 55, label: 'Press F to build Smart Metro Bus Shelter (2/3)', radius: 5.5, interactPrompt: 'Build Smart Bus Shelter', buildType: 'shelter', autoTrigger: false },
        { x: 128, z: -55, label: 'Press F to inaugurate Eco-Fountain Plaza (3/3)', radius: 5.5, interactPrompt: 'Build Eco-Fountain Plaza', buildType: 'fountain', autoTrigger: false },
      ];
      this.currentTarget = stops[s];
    }

    if (this.currentTarget) {
      this.beacon.visible = true;
      this.beacon.position.set(this.currentTarget.x, 0, this.currentTarget.z);
    } else {
      this.beacon.visible = false;
    }
  }

  getActivePrompt(playerPos) {
    if (this.allDone || !this.currentTarget || this.currentTarget.autoTrigger) return null;
    const d = Math.hypot(playerPos.x - this.currentTarget.x, playerPos.z - this.currentTarget.z);
    if (d <= this.currentTarget.radius) {
      return this.currentTarget.interactPrompt || 'Complete Objective';
    }
    return null;
  }

  triggerInteract(playerPos) {
    if (this.allDone || !this.currentTarget || this.currentTarget.autoTrigger) return false;
    const d = Math.hypot(playerPos.x - this.currentTarget.x, playerPos.z - this.currentTarget.z);
    if (d > this.currentTarget.radius) return false;

    if (this.activeMissionId === 3 && this.stepIndex === 1) {
      this.audio.playCheer();
      this.cb.onToast('Crowd goes wild! "Best fictional speech of the season!"');
      this._completeCurrentMission();
      return true;
    }

    if (this.activeMissionId === 4) {
      this.cb.onStartDebate(() => {
        this._completeCurrentMission();
      });
      return true;
    }

    if (this.activeMissionId === 5) {
      const t = this.currentTarget;
      this.city.spawnCivicUpgrade(t.buildType, t.x, t.z);
      this.audio.playMissionSuccess();
      this.cb.onToast('Civic Upgrade Constructed! Public Support boosted!');
      this._advanceStep();
      return true;
    }
    return false;
  }

  _advanceStep() {
    const stepCounts = { 1: 4, 2: 4, 3: 2, 4: 1, 5: 3 };
    this.stepIndex++;
    if (this.stepIndex >= stepCounts[this.activeMissionId]) {
      this._completeCurrentMission();
    } else {
      this.audio.playClick();
      this.cb.onToast(`Checkpoint reached! Next: ${this.getStepLabel()}`);
      this._setupStep();
    }
  }

  _completeCurrentMission() {
    const def = MISSION_DEFS.find((m) => m.id === this.activeMissionId);
    if (def && !this.election.completedMissions.includes(def.id)) {
      this.election.completedMissions.push(def.id);
      this.election.addReward(def.reward);
    }
    this.audio.playMissionSuccess();
    this.cb.onMissionComplete(def);

    if (this.activeMissionId < 5) {
      this.startMission(this.activeMissionId + 1);
    } else {
      this.allDone = true;
      this.hasTimer = false;
      this.beacon.visible = false;
      this.currentTarget = null;
      this.cb.onAllMissionsComplete();
    }
  }

  getStepLabel() {
    if (this.allDone) return 'All 5 Missions Complete! Open Election Dashboard (TAB) for Finale!';
    return this.currentTarget ? this.currentTarget.label : '';
  }

  getHudInfo(playerPos) {
    const def = MISSION_DEFS.find((m) => m.id === this.activeMissionId);
    if (this.allDone) {
      return {
        title: 'CAMPAIGN COMPLETE',
        objective: 'Press TAB to Hold the Grand Election Finale!',
        distanceText: 'Citywide Free Roam Active',
        timerText: null,
      };
    }
    const dist = this.currentTarget
      ? Math.round(Math.hypot(playerPos.x - this.currentTarget.x, playerPos.z - this.currentTarget.z))
      : 0;
    let timerText = null;
    if (this.hasTimer) {
      const s = Math.max(0, Math.ceil(this.timer));
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      timerText = `${mm}:${ss}`;
    }
    return {
      title: def ? def.title : 'FREE ROAM',
      objective: this.getStepLabel(),
      distanceText: `Target Distance: ${dist}m`,
      timerText,
    };
  }

  update(dt, playerPos, isInVehicle) {
    this.pulseTime += dt;
    if (this.beacon.visible) {
      this.beacon.children[0].scale.setScalar(1 + Math.sin(this.pulseTime * 4) * 0.12);
      this.beacon.children[1].rotation.y += dt * 1.4;
    }

    if (this.allDone || !this.currentTarget) return;

    if (this.hasTimer) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.cb.onToast('Rally timer expired! Resetting Mission 3 — hop into a fast car!');
        this.startMission(3);
        return;
      }
    }

    if (this.currentTarget.autoTrigger) {
      const d = Math.hypot(playerPos.x - this.currentTarget.x, playerPos.z - this.currentTarget.z);
      if (d <= this.currentTarget.radius) {
        if (this.currentTarget.requireVehicle && !isInVehicle) {
          return; // Prompt player implicitly via objective text
        }
        this._advanceStep();
      }
    }
  }
}
