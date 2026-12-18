import React, { useMemo, useState } from 'react';
import { Lock, Check } from 'lucide-react';
import { SHARED_AURA_FEATS } from '../data/classes';
import { ActiveSharedAura, ClassDefinition, SharedFeat, SkillNode } from '../types/skillTree';
import { DotState, SigilDot } from './SigilDot';
import { FeatTooltipContent } from './FeatTooltipContent';
import { soundEngine } from '../utils/soundEngine';

interface SkillTreeCanvasProps {
  classDef: ClassDefinition;
  unlockedIds: string[];
  maxPoints: number;
  revealAll?: boolean;
  activeSharedAura?: ActiveSharedAura;
  onToggleNode: (node: SkillNode) => void;
  onToggleSharedAura?: (auraId: 'seeing-the-aura' | 'sealed-shell') => void;
}

const CANVAS_WIDTH = 1000;
const CANVAS_HEIGHT = 620;

export const SkillTreeCanvas: React.FC<SkillTreeCanvasProps> = ({
  classDef,
  unlockedIds,
  maxPoints,
  revealAll = false,
  activeSharedAura = null,
  onToggleNode,
  onToggleSharedAura,
}) => {
  // Store only the hovered ID so tooltip state updates live immediately upon clicking to unlock
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const unlockedSet = useMemo(() => new Set(unlockedIds), [unlockedIds]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, SkillNode>();
    for (const node of classDef.nodes) {
      map.set(node.id, node);
    }
    return map;
  }, [classDef.nodes]);

  const isRevealedByTree = (node: SkillNode): boolean => {
    if (node.level > maxPoints) return false;
    if (node.requires.length === 0) return true;
    return node.requires.some((reqId) => unlockedSet.has(reqId));
  };

  const getNodeState = (node: SkillNode): DotState => {
    if (unlockedSet.has(node.id)) {
      return 'unlocked';
    }
    if (!isRevealedByTree(node)) {
      return 'locked';
    }
    return node.level <= maxPoints ? 'available' : 'locked';
  };

  // Track which levels are unlocked and which levels are revealed from the fog
  const unlockedLevels = useMemo(() => {
    const levels = new Set<number>();
    for (const node of classDef.nodes) {
      if (unlockedSet.has(node.id)) {
        levels.add(node.level);
      }
    }
    return levels;
  }, [classDef.nodes, unlockedSet]);

  const visibleLevels = useMemo(() => {
    if (revealAll) {
      return new Set<number>([1, 2, 3, 4]);
    }
    const levels = new Set<number>();
    for (const node of classDef.nodes) {
      if (node.level <= maxPoints && isRevealedByTree(node)) {
        levels.add(node.level);
      }
    }
    return levels;
  }, [classDef.nodes, unlockedSet, maxPoints, revealAll]);

  const getSharedFeatState = (feat: SharedFeat): DotState => {
    if (feat.level > maxPoints) return 'locked';
    if (unlockedLevels.has(feat.level)) return 'unlocked';
    if (feat.level === 1 || unlockedLevels.has(feat.level - 1)) return 'available';
    return 'locked';
  };

  const hoveredTreeNode = hoveredId ? nodeMap.get(hoveredId) ?? null : null;
  const hoveredSharedFeat = hoveredId
    ? SHARED_AURA_FEATS.find((f) => f.id === hoveredId) ?? null
    : null;

  const tooltipLayout = useMemo(() => {
    if (hoveredTreeNode) {
      return {
        xPct: (hoveredTreeNode.x / CANVAS_WIDTH) * 100,
        yPct: (hoveredTreeNode.y / CANVAS_HEIGHT) * 100,
        showBelow: hoveredTreeNode.y < 200,
        alignRight: hoveredTreeNode.x > 740,
        alignLeft: hoveredTreeNode.x < 260,
      };
    }
    return null;
  }, [hoveredTreeNode]);

  return (
    <div className="w-full flex justify-center">
      <div className="w-full max-w-[1240px] flex flex-col lg:flex-row items-stretch gap-4">
        {/* Left Rail: Additional Feats (No overflow-hidden so hover tooltips never clip!) */}
        <aside
          aria-label="All-class free aura feats"
          className={`relative z-30 lg:w-[200px] shrink-0 rounded-xl border bg-[#0D1119] p-4 flex flex-col justify-between transition-all duration-300 ${
            activeSharedAura !== null
              ? 'border-white/35 shadow-[0_0_28px_rgba(255,255,255,0.16),inset_0_0_32px_rgba(255,255,255,0.08)]'
              : 'border-white/[0.08] shadow-[0_24px_60px_rgba(0,0,0,0.45)]'
          }`}
        >
          <div className="relative z-10">
            <h3 className="font-display text-xs font-bold tracking-wider text-slate-200 text-center">
              All-Class Feats
            </h3>
            <p className="mt-1 text-[11px] text-slate-400 text-center leading-snug">
              Gained free when reaching each level
            </p>
          </div>

          <div className="relative z-10 mt-6 lg:mt-0 flex lg:flex-col items-center justify-around lg:justify-end gap-8 lg:gap-12 lg:pb-8 flex-1">
            {[...SHARED_AURA_FEATS]
              .sort((a, b) => b.level - a.level)
              .map((feat) => {
                const featState = getSharedFeatState(feat);
                const isHiddenInFog = !revealAll && featState === 'locked';
                const isHovered = hoveredSharedFeat?.id === feat.id && !isHiddenInFog;

                const auraKey: 'seeing-the-aura' | 'sealed-shell' =
                  feat.id === 'shared-lvl1-seeing-the-aura'
                    ? 'seeing-the-aura'
                    : 'sealed-shell';
                const isSealedShell = auraKey === 'sealed-shell';
                const isFeatActive =
                  featState === 'unlocked' && activeSharedAura === auraKey;

                return (
                  <div key={feat.id} className="relative flex flex-col items-center">
                    {/* Fog veil hiding unreached level feat */}
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute -inset-6 rounded-full transition-opacity duration-500 ${
                        isHiddenInFog ? 'opacity-100' : 'opacity-0'
                      }`}
                      style={{
                        background:
                          'radial-gradient(circle, rgba(22, 29, 43, 0.92) 0%, rgba(13, 17, 25, 0.72) 55%, transparent 78%)',
                        filter: 'blur(6px)',
                      }}
                    />

                    {isHiddenInFog ? (
                      <div aria-hidden="true" className="w-24 h-[92px]" />
                    ) : (
                      <div className="flex flex-col items-center transition-[opacity,transform] duration-500 opacity-100 scale-100">
                        <span className="mb-2 text-[11px] font-mono-tabular text-slate-500">
                          Level {feat.level}
                        </span>

                        <SigilDot
                          label={feat.name}
                          sigilSrc={feat.sigilUrl}
                          centerIcon={isSealedShell ? 'lock' : undefined}
                          state={featState}
                          accentColor={isFeatActive ? '#FFFFFF' : classDef.accent}
                          accentGlow={
                            isFeatActive ? 'rgba(255, 255, 255, 0.55)' : classDef.accentGlow
                          }
                          size="md"
                          onClick={() => {
                            if (featState === 'unlocked') {
                              onToggleSharedAura?.(auraKey);
                            } else {
                              soundEngine.playPasscodeError();
                            }
                          }}
                          onHoverStart={() => {
                            setHoveredId(feat.id);
                            soundEngine.playHoverTick();
                          }}
                          onHoverEnd={() =>
                            setHoveredId((prev) => (prev === feat.id ? null : prev))
                          }
                        />
                      </div>
                    )}

                    {/* Conditional Tooltip for Shared Aura Feat */}
                    {isHovered && (
                      <div
                        role="tooltip"
                        className={`pointer-events-none absolute z-50 left-1/2 -translate-x-1/2 lg:translate-x-0 lg:left-full lg:ml-3 w-80 rounded-lg border border-white/12 bg-[#121721]/95 backdrop-blur-md p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.75)] ${
                          feat.level === 1
                            ? 'bottom-full mb-2 lg:mb-0 lg:bottom-0'
                            : 'top-full mt-2 lg:mt-0 lg:top-1/2 lg:-translate-y-1/2'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-display text-sm font-semibold text-slate-100 leading-snug">
                            {feat.name}
                          </h4>
                          {featState === 'unlocked' ? (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-medium shrink-0"
                              style={{ color: isFeatActive ? '#FFFFFF' : classDef.accent }}
                            >
                              <Check className="w-3.5 h-3.5" />
                              {isFeatActive ? 'Active' : 'Unlocked'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 shrink-0">
                              <Lock className="w-3 h-3" />
                              Locked
                            </span>
                          )}
                        </div>

                        <FeatTooltipContent
                          detail={feat.detail}
                          accentColor={classDef.accent}
                          previewOnly={featState !== 'unlocked' && !revealAll}
                          hintText={`Unlock the Level ${feat.level} ${classDef.name} feat to reveal full details.`}
                        />

                        {featState === 'unlocked' && (
                          <p className="mt-2 pt-1.5 border-t border-white/[0.08] text-[11.5px] text-slate-400">
                            {isFeatActive
                              ? `Active — click the dot to turn off ${feat.name}.`
                              : `Click the dot to activate ${feat.name}.`}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </aside>

        {/* Main Class Skill Tree Stage */}
        <div className="flex-1 overflow-x-auto pb-2 lg:pb-0">
          <div className="relative min-w-[740px] w-full aspect-[1000/620] rounded-xl border border-white/[0.08] bg-[#0D1119] tree-grid-bg overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
            {/* Ambient class radial glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              style={{
                background: `radial-gradient(circle at 50% 62%, ${classDef.accentSoft} 0%, transparent 62%)`,
              }}
            />

            {/* Level Tier Labels (hidden while that level is completely covered by fog) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-4 z-10 flex flex-col justify-between py-[84px] text-[11px] font-mono-tabular text-slate-500/75 select-none"
            >
              {[4, 3, 2, 1].map((lvl) => (
                <span
                  key={lvl}
                  className={`transition-opacity duration-500 ${
                    visibleLevels.has(lvl) ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  Lvl {lvl}
                </span>
              ))}
            </div>

            {/* SVG Connection Edges — only appear once parent node is unlocked */}
            <svg
              viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
              className="absolute inset-0 w-full h-full pointer-events-none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {classDef.nodes.map((node) =>
                node.requires.map((parentId) => {
                  const parent = nodeMap.get(parentId);
                  if (!parent) return null;

                  const parentUnlocked = unlockedSet.has(parent.id);
                  if (!revealAll && (!parentUnlocked || !isRevealedByTree(node))) return null;

                  const nodeUnlocked = unlockedSet.has(node.id);
                  const bothUnlocked = parentUnlocked && nodeUnlocked;
                  const pathAvailable = parentUnlocked && !nodeUnlocked;

                  const isRelatedToHover =
                    hoveredTreeNode &&
                    (hoveredTreeNode.id === node.id || hoveredTreeNode.id === parent.id);

                  const midY = (parent.y + node.y) / 2;
                  const d = `M ${parent.x} ${parent.y} C ${parent.x} ${midY}, ${node.x} ${midY}, ${node.x} ${node.y}`;

                  return (
                    <g key={`${parent.id}->${node.id}`}>
                      {(bothUnlocked || isRelatedToHover) && (
                        <path
                          d={d}
                          fill="none"
                          stroke={
                            bothUnlocked ? classDef.accentGlow : 'rgba(226, 232, 240, 0.25)'
                          }
                          strokeWidth={bothUnlocked ? 7 : 5}
                          strokeLinecap="round"
                          opacity={bothUnlocked ? 0.45 : 0.35}
                        />
                      )}
                      <path
                        d={d}
                        fill="none"
                        stroke={
                          bothUnlocked
                            ? classDef.accent
                            : isRelatedToHover
                              ? 'rgba(226, 232, 240, 0.65)'
                              : 'rgba(226, 232, 240, 0.38)'
                        }
                        strokeWidth={bothUnlocked ? 2.4 : isRelatedToHover ? 2 : 1.5}
                        strokeDasharray={pathAvailable ? '6 6' : undefined}
                        strokeLinecap="round"
                        className="transition-colors duration-200"
                      />
                    </g>
                  );
                })
              )}
            </svg>

            {/* Skill Tree Dots — Hidden under Fog of War until prerequisite is unlocked */}
            {classDef.nodes.map((node) => {
              const isRevealed = revealAll || isRevealedByTree(node);
              const isHiddenInFog = !isRevealed;
              const state = getNodeState(node);
              const leftPct = (node.x / CANVAS_WIDTH) * 100;
              const topPct = (node.y / CANVAS_HEIGHT) * 100;

              return (
                <React.Fragment key={node.id}>
                  {/* Fog Cloud covering unrevealed node position until parent is unlocked */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-56 h-36 rounded-full transition-opacity duration-500 ${
                      isHiddenInFog ? 'opacity-100' : 'opacity-0'
                    }`}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      background:
                        'radial-gradient(ellipse at center, rgba(30, 41, 59, 0.72) 0%, rgba(15, 23, 42, 0.55) 45%, transparent 75%)',
                      filter: 'blur(14px)',
                    }}
                  />

                  {!isHiddenInFog && (
                    <div
                      className={`absolute -translate-x-1/2 z-10 transition-[opacity,transform] duration-500 ${
                        node.isKeystone ? '-translate-y-[32px]' : '-translate-y-[28px]'
                      } opacity-100 scale-100`}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                      }}
                    >
                      <SigilDot
                        label={node.name}
                        sigilSrc={node.sigilUrl}
                        state={state}
                        accentColor={classDef.accent}
                        accentGlow={classDef.accentGlow}
                        size={node.isKeystone ? 'lg' : 'md'}
                        isKeystone={node.isKeystone}
                        onClick={() => onToggleNode(node)}
                        onHoverStart={() => {
                          setHoveredId(node.id);
                          soundEngine.playHoverTick();
                        }}
                        onHoverEnd={() =>
                          setHoveredId((prev) => (prev === node.id ? null : prev))
                        }
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            })}

            {/* Tier-band fog curtain over completely unreached upper tree area */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 top-0 transition-opacity duration-700 ${
                revealAll || visibleLevels.has(2)
                  ? 'h-[72%] opacity-0'
                  : visibleLevels.has(1)
                    ? 'h-[72%] opacity-100'
                    : 'h-full opacity-100'
              }`}
              style={{
                background:
                  'linear-gradient(to bottom, rgba(10, 13, 18, 0.92) 0%, rgba(17, 24, 39, 0.78) 55%, transparent 100%)',
              }}
            />

            {maxPoints <= 0 && !revealAll && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-6">
                <div className="rounded-lg border border-white/10 bg-[#121721]/90 backdrop-blur-sm px-5 py-3.5 text-center max-w-sm">
                  <p className="font-display text-sm font-semibold text-slate-200">
                    Shrouded in Fog
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Your Level 1 perks will appear once the Watcher grants you a Spiritual Point.
                  </p>
                </div>
              </div>
            )}

            {/* Live Conditional Hover Tooltip */}
            {hoveredTreeNode && tooltipLayout && (revealAll || isRevealedByTree(hoveredTreeNode)) && (
              (() => {
                const liveState = getNodeState(hoveredTreeNode);
                const needsPoint = hoveredTreeNode.level > maxPoints;
                const siblingSelected =
                  (hoveredTreeNode.level === 3 || hoveredTreeNode.level === 4) &&
                  liveState !== 'unlocked' &&
                  unlockedLevels.has(hoveredTreeNode.level);

                const hintText = needsPoint
                  ? `Requires Level ${hoveredTreeNode.level} (granted by Watcher). Currently at Level ${maxPoints}.`
                  : siblingSelected
                    ? `Click to switch your Level ${hoveredTreeNode.level} choice and reveal full details.`
                    : 'Click this dot to unlock and reveal full details.';

                return (
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute z-30 w-80 rounded-lg border border-white/12 bg-[#121721]/95 backdrop-blur-md p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.7)] transition-opacity duration-150"
                    style={{
                      left: `${tooltipLayout.xPct}%`,
                      top: `${tooltipLayout.yPct}%`,
                      transform: `translate(${
                        tooltipLayout.alignLeft
                          ? '-16%'
                          : tooltipLayout.alignRight
                            ? '-84%'
                            : '-50%'
                      }, ${tooltipLayout.showBelow ? '48px' : 'calc(-100% - 44px)'})`,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono-tabular text-slate-400">
                          Level {hoveredTreeNode.level}
                        </span>
                        <h3 className="font-display text-sm font-semibold text-slate-100 leading-snug">
                          {hoveredTreeNode.name}
                        </h3>
                      </div>
                      {liveState === 'unlocked' ? (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-medium shrink-0"
                          style={{ color: classDef.accent }}
                        >
                          <Check className="w-3.5 h-3.5" />
                          Unlocked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 shrink-0">
                          <Lock className="w-3 h-3" />
                          Locked
                        </span>
                      )}
                    </div>

                    <FeatTooltipContent
                      detail={hoveredTreeNode.detail}
                      accentColor={classDef.accent}
                      previewOnly={liveState !== 'unlocked' && !revealAll}
                      hintText={hintText}
                    />
                  </div>
                );
              })()
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
