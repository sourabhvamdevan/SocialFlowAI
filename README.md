# SocialFlow AI

[Live Demo](https://www.google.com/search?q=https%3A%2F%2Fyour-socialflow-app.vercel.app%2F)
[API Status](https://www.google.com/search?q=https%3A%2F%2Fyour-socialflow-backend.onrender.com%2Fapi%2Fhealth)
[Node.js 20](https://www.google.com/search?q=https%3A%2F%2Fnodejs.org%2F)
[Express 4](https://www.google.com/search?q=https%3A%2F%2Fexpressjs.com%2F)
[React 18](https://www.google.com/search?q=https%3A%2F%2Freact.dev%2F)
[TypeScript 5.5](https://www.google.com/search?q=https%3A%2F%2Fwww.typescriptlang.org%2F)
[PostgreSQL 16](https://www.google.com/search?q=https%3A%2F%2Fwww.postgresql.org%2F)
[Redis + BullMQ](https://www.google.com/search?q=https%3A%2F%2Fbullmq.io%2F)
[Docker](https://www.google.com/search?q=https%3A%2F%2Fwww.docker.com%2F)

An end-to-end AI social media content generation, review, and publishing workflow platform for businesses. SocialFlow AI generates captions, hashtags, and calls-to-action from verified business details, flags unsupported marketing claims before publication, enforces explicit human approval with full audit trails, and dispatches immediate or scheduled posts to Facebook and Instagram via BullMQ background queues with automatic retries and idempotency protection.

**Demo Login Credentials:** `demo@socialflow.ai` / `demo1234` *(pre-filled on the login screen)*

---

## Table of Contents

1. [Overview](#overview)
2. [Tech Stack](#tech-stack)
3. [Architecture](#architecture)
   - [1. System Overview](#1-system-overview)
   - [2. AI Content Generation and Claim Validation Flow](#2-ai-content-generation-and-claim-validation-flow)
   - [3. Approval Gating and Audit Sequence](#3-approval-gating-and-audit-sequence)
   - [4. Publishing, Idempotency and Retry Flow](#4-publishing-idempotency-and-retry-flow)
   - [5. Automatic Offline Demo Mode Fallback](#5-automatic-offline-demo-mode-fallback)
   - [6. Database Schema](#6-database-schema)
   - [7. Deployment Pipeline](#7-deployment-pipeline)
4. [Getting Started](#getting-started)
5. [Workflow Walkthrough](#workflow-walkthrough)
6. [REST API Reference](#rest-api-reference)
7. [Configuration Reference](#configuration-reference)
8. [Testing](#testing)
9. [Deployment](#deployment)
10. [Implementation Highlights](#implementation-highlights)
11. [Project Structure](#project-structure)
12. [License](#license)

---

## Overview

SocialFlow AI bridges the gap between AI-assisted copywriting and safe, auditable social media publishing. Enter verified business details, a topic, target audience, and preferred tone; the platform generates platform-ready captions, hashtags, and CTAs, checks the copy against your verified facts for unsupported claims, routes drafts through an explicit approval workflow, and publishes or schedules approved posts asynchronously with full job visibility.

### Core Features

* **AI Content Studio with Fallback**: Calls Google Gemini (`gemini-2.0-flash`) or OpenAI (`gpt-4o-mini`) when API keys are configured, and falls back seamlessly to a deterministic template generator when no external key is set.
* **Unsupported Business Claim Validator**: Scans generated and edited captions and CTAs against verified business details to flag unverified superlatives (`#1`, `world's best`), guarantees (`100%`, `money-back guarantee`), certifications (`clinically proven`, `award-winning`), and unverified percentage discounts, with one-click auto-sanitization.
* **Strict Approval Gating and Audit Trail**: Supports Draft, Pending Review, Approved, and Rejected states. Publishing is strictly blocked with `403 Forbidden` unless a post is explicitly `APPROVED`, editing an approved post automatically resets approval to `PENDING_REVIEW`, and every action is recorded in `approval_history`.
* **Asynchronous Publishing with BullMQ and Retries**: Supports immediate and scheduled publishing to clearly labelled Mock Facebook and Instagram Graph API providers using BullMQ + Redis, with exponential-backoff retries (up to 3 attempts) and an in-process async queue fallback when Redis is omitted.
* **Idempotent Job Dispatch**: Enforces unique `idempotency_key` constraints in PostgreSQL so repeated clicks or network retries return the existing job instead of double-publishing.
* **Real-Time Operations Dashboard**: Displays total posts, scheduled posts, published posts, and failed jobs alongside live status tracking (`Queued`, `Scheduled`, `Processing`, `Published`, `Failed`), job error logs, and manual retry controls.
* **Resilient Offline Demo Mode**: If the Render backend is sleeping or unreachable, the React frontend automatically switches to Interactive Demo Mode backed by `localStorage` with pre-seeded posts and simulated background jobs.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend Framework | React 18 with TypeScript, built with Vite |
| Styling & Icons | Tailwind CSS, Lucide React |
| Backend Framework | Node.js 20, Express 4, TypeScript |
| Validation | Zod |
| AI Providers (optional) | Google Gemini (`gemini-2.0-flash`), OpenAI (`gpt-4o-mini`), Built-in Fallback |
| Database | PostgreSQL 16 (`pg`) with automatic in-memory fallback |
| Background Queue | BullMQ + Redis 7 (`ioredis`) with in-process retry fallback |
| Testing | Vitest |
| Deployment | Vercel (frontend), Render (backend), Docker Compose with Nginx |

---

## Architecture

All diagrams below are written in Mermaid and render automatically on GitHub.

### 1. System Overview

```mermaid
flowchart TB
    User(["User<br/>Browser"]):::user

    subgraph CLIENT["Client Layer - React 18 + TypeScript on Vercel"]
        direction LR
        DASH["Dashboard View"]:::frontend
        GEN["AI Studio View"]:::frontend
        POSTS["Posts & Approvals"]:::frontend
        API_C["Unified API Client"]:::frontend
        DEMO["Offline Demo Store<br/>localStorage fallback"]:::fallback
        DASH --> API_C
        GEN --> API_C
        POSTS --> API_C
        API_C -. "fallback on error" .-> DEMO
    end

    subgraph API["API Layer - Express + TypeScript on Render"]
        direction LR
        CORS["CORS & Auth Middleware"]:::security
        RA["/api/auth"]:::backend
        RP["/api/posts"]:::backend
        RJ["/api/jobs"]:::backend
        RD["/api/dashboard"]:::backend
        CORS --> RA
        CORS --> RP
        CORS --> RJ
        CORS --> RD
    end

    subgraph SVC["Service Layer"]
        direction TB
        AI["AI Content Service<br/>Gemini, OpenAI, or template"]:::service
        VAL["Claim Validator<br/>detect & auto-fix"]:::service
        PQ["Publish Queue Service<br/>BullMQ or in-process"]:::service
        MP["Mock Social Providers<br/>Facebook & Instagram"]:::service
        AI --> VAL
        PQ --> MP
    end

    subgraph DATA["Data & Queue Layer"]
        direction TB
        PG[("PostgreSQL<br/>posts, approval_history,<br/>publish_jobs")]:::data
        REDIS[("Redis<br/>BullMQ delayed & retry jobs")]:::data
    end

    subgraph EXTSVC["External Services"]
        LLM{{"Gemini / OpenAI API<br/>optional"}}:::ai
    end

    User --> DASH
    User --> GEN
    User --> POSTS
    API_C -->|"HTTPS / JSON"| CORS

    RP --> AI
    RP --> PQ
    RJ --> PQ
    RP --> PG
    RD --> PG
    PQ --> PG
    PQ <--> REDIS
    AI -.->|"generation"| LLM

    classDef user fill:#fde68a,stroke:#b45309,stroke-width:2px,color:#451a03
    classDef frontend fill:#bfdbfe,stroke:#1d4ed8,stroke-width:2px,color:#172554
    classDef fallback fill:#fed7aa,stroke:#c2410c,stroke-width:2px,color:#431407
    classDef security fill:#fecaca,stroke:#b91c1c,stroke-width:2px,color:#450a0a
    classDef backend fill:#c7d2fe,stroke:#4338ca,stroke-width:2px,color:#1e1b4b
    classDef service fill:#bbf7d0,stroke:#15803d,stroke-width:2px,color:#052e16
    classDef data fill:#fbcfe8,stroke:#be185d,stroke-width:2px,color:#500724
    classDef ai fill:#e9d5ff,stroke:#7e22ce,stroke-width:2px,color:#3b0764

    style CLIENT fill:#eff6ff,stroke:#1d4ed8,stroke-width:2px,stroke-dasharray: 4 4
    style API fill:#eef2ff,stroke:#4338ca,stroke-width:2px,stroke-dasharray: 4 4
    style SVC fill:#f0fdf4,stroke:#15803d,stroke-width:2px,stroke-dasharray: 4 4
    style DATA fill:#fdf2f8,stroke:#be185d,stroke-width:2px,stroke-dasharray: 4 4
    style EXTSVC fill:#faf5ff,stroke:#7e22ce,stroke-width:2px,stroke-dasharray: 4 4
```

### 2. AI Content Generation and Claim Validation Flow

Every generated or edited post is checked against the verified `businessDetails` field before saving.

```mermaid
flowchart LR
    Req(["POST /api/posts/generate"]):::start --> Z{"Zod Schema<br/>Valid?"}:::check
    Z -->|"no"| E1["400 Validation Error"]:::deny
    Z -->|"yes"| K{"GEMINI or OPENAI<br/>API key set?"}:::check
    K -->|"yes"| LLM["Call Gemini / OpenAI<br/>JSON response mode"]:::ai
    K -->|"no"| FB["Built-in Template AI<br/>deterministic copy"]:::rules
    LLM --> OK{"Valid JSON<br/>returned?"}:::check
    OK -->|"no"| FB
    OK -->|"yes"| CV["Claim Validator<br/>compare against businessDetails"]:::check
    FB --> CV
    CV --> W{"Unsupported<br/>claims found?"}:::check
    W -->|"yes"| WARN["Attach ClaimWarnings<br/>offer Auto-Fix option"]:::warn
    W -->|"no"| PASS["isValid = true"]:::ok
    WARN --> DB[("Save Post as DRAFT<br/>+ log CREATED history")]:::data
    PASS --> DB

    classDef start fill:#fde68a,stroke:#b45309,stroke-width:2px,color:#451a03
    classDef check fill:#bfdbfe,stroke:#1d4ed8,stroke-width:2px,color:#172554
    classDef deny fill:#fecaca,stroke:#b91c1c,stroke-width:2px,color:#450a0a
    classDef ai fill:#e9d5ff,stroke:#7e22ce,stroke-width:2px,color:#3b0764
    classDef rules fill:#c7d2fe,stroke:#4338ca,stroke-width:2px,color:#1e1b4b
    classDef warn fill:#fed7aa,stroke:#c2410c,stroke-width:2px,color:#431407
    classDef ok fill:#bbf7d0,stroke:#15803d,stroke-width:2px,color:#052e16
    classDef data fill:#fbcfe8,stroke:#be185d,stroke-width:2px,color:#500724
```

### 3. Approval Gating and Audit Sequence

```mermaid
sequenceDiagram
    autonumber
    actor U as Reviewer
    participant UI as Posts UI
    participant API as Posts Router
    participant VAL as Claim Validator
    participant DB as PostgreSQL

    rect rgb(254, 243, 199)
    Note over U,API: Draft Review and Claim Fix
    U->>UI: Open flagged draft and click Auto-Fix
    UI->>API: PATCH /api/posts/:id (autoFixClaims: true)
    API->>VAL: sanitizeUnsupportedClaims(caption, cta, details)
    VAL-->>API: Sanitized copy + isValid: true
    API->>DB: UPDATE posts + INSERT approval_history (EDITED)
    API-->>UI: Updated post
    end

    rect rgb(220, 252, 231)
    Note over U,DB: Explicit Approval
    U->>UI: Click Approve
    UI->>API: POST /api/posts/:id/approval (action: APPROVE)
    API->>DB: UPDATE posts SET approval_status = 'APPROVED'
    API->>DB: INSERT approval_history (APPROVED, actor, note)
    API-->>UI: Post approved (Publish button unlocked)
    end

    rect rgb(254, 226, 226)
    Note over U,DB: Post-Approval Edit Protection
    U->>UI: Edit caption of an APPROVED post
    UI->>API: PATCH /api/posts/:id
    API->>DB: Reset approval_status to PENDING_REVIEW + log EDITED
    API-->>UI: Re-approval required before publishing
    end
```

### 4. Publishing, Idempotency and Retry Flow

```mermaid
flowchart TB
    P(["POST /api/posts/:id/publish"]):::start --> A{"Post status ==<br/>APPROVED?"}:::check
    A -->|"no"| E1["403 Publishing Blocked<br/>approval required"]:::deny
    A -->|"yes"| I{"idempotency_key<br/>already exists?"}:::check
    I -->|"yes"| REP["Return existing job<br/>idempotentReplays + 1"]:::warn
    I -->|"no"| MODE{"Immediate or<br/>Scheduled?"}:::check
    MODE -->|"scheduled"| SCH["Create job: Scheduled<br/>delay = scheduledAt - now"]:::process
    MODE -->|"immediate"| QUE["Create job: Queued<br/>delay = 0"]:::process

    SCH --> Q["Dispatch to BullMQ + Redis<br/>or In-Process Retry Queue"]:::queue
    QUE --> Q
    Q --> PROC["Status: Processing<br/>call Mock FB / IG Provider"]:::process
    PROC --> RES{"Provider<br/>succeeded?"}:::check
    RES -->|"yes"| PUB["Status: Published<br/>save externalPostId & publishedAt"]:::ok
    RES -->|"no"| ATT{"attempts < 3?"}:::check
    ATT -->|"yes"| BACK["Status: Queued<br/>exponential backoff retry"]:::warn
    BACK --> PROC
    ATT -->|"no"| FAIL["Status: Failed<br/>save lastError, enable manual retry"]:::deny

    classDef start fill:#fde68a,stroke:#b45309,stroke-width:2px,color:#451a03
    classDef check fill:#bfdbfe,stroke:#1d4ed8,stroke-width:2px,color:#172554
    classDef deny fill:#fecaca,stroke:#b91c1c,stroke-width:2px,color:#450a0a
    classDef warn fill:#fed7aa,stroke:#c2410c,stroke-width:2px,color:#431407
    classDef process fill:#c7d2fe,stroke:#4338ca,stroke-width:2px,color:#1e1b4b
    classDef queue fill:#e9d5ff,stroke:#7e22ce,stroke-width:2px,color:#3b0764
    classDef ok fill:#bbf7d0,stroke:#15803d,stroke-width:3px,color:#052e16
```

### 5. Automatic Offline Demo Mode Fallback

```mermaid
flowchart LR
    Action(["User Action in UI"]):::start --> Call["API Client fetch()<br/>5s timeout"]:::process
    Call --> Health{"2xx or 4xx<br/>from Backend?"}:::check
    Health -->|"2xx success"| Live["Live API Mode<br/>render server response"]:::ok
    Health -->|"4xx validation/auth"| Err["Surface exact API<br/>error to user"]:::deny
    Health -->|"5xx or Network Error"| Demo["Switch to Demo Mode<br/>execute on localStorage store"]:::warn
    Demo --> Banner["Show Demo Mode badge<br/>with Retry Backend button"]:::warn

    classDef start fill:#fde68a,stroke:#b45309,stroke-width:2px,color:#451a03
    classDef process fill:#c7d2fe,stroke:#4338ca,stroke-width:2px,color:#1e1b4b
    classDef check fill:#bfdbfe,stroke:#1d4ed8,stroke-width:2px,color:#172554
    classDef ok fill:#bbf7d0,stroke:#15803d,stroke-width:2px,color:#052e16
    classDef deny fill:#fecaca,stroke:#b91c1c,stroke-width:2px,color:#450a0a
    classDef warn fill:#fed7aa,stroke:#c2410c,stroke-width:2px,color:#431407
```

### 6. Database Schema

PostgreSQL stores all posts, approval audit logs, and publishing jobs with foreign-key cascades and a unique idempotency constraint on `publish_jobs.idempotency_key`.

```mermaid
erDiagram
    POSTS ||--o{ APPROVAL_HISTORY : "tracks"
    POSTS ||--o{ PUBLISH_JOBS : "dispatches"

    POSTS {
        text id PK
        text business_name
        text business_details
        text topic
        text target_audience
        text tone
        jsonb platforms "facebook, instagram"
        text caption
        jsonb hashtags
        text cta
        text ai_provider
        jsonb claim_validation "isValid, warnings, checkedAt"
        text approval_status "DRAFT, PENDING_REVIEW, APPROVED, REJECTED"
        timestamptz created_at
        timestamptz updated_at
    }
    APPROVAL_HISTORY {
        text id PK
        text post_id FK
        text action "CREATED, EDITED, REGENERATED, SUBMITTED, APPROVED, REJECTED"
        text actor
        text from_status
        text to_status
        text note
        timestamptz created_at
    }
    PUBLISH_JOBS {
        text id PK
        text post_id FK
        text platform "facebook or instagram"
        text provider_label "Mock Facebook / Instagram Graph API Provider"
        text status "Queued, Scheduled, Processing, Published, Failed"
        text mode "immediate or scheduled"
        timestamptz scheduled_at
        text idempotency_key UK "unique duplicate-publish guard"
        int attempts
        int max_attempts
        boolean simulate_failure
        text external_post_id
        text last_error
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
    }
```

### 7. Deployment Pipeline

```mermaid
flowchart LR
    Dev["Developer<br/>git push"]:::dev --> GH["GitHub<br/>main branch"]:::git

    GH -->|"root: frontend"| V["Vercel<br/>npm install, vite build"]:::deploy
    GH -->|"root: backend"| RN["Render Web Service<br/>npm install, tsc, node dist/index.js"]:::backend

    V --> Live(["Live Frontend<br/>*.vercel.app"]):::live
    RN --> Api(["Live API<br/>*.onrender.com"]):::live

    Live -->|"REST calls<br/>VITE_API_URL"| Api
    Api -->|"CORS allows<br/>CORS_ORIGIN"| Live
    Api --> PG[("Render PostgreSQL<br/>optional")]:::data
    Api -.->|"optional"| RD[("Redis / BullMQ")]:::data
    Api -.->|"optional"| Gem{{"Gemini / OpenAI"}}:::ai
    Hc["Health check<br/>/api/health"]:::check -.-> Api

    classDef dev fill:#fde68a,stroke:#b45309,stroke-width:2px,color:#451a03
    classDef git fill:#e5e7eb,stroke:#374151,stroke-width:2px,color:#111827
    classDef deploy fill:#bfdbfe,stroke:#1d4ed8,stroke-width:2px,color:#172554
    classDef backend fill:#c7d2fe,stroke:#4338ca,stroke-width:2px,color:#1e1b4b
    classDef live fill:#bbf7d0,stroke:#15803d,stroke-width:3px,color:#052e16
    classDef data fill:#fbcfe8,stroke:#be185d,stroke-width:2px,color:#500724
    classDef ai fill:#e9d5ff,stroke:#7e22ce,stroke-width:2px,color:#3b0764
    classDef check fill:#fed7aa,stroke:#c2410c,stroke-width:2px,color:#431407
```

---

## Getting Started

### Option 1: Docker Compose (Recommended)

Run the complete stack (PostgreSQL 16, Redis 7, Node.js backend, and Nginx-served React frontend) with one command.

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/socialflow-ai.git
cd socialflow-ai

# 2. Build and start all containers
docker compose up --build
```

* **Frontend**: [http://localhost:5173](https://www.google.com/search?q=http%3A%2F%2Flocalhost%3A5173)
* **Backend Health Check**: [http://localhost:4000/api/health](https://www.google.com/search?q=http%3A%2F%2Flocalhost%3A4000%2Fapi%2Fhealth)

### Option 2: Local Development (No Docker Required)

#### Prerequisites

* **Node.js 18+** (tested on Node 20) and **npm**

#### 1. Backend

```bash
cd backend
cp .env.example .env      # Windows: copy .env.example .env
npm install
npm run dev
```

The backend runs on `http://localhost:4000`. If PostgreSQL or Redis are not running locally, the backend automatically starts in in-memory + in-process queue mode with seeded demo data.

#### 2. Frontend (new terminal)

```bash
cd frontend
cp .env.example .env      # Windows: copy .env.example .env
npm install
npm run dev
```

The frontend runs on `http://localhost:5173`.

---

## Workflow Walkthrough

| Step | Action in App | What Happens Under the Hood |
| --- | --- | --- |
| **1. Sign In** | Use `demo@socialflow.ai` / `demo1234` | Authenticates via `/api/auth/login` (or offline Demo Mode if backend is unreachable) |
| **2. Generate Content** | Open **AI Studio**, enter business details, topic, audience, tone, and platforms | Generates caption, hashtags, and CTA, then validates all claims against `businessDetails` |
| **3. Validate Claims** | Add an unverified claim like `#1` or `50% off` and click **Save & Re-Validate** | Flags the unsupported phrases with severity and explanation; click **Auto-Fix Claims** to sanitize |
| **4. Approve or Reject** | Open **Posts & Approvals** and click **Approve**, **Reject**, or **Edit / History** | Updates status and appends a timestamped entry to `approval_history`; unlocks publishing only when `APPROVED` |
| **5. Publish or Schedule** | Click **Publish / Schedule**, pick platforms, Immediate/Scheduled, and optional failure simulation | Enforces idempotency via `idempotencyKey`, dispatches to BullMQ (or in-process queue), and retries failures up to 3 times |
| **6. Monitor Dashboard** | Open **Dashboard** to inspect KPIs and job details | Tracks `Queued`, `Scheduled`, `Processing`, `Published`, and `Failed` jobs with one-click manual retry |

---

## REST API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health, active storage mode (`postgresql` or `memory`), and queue mode |
| `POST` | `/api/auth/login` | Demo user login returning session token and user profile |
| `GET` | `/api/dashboard` | KPI counts, recent posts, and recent publishing jobs |
| `GET` | `/api/posts` | List all posts ordered by creation date |
| `GET` | `/api/posts/:id` | Retrieve a single post with its full approval history and publish jobs |
| `POST` | `/api/posts/generate` | Generate AI caption, hashtags, CTA, and claim validation report |
| `POST` | `/api/posts/:id/regenerate` | Regenerate post copy and reset approval status to `DRAFT` |
| `PATCH` | `/api/posts/:id` | Edit post fields, re-run claim validation, or auto-fix unsupported claims |
| `POST` | `/api/posts/:id/approval` | Transition post status (`SUBMIT`, `APPROVE`, `REJECT`) with audit note |
| `POST` | `/api/posts/:id/publish` | Enqueue immediate or scheduled idempotent publish jobs for Facebook/Instagram |
| `GET` | `/api/jobs` | List all publishing jobs (optional `?postId=` filter) |
| `POST` | `/api/jobs/:id/retry` | Manually re-queue a `Failed` publishing job |

---

## Configuration Reference

### Backend (`backend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `4000` | HTTP port for the Express server |
| `NODE_ENV` | `development` | Runtime environment (`development` or `production`) |
| `CORS_ORIGIN` | `*` | Comma-separated allowed frontend origins or `*` |
| `DATABASE_URL` | *(empty)* | Optional PostgreSQL connection string; falls back to in-memory store if omitted |
| `REDIS_URL` | *(empty)* | Optional Redis URL for BullMQ; falls back to in-process retry queue if omitted |
| `GEMINI_API_KEY` | *(empty)* | Optional Google Gemini API key (`gemini-2.0-flash`) |
| `OPENAI_API_KEY` | *(empty)* | Optional OpenAI API key (`gpt-4o-mini`, used if Gemini key is absent) |
| `DEMO_EMAIL` | `demo@socialflow.ai` | Demo login email |
| `DEMO_PASSWORD` | `demo1234` | Demo login password |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:4000` | Base URL of the Render or local backend API |

---

## Testing

The backend test suite runs completely offline with zero external dependencies required.

```bash
cd backend
npm install
npm test
```

Automated tests in `backend/tests/workflow.test.ts` verify:
* Unsupported business claim detection (superlatives, guarantees, percentages) and verified-fact exemptions
* One-click claim auto-sanitization
* Strict approval gating (rejecting publish attempts for unapproved posts)
* Idempotency key deduplication (preventing duplicate publish jobs on replay)
* Scheduled job creation with `Scheduled` initial state

---

## Deployment

The project deploys as two independent services: **Backend on Render** and **Frontend on Vercel**.

### Backend on Render (Web Service)

| Setting | Value |
| --- | --- |
| Root Directory | `backend` |
| Runtime | Node |
| Build Command | `npm install && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

Add `NODE_ENV=production` and `CORS_ORIGIN=*` (plus optional `DATABASE_URL`, `REDIS_URL`, `GEMINI_API_KEY`). Alternatively, use the included `render.yaml` as a Render Blueprint to provision both the web service and a free PostgreSQL database automatically.

### Frontend on Vercel

1. Import the GitHub repository in Vercel and set **Root Directory** to `frontend`.
2. Keep **Framework Preset** as `Vite`, **Build Command** as `npm run build`, and **Output Directory** as `dist`.
3. Add `VITE_API_URL` set to your live Render URL (e.g., `https://socialflow-ai-backend.onrender.com`, no trailing slash).
4. Deploy. Optionally update `CORS_ORIGIN` on Render to your final Vercel URL.

Notes:

* Render's free tier sleeps after 15 minutes of inactivity and can take 30 to 50 seconds on the first cold-start request.
* While Render wakes up (or if offline), the frontend automatically operates in **Demo Mode** so evaluators can test every workflow immediately, then click the **Demo Mode** badge to reconnect to **Live API**.
* `VITE_API_URL` is baked into the Vite bundle at build time; redeploy Vercel if you change it.

---

## Implementation Highlights

* **Zero-Config Resilience**: PostgreSQL, Redis/BullMQ, and Gemini/OpenAI all work in full production mode when configured, and degrade gracefully to in-memory storage, an in-process exponential-retry queue, and a built-in copy generator when omitted.
* **Approval Safety Invariant**: Editing an already-approved post automatically downgrades its status back to `PENDING_REVIEW` and logs the change, preventing unreviewed edits from reaching social platforms.
* **Database-Backed Idempotency**: Every publish job derives or accepts an `idempotency_key` enforced with a `UNIQUE` constraint, guaranteeing at-most-once job creation per publish intent.
* **Observable Mock Publishing**: Mock Facebook and Instagram providers are explicitly labelled in both API payloads and UI tables, with a built-in failure simulator to demonstrate automatic 3x exponential retries and manual job recovery.
* **Containerized Parity**: `docker-compose.yml` mirrors production with PostgreSQL 16, Redis 7, a compiled Node.js backend container, and a multi-stage Nginx frontend container.

---

## Project Structure

```text
socialflow-ai/
├── backend/
│   ├── src/
│   │   ├── db/
│   │   │   ├── schema.sql          # PostgreSQL DDL for posts, approval_history, publish_jobs
│   │   │   └── store.ts            # PostgreSQL adapter, in-memory fallback, and demo seed data
│   │   ├── middleware/
│   │   │   ├── auth.ts             # Demo bearer token middleware
│   │   │   └── errorHandler.ts     # Centralized Zod & HTTP error formatting
│   │   ├── routes/
│   │   │   ├── auth.ts             # /api/auth/login
│   │   │   ├── dashboard.ts        # /api/dashboard KPIs and recent activity
│   │   │   ├── jobs.ts             # /api/jobs listing and manual retry
│   │   │   └── posts.ts            # /api/posts CRUD, AI generation, approval, publish
│   │   ├── services/
│   │   │   ├── aiService.ts        # Gemini, OpenAI, and local fallback generator
│   │   │   ├── claimValidator.ts   # Unsupported business claim detector and sanitizer
│   │   │   ├── mockPublisher.ts    # Labelled Mock Facebook & Instagram Graph API providers
│   │   │   └── publishQueue.ts     # BullMQ + Redis queue with in-process retry fallback
│   │   ├── app.ts                  # Express app, CORS, health check, route mounting
│   │   ├── config.ts               # Environment configuration
│   │   ├── index.ts                # Server bootstrap
│   │   └── types.ts                # Shared backend TypeScript domain interfaces
│   ├── tests/
│   │   └── workflow.test.ts        # Vitest unit & workflow integration tests
│   ├── Dockerfile                  # Backend container image
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── DashboardView.tsx   # KPI cards and live job status table
│   │   │   ├── GeneratorView.tsx   # AI Content Studio, claim warnings, and editor
│   │   │   ├── LoginView.tsx       # Pre-filled demo login screen
│   │   │   ├── PostDetailModal.tsx # Post editor, job metadata, and approval audit timeline
│   │   │   ├── PostsView.tsx       # Filterable post library with approval controls
│   │   │   └── PublishModal.tsx    # Platform picker, scheduler, idempotency, failure toggle
│   │   ├── data/
│   │   │   └── demoStore.ts        # Interactive localStorage Demo Mode engine
│   │   ├── services/
│   │   │   └── api.ts              # Unified API client with automatic Demo Mode fallback
│   │   ├── App.tsx                 # Main shell, navigation, Demo Mode banner, job polling
│   │   └── types.ts                # Frontend domain types
│   ├── Dockerfile                  # Multi-stage Vite build served by Nginx
│   ├── nginx.conf                  # SPA fallback routing for Docker
│   ├── vercel.json                 # SPA rewrites for Vercel
│   ├── package.json
│   └── .env.example
├── docker-compose.yml              # PostgreSQL + Redis + Backend + Frontend orchestration
├── render.yaml                     # Render Blueprint (Backend + Free PostgreSQL)
└── README.md
```

---

