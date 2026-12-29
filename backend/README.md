# Hackathon Portal - Backend

This is the production-ready HTTP backend API service for the GCET X Exxact Hackathon website.

- **Tech Stack**: Node.js, Express.js, PostgreSQL
- **ORM**: Prisma (v6.19.3)
- **Validation**: Zod
- **Architecture**: Modular feature-based structure (`src/modules/`)

---

## Features & Modules Overview
- `registration/`: Student registration API, validation, duplicate handling, and PostgreSQL persistence.
- `auth/`: Authentication, login, session, and token handling *(Future Phase)*.
- `users/`: Participant profiles and user management *(Future Phase)*.
- `teams/`: Team creation, details, membership, and leadership *(Future Phase)*.
- `submissions/`: Round 1 abstract/project submissions and status tracking *(Future Phase)*.
- `announcements/`: Event news, updates, and round notifications *(Future Phase)*.

---

## Getting Started

### 1. Environment Variables
Copy `.env.example` to `.env` in the `backend/` directory:
```bash
cp .env.example .env
```
Configure environment variables:
- `PORT`: HTTP server port (default: `5000`)
- `DATABASE_URL`: PostgreSQL connection URL (e.g. `postgresql://user:password@localhost:5432/gcet_hackathon?schema=public`)
- `JWT_SECRET`: Secret key for token signing
- `CLIENT_ORIGIN`: Allowed origin for CORS (default: `http://localhost:3000`)

### 2. Install Dependencies
```bash
npm ci
```

### 3. Database Migration & Prisma Generation
```bash
npx prisma validate
npx prisma generate
npx prisma migrate deploy
```

### 4. Run Tests
```bash
npm test
```

### 5. Start Development Server
```bash
npm run dev
```

---

## API Specifications

### Health Check
- **URL**: `/api/v1/health`
- **Method**: `GET`
- **Response** (`200 OK`):
```json
{
  "success": true,
  "message": "Backend is healthy"
}
```

---

### Student Registration
- **URL**: `/api/v1/registration`
- **Method**: `POST`
- **Headers**: `Content-Type: application/json`

#### Request Body Format (JSON)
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

#### Validation Rules (Zod)
- `name`: string, trimmed, 2-100 characters.
- `enrollmentNumber`: string, trimmed, 3-50 characters, regex `/^[A-Za-z0-9_\-\/]+$/`, UNIQUE in DB.
- `mobileNumber`: string, trimmed, 7-15 digits, regex `/^\+?[0-9]{7,15}$/`.
- `email`: string, trimmed, valid email format, max 255 characters, UNIQUE in DB.
- `college`: string, trimmed, 2-200 characters.
- `branch`: string, trimmed, 2-100 characters.
- `university`: string, trimmed, 2-200 characters.
- `state`: string, trimmed, 2-100 characters.
- `city`: string, trimmed, 2-100 characters.
- `instituteIdCard`: string reference path, trimmed, 3-500 characters.

#### Responses

##### 1. Success (`201 Created`)
```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "registrationId": "uuid-generated-by-database"
  }
}
```

##### 2. Validation Failure (`400 Bad Request`)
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

##### 3. Duplicate Email Conflict (`409 Conflict`)
```json
{
  "success": false,
  "message": "A registration with this email already exists"
}
```

##### 4. Duplicate Enrollment Number Conflict (`409 Conflict`)
```json
{
  "success": false,
  "message": "A registration with this enrollment number already exists"
}
```

##### 5. Rate Limit Exceeded (`429 Too Many Requests`)
```json
{
  "success": false,
  "message": "Too many registration requests from this IP, please try again later."
}
```
