import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { LandingPage } from './components/LandingPage';
import { DrillSetupPage } from './components/DrillSetupPage';
import { MartsaLoader } from './components/MartsaLoader';
import { MartsaGuardHost } from './components/MartsaGuardHost';
import { StudioErrorBoundary } from './components/StudioErrorBoundary';
import { YouTubeAudioHost } from './components/YouTubeAudioHost';
import { useBandStore } from './store/useBandStore';
import { resolveUITheme } from './data/themes';
import { decodeShowFromToken, fetchShowFromSupabase } from './utils/shareDrill';

// Route-level Code Splitting: only load the active studio view so initial startup is fast!
const RosterPage = lazy(() =>
  import('./components/RosterPage').then((m) => ({ default: m.RosterPage }))
);
const FieldCanvas = lazy(() =>
  import('./components/FieldCanvas').then((m) => ({ default: m.FieldCanvas }))
);
const TimelinePage = lazy(() =>
  import('./components/TimelinePage').then((m) => ({ default: m.TimelinePage }))
);
const PlayerPOVPage = lazy(() =>
  import('./components/PlayerPOVPage').then((m) => ({ default: m.PlayerPOVPage }))
);

export function App() {
  const activeStep = useBandStore((s) => s.activeStep);
  const setActiveStep = useBandStore((s) => s.setActiveStep);
  const bandName = useBandStore((s) => s.bandName);
  const loadSharedShowPayload = useBandStore((s) => s.loadSharedShowPayload);
  const uiTheme = useBandStore((s) => s.uiTheme);
  const schoolColors = useBandStore((s) => s.schoolColors);
  const [sharedBanner, setSharedBanner] = useState<string | null>(null);
  const [entryScreen, setEntryScreen] = useState<'landing' | 'setup' | 'studio'>(() => {
    const params = new URLSearchParams(window.location.search);
    const hasShared = Boolean(
      params.get('pov') || params.get('cloud') || window.location.hash.includes('show=')
    );
    return hasShared ? 'studio' : 'landing';
  });

  // Custom Martsa! Loading Curtain — ONLY for App Boot, Landing, Step 00 Blueprint & 01 Roster
  // (NEVER shown when switching between 02 Stage, 03 Timeline, or 04 Player POV!)
  const [loaderState, setLoaderState] = useState<{ visible: boolean; label: string }>(() => {
    const params = new URLSearchParams(window.location.search);
    const isDirectPov = Boolean(params.get('pov'));
    return {
      visible: !isDirectPov,
      label: 'INITIALIZING MARTSA STUDIO',
    };
  });
  const loaderTimerRef = useRef<number | null>(null);

  const runBrandTransition = useCallback((label: string, onSwitch: () => void, ms = 620) => {
    if (loaderTimerRef.current) window.clearTimeout(loaderTimerRef.current);
    setLoaderState({ visible: true, label });
    window.setTimeout(() => {
      onSwitch();
    }, 180);
    loaderTimerRef.current = window.setTimeout(() => {
      setLoaderState((prev) => ({ ...prev, visible: false }));
    }, ms);
  }, []);

  // Dismiss initial boot splash smoothly
  useEffect(() => {
    if (!loaderState.visible) return;
    const t = window.setTimeout(() => {
      setLoaderState((prev) => ({ ...prev, visible: false }));
    }, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-load Shared Show from Cloud (?cloud=ID) or Instant Compressed Link (#show=TOKEN)
  // and open 04 Player POV when opened from a Student Share Link / QR Code (?pov=CODE)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cloudId = params.get('cloud');
    const hash = window.location.hash;
    const hashMatch = hash.match(/show=([^&]+)/);

    if (cloudId) {
      fetchShowFromSupabase(cloudId).then((payload) => {
        if (payload) {
          loadSharedShowPayload(payload);
          setSharedBanner(`Loaded Cloud Show: ${payload.showName}`);
        } else if (params.get('pov')) {
          setActiveStep('pov');
        }
      });
      return;
    }

    if (hashMatch?.[1]) {
      decodeShowFromToken(decodeURIComponent(hashMatch[1])).then((payload) => {
        if (payload) {
          loadSharedShowPayload(payload);
          setSharedBanner(`Loaded Shared Show: ${payload.showName}`);
        } else if (params.get('pov')) {
          setActiveStep('pov');
        }
      });
      return;
    }

    if (params.get('pov')) {
      setActiveStep('pov');
    }
  }, [setActiveStep, loadSharedShowPayload]);

  useEffect(() => {
    const palette = resolveUITheme(uiTheme, schoolColors);
    const root = document.documentElement;
    // Sync Tailwind v4 `dark:` class & native browser color-scheme so dark text/hovers switch properly!
    root.classList.toggle('dark', palette.isDark);
    root.style.colorScheme = palette.isDark ? 'dark' : 'light';
    root.style.setProperty('--bg-app', palette.bgApp);
    root.style.setProperty('--dot-color', palette.dotColor);
    root.style.setProperty('--bg-panel', palette.bgPanel);
    root.style.setProperty('--bg-card', palette.bgCard);
    root.style.setProperty('--bg-hover', palette.bgHover);
    root.style.setProperty('--border-color', palette.border);
    root.style.setProperty('--border-strong', palette.borderStrong);
    root.style.setProperty('--text-primary', palette.textPrimary);
    root.style.setProperty('--text-secondary', palette.textSecondary);
    root.style.setProperty('--accent-color', palette.accent);
    root.style.setProperty('--accent-text', palette.accentText);
  }, [uiTheme, schoolColors]);

  if (entryScreen === 'landing') {
    return (
      <>
        <LandingPage
          onEnterRoster={() =>
            runBrandTransition('PREPARING DRILL BLUEPRINT', () => setEntryScreen('setup'))
          }
          onResumeStage={() => {
            setActiveStep('stage');
            setEntryScreen('studio');
          }}
        />
        <MartsaGuardHost />
      <YouTubeAudioHost />

      <MartsaLoader
          visible={loaderState.visible}
          label={loaderState.label}
          bandName={bandName}
        />
      </>
    );
  }

  if (entryScreen === 'setup') {
    return (
      <>
        <DrillSetupPage
          onBack={() =>
            runBrandTransition('RETURNING TO STUDIO HOME', () => setEntryScreen('landing'), 520)
          }
          onContinueToRoster={() =>
            runBrandTransition('BUILDING 01 ENSEMBLE ROSTER', () => {
              setActiveStep('roster');
              setEntryScreen('studio');
            })
          }
        />
        <MartsaGuardHost />
      <YouTubeAudioHost />

      <MartsaLoader
          visible={loaderState.visible}
          label={loaderState.label}
          bandName={bandName}
        />
      </>
    );
  }

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ color: 'var(--text-primary)' }}
    >
      <TopBar
        onReturnHome={() =>
          runBrandTransition('RETURNING TO STUDIO HOME', () => setEntryScreen('landing'), 520)
        }
        onStartNewDrill={() =>
          runBrandTransition('STARTING FRESH BAND DRILL', () => setEntryScreen('setup'))
        }
      />

      {sharedBanner && (
        <div className="px-4 py-1.5 bg-sky-500/15 border-b border-sky-500/30 flex items-center justify-between text-xs font-bold text-sky-700 dark:text-sky-300 shrink-0">
          <span>📡 {sharedBanner} — Student POV Ready</span>
          <button
            onClick={() => setSharedBanner(null)}
            className="px-2 py-0.5 rounded-full border border-sky-500/40 text-[10px] cursor-pointer hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
        <StudioErrorBoundary onReset={() => setActiveStep('roster')}>
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center text-xs font-mono-meta opacity-60">
                Loading Martsa! Studio…
              </div>
            }
          >
            {activeStep === 'roster' && (
              <RosterPage
                onStartNewDrill={() =>
                  runBrandTransition('STARTING FRESH BAND DRILL', () => setEntryScreen('setup'))
                }
              />
            )}

            {activeStep === 'stage' && <FieldCanvas />}

            {activeStep === 'timeline' && <TimelinePage />}

            {activeStep === 'pov' && <PlayerPOVPage />}
          </Suspense>
        </StudioErrorBoundary>
      </main>

      <MartsaGuardHost />
      <YouTubeAudioHost />

      <MartsaLoader
        visible={loaderState.visible}
        label={loaderState.label}
        bandName={bandName}
      />
    </div>
  );
}

export default App;
