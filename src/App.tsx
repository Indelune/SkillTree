import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Eye, EyeOff, Lock, LogIn, RotateCcw, ShieldAlert, Unlock } from 'lucide-react';
import { CLASSES, CLASS_ORDER, WATCHER_TAB } from './data/classes';
import {
  ActiveSharedAura,
  ActiveSharedAuraMap,
  AdminRecord,
  ClassAccessRecord,
  ClassId,
  PasscodesMap,
  PointsMap,
  SkillNode,
  TopTabId,
  UnlockedSkillsMap,
  UserProfile,
} from './types/skillTree';
import { TopClassBar } from './components/TopClassBar';
import { SkillTreeCanvas } from './components/SkillTreeCanvas';
import { ClassPasscodeGate } from './components/ClassPasscodeGate';
import { WatcherAdminPanel } from './components/WatcherAdminPanel';
import { AccountProfileModal } from './components/AccountProfileModal';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { soundEngine } from './utils/soundEngine';

const STORAGE_ACTIVE_TAB_KEY = 'spiritual-levels-active-tab-v1';
const OWNER_ADMIN_EMAIL = 'joaon.JF61@gmail.com';

function createEmptyUnlockedMap(): UnlockedSkillsMap {
  return {
    cleric: [],
    fighter: [],
    artificer: [],
    bard: [],
    barbarian: [],
  };
}

function createEmptyPointsMap(): PointsMap {
  return {
    cleric: 0,
    fighter: 0,
    artificer: 0,
    bard: 0,
    barbarian: 0,
  };
}

function createEmptyActiveSharedAuraMap(): ActiveSharedAuraMap {
  return {
    cleric: null,
    fighter: null,
    artificer: null,
    bard: null,
    barbarian: null,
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
 * Keeps only unlocked nodes that remain reachable from a root node,
 * have at most one unlocked feat per level, and do not exceed maxPoints.
 */
function sanitizeUnlockedNodes(
  nodes: SkillNode[],
  unlockedIds: string[],
  maxPoints: number
): string[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const seenLevels = new Set<number>();
  const singlePerLevel: string[] = [];

  for (const id of unlockedIds) {
    const node = nodeMap.get(id);
    if (!node) continue;
    if (node.level > maxPoints) continue;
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

  const [activeTab, setActiveTab] = useState<TopTabId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ACTIVE_TAB_KEY) as TopTabId | null;
      if (saved && (saved === 'watcher' || CLASS_ORDER.includes(saved))) {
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
  const [accessLoaded, setAccessLoaded] = useState(false);
  const [passcodeSubmitting, setPasscodeSubmitting] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  // Admin state (checked via owner email + live /admins/{uid|email} docs)
  const [uidIsAdminDoc, setUidIsAdminDoc] = useState(false);
  const [emailIsAdminDoc, setEmailIsAdminDoc] = useState(false);

  const [unlockedMap, setUnlockedMap] = useState<UnlockedSkillsMap>(createEmptyUnlockedMap);
  const [pointsMap, setPointsMap] = useState<PointsMap>(createEmptyPointsMap);
  const [activeSharedAuraMap, setActiveSharedAuraMap] = useState<ActiveSharedAuraMap>(
    createEmptyActiveSharedAuraMap
  );
  const existingDocsRef = useRef<Record<ClassId, boolean>>({
    cleric: false,
    fighter: false,
    artificer: false,
    bard: false,
    barbarian: false,
  });

  // Player account profile (username & character name)
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const existingUserProfileRef = useRef(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Watcher Admin panel live data
  const [passcodesMap, setPasscodesMap] = useState<PasscodesMap>({});
  const existingPasscodeDocsRef = useRef<Record<ClassId, boolean>>({
    cleric: false,
    fighter: false,
    artificer: false,
    bard: false,
    barbarian: false,
  });
  const [accessRecords, setAccessRecords] = useState<ClassAccessRecord[]>([]);
  const [userProfilesMap, setUserProfilesMap] = useState<Record<string, UserProfile>>({});
  const [adminRecords, setAdminRecords] = useState<AdminRecord[]>([]);
  const [adminBypassFog, setAdminBypassFog] = useState(false);
  const [isMuted, setIsMuted] = useState(() => soundEngine.isMuted());

  const [notice, setNotice] = useState<string | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const isAdmin =
    Boolean(user && user.emailVerified) &&
    (user?.email === OWNER_ADMIN_EMAIL || uidIsAdminDoc || emailIsAdminDoc);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_TAB_KEY, activeTab);
    } catch {
      // Ignore storage errors
    }
    setPasscodeError(null);
  }, [activeTab]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Audio Readiness & Ominous Ambience Gesture Unlock
  useEffect(() => {
    const unsubscribe = soundEngine.subscribe(() => {
      setIsMuted(soundEngine.isMuted());
    });

    const handleFirstGesture = () => {
      void soundEngine.unlock();
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true, capture: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true, capture: true });

    return () => {
      unsubscribe();
      window.removeEventListener('pointerdown', handleFirstGesture, { capture: true });
      window.removeEventListener('keydown', handleFirstGesture, { capture: true });
    };
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setAuthorizedClasses(createEmptyAuthorizedMap());
        setUnlockedMap(createEmptyUnlockedMap());
        setPointsMap(createEmptyPointsMap());
        setActiveSharedAuraMap(createEmptyActiveSharedAuraMap());
        setAccessRecords([]);
        setUserProfilesMap({});
        setAdminRecords([]);
        setPasscodesMap({});
        setUserProfile(null);
        existingUserProfileRef.current = false;
        setProfileModalOpen(false);
        setAdminBypassFog(false);
        existingPasscodeDocsRef.current = {
          cleric: false,
          fighter: false,
          artificer: false,
          bard: false,
          barbarian: false,
        };
        setUidIsAdminDoc(false);
        setEmailIsAdminDoc(false);
        setAccessLoaded(false);
      }
    });
    return unsubscribe;
  }, []);

  // Live check for whether signed-in user is in /admins by UID or email
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubs: Array<() => void> = [];

    const uidPath = `admins/${user.uid}`;
    unsubs.push(
      onSnapshot(
        doc(db, 'admins', user.uid),
        (snap) => setUidIsAdminDoc(snap.exists()),
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, uidPath);
          } catch (wrapped) {
            setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      )
    );

    if (user.email) {
      const emailPath = `admins/${user.email}`;
      unsubs.push(
        onSnapshot(
          doc(db, 'admins', user.email),
          (snap) => setEmailIsAdminDoc(snap.exists()),
          (err) => {
            try {
              handleFirestoreError(err, OperationType.GET, emailPath);
            } catch (wrapped) {
              setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
            }
          }
        )
      );
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, user]);

  // Real-time listener for current user's /userProfiles/{uid}
  useEffect(() => {
    if (!authReady || !user) return;
    const profilePath = `userProfiles/${user.uid}`;
    const unsub = onSnapshot(
      doc(db, 'userProfiles', user.uid),
      (snap) => {
        existingUserProfileRef.current = snap.exists();
        if (snap.exists()) {
          const data = snap.data() as Partial<UserProfile>;
          setUserProfile({
            uid: user.uid,
            username: typeof data.username === 'string' ? data.username : '',
            characterName: typeof data.characterName === 'string' ? data.characterName : '',
          });
        } else {
          setUserProfile(null);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, profilePath);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
    return unsub;
  }, [authReady, user]);

  // Real-time listeners for user's own 5 /classAccess docs (instant revocation if Watcher removes access)
  useEffect(() => {
    if (!authReady || !user) return;
    setAccessLoaded(false);

    const seen = new Set<ClassId>();
    const unsubs = CLASS_ORDER.map((classId) => {
      const accessId = `${user.uid}_${classId}`;
      const path = `classAccess/${accessId}`;
      return onSnapshot(
        doc(db, 'classAccess', accessId),
        (snap) => {
          if (snap.metadata.hasPendingWrites) {
            return;
          }
          setAuthorizedClasses((prev) => ({
            ...prev,
            [classId]: snap.exists(),
          }));
          seen.add(classId);
          if (seen.size === CLASS_ORDER.length) {
            setAccessLoaded(true);
          }
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, path);
          } catch (wrapped) {
            setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      );
    });

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, user]);

  // Real-time listeners for /classTrees/{classId} where user has access OR isAdmin
  const authorizedKey = CLASS_ORDER.map((id) =>
    authorizedClasses[id] || isAdmin ? '1' : '0'
  ).join('');

  useEffect(() => {
    if (!authReady || !user) return;

    const unsubscribers: Array<() => void> = [];

    for (const classId of CLASS_ORDER) {
      if (!authorizedClasses[classId] && !isAdmin) continue;

      const docPath = `classTrees/${classId}`;
      const docRef = doc(db, 'classTrees', classId);
      const unsub = onSnapshot(
        docRef,
        (snapshot) => {
          existingDocsRef.current[classId] = snapshot.exists();
          if (snapshot.exists()) {
            const data = snapshot.data() as {
              unlockedIds?: string[];
              points?: number;
              seeingAuraActive?: boolean;
              sealedShellActive?: boolean;
            };
            const rawIds = Array.isArray(data.unlockedIds) ? data.unlockedIds : [];
            const pts =
              typeof data.points === 'number'
                ? Math.max(0, Math.min(4, data.points))
                : rawIds.length;
            const validIds = sanitizeUnlockedNodes(
              CLASSES[classId].nodes,
              rawIds,
              pts
            );
            const hasLevel1 = validIds.some(
              (id) => CLASSES[classId].nodes.find((n) => n.id === id)?.level === 1
            );
            const hasLevel2 = validIds.some(
              (id) => CLASSES[classId].nodes.find((n) => n.id === id)?.level === 2
            );
            let nextActiveAura: ActiveSharedAura = null;
            if (hasLevel2 && Boolean(data.sealedShellActive)) {
              nextActiveAura = 'sealed-shell';
            } else if (hasLevel1 && Boolean(data.seeingAuraActive)) {
              nextActiveAura = 'seeing-the-aura';
            }
            setPointsMap((prev) => ({
              ...prev,
              [classId]: pts,
            }));
            setUnlockedMap((prev) => ({
              ...prev,
              [classId]: validIds,
            }));
            setActiveSharedAuraMap((prev) => ({
              ...prev,
              [classId]: nextActiveAura,
            }));
          } else {
            setPointsMap((prev) => ({
              ...prev,
              [classId]: 0,
            }));
            setUnlockedMap((prev) => ({
              ...prev,
              [classId]: [],
            }));
            setActiveSharedAuraMap((prev) => ({
              ...prev,
              [classId]: null,
            }));
          }
        },
        (error) => {
          const msg = error instanceof Error ? error.message : String(error);
          if (
            !isAdmin &&
            (msg.includes('permission-denied') ||
              msg.includes('Missing or insufficient permissions'))
          ) {
            void getDocFromServer(doc(db, 'classAccess', `${user.uid}_${classId}`))
              .then((accessSnap) => {
                if (!accessSnap.exists()) {
                  setAuthorizedClasses((prev) => ({ ...prev, [classId]: false }));
                  setUnlockedMap((prev) => ({ ...prev, [classId]: [] }));
                  return;
                }
                try {
                  handleFirestoreError(error, OperationType.GET, docPath);
                } catch (wrapped) {
                  setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
                }
              })
              .catch(() => {
                try {
                  handleFirestoreError(error, OperationType.GET, docPath);
                } catch (wrapped) {
                  setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
                }
              });
            return;
          }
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
  }, [authReady, user, authorizedKey, isAdmin]);

  // Admin-only listeners: classPasscodes, all classAccess grants, player profiles, and admin accounts
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setAccessRecords([]);
      setUserProfilesMap({});
      setAdminRecords([]);
      setPasscodesMap({});
      existingPasscodeDocsRef.current = {
        cleric: false,
        fighter: false,
        artificer: false,
        bard: false,
        barbarian: false,
      };
      return;
    }

    const passcodesQuery = query(collection(db, 'classPasscodes'), limit(10));
    const unsubPasscodes = onSnapshot(
      passcodesQuery,
      (snapshot) => {
        const nextPasscodes: PasscodesMap = {};
        const nextExists: Record<ClassId, boolean> = {
          cleric: false,
          fighter: false,
          artificer: false,
          bard: false,
          barbarian: false,
        };
        snapshot.forEach((docSnap) => {
          const id = docSnap.id as ClassId;
          const data = docSnap.data() as { passcode?: string };
          if (CLASS_ORDER.includes(id) && typeof data.passcode === 'string') {
            nextExists[id] = true;
            nextPasscodes[id] = data.passcode;
          }
        });
        existingPasscodeDocsRef.current = nextExists;
        setPasscodesMap(nextPasscodes);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'classPasscodes');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const accessQuery = query(collection(db, 'classAccess'), limit(100));
    const unsubAccess = onSnapshot(
      accessQuery,
      (snapshot) => {
        const list: ClassAccessRecord[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Partial<ClassAccessRecord>;
          if (data.classId && CLASS_ORDER.includes(data.classId)) {
            list.push({
              id: docSnap.id,
              uid: data.uid ?? '',
              email: data.email ?? '',
              displayName: data.displayName ?? '',
              classId: data.classId,
            });
          }
        });
        list.sort((a, b) => a.classId.localeCompare(b.classId));
        setAccessRecords(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'classAccess');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const adminsQuery = query(collection(db, 'admins'), limit(50));
    const unsubAdmins = onSnapshot(
      adminsQuery,
      (snapshot) => {
        const list: AdminRecord[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as { grantedBy?: string };
          list.push({
            id: docSnap.id,
            grantedBy: data.grantedBy,
          });
        });
        setAdminRecords(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'admins');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const profilesQuery = query(collection(db, 'userProfiles'), limit(100));
    const unsubProfiles = onSnapshot(
      profilesQuery,
      (snapshot) => {
        const nextProfiles: Record<string, UserProfile> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Partial<UserProfile>;
          nextProfiles[docSnap.id] = {
            uid: docSnap.id,
            username: typeof data.username === 'string' ? data.username : '',
            characterName: typeof data.characterName === 'string' ? data.characterName : '',
          };
        });
        setUserProfilesMap(nextProfiles);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'userProfiles');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => {
      unsubPasscodes();
      unsubAccess();
      unsubAdmins();
      unsubProfiles();
    };
  }, [authReady, user, isAdmin]);

  const handleSignIn = async () => {
    soundEngine.playUiClick();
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
    soundEngine.playUiClick();
    try {
      await signOut(auth);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not sign out.');
    }
  };

  const handleSubmitPasscode = async (enteredCode: string) => {
    if (!user || activeTab === 'watcher') return;
    const targetClass = activeTab;
    setPasscodeError(null);
    setPasscodeSubmitting(true);

    const accessId = `${user.uid}_${targetClass}`;
    const accessPath = `classAccess/${accessId}`;
    try {
      await setDoc(doc(db, 'classAccess', accessId), {
        uid: user.uid,
        email: (user.email ?? '').slice(0, 254),
        displayName: (user.displayName ?? 'Player').slice(0, 128),
        classId: targetClass,
        passcode: enteredCode,
        grantedAt: serverTimestamp(),
      });
      setAuthorizedClasses((prev) => ({
        ...prev,
        [targetClass]: true,
      }));
      soundEngine.playPasscodeSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('permission-denied') ||
        msg.includes('Missing or insufficient permissions')
      ) {
        soundEngine.playPasscodeError();
        setPasscodeError(`Incorrect password for ${CLASSES[targetClass].name}.`);
        return;
      }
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
    if (!user || activeTab === 'watcher') return;
    soundEngine.playNodeLock();
    const targetClass = activeTab;
    const accessId = `${user.uid}_${targetClass}`;
    const accessPath = `classAccess/${accessId}`;
    setAuthorizedClasses((prev) => ({
      ...prev,
      [targetClass]: false,
    }));
    if (!isAdmin) {
      setUnlockedMap((prev) => ({
        ...prev,
        [targetClass]: [],
      }));
    }
    try {
      await deleteDoc(doc(db, 'classAccess', accessId));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, accessPath);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const writeClassTreeState = async (
    classId: ClassId,
    nextIds: string[],
    nextPoints: number,
    nextActiveAura?: ActiveSharedAura
  ) => {
    if (!user) return;
    const clampedPoints = Math.max(0, Math.min(4, nextPoints));
    const sanitized = sanitizeUnlockedNodes(
      CLASSES[classId].nodes,
      nextIds,
      clampedPoints
    );
    const hasLevel1 = sanitized.some(
      (id) => CLASSES[classId].nodes.find((n) => n.id === id)?.level === 1
    );
    const hasLevel2 = sanitized.some(
      (id) => CLASSES[classId].nodes.find((n) => n.id === id)?.level === 2
    );
    const candidateAura =
      nextActiveAura === undefined ? activeSharedAuraMap[classId] ?? null : nextActiveAura;

    let resolvedActiveAura: ActiveSharedAura = null;
    if (candidateAura === 'sealed-shell' && hasLevel2) {
      resolvedActiveAura = 'sealed-shell';
    } else if (candidateAura === 'seeing-the-aura' && hasLevel1) {
      resolvedActiveAura = 'seeing-the-aura';
    }
    const seeingAuraActive = resolvedActiveAura === 'seeing-the-aura';
    const sealedShellActive = resolvedActiveAura === 'sealed-shell';

    const docPath = `classTrees/${classId}`;
    const docRef = doc(db, 'classTrees', classId);

    setPointsMap((prev) => ({ ...prev, [classId]: clampedPoints }));
    setUnlockedMap((prev) => ({ ...prev, [classId]: sanitized }));
    setActiveSharedAuraMap((prev) => ({ ...prev, [classId]: resolvedActiveAura }));

    try {
      if (!existingDocsRef.current[classId]) {
        await setDoc(docRef, {
          classId,
          points: clampedPoints,
          unlockedIds: sanitized,
          seeingAuraActive,
          sealedShellActive,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(docRef, {
          points: clampedPoints,
          unlockedIds: sanitized,
          seeingAuraActive,
          sealedShellActive,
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

  // Watcher Admin: Adjust single class points (+/- 1)
  const handleAdjustClassPoints = (classId: ClassId, delta: 1 | -1) => {
    if (!isAdmin) return;
    const currentPts = pointsMap[classId] ?? 0;
    const nextPts = Math.max(0, Math.min(4, currentPts + delta));
    if (nextPts === currentPts) {
      soundEngine.playPasscodeError();
      return;
    }
    soundEngine.playAdminPointChange(delta);
    void writeClassTreeState(classId, unlockedMap[classId] ?? [], nextPts);
  };

  // Watcher Admin: Adjust entire party points (+/- 1 across all 5 classes)
  const handleAdjustPartyPoints = async (delta: 1 | -1) => {
    if (!user || !isAdmin) return;
    const batch = writeBatch(db);
    let hasChanges = false;

    for (const classId of CLASS_ORDER) {
      const currentPts = pointsMap[classId] ?? 0;
      const nextPts = Math.max(0, Math.min(4, currentPts + delta));
      if (nextPts === currentPts) continue;
      hasChanges = true;

      const sanitized = sanitizeUnlockedNodes(
        CLASSES[classId].nodes,
        unlockedMap[classId] ?? [],
        nextPts
      );
      const hasLevel1 = sanitized.some(
        (id) => CLASSES[classId].nodes.find((n) => n.id === id)?.level === 1
      );
      const hasLevel2 = sanitized.some(
        (id) => CLASSES[classId].nodes.find((n) => n.id === id)?.level === 2
      );
      const currentAura = activeSharedAuraMap[classId] ?? null;
      const seeingAuraActive = currentAura === 'seeing-the-aura' && hasLevel1;
      const sealedShellActive = currentAura === 'sealed-shell' && hasLevel2;
      const docRef = doc(db, 'classTrees', classId);

      if (!existingDocsRef.current[classId]) {
        batch.set(docRef, {
          classId,
          points: nextPts,
          unlockedIds: sanitized,
          seeingAuraActive,
          sealedShellActive,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(docRef, {
          points: nextPts,
          unlockedIds: sanitized,
          seeingAuraActive,
          sealedShellActive,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (!hasChanges) {
      soundEngine.playPasscodeError();
      setNotice(delta > 0 ? 'All classes are already at maximum Level 4.' : 'All classes are already at Level 0.');
      return;
    }

    try {
      await batch.commit();
      soundEngine.playAdminPointChange(delta);
      setNotice(delta > 0 ? 'Granted +1 point to every class.' : 'Removed 1 point from every class.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'classTrees');
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  // Watcher Admin: Update class password
  const handleSaveClassPasscode = async (classId: ClassId, rawPasscode: string) => {
    if (!user || !isAdmin) return;
    const passcode = rawPasscode.trim();
    if (passcode.length < 1 || passcode.length > 16) {
      setNotice('Class password must be between 1 and 16 characters.');
      return;
    }

    const passcodePath = `classPasscodes/${classId}`;
    const passcodeRef = doc(db, 'classPasscodes', classId);
    try {
      if (!existingPasscodeDocsRef.current[classId]) {
        await setDoc(passcodeRef, {
          classId,
          passcode,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(passcodeRef, {
          passcode,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
      setNotice(`Updated ${CLASSES[classId].name} password.`);
      soundEngine.playUiClick();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, passcodePath);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  // Watcher Admin: Revoke an account's access to a class
  const handleRevokeClassAccess = async (accessId: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'classAccess', accessId));
      soundEngine.playNodeLock();
      setNotice('Account class access removed.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `classAccess/${accessId}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  // Watcher Admin: Grant admin role by email or UID
  const handleGrantAdmin = async (identifier: string) => {
    if (!user || !isAdmin) return;
    if (!/^[a-zA-Z0-9_\-@.+]{1,128}$/.test(identifier)) {
      soundEngine.playPasscodeError();
      setNotice('Enter a valid email address or Firebase UID.');
      return;
    }
    try {
      await setDoc(doc(db, 'admins', identifier), {
        grantedBy: user.email ?? user.uid,
        grantedAt: serverTimestamp(),
      });
      soundEngine.playUiClick();
      setNotice(`Granted Watcher admin access to ${identifier}.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `admins/${identifier}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  // Watcher Admin: Revoke admin role
  const handleRevokeAdmin = async (adminId: string) => {
    if (!isAdmin || adminId === OWNER_ADMIN_EMAIL) return;
    try {
      await deleteDoc(doc(db, 'admins', adminId));
      soundEngine.playNodeLock();
      setNotice(`Removed Watcher admin access for ${adminId}.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `admins/${adminId}`);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  // Player Account: Save username and character name
  const handleSaveUserProfile = async (rawUsername: string, rawCharacterName: string) => {
    if (!user) return;
    const username = rawUsername.trim();
    const characterName = rawCharacterName.trim();
    if (username.length > 32 || characterName.length > 40) {
      setNotice('Username must be 32 chars or fewer and character name 40 chars or fewer.');
      return;
    }

    const profilePath = `userProfiles/${user.uid}`;
    const profileRef = doc(db, 'userProfiles', user.uid);
    try {
      if (!existingUserProfileRef.current) {
        await setDoc(profileRef, {
          uid: user.uid,
          username,
          characterName,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(profileRef, {
          username,
          characterName,
          updatedAt: serverTimestamp(),
        });
      }
      setNotice('Account profile saved.');
      soundEngine.playUiClick();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, profilePath);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const activeClassId: ClassId | null = activeTab === 'watcher' ? null : activeTab;
  const currentClassDef = activeClassId ? CLASSES[activeClassId] : null;
  const currentUnlocked = activeClassId ? unlockedMap[activeClassId] ?? [] : [];
  const currentPoints = activeClassId ? pointsMap[activeClassId] ?? 0 : 0;
  const hasCurrentClassAccess = activeClassId
    ? authorizedClasses[activeClassId] || isAdmin
    : false;

  const handleToggleNode = (node: SkillNode) => {
    if (!activeClassId || !currentClassDef || !hasCurrentClassAccess) return;
    const isUnlocked = currentUnlocked.includes(node.id);

    if (isUnlocked) {
      soundEngine.playNodeLock();
      const remaining = currentUnlocked.filter((id) => id !== node.id);
      void writeClassTreeState(activeClassId, remaining, currentPoints);
      return;
    }

    if (node.level > currentPoints) {
      soundEngine.playPasscodeError();
      setNotice(
        `Level ${node.level} requires ${node.level} Spiritual Points from the Watcher (currently ${currentPoints}).`
      );
      return;
    }

    const canUnlock =
      node.requires.length === 0 ||
      node.requires.some((reqId) => currentUnlocked.includes(reqId));

    if (!canUnlock) {
      soundEngine.playPasscodeError();
      setNotice(`Unlock a connected prerequisite before ${node.name}.`);
      return;
    }

    soundEngine.playNodeUnlock(node.level, Boolean(node.isKeystone));
    const sameLevelIds = new Set(
      currentClassDef.nodes.filter((n) => n.level === node.level).map((n) => n.id)
    );
    const withoutSameLevel = currentUnlocked.filter((id) => !sameLevelIds.has(id));
    void writeClassTreeState(
      activeClassId,
      [...withoutSameLevel, node.id],
      currentPoints
    );
  };

  const handleResetClassTree = () => {
    if (!activeClassId || !hasCurrentClassAccess) return;
    soundEngine.playResetTree();
    void writeClassTreeState(activeClassId, [], currentPoints);
  };

  const handleUnlockPathClassTree = () => {
    if (!activeClassId || !currentClassDef || !hasCurrentClassAccess) return;
    if (currentPoints <= 0) {
      soundEngine.playPasscodeError();
      setNotice('No Spiritual Points available yet. Ask the Watcher to grant a point.');
      return;
    }
    soundEngine.playUnlockPath();
    const lvl1 = currentClassDef.nodes.find((n) => n.level === 1);
    const lvl2 = currentClassDef.nodes.find((n) => n.level === 2);
    const lvl3 = currentClassDef.nodes.find((n) => n.level === 3);
    const lvl4 = lvl3
      ? currentClassDef.nodes.find(
          (n) => n.level === 4 && n.requires.includes(lvl3.id)
        )
      : undefined;

    const pathIds = [lvl1, lvl2, lvl3, lvl4]
      .filter((n): n is SkillNode => Boolean(n && n.level <= currentPoints))
      .map((n) => n.id);

    void writeClassTreeState(activeClassId, pathIds, currentPoints);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0D12] text-slate-100">
      <TopClassBar
        activeTab={activeTab}
        unlockedMap={unlockedMap}
        pointsMap={pointsMap}
        authorizedClasses={authorizedClasses}
        isAdmin={isAdmin}
        userEmail={user?.email}
        userProfile={userProfile}
        isMuted={isMuted}
        onToggleMute={() => {
          void soundEngine.toggleMute();
        }}
        onSelectTab={(tab) => {
          if (tab !== activeTab) {
            soundEngine.playTabSwitch(tab === 'watcher');
          } else {
            soundEngine.playUiClick();
          }
          setActiveTab(tab);
        }}
        onOpenAccount={() => {
          soundEngine.playUiClick();
          setProfileModalOpen(true);
        }}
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
        ) : activeTab === 'watcher' ? (
          isAdmin ? (
            <>
              <WatcherAdminPanel
                pointsMap={pointsMap}
                unlockedMap={unlockedMap}
                activeSharedAuraMap={activeSharedAuraMap}
                passcodesMap={passcodesMap}
                accessRecords={accessRecords}
                userProfilesMap={userProfilesMap}
                adminRecords={adminRecords}
                currentUserEmail={user.email}
                currentUserUid={user.uid}
                onAdjustPartyPoints={handleAdjustPartyPoints}
                onAdjustClassPoints={handleAdjustClassPoints}
                onSaveClassPasscode={handleSaveClassPasscode}
                onRevokeClassAccess={handleRevokeClassAccess}
                onGrantAdmin={handleGrantAdmin}
                onRevokeAdmin={handleRevokeAdmin}
              />
              {notice && (
                <p
                  className="w-full max-w-[1240px] mx-auto text-xs text-slate-200 font-medium text-right"
                  role="status"
                >
                  {notice}
                </p>
              )}
            </>
          ) : (
            <div className="w-full max-w-[1240px] mx-auto">
              <div className="relative rounded-xl border border-white/[0.08] bg-[#0D1119] tree-grid-bg min-h-[460px] flex items-center justify-center p-6 overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
                <div className="relative z-10 w-full max-w-md rounded-xl border border-white/10 bg-[#121721]/95 backdrop-blur-md p-6 text-center flex flex-col items-center">
                  <div
                    className="w-16 h-16 rounded-full flex items-center justify-center p-2.5 border-2 border-slate-300/40"
                    style={{
                      background:
                        'radial-gradient(circle, #1E293B 0%, #0F172A 68%, #0A0D12 100%)',
                      boxShadow: `0 0 24px ${WATCHER_TAB.accentGlow}`,
                    }}
                  >
                    <img
                      src={WATCHER_TAB.sigilUrl}
                      alt="Watcher sigil"
                      className="w-full h-full object-contain pointer-events-none select-none"
                    />
                  </div>
                  <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                    <ShieldAlert className="w-3.5 h-3.5 text-slate-300" />
                    <span>Restricted Access</span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold tracking-wide text-slate-100">
                    The Watcher
                  </h2>
                  <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                    This tab is locked to Watcher administrators only. Player accounts cannot view or modify party points.
                  </p>
                  <p className="mt-4 text-[11px] font-mono-tabular text-slate-500 break-all">
                    {user.email} · UID: {user.uid}
                  </p>
                </div>
              </div>
            </div>
          )
        ) : !accessLoaded ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
            Loading class access...
          </div>
        ) : currentClassDef && !hasCurrentClassAccess ? (
          <ClassPasscodeGate
            classDef={currentClassDef}
            submitting={passcodeSubmitting}
            error={passcodeError}
            onSubmitPasscode={handleSubmitPasscode}
          />
        ) : currentClassDef ? (
          <>
            {/* Workspace Toolbar */}
            <div className="w-full max-w-[1240px] mx-auto flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-slate-100">
                  {currentClassDef.name} Skill Tree
                </h2>
                <span className="text-xs font-mono-tabular text-slate-400">
                  Spent {currentUnlocked.length} / {currentPoints} Points
                </span>
                {userProfile && (userProfile.characterName || userProfile.username) ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setProfileModalOpen(true);
                    }}
                    className="text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    {userProfile.characterName ? `Character: ${userProfile.characterName}` : ''}
                    {userProfile.characterName && userProfile.username ? ' · ' : ''}
                    {userProfile.username ? `@${userProfile.username}` : ''}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setProfileModalOpen(true);
                    }}
                    className="text-xs text-slate-400 underline underline-offset-2 hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    Set username &amp; character
                  </button>
                )}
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

                {authorizedClasses[currentClassDef.id] && (
                  <button
                    type="button"
                    onClick={handleLockCurrentClass}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#121721] text-slate-300 border border-white/10 hover:text-white hover:border-white/25 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock Class
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Skill Tree Stage */}
            <SkillTreeCanvas
              classDef={currentClassDef}
              unlockedIds={currentUnlocked}
              maxPoints={currentPoints}
              revealAll={isAdmin && adminBypassFog}
              activeSharedAura={activeSharedAuraMap[currentClassDef.id] ?? null}
              onToggleNode={handleToggleNode}
              onToggleSharedAura={(auraId) => {
                const currentAura = activeSharedAuraMap[currentClassDef.id] ?? null;
                const nextAura: ActiveSharedAura = currentAura === auraId ? null : auraId;
                soundEngine.playAuraEffect(auraId, nextAura === auraId);
                void writeClassTreeState(
                  currentClassDef.id,
                  currentUnlocked,
                  currentPoints,
                  nextAura
                );
              }}
            />

            {/* Bottom Footer + Admin-Only Fog Eye Dot */}
            <div className="w-full max-w-[1240px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
              <div className="flex items-center gap-3 self-start sm:self-center">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdminBypassFog((prev) => {
                        const next = !prev;
                        soundEngine.playFogToggle(next);
                        return next;
                      });
                    }}
                    aria-pressed={adminBypassFog}
                    aria-label={
                      adminBypassFog
                        ? 'Admin fog bypassed. Click to view fog of war.'
                        : 'Admin fog active. Click to reveal full skill tree.'
                    }
                    title={
                      adminBypassFog
                        ? 'Fog Hidden — Admin sees full tree (click to show fog)'
                        : 'Fog Active — Player view (click to see past fog)'
                    }
                    className="w-7 h-7 rounded-full flex items-center justify-center border transition-all duration-150 shrink-0 cursor-pointer"
                    style={
                      adminBypassFog
                        ? {
                            backgroundColor: currentClassDef.accentSoft,
                            borderColor: currentClassDef.accent,
                            color: currentClassDef.accent,
                            boxShadow: `0 0 12px ${currentClassDef.accentGlow}`,
                          }
                        : {
                            backgroundColor: '#121721',
                            borderColor: 'rgba(255, 255, 255, 0.14)',
                            color: '#94A3B8',
                          }
                    }
                  >
                    {adminBypassFog ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
                <p>
                  Synced in real time · Choose one feat per level up to your granted Spiritual Points · Hover a dot to preview or read unlocked details.
                </p>
              </div>
              {notice && (
                <p className="text-slate-200 font-medium whitespace-nowrap" role="status">
                  {notice}
                </p>
              )}
            </div>
          </>
        ) : null}
      </main>

      {user &&
        currentClassDef &&
        hasCurrentClassAccess &&
        Boolean(activeSharedAuraMap[currentClassDef.id]) && (
          <div
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none z-40 aura-corners-glow"
            style={{
              background: [
                'radial-gradient(circle at 0% 0%, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.1) 20%, transparent 46%)',
                'radial-gradient(circle at 100% 0%, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.1) 20%, transparent 46%)',
                'radial-gradient(circle at 0% 100%, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.1) 20%, transparent 46%)',
                'radial-gradient(circle at 100% 100%, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.1) 20%, transparent 46%)',
              ].join(', '),
              boxShadow:
                'inset 0 0 85px rgba(255, 255, 255, 0.16), inset 0 0 180px rgba(255, 255, 255, 0.08)',
            }}
          />
        )}

      {user &&
        currentClassDef &&
        hasCurrentClassAccess &&
        activeSharedAuraMap[currentClassDef.id] === 'seeing-the-aura' && (
          <p
            aria-hidden="true"
            className="fixed bottom-4 right-5 z-40 max-w-[270px] text-right pointer-events-none select-none font-display text-[11.5px] sm:text-xs tracking-wider leading-relaxed text-slate-100 opacity-[0.12]"
          >
            {currentClassDef.auraWhisper.split(' ').map((word, wordIdx, words) => (
              <React.Fragment key={`${currentClassDef.id}-w-${wordIdx}`}>
                <span className="inline-block whitespace-nowrap">
                  {word.split('').map((char, charIdx) => {
                    const seed = wordIdx * 13 + charIdx * 7;
                    const duration = (3.1 + (seed % 5) * 0.35).toFixed(2);
                    const delay = (-((seed * 0.37) % 3.2)).toFixed(2);
                    return (
                      <span
                        key={`${currentClassDef.id}-c-${wordIdx}-${charIdx}`}
                        className="whisper-letter"
                        style={{
                          animationDuration: `${duration}s`,
                          animationDelay: `${delay}s`,
                        }}
                      >
                        {char}
                      </span>
                    );
                  })}
                </span>
                {wordIdx < words.length - 1 ? ' ' : ''}
              </React.Fragment>
            ))}
          </p>
        )}

      {user && (
        <AccountProfileModal
          isOpen={profileModalOpen}
          userEmail={user.email}
          profile={userProfile}
          onClose={() => setProfileModalOpen(false)}
          onSave={handleSaveUserProfile}
        />
      )}
    </div>
  );
}
