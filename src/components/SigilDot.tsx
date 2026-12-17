import React, { useRef, useState } from 'react';

export type DotState = 'unlocked' | 'available' | 'locked' | 'active-class' | 'inactive-class';

interface SigilDotProps {
  label: string;
  sigilSrc?: string;
  sigilBackdrop?: 'light-aura' | 'dark-obsidian';
  state: DotState;
  accentColor: string;
  accentGlow: string;
  size?: 'sm' | 'md' | 'lg';
  isKeystone?: boolean;
  centerIcon?: 'lock';
  onClick: () => void;
  onHoverStart?: (el: HTMLElement) => void;
  onHoverEnd?: () => void;
  subLabel?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-12 h-12',
  md: 'w-14 h-14',
  lg: 'w-16 h-16',
};

export const SigilDot: React.FC<SigilDotProps> = ({
  label,
  sigilSrc,
  sigilBackdrop = 'light-aura',
  state,
  accentColor,
  accentGlow,
  size = 'md',
  isKeystone = false,
  centerIcon,
  onClick,
  onHoverStart,
  onHoverEnd,
  subLabel,
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [imgError, setImgError] = useState(false);

  const isUnlockedOrActive = state === 'unlocked' || state === 'active-class';
  const isAvailable = state === 'available';
  const isLocked = state === 'locked';
  const isInactiveClass = state === 'inactive-class';
  const hasSigil = Boolean(sigilSrc && !imgError);

  const ringBorderColor = isUnlockedOrActive
    ? accentColor
    : isAvailable
      ? 'rgba(226, 232, 240, 0.55)'
      : isInactiveClass
        ? `${accentColor}66`
        : 'rgba(148, 163, 184, 0.2)';

  const outerShadow = isUnlockedOrActive
    ? `0 0 24px ${accentGlow}, inset 0 0 12px rgba(0,0,0,0.35)`
    : isInactiveClass && hasSigil
      ? `0 0 14px ${accentColor}30`
      : isAvailable
        ? '0 0 14px rgba(255,255,255,0.08)'
        : 'none';

  const backdropStyle =
    sigilBackdrop === 'dark-obsidian'
      ? {
          background:
            'radial-gradient(circle, #1E293B 0%, #0F172A 68%, #0A0D12 100%)',
        }
      : {
          background: `radial-gradient(circle, ${accentColor} 0%, ${accentColor}d8 64%, ${accentColor}75 90%, transparent 100%)`,
        };

  return (
    <div className="relative flex flex-col items-center select-none group">
      <div className="relative">
        {/* Outer keystone / active halo ring */}
        {(isKeystone || isUnlockedOrActive) && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1.5 rounded-full transition-opacity duration-200"
            style={{
              border: `1px solid ${isUnlockedOrActive ? accentColor : 'rgba(148,163,184,0.18)'}`,
              opacity: isUnlockedOrActive ? 0.6 : 0.32,
            }}
          />
        )}

        <button
          ref={buttonRef}
          type="button"
          onClick={onClick}
          onMouseEnter={() => {
            if (buttonRef.current && onHoverStart) {
              onHoverStart(buttonRef.current);
            }
          }}
          onMouseLeave={() => {
            if (onHoverEnd) {
              onHoverEnd();
            }
          }}
          onFocus={() => {
            if (buttonRef.current && onHoverStart) {
              onHoverStart(buttonRef.current);
            }
          }}
          onBlur={() => {
            if (onHoverEnd) {
              onHoverEnd();
            }
          }}
          aria-label={`${label}${
            isUnlockedOrActive
              ? ' (Unlocked)'
              : isAvailable
                ? ' (Available to unlock)'
                : isLocked
                  ? ' (Locked)'
                  : ''
          }`}
          className={`${SIZE_CLASSES[size]} relative rounded-full flex items-center justify-center overflow-hidden bg-[#121721] transition-[transform,filter,opacity,border-color,box-shadow] duration-200 ease-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 hover:scale-105 active:scale-95`}
          style={{
            borderWidth: isUnlockedOrActive || isKeystone ? '2px' : '1.5px',
            borderStyle: isAvailable ? 'dashed' : 'solid',
            borderColor: ringBorderColor,
            boxShadow: outerShadow,
          }}
        >
          {hasSigil ? (
            <div
              className={`w-full h-full rounded-full flex items-center justify-center transition-opacity duration-200 ${
                isUnlockedOrActive
                  ? 'opacity-100'
                  : isInactiveClass || isAvailable
                    ? 'opacity-65 group-hover:opacity-95'
                    : 'opacity-30 grayscale'
              }`}
              style={backdropStyle}
            >
              <img
                src={sigilSrc}
                alt={`${label} sigil`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-contain p-2 pointer-events-none select-none"
              />
            </div>
          ) : (
            /* Clean aura socket mark for perks awaiting custom sigils */
            <div
              className={`w-full h-full rounded-full flex items-center justify-center transition-colors duration-200 ${
                isUnlockedOrActive
                  ? 'bg-[#171E2C]'
                  : isAvailable
                    ? 'bg-[#131924]'
                    : 'bg-[#0E121B]'
              }`}
            >
              <svg
                viewBox="0 0 40 40"
                className="w-7 h-7 transition-opacity duration-200"
                aria-hidden="true"
              >
                <circle
                  cx="20"
                  cy="20"
                  r="14"
                  fill="none"
                  stroke={isUnlockedOrActive ? accentColor : 'rgba(148, 163, 184, 0.35)'}
                  strokeWidth="1"
                  strokeDasharray={isUnlockedOrActive ? undefined : '2 3'}
                />
                {centerIcon === 'lock' ? (
                  <>
                    <path
                      d="M16 19.5 V16.2 A4 4 0 0 1 24 16.2 V19.5"
                      fill="none"
                      stroke={isUnlockedOrActive ? accentColor : 'rgba(148, 163, 184, 0.48)'}
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                    <rect
                      x="14.5"
                      y="19.2"
                      width="11"
                      height="8.4"
                      rx="1.8"
                      fill={isUnlockedOrActive ? accentColor : 'rgba(148, 163, 184, 0.42)'}
                    />
                    <circle cx="20" cy="23.4" r="1.15" fill="#121721" />
                  </>
                ) : (
                  <circle
                    cx="20"
                    cy="20"
                    r="4"
                    fill={isUnlockedOrActive ? accentColor : 'rgba(148, 163, 184, 0.25)'}
                  />
                )}
                {isKeystone && (
                  <path
                    d="M20 3 L20 9 M20 31 L20 37 M3 20 L9 20 M31 20 L37 20"
                    stroke={isUnlockedOrActive ? accentColor : 'rgba(148, 163, 184, 0.3)'}
                    strokeWidth="1.2"
                  />
                )}
              </svg>
            </div>
          )}
        </button>
      </div>

      {/* Dot Label: Strictly perk/class name only */}
      <span
        className={`mt-2 text-center leading-tight tracking-wide transition-colors duration-150 max-w-[132px] ${
          size === 'lg' ? 'text-xs font-semibold' : 'text-[12px] font-medium'
        } ${
          isUnlockedOrActive
            ? 'text-slate-100'
            : isAvailable || isInactiveClass
              ? 'text-slate-300 group-hover:text-white'
              : 'text-slate-500'
        }`}
      >
        {label}
      </span>

      {subLabel && (
        <span className="mt-0.5 text-[11px] font-mono-tabular text-slate-500">
          {subLabel}
        </span>
      )}
    </div>
  );
};
