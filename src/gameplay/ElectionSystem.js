import { FACTIONS } from './Factions.js';

export class ElectionSystem {
  constructor() {
    this.reset('kcr');
  }

  reset(leaderId = 'kcr') {
    this.leaderId = leaderId;
    this.money = 25.0; // ₹ Lakhs
    this.reputation = 100;
    this.influence = 50;
    this.publicSupport = 28;
    this.rivalSupport = 34;
    this.completedMissions = [];
    this.recruitedIds = [FACTIONS[leaderId].teamMembers[0].id];
    this.electionHeld = false;
  }

  loadState(saved) {
    this.leaderId = saved.leaderId || 'kcr';
    this.money = saved.money ?? 25.0;
    this.reputation = saved.reputation ?? 100;
    this.influence = saved.influence ?? 50;
    this.publicSupport = saved.publicSupport ?? 28;
    this.rivalSupport = saved.rivalSupport ?? 34;
    this.completedMissions = Array.isArray(saved.completedMissions) ? saved.completedMissions : [];
    this.recruitedIds = Array.isArray(saved.recruitedIds)
      ? saved.recruitedIds
      : [FACTIONS[this.leaderId].teamMembers[0].id];
    this.electionHeld = Boolean(saved.electionHeld);
  }

  exportState() {
    return {
      leaderId: this.leaderId,
      money: this.money,
      reputation: this.reputation,
      influence: this.influence,
      publicSupport: this.publicSupport,
      rivalSupport: this.rivalSupport,
      completedMissions: [...this.completedMissions],
      recruitedIds: [...this.recruitedIds],
      electionHeld: this.electionHeld,
    };
  }

  addReward({ money = 0, reputation = 0, influence = 0, support = 0 }) {
    const perkMult = this.leaderId === 'kcr' ? 1.15 : 1.0;
    this.money = Math.round((this.money + money) * 10) / 10;
    this.reputation += reputation;
    this.influence += influence;
    this.publicSupport = Math.min(92, Math.round(this.publicSupport + support * perkMult));
  }

  recruitMember(member) {
    if (this.recruitedIds.includes(member.id)) {
      return { ok: false, reason: 'Already on your team!' };
    }
    if (this.money < member.cost) {
      return { ok: false, reason: `Need ₹${member.cost}L campaign funds!` };
    }
    this.money = Math.round((this.money - member.cost) * 10) / 10;
    this.recruitedIds.push(member.id);
    this.reputation += member.repBonus;
    this.influence += Math.round(member.repBonus * 0.6);
    this.publicSupport = Math.min(92, this.publicSupport + member.supportBonus);
    return { ok: true };
  }

  getElectionScore() {
    return Math.round(
      this.reputation * 2 +
      this.influence * 3 +
      this.publicSupport * 18 +
      this.completedMissions.length * 250 +
      this.recruitedIds.length * 90
    );
  }

  getVoteSplit() {
    const playerPower = this.publicSupport + this.completedMissions.length * 3 + this.recruitedIds.length * 1.5;
    const rivalPower = this.rivalSupport + 14;
    const total = playerPower + rivalPower;
    const playerPct = Math.min(82, Math.max(18, Math.round((playerPower / total) * 100)));
    return {
      playerPct,
      rivalPct: 100 - playerPct,
    };
  }

  canCallElection() {
    return this.completedMissions.length >= 3 || this.publicSupport >= 55;
  }

  computeElectionVerdict() {
    this.electionHeld = true;
    const playerFaction = FACTIONS[this.leaderId];
    const rivalFaction = FACTIONS[this.leaderId === 'kcr' ? 'revanth' : 'kcr'];
    const { playerPct, rivalPct } = this.getVoteSplit();

    const constituencies = [
      { name: 'Old City & QuadMinar', swing: 4 },
      { name: 'Tank Bund Central', swing: 0 },
      { name: 'CyberSpire Tech District', swing: -3 },
      { name: 'Grand Parade North', swing: 2 },
    ].map((c) => {
      const pShare = Math.min(88, Math.max(15, playerPct + c.swing));
      const winner = pShare >= 50 ? playerFaction.factionName : rivalFaction.factionName;
      return {
        name: c.name,
        playerShare: pShare,
        rivalShare: 100 - pShare,
        winner,
        wonByPlayer: pShare >= 50,
      };
    });

    const playerSeats = constituencies.filter((c) => c.wonByPlayer).length;
    const rivalSeats = constituencies.length - playerSeats;
    const playerWon = playerSeats > rivalSeats || (playerSeats === rivalSeats && playerPct >= 50);

    return {
      playerFaction,
      rivalFaction,
      playerPct,
      rivalPct,
      playerSeats,
      rivalSeats,
      playerWon,
      constituencies,
      score: this.getElectionScore(),
    };
  }
}
