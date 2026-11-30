import type { SeatIndex } from '@/engine/types';
import { makeRng, rngInt, rngShuffle, subSeed } from '@/engine/rng';
import {
  ALL_ROLES,
  MINION_ROLES,
  OUTSIDER_ROLES,
  ROLES,
  TOWNSFOLK_ROLES,
  effectiveDistributionFor,
} from './roles';
import { activateFrom, buildNightSchedule } from './night';
import type { BotcPrivateState, BotcRoleId, BotcSeatState } from './state';

// ============================================================================
// Blood on the Clocktower — bag validation & initial deal
// ============================================================================

export function validateRoleBag(
  playerCount: number,
  customBag: readonly BotcRoleId[] | null | undefined,
): string | null {
  if (playerCount < 5 || playerCount > 15) {
    return `Blood on the Clocktower requires 5–15 players (got ${playerCount})`;
  }
  if (!customBag || customBag.length === 0) {
    return null; // Random Trouble Brewing bag will be generated at start.
  }
  if (customBag.length !== playerCount) {
    return `The bag must contain ${playerCount} tokens (currently ${customBag.length})`;
  }
  const seen = new Set<BotcRoleId>();
  for (const r of customBag) {
    if (!ROLES[r]) return `Unknown character: ${String(r)}`;
    if (seen.has(r)) return `Duplicate character in bag: ${ROLES[r].name}`;
    seen.add(r);
  }
  const hasBaron = seen.has('baron');
  const expected = effectiveDistributionFor(playerCount, hasBaron);
  const counts = { townsfolk: 0, outsider: 0, minion: 0, demon: 0 };
  for (const r of customBag) {
    counts[ROLES[r].type]++;
  }
  if (counts.demon !== expected.demon) {
    return `Bag must have ${expected.demon} Demon (The Imp)`;
  }
  if (counts.minion !== expected.minion) {
    return `Bag must have ${expected.minion} Minion${expected.minion === 1 ? '' : 's'} for ${playerCount} players (got ${counts.minion})`;
  }
  if (counts.outsider !== expected.outsider) {
    return `Bag must have ${expected.outsider} Outsider${expected.outsider === 1 ? '' : 's'}${hasBaron ? ' (including +2 from Baron)' : ''} (got ${counts.outsider})`;
  }
  if (counts.townsfolk !== expected.townsfolk) {
    return `Bag must have ${expected.townsfolk} Townsfolk (got ${counts.townsfolk})`;
  }
  return null;
}

export function buildRandomBag(playerCount: number, seed: number): BotcRoleId[] {
  const rng = makeRng(subSeed(seed, 101));
  const baseMinions = effectiveDistributionFor(playerCount, false).minion;
  const minions = rngShuffle(rng, MINION_ROLES).slice(0, baseMinions);
  const hasBaron = minions.includes('baron');
  const dist = effectiveDistributionFor(playerCount, hasBaron);
  const townsfolk = rngShuffle(rng, TOWNSFOLK_ROLES).slice(0, dist.townsfolk);
  const outsiders = rngShuffle(rng, OUTSIDER_ROLES).slice(0, dist.outsider);
  return [...townsfolk, ...outsiders, ...minions, 'imp'];
}

export function buildInitialPrivateState(
  playerNames: string[],
  customBag: readonly BotcRoleId[] | null | undefined,
  seed: number,
  toymaker = false,
): BotcPrivateState {
  const playerCount = playerNames.length;
  const err = validateRoleBag(playerCount, customBag);
  if (err) throw new Error(err);

  const bag =
    customBag && customBag.length === playerCount
      ? customBag.slice()
      : buildRandomBag(playerCount, seed);

  const dealRng = makeRng(subSeed(seed, 102));
  const dealtRoles = rngShuffle(dealRng, bag);

  // Pick an out-of-play Townsfolk for the Drunk (if in play).
  const inPlaySet = new Set<BotcRoleId>(dealtRoles);
  const outOfPlayTownsfolk = TOWNSFOLK_ROLES.filter((r) => !inPlaySet.has(r));
  const drunkRng = makeRng(subSeed(seed, 103));
  const drunkFakeRole: BotcRoleId =
    outOfPlayTownsfolk.length > 0
      ? outOfPlayTownsfolk[rngInt(drunkRng, outOfPlayTownsfolk.length)]!
      : 'washerwoman';

  const seats: BotcSeatState[] = dealtRoles.map((trueRole, index) => {
    const believedRole = trueRole === 'drunk' ? drunkFakeRole : trueRole;
    return {
      index,
      name: playerNames[index] ?? `Player ${index + 1}`,
      trueRole,
      believedRole,
      alignment: ROLES[trueRole].alignment,
      alive: true,
      hasGhostVote: true,
      hasNominatedToday: false,
      wasNominatedToday: false,
      passedDay: false,
      usedSlayerClaim: false,
      observations: [],
    };
  });

  // Fortune Teller's Red Herring: must be a Good player (Townsfolk or Outsider).
  const goodSeats = seats.filter((s) => s.alignment === 'good').map((s) => s.index);
  const rhRng = makeRng(subSeed(seed, 104));
  const redHerringSeat: SeatIndex =
    goodSeats.length > 0 ? goodSeats[rngInt(rhRng, goodSeats.length)]! : 0;

  // Demon Bluffs: 3 good roles not in play and not the Drunk's perceived role.
  const usedRoles = new Set<BotcRoleId>();
  for (const s of seats) {
    usedRoles.add(s.trueRole);
    usedRoles.add(s.believedRole);
  }
  const bluffRng = makeRng(subSeed(seed, 105));
  const availableTownsfolkBluffs = rngShuffle(
    bluffRng,
    TOWNSFOLK_ROLES.filter((r) => !usedRoles.has(r)),
  );
  const availableOutsiderBluffs = rngShuffle(
    bluffRng,
    OUTSIDER_ROLES.filter((r) => !usedRoles.has(r) && r !== 'drunk'),
  );
  const bluffPool = [...availableTownsfolkBluffs, ...availableOutsiderBluffs];
  while (bluffPool.length < 3) {
    for (const r of ALL_ROLES) {
      if (ROLES[r].alignment === 'good' && !bluffPool.includes(r)) bluffPool.push(r);
      if (bluffPool.length >= 3) break;
    }
  }
  const demonBluffs: [BotcRoleId, BotcRoleId, BotcRoleId] = [
    bluffPool[0]!,
    bluffPool[1]!,
    bluffPool[2]!,
  ];

  const setupAcked: Record<SeatIndex, boolean> = {};
  const butlerMaster: Record<SeatIndex, SeatIndex | null> = {};
  for (let i = 0; i < playerCount; i++) {
    setupAcked[i] = false;
    butlerMaster[i] = null;
  }

  const nightSchedule = buildNightSchedule(seats, 1, toymaker, null, [], []);

  return {
    phase: 'setup',
    seats,
    setupAcked,
    nightNumber: 1,
    dayNumber: 0,
    nightSchedule,
    nightStepIndex: 0,
    nightStepAcks: {},
    redHerringSeat,
    demonBluffs,
    poisonedSeat: null,
    poisonerSeat: null,
    monkProtectedSeat: null,
    butlerMaster,
    virginAbilityUsed: false,
    slayerAbilityUsed: false,
    diedTonight: [],
    pendingScarletWake: [],
    pendingStarpassWake: [],
    executedTodaySeat: null,
    onTheBlock: null,
    activeNomination: null,
    nominationsToday: [],
    nominationHistory: [],
    dayLog: [],
    toymaker,
    toymakerDemonstratedNoAttack: false,
    seed,
    winnerTeam: null,
    winReason: null,
  };
}

/**
 * Helper for tests: build a deterministic state with an explicit per-seat role
 * assignment (plus optional Drunk perceived role and Red Herring seat).
 */
export function buildRiggedState(opts: {
  roles: BotcRoleId[];
  names?: string[];
  drunkBelieves?: BotcRoleId;
  redHerringSeat?: SeatIndex;
  demonBluffs?: [BotcRoleId, BotcRoleId, BotcRoleId];
  toymaker?: boolean;
  seed?: number;
}): BotcPrivateState {
  const playerCount = opts.roles.length;
  const seed = opts.seed ?? 42;
  const inPlay = new Set(opts.roles);
  const fallbackDrunkTownsfolk =
    opts.drunkBelieves ??
    TOWNSFOLK_ROLES.find((r) => !inPlay.has(r)) ??
    'washerwoman';

  const seats: BotcSeatState[] = opts.roles.map((trueRole, i) => ({
    index: i,
    name: opts.names?.[i] ?? `Player ${i + 1}`,
    trueRole,
    believedRole: trueRole === 'drunk' ? fallbackDrunkTownsfolk : trueRole,
    alignment: ROLES[trueRole].alignment,
    alive: true,
    hasGhostVote: true,
    hasNominatedToday: false,
    wasNominatedToday: false,
    passedDay: false,
    usedSlayerClaim: false,
    observations: [],
  }));

  const redHerringSeat =
    opts.redHerringSeat ??
    seats.find((s) => s.alignment === 'good')?.index ??
    0;

  const used = new Set<BotcRoleId>();
  for (const s of seats) {
    used.add(s.trueRole);
    used.add(s.believedRole);
  }
  const unusedGood = TOWNSFOLK_ROLES.filter((r) => !used.has(r));
  const demonBluffs: [BotcRoleId, BotcRoleId, BotcRoleId] = opts.demonBluffs ?? [
    unusedGood[0] ?? 'washerwoman',
    unusedGood[1] ?? 'librarian',
    unusedGood[2] ?? 'chef',
  ];

  const setupAcked: Record<SeatIndex, boolean> = {};
  const butlerMaster: Record<SeatIndex, SeatIndex | null> = {};
  for (let i = 0; i < playerCount; i++) {
    setupAcked[i] = false;
    butlerMaster[i] = null;
  }

  const toymaker = opts.toymaker ?? false;
  const nightSchedule = buildNightSchedule(seats, 1, toymaker, null, [], []);

  return {
    phase: 'setup',
    seats,
    setupAcked,
    nightNumber: 1,
    dayNumber: 0,
    nightSchedule,
    nightStepIndex: 0,
    nightStepAcks: {},
    redHerringSeat,
    demonBluffs,
    poisonedSeat: null,
    poisonerSeat: null,
    monkProtectedSeat: null,
    butlerMaster,
    virginAbilityUsed: false,
    slayerAbilityUsed: false,
    diedTonight: [],
    pendingScarletWake: [],
    pendingStarpassWake: [],
    executedTodaySeat: null,
    onTheBlock: null,
    activeNomination: null,
    nominationsToday: [],
    nominationHistory: [],
    dayLog: [],
    toymaker,
    toymakerDemonstratedNoAttack: false,
    seed,
    winnerTeam: null,
    winReason: null,
  };
}

export { activateFrom };
