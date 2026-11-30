import type { SeatIndex } from '@/engine/types';
import { ROLES, baseDistributionFor } from './roles';
import type {
  BotcNightObservation,
  BotcNightStep,
  BotcPrivateState,
  BotcPublicState,
  BotcYourNightStep,
} from './state';

// ============================================================================
// Blood on the Clocktower — `viewFor` redaction chokepoint
// ============================================================================

export function isValidSeat(state: BotcPrivateState, seat: unknown): seat is SeatIndex {
  return (
    typeof seat === 'number' &&
    Number.isInteger(seat) &&
    seat >= 0 &&
    seat < state.seats.length
  );
}

export function currentNightStep(state: BotcPrivateState): BotcNightStep | null {
  if (state.phase !== 'night') return null;
  return state.nightSchedule[state.nightStepIndex] ?? null;
}

export function hasActedThisNightStep(state: BotcPrivateState, seat: SeatIndex): boolean {
  const step = currentNightStep(state);
  if (!step) return false;
  return (state.nightStepAcks[step.stepIndex] ?? []).includes(seat);
}

function nightPromptFor(state: BotcPrivateState, seat: SeatIndex, step: BotcNightStep): string {
  switch (step.kind) {
    case 'minionInfo':
      return 'Read your Minion information, then return to sleep.';
    case 'demonInfo':
      return 'Memorize your Minions and your 3 not-in-play bluffs, then return to sleep.';
    case 'poisoner':
      return 'Choose a player to poison tonight and tomorrow day.';
    case 'monk':
      return 'Choose a player (not yourself) to protect from the Demon tonight.';
    case 'spy':
      return 'Inspect the Grimoire, then return to sleep.';
    case 'scarletWoman':
    case 'starpassNewImp':
      return 'You have become the Imp! Acknowledge to continue the night.';
    case 'imp':
      return 'Choose a player to kill tonight (choose yourself to starpass to an alive Minion).';
    case 'ravenkeeper':
      return 'You died tonight! Choose any player to learn their character.';
    case 'fortuneTeller':
      return 'Choose 2 players to learn whether either registers as the Demon.';
    case 'butler':
      return 'Choose a player (not yourself) as your Master for tomorrow.';
    default: {
      const roleName = ROLES[ state.seats[seat]?.believedRole ?? step.role ].name;
      return `Review your ${roleName} information from the Storyteller, then return to sleep.`;
    }
  }
}

export function yourNightStep(
  state: BotcPrivateState,
  seat: SeatIndex,
): BotcYourNightStep | null {
  const step = currentNightStep(state);
  if (!step || !step.seats.includes(seat) || hasActedThisNightStep(state, seat)) {
    return null;
  }
  const me = state.seats[seat]!;
  return {
    kind: step.kind,
    role: step.kind === 'minionInfo' ? me.believedRole : step.role,
    interactive: step.interactive,
    allowSelf: step.allowSelf,
    allowDead: step.allowDead,
    prompt: nightPromptFor(state, seat, step),
  };
}

export function canSeatVoteYes(state: BotcPrivateState, seat: SeatIndex): boolean {
  if (state.phase !== 'voting' || !state.activeNomination) return false;
  const s = state.seats[seat];
  if (!s) return false;
  if (!s.alive && !s.hasGhostVote) return false;

  // Butler constraint: while alive, the Butler may only vote Yes if their
  // Master is voting Yes (or hasn't voted No yet and is still able to vote).
  if (s.alive && s.believedRole === 'butler') {
    const master = state.butlerMaster[seat];
    if (master !== null && master !== undefined) {
      const masterSeat = state.seats[master];
      if (!masterSeat) return false;
      const recordedMasterVote = state.activeNomination.votes[master];
      if (recordedMasterVote === false) return false;
      if (!masterSeat.alive && !masterSeat.hasGhostVote) return false;
    }
  }
  return true;
}

function cloneObservation(obs: BotcNightObservation): BotcNightObservation {
  return {
    ...obs,
    pairSeats: obs.pairSeats ? [obs.pairSeats[0], obs.pairSeats[1]] : undefined,
    targetSeats: obs.targetSeats ? obs.targetSeats.slice() : undefined,
    minionSeats: obs.minionSeats ? obs.minionSeats.slice() : undefined,
    demonBluffs: obs.demonBluffs ? obs.demonBluffs.slice() : undefined,
    grimoire: obs.grimoire ? obs.grimoire.map((g) => ({ ...g })) : undefined,
  };
}

export function viewFor(state: BotcPrivateState, seat: SeatIndex | null): BotcPublicState {
  const isOver = state.phase === 'gameOver';
  const me = isValidSeat(state, seat) ? state.seats[seat]! : null;
  const nom = state.activeNomination;

  return {
    phase: state.phase,
    nightNumber: state.nightNumber,
    dayNumber: state.dayNumber,
    seats: state.seats.map((s) => ({
      index: s.index,
      name: s.name,
      alive: s.alive,
      hasGhostVote: s.hasGhostVote,
      hasAckedSetup: !!state.setupAcked[s.index],
      hasNominatedToday: s.hasNominatedToday,
      wasNominatedToday: s.wasNominatedToday,
      passedDay: s.passedDay,
      usedSlayerClaim: s.usedSlayerClaim,
      revealedTrueRole: isOver ? s.trueRole : null,
      revealedBelievedRole: isOver ? s.believedRole : null,
      revealedAlignment: isOver ? s.alignment : null,
    })),
    baseDistribution: baseDistributionFor(state.seats.length),
    toymaker: state.toymaker,
    onTheBlock: state.onTheBlock ? { ...state.onTheBlock } : null,
    activeNomination: nom
      ? {
          nominator: nom.nominator,
          nominee: nom.nominee,
          voteOrder: nom.voteOrder.slice(),
          cursor: nom.cursor,
          currentVoter: nom.voteOrder[nom.cursor] ?? null,
          votes: { ...nom.votes },
          threshold: nom.threshold,
        }
      : null,
    nominationsToday: state.nominationsToday.map((r) => ({
      ...r,
      yesVoters: r.yesVoters.slice(),
    })),
    nominationHistory: state.nominationHistory.map((r) => ({
      ...r,
      yesVoters: r.yesVoters.slice(),
    })),
    dayLog: state.dayLog.map((e) => ({ ...e })),
    winnerTeam: state.winnerTeam,
    winReason: state.winReason,

    // Per-seat private slots.
    yourSeat: me ? me.index : null,
    yourRole: me ? me.believedRole : null,
    yourTrueRoleAtEnd: me && isOver ? me.trueRole : null,
    yourAlignment: me ? me.alignment : null,
    yourObservations: me ? me.observations.map(cloneObservation) : [],
    yourNightStep: me ? yourNightStep(state, me.index) : null,
    yourButlerMaster:
      me && me.believedRole === 'butler' ? (state.butlerMaster[me.index] ?? null) : null,
    yourCanVoteYes: me ? canSeatVoteYes(state, me.index) : false,
  };
}
