import { FACTIONS } from '../gameplay/Factions.js';
import { MISSION_DEFS, DEBATE_ROUNDS } from '../gameplay/MissionSystem.js';

export class DialogUI {
  constructor(audio, election, npcSystem, missionSystem, callbacks) {
    this.audio = audio;
    this.election = election;
    this.npcSystem = npcSystem;
    this.missionSystem = missionSystem;
    this.cb = callbacks;

    this.dialogOverlay = document.getElementById('dialog-overlay');
    this.dialogBadge = document.getElementById('dialog-badge');
    this.dialogSpeaker = document.getElementById('dialog-speaker-name');
    this.dialogText = document.getElementById('dialog-text');
    this.dialogChoices = document.getElementById('dialog-choices');

    this.debateOverlay = document.getElementById('debate-overlay');
    this.dashboardOverlay = document.getElementById('dashboard-overlay');
    this.resultsOverlay = document.getElementById('results-overlay');

    document.getElementById('dialog-close').addEventListener('click', () => this.closeAll());
    document.getElementById('dashboard-close').addEventListener('click', () => this.closeAll());
    document.getElementById('btn-call-election').addEventListener('click', () => {
      this.audio.playClick();
      this.openResults();
    });
    document.getElementById('btn-results-continue').addEventListener('click', () => {
      this.audio.playClick();
      this.closeAll();
    });
    document.getElementById('btn-results-menu').addEventListener('click', () => {
      this.audio.playClick();
      this.closeAll();
      this.cb.onReturnToMenu();
    });
  }

  isAnyModalOpen() {
    return (
      this.dialogOverlay.classList.contains('active') ||
      this.debateOverlay.classList.contains('active') ||
      this.dashboardOverlay.classList.contains('active') ||
      this.resultsOverlay.classList.contains('active')
    );
  }

  closeAll() {
    this.dialogOverlay.classList.remove('active');
    this.debateOverlay.classList.remove('active');
    this.dashboardOverlay.classList.remove('active');
    this.resultsOverlay.classList.remove('active');
    this.cb.onModalClosed();
  }

  openNPCInteraction(npc) {
    this.cb.onModalOpened();
    const faction = FACTIONS[this.election.leaderId];

    this.dialogBadge.textContent = npc.badge;
    this.dialogSpeaker.textContent = npc.name;
    this.dialogChoices.innerHTML = '';

    if (npc.interactType === 'hq_manager') {
      const mgr = faction.teamMembers[0];
      const nextId = [1, 2, 3, 4, 5].find((id) => !this.election.completedMissions.includes(id));
      const mDef = MISSION_DEFS.find((m) => m.id === nextId);
      this.dialogText.textContent = `${mgr.quote} ${mDef ? `Current priority: ${mDef.title} — ${mDef.summary}` : 'All 5 missions complete! We are ready for the Election Finale!'}`;

      const btnDash = this._makeChoice('Open Team Roster & Election Dashboard', () => {
        this.dialogOverlay.classList.remove('active');
        this.openDashboard();
      });
      const btnPep = this._makeChoice('Give Team Pep-Talk (+10 Rep, +1% Support)', () => {
        this.election.addReward({ reputation: 10, support: 1, influence: 8 });
        this.audio.playCheer();
        this.cb.onToast('Team morale boosted! +10 Rep');
        this.closeAll();
      });
      const btnLeave = this._makeChoice('Back to the Streets', () => this.closeAll());
      this.dialogChoices.append(btnDash, btnPep, btnLeave);
    } else if (npc.interactType === 'recruit') {
      const member = faction.teamMembers.find((m) => m.id === npc.memberId);
      const hired = this.election.recruitedIds.includes(member.id);
      this.dialogText.textContent = hired
        ? `"${member.quote}" (Already recruited to your campaign team!)`
        : `"${member.quote}" — Recruit ${member.name} for ₹${member.cost}L? (+${member.repBonus} Rep, +${member.supportBonus}% Support${member.canFollow ? ', Escorts you on foot!' : ''})`;

      if (!hired) {
        const btnHire = this._makeChoice(`Recruit ${member.name} (₹${member.cost}L)`, () => {
          const res = this.election.recruitMember(member);
          if (!res.ok) {
            this.cb.onToast(res.reason);
            return;
          }
          if (member.canFollow) {
            this.npcSystem.spawnFollower(member, faction.primaryColor, npc.rig.root.position);
          }
          this.audio.playMissionSuccess();
          this.cb.onToast(`Recruited ${member.name}!`);
          this.cb.onSaveProgress();
          this.closeAll();
        });
        this.dialogChoices.append(btnHire);
      }
      this.dialogChoices.append(this._makeChoice('Close', () => this.closeAll()));
    } else if (npc.interactType === 'debate') {
      this.dialogText.textContent =
        'Rival Spokesperson: "Ah, brave enough to step near the Secretariat mics? Let us settle this in front of the whole city!"';
      if (this.missionSystem.activeMissionId === 4 && !this.missionSystem.allDone) {
        this.dialogChoices.append(
          this._makeChoice('Start Mission 4: Live Satire TV Debate!', () => {
            this.dialogOverlay.classList.remove('active');
            this.startDebate(() => this.missionSystem._completeCurrentMission());
          })
        );
      }
      this.dialogChoices.append(this._makeChoice('Maybe Later', () => this.closeAll()));
    } else {
      this.dialogText.textContent = npc.quote || 'Welcome to our neighborhood!';
      this.dialogChoices.append(
        this._makeChoice('Promise Better Civic Services (+15 Rep)', () => {
          this.election.addReward({ reputation: 15, support: 2 });
          this.audio.playCheer();
          this.cb.onToast('Citizen impressed! +15 Rep, +2% Support');
          this.closeAll();
        }),
        this._makeChoice('Wave & Continue', () => this.closeAll())
      );
    }

    this.dialogOverlay.classList.add('active');
  }

  startDebate(onWinCallback) {
    this.cb.onModalOpened();
    this.debateOverlay.classList.add('active');

    let round = 0;
    let meter = 50; // 0..100
    const faction = FACTIONS[this.election.leaderId];
    const rival = FACTIONS[this.election.leaderId === 'kcr' ? 'revanth' : 'kcr'];

    document.getElementById('debate-player-side').textContent = `YOU (${faction.leaderName})`;
    document.getElementById('debate-rival-side').textContent = `${rival.factionName.toUpperCase()} RIVAL`;

    const renderRound = () => {
      const r = DEBATE_ROUNDS[round];
      document.getElementById('debate-round').textContent = `ROUND ${round + 1} / ${DEBATE_ROUNDS.length}`;
      document.getElementById('debate-meter-fill').style.width = `${meter}%`;
      document.getElementById('debate-question').textContent = r.question;
      document.getElementById('debate-rival-quip').textContent = r.rivalQuip;

      const optWrap = document.getElementById('debate-options');
      optWrap.innerHTML = '';

      r.options.forEach((opt) => {
        const btn = this._makeChoice(opt.text, () => {
          this.audio.playClick();
          const bonus = this.election.leaderId === 'revanth' ? 3 : 0;
          meter = Math.min(98, meter + opt.score + bonus - 8);
          this.cb.onToast(opt.reaction);
          round++;
          if (round >= DEBATE_ROUNDS.length) {
            this.debateOverlay.classList.remove('active');
            this.cb.onModalClosed();
            this.audio.playCheer();
            if (meter >= 55) {
              this.cb.onToast(`Debate Won (${meter}% Audience Approval)!`);
            } else {
              this.cb.onToast(`Close Debate Finished (${meter}% Approval)!`);
            }
            onWinCallback();
          } else {
            renderRound();
          }
        });
        optWrap.appendChild(btn);
      });
    };

    renderRound();
  }

  openDashboard() {
    this.cb.onModalOpened();
    const faction = FACTIONS[this.election.leaderId];
    const rival = FACTIONS[this.election.leaderId === 'kcr' ? 'revanth' : 'kcr'];
    const split = this.election.getVoteSplit();

    document.getElementById('dash-f1-name').textContent = `${faction.leaderName} — ${faction.factionName}`;
    document.getElementById('dash-f1-pct').textContent = `${split.playerPct}%`;
    const f1Bar = document.getElementById('dash-f1-bar');
    f1Bar.style.width = `${split.playerPct}%`;
    f1Bar.className = `fc-fill ${this.election.leaderId === 'kcr' ? 'pink' : 'blue'}`;

    document.getElementById('dash-f2-name').textContent = `${rival.leaderName} — ${rival.factionName}`;
    document.getElementById('dash-f2-pct').textContent = `${split.rivalPct}%`;
    const f2Bar = document.getElementById('dash-f2-bar');
    f2Bar.style.width = `${split.rivalPct}%`;
    f2Bar.className = `fc-fill ${this.election.leaderId === 'kcr' ? 'blue' : 'pink'}`;

    document.getElementById('dash-score').textContent = this.election.getElectionScore();
    document.getElementById('dash-influence').textContent = this.election.influence;
    document.getElementById('dash-missions').textContent = `${this.election.completedMissions.length} / 5`;
    document.getElementById('dash-support').textContent = `${this.election.publicSupport}%`;

    const mList = document.getElementById('dash-mission-list');
    mList.innerHTML = '';
    for (const m of MISSION_DEFS) {
      const done = this.election.completedMissions.includes(m.id);
      const row = document.createElement('div');
      row.className = `mission-item ${done ? 'done' : ''}`;
      row.innerHTML = `<span><strong>${m.code}:</strong> ${m.title.replace(/^MISSION \d+: /, '')}</span><strong>${done ? '✓ DONE' : 'OPEN'}</strong>`;
      mList.appendChild(row);
    }

    const tList = document.getElementById('dash-team-list');
    tList.innerHTML = '';
    for (const member of faction.teamMembers) {
      const hired = this.election.recruitedIds.includes(member.id);
      const row = document.createElement('div');
      row.className = 'team-item';
      row.innerHTML = `
        <div>
          <strong>${member.name}</strong>
          <div style="font-size:11px;color:#9aa7bd">${member.role} • +${member.supportBonus}% Support</div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.textContent = hired ? 'Recruited' : `Hire ₹${member.cost}L`;
      btn.disabled = hired;
      btn.addEventListener('click', () => {
        const res = this.election.recruitMember(member);
        if (!res.ok) {
          this.cb.onToast(res.reason);
          return;
        }
        if (member.canFollow) {
          this.npcSystem.spawnFollower(member, faction.primaryColor, this.cb.getPlayerPos());
        }
        this.audio.playMissionSuccess();
        this.cb.onToast(`Recruited ${member.name}!`);
        this.cb.onSaveProgress();
        this.openDashboard();
      });
      row.appendChild(btn);
      tList.appendChild(row);
    }

    const callBtn = document.getElementById('btn-call-election');
    callBtn.disabled = !this.election.canCallElection();
    this.dashboardOverlay.classList.add('active');
  }

  openResults() {
    this.dashboardOverlay.classList.remove('active');
    this.cb.onModalOpened();
    const verdict = this.election.computeElectionVerdict();
    this.cb.onSaveProgress();

    document.getElementById('results-headline').textContent = verdict.playerWon
      ? `${verdict.playerFaction.leaderName} WINS THE CITY!`
      : `${verdict.rivalFaction.factionName.toUpperCase()} TAKES THE LEAD!`;

    document.getElementById('results-subhead').textContent = verdict.playerWon
      ? `Fictional Satire Verdict: ${verdict.playerFaction.factionName} sweeps ${verdict.playerSeats} of 4 constituencies with ${verdict.playerPct}% city vote share!`
      : `Close fictional contest! ${verdict.rivalFaction.factionName} edged ahead (${verdict.rivalPct}% vs ${verdict.playerPct}%). Complete more missions & recruit team members for a rematch!`;

    const cWrap = document.getElementById('results-constituencies');
    cWrap.innerHTML = '';
    for (const c of verdict.constituencies) {
      const box = document.createElement('div');
      box.className = 'constituency-box';
      box.innerHTML = `
        <strong>${c.name}</strong>
        <div style="font-size:12px;color:#9aa7bd;margin:4px 0">Projected Winner: <span style="color:#f5b942">${c.winner}</span></div>
        <div style="font-size:12px">Your Share: <strong>${c.playerShare}%</strong> | Rival: ${c.rivalShare}%</div>
      `;
      cWrap.appendChild(box);
    }

    document.getElementById('results-totals').innerHTML = `
      <div>Seats: <strong>${verdict.playerSeats} - ${verdict.rivalSeats}</strong></div>
      <div>Final Score: <strong>${verdict.score}</strong></div>
      <div>Missions: <strong>${this.election.completedMissions.length}/5</strong></div>
    `;

    this.audio.playMissionSuccess();
    this.resultsOverlay.classList.add('active');
  }

  _makeChoice(label, onClick) {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }
}
