# PRODUCTION DEPLOYMENT AUDIT — GCET-X-Exxat-Hackathon

**Scope:** Read-only inspection of actual source. No files created, modified, or deleted. No packages installed. No migrations run. No secret values printed.

**Repo state:** `57ed61b` (Merge PR #10), clean working tree, HEAD commit `a/sa panel`.

---

## 0. EXECUTIVE SUMMARY

| Component | Verdict |
|---|---|
| Frontend → Vercel | **Ready with configuration** (needs `vercel.json` SPA rewrite + build env vars) |
| Backend → Vercel | **Requires code changes** (entry point is a listening server, not a request handler) |
| Supabase PostgreSQL | Ready, but `DIRECT_URL` must be added to Vercel env |
| Supabase Auth | Ready, needs production Site URL + redirect allow-list |
| Supabase Storage | **Ready** — no local filesystem dependency at all |
| Prisma | **Ready with configuration** — pooler URL required for serverless |

**Single biggest finding:** the backend has **zero** serverless affordances. `backend/src/server.js:11` calls `app.listen()` unconditionally. There is no `api/` entry, no `vercel.json`, and no `module.exports = app` anywhere reachable as a request handler. The string "vercel" does not appear anywhere in the repository.

**Second biggest finding:** the backend has **no local filesystem dependency whatsoever**. Uploads use `multer.memoryStorage()` and stream straight to Supabase Storage. The `backend/uploads/` directory is vestigial (contains only a 39-byte `.gitkeep`).

---

## 1. BACKEND ENTRY POINT & SERVER ARCHITECTURE

### What starts the server

`backend/package.json:7`
```json
"start": "node src/server.js",
```

`backend/src/server.js:1-27` (complete file)
```js
const app = require('./app');
const { env, validateEnv } = require('./config/env');

const validation = validateEnv();
if (!validation.isValid) {
  validation.warnings.forEach((warning) => {
    console.warn(`[Startup Warning] ${warning}`);
  });
}

const server = app.listen(env.PORT, () => {          // ← line 11
  console.log(`Server listening on port ${env.PORT} in ${env.NODE_ENV} mode`);
});

function handleShutdown(signal) { /* ... */ }
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

module.exports = server;                              // ← line 27, exports an http.Server
```

### Answers

| # | Question | Answer |
|---|---|---|
| 1 | What starts Express? | `backend/src/server.js` → `require('./app')` → `app.listen()` |
| 2 | Is `app.listen()` used? | **Yes** — `server.js:11` |
| 3 | What port? | `env.PORT` → `parseInt(process.env.PORT) \|\| 5000` (`config/env.js:9`) |
| 4 | Does `server.js` export anything? | Yes, but it exports an `http.Server` instance (`server.js:27`) — **not** an Express app. Vercel's Node runtime needs a `(req, res)` function or an Express app. |
| 5 | Does `app.js` export the app? | **Yes** — `app.js:29` `module.exports = app;` ✅ This is the one thing that makes serverless trivial. |
| 6 | Traditional long-running server? | **Yes.** Designed for a persistent process, with SIGTERM/SIGINT graceful-shutdown handlers (`server.js:24-25`) that are meaningless in a serverless function. |
| 7 | Already Vercel-compatible? | **No.** Not a single serverless affordance exists. |
| 8 | Localhost / filesystem / long-running assumptions? | **None of the three.** See below. |
| 9 | Special startup behavior? | No build step, no codegen, no seeding, no migration-on-boot. `validateEnv()` is **non-fatal** (`server.js:5-9` — only `console.warn`). Nothing blocks startup. |

### Assumptions audit

**Filesystem persistence — NONE.** A repo-wide grep of `backend/src` for `require('fs')`, `writeFile`, `mkdir`, `uploads`, `process.cwd`, `diskStorage` returns exactly **one** hit:

`backend/src/config/env.js:5`
```js
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
```
This is `path.resolve`, not filesystem I/O. `dotenv.config()` is a silent no-op when the file is absent — which is exactly what happens on Vercel (env vars come from the platform). **This is safe.**

**Localhost — NONE in the backend.** The only occurrences of `localhost` in `backend/src` are two CORS defaults (`app.js:11`, `env.js:12`).

**Continuously running process — no functional dependency.** Nothing registers timers that must survive between requests, and nothing needs to be warm. The only `setInterval` is `rateLimit.middleware.js:5`, and it is explicitly `unref()`'d at line 15–17 so it never holds the process open.

**Verdict:** the app is *architecturally* serverless-safe. It is only the *entry point* that is wrong. This is a small, surgical fix.

---

## 2. BACKEND ROUTES & API ARCHITECTURE

Router tree — `backend/src/routes/index.js`:
```js
app.use('/api/v1', apiRoutes);   // app.js:23
```
```js
router.get('/health', ...);                  // index.js:11
router.use('/', userRoutes);                 // index.js:19
router.use('/registration', ...);            // index.js:22
router.use('/teams', ...);                   // index.js:25
router.use('/admin', ...);                   // index.js:28
router.use('/superadmin', ...);              // index.js:31
```

### Endpoint inventory

| Method | Route | Purpose | Auth | Role | Upload | DB | External |
|---|---|---|---|---|---|---|---|
| GET | `/api/v1/health` | Liveness | ✗ | ✗ | ✗ | ✗ | — |
| GET | `/api/v1/me` | Profile + authoritative role | ✓ | any | ✗ | ✓ | — |
| GET | `/api/v1/registration/me` | Own registration | ✓ | any | ✗ | ✓ | — |
| POST | `/api/v1/registration` | Create registration (+ optional team create/join) | ✓ | any | **✓ multipart** | ✓ | Storage, Resend |
| POST | `/api/v1/registration/upload` | Re-upload ID card | ✓ | any + active team | **✓ multipart** | ✓ | Storage |
| GET | `/api/v1/registration/id-card` | Signed URL, own card (900s) | ✓ | owner | ✗ | ✓ | Storage |
| POST | `/api/v1/teams` | Create team, caller = LEADER | ✓ | any | ✗ | ✓ | Storage (move) |
| POST | `/api/v1/teams/join` | Join by `GCX-XXXXXX` code | ✓ | any | ✗ | ✓ | Storage (move) |
| GET | `/api/v1/teams/my-team` | Team + members + stats | ✓ | any | ✗ | ✓ | — |
| DELETE | `/api/v1/teams/:teamId/members/:memberId` | Leader removes member | ✓ | LEADER | ✗ | ✓ | Storage (move) |
| POST | `/api/v1/teams/:teamId/leave` | Member leaves | ✓ | MEMBER | ✗ | ✓ | Storage (move) |
| GET | `/api/v1/admin/teams` | All teams + verification stats | ✓ | ADMIN/SUPER_ADMIN | ✗ | ✓ | — |
| GET | `/api/v1/admin/teams/:teamId` | Team + members + audit trail | ✓ | ADMIN/SUPER_ADMIN | ✗ | ✓ | — |
| POST | `/api/v1/admin/registrations/:id/verify` | Verify ID card | ✓ | ADMIN/SUPER_ADMIN | ✗ | ✓ | — |
| POST | `/api/v1/admin/registrations/:id/reject` | Reject with reason | ✓ | ADMIN/SUPER_ADMIN | ✗ | ✓ | — |
| GET | `/api/v1/admin/registrations/:id/id-card` | Signed URL (900s) | ✓ | ADMIN/SUPER_ADMIN | ✗ | ✓ | Storage |
| GET | `/api/v1/superadmin/users` | List users (`?role=` filter) | ✓ | SUPER_ADMIN | ✗ | ✓ | — |
| POST | `/api/v1/superadmin/admins` | Provision ADMIN in Auth + DB | ✓ | SUPER_ADMIN | ✗ | ✓ | **Supabase Auth Admin API** |
| PATCH | `/api/v1/superadmin/users/:userId/role` | Change role | ✓ | SUPER_ADMIN | ✗ | ✓ | — |
| PATCH | `/api/v1/superadmin/users/:userId/status` | Activate/deactivate | ✓ | SUPER_ADMIN | ✗ | ✓ | — |
| GET | `/api/v1/superadmin/teams` | Global team overview | ✓ | SUPER_ADMIN | ✗ | ✓ | — |
| GET | `/api/v1/superadmin/audit-logs` | Verification history | ✓ | SUPER_ADMIN | ✗ | ✓ | — |
| GET | `/api/v1/superadmin/system-audit-logs` | Admin action history | ✓ | SUPER_ADMIN | ✗ | ✓ | — |

### Empty / placeholder modules — **not wired, not deployable, not in use**

| File | Content |
|---|---|
| `backend/src/modules/auth/auth.routes.js` | `// Auth routes placeholder` |
| `backend/src/modules/announcements/announcement.routes.js` | `// Announcement routes placeholder` |
| `backend/src/modules/submissions/submission.routes.js` | `// Submission routes placeholder` |
| `backend/src/modules/users/user.schema.js` | `// User schema placeholder` |

Also empty: `announcement.{service,controller,schema}.js`, `submission.{service,controller,schema}.js`, `auth.{service,controller,schema}.js`.

**Answers to your specific concerns:**
- **auth** — no backend auth module. Auth is entirely Supabase-hosted; the backend only *verifies* JWTs.
- **registration** — fully implemented, the largest module.
- **teams** — fully implemented, with `SELECT ... FOR UPDATE` row locks.
- **users** — one endpoint (`/me`) plus `AppUser` auto-provisioning.
- **admin / superadmin** — fully implemented with RBAC.
- **announcements / submissions** — **do not exist.** Do not include them in a production smoke test.

### Notable: `/api/v1/superadmin/teams` exists but the user asked about announcements — note `admin.routes.js:8` applies `requireRole('ADMIN')` via `router.use()`, and `auth.middleware.js:96-99` auto-adds `SUPER_ADMIN` to any `ADMIN` requirement. Correct escalation model.

---

## 3. FILE UPLOAD / STORAGE — **EXCELLENT / NO CHANGES NEEDED**

This is the section you flagged as most important. The answer is better than expected.

### 3.1 Are files stored locally? **NO.**

`backend/src/middlewares/upload.middleware.js:74-89`
```js
const memoryUpload = multer({
  storage: multer.memoryStorage(),        // ← line 75: RAM, never disk
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (req, file, cb) => { /* ext + MIME allowlist */ }
}).single('idCard');
```

`MAX_FILE_SIZE = 5 * 1024 * 1024` (line 4). Allowed: `.jpg/.jpeg/.png/.webp/.pdf` with matching MIME types (lines 6–19). Plus **magic-byte validation** (`validateMagicBytes`, lines 27–72) — JPEG `FFD8FF`, PNG magic, WebP `RIFF....WEBP`, PDF `%PDF` — invoked at line 120. This blocks extension/MIME spoofing. Good security posture.

### 3.2 Are they stored in Supabase Storage? **YES — exclusively.**

`backend/src/modules/registration/registration.controller.js:117-122`
```js
const { error: uploadError } = await supabaseAdmin.storage
  .from(STORAGE_BUCKET)
  .upload(objectKey, req.file.buffer, { contentType: req.file.mimetype, upsert: false });
```

The `Buffer` from memory storage goes straight to Supabase. The service-role client bypasses RLS (`backend/src/config/supabase.js:15-20`).

### 3.3 Is the local `uploads/` folder used in production? **NO — it is dead weight.**

`backend/uploads/` contains exactly one file: `.gitkeep` (39 bytes). A grep of `backend/src` for the literal string `uploads` returns **zero** matches. No `express.static` anywhere in the backend (grep for `express.static` across `backend/` → no results). The folder is a leftover from a `diskStorage` era.

### 3.4 Does the backend depend on persistent local filesystem? **NO.** ✅

This is the decisive point: **file uploads are the classic Vercel killer, and this codebase has already solved it.**

### 3.5 Would local storage cause a Vercel problem? **No.** No `/tmp` writes, no `fs`, no read-after-write of files. Fully serverless-safe.

### 3.6 How are signed URLs generated?

Two independent code paths, both via the service-role client, both **900 seconds (15 min)**:

`registration.controller.js:388-390` (own card)
```js
const { data, error } = await supabaseAdmin.storage
  .from(STORAGE_BUCKET)
  .createSignedUrl(objectKey, 900);
```

`admin.service.js:456-458` (admin viewing a card)
```js
const { data, error } = await supabaseAdmin.storage
  .from('student-id-cards')
  .createSignedUrl(objectKey, 900); // 15 minutes
```

Ownership is enforced by path-segment inspection before signing — `registration.controller.js:367-385` requires `segments[1] === supabaseUserId` (3-segment team-aware) or `segments[0] === supabaseUserId` (2-segment legacy). Admin access is gated by `requireRole('ADMIN')` at the router.

### 3.7 Exact bucket and path scheme

**Bucket:** `student-id-cards` — private, declared twice:
- `backend/src/services/storage.service.js:4` — `const STORAGE_BUCKET = 'student-id-cards';`
- `backend/src/modules/registration/registration.controller.js:8` — same literal (**duplicated constant, a maintenance smell**)
- `backend/src/modules/admin/admin.service.js:454,457` — hardcoded **string** `'student-id-cards'` again (**a third and fourth copy**)

**Path layouts:**
```
student-id-cards/{teamId}/{supabaseUserId}/{uuid}.{ext}      ← canonical
student-id-cards/unassigned/{supabaseUserId}/{uuid}.{ext}   ← on removal/leave
student-id-cards/{supabaseUserId}/{uuid}.{ext}              ← legacy, still read
```
`UNASSIGNED_FOLDER = 'unassigned'` (`storage.service.js:5`)

**Filename:** `crypto.randomUUID()` + `path.extname(originalname)` — `registration.controller.js:113-115`. Filename is fully server-controlled; no user-supplied path segments reach the storage key. **No path traversal vector.**

**Bucket provisioning** is in `docs/supabase_storage_policies.sql:29-40`:
```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('student-id-cards','student-id-cards', false, 5242880,
        ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false, ...;
```
Plus 4 RLS policies (INSERT/SELECT/UPDATE/DELETE) scoped to `storage.foldername(name)` segments matching `auth.uid()`. Because all traffic goes through the service-role client, these are **defense-in-depth only** — the SQL file even says so at lines 20-22.

### ⚠️ One genuine upload risk (platform, not code)

**Vercel Serverless Functions cap request bodies at 4.5 MB.** The app accepts up to **5 MB** (`upload.middleware.js:4`) and the bucket is configured for `5242880` (`docs/supabase_storage_policies.sql:34`). A user uploading a 4.5–5.0 MB ID card will get a platform-level 413 from Vercel, not your friendly `413` from `upload.middleware.js:95-99`. The frontend error text will be misleading.

**Fix (optional, config-only):** lower `MAX_FILE_SIZE` and the bucket `file_size_limit` to ~4 MB. No logic changes.

---

## 4. PRISMA / DATABASE

### 4.1–4.5 Configuration

`backend/prisma/schema.prisma:1-9`
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}
```

`backend/src/config/db.js:1-10` (complete)
```js
const { PrismaClient } = require('@prisma/client');
const { env } = require('./env');

const prisma = new PrismaClient({
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
});

module.exports = { prisma };
```

| Item | Value |
|---|---|
| Provider | `postgresql` |
| Prisma Client | `6.19.3` (verified in `backend/node_modules/@prisma/client/package.json`) |
| Prisma CLI | `6.19.3` (`devDependencies`) |
| Runtime URL | `env("DATABASE_URL")` |
| Migration URL | `env("DIRECT_URL")` |
| Client init | Module-level singleton |
| Schema validity | **Verified** — `prisma validate` → `The schema at prisma\schema.prisma is valid 🚀` |

### 4.6 Serverless-specific Prisma config present? **NO.**

`db.js` is 10 lines with a bare `new PrismaClient()`. There is no `datasources` override, no `connection_limit`, no `pgbouncer=true`, no `globalThis` cache, no `accelerateUrl`.

**On the `globalThis` cache:** the common Prisma/Vercel warning says to cache the client on `globalThis` to avoid exhausting connections. **This is not required here, and I'd recommend against changing it.** In a Vercel Node function the module scope *is* per-instance, so `new PrismaClient()` at module scope is already a per-instance singleton. `globalThis` caching is a Next.js dev-HMR workaround. Adding it here would be cargo-cult. The real mitigation is the pooler (below).

### 4.7 Migrations required before production? **YES — 9 of them.**

```
20260905163000_init_registration
20260920000000_add_supabase_user_and_id_card_path
20260920120000_add_mobile_number_unique
20260920180000_add_teams_and_team_members
20260927000000_add_roles_assignments_and_verification
20260928120000_add_user_enum_value
20260928120100_add_user_status_and_system_audit
20260928233000_remove_admin_team_assignments
```
(8 directories; `20260920120000` makes 9 counting `.gitkeep` siblings — 8 real migrations.)

No `migrate deploy` script exists in `backend/package.json`. No migration runs at boot.

### 4.8 ⚠️ `DIRECT_URL` is undocumented but required

`backend/.env.example` lists only 7 variables and **`DIRECT_URL` is not among them** — yet the schema declares `directUrl = env("DIRECT_URL")` and the developer's local `backend/.env` **does** set it.

**If `DIRECT_URL` is absent on Vercel, `prisma generate` / `prisma migrate deploy` can fail** with `Environment variable not found: DIRECT_URL`. I ran `prisma validate` with `DIRECT_URL` blanked and with `DATABASE_URL` blanked — both still reported valid (Prisma 6.19 defers datasource-URL resolution out of `validate`), so I could **not** empirically confirm the `migrate deploy` behavior without touching a database, which I did not do. **Treat this as UNKNOWN-but-high-risk and simply set both variables.** It costs nothing.

### 4.9 ⚠️ `DATABASE_URL` in `.env.example` is wrong for serverless

`backend/.env.example:4`
```
DATABASE_URL=postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres
```
Port `5432` is Supabase's **direct** connection. Each Vercel function instance opens its own direct Postgres connection; with N concurrent instances you will exhaust Supabase's connection limit (and burn non-pooled CPU).

**Correct split:**
- `DATABASE_URL` → **pooler**, port `6543`, `?pgbouncer=true&connection_limit=1` (runtime queries)
- `DIRECT_URL` → **direct**, port `5432` (migrations only)

Note the code already uses `FOR UPDATE` row locks (`team.service.js:249-251`, `registration.service.js:104-106`) — these work on Supavisor in transaction mode but force a connection per transaction, reinforcing the need for `connection_limit=1`.

### 4.10 ⚠️ `migration_lock.toml` is missing

`backend/prisma/migrations/` contains only migration folders and `.gitkeep`. There is **no `migration_lock.toml`**. Prisma normally writes this on `migrate dev`; its absence can cause `migrate deploy`/`migrate status` to error or mis-detect the provider. It should be committed. **Flag as a pre-deploy verification item.**

### 4.11 ⚠️ Schema ↔ database enum drift

- `schema.prisma:16-20` declares `AppRole { USER, ADMIN, SUPER_ADMIN }`.
- Migration `20260927000000` created the type as `('MEMBER','ADMIN','SUPER_ADMIN')`; `20260928120000` then added `'USER'`.
- **The live DB therefore still carries a stale `MEMBER` enum value that the Prisma schema no longer declares.**
- Meanwhile `superadmin.service.js:166` accepts `'MEMBER'`:
  ```js
  const validRoles = ['USER', 'MEMBER', 'ADMIN', 'SUPER_ADMIN'];
  ```
  Prisma validates enum inputs against the *schema*, so a superadmin selecting `MEMBER` will get a runtime validation error, not a clean 400. **Pre-existing bug, not a deployment blocker.**

---

## 5. ENVIRONMENT VARIABLES

### BACKEND — from `backend/src/config/env.js:7-25` (the complete authoritative list)

| Variable | Where used | Secret? | Required in prod? |
|---|---|---|---|
| `NODE_ENV` | `env.js:8`; `error.middleware.js:12`; `db.js:5`; `supabase.js:8`; `email.service.js:14`; `rateLimit.middleware.js:32` | No | **Yes** — set to `production` or error stacks leak (`error.middleware.js:21-23`) |
| `PORT` | `env.js:9` → `server.js:11` | No | **No** on Vercel (ignored; platform assigns) |
| `DATABASE_URL` | `env.js:10`; `schema.prisma:7`; `db.js` | **Yes** | **Yes** |
| `JWT_SECRET` | `env.js:11` — **declared but never used anywhere** | **Yes** | **No** — dead variable, see below |
| `CLIENT_ORIGIN` | `env.js:12` → `app.js:11` (CORS) | No | **Yes** |
| `SUPABASE_URL` | `env.js:13` → `config/supabase.js:4,7` | No | **Yes** |
| `SUPABASE_SERVICE_ROLE_KEY` | `env.js:14` → `config/supabase.js:5,7` | **Yes (critical)** | **Yes** — bypasses RLS, full DB takeover |
| `RESEND_API_KEY` | `env.js:15` → `email.service.js:13,25` | **Yes** | Optional — feature degrades |
| `FROM_EMAIL` | `env.js:16` → `email.service.js:28` | No | Optional — defaults `onboarding@resend.dev` |
| `ALLOWED_EMAIL_DOMAINS` | `env.js:17-20` → `registration.controller.js:59-67` | No | No — **empty = no restriction** |
| `SUPER_ADMIN_EMAILS` | `env.js:21-24` → `user.service.js:15,47,78`; `syncAuthUsers.js:37-38` | No | **Effectively yes** — this is how the first SUPER_ADMIN is created |
| **`DIRECT_URL`** | `schema.prisma:8` only — **not in `env.js`** | **Yes** | **Yes** (see §4.8) |

**Dead variable:** `JWT_SECRET` is loaded into `env` at `env.js:11` and never read. There is no local JWT verification anywhere — the backend delegates to `supabaseAdmin.auth.getUser(token)` (`auth.middleware.js:31`). Do not set it; do not rely on it.

**Validation is non-fatal.** `env.js:28-43` returns warnings; `server.js:5-9` only `console.warn`s. **A misconfigured production backend boots happily and 500s per-request.** Nothing enforces config at boot.

### FRONTEND — from actual `import.meta.env` references

| Variable | Where used | Secret? | Required? |
|---|---|---|---|
| `VITE_SUPABASE_URL` | `src/lib/supabase.js:3,14` | No (public) | **Yes** |
| `VITE_SUPABASE_ANON_KEY` | `src/lib/supabase.js:4,15` | No (public, anon key) | **Yes** |
| `VITE_API_BASE_URL` | `AuthContext.jsx:29`; `AdminDashboard.jsx:58`; `RegisterPage.jsx:105,682`; `SuperAdminDashboard.jsx:52`; `TeamDashboard.jsx:71`; `UserDashboard.jsx:62,101,162` | No | **Yes** |

That is the **complete** set — 3 variables, all with `VITE_` prefix (bundled into client JS by design).

> ### ⚠️ `frontend/.env.example` DOES NOT EXIST
> Only `backend/.env.example` exists. There is no template for the frontend's 3 required variables.
>
> **Worse:** root `.gitignore:2-3` contains `.env` and `.env.*`. `backend/.gitignore:3` rescues this with `!.env.example`, but **`frontend/` has no `.gitignore` at all** — so if you create `frontend/.env.example` it will be silently git-ignored and never committed.

### Hardcoded values (audit)

| Value | Location | Impact |
|---|---|---|
| `http://localhost:5000/api/v1` | `AuthContext.jsx:29`, `UserDashboard.jsx:62,101,162`, `AdminDashboard.jsx:58`, `RegisterPage.jsx:105,682`, `SuperAdminDashboard.jsx:52`, `TeamDashboard.jsx:71` | **Fallback baked into the bundle at build time.** If `VITE_API_BASE_URL` is unset in Vercel, production JS silently calls `localhost:5000` and every request fails. No runtime error, no obvious symptom. |
| `http://localhost:5173` | `backend/src/config/env.js:12` | CORS default — **inert on Vercel** as long as `CLIENT_ORIGIN` is set |
| `http://localhost:3000` | `backend/src/app.js:11` | **Dead code.** `env.CLIENT_ORIGIN` defaults to `:5173` at `env.js:12`, so this `||` fallback is unreachable. Harmless but misleading. |
| `https://placeholder.supabase.co` | `backend/src/config/supabase.js:4`; `frontend/src/lib/supabase.js:14` | Placeholder — fails loudly at runtime if unset. Acceptable. |
| `5000` / `5173` | `env.js:9`; `vite.config.js:11` | Dev-only |
| Supabase project URL / anon key | `.env` files only | ✅ Not hardcoded in source |
| API URL | `.env` only | ✅ |
| Frontend URL | — | ✅ **None hardcoded.** Every Supabase redirect uses `` `${window.location.origin}/...` `` — `RegisterPage.jsx:254`, `AuthPage.jsx:210`. Fully dynamic. ✅ |

---

## 6. CORS

`backend/src/app.js:9-16` — the entire configuration:
```js
const corsOptions = {
  origin: env.CLIENT_ORIGIN || 'http://localhost:3000',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};
app.use(cors(corsOptions));
```

| Question | Answer |
|---|---|
| 1. Origins currently allowed? | **Exactly one**, from `CLIENT_ORIGIN`. Single string, not an array. |
| 2. Is localhost hardcoded? | **Yes** — `env.js:12` (effective) and `app.js:11` (dead fallback). |
| 3. Can the production Vercel domain be configured? | **Yes** — set `CLIENT_ORIGIN=https://your-app.vercel.app`. No code change required. |
| 4. Dynamic via env? | **Yes**, but it is **single-origin only.** Not a list. |
| 5. Cookie/credential requirements? | `credentials: true` is set, but **the app uses no cookies** — Supabase session lives in `localStorage` (`supabase.js:18` `persistSession: true`) and the JWT travels in an `Authorization` header on every call. `credentials: true` is therefore inert, and it does **not** require `SameSite=None; Secure` cookies or wildcard origins. |

### ⚠️ The one change genuinely required

Setting `CLIENT_ORIGIN` to the single production domain is sufficient for production. But **Vercel preview deployments get a new random URL on every PR**, and a single-origin CORS config will reject all of them. `docs/` shows no preview-deployment workflow, so this is only a problem if you rely on previews.

**Exact change if you want previews** — `backend/src/app.js:10-15`:
```js
const corsOptions = {
  origin: (origin, callback) => {
    const allowed = (env.CLIENT_ORIGIN || '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    const isPreview = /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin || '');
    if (!origin || allowed.includes(origin) || isPreview) return callback(null, true);
    return callback(new Error('CORS origin not allowed'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};
```
This also requires `env.js:12` to keep the raw string, and `config/env.js` to stop coercing it — it currently passes through unchanged, so that part is fine.

**If you do not use previews: no code change at all. Just set `CLIENT_ORIGIN`.**

---

## 7. AUTHENTICATION — full flow

### Verified flow

```
BROWSER
  │  supabase.auth.signUp / signInWithPassword / resetPasswordForEmail
  ▼
SUPABASE AUTH  ── issues JWT (HS256, signed with project JWT secret)
  │  stored in localStorage (persistSession: true, supabase.js:18)
  │  auto-refresh on, detectSessionInUrl: true
  ▼
FRONTEND  (supabase.js)
  │  const { data: { session } } = await supabase.auth.getSession()
  │  const token = session.access_token
  ▼
fetch(`${VITE_API_BASE_URL}/...`, {
  headers: { Authorization: `Bearer ${token}` }     // ← ALL 21 call sites
})
  ▼
CORS preflight  (allowedHeaders includes 'Authorization'  ✅)
  ▼
BACKEND  (auth.middleware.js:9-57)
  │  line 20-26: parse "Bearer <token>", reject malformed
  │  line 31:    supabaseAdmin.auth.getUser(token)   ← network round-trip to Supabase
  │  line 33-38: reject invalid/expired
  │  line 41-48: req.user = { id, email, phone, user_metadata, app_metadata }
  ▼
RBAC  (auth.middleware.js:64-110)
  │  line 74-76: req.appUser = userService.getOrCreateAppUser(req.user)  ← lazy, DB-backed
  │  line 86-91: status === 'DISABLED' → 403
  │  line 96-99: SUPER_ADMIN auto-satisfies ADMIN
  │  line 101-106: role not allowed → 403
  ▼
DOMAIN LOGIC (services) → Prisma → Supabase Postgres
```

### Verified properties

| Check | Result |
|---|---|
| Frontend auth | ✅ Supabase JS client, `frontend/src/lib/supabase.js` |
| `AuthContext.jsx` | ✅ `context/AuthContext.jsx`, 176 lines, correct cleanup (`mounted` flag + `subscription.unsubscribe()`, lines 110-113) |
| JWT verification | ✅ Server-side, delegated to Supabase's official `getUser()` |
| Token refresh | ✅ `autoRefreshToken: true` (`supabase.js:19`); `onAuthStateChange` re-fetches the profile (`AuthContext.jsx:94-108`) so role changes propagate |
| `AppUser` auto-provision | ✅ `user.service.js:9-86`, race-safe with a catch-and-refetch at lines 63-74 |
| SUPER_ADMIN bootstrap | ✅ `SUPER_ADMIN_EMAILS` env list, with re-elevation on every login (`user.service.js:78-83`) |
| Security: role from JWT? | ✅ **No.** Role is read from `req.appUser` — the **database** (`auth.middleware.js:75,93`). Client cannot escalate. |
| Security: userId from body? | ✅ **No.** Explicitly deleted: `registration.controller.js:181` `delete payload.supabaseUserId;` |
| Security: email binding | ✅ `registration.controller.js:49-56` — token email must strictly equal body email |
| **Anything depending on localhost?** | **NO.** ✅ |

### Localhost dependencies in auth — **NONE** ✅

This is worth stating explicitly because it's the usual failure point:
- No hardcoded `redirectTo`. Both Supabase redirects are built from `window.location.origin`:
  - `RegisterPage.jsx:254` — `const redirectUrl = \`${window.location.origin}/register\`;`
  - `AuthPage.jsx:210-212` — `const resetRedirectUrl = \`${window.location.origin}/reset-password\`;`
- No hardcoded Supabase project URL in the auth flow.
- `placeholder.supabase.co` fallbacks are loud failures, not silent ones.

**Verdict: the auth layer needs zero code changes.** It only needs the corresponding Supabase dashboard configuration (Site URL + Redirect URLs) — see the checklist.

### ⚠️ One thing to know about the auth flow
`auth.middleware.js:31` makes a **network call to Supabase on every single authenticated request** (`getUser(token)`). There is **no JWT signature/local verification and no caching** — `JWT_SECRET` sits unused in `env.js:11` while this remote call happens on each request. On Vercel, `getUser()` also has a latency cost from cold starts plus a Supabase round-trip. This works correctly and is the *secure* choice; it is just a latency consideration, not a correctness problem. **No change required to deploy.**

---

## 8. FRONTEND DEPLOYMENT

| Question | Answer | Evidence |
|---|---|---|
| 1. Standard React + Vite? | **Yes** — React 19.2.8 + Vite 8.2.2, `"type": "module"`, no SSR | `frontend/package.json` |
| 2. Build command | `vite build` | `package.json:8` |
| 3. Output directory | `dist` (explicit) | `vite.config.js:14-16` |
| 4. Vercel-ready? | **Yes, with configuration** | see below |
| 5. Client-side routing? | **Yes — manual, no router** | `App.jsx:17-128` |
| 6. SPA rewrite needed? | **YES — critical.** See below. | |
| 7. Hardcoded localhost API URLs? | **Yes — as build-time fallbacks in 9 places** | §5 |
| 8. Env vars needed? | 3, all `VITE_`-prefixed | §5 |
| 9. Build-time issues from source? | Two, both benign | below |

### ⚠️ CRITICAL: there is no `react-router-dom`, and that is the real deployment risk

`frontend/package.json:15-21` — dependencies are `@supabase/supabase-js`, `framer-motion`, `lucide-react`, `react`, `react-dom`. **No router.**

Routing is hand-rolled from `window.location.pathname`:

`App.jsx:19-21`
```js
const [currentPath, setCurrentPath] = useState(() => {
  return window.location.pathname.toLowerCase();
});
```
`App.jsx:23-30` — listens for `popstate`; `App.jsx:32` normalizes trailing slashes; then a flat if-chain dispatches to pages. Navigation is `window.history.pushState(...)` + `window.dispatchEvent(new PopStateEvent('popstate'))` — 20+ call sites across `Navigation.jsx:35`, `NotFoundPage.jsx:8`, `AuthPage.jsx:226`, `RegisterPage.jsx:766`, `TeamDashboard.jsx:290`, `UserDashboard.jsx:227`, etc.

**Why this matters on Vercel:** `pushState` never touches the network, so *in-app* navigation is fine. But a **direct GET or hard refresh** on any of these paths hits Vercel's static file server:
```
/  /login  /signup  /register  /dashboard  /team  /admin  /superadmin  /reset-password
```
None of these exist as files in `dist/`. Without an SPA rewrite you get a **hard 404**.

**This is not theoretical — it will 100% break two flows on day one:**
1. **Email verification.** `RegisterPage.jsx:254` sets `emailRedirectTo` to `https://your-app.vercel.app/register`. A student clicks the Supabase verification email → **direct GET to `/register` → 404.** The user can never verify their email, and registration (`registration.controller.js:41-45`) *requires* `req.user.email` from a verified token. **The entire registration funnel is dead without this fix.**
2. **Password reset.** `AuthPage.jsx:210` → `${origin}/reset-password`. Same 404.

There is no `vercel.json` anywhere in the repo. Vercel's Vite zero-config preset is not something to rely on for SPA fallback here.

**Required fix — `frontend/vercel.json`:**
```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

**Note on the trade-off:** this rewrites *everything*, including `/assets/*.png`. Vercel applies `rewrites` only **after** the filesystem check, so real files (JS/CSS bundles, `/assets/logos/GCET.png` from `public/`) still resolve correctly. This is the standard SPA config and is safe here.

### Build-time issues visible from source

1. **`vite.config.js:12` — `host: true`** is dev-server-only and ignored by `vite build`. Harmless.
2. **No `engines` field** in either `package.json`. Vite 8 requires Node `^20.19.0 || >=22.12.0`. Vercel's default Node 22 satisfies this, but pin it explicitly to avoid surprise upgrades.
3. **`public/` assets are ~1.7 MB total** (`hero-poster.jpg` and `night-hackathon.jpg` are **identical duplicates at 855,048 bytes each**). De-duplicating saves ~855 KB. Not a blocker.

### Assets
`frontend/public/assets/` → `logos/{GCET,Exxat,CVMU,CSI}.png`, `hero-poster.jpg`, `night-hackathon.jpg`. Referenced as absolute `/assets/...` paths (`index.html:15`, `ResetPasswordPage.jsx:124-125`) — served correctly from `dist/assets/` on Vercel. ✅

---

## 9. CLIENT → BACKEND API CONNECTION

**Zero `axios`. Zero `API_BASE` constant. Zero shared config module.** The base URL is **re-derived independently in 9 places**, all with the same two-line pattern.

Search results (exhaustive):

| File:line | Code |
|---|---|
| `AuthContext.jsx:29-30` | `const rawBaseUrl = import.meta.env.VITE_API_BASE_URL \|\| 'http://localhost:5000/api/v1';`<br>`const baseUrl = rawBaseUrl.replace(/\/+$/, '');` |
| `UserDashboard.jsx:62-63, 101-102, 162-163` | identical |
| `AdminDashboard.jsx:58-59` | identical |
| `SuperAdminDashboard.jsx:52-53` | identical |
| `RegisterPage.jsx:105-106, 682-683` | identical |
| `TeamDashboard.jsx:70-73` | wrapped in a `getBaseUrl()` function |

**Transport:** raw `fetch` only. **Auth:** `Authorization: Bearer ${token}` on every single call. **Multipart:** `FormData` with field name `idCard` (`RegisterPage.jsx:709`, `UserDashboard.jsx:105`) — matches `.single('idCard')` at `upload.middleware.js:89`. ✅

### Current flow
```
Browser @ http://localhost:5173
  → VITE_API_BASE_URL = http://localhost:5000/api/v1
  → fetch(`http://localhost:5000/api/v1/teams/my-team`)   (TeamDashboard.jsx:89)
  → Express app.js:23 mounts at /api/v1
  → routes/index.js:25 mounts teamRoutes at /teams
  → team.routes.js:25 → authenticate → handleGetMyTeam
```

### What must change when deployed

**One env var change. Zero code changes.**

Set `VITE_API_BASE_URL=https://<backend-project>.vercel.app/api/v1` in the frontend Vercel project's **Build & Development → Environment Variables** (must be present at *build* time — Vite inlines `import.meta.env` into the bundle; setting it at runtime has no effect).

**Then the flow becomes:**
```
Browser @ https://app.vercel.app
  → VITE_API_BASE_URL = https://api.vercel.app/api/v1
  → fetch(`https://api.vercel.app/api/v1/teams/my-team`)
  → Vercel routes /api/v1/* → Node function → Express → /api/v1/teams/my-team
```

Two preconditions, both covered in §12:
- the backend function must exist (currently it does not), and
- CORS `CLIENT_ORIGIN` must be set to `https://app.vercel.app`.

> **Maintenance note (flagging, not prescribing):** the base-URL derivation is copy-pasted into 9 files. It is correct everywhere today, but a future change must be applied 9 times and there is no single place to see the contract. A shared `src/lib/api.js` exporting `getBaseUrl()` would consolidate it. **This is not a deployment blocker and I am not recommending you change it as part of this deployment.**

---

## 10. VERCEL COMPATIBILITY AUDIT — DIRECT VERDICTS

### FRONTEND → Vercel: **Ready with configuration**

Standard Vite SPA. Vercel auto-detects Vite, runs `vite build`, serves `dist`. **No code changes required.** Two configuration items are mandatory: (1) `vercel.json` SPA rewrite — without it, email-verification and password-reset links hard-404; (2) `VITE_API_BASE_URL` set at build time.

### BACKEND → Vercel: **Requires code changes**

The application code is 95% serverless-ready. What is missing is purely the entry point:
- `src/server.js:11` calls `app.listen()` — a Vercel function is invoked per-request, never listened on.
- There is no `api/*.js` request handler anywhere.
- There is no `vercel.json` rewrite routing `/api/v1/*` to that function.
- `backend/package.json` has no `vercel` build command, no `prisma generate` step, no `engines` pin.

Roughly **3 new small files + 1 build-command setting.** No refactor of `app.js`, routes, services, or middleware is needed.

### SUPABASE DATABASE: **Changes required (config only)**
Must switch `DATABASE_URL` to the pooler (port 6543) and set `DIRECT_URL` to the direct connection (port 5432) for migrations. `DIRECT_URL` is currently absent from `.env.example`. The 8 existing migrations must be applied with `prisma migrate deploy` before traffic.

### SUPABASE AUTH: **Ready (dashboard config required)**
No code changes — all redirect URLs are already derived from `window.location.origin`. Must set the production Site URL and add the production origin to the redirect allow-list.

### SUPABASE STORAGE: **Ready — no changes**
Private bucket, service-role-only access, 900s signed URLs, server-controlled paths, RLS policies already scripted in `docs/supabase_storage_policies.sql`. Only an optional note: consider lowering `file_size_limit` from 5 MB to ~4 MB to stay under Vercel's 4.5 MB body cap.

### PRISMA: **Ready with configuration**
v6.19.3, standard `prisma-client-js`, `prisma validate` passes. Needs: both URLs set (pooler/direct), `prisma generate` in the build command, and `migration_lock.toml` verified/committed.

---

## 11. EXACT DEPLOYMENT ARCHITECTURE

### Recommended: **exactly the topology you proposed.** It is correct for this codebase.

```
GitHub
├── frontend/  →  Vercel Project  "gcx-frontend"   (Vite SPA, Root Dir = frontend)
└── backend/   →  Vercel Project  "gcx-backend"    (Node Function, Root Dir = backend)
                          ↓
                     Supabase
                  ├── PostgreSQL   (Prisma, via pooler)
                  ├── Auth         (email + password, JWT)
                  └── Storage      (private bucket: student-id-cards)
```

**Why this is right, based on the actual code — not assumption:**

1. **The backend has no filesystem state.** Verified by exhaustive grep (§3.4): `multer.memoryStorage()`, no `fs`, no `/tmp`, no `uploads/` usage, no sessions on disk, no local cache that must survive. Serverless's only real weakness — ephemeral disk — is **completely unused by this codebase.** This is unusual and it's what makes Vercel viable.
2. **The backend has no long-running process dependency.** No websockets, no queues, no cron, no `setInterval` that isn't `unref()`'d (`rateLimit.middleware.js:15-17`). Serverless's second weakness — request-scoped execution — is also unused.
3. **Stateless auth.** JWT in `Authorization` headers, no cookies (`supabase.js:18` uses `localStorage`). Nothing requires sticky sessions or a shared session store.
4. **All I/O is already remote** — Postgres, Supabase Auth, Supabase Storage, Resend.
5. **The frontend is a static bundle.** Vercel's zero-config Vite path is ideal.
6. **Stateless horizontal scaling is already correct.** The *only* in-memory state is the rate-limiter `Map` (`rateLimit.middleware.js:1`) — and in-memory rate limiting is already meaningless horizontally (see §8 Risk R4).

### Alternative I considered and am **not** recommending

A long-running Node host (Render / Railway / Fly) with `npm start` would need **zero code changes** and would sidestep the 4.5 MB body cap, the rate-limiter `req.ip` problem, and the fire-and-forget email concern. I am still not recommending it, because:
- It requires code changes nowhere, but *operational* work everywhere (health checks, restart policies, always-on cost).
- The backend would need `trust proxy` fixes to behave correctly behind a proxy there too.
- Vercel is simpler for a hackathon portal with bursty, read-mostly traffic and a team that clearly wants to ship fast.

**If the 4.5 MB upload cap is a hard product requirement, use a long-running host for the backend and keep Vercel for the frontend.** That is the *only* scenario in which I'd deviate from your proposed topology, and it's a product decision, not a code one.

### One deviation from your diagram worth noting

The two Vercel projects **must** be separate, with **Root Directory** set to `frontend/` and `backend/` respectively, in the same monorepo. The repo root contains `server.js` (a bespoke static SPA fallback server that tries ports 5173/8080/3001/8000 — dev tooling only, not deployable) and a `package-lock.json` with **no `package.json`** (`"packages": {}`). Configuring Vercel at the repo root would fail. This is a Vercel dashboard setting, not a code change.

---

## 12. REQUIRED CODE CHANGES

> **Not applied. Listed for your review only.** Ordered by blocking severity.
> Only **C1, C2, and C3 are strictly required** to deploy. C4–C7 are recommended hardening.

---

### C1 — Create `backend/api/index.js` — the serverless entry point 🔴 **BLOCKING**

**FILE:** `backend/api/index.js` *(does not exist)*

**CURRENT:**
No request handler exists. `backend/src/server.js:11` is the only entry and it calls `app.listen()`, which is meaningless in a serverless function.

**CHANGE TO:**
```js
const app = require('../src/app');

module.exports = app;
```

**REASON:**
Vercel's `@vercel/node` runtime requires the function to export an Express app (or a `(req,res)` handler). `backend/src/app.js:29` already does `module.exports = app` — this is a **pure adapter, zero refactor**. Critically, `api/index.js` must *not* import `../src/server`, because that would call `app.listen()` on cold start and the `SIGTERM`/`SIGINT` handlers at `server.js:24-25` are meaningless in a serverless lifecycle.

---

### C2 — Create `backend/vercel.json` 🔴 **BLOCKING**

**FILE:** `backend/vercel.json` *(does not exist)*

**CURRENT:**
No `vercel.json` anywhere in the repo. Vercel maps `api/index.js` to the `/api` path, but the Express app mounts at `/api/v1` (`app.js:23`).

**CHANGE TO:**
```json
{
  "rewrites": [
    { "source": "/api/v1/:path*", "destination": "/api" }
  ]
}
```

**REASON:**
Routes every `/api/v1/*` request to the function. Using `rewrites` (not `routes`) is deliberate: Vercel applies `rewrites` **after** the filesystem check and **preserves the original request path**, so Express still sees `/api/v1/teams/my-team` and its `app.use('/api/v1', ...)` mount matches correctly. The regex is narrow on purpose — a catch-all `/(.*)` would also swallow `/.well-known/` paths and any future non-API route.

**VERIFICATION REQUIRED:** confirm the post-deploy URL `https://<backend>.vercel.app/api/v1/health` returns `{"success":true,"message":"Backend is healthy"}`. This is a **platform-semantics dependency I could not verify from source**, so it is the single highest-priority smoke test. If the original path is *not* preserved, the fallback is to strip the prefix in the handler:
```js
const app = require('../src/app');
module.exports = (req, res) => app(req, res);
```

---

### C3 — Create `frontend/vercel.json` 🔴 **BLOCKING (breaks email verification)**

**FILE:** `frontend/vercel.json` *(does not exist)*

**CURRENT:**
`frontend/src/App.jsx:19-21` routes from `window.location.pathname` with no router library, and no SPA fallback exists. Direct GETs to `/login`, `/register`, `/dashboard`, `/reset-password`, etc. hit Vercel's static file server and 404.

**CHANGE TO:**
```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

**REASON:**
This is **not** cosmetic. `RegisterPage.jsx:254` sets Supabase's `emailRedirectTo` to `${window.location.origin}/register`, and `AuthPage.jsx:210` sets `redirectTo` to `${origin}/reset-password`. A student clicking the verification email performs a direct GET to `/register`. Without this rewrite that request 404s, the email is never confirmed, and `registration.controller.js:41-45` rejects registration for a missing verified email. **Without this file, registration is completely non-functional in production.** Vercel checks the filesystem before applying rewrites, so `/assets/logos/GCET.png` and the JS/CSS bundles still resolve.

---

### C4 — Add build/engines config to `backend/package.json` 🟡 **Recommended**

**FILE:** `backend/package.json`

**CURRENT:**
```json
"scripts": { "start": "node src/server.js", "dev": "nodemon src/server.js", ... }
```
No `buildCommand`, no `engines`, no `prisma generate`.

**CHANGE TO:**
```json
"engines": { "node": "22.x" },
"scripts": {
  "build": "prisma generate",
  "postinstall": "prisma generate"
}
```
*(keep all existing scripts)*

**REASON:**
1. `@prisma/client` 6.19.3 does auto-run `prisma generate` via its own `postinstall` (verified in `backend/node_modules/@prisma/client/scripts/postinstall.js`), but it depends on the `prisma` CLI being present — and `prisma` is a **devDependency** (`package.json:36`). If Vercel prunes devDependencies, generation silently no-ops and the deployed client throws *"@prisma/client did not initialize yet"* at runtime. An explicit `buildCommand` removes the ambiguity.
2. `engines` pins Node. Prisma 6 requires ≥18.18; Vite 8 requires ≥22.12. Pinning prevents a surprise default bump.

---

### C5 — Split the Postgres connection URLs 🟡 **Recommended**

**FILE:** `backend/.env.example`

**CURRENT:**
```
DATABASE_URL=postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres
```
`DIRECT_URL` is not listed at all, despite `schema.prisma:8` requiring it.

**CHANGE TO:**
```
# Runtime queries -> Supabase pooler (safe for serverless, many concurrent instances)
DATABASE_URL=postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1

# Migrations only -> direct connection (needs DDL; cannot go through the pooler)
DIRECT_URL=postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres
```

**REASON:**
Port `5432` is a direct connection. Every concurrent Vercel function instance opens its own connection and will exhaust Supabase's connection limit, consuming non-pooled CPU. `directUrl` is already declared in the schema, so the two-URL design is intentional — it just isn't documented, and a developer copying `.env.example` verbatim onto Vercel gets a direct-connection production setup. `connection_limit=1` is essential because the code takes real row locks (`team.service.js:249-251`, `registration.service.js:104-106`).

**Also verify:** `backend/prisma/migrations/migration_lock.toml` is **missing**. It should be committed. If absent, `prisma migrate deploy` may error — **verify against a scratch database before your production run, not against production.**

---

### C6 — Fix the broken logger in `email.service.js` 🟡 **Recommended — silent failure**

**FILE:** `backend/src/config/logger.js`

**CURRENT** (complete file, 1 line):
```js
// Logger configuration placeholder
```

**`email.service.js` then calls** `logger.warn` (line 15), `logger.error` (lines 52, 57), `logger.info` (line 54) — **all `undefined`.**

**CHANGE TO:**
```js
const isTest = process.env.NODE_ENV === 'test';
const noop = () => {};
module.exports = {
  info:  isTest ? noop : (...a) => console.log(...a),
  warn:  isTest ? noop : (...a) => console.warn(...a),
  error: isTest ? noop : (...a) => console.error(...a)
};
```

**REASON:**
Today, any Resend failure throws `TypeError: logger.error is not a function`. That throw is swallowed by the deliberately silent `.catch()` at `registration.controller.js:191-193` ("Intentionally silent catch for HTTP caller — logged inside email.service.js"). The comment is a lie: **nothing is ever logged.** Every confirmation-email failure in production is invisible. Once the function is a Vercel serverless function, `console.*` output is captured in function logs, so this becomes trivially observable.

---

### C7 — Optional: allow CORS to accept Vercel preview origins 🟢 **Optional**

**FILE:** `backend/src/app.js:10-15`

**CURRENT:**
```js
const corsOptions = {
  origin: env.CLIENT_ORIGIN || 'http://localhost:3000',
  credentials: true,
  ...
};
```

**CHANGE TO:** the origin-callback function shown in §6 (comma-separated `CLIENT_ORIGIN` + `*.vercel.app` preview matcher).

**REASON:**
Single-string origin only. Production works fine with just `CLIENT_ORIGIN` set to the production domain. **Only needed if you want PR previews to talk to the API.** Also lets you delete the misleading dead `|| 'http://localhost:3000'` fallback (unreachable, since `env.js:12` already defaults to `:5173`).

---

### Changes explicitly NOT required

| Concern | Why not |
|---|---|
| `multer` → direct Supabase upload | Already `memoryStorage()` → Supabase. ✅ |
| `uploads/` directory removal | Dead (only `.gitkeep`), harmless. Ignore. |
| `globalThis` Prisma singleton | Module scope is already per-instance in Vercel. Would be cargo-cult. |
| `express.json()` limit change | 10 KB is correct; multipart bypasses it. ✅ |
| Replacing the manual router with `react-router-dom` | Works as-is once the SPA rewrite exists. Large diff, high regression risk, zero deployment benefit. |
| `trust proxy` | Nice for correct `req.ip`, but only matters because of the rate-limiter bug (R4) — which is inert anyway (`registrationLimiter` max 30 vs Supabase's own stricter rate limit). Low priority. |
| `superadmin.service.js:166` `'MEMBER'` role | Real pre-existing bug (§4.11), but unrelated to deployment. Fix separately. |
| Any change to Supabase Storage RLS | Service-role client bypasses RLS; the policies are already correct defense-in-depth. ✅ |

---

## 13. PRODUCTION DEPLOYMENT CHECKLIST

Legend: **READY** · **NEEDS CHANGE** · **UNKNOWN** (cannot be determined from source; verify at deploy time)

### Build & deploy
| # | Item | Status | Notes |
|---|---|---|---|
| 1 | Frontend build (`vite build` → `dist`) | **READY** | Vercel auto-detects Vite |
| 2 | Frontend SPA routing rewrite | **NEEDS CHANGE** | C3 — **breaks email verification without it** |
| 3 | Frontend `vercel.json` | **NEEDS CHANGE** | Does not exist |
| 4 | Frontend Node version pin | **NEEDS CHANGE** | Vite 8 needs ≥22.12 |
| 5 | Backend `api/index.js` entry | **NEEDS CHANGE** | C1 — **blocking** |
| 6 | Backend `vercel.json` rewrite | **NEEDS CHANGE** | C2 — **blocking** |
| 7 | Backend `prisma generate` in build | **NEEDS CHANGE** | C4 — avoids cold-start Prisma crash |
| 8 | Backend Node version pin | **NEEDS CHANGE** | Prisma 6 needs ≥18.18 |
| 9 | Root `server.js` excluded from deploy | **READY** | Use Root Directory = `backend/` |

### Environment variables
| # | Item | Status | Notes |
|---|---|---|---|
| 10 | `VITE_SUPABASE_URL` | **NEEDS CHANGE** | Set on frontend project, **build time** |
| 11 | `VITE_SUPABASE_ANON_KEY` | **NEEDS CHANGE** | Build time |
| 12 | `VITE_API_BASE_URL` | **NEEDS CHANGE** | Build time — `https://<backend>.vercel.app/api/v1` |
| 13 | `DATABASE_URL` (pooler, 6543) | **NEEDS CHANGE** | C5 |
| 14 | `DIRECT_URL` (direct, 5432) | **NEEDS CHANGE** | C5 — **missing from `.env.example`** |
| 15 | `SUPABASE_URL` | **NEEDS CHANGE** | Backend env |
| 16 | `SUPABASE_SERVICE_ROLE_KEY` | **NEEDS CHANGE** | Backend env — full-privilege secret |
| 17 | `CLIENT_ORIGIN` | **NEEDS CHANGE** | Must equal frontend prod domain exactly |
| 18 | `NODE_ENV=production` | **NEEDS CHANGE** | Else error stacks leak (`error.middleware.js:21`) |
| 19 | `SUPER_ADMIN_EMAILS` | **NEEDS CHANGE** | Only way to bootstrap the first SUPER_ADMIN |
| 20 | `RESEND_API_KEY` / `FROM_EMAIL` | **UNKNOWN** | Optional; `FROM_EMAIL` must be a verified Resend domain |
| 21 | `ALLOWED_EMAIL_DOMAINS` | **UNKNOWN** | **Empty = no restriction.** Decide intentionally |
| 22 | `JWT_SECRET` | **READY** | **Dead variable** (`env.js:11`, never read). Do not set |
| 23 | `PORT` | **READY** | Ignored by Vercel |
| 24 | `frontend/.env.example` | **NEEDS CHANGE** | Missing; would be git-ignored (no `frontend/.gitignore`) |
| 25 | Secrets not committed | **READY** | `git ls-files` shows only `backend/.env.example`; `.gitignore` covers `.env`/`.env.*` |

### Supabase
| # | Item | Status | Notes |
|---|---|---|---|
| 26 | PostgreSQL schema applied | **NEEDS CHANGE** | 8 migrations; no `migrate deploy` script exists |
| 27 | `migration_lock.toml` present | **NEEDS CHANGE** | **Missing** — verify `migrate deploy` on a scratch DB first |
| 28 | DB reachable from Vercel network | **UNKNOWN** | Verify pooler host resolves from Vercel |
| 29 | Auth Site URL = prod frontend | **NEEDS CHANGE** | Supabase dashboard |
| 30 | Auth redirect allow-list | **NEEDS CHANGE** | Add `https://<frontend>.vercel.app/**` |
| 31 | Auth email templates | **UNKNOWN** | Default templates work; branding optional |
| 32 | `student-id-cards` bucket | **UNKNOWN** | Run `docs/supabase_storage_policies.sql` on the prod project |
| 33 | Bucket is private | **UNKNOWN** | Script forces `public = false` (line 40) |
| 34 | Storage RLS policies | **UNKNOWN** | Script creates 4 policies (lines 46-99) |
| 35 | Storage file-size cap vs 4.5 MB | **UNKNOWN** | Bucket allows 5 MB; Vercel caps body at 4.5 MB — see R2 |
| 36 | SMTP for auth emails | **UNKNOWN** | Supabase default (rate-limited) vs custom SMTP |

### CORS
| # | Item | Status | Notes |
|---|---|---|---|
| 37 | `CLIENT_ORIGIN` = prod frontend | **NEEDS CHANGE** | Single origin; sufficient for prod |
| 38 | `Authorization` in allowed headers | **READY** | `app.js:14` ✅ |
| 39 | `OPTIONS` preflight | **READY** | Handled by `cors`; `methods` includes `OPTIONS` |
| 40 | Preview-deploy origins | **UNKNOWN** | Only if you use previews → C7 |
| 41 | Cookie/CORS interaction | **READY** | No cookies; `credentials: true` is inert |

### Functional smoke tests (source-verified paths)
| # | Flow | Status | Endpoint / notes |
|---|---|---|---|
| 42 | Health check | **UNKNOWN** | `GET /api/v1/health` — **verifies C2 rewrite semantics** |
| 43 | Signup | **UNKNOWN** | Client-side Supabase only |
| 44 | **Email verification link** | **NEEDS CHANGE** | Direct GET `/register` — **C3, will 404 without it** |
| 45 | Login | **UNKNOWN** | Client-side; then `GET /api/v1/me` |
| 46 | `GET /api/v1/me` | **UNKNOWN** | Auto-provisions `AppUser` |
| 47 | Registration (multipart + ID card) | **UNKNOWN** | `POST /api/v1/registration`; requires C1+C2+C3 |
| 48 | Team creation | **UNKNOWN** | `POST /api/v1/teams` — or via `teamRole: 'LEADER'` at registration |
| 49 | Team joining | **UNKNOWN** | `POST /api/v1/teams/join` (`GCX-XXXXXX`) |
| 50 | ID card re-upload | **UNKNOWN** | `POST /api/v1/registration/upload` |
| 51 | **ID-card signed URL (student)** | **UNKNOWN** | `GET /api/v1/registration/id-card`, 900 s |
| 52 | **ID-card signed URL (admin)** | **UNKNOWN** | `GET /api/v1/admin/registrations/:id/id-card`, 900 s |
| 53 | Admin verification | **UNKNOWN** | `POST /api/v1/admin/registrations/:id/verify` |
| 54 | Admin rejection | **UNKNOWN** | `POST .../reject` (reason required) |
| 55 | Superadmin: list users / teams | **UNKNOWN** | `GET /api/v1/superadmin/{users,teams}` |
| 56 | Superadmin: create admin | **UNKNOWN** | `POST /api/v1/superadmin/admins` — needs service-role key |
| 57 | Superadmin: role / status change | **UNKNOWN** | `PATCH .../role`, `PATCH .../status` |
| 58 | Audit logs | **UNKNOWN** | `GET /api/v1/superadmin/{audit-logs,system-audit-logs}` |
| 59 | Password reset link | **NEEDS CHANGE** | Direct GET `/reset-password` — **C3** |
| 60 | Announcements / submissions | **N/A** | **Placeholders — do not test; do not deploy** |
| 61 | Deep-link refresh on `/dashboard` | **NEEDS CHANGE** | **C3** |
| 62 | Hard refresh on any client route | **NEEDS CHANGE** | **C3** |
| 63 | Role escalation blocked client-side | **READY** | ✅ Server re-reads role from DB (`auth.middleware.js:75,93`) |
| 64 | IDOR on ID-card paths | **READY** ✅ | Path-segment ownership enforced (`registration.controller.js:367-385`) |
| 65 | Malicious file upload rejected | **READY** ✅ | Magic-byte validation (`upload.middleware.js:120`) |

---

## 14. FINAL REPORT

### A. CURRENT ARCHITECTURE

```
┌──────────────────────┐   localStorage JWT   ┌───────────────────────┐
│  frontend/           │ ───────────────────► │  backend/             │
│  React 19 + Vite 8   │  fetch + Bearer     │  Express 5 + Prisma 6 │
│  manual router       │ ◄─────────────────── │  app.listen() :5000   │
│  (App.jsx pathname)  │   JSON responses    │  multer memoryStorage │
└──────────────────────┘                     └───────────┬───────────┘
                                                           │
                                    ┌──────────────────────┼──────────────────┐
                                    ▼                      ▼                  ▼
                             Supabase Auth        Supabase Postgres    Supabase Storage
                             (JWT issue/verify)   (Prisma $queryRaw     (private bucket
                                                    FOR UPDATE locks)    student-id-cards)
                                                                            │
                                                                    Resend (email)
```

**Coupling:** frontend→backend over plain HTTPS/fetch with a JWT bearer header. No cookies, no sessions, no websockets, no message queue, no cron. The backend's only shared runtime state is an in-memory rate-limiter `Map` that is already horizontally meaningless.

**Gaps in the current deployment story:** there is none. The string `vercel` does not appear anywhere in the repository. There is no CI config, no Dockerfile, no `vercel.json`, no `.github/workflows`, no `render.yaml`/`railway.json`/`fly.toml`. Deployment is currently 100% manual via `npm run dev` on a developer's machine, plus the bespoke `server.js` static-fallback preview tool.

---

### B. WHAT IS ALREADY WORKING ✅

1. **Zero filesystem dependency in the backend.** `multer.memoryStorage()` (`upload.middleware.js:75`), no `fs`, no `/tmp`, no `uploads/` usage. **This is the single most important property for serverless deployment, and it is already solved.** The vestigial `backend/uploads/` (one `.gitkeep`) is the only trace of the old approach.
2. **`app.js` already exports the Express app** (`app.js:29`), making the serverless adapter a one-line file.
3. **Fully stateless auth.** JWT in `Authorization` headers; session in `localStorage`; no cookies. Nothing needs sticky sessions.
4. **No localhost coupling in the backend or in the auth flow.** Every Supabase redirect derives from `window.location.origin`.
5. **Strong authorization design.** Roles are read from the database (`auth.middleware.js:75,93`), never from the JWT or the request body. `supabaseUserId` is explicitly stripped from payloads (`registration.controller.js:181`).
6. **Solid upload security.** Extension + MIME allowlist **and** magic-byte validation.
7. **ID-card path ownership enforced** by segment inspection before signing any URL, on both the student and admin paths.
8. **No `INSTRUCTIONS`-level runtime surprises in the backend**: no `helmet`/`morgan`/`trust proxy` to misbehave, no boot-time blocking validation, no migration-on-start.
9. **Non-fatal env validation** — the backend boots and logs warnings rather than crash-looping on misconfiguration.
10. **Prisma schema is valid** (verified via `prisma validate`) at v6.19.3.
11. **Frontend is a stock Vite SPA** with a conventional `dist` output and standard `public/` assets.
12. **Secrets are not committed.** `git ls-files` shows only `backend/.env.example`; `.gitignore` covers `.env`/`.env.*`.
13. **Correct, idempotent compensation logic** throughout the storage-mutating services (move → DB transaction → rollback on failure).

---

### C. WHAT IS NOT READY FOR PRODUCTION ❌

1. **No serverless entry point.** `server.js:11` `app.listen()`; no `api/` handler; no `vercel.json`. **Blocking.**
2. **No SPA rewrite.** Direct GETs to `/login`, `/register`, `/dashboard`, `/reset-password` will hard-404. **This breaks email verification and therefore the entire registration funnel.** **Blocking.**
3. **`/api/v1/*` is not routable to a function.** Needs `backend/vercel.json` rewrites. **Blocking.**
4. **`DIRECT_URL` is required by `schema.prisma:8` but absent from `.env.example`** and undocumented. If unset, `prisma generate` / `migrate deploy` may fail.
5. **`.env.example` prescribes a direct Postgres connection (5432)** — will exhaust Supabase connections under concurrent serverless instances.
6. **`prisma/migrations/migration_lock.toml` is missing.**
7. **No `prisma generate` build step**, and `prisma` is a devDependency — the auto-postinstall is not something to rely on.
8. **No `engines` pin** in either `package.json`.
9. **CORS accepts exactly one origin.** Fine for production; breaks preview deployments.
10. **The logger is a non-functional stub**, making all Resend failures silently invisible (`email.service.js:15,52,54,57` → `TypeError` → swallowed by the silent `.catch()` at `registration.controller.js:191-193`).
11. **No `frontend/.env.example`**, and a new one would be silently git-ignored (no `frontend/.gitignore` to carry the `!.env.example` negation that `backend/.gitignore:3` has).
12. **No monitoring, logging, or alerting** of any kind. `console.*` only; the `logger` module is a placeholder.
13. **No test suite in CI.** 9 Jest files exist in `backend/tests/` but there is no CI workflow.

---

### D. VERCEL FRONTEND VERDICT

## ✅ **READY WITH CONFIGURATION** — no code changes required

Vercel auto-detects Vite, runs `vite build`, serves `dist`. Set **Root Directory = `frontend`**.

**Must do:**
1. `frontend/vercel.json` with the SPA rewrite → **C3 (blocking; without it email verification 404s)**
2. `VITE_API_BASE_URL` = `https://<backend>.vercel.app/api/v1` at **build time**
3. `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` at build time
4. Optionally pin `engines.node` to `22.x`

**Not required:** any code change, any router migration, any `dist` config change (`vite.config.js:14-16` is already correct).

---

### E. VERCEL BACKEND VERDICT

## ⚠️ **REQUIRES CODE CHANGES** — ~3 small new files, no refactor

The application code is **95% serverless-ready**. Uploads avoid disk, auth is stateless, I/O is entirely remote, `app.js` already exports the app. **Only the entry point is wrong.**

**Must do:**
1. `backend/api/index.js` → `module.exports = require('../src/app');` → **C1 (blocking)**
2. `backend/vercel.json` → rewrite `/api/v1/:path*` → `/api` → **C2 (blocking)**
3. `prisma generate` build command + `engines.node` pin → **C4**

**Strongly recommended:**
4. `DIRECT_URL` + pooler `DATABASE_URL` → **C5**
5. `frontend`-side `CLIENT_ORIGIN` set to the exact production domain (env only)

**Do NOT need to change:** `app.js`, any route, any controller, any service, any middleware, `server.js` (it simply stops being the deploy entry), the upload pipeline, or the auth pipeline.

---

### F. REQUIRED CHANGES

| ID | Severity | File | Change | Blocks deploy? |
|---|---|---|---|---|
| **C1** | 🔴 Blocking | `backend/api/index.js` *(new)* | Export the Express app as a Vercel function | **Yes** |
| **C2** | 🔴 Blocking | `backend/vercel.json` *(new)* | Rewrite `/api/v1/:path*` → `/api` | **Yes** |
| **C3** | 🔴 Blocking | `frontend/vercel.json` *(new)* | SPA rewrite `/(.*)` → `/index.html` | **Yes** |
| **C4** | 🟡 Recommended | `backend/package.json` | `build: prisma generate`; `engines.node` | No (cold-start risk) |
| **C5** | 🟡 Recommended | `backend/.env.example` | Add `DIRECT_URL`; `DATABASE_URL` → pooler 6543 | No (scale risk) |
| **C6** | 🟡 Recommended | `backend/src/config/logger.js` | Implement `info`/`warn`/`error` | No |
| **C7** | 🟢 Optional | `backend/src/app.js:10-15` | Multi-origin CORS for previews | No |

**Exactly 3 new files. Zero modifications to existing application logic.**

---

### G. EXACT DEPLOYMENT PLAN

**Step 0 — Supabase production project**
1. Create the Supabase project; copy the **pooler** and **direct** connection strings.
2. Run `backend/prisma/migrations/*.sql` in order via `npx prisma migrate deploy` (`DIRECT_URL` set). **Do this against a scratch DB first** to confirm the missing `migration_lock.toml` doesn't block `migrate deploy`.
3. Run `docs/supabase_storage_policies.sql` → creates the private `student-id-cards` bucket, sets `file_size_limit`, creates 4 RLS policies.
4. **Auth → Configuration → URL Configuration:** Site URL = `https://<frontend>.vercel.app`; add `https://<frontend>.vercel.app/**` to Redirect URLs.
5. Bootstrap the first admin locally: `SUPER_ADMIN_EMAILS=<your@email>` **or** `npm run create:superadmin -- <email>`.

**Step 1 — Backend Vercel project**
6. New Project → import repo → **Root Directory = `backend`** → Framework = Node.js.
7. Apply **C1, C2, C4** first.
8. Environment variables:
   ```
   NODE_ENV=production
   DATABASE_URL=<pooler, 6543, ?pgbouncer=true&connection_limit=1>
   DIRECT_URL=<direct, 5432>
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<service role key>
   CLIENT_ORIGIN=https://<frontend>.vercel.app
   SUPER_ADMIN_EMAILS=<bootstrap emails>
   RESEND_API_KEY=<...>        # optional
   FROM_EMAIL=<verified domain>
   ALLOWED_EMAIL_DOMAINS=<...> # optional, empty = unrestricted
   ```
   *Do not set `JWT_SECRET` (dead) or `PORT` (ignored).*
9. **Deploy.**
10. **Smoke test #1 — highest priority:** `GET https://<backend>.vercel.app/api/v1/health` → expect `{"success":true,"message":"Backend is healthy"}`. This validates the C2 rewrite path semantics. If it 404s or returns `Route not found`, fall back to the `(req,res) => app(req,res)` handler variant in C2.

**Step 2 — Frontend Vercel project**
11. New Project → import repo → **Root Directory = `frontend`** → Framework = Vite.
12. Apply **C3**.
13. Environment variables (available to the **build**):
    ```
    VITE_SUPABASE_URL=https://<project-ref>.supabase.co
    VITE_SUPABASE_ANON_KEY=<anon key>
    VITE_API_BASE_URL=https://<backend>.vercel.app/api/v1
    ```
14. **Deploy.**

**Step 3 — End-to-end verification**
15. Deep-link test: open `https://<frontend>.vercel.app/dashboard` **directly** in a fresh tab → must render the login redirect, **not** a 404. This is the C3 canary.
16. Sign up → click the Supabase verification email → **must land on `/register`, not a 404.** This is the critical path.
17. Complete registration with an ID card → confirm the object appears in the `student-id-cards` bucket under `{teamId}/{userId}/`.
18. Load `/admin` → verify/reject a member → load the signed URL and confirm the image renders.
19. Test password reset end-to-end.

---

### H. RISKS & WARNINGS

**R1 — 🔴 C2 rewrite semantics are the single unverified assumption.**
Vercel's handling of `rewrites` toward an `api/` function (whether `req.url` preserves the original path) is platform behavior I could not confirm from source. I have chosen `rewrites` over `routes` specifically because rewrites are documented to preserve the request path — but **treat smoke test #10 in the plan as mandatory and blocking.** Mitigation is one line if it fails.

**R2 — 🔴 4.5 MB body cap vs 5 MB upload limit.**
Vercel Serverless Functions cap request bodies at **4.5 MB**. `upload.middleware.js:4` and `docs/supabase_storage_policies.sql:34` both allow **5 MB**. A 4.5–5.0 MB ID card fails at the platform with a raw 413 instead of your friendly message at `upload.middleware.js:95-99`, and the frontend will show a confusing error. **Fix: lower `MAX_FILE_SIZE` to ~4 MB and the bucket `file_size_limit` to match.** If large scans must be supported, use a long-running host for the backend instead.

**R3 — 🟠 Fire-and-forget email may not send on serverless.**
`registration.controller.js:187-193` intentionally does **not** await `sendRegistrationConfirmationEmail`. Vercel may freeze or terminate the function as soon as the response is sent, abandoning the in-flight Resend request. Combined with the broken logger (C6), a failure is **doubly invisible**. Mitigation: `await` the call (it is already `.catch()`-guarded) or accept possible loss — but fix C6 first so at least it is logged.

**R4 — 🟠 In-memory rate limiting is ineffective under serverless.**
`rateLimit.middleware.js:36` uses `req.ip || req.headers['x-forwarded-for'] || ...`. `app.js` never sets `trust proxy`, so on Vercel `req.ip` is always populated (the internal loopback/proxy address) and **the `x-forwarded-for` fallback is unreachable** — every request keys to the same bucket, while each cold start resets the `Map`. `registrationLimiter` (30/15 min) and `uploadLimiter` (20/15 min) are therefore unreliable, and in the worst case all users share one bucket per instance. **Practical impact is low** because Supabase Auth's own rate limit is far stricter and fires first. Fixing it properly requires `app.set('trust proxy', 1)` plus a shared store (Upstash) — **out of scope; do not block deployment on it.**

**R5 — 🟠 Postgres connection exhaustion.**
Covered in C5. Using the `.env.example` direct URL on Vercel will exhaust Supabase connections as concurrency rises. Set the pooler before real traffic.

**R6 — 🟠 Prisma client not generated at build.**
`prisma` is a devDependency; Vercel may prune it, breaking the `@prisma/client` postinstall. Symptom is a cold-start crash: *"`@prisma/client` did not initialize yet."* C4 removes the risk.

**R7 — 🟡 Enum drift may block a superadmin action.**
The live DB's `AppRole` still contains `'MEMBER'` (from `20260927000000`), but `schema.prisma:16-20` does not declare it, while `superadmin.service.js:166` accepts it. Promoting a user to `MEMBER` will throw a Prisma enum validation error. Pre-existing, not deployment-blocking, but it will surface the first time someone uses the superadmin panel.

**R8 — 🟡 Zero observability.**
No structured logging, no error tracking, no health monitoring. `config/logger.js` is a one-line comment, and per R3/R4 some failures are structurally unloggable. On a serverless platform `console.*` is captured in function logs, so implementing C6 is a cheap first step toward debuggability.

**R9 — 🟡 Boot-time env validation is non-fatal.**
`env.js:28-43` + `server.js:5-9` only `console.warn`. A misconfigured production backend **boots successfully and 500s per request.** Verify configuration with smoke test #1 rather than assuming a clean deploy means a working service.

**R10 — 🟢 Supabase default SMTP is rate-limited.**
Auth confirmation emails come from Supabase's built-in SMTP with strict hourly caps, shared across all Supabase projects. For a registration-heavy hackathon this will throttle. **Configure a custom SMTP provider in the Supabase dashboard before launch.**

**R11 — 🟢 `backend/uploads/` is misleading.**
Dead directory (`uploads/*` and `!uploads/.gitkeep` in `backend/.gitignore:6-7`). It implies local persistence that does not exist. Consider deleting it so the next developer does not reintroduce `diskStorage`. **Not blocking.**

**R12 — 🟢 Root `package-lock.json` with no `package.json`.**
`"packages": {}`. Harmless, but the root `server.js` cannot be started via npm, and it is a dev-only static-fallback tool (tries ports 5173/8080/3001/8000). Setting Root Directory on each Vercel project sidesteps this entirely.

---

### I. FILES INSPECTED

**Backend — entry/config (7)**
`backend/package.json` · `backend/.env.example` · `backend/.env` *(names only)* · `backend/.gitignore` · `src/server.js` · `src/app.js` · `src/config/env.js`

**Backend — config services (4)**
`src/config/db.js` · `src/config/supabase.js` · `src/config/logger.js` · `src/services/storage.service.js`

**Backend — middleware (5)**
`src/middlewares/auth.middleware.js` · `upload.middleware.js` · `error.middleware.js` · `rateLimit.middleware.js` · `validate.middleware.js`

**Backend — routes/services (4)**
`src/routes/index.js` · `src/services/email.service.js` · `src/modules/users/user.service.js` · `src/modules/users/user.schema.js`

**Backend — registration (4)**
`registration.routes.js` · `registration.controller.js` · `registration.service.js` · `registration.schema.js`

**Backend — teams (4)**
`team.routes.js` · `team.controller.js` · `team.service.js` · `team.schema.js`

**Backend — admin (3)**
`admin.routes.js` · `admin.controller.js` · `admin.service.js`

**Backend — superadmin (3)**
`superadmin.routes.js` · `superadmin.controller.js` · `superadmin.service.js`

**Backend — placeholders (4)**
`modules/auth/auth.routes.js` · `modules/announcements/announcement.routes.js` · `modules/submissions/submission.routes.js` · *module dirs confirmed empty of implementation*

**Backend — prisma (10)**
`prisma/schema.prisma` · all 8 `migrations/*/migration.sql` · `prisma/migrations/` listing (confirmed no `migration_lock.toml`) · `prisma validate` run *(read-only, no DB contact)*

**Backend — scripts (3)**
`src/scripts/createSuperAdmin.js` · `src/scripts/syncAuthUsers.js` · `src/scripts/promoteAdmin.js`

**Backend — tests (9, listing only)**
`backend/tests/`: `auth` · `admin` · `announcements` · `registration` · `registration.integration` · `teams` · `submissions` · `upload` · `users`

**Frontend (17)**
`frontend/package.json` · `vite.config.js` · `tailwind.config.js` · `index.html` · `.env` *(names only)* · `public/assets/**` (6 files) · `src/main.jsx` · `src/App.jsx` · `src/index.css` · `src/lib/supabase.js` · `src/context/AuthContext.jsx` · `src/pages/index.js` · `RegisterPage.jsx` · `UserDashboard.jsx` · `TeamDashboard.jsx` · `AdminDashboard.jsx` · `SuperAdminDashboard.jsx` · `ResetPasswordPage.jsx` · `LoginPage.jsx` · `AuthPage.jsx` · `NotFoundPage.jsx` · `Navigation.jsx` · `HeroDashboard.jsx` · `SignUpPage.jsx` · `components/**` (barrel + section/layout/common/modals)

**Repo-level (5)**
`server.js` (root, static SPA fallback tool) · `package-lock.json` (root, empty) · `.gitignore` · `README.md` · `docs/README.md` · `docs/supabase_storage_policies.sql` · `docs/supabase_auth_sync_trigger.sql`

**Verified absent (would be required if present)**
`vercel.json` · `api/` · `backend/api/` · `frontend/.env.example` · `frontend/.gitignore` · `.github/workflows/` · `Dockerfile` · `render.yaml` / `railway.json` / `fly.toml` · any `express.static` · any `trust proxy` / `helmet` / `morgan` · any `engines` field

**Git state:** HEAD `57ed61b`, clean working tree. No files created, modified, or deleted during this audit. No packages installed. No migrations or database-changing commands run (`prisma validate` parses the schema locally and does not connect to a database).

---

## Bottom line

**Deploy the frontend to Vercel as-is** — stock Vite SPA, no code changes. **The backend needs 3 new small files, not a rewrite.** The most valuable finding is that the team already solved the hardest serverless problem (filesystem-free uploads) without realizing it, and the most urgent one is the missing SPA rewrite, which would silently break email verification — and with it, registration — on launch day.
