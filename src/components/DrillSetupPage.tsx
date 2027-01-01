import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  Sparkles,
  Sun,
  Moon,
  Grid3X3,
  Upload,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { martsaGuard } from '../utils/martsaGuard';
import { DEFAULT_VENUES, UI_THEMES, VENUE_LABELS } from '../data/themes';
import { JiggyDrillBinderIcon, JiggyMartsaDrumIcon } from './JiggyIcons';
import { drawTimeline3DRealView } from '../utils/firstPerson3D';
import {
  decryptMartsaJson,
  isEncryptedMartsaEnvelope,
} from '../utils/securityGuard';
import type { SharedShowPayload } from '../utils/shareDrill';
import type { LightingMood } from '../three/BandScene3D';
import type { DrillPurpose, ParadeOrderPreset, ParadeStreetWidth, VenueType } from '../types/band';
import { PARADE_STREET_DIMENSIONS } from '../utils/paradeFormations';

interface DrillSetupPageProps {
  onBack: () => void;
  onContinueToRoster: () => void;
}

const PURPOSES: Array<{ id: DrillPurpose; label: string; dot: string }> = [
  { id: 'competition', label: 'Competition', dot: '#ef4444' },
  { id: 'parade', label: 'Fiesta / Street Parade', dot: '#f59e0b' },
  { id: 'practice', label: 'Practice / Fundamentals', dot: '#06b6d4' },
  { id: 'halftime', label: 'Halftime / Field Demo', dot: '#10b981' },
  { id: 'exhibition', label: 'Exhibition / Event', dot: '#a855f7' },
  { id: 'draft', label: 'Draft / Idea Sketch', dot: '#64748b' },
];

type MarkerPresetId = 'ph-dual' | 'standard' | 'court' | 'blank';

const MARKER_PRESETS: Array<{
  id: MarkerPresetId;
  title: string;
  desc: string;
}> = [
  { id: 'ph-dual', title: 'PH Dual-Color', desc: '10–50 + 15/25/35/45 + Side 0–45' },
  { id: 'standard', title: 'Standard Yard', desc: '10–50 yard lines only' },
  { id: 'court', title: 'Court / Side Grid', desc: 'Side 0–45 + clean grid' },
  { id: 'blank', title: 'Blank / Minimal', desc: 'No numbers, pure stage' },
];

const VENUE_TYPES: VenueType[] = ['football', 'parade', 'gym', 'stage'];

export const DrillSetupPage: React.FC<DrillSetupPageProps> = ({
  onBack,
  onContinueToRoster,
}) => {
  const {
    showName,
    bandName,
    setBandName,
    drillMode,
    setDrillMode,
    paradeConfig,
    updateParadeConfig,
    activeDrillId,
    activeDrillPurpose,
    activeDrillVenueName,
    savedDrills,
    loadDrillFromLibrary,
    loadSharedShowPayload,
    saveCurrentDrillToLibrary,
    updateActiveDrillMeta,
    venue,
    setVenueType,
    updateVenueMarkers,
    performers,
    instruments,
    fieldTheme,
    uniformColors,
    uiTheme,
    toggleDarkLight,
  } = useBandStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  // Strictly filter saved drills by active mode so Showdown (Persis) NEVER leaks into Street Parade!
  const activeSavedDrills = useMemo(
    () =>
      savedDrills.filter(
        (d) =>
          !d.archived &&
          (d.drillMode ?? (d.venue?.type === 'parade' ? 'parade' : 'showdown')) === drillMode
      ),
    [savedDrills, drillMode]
  );

  const handleImportDrillFile = (file: File) => {
    setImportError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        let parsedRaw: unknown = JSON.parse(String(reader.result));
        if (isEncryptedMartsaEnvelope(parsedRaw)) {
          const pw = await martsaGuard.prompt({
            tag: 'UNLOCK ENCRYPTED DRILL',
            title: 'Password Required',
            description: 'This .martsa.json drill is AES-256 password-protected. Enter the password to unlock it.',
            placeholder: 'Enter drill password',
            inputType: 'password',
            tone: 'warning',
            confirmLabel: 'Unlock & Open',
          });
          if (!pw) return;
          try {
            parsedRaw = JSON.parse(await decryptMartsaJson(parsedRaw, pw.trim()));
          } catch {
            setImportError('Wrong password — could not unlock that .martsa file.');
            return;
          }
        }
        const parsed = parsedRaw as SharedShowPayload;
        if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.performers)) {
          setImportError('Invalid file — please select a valid .martsa.json drill file.');
          return;
        }
        loadSharedShowPayload(parsed);
        saveCurrentDrillToLibrary(true, parsed.showName || 'Imported Drill');
        setIsLeaving(true);
        setTimeout(() => onContinueToRoster(), 180);
      } catch {
        setImportError('Could not read file — make sure it is a .martsa.json drill file.');
      }
    };
    reader.readAsText(file);
  };

  const isDark = UI_THEMES[uiTheme]?.isDark ?? false;
  const isBlankDefaultTitle =
    !showName ||
    showName === 'Untitled Band Drill' ||
    showName === 'New Band Drill' ||
    showName === 'Untitled Street Parade';
  const [title, setTitle] = useState(isBlankDefaultTitle ? '' : showName);
  const [prevShowName, setPrevShowName] = useState(showName);
  if (showName !== prevShowName) {
    setPrevShowName(showName);
    const blank =
      !showName ||
      showName === 'Untitled Band Drill' ||
      showName === 'New Band Drill' ||
      showName === 'Untitled Street Parade';
    setTitle(blank ? '' : showName);
  }
  const [corpName, setCorpName] = useState(bandName || '');
  const [purpose, setPurpose] = useState<DrillPurpose>(activeDrillPurpose || 'competition');
  const [location, setLocation] = useState(activeDrillVenueName || '');
  const [markerPreset, setMarkerPreset] = useState<MarkerPresetId>('ph-dual');
  const [previewMood, setPreviewMood] = useState<LightingMood>('midday');
  const [isLeaving, setIsLeaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instMap = useMemo(() => new Map(instruments.map((i) => [i.id, i])), [instruments]);

  const applyMarkerPreset = (preset: MarkerPresetId) => {
    setMarkerPreset(preset);
    if (preset === 'ph-dual') {
      updateVenueMarkers({
        showGrid: true,
        showNumbers: true,
        showMidMarkers: true,
        midMarkerColor: '#facc15',
        showSideMarkers: true,
        showHashes: true,
        showCenterMark: true,
      });
    } else if (preset === 'standard') {
      updateVenueMarkers({
        showGrid: true,
        showNumbers: true,
        showMidMarkers: false,
        showSideMarkers: false,
        showHashes: true,
        showCenterMark: true,
      });
    } else if (preset === 'court') {
      updateVenueMarkers({
        showGrid: true,
        showNumbers: false,
        showMidMarkers: false,
        showSideMarkers: true,
        showHashes: false,
        showCenterMark: true,
      });
    } else {
      updateVenueMarkers({
        showGrid: false,
        showNumbers: false,
        showMidMarkers: false,
        showSideMarkers: false,
        showHashes: false,
        showCenterMark: false,
      });
    }
  };

  // Distinct High-Bleachers 3D Architectural Fly-Over Preview (reacts live to Venue & Marker choices!)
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
          const sweepYaw = Math.sin(elapsed * 0.35) * 18;
          drawTimeline3DRealView(
            ctx,
            w,
            h,
            'high-bleachers',
            performers,
            instMap,
            venue,
            fieldTheme,
            uniformColors,
            elapsed,
            120,
            false,
            previewMood,
            sweepYaw
          );
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [performers, instMap, venue, fieldTheme, uniformColors, previewMood]);

  const handleContinue = () => {
    setBandName(corpName.trim());
    updateActiveDrillMeta({
      name: title.trim() || 'Untitled Band Drill',
      purpose,
      venueName: location.trim(),
    });
    setIsLeaving(true);
    setTimeout(() => onContinueToRoster(), 220);
  };

  const activeVenueLabel = VENUE_LABELS[venue.type] ?? DEFAULT_VENUES.football.unitLabel;

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden select-none transition-all duration-200 ${
        isLeaving ? 'opacity-0 scale-[0.99]' : 'opacity-100 scale-100'
      }`}
      style={{ color: 'var(--text-primary)' }}
    >
      {/* Top Minimal Branded Setup Bar */}
      <header
        className="h-14 px-6 sm:px-8 border-b flex items-center justify-between shrink-0"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
      >
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80 transition-opacity"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
            title="Back to Welcome"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg"
              style={{
                backgroundColor: 'var(--text-primary)',
                color: isDark ? '#111317' : '#ffffff',
              }}
            >
              <JiggyMartsaDrumIcon size={15} />
              <span className="font-display font-bold text-xs">Martsa!</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#E5482B]" />
            </div>
            <span
              className="font-mono-meta text-[10px] font-bold uppercase tracking-widest hidden sm:inline"
              style={{ color: 'var(--text-secondary)' }}
            >
              STEP 00 · DRILL BLUEPRINT
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.martsa.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportDrillFile(f);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Open a .martsa.json drill file from your computer"
            className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-[#E5482B] transition-colors"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
          >
            <Upload className="w-3.5 h-3.5 text-[#E5482B]" />
            <span className="hidden sm:inline">Load .martsa File</span>
          </button>

          <button
            onClick={toggleDarkLight}
            title={isDark ? 'Switch to Light Paper' : 'Switch to Obsidian Dark'}
            className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={handleContinue}
            className="btn-tactile px-4 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
          >
            <span>Continue to 01 Roster</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Split Editorial Studio Layout: Left = Clean Drill Blueprint Form, Right = Live 3D Architectural Field Preview */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
        {/* LEFT: Drill Details & Marker Configuration */}
        <div
          className="lg:col-span-5 h-full overflow-y-auto px-6 sm:px-8 py-6 border-r space-y-5 spring-pop"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
        >
          <div className="space-y-1">
            <div
              className="font-mono-meta text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5"
              style={{ color: 'var(--accent-color)' }}
            >
              <Sparkles className="w-3 h-3" />
              <span>Configure Your Show</span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Band Drill Details
            </h1>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Start fresh below, or open one of your previously saved drill files.
            </p>
          </div>

          {importError && (
            <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 border-l-2 border-rose-500 pl-3 py-0.5">
              {importError}
            </div>
          )}

          {/* Clean Editorial Saved Drills Picker (Load Previous Formation Drills in 1 Click!) */}
          {activeSavedDrills.length > 0 && (
            <div
              className="pt-3 pb-3 border-y space-y-2"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Open Existing Drill ({activeSavedDrills.length})
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="font-mono-meta text-[10px] font-bold text-[#E5482B] hover:underline cursor-pointer"
                >
                  + From Computer
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {activeSavedDrills.map((d) => {
                  const isCurrent = d.id === activeDrillId;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        loadDrillFromLibrary(d.id);
                        setIsLeaving(true);
                        setTimeout(() => onContinueToRoster(), 180);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border text-left flex items-center gap-2 cursor-pointer transition-colors hover:border-[#E5482B]"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: isCurrent ? '#E5482B' : 'var(--border-color)',
                      }}
                    >
                      <JiggyDrillBinderIcon size={14} className="shrink-0" />
                      <span className="text-xs font-bold truncate max-w-[140px]">{d.name}</span>
                      <span
                        className="font-mono-meta text-[10px] opacity-60 shrink-0"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {d.sets.length}s · {d.performers.length}p
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 00 CORE CHOICE: Showdown / Field Show vs. Dedicated Street Parade Mode */}
          <div className="space-y-1.5">
            <span className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              1 · Choose Choreography Mode
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDrillMode('showdown', false);
                  if (purpose === 'parade') setPurpose('competition');
                }}
                className="p-3 rounded-xl border border-l-[3px] text-left cursor-pointer transition-all"
                style={{
                  backgroundColor: drillMode === 'showdown' ? 'var(--bg-panel)' : 'var(--bg-card)',
                  borderColor: drillMode === 'showdown' ? 'var(--border-strong)' : 'var(--border-color)',
                  borderLeftColor: drillMode === 'showdown' ? '#E5482B' : 'var(--border-color)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold">Showdown / Field</span>
                  {drillMode === 'showdown' && (
                    <span className="font-mono-meta text-[8.5px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-[#E5482B] text-white">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-[10px] mt-1 leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  Arena formations, shapes, snakes &amp; multi-set competition choreography.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrillMode('parade', true);
                  setPurpose('parade');
                }}
                className="p-3 rounded-xl border border-l-[3px] text-left cursor-pointer transition-all"
                style={{
                  backgroundColor: drillMode === 'parade' ? 'var(--bg-panel)' : 'var(--bg-card)',
                  borderColor: drillMode === 'parade' ? 'var(--border-strong)' : 'var(--border-color)',
                  borderLeftColor: drillMode === 'parade' ? '#f59e0b' : 'var(--border-color)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold">Street Parade</span>
                  {drillMode === 'parade' && (
                    <span className="font-mono-meta text-[8.5px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-500 text-black">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-[10px] mt-1 leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  Forward-marching road block, low-fatigue street moves &amp; 90° corner turns.
                </p>
              </button>
            </div>
          </div>

          {/* Marching Band Name + Drill Title */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold">Marching Band Name</span>
              <input
                type="text"
                value={corpName}
                onChange={(e) => setCorpName(e.target.value)}
                placeholder="e.g., Cebu Drum & Lyre Corps"
                className="w-full px-3.5 py-2.5 rounded-xl border text-xs font-semibold outline-none transition-colors focus:border-[var(--accent-color)]"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold">Drill Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Sinulog Grand Parade 2026"
                className="w-full px-3.5 py-2.5 rounded-xl border text-xs font-semibold outline-none transition-colors focus:border-[var(--accent-color)]"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>
          </div>

          {/* Dedicated Street Parade Setup vs. Showdown Setup */}
          {drillMode === 'parade' ? (
            <div
              className="p-3.5 rounded-xl border space-y-3.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  STREET PARADE ROUTE SETUP
                </span>
                <span className="font-mono-meta text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  Low-Fatigue Forward March
                </span>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold">Parade Ground / Route Style</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'street', title: 'City Street', desc: 'Straight asphalt avenue' },
                      { id: 'city-oval', title: 'City Oval', desc: 'Urban street circuit loop' },
                      { id: 'oval', title: 'Sports Oval', desc: 'Green stadium oval track' },
                    ] as const
                  ).map((rt) => {
                    const active = (paradeConfig.routeStyle ?? 'street') === rt.id;
                    return (
                      <button
                        key={rt.id}
                        type="button"
                        onClick={() => updateParadeConfig({ routeStyle: rt.id })}
                        className="p-2 rounded-lg border text-left cursor-pointer transition-all"
                        style={{
                          backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                          borderColor: active ? '#f59e0b' : 'var(--border-color)',
                        }}
                      >
                        <div className="text-[11px] font-extrabold">{rt.title}</div>
                        <div className="text-[9.5px] leading-tight mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {rt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold">Street Width</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['narrow', 'standard', 'boulevard'] as ParadeStreetWidth[]).map((sw) => {
                    const meta = PARADE_STREET_DIMENSIONS[sw];
                    const active = paradeConfig.streetWidth === sw;
                    return (
                      <button
                        key={sw}
                        type="button"
                        onClick={() => updateParadeConfig({ streetWidth: sw })}
                        className="p-2 rounded-lg border text-left cursor-pointer transition-all"
                        style={{
                          backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                          borderColor: active ? '#f59e0b' : 'var(--border-color)',
                        }}
                      >
                        <div className="text-[11px] font-extrabold">{meta.label}</div>
                        <div className="text-[9.5px] leading-tight mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {meta.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold">Players per Line (Files)</span>
                  <div
                    className="flex items-center justify-between rounded-lg border p-1"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateParadeConfig({ filesWide: Math.max(1, (paradeConfig.filesWide || 6) - 1) })
                      }
                      className="w-7 h-7 rounded-md border font-extrabold text-xs cursor-pointer hover:border-amber-500"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={paradeConfig.filesWide}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(24, Math.floor(Number(e.target.value) || 1)));
                        updateParadeConfig({ filesWide: val });
                      }}
                      className="w-14 text-center font-mono-meta text-xs font-extrabold bg-transparent outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateParadeConfig({ filesWide: Math.min(24, (paradeConfig.filesWide || 6) + 1) })
                      }
                      className="w-7 h-7 rounded-md border font-extrabold text-xs cursor-pointer hover:border-amber-500"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold">Marching Pace (BPM)</span>
                  <div className="grid grid-cols-3 gap-1">
                    {[116, 120, 128].map((bpm) => (
                      <button
                        key={bpm}
                        type="button"
                        onClick={() => updateParadeConfig({ cadenceBpm: bpm }, false)}
                        className="py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer"
                        style={{
                          backgroundColor: paradeConfig.cadenceBpm === bpm ? '#10b981' : 'var(--bg-panel)',
                          color: paradeConfig.cadenceBpm === bpm ? '#ffffff' : 'var(--text-primary)',
                          borderColor: paradeConfig.cadenceBpm === bpm ? '#10b981' : 'var(--border-color)',
                        }}
                      >
                        {bpm}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold">Parade Block Order (Front → Back)</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      {
                        id: 'ph-dlc',
                        title: 'PH Drum & Lyre (DLC)',
                        desc: 'Banner → Majorettes → DM → Lyres → Drums → Guard',
                      },
                      {
                        id: 'marching-band',
                        title: 'Full Marching Band',
                        desc: 'Banner → DM → Guard → Brass → Winds → Drums',
                      },
                    ] as Array<{ id: ParadeOrderPreset; title: string; desc: string }>
                  ).map((preset) => {
                    const active = paradeConfig.orderPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateParadeConfig({ orderPreset: preset.id })}
                        className="p-2 rounded-lg border text-left cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                          borderColor: active ? '#f59e0b' : 'var(--border-color)',
                        }}
                      >
                        <div className="text-[11px] font-extrabold">{preset.title}</div>
                        <div className="text-[9.5px] leading-tight mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {preset.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
          <>
          {/* Purpose Grid */}
          <div className="space-y-1.5">
            <span className="text-xs font-bold">What is this drill for?</span>
            <div className="grid grid-cols-2 gap-1.5">
              {PURPOSES.map((p) => {
                const active = purpose === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setPurpose(p.id)}
                    className="px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all"
                    style={{
                      backgroundColor: active ? 'var(--bg-panel)' : 'var(--bg-card)',
                      borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                      boxShadow: active ? '0 0 0 1px var(--accent-color)' : 'none',
                    }}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.dot }} />
                    <span className="truncate">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Venue / Location */}
          <label className="block space-y-1.5">
            <span className="text-xs font-bold flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 opacity-60" />
              <span>Venue / Location (Optional)</span>
            </span>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Cebu City Sports Center, School Quadrangle"
              className="w-full px-3.5 py-2 rounded-xl border text-xs outline-none transition-colors focus:border-[var(--accent-color)]"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          {/* Arena Surface Type */}
          <div className="space-y-1.5">
            <span className="text-xs font-bold">Arena Layout</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {VENUE_TYPES.map((vt) => {
                const active = venue.type === vt;
                return (
                  <button
                    key={vt}
                    onClick={() => setVenueType(vt)}
                    className="px-2 py-2 rounded-xl border text-[11px] font-bold cursor-pointer transition-all truncate"
                    style={{
                      backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-card)',
                      color: active ? '#ffffff' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                    }}
                  >
                    {VENUE_LABELS[vt]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Field Markers Style */}
          <div className="space-y-1.5">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Grid3X3 className="w-3.5 h-3.5 opacity-60" />
              <span>Field Markers Style</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              {MARKER_PRESETS.map((mp) => {
                const active = markerPreset === mp.id;
                return (
                  <button
                    key={mp.id}
                    onClick={() => applyMarkerPreset(mp.id)}
                    className="p-2.5 rounded-xl border text-left cursor-pointer transition-all"
                    style={{
                      backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-card)',
                      color: active ? '#ffffff' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                    }}
                  >
                    <div className="text-xs font-extrabold">{mp.title}</div>
                    <div
                      className="text-[10px] mt-0.5"
                      style={{ color: active ? 'rgba(255,255,255,0.85)' : 'var(--text-secondary)' }}
                    >
                      {mp.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          </>
          )}

          <button
            onClick={handleContinue}
            className="btn-tactile w-full py-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
          >
            <span>Save Blueprint &amp; Open 01 Roster</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* RIGHT: Live 3D Architectural Arena Preview */}
        <div className="hidden lg:flex lg:col-span-7 relative flex-col bg-[#090d16] overflow-hidden">
          <canvas ref={canvasRef} className="w-full h-full block" />

          {/* Floating Blueprint HUD Top-Left */}
          <div className="glass-panel absolute top-5 left-5 px-3.5 py-2 rounded-xl space-y-0.5">
            <div className="font-mono-meta text-[10px] font-bold uppercase tracking-widest text-[#E5482B]">
              {corpName.trim() ? corpName.trim() : 'LIVE 3D ARENA PREVIEW'}
            </div>
            <div className="font-display font-bold text-sm">
              {title.trim() || 'Untitled Band Drill'} · {activeVenueLabel}
            </div>
            <div className="font-mono-meta text-[10px] opacity-70">
              {venue.width} × {venue.height} {venue.unitLabel} · {purpose}
              {location ? ` · ${location}` : ''}
            </div>
          </div>

          {/* Lighting Switcher Top-Right */}
          <div className="glass-panel absolute top-5 right-5 p-0.5 rounded-xl flex items-center gap-0.5 font-mono-meta text-[10px]">
            {(
              [
                { id: 'night', label: 'Night' },
                { id: 'golden', label: 'Golden' },
                { id: 'midday', label: 'Midday' },
              ] as Array<{ id: LightingMood; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => setPreviewMood(m.id)}
                className="px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-all"
                style={{
                  backgroundColor: previewMood === m.id ? 'var(--accent-color)' : 'transparent',
                  color: previewMood === m.id ? '#ffffff' : 'var(--text-primary)',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Bottom-Right Spec Readout */}
          <div className="glass-panel absolute bottom-5 right-5 px-3 py-1.5 rounded-xl font-mono-meta text-[10px] font-semibold">
            Markers: {MARKER_PRESETS.find((m) => m.id === markerPreset)?.title}
          </div>
        </div>
      </main>
    </div>
  );
};
