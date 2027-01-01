import React, { useState } from 'react';
import { Bookmark, Plus, Trash2, Sparkles } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { martsaGuard } from '../utils/martsaGuard';

/**
 * Reusable "Saved Signature Moves" Custom Choreo Library!
 * Works in BOTH Showdown (`ChoreoDock`) and Street Parade (`ParadeDock`)
 * so trainers can save signature formations ("School Initials M", "Sinulog Starburst",
 * "Signature Flag Ripple") and drop them into any future Set with 1 click!
 */
export const SavedChoreoLibraryCard: React.FC = () => {
  const { customChoreos, performers, saveCustomChoreo, applyCustomChoreo, deleteCustomChoreo } =
    useBandStore();
  const [moveName, setMoveName] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = moveName.trim();
    if (!clean || performers.length === 0) return;
    saveCustomChoreo(clean);
    setMoveName('');
    martsaGuard.notify({
      tag: 'SIGNATURE MOVE SAVED',
      title: `Saved "${clean}"`,
      description: `Stored ${performers.length} exact player positions in your reusable library.`,
      tone: 'success',
    });
  };

  return (
    <div
      className="p-2.5 rounded-xl border space-y-2"
      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className="font-mono-meta text-[9px] font-extrabold uppercase tracking-wider flex items-center gap-1"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Bookmark className="w-3 h-3 text-amber-500" />
          <span>SAVED SIGNATURE MOVES ({customChoreos.length})</span>
        </span>
      </div>

      <form onSubmit={handleSave} className="flex items-center gap-1">
        <input
          type="text"
          value={moveName}
          onChange={(e) => setMoveName(e.target.value)}
          placeholder="e.g. Sinulog Starburst..."
          className="flex-1 min-w-0 px-2 py-1 rounded-lg border text-[10.5px] font-medium outline-none"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-primary)',
          }}
        />
        <button
          type="submit"
          disabled={!moveName.trim() || performers.length === 0}
          title="Save the current formation into your reusable Signature Moves library"
          className="px-2 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-0.5 cursor-pointer disabled:opacity-40 shrink-0"
          style={{ backgroundColor: '#f59e0b', color: '#09090b' }}
        >
          <Plus className="w-3 h-3" />
          <span>Save</span>
        </button>
      </form>

      {customChoreos.length === 0 ? (
        <p className="text-[10px] leading-snug opacity-70">
          Save any custom formation or parade routine here to reuse it across sets in 1 click.
        </p>
      ) : (
        <div className="space-y-1 max-h-36 overflow-y-auto">
          {customChoreos.map((ch) => (
            <div
              key={ch.id}
              className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border"
              style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
            >
              <button
                type="button"
                onClick={() => {
                  applyCustomChoreo(ch.id);
                  martsaGuard.notify({
                    tag: 'SIGNATURE MOVE APPLIED',
                    title: ch.name,
                    description: 'Applied saved positions to current Set.',
                    tone: 'info',
                  });
                }}
                className="flex-1 min-w-0 text-left flex items-center gap-1.5 cursor-pointer hover:text-amber-500 transition-colors"
                title={`Apply "${ch.name}" (${ch.positions.length} spots)`}
              >
                <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                <span className="text-[10.5px] font-bold truncate">{ch.name}</span>
                <span className="font-mono-meta text-[8.5px] opacity-60 shrink-0">
                  {ch.positions.length}p
                </span>
              </button>
              <button
                type="button"
                onClick={() => deleteCustomChoreo(ch.id)}
                title={`Delete "${ch.name}"`}
                className="p-0.5 rounded text-rose-500 hover:bg-rose-500/15 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
