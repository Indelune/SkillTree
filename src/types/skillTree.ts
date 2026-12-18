export type ClassId = 'cleric' | 'fighter' | 'artificer' | 'bard' | 'barbarian';

export type TopTabId = ClassId | 'watcher';

export interface FeatNote {
  title: string;
  body: string;
}

export interface FeatDetail {
  intro: string;
  featureTitle?: string;
  paragraphs: string[];
  bullets?: Array<{ label: string; text: string }>;
  note?: FeatNote;
}

export interface SkillNode {
  id: string;
  name: string;
  level: 1 | 2 | 3 | 4;
  detail: FeatDetail;
  sigilUrl?: string;
  /** Normalized X coordinate in 0..1000 canvas */
  x: number;
  /** Normalized Y coordinate in 0..620 canvas */
  y: number;
  /** Parent node IDs; empty means root node */
  requires: string[];
  isKeystone?: boolean;
}

export interface SharedFeat {
  id: string;
  name: string;
  level: 1 | 2;
  detail: FeatDetail;
  sigilUrl?: string;
}

export interface ClassDefinition {
  id: ClassId;
  name: string;
  epithet: string;
  auraWhisper: string;
  sigilUrl: string;
  accent: string;
  accentSoft: string;
  accentGlow: string;
  nodes: SkillNode[];
}

export type UnlockedSkillsMap = Record<ClassId, string[]>;

export type PointsMap = Record<ClassId, number>;

export type PasscodesMap = Partial<Record<ClassId, string>>;

export type ActiveSharedAura = 'seeing-the-aura' | 'sealed-shell' | null;

export type ActiveSharedAuraMap = Record<ClassId, ActiveSharedAura>;

export interface ClassAccessRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  classId: ClassId;
}

export interface AdminRecord {
  id: string;
  grantedBy?: string;
}

export interface UserProfile {
  uid: string;
  username: string;
  characterName: string;
}
