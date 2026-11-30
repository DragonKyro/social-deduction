import type { GameConfig, GameModule, SeatIndex } from '@/engine/types';
import { makeRng, rngFloat, subSeed } from '@/engine/rng';
import type { BotcAction } from './actions';
import { aiChooseAction } from './ai';
import {
  activateFrom,
  applyButlerChoice,
  applyFortuneTellerChoice,
  applyImpChoice,
  applyMonkChoice,
  applyPoisonerChoice,
  applyRavenkeeperChoice,
  buildNightSchedule,
  finishSeatNightStep,
  isFunctioning,
  registersAsTownsfolkForVirgin,
} from './night';
import { ROLES } from './roles';
import { buildInitialPrivateState, validateRoleBag } from './setup';
import type {
  BotcActiveNomination,
  BotcNominationRecord,
  BotcPrivateState,
  BotcPublicState,
  BotcRoleId,
} from './state';
import {
  canSeatVoteYes,
  currentNightStep,
  hasActedThisNightStep,
  isValidSeat,
  viewFor,
} from './view';

// ============================================================================
// Blood on the Clocktower (Trouble Brewing) — GameModule
// ============================================================================

export interface BotcSeatConfig {
  name: string;
  isAI: boolean;
}

export interface BotcOptions {
  players: BotcSeatConfig[];
  // Optional custom bag of `players.length` characters. Null or empty uses a
  // random legal Trouble Brewing deal (including Baron's +2 Outsiders).
  customBag?: BotcRoleId[] | null;
  // Optional Toymaker Fabled rule for 5–6 player games (enables Minion/Demon
  // info on Night 1 in Teensyville games).
  toymaker?: boolean;
}

function getOptions(config: GameConfig): BotcOptions {
  return config.gameOptions as unknown as BotcOptions;
}

function assertSeat(
  state: BotcPrivateState,
  seat: unknown,
  what = 'seat',
): asserts seat is SeatIndex {
  if (!isValidSeat(state, seat)) {
    throw new Error(`Invalid ${what}: ${String(seat)}`);
  }
}

// ============================================================================
// Night action dispatcher
// ============================================================================

function applyNightAction(state: BotcPrivateState, action: BotcAction): BotcPrivateState {
  if (state.phase !== 'night') {
    throw new Error(`${action.type} is only valid during the night phase`);
  }
  if (!('bySeat' in action) || typeof action.bySeat !== 'number') {
    throw new Error(`${action.type} requires bySeat`);
  }
  const bySeat = action.bySeat;
  assertSeat(state, bySeat, 'acting seat');

  const step = currentNightStep(state);
  if (!step) throw new Error('No active night step');
  if (!step.seats.includes(bySeat)) {
    throw new Error(`Seat ${bySeat} is not awake for this step`);
  }
  if (hasActedThisNightStep(state, bySeat)) {
    throw new Error(`Seat ${bySeat} has already acted this step`);
  }

  switch (action.type) {
    case 'nightAck': {
      if (step.interactive !== 'ack') {
        throw new Error(`Step ${step.kind} requires selecting a target`);
      }
      return finishSeatNightStep(state, bySeat);
    }

    case 'nightTargetOne': {
      if (step.interactive !== 'oneTarget') {
        throw new Error(`Step ${step.kind} does not take a single target`);
      }
      const targetSeat = action.targetSeat;
      assertSeat(state, targetSeat, 'target seat');
      if (!step.allowSelf && targetSeat === bySeat) {
        throw new Error(`${ROLES[step.role].name} may not choose themselves`);
      }
      if (!step.allowDead && !state.seats[targetSeat]!.alive) {
        throw new Error(`${ROLES[step.role].name} must choose an alive player`);
      }

      let next = state;
      switch (step.kind) {
        case 'poisoner':
          next = applyPoisonerChoice(state, bySeat, targetSeat);
          break;
        case 'monk':
          next = applyMonkChoice(state, bySeat, targetSeat);
          break;
        case 'butler':
          next = applyButlerChoice(state, bySeat, targetSeat);
          break;
        case 'imp':
          next = applyImpChoice(state, bySeat, targetSeat);
          break;
        case 'ravenkeeper':
          next = applyRavenkeeperChoice(state, bySeat, targetSeat);
          break;
        default:
          throw new Error(`Unexpected oneTarget step ${step.kind}`);
      }
      if (next.phase === 'gameOver') return next;
      return finishSeatNightStep(next, bySeat);
    }

    case 'nightTargetTwo': {
      if (step.interactive !== 'twoTargets') {
        throw new Error(`Step ${step.kind} does not take two targets`);
      }
      const { targetA, targetB } = action;
      assertSeat(state, targetA, 'first target');
      assertSeat(state, targetB, 'second target');
      if (targetA === targetB) {
        throw new Error('Fortune Teller must choose two different players');
      }
      const next = applyFortuneTellerChoice(state, bySeat, targetA, targetB);
      return finishSeatNightStep(next, bySeat);
    }

    default:
      throw new Error(`Action ${action.type} is not a night action`);
  }
}

// ============================================================================
// Death, Execution, Scarlet Woman & Dusk transitions
// ============================================================================

/**
 * Resolve the death of `victimSeat` during the day (either by execution or by
 * Slayer shot) and check all win conditions + Scarlet Woman takeover.
 */
function resolveDayDeath(
  state: BotcPrivateState,
  victimSeat: SeatIndex,
  byExecution: boolean,
): BotcPrivateState {
  const victim = state.seats[victimSeat]!;
  const aliveBefore = state.seats.filter((s) => s.alive).length;
  const saintWasFunctioning =
    byExecution && victim.trueRole === 'saint' && isFunctioning(state, victimSeat);

  const clearPoison =
    victim.trueRole === 'poisoner' && state.poisonerSeat === victimSeat;

  let next: BotcPrivateState = {
    ...state,
    seats: state.seats.map((s, i) => (i === victimSeat ? { ...s, alive: false } : s)),
    executedTodaySeat: byExecution ? victimSeat : state.executedTodaySeat,
    poisonedSeat: clearPoison ? null : state.poisonedSeat,
    poisonerSeat: clearPoison ? null : state.poisonerSeat,
  };

  // 1. Saint executed while sober & healthy -> Evil wins immediately!
  if (saintWasFunctioning) {
    return {
      ...next,
      phase: 'gameOver',
      winnerTeam: 'evil',
      winReason: 'saintExecuted',
    };
  }

  // 2. Demon died -> check Scarlet Woman (requires >= 5 alive BEFORE the Demon died).
  if (victim.trueRole === 'imp') {
    const scarletWoman = next.seats.find(
      (s) => s.alive && s.trueRole === 'scarletWoman' && isFunctioning(next, s.index),
    );
    if (aliveBefore >= 5 && scarletWoman) {
      next = {
        ...next,
        seats: next.seats.map((s, i) =>
          i === scarletWoman.index ? { ...s, trueRole: 'imp', believedRole: 'imp' } : s,
        ),
        pendingScarletWake: [...next.pendingScarletWake, scarletWoman.index],
      };
    } else {
      return {
        ...next,
        phase: 'gameOver',
        winnerTeam: 'good',
        winReason: 'demonKilled',
      };
    }
  }

  // 3. If 2 or fewer players remain alive (and Demon is still alive) -> Evil wins!
  const aliveAfter = next.seats.filter((s) => s.alive).length;
  if (aliveAfter <= 2) {
    return {
      ...next,
      phase: 'gameOver',
      winnerTeam: 'evil',
      winReason: 'evilOverrun',
    };
  }

  return next;
}

/**
 * Transition from the end of Day `dayNumber` into Night `nightNumber + 1`
 * (after resolving any execution on the block and checking Mayor / win rules).
 */
function enterNextNight(state: BotcPrivateState): BotcPrivateState {
  const nextNightNumber = state.nightNumber + 1;
  // Clear persistent until-dusk effects (Poisoner poison & Monk protection).
  const cleared: BotcPrivateState = {
    ...state,
    phase: 'night',
    nightNumber: nextNightNumber,
    poisonedSeat: null,
    poisonerSeat: null,
    monkProtectedSeat: null,
    diedTonight: [],
    activeNomination: null,
    nightStepAcks: {},
  };

  const schedule = buildNightSchedule(
    cleared.seats,
    nextNightNumber,
    cleared.toymaker,
    cleared.executedTodaySeat,
    cleared.pendingScarletWake,
    cleared.pendingStarpassWake,
  );

  return activateFrom({ ...cleared, nightSchedule: schedule, nightStepIndex: 0 }, 0);
}

function concludeDayAndExecute(state: BotcPrivateState): BotcPrivateState {
  let next = state;

  if (next.onTheBlock && next.onTheBlock.seat !== null) {
    const execSeat = next.onTheBlock.seat;
    next = {
      ...next,
      dayLog: [
        ...next.dayLog,
        {
          dayNumber: next.dayNumber,
          kind: 'execution',
          text: `Day ${next.dayNumber}: ${next.seats[execSeat]!.name} was executed (${next.onTheBlock.votes} vote${next.onTheBlock.votes === 1 ? '' : 's'}).`,
          targetSeat: execSeat,
          killedSeat: execSeat,
        },
      ],
    };
    next = resolveDayDeath(next, execSeat, true);
    if (next.phase === 'gameOver') return next;
  } else {
    next = {
      ...next,
      executedTodaySeat: null,
      dayLog: [
        ...next.dayLog,
        {
          dayNumber: next.dayNumber,
          kind: 'noExecution',
          text: `Day ${next.dayNumber}: No one was executed today.`,
          killedSeat: null,
        },
      ],
    };

    // Mayor victory check: "If only 3 players live & no execution occurs, your team wins."
    const aliveSeats = next.seats.filter((s) => s.alive);
    if (aliveSeats.length === 3) {
      const functioningMayor = aliveSeats.find(
        (s) => s.trueRole === 'mayor' && isFunctioning(next, s.index),
      );
      if (functioningMayor) {
        return {
          ...next,
          phase: 'gameOver',
          winnerTeam: 'good',
          winReason: 'mayorPeace',
        };
      }
    }
  }

  return enterNextNight(next);
}

// ============================================================================
// Voting helpers
// ============================================================================

/**
 * Advance `activeNomination.cursor` past any dead seats that have already
 * spent their single ghost vote (recording `false` for them automatically).
 * When all seats have voted, tally the nomination and return to `day`.
 */
function advanceVoteOrTally(state: BotcPrivateState): BotcPrivateState {
  const nom = state.activeNomination;
  if (!nom) return state;

  const votes = { ...nom.votes };
  let cursor = nom.cursor;
  const n = nom.voteOrder.length;

  while (cursor < n) {
    const seatIdx = nom.voteOrder[cursor]!;
    const seat = state.seats[seatIdx]!;
    if (!seat.alive && !seat.hasGhostVote) {
      votes[seatIdx] = false;
      cursor++;
      continue;
    }
    break;
  }

  if (cursor < n) {
    return {
      ...state,
      activeNomination: { ...nom, votes, cursor },
    };
  }

  // All seats have been reached. Enforce the Butler rule for any alive Butler
  // whose Master sits after them and ended up voting No. This is applied even
  // when the Butler is poisoned: the player can't know they're poisoned, so
  // they'd follow the rule anyway, and skipping it would publicly reveal the
  // poisoning through the vote count.
  for (const s of state.seats) {
    if (s.alive && s.trueRole === 'butler') {
      const master = state.butlerMaster[s.index];
      if (master !== null && master !== undefined && votes[master] !== true) {
        votes[s.index] = false;
      }
    }
  }

  const yesVoters = nom.voteOrder.filter((s) => votes[s] === true);
  const tally = yesVoters.length;
  const threshold = nom.threshold;

  let onTheBlock = state.onTheBlock ? { ...state.onTheBlock } : null;
  let putOnBlock = false;
  let tiedBlock = false;

  if (tally >= threshold) {
    if (onTheBlock === null || tally > onTheBlock.votes) {
      onTheBlock = { seat: nom.nominee, votes: tally };
      putOnBlock = true;
    } else if (tally === onTheBlock.votes) {
      // Tie: neither player is about to die, but a future nominee today must beat `tally`.
      onTheBlock = { seat: null, votes: tally };
      tiedBlock = true;
    }
  }

  const record: BotcNominationRecord = {
    dayNumber: state.dayNumber,
    nominator: nom.nominator,
    nominee: nom.nominee,
    yesVoters,
    tally,
    threshold,
    putOnBlock,
    tiedBlock,
  };

  const outcomeSuffix = putOnBlock
    ? ` — ${state.seats[nom.nominee]!.name} is ON THE BLOCK (${tally} vote${tally === 1 ? '' : 's'})!`
    : tiedBlock
      ? ` — TIED at ${tally} votes! No one is on the block.`
      : ` — ${tally}/${threshold} votes (not enough).`;

  return {
    ...state,
    phase: 'day',
    activeNomination: null,
    onTheBlock,
    nominationsToday: [...state.nominationsToday, record],
    nominationHistory: [...state.nominationHistory, record],
    // Reset `passedDay` after a vote so alive players can react to the new block state.
    seats: state.seats.map((s) => ({ ...s, passedDay: false })),
    dayLog: [
      ...state.dayLog,
      {
        dayNumber: state.dayNumber,
        kind: 'nomination',
        text: `${state.seats[nom.nominator]!.name} nominated ${state.seats[nom.nominee]!.name}${outcomeSuffix}`,
        actorSeat: nom.nominator,
        targetSeat: nom.nominee,
      },
    ],
  };
}

// ============================================================================
// Module implementation
// ============================================================================

export const botcModule: GameModule<BotcPrivateState, BotcPublicState, BotcAction> = {
  id: 'botc' as GameConfig['gameId'],
  displayName: 'Blood on the Clocktower',
  minPlayers: 5,
  maxPlayers: 15,

  createInitialState(config: GameConfig): BotcPrivateState {
    const opts = getOptions(config);
    const players = opts.players ?? [];
    const playerCount = players.length;
    const err = validateRoleBag(playerCount, opts.customBag);
    if (err) throw new Error(err);

    return buildInitialPrivateState(
      players.map((p, i) => p.name || `Player ${i + 1}`),
      opts.customBag,
      config.seed,
      opts.toymaker ?? false,
    );
  },

  applyAction(state: BotcPrivateState, action: BotcAction): BotcPrivateState {
    if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
      throw new Error('Malformed action');
    }

    switch (action.type) {
      case 'ackRoleReveal': {
        if (state.phase !== 'setup') {
          throw new Error('ackRoleReveal is only valid during setup');
        }
        assertSeat(state, action.bySeat);
        if (state.setupAcked[action.bySeat]) {
          throw new Error('Role already acknowledged');
        }
        const setupAcked = { ...state.setupAcked, [action.bySeat]: true };
        const next: BotcPrivateState = { ...state, setupAcked };
        if (!state.seats.every((s) => setupAcked[s.index])) {
          return next;
        }
        return activateFrom({ ...next, phase: 'night' }, 0);
      }

      case 'claimSlayer': {
        if (state.phase !== 'day') {
          throw new Error('Slayer claims can only be made during the day');
        }
        assertSeat(state, action.bySeat, 'Slayer');
        assertSeat(state, action.targetSeat, 'target');
        const actor = state.seats[action.bySeat]!;
        const target = state.seats[action.targetSeat]!;
        if (!actor.alive) {
          throw new Error('Dead players cannot claim Slayer');
        }
        if (actor.usedSlayerClaim) {
          throw new Error('You have already made a Slayer claim this game');
        }
        if (!target.alive) {
          throw new Error('Slayer target must be alive');
        }

        const isRealSlayer = actor.trueRole === 'slayer';
        const slayerWorks =
          isRealSlayer && !state.slayerAbilityUsed && isFunctioning(state, action.bySeat);

        const rng = makeRng(subSeed(state.seed, 410, state.dayNumber, action.bySeat, action.targetSeat));
        const targetRegistersAsDemon =
          target.trueRole === 'imp' ||
          (target.trueRole === 'recluse' &&
            state.poisonedSeat !== action.targetSeat &&
            rngFloat(rng) < 0.25);

        let next: BotcPrivateState = {
          ...state,
          slayerAbilityUsed: isRealSlayer ? true : state.slayerAbilityUsed,
          seats: state.seats.map((s, i) =>
            i === action.bySeat ? { ...s, usedSlayerClaim: true, passedDay: false } : s,
          ),
        };

        if (slayerWorks && targetRegistersAsDemon) {
          next = {
            ...next,
            dayLog: [
              ...next.dayLog,
              {
                dayNumber: next.dayNumber,
                kind: 'slayerShot',
                text: `${actor.name} claimed Slayer and shot ${target.name} — ${target.name} DIED!`,
                actorSeat: action.bySeat,
                targetSeat: action.targetSeat,
                killedSeat: action.targetSeat,
              },
            ],
          };
          return resolveDayDeath(next, action.targetSeat, false);
        }

        return {
          ...next,
          dayLog: [
            ...next.dayLog,
            {
              dayNumber: next.dayNumber,
              kind: 'slayerShot',
              text: `${actor.name} claimed Slayer and shot ${target.name} — nothing happened.`,
              actorSeat: action.bySeat,
              targetSeat: action.targetSeat,
              killedSeat: null,
            },
          ],
        };
      }

      case 'nominate': {
        if (state.phase !== 'day') {
          throw new Error('Nominations are only allowed during the day');
        }
        assertSeat(state, action.bySeat, 'nominator');
        assertSeat(state, action.targetSeat, 'nominee');
        const nominator = state.seats[action.bySeat]!;
        const nominee = state.seats[action.targetSeat]!;

        if (!nominator.alive) {
          throw new Error('Dead players may not nominate');
        }
        if (nominator.hasNominatedToday) {
          throw new Error(`${nominator.name} has already nominated today`);
        }
        if (!nominee.alive) {
          throw new Error('Only living players may be nominated');
        }
        if (nominee.wasNominatedToday) {
          throw new Error(`${nominee.name} has already been nominated today`);
        }

        let next: BotcPrivateState = {
          ...state,
          seats: state.seats.map((s, i) => ({
            ...s,
            hasNominatedToday: i === action.bySeat ? true : s.hasNominatedToday,
            wasNominatedToday: i === action.targetSeat ? true : s.wasNominatedToday,
            passedDay: false,
          })),
        };

        // Check Virgin ability: "The 1st time you are nominated, if the
        // nominator is a Townsfolk, they are executed immediately."
        if (nominee.trueRole === 'virgin' && !next.virginAbilityUsed) {
          next = { ...next, virginAbilityUsed: true };
          if (
            isFunctioning(next, action.targetSeat) &&
            registersAsTownsfolkForVirgin(next, action.bySeat)
          ) {
            next = {
              ...next,
              onTheBlock: null,
              dayLog: [
                ...next.dayLog,
                {
                  dayNumber: next.dayNumber,
                  kind: 'virginExecution',
                  text: `${nominator.name} nominated ${nominee.name} (Virgin) — ${nominator.name} was executed immediately!`,
                  actorSeat: action.bySeat,
                  targetSeat: action.targetSeat,
                  killedSeat: action.bySeat,
                },
              ],
            };
            next = resolveDayDeath(next, action.bySeat, true);
            if (next.phase === 'gameOver') return next;
            return enterNextNight(next);
          }
        }

        // Build clockwise vote order starting at `(nominee + 1) % N` and ending at `nominee`.
        const n = next.seats.length;
        const voteOrder: SeatIndex[] = [];
        for (let step = 1; step <= n; step++) {
          voteOrder.push((action.targetSeat + step) % n);
        }
        const aliveCount = next.seats.filter((s) => s.alive).length;
        const threshold = Math.ceil(aliveCount / 2);

        const activeNomination: BotcActiveNomination = {
          nominator: action.bySeat,
          nominee: action.targetSeat,
          voteOrder,
          cursor: 0,
          votes: {},
          threshold,
        };

        return advanceVoteOrTally({
          ...next,
          phase: 'voting',
          activeNomination,
        });
      }

      case 'castVote': {
        if (state.phase !== 'voting' || !state.activeNomination) {
          throw new Error('No active vote');
        }
        assertSeat(state, action.bySeat, 'voter');
        if (typeof action.vote !== 'boolean') {
          throw new Error('vote must be a boolean');
        }
        const nom = state.activeNomination;
        const expectedSeat = nom.voteOrder[nom.cursor];
        if (action.bySeat !== expectedSeat) {
          throw new Error(`It is seat ${expectedSeat}'s turn to vote`);
        }
        const voter = state.seats[action.bySeat]!;
        if (action.vote && !canSeatVoteYes(state, action.bySeat)) {
          throw new Error('You cannot vote Yes on this nomination');
        }

        // If a dead player votes Yes, they spend their single Ghost Vote token.
        const consumeGhost = !voter.alive && action.vote;
        const next: BotcPrivateState = {
          ...state,
          seats: consumeGhost
            ? state.seats.map((s, i) =>
                i === action.bySeat ? { ...s, hasGhostVote: false } : s,
              )
            : state.seats,
          activeNomination: {
            ...nom,
            votes: { ...nom.votes, [action.bySeat]: action.vote },
            cursor: nom.cursor + 1,
          },
        };
        return advanceVoteOrTally(next);
      }

      case 'passDay': {
        if (state.phase !== 'day') {
          throw new Error('passDay is only valid during the day');
        }
        assertSeat(state, action.bySeat, 'player');
        const seat = state.seats[action.bySeat]!;
        if (!seat.alive) {
          throw new Error('Only living players need to pass nominations');
        }
        if (seat.passedDay) {
          throw new Error('Already passed for today');
        }
        const next: BotcPrivateState = {
          ...state,
          seats: state.seats.map((s, i) =>
            i === action.bySeat ? { ...s, passedDay: true } : s,
          ),
        };
        if (next.seats.filter((s) => s.alive).every((s) => s.passedDay)) {
          return concludeDayAndExecute(next);
        }
        return next;
      }

      case 'endDay': {
        if (state.phase !== 'day') {
          throw new Error('endDay is only valid during the day');
        }
        // Host-only phase control: it carries no seat, so the host's inbound
        // check refuses it from guests. A seat-stamped endDay would let any
        // guest cut the day short.
        if ('bySeat' in action && action.bySeat !== undefined) {
          throw new Error('endDay is a host-only control and must not carry a seat');
        }
        return concludeDayAndExecute(state);
      }

      default:
        return applyNightAction(state, action);
    }
  },

  viewFor,

  isFinished(state: BotcPrivateState): boolean {
    return state.phase === 'gameOver';
  },

  aiChooseAction,

  defaultConfig(playerCount: number): GameConfig {
    const n = Math.min(this.maxPlayers, Math.max(this.minPlayers, playerCount));
    const options: BotcOptions = {
      players: Array.from({ length: n }, (_, i) => ({
        name: `Player ${i + 1}`,
        isAI: false,
      })),
      customBag: null,
      toymaker: false,
    };
    return {
      gameId: 'botc' as GameConfig['gameId'],
      seats: [],
      seed: Math.floor(Math.random() * 2 ** 31),
      gameOptions: options as unknown as Record<string, unknown>,
    };
  },
};
