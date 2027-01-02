import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Trash2,
  User,
  Compass,
  Box,
  Link2,
  Check,
  X,
  ArrowRight,
  Rows3,
  Columns3,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { martsaGuard } from '../utils/martsaGuard';
import { resizeImageToAvatar } from '../utils/avatar';

/**
 * Clean floating slide-over card that ONLY appears when a performer or prop is selected,
 * keeping the main Stage airy, beginner-friendly, and uncluttered.
 */
export const InspectorDrawer: React.FC = () => {
  const {
    instruments,
    performers,
    props,
    selectedPerformerIds,
    selectedPropId,
    venue,
    updatePerformer,
    updateProp,
    togglePropCrewLink,
    deleteProp,
    setSelectedPerformers,
    setHoveredPreviewIds,
    straightenSelectedLine,
    gatherSelectedAt,
    isPickingGatherSpot,
    setIsPickingGatherSpot,
    clearSelection,
    setNodeDisplayMode,
  } = useBandStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const [lineAxis, setLineAxis] = useState<'row' | 'col'>('row');
  const [collapsed, setCollapsed] = useState(false);
  // Ghost-through mode while dragging players on the field -> ZERO cursor fight & ZERO vibration!
  const [isFieldDragging, setIsFieldDragging] = useState(false);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (drawerRef.current && drawerRef.current.contains(e.target as Node)) return;
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'CANVAS') {
        setIsFieldDragging(true);
      }
    };
    const onPointerUp = () => setIsFieldDragging(false);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerUp, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerUp, true);
    };
  }, []);

  const instMap = useMemo(
    () => new Map(instruments.map((i) => [i.id, i])),
    [instruments]
  );

  const selectedPerformer =
    selectedPerformerIds.length === 1
      ? performers.find((p) => p.id === selectedPerformerIds[0]) ?? null
      : null;

  // Anchor performer for Select Line — works for BOTH 1 selected player AND multi-selected groups!
  const anchorPerformer =
    selectedPerformerIds.length >= 1
      ? performers.find((p) => p.id === selectedPerformerIds[0]) ?? null
      : null;

  // Ordered list of all performers in the anchor player's Row (same Y) or Column (same X)
  const lineMembers = useMemo(() => {
    if (!anchorPerformer) return [];
    const tolerance = 2.6;
    if (lineAxis === 'row') {
      return performers
        .filter((p) => Math.abs(p.y - anchorPerformer.y) <= tolerance)
        .sort((a, b) => a.x - b.x);
    }
    return performers
      .filter((p) => Math.abs(p.x - anchorPerformer.x) <= tolerance)
      .sort((a, b) => a.y - b.y);
  }, [anchorPerformer, performers, lineAxis]);

  const getRangeUpTo = (targetId: string): string[] => {
    if (!anchorPerformer) return [];
    const startIdx = lineMembers.findIndex((p) => p.id === anchorPerformer.id);
    const endIdx = lineMembers.findIndex((p) => p.id === targetId);
    if (startIdx < 0 || endIdx < 0) return [];
    const lo = Math.min(startIdx, endIdx);
    const hi = Math.max(startIdx, endIdx);
    return lineMembers.slice(lo, hi + 1).map((p) => p.id);
  };

  const handleSelectUpTo = (targetId: string) => {
    const rangeIds = getRangeUpTo(targetId);
    if (rangeIds.length > 0) {
      setHoveredPreviewIds([]);
      setSelectedPerformers(rangeIds);
    }
  };

  const selectedProp = selectedPropId
    ? props.find((pr) => pr.id === selectedPropId) ?? null
    : null;

  const crewCandidates = useMemo(() => {
    return [...performers].sort((a, b) => {
      const aCrew = instMap.get(a.instrumentId)?.category === 'props_crew' ? 0 : 1;
      const bCrew = instMap.get(b.instrumentId)?.category === 'props_crew' ? 0 : 1;
      return aCrew - bCrew || a.code.localeCompare(b.code);
    });
  }, [performers, instMap]);

  // Keep the right card constantly visible whenever 1+ performers OR a Prop is selected!
  if (selectedPerformerIds.length === 0 && !selectedProp) {
    return null;
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedPerformer) return;
    try {
      const dataUrl = await resizeImageToAvatar(file, 128);
      updatePerformer(selectedPerformer.id, { avatarUrl: dataUrl });
      setNodeDisplayMode('avatar');
    } catch (err) {
      console.error('Avatar upload failed:', err);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Minimized pill tucked cleanly below the SOLO bar inside the field container (zero overlap at ANY zoom %!)
  if (collapsed) {
    return (
      <div
        ref={drawerRef}
        className={`glass-panel absolute top-14 right-3 z-30 px-2.5 py-1.5 rounded-xl flex items-center gap-2 select-none ${
          isFieldDragging ? 'pointer-events-none' : ''
        }`}
        style={{ color: 'var(--text-primary)' }}
      >
        <button
          onClick={() => setCollapsed(false)}
          title="Expand Inspector"
          className="flex items-center gap-1.5 text-[11px] font-mono-meta font-bold cursor-pointer hover:opacity-80"
        >
          <ChevronLeft className="w-3.5 h-3.5 text-[#E5482B]" />
          <span>
            {selectedPerformer && selectedPerformer.code}
            {selectedPerformerIds.length > 1 && `${selectedPerformerIds.length} SELECTED`}
            {selectedProp && selectedProp.label}
          </span>
        </button>
        <button
          onClick={clearSelection}
          title="Deselect"
          className="p-0.5 rounded-md opacity-60 hover:opacity-100 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={drawerRef}
      className={`glass-panel absolute top-14 bottom-20 right-3 z-30 w-[clamp(210px,18vw,252px)] rounded-2xl flex flex-col overflow-hidden select-none ${
        isFieldDragging ? 'pointer-events-none' : ''
      }`}
      style={{
        color: 'var(--text-primary)',
      }}
    >
      {/* Header */}
      <div
        className="px-3 py-2 border-b flex items-center justify-between shrink-0"
        style={{ borderColor: 'var(--border-color)' }}
      >
        <div className="font-mono-meta text-[10.5px] uppercase tracking-wider font-extrabold truncate">
          {selectedPerformer && `PERFORMER · ${selectedPerformer.code}`}
          {selectedPerformerIds.length > 1 && `${selectedPerformerIds.length} SELECTED`}
          {selectedProp && `PROP · ${selectedProp.type.toUpperCase()}`}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setCollapsed(true)}
            title="Minimize panel"
            className="p-1 rounded-lg border cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--border-color)' }}
            aria-label="Minimize inspector"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={clearSelection}
            title="Deselect & Close"
            className="p-1 rounded-lg border cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--border-color)' }}
            aria-label="Close inspector"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 overflow-y-auto space-y-4">
        {/* SINGLE PERFORMER */}
        {selectedPerformer && (
          <>
            <div
              className="p-3 rounded-2xl border flex items-center gap-3"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div
                className="w-14 h-14 rounded-full overflow-hidden border-2 flex items-center justify-center shrink-0"
                style={{
                  borderColor: instMap.get(selectedPerformer.instrumentId)?.defaultColor ?? '#18181b',
                  backgroundColor: 'var(--bg-panel)',
                }}
              >
                {selectedPerformer.avatarUrl ? (
                  <img
                    src={selectedPerformer.avatarUrl}
                    alt={selectedPerformer.name || selectedPerformer.code}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-6 h-6" style={{ color: 'var(--text-secondary)' }} />
                )}
              </div>
              <div className="flex-1 space-y-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-1.5 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-color)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <Camera className="w-3.5 h-3.5" />
                  {selectedPerformer.avatarUrl ? 'Change Photo' : 'Upload Photo'}
                </button>
                {selectedPerformer.avatarUrl && (
                  <button
                    onClick={() => updatePerformer(selectedPerformer.id, { avatarUrl: undefined })}
                    className="w-full text-[11px] text-red-500 cursor-pointer"
                  >
                    Remove photo
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
                <label className="block text-xs">
                  <span className="block mb-1 font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Student Name
                  </span>
                  <input
                    type="text"
                    placeholder="e.g., Maria Santos"
                    value={selectedPerformer.name}
                    onChange={(e) => updatePerformer(selectedPerformer.id, { name: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border bg-transparent text-xs outline-none"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </label>

                {/* Live 3D Gender Selector (adjusts 3D marcher silhouette, hairstyle & uniform live!) */}
                {(() => {
                  const instCat = instMap.get(selectedPerformer.instrumentId)?.category;
                  const currentGender =
                    selectedPerformer.gender ?? (instCat === 'majorettes' ? 'female' : 'male');
                  return (
                    <div className="space-y-1">
                      <span className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        Marcher Gender (3D Model)
                      </span>
                      <div
                        className="grid grid-cols-2 p-0.5 rounded-xl border text-xs font-bold"
                        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                      >
                        {(['male', 'female'] as const).map((g) => {
                          const active = currentGender === g;
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => updatePerformer(selectedPerformer.id, { gender: g })}
                              className="py-1 rounded-lg capitalize cursor-pointer transition-colors"
                              style={{
                                backgroundColor: active ? 'var(--accent-color)' : 'transparent',
                                color: active ? '#ffffff' : 'var(--text-secondary)',
                              }}
                            >
                              {g === 'male' ? '♂ Male' : '♀ Female'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

              <div className="grid grid-cols-2 gap-2">
                <label className="block text-xs">
                  <span className="block mb-1 font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Spot Code
                  </span>
                  <input
                    type="text"
                    value={selectedPerformer.code}
                    onChange={(e) => updatePerformer(selectedPerformer.id, { code: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border bg-transparent text-xs outline-none"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </label>

                <label className="block text-xs">
                  <span className="block mb-1 font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Instrument
                  </span>
                  <select
                    value={selectedPerformer.instrumentId}
                    onChange={(e) =>
                      updatePerformer(selectedPerformer.id, { instrumentId: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-xl border text-xs"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {instruments.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Position & Facing */}
            <div
              className="p-3 rounded-2xl border space-y-2.5"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="flex items-center justify-between text-[11px] font-mono-meta" style={{ color: 'var(--text-secondary)' }}>
                <span>POS ({venue.unitLabel})</span>
                <span>X: {selectedPerformer.x} · Y: {selectedPerformer.y}</span>
              </div>

              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className="flex items-center gap-1">
                  <Compass className="w-3.5 h-3.5" />
                  Facing
                </span>
                <span className="font-mono-meta">
                  {Math.round(((selectedPerformer.facingAngle * 180) / Math.PI + 360) % 360)}°
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 text-[11px]">
                {[
                  ['Front', Math.PI / 2],
                  ['Back', -Math.PI / 2],
                  ['Left', Math.PI],
                  ['Right', 0],
                ].map(([label, angle]) => (
                  <button
                    key={label as string}
                    onClick={() =>
                      updatePerformer(selectedPerformer.id, { facingAngle: angle as number })
                    }
                    className="py-1 rounded-full border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Select Line (Row / Column) Up-To-Who Picker! */}
          </>
        )}

        {/* MULTI-PLAYER SUMMARY HEADER (keeps right drawer constantly visible!) */}
        {selectedPerformerIds.length > 1 && anchorPerformer && (
          <div
            className="p-3 rounded-2xl border space-y-2"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="text-xs font-extrabold">
              {selectedPerformerIds.length} Players Selected
            </div>
            <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
              {performers
                .filter((p) => selectedPerformerIds.includes(p.id))
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPerformers([p.id])}
                    title="Click to inspect just this player"
                    className="px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer hover:opacity-80"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {p.name || p.code}
                  </button>
                ))}
            </div>
            <div className="grid grid-cols-4 gap-1 text-[10px] font-semibold pt-1">
              {[
                ['Front', Math.PI / 2],
                ['Back', -Math.PI / 2],
                ['Left', Math.PI],
                ['Right', 0],
              ].map(([label, angle]) => (
                <button
                  key={label as string}
                  onClick={() =>
                    selectedPerformerIds.forEach((id) =>
                      updatePerformer(id, { facingAngle: angle as number })
                    )
                  }
                  className="py-1 rounded-full border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Bulk Gender Switcher for Multi-Selected Row / Squad */}
            <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-color)' }}>
              <span className="block font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--text-secondary)' }}>
                Set Group Gender (3D Model)
              </span>
              <div className="grid grid-cols-2 gap-1.5 text-xs font-bold">
                {(['male', 'female'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() =>
                      selectedPerformerIds.forEach((id) => updatePerformer(id, { gender: g }))
                    }
                    className="py-1 rounded-full border cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {g === 'male' ? '♂ All Male' : '♀ All Female'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* PERSISTENT SELECT LINE (ROW / COL) UP-TO-WHO PICKER — ALWAYS AVAILABLE FOR 1 OR MORE SELECTED PLAYERS! */}
        {anchorPerformer && (
          <div
            className="p-3 rounded-2xl border space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Select Line ({lineMembers.length})
              </span>
              <div
                className="flex items-center p-0.5 rounded-full border text-[10px] font-bold"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
              >
                <button
                  onClick={() => setLineAxis('row')}
                  className="px-2 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: lineAxis === 'row' ? 'var(--accent-color)' : 'transparent',
                    color: lineAxis === 'row' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  <Rows3 className="w-3 h-3" />
                  Row
                </button>
                <button
                  onClick={() => setLineAxis('col')}
                  className="px-2 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: lineAxis === 'col' ? 'var(--accent-color)' : 'transparent',
                    color: lineAxis === 'col' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  <Columns3 className="w-3 h-3" />
                  Col
                </button>
              </div>
            </div>

            {lineMembers.length > 1 ? (
              <>
                <button
                  onClick={() => {
                    setHoveredPreviewIds([]);
                    setSelectedPerformers(lineMembers.map((p) => p.id));
                  }}
                  onMouseEnter={() => setHoveredPreviewIds(lineMembers.map((p) => p.id))}
                  onMouseLeave={() => setHoveredPreviewIds([])}
                  className="btn-tactile w-full py-1.5 px-3 rounded-xl border text-[11px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-color)',
                    color: 'var(--accent-text)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  Select Entire {lineAxis === 'row' ? 'Row' : 'Column'} ({lineMembers.length})
                </button>

                {/* 1-Click Gather Selected Together As One Solid Group! */}
                {selectedPerformerIds.length >= 2 && (
                  <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-color)' }}>
                    <div className="font-mono-meta text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Gather Together As One ({selectedPerformerIds.length})
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'back', label: '↑ Back' },
                          { id: 'center', label: '◎ Center' },
                          { id: 'front', label: '↓ Front' },
                          { id: 'left', label: '← Left' },
                          { id: 'right', label: '→ Right' },
                        ] as const
                      ).map((spot) => (
                        <button
                          key={spot.id}
                          type="button"
                          onClick={() => gatherSelectedAt(spot.id)}
                          title={`Gather all ${selectedPerformerIds.length} selected players into one neat block at the ${spot.label}`}
                          className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer hover:border-emerald-500"
                          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                        >
                          {spot.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setIsPickingGatherSpot(!isPickingGatherSpot)}
                        title="Click anywhere on the field to gather all selected players right at that spot!"
                        className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer"
                        style={{
                          backgroundColor: isPickingGatherSpot ? '#10b981' : 'var(--bg-panel)',
                          borderColor: isPickingGatherSpot ? '#059669' : 'var(--border-strong)',
                          color: isPickingGatherSpot ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        {isPickingGatherSpot ? 'Cancel' : '📍 Pick'}
                      </button>
                    </div>
                  </div>
                )}

                {/* 1-Click Dress / Straighten Line (Row, Col, or Diagonal!) */}
                {selectedPerformerIds.length >= 2 && (
                  <div className="space-y-1">
                    <div className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                      Straighten Selected ({selectedPerformerIds.length})
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => straightenSelectedLine('row')}
                        title="Dress & align selected players into a crisp horizontal Row"
                        className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer hover:border-emerald-500"
                        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                      >
                        — Row
                      </button>
                      <button
                        type="button"
                        onClick={() => straightenSelectedLine('col')}
                        title="Dress & align selected players into a crisp vertical Column"
                        className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer hover:border-emerald-500"
                        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                      >
                        | Col
                      </button>
                      <button
                        type="button"
                        onClick={() => straightenSelectedLine('auto')}
                        title="Straighten selected players evenly along a clean line/diagonal"
                        className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer hover:border-emerald-500"
                        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                      >
                        ⟋ Line
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Hover to preview, click to pick from <strong>{anchorPerformer.code}</strong> up to:
                  </div>
                  <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
                    {lineMembers.map((member) => {
                      const isSelf = member.id === anchorPerformer.id;
                      if (isSelf) return null;
                      const rangeIds = getRangeUpTo(member.id);
                      const isAlreadyInSel = selectedPerformerIds.includes(member.id);
                      return (
                        <button
                          key={member.id}
                          onClick={() => handleSelectUpTo(member.id)}
                          onMouseEnter={() => setHoveredPreviewIds(rangeIds)}
                          onMouseLeave={() => setHoveredPreviewIds([])}
                          title={`Select ${anchorPerformer.code} through ${member.name || member.code} (${rangeIds.length} players)`}
                          className="px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:border-sky-400 hover:bg-sky-500/15 transition-colors"
                          style={{
                            backgroundColor: isAlreadyInSel ? 'rgba(6, 182, 212, 0.16)' : 'var(--bg-panel)',
                            borderColor: isAlreadyInSel ? '#06b6d4' : 'var(--border-color)',
                          }}
                        >
                          <ArrowRight className="w-2.5 h-2.5 opacity-60" />
                          <span>{member.name || member.code}</span>
                          <span className="opacity-55 font-mono-meta text-[9px]">({rangeIds.length})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                No other players in this {lineAxis === 'row' ? 'row' : 'column'}. Try switching to{' '}
                <strong>{lineAxis === 'row' ? 'Col' : 'Row'}</strong>!
              </div>
            )}
          </div>
        )}

        {/* PROP INSPECTOR */}
        {selectedProp && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <Box className="w-3.5 h-3.5" />
                {selectedProp.label}
              </span>
              <button
                onClick={async () => {
                  const ok = await martsaGuard.confirm({
                    tag: 'DELETE PROP',
                    title: `Delete "${selectedProp.label}"?`,
                    description: 'Removes this 3D stage prop from the current formation.',
                    impact: 'You can press Ctrl+Z to undo.',
                    tone: 'danger',
                    confirmLabel: 'Delete Prop',
                  });
                  if (!ok) return;
                  const label = selectedProp.label;
                  deleteProp(selectedProp.id);
                  martsaGuard.notify({
                    tag: 'PROP DELETED',
                    title: `Removed "${label}"`,
                    tone: 'danger',
                    actionLabel: 'Undo',
                    onAction: () => useBandStore.getState().undo(),
                  });
                }}
                className="p-1.5 rounded-full hover:bg-red-500/15 text-red-500 cursor-pointer"
                title="Delete prop"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <input
              type="text"
              value={selectedProp.label}
              onChange={(e) => updateProp(selectedProp.id, { label: e.target.value })}
              className="w-full px-3 py-1.5 rounded-xl border bg-transparent text-xs outline-none"
              style={{ borderColor: 'var(--border-color)' }}
            />

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label>
                <span className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Width</span>
                <input
                  type="number"
                  min={2}
                  max={60}
                  value={selectedProp.width}
                  onChange={(e) => updateProp(selectedProp.id, { width: Number(e.target.value) })}
                  className="w-full px-2 py-1 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </label>
              <label>
                <span className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Depth</span>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={selectedProp.height}
                  onChange={(e) => updateProp(selectedProp.id, { height: Number(e.target.value) })}
                  className="w-full px-2 py-1 rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </label>
              <label>
                <span className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Color</span>
                <input
                  type="color"
                  value={selectedProp.color}
                  onChange={(e) => updateProp(selectedProp.id, { color: e.target.value })}
                  className="w-full h-7 rounded cursor-pointer bg-transparent"
                />
              </label>
            </div>

            <div
              className="p-3 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-mono-meta text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  <Link2 className="w-3 h-3" />
                  Linked Crew ({selectedProp.linkedCrewIds.length})
                </div>
                {selectedProp.linkedCrewIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const crew = selectedProp.linkedCrewIds
                        .map((cid) => performers.find((p) => p.id === cid))
                        .filter((p): p is NonNullable<typeof p> => Boolean(p));
                      if (crew.length === 0) return;
                      const cos = Math.cos(selectedProp.rotation || 0);
                      const sin = Math.sin(selectedProp.rotation || 0);
                      const span = Math.max(2, selectedProp.width * 0.8);
                      const offsetBack = Math.max(1.8, selectedProp.height / 2 + 1.4);
                      const updates = crew.map((c, idx) => {
                        const frac = crew.length > 1 ? idx / (crew.length - 1) - 0.5 : 0;
                        const lx = frac * span;
                        const ly = -offsetBack;
                        const wx = selectedProp.x + lx * cos - ly * sin;
                        const wy = selectedProp.y + lx * sin + ly * cos;
                        return { id: c.id, x: Number(wx.toFixed(2)), y: Number(wy.toFixed(2)) };
                      });
                      useBandStore.getState().pushHistorySnapshot();
                      useBandStore.getState().movePerformers(updates);
                    }}
                    className="px-2 py-0.5 rounded-md border border-emerald-500/45 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-[9.5px] font-extrabold cursor-pointer hover:bg-emerald-500 hover:text-white transition-colors"
                    title="Snap all linked Props Crew cleanly behind this prop so they push/move it together into this Set"
                  >
                    Sync Crew → Prop
                  </button>
                )}
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {crewCandidates.slice(0, 30).map((p) => {
                  const linked = selectedProp.linkedCrewIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      onClick={() => togglePropCrewLink(selectedProp.id, p.id)}
                      className="w-full px-2.5 py-1.5 rounded-xl border text-xs flex items-center justify-between cursor-pointer"
                      style={{
                        backgroundColor: linked ? 'var(--accent-color)' : 'var(--bg-panel)',
                        borderColor: linked ? 'var(--accent-color)' : 'var(--border-color)',
                        color: linked ? 'var(--accent-text)' : 'var(--text-primary)',
                      }}
                    >
                      <span className="truncate">
                        <strong>{p.code}</strong> {p.name && `— ${p.name}`}
                      </span>
                      {linked && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
