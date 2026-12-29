# BACKEND HANDOFF DOCUMENT

**Project**: GCET X Exxact Hackathon Portal  
**Target Scope**: Backend Service (Node.js + Express + Prisma ORM + PostgreSQL)  
**Main Branch Status**: Clean, tested, and verified.

---

## 1. Overview & Current Architecture

The backend is built as a RESTful API using **Node.js**, **Express.js**, **Prisma ORM (v6.19.3)**, and **PostgreSQL**. It uses a **modular, feature-based architecture** (`src/modules/`), where each feature (e.g., `registration`) contains its own controller, service, routes, and validation schema.

```text
Student / Frontend
        ↓
POST /api/v1/registration
        ↓
Express App (src/app.js)
        ↓
Zod Validation Middleware (src/middlewares/validate.middleware.js)
        ↓
Registration Controller (src/modules/registration/registration.controller.js)
        ↓
Registration Service (src/modules/registration/registration.service.js)
        ↓
Prisma Client (src/config/db.js)
        ↓
PostgreSQL Database
        ↓
"registrations" Table
```

### Components Summary
* **`src/server.js`**: Entry point. Validates environment variables, starts the HTTP server, and manages graceful shutdowns (`SIGINT`, `SIGTERM`).
* **`src/app.js`**: Configures CORS, Express JSON parser (`10kb` limit), URL-encoded parser, `/api/v1` routes, 404 handler, and error middleware.
* **`src/config/env.js`**: Environment variable loader and safe validator.
* **`src/config/db.js`**: Singleton instance of `@prisma/client`.
* **`src/middlewares/error.middleware.js`**: Central error handler masking 500 error stacks in production.
* **`src/middlewares/validate.middleware.js`**: Higher-order Zod schema validation middleware.
* **`src/routes/index.js`**: Central API router mounting `/health` and `/registration`.

---

## 2. Database Configuration

* **Database Engine**: PostgreSQL
* **ORM**: Prisma Client `^6.19.3` & Prisma CLI `^6.19.3`
* **Configuration**: Configured via `DATABASE_URL` in `.env`.
* **Security Rule**: The real `DATABASE_URL` belongs ONLY in a local, uncommitted `.env` file (`.env` is excluded in `.gitignore`). Use `.env.example` as a sanitized template.

### Prisma Schema (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Registration {
  id               String   @id @default(uuid())
  name             String
  enrollmentNumber String   @unique
  mobileNumber     String
  email            String   @unique
  college          String
  branch           String
  university       String
  state            String
  city             String
  instituteIdCard  String   // Private internal storage reference/path
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  @@map("registrations")
}
```

### Field Constraints & Details
| Field | Type | Required / Optional | Constraints & Behavior |
| :--- | :--- | :--- | :--- |
| `id` | `String` | Required | Primary Key, UUID (`@id @default(uuid())`) |
| `name` | `String` | Required | Student full name |
| `enrollmentNumber` | `String` | Required | **UNIQUE constraint** (`@unique`), student ID |
| `mobileNumber` | `String` | Required | Phone number |
| `email` | `String` | Required | **UNIQUE constraint** (`@unique`), student email |
| `college` | `String` | Required | College / Institute name |
| `branch` | `String` | Required | Department / Branch |
| `university` | `String` | Required | University name |
| `state` | `String` | Required | State name |
| `city` | `String` | Required | City name |
| `instituteIdCard` | `String` | Required | Internal private storage reference / path string |
| `createdAt` | `DateTime` | Required | Timestamp automatically set on creation (`@default(now())`) |
| `updatedAt` | `DateTime` | Required | Timestamp automatically updated on edit (`@updatedAt`) |

---

## 3. Database Migrations

### Existing Migration
* **Path**: `prisma/migrations/20260905163000_init_registration/migration.sql`
* **Table Created**: `"registrations"`
* **Indexes Created**:
  * `CREATE UNIQUE INDEX "registrations_enrollmentNumber_key" ON "registrations"("enrollmentNumber");`
  * `CREATE UNIQUE INDEX "registrations_email_key" ON "registrations"("email");`

### Safe Migration Commands
* Validate Schema: `npx prisma validate`
* Generate Client: `npx prisma generate`
* Apply Migrations: `npx prisma migrate deploy`
* Open DB GUI: `npx prisma studio`

> [!CAUTION]
> **CRITICAL WARNING**: NEVER run `npx prisma migrate reset` on shared, staging, or production databases as it will DROP all data. Always use `npx prisma migrate deploy` to safely apply migrations.

---

## 4. Local Setup Guide for Developers

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Install exact pinned dependencies:
   ```bash
   npm ci
   ```
3. Create a local `.env` file (refer to `.env.example`):
   ```env
   PORT=5000
   DATABASE_URL="postgresql://USERNAME:PASSWORD@localhost:5432/DATABASE_NAME?schema=public"
   JWT_SECRET="your_jwt_secret_key_here"
   CLIENT_ORIGIN="http://localhost:3000"
   ```
4. Validate & Generate Prisma Client:
   ```bash
   npx prisma validate
   npx prisma generate
   ```
5. Apply migrations to your local PostgreSQL instance:
   ```bash
   npx prisma migrate deploy
   ```
6. Run the test suite:
   ```bash
   npm test
   ```
7. Start the development server (uses `nodemon`):
   ```bash
   npm run dev
   ```

### Verified NPM Scripts (`package.json`)
* `npm start`: Runs `node src/server.js`
* `npm run dev`: Runs `nodemon src/server.js`
* `npm test`: Runs `jest`

---

## 5. Inspecting Database Records with Prisma Studio

Developers can inspect database tables locally using Prisma Studio:
```bash
npx prisma studio
```
This opens an interactive web UI allowing visual inspection of all records in the `registrations` table.

---

## 6. Student Registration API Specification

### Endpoint: `POST /api/v1/registration`
* **Header**: `Content-Type: application/json`

### Valid Request Body Example
```json
{
  "name": "John Doe",
  "enrollmentNumber": "GCET2026CS001",
  "mobileNumber": "+919876543210",
  "email": "john.doe@example.com",
  "college": "G. H. Patel College of Engineering & Technology",
  "branch": "Computer Science and Engineering",
  "university": "Gujarat Technological University",
  "state": "Gujarat",
  "city": "Anand",
  "instituteIdCard": "private/uploads/id_cards/gcet2026cs001_id.pdf"
}
```

### Response Formats

#### 1. Success Response (`201 Created`)
```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "registrationId": "reg-uuid-12345"
  }
}
```

#### 2. Duplicate Email / Enrollment Conflict (`409 Conflict`)
```json
{
  "success": false,
  "message": "A registration with this email already exists"
}
```

#### 3. Validation Failure (`400 Bad Request`)
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "email",
      "message": "Invalid email format"
    }
  ]
}
```

> [!NOTE]
> `instituteIdCard` is currently accepted as a valid string reference path in JSON. Actual multipart file upload handling (`multer`) is NOT implemented yet and will be added in the next task.

---

## 7. Security Implementation

* **Zod Input Validation**: `registrationSchema` enforces strict mode (`.strict()`), trimming, string lengths, valid emails, phone regex (`^\+?[0-9]{7,15}$`), and enrollment regex (`^[A-Za-z0-9_\-\/]+$`).
* **Database Parameterization**: Queries executed via Prisma ORM are parameterized, protecting against SQL Injection.
* **Central Error Handling**: Errors hide 500 stack traces in production (`NODE_ENV === 'production'`).
* **Response Isolation**: `handleRegister` controller explicitly returns only `{ registrationId }`. Sensitive fields (`instituteIdCard`, PII, database internals) are not exposed.
* **Git Protection**: `.env` is ignored in `.gitignore`. No credentials or student ID cards are committed to Git.

---

## 8. Testing Setup

* **Framework**: Jest (`^30.5.1`) + Supertest (`^7.2.2`)
* **Test Command**: `npm test`
* **Test Suite Status**: 18 unit & API tests **PASSING** (`tests/registration.test.js`), 0 failures, 5 placeholder suites skipped.
* **Test Isolation**: `tests/registration.test.js` uses Jest mocks (`jest.spyOn`) for service calls and Prisma database interactions. Real PostgreSQL integration testing requires a live database connection string in `.env`.

---

## 9. What Is Completed vs Not Implemented

### Completed Checklist
- Backend foundation & Express setup: ✅
- Student Registration Zod schema & validation: ✅
- Registration API (`POST /api/v1/registration`): ✅
- PostgreSQL Prisma configuration & schema: ✅
- Database SQL Migration (`20260905163000_init_registration`): ✅
- Duplicate email/enrollment protection (`P2002` mapping to `409`): ✅
- Unit & API test suite (18 passing tests): ✅
- Frontend changes: `NONE`

### Not Implemented Checklist (DO NOT ASSUME THESE EXIST)
- ID-card multipart upload (`multer` middleware): ❌
- Secure ID-card storage provider / bucket logic: ❌
- Manual admin verification flow: ❌
- User authentication & JWT session management: ❌
- OTP verification: ❌
- Teams & Team Members module: ❌
- Round 1 Project Submissions module: ❌
- Announcements broadcast module: ❌
- Admin dashboard APIs: ❌

---

## 10. Agreed Development Plan

```text
CURRENT
  → Backend foundation & Registration API ✅

COMPLETED
  → Student registration DB schema + Zod validation + API ✅

COMPLETED
  → PostgreSQL integration & migration verification ✅

NEXT (IMMEDIATE TASK)
  → Secure Institute ID-Card Upload & Storage (multer middleware)

THEN
  → Full registration end-to-end integration testing

THEN
  → Authentication & User accounts (if required)

THEN
  → Teams / Submissions / Announcements / Admin modules
```

---

## 11. Instructions for the Next Backend Developer

When beginning the next task:

1. Read this `BACKEND_HANDOFF.md` completely.
2. Inspect `src/modules/registration/` and `tests/registration.test.js`.
3. Do **NOT** redesign the existing registration module unnecessarily.
4. Do **NOT** touch any files inside `frontend/`.
5. Do **NOT** implement authentication, teams, submissions, or announcements yet.
6. Focus **ONLY** on implementing secure institute ID-card multipart upload/storage (`multer` middleware).
7. Preserve existing API response contracts (`{ success: true, message, data: { registrationId } }`).
8. Store ONLY file reference paths/strings in PostgreSQL — do NOT store binary image BLOBs directly in PostgreSQL.
9. Write unit/integration tests for the upload functionality.
10. Never commit secrets, credentials, or uploaded student ID cards to Git.

---

## 12. Git Workflow & Guidelines

```text
Create feature branch
        ↓
Work only on assigned backend task
        ↓
Run tests (`npm test`) & Prisma checks (`npx prisma validate`)
        ↓
Inspect git status & diff
        ↓
Create commit
        ↓
Push branch & open Pull Request (PR)
        ↓
Code review & merge to `main`
```

> [!WARNING]
> Do NOT push directly to `main` without review. Always verify `git status` and ensure `.env` and upload files are not staged.

---

## 13. Important Rules Summary

* **Backend Only**: Do not touch `frontend/` under any circumstances.
* **No Secrets in Git**: Never commit `.env` or credentials.
* **No Uploaded Files in Git**: Never commit student ID cards or uploads.
* **Database Safety**: Never run `prisma migrate reset` on shared databases.
* **Migration Workflow**: Do not use `prisma db push` as a replacement for migrations.
* **Scope Discipline**: Do not jump ahead to authentication, teams, or submissions before completing the ID-card upload task.
* **Verification**: Always run `npm test` and inspect `git diff` before submitting PRs.

---

## 14. Handoff Summary Block

```text
=== BACKEND HANDOFF ===

Project:
GCET X Exxact Hackathon

Current status:
Backend foundation, Express app, Zod validation, and Student Registration API are fully implemented and verified. All 18 unit/API tests pass cleanly. Working tree is clean on branch 'main'.

Database:
PostgreSQL configured via Prisma ORM v6.19.3. Migration 20260905163000_init_registration creates the 'registrations' table with unique indexes on email and enrollmentNumber.

Registration API:
POST /api/v1/registration accepts JSON body, validates via Zod schema, inserts record, handles P2002 duplicates with 409 Conflict, and returns 201 Created with { registrationId }.

Completed:
- Backend foundation & Express setup
- Zod validation middleware & strict schema
- Student Registration API & Prisma model
- SQL Migration & Prisma Client generation
- Unit & API test suite (18 tests passing)

Not implemented:
- ID-card multipart upload (multer)
- Secure ID-card file storage
- User authentication & JWT
- Teams, Submissions, Announcements modules

Current next task:
Implement secure Institute ID-Card upload & storage (multer middleware) for the Registration module.

Do not touch:
- frontend/ directory (0 changes)
- Existing registration validation rules & response structure

How to start:
1. cd backend
2. npm ci
3. Configure local .env
4. npx prisma generate && npx prisma migrate deploy
5. npm test
6. Start next task: Multipart file upload middleware

=== END HANDOFF ===
```
