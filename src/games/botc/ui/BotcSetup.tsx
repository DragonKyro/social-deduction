import { useMemo, useState, type CSSProperties } from 'react';
import { launchGame } from '@/ui/shared/launch';
import { OnlineHostToggle } from '@/ui/shared/OnlineHostToggle';
import { botcModule, type BotcOptions } from '../module';
import {
  DEMON_ROLES,
  MINION_ROLES,
  OUTSIDER_ROLES,
  ROLES,
  TOWNSFOLK_ROLES,
  baseDistributionFor,
  effectiveDistributionFor,
} from '../roles';
import { buildRandomBag, validateRoleBag } from '../setup';
import type { BotcRoleId, BotcRoleType } from '../state';
import { ClocktowerCrest, RoleToken, RoleTypeBadge } from './RoleArt';
import styles from './BotcSetup.module.css';

interface Props {
  onBack: () => void;
}

const PLAYER_COUNTS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

const GROUPS: Array<{ type: BotcRoleType; title: string; roles: BotcRoleId[] }> = [
  { type: 'townsfolk', title: 'Townsfolk (Good)', roles: TOWNSFOLK_ROLES },
  { type: 'outsider', title: 'Outsiders (Good)', roles: OUTSIDER_ROLES },
  { type: 'minion', title: 'Minions (Evil)', roles: MINION_ROLES },
  { type: 'demon', title: 'Demon (Evil)', roles: DEMON_ROLES },
];

export function BotcSetup({ onBack }: Props) {
  const [playerCount, setPlayerCount] = useState(7);
  const [names, setNames] = useState<string[]>(() =>
    Array.from({ length: 15 }, (_, i) => `Player ${i + 1}`),
  );
  const [ai, setAi] = useState<boolean[]>(() =>
    Array.from({ length: 15 }, (_, i) => i > 0),
  );
  const [bagMode, setBagMode] = useState<'random' | 'custom'>('random');
  const [customBag, setCustomBag] = useState<BotcRoleId[]>(() => buildRandomBag(7, 17));
  const [toymaker, setToymaker] = useState(false);
  const [online, setOnline] = useState(false);

  const baseDist = baseDistributionFor(playerCount);
  const hasBaron = bagMode === 'custom' && customBag.includes('baron');
  const effectiveDist = effectiveDistributionFor(playerCount, hasBaron);

  const error = useMemo(
    () => (bagMode === 'custom' ? validateRoleBag(playerCount, customBag) : null),
    [bagMode, playerCount, customBag],
  );

  const aiSeats = Array.from({ length: playerCount }, (_, i) => i).filter((i) => ai[i]);

  const handlePlayerCountChange = (n: number) => {
    setPlayerCount(n);
    setCustomBag(buildRandomBag(n, Date.now() % 100000));
  };

  const toggleCustomRole = (role: BotcRoleId) => {
    setCustomBag((cur) => {
      if (cur.includes(role)) {
        return cur.filter((r) => r !== role);
      }
      if (cur.length >= playerCount) return cur;
      return [...cur, role];
    });
  };

  const startGame = () => {
    if (error) return;
    const playerNames = Array.from(
      { length: playerCount },
      (_, i) => (names[i] ?? '').trim() || `Player ${i + 1}`,
    );
    const opts: BotcOptions = {
      players: playerNames.map((name, i) => ({ name, isAI: aiSeats.includes(i) })),
      customBag: bagMode === 'custom' ? customBag : null,
      toymaker,
    };
    launchGame({ module: botcModule, options: opts, playerNames, aiSeats, online });
  };

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <button className={styles.ghost} onClick={onBack}>
          ← Back
        </button>
        <ClocktowerCrest size={52} />
        <div>
          <h1 className={styles.title}>Blood on the Clocktower</h1>
          <p className={styles.tagline}>
            Trouble Brewing · Ravenswood Bluff’s Storyteller died on the clocktower spire. Hunt the Imp before two remain.
          </p>
        </div>
      </header>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h3 className={styles.h3}>Town Square Seats ({playerCount} players)</h3>
          <div className={styles.distPills}>
            <span className={styles.pillTownsfolk}>{baseDist.townsfolk} Townsfolk</span>
            <span className={styles.pillOutsider}>{baseDist.outsider} Outsiders</span>
            <span className={styles.pillMinion}>{baseDist.minion} Minions</span>
            <span className={styles.pillDemon}>{baseDist.demon} Demon</span>
          </div>
        </div>
        <div className={styles.countControls} role="radiogroup" aria-label="Number of players">
          {PLAYER_COUNTS.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={n === playerCount}
              className={n === playerCount ? styles.countActive : styles.count}
              onClick={() => handlePlayerCountChange(n)}
            >
              {n}
            </button>
          ))}
        </div>
        <div className={`${styles.nameGrid} sd-stagger`}>
          {Array.from({ length: playerCount }, (_, i) => (
            <div
              key={i}
              className={`${styles.nameRow} ${ai[i] ? styles.nameRowAi : ''}`}
              style={{ '--i': i } as CSSProperties}
            >
              <span className={styles.seatNumber}>{i + 1}</span>
              <input
                aria-label={`Seat ${i + 1} name`}
                value={names[i] ?? ''}
                placeholder={`Player ${i + 1}`}
                onChange={(e) =>
                  setNames((cur) => {
                    const next = cur.slice();
                    next[i] = e.target.value;
                    return next;
                  })
                }
                maxLength={20}
              />
              <button
                type="button"
                className={ai[i] ? styles.aiOn : styles.aiOff}
                aria-pressed={ai[i]}
                aria-label={`Seat ${i + 1} is ${ai[i] ? 'an AI player' : 'a human player'}`}
                onClick={() =>
                  setAi((cur) => {
                    const next = cur.slice();
                    next[i] = !next[i];
                    return next;
                  })
                }
              >
                {ai[i] ? 'AI' : 'Human'}
              </button>
            </div>
          ))}
        </div>
        {playerCount < 7 && (
          <label className={styles.toymakerRow}>
            <input
              type="checkbox"
              checked={toymaker}
              onChange={(e) => setToymaker(e.target.checked)}
            />
            <span>
              <strong>Toymaker (5–6 player variant):</strong> Wake the Minion and Demon on Night 1 so they learn each other and the Demon receives 3 bluffs (standard rules skip Evil info at 5–6 players).
            </span>
          </label>
        )}
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <h3 className={styles.h3}>Trouble Brewing Script & Grimoire Bag</h3>
            <p className={styles.hint}>
              In Blood on the Clocktower, players see the 22-character reference sheet, never which tokens were placed in the bag.
            </p>
          </div>
          <div className={styles.modeTabs} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={bagMode === 'random'}
              className={bagMode === 'random' ? styles.tabActive : styles.tab}
              onClick={() => setBagMode('random')}
            >
              Secret Random Bag
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={bagMode === 'custom'}
              className={bagMode === 'custom' ? styles.tabActive : styles.tab}
              onClick={() => setBagMode('custom')}
            >
              Custom Bag ({customBag.length}/{playerCount})
            </button>
          </div>
        </div>

        {bagMode === 'custom' && (
          <div className={styles.customBanner}>
            <span>
              Required with {hasBaron ? 'Baron in bag (+2 Outsiders)' : 'current selection'}:{' '}
              <strong>{effectiveDist.townsfolk} Townsfolk</strong>,{' '}
              <strong>{effectiveDist.outsider} Outsiders</strong>,{' '}
              <strong>{effectiveDist.minion} Minions</strong>,{' '}
              <strong>{effectiveDist.demon} Demon</strong>.
            </span>
            <button
              type="button"
              className={styles.ghostSmall}
              onClick={() => setCustomBag(buildRandomBag(playerCount, Math.floor(Math.random() * 100000)))}
            >
              Roll Random Valid Bag
            </button>
            {error && <div className={styles.errorBox}>⚠ {error}</div>}
          </div>
        )}

        {GROUPS.map((group) => (
          <div key={group.type} className={styles.roleGroup}>
            <h4 className={styles.groupTitle}>{group.title}</h4>
            <div className={styles.roleGrid}>
              {group.roles.map((r) => {
                const spec = ROLES[r];
                const selected = bagMode === 'custom' && customBag.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={bagMode === 'random'}
                    onClick={() => toggleCustomRole(r)}
                    className={`${styles.roleCard} ${selected ? styles.roleCardSelected : ''} ${bagMode === 'random' ? styles.roleCardReadOnly : ''}`}
                  >
                    <RoleToken role={r} size={58} />
                    <div className={styles.roleInfo}>
                      <div className={styles.roleTitleRow}>
                        <span className={styles.roleName}>{spec.name}</span>
                        <RoleTypeBadge role={r} />
                      </div>
                      <p className={styles.roleDesc}>{spec.ability}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <OnlineHostToggle online={online} onChange={setOnline} className={styles.onlineBlock} />

      <footer className={styles.footer}>
        <button
          className={styles.startButton}
          disabled={!!error}
          onClick={startGame}
          title={error ?? ''}
        >
          {online ? 'Open the Ravenswood Lobby' : 'Draw Tokens from the Bag'}
        </button>
      </footer>
    </div>
  );
}
