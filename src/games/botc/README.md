# Blood on the Clocktower (Trouble Brewing)

5–15 player asymmetric social deduction set in Ravenswood Bluff. Good (**Townsfolk** and **Outsiders**) hunts the **Imp** (the Demon) while Evil (**Minions** and **Demon**) sows misinformation and murders townsfolk each night. Dead players are never eliminated: they keep talking, keep their seat on the Town Square clock face, and retain a single **Ghost Vote** token for the rest of the game.

## Edition & Character Roster (All 22 Trouble Brewing Characters)

- **Townsfolk (13)**:
  - **Washerwoman**: *You start knowing that 1 of 2 players is a particular Townsfolk.*
  - **Librarian**: *You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)*
  - **Investigator**: *You start knowing that 1 of 2 players is a particular Minion.*
  - **Chef**: *You start knowing how many pairs of evil players there are.*
  - **Empath**: *Each night, you learn how many of your 2 alive neighbors are evil.*
  - **Fortune Teller**: *Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you (the permanent Red Herring).*
  - **Undertaker**: *Each night\*, you learn which character died by execution today.*
  - **Monk**: *Each night\*, choose a player (not yourself): they are safe from the Demon tonight.*
  - **Ravenkeeper**: *If you die at night, you are woken to choose a player: you learn their character.*
  - **Virgin**: *The 1st time you are nominated, if the nominator is a Townsfolk, they are executed immediately.*
  - **Slayer**: *Once per game, during the day, publicly choose a player: if they are the Demon, they die.*
  - **Soldier**: *You are safe from the Demon.*
  - **Mayor**: *If only 3 players live & no execution occurs, your team wins. If you die at night, another player might die instead.*
- **Outsiders (4)**:
  - **Butler**: *Each night, choose a player (not yourself): tomorrow, you may only vote if they are voting too.*
  - **Drunk**: *You do not know you are the Drunk. You think you are a Townsfolk character, but you are not.*
  - **Recluse**: *You might register as evil & as a Minion or Demon, even if dead.*
  - **Saint**: *If you die by execution, your team loses.*
- **Minions (4)**:
  - **Poisoner**: *Each night, choose a player: they are poisoned tonight and tomorrow day.*
  - **Spy**: *Each night, you see the Grimoire. You might register as good & as a Townsfolk or Outsider, even if dead.*
  - **Scarlet Woman**: *If there are 5 or more players alive & the Demon dies, you become the Demon.*
  - **Baron**: *There are extra Outsiders in play. [+2 Outsiders]*
- **Demons (1)**:
  - **Imp**: *Each night\*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp (starpass).*

## Official Night Orders

- **First Night**: Minion Info (7+ players, or Toymaker) → Demon Info + 3 not-in-play Good bluffs (7+ players, or Toymaker) → Poisoner → Washerwoman → Librarian → Investigator → Chef → Empath → Fortune Teller → Butler → Spy.
- **Other Nights**: Poisoner → Monk → Scarlet Woman (if she became the Imp today) → Imp → Starpass New Imp (if Imp self-killed tonight) → Ravenkeeper (if killed tonight) → Empath → Fortune Teller → Undertaker (if someone died by execution today) → Butler → Spy.
- The Spy wakes last on both nights (official order), so their Grimoire shows tonight's kill, any starpass, and every reminder placed tonight. A Minion who receives the starpass no longer wakes for their old Minion role.
- A Monk-protected Imp who chooses themselves does not die, so no starpass happens.
- The Butler's vote restriction is enforced even while the Butler is poisoned: the player can't tell, and a different vote count would publicly reveal the poisoning.

## Day, Nominations, Voting & Win Conditions

- **Nominations**: Only living players may nominate; each player may nominate at most once per day and be nominated at most once per day.
- **Clockwise Voting**: Votes are counted clockwise around the Town Square ending on the nominee. Reaching at least `ceil(alivePlayers / 2)` votes and strictly more than any prior nominee today puts the nominee **On the Block** (ties clear the block while keeping the high-water vote count).
- **Ghost Votes**: A dead player has no character ability and may not nominate, but holds 1 Ghost Vote token for the rest of the game; voting Yes while dead spends that token.
- **Victory Conditions**:
  - **Good wins** if the Demon dies (and no functioning Scarlet Woman takes over with ≥5 alive before the death), OR if 3 players live, no execution occurs that day, and a functioning **Mayor** is alive.
  - **Evil wins** if a functioning **Saint** is executed, OR if 2 or fewer players remain alive with the Demon still alive.

## Hidden Info Model (`view.ts`)

- `viewFor(state, seat)` redacts all host-only Grimoire state (`trueRole`, `redHerringSeat`, `poisonedSeat`, `monkProtectedSeat`, `demonBluffs`, `nightSchedule`, `nightStepIndex`, `seed`).
- **The Drunk** sees their perceived Townsfolk role (`believedRole`) in `yourRole` and wakes at night on that Townsfolk's schedule; only at `gameOver` does `yourTrueRoleAtEnd` reveal `'drunk'`.
- **Night silence**: Sleeping seats receive identical views throughout the night so `stampChangedViews` never leaks how many night steps occurred.
