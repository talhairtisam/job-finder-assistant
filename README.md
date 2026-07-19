# JOB Finder Assistant

AI-powered job application assistant with Chrome extension, web dashboard, and backend API.

This is a **single-user local** app: one password, one profile, running on your machine. Anyone can clone it, configure their own credentials, and fill in their own profile — there is no shared seed or hardcoded personal data.

## Features

- **Chrome Extension (MV3)**: Scrape job descriptions from LinkedIn and other job boards, autofill application forms, generate cover letters — all from the side panel
- **Web Dashboard**: Track all job applications, manage CV versions, view ATS analysis, download cover letters
- **AI-Powered**: Cover letter generation and ATS optimization via Google Gemini
- **PDF Generation**: Server-side cover letter PDF creation
- **CV Management**: Upload, version, and analyze your CV against job descriptions

## Architecture

```
├── apps/
│   ├── backend/        Express + TypeScript + Prisma + SQLite (port 8008)
│   ├── frontend/       React + Vite + Tailwind (port 3008)
│   └── extension/      Chrome Extension (Manifest V3)
└── packages/
    └── shared/         Shared TypeScript types
```

## Prerequisites

- Node.js 18+
- npm 9+
- Google Chrome (for extension)
- Google Gemini API key ([Get one here](https://aistudio.google.com/apikey))

## Quick Start

### 1. Clone and install

```bash
git clone https://github.com/rivon-ai/JobApplication.git
cd JobApplication
npm install
```

### 2. Configure environment

```bash
# Root .env (backend config)
cp .env.example .env

# Frontend .env
cp apps/frontend/.env.example apps/frontend/.env
```

Edit `.env` and set your values:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `8008` | Backend API port |
| `JWT_SECRET` | — | **Change this** to a random secret string |
| `DEFAULT_PASSWORD` | `changeme123` | Password used for first login (creates your account) |
| `GOOGLE_API_KEY` | — | **Required** — Get free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |

> `apps/frontend/.env` only needs `VITE_API_URL=http://localhost:8008` — already set by default.
>
> Without `GOOGLE_API_KEY`, AI features (cover letters, ATS, autofill mapping) will fail with a clear error.

### 3. Initialize database

```bash
npm run db:migrate
```

No seed step — your account is created on first login.

### 4. Start development servers

Open three terminals:

```bash
# Terminal 1: Backend API
npm run dev:backend

# Terminal 2: Frontend Dashboard
npm run dev:frontend

# Terminal 3: Chrome Extension (watch mode)
npm run dev:extension
```

### 5. First login (creates your account)

1. Open http://localhost:3008
2. Sign in with the password you set as `DEFAULT_PASSWORD` in `.env`
3. On a fresh database, that first successful login creates your user and an **empty** profile

### 6. Personalize your profile

Go to **Assistant** in the dashboard and complete:

1. **Personal information** — name, email, phone, city, country
2. **Online profiles** — LinkedIn, GitHub, portfolio URL (optional), website
3. **Summary, skills, experience, education, projects** — used for cover letters, ATS, and autofill
4. **Work preferences** — authorization, rates, availability (optional)
5. **Upload your CV** (PDF) and set it as active — required for ATS and stronger cover letters

The Portfolio tab previews whatever URL you saved under Online Profiles. Leave it blank if you do not have one.

### 7. Load Chrome Extension

1. Open Chrome → `chrome://extensions`
2. Enable "Developer mode" (top right)
3. Click "Load unpacked"
4. Select `apps/extension/dist` folder
5. Open the side panel and log in with the same password

### 8. Start applying

1. Open a job listing (LinkedIn, Greenhouse, Lever, etc.)
2. Scrape → Save → generate cover letter / run ATS / autofill from the extension
3. Track status on the dashboard Kanban / table

---

## Setup checklist (new users)

Use this once after cloning:

- [ ] `npm install`
- [ ] Copy `.env.example` → `.env` and set `JWT_SECRET`, `DEFAULT_PASSWORD`, `GOOGLE_API_KEY`
- [ ] Copy `apps/frontend/.env.example` → `apps/frontend/.env`
- [ ] `npm run db:migrate`
- [ ] Start backend (`:8008`), frontend (`:3008`), and extension watch
- [ ] First login with `DEFAULT_PASSWORD`
- [ ] Fill Assistant profile + upload CV
- [ ] Load unpacked extension from `apps/extension/dist`

### Personalizing for yourself

These fields drive AI features — fill them before heavy use:

| Area | Why it matters |
|------|----------------|
| Full name, email, phone, location | Cover letter header, autofill |
| LinkedIn / GitHub / portfolio | Autofill links and PDF contact lines |
| Summary, skills, experience | Cover letters and ATS analysis |
| Active CV PDF | ATS scoring and optimized CV generation |

---

## Usage

### Chrome Extension

1. **Scrape a job**: Navigate to a job listing, click "Scrape Current Page" in the side panel
2. **Save the job**: Click "Save Job" to store it in your dashboard
3. **Generate Cover Letter**: Click "Cover Letter", optionally add custom instructions, click "Generate"
4. **Autofill**: Click "Autofill" to fill form fields with your profile data (shows preview first, requires confirmation)
5. **Mark Submitted**: Click "Mark Submitted" when you've applied
6. **Auto-scrape**: Toggle on to automatically detect job pages

### Dashboard

- **Dashboard**: View all tracked jobs with status, ATS scores, and dates
- **Job Details**: Click a job to see full details, generate cover letters, run ATS analysis
- **Assistant**: Manage your profile data, upload CV versions, view your portfolio
- **Settings**: View configuration and extension connection info

### API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/login` | Login (body: `{ password }`). First login with `DEFAULT_PASSWORD` bootstraps the account |
| GET | `/profile` | Get profile data |
| PUT | `/profile` | Update profile |
| POST | `/jobs` | Create job |
| GET | `/jobs` | List all jobs |
| GET | `/jobs/:id` | Get job details |
| PUT | `/jobs/:id/status` | Update status |
| PUT | `/jobs/:id` | Update job |
| DELETE | `/jobs/:id` | Delete job |
| POST | `/jobs/:id/cover-letter` | Generate cover letter |
| POST | `/jobs/:id/ats` | Run ATS analysis |
| POST | `/cv/upload` | Upload CV (multipart/form-data) |
| GET | `/cv` | List CV versions |
| GET | `/cv/:id/text` | Get extracted CV text |
| GET | `/cv/active` | Get active CV |
| GET | `/downloads/:file` | Download file |
| GET | `/health` | Health check |

## Running Tests

```bash
# Start the backend first, then in another terminal:
npm test
```

Tests cover auth, profile, and jobs CRUD endpoints.

For the optional shell smoke test (`test_all.sh`), start the backend, ensure you have logged in at least once (so a user exists), then run the script.

## Tech Stack

- **Backend**: Node.js, Express, TypeScript, Prisma, SQLite
- **Frontend**: React 19, Vite 6, Tailwind CSS v4, Radix UI
- **Extension**: Chrome Manifest V3, React side panel
- **AI**: Google Gemini (gemini-2.5-flash-lite / gemini-2.5-flash)
- **PDF**: pdf-lib (generation), pdf-parse (extraction)

## Project Structure

```
apps/backend/
├── prisma/              # Schema + migrations
├── src/
│   ├── config/          # Environment, CORS, multer
│   ├── middleware/       # Auth (JWT), error handling
│   ├── routes/          # Express route handlers
│   ├── services/        # Business logic (Gemini, ATS, cover letter)
│   └── utils/           # PDF generator

apps/frontend/
├── src/
│   ├── components/ui/   # Reusable UI components (shadcn-style)
│   ├── components/layout/ # App layout, sidebar
│   ├── context/         # Auth context
│   ├── lib/             # API client, utilities
│   └── pages/           # Route pages

apps/extension/
├── manifest.json        # MV3 manifest
├── src/
│   ├── background/      # Service worker
│   ├── content/         # Scraper + autofill content scripts
│   └── sidepanel/       # React side panel app
```

## Notes

- Localhost only by default: API `http://localhost:8008`, dashboard `http://localhost:3008`
- The Chrome extension talks to `http://localhost:8008`
- Do not commit your `.env` or Gemini API key
