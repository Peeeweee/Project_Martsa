import React, { useMemo, useRef, useState } from 'react';
import { Camera, Search, User, X, Check } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { resizeImageToAvatar } from '../utils/avatar';

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Clean, distraction-free bulk Names, Spot Codes & Photo Avatars Manager.
 * Trainers can rapidly type student names, customize spot codes (e.g. SN-1 -> LEAD-1),
 * and upload student photos without clicking tiny dots on the field!
 */
export const NamesCodesModal: React.FC<Props> = ({ open, onClose }) => {
  const { performers, instruments, updatePerformer } = useBandStore();
  const [search, setSearch] = useState('');
  const [filterInst, setFilterInst] = useState<string>('all');
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const instMap = useMemo(
    () => new Map(instruments.map((i) => [i.id, i])),
    [instruments]
  );

  const presentInstruments = useMemo(() => {
    const ids = new Set(performers.map((p) => p.instrumentId));
    return instruments.filter((i) => ids.has(i.id));
  }, [performers, instruments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return performers.filter((p) => {
      if (filterInst !== 'all' && p.instrumentId !== filterInst) return false;
      if (!q) return true;
      const instName = instMap.get(p.instrumentId)?.name.toLowerCase() ?? '';
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        instName.includes(q)
      );
    });
  }, [performers, filterInst, search, instMap]);

  if (!open) return null;

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uploadingId) return;
    try {
      const dataUrl = await resizeImageToAvatar(file, 128);
      updatePerformer(uploadingId, { avatarUrl: dataUrl });
    } catch (err) {
      console.error('Avatar upload failed:', err);
    } finally {
      setUploadingId(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[82vh] rounded-3xl border-2 shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          boxShadow: '6px 8px 0px 0px var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoSelect}
          className="hidden"
        />

        {/* Header */}
        <div
          className="px-6 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div>
            <div className="font-mono-meta text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
              FAST ROSTER SHEET · {performers.length} PERFORMERS
            </div>
            <h2 className="font-extrabold text-lg">Assign Names, Spot Codes &amp; Avatars</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full border cursor-pointer"
            style={{ borderColor: 'var(--border-color)' }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Bar */}
        <div
          className="px-6 py-3 border-b flex flex-wrap items-center gap-2 shrink-0"
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
        >
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border flex-1 min-w-[180px]"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-secondary)' }} />
            <input
              type="text"
              placeholder="Search code, name, instrument..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-transparent text-xs outline-none w-full"
            />
          </div>

          <select
            value={filterInst}
            onChange={(e) => setFilterInst(e.target.value)}
            className="px-3 py-1.5 rounded-full border text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
          >
            <option value="all">All Instruments ({performers.length})</option>
            {presentInstruments.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.name}
              </option>
            ))}
          </select>
        </div>

        {/* Clean Editable Rows */}
        <div className="flex-1 overflow-y-auto px-6 py-3 divide-y" style={{ borderColor: 'var(--border-color)' }}>
          {filtered.map((p) => {
            const inst = instMap.get(p.instrumentId);
            const color = inst?.defaultColor ?? '#6366f1';
            return (
              <div
                key={p.id}
                className="py-2.5 flex items-center gap-3"
                style={{ borderColor: 'var(--border-color)' }}
              >
                {/* Photo Avatar Trigger */}
                <button
                  onClick={() => {
                    setUploadingId(p.id);
                    fileRef.current?.click();
                  }}
                  title="Upload student photo avatar"
                  className="relative w-10 h-10 rounded-full border-2 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer group"
                  style={{ borderColor: color, backgroundColor: 'var(--bg-card)' }}
                >
                  {p.avatarUrl ? (
                    <img src={p.avatarUrl} alt={p.code} className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                  )}
                  <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Camera className="w-3.5 h-3.5 text-white" />
                  </span>
                </button>

                {/* Editable Spot Code */}
                <input
                  type="text"
                  value={p.code}
                  maxLength={8}
                  onChange={(e) =>
                    updatePerformer(p.id, { code: e.target.value.toUpperCase() })
                  }
                  aria-label="Spot Code"
                  className="w-22 px-2.5 py-1.5 rounded-xl border font-mono-meta text-xs font-bold uppercase text-center bg-transparent outline-none focus:border-[var(--border-strong)]"
                  style={{ borderColor: 'var(--border-color)' }}
                />

                {/* Editable Student Name */}
                <input
                  type="text"
                  placeholder="Enter student name..."
                  value={p.name}
                  onChange={(e) => updatePerformer(p.id, { name: e.target.value })}
                  aria-label="Student Name"
                  className="flex-1 px-3 py-1.5 rounded-xl border text-xs font-medium bg-transparent outline-none focus:border-[var(--border-strong)]"
                  style={{ borderColor: 'var(--border-color)' }}
                />

                {/* Instrument Badge */}
                <span
                  className="hidden sm:inline-block font-mono-meta text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0"
                  style={{ backgroundColor: color + '22', color }}
                >
                  {inst?.name ?? p.instrumentId}
                </span>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          className="px-6 py-3.5 border-t flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
        >
          <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Changes save automatically. Click any avatar circle to upload a student photo.
          </span>
          <button
            onClick={onClose}
            className="btn-tactile px-5 py-2 rounded-full text-xs font-bold border-2 flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-color)',
              color: 'var(--accent-text)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
};
