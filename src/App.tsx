import { lazy, Suspense, useEffect, useState } from 'react';
import { TopBar } from './components/TopBar';
import { LandingPage } from './components/LandingPage';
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
const InspectorDrawer = lazy(() =>
  import('./components/InspectorDrawer').then((m) => ({ default: m.InspectorDrawer }))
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
  const loadSharedShowPayload = useBandStore((s) => s.loadSharedShowPayload);
  const uiTheme = useBandStore((s) => s.uiTheme);
  const schoolColors = useBandStore((s) => s.schoolColors);
  const [sharedBanner, setSharedBanner] = useState<string | null>(null);
  const [showLanding, setShowLanding] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    const hasShared = Boolean(
      params.get('pov') || params.get('cloud') || window.location.hash.includes('show=')
    );
    return !hasShared;
  });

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

  if (showLanding) {
    return (
      <LandingPage
        onEnterRoster={() => {
          setActiveStep('roster');
          setShowLanding(false);
        }}
        onResumeStage={() => {
          setActiveStep('stage');
          setShowLanding(false);
        }}
      />
    );
  }

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ color: 'var(--text-primary)' }}
    >
      <TopBar onReturnHome={() => setShowLanding(true)} />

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
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center text-xs font-mono-meta opacity-60">
              Loading Martsa! Studio…
            </div>
          }
        >
          {activeStep === 'roster' && <RosterPage />}

          {activeStep === 'stage' && (
            <>
              <FieldCanvas />
              <InspectorDrawer />
            </>
          )}

          {activeStep === 'timeline' && <TimelinePage />}

          {activeStep === 'pov' && <PlayerPOVPage />}
        </Suspense>
      </main>
    </div>
  );
}

export default App;
