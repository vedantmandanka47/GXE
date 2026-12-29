# 🚀 GCET X Exxat Hackathon Portal

[![React](https://img.shields.io/badge/React-19.2-61DAFB?style=flat&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.2-646CFF?style=flat&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-38B2AC?style=flat&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=flat&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express.js-5.2-000000?style=flat&logo=express&logoColor=white)](https://expressjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-6.19-2D3748?style=flat&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14+-4169E1?style=flat&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)

> **Official web portal for the GCET X Exxat Hackathon 2027**, organized by the **CSI Student Chapter** at **G H Patel College of Engineering & Technology (GCET), Anand** in collaboration with **Exxat Inc.**

---

## 📖 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [Project Architecture](#-project-architecture)
- [Repository Structure](#-repository-structure)
- [Tech Stack](#-tech-stack)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [1. Frontend Setup](#1-frontend-setup-react--vite)
  - [2. Backend Setup](#2-backend-setup-express--prisma)
  - [3. Static / Fallback Server](#3-production-fallback-server)
- [API Documentation](#-api-documentation)
- [Environment Variables](#-environment-variables)
- [Testing](#-testing)
- [Scripts Reference](#-scripts-reference)
- [Partners & Acknowledgments](#-partners--acknowledgments)

---

## 🌟 Overview

The **GCET X Exxat Hackathon Portal** is a modern, high-performance web platform built to manage event discovery, participant communication, and Round 1 student registrations. The portal features a dark-themed cyberpunk/glassmorphism design language with micro-interactions, responsive layouts, robust form validation, and a scalable REST API backed by PostgreSQL.

---

## ✨ Key Features

### 🎨 Frontend Experience
- **Interactive Hero Dashboard**:
  - Live registration countdown timer with dynamic date tracking.
  - Video hero background with graceful fallback and reduced-motion accessibility support (`useReducedMotion`).
  - Seamless in-page smooth-scroll navigation across all sections:
    - **Overview**: Hackathon goals, theme, and structure.
    - **Timeline**: Round-by-round deadlines and event milestones.
    - **Eligibility**: Criteria for individual participants and team eligibility.
    - **Prizes**: Cash pool, certificates, goodies, and hiring opportunities.
    - **FAQs**: Accordion answering participant queries.
    - **Journey**: Interactive phase roadmap from registration to grand finale.
    - **About**: Background on GCET, Exxat, and CSI Student Chapter.
- **Dedicated Student Registration (`/register`)**:
  - Single-page registration flow with real-time input sanitization.
  - Verification for 10-digit phone numbers, valid email formatting, and required institutional information.
  - Secure institute ID card upload with client-side file size restrictions (max 10MB).
  - Modal integration for reviewing **Rules & Regulations** and **Terms & Conditions** with keyboard controls (ESC to dismiss).
- **Modern Design System**:
  - Built with Tailwind CSS v4, Framer Motion transitions, and Lucide React icons.
  - Cyberpunk-inspired dark aesthetic with custom glowing neon accents and responsive glassmorphism cards.

### ⚙️ Backend & Architecture
- **RESTful API**: Clean Express.js (v5) server implementing modular feature-driven architecture (`src/modules/`).
- **Prisma ORM & PostgreSQL**: Structured data persistence for student registrations with strict UUID primary keys and unique constraints (`email`, `enrollmentNumber`).
- **Input Validation**: Schema validation using **Zod** middleware prior to hitting controller layers.
- **Security Best Practices**: CORS origin whitelisting, JSON payload size caps (10KB limit), and environment variable sanitization.
- **Automated Testing**: Jest and Supertest integration testing suite.

---

## 🏗️ Project Architecture

```text
               ┌────────────────────────────────────────────────────────┐
               │                  User / Web Browser                    │
               └───────────┬────────────────────────────────┬───────────┘
                           │                                │
            (Vite Dev Server :5173 / Static :8080)          │ (REST API Requests)
                           │                                │
                           ▼                                ▼
               ┌───────────────────────┐        ┌───────────────────────┐
               │    React 19 Frontend  │        │   Node/Express Backend│
               │  - Hero Dashboard     │        │  - /api/v1/health     │
               │  - Registration Form  │───────>│  - /api/v1/registrati…│
               │  - Modals & Sections  │        │  - Zod Validation     │
               └───────────────────────┘        └───────────┬───────────┘
                                                            │
                                                            │ (Prisma Client)
                                                            ▼
                                                ┌───────────────────────┐
                                                │  PostgreSQL Database  │
                                                │  - "registrations"    │
                                                └───────────────────────┘
```

---

## 📁 Repository Structure

```text
GCET-X-Exxat-Hackathon/
├── backend/                        # Node.js Express & Prisma Backend Service
│   ├── prisma/
│   │   └── schema.prisma           # Prisma PostgreSQL data models
│   ├── src/
│   │   ├── config/                 # DB singleton and environment config
│   │   ├── middlewares/            # Error handling and Zod validation middlewares
│   │   ├── modules/
│   │   │   └── registration/       # Registration controller, service, routes, schema
│   │   ├── routes/                 # Central API route index (/health, /registration)
│   │   ├── app.js                  # Express app setup and middleware configuration
│   │   └── server.js               # Server entrypoint and graceful shutdown listeners
│   ├── tests/                      # Jest & Supertest integration tests
│   ├── .env.example                # Sanitized backend environment template
│   ├── BACKEND_HANDOFF.md          # In-depth architectural handoff documentation
│   └── package.json
│
├── frontend/                       # React 19 + Vite + Tailwind CSS Frontend
│   ├── public/                     # Static assets (logos, images, favicon)
│   ├── src/
│   │   ├── components/             # Reusable UI sections & modals
│   │   │   ├── AboutSection.jsx
│   │   │   ├── EligibilitySection.jsx
│   │   │   ├── FaqSection.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── JourneySection.jsx
│   │   │   ├── Navigation.jsx
│   │   │   ├── OverviewSection.jsx
│   │   │   ├── PrizesSection.jsx
│   │   │   ├── RulesModal.jsx
│   │   │   ├── SectionReveal.jsx
│   │   │   ├── TermsModal.jsx
│   │   │   └── TimelineSection.jsx
│   │   ├── App.jsx                 # Client-side router & view manager
│   │   ├── HeroDashboard.jsx       # Main landing page
│   │   ├── RegisterPage.jsx        # Registration form with validation & modals
│   │   ├── index.css               # Global Tailwind CSS and custom tokens
│   │   └── main.jsx                # React DOM entrypoint
│   ├── index.html                  # HTML5 template with Google Fonts & metadata
│   ├── tailwind.config.js          # Tailwind styling configuration
│   ├── vite.config.js              # Vite bundler configuration
│   └── package.json
│
├── docs/                           # Documentation folder
│   └── README.md
├── server.js                       # Multi-port SPA fallback server for static preview
├── .gitignore
└── README.md                       # Project documentation
```

---

## 💻 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend Framework** | React 19, Vite 8 |
| **Styling & UI** | Tailwind CSS 4, Framer Motion, Lucide React |
| **Fonts** | Inter, JetBrains Mono, Space Grotesk |
| **Backend Runtime** | Node.js (v18+) |
| **Web Framework** | Express.js 5 |
| **Database** | PostgreSQL |
| **ORM** | Prisma ORM 6 |
| **Validation** | Zod 4 |
| **Testing** | Jest, Supertest |

---

## 🚀 Getting Started

### Prerequisites
Make sure you have the following installed on your machine:
- **Node.js** (v18.0.0 or higher) & **npm**
- **PostgreSQL** instance (local or hosted, e.g. Supabase / Neon / Railway)
- **Git**

---

## 🛠️ Getting Started & Supabase Setup Guide

Follow this step-by-step procedure to set up the Hackathon portal with Supabase Auth, Supabase PostgreSQL, and Supabase Storage.

### Step 1: Create a Supabase Project
1. Log in to [Supabase](https://supabase.com) and click **"New Project"**.
2. Set a name (e.g. `gcet-exxat-hackathon`), choose a region closest to your users, and set a secure database password.

### Step 2: Obtain Supabase Project URL
- In the Supabase Dashboard, navigate to **Project Settings** $\rightarrow$ **API**.
- Copy the **Project URL** (`https://<project-ref>.supabase.co`).

### Step 3: Obtain Frontend Anon / Public Key
- In **Project Settings** $\rightarrow$ **API**, copy the `anon` / `public` API key.

### Step 4: Obtain Backend Service-Role Key
- In **Project Settings** $\rightarrow$ **API**, copy the `service_role` key (keep this secret; never expose to frontend).

### Step 5: Configure Environment Variables
- **Backend (`backend/.env`)**:
  ```env
  PORT=5000
  CLIENT_ORIGIN=http://localhost:5173
  DATABASE_URL="postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres"
  JWT_SECRET="your-secure-jwt-secret"
  SUPABASE_URL="https://[PROJECT-REF].supabase.co"
  SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"
  ```
- **Frontend (`frontend/.env`)**:
  ```env
  VITE_SUPABASE_URL="https://[PROJECT-REF].supabase.co"
  VITE_SUPABASE_ANON_KEY="your-supabase-anon-key"
  VITE_API_BASE_URL="http://localhost:5000/api/v1"
  ```

### Step 6: Create Private ID-Card Storage Bucket
1. In Supabase Dashboard, go to **Storage** $\rightarrow$ **New Bucket**.
2. Bucket Name: `student-id-cards`.
3. Set **Public bucket** to **OFF** (Private).
4. Set File size limit to **5 MB**.
5. Set Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`.

### Step 7: Apply Storage Security Policies (RLS)
Go to **SQL Editor** in Supabase and execute the script provided in [`docs/supabase_storage_policies.sql`](docs/supabase_storage_policies.sql). This ensures:
- Storage path follows team-organized structure: `student-id-cards/{teamId}/{userId}/{uuid}.{extension}`.
- Authenticated applicants can only access files within their own folder segment.
- Users can only read their own uploaded ID proof.
- Unauthenticated public access is completely blocked.

### Step 8: Run Prisma Migrations
In the `backend/` directory:
```bash
npx prisma validate
npx prisma migrate deploy
```

### Step 9: Install Dependencies
```bash
# In backend
cd backend
npm install

# In frontend
cd ../frontend
npm install
```

### Step 10: Start Backend API
```bash
cd backend
npm run dev
# Server listening on http://localhost:5000
```

### Step 11: Start Frontend Client
```bash
cd frontend
npm run dev
# Client live at http://localhost:5173
```

### Step 12: Test Signup / Login
- Visit [http://localhost:5173/signup](http://localhost:5173/signup) and create a candidate account.
- Or visit [http://localhost:5173/login](http://localhost:5173/login) to sign in.

### Step 13: Test Registration Form
- Visit [http://localhost:5173/register](http://localhost:5173/register) while logged in.
- Fill out academic and personal details. Form auto-fills your authenticated email.

### Step 14: Test Secure ID Card Upload
- Select an ID card image (PNG, JPG, WebP) or PDF.
- Select Team Leader (and enter team name) or Team Member (and enter team code).
- Click **Submit Registration**.
- The frontend securely sends the multipart registration form directly to `/api/v1/registration` with Bearer auth. The backend authoritatively derives the team, saves the ID card to `student-id-cards/{teamId}/{userId}/{uuid}.{ext}`, and creates the registration mapped to your Supabase User ID.

---

### Fallback SPA Server
For testing the production build locally:
```bash
cd frontend && npm run build && cd ..
node server.js
```
The server will automatically locate and serve `frontend/dist/`.

---

## 📡 API Documentation

### Base URL: `/api/v1`

All registration endpoints require Supabase authentication via `Authorization: Bearer <token>`.

#### 1. Health Check
- **Endpoint**: `GET /api/v1/health`
- **Auth**: Public
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "Backend is healthy"
  }
  ```

#### 2. Secure Institute ID Card Upload
Uploads student ID proof directly to the private Supabase Storage bucket with magic-byte verification for a user who already has an active team membership.
- **Endpoint**: `POST /api/v1/registration/upload`
- **Auth**: `Authorization: Bearer <supabase-jwt>`
- **Content-Type**: `multipart/form-data`
- **Body**: `idCard` (binary file: JPG, PNG, WebP, or PDF, max 5MB)
- **Note**: The backend derives `teamId` authoritatively from database team membership. Client-supplied `teamId` or `teamCode` is NEVER trusted.
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "ID card uploaded successfully",
    "data": {
      "storagePath": "student-id-cards/<team-id>/<user-id>/<uuid>.png"
    }
  }
  ```

#### 3. Student Registration
Registers a student participant mapped to their verified Supabase user identity. Accepts either multipart form data (with `idCard` file attached) or JSON (with `instituteIdCardPath`).
- **Endpoint**: `POST /api/v1/registration`
- **Auth**: `Authorization: Bearer <supabase-jwt>`
- **Headers**: `Content-Type: multipart/form-data` (or `application/json`)
- **Request Fields**:
  - `name`: Full Name
  - `enrollmentNumber`: College Enrollment ID
  - `mobileNumber`: Mobile number in E.164 format (+91...)
  - `email`: Authenticated candidate email
  - `college`: College Name
  - `branch`: Branch / Department
  - `university`: University Name
  - `state`: State
  - `city`: City
  - `teamRole`: `LEADER` or `MEMBER`
  - `teamName`: Required if `teamRole` is `LEADER`
  - `teamCode`: Required if `teamRole` is `MEMBER`
  - `idCard`: Binary file attachment (JPG, PNG, WebP, PDF up to 5MB)
- **Response** (`201 Created`):
  ```json
  {
    "success": true,
    "message": "Registration successful",
    "data": {
      "registrationId": "4f9d2a1b-3c4e-5a6b-7c8d-9e0f1a2b3c4d",
      "team": {
        "id": "8f2a-team-uuid",
        "name": "CyberKnights",
        "teamCode": "GCX-A1B2C3"
      }
    }
  }
  ```

#### 4. Get Short-Lived ID Card Access URL
Generates a 15-minute temporary signed URL allowing the authenticated applicant to view their own ID card. Backward-compatible with both team-aware (`{teamId}/{userId}/{file}`) and legacy (`{userId}/{file}`) storage paths.
- **Endpoint**: `GET /api/v1/registration/id-card`
- **Auth**: `Authorization: Bearer <supabase-jwt>`
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "data": {
      "signedUrl": "https://<project-ref>.supabase.co/storage/v1/object/sign/student-id-cards/<team-id>/<user-id>/<uuid>.png?token=..."
    }
  }
  ```

---

## 🔐 Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `PORT` | Port number for Express server | `5000` |
| `CLIENT_ORIGIN` | Allowed CORS client origin | `http://localhost:5173` |
| `DATABASE_URL` | Supabase / PostgreSQL URI | `postgresql://postgres:[PASS]@db.[REF].supabase.co:5432/postgres` |
| `JWT_SECRET` | Secret key for JWT signing | `super-secret-key-change-in-prod` |
| `SUPABASE_URL` | Supabase Project URL | `https://[PROJECT-REF].supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Service Role Secret Key | `your_service_role_key` |

### Frontend (`frontend/.env`)

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Supabase Project URL | `https://[PROJECT-REF].supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase Anon / Public API Key | `your_anon_key` |
| `VITE_API_BASE_URL` | Backend REST API Base URL | `http://localhost:5000/api/v1` |

---

## 🧪 Testing

The backend includes test coverage using Jest and Supertest.

To run the backend test suite:
```bash
cd backend
npm test
```
To run the frontend build validation:
```bash
cd frontend
npm run build
```

---

## 📜 Scripts Reference

### Frontend (`frontend/package.json`)
- `npm run dev` — Starts the Vite development server on port `5173`.
- `npm run build` — Compiles production-ready bundle to `dist/`.
- `npm run preview` — Locally previews production build.

### Backend (`backend/package.json`)
- `npm run dev` — Runs Express with `nodemon` for auto-reloading.
- `npm run start` — Runs the production Express server (`node src/server.js`).
- `npm test` — Executes Jest test suites.

---

## 🤝 Partners & Acknowledgments

- **Host Institution**: [G H Patel College of Engineering & Technology (GCET)](https://www.gcet.ac.in), Vallabh Vidyanagar, Anand.
- **Industry Partner**: [Exxat Inc.](https://www.exxat.com)
- **Student Chapter**: **Computer Society of India (CSI) Student Chapter**, GCET.

---

## 📄 License

This project is licensed under the [ISC License](LICENSE).
