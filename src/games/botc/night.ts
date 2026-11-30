import type { SeatIndex } from '@/engine/types';
import { makeRng, rngFloat, rngInt, rngShuffle, subSeed } from '@/engine/rng';
import {
  ALL_ROLES,
  FIRST_NIGHT_ORDER,
  MINION_ROLES,
  OTHER_NIGHTS_ORDER,
  OUTSIDER_ROLES,
  ROLES,
  TOWNSFOLK_ROLES,
} from './roles';
import type {
  BotcDayEvent,
  BotcGrimoireSeatSnapshot,
  BotcNightObservation,
  BotcNightStep,
  BotcNightStepKind,
  BotcPrivateState,
  BotcRoleId,
  BotcSeatState,
} from './state';

// ============================================================================
// Blood on the Clocktower — Night schedule & Storyteller resolution
// ============================================================================

/**
 * True when `seatIndex`'s character ability actually functions right now.
 * The Drunk has no ability (`trueRole === 'drunk'`), and a poisoned player has
 * no ability (`state.poisonedSeat === seatIndex`). Dead players have no
 * ability unless `allowDead` is true (Ravenkeeper on death night, Recluse/Spy
 * misregistration).
 */
export function isFunctioning(
  state: BotcPrivateState,
  seatIndex: SeatIndex,
  allowDead = false,
): boolean {
  const seat = state.seats[seatIndex];
  if (!seat) return false;
  if (!allowDead && !seat.alive) return false;
  if (seat.trueRole === 'drunk') return false;
  if (state.poisonedSeat === seatIndex) return false;
  return true;
}

/**
 * Whether `seatIndex` registers as Evil to an alignment-checking ability
 * (Chef, Empath). Recluse (when not poisoned) may register as Evil even if
 * dead; Spy (when not poisoned) may register as Good even if dead.
 */
export function registersAsEvil(
  state: BotcPrivateState,
  seatIndex: SeatIndex,
  salt: number,
): boolean {
  const seat = state.seats[seatIndex]!;
  if (seat.trueRole === 'recluse' && state.poisonedSeat !== seatIndex) {
    const rng = makeRng(subSeed(state.seed, 200, state.nightNumber, seatIndex, salt));
    return rngFloat(rng) < 0.5;
  }
  if (seat.trueRole === 'spy' && state.poisonedSeat !== seatIndex) {
    const rng = makeRng(subSeed(state.seed, 201, state.nightNumber, seatIndex, salt));
    return rngFloat(rng) >= 0.5;
  }
  return seat.alignment === 'evil';
}

/**
 * Whether `seatIndex` registers as a Townsfolk when nominating the Virgin.
 * The Drunk is an Outsider and NEVER registers as a Townsfolk. A functioning
 * Spy may register as a Townsfolk.
 */
export function registersAsTownsfolkForVirgin(
  state: BotcPrivateState,
  seatIndex: SeatIndex,
): boolean {
  const seat = state.seats[seatIndex]!;
  if (ROLES[seat.trueRole].type === 'townsfolk') return true;
  if (seat.trueRole === 'spy' && state.poisonedSeat !== seatIndex) {
    const rng = makeRng(subSeed(state.seed, 202, state.dayNumber, seatIndex));
    return rngFloat(rng) < 0.5;
  }
  return false;
}

function appendObservation(
  state: BotcPrivateState,
  seatIndex: SeatIndex,
  obs: BotcNightObservation,
): BotcPrivateState {
  return {
    ...state,
    seats: state.seats.map((s, i) =>
      i === seatIndex ? { ...s, observations: [...s.observations, obs] } : s,
    ),
  };
}

function stepMeta(kind: BotcNightStepKind): {
  role: BotcRoleId;
  interactive: 'ack' | 'oneTarget' | 'twoTargets';
  allowSelf: boolean;
  allowDead: boolean;
} {
  switch (kind) {
    case 'minionInfo':
      return { role: 'poisoner', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'demonInfo':
      return { role: 'imp', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'poisoner':
      return { role: 'poisoner', interactive: 'oneTarget', allowSelf: true, allowDead: false };
    case 'monk':
      return { role: 'monk', interactive: 'oneTarget', allowSelf: false, allowDead: false };
    case 'spy':
      return { role: 'spy', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'scarletWoman':
      return { role: 'scarletWoman', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'imp':
      return { role: 'imp', interactive: 'oneTarget', allowSelf: true, allowDead: false };
    case 'starpassNewImp':
      return { role: 'imp', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'ravenkeeper':
      return { role: 'ravenkeeper', interactive: 'oneTarget', allowSelf: true, allowDead: true };
    case 'washerwoman':
      return { role: 'washerwoman', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'librarian':
      return { role: 'librarian', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'investigator':
      return { role: 'investigator', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'chef':
      return { role: 'chef', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'empath':
      return { role: 'empath', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'fortuneTeller':
      return { role: 'fortuneTeller', interactive: 'twoTargets', allowSelf: true, allowDead: true };
    case 'undertaker':
      return { role: 'undertaker', interactive: 'ack', allowSelf: false, allowDead: false };
    case 'butler':
      return { role: 'butler', interactive: 'oneTarget', allowSelf: false, allowDead: false };
  }
}

export function buildNightSchedule(
  seats: readonly BotcSeatState[],
  nightNumber: number,
  toymaker: boolean,
  executedTodaySeat: SeatIndex | null,
  pendingScarletWake: readonly SeatIndex[],
  pendingStarpassWake: readonly SeatIndex[],
): BotcNightStep[] {
  const order = nightNumber === 1 ? FIRST_NIGHT_ORDER : OTHER_NIGHTS_ORDER;
  const evilInfoActive = seats.length >= 7 || toymaker;

  return order.map((kind, stepIndex) => {
    const meta = stepMeta(kind);
    let stepSeats: SeatIndex[] = [];

    if (kind === 'minionInfo') {
      if (evilInfoActive) {
        stepSeats = seats
          .filter((s) => s.alive && ROLES[s.trueRole].type === 'minion')
          .map((s) => s.index);
      }
    } else if (kind === 'demonInfo') {
      if (evilInfoActive) {
        stepSeats = seats.filter((s) => s.alive && s.trueRole === 'imp').map((s) => s.index);
      }
    } else if (kind === 'scarletWoman') {
      stepSeats = pendingScarletWake.filter((idx) => seats[idx]?.alive);
    } else if (kind === 'starpassNewImp') {
      stepSeats = pendingStarpassWake.filter((idx) => seats[idx]?.alive);
    } else if (kind === 'ravenkeeper') {
      // Populated dynamically during the night if a Ravenkeeper (or Drunk-as-Ravenkeeper) dies.
      stepSeats = [];
    } else if (kind === 'undertaker') {
      if (executedTodaySeat !== null) {
        stepSeats = seats
          .filter((s) => s.alive && s.believedRole === 'undertaker')
          .map((s) => s.index);
      }
    } else if (kind === 'imp') {
      stepSeats = seats.filter((s) => s.alive && s.trueRole === 'imp').map((s) => s.index);
    } else {
      stepSeats = seats
        .filter((s) => s.alive && s.believedRole === meta.role)
        .map((s) => s.index);
    }

    return {
      stepIndex,
      kind,
      role: meta.role,
      seats: stepSeats,
      interactive: meta.interactive,
      allowSelf: meta.allowSelf,
      allowDead: meta.allowDead,
      resolved: false,
    };
  });
}

// ============================================================================
// Observational Night Steps (auto-populated when step becomes active)
// ============================================================================

function buildGrimoireSnapshot(
  state: BotcPrivateState,
  forSeat: SeatIndex,
): BotcGrimoireSeatSnapshot[] {
  const sober = isFunctioning(state, forSeat);
  const rng = makeRng(subSeed(state.seed, 301, state.nightNumber, forSeat));
  const fakeRoles = rngShuffle(rng, ALL_ROLES);
  return state.seats.map((s, i) => ({
    seat: s.index,
    name: s.name,
    trueRole: sober ? s.trueRole : fakeRoles[i % fakeRoles.length]!,
    believedRole: sober ? s.believedRole : fakeRoles[i % fakeRoles.length]!,
    alive: s.alive,
    isPoisoned: sober ? state.poisonedSeat === s.index : false,
    isProtected: sober ? state.monkProtectedSeat === s.index : false,
    isRedHerring: sober ? state.redHerringSeat === s.index : false,
  }));
}

function resolveWasherwoman(state: BotcPrivateState, seat: SeatIndex): BotcNightObservation {
  const rng = makeRng(subSeed(state.seed, 310, state.nightNumber, seat));
  const others = state.seats.filter((s) => s.index !== seat);
  const sober = isFunctioning(state, seat);

  if (sober) {
    // Candidates: other players whose trueRole is a Townsfolk, or a functioning Spy.
    const candidates: Array<{ seat: SeatIndex; role: BotcRoleId }> = [];
    for (const o of others) {
      if (ROLES[o.trueRole].type === 'townsfolk') {
        candidates.push({ seat: o.index, role: o.trueRole });
      } else if (o.trueRole === 'spy' && state.poisonedSeat !== o.index && rngFloat(rng) < 0.35) {
        // Never show the Spy as the Washerwoman — that would give the lie away.
        const fakePool = TOWNSFOLK_ROLES.filter((r) => r !== 'washerwoman');
        const fakeTf = fakePool[rngInt(rng, fakePool.length)]!;
        candidates.push({ seat: o.index, role: fakeTf });
      }
    }
    if (candidates.length > 0) {
      const picked = candidates[rngInt(rng, candidates.length)]!;
      const wrongPool = others.filter((o) => o.index !== picked.seat);
      const wrong = wrongPool[rngInt(rng, wrongPool.length)]!;
      const pair: [SeatIndex, SeatIndex] =
        rngFloat(rng) < 0.5 ? [picked.seat, wrong.index] : [wrong.index, picked.seat];
      return {
        nightNumber: state.nightNumber,
        stepKind: 'washerwoman',
        role: 'washerwoman',
        text: `Either ${state.seats[pair[0]]!.name} or ${state.seats[pair[1]]!.name} is the ${ROLES[picked.role].name}.`,
        pairSeats: pair,
        shownRole: picked.role,
      };
    }
  }

  // Drunk or poisoned: give a false pair + Townsfolk that neither player actually holds.
  const shuffledOthers = rngShuffle(rng, others);
  const a = shuffledOthers[0]!;
  const b = shuffledOthers[1] ?? shuffledOthers[0]!;
  const falseTownsfolk = TOWNSFOLK_ROLES.filter(
    (r) => r !== a.trueRole && r !== b.trueRole && r !== 'washerwoman',
  );
  const shownRole =
    falseTownsfolk[rngInt(rng, falseTownsfolk.length)] ?? 'chef';
  const pair: [SeatIndex, SeatIndex] = [a.index, b.index];
  return {
    nightNumber: state.nightNumber,
    stepKind: 'washerwoman',
    role: 'washerwoman',
    text: `Either ${a.name} or ${b.name} is the ${ROLES[shownRole].name}.`,
    pairSeats: pair,
    shownRole,
  };
}

function resolveLibrarian(state: BotcPrivateState, seat: SeatIndex): BotcNightObservation {
  const rng = makeRng(subSeed(state.seed, 311, state.nightNumber, seat));
  const others = state.seats.filter((s) => s.index !== seat);
  const sober = isFunctioning(state, seat);

  if (sober) {
    const candidates: Array<{ seat: SeatIndex; role: BotcRoleId }> = [];
    for (const o of others) {
      if (ROLES[o.trueRole].type === 'outsider') {
        candidates.push({ seat: o.index, role: o.trueRole });
      } else if (o.trueRole === 'spy' && state.poisonedSeat !== o.index && rngFloat(rng) < 0.35) {
        const fakeOut = OUTSIDER_ROLES[rngInt(rng, OUTSIDER_ROLES.length)]!;
        candidates.push({ seat: o.index, role: fakeOut });
      }
    }
    if (candidates.length === 0) {
      return {
        nightNumber: state.nightNumber,
        stepKind: 'librarian',
        role: 'librarian',
        text: 'There are 0 Outsiders in play.',
        zeroOutsiders: true,
        count: 0,
      };
    }
    const picked = candidates[rngInt(rng, candidates.length)]!;
    const wrongPool = others.filter((o) => o.index !== picked.seat);
    const wrong = wrongPool[rngInt(rng, wrongPool.length)]!;
    const pair: [SeatIndex, SeatIndex] =
      rngFloat(rng) < 0.5 ? [picked.seat, wrong.index] : [wrong.index, picked.seat];
    return {
      nightNumber: state.nightNumber,
      stepKind: 'librarian',
      role: 'librarian',
      text: `Either ${state.seats[pair[0]]!.name} or ${state.seats[pair[1]]!.name} is the ${ROLES[picked.role].name}.`,
      pairSeats: pair,
      shownRole: picked.role,
    };
  }

  // Drunk or poisoned: if Outsiders exist, 40% chance of false "0 Outsiders", else false pair.
  const anyOutsider = others.some((o) => ROLES[o.trueRole].type === 'outsider');
  if (anyOutsider && rngFloat(rng) < 0.4) {
    return {
      nightNumber: state.nightNumber,
      stepKind: 'librarian',
      role: 'librarian',
      text: 'There are 0 Outsiders in play.',
      zeroOutsiders: true,
      count: 0,
    };
  }
  const shuffledOthers = rngShuffle(rng, others);
  const a = shuffledOthers[0]!;
  const b = shuffledOthers[1] ?? shuffledOthers[0]!;
  const falseOutsiders = OUTSIDER_ROLES.filter((r) => r !== a.trueRole && r !== b.trueRole);
  const shownRole = falseOutsiders[rngInt(rng, falseOutsiders.length)] ?? 'saint';
  const pair: [SeatIndex, SeatIndex] = [a.index, b.index];
  return {
    nightNumber: state.nightNumber,
    stepKind: 'librarian',
    role: 'librarian',
    text: `Either ${a.name} or ${b.name} is the ${ROLES[shownRole].name}.`,
    pairSeats: pair,
    shownRole,
  };
}

function resolveInvestigator(state: BotcPrivateState, seat: SeatIndex): BotcNightObservation {
  const rng = makeRng(subSeed(state.seed, 312, state.nightNumber, seat));
  const others = state.seats.filter((s) => s.index !== seat);
  const sober = isFunctioning(state, seat);

  if (sober) {
    const candidates: Array<{ seat: SeatIndex; role: BotcRoleId }> = [];
    for (const o of others) {
      if (ROLES[o.trueRole].type === 'minion') {
        candidates.push({ seat: o.index, role: o.trueRole });
      } else if (o.trueRole === 'recluse' && state.poisonedSeat !== o.index && rngFloat(rng) < 0.4) {
        const fakeMinion = MINION_ROLES[rngInt(rng, MINION_ROLES.length)]!;
        candidates.push({ seat: o.index, role: fakeMinion });
      }
    }
    if (candidates.length > 0) {
      const picked = candidates[rngInt(rng, candidates.length)]!;
      const wrongPool = others.filter((o) => o.index !== picked.seat);
      const wrong = wrongPool[rngInt(rng, wrongPool.length)]!;
      const pair: [SeatIndex, SeatIndex] =
        rngFloat(rng) < 0.5 ? [picked.seat, wrong.index] : [wrong.index, picked.seat];
      return {
        nightNumber: state.nightNumber,
        stepKind: 'investigator',
        role: 'investigator',
        text: `Either ${state.seats[pair[0]]!.name} or ${state.seats[pair[1]]!.name} is the ${ROLES[picked.role].name}.`,
        pairSeats: pair,
        shownRole: picked.role,
      };
    }
  }

  // Drunk or poisoned: false Minion pair.
  const shuffledOthers = rngShuffle(rng, others);
  const a = shuffledOthers[0]!;
  const b = shuffledOthers[1] ?? shuffledOthers[0]!;
  const falseMinions = MINION_ROLES.filter((r) => r !== a.trueRole && r !== b.trueRole);
  const shownRole = falseMinions[rngInt(rng, falseMinions.length)] ?? 'poisoner';
  const pair: [SeatIndex, SeatIndex] = [a.index, b.index];
  return {
    nightNumber: state.nightNumber,
    stepKind: 'investigator',
    role: 'investigator',
    text: `Either ${a.name} or ${b.name} is the ${ROLES[shownRole].name}.`,
    pairSeats: pair,
    shownRole,
  };
}

function resolveChef(state: BotcPrivateState, seat: SeatIndex): BotcNightObservation {
  const n = state.seats.length;
  const evilFlags = state.seats.map((s) => registersAsEvil(state, s.index, 313));
  let truePairs = 0;
  for (let i = 0; i < n; i++) {
    if (evilFlags[i] && evilFlags[(i + 1) % n]) {
      truePairs++;
    }
  }
  let shownCount = truePairs;
  if (!isFunctioning(state, seat)) {
    const rng = makeRng(subSeed(state.seed, 314, state.nightNumber, seat));
    shownCount = truePairs === 0 ? (rngFloat(rng) < 0.75 ? 1 : 2) : 0;
  }
  return {
    nightNumber: state.nightNumber,
    stepKind: 'chef',
    role: 'chef',
    text: `There ${shownCount === 1 ? 'is 1 pair' : `are ${shownCount} pairs`} of neighboring evil players.`,
    count: shownCount,
  };
}

export function aliveNeighborsOf(
  seats: readonly BotcSeatState[],
  seat: SeatIndex,
): [SeatIndex, SeatIndex] {
  const n = seats.length;
  let left = seat;
  for (let step = 1; step < n; step++) {
    const idx = (seat - step + n) % n;
    if (seats[idx]!.alive) {
      left = idx;
      break;
    }
  }
  let right = seat;
  for (let step = 1; step < n; step++) {
    const idx = (seat + step) % n;
    if (seats[idx]!.alive) {
      right = idx;
      break;
    }
  }
  return [left, right];
}

function resolveEmpath(state: BotcPrivateState, seat: SeatIndex): BotcNightObservation {
  const [left, right] = aliveNeighborsOf(state.seats, seat);
  const uniqueNeighbors = left === right ? [left] : [left, right];
  let trueCount = 0;
  for (const nb of uniqueNeighbors) {
    if (nb !== seat && registersAsEvil(state, nb, 315 + seat)) {
      trueCount++;
    }
  }
  let shownCount = trueCount;
  if (!isFunctioning(state, seat)) {
    const rng = makeRng(subSeed(state.seed, 316, state.nightNumber, seat));
    const options = [0, 1, 2].filter((c) => c !== trueCount);
    shownCount = options[rngInt(rng, options.length)]!;
  }
  const nbNames =
    left === right
      ? state.seats[left]!.name
      : `${state.seats[left]!.name} & ${state.seats[right]!.name}`;
  return {
    nightNumber: state.nightNumber,
    stepKind: 'empath',
    role: 'empath',
    text: `Night ${state.nightNumber}: ${shownCount} of your alive neighbors (${nbNames}) ${shownCount === 1 ? 'is' : 'are'} evil.`,
    count: shownCount,
    targetSeats: [left, right],
  };
}

function resolveUndertaker(state: BotcPrivateState, seat: SeatIndex): BotcNightObservation {
  const execSeat = state.executedTodaySeat!;
  const target = state.seats[execSeat]!;
  const rng = makeRng(subSeed(state.seed, 317, state.nightNumber, seat));
  let shownRole: BotcRoleId = target.trueRole;
  // Misregistrations and false info never claim the viewer's own character.
  const ownRole = state.seats[seat]!.believedRole;

  if (isFunctioning(state, seat)) {
    if (target.trueRole === 'recluse' && state.poisonedSeat !== execSeat && rngFloat(rng) < 0.4) {
      shownRole = rngFloat(rng) < 0.7 ? MINION_ROLES[rngInt(rng, MINION_ROLES.length)]! : 'imp';
    } else if (target.trueRole === 'spy' && state.poisonedSeat !== execSeat && rngFloat(rng) < 0.4) {
      const fakePool = TOWNSFOLK_ROLES.filter((r) => r !== ownRole);
      shownRole = fakePool[rngInt(rng, fakePool.length)]!;
    }
  } else {
    const alternatives = ALL_ROLES.filter((r) => r !== target.trueRole && r !== ownRole);
    shownRole = alternatives[rngInt(rng, alternatives.length)]!;
  }

  return {
    nightNumber: state.nightNumber,
    stepKind: 'undertaker',
    role: 'undertaker',
    text: `Night ${state.nightNumber}: ${target.name} (executed today) was the ${ROLES[shownRole].name}.`,
    targetSeats: [execSeat],
    shownRole,
  };
}

export function runAutoNightStep(state: BotcPrivateState, step: BotcNightStep): BotcPrivateState {
  let next = state;
  for (const seat of step.seats) {
    switch (step.kind) {
      case 'minionInfo': {
        const demonSeat = next.seats.find((s) => s.trueRole === 'imp')?.index ?? 0;
        const otherMinions = next.seats
          .filter((s) => s.index !== seat && ROLES[s.trueRole].type === 'minion')
          .map((s) => s.index);
        const otherNames =
          otherMinions.length > 0
            ? ` Fellow Minion(s): ${otherMinions.map((i) => next.seats[i]!.name).join(', ')}.`
            : '';
        next = appendObservation(next, seat, {
          nightNumber: next.nightNumber,
          stepKind: 'minionInfo',
          role: next.seats[seat]!.believedRole,
          text: `${next.seats[demonSeat]!.name} is the Demon (Imp).${otherNames}`,
          demonSeat,
          minionSeats: otherMinions,
        });
        break;
      }
      case 'demonInfo': {
        const minionSeats = next.seats
          .filter((s) => ROLES[s.trueRole].type === 'minion')
          .map((s) => s.index);
        const minionNames =
          minionSeats.length > 0
            ? minionSeats.map((i) => next.seats[i]!.name).join(', ')
            : 'none';
        const bluffNames = next.demonBluffs.map((r) => ROLES[r].name).join(', ');
        next = appendObservation(next, seat, {
          nightNumber: next.nightNumber,
          stepKind: 'demonInfo',
          role: 'imp',
          text: `Your Minion(s): ${minionNames}. Not-in-play bluffs: ${bluffNames}.`,
          minionSeats,
          demonBluffs: [...next.demonBluffs],
        });
        break;
      }
      case 'spy': {
        const grimoire = buildGrimoireSnapshot(next, seat);
        next = appendObservation(next, seat, {
          nightNumber: next.nightNumber,
          stepKind: 'spy',
          role: 'spy',
          text: `Night ${next.nightNumber}: You inspected the Grimoire.`,
          grimoire,
        });
        break;
      }
      case 'scarletWoman': {
        next = appendObservation(next, seat, {
          nightNumber: next.nightNumber,
          stepKind: 'scarletWoman',
          role: 'imp',
          text: `Night ${next.nightNumber}: The Demon died with 5+ players alive — you are now the Imp!`,
        });
        break;
      }
      case 'starpassNewImp': {
        next = appendObservation(next, seat, {
          nightNumber: next.nightNumber,
          stepKind: 'starpassNewImp',
          role: 'imp',
          text: `Night ${next.nightNumber}: The Imp killed themselves in the night — you have become the Imp!`,
        });
        break;
      }
      case 'washerwoman':
        next = appendObservation(next, seat, resolveWasherwoman(next, seat));
        break;
      case 'librarian':
        next = appendObservation(next, seat, resolveLibrarian(next, seat));
        break;
      case 'investigator':
        next = appendObservation(next, seat, resolveInvestigator(next, seat));
        break;
      case 'chef':
        next = appendObservation(next, seat, resolveChef(next, seat));
        break;
      case 'empath':
        next = appendObservation(next, seat, resolveEmpath(next, seat));
        break;
      case 'undertaker':
        next = appendObservation(next, seat, resolveUndertaker(next, seat));
        break;
      default:
        break;
    }
  }
  return next;
}

// ============================================================================
// Night Step Cursor & Interactive Step Resolution
// ============================================================================

export function activateFrom(state: BotcPrivateState, index: number): BotcPrivateState {
  const schedule = state.nightSchedule.slice();
  let i = index;
  while (i < schedule.length && schedule[i]!.seats.length === 0) {
    schedule[i] = { ...schedule[i]!, resolved: true };
    i++;
  }
  let next: BotcPrivateState = {
    ...state,
    nightSchedule: schedule,
    nightStepIndex: i,
  };
  if (i >= schedule.length) {
    return transitionNightToDay(next);
  }
  const step = schedule[i]!;
  if (step.interactive === 'ack') {
    next = runAutoNightStep(next, step);
  }
  return next;
}

export function transitionNightToDay(state: BotcPrivateState): BotcPrivateState {
  const dayNumber = state.dayNumber + 1;
  const died = state.diedTonight.slice();
  const dawnEvent: BotcDayEvent =
    died.length > 0
      ? {
          dayNumber,
          kind: 'dawnDeaths',
          text:
            died.length === 1
              ? `Dawn of Day ${dayNumber}: ${state.seats[died[0]!]!.name} died in the night.`
              : `Dawn of Day ${dayNumber}: ${died.map((s) => state.seats[s]!.name).join(' and ')} died in the night.`,
          killedSeat: died[0] ?? null,
        }
      : {
          dayNumber,
          kind: 'noDawnDeaths',
          text: `Dawn of Day ${dayNumber}: No one died in the night.`,
          killedSeat: null,
        };

  return {
    ...state,
    phase: 'day',
    dayNumber,
    pendingScarletWake: [],
    pendingStarpassWake: [],
    executedTodaySeat: null,
    onTheBlock: null,
    activeNomination: null,
    nominationsToday: [],
    dayLog: [...state.dayLog, dawnEvent],
    seats: state.seats.map((s) => ({
      ...s,
      hasNominatedToday: false,
      wasNominatedToday: false,
      passedDay: false,
    })),
  };
}

export function finishSeatNightStep(state: BotcPrivateState, seat: SeatIndex): BotcPrivateState {
  if (state.phase !== 'night') return state;
  const step = state.nightSchedule[state.nightStepIndex];
  if (!step) return state;
  const acks = state.nightStepAcks[step.stepIndex] ?? [];
  const nextAcks = acks.includes(seat) ? acks : [...acks, seat];
  const next: BotcPrivateState = {
    ...state,
    nightStepAcks: { ...state.nightStepAcks, [step.stepIndex]: nextAcks },
  };
  if (step.seats.every((s) => nextAcks.includes(s))) {
    const schedule = next.nightSchedule.slice();
    schedule[next.nightStepIndex] = { ...step, resolved: true };
    return activateFrom({ ...next, nightSchedule: schedule }, next.nightStepIndex + 1);
  }
  return next;
}

export function applyPoisonerChoice(
  state: BotcPrivateState,
  bySeat: SeatIndex,
  targetSeat: SeatIndex,
): BotcPrivateState {
  const actor = state.seats[bySeat]!;
  const functioning = actor.alive && actor.trueRole === 'poisoner';
  const next: BotcPrivateState = {
    ...state,
    poisonedSeat: functioning ? targetSeat : state.poisonedSeat,
    poisonerSeat: functioning ? bySeat : state.poisonerSeat,
  };
  return appendObservation(next, bySeat, {
    nightNumber: state.nightNumber,
    stepKind: 'poisoner',
    role: 'poisoner',
    text: `Night ${state.nightNumber}: You poisoned ${state.seats[targetSeat]!.name}.`,
    targetSeats: [targetSeat],
  });
}

export function applyMonkChoice(
  state: BotcPrivateState,
  bySeat: SeatIndex,
  targetSeat: SeatIndex,
): BotcPrivateState {
  const functioning = isFunctioning(state, bySeat);
  const next: BotcPrivateState = {
    ...state,
    monkProtectedSeat: functioning ? targetSeat : null,
  };
  return appendObservation(next, bySeat, {
    nightNumber: state.nightNumber,
    stepKind: 'monk',
    role: 'monk',
    text: `Night ${state.nightNumber}: You protected ${state.seats[targetSeat]!.name} from the Demon tonight.`,
    targetSeats: [targetSeat],
  });
}

export function applyButlerChoice(
  state: BotcPrivateState,
  bySeat: SeatIndex,
  targetSeat: SeatIndex,
): BotcPrivateState {
  const next: BotcPrivateState = {
    ...state,
    butlerMaster: { ...state.butlerMaster, [bySeat]: targetSeat },
  };
  return appendObservation(next, bySeat, {
    nightNumber: state.nightNumber,
    stepKind: 'butler',
    role: 'butler',
    text: `Night ${state.nightNumber}: You chose ${state.seats[targetSeat]!.name} as your Master for tomorrow.`,
    targetSeats: [targetSeat],
  });
}

export function applyFortuneTellerChoice(
  state: BotcPrivateState,
  bySeat: SeatIndex,
  targetA: SeatIndex,
  targetB: SeatIndex,
): BotcPrivateState {
  const rng = makeRng(subSeed(state.seed, 330, state.nightNumber, bySeat, targetA, targetB));
  const checkSeat = (idx: SeatIndex): boolean => {
    const s = state.seats[idx]!;
    if (s.trueRole === 'imp') return true;
    if (idx === state.redHerringSeat) return true;
    if (s.trueRole === 'recluse' && state.poisonedSeat !== idx && rngFloat(rng) < 0.5) return true;
    return false;
  };
  const trueYes = checkSeat(targetA) || checkSeat(targetB);
  const shownYes = isFunctioning(state, bySeat) ? trueYes : !trueYes;

  return appendObservation(state, bySeat, {
    nightNumber: state.nightNumber,
    stepKind: 'fortuneTeller',
    role: 'fortuneTeller',
    text: `Night ${state.nightNumber}: ${state.seats[targetA]!.name} & ${state.seats[targetB]!.name} — ${shownYes ? 'YES (Demon detected)' : 'NO (neither registers as Demon)'}.`,
    targetSeats: [targetA, targetB],
    yesNo: shownYes,
  });
}

export function applyRavenkeeperChoice(
  state: BotcPrivateState,
  bySeat: SeatIndex,
  targetSeat: SeatIndex,
): BotcPrivateState {
  const target = state.seats[targetSeat]!;
  const rng = makeRng(subSeed(state.seed, 340, state.nightNumber, bySeat, targetSeat));
  // Ravenkeeper uses their ability while dead on the night they died (`allowDead = true`).
  const sober = isFunctioning(state, bySeat, true);
  let shownRole: BotcRoleId = target.trueRole;
  // Misregistrations and false info never claim the viewer's own character —
  // except when the Ravenkeeper chose themselves, where seeing it is no tell.
  const ownRole = state.seats[bySeat]!.believedRole;

  if (sober) {
    if (target.trueRole === 'recluse' && state.poisonedSeat !== targetSeat && rngFloat(rng) < 0.4) {
      shownRole = rngFloat(rng) < 0.7 ? MINION_ROLES[rngInt(rng, MINION_ROLES.length)]! : 'imp';
    } else if (target.trueRole === 'spy' && state.poisonedSeat !== targetSeat && rngFloat(rng) < 0.4) {
      const fakePool = TOWNSFOLK_ROLES.filter((r) => r !== ownRole);
      shownRole = fakePool[rngInt(rng, fakePool.length)]!;
    }
  } else {
    const alternatives = ALL_ROLES.filter(
      (r) => r !== target.trueRole && (targetSeat === bySeat || r !== ownRole),
    );
    shownRole = alternatives[rngInt(rng, alternatives.length)]!;
  }

  return appendObservation(state, bySeat, {
    nightNumber: state.nightNumber,
    stepKind: 'ravenkeeper',
    role: 'ravenkeeper',
    text: `Night ${state.nightNumber} (Ravenkeeper): ${target.name} is the ${ROLES[shownRole].name}.`,
    targetSeats: [targetSeat],
    shownRole,
  });
}

function killSeatAtNight(state: BotcPrivateState, victimSeat: SeatIndex): BotcPrivateState {
  const victim = state.seats[victimSeat]!;
  if (!victim.alive) return state;

  const clearPoison =
    victim.trueRole === 'poisoner' && state.poisonerSeat === victimSeat;

  // Remove the killed player from any subsequent steps tonight, except `ravenkeeper`,
  // which wakes specifically because the Ravenkeeper died tonight!
  const schedule = state.nightSchedule.map((st, idx) => {
    if (idx <= state.nightStepIndex) return st;
    if (st.kind === 'ravenkeeper') {
      if (victim.believedRole === 'ravenkeeper' && !st.seats.includes(victimSeat)) {
        return { ...st, seats: [...st.seats, victimSeat] };
      }
      return st;
    }
    return { ...st, seats: st.seats.filter((s) => s !== victimSeat) };
  });

  return {
    ...state,
    seats: state.seats.map((s, i) => (i === victimSeat ? { ...s, alive: false } : s)),
    diedTonight: [...state.diedTonight, victimSeat],
    poisonedSeat: clearPoison ? null : state.poisonedSeat,
    poisonerSeat: clearPoison ? null : state.poisonerSeat,
    nightSchedule: schedule,
  };
}

export function applyImpChoice(
  state: BotcPrivateState,
  bySeat: SeatIndex,
  targetSeat: SeatIndex,
): BotcPrivateState {
  let next = appendObservation(state, bySeat, {
    nightNumber: state.nightNumber,
    stepKind: 'imp',
    role: 'imp',
    text:
      targetSeat === bySeat
        ? `Night ${state.nightNumber}: You chose to kill yourself (starpass).`
        : `Night ${state.nightNumber}: You attacked ${state.seats[targetSeat]!.name} in the night.`,
    targetSeats: [targetSeat],
  });

  // If the Imp is poisoned, their attack fails completely.
  if (!isFunctioning(next, bySeat)) {
    return next;
  }

  // Imp self-kill (Starpass): "If you kill yourself this way, a Minion becomes the Imp."
  if (targetSeat === bySeat) {
    // A Monk-protected Imp is safe from the Demon — including itself — so the
    // self-kill fails and no Minion becomes the Imp.
    if (next.monkProtectedSeat === bySeat) {
      return next;
    }
    const aliveMinions = next.seats.filter(
      (s) => s.alive && s.index !== bySeat && ROLES[s.trueRole].type === 'minion',
    );
    next = killSeatAtNight(next, bySeat);

    if (aliveMinions.length === 0) {
      // No alive Minion to receive the Demonhood — the Demon is dead and Good wins!
      return {
        ...next,
        phase: 'gameOver',
        winnerTeam: 'good',
        winReason: 'demonKilled',
      };
    }

    // Official rule: if a Scarlet Woman is alive, she is prioritized for the starpass;
    // otherwise choose an alive Minion.
    const rng = makeRng(subSeed(next.seed, 350, next.nightNumber, bySeat));
    const scarlet = aliveMinions.find((m) => m.trueRole === 'scarletWoman');
    const chosenMinion = scarlet ?? aliveMinions[rngInt(rng, aliveMinions.length)]!;
    const clearPoison =
      chosenMinion.trueRole === 'poisoner' && next.poisonerSeat === chosenMinion.index;

    const schedule = next.nightSchedule.map((st, idx) => {
      if (idx <= next.nightStepIndex) return st;
      if (st.kind === 'starpassNewImp') {
        return { ...st, seats: [...st.seats, chosenMinion.index] };
      }
      // The new Imp has lost their Minion ability, so they must not wake for it
      // later tonight (e.g. the Spy, who wakes at the end of the night).
      return { ...st, seats: st.seats.filter((s) => s !== chosenMinion.index) };
    });

    next = {
      ...next,
      seats: next.seats.map((s, i) =>
        i === chosenMinion.index ? { ...s, trueRole: 'imp', believedRole: 'imp' } : s,
      ),
      poisonedSeat: clearPoison ? null : next.poisonedSeat,
      poisonerSeat: clearPoison ? null : next.poisonerSeat,
      nightSchedule: schedule,
    };

    // Check if the self-kill reduced living players to <= 2 (with the new Imp alive).
    if (next.seats.filter((s) => s.alive).length <= 2) {
      return {
        ...next,
        phase: 'gameOver',
        winnerTeam: 'evil',
        winReason: 'evilOverrun',
      };
    }
    return next;
  }

  // Normal Imp attack on another player.
  let victimSeat = targetSeat;
  const target = next.seats[victimSeat]!;
  if (!target.alive) {
    return next;
  }

  // Monk protection check.
  if (next.monkProtectedSeat === victimSeat) {
    return next;
  }

  // Soldier immunity check.
  if (target.trueRole === 'soldier' && isFunctioning(next, victimSeat)) {
    return next;
  }

  // Mayor bounce check: "If you die at night, another player might die instead."
  if (target.trueRole === 'mayor' && isFunctioning(next, victimSeat)) {
    const rng = makeRng(subSeed(next.seed, 351, next.nightNumber, victimSeat));
    const bounceCandidates = next.seats.filter(
      (s) =>
        s.alive &&
        s.index !== victimSeat &&
        s.index !== bySeat &&
        s.trueRole !== 'imp' &&
        next.monkProtectedSeat !== s.index &&
        !(s.trueRole === 'soldier' && isFunctioning(next, s.index)),
    );
    if (bounceCandidates.length > 0 && rngFloat(rng) < 0.75) {
      victimSeat = bounceCandidates[rngInt(rng, bounceCandidates.length)]!.index;
    }
  }

  next = killSeatAtNight(next, victimSeat);

  // Check if living player count dropped to 2 or fewer with Demon alive.
  const aliveCount = next.seats.filter((s) => s.alive).length;
  if (aliveCount <= 2) {
    return {
      ...next,
      phase: 'gameOver',
      winnerTeam: 'evil',
      winReason: 'evilOverrun',
    };
  }

  return next;
}
