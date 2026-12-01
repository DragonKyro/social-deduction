import type { SeatIndex } from '@/engine/types';

// ============================================================================
// Blood on the Clocktower (Trouble Brewing) — host & public state
// ============================================================================
//
// Trouble Brewing is the flagship edition of Blood on the Clocktower (5–15
// players). Good (Townsfolk + Outsiders) hunts the Demon (Imp) while Evil
// (Minions + Demon) sows misinformation and kills at night.
//
// Critical hidden-info rules:
//  - Every player has a `trueRole` (their real token in the Grimoire) and a
//    `believedRole` (what token they were shown). They differ ONLY for the
//    Drunk, who is an Outsider (`trueRole: 'drunk'`) but is shown an
//    out-of-play Townsfolk token (`believedRole`) and wakes at night as if
//    they were that Townsfolk.
//  - Poisoning (`poisonedSeat`), Monk protection (`monkProtectedSeat`), and
//    the Fortune Teller's `redHerringSeat` live only on the host (and in the
//    Spy's Grimoire view when the Spy is sober & healthy).
//  - The in-play bag is NEVER public: players see the 22-character Trouble
//    Brewing script sheet, so Evil can bluff as out-of-play characters.
//  - During the night, neither `nightStepIndex` nor who is currently awake is
//    public; only the seat whose turn it is receives `yourNightStep`.
// ============================================================================

export type BotcRoleId =
  // ---- Townsfolk (13) ----
  | 'washerwoman'
  | 'librarian'
  | 'investigator'
  | 'chef'
  | 'empath'
  | 'fortuneTeller'
  | 'undertaker'
  | 'monk'
  | 'ravenkeeper'
  | 'virgin'
  | 'slayer'
  | 'soldier'
  | 'mayor'
  // ---- Outsiders (4) ----
  | 'butler'
  | 'drunk'
  | 'recluse'
  | 'saint'
  // ---- Minions (4) ----
  | 'poisoner'
  | 'spy'
  | 'scarletWoman'
  | 'baron'
  // ---- Demons (1) ----
  | 'imp';

export type BotcRoleType = 'townsfolk' | 'outsider' | 'minion' | 'demon';

export type BotcAlignment = 'good' | 'evil';

export type BotcPhase =
  | 'setup' // Players privately view their drawn character token
  | 'night' // Night sequence (Night 1 or Other Nights)
  | 'day' // Town Square discussion, Slayer claims, and nominations
  | 'voting' // Clockwise vote on the active nomination
  | 'gameOver';

export type BotcWinReason =
  | 'demonKilled' // The Demon died with no functioning Scarlet Woman takeover
  | 'mayorPeace' // 3 alive, no execution today, and a functioning Mayor lives
  | 'saintExecuted' // A functioning Saint was executed
  | 'evilOverrun'; // 2 or fewer players remain alive with the Demon alive

export type BotcNightStepKind =
  | 'minionInfo'
  | 'demonInfo'
  | 'poisoner'
  | 'monk'
  | 'spy'
  | 'scarletWoman'
  | 'imp'
  | 'starpassNewImp'
  | 'ravenkeeper'
  | 'washerwoman'
  | 'librarian'
  | 'investigator'
  | 'chef'
  | 'empath'
  | 'fortuneTeller'
  | 'undertaker'
  | 'butler';

export interface BotcGrimoireSeatSnapshot {
  seat: SeatIndex;
  name: string;
  trueRole: BotcRoleId;
  believedRole: BotcRoleId;
  alive: boolean;
  isPoisoned: boolean;
  isProtected: boolean;
  isRedHerring: boolean;
}

export interface BotcNightObservation {
  nightNumber: number;
  stepKind: BotcNightStepKind;
  role: BotcRoleId;
  text: string;
  // Structured metadata for UI badges and AI reasoning (contains only what
  // this seat was shown by the Storyteller).
  pairSeats?: [SeatIndex, SeatIndex];
  shownRole?: BotcRoleId;
  zeroOutsiders?: boolean;
  count?: number;
  yesNo?: boolean;
  targetSeats?: SeatIndex[];
  demonSeat?: SeatIndex;
  minionSeats?: SeatIndex[];
  demonBluffs?: BotcRoleId[];
  grimoire?: BotcGrimoireSeatSnapshot[];
}

export interface BotcSeatState {
  index: SeatIndex;
  name: string;
  // Actual character in the Grimoire.
  trueRole: BotcRoleId;
  // Character token the player believes they hold (differs from `trueRole`
  // only when `trueRole === 'drunk'`, where `believedRole` is a Townsfolk).
  believedRole: BotcRoleId;
  alignment: BotcAlignment;
  alive: boolean;
  // Dead players retain a single vote token for the rest of the game.
  hasGhostVote: boolean;
  // Per-day nomination tracking.
  hasNominatedToday: boolean;
  wasNominatedToday: boolean;
  passedDay: boolean;
  // Whether this seat has already made a public Slayer claim this game.
  usedSlayerClaim: boolean;
  // Private Storyteller notebook for this seat.
  observations: BotcNightObservation[];
}

export interface BotcNightStep {
  stepIndex: number;
  kind: BotcNightStepKind;
  // The role displayed to the waking player.
  role: BotcRoleId;
  seats: SeatIndex[];
  interactive: 'ack' | 'oneTarget' | 'twoTargets';
  allowSelf: boolean;
  allowDead: boolean;
  resolved: boolean;
}

export interface BotcNominationRecord {
  dayNumber: number;
  nominator: SeatIndex;
  nominee: SeatIndex;
  yesVoters: SeatIndex[];
  tally: number;
  threshold: number;
  putOnBlock: boolean;
  tiedBlock: boolean;
}

export interface BotcActiveNomination {
  nominator: SeatIndex;
  nominee: SeatIndex;
  // Clockwise seat order starting at `(nominee + 1) % seatCount` and ending at `nominee`.
  voteOrder: SeatIndex[];
  // Index into `voteOrder` for the seat currently on the clock hand.
  cursor: number;
  votes: Record<SeatIndex, boolean>;
  threshold: number;
}

export interface BotcDayEvent {
  dayNumber: number;
  kind:
    | 'dawnDeaths'
    | 'noDawnDeaths'
    | 'nomination'
    | 'virginExecution'
    | 'slayerShot'
    | 'execution'
    | 'noExecution';
  text: string;
  actorSeat?: SeatIndex;
  targetSeat?: SeatIndex;
  killedSeat?: SeatIndex | null;
}

export interface BotcPrivateState {
  phase: BotcPhase;
  seats: BotcSeatState[];
  setupAcked: Record<SeatIndex, boolean>;
  nightNumber: number;
  dayNumber: number;

  // Host-only night schedule & cursor.
  nightSchedule: BotcNightStep[];
  nightStepIndex: number;
  nightStepAcks: Record<number, SeatIndex[]>;

  // Hidden Grimoire tokens / reminders.
  redHerringSeat: SeatIndex;
  demonBluffs: [BotcRoleId, BotcRoleId, BotcRoleId];
  poisonedSeat: SeatIndex | null;
  poisonerSeat: SeatIndex | null;
  monkProtectedSeat: SeatIndex | null;
  butlerMaster: Record<SeatIndex, SeatIndex | null>;
  virginAbilityUsed: boolean;
  // True if the real Slayer has spent their ability (even if poisoned/missed).
  slayerAbilityUsed: boolean;

  // Night-to-dawn transition tracking.
  diedTonight: SeatIndex[];
  pendingScarletWake: SeatIndex[];
  pendingStarpassWake: SeatIndex[];

  // Day / nomination / execution state.
  executedTodaySeat: SeatIndex | null;
  onTheBlock: { seat: SeatIndex | null; votes: number } | null;
  activeNomination: BotcActiveNomination | null;
  nominationsToday: BotcNominationRecord[];
  nominationHistory: BotcNominationRecord[];
  dayLog: BotcDayEvent[];

  // Options & RNG seed (seed is host-only).
  toymaker: boolean;
  toymakerDemonstratedNoAttack: boolean;
  seed: number;

  // End-of-game outcome.
  winnerTeam: BotcAlignment | null;
  winReason: BotcWinReason | null;
}

// ============================================================================
// Public (per-seat redacted) view
// ============================================================================

export interface BotcPublicSeatState {
  index: SeatIndex;
  name: string;
  alive: boolean;
  hasGhostVote: boolean;
  hasAckedSetup: boolean;
  hasNominatedToday: boolean;
  wasNominatedToday: boolean;
  passedDay: boolean;
  usedSlayerClaim: boolean;
  // Revealed only when `phase === 'gameOver'`.
  revealedTrueRole: BotcRoleId | null;
  revealedBelievedRole: BotcRoleId | null;
  revealedAlignment: BotcAlignment | null;
}

export interface BotcYourNightStep {
  kind: BotcNightStepKind;
  role: BotcRoleId;
  interactive: 'ack' | 'oneTarget' | 'twoTargets';
  allowSelf: boolean;
  allowDead: boolean;
  prompt: string;
}

export interface BotcPublicState {
  phase: BotcPhase;
  nightNumber: number;
  dayNumber: number;
  seats: BotcPublicSeatState[];
  // Expected distribution of character types for this player count (before
  // secret modifiers like the Baron). Public on the reference sheet.
  baseDistribution: {
    townsfolk: number;
    outsider: number;
    minion: number;
    demon: number;
  };
  toymaker: boolean;

  // Day & voting public state.
  onTheBlock: { seat: SeatIndex | null; votes: number } | null;
  activeNomination: {
    nominator: SeatIndex;
    nominee: SeatIndex;
    voteOrder: SeatIndex[];
    cursor: number;
    currentVoter: SeatIndex | null;
    votes: Record<SeatIndex, boolean>;
    threshold: number;
  } | null;
  nominationsToday: BotcNominationRecord[];
  nominationHistory: BotcNominationRecord[];
  dayLog: BotcDayEvent[];

  // End-of-game state.
  winnerTeam: BotcAlignment | null;
  winReason: BotcWinReason | null;

  // ---- Per-seat private slots (`null` / empty for spectators) ----
  yourSeat: SeatIndex | null;
  // What token this seat sees (`believedRole` during play; for the Drunk,
  // this is their perceived Townsfolk until `gameOver`).
  yourRole: BotcRoleId | null;
  // Populated only at `gameOver` so the Drunk can see they were actually the Drunk.
  yourTrueRoleAtEnd: BotcRoleId | null;
  yourAlignment: BotcAlignment | null;
  yourObservations: BotcNightObservation[];
  yourNightStep: BotcYourNightStep | null;
  yourButlerMaster: SeatIndex | null;
  // During `voting`, whether this seat is currently allowed to vote Yes
  // (checks alive / ghost-vote and Butler master constraint).
  yourCanVoteYes: boolean;
}
