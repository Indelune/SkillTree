import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { ClassDefinition } from '../types/skillTree';
import { soundEngine } from '../utils/soundEngine';

interface ClassPasscodeGateProps {
  classDef: ClassDefinition;
  submitting: boolean;
  error: string | null;
  onSubmitPasscode: (passcode: string) => void;
}

export const ClassPasscodeGate: React.FC<ClassPasscodeGateProps> = ({
  classDef,
  submitting,
  error,
  onSubmitPasscode,
}) => {
  const [passcode, setPasscode] = useState('');
  const [showCode, setShowCode] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim() || submitting) return;
    onSubmitPasscode(passcode.trim());
  };

  return (
    <div className="w-full max-w-[1240px] mx-auto">
      <div className="relative rounded-xl border border-white/[0.08] bg-[#0D1119] tree-grid-bg min-h-[460px] flex items-center justify-center p-6 overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 45%, ${classDef.accentSoft} 0%, transparent 58%)`,
          }}
        />

        <form
          onSubmit={handleSubmit}
          className="relative z-10 w-full max-w-sm rounded-xl border border-white/10 bg-[#121721]/95 backdrop-blur-md p-6 shadow-[0_18px_45px_rgba(0,0,0,0.65)] flex flex-col items-center text-center"
        >
          {/* Class Sigil Emblem */}
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center p-2.5 border-2"
            style={{
              borderColor: classDef.accent,
              boxShadow: `0 0 24px ${classDef.accentGlow}`,
              background: `radial-gradient(circle, ${classDef.accent} 0%, ${classDef.accent}d8 64%, ${classDef.accent}75 90%, transparent 100%)`,
            }}
          >
            <img
              src={classDef.sigilUrl}
              alt={`${classDef.name} sigil`}
              className="w-full h-full object-contain pointer-events-none select-none"
            />
          </div>

          <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Lock className="w-3.5 h-3.5" style={{ color: classDef.accent }} />
            <span>Protected Class Tree</span>
          </div>

          <h2 className="mt-1 font-display text-xl font-bold tracking-wide text-slate-100">
            {classDef.name}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Enter the {classDef.name} password to view and sync this skill tree.
          </p>

          <div className="mt-5 w-full relative">
            <input
              type={showCode ? 'text' : 'password'}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              maxLength={16}
              placeholder="Enter class password"
              autoComplete="off"
              autoFocus
              aria-label={`${classDef.name} class password`}
              className="w-full rounded-lg border border-white/12 bg-[#0A0D12] px-3.5 py-2.5 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-white/40 font-mono-tabular tracking-widest"
            />
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setShowCode((v) => !v);
              }}
              aria-label={showCode ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
            >
              {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {error && (
            <p className="mt-2.5 text-xs text-red-400 font-medium" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !passcode.trim()}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-slate-950 transition-opacity duration-150 disabled:opacity-45 cursor-pointer"
            style={{ backgroundColor: classDef.accent }}
          >
            <KeyRound className="w-3.5 h-3.5" />
            {submitting ? 'Verifying...' : `Unlock ${classDef.name}`}
          </button>
        </form>
      </div>
    </div>
  );
};
