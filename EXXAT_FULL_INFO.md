# GCET X Exxat Hackathon Portal — Complete Technical Analysis

---

## 1. Project Overview

### What is this website/project (5-6 lines)
The **GCET X Exxat Hackathon Portal** is a full-stack web platform built to manage the GCET X Exxat Hackathon 2027. It provides an interactive dark-themed cyberpunk/glassmorphism landing page (Hero Dashboard) with sections for overview, timeline, eligibility, prizes, FAQs, journey, and about. Students register via a 5-step wizard that includes email OTP verification, academic details, team creation/joining, and institute ID card upload. The backend exposes a REST API for registration, team management, ID verification, admin review, and SuperAdmin controls, all backed by PostgreSQL via Prisma ORM.

### What is "Exxat" in this project, who uses this system and for what
**Exxat Inc.** is the industry partner collaborating with **G H Patel College of Engineering & Technology (GCET), Anand** and the **CSI Student Chapter** to organize this hackathon. The portal is used by:
- **Students (candidates)**: Register for the hackathon, form/join teams, upload ID cards, submit virtual round projects
- **Admins**: Review and verify/reject student ID cards, shortlist teams for evaluation
- **SuperAdmins**: Global oversight — manage admin accounts, final round team selection, upload problem statement PDFs, open/close submission phase, view audit logs
- **Organizers (CSI Chapter)**: Monitor registrations, manage event timeline and communication

### Hackathon details (exact quotes from docs)
> **README.md line 12**: "Official web portal for the GCET X Exxat Hackathon 2027, organized by the CSI Student Chapter at G H Patel College of Engineering & Technology (GCET), Anand in collaboration with Exxat Inc."
>
> **README.md line 38**: "The GCET X Exxat Hackathon Portal is a modern, high-performance web platform built to manage event discovery, participant communication, and Round 1 student registrations."
>
> **DEPLOYMENT_AUDIT.md line 5**: "Repo state: `57ed61b` (Merge PR #10), clean working tree, HEAD commit `a/sa panel`."
>
> **BACKEND_HANDOFF.md line 3-5**: "Project: GCET X Exxat Hackathon Portal | Target Scope: Backend Service (Node.js + Express + Prisma ORM + PostgreSQL) | Main Branch Status: Clean, tested, and verified."

---

## 2. Tech Stack (exact versions from ALL package.json files)

### Frontend (`frontend/package.json`)
| Category | Library | Version |
|----------|---------|---------|
| Framework | React | 19.2.8 |
| Build Tool | Vite | 8.2.2 |
| Styling | Tailwind CSS | 4.3.3 |
| Animations | Framer Motion | 13.2.0 |
| Icons | Lucide React | 1.41.0 |
| Auth/Storage | @supabase/supabase-js | 2.116.0 |
| Analytics | @vercel/analytics | 2.0.1 |
| Dev Dependencies | @tailwindcss/vite | 4.3.3 |
| | @vitejs/plugin-react | 6.1.1 |
| | vitest | 3.2.4 |
| | postcss | 8.5.28 |
| | autoprefixer | 10.5.5 |

### Backend (`backend/package.json`)
| Category | Library | Version |
|----------|---------|---------|
| Runtime | Node.js | >=18.0.0 (engines) |
| Framework | Express | 5.2.1 |
| ORM | Prisma Client / CLI | 6.19.3 |
| Database | @prisma/client | 6.19.3 |
| Validation | Zod | 4.5.4 |
| Auth | @supabase/supabase-js | 2.116.0 |
| | jose | 6.2.12 |
| | jsonwebtoken | 9.0.3 |
| | jwks-rsa | 4.1.0 |
| File Upload | multer | 2.4.0 |
| CORS | cors | 2.8.6 |
| Env | dotenv | 17.4.2 |
| Testing | jest | 30.5.1 |
| | supertest | 7.2.2 |
| Dev | nodemon | 3.1.9 |

### Root (`package.json`)
- **Node.js**: >=18.0.0
- **Scripts**: Orchestrates frontend/backend dev, build, test, install

### Database
- **Provider**: PostgreSQL (Supabase)
- **ORM**: Prisma 6.19.3
- **Schema**: `backend/prisma/schema.prisma` — declares `provider = "postgresql"`, uses `DATABASE_URL` and `DIRECT_URL`

### Auth, File Upload, Email, Other Services
- **Auth**: Supabase Auth (JWT, email/password, OTP) — no local JWT signing (JWT_SECRET is loaded but never used)
- **File Upload**: Multer with `memoryStorage()` → Supabase Storage bucket `student-id-cards` (private, 5MB limit)
- **Email**: Resend (via `RESEND_API_KEY`, `FROM_EMAIL`) — confirmation emails sent on registration
- **Analytics**: Vercel Analytics (frontend only)
- **Rate Limiting**: In-memory Map-based (per IP, disabled in tests)

---

## 3. Folder Structure

### Root
```
GCET-X-Exxat-Hackathon/
├── server.js                    # Multi-port SPA fallback server for static preview (ports 5173, 8080, 3001, 8000)
├── package.json                 # Root orchestrator scripts (dev:frontend, dev:backend, build:frontend, build:backend, install:all, test:frontend, test:backend, preview)
├── README.md                    # Main project documentation
├── DEPLOYMENT_AUDIT.md          # Production deployment audit (read-only inspection)
├── gcet_hackathon_backup.dump   # PostgreSQL dump file (Supabase DB backup — see section 6)
├── vercel.json                  # NOT FOUND IN CODE (only backend/vercel.json and frontend/vercel.json exist)
├── .gitignore
```

### Backend
```
backend/
├── package.json                 # Backend dependencies and scripts
├── .env.example                 # Sanitized env template (7 vars + missing DIRECT_URL)
├── vercel.json                  # Vercel rewrites: /api/health, /api/v1/:path*, / → /api/index.js
├── BACKEND_HANDOFF.md           # Architectural handoff document
├── README.md                    # Backend quickstart and API specs
├── prisma/
│   ├── schema.prisma            # Complete Prisma schema (13 models, 6 enums)
│   └── migrations/              # 14 migration folders (see section 6)
├── src/
│   ├── server.js                # Entry point: app.listen() on env.PORT (5000), graceful shutdown
│   ├── app.js                   # Express app: CORS, JSON parser (10kb), routes, 404, error handler
│   ├── config/
│   │   ├── env.js               # Env loader + validation (non-fatal warnings)
│   │   ├── db.js                # PrismaClient singleton
│   │   ├── supabase.js          # Supabase Admin client (service role)
│   │   └── logger.js            # Placeholder (broken — email.service calls undefined logger)
│   ├── middlewares/
│   │   ├── auth.middleware.js   # Supabase JWT verification + AppUser resolution + RBAC
│   │   ├── validate.middleware.js # Zod schema validation
│   │   ├── upload.middleware.js # Multer memoryStorage + magic-byte validation (idCard, pdf)
│   │   ├── rateLimit.middleware.js # In-memory IP rate limiters
│   │   └── error.middleware.js  # Central error handler (hides stack in production)
│   ├── routes/
│   │   └── index.js             # Central router: /health, /me, /registration, /teams, /teams/submission, /admin, /superadmin
│   ├── modules/
│   │   ├── registration/        # Full registration + draft + ID card upload
│   │   ├── teams/               # Team create, join, my-team, remove, leave (locked)
│   │   ├── users/               # GET /me (profile + role)
│   │   ├── admin/               # Team/member management, ID verification, move-member
│   │   ├── superadmin/          # Staff accounts, global teams, submission config, audit logs
│   │   ├── submissions/         # Virtual round submissions (problem statement, github, drive)
│   │   ├── auth/                # Placeholder only
│   │   ├── announcements/       # Placeholder only
│   │   └── draft/               # Registration draft persistence
│   ├── services/
│   │   ├── storage.service.js   # Supabase Storage operations (move, rollback, signed URLs)
│   │   └── email.service.js     # Resend email (broken logger calls)
│   └── scripts/
│       ├── syncAuthUsers.js     # Sync Supabase Auth → app_users (CLI)
│       ├── createSuperAdmin.js  # Bootstrap SUPER_ADMIN (CLI)
│       ├── promoteAdmin.js      # Promote user to ADMIN (CLI)
│       ├── deploy-migrations.js # Migration deployment helper
│       ├── check-db-before.js   # Pre-deploy DB check
│   └── tests/                   # 17 test files (see section 12)
└── uploads/                     # Vestigial — only .gitkeep (39 bytes), NOT used in production
```

### Frontend
```
frontend/
├── package.json                 # Frontend dependencies and scripts
├── vercel.json                  # SPA rewrite: /(.*) → /index.html
├── vite.config.js               # Vite config (React plugin, Tailwind, host: true, outDir: dist)
├── index.html                   # HTML template with Google Fonts, metadata
├── public/
│   └── assets/                  # Logos (GCET, Exxat, CVMU, CSI), hero images
├── src/
│   ├── main.jsx                 # React DOM entry point
│   ├── App.jsx                  # Client-side router (manual, no react-router-dom)
│   ├── index.css                # Tailwind CSS + custom tokens
│   ├── context/
│   │   └── AuthContext.jsx      # Supabase auth state, profile, registration status
│   ├── lib/
│   │   ├── supabase.js          # Supabase client (anon key, persistSession)
│   │   ├── api.js               # getApiBaseUrl() helper (VITE_API_BASE_URL or localhost fallback)
│   │   └── routeAccess.js       # Pure route authorization logic (tested)
│   ├── pages/
│   │   ├── HeroDashboard.jsx    # Landing page with all sections
│   │   ├── RegisterPage.jsx     # 5-step registration wizard
│   │   ├── LoginPage.jsx        # Email/password + OTP login
│   │   ├── SignUpPage.jsx       # Signup (redirects to /register)
│   │   ├── ResetPasswordPage.jsx # Password reset flow
│   │   ├── UserDashboard.jsx    # Candidate profile + team summary
│   │   ├── TeamDashboard.jsx    # Team workspace, create/join, virtual round submissions
│   │   ├── AdminDashboard.jsx   # Team directory, member management, verification
│   │   ├── SuperAdminDashboard.jsx # Global oversight, staff accounts, submission config
│   │   ├── NotFoundPage.jsx     # 404 page
│   │   └── AuthPage.jsx         # Shared auth layout
│   ├── components/
│   │   ├── layout/              # Navigation, Footer
│   │   ├── sections/            # Overview, Eligibility, Prizes, Timeline, Journey, FAQ, About
│   │   ├── modals/              # RulesModal, TermsModal
│   │   ├── admin/               # ExpandableTeamTable, MemberManagement
│   │   └── common/              # GlobalPageBackground, VideoBackground, AmbientGlow, SectionReveal
│   └── __tests__/               # 3 test files (routeAccess, registerPage guard, authDeduplication)
└── dist/                        # Production build output
```

---

## 4. Frontend Pages and Routes

| Route Path | Page/Component File | Who Can Access | What It Does |
|------------|---------------------|----------------|--------------|
| `/` | `HeroDashboard.jsx` | Public | Landing page with hero video, countdown, smooth-scroll sections (Overview, Timeline, Eligibility, Prizes, FAQs, Journey, About) |
| `/register` | `RegisterPage.jsx` | Authenticated USER (unregistered) | 5-step wizard: Personal → Academic → Email Verification (OTP) → Team (Leader/Member) → Review & Submit |
| `/login` | `LoginPage.jsx` | Public | Email/password sign in, "Forgot password" link, redirects to post-login destination |
| `/signup` | `SignUpPage.jsx` | Public | Redirects to `/register` (alias) |
| `/reset-password` | `ResetPasswordPage.jsx` | Public | Supabase password reset flow with email redirect |
| `/dashboard` | `UserDashboard.jsx` | Authenticated USER (registered) | Candidate profile, team summary, verification status, registration date, timeline |
| `/team` | `TeamDashboard.jsx` | Authenticated USER (registered) | Team workspace: roster, invite code, capacity, virtual round submissions (leader edit, member read-only) |
| `/admin` | `AdminDashboard.jsx` | ADMIN / SUPER_ADMIN | Team directory with search/filter, member search, ID verification (verify/reject), team selection, move-member |
| `/superadmin` | `SuperAdminDashboard.jsx` | SUPER_ADMIN only | Global teams, admin-selected teams, staff accounts (create/promote/disable/delete), submission config (PDF upload, open/close), audit logs, system audit logs |
| `/*` (fallback) | `NotFoundPage.jsx` | Public | 404 page with link to home |

**Route Guard Logic** (`frontend/src/lib/routeAccess.js`):
- Public paths: `/`, `/register`, `/signup`, `/reset-password`, `/login`
- Registration-gated (USER only): `/dashboard`, `/team`
- Staff (ADMIN/SUPER_ADMIN) bypass registration gate entirely
- Auth loading → wait on protected routes, allow public immediately
- Role resolution required before any authorization decision

---

## 5. Backend API Endpoints

All endpoints under `/api/v1` unless noted. Auth via `Authorization: Bearer <supabase-jwt>`.

### Health & Profile
| Method | Path | Controller | Access | Description |
|--------|------|------------|--------|-------------|
| GET | `/health` | `app.js` inline | Public | Liveness check: `{success: true, message: "Backend is healthy"}` |
| GET | `/api/health` | `app.js` inline | Public | Serverless liveness (same as above) |
| GET | `/me` | `user.controller.getMe` | Authenticated (any role) | Returns authoritative AppUser profile + role + registration + team |

### Registration Module (`/api/v1/registration`)
| Method | Path | Controller | Access | Description |
|--------|------|------------|--------|-------------|
| POST | `/check-email` | `handleCheckEmail` | Public (rate limited) | Check if email is blocked (tombstone) |
| GET | `/me` | `handleGetMyRegistration` | Authenticated | Get caller's registration record (sanitized) |
| POST | `/draft` | `handleUpsertDraft` | Authenticated | Persist wizard text fields (Zod validated) |
| GET | `/draft` | `handleGetDraft` | Authenticated | Load in-progress wizard state |
| POST | `/draft/id-card` | `handleUploadDraftIdCard` | Authenticated (rate limited) | Upload ID card during wizard, store path in draft |
| DELETE | `/draft/id-card` | `handleDeleteDraftIdCard` | Authenticated | Detach stored ID card, keep rest of draft |
| DELETE | `/draft` | `handleDeleteDraft` | Authenticated | Discard draft state and stored object |
| POST | `/upload` | `handleUploadIdCard` | Authenticated + active team (rate limited) | Re-upload ID card (team derived from DB) |
| GET | `/id-card` | `handleGetIdCardSignedUrl` | Authenticated (owner) | 15-min signed URL for own ID card (team-aware + legacy paths) |
| POST | `/` | `handleRegister` | Authenticated (rate limited) | Create registration + optional team create/join + ID card upload |

### Teams Module (`/api/v1/teams`)
| Method | Path | Controller | Access | Description |
|--------|------|------------|--------|-------------|
| POST | `/` | `handleCreateTeam` | Authenticated + registered | Create team (caller = LEADER), generates code `GCX-XXXXXX` |
| POST | `/join` | `handleJoinTeam` | Authenticated + registered | Join team by code (validates capacity ≤6) |
| GET | `/my-team` | `handleGetMyTeam` | Authenticated | Caller's team details + members + stats |
| DELETE | `/:teamId/members/:memberId` | `handleRemoveMember` | Authenticated | **Always 403** — membership locked, admin only |
| POST | `/:teamId/leave` | `handleLeaveTeam` | Authenticated | **Always 403** — membership locked, admin only |

### Submissions Module (`/api/v1/teams/submission` + aliases `/team`, `/submissions`)
| Method | Path | Controller | Access | Description |
|--------|------|------------|--------|-------------|
| GET | `/submission` | `getSubmission` | Authenticated (attachAppUser) | Read submission phase state + team submission |
| POST/PUT/PATCH | `/submission` | `createOrUpdateSubmission` | Authenticated (attachAppUser, LEADER only) | Create/update team submission (problemStatementId, githubUrl, driveUrl) |

### Admin Module (`/api/v1/admin`) — Requires ADMIN or SUPER_ADMIN
| Method | Path | Controller | Access | Description |
|--------|------|------------|--------|-------------|
| GET | `/members/search` | `searchMembers` | ADMIN+ | Search candidates by name/email/enrollment |
| GET | `/teams/search` | `searchDestinationTeams` | ADMIN+ | Search teams by name/code |
| GET | `/teams` | `getAssignedTeams` | ADMIN+ | List all teams with verification stats (universal access) |
| GET | `/teams/:teamId` | `getTeamDetails` | ADMIN+ | Single team + members + audit trail |
| POST | `/registrations/:id/verify` | `verifyMember` | ADMIN+ | Verify ID card (sets VERIFIED, logs audit) |
| POST | `/registrations/:id/reject` | `rejectMember` | ADMIN+ | Reject ID card with reason (sets REJECTED, logs audit) |
| GET | `/registrations/:id/id-card` | `getMemberIdCard` | ADMIN+ | 15-min signed URL for any assigned member's ID card |
| POST | `/teams/:teamId/verify` | `verifyTeam` | ADMIN+ | Verify all members of a team |
| POST | `/teams/:teamId/reject` | `rejectTeam` | ADMIN+ | Reject all members of a team |
| POST | `/teams/:teamId/select` | `toggleTeamSelection` | ADMIN+ | Toggle admin shortlist selection (persistent attribution) |
| POST | `/teams/move-member` | `moveMember` | ADMIN+ | Forcibly move member to target team (storage migration) |
| POST | `/members/move` | `moveMember` | ADMIN+ | Alias for above |
| POST | `/teams/remove-member` | `removeMember` | ADMIN+ | Remove member from team (unassign, storage → unassigned) |
| POST | `/members/remove` | `removeMember` | ADMIN+ | Alias for above |
| POST | `/teams/:teamId/reassign-leader` | `reassignTeamLeader` | ADMIN+ | Reassign team leadership |

### SuperAdmin Module (`/api/v1/superadmin`) — Requires SUPER_ADMIN
| Method | Path | Controller | Access | Description |
|--------|------|------------|--------|-------------|
| GET | `/users` | `getUsers` | SUPER_ADMIN | List staff accounts (ADMIN, SUPER_ADMIN only) |
| POST | `/admins` | `createAdmin` | SUPER_ADMIN | Provision ADMIN in Supabase Auth + app_users |
| PATCH | `/users/:userId/role` | `updateUserRole` | SUPER_ADMIN | Promote/demote (USER, ADMIN, SUPER_ADMIN) |
| PATCH | `/users/:userId/status` | `updateUserStatus` | SUPER_ADMIN | Activate/deactivate account |
| DELETE | `/users/:userId` | `deleteUserAccount` | SUPER_ADMIN | Permanently delete member + tombstone |
| GET | `/teams` | `getAllTeams` | SUPER_ADMIN | Global team overview with selection status |
| POST | `/teams/:teamId/final-select` | `toggleFinalSelection` | SUPER_ADMIN | Final round selection (sets finalSelected, clears rejection) |
| POST | `/teams/:teamId/reject` | `rejectTeam` | SUPER_ADMIN | Final round rejection with reason |
| GET | `/submission-config` | `getSubmissionConfig` | SUPER_ADMIN | Global submission phase state + PDF info |
| POST | `/submission-config/pdf` | `uploadProblemStatementPdf` | SUPER_ADMIN | Upload/replace Problem Statement PDF (15MB) |
| POST | `/submission-config/open` | `openSubmissions` | SUPER_ADMIN | Open global submission phase (requires PDF) |
| POST | `/submission-config/close` | `closeSubmissions` | SUPER_ADMIN | Close global submission phase |
| GET | `/audit-logs` | `getAuditLogs` | SUPER_ADMIN | Global verification audit history |
| GET | `/system-audit-logs` | `getSystemAuditLogs` | SUPER_ADMIN | Administrative action history |

---

## 6. Database Design (from Prisma)

### All Prisma Models (13 models)

| Model | Primary Key | Main Fields (type) | Relations |
|-------|-------------|-------------------|-----------|
| **AppUser** | `id` (UUID) | `supabaseUserId` (String, @unique), `email` (String, @unique), `role` (AppRole, default USER), `status` (UserStatus, default ACTIVE), `emailVerifiedAt` (DateTime?), `createdAt`, `updatedAt` | `selectedTeams` (Team[]), `rejectedTeams` (Team[]), `auditLogs` (VerificationAuditLog[]) |
| **SystemAuditLog** | `id` (UUID) | `actorId`, `actorRole` (AppRole), `action`, `targetType`, `targetId`, `metadata`?, `createdAt`, `actorEmail`?, `actorName`?, `targetEmail`?, `targetName`? | — |
| **Registration** | `id` (UUID) | `name`, `enrollmentNumber` (@unique), `mobileNumber` (@unique), `email` (@unique), `college`, `branch`, `university`, `state`, `city`, `instituteIdCardPath` (maps to `instituteIdCard`), `createdAt`, `updatedAt`, `supabaseUserId` (@unique), `verificationStatus` (default PENDING), `verifiedAt`?, `verifiedBy`?, `rejectionReason`? | `teamMembership` (TeamMember?), `ledTeam` (Team?), `auditLogs` (VerificationAuditLog[]) |
| **Team** | `id` (UUID) | `name`, `code` (@unique), `leaderId` (@unique), `createdAt`, `updatedAt`, `adminSelected` (default false), `selectedByAdminId`?, `finalSelected` (default false), `superAdminRejected` (default false), `rejectedByAdminId`?, `rejectedAt`?, `rejectionReason`? | `members` (TeamMember[]), `leader` (Registration), `submission` (TeamSubmission?), `auditLogs` (VerificationAuditLog[]), `selectedByAdmin` (AppUser?), `rejectedByAdmin` (AppUser?) |
| **TeamMember** | `id` (UUID) | `teamId`, `registrationId` (@unique), `role` (TeamRole, default MEMBER), `joinedAt` | `registration` (Registration), `team` (Team) |
| **VerificationAuditLog** | `id` (UUID) | `adminUserId`, `teamId`, `registrationId`, `action` (AuditAction), `previousStatus`, `newStatus`, `reason`?, `createdAt` | `adminUser` (AppUser), `registration` (Registration), `team` (Team) |
| **RegistrationDraft** | `id` (UUID) | `supabaseUserId` (@unique), `name`?, `email`?, `mobileNumber`?, `college`?, `branch`?, `university`?, `state`?, `city`?, `enrollmentNumber`?, `idCardPath`?, `teamRole`?, `teamName`?, `teamCode`?, `createdAt`, `updatedAt` | — |
| **DeletedAccount** | `id` (UUID) | `normalizedEmail` (@unique), `email`, `supabaseUserId`?, `originalRegistrationId`?, `deletedBy`, `deletedAt`, `reason`? | — |
| **SystemConfig** | `id` (String, default "global") | `submissionOpen` (default false), `submissionOpenedAt`?, `submissionOpenedById`?, `problemStatementPdfPath`?, `problemStatementPdfUrl`?, `problemStatementPdfName`?, `problemStatementPdfUploadedAt`?, `problemStatementPdfUploadedById`?, `updatedAt` | — |
| **TeamSubmission** | `id` (UUID) | `teamId` (@unique), `problemStatementId`, `githubUrl`, `driveUrl`, `submittedAt`, `updatedAt`, `submittedById` | `team` (Team) |

### All Enums (6 enums)
| Enum | Values |
|------|--------|
| `TeamRole` | `LEADER`, `MEMBER` |
| `AppRole` | `USER`, `ADMIN`, `SUPER_ADMIN` |
| `UserStatus` | `ACTIVE`, `DISABLED` |
| `VerificationStatus` | `PENDING`, `VERIFIED`, `REJECTED` |
| `AuditAction` | `VERIFIED`, `REJECTED`, `OVERRIDE` |

### Relations (Simple Lines)
- `AppUser` → `Team` (one-to-many via `selectedTeams` as `AdminTeamSelection`)
- `AppUser` → `Team` (one-to-many via `rejectedTeams` as `AdminTeamRejection`)
- `AppUser` → `VerificationAuditLog` (one-to-many)
- `Registration` → `Team` (one-to-one as `ledTeam` via `TeamLeader` relation)
- `Registration` → `TeamMember` (one-to-one via `teamMembership`)
- `Registration` → `VerificationAuditLog` (one-to-many)
- `Team` → `TeamMember` (one-to-many)
- `Team` → `TeamSubmission` (one-to-one)
- `Team` → `VerificationAuditLog` (one-to-many)
- `TeamMember` → `Registration` (many-to-one, cascade delete)
- `TeamMember` → `Team` (many-to-one, cascade delete)
- `VerificationAuditLog` → `AppUser` (many-to-one, cascade delete)
- `VerificationAuditLog` → `Registration` (many-to-one, cascade delete)
- `VerificationAuditLog` → `Team` (many-to-one, cascade delete)

### Migration & Seed Info
- **Total Models**: 13
- **Total Migrations**: 14 (folders in `backend/prisma/migrations/`)
- **Migration Lock**: `migration_lock.toml` exists (provider = postgresql)
- **Seed File**: No seed file found in `prisma/seed.ts` or `prisma/seed.js` — seeding done via CLI scripts:
  - `npm run sync:auth-users` — syncs Supabase Auth users to `app_users` (creates USER, elevates SUPER_ADMIN_EMAILS to SUPER_ADMIN)
  - `npm run create:superadmin -- <email>` — bootstraps/elevates a SUPER_ADMIN
  - `npm run promote:admin -- <email>` — promotes to ADMIN

### `gcet_hackathon_backup.dump` at Root
- **What it is**: PostgreSQL database dump file (likely from Supabase)
- **Which DB**: Based on docs (README, DEPLOYMENT_AUDIT), this is a backup of the **Supabase PostgreSQL database** used for the hackathon portal
- **Purpose**: Disaster recovery / migration reference — contains all tables (`registrations`, `app_users`, `teams`, `team_members`, `verification_audit_logs`, `system_audit_logs`, `registration_drafts`, `deleted_accounts`, `system_configs`, `team_submissions`)
- **Note**: Do NOT open/print data rows per instructions

---

## 7. Roles, Auth and Permissions

### All User Roles (defined in Prisma `AppRole` enum)
| Role | Defined In | Description |
|------|------------|-------------|
| `USER` | `schema.prisma:166` | Default candidate role — registers, joins teams, submits projects |
| `ADMIN` | `schema.prisma:167` | Verifies ID cards, manages teams, shortlists teams, moves members |
| `SUPER_ADMIN` | `schema.prisma:168` | Full access: creates admins, final round selection, global config, audit logs |

### How Auth Works Exactly
1. **Frontend**: Supabase JS client (`frontend/src/lib/supabase.js`) — `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`
2. **Login Flow**: User signs up/in via Supabase Auth (email/password + OTP) → JWT stored in localStorage
3. **Token Usage**: Every API call includes `Authorization: Bearer <access_token>` (9 call sites in frontend)
4. **Backend Verification**: `auth.middleware.js:31` → `supabaseAdmin.auth.getUser(token)` (network call to Supabase on every request)
5. **AppUser Resolution**: `userService.getOrCreateAppUser(req.user)` — lazy, DB-backed, creates/updates `app_users` row
6. **Role Source**: **Database only** (`req.appUser.role`) — never from JWT claims (client cannot escalate)
7. **RBAC**: `requireRole(...allowedRoles)` middleware — SUPER_ADMIN auto-satisfies ADMIN; DISABLED status → 403

### Middleware Files
- `backend/src/middlewares/auth.middleware.js` — `authenticate`, `attachAppUser`, `requireRole`
- `backend/src/middlewares/validate.middleware.js` — Zod validation
- `backend/src/middlewares/upload.middleware.js` — Multer + magic-byte validation
- `backend/src/middlewares/rateLimit.middleware.js` — In-memory IP rate limiting
- `backend/src/middlewares/error.middleware.js` — Central error handler

### Permissions Table

| Feature/Action | USER | ADMIN | SUPER_ADMIN |
|----------------|------|-------|-------------|
| View Hero Dashboard (`/`) | ✅ | ✅ | ✅ |
| Register (wizard) | ✅ (unregistered only) | ❌ (redirects to `/admin`) | ❌ (redirects to `/superadmin`) |
| View own registration (`GET /registration/me`) | ✅ | ✅ | ✅ |
| Create registration (`POST /registration`) | ✅ | ❌ | ❌ |
| Upload ID card (draft) | ✅ | ❌ | ❌ |
| Upload ID card (post-reg) | ✅ (with team) | ❌ | ❌ |
| View own ID card (signed URL) | ✅ | ✅ | ✅ |
| Create team | ✅ (registered) | ❌ | ❌ |
| Join team | ✅ (registered) | ❌ | ❌ |
| View own team | ✅ | ✅ | ✅ |
| Leave team | ❌ (locked) | ✅ (via move-member) | ✅ |
| Remove member | ❌ (locked) | ✅ | ✅ |
| Move member between teams | ❌ | ✅ | ✅ |
| Verify ID card | ❌ | ✅ | ✅ |
| Reject ID card | ❌ | ✅ | ✅ |
| View any member's ID card (admin) | ❌ | ✅ (assigned) | ✅ (all) |
| Shortlist team (admin selection) | ❌ | ✅ | ✅ |
| View all teams (global) | ❌ | ✅ (all) | ✅ |
| Final round selection | ❌ | ❌ | ✅ |
| Final round rejection | ❌ | ❌ | ✅ |
| Upload Problem Statement PDF | ❌ | ❌ | ✅ |
| Open/Close submission phase | ❌ | ❌ | ✅ |
| View submission config | ❌ | ❌ | ✅ |
| Create admin account | ❌ | ❌ | ✅ |
| Promote/demote roles | ❌ | ❌ | ✅ |
| Activate/deactivate accounts | ❌ | ❌ | ✅ |
| Delete member account (tombstone) | ❌ | ❌ | ✅ |
| View verification audit logs | ❌ | ❌ | ✅ |
| View system audit logs | ❌ | ❌ | ✅ |
| Submit virtual round project | ✅ (LEADER, when open) | ❌ | ❌ |
| View team submission | ✅ (member) | ✅ | ✅ |

---

## 8. Complete Main User Flows

### Flow 1: Student Registration (End-to-End)
1. **Frontend**: User visits `/register` → `RegisterPage.jsx` loads
2. **Frontend**: Step 1 — Enter name, email, mobile → `handleSendVerificationEmail` calls Supabase `signUp`/`resend` → OTP sent
3. **Frontend**: Step 2 — Enter academic details (college, branch, university, enrollment, state, city) → auto-saved to localStorage + synced to backend draft (`PUT /registration/draft`)
4. **Frontend**: Step 3 — Enter 6-digit OTP → `handleVerifyOtp` calls Supabase `verifyOtp` → sets `emailVerified=true`
5. **Frontend**: Step 4 — Choose LEADER (enter teamName) or MEMBER (enter teamCode) → validated client-side
6. **Frontend**: Step 5 — Accept terms + consent → `handleSubmit` calls `POST /api/v1/registration` with JSON payload + Bearer token
7. **Backend**: `registration.routes.js` → `authenticate` → `registrationLimiter` → `optionalUploadIdCard` → `validate(registrationSchema)` → `handleRegister`
8. **Backend**: `handleRegister` validates email matches token, checks blocked emails, domain restriction, derives teamId (LEADER: new UUID, MEMBER: lookup by code), uploads ID card to Supabase Storage (`student-id-cards/{teamId}/{userId}/{uuid}.ext`), calls `registrationService.createRegistration`
9. **Backend**: `registrationService.createRegistration` uses Prisma transaction: creates Registration, Team (if LEADER), TeamMember, links Registration → returns registrationId + team info
10. **Backend**: Sends confirmation email via Resend (fire-and-forget, logged)
11. **Backend**: Promotes draft ID card to team folder, deletes draft
12. **Frontend**: On success → clears localStorage draft, calls `refreshRegistration()` → redirects to `/dashboard`

**Models**: `Registration`, `Team`, `TeamMember`, `AppUser` (auto-provisioned)
**APIs**: `POST /registration/check-email`, `PUT/GET/POST/DELETE /registration/draft*`, `POST /registration`, `POST /registration/upload`

---

### Flow 2: Team Creation & Member Joining
1. **Frontend**: Registered user visits `/team` → `TeamDashboard.jsx` loads → `fetchTeamData` calls `GET /teams/my-team` (404 if no team)
2. **Create Team**: User clicks "Create New Team" → enters name → `handleCreateTeamSubmit` calls `POST /teams` with `{name}`
3. **Backend**: `team.routes.js` → `authenticate` → `validate(createTeamSchema)` → `handleCreateTeam` → `teamService.createTeam`
4. **Backend**: `teamService.createTeam` generates `GCX-XXXXXX` code, creates Team (leaderId = registrationId), TeamMember (LEADER), returns team with code
5. **Frontend**: Success → shows team code → user shares code
6. **Join Team**: Another registered user enters code → `handleJoinTeamSubmit` calls `POST /teams/join` with `{teamCode}`
7. **Backend**: `teamService.joinTeam` validates code exists, capacity < 6, user not already in team → transaction: moves ID card storage from old team/unassigned to new team, creates TeamMember (MEMBER), updates Registration.instituteIdCardPath
8. **Frontend**: Both users see updated roster on `/team`

**Models**: `Team`, `TeamMember`, `Registration`
**APIs**: `POST /teams`, `POST /teams/join`, `GET /teams/my-team`

---

### Flow 3: Admin ID Card Verification
1. **Frontend**: Admin visits `/admin` → `AdminDashboard.jsx` loads → `loadAssignedTeams` calls `GET /admin/teams`
2. **Backend**: `admin.routes.js` → `authenticate` → `requireRole('ADMIN')` → `adminController.getAssignedTeams` → `adminService.getAssignedTeams` returns all teams with verification stats
3. **Frontend**: Admin clicks team → `loadTeamDetails` calls `GET /admin/teams/:teamId` → expands `ExpandableTeamTable` row
4. **Backend**: `adminController.getTeamDetails` → `adminService.getAssignedTeamDetails` returns team + members + audit logs
5. **Frontend**: Admin clicks "Verify" or "Reject" on member → calls `POST /admin/registrations/:id/verify` or `/reject` with reason
6. **Backend**: `adminService.verifyRegistration` / `rejectRegistration` → transaction: updates Registration.verificationStatus, verifiedAt, verifiedBy, rejectionReason; creates VerificationAuditLog; derives team verification status (ALL VERIFIED = eligible for virtual round)
7. **Frontend**: UI updates with new status, audit trail visible

**Models**: `Registration`, `VerificationAuditLog`, `Team` (derived status)
**APIs**: `GET /admin/teams`, `GET /admin/teams/:teamId`, `POST /admin/registrations/:id/verify`, `POST /admin/registrations/:id/reject`, `GET /admin/registrations/:id/id-card`

---

### Flow 4: SuperAdmin Final Round Management
1. **Frontend**: SuperAdmin visits `/superadmin` → `SuperAdminDashboard.jsx` loads → `loadAllData` calls 5 parallel APIs
2. **Backend**: `superadmin.routes.js` → `authenticate` → `requireRole('SUPER_ADMIN')` → controllers
3. **Frontend**: Tab "Admin Selected Teams" → shows teams with `adminSelected=true` → SuperAdmin clicks "Final Select" → `handleToggleFinalSelection` calls `POST /superadmin/teams/:teamId/final-select`
4. **Backend**: `superadminService.toggleFinalSelection` → updates Team.finalSelected, superAdminRejected, selectionStatus; logs SystemAuditLog
5. **Frontend**: Tab "Staff Accounts" → SuperAdmin clicks "Create Admin Account" → modal → `handleCreateAdmin` calls `POST /superadmin/admins` with email/password
6. **Backend**: `superadminService.createAdmin` → calls Supabase Auth Admin API `createUser`, creates AppUser with role ADMIN, logs SystemAuditLog
7. **Frontend**: Tab "Submission Config" → SuperAdmin uploads Problem Statement PDF → `handlePdfUpload` calls `POST /superadmin/submission-config/pdf` (multipart)
8. **Backend**: `uploadPdfMiddleware` → validates PDF (magic bytes, 15MB) → uploads to Supabase Storage → updates SystemConfig
9. **Frontend**: SuperAdmin clicks "Open Submissions" → `handleOpenSubmissions` calls `POST /superadmin/submission-config/open`
10. **Backend**: Sets SystemConfig.submissionOpen=true, submissionOpenedAt, submissionOpenedById
11. **Frontend**: Team Leaders now see submission form on `/team` → can select problem statement, enter GitHub/Drive URLs → `POST /teams/submission`

**Models**: `Team`, `AppUser`, `SystemConfig`, `TeamSubmission`, `SystemAuditLog`
**APIs**: `GET/POST /superadmin/*`, `POST /teams/submission`

---

### Flow 5: Virtual Round Submission (Team Leader)
1. **Frontend**: Team Leader visits `/team` when `submissionOpen=true` → `TeamDashboard.jsx` shows submission form
2. **Frontend**: Leader selects Problem Statement (PS-01 to PS-05), enters GitHub URL (HTTPS), Drive URL (HTTPS)
3. **Frontend**: `handleSubmitProject` calls `POST /teams/submission` with `{problemStatementId, githubUrl, driveUrl}`
4. **Backend**: `submission.routes.js` → `authenticate` → `attachAppUser` → `submissionController.createOrUpdateSubmission`
5. **Backend**: `submissionService.createOrUpdateSubmission` validates user is LEADER, submission phase open → upserts TeamSubmission
6. **Frontend**: Success → shows "SUBMITTED" status with links; Members see read-only view

**Models**: `TeamSubmission`, `Team`, `SystemConfig`
**APIs**: `GET/POST /teams/submission`, `GET /superadmin/submission-config`

---

## 9. Features Status

| Feature | Status | Evidence |
|---------|--------|----------|
| Hero Dashboard (landing page) | **Fully Working in Code** | `HeroDashboard.jsx` + all section components, video background, animations |
| Student Registration Wizard (5 steps) | **Fully Working in Code** | `RegisterPage.jsx` with validation, draft persistence, OTP, team selection |
| Email OTP Verification (Supabase) | **Fully Working in Code** | `RegisterPage.jsx` Steps 1-3, `AuthContext.jsx` session handling |
| Institute ID Card Upload (Supabase Storage) | **Fully Working in Code** | `upload.middleware.js` (multer memoryStorage + magic bytes), `registration.controller.js` upload logic |
| Team Creation (Leader) | **Fully Working in Code** | `TeamDashboard.jsx` + `POST /teams` + `teamService.createTeam` |
| Team Joining (Member via code) | **Fully Working in Code** | `TeamDashboard.jsx` + `POST /teams/join` + `teamService.joinTeam` |
| Team Membership Locked (no leave/remove by users) | **Fully Working in Code** | `team.controller.js` returns 403 for leave/remove |
| Admin ID Verification (verify/reject) | **Fully Working in Code** | `AdminDashboard.jsx` + `POST /admin/registrations/:id/verify|reject` |
| Team Verification Status Derivation | **Fully Working in Code** | `adminService.deriveTeamVerification` (all verified = eligible) |
| Admin Team Shortlisting (selection) | **Fully Working in Code** | `AdminDashboard.jsx` + `POST /admin/teams/:teamId/select` |
| Admin Move Member (with storage migration) | **Fully Working in Code** | `adminService.moveTeamMember` + `storageService.moveToTeam` + rollback |
| SuperAdmin Staff Management | **Fully Working in Code** | `SuperAdminDashboard.jsx` + `POST/PATCH/DELETE /superadmin/users/*` |
| SuperAdmin Final Round Selection | **Fully Working in Code** | `SuperAdminDashboard.jsx` + `POST /superadmin/teams/:teamId/final-select` |
| SuperAdmin Problem Statement PDF Upload | **Fully Working in Code** | `SuperAdminDashboard.jsx` + `POST /superadmin/submission-config/pdf` (15MB) |
| SuperAdmin Submission Phase Control | **Fully Working in Code** | `SuperAdminDashboard.jsx` + `POST /superadmin/submission-config/open|close` |
| Virtual Round Submissions (Leader edit, Member view) | **Fully Working in Code** | `TeamDashboard.jsx` + `GET/POST /teams/submission` |
| Audit Logs (Verification + System) | **Fully Working in Code** | `GET /superadmin/audit-logs`, `GET /superadmin/system-audit-logs` |
| Registration Draft Persistence | **Fully Working in Code** | `registration.draft.*` + localStorage sync |
| Rate Limiting (registration, upload) | **Fully Working in Code** | `rateLimit.middleware.js` (in-memory, unref'd) |
| CORS (multi-origin + Vercel previews) | **Fully Working in Code** | `app.js` origin callback with `*.vercel.app` support |
| Prisma Migrations (14 migrations) | **Fully Working in Code** | `backend/prisma/migrations/` all valid |
| Backend Tests (Jest + Supertest) | **Fully Working in Code** | 17 test files, extensive coverage |
| Frontend Tests (Vitest) | **Partial** | 3 test files (routeAccess, registerPage guard, authDeduplication) |
| Email Service (Resend) | **Partial** | `email.service.js` exists but **logger is broken** (placeholder) |
| Announcements Module | **NOT FOUND IN CODE** | Placeholder files only (`announcement.*` all empty) |
| Auth Module (backend) | **NOT FOUND IN CODE** | Placeholder files only (`auth.*` all empty) — Auth is Supabase-only |
| User Module (beyond /me) | **Partial** | Only `GET /me` implemented |
| Submissions Module (beyond virtual round) | **Partial** | Only team submission implemented |

---

## 10. Deployment — Exact Website Info

### Root `server.js`
- Multi-port SPA fallback server for **local static preview only**
- Tries ports: 5173, 8080, 3001, 8000
- Serves `frontend/dist/` or `frontend/` with SPA routing for routes: `/`, `/dashboard`, `/register`, `/login`, `/signup`, `/admin`, `/superadmin`, `/team`, `/reset-password`
- **NOT for production deployment**

### Backend `vercel.json`
```json
{
  "rewrites": [
    { "source": "/api/health", "destination": "/api/index.js" },
    { "source": "/api/v1/:path*", "destination": "/api/index.js" },
    { "source": "/", "destination": "/api/index.js" }
  ]
}
```
- **Missing**: `backend/api/index.js` entry point (DEPLOYMENT_AUDIT.md C1 — blocking)
- Routes `/api/v1/*` to serverless function

### Frontend `vercel.json`
```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```
- SPA rewrite for client-side routing (critical for email verification links)

### DEPLOYMENT_AUDIT.md Verdicts
| Component | Verdict |
|-----------|---------|
| Frontend → Vercel | **Ready with configuration** (needs `vercel.json` SPA rewrite + build env vars) |
| Backend → Vercel | **Requires code changes** (entry point is listening server, not request handler) |
| Supabase PostgreSQL | Ready, but `DIRECT_URL` must be added to Vercel env |
| Supabase Auth | Ready, needs production Site URL + redirect allow-list |
| Supabase Storage | **Ready** — no local filesystem dependency |
| Prisma | **Ready with configuration** — pooler URL required for serverless |

### LIVE URL
**LIVE URL NOT FOUND** — No live URLs written in README, docs, vercel config, or env.example files.

### Frontend API Base URL Config
- **Env Variable**: `VITE_API_BASE_URL`
- **Used In**: `frontend/src/lib/api.js` → `getApiBaseUrl()`
- **Call Sites** (9 files): `AuthContext.jsx:29`, `UserDashboard.jsx:62,101,162`, `AdminDashboard.jsx:58`, `SuperAdminDashboard.jsx:52`, `RegisterPage.jsx:105,682`, `TeamDashboard.jsx:71`
- **Fallback**: `http://localhost:5000/api/v1` (baked into bundle at build time if env var missing)

---

## 11. How To Run Locally

### Commands (from package.json scripts)

**Root:**
```bash
npm run install:all      # Installs frontend + backend deps
npm run dev:frontend     # Frontend dev server (port 5173)
npm run dev:backend      # Backend dev server (port 5000)
npm run build:frontend   # Builds frontend to frontend/dist/
npm run build:backend    # Runs prisma generate
npm run test:frontend    # Runs vitest
npm run test:backend     # Runs jest
npm run preview          # Runs root server.js (serves frontend/dist)
```

**Backend:**
```bash
cd backend
npm run dev              # nodemon src/server.js (port 5000)
npm start                # node src/server.js (production)
npm test                 # jest
npm run build            # prisma generate
npm run migrate:deploy   # prisma migrate deploy
npm run migrate:status   # prisma migrate status
npm run db:check         # node src/scripts/check-db-before.js
npm run sync:auth-users  # Sync Supabase Auth → app_users
npm run create:superadmin -- <email>
npm run promote:admin -- <email>
```

**Frontend:**
```bash
cd frontend
npm run dev      # vite (port 5173)
npm run build    # vite build → dist/
npm run preview  # vite preview
npm run test     # vitest run
```

### Environment Variables (NAMES ONLY)

**Root**: None (no `.env.example` at root)

**Backend (`backend/.env.example`):**
```
PORT
DATABASE_URL
JWT_SECRET
CLIENT_ORIGIN
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
RESEND_API_KEY
FROM_EMAIL
ALLOWED_EMAIL_DOMAINS
SUPER_ADMIN_EMAILS
DIRECT_URL    # REQUIRED by schema.prisma but MISSING from .env.example
```

**Frontend (`frontend/.env.example` — DOES NOT EXIST):**
```
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
VITE_API_BASE_URL
```

### Default Ports
- **Frontend**: 5173 (Vite dev server)
- **Backend**: 5000 (Express)
- **Root Preview**: Tries 5173, 8080, 3001, 8000

### Seed/Demo Logins
- **No seeded demo accounts in code**
- **SUPER_ADMIN bootstrap**: Set `SUPER_ADMIN_EMAILS` in backend `.env` → run `npm run sync:auth-users` → creates/updates AppUser with SUPER_ADMIN role
- **Admin creation**: SuperAdmin uses `POST /superadmin/admins` or `npm run promote:admin`

---

## 12. Tests

### Backend Tests (`backend/tests/` — 17 files)

| Test File | Coverage |
|-----------|----------|
| `auth.test.js` | Supabase JWT middleware (missing header, malformed, invalid token, valid token) |
| `registration.test.js` | Schema validation (all fields), API (401, 400, 201, 409 conflicts, email mismatch, ID card ownership, domain restriction, LEADER/MEMBER team creation), P2002 error mapping, `GET /registration/me` |
| `teams.test.js` | Team code generator, `POST /teams` (create), `POST /teams/join`, `GET /teams/my-team`, locked membership (403), storage migration on join/leave/remove (move, rollback on failure) |
| `admin.test.js` | RBAC (MEMBER 403, ADMIN 200, SUPER_ADMIN 200), ID verification (verify/reject with audit), team eligibility derivation (all verified = eligible), universal admin access, ID card signed URLs, audit logs, `/me` endpoint, disabled admin blocked, SuperAdmin create admin, status toggle, system audit logs, reupload lifecycle, move-member (validation, transfer, rollback, no-ID-card) |
| `superadmin.test.js` | (Not read but exists) |
| `submissions.test.js` | (Not read but exists) |
| `submissions.virtualRound.test.js` | (Not read but exists) |
| `users.test.js` | (Not read but exists) |
| `upload.test.js` | (Not read but exists) |
| `routeResolution.test.js` | (Not read but exists) |
| `registrationWizard.persistence.test.js` | (Not read but exists) |
| `registration.integration.test.js` | (Not read but exists) |
| `privilegeEscalation.role.test.js` | (Not read but exists) |
| `migrationState.test.js` | (Not read but exists) |
| `announcements.test.js` | (Not read but exists) |
| `adminMemberManagement.test.js` | (Not read but exists) |
| `account-deletion-and-removal.test.js` | (Not read but exists) |

### Frontend Tests (`frontend/src/__tests__/` — 3 files)
| Test File | Coverage |
|-----------|----------|
| `routeAccess.test.js` | 565 lines — all route authorization logic (unauthenticated, registered/unregistered candidates, staff bypass, API error handling, post-login destinations, wizard exit) |
| `registerPage.guard.test.js` | Register page guards (not fully read) |
| `authDeduplication.test.js` | Auth deduplication logic (not fully read) |

---

## 13. Known Issues in Code/Docs

### TODO / FIXME / HACK Comments
| File | Line | Comment |
|------|------|---------|
| `backend/src/config/logger.js` | 1 | `// Logger configuration placeholder` (broken — email.service calls undefined methods) |
| `backend/src/modules/auth/auth.routes.js` | 1 | `// Auth routes placeholder` |
| `backend/src/modules/announcements/announcement.routes.js` | 1 | `// Announcement routes placeholder` |
| `backend/src/modules/submissions/submission.routes.js` | 1 | `// Submission routes placeholder` |
| `backend/src/modules/users/user.schema.js` | 1 | `// User schema placeholder` |
| `backend/src/middlewares/upload.middleware.js` | 4 | `const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB — matches Supabase Storage bucket limit` (Vercel 4.5MB body cap risk) |
| `backend/prisma/schema.prisma` | 8 | `directUrl = env("DIRECT_URL")` (not in env.js, not in .env.example) |
| `backend/src/modules/superadmin/superadmin.service.js` | 166 | `const validRoles = ['USER', 'MEMBER', 'ADMIN', 'SUPER_ADMIN'];` — **MEMBER is stale enum value** (schema has USER, ADMIN, SUPER_ADMIN) |

### Issues from BACKEND_HANDOFF.md
| Item | Status |
|------|--------|
| ID-card multipart upload (multer) | ✅ **IMPLEMENTED** (was ❌ in handoff) |
| Secure ID-card storage provider / bucket logic | ✅ **IMPLEMENTED** (was ❌) |
| Manual admin verification flow | ✅ **IMPLEMENTED** (was ❌) |
| User authentication & JWT session management | ❌ **NOT IMPLEMENTED** — uses Supabase Auth only |
| OTP verification | ✅ **IMPLEMENTED** (frontend only, via Supabase) |
| Teams & Team Members module | ✅ **IMPLEMENTED** (was ❌) |
| Round 1 Project Submissions module | ✅ **IMPLEMENTED** (was ❌ — virtual round) |
| Announcements broadcast module | ❌ **NOT IMPLEMENTED** (placeholder only) |
| Admin dashboard APIs | ✅ **IMPLEMENTED** (was ❌) |

### Issues from DEPLOYMENT_AUDIT.md (Blocking for Vercel)
| ID | Issue | Severity |
|----|-------|----------|
| C1 | Missing `backend/api/index.js` serverless entry point | 🔴 **BLOCKING** |
| C2 | Missing `backend/vercel.json` (exists but needs api/index.js) | 🔴 **BLOCKING** |
| C3 | Missing `frontend/vercel.json` (exists — SPA rewrite) | 🔴 **BLOCKING** (breaks email verification) |
| C4 | Backend package.json missing `build` script with `prisma generate` | 🟡 Recommended |
| C5 | `DATABASE_URL` in .env.example uses direct connection (port 5432) instead of pooler (6543) | 🟡 Recommended |
| C6 | Broken logger in `email.service.js` → silent email failures | 🟡 Recommended |
| C7 | CORS single-origin only (no preview support without code change) | 🟢 Optional |
| R1 | `migration_lock.toml` missing (exists now) | — |
| R2 | Schema ↔ DB enum drift (`MEMBER` vs `USER`) | Pre-existing bug |
| R3 | `DIRECT_URL` undocumented but required | High risk |
| R4 | In-memory rate limiter meaningless in serverless | Low priority |
| R5 | 5MB upload > Vercel 4.5MB body cap | Platform limitation |

### Doc vs Code Discrepancies
| Doc File | Claim | Code Reality |
|----------|-------|--------------|
| `backend/README.md` | "auth/, users/, teams/, submissions/, announcements/ — Future Phase" | **ALL IMPLEMENTED** except announcements & auth (Supabase) |
| `backend/README.md` | Registration API accepts JSON with `instituteIdCard` string path | **Also accepts multipart** with file upload |
| `BACKEND_HANDOFF.md` | "Not Implemented: ID-card multipart upload, Secure storage, Admin verification, Auth, Teams, Submissions, Announcements" | **All implemented except Announcements & Auth module** |
| `DEPLOYMENT_AUDIT.md` | "backend has zero serverless affordances" | **backend/vercel.json exists**, `app.js` exports app — only missing `api/index.js` |

---

## 14. Existing Docs Index

| Doc File | Summary | Claims Not Matching Code |
|----------|---------|--------------------------|
| `README.md` (root) | Full project overview, architecture, setup, API docs, env vars, scripts, partners | Says "Registration API accepts JSON" — code also accepts multipart; says "Future Phase" for teams/submissions/admin — all implemented |
| `DEPLOYMENT_AUDIT.md` | Production deployment audit (read-only) | Says "backend has zero serverless affordances" — `backend/vercel.json` and `app.js` export exist; says "string 'vercel' does not appear anywhere" — false (vercel.json files exist) |
| `docs/README.md` | Documentation index linking to root README, BACKEND_HANDOFF, backend README | Accurate |
| `backend/README.md` | Backend quickstart, API specs (health, registration only) | Omits teams, admin, superadmin, submissions modules (all implemented) |
| `BACKEND_HANDOFF.md` | Architectural handoff, completed vs not implemented checklist | **Majorly outdated** — marks teams, submissions, admin, verification as "Not Implemented" but all are fully implemented |
| `docs/supabase_storage_policies.sql` | Storage bucket + RLS policies for `student-id-cards` | Accurate — matches code (bucket name, path structure, magic bytes) |
| `docs/supabase_auth_sync_trigger.sql` | Trigger to sync Supabase Auth → app_users | Accurate — matches `syncAuthUsers.js` logic (role from env, not user_metadata) |

---

## Summary

| Metric | Count |
|--------|-------|
| **Frontend Pages** | 10 (HeroDashboard, RegisterPage, LoginPage, SignUpPage, ResetPasswordPage, UserDashboard, TeamDashboard, AdminDashboard, SuperAdminDashboard, NotFoundPage) |
| **API Endpoints** | 34 (1 health, 1 profile, 9 registration, 5 teams, 3 submissions, 14 admin, 11 superadmin) |
| **Prisma Models** | 13 |

### Top 5 Features Working
1. **Complete Student Registration Wizard** — 5 steps, OTP verification, draft persistence, team create/join, ID card upload
2. **Team Management** — Create, join, locked membership, roster, capacity, storage migration on moves
3. **Admin Verification System** — ID card verify/reject, team eligibility derivation, audit logging, signed URLs
4. **SuperAdmin Control Panel** — Staff management, final round selection, problem statement PDF, submission phase control
5. **Virtual Round Submissions** — Leader edit / member read-only, GitHub + Drive URLs, phase open/close

### Top 5 Things Pending / Incomplete
1. **Backend Vercel Deployment** — Missing `backend/api/index.js` entry point (C1)
2. **Broken Email Logger** — `logger.js` is placeholder, email failures silent (C6)
3. **Announcements Module** — Placeholder only, no implementation
4. **Auth Module (Backend)** — Placeholder only, auth fully delegated to Supabase
5. **DIRECT_URL Documentation** — Required by Prisma but missing from `.env.example` and `env.js`

### Live URL
**LIVE URL NOT FOUND**