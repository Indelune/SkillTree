import React from 'react';
import { LogOut } from 'lucide-react';
import { CLASSES, CLASS_ORDER } from '../data/classes';
import { ClassId, UnlockedSkillsMap } from '../types/skillTree';
import { SigilDot } from './SigilDot';

interface TopClassBarProps {
  activeClass: ClassId;
  unlockedMap: UnlockedSkillsMap;
  authorizedClasses: Record<ClassId, boolean>;
  userEmail?: string | null;
  onSelectClass: (classId: ClassId) => void;
  onSignOut?: () => void;
}

export const TopClassBar: React.FC<TopClassBarProps> = ({
  activeClass,
  unlockedMap,
  authorizedClasses,
  userEmail,
  onSelectClass,
  onSignOut,
}) => {
  return (
    <header className="w-full border-b border-white/[0.08] bg-[#0D1119]/95 backdrop-blur-sm">
      <div className="max-w-[1360px] mx-auto px-6 py-4 flex flex-col md:grid md:grid-cols-[1fr_auto_1fr] items-center gap-5 md:gap-6">
        {/* Left: Single-element display title */}
        <div className="md:justify-self-start shrink-0">
          <h1 className="font-display text-lg font-bold tracking-wider text-slate-100 whitespace-nowrap">
            Spiritual Levels
          </h1>
        </div>

        {/* Center: Class Selection Dots (strictly centered in equal-track grid) */}
        <nav
          aria-label="Class selection"
          className="md:justify-self-center flex items-start justify-center gap-4 sm:gap-7 flex-wrap"
        >
          {CLASS_ORDER.map((classId) => {
            const cls = CLASSES[classId];
            const isActive = activeClass === classId;
            const hasAccess = authorizedClasses[classId];
            const unlockedCount = unlockedMap[classId]?.length ?? 0;

            return (
              <div
                key={classId}
                className="relative flex flex-col items-center w-[68px] shrink-0"
              >
                <SigilDot
                  label={cls.name}
                  subLabel={hasAccess ? `${unlockedCount}/4` : 'Locked'}
                  sigilSrc={cls.sigilUrl}
                  state={isActive ? 'active-class' : 'inactive-class'}
                  accentColor={cls.accent}
                  accentGlow={cls.accentGlow}
                  size="md"
                  onClick={() => onSelectClass(classId)}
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
        </nav>

        {/* Right: Active class info + sign-out */}
        <div className="md:justify-self-end flex items-center justify-end gap-4 shrink-0">
          <div className="hidden lg:block text-right">
            <p
              className="text-xs font-medium tracking-wide"
              style={{ color: CLASSES[activeClass].accent }}
            >
              {CLASSES[activeClass].name}
            </p>
            <p className="text-xs text-slate-400 whitespace-nowrap">
              {CLASSES[activeClass].epithet}
            </p>
          </div>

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
