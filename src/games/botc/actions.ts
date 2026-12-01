import type { SeatIndex } from '@/engine/types';

// ============================================================================
// Blood on the Clocktower — action union
// ============================================================================

export type BotcAction =
  // Setup: each seat acknowledges their dealt character token.
  | { type: 'ackRoleReveal'; bySeat: SeatIndex }
  // Night: acknowledge an informational night step (Minion/Demon info,
  // Washerwoman, Librarian, Investigator, Chef, Empath, Undertaker, Spy,
  // Scarlet Woman / Starpass notification).
  | { type: 'nightAck'; bySeat: SeatIndex }
  // Night: single-target selection (Poisoner, Monk, Butler, Imp, Ravenkeeper).
  | { type: 'nightTargetOne'; bySeat: SeatIndex; targetSeat: SeatIndex }
  // Night: two-target selection (Fortune Teller).
  | { type: 'nightTargetTwo'; bySeat: SeatIndex; targetA: SeatIndex; targetB: SeatIndex }
  // Day: public once-per-game Slayer shot declaration.
  | { type: 'claimSlayer'; bySeat: SeatIndex; targetSeat: SeatIndex }
  // Day: nominate a player for execution.
  | { type: 'nominate'; bySeat: SeatIndex; targetSeat: SeatIndex }
  // Voting: cast a Yes or No vote on the current nomination.
  | { type: 'castVote'; bySeat: SeatIndex; vote: boolean }
  // Day: alive seat marks themselves ready to close nominations for the day.
  | { type: 'passDay'; bySeat: SeatIndex }
  // Host-only: end the day and resolve any execution immediately. Seatless so
  // the host's inbound check refuses it from guests.
  | { type: 'endDay' };
