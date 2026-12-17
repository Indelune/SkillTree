import React, { useState } from 'react';
import { Minus, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { CLASSES, CLASS_ORDER, WATCHER_TAB } from '../data/classes';
import {
  AdminRecord,
  ClassAccessRecord,
  ClassId,
  PointsMap,
  UnlockedSkillsMap,
} from '../types/skillTree';

interface WatcherAdminPanelProps {
  pointsMap: PointsMap;
  unlockedMap: UnlockedSkillsMap;
  accessRecords: ClassAccessRecord[];
  adminRecords: AdminRecord[];
  currentUserEmail: string | null;
  currentUserUid: string;
  onAdjustPartyPoints: (delta: 1 | -1) => void;
  onAdjustClassPoints: (classId: ClassId, delta: 1 | -1) => void;
  onRevokeClassAccess: (accessId: string) => void;
  onGrantAdmin: (identifier: string) => Promise<void>;
  onRevokeAdmin: (adminId: string) => void;
}

export const WatcherAdminPanel: React.FC<WatcherAdminPanelProps> = ({
  pointsMap,
  unlockedMap,
  accessRecords,
  adminRecords,
  currentUserEmail,
  currentUserUid,
  onAdjustPartyPoints,
  onAdjustClassPoints,
  onRevokeClassAccess,
  onGrantAdmin,
  onRevokeAdmin,
}) => {
  const [newAdminId, setNewAdminId] = useState('');
  const [adminSubmitting, setAdminSubmitting] = useState(false);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newAdminId.trim();
    if (!trimmed || adminSubmitting) return;
    setAdminSubmitting(true);
    try {
      await onGrantAdmin(trimmed);
      setNewAdminId('');
    } finally {
      setAdminSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-[1240px] mx-auto space-y-6">
      {/* Header + Party-Wide Level Controls */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0D1119] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center p-2 border border-slate-300/40 shrink-0"
              style={{
                background: 'radial-gradient(circle, #1E293B 0%, #0F172A 70%, #0A0D12 100%)',
                boxShadow: `0 0 20px ${WATCHER_TAB.accentGlow}`,
              }}
            >
              <img
                src={WATCHER_TAB.sigilUrl}
                alt="Watcher sigil"
                className="w-full h-full object-contain pointer-events-none select-none"
              />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide text-slate-100">
                Watcher Command
              </h2>
              <p className="text-xs text-slate-400">
                Control Spiritual Level points for the entire party or individual classes, and manage account access.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => onAdjustPartyPoints(-1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#121721] text-slate-200 border border-white/12 hover:border-white/30 hover:bg-[#171E2C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
              1 Point Everyone
            </button>
            <button
              type="button"
              onClick={() => onAdjustPartyPoints(1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              1 Point Everyone
            </button>
          </div>
        </div>

        {/* Individual Class Point Controls */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {CLASS_ORDER.map((classId) => {
            const cls = CLASSES[classId];
            const pts = pointsMap[classId] ?? 0;
            const spent = unlockedMap[classId]?.length ?? 0;

            return (
              <div
                key={classId}
                className="rounded-lg border border-white/[0.08] bg-[#121721] p-4 flex flex-col justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center p-1.5 shrink-0 border"
                    style={{
                      borderColor: cls.accent,
                      background: `radial-gradient(circle, ${cls.accent} 0%, ${cls.accent}d8 64%, ${cls.accent}75 90%, transparent 100%)`,
                    }}
                  >
                    <img
                      src={cls.sigilUrl}
                      alt={`${cls.name} sigil`}
                      className="w-full h-full object-contain pointer-events-none select-none"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-semibold text-slate-100 truncate">
                      {cls.name}
                    </h3>
                    <p className="text-xs font-mono-tabular text-slate-400">
                      Points: {pts} / 4 · Spent: {spent}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pts <= 0}
                    onClick={() => onAdjustClassPoints(classId, -1)}
                    aria-label={`Remove 1 point from ${cls.name}`}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0A0D12] text-slate-200 border border-white/10 hover:border-white/25 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                    1 Pt
                  </button>
                  <button
                    type="button"
                    disabled={pts >= 4}
                    onClick={() => onAdjustClassPoints(classId, 1)}
                    aria-label={`Give 1 point to ${cls.name}`}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-slate-950 disabled:opacity-35 disabled:cursor-not-allowed transition-opacity cursor-pointer"
                    style={{ backgroundColor: cls.accent }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    1 Pt
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom 2-Column Split: Class Access Registry & Database Admins */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Account Class Access Registry */}
        <section className="rounded-xl border border-white/[0.08] bg-[#0D1119] p-6 flex flex-col">
          <div>
            <h3 className="font-display text-base font-bold tracking-wide text-slate-100">
              Account Class Access
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Accounts that have unlocked a class password. Removing access locks that class immediately for the account.
            </p>
          </div>

          <div className="mt-4 flex-1 space-y-2">
            {accessRecords.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-white/[0.08] rounded-lg">
                No player accounts currently hold class access.
              </p>
            ) : (
              accessRecords.map((record) => {
                const cls = CLASSES[record.classId];
                return (
                  <div
                    key={record.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#121721] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-100 truncate">
                        {record.displayName || 'Player'}
                        <span className="text-slate-400 font-normal">
                          {' · '}
                          {record.email || record.uid}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium" style={{ color: cls.accent }}>
                        {cls.name}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRevokeClassAccess(record.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-red-300 border border-red-400/25 hover:bg-red-500/15 hover:text-red-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Admin Permissions */}
        <section className="rounded-xl border border-white/[0.08] bg-[#0D1119] p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-slate-200" />
              <h3 className="font-display text-base font-bold tracking-wide text-slate-100">
                Watcher Admin Accounts
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Grant Watcher access by adding an account&apos;s Google email or UID below, or by creating a document in the <span className="font-mono-tabular text-slate-300">admins</span> collection in Firebase Console with the email or UID as the Document ID.
            </p>

            <form onSubmit={handleAddAdmin} className="mt-4 flex items-center gap-2">
              <input
                type="text"
                value={newAdminId}
                onChange={(e) => setNewAdminId(e.target.value)}
                placeholder="Account email or Firebase UID"
                aria-label="Account email or Firebase UID"
                className="flex-1 min-w-0 rounded-lg border border-white/12 bg-[#0A0D12] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-white/40"
              />
              <button
                type="submit"
                disabled={adminSubmitting || !newAdminId.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add Admin
              </button>
            </form>

            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#121721] px-3.5 py-2">
                <span className="text-xs text-slate-200 truncate">
                  joaon.JF61@gmail.com
                  <span className="text-slate-500"> · Owner</span>
                </span>
              </div>

              {adminRecords.map((admin) => (
                <div
                  key={admin.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#121721] px-3.5 py-2"
                >
                  <span className="text-xs text-slate-200 truncate font-mono-tabular">
                    {admin.id}
                  </span>
                  {admin.id !== 'joaon.JF61@gmail.com' && (
                    <button
                      type="button"
                      onClick={() => onRevokeAdmin(admin.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-red-300 border border-red-400/25 hover:bg-red-500/15 hover:text-red-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 font-mono-tabular truncate">
            Signed in: {currentUserEmail ?? 'Unknown'} · UID: {currentUserUid}
          </p>
        </section>
      </div>
    </div>
  );
};
