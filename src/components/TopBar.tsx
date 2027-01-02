import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Moon, Sun, SlidersHorizontal, X, HelpCircle, Download, Save, ShieldAlert, Check, Command, ChevronDown } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import {
  JiggyBandShieldIcon,
  JiggyDrillBinderIcon,
  JiggyMartsaDrumIcon,
  JiggySaveFloppyIcon,
} from './JiggyIcons';
import { CommandPalette } from './CommandPalette';
import { buildSharedShowPayload } from '../utils/shareDrill';
import { getStoredCloudUser, logUsageEvent, syncPrivateDrillToCloud } from '../utils/cloudVault';
import { martsaGuard } from '../utils/martsaGuard';

const DrillsManagerModal = lazy(() =>
  import('./DrillsManagerModal').then((m) => ({ default: m.DrillsManagerModal }))
);
import { MiniFieldPreview } from './MiniFieldPreview';
import { MiniUniformPreview } from './MiniUniformPreview';
import {
  DEFAULT_VENUES,
  FIELD_THEMES,
  UI_THEMES,
  UNIFORM_PRESETS,
  VENUE_LABELS,
} from '../data/themes';
import type { FieldThemeId, StudioStep, UIThemeId, VenueType } from '../types/band';

const SHOWDOWN_STEPS: Array<{ id: StudioStep; num: string; label: string }> = [
  { id: 'roster', num: '01', label: 'Roster' },
  { id: 'stage', num: '02', label: 'Stage' },
  { id: 'timeline', num: '03', label: 'Timeline' },
  { id: 'pov', num: '04', label: 'Player POV' },
];

const PARADE_STEPS: Array<{ id: StudioStep; num: string; label: string }> = [
  { id: 'roster', num: '01', label: 'Parade Corps' },
  { id: 'stage', num: '02', label: 'Parade Route' },
  { id: 'timeline', num: '03', label: 'Street Sim' },
  { id: 'pov', num: '04', label: 'Marcher Spot' },
];

export const TopBar: React.FC<{
  onReturnHome?: () => void;
  onStartNewDrill?: () => void;
}> = ({ onReturnHome, onStartNewDrill }) => {
  const {
    activeStep,
    setActiveStep,
    drillMode,
    studioComplexity,
    setStudioComplexity,
    showName,
    bandName,
    activeDrillId,
    activeDrillPurpose,
    performers,
    props,
    sets,
    savedDrills,
    saveCurrentDrillToLibrary,
    venue,
    setVenueType,
    setCustomVenueSize,
    updateVenueMarkers,
    updateVenueExtraSpace,
    updateVenueTarp,
    uniformColors,
    setUniformColors,
    uiTheme,
    setUITheme,
    toggleDarkLight,
    schoolColors,
    setSchoolColors,
    fieldTheme,
    setFieldTheme,
  } = useBandStore();

  const [showSettings, setShowSettings] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showDrillsModal, setShowDrillsModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);
  const [showLeaveStageWarn, setShowLeaveStageWarn] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [saveCopyName, setSaveCopyName] = useState('');
  const [installPromptEvent, setInstallPromptEvent] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null>(null);
  const isDark = UI_THEMES[uiTheme]?.isDark ?? false;
  const markers = venue.markers ?? DEFAULT_VENUES[venue.type].markers;

  // Global Ctrl+K / Cmd+K shortcut to open the Martsa! Command Palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Listen for browser's PWA "Install App" prompt (Android, Chrome, Edge, Desktop)
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
        }
      );
    };
    const installedHandler = () => setInstallPromptEvent(null);
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installedHandler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, []);

  const handleInstallPWA = async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    const choice = await installPromptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPromptEvent(null);
    }
  };

  return (
    <>
      <header
        className="h-12 px-4 sm:px-5 flex items-center justify-between gap-2 shrink-0 select-none border-b"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-color)',
        }}
      >
        {/* Left: Bold Martsa!™ Trademark + Emphasized Band Identity + Drill Switcher + Save */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => (onReturnHome ? onReturnHome() : setActiveStep('stage'))}
            title="Return to Martsa! Home"
            className="group flex items-center gap-2 pr-2 py-0.5 rounded-lg cursor-pointer transition-opacity hover:opacity-85 shrink-0"
            style={{ color: 'var(--text-primary)' }}
          >
            <span className="w-7 h-7 rounded-lg bg-[#E5482B] text-white flex items-center justify-center shadow-xs group-hover:rotate-[-5deg] transition-transform">
              <JiggyMartsaDrumIcon size={17} />
            </span>
            <span className="font-display font-extrabold tracking-tight text-[15px] leading-none flex items-start">
              <span>Martsa!</span>
              <sup className="text-[8px] font-mono-meta font-bold text-[#E5482B] ml-0.5 mt-0.5">™</sup>
            </span>
          </button>

          {bandName && (
            <button
              onClick={() => setActiveStep('roster')}
              title={`${bandName} — Marching Band Identity`}
              className="group hidden md:inline-flex items-center gap-2 pl-2.5 pr-2 py-1 border-l-2 border-[#E5482B] cursor-pointer transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06] min-w-0 max-w-[150px] lg:max-w-[195px] xl:max-w-[240px]"
              style={{ color: 'var(--text-primary)' }}
            >
              <JiggyBandShieldIcon size={16} className="shrink-0" />
              <span className="font-display text-[13px] font-extrabold tracking-wide uppercase truncate">
                {bandName}
              </span>
            </button>
          )}

          <span className="text-xs opacity-25 font-light select-none">/</span>

          {/* Clear Mode Signal Pill (clicking opens Step 00 · Band Drill Details to change mode cleanly!) */}
          <button
            type="button"
            onClick={() => (onStartNewDrill ? onStartNewDrill() : setActiveStep('roster'))}
            title={
              drillMode === 'parade'
                ? 'Street Parade Mode — click to open Step 00 Drill Details'
                : 'Showdown Mode — click to open Step 00 Drill Details'
            }
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-mono-meta text-[9.5px] font-extrabold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
            style={{
              backgroundColor: drillMode === 'parade' ? 'rgba(245, 158, 11, 0.16)' : 'var(--bg-card)',
              borderColor: drillMode === 'parade' ? '#d97706' : 'var(--border-color)',
              color: drillMode === 'parade' ? '#d97706' : 'var(--text-secondary)',
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: drillMode === 'parade' ? '#f59e0b' : '#E5482B' }}
            />
            <span>{drillMode === 'parade' ? 'Parade' : 'Showdown'}</span>
          </button>

          <button
            onClick={() => setShowDrillsModal(true)}
            title={`Active Drill: "${showName}" — Click to switch, create, archive, or delete drills`}
            className="group flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-semibold cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.07] min-w-0 max-w-[180px] transition-colors"
            style={{ color: 'var(--text-primary)' }}
          >
            <JiggyDrillBinderIcon size={15} className="shrink-0" />
            <span className="truncate">{showName || 'Drills'}</span>
            <ChevronDown className="w-3 h-3 opacity-45 shrink-0" />
          </button>

          <button
            onClick={() => {
              setSaveCopyName(`${showName} (Copy)`);
              setShowSaveConfirm(true);
            }}
            title={`Save "${showName}"`}
            className="ml-0.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer hover:opacity-85 shrink-0 transition-colors"
            style={{
              backgroundColor: saveToast ? '#0e9f6e' : 'var(--bg-card)',
              borderColor: saveToast ? '#0e9f6e' : 'var(--border-color)',
              color: saveToast ? '#ffffff' : 'var(--text-primary)',
            }}
          >
            {saveToast ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <JiggySaveFloppyIcon size={14} className="shrink-0" />
            )}
            <span className="hidden sm:inline">{saveToast || 'Save'}</span>
          </button>
        </div>

        {/* Center: Fixed Minimalist Segmented Studio Track (zero scrollbar, crisp single-row alignment!) */}
        <nav
          className="flex items-center gap-0.5 p-0.5 rounded-xl border shrink-0"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: drillMode === 'parade' ? 'rgba(217,119,6,0.45)' : 'var(--border-color)',
          }}
        >
          {(drillMode === 'parade' ? PARADE_STEPS : SHOWDOWN_STEPS).map((step) => {
            const active = activeStep === step.id;
            const modeAccent = drillMode === 'parade' ? '#d97706' : 'var(--accent-color)';
            return (
              <button
                key={step.id}
                onClick={() => {
                  if (activeStep === 'stage' && step.id === 'roster') {
                    setShowLeaveStageWarn(true);
                    return;
                  }
                  setActiveStep(step.id);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                style={{
                  backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  boxShadow: active ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                }}
              >
                <span
                  className="font-mono-meta text-[10px]"
                  style={{ color: active ? modeAccent : 'inherit', opacity: active ? 1 : 0.65 }}
                >
                  {step.num}
                </span>
                <span>{step.label}</span>
                {step.id === 'timeline' && sets.length > 0 && (
                  <span
                    className="font-mono-meta text-[10px] px-1 rounded"
                    style={{
                      backgroundColor: active ? 'var(--bg-card)' : 'transparent',
                      opacity: 0.7,
                    }}
                  >
                    {sets.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Simple/Pro Mode + ⌘K Command Palette + Venue & Theme + Theme Toggle + Help */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="hidden lg:inline-flex items-center p-0.5 rounded-lg border font-mono-meta text-[9.5px] font-extrabold uppercase"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            title="Switch between Simple Mode (calm beginner workflow) and Pro Mode (full director & broadcast controls)"
          >
            {(
              [
                { id: 'simple', label: 'Simple' },
                { id: 'pro', label: 'Pro' },
              ] as const
            ).map((m) => {
              const active = studioComplexity === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setStudioComplexity(m.id)}
                  className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setShowCommandPalette(true)}
            title="Open Martsa! Command Palette (Ctrl+K)"
            className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono-meta border cursor-pointer hover:opacity-85 transition-colors"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-secondary)',
            }}
          >
            <Command className="w-3 h-3" />
            <span>K</span>
          </button>

          {installPromptEvent && (
            <button
              onClick={handleInstallPWA}
              title="Install Martsa! as an Offline App on your device"
              className="flex items-center justify-center w-7 h-7 rounded-lg border cursor-pointer hover:opacity-85 transition-colors"
              style={{
                backgroundColor: 'transparent',
                borderColor: '#0e9f6e',
                color: '#0e9f6e',
              }}
              aria-label="Install Offline App"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={() => setShowSettings(true)}
            aria-label="Studio Preferences"
            title="Studio Preferences — Venue, Simple/Pro Mode, Theme & Factory Reset"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors hover:opacity-85"
            style={{
              backgroundColor: 'transparent',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Venue</span>
          </button>

          <button
            onClick={toggleDarkLight}
            title={isDark ? 'Switch to Martsa Paper (Light)' : 'Switch to Obsidian Studio (Dark)'}
            className="flex items-center justify-center w-7 h-7 rounded-lg border cursor-pointer transition-colors hover:opacity-85"
            style={{
              backgroundColor: 'transparent',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
            aria-label="Toggle Theme"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => setShowGuide(true)}
            title="15-Second Quick Guide"
            className="flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold border cursor-pointer transition-colors hover:opacity-85"
            style={{
              backgroundColor: 'transparent',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
            aria-label="Quick Guide"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <CommandPalette open={showCommandPalette} onClose={() => setShowCommandPalette(false)} />

      {/* 15-Second Quick Guide Modal */}
      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border-2 shadow-2xl overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              boxShadow: '6px 8px 0px 0px var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div>
                <div className="font-mono-meta text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
                  15-SECOND QUICK GUIDE
                </div>
                <h2 className="font-extrabold text-base">How Martsa! Works</h2>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs leading-relaxed">
              <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                <div className="font-extrabold text-sm mb-0.5">01 · Roster — Build Your Band</div>
                Pick a starter size or dial in exact counts for Brass, Woodwinds, Percussion, Color Guard, Majorettes, Props Crew, and Stage Props.
              </div>
              <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                <div className="font-extrabold text-sm mb-0.5">02 · Stage — Active-Set Choreography</div>
                Whatever Set is highlighted at the bottom (<strong>Set 1 · Opening</strong>, <strong>Set 2</strong>...) auto-saves every move! Click <strong>+ Add Set 2</strong>, move players (or right-click to assign Actions &amp; <strong>Systematic 90°</strong>), and hit <strong>▶</strong> to preview the transition!
              </div>
              <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                <div className="font-extrabold text-sm mb-0.5">03 · Timeline &amp; 04 · Player POV</div>
                Stitch all Sets with music &amp; timers in Timeline, then let every student tap their avatar in Player POV to see their exact spot &amp; next to-dos!
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clean Venue & Theme Modal */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border-2 shadow-2xl overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div>
                <div className="font-mono-meta text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
                  STUDIO PREFERENCES
                </div>
                <h2 className="font-bold text-base">Venue, Surface &amp; Theme</h2>
              </div>
              <button
                onClick={() => setShowSettings(false)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Studio Complexity Mode (Always accessible on narrow/tablet screens too!) */}
              <div
                className="p-3 rounded-xl border flex items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <div>
                  <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                    00 · Studio Workspace Mode
                  </div>
                  <div className="text-[11px] font-semibold mt-0.5">
                    {studioComplexity === 'simple'
                      ? 'Simple Mode — Calm beginner workflow (hides advanced pro toggles)'
                      : 'Pro Mode — All director, broadcast & acoustic controls unlocked'}
                  </div>
                </div>
                <div
                  className="inline-flex items-center p-0.5 rounded-lg border font-mono-meta text-[10px] font-extrabold uppercase shrink-0"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  {(
                    [
                      { id: 'simple', label: 'Simple' },
                      { id: 'pro', label: 'Pro' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setStudioComplexity(m.id)}
                      className="px-2.5 py-1 rounded-md cursor-pointer transition-colors"
                      style={{
                        backgroundColor: studioComplexity === m.id ? 'var(--accent-color)' : 'transparent',
                        color: studioComplexity === m.id ? 'var(--accent-text)' : 'var(--text-secondary)',
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Venue Type */}
              <div>
                <h3 className="font-mono-meta text-[11px] uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
                  01 · Venue Layout
                </h3>
                <div
                  className="p-3.5 rounded-2xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <MiniFieldPreview
                    venue={venue}
                    fieldTheme={fieldTheme}
                    height={120}
                    label={`VENUE · ${VENUE_LABELS[venue.type]} (${venue.width} × ${venue.height} ${venue.unitLabel})`}
                  />
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(VENUE_LABELS) as VenueType[]).map((vType) => {
                      const active = venue.type === vType;
                      return (
                        <button
                          key={vType}
                          onClick={() => setVenueType(vType)}
                          className="px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                            color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                            borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                          }}
                        >
                          {VENUE_LABELS[vType]}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setVenueType('stage');
                        setCustomVenueSize(60, 44, 'steps');
                        setFieldTheme('street-asphalt');
                        updateVenueExtraSpace({ front: 12, back: 6, left: 4, right: 4 });
                        updateVenueMarkers({
                          markerStyle: 'cone',
                          markerElementColor: '#f97316',
                          centerMarkerStyle: 'tall-cone',
                          centerMarkerColor: '#f97316',
                          showNumbers: true,
                          showCenterMark: true,
                        });
                      }}
                      title="Open-air Philippine Competition Plaza Court (60×44 steps, concrete surface, orange front traffic cones & Front Pit!)"
                      className="px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer"
                      style={{
                        backgroundColor: 'rgba(249, 115, 22, 0.14)',
                        color: '#ea580c',
                        borderColor: 'rgba(249, 115, 22, 0.45)',
                      }}
                    >
                      ★ PH Plaza Court
                    </button>
                  </div>

                {venue.type === 'custom' && (
                  <div className="mt-3 grid grid-cols-3 gap-2.5 p-3 rounded-2xl border" style={{ borderColor: 'var(--border-color)' }}>
                    <label className="text-xs">
                      <span className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Width</span>
                      <input
                        type="number"
                        min={20}
                        max={300}
                        value={venue.width}
                        onChange={(e) => setCustomVenueSize(Number(e.target.value), venue.height, venue.unitLabel)}
                        className="w-full px-2.5 py-1 rounded-lg border bg-transparent"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                    </label>
                    <label className="text-xs">
                      <span className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Depth</span>
                      <input
                        type="number"
                        min={20}
                        max={200}
                        value={venue.height}
                        onChange={(e) => setCustomVenueSize(venue.width, Number(e.target.value), venue.unitLabel)}
                        className="w-full px-2.5 py-1 rounded-lg border bg-transparent"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                    </label>
                    <label className="text-xs">
                      <span className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Unit</span>
                      <select
                        value={venue.unitLabel}
                        onChange={(e) => setCustomVenueSize(venue.width, venue.height, e.target.value)}
                        className="w-full px-2 py-1 rounded-lg border"
                        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                      >
                        <option value="steps">Steps</option>
                        <option value="yds">Yards</option>
                        <option value="ft">Feet</option>
                        <option value="m">Meters</option>
                      </select>
                    </label>
                  </div>
                )}

                {/* Extra Competition Stage Space (Front Pit, Back Backdrop & Side Wings!) */}
                {(() => {
                  const extra = venue.extraSpace ?? { front: 0, back: 0, left: 0, right: 0 };
                  return (
                    <div
                      className="mt-3 p-3.5 rounded-2xl border space-y-2.5"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <div className="text-xs font-extrabold">
                            Extra Competition Space (Front Pit, Backdrops &amp; Wings)
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            Extend the floor outside the markers for stationary Marimba/Table Lyre, large Backdrops, or prop entry.
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => updateVenueExtraSpace({ front: 0, back: 0, left: 0, right: 0 })}
                            className="px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer hover:opacity-80"
                            style={{ borderColor: 'var(--border-color)' }}
                          >
                            None
                          </button>
                          <button
                            onClick={() => updateVenueExtraSpace({ front: 12, back: 12, left: 0, right: 0 })}
                            className="px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/35"
                          >
                            Pit + Backdrop
                          </button>
                          <button
                            onClick={() => updateVenueExtraSpace({ front: 14, back: 16, left: 10, right: 10 })}
                            className="px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35"
                          >
                            Full Arena
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 pt-1.5">
                        {/* Front Pit Space */}
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                        >
                          <div>
                            <div className="text-xs font-bold">Front Pit (Outside 0)</div>
                            <div className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                              Stationary Marimba, Table Lyre &amp; Glockenspiel zone
                            </div>
                          </div>
                          <div
                            className="flex items-center p-0.5 rounded-xl border gap-0.5"
                            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                          >
                            {[0, 8, 14, 20].map((val) => {
                              const active = extra.front === val;
                              return (
                                <button
                                  key={val}
                                  onClick={() => updateVenueExtraSpace({ front: val })}
                                  className="px-2.5 py-1 rounded-lg font-mono-meta text-[11px] font-bold cursor-pointer transition-colors"
                                  style={{
                                    backgroundColor: active ? 'var(--accent-color)' : 'transparent',
                                    color: active ? '#ffffff' : 'var(--text-primary)',
                                  }}
                                >
                                  {val === 0 ? 'Off' : `+${val}`}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Back Backdrop Space */}
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                        >
                          <div>
                            <div className="text-xs font-bold">Back Backdrop Space</div>
                            <div className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                              Staging zone behind the back sideline for props &amp; drumsets
                            </div>
                          </div>
                          <div
                            className="flex items-center p-0.5 rounded-xl border gap-0.5"
                            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                          >
                            {[0, 8, 16, 24].map((val) => {
                              const active = extra.back === val;
                              return (
                                <button
                                  key={val}
                                  onClick={() => updateVenueExtraSpace({ back: val })}
                                  className="px-2.5 py-1 rounded-lg font-mono-meta text-[11px] font-bold cursor-pointer transition-colors"
                                  style={{
                                    backgroundColor: active ? 'var(--accent-color)' : 'transparent',
                                    color: active ? '#ffffff' : 'var(--text-primary)',
                                  }}
                                >
                                  {val === 0 ? 'Off' : `+${val}`}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Left & Right Wings */}
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                        >
                          <div>
                            <div className="text-xs font-bold">Side Wings (Left &amp; Right)</div>
                            <div className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                              Extra staging wings outside left &amp; right sidelines
                            </div>
                          </div>
                          <div
                            className="flex items-center p-0.5 rounded-xl border gap-0.5"
                            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                          >
                            {[0, 8, 14, 20].map((val) => {
                              const active = extra.left === val && extra.right === val;
                              return (
                                <button
                                  key={val}
                                  onClick={() => updateVenueExtraSpace({ left: val, right: val })}
                                  className="px-2.5 py-1 rounded-lg font-mono-meta text-[11px] font-bold cursor-pointer transition-colors"
                                  style={{
                                    backgroundColor: active ? 'var(--accent-color)' : 'transparent',
                                    color: active ? '#ffffff' : 'var(--text-primary)',
                                  }}
                                >
                                  {val === 0 ? 'Off' : `+${val}`}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Custom Floor Tarp / School Court Logo Upload (OpenMarch / Pyware Indoor style!) */}
                <div
                  className="mt-3 p-3.5 rounded-2xl border space-y-2"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="text-xs font-extrabold">
                        Custom Floor Tarp / School Court Logo
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        Overlay your real indoor tarp design or school gym logo right onto the field.
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <label
                        className="px-3 py-1 rounded-full border text-[11px] font-bold cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--bg-panel)',
                          borderColor: 'var(--border-strong)',
                        }}
                      >
                        <span>{venue.tarpImageUrl ? 'Replace Image' : '+ Upload Tarp / Logo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                updateVenueTarp({
                                  tarpImageUrl: reader.result,
                                  tarpOpacity: venue.tarpOpacity ?? 0.55,
                                });
                              }
                            };
                            reader.readAsDataURL(file);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {venue.tarpImageUrl && (
                        <button
                          onClick={() => updateVenueTarp({ tarpImageUrl: undefined })}
                          className="px-2.5 py-1 rounded-full border text-[11px] font-bold text-rose-500 border-rose-500/40 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  {venue.tarpImageUrl && (
                    <label className="flex items-center gap-3 text-[11px] pt-1">
                      <span className="font-bold shrink-0" style={{ color: 'var(--text-secondary)' }}>
                        Tarp Opacity ({Math.round((venue.tarpOpacity ?? 0.55) * 100)}%)
                      </span>
                      <input
                        type="range"
                        min={0.15}
                        max={1}
                        step={0.05}
                        value={venue.tarpOpacity ?? 0.55}
                        onChange={(e) => updateVenueTarp({ tarpOpacity: Number(e.target.value) })}
                        className="flex-1 accent-sky-500 cursor-pointer"
                      />
                    </label>
                  )}
                </div>
                </div>
              </div>

              {/* Field & Court Markers (Clean, Beginner-Friendly Layout!) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-mono-meta text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                    02 · Court &amp; Field Markers
                  </h3>
                  <button
                    onClick={() =>
                      updateVenueMarkers({
                        ...DEFAULT_VENUES[venue.type].markers,
                        frontMarkerMax: 50,
                        sideMarkerMax: 45,
                        sideMarkerStep: 5,
                      })
                    }
                    className="px-2.5 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer hover:opacity-80"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    ↺ Reset Markers
                  </button>
                </div>

                <div
                  className="p-3.5 rounded-2xl border space-y-3.5"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  {/* Live 2.5D Preview right inside the 02 Markers card (scrolls naturally!) */}
                  <MiniFieldPreview
                    venue={venue}
                    fieldTheme={fieldTheme}
                    height={140}
                    label={`LIVE PREVIEW · ${VENUE_LABELS[venue.type]} · ${FIELD_THEMES[fieldTheme]?.name ?? ''}`}
                  />

                  {/* 1. Simple On/Off Marker Layer Toggles */}
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['showNumbers', 'Front Numbers'],
                        ['showMidMarkers', 'Mid-Markers (15/25/35/45)'],
                        ['showSideMarkers', 'Side Markers'],
                        ['showGrid', 'Grid Lines'],
                        ['showHashes', 'Hash Marks'],
                        ['showCenterMark', 'Center Mark'],
                      ] as const
                    ).map(([key, label]) => {
                      const on = markers[key] ?? false;
                      return (
                        <button
                          key={key}
                          onClick={() => updateVenueMarkers({ [key]: !on })}
                          className="px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer"
                          style={{
                            backgroundColor: on ? 'var(--accent-color)' : 'var(--bg-panel)',
                            color: on ? 'var(--accent-text)' : 'var(--text-secondary)',
                            borderColor: on ? 'var(--accent-color)' : 'var(--border-color)',
                          }}
                        >
                          {on ? '✓ ' : ''}{label}
                        </button>
                      );
                    })}
                  </div>

                  {/* 2. Front Marker Max (shown when Front Numbers or Mid-Markers is ON) */}
                  {(markers.showNumbers || markers.showMidMarkers) && (
                    <div className="space-y-1.5 pt-2.5 border-t text-xs" style={{ borderColor: 'var(--border-color)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                          Front Marker Max (Center)
                        </span>
                        <span className="font-mono-meta text-[10px] font-bold text-emerald-500">
                          10 · 20 … {markers.frontMarkerMax ?? 50} … 20 · 10
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[30, 40, 50, 60, 80, 100].map((val) => {
                          const active = (markers.frontMarkerMax ?? 50) === val;
                          return (
                            <button
                              key={val}
                              onClick={() =>
                                updateVenueMarkers({
                                  frontMarkerMax: val,
                                  markerCount: Math.max(1, Math.min(21, Math.round(val / 10) * 2 - 1)),
                                })
                              }
                              className="px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                              style={{
                                backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                                color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                                borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                              }}
                            >
                              {val}
                            </button>
                          );
                        })}
                        <input
                          type="number"
                          min={20}
                          max={100}
                          step={10}
                          value={markers.frontMarkerMax ?? 50}
                          onChange={(e) => {
                            const val = Math.max(20, Math.min(100, Number(e.target.value) || 50));
                            updateVenueMarkers({
                              frontMarkerMax: val,
                              markerCount: Math.max(1, Math.min(21, Math.round(val / 10) * 2 - 1)),
                            });
                          }}
                          className="w-16 px-2 py-1 rounded-full border bg-transparent text-xs font-bold text-center ml-auto"
                          style={{ borderColor: 'var(--border-color)' }}
                        />
                      </div>

                      {/* Front Marker Placement relative to 0 Sideline */}
                      <div className="pt-1.5 space-y-1">
                        <span className="text-[10px] font-bold block" style={{ color: 'var(--text-secondary)' }}>
                          Front Marker Placement (Relative to 0 Sideline)
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              ['inside', 'Inside Field'],
                              ['on-zero', 'On 0 Line'],
                              ['outside', 'Outside 0 Line'],
                            ] as const
                          ).map(([posId, posLabel]) => {
                            const active = (markers.frontMarkerPosition ?? 'inside') === posId;
                            return (
                              <button
                                key={posId}
                                onClick={() => updateVenueMarkers({ frontMarkerPosition: posId })}
                                className="py-1 px-2 rounded-full border text-[11px] font-bold cursor-pointer"
                                style={{
                                  backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                                  color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                                  borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                                }}
                              >
                                {posLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 3. Side Marker Max (shown when Side Markers is ON) */}
                  {markers.showSideMarkers && (
                    <div className="space-y-1.5 pt-2.5 border-t text-xs" style={{ borderColor: 'var(--border-color)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                          Side Marker Max (Steps by 5)
                        </span>
                        <span className="font-mono-meta text-[10px] font-bold text-sky-500">
                          {markers.sideMarkerMax ?? 45} · {Math.max(0, (markers.sideMarkerMax ?? 45) - 5)} · {Math.max(0, (markers.sideMarkerMax ?? 45) - 10)} · {Math.max(0, (markers.sideMarkerMax ?? 45) - 15)} … 0
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[30, 45, 60, 80, 100].map((val) => {
                          const active = (markers.sideMarkerMax ?? 45) === val;
                          return (
                            <button
                              key={val}
                              onClick={() =>
                                updateVenueMarkers({ sideMarkerMax: val, sideMarkerStep: 5 })
                              }
                              className="px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                              style={{
                                backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                                color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                                borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                              }}
                            >
                              {val}
                            </button>
                          );
                        })}
                        <input
                          type="number"
                          min={15}
                          max={100}
                          step={5}
                          value={markers.sideMarkerMax ?? 45}
                          onChange={(e) =>
                            updateVenueMarkers({
                              sideMarkerMax: Math.max(15, Math.min(100, Number(e.target.value) || 45)),
                              sideMarkerStep: 5,
                            })
                          }
                          className="w-16 px-2 py-1 rounded-full border bg-transparent text-xs font-bold text-center ml-auto"
                          style={{ borderColor: 'var(--border-color)' }}
                        />
                      </div>
                    </div>
                  )}

                  {/* 4. Mid-Marker Color (shown when Mid-Markers is ON) */}
                  {markers.showMidMarkers && (
                    <label
                      className="flex items-center justify-between gap-2 pt-2.5 border-t text-xs"
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                        Mid-Marker Color (15/25/35/45)
                      </span>
                      <input
                        type="color"
                        value={markers.midMarkerColor || '#facc15'}
                        onChange={(e) => updateVenueMarkers({ midMarkerColor: e.target.value })}
                        className="w-16 h-6 rounded-lg cursor-pointer bg-transparent border p-0.5"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                    </label>
                  )}

                  {/* 5. Physical 2.5D Field Marker Element Style & Color (Yard Tent, Disc Cone, Pylon, or Painted!) */}
                  <div className="pt-2.5 border-t space-y-2" style={{ borderColor: 'var(--border-color)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                        Sideline Marker Element (Click any marker on Stage to inspect alignment!)
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'painted', label: 'Painted' },
                          { id: 'tent', label: 'Yard Tent' },
                          { id: 'cone', label: 'Disc Cone' },
                          { id: 'pylon', label: 'Pylon' },
                        ] as const
                      ).map((opt) => {
                        const active = (markers.markerStyle ?? 'painted') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() =>
                              updateVenueMarkers({
                                markerStyle: opt.id,
                                markerElementColor:
                                  markers.markerElementColor ||
                                  (opt.id === 'tent'
                                    ? '#111827'
                                    : opt.id === 'cone'
                                      ? '#facc15'
                                      : '#f97316'),
                              })
                            }
                            className="px-2 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                              color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                              borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {(markers.markerStyle ?? 'painted') !== 'painted' && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                          Marker Color
                        </span>
                        <div className="flex items-center gap-1.5">
                          {[
                            { c: '#111827', name: 'Classic Black' },
                            { c: '#facc15', name: 'Yellow' },
                            { c: '#f97316', name: 'Orange' },
                            { c: '#2563eb', name: 'Blue' },
                            { c: '#ec4899', name: 'Pink' },
                            { c: '#ffffff', name: 'White' },
                          ].map((sw) => (
                            <button
                              key={sw.c}
                              title={sw.name}
                              onClick={() => updateVenueMarkers({ markerElementColor: sw.c })}
                              className="w-5 h-5 rounded-full border-2 cursor-pointer"
                              style={{
                                backgroundColor: sw.c,
                                borderColor:
                                  (markers.markerElementColor || '#111827').toLowerCase() === sw.c
                                    ? '#10b981'
                                    : 'rgba(128,128,128,0.45)',
                              }}
                            />
                          ))}
                          <input
                            type="color"
                            value={markers.markerElementColor || '#111827'}
                            onChange={(e) =>
                              updateVenueMarkers({ markerElementColor: e.target.value })
                            }
                            className="w-7 h-5 rounded cursor-pointer bg-transparent border p-0.5"
                            style={{ borderColor: 'var(--border-color)' }}
                          />
                        </div>
                      </div>
                    )}

                    {/* 6. Distinct Center Marker (50 / Midline Tall Traffic Cone!) */}
                    <div className="pt-2.5 mt-1 border-t space-y-2" style={{ borderColor: 'var(--border-color)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                          Center Marker (50 / Midline — Distinguish Band Center!)
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {(
                          [
                            { id: 'tall-cone', label: 'Tall Cone' },
                            { id: 'tent', label: 'Tent' },
                            { id: 'cone', label: 'Disc Cone' },
                            { id: 'pylon', label: 'Pylon' },
                            { id: 'same', label: 'Same' },
                          ] as const
                        ).map((opt) => {
                          const active = (markers.centerMarkerStyle ?? 'tall-cone') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              onClick={() => updateVenueMarkers({ centerMarkerStyle: opt.id })}
                              className="px-1.5 py-1.5 rounded-xl text-[10px] font-bold border cursor-pointer transition-colors"
                              style={{
                                backgroundColor: active ? '#f97316' : 'var(--bg-panel)',
                                color: active ? '#ffffff' : 'var(--text-primary)',
                                borderColor: active ? '#ea580c' : 'var(--border-color)',
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {(markers.centerMarkerStyle ?? 'tall-cone') !== 'same' && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                            Center Cone Color
                          </span>
                          <div className="flex items-center gap-1.5">
                            {[
                              { c: '#f97316', name: 'High-Vis Orange' },
                              { c: '#16a34a', name: 'Neon Green' },
                              { c: '#facc15', name: 'Bright Yellow' },
                              { c: '#d946ef', name: 'Magenta Pink' },
                              { c: '#ef4444', name: 'Red' },
                              { c: '#06b6d4', name: 'Cyan' },
                            ].map((sw) => (
                              <button
                                key={sw.c}
                                title={sw.name}
                                onClick={() => updateVenueMarkers({ centerMarkerColor: sw.c })}
                                className="w-5 h-5 rounded-full border-2 cursor-pointer"
                                style={{
                                  backgroundColor: sw.c,
                                  borderColor:
                                    (markers.centerMarkerColor || '#f97316').toLowerCase() === sw.c
                                      ? '#ffffff'
                                      : 'rgba(128,128,128,0.45)',
                                }}
                              />
                            ))}
                            <input
                              type="color"
                              value={markers.centerMarkerColor || '#f97316'}
                              onChange={(e) =>
                                updateVenueMarkers({ centerMarkerColor: e.target.value })
                              }
                              className="w-7 h-5 rounded cursor-pointer bg-transparent border p-0.5"
                              style={{ borderColor: 'var(--border-color)' }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Uniform Color Customizer */}
              <div>
                <h3 className="font-mono-meta text-[11px] uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
                  03 · Band Uniform &amp; Flag Colors
                </h3>
                <div
                  className="p-3.5 rounded-2xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  {/* Live 2.5D Marching Band Uniform & Flag Preview */}
                  <MiniUniformPreview uniformColors={uniformColors} fieldTheme={fieldTheme} />

                  <div className="flex flex-wrap gap-1.5">
                    {UNIFORM_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        onClick={() =>
                          setUniformColors({
                            jacket: preset.jacket,
                            trousers: preset.trousers,
                            bib: preset.bib,
                            plume: preset.plume,
                            flag: preset.flag,
                          })
                        }
                        className="px-2.5 py-1 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-panel)',
                          borderColor: 'var(--border-color)',
                        }}
                      >
                        <span className="w-2.5 h-2.5 rounded-full border" style={{ backgroundColor: preset.jacket }} />
                        <span className="w-2.5 h-2.5 rounded-full border" style={{ backgroundColor: preset.plume }} />
                        <span>{preset.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-5 gap-2 text-center text-[10px] font-semibold">
                    {(
                      [
                        ['jacket', 'Jacket'],
                        ['trousers', 'Pants'],
                        ['bib', 'Bib'],
                        ['plume', 'Plume'],
                        ['flag', 'Flags'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex flex-col items-center gap-1 cursor-pointer">
                        <input
                          type="color"
                          value={uniformColors[key]}
                          onChange={(e) => setUniformColors({ [key]: e.target.value })}
                          className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                        />
                        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Field Surface */}
              <div>
                <h3 className="font-mono-meta text-[11px] uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
                  04 · Field Surface
                </h3>
                <div
                  className="p-3.5 rounded-2xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <MiniFieldPreview
                    venue={venue}
                    fieldTheme={fieldTheme}
                    height={118}
                    label={`SURFACE · ${FIELD_THEMES[fieldTheme]?.name ?? ''}`}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(Object.keys(FIELD_THEMES) as FieldThemeId[]).map((id) => {
                      const f = FIELD_THEMES[id];
                      const active = fieldTheme === id;
                      return (
                        <button
                          key={id}
                          onClick={() => setFieldTheme(id)}
                          className="p-2.5 rounded-2xl border flex items-center gap-2 text-left cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-panel)',
                            borderColor: active ? 'var(--border-strong)' : 'var(--border-color)',
                            borderWidth: active ? 2 : 1,
                          }}
                        >
                          <span
                            className="w-5 h-5 rounded-full border shrink-0"
                            style={{ backgroundColor: f.surface, borderColor: f.lineMajor }}
                          />
                          <span className="text-xs font-medium">{f.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* App Theme */}
              <div>
                <h3 className="font-mono-meta text-[11px] uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
                  05 · Studio Theme
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(UI_THEMES) as UIThemeId[]).map((id) => {
                    const t = UI_THEMES[id];
                    const active = uiTheme === id;
                    return (
                      <button
                        key={id}
                        onClick={() => setUITheme(id)}
                        className="p-3 rounded-2xl border text-left cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: active ? 'var(--border-strong)' : 'var(--border-color)',
                          borderWidth: active ? 2 : 1,
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-3.5 h-3.5 rounded-full border" style={{ backgroundColor: t.bgApp, borderColor: t.border }} />
                          <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: id === 'custom-school' ? schoolColors.primary : t.accent }} />
                          <span className="text-xs font-semibold">{t.name}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {uiTheme === 'custom-school' && (
                  <div className="mt-3 p-3 rounded-2xl border flex items-center justify-between" style={{ borderColor: 'var(--border-color)' }}>
                    <span className="text-xs font-medium">School Brand Color</span>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-xs">
                        <span>Primary</span>
                        <input
                          type="color"
                          value={schoolColors.primary}
                          onChange={(e) => setSchoolColors({ primary: e.target.value })}
                          className="w-7 h-7 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-xs">
                        <span>Accent</span>
                        <input
                          type="color"
                          value={schoolColors.accent}
                          onChange={(e) => setSchoolColors({ accent: e.target.value })}
                          className="w-7 h-7 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* 06 · Factory Reset / Wipe All Local Data */}
              <div className="pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <h3 className="font-mono-meta text-[11px] uppercase tracking-wider mb-2 text-rose-500 font-bold">
                  06 · Local Storage &amp; Reset
                </h3>
                <div
                  className="p-3.5 rounded-xl border border-l-[3px] flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderLeftColor: '#E5482B',
                  }}
                >
                  <div>
                    <div className="text-xs font-extrabold">Factory Reset (Wipe All Local Data)</div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      Clears all locally saved drills, custom moves, and preferences to start 100% fresh.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await martsaGuard.confirm({
                        tag: 'FACTORY RESET · DANGER',
                        title: 'Wipe all local Martsa! data?',
                        description:
                          'This permanently deletes all locally saved drills, practice check-ins, and custom studio preferences in this browser and reloads Martsa! to a brand-new state. Cloud-synced drills stay safe in Supabase.',
                        confirmLabel: 'Yes, Wipe & Reload',
                        cancelLabel: 'Cancel',
                        tone: 'danger',
                      });
                      if (!ok) return;
                      try {
                        window.localStorage.clear();
                        window.sessionStorage.clear();
                      } catch {
                        // ignore storage restrictions
                      }
                      window.location.href = `${window.location.origin}${window.location.pathname}`;
                    }}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold border border-rose-500 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white cursor-pointer shrink-0 transition-colors"
                  >
                    Wipe Data
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Leaving 02 Stage -> 01 Roster Warning UI Card Notifier */}
      {showLeaveStageWarn && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
          onClick={() => setShowLeaveStageWarn(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border-2 p-6 shadow-2xl space-y-4"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: '#f59e0b',
              boxShadow: '6px 6px 0px 0px #f59e0b',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-500 shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-amber-500">
                    BEFORE GOING TO 01 ROSTER
                  </div>
                  <h3 className="text-base font-extrabold">
                    Save Your Stage Progress First?
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setShowLeaveStageWarn(false)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className="p-3.5 rounded-2xl border text-xs leading-relaxed space-y-1.5"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-secondary)',
              }}
            >
              <p>
                You are leaving <strong style={{ color: 'var(--text-primary)' }}>02 Stage</strong> for{' '}
                <strong style={{ color: 'var(--text-primary)' }}>&ldquo;{showName}&rdquo;</strong> ({performers.length} Players · {sets.length} Sets).
              </p>
              <p>
                Any unsaved stage updates should be saved to your Drills Library before editing your Roster, since adding or removing instruments can affect your Sets.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                onClick={() => {
                  saveCurrentDrillToLibrary(false);
                  setShowLeaveStageWarn(false);
                  setSaveToast('Saved!');
                  setTimeout(() => setSaveToast(null), 1800);
                  setActiveStep('roster');
                }}
                className="btn-tactile w-full py-2.5 px-4 rounded-2xl border-2 bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ borderColor: '#065f46' }}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save &ldquo;{showName}&rdquo; &amp; Go to 01 Roster</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setShowLeaveStageWarn(false)}
                  className="py-2 px-3 rounded-2xl border text-xs font-bold cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  Stay on 02 Stage
                </button>
                <button
                  onClick={() => {
                    setShowLeaveStageWarn(false);
                    setActiveStep('roster');
                  }}
                  className="py-2 px-3 rounded-2xl border text-xs font-bold text-amber-600 dark:text-amber-400 border-amber-500/40 hover:bg-amber-500/10 cursor-pointer"
                >
                  Go Without Saving
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Secured Save Confirmation UI Card (Prevents accidentally overwriting the wrong Drill file!) */}
      {showSaveConfirm && (() => {
        const existingTarget = savedDrills.find((d) => d.id === activeDrillId);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
            onClick={() => setShowSaveConfirm(false)}
          >
            <div
              className="w-full max-w-md rounded-3xl border-2 p-6 shadow-2xl space-y-4"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: '#f59e0b',
                boxShadow: '6px 6px 0px 0px #f59e0b',
                color: 'var(--text-primary)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-500 shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-amber-500">
                      SECURED SAVE CONFIRMATION
                    </div>
                    <h3 className="text-base font-extrabold">
                      Verify Drill File Before Saving
                    </h3>
                  </div>
                </div>
                <button
                  onClick={() => setShowSaveConfirm(false)}
                  className="p-1.5 rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Exact File Summary so user cannot possibly mistake which drill is being saved */}
              <div
                className="p-3.5 rounded-2xl border space-y-1.5 text-xs"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span style={{ color: 'var(--text-secondary)' }}>Target File:</span>
                  <strong className="text-sm truncate">{showName}</strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span style={{ color: 'var(--text-secondary)' }}>Purpose / Venue:</span>
                  <span className="font-bold capitalize">
                    {activeDrillPurpose} · {VENUE_LABELS[venue.type]}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span style={{ color: 'var(--text-secondary)' }}>Contents:</span>
                  <span className="font-mono-meta font-bold">
                    {performers.length} Players · {sets.length} Sets · {props.length} Props
                  </span>
                </div>
                {existingTarget && (
                  <p className="pt-1.5 mt-1 border-t text-[11px] font-semibold text-amber-600 dark:text-amber-400" style={{ borderColor: 'var(--border-color)' }}>
                    ⚠ This will overwrite the saved version of &ldquo;{existingTarget.name}&rdquo;. If you want to keep the old version safe, save as a New Copy below.
                  </p>
                )}
              </div>

              {/* Option B: Save as New Backup Copy */}
              <div className="space-y-1.5">
                <span className="font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--text-secondary)' }}>
                  Or Save as a Separate New Copy:
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={saveCopyName}
                    onChange={(e) => setSaveCopyName(e.target.value)}
                    placeholder="New drill copy name..."
                    className="flex-1 px-3 py-1.5 rounded-xl border text-xs font-bold outline-none"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                    }}
                  />
                  <button
                    onClick={() => {
                      saveCurrentDrillToLibrary(true, saveCopyName.trim() || `${showName} (Copy)`);
                      setShowSaveConfirm(false);
                      setSaveToast('Saved Copy!');
                      setTimeout(() => setSaveToast(null), 2000);
                    }}
                    className="px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer hover:opacity-85 shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    Save Copy
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  onClick={() => setShowSaveConfirm(false)}
                  className="px-4 py-2 rounded-full border text-xs font-bold cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    saveCurrentDrillToLibrary(false);
                    setShowSaveConfirm(false);
                    const user = getStoredCloudUser();
                    if (user) {
                      const state = useBandStore.getState();
                      const payload = buildSharedShowPayload({
                        showName: state.showName,
                        venue: state.venue,
                        fieldTheme: state.fieldTheme,
                        uniformColors: state.uniformColors,
                        instruments: state.instruments,
                        performers: state.performers,
                        props: state.props,
                        sets: state.sets,
                      });
                      syncPrivateDrillToCloud({
                        user,
                        localDrillId: state.activeDrillId,
                        bandName: state.bandName,
                        showName: state.showName,
                        purpose: state.activeDrillPurpose || 'competition',
                        payload,
                        isShared: false,
                      }).then((res) => {
                        if (res.ok) {
                          logUsageEvent(user, 'sync_drill', {
                            showName: state.showName,
                            bandName: state.bandName,
                            performers: state.performers.length,
                            sets: state.sets.length,
                          });
                        }
                      });
                      setSaveToast('Saved & Synced!');
                    } else {
                      setSaveToast('Saved!');
                    }
                    setTimeout(() => setSaveToast(null), 2200);
                  }}
                  className="btn-tactile px-4 py-2 rounded-full text-xs font-extrabold border bg-emerald-500 text-white cursor-pointer flex items-center gap-1.5"
                  style={{ borderColor: '#065f46' }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Confirm Save to &ldquo;{showName}&rdquo;</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Band Drills Library Manager (New / Load / Archive / Delete with Warning Cards) */}
      {showDrillsModal && (
        <Suspense fallback={null}>
          <DrillsManagerModal
            open={showDrillsModal}
            onClose={() => setShowDrillsModal(false)}
            onStartNewDrill={onStartNewDrill}
          />
        </Suspense>
      )}
    </>
  );
};
