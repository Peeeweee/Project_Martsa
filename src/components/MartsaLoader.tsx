import React from 'react';
import { JiggyMartsaDrumIcon } from './JiggyIcons';

interface MartsaLoaderProps {
  visible: boolean;
  label?: string;
  bandName?: string;
}

/**
 * Custom Martsa! Kinetic Formation Loader
 * Inspired by open-source SVG/CSS motion craft (jh3y/whirl, shubhamjain/svg-spinners, loadingio/loading.css),
 * tailored specifically for marching band choreography:
 * 9 band dots rhythmically march between Block -> V-Wedge -> Diamond in sync with a 4-beat cadence bar!
 */
export const MartsaLoader: React.FC<MartsaLoaderProps> = ({
  visible,
  label = 'TUNING MARTSA STUDIO',
  bandName,
}) => {
  return (
    <div
      aria-hidden={!visible}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center transition-all duration-300 ${
        visible
          ? 'opacity-100 pointer-events-auto scale-100'
          : 'opacity-0 pointer-events-none scale-[1.015]'
      }`}
      style={{
        backgroundColor: 'var(--bg-app)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Subtle Stadium Yard-Line Grid Backdrop */}
      <div
        className="absolute inset-0 pointer-events-none opacity-45"
        style={{
          backgroundImage:
            'linear-gradient(to right, var(--border-color) 1px, transparent 1px), linear-gradient(to bottom, var(--border-color) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative z-10 flex flex-col items-center gap-6 px-6 text-center">
        {/* Kinetic 9-Dot Marching Formation Morph (SVG + CSS Choreography) */}
        <div
          className="relative w-32 h-24 rounded-3xl border flex items-center justify-center shadow-xl overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-strong)',
          }}
        >
          {/* Mini Yard Line Accent */}
          <div
            className="absolute inset-y-2 left-1/2 w-[1.5px] -translate-x-1/2 opacity-20"
            style={{ backgroundColor: 'var(--accent-color)' }}
          />
          <svg
            viewBox="0 0 120 84"
            className="w-28 h-20 overflow-visible"
            aria-label="Martsa formation loading animation"
          >
            {/* Expanding Sonar Ring */}
            <circle
              cx="60"
              cy="42"
              r="18"
              fill="none"
              stroke="#E5482B"
              strokeWidth="1.5"
              className="martsa-loader-ring"
            />
            {/* 9 Marching Dots snapping smoothly through Formation Morphs */}
            {[
              { id: 'd1', cls: 'martsa-dot-1', fill: '#E5482B' },
              { id: 'd2', cls: 'martsa-dot-2', fill: '#f59e0b' },
              { id: 'd3', cls: 'martsa-dot-3', fill: '#E5482B' },
              { id: 'd4', cls: 'martsa-dot-4', fill: '#0ea5e9' },
              { id: 'd5', cls: 'martsa-dot-5', fill: '#10b981' },
              { id: 'd6', cls: 'martsa-dot-6', fill: '#0ea5e9' },
              { id: 'd7', cls: 'martsa-dot-7', fill: '#f59e0b' },
              { id: 'd8', cls: 'martsa-dot-8', fill: '#E5482B' },
              { id: 'd9', cls: 'martsa-dot-9', fill: '#f59e0b' },
            ].map((dot) => (
              <circle
                key={dot.id}
                cx="60"
                cy="42"
                r="4.2"
                fill={dot.fill}
                className={dot.cls}
              />
            ))}
          </svg>
        </div>

        {/* Branded Martsa! Emblem + Band Crest */}
        <div className="space-y-2 flex flex-col items-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-zinc-950 text-white shadow-md">
            <JiggyMartsaDrumIcon size={18} />
            <span className="font-display font-bold tracking-tight text-base">Martsa!</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#E5482B] animate-pulse" />
          </div>

          {bandName && (
            <div className="band-crest-text font-display text-sm sm:text-base font-extrabold tracking-tight">
              {bandName}
            </div>
          )}

          {/* 4-Beat Marching Cadence Counter (1 · 2 · 3 · 4) */}
          <div className="flex items-center gap-2 pt-1">
            {[0, 1, 2, 3].map((beat) => (
              <span
                key={beat}
                className="martsa-cadence-beat w-2 h-2 rounded-full"
                style={{
                  animationDelay: `${beat * 140}ms`,
                  backgroundColor: beat === 0 ? '#E5482B' : 'var(--text-secondary)',
                }}
              />
            ))}
          </div>

          <div
            className="font-mono-meta text-[10px] font-bold uppercase tracking-[0.22em]"
            style={{ color: 'var(--text-secondary)' }}
          >
            {label}
          </div>
        </div>

        {/* Sleek Sweeping Progress Rail */}
        <div
          className="w-44 h-1 rounded-full overflow-hidden"
          style={{ backgroundColor: 'var(--border-color)' }}
        >
          <div className="martsa-loader-bar h-full rounded-full bg-[#E5482B]" />
        </div>
      </div>
    </div>
  );
};
