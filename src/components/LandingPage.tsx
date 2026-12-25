import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Play, Sun, Moon, Sparkles, Compass, Layers, Eye } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { UI_THEMES } from '../data/themes';
import { JiggyMartsaDrumIcon } from './JiggyIcons';
import { drawTimeline3DRealView } from '../utils/firstPerson3D';
import type { LightingMood } from '../three/BandScene3D';

interface LandingPageProps {
  onEnterRoster: () => void;
  onResumeStage: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterRoster,
  onResumeStage,
}) => {
  const {
    showName,
    performers,
    instruments,
    sets,
    venue,
    fieldTheme,
    uniformColors,
    uiTheme,
    toggleDarkLight,
  } = useBandStore();

  const isDark = UI_THEMES[uiTheme]?.isDark ?? false;
  const [mood, setMood] = useState<LightingMood>('golden');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instMap = useMemo(() => new Map(instruments.map((i) => [i.id, i])), [instruments]);

  // Live gently-orbiting 3D stadium hero preview (real Three.js band, zero static mockups!)
  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const loop = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(320, Math.round(rect.width));
        const h = Math.max(220, Math.round(rect.height));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const elapsed = (now - start) / 1000;
          const gentleOrbit = Math.sin(elapsed * 0.28) * 26;
          drawTimeline3DRealView(
            ctx,
            w,
            h,
            'front-press',
            performers,
            instMap,
            venue,
            fieldTheme,
            uniformColors,
            elapsed,
            120,
            true,
            mood,
            gentleOrbit
          );
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [performers, instMap, venue, fieldTheme, uniformColors, mood]);

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-y-auto overflow-x-hidden select-none"
      style={{ color: 'var(--text-primary)' }}
    >
      {/* Top Minimal Brand Header */}
      <header
        className="h-14 px-6 sm:px-10 flex items-center justify-between shrink-0 border-b"
        style={{ borderColor: 'var(--border-color)' }}
      >
        <div className="flex items-center gap-3">
          <div
            className="flex items-center gap-2 px-2.5 py-1 rounded-lg"
            style={{
              backgroundColor: 'var(--text-primary)',
              color: isDark ? '#090a0c' : '#ffffff',
            }}
          >
            <JiggyMartsaDrumIcon size={16} />
            <span className="font-display font-bold text-sm">Martsa!</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#E5482B]" />
          </div>
          <span
            className="hidden sm:inline font-mono-meta text-[10px] tracking-widest uppercase"
            style={{ color: 'var(--text-secondary)' }}
          >
            PRECISION FIELD STUDIO · V3
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleDarkLight}
            title={isDark ? 'Switch to Martsa Paper (Light)' : 'Switch to Obsidian Studio (Dark)'}
            className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-panel)' }}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={onEnterRoster}
            className="btn-tactile px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-color)',
              color: 'var(--accent-text)',
            }}
          >
            <span>Enter Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Asymmetric Editorial Hero */}
      <main className="flex-1 flex flex-col justify-center px-6 sm:px-10 py-8 max-w-7xl w-full mx-auto gap-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left: Brand Typography & Direct Studio Entry */}
          <div className="lg:col-span-5 space-y-6 spring-pop">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border font-mono-meta text-[10px] font-bold tracking-wider uppercase"
              style={{
                borderColor: 'var(--border-color)',
                backgroundColor: 'var(--bg-panel)',
                color: 'var(--text-secondary)',
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#E5482B]" />
              <span>Marching Band &amp; Drum &amp; Lyre Studio</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl xl:text-[56px] font-bold leading-[1.03] tracking-tight">
              Choreograph the field.{' '}
              <span style={{ color: 'var(--accent-color)' }}>Own every count.</span>
            </h1>

            <p
              className="text-sm sm:text-[15px] leading-relaxed max-w-md"
              style={{ color: 'var(--text-secondary)' }}
            >
              Sketch formations on a precision stadium grid, inspect BPM-synced 3D footwork in
              real time, and share offline QR Dot Books with every marcher.
            </p>

            {/* Primary CTA Cluster */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={onEnterRoster}
                className="btn-tactile px-5 py-3 rounded-xl text-sm font-bold flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-color)',
                  color: 'var(--accent-text)',
                }}
              >
                <span>Enter Studio</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {sets.length > 0 && (
                <button
                  onClick={onResumeStage}
                  className="btn-tactile px-4 py-3 rounded-xl text-sm font-semibold border flex items-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Play className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="max-w-[170px] truncate">Resume &ldquo;{showName}&rdquo;</span>
                </button>
              )}
            </div>

            {/* Monospace Technical Specs Strip */}
            <div
              className="pt-4 border-t flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono-meta text-[10px] uppercase tracking-wider"
              style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
            >
              <span>{performers.length} Players Ready</span>
              <span>·</span>
              <span>{sets.length} {sets.length === 1 ? 'Set' : 'Sets'}</span>
              <span>·</span>
              <span>3D Real View</span>
              <span>·</span>
              <span>100% Offline PWA</span>
            </div>
          </div>

          {/* Right: Live Orbiting 3D Stadium Viewport */}
          <div className="lg:col-span-7 spring-pop">
            <div
              className="relative rounded-2xl overflow-hidden border shadow-2xl aspect-[16/10]"
              style={{
                borderColor: 'var(--border-color)',
                backgroundColor: '#090d16',
              }}
            >
              <canvas ref={canvasRef} className="w-full h-full block" />

              {/* Top-Left Live Signal Badge */}
              <div className="glass-panel absolute top-3 left-3 px-2.5 py-1 rounded-lg flex items-center gap-2 font-mono-meta text-[10px] font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>LIVE 3D STAGE · {performers.length} MARCHERS</span>
              </div>

              {/* Top-Right Interactive Lighting Mood Switcher */}
              <div className="glass-panel absolute top-3 right-3 p-0.5 rounded-lg flex items-center gap-0.5 font-mono-meta text-[10px]">
                {(
                  [
                    { id: 'golden', label: 'Golden' },
                    { id: 'midday', label: 'Midday' },
                    { id: 'night', label: 'Night' },
                  ] as Array<{ id: LightingMood; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setMood(m.id)}
                    className="px-2 py-0.5 rounded-md font-bold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: mood === m.id ? 'var(--accent-color)' : 'transparent',
                      color: mood === m.id ? '#ffffff' : 'var(--text-primary)',
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Bottom Caption */}
              <div className="glass-panel absolute bottom-3 left-3 right-3 px-3 py-2 rounded-xl flex items-center justify-between text-[11px]">
                <span className="font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#E5482B]" />
                  <span>Active Show: {showName}</span>
                </span>
                <span className="font-mono-meta text-[10px] opacity-70">
                  Press Ctrl+K anytime inside studio
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 3-Column Hairline Capability Strip */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 border-t"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div
            className="p-4 rounded-xl border space-y-1.5"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
          >
            <div className="flex items-center gap-2 font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--accent-color)' }}>
              <Layers className="w-3.5 h-3.5" />
              <span>01 · Roster &amp; Front Pit</span>
            </div>
            <div className="font-display font-bold text-sm">Brass, Winds, Guard &amp; PH DLC Pit</div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Configure Bell Lyres, Bombos, Majorettes, and stationary Marimba / Table Lyre pit layouts in seconds.
            </p>
          </div>

          <div
            className="p-4 rounded-xl border space-y-1.5"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
          >
            <div className="flex items-center gap-2 font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--accent-color)' }}>
              <Compass className="w-3.5 h-3.5" />
              <span>02 · Precision Stage</span>
            </div>
            <div className="font-display font-bold text-sm">Snap Grid, Snake &amp; Step Heatmap</div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Catch sprints with the live Step-Size Heatmap, isolate sections with Solo Spotlight, and fly with ⌘K.
            </p>
          </div>

          <div
            className="p-4 rounded-xl border space-y-1.5"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
          >
            <div className="flex items-center gap-2 font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--accent-color)' }}>
              <Eye className="w-3.5 h-3.5" />
              <span>03 · 3D Real View &amp; POV</span>
            </div>
            <div className="font-display font-bold text-sm">Quad Camera &amp; QR Dot Books</div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Rehearse in Golden Hour 3D Real View and hand every student their personal Eye-Level POV &amp; printable Dot Book.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
