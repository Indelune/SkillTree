import React, { useEffect, useState } from 'react';
import { User, X } from 'lucide-react';
import { UserProfile } from '../types/skillTree';
import { soundEngine } from '../utils/soundEngine';

interface AccountProfileModalProps {
  isOpen: boolean;
  userEmail: string | null;
  profile: UserProfile | null;
  onClose: () => void;
  onSave: (username: string, characterName: string) => Promise<void>;
}

export const AccountProfileModal: React.FC<AccountProfileModalProps> = ({
  isOpen,
  userEmail,
  profile,
  onClose,
  onSave,
}) => {
  const [username, setUsername] = useState(profile?.username ?? '');
  const [characterName, setCharacterName] = useState(profile?.characterName ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setUsername(profile?.username ?? '');
    setCharacterName(profile?.characterName ?? '');
  }, [isOpen, profile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  const trimmedUsername = username.trim();
  const trimmedCharacterName = characterName.trim();
  const currentUsername = profile?.username ?? '';
  const currentCharacterName = profile?.characterName ?? '';
  const hasChanges =
    trimmedUsername !== currentUsername || trimmedCharacterName !== currentCharacterName;
  const isValid =
    trimmedUsername.length <= 32 &&
    trimmedCharacterName.length <= 40 &&
    (trimmedUsername.length > 0 || trimmedCharacterName.length > 0 || Boolean(profile));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !hasChanges || !isValid) return;
    setSaving(true);
    try {
      await onSave(trimmedUsername, trimmedCharacterName);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-profile-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-white/10 bg-[#0D1119] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full border border-white/12 bg-[#121721] flex items-center justify-center shrink-0 text-slate-200">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="account-profile-title"
                className="font-display text-lg font-bold tracking-wide text-slate-100"
              >
                Account Profile
              </h2>
              {userEmail && (
                <p className="text-xs text-slate-400 truncate">{userEmail}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            disabled={saving}
            aria-label="Close account profile"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="account-username-input"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Username
            </label>
            <input
              id="account-username-input"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={32}
              autoComplete="username"
              autoFocus
              placeholder="Enter your player username"
              className="w-full rounded-lg border border-white/12 bg-[#0A0D12] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-white/40"
            />
          </div>

          <div>
            <label
              htmlFor="account-character-input"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Character Name
            </label>
            <input
              id="account-character-input"
              type="text"
              value={characterName}
              onChange={(e) => setCharacterName(e.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder="Enter your character name"
              className="w-full rounded-lg border border-white/12 bg-[#0A0D12] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-white/40"
            />
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Your username and character name are saved to your account and shown to the Watcher alongside your class access.
          </p>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              disabled={saving}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-[#121721] text-slate-200 border border-white/10 hover:border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !hasChanges || !isValid}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
