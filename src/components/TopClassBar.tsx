import React from 'react';
import { LogOut, User, Volume2, VolumeX } from 'lucide-react';
import { CLASSES, CLASS_ORDER, WATCHER_TAB } from '../data/classes';
import {
  ClassId,
  PointsMap,
  TopTabId,
  UnlockedSkillsMap,
  UserProfile,
} from '../types/skillTree';
import { SigilDot } from './SigilDot';

interface TopClassBarProps {
  activeTab: TopTabId;
  unlockedMap: UnlockedSkillsMap;
  pointsMap: PointsMap;
  authorizedClasses: Record<ClassId, boolean>;
  isAdmin: boolean;
  userEmail?: string | null;
  userProfile?: UserProfile | null;
  isMuted: boolean;
  onToggleMute: () => void;
  onSelectTab: (tab: TopTabId) => void;
  onOpenAccount?: () => void;
  onSignOut?: () => void;
}

export const TopClassBar: React.FC<TopClassBarProps> = ({
  activeTab,
  unlockedMap,
  pointsMap,
  authorizedClasses,
  isAdmin,
  userEmail,
  userProfile,
  isMuted,
  onToggleMute,
  onSelectTab,
  onOpenAccount,
  onSignOut,
}) => {
  const activeTitle =
    activeTab === 'watcher' ? WATCHER_TAB.name : CLASSES[activeTab].name;
  const activeEpithet =
    activeTab === 'watcher' ? WATCHER_TAB.epithet : CLASSES[activeTab].epithet;
  const activeAccent =
    activeTab === 'watcher' ? WATCHER_TAB.accent : CLASSES[activeTab].accent;

  const accountLabel =
    userProfile?.username?.trim() ||
    userProfile?.characterName?.trim() ||
    'Account';

  return (
    <header className="w-full border-b border-white/[0.08] bg-[#0D1119]/95 backdrop-blur-sm">
      <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-5 md:gap-6">
        {/* Left: Single-element display title */}
        <div className="md:justify-self-start min-w-0">
          <h1 className="font-display text-lg font-bold tracking-wider text-slate-100 whitespace-nowrap">
            Spiritual Levels
          </h1>
        </div>

        {/* Center: 5 Class Selection Dots + 6th Watcher Admin Dot */}
        <nav
          aria-label="Class and Watcher selection"
          className="md:justify-self-center flex items-start justify-center gap-3 sm:gap-5 flex-wrap shrink-0"
        >
          {CLASS_ORDER.map((classId) => {
            const cls = CLASSES[classId];
            const isActive = activeTab === classId;
            const hasAccess = authorizedClasses[classId] || isAdmin;
            const unlockedCount = unlockedMap[classId]?.length ?? 0;
            const availablePoints = pointsMap[classId] ?? 0;

            return (
              <div
                key={classId}
                className="relative flex flex-col items-center w-[66px] shrink-0"
              >
                <SigilDot
                  label={cls.name}
                  subLabel={hasAccess ? `${unlockedCount}/${availablePoints}` : 'Locked'}
                  sigilSrc={cls.sigilUrl}
                  state={isActive ? 'active-class' : 'inactive-class'}
                  accentColor={cls.accent}
                  accentGlow={cls.accentGlow}
                  size="md"
                  onClick={() => onSelectTab(classId)}
                />
                <div
                  aria-hidden="true"
                  className={`mt-1.5 w-6 h-0.5 rounded-full transition-opacity duration-200 ${
                    isActive ? 'opacity-100' : 'opacity-0'
                  }`}
                  style={{ backgroundColor: cls.accent }}
                />
              </div>
            );
          })}

          <div
            aria-hidden="true"
            className="hidden sm:block h-12 w-px bg-white/10 self-start mt-1 mx-0.5"
          />

          {/* 6th Dot: The Watcher (Admin Tab) */}
          <div className="relative flex flex-col items-center w-[66px] shrink-0">
            <SigilDot
              label={WATCHER_TAB.name}
              subLabel={isAdmin ? 'Admin' : 'Locked'}
              sigilSrc={WATCHER_TAB.sigilUrl}
              sigilBackdrop="dark-obsidian"
              state={
                activeTab === 'watcher'
                  ? 'active-class'
                  : isAdmin
                    ? 'inactive-class'
                    : 'locked'
              }
              accentColor={WATCHER_TAB.accent}
              accentGlow={WATCHER_TAB.accentGlow}
              size="md"
              onClick={() => onSelectTab('watcher')}
            />
            <div
              aria-hidden="true"
              className={`mt-1.5 w-6 h-0.5 rounded-full transition-opacity duration-200 ${
                activeTab === 'watcher' ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ backgroundColor: WATCHER_TAB.accent }}
            />
          </div>
        </nav>

        {/* Right: Active tab info + sound toggle + account profile + sign-out */}
        <div className="w-full min-w-0 md:justify-self-end flex items-center justify-center md:justify-end gap-2.5">
          <div className="hidden xl:block text-right mr-1 min-w-0">
            <p
              className="text-xs font-medium tracking-wide truncate"
              style={{ color: activeAccent }}
            >
              {activeTitle}
            </p>
            <p className="text-xs text-slate-400 truncate" title={activeEpithet}>
              {activeEpithet}
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={!isMuted}
            aria-label={isMuted ? 'Unmute ambience music' : 'Mute ambience music'}
            title={isMuted ? 'Unmute ambience music (sound effects stay on)' : 'Mute ambience music (sound effects stay on)'}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors duration-150 shrink-0 cursor-pointer ${
              isMuted
                ? 'text-slate-500 bg-[#0A0D12] border-white/10 hover:text-slate-300 hover:border-white/20'
                : 'text-slate-200 bg-[#121721] border-white/15 hover:text-white hover:border-white/30'
            }`}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {userEmail && onOpenAccount && (
            <button
              type="button"
              onClick={onOpenAccount}
              title={
                userProfile?.characterName
                  ? `${accountLabel} · Character: ${userProfile.characterName}`
                  : 'Set your username and character name'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-[#121721] border border-white/10 hover:text-white hover:border-white/25 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="max-w-[110px] truncate">{accountLabel}</span>
            </button>
          )}

          {userEmail && onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              title={`Signed in as ${userEmail}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 border border-white/10 hover:text-white hover:border-white/25 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
