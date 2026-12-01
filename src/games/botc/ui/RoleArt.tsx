import type { ReactNode } from 'react';
import { Glow, SoftShadow, Vignette, useSvgIds } from '@/ui/shared/svg';
import { ROLES } from '../roles';
import type { BotcRoleId, BotcRoleType } from '../state';

// ============================================================================
// Blood on the Clocktower — Character Tokens & Gothic Clocktower Art
// ============================================================================

const TYPE_COLORS: Record<BotcRoleType, { ring: string; glow: string; label: string }> = {
  townsfolk: { ring: '#2b6cb0', glow: '#63b3ed', label: 'Townsfolk' },
  outsider: { ring: '#2c7a7b', glow: '#4fd1c5', label: 'Outsider' },
  minion: { ring: '#c05621', glow: '#f6ad55', label: 'Minion' },
  demon: { ring: '#9b1c1c', glow: '#fc8181', label: 'Demon' },
};

function RoleGlyph({ role, color }: { role: BotcRoleId; color: string }) {
  switch (role) {
    case 'washerwoman':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 44 L28 60 H52 L56 44 Z" fill={color} fillOpacity="0.18" />
          <path d="M22 44 H58" />
          <circle cx="34" cy="34" r="4" />
          <circle cx="44" cy="30" r="3" />
          <circle cx="47" cy="37" r="2.5" />
        </g>
      );
    case 'librarian':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 30 C28 28 36 30 40 34 C44 30 52 28 58 30 V56 C52 54 44 56 40 60 C36 56 28 54 22 56 Z" fill={color} fillOpacity="0.16" />
          <line x1="40" y1="34" x2="40" y2="60" />
          <circle cx="33" cy="24" r="3.5" />
          <circle cx="47" cy="24" r="3.5" />
          <line x1="36.5" y1="24" x2="43.5" y2="24" />
        </g>
      );
    case 'investigator':
      return (
        <g stroke={color} strokeWidth="2.6" fill="none" strokeLinecap="round">
          <circle cx="36" cy="36" r="11" fill={color} fillOpacity="0.16" />
          <line x1="44" y1="44" x2="57" y2="57" strokeWidth="4" />
          <circle cx="36" cy="36" r="4" fill={color} />
        </g>
      );
    case 'chef':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M28 44 C22 42 22 30 30 30 C32 23 48 23 50 30 C58 30 58 42 52 44 V56 H28 Z" fill={color} fillOpacity="0.16" />
          <line x1="28" y1="50" x2="52" y2="50" />
        </g>
      );
    case 'empath':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M40 57 C40 57 23 45 23 33 C23 26 29 23 35 26 C38 28 40 31 40 31 C40 31 42 28 45 26 C51 23 57 26 57 33 C57 45 40 57 40 57 Z"
            fill={color}
            fillOpacity="0.22"
          />
          <circle cx="40" cy="39" r="3.5" fill={color} />
        </g>
      );
    case 'fortuneTeller':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round">
          <circle cx="40" cy="37" r="13" fill={color} fillOpacity="0.18" />
          <path d="M30 54 H50 L46 49 H34 Z" fill={color} fillOpacity="0.3" />
          <path d="M28 37 C33 30 47 30 52 37 C47 44 33 44 28 37 Z" />
          <circle cx="40" cy="37" r="3" fill={color} />
        </g>
      );
    case 'undertaker':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M33 22 H47 L53 34 L47 58 H33 L27 34 Z" fill={color} fillOpacity="0.18" />
          <line x1="40" y1="28" x2="40" y2="44" />
          <line x1="34" y1="34" x2="46" y2="34" />
        </g>
      );
    case 'monk':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="40" cy="40" r="16" strokeDasharray="3 3" />
          <path d="M40 24 L43 37 L56 40 L43 43 L40 56 L37 43 L24 40 L37 37 Z" fill={color} fillOpacity="0.22" />
        </g>
      );
    case 'ravenkeeper':
      return (
        <g stroke={color} strokeWidth="2.3" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 48 C26 34 36 25 48 26 L57 29 L49 33 C51 42 44 52 30 55 Z" fill={color} fillOpacity="0.22" />
          <circle cx="45" cy="30" r="1.8" fill={color} />
          <line x1="36" y1="53" x2="34" y2="60" />
          <line x1="42" y1="52" x2="42" y2="60" />
        </g>
      );
    case 'virgin':
      return (
        <g stroke={color} strokeWidth="2.3" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="40" cy="40" r="12" fill={color} fillOpacity="0.15" />
          <path d="M40 21 V28 M40 52 V59 M21 40 H28 M52 40 H59 M27 27 L32 32 M48 48 L53 53 M53 27 L48 32 M32 48 L27 53" />
          <circle cx="40" cy="40" r="4.5" fill={color} />
        </g>
      );
    case 'slayer':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 42 C32 26 48 26 56 42" />
          <line x1="24" y1="42" x2="56" y2="42" />
          <line x1="40" y1="55" x2="40" y2="21" strokeWidth="2.8" />
          <polyline points="34,27 40,20 46,27" fill={color} fillOpacity="0.3" />
        </g>
      );
    case 'soldier':
      return (
        <g stroke={color} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M40 21 L55 28 V41 C55 50 48 56 40 59 C32 56 25 50 25 41 V28 Z" fill={color} fillOpacity="0.2" />
          <line x1="40" y1="27" x2="40" y2="53" />
          <line x1="31" y1="38" x2="49" y2="38" />
        </g>
      );
    case 'mayor':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M26 28 L40 42 L54 28" />
          <circle cx="40" cy="48" r="8" fill={color} fillOpacity="0.22" />
          <path d="M40 43 L42 47 L46 47 L43 50 L44 54 L40 51 L36 54 L37 50 L34 47 L38 47 Z" fill={color} />
        </g>
      );
    case 'butler':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 56 V50 C24 38 31 32 40 32 C49 32 56 38 56 50 V56 Z" fill={color} fillOpacity="0.18" />
          <line x1="20" y1="56" x2="60" y2="56" />
          <circle cx="40" cy="27" r="3" fill={color} />
        </g>
      );
    case 'drunk':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="27" y="31" width="20" height="26" rx="2" fill={color} fillOpacity="0.18" />
          <path d="M47 36 H53 C55 36 56 38 56 41 C56 44 55 46 53 46 H47" />
          <path d="M25 31 C25 25 31 24 34 27 C37 23 44 24 45 28 C48 26 51 29 49 31 Z" fill={color} fillOpacity="0.3" />
        </g>
      );
    case 'recluse':
      return (
        <g stroke={color} strokeWidth="2.3" fill="none" strokeLinecap="round">
          <circle cx="40" cy="43" r="6" fill={color} fillOpacity="0.3" />
          <circle cx="40" cy="34" r="3.5" fill={color} />
          <path d="M34 39 L23 31 M34 43 L21 43 M34 47 L24 55 M46 39 L57 31 M46 43 L59 43 M46 47 L56 55" />
          <line x1="40" y1="20" x2="40" y2="30" strokeDasharray="2 2" />
        </g>
      );
    case 'saint':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round">
          <ellipse cx="40" cy="26" rx="13" ry="4.5" />
          <path d="M40 33 L43 42 L52 45 L43 48 L40 57 L37 48 L28 45 L37 42 Z" fill={color} fillOpacity="0.22" />
        </g>
      );
    case 'poisoner':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M35 23 H45 M37 23 V31 L27 48 C25 52 28 57 33 57 H47 C52 57 55 52 53 48 L43 31 V23" fill={color} fillOpacity="0.2" />
          <circle cx="36" cy="48" r="2" fill={color} />
          <circle cx="43" cy="51" r="1.6" fill={color} />
          <circle cx="41" cy="43" r="1.4" fill={color} />
        </g>
      );
    case 'spy':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 38 C28 31 52 31 58 38 C52 45 28 45 22 38 Z" fill={color} fillOpacity="0.2" />
          <circle cx="33" cy="38" r="3" fill={color} />
          <circle cx="47" cy="38" r="3" fill={color} />
          <path d="M40 24 L40 29 M30 26 L32 30 M50 26 L48 30" />
        </g>
      );
    case 'scarletWoman':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="40" cy="40" r="6" fill={color} fillOpacity="0.3" />
          <path d="M40 24 C46 24 50 30 46 35 C52 35 56 41 50 46 C50 52 44 56 40 50 C36 56 30 52 30 46 C24 41 28 35 34 35 C30 30 34 24 40 24 Z" fill={color} fillOpacity="0.16" />
        </g>
      );
    case 'baron':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="28" y="22" width="24" height="22" rx="2" fill={color} fillOpacity="0.2" />
          <line x1="22" y1="44" x2="58" y2="44" strokeWidth="3" />
          <circle cx="49" cy="52" r="4.5" />
          <line x1="49" y1="56.5" x2="49" y2="61" />
        </g>
      );
    case 'imp':
      return (
        <g stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M28 24 L33 36 L40 21 L47 36 L52 24 L50 51 L40 59 L30 51 Z" fill={color} fillOpacity="0.25" />
          <circle cx="35" cy="43" r="2" fill={color} />
          <circle cx="45" cy="43" r="2" fill={color} />
        </g>
      );
  }
}

export function RoleToken({
  role,
  size = 76,
  dead = false,
  hasGhostVote = false,
  onBlock = false,
}: {
  role: BotcRoleId;
  size?: number;
  dead?: boolean;
  hasGhostVote?: boolean;
  onBlock?: boolean;
}) {
  const id = useSvgIds();
  const spec = ROLES[role];
  const palette = TYPE_COLORS[spec.type];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      role="img"
      aria-label={spec.name}
      style={{ display: 'block', overflow: 'visible' }}
    >
      <defs>
        <radialGradient id={id('felt')} cx="45%" cy="38%" r="68%">
          <stop offset="0%" stopColor="#f7ebd2" />
          <stop offset="70%" stopColor="#dfcca4" />
          <stop offset="100%" stopColor="#b59b6d" />
        </radialGradient>
        <linearGradient id={id('brass')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff0b3" />
          <stop offset="50%" stopColor="#c79535" />
          <stop offset="100%" stopColor="#5e400e" />
        </linearGradient>
        <Vignette id={id('vig')} inner={0.55} opacity={0.45} />
        <SoftShadow id={id('shadow')} dy={2} blur={2.5} opacity={0.65} />
        <Glow id={id('glow')} color={palette.glow} blur={3.5} strength={0.85} />
      </defs>

      <g filter={id.url('shadow')}>
        <circle
          cx="40"
          cy="40"
          r="37"
          fill={id.url('felt')}
          stroke={onBlock ? '#e53e3e' : id.url('brass')}
          strokeWidth={onBlock ? 4 : 3}
        />
        <circle
          cx="40"
          cy="40"
          r="32.5"
          fill="none"
          stroke={palette.ring}
          strokeWidth="2.8"
          strokeDasharray="6 2.5"
        />
        {/* Leaf markers for First Night (left) and Other Nights (right) */}
        {spec.firstNight && (
          <circle cx="10" cy="40" r="3.4" fill="#38a169" stroke="#1a202c" strokeWidth="1" />
        )}
        {spec.otherNights && (
          <circle cx="70" cy="40" r="3.4" fill="#dd6b20" stroke="#1a202c" strokeWidth="1" />
        )}
        <RoleGlyph role={role} color={palette.ring} />
        <circle cx="40" cy="40" r="36" fill={id.url('vig')} pointerEvents="none" />
      </g>

      {/* Death Shroud overlay */}
      {dead && (
        <g>
          <path
            d="M22 4 L58 4 L52 34 L40 46 L28 34 Z"
            fill="#1a1625"
            fillOpacity="0.88"
            stroke="#718096"
            strokeWidth="1.5"
          />
          <path d="M35 16 L45 26 M45 16 L35 26" stroke="#e53e3e" strokeWidth="2.4" strokeLinecap="round" />
          {hasGhostVote && (
            <g transform="translate(58 58)">
              <circle cx="0" cy="0" r="10" fill="#e2e8f0" stroke="#2d3748" strokeWidth="2" />
              <circle cx="0" cy="0" r="5" fill="#63b3ed" />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}

export function TokenBack({ size = 76 }: { size?: number }) {
  const id = useSvgIds();
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden style={{ display: 'block' }}>
      <defs>
        <radialGradient id={id('velvet')} cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#321b47" />
          <stop offset="65%" stopColor="#190d26" />
          <stop offset="100%" stopColor="#0b0612" />
        </radialGradient>
        <linearGradient id={id('brass')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffe89e" />
          <stop offset="50%" stopColor="#c99636" />
          <stop offset="100%" stopColor="#634410" />
        </linearGradient>
      </defs>
      <circle cx="40" cy="40" r="37" fill={id.url('velvet')} stroke={id.url('brass')} strokeWidth="3" />
      <circle cx="40" cy="40" r="30" fill="none" stroke={id.url('brass')} strokeWidth="1.2" strokeDasharray="3 3" />
      {/* Clock hands emblem */}
      <circle cx="40" cy="40" r="4" fill={id.url('brass')} />
      <line x1="40" y1="40" x2="40" y2="17" stroke={id.url('brass')} strokeWidth="2.8" strokeLinecap="round" />
      <line x1="40" y1="40" x2="55" y2="46" stroke="#c53030" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function RoleTypeBadge({ role }: { role: BotcRoleId }): ReactNode {
  const spec = ROLES[role];
  const palette = TYPE_COLORS[spec.type];
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '1px 7px',
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        background: `${palette.ring}33`,
        border: `1px solid ${palette.ring}`,
        color: palette.glow,
      }}
    >
      {palette.label}
    </span>
  );
}

export function ClocktowerCrest({ size = 54 }: { size?: number }) {
  const id = useSvgIds();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={id('gold')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffe89e" />
          <stop offset="100%" stopColor="#9c6e1e" />
        </linearGradient>
        <radialGradient id={id('crimson')} cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#741313" />
          <stop offset="100%" stopColor="#1b091c" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill={id.url('crimson')} stroke={id.url('gold')} strokeWidth="2.5" />
      <circle cx="32" cy="32" r="23" fill="none" stroke={id.url('gold')} strokeWidth="1" strokeDasharray="2 3" />
      {/* Spire + Clock Hand */}
      <path d="M26 56 V28 L32 10 L38 28 V56 Z" fill="#120817" stroke={id.url('gold')} strokeWidth="1.8" />
      <circle cx="32" cy="33" r="7" fill="#f7ebd2" stroke={id.url('gold')} strokeWidth="1.6" />
      <line x1="32" y1="33" x2="32" y2="28" stroke="#1b091c" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="32" y1="33" x2="36" y2="35" stroke="#9b1c1c" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M32 40 C30 45 34 48 32 53" stroke="#e53e3e" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
