# Security Specification — Microstock Intelligence

## Data Invariants
1. Every document under `/users/{userId}` and `/users/{userId}/records/{recordId}` belongs strictly to the authenticated user whose `request.auth.uid == userId` and `email_verified == true`.
2. Users cannot read, list, create, update, or delete another user's workspace profile or synced records.
3. Document IDs match `^[a-zA-Z0-9_\-]+$` and are bounded to 128 characters.
4. `ownerId` and `createdAt` are immutable after creation; `updatedAt` must equal `request.time`.
5. Unrecognized / shadow fields are rejected using `hasOnly` and `affectedKeys().hasOnly(...)`.
6. No client code receives or stores `GEMINI_API_KEY`; all Gemini calls route through server-side Express `/api/gemini/*` endpoints.

## Dirty Dozen Malicious Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read on `/users/u1`
2. Unauthenticated write on `/users/u1/records/events`
3. Authenticated user `u2` reading `/users/u1`
4. Authenticated user `u2` writing `/users/u1/records/sales`
5. Unverified email user writing `/users/u1`
6. Spoofed `ownerId` mismatch (`ownerId: "u2"` inside `/users/u1`)
7. Shadow field injection (`isAdmin: true`) on `/users/u1` create
8. Shadow field injection (`role: "superadmin"`) on `/users/u1/records/tasks` update
9. Invalid ID poisoning (150-char document ID or invalid characters `../bad`)
10. Client-forged timestamp (`updatedAt: "2099-01-01T00:00:00Z"`) instead of server `request.time`
11. Mutating immutable `ownerId` on update
12. Oversized string field (`timezone` > 80 chars or `displayName` > 120 chars)
