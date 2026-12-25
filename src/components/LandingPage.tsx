import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Play, Sun, Moon } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { UI_THEMES } from '../data/themes';
import { JiggyMartsaDrumIcon } from './JiggyIcons';
import { drawTimeline3DRealView } from '../utils/firstPerson3D';
import type { LightingMood } from '../three/BandScene3D';

interface LandingPageProps {
  onEnterRoster: () => void;
  onResumeStage: () => void;
}

const SHOW_PURPOSES = ['Practice', 'Competition', 'Parade', 'Halftime'] as const;

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterRoster,
  onResumeStage,
}) => {
  const {
    showName,
    setShowName,
    savedDrills,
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
  const [draftTitle, setDraftTitle] = useState<string>(showName || '');
  const [purpose, setPurpose] = useState<string>('Competition');
  const [isEntering, setIsEntering] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instMap = useMemo(() => new Map(instruments.map((i) => [i.id, i])), [instruments]);

  // Interactive 3D mouse-parallax + drag-to-orbit camera
  const orbitRef = useRef({
    yaw: -14,
    targetYaw: -14,
    dragging: false,
    startX: 0,
    startYaw: -14,
    autoPhase: 0,
  });

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const loop = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(320, Math.round(rect.width));
        const h = Math.max(240, Math.round(rect.height));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const elapsed = (now - start) / 1000;
          const orb = orbitRef.current;
          if (!orb.dragging) {
            orb.autoPhase += 0.004;
          }
          const desiredYaw = orb.targetYaw + Math.sin(orb.autoPhase) * 8;
          orb.yaw += (desiredYaw - orb.yaw) * 0.08;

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
            orb.yaw
          );
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [performers, instMap, venue, fieldTheme, uniformColors, mood]);

  const hasExistingProgress = savedDrills.length > 0 || sets.length > 1;

  const triggerCinematicEnter = (fn: () => void) => {
    const cleaned = draftTitle.trim();
    if (cleaned) {
      setShowName(cleaned);
    }
    setIsEntering(true);
    setTimeout(() => fn(), 260);
  };

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden select-none transition-all duration-300 ${
        isEntering ? 'scale-[1.03] opacity-0' : 'scale-100 opacity-100'
      }`}
      style={{ color: 'var(--text-primary)' }}
    >
      {/* FULL-BLEED INTERACTIVE 3D STADIUM BACKGROUND */}
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          orbitRef.current.dragging = true;
          orbitRef.current.startX = e.clientX;
          orbitRef.current.startYaw = orbitRef.current.targetYaw;
        }}
        onPointerMove={(e) => {
          if (orbitRef.current.dragging) {
            const dx = e.clientX - orbitRef.current.startX;
            orbitRef.current.targetYaw = orbitRef.current.startYaw + dx * 0.28;
          } else {
            const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 14;
            orbitRef.current.targetYaw = -12 + nx;
          }
        }}
        onPointerUp={() => {
          orbitRef.current.dragging = false;
        }}
        onPointerLeave={() => {
          orbitRef.current.dragging = false;
        }}
        className="absolute inset-0 w-full h-full block cursor-grab active:cursor-grabbing"
      />

      {/* Soft Editorial Scrim */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(105deg, rgba(11,13,18,0.82) 0%, rgba(11,13,18,0.48) 42%, rgba(11,13,18,0.10) 74%, rgba(11,13,18,0.32) 100%)',
        }}
      />

      {/* TOP FLOATING CHROME */}
      <header className="relative z-20 h-16 px-6 sm:px-10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/95 text-[#111113] shadow-lg">
            <JiggyMartsaDrumIcon size={17} />
            <span className="font-display font-bold text-sm tracking-tight">Martsa!</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#E5482B]" />
          </div>
          <span className="hidden sm:inline font-mono-meta text-[10px] tracking-[0.22em] uppercase text-white/75">
            FIELD CHOREOGRAPHY STUDIO
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="glass-panel p-0.5 rounded-xl flex items-center gap-0.5 font-mono-meta text-[10px]">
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
                className="px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-all"
                style={{
                  backgroundColor: mood === m.id ? '#E5482B' : 'transparent',
                  color: mood === m.id ? '#ffffff' : 'var(--text-primary)',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            onClick={toggleDarkLight}
            title={isDark ? 'Switch to Light Paper' : 'Switch to Obsidian Dark'}
            className="glass-panel w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer hover:scale-105 transition-transform"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* MAIN CLEAN NEWBIE-FRIENDLY ENTRANCE CARD */}
      <main className="relative z-20 h-[calc(100vh-128px)] px-6 sm:px-10 flex items-center">
        <div className="w-full max-w-md space-y-5 spring-pop">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 font-mono-meta text-[10px] font-bold tracking-[0.18em] uppercase text-amber-300/95">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>3D MARCHING BAND &amp; DRUM &amp; LYRE STUDIO</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-bold leading-[1.02] tracking-tight text-white">
              Own every count.{' '}
              <span className="text-[#FF6B4A]">Move as one.</span>
            </h1>
          </div>

          {/* Clean Frosted Start Card */}
          <div
            className="glass-panel rounded-2xl p-5 space-y-4 shadow-2xl"
            style={{ color: 'var(--text-primary)' }}
          >
            <label className="block space-y-1.5">
              <span
                className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)' }}
              >
                Name Your Show or Band Drill
              </span>
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') triggerCinematicEnter(onEnterRoster);
                }}
                placeholder="e.g., Fiesta Parade 2026, Halftime Show..."
                className="w-full px-3.5 py-2.5 rounded-xl border text-xs font-semibold outline-none transition-colors focus:border-[#E5482B]"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>

            {/* Beginner-Friendly Purpose Picker */}
            <div className="space-y-1.5">
              <span
                className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)' }}
              >
                What is this drill for?
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {SHOW_PURPOSES.map((item) => {
                  const active = purpose === item;
                  return (
                    <button
                      key={item}
                      onClick={() => setPurpose(item)}
                      className="py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-all"
                      style={{
                        backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-card)',
                        color: active ? '#ffffff' : 'var(--text-secondary)',
                        borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                      }}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Start CTA */}
            <div className="space-y-2 pt-1">
              <button
                onClick={() => triggerCinematicEnter(onEnterRoster)}
                className="btn-tactile w-full py-3 px-4 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: '#E5482B',
                  color: '#ffffff',
                }}
              >
                <span>Start Designing</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {hasExistingProgress && (
                <button
                  onClick={() => triggerCinematicEnter(onResumeStage)}
                  className="w-full py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Play className="w-3 h-3 text-emerald-500" />
                  <span className="truncate">Resume &ldquo;{showName}&rdquo; on Stage</span>
                </button>
              )}
            </div>

            <div
              className="pt-2.5 border-t flex items-center justify-between font-mono-meta text-[10px]"
              style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
            >
              <span>No account needed</span>
              <span>100% Offline Ready</span>
            </div>
          </div>
        </div>
      </main>

      {/* Clean bottom spacer */}
      <div className="h-8" />
    </div>
  );
};
