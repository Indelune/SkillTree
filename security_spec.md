# Security Specification — Spiritual Levels Firestore

## 1. Data Invariants
1. Unauthenticated or unverified users (`request.auth == null` or `email_verified != true`) cannot read or write any document.
2. A user can only read, create, or delete their own `/classAccess/{uid}_{classId}` grant document, and creation strictly requires matching the expected passcode for `classId` (`cleric: 1111`, `fighter: 2222`, `artificer: 3333`, `bard: 4444`, `barbarian: 5555`).
3. A user cannot `get`, `create`, or `update` `/classTrees/{classId}` unless `/classAccess/{uid}_{classId}` exists.
4. `unlockedIds` in `/classTrees/{classId}` is bounded to `<= 4` valid perk node IDs matching `^[a-z]+-lvl[1-4](-[1-4])?$`.
5. `createdAt` is immutable and all timestamps (`grantedAt`, `createdAt`, `updatedAt`) must equal `request.time`.
6. Collection `list` queries are disabled across all collections (`allow list: if false`).

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated `get` on `/classTrees/cleric` -> `PERMISSION_DENIED`.
2. Verified user `get` on `/classTrees/cleric` without `/classAccess/{uid}_cleric` -> `PERMISSION_DENIED`.
3. Create `/classAccess/{uid}_cleric` with wrong passcode `"9999"` -> `PERMISSION_DENIED`.
4. Create `/classAccess/{otherUid}_cleric` with someone else's UID -> `PERMISSION_DENIED`.
5. Create `/classAccess/{uid}_cleric` with extra shadow field `{ isAdmin: true }` -> `PERMISSION_DENIED`.
6. List query on `/classAccess` or `/classTrees` -> `PERMISSION_DENIED`.
7. Create `/classTrees/invalid` with invalid classId -> `PERMISSION_DENIED`.
8. Update `/classTrees/cleric` with 5 elements in `unlockedIds` -> `PERMISSION_DENIED`.
9. Update `/classTrees/cleric` with non-matching node ID `"arbitrary-string"` -> `PERMISSION_DENIED`.
10. Update `/classTrees/cleric` attempting to mutate `createdAt` or `classId` -> `PERMISSION_DENIED`.
11. Update `/classTrees/cleric` with client-forged timestamp instead of `request.time` -> `PERMISSION_DENIED`.
12. Delete `/classTrees/cleric` -> `PERMISSION_DENIED`.
