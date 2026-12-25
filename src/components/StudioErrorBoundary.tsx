import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Safety net around the Martsa! studio views so a WebGL context loss or
 * malformed drill payload never leaves the user on a blank white screen.
 */
export class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset?: () => void },
  State
> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected studio rendering error.',
    };
  }

  componentDidCatch(error: unknown) {
    console.error('[Martsa! StudioErrorBoundary]', error);
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        className="flex-1 flex items-center justify-center p-6"
        style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
      >
        <div
          className="w-full max-w-md rounded-2xl border p-6 shadow-xl space-y-4 text-center"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
        >
          <div className="w-11 h-11 mx-auto rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-extrabold">Martsa! Studio Hit a Snag</h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Your saved drills are safe. Click below to recover this view cleanly.
            </p>
            {this.state.message && (
              <div
                className="mt-2 px-3 py-1.5 rounded-lg border font-mono-meta text-[10px] break-words"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-secondary)',
                }}
              >
                {this.state.message}
              </div>
            )}
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleRecover}
              className="btn-tactile px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Recover Studio</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer hover:opacity-80"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-card)' }}
            >
              Reload Page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
