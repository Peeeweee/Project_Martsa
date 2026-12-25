import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Sparkles,
  Users,
  Layers,
  Eye,
  Play,
  Plus,
  Undo2,
  Redo2,
  Magnet,
  Compass,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { computeFormationPreset, type FormationPresetId } from '../utils/formations';
import { UI_THEMES } from '../data/themes';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const QUICK_SHAPES: Array<{ id: FormationPresetId; label: string }> = [
  { id: 'block', label: 'Block Formation' },
  { id: 'arc', label: 'Concert Arc' },
  { id: 'circle', label: 'Full Circle' },
  { id: 'v-shape', label: 'V-Wedge' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'company-front', label: 'Company Front Line' },
  { id: 'diagonal', label: 'Diagonal Line' },
  { id: 'star', label: '5-Point Star' },
  { id: 'heart', label: 'Heart' },
  { id: 'crown', label: 'Crown' },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose }) => {
  const {
    performers,
    selectedPerformerIds,
    sets,
    venue,
    uiTheme,
    setActiveStep,
    selectActiveSet,
    addNextSet,
    applyFormation,
    toggleSnapToGrid,
    toggleFacingArrows,
    toggleDarkLight,
    undo,
    redo,
  } = useBandStore();

  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const isDark = UI_THEMES[uiTheme]?.isDark ?? false;

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const handleClose = () => {
    setQuery('');
    setCursor(0);
    onClose();
  };

  const items = useMemo<CommandItem[]>(() => {
    const targetPerfs =
      selectedPerformerIds.length > 0
        ? performers.filter((p) => selectedPerformerIds.includes(p.id))
        : performers.filter((p) => !p.isStationary);

    const list: CommandItem[] = [
      // Navigation
      {
        id: 'nav-roster',
        group: 'Navigate',
        label: 'Go to 01 Roster',
        hint: 'Band & Pit Setup',
        icon: <Users className="w-3.5 h-3.5" />,
        run: () => setActiveStep('roster'),
      },
      {
        id: 'nav-stage',
        group: 'Navigate',
        label: 'Go to 02 Stage',
        hint: 'Formation Studio',
        icon: <Layers className="w-3.5 h-3.5" />,
        run: () => setActiveStep('stage'),
      },
      {
        id: 'nav-timeline',
        group: 'Navigate',
        label: 'Go to 03 Timeline',
        hint: 'Show Playback & 3D Real View',
        icon: <Play className="w-3.5 h-3.5" />,
        run: () => setActiveStep('timeline'),
      },
      {
        id: 'nav-pov',
        group: 'Navigate',
        label: 'Go to 04 Player POV',
        hint: 'Quad Real View & Dot Book',
        icon: <Eye className="w-3.5 h-3.5" />,
        run: () => setActiveStep('pov'),
      },
      // Quick Actions
      {
        id: 'act-add-set',
        group: 'Actions',
        label: `Add Set ${sets.length + 1}`,
        hint: 'Create next drill set',
        icon: <Plus className="w-3.5 h-3.5 text-emerald-500" />,
        run: () => {
          setActiveStep('stage');
          addNextSet();
        },
      },
      {
        id: 'act-snap',
        group: 'Actions',
        label: 'Toggle Snap Lines',
        hint: 'Grid & marker snap',
        icon: <Magnet className="w-3.5 h-3.5" />,
        run: () => toggleSnapToGrid(),
      },
      {
        id: 'act-facing',
        group: 'Actions',
        label: 'Toggle Facing Arrows',
        hint: 'Ground direction arrows',
        icon: <Compass className="w-3.5 h-3.5" />,
        run: () => toggleFacingArrows(),
      },
      {
        id: 'act-theme',
        group: 'Actions',
        label: isDark ? 'Switch to Martsa Paper (Light)' : 'Switch to Obsidian Studio (Dark)',
        hint: 'Studio Theme',
        icon: isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />,
        run: () => toggleDarkLight(),
      },
      {
        id: 'act-undo',
        group: 'Actions',
        label: 'Undo Last Change',
        hint: 'Ctrl+Z',
        icon: <Undo2 className="w-3.5 h-3.5" />,
        run: () => undo(),
      },
      {
        id: 'act-redo',
        group: 'Actions',
        label: 'Redo',
        hint: 'Ctrl+Y',
        icon: <Redo2 className="w-3.5 h-3.5" />,
        run: () => redo(),
      },
      // Formations
      ...QUICK_SHAPES.map((shape) => ({
        id: `shape-${shape.id}`,
        group: 'Formations',
        label: `Form ${shape.label}`,
        hint: `${targetPerfs.length} players`,
        icon: <Sparkles className="w-3.5 h-3.5 text-[#E5482B]" />,
        run: () => {
          setActiveStep('stage');
          const updates = computeFormationPreset(shape.id, targetPerfs, venue, { inPlace: false });
          applyFormation(updates, shape.label);
        },
      })),
      // Sets
      ...sets.map((s, idx) => ({
        id: `set-${s.id}`,
        group: 'Sets',
        label: `Jump to ${s.name}`,
        hint: `${s.counts} ct · ${s.bpm} BPM`,
        icon: <span className="font-mono-meta text-[10px] font-bold opacity-60">#{idx + 1}</span>,
        run: () => {
          setActiveStep('stage');
          selectActiveSet(s.id);
        },
      })),
      // Performers (search by code or name)
      ...performers.slice(0, 80).map((p) => ({
        id: `perf-${p.id}`,
        group: 'Performers',
        label: p.name ? `${p.code} — ${p.name}` : p.code,
        hint: p.isStationary ? 'Stationary Pit' : 'Select on Stage',
        icon: <span className="font-mono-meta text-[10px] font-extrabold text-[#E5482B]">{p.code}</span>,
        run: () => {
          setActiveStep('stage');
          useBandStore.setState({ selectedPerformerIds: [p.id] });
        },
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 14);
    return list
      .filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.group.toLowerCase().includes(q) ||
          (it.hint ?? '').toLowerCase().includes(q)
      )
      .slice(0, 16);
  }, [
    query,
    performers,
    selectedPerformerIds,
    sets,
    venue,
    isDark,
    setActiveStep,
    selectActiveSet,
    addNextSet,
    applyFormation,
    toggleSnapToGrid,
    toggleFacingArrows,
    toggleDarkLight,
    undo,
    redo,
  ]);

  if (!open) return null;

  const execute = (item: CommandItem) => {
    item.run();
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/35 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        className="spring-pop glass-panel w-full max-w-lg rounded-2xl overflow-hidden"
        style={{ color: 'var(--text-primary)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div
          className="px-4 py-3 flex items-center gap-3 border-b"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <Search className="w-4 h-4 opacity-50 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCursor((c) => Math.min(items.length - 1, c + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCursor((c) => Math.max(0, c - 1));
              } else if (e.key === 'Enter' && items[cursor]) {
                e.preventDefault();
                execute(items[cursor]);
              }
            }}
            placeholder="Type a formation, player (TB-1), set, or action..."
            className="flex-1 bg-transparent outline-none text-sm font-medium placeholder:opacity-50"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-80 overflow-y-auto p-1.5 space-y-0.5">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs opacity-60">
              No matching commands for &ldquo;{query}&rdquo;
            </div>
          ) : (
            items.map((item, i) => {
              const active = i === cursor;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => execute(item)}
                  className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left text-xs transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--bg-card)' : 'transparent',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 flex items-center justify-center shrink-0">{item.icon}</span>
                    <span className="font-semibold truncate">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.hint && (
                      <span className="font-mono-meta text-[10px] opacity-55">{item.hint}</span>
                    )}
                    <span
                      className="font-mono-meta text-[9px] uppercase px-1.5 py-0.5 rounded-md opacity-60"
                      style={{ backgroundColor: 'var(--bg-hover)' }}
                    >
                      {item.group}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div
          className="px-4 py-2 border-t flex items-center justify-between font-mono-meta text-[10px] opacity-60"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <span>↑↓ Navigate · ↵ Run · Esc Close</span>
          <span>MARTSA! COMMAND</span>
        </div>
      </div>
    </div>
  );
};
