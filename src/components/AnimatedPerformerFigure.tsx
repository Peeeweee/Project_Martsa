import React from 'react';
import type { SectionCategory } from '../types/band';

interface Props {
  instrumentId: string;
  category: SectionCategory;
  color: string;
  size?: number;
}

/**
 * Expressive animated 2.5D marching performer SVG character tailored to each instrument/role.
 * Comes alive with marching bounce, waving silk flags, or spinning batons when its parent card is hovered!
 */
export const AnimatedPerformerFigure: React.FC<Props> = ({
  instrumentId,
  category,
  color,
  size = 64,
}) => {
  const isGuard = category === 'colorguard';
  const isMajorette = category === 'majorettes';
  const isCrew = category === 'props_crew';
  const isDM = category === 'leadership';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className="shrink-0 overflow-visible select-none"
    >
      {/* Soft Ground Shadow */}
      <ellipse cx="32" cy="57" rx="14" ry="4" fill="currentColor" opacity="0.14" />

      <g className="anim-march">
        {isGuard ? (
          <>
            {/* Color Guard Performer */}
            <line x1="29" y1="42" x2="27" y2="55" stroke="#d4a373" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="35" y1="42" x2="37" y2="55" stroke="#d4a373" strokeWidth="3.2" strokeLinecap="round" />
            {/* Performance Dress / Tunic */}
            <path d="M26 27 L38 27 L41 44 L23 44 Z" fill="#f8fafc" stroke="#18181b" strokeWidth="1.4" />
            <path d="M26.5 28 L37.5 28 L36 35 L28 35 Z" fill={color} />
            {/* Expressive Arms */}
            <line x1="26" y1="30" x2="17" y2="26" stroke="#d4a373" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="38" y1="30" x2="47" y2="25" stroke="#d4a373" strokeWidth="2.6" strokeLinecap="round" />
            {/* Head */}
            <circle cx="32" cy="21" r="4.6" fill="#e5b890" stroke="#18181b" strokeWidth="1.2" />

            {instrumentId === 'cg_rifle' ? (
              <line x1="12" y1="22" x2="52" y2="30" stroke="#18181b" strokeWidth="3" strokeLinecap="round" />
            ) : (
              /* Animated Waving Silk Flag */
              <g className="anim-flag">
                <line x1="22" y1="42" x2="16" y2="8" stroke="#18181b" strokeWidth="2.2" strokeLinecap="round" />
                <path
                  d="M16 9 Q7 6 2 13 L4 26 Q10 22 18 24 Z"
                  fill={color}
                  stroke="#18181b"
                  strokeWidth="1.2"
                />
                <circle cx="9.5" cy="16.5" r="2.6" fill="#ffffff" opacity="0.75" />
              </g>
            )}
          </>
        ) : isMajorette ? (
          <>
            {/* Majorette / Baton Twirler */}
            <line x1="29" y1="42" x2="28" y2="55" stroke="#d4a373" strokeWidth="3" strokeLinecap="round" />
            <line x1="35" y1="42" x2="36" y2="55" stroke="#d4a373" strokeWidth="3" strokeLinecap="round" />
            <path d="M26 27 L38 27 L40 43 L24 43 Z" fill={color} stroke="#18181b" strokeWidth="1.4" />
            <line x1="26" y1="30" x2="15" y2="30" stroke="#d4a373" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="38" y1="30" x2="48" y2="32" stroke="#d4a373" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="32" cy="21" r="4.5" fill="#e5b890" stroke="#18181b" strokeWidth="1.2" />
            {/* Spinning Silver Baton */}
            <g className="anim-baton">
              <line x1="41" y1="23" x2="55" y2="45" stroke="#e4e4e7" strokeWidth="2.8" strokeLinecap="round" />
              <circle cx="41" cy="23" r="2.2" fill="#18181b" />
              <circle cx="55" cy="45" r="2.2" fill="#18181b" />
            </g>
          </>
        ) : (
          <>
            {/* Uniformed Marching Musician / Drumline / Drum Major / Props Crew */}
            <line x1="28.5" y1="42" x2="28" y2="55" stroke="#18181b" strokeWidth="3.8" strokeLinecap="round" />
            <line x1="35.5" y1="42" x2="36" y2="55" stroke="#18181b" strokeWidth="3.8" strokeLinecap="round" />

            {/* Jacket */}
            <rect
              x="24.5"
              y="26"
              width="15"
              height="16.5"
              rx="3"
              fill={isCrew ? '#334155' : '#18181b'}
              stroke="#18181b"
              strokeWidth="1.2"
            />

            {isCrew ? (
              <>
                <rect x="26" y="28" width="12" height="12" rx="1.5" fill="#94a3b8" />
                <rect x="26" y="34" width="12" height="2.8" fill="#facc15" />
              </>
            ) : (
              <>
                <polygon points="27,27 37,27 35,39 29,39" fill="#ffffff" />
                <line x1="26" y1="27.5" x2="37.5" y2="39" stroke={color} strokeWidth="3" strokeLinecap="round" />
              </>
            )}

            {/* Head */}
            <circle cx="32" cy="21" r="4.4" fill="#e5b890" stroke="#18181b" strokeWidth="1.2" />

            {/* Shako Hat + Tall Plume */}
            {!isCrew && (
              <>
                <rect
                  x="27"
                  y="12.5"
                  width="10"
                  height="6"
                  rx="1.2"
                  fill={isDM ? '#ffffff' : '#18181b'}
                  stroke="#18181b"
                  strokeWidth="1.2"
                />
                <ellipse
                  cx="32"
                  cy="7.5"
                  rx="2.3"
                  ry="5"
                  fill={isDM ? '#38bdf8' : color}
                  stroke="#18181b"
                  strokeWidth="1"
                />
              </>
            )}

            {/* Instrument Gear */}
            {instrumentId === 'tuba' ? (
              <g>
                <circle cx="29" cy="24" r="9.5" stroke="#ffffff" strokeWidth="4" />
                <circle cx="29" cy="24" r="9.5" stroke="#18181b" strokeWidth="1.2" />
                <circle cx="29" cy="24" r="4.2" fill="#f59e0b" />
              </g>
            ) : category === 'brass' ? (
              <g>
                <line x1="33" y1="30" x2="49" y2="28" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
                <polygon points="48,24.5 54,28 48,31.5" fill="#fbbf24" stroke="#18181b" strokeWidth="1" />
              </g>
            ) : category === 'woodwinds' ? (
              instrumentId === 'flute' ? (
                <line x1="28" y1="27" x2="50" y2="25" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
              ) : (
                <path d="M35 28 Q43 35 38 40" stroke="#facc15" strokeWidth="3" strokeLinecap="round" fill="none" />
              )
            ) : category === 'percussion' ? (
              instrumentId === 'bass_drum' ? (
                <ellipse cx="36" cy="35" rx="7.5" ry="9" fill="#ffffff" stroke={color} strokeWidth="2.5" />
              ) : (
                <rect x="23" y="33" width="18" height="8.5" rx="2" fill="#ffffff" stroke={color} strokeWidth="2.2" />
              )
            ) : isDM ? (
              <g>
                <line x1="43" y1="11" x2="43" y2="48" stroke="#facc15" strokeWidth="2.6" strokeLinecap="round" />
                <circle cx="43" cy="10" r="3.4" fill="#fbbf24" stroke="#18181b" strokeWidth="1.1" />
              </g>
            ) : null}
          </>
        )}
      </g>
    </svg>
  );
};
