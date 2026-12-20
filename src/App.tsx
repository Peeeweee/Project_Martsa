import { useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { RosterPage } from './components/RosterPage';
import { FieldCanvas } from './components/FieldCanvas';
import { InspectorDrawer } from './components/InspectorDrawer';
import { TimelinePage } from './components/TimelinePage';
import { PlayerPOVPage } from './components/PlayerPOVPage';
import { useBandStore } from './store/useBandStore';
import { resolveUITheme } from './data/themes';

export function App() {
  const activeStep = useBandStore((s) => s.activeStep);
  const setActiveStep = useBandStore((s) => s.setActiveStep);
  const uiTheme = useBandStore((s) => s.uiTheme);
  const schoolColors = useBandStore((s) => s.schoolColors);

  // Auto-open 04 Player POV when opened from a Student Share Link / QR Code (?pov=CODE)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('pov')) {
      setActiveStep('pov');
    }
  }, [setActiveStep]);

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

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ color: 'var(--text-primary)' }}
    >
      <TopBar />

      <main className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
        {activeStep === 'roster' && <RosterPage />}

        {activeStep === 'stage' && (
          <>
            <FieldCanvas />
            <InspectorDrawer />
          </>
        )}

        {activeStep === 'timeline' && <TimelinePage />}

        {activeStep === 'pov' && <PlayerPOVPage />}
      </main>
    </div>
  );
}

export default App;
