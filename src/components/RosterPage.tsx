import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Plus,
  Minus,
  Box,
  Trash2,
  AlertTriangle,
  Sparkles,
  X,
  Pencil,
  Save,
  CheckCircle2,
  Upload,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { martsaGuard } from '../utils/martsaGuard';
import { SECTION_COLORS, SECTION_LABELS, STARTER_TEMPLATES } from '../data/instruments';
import { TEN_MIN_SHOW_PRESETS } from '../data/exampleShows';
import { PARADE_EXAMPLE_PRESETS } from '../data/paradeExamples';
import {
  detectMarkerPreset,
  MARKER_PRESETS,
  PURPOSE_META,
  type MarkerPresetId,
} from '../data/drillMeta';
import { TiltCard3D } from './TiltCard3D';
import { AnimatedPerformerFigure } from './AnimatedPerformerFigure';
import { MiniParadePreview } from './MiniParadePreview';
import { MarkerStylePicker } from './MarkerStylePicker';
import { JiggyBandShieldIcon, JiggyDrillBinderIcon } from './JiggyIcons';
import {
  decryptMartsaJson,
  isEncryptedMartsaEnvelope,
} from '../utils/securityGuard';
import { parseRosterSpreadsheetText } from '../utils/csvRosterImport';
import type { SharedShowPayload } from '../utils/shareDrill';
import type {
  DrillPurpose,
  InstrumentDefinition,
  PropObject,
  PropType,
  SectionCategory,
  VenueMarkersConfig,
} from '../types/band';

const FILTER_SECTIONS: Array<{ id: SectionCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Sections' },
  { id: 'brass', label: 'Brass' },
  { id: 'woodwinds', label: 'Woodwinds' },
  { id: 'percussion', label: 'Percussion' },
  { id: 'colorguard', label: 'Color Guard' },
  { id: 'majorettes', label: 'Majorettes' },
  { id: 'props_crew', label: 'Props Crew' },
  { id: 'leadership', label: 'Leadership' },
  { id: 'custom', label: 'Custom' },
];

type DeleteTarget =
  | { kind: 'instrument'; item: InstrumentDefinition; activeCount: number }
  | { kind: 'prop'; item: PropObject };

interface PendingInstrumentEdit {
  original: InstrumentDefinition;
  draft: {
    name: string;
    shortCode: string;
    category: SectionCategory;
    defaultColor: string;
  };
  activeCount: number;
}

type PendingRosterChange =
  | {
      kind: 'reduce-count';
      inst: InstrumentDefinition;
      fromCount: number;
      toCount: number;
      removedCodes: string[];
    }
  | {
      kind: 'add-count';
      inst: InstrumentDefinition;
      fromCount: number;
      toCount: number;
      addedCount: number;
    }
  | {
      kind: 'load-template';
      templateId: string;
      templateName: string;
      templateBadge: string;
    };

export const RosterPage: React.FC<{ onStartNewDrill?: () => void }> = ({ onStartNewDrill }) => {
  const {
    showName,
    bandName,
    setBandName,
    drillMode,
    paradeConfig,
    transferRosterToMode,
    loadParadeExample,
    bandLogoUrl,
    setBandLogoUrl,
    uniformColors,
    setUniformColors,
    activeDrillId,
    activeDrillPurpose,
    activeDrillVenueName,
    activeDrillDate,
    savedDrills,
    venue,
    setShowName,
    updateActiveDrillMeta,
    instruments,
    performers,
    props,
    sets,
    saveCurrentDrillToLibrary,
    loadDrillFromLibrary,
    loadSharedShowPayload,
    setInstrumentCount,
    updatePerformer,
    addCustomInstrument,
    updateInstrument,
    removeInstrument,
    loadTemplate,
    addProp,
    deleteProp,
    placeStationaryPerformersInZone,
    arrangePitSectionLayout,
    createNewDrill,
    loadTenMinuteExampleShow,
    setActiveStep,
  } = useBandStore();

  const [showUniformDesigner, setShowUniformDesigner] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvDraftText, setCsvDraftText] = useState(
    'Name, Instrument, Gender\nMaria Santos, Trumpet, Female\nJuan Cruz, Snare Drum, Male\nAna Reyes, Alto Saxophone, Female\nCarlos Tan, Bell Lyre, Male'
  );
  const csvFileRef = useRef<HTMLInputElement>(null);

  const parsedCsvPreview = useMemo(
    () => (showCsvImport ? parseRosterSpreadsheetText(csvDraftText, instruments) : { rows: [], skipped: 0 }),
    [showCsvImport, csvDraftText, instruments]
  );

  const handleApplyCsvRoster = () => {
    const { rows } = parsedCsvPreview;
    if (rows.length === 0) return;
    const grouped = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = grouped.get(r.instrumentId) ?? [];
      list.push(r);
      grouped.set(r.instrumentId, list);
    }
    for (const [instId, list] of grouped.entries()) {
      const existingCount = useBandStore
        .getState()
        .performers.filter((p) => p.instrumentId === instId).length;
      if (list.length > existingCount) {
        setInstrumentCount(instId, list.length);
      }
      const updatedOfInst = useBandStore
        .getState()
        .performers.filter((p) => p.instrumentId === instId);
      list.forEach((row, idx) => {
        const target = updatedOfInst[idx];
        if (target) {
          updatePerformer(target.id, { name: row.name, gender: row.gender });
        }
      });
    }
    setShowCsvImport(false);
    martsaGuard.notify({
      tag: 'ROSTER IMPORTED',
      title: `Imported ${rows.length} students from CSV / Spreadsheet`,
      description: 'Assigned exact instruments, names & 3D genders cleanly.',
      tone: 'success',
    });
  };
  const [pitZone, setPitZone] = useState<'front' | 'back'>('front');
  const [pitSpacing, setPitSpacing] = useState<'tight' | 'normal' | 'wide'>('normal');

  const [activeFilter, setActiveFilter] = useState<SectionCategory | 'all'>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showNewDrillWarn, setShowNewDrillWarn] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [pendingRosterChange, setPendingRosterChange] = useState<PendingRosterChange | null>(null);

  // Edit Drill Details modal right from 01 Roster menu!
  const [showEditDetailsModal, setShowEditDetailsModal] = useState(false);
  const [detailName, setDetailName] = useState(showName);
  const [detailPurpose, setDetailPurpose] = useState<DrillPurpose>(activeDrillPurpose ?? 'halftime');
  const [detailVenue, setDetailVenue] = useState(activeDrillVenueName ?? '');
  const [detailDate, setDetailDate] = useState(activeDrillDate ?? '');
  const [detailNotes, setDetailNotes] = useState(sets[0]?.notes ?? '');
  const [detailMarkerPreset, setDetailMarkerPreset] = useState<MarkerPresetId>(
    detectMarkerPreset(venue.markers)
  );
  const [detailCustomMarkers, setDetailCustomMarkers] = useState<Partial<VenueMarkersConfig>>(
    venue.markers ?? {}
  );

  const handleOpenEditDetails = () => {
    if (onStartNewDrill) {
      onStartNewDrill();
      return;
    }
    setDetailName(showName);
    setDetailPurpose(activeDrillPurpose ?? 'halftime');
    setDetailVenue(activeDrillVenueName ?? '');
    setDetailDate(activeDrillDate ?? '');
    setDetailNotes(sets[0]?.notes ?? '');
    setDetailMarkerPreset(detectMarkerPreset(venue.markers));
    setDetailCustomMarkers({ ...(venue.markers ?? {}) });
    setShowEditDetailsModal(true);
  };

  // Show Rename + Save + Confirm state
  const [isRenamingShow, setIsRenamingShow] = useState(false);
  const [draftShowName, setDraftShowName] = useState(showName);
  const [prevShowName, setPrevShowName] = useState(showName);
  if (showName !== prevShowName) {
    setPrevShowName(showName);
    setDraftShowName(showName);
  }
  const [pendingRename, setPendingRename] = useState<{ from: string; to: string } | null>(null);

  // Edit Instrument + Save + Confirm state
  const [editingInst, setEditingInst] = useState<InstrumentDefinition | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editCategory, setEditCategory] = useState<SectionCategory>('brass');
  const [editColor, setEditColor] = useState('#f59e0b');
  const [pendingInstEdit, setPendingInstEdit] = useState<PendingInstrumentEdit | null>(null);

  // Add New Instrument modal state
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newCategory, setNewCategory] = useState<SectionCategory>('custom');
  const [newColor, setNewColor] = useState('#10b981');
  const [newInitialCount, setNewInitialCount] = useState(4);

  // Saved confirmation toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const rosterFileInputRef = useRef<HTMLInputElement>(null);
  const bandLogoInputRef = useRef<HTMLInputElement>(null);

  const handleUploadBandLogo = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const maxSide = 512;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          setBandLogoUrl(c.toDataURL('image/png'));
        } else {
          setBandLogoUrl(src);
        }
        martsaGuard.notify({
          tag: 'BAND LOGO UPDATED',
          title: 'School / Band Logo stamped on 3D Stadium',
          description: 'Visible on the 50-yard line turf and Drum Major Podium. Upload Flag & Backdrop art in 02 Stage → Tools.',
          tone: 'success',
        });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  // Strictly filter saved drill files by active mode so Showdown (Persis) NEVER leaks into Street Parade!
  const localSavedDrills = useMemo(
    () =>
      savedDrills.filter(
        (d) =>
          !d.archived &&
          (d.drillMode ?? (d.venue?.type === 'parade' ? 'parade' : 'showdown')) === drillMode
      ),
    [savedDrills, drillMode]
  );

  const handleImportFromComputer = (file: File) => {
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
            confirmLabel: 'Unlock & Load',
          });
          if (!pw) return;
          try {
            parsedRaw = JSON.parse(await decryptMartsaJson(parsedRaw, pw.trim()));
          } catch {
            setToastMsg('Wrong password — could not unlock encrypted .martsa file.');
            return;
          }
        }
        const parsed = parsedRaw as SharedShowPayload;
        if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.performers)) {
          setToastMsg('Invalid file — please pick a valid .martsa.json drill file.');
          return;
        }
        saveCurrentDrillToLibrary(false);
        loadSharedShowPayload(parsed);
        saveCurrentDrillToLibrary(true, parsed.showName || 'Imported Drill');
        setToastMsg(`Loaded "${parsed.showName}" (${parsed.sets.length} Sets)!`);
      } catch {
        setToastMsg('Could not read file — make sure it is a .martsa.json file.');
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const countByInstrument = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of performers) {
      map[p.instrumentId] = (map[p.instrumentId] ?? 0) + 1;
    }
    return map;
  }, [performers]);

  const summary = useMemo(() => {
    const instMap = new Map(instruments.map((i) => [i.id, i]));
    let musicians = 0;
    let visual = 0;
    let support = 0;
    for (const p of performers) {
      const cat = instMap.get(p.instrumentId)?.category;
      if (cat === 'brass' || cat === 'woodwinds' || cat === 'percussion') musicians++;
      else if (cat === 'colorguard' || cat === 'majorettes') visual++;
      else support++;
    }
    return { total: performers.length, musicians, visual, support };
  }, [performers, instruments]);

  const visibleInstruments = useMemo(() => {
    if (activeFilter === 'all') return instruments;
    return instruments.filter((i) => i.category === activeFilter);
  }, [instruments, activeFilter]);

  // --- Safe Roster Count & Preset Handlers (warns whenever you have active Sets!) ---
  const handleRequestCountChange = (inst: InstrumentDefinition, rawNext: number) => {
    const nextCount = Math.max(0, Math.min(120, Math.floor(rawNext)));
    const existing = performers.filter((p) => p.instrumentId === inst.id);
    if (nextCount === existing.length) return;

    if (sets.length > 1 && nextCount < existing.length) {
      const removedCodes = existing.slice(nextCount).map((p) => p.code);
      setPendingRosterChange({
        kind: 'reduce-count',
        inst,
        fromCount: existing.length,
        toCount: nextCount,
        removedCodes,
      });
      return;
    }

    if (sets.length > 1 && nextCount > existing.length) {
      setPendingRosterChange({
        kind: 'add-count',
        inst,
        fromCount: existing.length,
        toCount: nextCount,
        addedCount: nextCount - existing.length,
      });
      return;
    }

    setInstrumentCount(inst.id, nextCount);
  };

  const handleRequestTemplateLoad = (tpl: { id: string; name: string; badge: string }) => {
    if (sets.length > 1) {
      setPendingRosterChange({
        kind: 'load-template',
        templateId: tpl.id,
        templateName: tpl.name,
        templateBadge: tpl.badge,
      });
      return;
    }
    loadTemplate(tpl.id);
  };

  const executePendingRosterChange = (saveBackupFirst: boolean) => {
    if (!pendingRosterChange) return;
    if (saveBackupFirst) {
      saveCurrentDrillToLibrary(true, `${showName} (Before Roster Change)`);
    }
    if (pendingRosterChange.kind === 'reduce-count') {
      setInstrumentCount(pendingRosterChange.inst.id, pendingRosterChange.toCount);
      setToastMsg(
        saveBackupFirst
          ? `Backup saved & updated ${pendingRosterChange.inst.name} to ${pendingRosterChange.toCount}`
          : `Updated ${pendingRosterChange.inst.name} to ${pendingRosterChange.toCount} across all ${sets.length} Sets`
      );
    } else if (pendingRosterChange.kind === 'add-count') {
      setInstrumentCount(pendingRosterChange.inst.id, pendingRosterChange.toCount);
      setToastMsg(
        saveBackupFirst
          ? `Backup saved & staged +${pendingRosterChange.addedCount} ${pendingRosterChange.inst.name} safely!`
          : `Staged +${pendingRosterChange.addedCount} ${pendingRosterChange.inst.name} safely in ${pendingRosterChange.inst.isStationary ? 'Pit Zone' : 'Back Staging'}!`
      );
    } else {
      loadTemplate(pendingRosterChange.templateId);
      setToastMsg(
        saveBackupFirst
          ? `Backup saved & loaded "${pendingRosterChange.templateName}"!`
          : `Loaded "${pendingRosterChange.templateName}"!`
      );
    }
    setPendingRosterChange(null);
  };

  // --- Show Rename Handlers ---

  const handleRequestRenameSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draftShowName.trim();
    if (!trimmed) return;
    if (trimmed === showName) {
      setIsRenamingShow(false);
      return;
    }
    setPendingRename({ from: showName, to: trimmed });
  };

  const handleConfirmRename = () => {
    if (!pendingRename) return;
    setShowName(pendingRename.to);
    setIsRenamingShow(false);
    setToastMsg(`Show renamed to "${pendingRename.to}"`);
    setPendingRename(null);
  };

  // --- Edit Instrument Handlers ---
  const handleOpenEditInstrument = (inst: InstrumentDefinition) => {
    setEditingInst(inst);
    setEditName(inst.name);
    setEditCode(inst.shortCode);
    setEditCategory(inst.category);
    setEditColor(inst.defaultColor);
  };

  const handleRequestEditSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInst || !editName.trim()) return;
    const cleanCode = (editCode.trim() || editName.trim().slice(0, 2)).toUpperCase().slice(0, 3);
    setPendingInstEdit({
      original: editingInst,
      draft: {
        name: editName.trim(),
        shortCode: cleanCode,
        category: editCategory,
        defaultColor: editColor,
      },
      activeCount: countByInstrument[editingInst.id] ?? 0,
    });
  };

  const handleConfirmEditSave = () => {
    if (!pendingInstEdit) return;
    const { original, draft } = pendingInstEdit;
    updateInstrument(original.id, {
      name: draft.name,
      shortCode: draft.shortCode,
      category: draft.category,
      defaultColor: draft.defaultColor,
    });
    setToastMsg(`Saved changes to "${draft.name}"`);
    setPendingInstEdit(null);
    setEditingInst(null);
  };

  // --- Add New Instrument Handler ---
  const handleCreateInstrument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addCustomInstrument(
      {
        name: newName.trim(),
        shortCode: newCode.trim() || newName.trim().slice(0, 2),
        category: newCategory,
        defaultColor: newColor,
        shape:
          newCategory === 'brass'
            ? 'circle'
            : newCategory === 'woodwinds'
              ? 'diamond'
              : newCategory === 'percussion'
                ? 'square'
                : newCategory === 'colorguard'
                  ? 'star'
                  : newCategory === 'majorettes'
                    ? 'triangle'
                    : 'hexagon',
        symbol: newName.trim()[0].toUpperCase(),
      },
      newInitialCount
    );
    setToastMsg(`Added "${newName.trim()}" to roster`);
    setNewName('');
    setNewCode('');
    setNewInitialCount(4);
    setShowAddModal(false);
  };

  // --- Delete Confirmation Handler ---
  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'instrument') {
      removeInstrument(deleteTarget.item.id);
      setToastMsg(`Removed "${deleteTarget.item.name}"`);
    } else {
      deleteProp(deleteTarget.item.id);
      setToastMsg(`Removed prop "${deleteTarget.item.label}"`);
    }
    setDeleteTarget(null);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 pb-14 pt-2">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* === 1. ANIMATED LIVE PARADE HERO CARD === */}
        <div
          className="rounded-3xl border-2 p-4 sm:p-6 space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-strong)',
          }}
        >
          {/* Live 60 FPS Marching Showcase */}
          <MiniParadePreview />

          {/* Title (with Rename + Save) + Live Stats + Launch Stage CTA */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
            <div className="space-y-1.5 min-w-0 flex-1">
              <div
                className="flex items-center gap-2 font-mono-meta text-[10px] uppercase tracking-widest"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>{drillMode === 'parade' ? '01 · STREET PARADE CORPS' : '01 · ENSEMBLE BUILDER'}</span>
                <span>·</span>
                <span>{summary.musicians} MUSICIANS</span>
                <span>·</span>
                <span>{summary.visual} GUARD &amp; MAJ</span>
                <span>·</span>
                <span>{summary.support} PROPS &amp; LEAD</span>
              </div>

              {/* Band Identity + Prominent Band Logo Crest Card (50-yd Turf & DM Podium) */}
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <input
                  ref={bandLogoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadBandLogo(f);
                    e.target.value = '';
                  }}
                />

                {/* Dedicated Band Crest Tile — impossible to miss, clean Swiss editorial framing */}
                <div
                  className="inline-flex items-center gap-3 pl-2 pr-2.5 py-2 rounded-xl border-l-[3px] border"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                    borderLeftColor: '#E5482B',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => bandLogoInputRef.current?.click()}
                    title="Click to upload or replace your School / Band Logo (50-yard line turf & Drum Major Podium)"
                    className="w-11 h-11 rounded-lg border border-dashed flex items-center justify-center overflow-hidden shrink-0 cursor-pointer transition-colors hover:border-[#E5482B]"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: bandLogoUrl ? 'var(--border-strong)' : 'rgba(229,72,43,0.45)',
                    }}
                  >
                    {bandLogoUrl ? (
                      <img
                        src={bandLogoUrl}
                        alt="Band Crest"
                        className="w-full h-full object-contain p-0.5"
                      />
                    ) : (
                      <JiggyBandShieldIcon size={22} />
                    )}
                  </button>

                  <div className="min-w-0">
                    {bandName && (
                      <button
                        type="button"
                        onClick={handleOpenEditDetails}
                        title="Click to edit Band Name & Drill Details"
                        className="block font-display text-sm font-extrabold tracking-tight leading-tight hover:text-[#E5482B] transition-colors cursor-pointer text-left truncate max-w-[220px]"
                      >
                        {bandName}
                      </button>
                    )}
                    <div className="flex items-center gap-1.5 mt-1">
                      <button
                        type="button"
                        onClick={() => bandLogoInputRef.current?.click()}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold cursor-pointer transition-colors bg-[#E5482B] text-white hover:opacity-90"
                      >
                        <Upload className="w-3 h-3" />
                        <span>{bandLogoUrl ? 'Change Band Logo' : 'Upload Band Logo'}</span>
                      </button>
                      <span
                        className="font-mono-meta text-[9px] uppercase tracking-wider"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {drillMode === 'parade' ? 'Band Crest · Parade PDF' : '50-yd Turf · Podium'}
                      </span>
                      {bandLogoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setBandLogoUrl(undefined);
                            martsaGuard.notify({
                              tag: 'LOGO REMOVED',
                              title: 'Cleared Band Logo from turf & podium',
                              tone: 'info',
                            });
                          }}
                          title="Remove Band Logo"
                          className="p-0.5 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3D Uniform & Plume Designer Trigger */}
                <button
                  type="button"
                  onClick={() => setShowUniformDesigner((v) => !v)}
                  title="Customize your band's 3D Jacket, Bib/Sash, Trousers, Plume & Flag colors"
                  className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl border cursor-pointer transition-colors hover:border-[#E5482B]"
                  style={{
                    backgroundColor: showUniformDesigner ? 'var(--bg-panel)' : 'var(--bg-card)',
                    borderColor: showUniformDesigner ? '#E5482B' : 'var(--border-strong)',
                  }}
                >
                  <div className="flex items-center -space-x-1">
                    {[
                      uniformColors.jacket,
                      uniformColors.bib,
                      uniformColors.trousers,
                      uniformColors.plume,
                      uniformColors.flag,
                    ].map((hex, i) => (
                      <span
                        key={i}
                        className="w-3.5 h-3.5 rounded-full border border-white/80 shadow-xs"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <div className="text-left">
                    <div className="text-[11px] font-extrabold leading-tight">3D Uniforms</div>
                    <div className="font-mono-meta text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                      {showUniformDesigner ? 'Hide Palette' : 'Jacket · Plume · Flag'}
                    </div>
                  </div>
                </button>
              </div>

              {/* Clean Swiss-Editorial 3D Uniform & Plume Designer Panel */}
              {showUniformDesigner && (
                <div
                  className="mt-2 p-3 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                      3D UNIFORM &amp; PLUME DESIGNER · LIVE ON STAGE, TIMELINE &amp; POV
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {[
                        { label: 'Crimson Gold', colors: { jacket: '#991b1b', bib: '#fef3c7', trousers: '#18181b', plume: '#facc15', flag: '#dc2626' } },
                        { label: 'Royal Navy', colors: { jacket: '#1e3a8a', bib: '#f8fafc', trousers: '#0f172a', plume: '#38bdf8', flag: '#2563eb' } },
                        { label: 'Emerald Gold', colors: { jacket: '#065f46', bib: '#fef9c3', trousers: '#111827', plume: '#f59e0b', flag: '#10b981' } },
                        { label: 'Onyx Flame', colors: { jacket: '#18181b', bib: '#f8fafc', trousers: '#09090b', plume: '#E5482B', flag: '#E5482B' } },
                        { label: 'Maroon Cream', colors: { jacket: '#7f1d1d', bib: '#fffbeb', trousers: '#27272a', plume: '#fbbf24', flag: '#b91c1c' } },
                        { label: 'Regal Purple', colors: { jacket: '#581c87', bib: '#f8fafc', trousers: '#18181b', plume: '#e9d5ff', flag: '#a855f7' } },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setUniformColors(preset.colors)}
                          className="px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:border-[#E5482B]"
                          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: preset.colors.jacket }} />
                          <span>{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(
                      [
                        { key: 'jacket', label: 'Jacket' },
                        { key: 'bib', label: 'Bib / Sash' },
                        { key: 'trousers', label: 'Trousers' },
                        { key: 'plume', label: 'Shako Plume' },
                        { key: 'flag', label: 'Guard Flag' },
                      ] as const
                    ).map((slot) => (
                      <label
                        key={slot.key}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer"
                        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                      >
                        <input
                          type="color"
                          value={uniformColors[slot.key]}
                          onChange={(e) => setUniformColors({ [slot.key]: e.target.value })}
                          className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-extrabold leading-tight truncate">{slot.label}</div>
                          <div className="font-mono-meta text-[9px] uppercase" style={{ color: 'var(--text-secondary)' }}>
                            {uniformColors[slot.key]}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {!isRenamingShow ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1
                      onClick={handleOpenEditDetails}
                      title="Click to edit drill details"
                      className="text-2xl sm:text-3xl font-extrabold tracking-tight truncate cursor-pointer hover:opacity-80"
                    >
                      {showName}
                    </h1>
                    {activeDrillPurpose && PURPOSE_META[activeDrillPurpose] && (
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider"
                        style={{
                          backgroundColor: PURPOSE_META[activeDrillPurpose].color + '22',
                          color: PURPOSE_META[activeDrillPurpose].color,
                        }}
                      >
                        {PURPOSE_META[activeDrillPurpose].label}
                      </span>
                    )}
                    <button
                      onClick={handleOpenEditDetails}
                      className="px-3 py-1 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Pencil className="w-3 h-3 text-sky-500" />
                      <span>Edit Details</span>
                    </button>
                  </div>

                  {/* Reflected Drill Details Strip: Venue, Date, Field Markers & Note */}
                  <div
                    className="flex flex-wrap items-center gap-2 text-[11px] font-semibold"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {activeDrillVenueName && (
                      <span className="px-2.5 py-0.5 rounded-full border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                        📍 {activeDrillVenueName}
                      </span>
                    )}
                    {activeDrillDate && (
                      <span className="px-2.5 py-0.5 rounded-full border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                        📅 {activeDrillDate}
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                      {drillMode === 'parade' ? (
                        <>
                          Route:{' '}
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {paradeConfig.routeStyle === 'city-oval'
                              ? 'City Oval'
                              : paradeConfig.routeStyle === 'oval'
                              ? 'Sports Oval'
                              : 'City Street'}{' '}
                            · {paradeConfig.filesWide} Files · {paradeConfig.cadenceBpm} BPM
                          </strong>
                        </>
                      ) : (
                        <>
                          Markers:{' '}
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {MARKER_PRESETS.find((m) => m.id === detectMarkerPreset(venue.markers))?.label ??
                              'PH Dual-Color'}
                          </strong>
                        </>
                      )}
                    </span>
                    {sets[0]?.notes && (
                      <span className="truncate max-w-xs italic opacity-85">
                        &ldquo;{sets[0].notes}&rdquo;
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleRequestRenameSave}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={draftShowName}
                    onChange={(e) => setDraftShowName(e.target.value)}
                    aria-label="Edit Show Name"
                    autoFocus
                    className="text-xl sm:text-2xl font-extrabold tracking-tight px-3 py-1 rounded-xl border-2 bg-transparent outline-none flex-1 min-w-[200px]"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                  <button
                    type="submit"
                    disabled={!draftShowName.trim()}
                    className="btn-tactile px-4 py-2 rounded-full text-xs font-bold border-2 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--accent-color)',
                      color: 'var(--accent-text)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Name</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftShowName(showName);
                      setIsRenamingShow(false);
                    }}
                    className="px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div
                className="px-4 py-2 rounded-2xl border-2 flex items-baseline gap-2"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <span className="text-2xl font-black tabular-nums">{summary.total}</span>
                <span
                  className="font-mono-meta text-[10px] uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Total Players
                </span>
              </div>

              <button
                onClick={() => setShowNewDrillWarn(true)}
                title="Save current drill and start a brand-new Band Drill from scratch"
                className="btn-tactile px-4 py-3 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer border"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--text-primary)',
                  borderColor: 'var(--border-color)',
                }}
              >
                <Plus className="w-3.5 h-3.5 text-[#E5482B]" />
                <span>New Drill</span>
              </button>

              {performers.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const targetMode = drillMode === 'parade' ? 'showdown' : 'parade';
                    const targetLabel = targetMode === 'parade' ? 'Street Parade' : 'Showdown Field';
                    const ok = await martsaGuard.confirm({
                      tag: 'ROSTER TRANSFER',
                      title: `Transfer all ${performers.length} players to ${targetLabel}?`,
                      description: `Copies every exact player (names, codes, avatars, genders, instruments, 3D uniforms & band logo) into a fresh ${targetLabel} drill. Your current "${showName}" drill stays safely saved in your library.`,
                      confirmLabel: `Transfer to ${targetLabel}`,
                      cancelLabel: 'Cancel',
                      tone: 'warning',
                    });
                    if (ok) {
                      transferRosterToMode(targetMode);
                    }
                  }}
                  title={
                    drillMode === 'parade'
                      ? `Copy all ${performers.length} exact players (names, codes, avatars, uniforms) into Showdown Field mode`
                      : `Copy all ${performers.length} exact players (names, codes, avatars, uniforms) into Street Parade mode`
                  }
                  className="btn-tactile px-4 py-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer border"
                  style={{
                    backgroundColor:
                      drillMode === 'parade'
                        ? 'rgba(14, 165, 233, 0.12)'
                        : 'rgba(245, 158, 11, 0.14)',
                    color: drillMode === 'parade' ? '#0284c7' : '#b45309',
                    borderColor:
                      drillMode === 'parade'
                        ? 'rgba(14, 165, 233, 0.45)'
                        : 'rgba(245, 158, 11, 0.5)',
                  }}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>
                    {drillMode === 'parade' ? 'Transfer → Showdown' : 'Transfer → Parade'}
                  </span>
                </button>
              )}

              <button
                onClick={() => setActiveStep('stage')}
                className="btn-tactile px-5 py-3 rounded-full text-sm font-bold flex items-center gap-2 cursor-pointer border-2"
                style={{
                  backgroundColor: 'var(--accent-color)',
                  color: 'var(--accent-text)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <span>{drillMode === 'parade' ? 'Launch Parade Route' : 'Launch Stage'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Sleek Inline Quick-Start Preset Strip */}
          <div
            className="pt-3 border-t flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <span
              className="flex items-center gap-1.5 font-mono-meta text-[11px] uppercase tracking-wider"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Quick Presets:
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowCsvImport(true)}
                className="btn-tactile px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer flex items-center gap-1.5 hover:border-emerald-500"
                style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  borderColor: 'rgba(16, 185, 129, 0.45)',
                  color: '#059669',
                }}
                title="Paste from Excel / Google Sheets or upload a .csv file to populate student names & instruments in 2 seconds"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import CSV / Excel</span>
              </button>
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => handleRequestTemplateLoad(tpl)}
                  className="btn-tactile px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer flex items-center gap-1.5"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span>{tpl.name}</span>
                  <span
                    className="font-mono-meta text-[10px] px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {tpl.badge}
                  </span>
                </button>
              ))}
            </div>
          </div>
          {/* Mode-Isolated Examples: Street Parade Drills in Parade Mode vs. 10-Min Showdown Demos (Persis) ONLY in Showdown! */}
          {drillMode === 'parade' ? (
            <div
              className="pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <span className="flex items-center gap-1.5 font-mono-meta text-[11px] uppercase tracking-wider shrink-0 text-amber-600 dark:text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                Parade Example Drills:
              </span>
              <div className="flex flex-wrap gap-2">
                {PARADE_EXAMPLE_PRESETS.map((demo) => (
                  <button
                    key={demo.id}
                    onClick={() => loadParadeExample(demo.id)}
                    title={`${demo.title} — ${demo.subtitle}`}
                    className="btn-tactile px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer flex items-center gap-1.5 hover:border-amber-500"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span>{demo.title}</span>
                    <span className="font-mono-meta text-[9.5px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
                      {demo.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div
              className="pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <span
                className="flex items-center gap-1.5 font-mono-meta text-[11px] uppercase tracking-wider shrink-0"
                style={{ color: 'var(--accent-color)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                10-Min Demo Shows:
              </span>
              <div className="flex flex-wrap gap-2">
                {TEN_MIN_SHOW_PRESETS.map((demo) => (
                  <button
                    key={demo.id}
                    onClick={() => loadTenMinuteExampleShow(demo.id)}
                    title={`${demo.title} — ${demo.subtitle} (${demo.durationBadge})`}
                    className="btn-tactile px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer flex items-center gap-1.5 hover:border-[#E5482B]"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span>{demo.title.replace(' 10-Min', '')}</span>
                    <span className="font-mono-meta text-[9.5px] px-1.5 py-0.5 rounded-full bg-[#E5482B]/15 text-[#E5482B] whitespace-nowrap shrink-0">
                      {demo.durationBadge}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Your Saved Drill Files on This Computer (Clean Anti-AI-Slop File Strip + Import .martsa) */}
          <div
            className="pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <input
              ref={rosterFileInputRef}
              type="file"
              accept=".json,.martsa.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportFromComputer(f);
                e.target.value = '';
              }}
            />
            <span
              className="flex items-center gap-1.5 font-mono-meta text-[11px] uppercase tracking-wider shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            >
              <JiggyDrillBinderIcon size={14} />
              <span>Your Drill Files ({localSavedDrills.length}):</span>
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {localSavedDrills.map((d) => {
                const isOpen = d.id === activeDrillId;
                return (
                  <button
                    key={d.id}
                    onClick={() => {
                      if (!isOpen) {
                        loadDrillFromLibrary(d.id);
                        setToastMsg(`Opened "${d.name}"`);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors hover:border-[#E5482B]"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: isOpen ? '#E5482B' : 'var(--border-color)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {isOpen && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />}
                    <span className="truncate max-w-[150px]">{d.name}</span>
                    <span className="font-mono-meta text-[10px] opacity-55 shrink-0">
                      {d.sets.length}s · {d.performers.length}p
                    </span>
                  </button>
                );
              })}

              <button
                onClick={() => rosterFileInputRef.current?.click()}
                title="Load a .martsa.json formation file from your computer"
                className="px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-[#E5482B] transition-colors"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <Upload className="w-3 h-3 text-[#E5482B]" />
                <span>Open .martsa File</span>
              </button>
            </div>
          </div>
        </div>

        {/* === 2. SECTION FILTER PILLS + PROMINENT ADD NEW INSTRUMENT BUTTON === */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_SECTIONS.map((sec) => {
              const active = activeFilter === sec.id;
              return (
                <button
                  key={sec.id}
                  onClick={() => setActiveFilter(sec.id)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5"
                  style={{
                    backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                    borderColor: active ? 'var(--border-strong)' : 'var(--border-color)',
                  }}
                >
                  {sec.id !== 'all' && (
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: SECTION_COLORS[sec.id] }}
                    />
                  )}
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="btn-tactile px-4 py-2 rounded-full text-xs font-bold border-2 flex items-center gap-1.5 cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Plus className="w-4 h-4" />
            <span>Add New Instrument</span>
          </button>
        </div>

        {/* === 3. 3D-TILT COLLECTIBLE INSTRUMENT CARDS GRID === */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {visibleInstruments.map((inst) => {
            const count = countByInstrument[inst.id] ?? 0;
            const hasPlayers = count > 0;

            return (
              <TiltCard3D
                key={inst.id}
                accentColor={inst.defaultColor}
                active={hasPlayers}
                className="p-4 flex flex-col justify-between"
              >
                {/* Top Row: Section Tag + Edit & Delete Buttons */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono-meta text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full truncate"
                    style={{
                      backgroundColor: inst.defaultColor + '22',
                      color: inst.defaultColor,
                    }}
                  >
                    {inst.shortCode} · {SECTION_LABELS[inst.category]}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEditInstrument(inst);
                      }}
                      title={`Edit ${inst.name}`}
                      className="p-1.5 rounded-full opacity-60 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-all cursor-pointer"
                      aria-label={`Edit ${inst.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget({
                          kind: 'instrument',
                          item: inst,
                          activeCount: count,
                        });
                      }}
                      title={`Remove ${inst.name}`}
                      className="p-1.5 rounded-full opacity-55 hover:opacity-100 hover:bg-red-500/15 hover:text-red-500 transition-all cursor-pointer"
                      aria-label={`Delete ${inst.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Middle: Animated 2.5D Marching Figure + Name */}
                <div className="flex items-center gap-3 my-3">
                  <div
                    className="w-16 h-16 rounded-2xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: hasPlayers ? inst.defaultColor + '66' : 'var(--border-color)',
                    }}
                  >
                    <AnimatedPerformerFigure
                      instrumentId={inst.id}
                      category={inst.category}
                      color={inst.defaultColor}
                      size={58}
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm leading-tight truncate">{inst.name}</h3>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {count === 0
                        ? 'Not in formation'
                        : count === 1
                          ? '1 active player'
                          : `${count} active players`}
                    </p>
                  </div>
                </div>

                {/* Bottom: Tactile 3D Stepper */}
                <div
                  className="flex items-center justify-between p-1 rounded-full border"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <button
                    onClick={() => handleRequestCountChange(inst, count - 1)}
                    disabled={count === 0}
                    className="w-8 h-8 rounded-full border flex items-center justify-center disabled:opacity-30 cursor-pointer transition-transform active:scale-90"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-strong)',
                    }}
                    aria-label={`Decrease ${inst.name}`}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>

                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={count}
                    onChange={(e) => handleRequestCountChange(inst, Number(e.target.value))}
                    aria-label={`${inst.name} player count`}
                    className="w-14 text-center text-base font-extrabold tabular-nums bg-transparent outline-none"
                  />

                  <button
                    onClick={() => handleRequestCountChange(inst, count + 1)}
                    className="w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-transform active:scale-90"
                    style={{
                      backgroundColor: hasPlayers ? inst.defaultColor : 'var(--accent-color)',
                      borderColor: 'var(--border-strong)',
                      color: '#ffffff',
                    }}
                    aria-label={`Increase ${inst.name}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Stationary Zone Placement Picker (Front Pit / Back Stage / Left / Right) */}
                {inst.isStationary && count > 0 && (() => {
                  const instPerfs = performers.filter((p) => p.instrumentId === inst.id);
                  const activeZone = instPerfs[0]?.stationaryZone ?? inst.defaultStationaryZone ?? 'front';
                  return (
                    <div
                      className="mt-2 pt-2 border-t flex items-center justify-between gap-1 text-[10px]"
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      <span className="font-mono-meta font-bold uppercase opacity-75">
                        📌 Place:
                      </span>
                      <div className="flex items-center gap-0.5">
                        {(
                          [
                            ['front', 'Front'],
                            ['back', 'Back'],
                            ['left', 'L'],
                            ['right', 'R'],
                          ] as const
                        ).map(([z, lbl]) => {
                          const on = activeZone === z;
                          return (
                            <button
                              key={z}
                              onClick={() => {
                                placeStationaryPerformersInZone(
                                  instPerfs.map((p) => p.id),
                                  z
                                );
                                setToastMsg(`Placed ${inst.name} at ${lbl === 'L' ? 'Left Wing' : lbl === 'R' ? 'Right Wing' : lbl}!`);
                              }}
                              className="px-1.5 py-0.5 rounded-full font-bold cursor-pointer border transition-colors"
                              style={{
                                backgroundColor: on ? '#06b6d4' : 'transparent',
                                borderColor: on ? '#0e7490' : 'var(--border-color)',
                                color: on ? '#09090b' : 'var(--text-secondary)',
                              }}
                            >
                              {lbl}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </TiltCard3D>
            );
          })}

          {/* Tactile "+ Add New Instrument" Tile at End of Grid */}
          <button
            onClick={() => setShowAddModal(true)}
            className="rounded-2xl border-2 border-dashed p-6 flex flex-col items-center justify-center gap-2.5 text-center transition-all hover:-translate-y-1 cursor-pointer min-h-[188px]"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <span
              className="w-12 h-12 rounded-2xl border-2 flex items-center justify-center anim-float-slow"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Plus className="w-6 h-6" />
            </span>
            <div>
              <div className="font-bold text-sm">Add New Instrument</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Create any custom instrument, dancer, or crew role
              </div>
            </div>
          </button>
        </div>

        {/* === 3.5. STATIONARY PIT SECTION DESIGNER (Marimba, Table Lyre, Glockenspiel, Drumset!) === */}
        {(() => {
          const pitPlayers = performers.filter((p) => p.isStationary);
          if (pitPlayers.length === 0) return null;
          return (
            <div
              className="rounded-3xl border-2 p-5 space-y-4"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: '#06b6d4',
                boxShadow: '4px 5px 0px 0px rgba(6,182,212,0.22)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-widest text-cyan-500">
                    PIT SECTION DESIGNER · {pitPlayers.length} STATIONARY {pitPlayers.length === 1 ? 'INSTRUMENT' : 'INSTRUMENTS'}
                  </div>
                  <h3 className="font-extrabold text-base">
                    Arrange Your Pit Layout (Marimba, Table Lyre, Synths &amp; Drumset)
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    Pick a classic Drum &amp; Lyre Pit arrangement in 1 click — Martsa! automatically opens the apron space and locks them in place.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Zone Selector */}
                  <div
                    className="flex items-center gap-0.5 p-0.5 rounded-full border text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                  >
                    {(
                      [
                        ['front', 'Front Pit'],
                        ['back', 'Back Stage'],
                      ] as const
                    ).map(([z, lbl]) => (
                      <button
                        key={z}
                        onClick={() => setPitZone(z)}
                        className="px-2.5 py-1 rounded-full cursor-pointer transition-colors"
                        style={{
                          backgroundColor: pitZone === z ? '#06b6d4' : 'transparent',
                          color: pitZone === z ? '#09090b' : 'var(--text-secondary)',
                        }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {/* Spacing Selector */}
                  <div
                    className="flex items-center gap-0.5 p-0.5 rounded-full border text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                  >
                    {(['tight', 'normal', 'wide'] as const).map((sp) => (
                      <button
                        key={sp}
                        onClick={() => setPitSpacing(sp)}
                        className="px-2 py-1 rounded-full cursor-pointer capitalize transition-colors"
                        style={{
                          backgroundColor: pitSpacing === sp ? 'var(--accent-color)' : 'transparent',
                          color: pitSpacing === sp ? 'var(--accent-text)' : 'var(--text-secondary)',
                        }}
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 5 Beginner-Friendly 1-Click Pit Layout Presets */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {(
                  [
                    { id: '1-row', title: '1-Row Line', desc: 'Classic straight row' },
                    { id: '2-row', title: '2-Row Parallel', desc: 'Marimbas front, Lyres back' },
                    { id: 'arc', title: 'Curved Arc', desc: 'Graceful semicircle pit' },
                    { id: '2-row-arc', title: '2-Row Arc', desc: 'Full double-tier DLC pit' },
                    { id: 'split-aisle', title: 'Split Aisle', desc: 'Open center entrance' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => {
                      const count = arrangePitSectionLayout(preset.id, pitZone, pitSpacing);
                      setToastMsg(
                        `Arranged ${count} Pit instruments in ${preset.title} (${pitZone === 'front' ? 'Front Pit' : 'Back Stage'})!`
                      );
                    }}
                    className="btn-tactile p-3 rounded-2xl border-2 text-left cursor-pointer hover:-translate-y-0.5 transition-all"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <div className="font-extrabold text-xs">{preset.title}</div>
                    <div className="text-[10px] mt-0.5 leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {preset.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

        {/* === 4. STANDING STAGE PROPS SHELF === */}
        <div
          className="rounded-3xl border-2 p-5 space-y-4"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div
                className="font-mono-meta text-[10px] uppercase tracking-widest"
                style={{ color: 'var(--text-secondary)' }}
              >
                3D STAGE ELEMENTS
              </div>
              <h3 className="font-extrabold text-base flex items-center gap-2">
                <Box className="w-4 h-4" />
                Standing Stage Props ({props.length})
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['backdrop', '+ Stage Wall'],
                  ['podium', '+ DM Podium'],
                  ['arch', '+ Archway'],
                  ['banner', '+ Banner'],
                  ['cart', '+ Prop Cart'],
                ] as Array<[PropType, string]>
              ).map(([type, label]) => (
                <button
                  key={type}
                  onClick={() => addProp(type)}
                  className="btn-tactile px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {props.length > 0 && (
            <div className="flex flex-wrap gap-2.5">
              {props.map((pr) => (
                <div
                  key={pr.id}
                  className="pl-3.5 pr-2 py-1.5 rounded-full border-2 flex items-center gap-2 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: pr.color }} />
                  <span>{pr.label}</span>
                  <button
                    onClick={() => setDeleteTarget({ kind: 'prop', item: pr })}
                    className="p-1 rounded-full hover:bg-red-500/15 text-red-500 cursor-pointer"
                    title={`Delete ${pr.label}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* === CONFIRMATION CARD 1: CONFIRM SHOW RENAME === */}
      {pendingRename && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setPendingRename(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border-2 p-6 space-y-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              boxShadow: '6px 8px 0px 0px var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border-2"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <Save className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <div
                  className="font-mono-meta text-[10px] font-bold uppercase tracking-widest"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  CONFIRM RENAME
                </div>
                <h3 className="font-extrabold text-lg leading-snug">Save new show name?</h3>
              </div>
            </div>

            <div
              className="p-3.5 rounded-2xl border space-y-2 text-xs"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div>
                <div className="font-mono-meta text-[10px] uppercase" style={{ color: 'var(--text-secondary)' }}>
                  Previous Name
                </div>
                <div className="line-through opacity-70 truncate">{pendingRename.from}</div>
              </div>
              <div>
                <div className="font-mono-meta text-[10px] uppercase" style={{ color: 'var(--text-secondary)' }}>
                  New Name
                </div>
                <div className="font-extrabold text-sm truncate">{pendingRename.to}</div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setPendingRename(null)}
                className="px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Go Back
              </button>
              <button
                onClick={handleConfirmRename}
                className="btn-tactile px-5 py-2 rounded-full text-xs font-bold border-2 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-color)',
                  color: 'var(--accent-text)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                Confirm &amp; Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === MODAL 2: EDIT INSTRUMENT STUDIO === */}
      {editingInst && !pendingInstEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setEditingInst(null)}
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
                <div
                  className="font-mono-meta text-[10px] uppercase tracking-widest"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  EDIT INSTRUMENT · {editingInst.shortCode}
                </div>
                <h2 className="font-extrabold text-base">Customize Instrument</h2>
              </div>
              <button
                onClick={() => setEditingInst(null)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRequestEditSave} className="p-6 space-y-4">
              {/* Live 3D Character Preview */}
              <div
                className="group p-4 rounded-2xl border-2 flex items-center gap-4"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: editColor,
                }}
              >
                <AnimatedPerformerFigure
                  instrumentId={editingInst.id}
                  category={editCategory}
                  color={editColor}
                  size={68}
                />
                <div className="min-w-0">
                  <span
                    className="font-mono-meta text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
                    style={{ backgroundColor: editColor + '22', color: editColor }}
                  >
                    {(editCode || 'ID').toUpperCase()} · {SECTION_LABELS[editCategory]}
                  </span>
                  <div className="font-extrabold text-base mt-1 truncate">
                    {editName.trim() || 'Instrument Name'}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {countByInstrument[editingInst.id] ?? 0} active players on stage
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="col-span-2 text-xs">
                  <span className="block mb-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Instrument / Role Name
                  </span>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm outline-none"
                    style={{ borderColor: 'var(--border-color)' }}
                    required
                    autoFocus
                  />
                </label>
                <label className="text-xs">
                  <span className="block mb-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Short Code
                  </span>
                  <input
                    type="text"
                    maxLength={3}
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm uppercase outline-none"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="col-span-2 text-xs">
                  <span className="block mb-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Section Style
                  </span>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as SectionCategory)}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {(Object.keys(SECTION_LABELS) as SectionCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {SECTION_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs">
                  <span className="block mb-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Color
                  </span>
                  <input
                    type="color"
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value)}
                    className="w-full h-9 rounded-xl cursor-pointer bg-transparent"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingInst(null)}
                  className="px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-tactile px-5 py-2 rounded-full text-xs font-bold border-2 flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-color)',
                    color: 'var(--accent-text)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* === CONFIRMATION CARD 2: CONFIRM INSTRUMENT EDIT === */}
      {pendingInstEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={() => setPendingInstEdit(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border-2 p-6 space-y-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: pendingInstEdit.draft.defaultColor,
              boxShadow: `6px 8px 0px 0px ${pendingInstEdit.draft.defaultColor}`,
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border-2"
                style={{
                  backgroundColor: pendingInstEdit.draft.defaultColor + '22',
                  borderColor: pendingInstEdit.draft.defaultColor,
                  color: pendingInstEdit.draft.defaultColor,
                }}
              >
                <Save className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <div
                  className="font-mono-meta text-[10px] font-bold uppercase tracking-widest"
                  style={{ color: pendingInstEdit.draft.defaultColor }}
                >
                  CONFIRM UPDATE
                </div>
                <h3 className="font-extrabold text-lg leading-snug">
                  Save changes to {pendingInstEdit.original.name}?
                </h3>
              </div>
            </div>

            <div
              className="p-3.5 rounded-2xl border space-y-2 text-xs"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-secondary)' }}>Name</span>
                <span className="font-bold truncate">{pendingInstEdit.draft.name}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-secondary)' }}>Code</span>
                <span className="font-mono-meta font-bold">{pendingInstEdit.draft.shortCode}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-secondary)' }}>Section</span>
                <span className="font-semibold">{SECTION_LABELS[pendingInstEdit.draft.category]}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-secondary)' }}>Accent Color</span>
                <span className="flex items-center gap-1.5 font-mono-meta">
                  <span
                    className="w-3.5 h-3.5 rounded-full border"
                    style={{ backgroundColor: pendingInstEdit.draft.defaultColor }}
                  />
                  {pendingInstEdit.draft.defaultColor}
                </span>
              </div>
              {pendingInstEdit.activeCount > 0 && (
                <div
                  className="pt-2 border-t text-[11px]"
                  style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                >
                  This will automatically update{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {pendingInstEdit.activeCount} active player{pendingInstEdit.activeCount === 1 ? '' : 's'}
                  </strong>{' '}
                  on the stage.
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setPendingInstEdit(null)}
                className="px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Go Back
              </button>
              <button
                onClick={handleConfirmEditSave}
                className="btn-tactile px-5 py-2 rounded-full text-xs font-bold border-2 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-color)',
                  color: 'var(--accent-text)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                Confirm &amp; Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === MODAL 3: ADD NEW INSTRUMENT STUDIO === */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setShowAddModal(false)}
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
                <div
                  className="font-mono-meta text-[10px] uppercase tracking-widest"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  CUSTOM ENSEMBLE ROLE
                </div>
                <h2 className="font-extrabold text-base">Add New Instrument</h2>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateInstrument} className="p-6 space-y-4">
              {/* Live 3D Character Preview */}
              <div
                className="group p-4 rounded-2xl border-2 flex items-center gap-4"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: newColor,
                }}
              >
                <AnimatedPerformerFigure
                  instrumentId="custom_preview"
                  category={newCategory}
                  color={newColor}
                  size={68}
                />
                <div>
                  <span
                    className="font-mono-meta text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
                    style={{ backgroundColor: newColor + '22', color: newColor }}
                  >
                    {(newCode || newName.slice(0, 2) || 'NEW').toUpperCase()} · {SECTION_LABELS[newCategory]}
                  </span>
                  <div className="font-extrabold text-base mt-1">
                    {newName.trim() || 'Your Instrument Name'}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Starting with {newInitialCount} player{newInitialCount === 1 ? '' : 's'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="col-span-2 text-xs">
                  <span className="block mb-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Instrument / Role Name
                  </span>
                  <input
                    type="text"
                    placeholder="e.g., Lyre, Banduria, Soloist"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm outline-none"
                    style={{ borderColor: 'var(--border-color)' }}
                    required
                    autoFocus
                  />
                </label>
                <label className="text-xs">
                  <span className="block mb-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Short Code
                  </span>
                  <input
                    type="text"
                    placeholder="LY"
                    maxLength={3}
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm uppercase outline-none"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="col-span-2 text-xs">
                  <span className="block mb-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Section Style
                  </span>
                  <select
                    value={newCategory}
                    onChange={(e) => {
                      const cat = e.target.value as SectionCategory;
                      setNewCategory(cat);
                      setNewColor(SECTION_COLORS[cat]);
                    }}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {(Object.keys(SECTION_LABELS) as SectionCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {SECTION_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs">
                  <span className="block mb-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Color
                  </span>
                  <input
                    type="color"
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    className="w-full h-9 rounded-xl cursor-pointer bg-transparent"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="block mb-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Initial Players to Add ({newInitialCount})
                </span>
                <input
                  type="range"
                  min={0}
                  max={24}
                  value={newInitialCount}
                  onChange={(e) => setNewInitialCount(Number(e.target.value))}
                  className="w-full accent-[var(--accent-color)]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-tactile px-5 py-2 rounded-full text-xs font-bold border-2 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-color)',
                    color: 'var(--accent-text)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  Create Instrument
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* === MODAL 4: DELETE CONFIRMATION WARNING CARD === */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border-2 p-6 space-y-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: '#ef4444',
              boxShadow: '6px 8px 0px 0px #ef4444',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0 border border-red-500/30">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <div className="font-mono-meta text-[10px] font-bold uppercase tracking-widest text-red-500">
                  WARNING · CONFIRM DELETE
                </div>
                <h3 className="font-extrabold text-lg leading-snug">
                  {deleteTarget.kind === 'instrument'
                    ? `Delete ${deleteTarget.item.name}?`
                    : `Delete ${deleteTarget.item.label}?`}
                </h3>
              </div>
            </div>

            <div
              className="p-3.5 rounded-2xl border text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-secondary)',
              }}
            >
              {deleteTarget.kind === 'instrument' ? (
                deleteTarget.activeCount > 0 ? (
                  <span>
                    This will remove <strong style={{ color: 'var(--text-primary)' }}>{deleteTarget.item.name}</strong> from your roster and permanently remove{' '}
                    <strong className="text-red-500">
                      {deleteTarget.activeCount} active player{deleteTarget.activeCount === 1 ? '' : 's'}
                    </strong>{' '}
                    from your formation.
                  </span>
                ) : (
                  <span>
                    This will remove <strong style={{ color: 'var(--text-primary)' }}>{deleteTarget.item.name}</strong> from your instrument list. (0 players are currently assigned.)
                  </span>
                )
              ) : (
                <span>
                  This will remove the <strong style={{ color: 'var(--text-primary)' }}>{deleteTarget.item.label}</strong> prop from the stage and unlink any assigned crew.
                </span>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Keep It
              </button>
              <button
                onClick={confirmDelete}
                className="btn-tactile px-5 py-2 rounded-full text-xs font-bold border-2 bg-red-600 text-white cursor-pointer"
                style={{ borderColor: '#7f1d1d' }}
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === ROSTER SAFETY WARNING UI CARD (Protects Active Sets from Accidental Player Removal!) === */}
      {pendingRosterChange && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setPendingRosterChange(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border-2 p-6 shadow-2xl space-y-4"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor:
                pendingRosterChange.kind === 'load-template' ? '#ef4444' : '#f59e0b',
              boxShadow:
                pendingRosterChange.kind === 'load-template'
                  ? '6px 6px 0px 0px #ef4444'
                  : '6px 6px 0px 0px #f59e0b',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor:
                    pendingRosterChange.kind === 'load-template'
                      ? 'rgba(239, 68, 68, 0.16)'
                      : 'rgba(245, 158, 11, 0.16)',
                  color:
                    pendingRosterChange.kind === 'load-template' ? '#ef4444' : '#f59e0b',
                }}
              >
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold">
                  {pendingRosterChange.kind === 'reduce-count'
                    ? `Remove Players from ${sets.length} Active Sets?`
                    : pendingRosterChange.kind === 'add-count'
                    ? `Add Players Mid-Show (${sets.length} Active Sets)?`
                    : `Replace Roster & Reset ${sets.length} Sets?`}
                </h3>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {pendingRosterChange.kind === 'reduce-count' ? (
                    <>
                      Your current drill <strong>&ldquo;{showName}&rdquo;</strong> has{' '}
                      <strong>{sets.length} choreographed Sets</strong>. Changing{' '}
                      <strong>{pendingRosterChange.inst.name}</strong> from{' '}
                      <strong>{pendingRosterChange.fromCount} → {pendingRosterChange.toCount}</strong>{' '}
                      will remove{' '}
                      <strong className="text-amber-500">
                        {pendingRosterChange.removedCodes.slice(0, 6).join(', ')}
                        {pendingRosterChange.removedCodes.length > 6
                          ? ` +${pendingRosterChange.removedCodes.length - 6} more`
                          : ''}
                      </strong>{' '}
                      from all {sets.length} Sets (all other players keep their exact spots).
                    </>
                  ) : pendingRosterChange.kind === 'add-count' ? (
                    <>
                      Your drill <strong>&ldquo;{showName}&rdquo;</strong> already has{' '}
                      <strong>{sets.length} choreographed Sets</strong>! Adding{' '}
                      <strong className="text-emerald-500">
                        +{pendingRosterChange.addedCount} {pendingRosterChange.inst.name}
                      </strong>{' '}
                      mid-show will place them safely in the{' '}
                      <strong>
                        {pendingRosterChange.inst.isStationary
                          ? 'Stationary Pit Zone (fixed across all Sets)'
                          : 'Back Staging Area (off-field so they never collide with your existing Sets)'}
                      </strong>{' '}
                      until you position them.
                    </>
                  ) : (
                    <>
                      Loading preset <strong>&ldquo;{pendingRosterChange.templateName}&rdquo;</strong> (
                      {pendingRosterChange.templateBadge}) will{' '}
                      <strong className="text-rose-500">
                        replace your current roster and reset all {sets.length} Sets
                      </strong>{' '}
                      in <strong>&ldquo;{showName}&rdquo;</strong>!
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                onClick={() => executePendingRosterChange(true)}
                className="btn-tactile w-full py-2.5 px-4 rounded-2xl border-2 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: '#10b981',
                  borderColor: '#065f46',
                  color: '#ffffff',
                }}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Drill Backup to Library &amp; Apply</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setPendingRosterChange(null)}
                  className="py-2 px-3 rounded-2xl border text-xs font-bold cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  Cancel (Keep Safe)
                </button>
                <button
                  onClick={() => executePendingRosterChange(false)}
                  className="py-2 px-3 rounded-2xl border text-xs font-extrabold cursor-pointer"
                  style={{
                    backgroundColor:
                      pendingRosterChange.kind === 'load-template' ? '#ef4444' : '#f59e0b',
                    borderColor:
                      pendingRosterChange.kind === 'load-template' ? '#991b1b' : '#b45309',
                    color: pendingRosterChange.kind === 'load-template' ? '#ffffff' : '#09090b',
                  }}
                >
                  {pendingRosterChange.kind === 'reduce-count'
                    ? 'Apply Without Backup'
                    : pendingRosterChange.kind === 'add-count'
                    ? 'Add in Staging Area'
                    : 'Replace & Reset Sets'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === EDIT DRILL DETAILS MODAL (Right from 01 Roster menu!) === */}
      {showEditDetailsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
          onClick={() => setShowEditDetailsModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border-2 p-6 shadow-2xl space-y-4"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              boxShadow: '6px 6px 0px 0px rgba(0,0,0,0.16)',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold">Edit Band Drill Details</h3>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Updates your title, purpose, venue, target date &amp; field markers.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowEditDetailsModal(false)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold">Drill Title</span>
                <input
                  type="text"
                  autoFocus
                  value={detailName}
                  onChange={(e) => setDetailName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm font-bold outline-none"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-xs font-bold">What is this drill for?</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(PURPOSE_META) as DrillPurpose[]).map((pKey) => {
                    const meta = PURPOSE_META[pKey];
                    const active = detailPurpose === pKey;
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => setDetailPurpose(pKey)}
                        className="p-2 rounded-xl border text-left text-xs font-bold cursor-pointer"
                        style={{
                          backgroundColor: active ? meta.color + '20' : 'var(--bg-card)',
                          borderColor: active ? meta.color : 'var(--border-color)',
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                          <span className="truncate">{meta.label}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold">Venue / Location (Optional)</span>
                <input
                  type="text"
                  value={detailVenue}
                  onChange={(e) => setDetailVenue(e.target.value)}
                  placeholder="e.g., Cebu City Sports Center, School Quadrangle"
                  className="w-full px-3 py-2 rounded-xl border bg-transparent text-xs font-semibold outline-none"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </label>

              <MarkerStylePicker
                preset={detailMarkerPreset}
                onPresetChange={setDetailMarkerPreset}
                customMarkers={detailCustomMarkers}
                onCustomMarkersChange={setDetailCustomMarkers}
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-xs font-bold">Target Date</span>
                  <input
                    type="date"
                    value={detailDate}
                    onChange={(e) => setDetailDate(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border bg-transparent text-xs outline-none"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold">Goal / Note</span>
                  <input
                    type="text"
                    value={detailNotes}
                    onChange={(e) => setDetailNotes(e.target.value)}
                    placeholder="e.g., Clean 8-to-5 turns"
                    className="w-full px-3 py-1.5 rounded-xl border bg-transparent text-xs outline-none"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => setShowEditDetailsModal(false)}
                className="px-4 py-2 rounded-full border text-xs font-bold cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  updateActiveDrillMeta({
                    name: detailName || showName,
                    purpose: detailPurpose,
                    venueName: detailVenue,
                    eventDate: detailDate,
                    notes: detailNotes,
                    markerPreset: detailMarkerPreset,
                    customMarkers: detailCustomMarkers,
                  });
                  setShowEditDetailsModal(false);
                  setToastMsg(`Saved details for "${detailName || showName}"!`);
                }}
                className="btn-tactile px-4 py-2 rounded-full border text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor: '#0284c7',
                  borderColor: '#0369a1',
                  color: '#ffffff',
                }}
              >
                Save Drill Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === NEW DRILL WARNING NOTIFIER CARD === */}
      {showNewDrillWarn && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
          onClick={() => setShowNewDrillWarn(false)}
        >
          <div
            className="spring-pop glass-panel w-full max-w-md rounded-3xl p-6 space-y-4 shadow-2xl"
            style={{ color: 'var(--text-primary)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0 text-amber-500">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="font-mono-meta text-[10px] font-bold uppercase tracking-widest text-amber-500">
                  CONFIRM NEW BAND DRILL
                </div>
                <h3 className="font-display font-bold text-base">
                  Start a brand-new Band Drill?
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Your current show <strong style={{ color: 'var(--text-primary)' }}>&ldquo;{showName}&rdquo;</strong> ({sets.length}{' '}
                  {sets.length === 1 ? 'set' : 'sets'}, {performers.length} players) will be{' '}
                  <strong>safely auto-saved</strong> to your Drills Library before opening a fresh Drill Blueprint.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowNewDrillWarn(false)}
                className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer hover:opacity-80"
                style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  saveCurrentDrillToLibrary();
                  setBandName('');
                  createNewDrill({
                    name: '',
                    purpose: 'competition',
                    venueName: '',
                    eventDate: '',
                    notes: '',
                  });
                  setShowNewDrillWarn(false);
                  if (onStartNewDrill) onStartNewDrill();
                }}
                className="btn-tactile px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
              >
                Save Current &amp; Start New →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === 1-CLICK CSV / EXCEL ROSTER IMPORTER MODAL === */}
      {showCsvImport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          onClick={() => setShowCsvImport(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-md border overflow-hidden shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="h-[3px] w-full bg-emerald-500" />
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div>
                <div className="font-mono-meta text-[9.5px] font-extrabold uppercase tracking-wider text-emerald-500">
                  ROSTER IMPORTER · EXCEL / GOOGLE SHEETS / CSV
                </div>
                <h3 className="text-sm font-extrabold mt-0.5">
                  Import Student Names &amp; Instruments in 2 Seconds
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCsvImport(false)}
                className="p-1.5 rounded-md border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
                aria-label="Close CSV Importer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Paste rows (<code>Name, Instrument, Gender</code>) or upload a <code>.csv</code> file:
                </span>
                <input
                  ref={csvFileRef}
                  type="file"
                  accept=".csv,.tsv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => setCsvDraftText(String(reader.result ?? ''));
                    reader.readAsText(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => csvFileRef.current?.click()}
                  className="px-2.5 py-1 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:border-emerald-500 shrink-0"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload .csv</span>
                </button>
              </div>

              <textarea
                rows={7}
                value={csvDraftText}
                onChange={(e) => setCsvDraftText(e.target.value)}
                className="w-full p-3 rounded-md border font-mono-meta text-[11px] outline-none resize-y"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />

              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono-meta font-bold text-emerald-600 dark:text-emerald-400">
                  ✓ {parsedCsvPreview.rows.length} students matched
                  {parsedCsvPreview.skipped > 0 ? ` · ${parsedCsvPreview.skipped} skipped` : ''}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCsvImport(false)}
                    className="px-3 py-1.5 rounded-md border text-xs font-bold cursor-pointer"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={parsedCsvPreview.rows.length === 0}
                    onClick={handleApplyCsvRoster}
                    className="px-4 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
                  >
                    Import {parsedCsvPreview.rows.length} Students →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === FLOATING SAVED TOAST === */}
      {toastMsg && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full border-2 shadow-lg flex items-center gap-2 text-xs font-bold"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: '#10b981',
            boxShadow: '4px 4px 0px 0px #10b981',
            color: 'var(--text-primary)',
          }}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};
