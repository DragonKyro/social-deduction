import type { BotcAlignment, BotcNightStepKind, BotcRoleId, BotcRoleType } from './state';

// ============================================================================
// Blood on the Clocktower — Trouble Brewing character specifications
// ============================================================================

export interface BotcRoleSpec {
  id: BotcRoleId;
  name: string;
  type: BotcRoleType;
  alignment: BotcAlignment;
  firstNight: boolean;
  otherNights: boolean;
  ability: string;
}

export const ROLES: Record<BotcRoleId, BotcRoleSpec> = {
  // ---- Townsfolk (13) ----
  washerwoman: {
    id: 'washerwoman',
    name: 'Washerwoman',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: true,
    otherNights: false,
    ability: 'You start knowing that 1 of 2 players is a particular Townsfolk.',
  },
  librarian: {
    id: 'librarian',
    name: 'Librarian',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: true,
    otherNights: false,
    ability: 'You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)',
  },
  investigator: {
    id: 'investigator',
    name: 'Investigator',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: true,
    otherNights: false,
    ability: 'You start knowing that 1 of 2 players is a particular Minion.',
  },
  chef: {
    id: 'chef',
    name: 'Chef',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: true,
    otherNights: false,
    ability: 'You start knowing how many pairs of evil players there are.',
  },
  empath: {
    id: 'empath',
    name: 'Empath',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: true,
    otherNights: true,
    ability: 'Each night, you learn how many of your 2 alive neighbors are evil.',
  },
  fortuneTeller: {
    id: 'fortuneTeller',
    name: 'Fortune Teller',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: true,
    otherNights: true,
    ability:
      'Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you.',
  },
  undertaker: {
    id: 'undertaker',
    name: 'Undertaker',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: false,
    otherNights: true,
    ability: 'Each night*, you learn which character died by execution today.',
  },
  monk: {
    id: 'monk',
    name: 'Monk',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: false,
    otherNights: true,
    ability: 'Each night*, choose a player (not yourself): they are safe from the Demon tonight.',
  },
  ravenkeeper: {
    id: 'ravenkeeper',
    name: 'Ravenkeeper',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: false,
    otherNights: true,
    ability: 'If you die at night, you are woken to choose a player: you learn their character.',
  },
  virgin: {
    id: 'virgin',
    name: 'Virgin',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: false,
    otherNights: false,
    ability: 'The 1st time you are nominated, if the nominator is a Townsfolk, they are executed immediately.',
  },
  slayer: {
    id: 'slayer',
    name: 'Slayer',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: false,
    otherNights: false,
    ability: 'Once per game, during the day, publicly choose a player: if they are the Demon, they die.',
  },
  soldier: {
    id: 'soldier',
    name: 'Soldier',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: false,
    otherNights: false,
    ability: 'You are safe from the Demon.',
  },
  mayor: {
    id: 'mayor',
    name: 'Mayor',
    type: 'townsfolk',
    alignment: 'good',
    firstNight: false,
    otherNights: false,
    ability:
      'If only 3 players live & no execution occurs, your team wins. If you die at night, another player might die instead.',
  },

  // ---- Outsiders (4) ----
  butler: {
    id: 'butler',
    name: 'Butler',
    type: 'outsider',
    alignment: 'good',
    firstNight: true,
    otherNights: true,
    ability: 'Each night, choose a player (not yourself): tomorrow, you may only vote if they are voting too.',
  },
  drunk: {
    id: 'drunk',
    name: 'Drunk',
    type: 'outsider',
    alignment: 'good',
    firstNight: false,
    otherNights: false,
    ability: 'You do not know you are the Drunk. You think you are a Townsfolk character, but you are not.',
  },
  recluse: {
    id: 'recluse',
    name: 'Recluse',
    type: 'outsider',
    alignment: 'good',
    firstNight: false,
    otherNights: false,
    ability: 'You might register as evil & as a Minion or Demon, even if dead.',
  },
  saint: {
    id: 'saint',
    name: 'Saint',
    type: 'outsider',
    alignment: 'good',
    firstNight: false,
    otherNights: false,
    ability: 'If you die by execution, your team loses.',
  },

  // ---- Minions (4) ----
  poisoner: {
    id: 'poisoner',
    name: 'Poisoner',
    type: 'minion',
    alignment: 'evil',
    firstNight: true,
    otherNights: true,
    ability: 'Each night, choose a player: they are poisoned tonight and tomorrow day.',
  },
  spy: {
    id: 'spy',
    name: 'Spy',
    type: 'minion',
    alignment: 'evil',
    firstNight: true,
    otherNights: true,
    ability: 'Each night, you see the Grimoire. You might register as good & as a Townsfolk or Outsider, even if dead.',
  },
  scarletWoman: {
    id: 'scarletWoman',
    name: 'Scarlet Woman',
    type: 'minion',
    alignment: 'evil',
    firstNight: false,
    otherNights: true,
    ability: "If there are 5 or more players alive & the Demon dies, you become the Demon. (Travellers don't count.)",
  },
  baron: {
    id: 'baron',
    name: 'Baron',
    type: 'minion',
    alignment: 'evil',
    firstNight: false,
    otherNights: false,
    ability: 'There are extra Outsiders in play. [+2 Outsiders]',
  },

  // ---- Demons (1) ----
  imp: {
    id: 'imp',
    name: 'Imp',
    type: 'demon',
    alignment: 'evil',
    firstNight: false,
    otherNights: true,
    ability: 'Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp.',
  },
};

export const TOWNSFOLK_ROLES: BotcRoleId[] = [
  'washerwoman',
  'librarian',
  'investigator',
  'chef',
  'empath',
  'fortuneTeller',
  'undertaker',
  'monk',
  'ravenkeeper',
  'virgin',
  'slayer',
  'soldier',
  'mayor',
];

export const OUTSIDER_ROLES: BotcRoleId[] = ['butler', 'drunk', 'recluse', 'saint'];

export const MINION_ROLES: BotcRoleId[] = ['poisoner', 'spy', 'scarletWoman', 'baron'];

export const DEMON_ROLES: BotcRoleId[] = ['imp'];

export const ALL_ROLES: BotcRoleId[] = [
  ...TOWNSFOLK_ROLES,
  ...OUTSIDER_ROLES,
  ...MINION_ROLES,
  ...DEMON_ROLES,
];

// Official Trouble Brewing First Night order. The Spy wakes last on both
// nights so the Grimoire they see reflects everything that happened tonight.
export const FIRST_NIGHT_ORDER: BotcNightStepKind[] = [
  'minionInfo',
  'demonInfo',
  'poisoner',
  'washerwoman',
  'librarian',
  'investigator',
  'chef',
  'empath',
  'fortuneTeller',
  'butler',
  'spy',
];

// Official Trouble Brewing Other Nights order.
export const OTHER_NIGHTS_ORDER: BotcNightStepKind[] = [
  'poisoner',
  'monk',
  'scarletWoman',
  'imp',
  'starpassNewImp',
  'ravenkeeper',
  'empath',
  'fortuneTeller',
  'undertaker',
  'butler',
  'spy',
];

// Official Blood on the Clocktower character-type counts by player count (5–15).
export const BASE_DISTRIBUTION: Record<
  number,
  { townsfolk: number; outsider: number; minion: number; demon: number }
> = {
  5: { townsfolk: 3, outsider: 0, minion: 1, demon: 1 },
  6: { townsfolk: 3, outsider: 1, minion: 1, demon: 1 },
  7: { townsfolk: 5, outsider: 0, minion: 1, demon: 1 },
  8: { townsfolk: 5, outsider: 1, minion: 1, demon: 1 },
  9: { townsfolk: 5, outsider: 2, minion: 1, demon: 1 },
  10: { townsfolk: 7, outsider: 0, minion: 2, demon: 1 },
  11: { townsfolk: 7, outsider: 1, minion: 2, demon: 1 },
  12: { townsfolk: 7, outsider: 2, minion: 2, demon: 1 },
  13: { townsfolk: 9, outsider: 0, minion: 3, demon: 1 },
  14: { townsfolk: 9, outsider: 1, minion: 3, demon: 1 },
  15: { townsfolk: 9, outsider: 2, minion: 3, demon: 1 },
};

export function baseDistributionFor(playerCount: number): {
  townsfolk: number;
  outsider: number;
  minion: number;
  demon: number;
} {
  return BASE_DISTRIBUTION[playerCount] ?? BASE_DISTRIBUTION[7]!;
}

/**
 * Effective character-type distribution after applying the Baron's `[+2 Outsiders]`
 * setup ability.
 */
export function effectiveDistributionFor(
  playerCount: number,
  hasBaron: boolean,
): {
  townsfolk: number;
  outsider: number;
  minion: number;
  demon: number;
} {
  const base = baseDistributionFor(playerCount);
  if (!hasBaron) return { ...base };
  const addedOutsiders = Math.min(2, OUTSIDER_ROLES.length - base.outsider, base.townsfolk);
  return {
    townsfolk: base.townsfolk - addedOutsiders,
    outsider: base.outsider + addedOutsiders,
    minion: base.minion,
    demon: base.demon,
  };
}
