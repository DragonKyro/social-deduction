import { useEffect, useState, type CSSProperties } from 'react';
import type { SeatIndex } from '@/engine/types';
import { useGameStore, useSeatSwitching } from '@/store/gameStore';
import { FlipCard } from '@/ui/shared/FlipCard';
import type { BotcAction } from '../actions';
import {
  DEMON_ROLES,
  FIRST_NIGHT_ORDER,
  MINION_ROLES,
  OTHER_NIGHTS_ORDER,
  OUTSIDER_ROLES,
  ROLES,
  TOWNSFOLK_ROLES,
} from '../roles';
import type {
  BotcNightObservation,
  BotcPublicSeatState,
  BotcPublicState,
  BotcRoleId,
  BotcWinReason,
} from '../state';
import { ClocktowerCrest, RoleToken, RoleTypeBadge, TokenBack } from './RoleArt';
import styles from './GameView.module.css';

// ============================================================================
// Blood on the Clocktower (Trouble Brewing) — Town Square & Grimoire UI
// ============================================================================

type Dispatch = (action: BotcAction) => void;

export function BotcGameView() {
  const publicView = useGameStore((s) => s.publicView);
  if (!publicView) return null;
  return <BotcTable view={publicView.view as BotcPublicState} />;
}

function winReasonLabel(reason: BotcWinReason | null): string {
  switch (reason) {
    case 'demonKilled':
      return 'The Demon was slain and Ravenswood Bluff is saved.';
    case 'mayorPeace':
      return 'Three players lived, no one was executed, and the Mayor kept the peace!';
    case 'saintExecuted':
      return 'The town executed their own Saint — Evil triumphs!';
    case 'evilOverrun':
      return 'Only two players remain alive with the Demon among them.';
    default:
      return '';
  }
}

function phaseLabel(view: BotcPublicState): string {
  switch (view.phase) {
    case 'setup':
      return 'Grimoire Deal';
    case 'night':
      return view.nightNumber === 1 ? 'First Night' : `Night ${view.nightNumber}`;
    case 'day':
      return `Day ${view.dayNumber} — Town Square`;
    case 'voting':
      return `Day ${view.dayNumber} — Vote on the Block`;
    case 'gameOver':
      return 'The Grimoire Revealed';
  }
}

function BotcTable({ view }: { view: BotcPublicState }) {
  const dispatch = useGameStore((s) => s.dispatch) as Dispatch;
  const exitGame = useGameStore((s) => s.exitGame);
  const isHost = useGameStore((s) => s.isHost);
  const setLocalSeat = useGameStore((s) => s.setLocalSeat);
  const switching = useSeatSwitching();

  const humanSeats = view.seats.map((s) => s.index).filter((i) => switching.canView(i));
  const passAndPlay = switching.enabled && humanSeats.length > 1;

  const [curtainSeat, setCurtainSeat] = useState<SeatIndex | null>(null);
  const [privateOpen, setPrivateOpen] = useState(false);
  const [nightPassIdx, setNightPassIdx] = useState(0);
  const [showScript, setShowScript] = useState(false);
  const [tokenFlipped, setTokenFlipped] = useState(false);

  // Target selection state for Night, Nomination, and Slayer actions.
  const [selectedOne, setSelectedOne] = useState<SeatIndex | null>(null);
  const [selectedTwo, setSelectedTwo] = useState<SeatIndex[]>([]);
  const [nomineePick, setNomineePick] = useState<SeatIndex | null>(null);
  const [slayerPick, setSlayerPick] = useState<SeatIndex | null>(null);

  useEffect(() => {
    setSelectedOne(null);
    setSelectedTwo([]);
  }, [view.phase, view.nightNumber, view.yourSeat, view.yourNightStep?.kind]);

  // In pass-and-play during Voting, automatically focus the current human voter
  // so they can cast their public hand vote; otherwise keep spectator view when
  // the private curtain is closed.
  const activeVoter = view.activeNomination?.currentVoter ?? null;
  useEffect(() => {
    if (!passAndPlay) return;
    if (view.phase === 'voting' && activeVoter !== null && switching.canView(activeVoter)) {
      setLocalSeat(activeVoter);
      return;
    }
    if (!privateOpen && view.yourSeat !== null) {
      setLocalSeat(null);
    }
  }, [passAndPlay, privateOpen, view.phase, activeVoter, view.yourSeat, setLocalSeat, switching]);

  const openSeatCurtain = (seat: SeatIndex) => {
    setTokenFlipped(false);
    setCurtainSeat(seat);
  };

  const confirmCurtain = () => {
    if (curtainSeat === null) return;
    setLocalSeat(curtainSeat);
    setCurtainSeat(null);
    setPrivateOpen(true);
  };

  const closePrivate = (advanceNightPass = false) => {
    setPrivateOpen(false);
    setLocalSeat(null);
    if (advanceNightPass && humanSeats.length > 0) {
      setNightPassIdx((c) => (c + 1) % humanSeats.length);
    }
  };

  const aliveCount = view.seats.filter((s) => s.alive).length;
  const majorityThreshold = Math.ceil(aliveCount / 2);

  return (
    <div className={`${styles.root} ${view.phase === 'night' ? styles.rootNight : ''}`}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <ClocktowerCrest size={42} />
          <div>
            <h2 className={styles.title}>Blood on the Clocktower</h2>
            <p className={styles.subtitle}>
              {phaseLabel(view)} · {aliveCount}/{view.seats.length} alive · {majorityThreshold} votes to execute
            </p>
          </div>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.ghost}
            onClick={() => setShowScript((v) => !v)}
          >
            {showScript ? 'Hide Script' : 'Trouble Brewing Script'}
          </button>
          <button type="button" className={styles.ghost} onClick={exitGame}>
            Exit
          </button>
        </div>
      </header>

      {showScript && <ScriptSheetModal view={view} onClose={() => setShowScript(false)} />}

      {curtainSeat !== null && (
        <div className={styles.curtainOverlay}>
          <div className={styles.curtainCard}>
            <ClocktowerCrest size={56} />
            <h3>Pass the Device to {view.seats[curtainSeat]?.name}</h3>
            <p className={styles.dim}>
              Everyone else look away while {view.seats[curtainSeat]?.name} checks their private Grimoire notes.
            </p>
            <div className={styles.curtainBtns}>
              <button type="button" className={styles.primaryBtn} onClick={confirmCurtain}>
                I am {view.seats[curtainSeat]?.name} — Reveal
              </button>
              <button
                type="button"
                className={styles.ghost}
                onClick={() => setCurtainSeat(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.layout}>
        {/* Left / Center column: Town Square Clock Face & Day Log */}
        <section className={styles.squarePanel}>
          <TownSquareClock view={view} />

          {/* On the block banner */}
          {(view.phase === 'day' || view.phase === 'voting') && (
            <div className={styles.blockBanner}>
              {view.onTheBlock && view.onTheBlock.seat !== null ? (
                <span>
                  💀 <strong>On the Block:</strong>{' '}
                  {view.seats[view.onTheBlock.seat]?.name} ({view.onTheBlock.votes} votes)
                </span>
              ) : view.onTheBlock && view.onTheBlock.seat === null ? (
                <span>
                  ⚖️ <strong>Tied at {view.onTheBlock.votes} votes</strong> — no one is currently about to die (need {view.onTheBlock.votes + 1}+ votes).
                </span>
              ) : (
                <span>
                  🕰️ <strong>No one is on the block yet today</strong> ({majorityThreshold} votes needed).
                </span>
              )}
            </div>
          )}

          {/* Public Town Square Chronicle */}
          <div className={styles.logBox}>
            <h4 className={styles.sectionTitle}>Town Square Chronicle</h4>
            {view.dayLog.length === 0 ? (
              <p className={styles.dim}>The bell has not yet tolled…</p>
            ) : (
              <ul className={styles.logList}>
                {view.dayLog.slice(-8).map((ev, i) => (
                  <li key={i} className={styles.logItem}>
                    {ev.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Right column: Phase Controls & Personal Grimoire */}
        <section className={styles.controlColumn}>
          {passAndPlay && !privateOpen && view.phase !== 'voting' && view.phase !== 'gameOver' ? (
            <PassAndPlayHub
              view={view}
              humanSeats={humanSeats}
              nightPassSeat={humanSeats[nightPassIdx % humanSeats.length] ?? null}
              isHost={isHost}
              dispatch={dispatch}
              onOpenSeat={openSeatCurtain}
            />
          ) : (
            <>
              {passAndPlay && privateOpen && (
                <div className={styles.passBar}>
                  <span>
                    Viewing as <strong>{view.yourSeat !== null ? view.seats[view.yourSeat]?.name : 'Spectator'}</strong>
                  </span>
                  <button
                    type="button"
                    className={styles.ghostSmall}
                    onClick={() => closePrivate(view.phase === 'night')}
                  >
                    Hide Secrets & Pass Device →
                  </button>
                </div>
              )}

              <PhaseActionCard
                view={view}
                isHost={isHost}
                dispatch={dispatch}
                tokenFlipped={tokenFlipped}
                setTokenFlipped={setTokenFlipped}
                selectedOne={selectedOne}
                setSelectedOne={setSelectedOne}
                selectedTwo={selectedTwo}
                setSelectedTwo={setSelectedTwo}
                nomineePick={nomineePick}
                setNomineePick={setNomineePick}
                slayerPick={slayerPick}
                setSlayerPick={setSlayerPick}
                onFinishPassAndPlayStep={
                  passAndPlay && privateOpen
                    ? () => closePrivate(view.phase === 'night')
                    : undefined
                }
              />

              {view.yourSeat !== null && view.yourRole && (
                <PersonalGrimoireCard view={view} />
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// Circular Town Square Clock
// ============================================================================

function TownSquareClock({ view }: { view: BotcPublicState }) {
  const n = view.seats.length;
  const nom = view.activeNomination;

  // Compute clock hand angle if a vote is active.
  let handAngleDeg: number | null = null;
  if (nom && nom.currentVoter !== null) {
    handAngleDeg = (nom.currentVoter / n) * 360;
  } else if (nom) {
    handAngleDeg = (nom.nominee / n) * 360;
  }

  return (
    <div className={styles.clockContainer}>
      <div className={styles.clockRing}>
        {/* Center Clock Face */}
        <div className={styles.clockCenter}>
          <div className={styles.clockPhaseText}>{phaseLabel(view)}</div>
          {nom && (
            <div className={styles.clockNomText}>
              <strong>{view.seats[nom.nominator]?.name}</strong> nominated{' '}
              <strong>{view.seats[nom.nominee]?.name}</strong>
              <div className={styles.clockThreshold}>
                {Object.values(nom.votes).filter(Boolean).length} / {nom.threshold} votes
              </div>
            </div>
          )}
        </div>

        {/* Sweeping Clock Hand during voting */}
        {handAngleDeg !== null && (
          <div
            className={styles.clockHand}
            style={{ transform: `rotate(${handAngleDeg}deg)` }}
            aria-hidden
          />
        )}

        {/* Seats arranged clockwise around the circle */}
        {view.seats.map((seat, i) => {
          const angleRad = ((i / n) * 2 * Math.PI) - Math.PI / 2;
          const radiusPct = 41;
          const x = 50 + radiusPct * Math.cos(angleRad);
          const y = 50 + radiusPct * Math.sin(angleRad);
          const isMe = view.yourSeat === seat.index;
          const isOnBlock = view.onTheBlock?.seat === seat.index;
          const isNominee = nom?.nominee === seat.index;
          const isCurrentVoter = nom?.currentVoter === seat.index;
          const voteCast = nom ? nom.votes[seat.index] : undefined;

          return (
            <div
              key={seat.index}
              className={[
                styles.clockSeat,
                !seat.alive ? styles.clockSeatDead : '',
                isMe ? styles.clockSeatMe : '',
                isOnBlock ? styles.clockSeatOnBlock : '',
                isCurrentVoter ? styles.clockSeatVoting : '',
              ].join(' ')}
              style={{ left: `${x}%`, top: `${y}%` } as CSSProperties}
            >
              <div className={styles.seatBadgeTop}>
                <span className={styles.seatIdx}>#{seat.index + 1}</span>
                {isOnBlock && <span className={styles.skullTag} title="About to die">💀</span>}
                {isNominee && <span className={styles.nomTag}>NOMINEE</span>}
              </div>

              <div className={styles.seatName}>{seat.name}</div>

              <div className={styles.seatStatusRow}>
                {seat.alive ? (
                  <span className={styles.aliveDot}>Alive</span>
                ) : (
                  <span className={styles.deadLabel}>
                    Dead {seat.hasGhostVote ? '· 👻 Vote' : '· No Vote'}
                  </span>
                )}
                {voteCast === true && <span className={styles.voteYesTag}>✋ YES</span>}
                {voteCast === false && <span className={styles.voteNoTag}>NO</span>}
              </div>

              {view.phase === 'gameOver' && seat.revealedTrueRole && (
                <div className={styles.revealedRoleTag}>
                  {ROLES[seat.revealedTrueRole].name}
                  {seat.revealedBelievedRole &&
                    seat.revealedBelievedRole !== seat.revealedTrueRole && (
                      <span> (thought {ROLES[seat.revealedBelievedRole].name})</span>
                    )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// Pass-and-Play Shared Hub
// ============================================================================

function PassAndPlayHub({
  view,
  humanSeats,
  nightPassSeat,
  isHost,
  dispatch,
  onOpenSeat,
}: {
  view: BotcPublicState;
  humanSeats: SeatIndex[];
  nightPassSeat: SeatIndex | null;
  isHost: boolean;
  dispatch: Dispatch;
  onOpenSeat: (seat: SeatIndex) => void;
}) {
  if (view.phase === 'setup') {
    const nextUnacked = humanSeats.find((s) => !view.seats[s]?.hasAckedSetup) ?? null;
    return (
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Pass-and-Play: Token Reveal</h3>
        <p className={styles.dim}>
          Each player takes the device in turn to privately view their character token from the bag.
        </p>
        {nextUnacked !== null ? (
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => onOpenSeat(nextUnacked)}
          >
            Pass to {view.seats[nextUnacked]?.name} →
          </button>
        ) : (
          <p className={styles.dim}>Waiting for remaining seats…</p>
        )}
      </div>
    );
  }

  if (view.phase === 'night') {
    return (
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>
          {view.nightNumber === 1 ? 'First Night' : `Night ${view.nightNumber}`} — Pass Around the Circle
        </h3>
        <p className={styles.dim}>
          To keep night waking order secret in pass-and-play, hand the device to each player in turn.
        </p>
        {nightPassSeat !== null && (
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => onOpenSeat(nightPassSeat)}
          >
            Hand Device to {view.seats[nightPassSeat]?.name} →
          </button>
        )}
      </div>
    );
  }

  // Day phase in Pass-and-Play
  return (
    <div className={styles.card}>
      <h3 className={styles.cardTitle}>Day {view.dayNumber} — Town Square Actions</h3>
      <p className={styles.dim}>
        Discuss openly! Any player can tap their name below to check their private Grimoire notes, make a nomination, or claim Slayer.
      </p>
      <div className={styles.seatBtnGrid}>
        {humanSeats.map((s) => {
          const seat = view.seats[s]!;
          return (
            <button
              key={s}
              type="button"
              className={styles.seatActionBtn}
              onClick={() => onOpenSeat(s)}
            >
              <span>{seat.name}</span>
              <span className={styles.seatActionMeta}>
                {!seat.alive ? 'Dead' : seat.passedDay ? 'Ready for Dusk ✓' : 'Act / View Notes'}
              </span>
            </button>
          );
        })}
      </div>
      {isHost && (
        <button
          type="button"
          className={styles.dangerBtn}
          onClick={() => dispatch({ type: 'endDay' })}
        >
          End Day {view.dayNumber} & Resolve Execution →
        </button>
      )}
    </div>
  );
}

// ============================================================================
// Phase Action Card (Setup, Night, Day, Voting, Game Over)
// ============================================================================

function PhaseActionCard({
  view,
  isHost,
  dispatch,
  tokenFlipped,
  setTokenFlipped,
  selectedOne,
  setSelectedOne,
  selectedTwo,
  setSelectedTwo,
  nomineePick,
  setNomineePick,
  slayerPick,
  setSlayerPick,
  onFinishPassAndPlayStep,
}: {
  view: BotcPublicState;
  isHost: boolean;
  dispatch: Dispatch;
  tokenFlipped: boolean;
  setTokenFlipped: (v: boolean) => void;
  selectedOne: SeatIndex | null;
  setSelectedOne: (v: SeatIndex | null) => void;
  selectedTwo: SeatIndex[];
  setSelectedTwo: (v: SeatIndex[]) => void;
  nomineePick: SeatIndex | null;
  setNomineePick: (v: SeatIndex | null) => void;
  slayerPick: SeatIndex | null;
  setSlayerPick: (v: SeatIndex | null) => void;
  onFinishPassAndPlayStep?: () => void;
}) {
  const me = view.yourSeat;
  const mySeat: BotcPublicSeatState | null = me !== null ? (view.seats[me] ?? null) : null;

  // ---- 1. SETUP PHASE ----
  if (view.phase === 'setup') {
    if (!mySeat || !view.yourRole) {
      return (
        <div className={styles.card}>
          <h3 className={styles.cardTitle}>Grimoire Deal</h3>
          <p className={styles.dim}>Waiting for players to view their character tokens…</p>
        </div>
      );
    }
    const spec = ROLES[view.yourRole];
    return (
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Your Token from the Bag</h3>
        <div className={styles.flipCenter}>
          <FlipCard
            revealed={tokenFlipped || mySeat.hasAckedSetup}
            onClick={() => setTokenFlipped(true)}
            width={110}
            height={110}
            radius={55}
            front={<RoleToken role={view.yourRole} size={110} />}
            back={<TokenBack size={110} />}
          />
        </div>
        <div className={styles.roleRevealBox}>
          <div className={styles.roleHeaderLine}>
            <span className={styles.bigRoleName}>{spec.name}</span>
            <RoleTypeBadge role={view.yourRole} />
          </div>
          <p className={styles.abilityText}>{spec.ability}</p>
        </div>
        {!mySeat.hasAckedSetup ? (
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => {
              dispatch({ type: 'ackRoleReveal', bySeat: mySeat.index });
              onFinishPassAndPlayStep?.();
            }}
          >
            I Have Seen My Role — Close Eyes
          </button>
        ) : (
          <p className={styles.dim}>Waiting for the remaining players to close their eyes…</p>
        )}
      </div>
    );
  }

  // ---- 2. NIGHT PHASE ----
  if (view.phase === 'night') {
    const step = view.yourNightStep;
    if (!step || me === null) {
      return (
        <div className={styles.card}>
          <h3 className={styles.cardTitle}>
            {view.nightNumber === 1 ? 'First Night' : `Night ${view.nightNumber}`} — You Are Asleep
          </h3>
          <p className={styles.dim}>
            The Storyteller moves silently around Ravenswood Bluff. Keep your eyes closed until dawn.
          </p>
          {onFinishPassAndPlayStep && (
            <button type="button" className={styles.primaryBtn} onClick={onFinishPassAndPlayStep}>
              Done — Pass Device to Next Player →
            </button>
          )}
        </div>
      );
    }

    const latestObs: BotcNightObservation | undefined =
      view.yourObservations[view.yourObservations.length - 1];

    if (step.interactive === 'ack') {
      return (
        <div className={styles.card}>
          <div className={styles.stepHeader}>
            <RoleToken role={step.role} size={56} />
            <div>
              <h3 className={styles.cardTitle}>You Wake: {ROLES[step.role].name}</h3>
              <p className={styles.dim}>{step.prompt}</p>
            </div>
          </div>
          {latestObs && (
            <div className={styles.obsHighlight}>
              <strong>Storyteller Signal:</strong> {latestObs.text}
            </div>
          )}
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => {
              dispatch({ type: 'nightAck', bySeat: me });
              onFinishPassAndPlayStep?.();
            }}
          >
            Return to Sleep
          </button>
        </div>
      );
    }

    if (step.interactive === 'oneTarget') {
      const validTargets = view.seats.filter(
        (s) => (step.allowSelf || s.index !== me) && (step.allowDead || s.alive),
      );
      return (
        <div className={styles.card}>
          <div className={styles.stepHeader}>
            <RoleToken role={step.role} size={56} />
            <div>
              <h3 className={styles.cardTitle}>You Wake: {ROLES[step.role].name}</h3>
              <p className={styles.dim}>{step.prompt}</p>
            </div>
          </div>
          <div className={styles.targetGrid}>
            {validTargets.map((s) => (
              <button
                key={s.index}
                type="button"
                className={selectedOne === s.index ? styles.targetBtnActive : styles.targetBtn}
                onClick={() => setSelectedOne(s.index)}
              >
                #{s.index + 1} {s.name} {s.index === me ? '(You)' : ''} {!s.alive ? '(Dead)' : ''}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={selectedOne === null}
            onClick={() => {
              if (selectedOne === null) return;
              dispatch({ type: 'nightTargetOne', bySeat: me, targetSeat: selectedOne });
              onFinishPassAndPlayStep?.();
            }}
          >
            Confirm Choice
          </button>
        </div>
      );
    }

    // Two targets (Fortune Teller)
    const toggleTwo = (idx: SeatIndex) => {
      if (selectedTwo.includes(idx)) {
        setSelectedTwo(selectedTwo.filter((x) => x !== idx));
      } else if (selectedTwo.length < 2) {
        setSelectedTwo([...selectedTwo, idx]);
      } else {
        setSelectedTwo([selectedTwo[1]!, idx]);
      }
    };

    return (
      <div className={styles.card}>
        <div className={styles.stepHeader}>
          <RoleToken role={step.role} size={56} />
          <div>
            <h3 className={styles.cardTitle}>You Wake: {ROLES[step.role].name}</h3>
            <p className={styles.dim}>{step.prompt}</p>
          </div>
        </div>
        <div className={styles.targetGrid}>
          {view.seats.map((s) => (
            <button
              key={s.index}
              type="button"
              className={selectedTwo.includes(s.index) ? styles.targetBtnActive : styles.targetBtn}
              onClick={() => toggleTwo(s.index)}
            >
              #{s.index + 1} {s.name} {s.index === me ? '(You)' : ''} {!s.alive ? '(Dead)' : ''}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={styles.primaryBtn}
          disabled={selectedTwo.length !== 2}
          onClick={() => {
            if (selectedTwo.length !== 2) return;
            dispatch({
              type: 'nightTargetTwo',
              bySeat: me,
              targetA: selectedTwo[0]!,
              targetB: selectedTwo[1]!,
            });
            onFinishPassAndPlayStep?.();
          }}
        >
          Divine {selectedTwo.length === 2 ? `${view.seats[selectedTwo[0]!]?.name} & ${view.seats[selectedTwo[1]!]?.name}` : '2 Players'}
        </button>
      </div>
    );
  }

  // ---- 3. VOTING PHASE ----
  if (view.phase === 'voting' && view.activeNomination) {
    const nom = view.activeNomination;
    const isMyVoteTurn = me !== null && nom.currentVoter === me;

    return (
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>
          Vote on {view.seats[nom.nominee]?.name}
        </h3>
        <p className={styles.dim}>
          Nominated by <strong>{view.seats[nom.nominator]?.name}</strong> · Needs{' '}
          <strong>{nom.threshold}</strong> votes to reach the block (or beat {view.onTheBlock?.votes ?? 0}).
        </p>

        {isMyVoteTurn && mySeat ? (
          <div className={styles.voteActionBox}>
            <div className={styles.yourTurnPrompt}>
              🕰️ The clock hand points to <strong>{mySeat.name}</strong>!
            </div>
            {!mySeat.alive && (
              <p className={styles.ghostWarning}>
                👻 You are dead: voting YES will spend your single Ghost Vote for the rest of the game.
              </p>
            )}
            {view.yourRole === 'butler' && view.yourButlerMaster !== null && !view.yourCanVoteYes && (
              <p className={styles.ghostWarning}>
                🍷 Butler restriction: your Master ({view.seats[view.yourButlerMaster]?.name}) is not voting Yes, so you may not raise your hand.
              </p>
            )}
            <div className={styles.voteButtons}>
              <button
                type="button"
                className={styles.voteYesBtn}
                disabled={!view.yourCanVoteYes}
                onClick={() => dispatch({ type: 'castVote', bySeat: mySeat.index, vote: true })}
              >
                ✋ Raise Hand (YES)
              </button>
              <button
                type="button"
                className={styles.voteNoBtn}
                onClick={() => dispatch({ type: 'castVote', bySeat: mySeat.index, vote: false })}
              >
                Keep Hand Down (NO)
              </button>
            </div>
          </div>
        ) : (
          <p className={styles.dim}>
            Waiting for <strong>{nom.currentVoter !== null ? view.seats[nom.currentVoter]?.name : 'tally'}</strong> to vote…
          </p>
        )}
      </div>
    );
  }

  // ---- 4. DAY PHASE ----
  if (view.phase === 'day') {
    const eligibleNominees = view.seats.filter((s) => s.alive && !s.wasNominatedToday);
    const aliveTargets = view.seats.filter((s) => s.alive);

    return (
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Day {view.dayNumber} — Nominations & Claims</h3>

        {mySeat && mySeat.alive ? (
          <>
            {/* Nomination Box */}
            <div className={styles.subSection}>
              <h4 className={styles.subHeading}>Nominate a Player for Execution</h4>
              {mySeat.hasNominatedToday ? (
                <p className={styles.dim}>You have already nominated a player today.</p>
              ) : eligibleNominees.length === 0 ? (
                <p className={styles.dim}>All living players have already been nominated today.</p>
              ) : (
                <div className={styles.inlineRow}>
                  <select
                    aria-label="Select player to nominate"
                    className={styles.select}
                    value={nomineePick ?? ''}
                    onChange={(e) =>
                      setNomineePick(e.target.value === '' ? null : Number(e.target.value))
                    }
                  >
                    <option value="">Choose a living player…</option>
                    {eligibleNominees.map((s) => (
                      <option key={s.index} value={s.index}>
                        #{s.index + 1} {s.name} {s.index === mySeat.index ? '(Yourself)' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled={nomineePick === null}
                    onClick={() => {
                      if (nomineePick === null) return;
                      dispatch({ type: 'nominate', bySeat: mySeat.index, targetSeat: nomineePick });
                      setNomineePick(null);
                    }}
                  >
                    Nominate
                  </button>
                </div>
              )}
            </div>

            {/* Slayer Shot Box */}
            {!mySeat.usedSlayerClaim && (
              <div className={styles.subSection}>
                <h4 className={styles.subHeading}>
                  Public Slayer Declaration (Once per Game)
                </h4>
                <div className={styles.inlineRow}>
                  <select
                    aria-label="Select Slayer target"
                    className={styles.select}
                    value={slayerPick ?? ''}
                    onChange={(e) =>
                      setSlayerPick(e.target.value === '' ? null : Number(e.target.value))
                    }
                  >
                    <option value="">Choose target to shoot…</option>
                    {aliveTargets.map((s) => (
                      <option key={s.index} value={s.index}>
                        #{s.index + 1} {s.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={styles.ghost}
                    disabled={slayerPick === null}
                    onClick={() => {
                      if (slayerPick === null) return;
                      dispatch({
                        type: 'claimSlayer',
                        bySeat: mySeat.index,
                        targetSeat: slayerPick,
                      });
                      setSlayerPick(null);
                    }}
                  >
                    🏹 Shoot as Slayer
                  </button>
                </div>
              </div>
            )}

            {/* Ready for Dusk / End Day */}
            <div className={styles.dayFooterBtns}>
              {!mySeat.passedDay ? (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => {
                    dispatch({ type: 'passDay', bySeat: mySeat.index });
                    onFinishPassAndPlayStep?.();
                  }}
                >
                  Ready for Dusk (Skip Nomination)
                </button>
              ) : (
                <span className={styles.readyBadge}>✓ Ready for Dusk</span>
              )}

              {isHost && (
                <button
                  type="button"
                  className={styles.dangerBtn}
                  onClick={() => dispatch({ type: 'endDay' })}
                >
                  End Day Now & Execute →
                </button>
              )}
            </div>
          </>
        ) : (
          <div className={styles.subSection}>
            <p className={styles.dim}>
              {mySeat
                ? 'You are dead. You may still talk, advise the town, and spend your single Ghost Vote when a nomination is called.'
                : 'Spectating Town Square.'}
            </p>
            {isHost && (
              <button
                type="button"
                className={styles.dangerBtn}
                onClick={() => dispatch({ type: 'endDay' })}
              >
                End Day Now & Execute →
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // ---- 5. GAME OVER PHASE ----
  return (
    <div className={styles.card}>
      <h3 className={styles.cardTitle}>
        {view.winnerTeam === 'good' ? '🌅 Good Triumphs!' : '🩸 Evil Triumphs!'}
      </h3>
      <p className={styles.winReasonText}>{winReasonLabel(view.winReason)}</p>

      <div className={styles.grimoireRevealTable}>
        {view.seats.map((s) => {
          const trueRole = s.revealedTrueRole ?? 'washerwoman';
          const believedRole = s.revealedBelievedRole ?? trueRole;
          const isDrunk = trueRole === 'drunk' && believedRole !== 'drunk';
          return (
            <div key={s.index} className={styles.revealRow}>
              <RoleToken role={trueRole} size={46} dead={!s.alive} />
              <div className={styles.revealMeta}>
                <div className={styles.revealName}>
                  #{s.index + 1} {s.name}{' '}
                  <span className={s.revealedAlignment === 'evil' ? styles.evilText : styles.goodText}>
                    ({s.revealedAlignment?.toUpperCase()})
                  </span>
                </div>
                <div className={styles.dim}>
                  True Role: <strong>{ROLES[trueRole].name}</strong>
                  {isDrunk && (
                    <span> — Drunk (believed they were the {ROLES[believedRole].name})</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// Personal Grimoire & Storyteller Notes Card
// ============================================================================

function PersonalGrimoireCard({ view }: { view: BotcPublicState }) {
  const role = view.yourRole!;
  const spec = ROLES[role];
  const latestGrimoire = [...view.yourObservations]
    .reverse()
    .find((o) => o.grimoire && o.grimoire.length > 0)?.grimoire;

  return (
    <div className={styles.card}>
      <div className={styles.stepHeader}>
        <RoleToken
          role={role}
          size={62}
          dead={view.yourSeat !== null ? !view.seats[view.yourSeat]?.alive : false}
        />
        <div>
          <div className={styles.roleHeaderLine}>
            <h3 className={styles.cardTitle}>{spec.name}</h3>
            <RoleTypeBadge role={role} />
          </div>
          <p className={styles.abilityText}>{spec.ability}</p>
        </div>
      </div>

      {view.yourButlerMaster !== null && (
        <div className={styles.obsHighlight}>
          🍷 <strong>Current Master:</strong> {view.seats[view.yourButlerMaster]?.name}
        </div>
      )}

      {latestGrimoire && (
        <div className={styles.spyGrimoireBox}>
          <h4 className={styles.subHeading}>Spy’s Grimoire Inspection</h4>
          <div className={styles.spyGrid}>
            {latestGrimoire.map((g) => (
              <div key={g.seat} className={styles.spyRow}>
                <span>
                  #{g.seat + 1} <strong>{g.name}</strong>: {ROLES[g.trueRole].name}
                  {g.believedRole !== g.trueRole ? ` (thinks ${ROLES[g.believedRole].name})` : ''}
                </span>
                <span className={styles.spyFlags}>
                  {!g.alive && '💀'}
                  {g.isPoisoned && '🧪Poisoned'}
                  {g.isProtected && '🛡️Monk'}
                  {g.isRedHerring && '🐟RedHerring'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.notesSection}>
        <h4 className={styles.subHeading}>Storyteller Night Notes</h4>
        {view.yourObservations.length === 0 ? (
          <p className={styles.dim}>No night observations recorded yet.</p>
        ) : (
          <ul className={styles.obsList}>
            {view.yourObservations.map((obs, idx) => (
              <li key={idx} className={styles.obsItem}>
                {obs.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Trouble Brewing Script Reference Modal
// ============================================================================

function ScriptSheetModal({
  view,
  onClose,
}: {
  view: BotcPublicState;
  onClose: () => void;
}) {
  const renderList = (title: string, roles: BotcRoleId[]) => (
    <div className={styles.scriptGroup}>
      <h4 className={styles.subHeading}>{title}</h4>
      <div className={styles.scriptGrid}>
        {roles.map((r) => (
          <div key={r} className={styles.scriptItem}>
            <RoleToken role={r} size={42} />
            <div>
              <div className={styles.scriptRoleName}>{ROLES[r].name}</div>
              <div className={styles.scriptRoleDesc}>{ROLES[r].ability}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className={styles.modalBackdrop} onClick={onClose}>
      <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div>
            <h3 className={styles.cardTitle}>Trouble Brewing — Reference Sheet</h3>
            <p className={styles.dim}>
              Base count for {view.seats.length} players: {view.baseDistribution.townsfolk} Townsfolk,{' '}
              {view.baseDistribution.outsider} Outsiders, {view.baseDistribution.minion} Minions,{' '}
              {view.baseDistribution.demon} Demon (Baron adds +2 Outsiders).
            </p>
          </div>
          <button type="button" className={styles.ghost} onClick={onClose}>
            Close ✕
          </button>
        </div>

        {renderList('Townsfolk (Good)', TOWNSFOLK_ROLES)}
        {renderList('Outsiders (Good)', OUTSIDER_ROLES)}
        {renderList('Minions (Evil)', MINION_ROLES)}
        {renderList('Demons (Evil)', DEMON_ROLES)}

        <div className={styles.nightOrderFooter}>
          <div>
            <strong>First Night Order:</strong>{' '}
            {FIRST_NIGHT_ORDER.join(' → ')}
          </div>
          <div>
            <strong>Other Nights Order:</strong>{' '}
            {OTHER_NIGHTS_ORDER.join(' → ')}
          </div>
        </div>
      </div>
    </div>
  );
}
