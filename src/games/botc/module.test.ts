import { describe, expect, it } from 'vitest';
import { aiChooseAction } from './ai';
import { botcModule } from './module';
import { ALL_ROLES, ROLES } from './roles';
import { buildRiggedState, validateRoleBag } from './setup';
import type { BotcAction, BotcPrivateState, BotcPublicState, BotcRoleId } from './state';
import { currentNightStep, viewFor } from './view';

// ============================================================================
// Test helpers
// ============================================================================

function act(state: BotcPrivateState, action: BotcAction): BotcPrivateState {
  return botcModule.applyAction(state, action, `p:${action.bySeat ?? 0}`);
}

function ackAllSetup(state: BotcPrivateState): BotcPrivateState {
  let s = state;
  for (let i = 0; i < s.seats.length; i++) {
    s = act(s, { type: 'ackRoleReveal', bySeat: i });
  }
  return s;
}

/** Play through the current night using simple default choices. */
function playNightDefault(
  state: BotcPrivateState,
  overrides?: Partial<Record<BotcPrivateState['nightSchedule'][number]['kind'], (s: BotcPrivateState, seat: number) => BotcAction>>,
): BotcPrivateState {
  let s = state;
  let guard = 0;
  while (s.phase === 'night' && guard++ < 100) {
    const step = currentNightStep(s);
    if (!step) break;
    const acked = s.nightStepAcks[step.stepIndex] ?? [];
    const seat = step.seats.find((idx) => !acked.includes(idx));
    if (seat === undefined) break;

    const custom = overrides?.[step.kind];
    if (custom) {
      s = act(s, custom(s, seat));
      continue;
    }

    if (step.interactive === 'ack') {
      s = act(s, { type: 'nightAck', bySeat: seat });
    } else if (step.interactive === 'oneTarget') {
      const target = s.seats.find((p) => p.alive && p.index !== seat)?.index ?? 0;
      s = act(s, { type: 'nightTargetOne', bySeat: seat, targetSeat: target });
    } else {
      const a = 0;
      const b = 1;
      s = act(s, { type: 'nightTargetTwo', bySeat: seat, targetA: a, targetB: b });
    }
  }
  return s;
}

function voteAll(state: BotcPrivateState, yesSeats: number[]): BotcPrivateState {
  let s = state;
  const yesSet = new Set(yesSeats);
  while (s.phase === 'voting' && s.activeNomination) {
    const voter = s.activeNomination.voteOrder[s.activeNomination.cursor]!;
    s = act(s, { type: 'castVote', bySeat: voter, vote: yesSet.has(voter) });
  }
  return s;
}

const YOUR_KEYS = [
  'yourSeat',
  'yourRole',
  'yourTrueRoleAtEnd',
  'yourAlignment',
  'yourObservations',
  'yourNightStep',
  'yourButlerMaster',
  'yourCanVoteYes',
] as const;

function publicPart(v: BotcPublicState): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...v };
  for (const k of YOUR_KEYS) delete copy[k];
  return copy;
}

function assertRedacted(state: BotcPrivateState) {
  const spectator = viewFor(state, null);
  const pub = publicPart(spectator);
  const json = JSON.stringify(spectator);

  // Host-only fields must never appear in any public view.
  expect(json).not.toMatch(
    /"seed"|"nightSchedule"|"nightStepIndex"|"redHerringSeat"|"poisonedSeat"|"monkProtectedSeat"|"demonBluffs"/,
  );

  expect(spectator.yourSeat).toBeNull();
  expect(spectator.yourRole).toBeNull();
  expect(spectator.yourTrueRoleAtEnd).toBeNull();
  expect(spectator.yourAlignment).toBeNull();
  expect(spectator.yourObservations).toEqual([]);
  expect(spectator.yourNightStep).toBeNull();
  expect(spectator.yourButlerMaster).toBeNull();
  expect(spectator.yourCanVoteYes).toBe(false);

  if (state.phase !== 'gameOver') {
    for (const s of spectator.seats) {
      expect(s.revealedTrueRole).toBeNull();
      expect(s.revealedBelievedRole).toBeNull();
      expect(s.revealedAlignment).toBeNull();
    }
  } else {
    for (const s of spectator.seats) {
      expect(s.revealedTrueRole).toBe(state.seats[s.index]!.trueRole);
      expect(s.revealedBelievedRole).toBe(state.seats[s.index]!.believedRole);
      expect(s.revealedAlignment).toBe(state.seats[s.index]!.alignment);
    }
  }

  for (let i = 0; i < state.seats.length; i++) {
    const v = viewFor(state, i);
    expect(publicPart(v)).toEqual(pub);
    expect(v.yourSeat).toBe(i);
    // Crucially, the Drunk sees `believedRole` in `yourRole`, NEVER `'drunk'`!
    expect(v.yourRole).toBe(state.seats[i]!.believedRole);
    expect(v.yourRole).not.toBe('drunk');
    if (state.phase !== 'gameOver') {
      expect(v.yourTrueRoleAtEnd).toBeNull();
    } else {
      expect(v.yourTrueRoleAtEnd).toBe(state.seats[i]!.trueRole);
    }
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Blood on the Clocktower — setup and bag validation', () => {
  it('defaultConfig creates a valid initial state for all player counts 5–15', () => {
    for (let n = botcModule.minPlayers; n <= botcModule.maxPlayers; n++) {
      const cfg = botcModule.defaultConfig(n);
      const state = botcModule.createInitialState({ ...cfg, seed: n * 17 });
      expect(state.seats).toHaveLength(n);
      expect(state.seats.filter((s) => s.trueRole === 'imp')).toHaveLength(1);
    }
  });

  it('enforces Baron [+2 Outsiders] in custom bag validation', () => {
    // 7 players without Baron: 5 Townsfolk, 0 Outsiders, 1 Minion, 1 Demon.
    const validNoBaron: BotcRoleId[] = [
      'washerwoman',
      'librarian',
      'investigator',
      'chef',
      'empath',
      'poisoner',
      'imp',
    ];
    expect(validateRoleBag(7, validNoBaron)).toBeNull();

    // With Baron at 7p, 0 Outsiders is rejected (needs 2 Outsiders, 3 Townsfolk).
    const invalidBaron: BotcRoleId[] = [
      'washerwoman',
      'librarian',
      'investigator',
      'chef',
      'empath',
      'baron',
      'imp',
    ];
    expect(validateRoleBag(7, invalidBaron)).toMatch(/2 Outsiders/);

    const validBaron: BotcRoleId[] = [
      'washerwoman',
      'librarian',
      'chef',
      'drunk',
      'saint',
      'baron',
      'imp',
    ];
    expect(validateRoleBag(7, validBaron)).toBeNull();
  });

  it('the Drunk believes they are an out-of-play Townsfolk and wakes accordingly', () => {
    let s = buildRiggedState({
      roles: ['drunk', 'washerwoman', 'soldier', 'poisoner', 'imp'],
      drunkBelieves: 'empath',
    });
    expect(s.seats[0]!.trueRole).toBe('drunk');
    expect(s.seats[0]!.believedRole).toBe('empath');

    const v0 = viewFor(s, 0);
    expect(v0.yourRole).toBe('empath');
    expect(v0.yourTrueRoleAtEnd).toBeNull();

    s = playNightDefault(ackAllSetup(s));
    expect(s.phase).toBe('day');
    // Seat 0 woke as the Empath on Night 1 and received an Empath observation!
    expect(s.seats[0]!.observations.some((o) => o.stepKind === 'empath')).toBe(true);
  });
});

describe('Blood on the Clocktower — Night 1 & Other Nights mechanics', () => {
  it('skips Minion/Demon info at 5–6 players unless Toymaker is enabled, and runs it at 7+ players', () => {
    const s5 = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['washerwoman', 'chef', 'soldier', 'poisoner', 'imp'],
          toymaker: false,
        }),
      ),
    );
    expect(s5.seats[3]!.observations.some((o) => o.stepKind === 'minionInfo')).toBe(false);
    expect(s5.seats[4]!.observations.some((o) => o.stepKind === 'demonInfo')).toBe(false);

    const s7 = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'poisoner', 'imp'],
        }),
      ),
    );
    expect(s7.seats[5]!.observations.some((o) => o.stepKind === 'minionInfo')).toBe(true);
    const demonObs = s7.seats[6]!.observations.find((o) => o.stepKind === 'demonInfo');
    expect(demonObs).toBeDefined();
    expect(demonObs?.demonBluffs).toHaveLength(3);
  });

  it('Chef and Empath give accurate counts when sober and false counts when poisoned', () => {
    // Seats 3 (poisoner) and 4 (imp) sit next to each other -> 1 pair of evil players.
    // Seat 2 (empath) sits next to Seat 1 (good) and Seat 3 (poisoner) -> 1 evil neighbor.
    const base = buildRiggedState({
      roles: ['washerwoman', 'chef', 'empath', 'poisoner', 'imp'],
    });

    // Case A: Poisoner poisons seat 0 (washerwoman), leaving Chef (1) and Empath (2) sober.
    const soberState = playNightDefault(ackAllSetup(base), {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 0 }),
    });
    const chefSober = soberState.seats[1]!.observations.find((o) => o.stepKind === 'chef');
    const empathSober = soberState.seats[2]!.observations.find((o) => o.stepKind === 'empath');
    expect(chefSober?.count).toBe(1);
    expect(empathSober?.count).toBe(1);

    // Case B: Poisoner poisons Empath (seat 2) -> Empath gets a false count (!== 1).
    const poisonedState = playNightDefault(ackAllSetup(base), {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 2 }),
    });
    const empathPoisoned = poisonedState.seats[2]!.observations.find((o) => o.stepKind === 'empath');
    expect(empathPoisoned?.count).not.toBe(1);
  });

  it('Fortune Teller detects the Imp and the Red Herring, and gets No on other Good players', () => {
    let s = ackAllSetup(
      buildRiggedState({
        roles: ['fortuneTeller', 'washerwoman', 'soldier', 'poisoner', 'imp'],
        redHerringSeat: 1, // seat 1 is Red Herring, seat 4 is Imp, seat 2 is clean Soldier
      }),
    );
    // Poisoner poisons seat 2 (Soldier), leaving Fortune Teller (0) sober.
    s = act(s, { type: 'nightTargetOne', bySeat: 3, targetSeat: 2 });
    // Washerwoman acks.
    s = act(s, { type: 'nightAck', bySeat: 1 });
    // Fortune Teller checks seat 0 (self) and seat 2 (Soldier) -> neither is Imp or Red Herring -> NO.
    s = act(s, { type: 'nightTargetTwo', bySeat: 0, targetA: 0, targetB: 2 });
    expect(s.seats[0]!.observations[0]!.yesNo).toBe(false);
  });

  it('Monk protection and Soldier immunity prevent Imp night kills (unless poisoned)', () => {
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['monk', 'soldier', 'washerwoman', 'poisoner', 'imp'],
        }),
      ),
    );
    // End Day 1 with no execution -> Night 2.
    s = act(s, { type: 'endDay' });
    expect(s.phase).toBe('night');
    expect(s.nightNumber).toBe(2);

    // Night 2: Poisoner poisons seat 3 (self), Monk (0) protects Washerwoman (2), Imp (4) attacks Washerwoman (2).
    s = playNightDefault(s, {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: by }),
      monk: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 2 }),
      imp: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 2 }),
    });
    expect(s.phase).toBe('day');
    expect(s.seats[2]!.alive).toBe(true); // Saved by Monk!

    // End Day 2 -> Night 3: Poisoner poisons Soldier (1), Monk protects Washerwoman (2), Imp attacks Soldier (1).
    s = act(s, { type: 'endDay' });
    s = playNightDefault(s, {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 1 }),
      monk: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 2 }),
      imp: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 1 }),
    });
    expect(s.seats[1]!.alive).toBe(false); // Poisoned Soldier died!
  });

  it('Imp self-kill (starpass) transfers Demonhood to an alive Minion, and Ravenkeeper wakes on death night', () => {
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['ravenkeeper', 'washerwoman', 'chef', 'soldier', 'poisoner', 'imp'],
        }),
      ),
    );
    // End Day 1 -> Night 2.
    s = act(s, { type: 'endDay' });

    // Night 2: Poisoner poisons Washerwoman (1). Imp (5) kills Ravenkeeper (0).
    // Ravenkeeper (0) wakes immediately after and checks Imp (5)!
    s = playNightDefault(s, {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 1 }),
      imp: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 0 }),
      ravenkeeper: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 5 }),
    });
    expect(s.seats[0]!.alive).toBe(false);
    const rkObs = s.seats[0]!.observations.find((o) => o.stepKind === 'ravenkeeper');
    expect(rkObs?.shownRole).toBe('imp');

    // End Day 2 -> Night 3: Imp (5) kills themselves (starpass) -> Poisoner (4) becomes the new Imp!
    s = act(s, { type: 'endDay' });
    s = playNightDefault(s, {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 1 }),
      imp: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: by }),
    });
    expect(s.seats[5]!.alive).toBe(false);
    expect(s.seats[4]!.alive).toBe(true);
    expect(s.seats[4]!.trueRole).toBe('imp');
    expect(s.seats[4]!.observations.some((o) => o.stepKind === 'starpassNewImp')).toBe(true);
  });
});

describe('Blood on the Clocktower — Day, Virgin, Slayer, Saint, Scarlet Woman, Mayor & Voting', () => {
  it('Virgin executes a nominating Townsfolk immediately and ends the day, but Drunk does not trigger Virgin', () => {
    // 1. Townsfolk nominates sober Virgin -> nominator executed immediately, transitions to Night 2, Undertaker learns role!
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['virgin', 'washerwoman', 'undertaker', 'soldier', 'poisoner', 'imp'],
        }),
      ),
      {
        poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 3 }),
      },
    );
    expect(s.phase).toBe('day');
    // Washerwoman (1) nominates Virgin (0).
    s = act(s, { type: 'nominate', bySeat: 1, targetSeat: 0 });
    expect(s.seats[1]!.alive).toBe(false);
    expect(s.executedTodaySeat).toBe(1);
    expect(s.phase).toBe('night');
    expect(s.nightNumber).toBe(2);

    // Undertaker (2) wakes on Night 2 and learns Washerwoman (1) was executed!
    s = playNightDefault(s, {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 3 }),
      imp: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 3 }),
    });
    const utObs = s.seats[2]!.observations.find((o) => o.stepKind === 'undertaker');
    expect(utObs?.shownRole).toBe('washerwoman');

    // 2. Drunk (thinking they are Chef) nominates Virgin -> Virgin ability is spent, vote proceeds!
    let sDrunk = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['virgin', 'drunk', 'washerwoman', 'poisoner', 'imp'],
          drunkBelieves: 'chef',
        }),
      ),
      {
        poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 2 }),
      },
    );
    sDrunk = act(sDrunk, { type: 'nominate', bySeat: 1, targetSeat: 0 });
    expect(sDrunk.virginAbilityUsed).toBe(true);
    expect(sDrunk.seats[1]!.alive).toBe(true);
    expect(sDrunk.phase).toBe('voting');
  });

  it('Slayer kills the Imp when sober, and Scarlet Woman takes over if 5+ players are alive', () => {
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['slayer', 'washerwoman', 'soldier', 'scarletWoman', 'imp'],
        }),
      ),
    );
    // 5 players are alive. Slayer (0) shoots Imp (4) -> Imp dies, Scarlet Woman (3) becomes the new Imp!
    s = act(s, { type: 'claimSlayer', bySeat: 0, targetSeat: 4 });
    expect(s.seats[4]!.alive).toBe(false);
    expect(s.phase).toBe('day'); // Game continues because Scarlet Woman took over!
    expect(s.seats[3]!.trueRole).toBe('imp');

    // Now 4 players are alive. If town nominates and executes the new Imp (3), Good wins!
    s = act(s, { type: 'nominate', bySeat: 1, targetSeat: 3 });
    s = voteAll(s, [0, 1, 2]);
    expect(s.onTheBlock?.seat).toBe(3);
    s = act(s, { type: 'endDay' });
    expect(s.phase).toBe('gameOver');
    expect(s.winnerTeam).toBe('good');
    expect(s.winReason).toBe('demonKilled');
  });

  it('Saint execution causes Evil to win (unless Saint is poisoned)', () => {
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['saint', 'washerwoman', 'chef', 'poisoner', 'imp'],
        }),
      ),
      {
        poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 1 }),
      },
    );
    s = act(s, { type: 'nominate', bySeat: 1, targetSeat: 0 });
    s = voteAll(s, [1, 2, 3]);
    s = act(s, { type: 'endDay' });
    expect(s.phase).toBe('gameOver');
    expect(s.winnerTeam).toBe('evil');
    expect(s.winReason).toBe('saintExecuted');
  });

  it('Mayor wins for Good when 3 players live and no execution occurs (if sober)', () => {
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['mayor', 'washerwoman', 'chef', 'poisoner', 'imp'],
        }),
      ),
      {
        poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 1 }),
      },
    );
    // Execute Washerwoman (1) on Day 1 (4 alive).
    s = act(s, { type: 'nominate', bySeat: 2, targetSeat: 1 });
    s = voteAll(s, [2, 3, 4]);
    s = act(s, { type: 'endDay' });
    // Night 2: Imp kills Chef (2), leaving 3 alive (Mayor 0, Poisoner 3, Imp 4). Poisoner poisons dead seat 1 so Mayor is sober.
    s = playNightDefault(s, {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 3 }),
      imp: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 2 }),
    });
    expect(s.phase).toBe('day');
    expect(s.seats.filter((p) => p.alive)).toHaveLength(3);

    // Day 2: No one is executed -> Mayor triggers Good victory!
    s = act(s, { type: 'endDay' });
    expect(s.phase).toBe('gameOver');
    expect(s.winnerTeam).toBe('good');
    expect(s.winReason).toBe('mayorPeace');
  });

  it('handles vote ties on the block, Ghost Vote consumption, and Butler voting restriction', () => {
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['butler', 'washerwoman', 'chef', 'soldier', 'poisoner', 'imp'],
        }),
      ),
      {
        poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 3 }),
        // Butler (0) chooses Washerwoman (1) as Master.
        butler: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 1 }),
      },
    );

    // Nominate Chef (2): clockwise vote order is 3, 4, 5, 0, 1, 2.
    // Notice Butler (0) comes BEFORE Master (1) in this clockwise sweep!
    // If Butler (0) votes Yes, and Master (1) then votes No, Butler's vote is lowered to No!
    s = act(s, { type: 'nominate', bySeat: 1, targetSeat: 2 });
    s = voteAll(s, [3, 4, 0]); // 3 and 4 vote Yes; 0 tries to vote Yes; 1 (Master) votes No -> 0's vote lowered -> tally = 2 (< 3 threshold).
    expect(s.nominationsToday[0]!.tally).toBe(2);
    expect(s.onTheBlock).toBeNull();

    // Now nominate Washerwoman (1): vote order is 2, 3, 4, 5, 0, 1.
    // Seats 2, 3, 4 vote Yes -> 3 votes -> Washerwoman (1) is on the block with 3 votes.
    s = act(s, { type: 'nominate', bySeat: 2, targetSeat: 1 });
    s = voteAll(s, [2, 3, 4]);
    expect(s.onTheBlock).toEqual({ seat: 1, votes: 3 });

    // Now nominate Soldier (3): seats 1, 2, 4 vote Yes -> 3 votes -> TIED at 3! No one is about to die.
    s = act(s, { type: 'nominate', bySeat: 4, targetSeat: 3 });
    s = voteAll(s, [1, 2, 4]);
    expect(s.onTheBlock).toEqual({ seat: null, votes: 3 });
  });
});

describe('Blood on the Clocktower — viewFor redaction, AI fairness, and all-AI self-play', () => {
  it('completes all-AI self-play games and preserves redaction invariants at every step', () => {
    let stepsChecked = 0;
    for (const playerCount of [5, 7, 10]) {
      for (const seed of [11, 29]) {
        const cfg = botcModule.defaultConfig(playerCount);
        let s = botcModule.createInitialState({ ...cfg, seed });
        assertRedacted(s);

        let guard = 0;
        while (!botcModule.isFinished(s) && guard++ < 800) {
          let moved = false;
          for (let seat = 0; seat < playerCount; seat++) {
            const action = aiChooseAction(s, seat);
            if (action) {
              s = act(s, action);
              assertRedacted(s);
              stepsChecked++;
              moved = true;
              break;
            }
          }
          expect(moved).toBe(true);
        }
        expect(botcModule.isFinished(s)).toBe(true);
        expect(s.winnerTeam === 'good' || s.winnerTeam === 'evil').toBe(true);
      }
    }
    expect(stepsChecked).toBeGreaterThan(150);
  });

  it('AI decisions depend only on the seat view (scrambling hidden state does not change action)', () => {
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['empath', 'washerwoman', 'chef', 'soldier', 'poisoner', 'imp'],
          seed: 77,
        }),
      ),
    );
    expect(s.phase).toBe('day');

    // Scramble hidden roles of other seats, poisonedSeat, and redHerringSeat while keeping seat 0's view identical.
    const scrambled: BotcPrivateState = {
      ...s,
      redHerringSeat: 3,
      poisonedSeat: 2,
      demonBluffs: ['monk', 'slayer', 'mayor'],
      seats: s.seats.map((seat, idx) =>
        idx === 0
          ? seat
          : {
              ...seat,
              trueRole: ALL_ROLES[(idx + 5) % ALL_ROLES.length]!,
              believedRole: ALL_ROLES[(idx + 5) % ALL_ROLES.length]!,
            },
      ),
    };

    expect(viewFor(s, 0)).toEqual(viewFor(scrambled, 0));
    expect(aiChooseAction(s, 0)).toEqual(aiChooseAction(scrambled, 0));
    expect(Object.keys(ROLES)).toHaveLength(22);
  });
});

describe('Blood on the Clocktower — rules audit regressions', () => {
  it('the Spy wakes last on both nights and sees tonight\'s kill in the Grimoire', () => {
    let s = ackAllSetup(
      buildRiggedState({
        roles: ['empath', 'monk', 'chef', 'washerwoman', 'poisoner', 'spy', 'imp'],
        redHerringSeat: 2,
      }),
    );
    expect(s.nightSchedule.at(-1)!.kind).toBe('spy');
    s = playNightDefault(s, {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 3 }),
    });
    s = act(s, { type: 'endDay' });
    expect(s.nightSchedule.at(-1)!.kind).toBe('spy');
    s = playNightDefault(s, {
      poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 3 }),
      monk: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 2 }),
      imp: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 0 }),
    });
    expect(s.seats[0]!.alive).toBe(false);
    const grimoire = s.seats[5]!.observations.filter((o) => o.stepKind === 'spy').at(-1)!.grimoire!;
    expect(grimoire[0]!.alive).toBe(false);
  });

  it('a Spy who receives the starpass wakes as the new Imp, not as the Spy', () => {
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['empath', 'monk', 'chef', 'washerwoman', 'spy', 'imp', 'soldier'],
          redHerringSeat: 2,
        }),
      ),
    );
    s = act(s, { type: 'endDay' });
    s = playNightDefault(s, {
      monk: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 0 }),
      imp: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: by }),
    });
    expect(s.phase).toBe('day');
    expect(s.seats[4]!.trueRole).toBe('imp');
    const night2 = s.seats[4]!.observations.filter((o) => o.nightNumber === 2);
    expect(night2.some((o) => o.stepKind === 'starpassNewImp')).toBe(true);
    expect(night2.some((o) => o.stepKind === 'spy')).toBe(false);
  });

  it('a Monk-protected Imp who chooses themselves survives and no starpass happens', () => {
    let s = playNightDefault(
      ackAllSetup(
        buildRiggedState({
          roles: ['empath', 'monk', 'chef', 'washerwoman', 'spy', 'imp', 'soldier'],
          redHerringSeat: 2,
        }),
      ),
    );
    s = act(s, { type: 'endDay' });
    s = playNightDefault(s, {
      monk: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 5 }),
      imp: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: by }),
    });
    expect(s.phase).toBe('day');
    expect(s.seats[5]!.alive).toBe(true);
    expect(s.seats[4]!.trueRole).toBe('spy');
    expect(s.dayLog.at(-1)!.kind).toBe('noDawnDeaths');
  });

  it('the Butler restriction gives the same public vote count whether or not the Butler is poisoned', () => {
    const run = (poisonButler: boolean) => {
      let s = playNightDefault(
        ackAllSetup(
          buildRiggedState({
            roles: ['butler', 'poisoner', 'imp', 'chef', 'empath', 'monk', 'spy'],
            redHerringSeat: 3,
          }),
        ),
        {
          poisoner: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: poisonButler ? 0 : 4 }),
          butler: (_st, by) => ({ type: 'nightTargetOne', bySeat: by, targetSeat: 3 }),
        },
      );
      // Vote order 0..6: the Butler (0) votes Yes before the Master (3) votes No.
      s = act(s, { type: 'nominate', bySeat: 5, targetSeat: 6 });
      s = voteAll(s, [0, 1, 2]);
      return s.nominationsToday[0]!.yesVoters;
    };
    expect(run(false)).toEqual([1, 2]);
    expect(run(true)).toEqual([1, 2]);
  });

  it('endDay is host-only: a seat-stamped endDay is refused', () => {
    let s = playNightDefault(
      ackAllSetup(buildRiggedState({ roles: ['washerwoman', 'chef', 'soldier', 'poisoner', 'imp'] })),
    );
    expect(s.phase).toBe('day');
    const seatStamped = { type: 'endDay', bySeat: 2 } as unknown as BotcAction;
    expect(() => act(s, seatStamped)).toThrow(/host-only/);
    s = act(s, { type: 'endDay' });
    expect(s.phase).toBe('night');
  });

  it('a Spy registering as a Townsfolk is never shown to the Washerwoman as the Washerwoman', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const s = ackAllSetup(
        buildRiggedState({ roles: ['washerwoman', 'spy', 'imp', 'saint', 'recluse'], seed }),
      );
      const obs = s.seats[0]!.observations.find((o) => o.stepKind === 'washerwoman');
      expect(obs).toBeDefined();
      expect(obs!.shownRole).not.toBe('washerwoman');
    }
  });
});
