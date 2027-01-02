import React, { useState } from 'react';
import {
  FolderOpen,
  Plus,
  Archive,
  RotateCcw,
  Trash2,
  X,
  AlertTriangle,
  CheckCircle2,
  Save,
  Layers,
  Users,
  ArrowLeft,
  Pencil,
  Download,
  Upload,
  Cloud,
  RefreshCw,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { martsaGuard } from '../utils/martsaGuard';
import {
  deletePrivateCloudDrill,
  fetchMyPrivateDrills,
  fetchMyProfile,
  getStoredCloudUser,
  isCloudVaultConfigured,
  logUsageEvent,
  MARTSA_PLAN_META,
  syncPrivateDrillToCloud,
  type CloudDrillSummary,
  type UserProfile,
} from '../utils/cloudVault';
import { buildSharedShowPayload, type SharedShowPayload } from '../utils/shareDrill';
import {
  decryptMartsaJson,
  encryptMartsaJson,
  isEncryptedMartsaEnvelope,
} from '../utils/securityGuard';
import {
  detectMarkerPreset,
  PURPOSE_META,
  type MarkerPresetId,
} from '../data/drillMeta';
import { MarkerStylePicker } from './MarkerStylePicker';
import { TEN_MIN_SHOW_PRESETS } from '../data/exampleShows';
import type { DrillPurpose, SavedBandDrill, VenueMarkersConfig } from '../types/band';

interface Props {
  open: boolean;
  onClose: () => void;
  onStartNewDrill?: () => void;
}

type ConfirmAction =
  | { kind: 'load'; drill: SavedBandDrill }
  | { kind: 'archive'; drill: SavedBandDrill }
  | { kind: 'restore'; drill: SavedBandDrill }
  | { kind: 'delete'; drill: SavedBandDrill }
  | { kind: 'archive-current' }
  | { kind: 'delete-current' };

/**
 * Single-Surface Band Drills Library Manager (zero stacked modals, airy frosted backdrop):
 * Switches cleanly between Library view, Create New Drill view, and Warning/Confirmation view!
 */
export const DrillsManagerModal: React.FC<Props> = ({ open, onClose, onStartNewDrill }) => {
  const {
    showName,
    bandName,
    setBandName,
    activeDrillId,
    activeDrillPurpose,
    activeDrillVenueName,
    activeDrillDate,
    venue,
    savedDrills,
    sets,
    performers,
    updateActiveDrillMeta,
    saveCurrentDrillToLibrary,
    createNewDrill,
    loadDrillFromLibrary,
    archiveDrill,
    restoreDrill,
    deleteDrillPermanently,
    loadSharedShowPayload,
    loadTenMinuteExampleShow,
    fieldTheme,
    uniformColors,
    instruments,
    props,
  } = useBandStore();

  const handleExportMartsaFile = async () => {
    const payload = buildSharedShowPayload({
      showName,
      venue,
      fieldTheme,
      uniformColors,
      instruments,
      performers,
      props,
      sets,
    });
    const passphrase = await martsaGuard.prompt({
      tag: 'EXPORT SECURITY LOCK',
      title: 'Encrypt .martsa.json Backup (Optional)',
      description:
        'Enter a password to AES-256 encrypt this drill file, or leave blank for a standard unencrypted backup.',
      placeholder: 'Leave blank for standard backup',
      inputType: 'password',
      allowEmpty: true,
      tone: 'info',
      confirmLabel: 'Export Backup',
    });
    if (passphrase === null) return; // cancelled

    const rawJson = JSON.stringify(payload, null, 2);
    const finalContent = passphrase.trim()
      ? JSON.stringify(await encryptMartsaJson(rawJson, passphrase.trim()), null, 2)
      : rawJson;

    const blob = new Blob([finalContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${showName.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 40) || 'martsa_drill'}.martsa.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg(
      passphrase.trim()
        ? `Exported AES-256 Encrypted "${showName}.martsa.json" backup!`
        : `Exported "${showName}.martsa.json" backup file!`
    );
  };

  const handleImportMartsaFile = (file: File) => {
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
            confirmLabel: 'Unlock & Import',
          });
          if (!pw) {
            setStatusMsg('Import cancelled — password is required to unlock this encrypted drill.');
            return;
          }
          try {
            const decrypted = await decryptMartsaJson(parsedRaw, pw.trim());
            parsedRaw = JSON.parse(decrypted);
          } catch {
            setStatusMsg('Wrong password — could not decrypt this protected .martsa.json file.');
            return;
          }
        }
        const parsed = parsedRaw as SharedShowPayload;
        if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.performers)) {
          setStatusMsg('Invalid .martsa.json file — please pick a valid Martsa! drill backup.');
          return;
        }
        saveCurrentDrillToLibrary(false);
        loadSharedShowPayload(parsed);
        useBandStore.getState().setActiveStep('stage');
        saveCurrentDrillToLibrary(true, parsed.showName || 'Imported Drill');
        setStatusMsg(`Imported "${parsed.showName}" (${parsed.performers.length} players, ${parsed.sets.length} Sets)!`);
      } catch {
        setStatusMsg('Could not read file — make sure it is a .martsa.json file.');
      }
    };
    reader.readAsText(file);
  };

  const [tab, setTab] = useState<'active' | 'archived' | 'demos' | 'cloud'>('active');
  const [cloudDrills, setCloudDrills] = useState<CloudDrillSummary[]>([]);
  const [cloudProfile, setCloudProfile] = useState<UserProfile | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const cloudUser = getStoredCloudUser();
  const cloudConfigured = isCloudVaultConfigured();

  const refreshCloudVault = async () => {
    const user = getStoredCloudUser();
    if (!user) return;
    setCloudLoading(true);
    setCloudError(null);
    const [drillsRes, prof] = await Promise.all([
      fetchMyPrivateDrills(user),
      fetchMyProfile(user),
    ]);
    setCloudLoading(false);
    if (drillsRes.error) setCloudError(drillsRes.error);
    setCloudDrills(drillsRes.drills);
    if (prof) setCloudProfile(prof);
  };

  const handleSyncActiveToCloud = async () => {
    const user = getStoredCloudUser();
    if (!user) return;
    setCloudSyncing(true);
    setCloudError(null);
    saveCurrentDrillToLibrary(false);
    const payload = buildSharedShowPayload({
      showName,
      venue,
      fieldTheme,
      uniformColors,
      instruments,
      performers,
      props,
      sets,
    });
    const res = await syncPrivateDrillToCloud({
      user,
      localDrillId: activeDrillId || 'martsa_active',
      bandName: bandName || 'My Marching Band',
      showName: showName || 'Untitled Band Drill',
      purpose: activeDrillPurpose || 'competition',
      payload,
    });
    setCloudSyncing(false);
    if (!res.ok) {
      setCloudError(res.error || 'Could not sync drill to Cloud Vault.');
      return;
    }
    void logUsageEvent(user, 'sync_drill', { players: performers.length, sets: sets.length });
    setStatusMsg(`Synced "${showName}" privately to your Cloud Vault!`);
    void refreshCloudVault();
  };
  const [view, setView] = useState<'library' | 'create' | 'edit' | 'confirm'>('library');
  const [newDrillName, setNewDrillName] = useState('');
  const [newPurpose, setNewPurpose] = useState<DrillPurpose>('competition');
  const [newVenueName, setNewVenueName] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newMarkerPreset, setNewMarkerPreset] = useState<MarkerPresetId>('ph-dual');
  const [newCustomMarkers, setNewCustomMarkers] = useState<Partial<VenueMarkersConfig>>({});
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setView('library');
    setConfirmAction(null);
    onClose();
  };

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const openConfirm = (action: ConfirmAction) => {
    setConfirmAction(action);
    setView('confirm');
  };

  const activeList = savedDrills.filter((d) => !d.archived);
  const archivedList = savedDrills.filter((d) => d.archived);
  const isCurrentInSaved = savedDrills.some((d) => d.id === activeDrillId);
  const visibleList = tab === 'active' ? activeList : archivedList;

  const formatTime = (ts: number) => {
    try {
      return new Date(ts).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const handleConfirmExecute = () => {
    if (!confirmAction) return;
    if (confirmAction.kind === 'archive-current') {
      const saved = saveCurrentDrillToLibrary(false);
      archiveDrill(saved.id);
      flash(`Archived "${saved.name}". You can restore it anytime in Archived.`);
      setConfirmAction(null);
      setView('library');
      return;
    }
    if (confirmAction.kind === 'delete-current') {
      deleteDrillPermanently(activeDrillId);
      setConfirmAction(null);
      setView('library');
      onClose();
      return;
    }

    const { kind, drill } = confirmAction;
    if (kind === 'load') {
      loadDrillFromLibrary(drill.id);
      setConfirmAction(null);
      setView('library');
      onClose();
      return;
    }
    if (kind === 'archive') {
      archiveDrill(drill.id);
      flash(`Archived "${drill.name}". You can restore it anytime in Archived.`);
    } else if (kind === 'restore') {
      restoreDrill(drill.id);
      flash(`Restored "${drill.name}" back to Active Drills!`);
    } else if (kind === 'delete') {
      const wasActive = drill.id === activeDrillId;
      deleteDrillPermanently(drill.id);
      if (wasActive) {
        setConfirmAction(null);
        setView('library');
        onClose();
        return;
      }
      flash(`Permanently deleted "${drill.name}".`);
    }
    setConfirmAction(null);
    setView('library');
  };

  // === VIEW 2: CREATE NEW OR EDIT DRILL DETAILS (Single clean card — no stacking!) ===
  if (view === 'create' || view === 'edit') {
    const isEdit = view === 'edit';
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
        onClick={handleClose}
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
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setView('library')}
              className="flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border cursor-pointer hover:opacity-80"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Library</span>
            </button>
            <button
              onClick={handleClose}
              className="p-1.5 rounded-full border cursor-pointer hover:opacity-80"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isEdit ? 'rgba(56, 189, 248, 0.16)' : 'rgba(16, 185, 129, 0.15)',
                color: isEdit ? '#0284c7' : '#10b981',
              }}
            >
              {isEdit ? <Pencil className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base font-extrabold">
                {isEdit ? 'Edit Band Drill Details' : 'Create New Band Drill'}
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {isEdit ? (
                  <>Changes immediately reflect on your <strong>01 Roster</strong> menu and <strong>02 Stage</strong> field markers.</>
                ) : (
                  <>
                    Your current drill <strong>&ldquo;{showName}&rdquo;</strong> ({sets.length}{' '}
                    {sets.length === 1 ? 'Set' : 'Sets'}) will be{' '}
                    <strong className="text-emerald-500">auto-saved first</strong> so nothing is lost.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-bold">{isEdit ? 'Drill Title' : 'New Drill Title'}</span>
              <input
                type="text"
                autoFocus
                value={newDrillName}
                onChange={(e) => setNewDrillName(e.target.value)}
                placeholder="e.g., Fiesta Street Parade 2026"
                className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm font-bold outline-none"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </label>

            {/* Purpose of this Band Drill */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold">What is this drill for?</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(PURPOSE_META) as DrillPurpose[]).map((pKey) => {
                  const meta = PURPOSE_META[pKey];
                  const active = newPurpose === pKey;
                  return (
                    <button
                      key={pKey}
                      type="button"
                      onClick={() => setNewPurpose(pKey)}
                      className="p-2.5 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all"
                      style={{
                        backgroundColor: active ? meta.color + '20' : 'var(--bg-card)',
                        borderColor: active ? meta.color : 'var(--border-color)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="truncate">{meta.label}</span>
                      </div>
                      <div className="text-[10px] opacity-70 font-normal mt-0.5 truncate">
                        {meta.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Venue / Performance Location (User Input) */}
            <label className="block space-y-1">
              <span className="text-xs font-bold">Venue / Location (Optional)</span>
              <input
                type="text"
                value={newVenueName}
                onChange={(e) => setNewVenueName(e.target.value)}
                placeholder="e.g., Cebu City Sports Center, School Quadrangle, Barangay Court"
                className="w-full px-3 py-2 rounded-xl border bg-transparent text-xs font-semibold outline-none"
                style={{ borderColor: 'var(--border-color)' }}
              />
            </label>

            {/* Field Markers Style (4 Presets + Custom User Preference) */}
            <MarkerStylePicker
              preset={newMarkerPreset}
              onPresetChange={setNewMarkerPreset}
              customMarkers={newCustomMarkers}
              onCustomMarkersChange={setNewCustomMarkers}
            />

            {/* Target Date & Goal Note */}
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-xs font-bold">Target Date (Optional)</span>
                <input
                  type="date"
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border bg-transparent text-xs outline-none"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold">Goal / Note (Optional)</span>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="e.g., Clean 8-to-5 turns"
                  className="w-full px-3 py-1.5 rounded-xl border bg-transparent text-xs outline-none"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              onClick={() => setView('library')}
              className="px-4 py-2 rounded-full border text-xs font-bold cursor-pointer"
              style={{ borderColor: 'var(--border-color)' }}
            >
              Cancel
            </button>
            <button
              onClick={() => {
                if (isEdit) {
                  updateActiveDrillMeta({
                    name: newDrillName || showName,
                    purpose: newPurpose,
                    venueName: newVenueName,
                    eventDate: newEventDate,
                    notes: newNotes,
                    markerPreset: newMarkerPreset,
                    customMarkers: newCustomMarkers,
                  });
                  flash(`Updated details for "${newDrillName || showName}"!`);
                  setView('library');
                } else {
                  createNewDrill({
                    name: newDrillName || 'New Band Drill',
                    purpose: newPurpose,
                    venueName: newVenueName,
                    eventDate: newEventDate,
                    notes: newNotes,
                    markerPreset: newMarkerPreset,
                    customMarkers: newCustomMarkers,
                  });
                  setView('library');
                  onClose();
                }
              }}
              className="btn-tactile px-4 py-2 rounded-full border text-xs font-extrabold cursor-pointer"
              style={{
                backgroundColor: isEdit ? '#0284c7' : '#10b981',
                borderColor: isEdit ? '#0369a1' : '#065f46',
                color: '#ffffff',
              }}
            >
              {isEdit ? 'Save Drill Details' : 'Save Current & Create New'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // === VIEW 3: WARNING / CONFIRMATION UI CARD (Single clean card — no stacking!) ===
  if (view === 'confirm' && confirmAction) {
    const isDelete =
      confirmAction.kind === 'delete' || confirmAction.kind === 'delete-current';
    const isArchive =
      confirmAction.kind === 'archive' || confirmAction.kind === 'archive-current';
    const targetName =
      confirmAction.kind === 'archive-current' || confirmAction.kind === 'delete-current'
        ? showName
        : confirmAction.drill.name;
    const targetSets =
      confirmAction.kind === 'archive-current' || confirmAction.kind === 'delete-current'
        ? sets.length
        : confirmAction.drill.sets.length;
    const targetPlayers =
      confirmAction.kind === 'archive-current' || confirmAction.kind === 'delete-current'
        ? performers.length
        : confirmAction.drill.performers.length;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
        onClick={() => {
          setConfirmAction(null);
          setView('library');
        }}
      >
        <div
          className="w-full max-w-sm rounded-3xl border-2 p-6 shadow-2xl space-y-4"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: isDelete ? '#ef4444' : isArchive ? '#f59e0b' : 'var(--border-strong)',
            boxShadow: isDelete
              ? '6px 6px 0px 0px #ef4444'
              : isArchive
              ? '6px 6px 0px 0px #f59e0b'
              : '6px 6px 0px 0px rgba(0,0,0,0.16)',
            color: 'var(--text-primary)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isDelete
                  ? 'rgba(239, 68, 68, 0.16)'
                  : isArchive
                  ? 'rgba(245, 158, 11, 0.16)'
                  : 'rgba(16, 185, 129, 0.16)',
                color: isDelete ? '#ef4444' : isArchive ? '#f59e0b' : '#10b981',
              }}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">
                {confirmAction.kind === 'load' && 'Load Band Drill?'}
                {isArchive && 'Archive Band Drill?'}
                {confirmAction.kind === 'restore' && 'Restore Band Drill?'}
                {isDelete && 'Delete Drill Permanently?'}
              </h3>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {confirmAction.kind === 'load' && (
                  <>
                    Switch to <strong>&ldquo;{targetName}&rdquo;</strong> ({targetSets} Sets ·{' '}
                    {targetPlayers} Players)? Your current drill{' '}
                    <strong>&ldquo;{showName}&rdquo;</strong> will be auto-saved first.
                  </>
                )}
                {isArchive && (
                  <>
                    Move <strong>&ldquo;{targetName}&rdquo;</strong> ({targetSets} Sets ·{' '}
                    {targetPlayers} Players) into your <strong>Archived</strong> tab? Nothing will
                    be lost — you can restore it anytime.
                  </>
                )}
                {confirmAction.kind === 'restore' && (
                  <>
                    Bring <strong>&ldquo;{targetName}&rdquo;</strong> back to your{' '}
                    <strong>Active Drills</strong> list?
                  </>
                )}
                {isDelete && (
                  <>
                    Permanently delete <strong>&ldquo;{targetName}&rdquo;</strong> ({targetSets}{' '}
                    Sets · {targetPlayers} Players)?{' '}
                    <strong className="text-rose-500">This cannot be undone!</strong>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              onClick={() => {
                setConfirmAction(null);
                setView('library');
              }}
              className="px-4 py-2 rounded-full border text-xs font-bold cursor-pointer"
              style={{ borderColor: 'var(--border-color)' }}
            >
              Cancel
            </button>
            <button
              onClick={handleConfirmExecute}
              className="btn-tactile px-4 py-2 rounded-full border text-xs font-extrabold cursor-pointer"
              style={{
                backgroundColor: isDelete ? '#ef4444' : isArchive ? '#f59e0b' : '#10b981',
                borderColor: isDelete ? '#991b1b' : isArchive ? '#b45309' : '#065f46',
                color: isArchive ? '#09090b' : '#ffffff',
              }}
            >
              {confirmAction.kind === 'load' && 'Save Current & Load'}
              {isArchive && 'Yes, Archive Drill'}
              {confirmAction.kind === 'restore' && 'Yes, Restore'}
              {isDelete && 'Yes, Delete Forever'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // === VIEW 1: BAND DRILLS LIBRARY ===
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] rounded-3xl border-2 shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          boxShadow: '6px 6px 0px 0px rgba(0,0,0,0.16)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-5 h-5 text-amber-500" />
            <div>
              <h2 className="text-base font-extrabold">My Band Drills Library</h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Create, save, load, archive, or delete your marching band shows safely.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleExportMartsaFile}
              title="Download a portable .martsa.json backup file of your current drill"
              className="px-2.5 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-85"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
            >
              <Download className="w-3.5 h-3.5 text-emerald-500" />
              <span className="hidden sm:inline">Export .martsa</span>
            </button>
            <label
              title="Import a .martsa.json drill file from another choreographer or backup"
              className="px-2.5 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-85"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
            >
              <Upload className="w-3.5 h-3.5 text-sky-500" />
              <span className="hidden sm:inline">Import</span>
              <input
                type="file"
                accept=".json,.martsa.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportMartsaFile(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              onClick={handleClose}
              className="p-2 rounded-full border cursor-pointer hover:opacity-80"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Currently Active Drill Card */}
        <div
          className="mx-5 mt-4 p-3.5 rounded-2xl border-2 flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: '#10b981',
          }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-emerald-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              CURRENTLY OPEN DRILL
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold truncate">{showName}</span>
              {activeDrillPurpose && PURPOSE_META[activeDrillPurpose] && (
                <span
                  className="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase tracking-wider shrink-0"
                  style={{
                    backgroundColor: PURPOSE_META[activeDrillPurpose].color + '22',
                    color: PURPOSE_META[activeDrillPurpose].color,
                  }}
                >
                  {PURPOSE_META[activeDrillPurpose].label}
                </span>
              )}
            </div>
            <div className="text-[11px] flex items-center gap-3 mt-0.5 flex-wrap" style={{ color: 'var(--text-secondary)' }}>
              <span className="flex items-center gap-1">
                <Layers className="w-3 h-3" /> {sets.length} Sets
              </span>
              <span className="flex items-center gap-1">
                <Users className="w-3 h-3" /> {performers.length} Players
              </span>
              {activeDrillVenueName && (
                <span className="truncate max-w-[200px]">📍 {activeDrillVenueName}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => {
                saveCurrentDrillToLibrary(false);
                flash(`Saved "${showName}" to your Drills Library!`);
              }}
              className="btn-tactile px-3 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Save className="w-3.5 h-3.5 text-emerald-500" />
              <span>Save Now</span>
            </button>
            <button
              onClick={() => {
                saveCurrentDrillToLibrary(true);
                flash(`Saved backup copy "${showName} (Backup)"!`);
              }}
              className="px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-color)',
              }}
            >
              Save Copy
            </button>
            <button
              onClick={() => {
                saveCurrentDrillToLibrary(false);
                setBandName('');
                createNewDrill({
                  name: '',
                  purpose: 'competition',
                  venueName: '',
                  eventDate: '',
                  notes: '',
                });
                handleClose();
                if (onStartNewDrill) onStartNewDrill();
              }}
              className="btn-tactile px-3.5 py-1.5 rounded-full border text-xs font-extrabold flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-color)',
                color: 'var(--accent-text)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Band Drill</span>
            </button>
            <button
              onClick={() => {
                setNewDrillName(showName);
                setNewPurpose(activeDrillPurpose ?? 'halftime');
                setNewVenueName(activeDrillVenueName ?? '');
                setNewEventDate(activeDrillDate ?? '');
                setNewNotes(sets[0]?.notes ?? '');
                setNewMarkerPreset(detectMarkerPreset(venue.markers));
                setNewCustomMarkers({ ...(venue.markers ?? {}) });
                setView('edit');
              }}
              title="Edit title, purpose, venue, markers & date for this drill"
              className="px-2.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1 cursor-pointer text-sky-600 dark:text-sky-400 border-sky-500/40 hover:bg-sky-500/15"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
            <button
              onClick={() => openConfirm({ kind: 'archive-current' })}
              title="Archive this currently open drill"
              className="px-2.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1 cursor-pointer text-amber-600 dark:text-amber-400 border-amber-500/40 hover:bg-amber-500/15"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Archive</span>
            </button>
            <button
              onClick={() => openConfirm({ kind: 'delete-current' })}
              title="Delete this currently open drill"
              className="px-2.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1 cursor-pointer text-rose-500 border-rose-500/40 hover:bg-rose-500 hover:text-white transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Status Toast */}
        {statusMsg && (
          <div className="mx-5 mt-3 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Tabs: Active Drills vs Archived */}
        <div className="px-5 pt-4 flex items-center gap-2">
          <button
            onClick={() => setTab('active')}
            className="px-3.5 py-1.5 rounded-full border text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: tab === 'active' ? 'var(--accent-color)' : 'var(--bg-card)',
              color: tab === 'active' ? 'var(--accent-text)' : 'var(--text-secondary)',
              borderColor: 'var(--border-color)',
            }}
          >
            Active Drills ({activeList.length})
          </button>
          <button
            onClick={() => setTab('archived')}
            className="px-3.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: tab === 'archived' ? 'var(--accent-color)' : 'var(--bg-card)',
              color: tab === 'archived' ? 'var(--accent-text)' : 'var(--text-secondary)',
              borderColor: 'var(--border-color)',
            }}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Archived ({archivedList.length})</span>
          </button>
          <button
            onClick={() => setTab('demos')}
            className="px-3.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: tab === 'demos' ? 'var(--accent-color)' : 'var(--bg-card)',
              color: tab === 'demos' ? 'var(--accent-text)' : 'var(--text-secondary)',
              borderColor: 'var(--border-color)',
            }}
          >
            <span>10-Min Demos ({TEN_MIN_SHOW_PRESETS.length})</span>
          </button>
          <button
            onClick={() => {
              setTab('cloud');
              void refreshCloudVault();
            }}
            className="px-3.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: tab === 'cloud' ? '#0284c7' : 'var(--bg-card)',
              color: tab === 'cloud' ? '#ffffff' : 'var(--text-secondary)',
              borderColor: tab === 'cloud' ? '#0369a1' : 'var(--border-color)',
            }}
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>Cloud Vault</span>
          </button>
        </div>

        {/* Private Cloud Vault Tab (Supabase RLS: owner_id = auth.uid()) */}
        {tab === 'cloud' ? (
          <div className="p-5 overflow-y-auto space-y-3 flex-1">
            {!cloudConfigured || !cloudUser ? (
              <div
                className="p-4 rounded-xl border border-l-[3px] space-y-2"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  borderLeftColor: '#0284c7',
                }}
              >
                <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  PRIVATE BAND CLOUD VAULT · ROW-LEVEL SECURITY
                </div>
                <h3 className="text-sm font-extrabold">
                  {cloudConfigured ? 'Sign In to Unlock Private Multi-Device Cloud Sync' : 'Offline Guest Mode Active'}
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Your drills are safely saved locally on this device. Sign in with your Director account to sync drills privately to Supabase Cloud so you can design on your laptop and open them on your phone/tablet at field practice — completely invisible to other bands.
                </p>
              </div>
            ) : (() => {
              const planKey = cloudProfile?.plan ?? 'free';
              const planMeta = MARTSA_PLAN_META[planKey];
              return (
                <>
                  {/* Account & Plan Tier Card */}
                  <div
                    className="p-3.5 rounded-xl border border-l-[3px] flex flex-wrap items-center justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                      borderLeftColor: planMeta.badgeColor,
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="px-2 py-0.5 rounded font-mono-meta text-[9px] font-extrabold uppercase text-white"
                          style={{ backgroundColor: planMeta.badgeColor }}
                        >
                          {planMeta.label}
                        </span>
                        <span className="text-xs font-extrabold truncate">{cloudUser.email}</span>
                      </div>
                      <p className="text-[11px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                        {planMeta.summary}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void refreshCloudVault()}
                        disabled={cloudLoading}
                        title="Refresh Private Cloud Drills"
                        className="p-2 rounded-lg border cursor-pointer hover:opacity-80 disabled:opacity-40"
                        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${cloudLoading ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSyncActiveToCloud()}
                        disabled={cloudSyncing}
                        className="btn-tactile px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        style={{ backgroundColor: '#0284c7', color: '#ffffff' }}
                      >
                        <Cloud className="w-3.5 h-3.5" />
                        <span>{cloudSyncing ? 'Syncing...' : 'Sync Active Drill'}</span>
                      </button>
                    </div>
                  </div>

                  {cloudError && (
                    <div className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-500 text-xs font-semibold">
                      {cloudError}
                    </div>
                  )}

                  {cloudDrills.length === 0 && !cloudLoading ? (
                    <div
                      className="p-6 rounded-xl border border-dashed text-center text-xs"
                      style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                    >
                      No drills synced to your private Cloud Vault yet. Click <strong>Sync Active Drill</strong> above to back up &ldquo;{showName}&rdquo;!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {cloudDrills.map((cd) => (
                        <div
                          key={cd.id}
                          className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3"
                          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-extrabold truncate">{cd.show_name}</div>
                            <div className="font-mono-meta text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                              {cd.band_name} · {cd.payload?.performers?.length ?? 0}p · {cd.payload?.sets?.length ?? 0} sets · Updated {new Date(cd.updated_at).toLocaleDateString()}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                saveCurrentDrillToLibrary(false);
                                loadSharedShowPayload(cd.payload);
                                setStatusMsg(`Loaded "${cd.show_name}" from Private Cloud Vault!`);
                                handleClose();
                              }}
                              className="btn-tactile px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
                              style={{ backgroundColor: '#10b981', color: '#ffffff' }}
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await martsaGuard.confirm({
                                  tag: 'DELETE CLOUD DRILL',
                                  title: `Delete "${cd.show_name}" from Cloud Vault?`,
                                  description: 'Removes this cloud backup permanently. Any local copy on your device remains untouched.',
                                  confirmLabel: 'Delete from Cloud',
                                  tone: 'danger',
                                });
                                if (!ok) return;
                                const res = await deletePrivateCloudDrill(cloudUser, cd.id);
                                if (res.ok) {
                                  setCloudDrills((prev) => prev.filter((item) => item.id !== cd.id));
                                  setStatusMsg(`Deleted "${cd.show_name}" from Cloud Vault.`);
                                }
                              }}
                              title="Delete from Cloud Vault"
                              className="p-1.5 rounded-lg border text-rose-500 border-rose-500/40 hover:bg-rose-500 hover:text-white cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        ) : tab === 'demos' ? (
          <div className="p-5 overflow-y-auto space-y-2.5 flex-1">
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Load a complete <strong>10-minute (34-Set)</strong> competition showdown drill to test Music Sync, 03 Timeline playback, QR Share, Dot Books, and Video Recording:
            </p>
            {TEN_MIN_SHOW_PRESETS.map((demo) => (
              <div
                key={demo.id}
                className="p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-extrabold">{demo.title}</span>
                    <span className="font-mono-meta text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E5482B]/15 text-[#E5482B]">
                      {demo.durationBadge}
                    </span>
                    <span className="font-mono-meta text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      {demo.playerBadge}
                    </span>
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {demo.bandName} — {demo.subtitle}
                  </div>
                </div>
                <button
                  onClick={() => {
                    loadTenMinuteExampleShow(demo.id);
                    handleClose();
                  }}
                  className="btn-tactile px-4 py-1.5 rounded-full text-xs font-extrabold cursor-pointer shrink-0"
                  style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
                >
                  Load 10-Min Show →
                </button>
              </div>
            ))}
          </div>
        ) : (
        <div className="p-5 overflow-y-auto space-y-2.5 flex-1">
          {visibleList.length === 0 ? (
            <div
              className="p-8 rounded-2xl border border-dashed text-center space-y-2"
              style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
            >
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {tab === 'active'
                  ? isCurrentInSaved
                    ? 'No other active drills yet'
                    : 'Click "Save Now" above to add your current drill here!'
                  : 'No archived drills'}
              </div>
              <p className="text-xs">
                {tab === 'active'
                  ? 'Every time you create a New Band Drill or click Save Now, your drill is safely stored here.'
                  : 'Archived drills stay safely tucked away here until you restore or permanently delete them.'}
              </p>
            </div>
          ) : (
            visibleList.map((drill) => {
              const isOpen = drill.id === activeDrillId;
              return (
                <div
                  key={drill.id}
                  className="p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: isOpen ? '#10b981' : 'var(--border-color)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold truncate">{drill.name}</span>
                      {drill.purpose && PURPOSE_META[drill.purpose] && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase tracking-wider"
                          style={{
                            backgroundColor: PURPOSE_META[drill.purpose].color + '22',
                            color: PURPOSE_META[drill.purpose].color,
                          }}
                        >
                          {PURPOSE_META[drill.purpose].label}
                        </span>
                      )}
                      {isOpen && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-extrabold">
                          OPEN
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] flex items-center gap-3 mt-0.5 flex-wrap" style={{ color: 'var(--text-secondary)' }}>
                      <span>{drill.sets.length} Sets</span>
                      <span>·</span>
                      <span>{drill.performers.length} Players</span>
                      {drill.venueName && (
                        <>
                          <span>·</span>
                          <span>📍 {drill.venueName}</span>
                        </>
                      )}
                      {drill.eventDate && (
                        <>
                          <span>·</span>
                          <span>Event: {drill.eventDate}</span>
                        </>
                      )}
                      <span>·</span>
                      <span>Updated {formatTime(drill.updatedAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!drill.archived && !isOpen && (
                      <button
                        onClick={() => openConfirm({ kind: 'load', drill })}
                        className="px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--accent-color)',
                          color: 'var(--accent-text)',
                          borderColor: 'var(--border-strong)',
                        }}
                      >
                        Load Drill
                      </button>
                    )}

                    {!drill.archived ? (
                      <button
                        onClick={() => openConfirm({ kind: 'archive', drill })}
                        title="Archive this drill (moves it to Archived tab)"
                        className="px-2.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1 cursor-pointer text-amber-600 dark:text-amber-400 border-amber-500/40 hover:bg-amber-500/15"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => openConfirm({ kind: 'restore', drill })}
                        title="Restore back to Active Drills"
                        className="px-2.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1 cursor-pointer text-emerald-600 dark:text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/15"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    )}

                    <button
                      onClick={() => openConfirm({ kind: 'delete', drill })}
                      title="Delete permanently"
                      className="p-1.5 rounded-full border text-rose-500 border-rose-500/35 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
        )}
      </div>
    </div>
  );
};
