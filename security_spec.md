# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path is denied read and write by default.
2. **PII Isolation (`users/{userId}`)**: Only the owning authenticated user (`request.auth.uid == userId`) or a verified admin may `get` a user profile. Listing `users` is forbidden (`allow list: if false`).
3. **Verified Writes Only**: Every client write (`create`, `update`, `delete`) requires `request.auth != null && request.auth.token.email_verified == true`.
4. **Master Gate on Subcollections (`users/{userId}/snapshots/{snapshotId}`)**: Creating a snapshot requires the parent `users/{userId}` document to exist, `userId == request.auth.uid`, and `incoming().userId == request.auth.uid`. Listing snapshots checks `userId == request.auth.uid && resource.data.userId == request.auth.uid` without `get()`/`exists()` inside `allow list`.
5. **Strict Schema & Immutability**: Every write validates exact allowed keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), strict types, string `.size()` bounds, regex ID validation (`^[a-zA-Z0-9_\-]+$`), immutable ownership/creation fields (`uid`, `email`, `createdAt`, `userId`), and server timestamps (`request.time`).
6. **Admin Protection**: `admins/{adminId}` is never writable from the client. `siteSettings/profile` is publicly readable (`get` only) and writable only by a verified admin (`email_verified == true` and verified admin email or `/admins/{uid}` marker).
7. **Master Gate & URL Hygiene on Custom Portfolio Media (`users/{userId}/portfolioMedia/{mediaId}`)**: Creating a portfolio media record requires the parent `users/{userId}` document to exist, `incoming().userId == request.auth.uid`, valid `projectId` (`1..100`), `phase in ['render', 'construction']`, strict string `.size()` bounds, and a validated `imageUrl` (`https://`, `local://portfolio-media/`, or `/src/assets/`) so raw binary/base64 payloads or `javascript:` URLs can never be persisted in Firestore.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Shadow Field Injection on User Create**: `{ uid: "u1", displayName: "A", profession: "Arsitek", email: "a@b.com", createdAt: SERVER_TIME, updatedAt: SERVER_TIME, isAdmin: true }`
2. **Identity Spoofing on User Create**: Auth as `u1`, write `/users/u2` with `uid: "u2"`.
3. **Unverified User Write**: Auth with `email_verified: false` attempting to create `/users/u1`.
4. **PII Cross-User Read**: Auth as `u2` attempting `get` on `/users/u1`.
5. **Blanket User List Scraping**: Auth as `u1` attempting `list` on `/users`.
6. **Immutable Field Mutation**: Auth as `u1` updating `/users/u1` with a modified `createdAt` or `email`.
7. **Client Timestamp Forgery**: Auth as `u1` creating `/users/u1` with a backdated client timestamp instead of `request.time`.
8. **Orphan Snapshot Creation**: Auth as `u1` creating `/users/u1/snapshots/s1` when `/users/u1` does not exist.
9. **Resource Poisoning / Oversized String**: Auth as `u1` creating a snapshot with `detail` length > 320 chars or `calcType: "HACK"`.
10. **ID Poisoning**: Auth as `u1` creating `/users/u1/snapshots/bad$id!with*symbols`.
11. **Admin Email Spoofing**: Auth with `email: "jimmyjuan0305@gmail.com"` and `email_verified: false` updating `/siteSettings/profile`.
12. **Privilege Escalation**: Auth as regular user `u1` attempting to write `/admins/u1`.
13. **Unsafe Image URL / Raw Blob Injection on PortfolioMedia**: Auth as `u1` creating `/users/u1/portfolioMedia/m1` with `imageUrl: "javascript:alert(1)"` or a > 1000-char raw `data:image/...` blob.
