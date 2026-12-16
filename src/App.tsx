import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Lock, LogIn, RotateCcw, Unlock } from 'lucide-react';
import { CLASSES, CLASS_ORDER } from './data/classes';
import { ClassId, SkillNode, UnlockedSkillsMap } from './types/skillTree';
import { TopClassBar } from './components/TopClassBar';
import { SkillTreeCanvas } from './components/SkillTreeCanvas';
import { ClassPasscodeGate } from './components/ClassPasscodeGate';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';

const STORAGE_ACTIVE_CLASS_KEY = 'spiritual-levels-active-class-v1';

const CLASS_PASSWORDS: Record<ClassId, string> = {
  cleric: '1111',
  fighter: '2222',
  artificer: '3333',
  bard: '4444',
  barbarian: '5555',
};

function createEmptyUnlockedMap(): UnlockedSkillsMap {
  return {
    cleric: [],
    fighter: [],
    artificer: [],
    bard: [],
    barbarian: [],
  };
}

function createEmptyAuthorizedMap(): Record<ClassId, boolean> {
  return {
    cleric: false,
    fighter: false,
    artificer: false,
    bard: false,
    barbarian: false,
  };
}

/**
 * Keeps only unlocked nodes that remain reachable from at least one root node,
 * and enforces at most one unlocked feat per level (1..4).
 */
function sanitizeUnlockedNodes(nodes: SkillNode[], unlockedIds: string[]): string[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const seenLevels = new Set<number>();
  const singlePerLevel: string[] = [];

  for (const id of unlockedIds) {
    const node = nodeMap.get(id);
    if (!node) continue;
    if (seenLevels.has(node.level)) continue;
    seenLevels.add(node.level);
    singlePerLevel.push(id);
  }

  const unlockedSet = new Set(singlePerLevel);
  const reachable = new Set<string>();
  const queue: string[] = [];

  for (const node of nodes) {
    if (node.requires.length === 0 && unlockedSet.has(node.id)) {
      reachable.add(node.id);
      queue.push(node.id);
    }
  }

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const candidate of nodes) {
      if (
        unlockedSet.has(candidate.id) &&
        !reachable.has(candidate.id) &&
        candidate.requires.includes(currentId)
      ) {
        reachable.add(candidate.id);
        queue.push(candidate.id);
      }
    }
  }

  return Array.from(reachable);
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [activeClass, setActiveClass] = useState<ClassId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ACTIVE_CLASS_KEY) as ClassId | null;
      if (saved && CLASS_ORDER.includes(saved)) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'cleric';
  });

  const [authorizedClasses, setAuthorizedClasses] = useState<Record<ClassId, boolean>>(
    createEmptyAuthorizedMap
  );
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [passcodeSubmitting, setPasscodeSubmitting] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  const [unlockedMap, setUnlockedMap] = useState<UnlockedSkillsMap>(createEmptyUnlockedMap);
  const existingDocsRef = useRef<Record<ClassId, boolean>>({
    cleric: false,
    fighter: false,
    artificer: false,
    bard: false,
    barbarian: false,
  });

  const [notice, setNotice] = useState<string | null>(null);

  // Throw fatal Firestore errors during render so ErrorBoundary catches them
  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_CLASS_KEY, activeClass);
    } catch {
      // Ignore storage errors
    }
    setPasscodeError(null);
  }, [activeClass]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setAuthorizedClasses(createEmptyAuthorizedMap());
        setUnlockedMap(createEmptyUnlockedMap());
      }
    });
    return unsubscribe;
  }, []);

  // Load which classes the signed-in user has already unlocked via password
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setCheckingAccess(true);

    const loadAccess = async () => {
      try {
        const results = await Promise.all(
          CLASS_ORDER.map(async (classId) => {
            const path = `classAccess/${user.uid}_${classId}`;
            try {
              const snap = await getDoc(doc(db, 'classAccess', `${user.uid}_${classId}`));
              return [classId, snap.exists()] as const;
            } catch (err) {
              handleFirestoreError(err, OperationType.GET, path);
            }
          })
        );
        if (cancelled) return;
        const nextAuth = createEmptyAuthorizedMap();
        for (const [classId, hasAccess] of results) {
          nextAuth[classId] = hasAccess;
        }
        setAuthorizedClasses(nextAuth);
      } catch (err) {
        if (!cancelled) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      } finally {
        if (!cancelled) setCheckingAccess(false);
      }
    };

    void loadAccess();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Real-time Firestore listeners for classes the user has unlocked with a password
  const authorizedKey = CLASS_ORDER.map((id) => (authorizedClasses[id] ? '1' : '0')).join('');

  useEffect(() => {
    if (!authReady || !user) return;

    const unsubscribers: Array<() => void> = [];

    for (const classId of CLASS_ORDER) {
      if (!authorizedClasses[classId]) continue;

      const docPath = `classTrees/${classId}`;
      const docRef = doc(db, 'classTrees', classId);
      const unsub = onSnapshot(
        docRef,
        (snapshot) => {
          existingDocsRef.current[classId] = snapshot.exists();
          if (snapshot.exists()) {
            const data = snapshot.data() as { unlockedIds?: string[] };
            const validIds = sanitizeUnlockedNodes(
              CLASSES[classId].nodes,
              Array.isArray(data.unlockedIds) ? data.unlockedIds : []
            );
            setUnlockedMap((prev) => ({
              ...prev,
              [classId]: validIds,
            }));
          } else {
            setUnlockedMap((prev) => ({
              ...prev,
              [classId]: [],
            }));
          }
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.GET, docPath);
          } catch (wrapped) {
            setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      );
      unsubscribers.push(unsub);
    }

    return () => {
      for (const unsub of unsubscribers) {
        unsub();
      }
    };
  }, [authReady, user, authorizedKey]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Sign-in could not be completed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not sign out.');
    }
  };

  const handleSubmitPasscode = async (enteredCode: string) => {
    if (!user) return;
    setPasscodeError(null);

    if (enteredCode !== CLASS_PASSWORDS[activeClass]) {
      setPasscodeError(`Incorrect password for ${CLASSES[activeClass].name}.`);
      return;
    }

    setPasscodeSubmitting(true);
    const accessId = `${user.uid}_${activeClass}`;
    const accessPath = `classAccess/${accessId}`;
    try {
      await setDoc(doc(db, 'classAccess', accessId), {
        uid: user.uid,
        classId: activeClass,
        passcode: enteredCode,
        grantedAt: serverTimestamp(),
      });
      setAuthorizedClasses((prev) => ({
        ...prev,
        [activeClass]: true,
      }));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, accessPath);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setPasscodeSubmitting(false);
    }
  };

  const handleLockCurrentClass = async () => {
    if (!user) return;
    const accessId = `${user.uid}_${activeClass}`;
    const accessPath = `classAccess/${accessId}`;
    try {
      await deleteDoc(doc(db, 'classAccess', accessId));
      setAuthorizedClasses((prev) => ({
        ...prev,
        [activeClass]: false,
      }));
      setUnlockedMap((prev) => ({
        ...prev,
        [activeClass]: [],
      }));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, accessPath);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const writeClassUnlockedIds = async (classId: ClassId, nextIds: string[]) => {
    if (!user) return;
    const docPath = `classTrees/${classId}`;
    const docRef = doc(db, 'classTrees', classId);
    const sanitized = sanitizeUnlockedNodes(CLASSES[classId].nodes, nextIds);

    // Optimistic local state update
    setUnlockedMap((prev) => ({
      ...prev,
      [classId]: sanitized,
    }));

    try {
      if (!existingDocsRef.current[classId]) {
        await setDoc(docRef, {
          classId,
          unlockedIds: sanitized,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(docRef, {
          unlockedIds: sanitized,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, docPath);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const currentClassDef = CLASSES[activeClass];
  const currentUnlocked = unlockedMap[activeClass] ?? [];
  const hasCurrentClassAccess = authorizedClasses[activeClass];

  const handleToggleNode = (node: SkillNode) => {
    if (!hasCurrentClassAccess) return;
    const isUnlocked = currentUnlocked.includes(node.id);

    if (isUnlocked) {
      const remaining = currentUnlocked.filter((id) => id !== node.id);
      void writeClassUnlockedIds(activeClass, remaining);
      return;
    }

    const canUnlock =
      node.requires.length === 0 ||
      node.requires.some((reqId) => currentUnlocked.includes(reqId));

    if (!canUnlock) {
      setNotice(`Unlock a connected prerequisite before ${node.name}.`);
      return;
    }

    const sameLevelIds = new Set(
      currentClassDef.nodes.filter((n) => n.level === node.level).map((n) => n.id)
    );
    const withoutSameLevel = currentUnlocked.filter((id) => !sameLevelIds.has(id));
    void writeClassUnlockedIds(activeClass, [...withoutSameLevel, node.id]);
  };

  const handleResetClassTree = () => {
    if (!hasCurrentClassAccess) return;
    void writeClassUnlockedIds(activeClass, []);
  };

  const handleUnlockPathClassTree = () => {
    if (!hasCurrentClassAccess) return;
    const lvl1 = currentClassDef.nodes.find((n) => n.level === 1);
    const lvl2 = currentClassDef.nodes.find((n) => n.level === 2);
    const lvl3 = currentClassDef.nodes.find((n) => n.level === 3);
    const lvl4 = lvl3
      ? currentClassDef.nodes.find(
          (n) => n.level === 4 && n.requires.includes(lvl3.id)
        )
      : undefined;

    const pathIds = [lvl1?.id, lvl2?.id, lvl3?.id, lvl4?.id].filter(
      (id): id is string => Boolean(id)
    );
    void writeClassUnlockedIds(activeClass, pathIds);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0D12] text-slate-100">
      <TopClassBar
        activeClass={activeClass}
        unlockedMap={unlockedMap}
        authorizedClasses={authorizedClasses}
        userEmail={user?.email}
        onSelectClass={setActiveClass}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-5 flex flex-col gap-4">
        {!authReady ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
            Connecting...
          </div>
        ) : !user ? (
          <div className="w-full max-w-[1240px] mx-auto flex-1 flex items-center justify-center">
            <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#0D1119] p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
              <h2 className="font-display text-2xl font-bold tracking-wide text-slate-100">
                Spiritual Levels
              </h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                Sign in with Google to sync skill tree progress in real time across devices and unlock your class with its password.
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authLoading}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {authLoading ? 'Signing in...' : 'Sign in with Google'}
              </button>
              {notice && (
                <p className="mt-3 text-xs text-red-400" role="status">
                  {notice}
                </p>
              )}
            </div>
          </div>
        ) : checkingAccess ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
            Loading class access...
          </div>
        ) : !hasCurrentClassAccess ? (
          <ClassPasscodeGate
            classDef={currentClassDef}
            submitting={passcodeSubmitting}
            error={passcodeError}
            onSubmitPasscode={handleSubmitPasscode}
          />
        ) : (
          <>
            {/* Workspace Toolbar */}
            <div className="w-full max-w-[1240px] mx-auto flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-baseline gap-3">
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-slate-100">
                  {currentClassDef.name} Skill Tree
                </h2>
                <span className="text-xs font-mono-tabular text-slate-400">
                  Level {currentUnlocked.length} / 4
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleUnlockPathClassTree}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#121721] text-slate-300 border border-white/10 hover:text-white hover:border-white/25 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Unlock Path
                </button>

                <button
                  type="button"
                  onClick={handleResetClassTree}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#121721] text-slate-300 border border-white/10 hover:text-white hover:border-white/25 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Tree
                </button>

                <button
                  type="button"
                  onClick={handleLockCurrentClass}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#121721] text-slate-300 border border-white/10 hover:text-white hover:border-white/25 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock Class
                </button>
              </div>
            </div>

            {/* Interactive Skill Tree Stage */}
            <SkillTreeCanvas
              classDef={currentClassDef}
              unlockedIds={currentUnlocked}
              onToggleNode={handleToggleNode}
            />

            {/* Concise Contextual Helper Footer */}
            <div className="w-full max-w-[1240px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
              <p>
                Synced in real time · Choose one feat per level · Hover a dot to preview or read unlocked details.
              </p>
              {notice && (
                <p className="text-slate-200 font-medium whitespace-nowrap" role="status">
                  {notice}
                </p>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
