import { makeRng, rngFloat, subSeed } from '@/engine/rng';
import type { SeatIndex } from '@/engine/types';
import type { BotcAction } from './actions';
import { ROLES } from './roles';
import type { BotcPrivateState, BotcPublicState } from './state';
import { viewFor } from './view';

// ============================================================================
// Blood on the Clocktower — Heuristic AI
// ============================================================================
//
// FAIRNESS: `aiChooseAction` immediately computes `viewFor(state, seat)` and
// derives all knowledge, suspicions, and decisions solely from that redacted
// view. `state.seed` is used only as entropy for tie-breaking and bluff mixing.
// ============================================================================

interface AiBrain {
  me: SeatIndex;
  view: BotcPublicState;
  suspicion: number[];
  knownEvil: Set<SeatIndex>;
  knownDemon: SeatIndex | null;
  ftCleared: Set<SeatIndex>;
  roll: (salt: number) => number;
  pick: <T>(items: readonly T[], salt: number) => T;
}

function buildBrain(state: BotcPrivateState, view: BotcPublicState, me: SeatIndex): AiBrain {
  const n = view.seats.length;
  const suspicion: number[] = Array.from({ length: n }, (_, i) => (i === me ? 0 : 0.5));
  const knownEvil = new Set<SeatIndex>();
  let knownDemon: SeatIndex | null = view.yourRole === 'imp' ? me : null;
  const ftCleared = new Set<SeatIndex>();

  if (view.yourAlignment === 'evil') {
    knownEvil.add(me);
  }

  for (const obs of view.yourObservations) {
    if (obs.demonSeat !== undefined) {
      knownDemon = obs.demonSeat;
      knownEvil.add(obs.demonSeat);
    }
    if (obs.minionSeats) {
      for (const m of obs.minionSeats) knownEvil.add(m);
    }
    if (obs.grimoire) {
      for (const g of obs.grimoire) {
        if (ROLES[g.trueRole].alignment === 'evil') {
          knownEvil.add(g.seat);
          if (g.trueRole === 'imp') knownDemon = g.seat;
        }
      }
    }

    if (view.yourAlignment === 'good') {
      switch (obs.stepKind) {
        case 'washerwoman': {
          if (obs.pairSeats) {
            for (const s of obs.pairSeats) {
              if (s !== me) suspicion[s] = Math.max(0.05, suspicion[s]! - 0.22);
            }
          }
          break;
        }
        case 'librarian': {
          if (obs.pairSeats) {
            for (const s of obs.pairSeats) {
              if (s !== me) suspicion[s] = Math.max(0.1, suspicion[s]! - 0.14);
            }
          }
          break;
        }
        case 'investigator': {
          if (obs.pairSeats) {
            for (const s of obs.pairSeats) {
              if (s !== me) suspicion[s] = Math.min(0.95, suspicion[s]! + 0.32);
            }
          }
          break;
        }
        case 'empath': {
          if (obs.targetSeats && obs.count !== undefined) {
            for (const s of obs.targetSeats) {
              if (s === me) continue;
              if (obs.count === 0) {
                suspicion[s] = Math.max(0.05, suspicion[s]! - 0.38);
              } else if (obs.count === 1) {
                suspicion[s] = Math.min(0.95, suspicion[s]! + 0.22);
              } else if (obs.count >= 2) {
                suspicion[s] = Math.min(0.98, suspicion[s]! + 0.45);
              }
            }
          }
          break;
        }
        case 'fortuneTeller': {
          if (obs.targetSeats && obs.yesNo !== undefined) {
            for (const s of obs.targetSeats) {
              if (s === me) continue;
              if (!obs.yesNo) {
                ftCleared.add(s);
                suspicion[s] = Math.max(0.08, suspicion[s]! - 0.3);
              } else {
                const otherIsMe = obs.targetSeats.some((t) => t === me);
                suspicion[s] = Math.min(0.98, suspicion[s]! + (otherIsMe ? 0.45 : 0.3));
              }
            }
          }
          break;
        }
        case 'undertaker':
        case 'ravenkeeper': {
          const target = obs.targetSeats?.[0];
          if (target !== undefined && target !== me && obs.shownRole) {
            const align = ROLES[obs.shownRole].alignment;
            suspicion[target] = align === 'evil' ? 0.98 : 0.05;
          }
          break;
        }
        default:
          break;
      }
    }
  }

  // Public day log signals: Virgin execution confirms the Virgin (and nominator) as Townsfolk.
  for (const ev of view.dayLog) {
    if (ev.kind === 'virginExecution' && ev.targetSeat !== undefined && ev.targetSeat !== me) {
      suspicion[ev.targetSeat] = 0.02;
    }
    if (ev.kind === 'dawnDeaths' && ev.killedSeat !== null && ev.killedSeat !== undefined && ev.killedSeat !== me) {
      suspicion[ev.killedSeat] = Math.max(0.05, suspicion[ev.killedSeat]! - 0.3);
    }
  }

  const progress =
    view.nightNumber * 131 +
    view.dayNumber * 97 +
    view.nominationHistory.length * 37 +
    view.yourObservations.length * 19 +
    (view.activeNomination?.cursor ?? 0) * 7;

  const roll = (salt: number): number => {
    const rng = makeRng(subSeed(state.seed, me + 1, progress + 1, salt));
    return rngFloat(rng);
  };

  const pick = <T,>(items: readonly T[], salt: number): T => {
    const idx = Math.floor(roll(salt) * items.length);
    return items[Math.min(items.length - 1, Math.max(0, idx))]!;
  };

  return { me, view, suspicion, knownEvil, knownDemon, ftCleared, roll, pick };
}

function chooseNightAction(brain: AiBrain): BotcAction | null {
  const { me, view } = brain;
  const step = view.yourNightStep;
  if (!step) return null;

  if (step.interactive === 'ack') {
    return { type: 'nightAck', bySeat: me };
  }

  const aliveSeats = view.seats.filter((s) => s.alive).map((s) => s.index);
  const aliveOthers = aliveSeats.filter((i) => i !== me);
  const allOthers = view.seats.map((s) => s.index).filter((i) => i !== me);

  if (step.interactive === 'twoTargets') {
    // Fortune Teller: choose 2 distinct players (preferring alive, uncleared suspects).
    const pool = aliveOthers.filter((i) => !brain.ftCleared.has(i));
    const candidates = pool.length >= 2 ? pool : aliveOthers.length >= 2 ? aliveOthers : allOthers;
    const sorted = candidates
      .slice()
      .sort((a, b) => brain.suspicion[b]! - brain.suspicion[a]! + (brain.roll(a + 10) - 0.5) * 0.15);
    const targetA = sorted[0] ?? 0;
    const targetB = sorted.find((i) => i !== targetA) ?? (targetA === 0 ? 1 : 0);
    return { type: 'nightTargetTwo', bySeat: me, targetA, targetB };
  }

  // Single-target night steps.
  switch (step.kind) {
    case 'poisoner': {
      const nonEvilAlive = aliveOthers.filter((i) => !brain.knownEvil.has(i));
      const pool = nonEvilAlive.length > 0 ? nonEvilAlive : aliveOthers.length > 0 ? aliveOthers : [me];
      return { type: 'nightTargetOne', bySeat: me, targetSeat: brain.pick(pool, 21) };
    }
    case 'monk': {
      // Protect the most trusted alive player (not self).
      const sorted = aliveOthers
        .slice()
        .sort((a, b) => brain.suspicion[a]! - brain.suspicion[b]! + (brain.roll(a + 30) - 0.5) * 0.1);
      const targetSeat = sorted[0] ?? allOthers[0] ?? 0;
      return { type: 'nightTargetOne', bySeat: me, targetSeat };
    }
    case 'butler': {
      // Pick a trusted alive player as Master so the Butler will be able to vote with them.
      const sorted = aliveOthers
        .slice()
        .sort((a, b) => brain.suspicion[a]! - brain.suspicion[b]! + (brain.roll(a + 40) - 0.5) * 0.1);
      const targetSeat = sorted[0] ?? allOthers[0] ?? 0;
      return { type: 'nightTargetOne', bySeat: me, targetSeat };
    }
    case 'imp': {
      const nonEvilAlive = aliveOthers.filter((i) => !brain.knownEvil.has(i));
      if (nonEvilAlive.length > 0) {
        // Prefer killing quieter / trusted good players.
        const sorted = nonEvilAlive
          .slice()
          .sort((a, b) => brain.suspicion[a]! - brain.suspicion[b]! + (brain.roll(a + 50) - 0.5) * 0.25);
        return { type: 'nightTargetOne', bySeat: me, targetSeat: sorted[0]! };
      }
      const targetSeat = aliveOthers[0] ?? me;
      return { type: 'nightTargetOne', bySeat: me, targetSeat };
    }
    case 'ravenkeeper': {
      // Choose the most suspicious alive player to unmask them.
      const pool = aliveOthers.length > 0 ? aliveOthers : allOthers;
      const sorted = pool
        .slice()
        .sort((a, b) => brain.suspicion[b]! - brain.suspicion[a]!);
      return { type: 'nightTargetOne', bySeat: me, targetSeat: sorted[0] ?? 0 };
    }
    default:
      return null;
  }
}

function chooseVoteAction(brain: AiBrain): BotcAction | null {
  const { me, view } = brain;
  const nom = view.activeNomination;
  if (!nom || nom.currentVoter !== me) return null;

  if (!view.yourCanVoteYes) {
    return { type: 'castVote', bySeat: me, vote: false };
  }

  const mySeat = view.seats[me]!;
  const nominee = nom.nominee;

  // Never vote to execute yourself (especially as Saint or Demon).
  if (nominee === me) {
    return { type: 'castVote', bySeat: me, vote: false };
  }

  const aliveCount = view.seats.filter((s) => s.alive).length;

  // Dead players only have ONE Ghost Vote for the entire game — save it for
  // endgame (<= 4 alive) or high-confidence targets!
  if (!mySeat.alive) {
    if (view.yourAlignment === 'evil') {
      const demonOnBlock =
        view.onTheBlock?.seat !== null &&
        view.onTheBlock?.seat !== undefined &&
        view.onTheBlock.seat === brain.knownDemon;
      const shouldSpend =
        (demonOnBlock && !brain.knownEvil.has(nominee)) ||
        (aliveCount <= 4 && !brain.knownEvil.has(nominee));
      return { type: 'castVote', bySeat: me, vote: shouldSpend };
    }
    const highConfidenceEvil = brain.suspicion[nominee]! >= 0.72;
    const endgameSuspect = aliveCount <= 4 && brain.suspicion[nominee]! >= 0.52;
    return { type: 'castVote', bySeat: me, vote: highConfidenceEvil || endgameSuspect };
  }

  // Living Evil voter.
  if (view.yourAlignment === 'evil') {
    if (nominee === brain.knownDemon) {
      return { type: 'castVote', bySeat: me, vote: false };
    }
    if (brain.knownEvil.has(nominee)) {
      // Rarely bus a fellow Minion only if necessary.
      return { type: 'castVote', bySeat: me, vote: brain.roll(61) < 0.15 };
    }
    // Nominee is Good: vote Yes if Demon is on the block, or in endgame, or ~60% of the time.
    const demonOnBlock = view.onTheBlock?.seat === brain.knownDemon;
    const voteYes = demonOnBlock || aliveCount <= 4 || brain.roll(62) < 0.65;
    return { type: 'castVote', bySeat: me, vote: voteYes };
  }

  // Living Good voter.
  const susp = brain.suspicion[nominee]!;
  const currentBlockSeat = view.onTheBlock?.seat ?? null;
  const currentBlockSusp = currentBlockSeat !== null ? brain.suspicion[currentBlockSeat]! : 0.35;

  // At 3 players alive, if we are the Mayor and no one is on the block, prefer no execution unless very sure.
  if (aliveCount === 3 && view.yourRole === 'mayor' && currentBlockSeat === null && susp < 0.8) {
    return { type: 'castVote', bySeat: me, vote: false };
  }

  const wantsOnBlock =
    susp >= 0.55 ||
    (currentBlockSeat === null && susp >= 0.45 && brain.roll(63) < 0.65) ||
    (currentBlockSeat !== null && susp > currentBlockSusp + 0.08);

  return { type: 'castVote', bySeat: me, vote: wantsOnBlock };
}

function chooseDayAction(brain: AiBrain): BotcAction | null {
  const { me, view } = brain;
  const mySeat = view.seats[me]!;
  if (!mySeat.alive) return null;

  const aliveSeats = view.seats.filter((s) => s.alive);
  const aliveCount = aliveSeats.length;

  // 1. Slayer check: if this seat believes they are the Slayer and hasn't used their shot,
  // fire at a high-suspicion target (or at endgame <= 4 alive).
  if (view.yourRole === 'slayer' && !mySeat.usedSlayerClaim) {
    const candidates = aliveSeats
      .filter((s) => s.index !== me)
      .sort((a, b) => brain.suspicion[b.index]! - brain.suspicion[a.index]!);
    const top = candidates[0];
    if (top && (brain.suspicion[top.index]! >= 0.72 || (aliveCount <= 4 && brain.suspicion[top.index]! >= 0.5))) {
      return { type: 'claimSlayer', bySeat: me, targetSeat: top.index };
    }
  }

  // 2. Nomination check: if we haven't nominated today and fewer than 3 nominations have happened today.
  if (!mySeat.hasNominatedToday && view.nominationsToday.length < Math.min(3, aliveCount)) {
    const eligibleTargets = aliveSeats.filter((s) => s.index !== me && !s.wasNominatedToday);
    if (eligibleTargets.length > 0) {
      if (view.yourAlignment === 'evil') {
        const demonOnBlock = view.onTheBlock?.seat === brain.knownDemon;
        const noOneOnBlock = view.onTheBlock?.seat === null || view.onTheBlock === null;
        if (demonOnBlock || (noOneOnBlock && brain.roll(71) < 0.6)) {
          const goodTargets = eligibleTargets.filter((s) => !brain.knownEvil.has(s.index));
          const target = goodTargets[0] ?? eligibleTargets[0]!;
          return { type: 'nominate', bySeat: me, targetSeat: target.index };
        }
      } else {
        // Good player: avoid nominating at 3 alive if we are the Mayor and no one is on the block.
        const isMayorAt3 = aliveCount === 3 && view.yourRole === 'mayor';
        const sorted = eligibleTargets
          .slice()
          .sort((a, b) => brain.suspicion[b.index]! - brain.suspicion[a.index]!);
        const top = sorted[0]!;
        const topSusp = brain.suspicion[top.index]!;
        const blockSeat = view.onTheBlock?.seat ?? null;
        const blockSusp = blockSeat !== null ? brain.suspicion[blockSeat]! : 0;

        if (!isMayorAt3) {
          if (
            (blockSeat === null && (topSusp >= 0.48 || view.nominationsToday.length === 0)) ||
            (blockSeat === me && topSusp >= 0.35) ||
            (blockSeat !== null && topSusp > blockSusp + 0.15)
          ) {
            return { type: 'nominate', bySeat: me, targetSeat: top.index };
          }
        }
      }
    }
  }

  // 3. Otherwise pass nominations for the day.
  if (!mySeat.passedDay) {
    return { type: 'passDay', bySeat: me };
  }

  return null;
}

export function aiChooseAction(state: BotcPrivateState, seat: SeatIndex): BotcAction | null {
  const view = viewFor(state, seat);
  if (view.yourSeat === null) return null;

  const brain = buildBrain(state, view, seat);

  switch (view.phase) {
    case 'setup':
      return !view.seats[seat]?.hasAckedSetup ? { type: 'ackRoleReveal', bySeat: seat } : null;
    case 'night':
      return chooseNightAction(brain);
    case 'voting':
      return chooseVoteAction(brain);
    case 'day':
      return chooseDayAction(brain);
    case 'gameOver':
      return null;
  }
}
