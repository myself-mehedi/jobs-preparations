# JobPrep Pro — Role-Gated Exam Preparation Portal (BBS SA/JSA & Govt Jobs)

A full-stack, role-gated **Student (`/app`)** and **Admin (`/admin`)** exam preparation portal built with **React 19 + TypeScript + Tailwind CSS v4 + KaTeX + Recharts + Firebase Auth/Firestore/Storage + Express/Vercel API**, pre-seeded for **BBS Statistical Assistant (SA) & Junior Statistical Assistant (JSA) 2026–2027** recruitment preparation.

## Architecture Overview

### Student Side (`/app`)
- **Dashboard:** Countdown to exam date, today's assigned 25-day sprint tasks, recent mock scores, Merit-Zone classification (`40/80` statutory pass vs `65+/80` safe merit), and an automated **Weakest Subject** alert card.
- **25-Day Study Roadmap:** Phase-structured checklist (Phases 1–3, 4 daily blocks: Math & Basic Stats, Bangla, English, GK/Science/ICT/BBS Data) with persisted completion & streak tracking.
- **Mock Test Arena:**
  - **MCQ Mode:** Server-anchored `startedAt` countdown (refresh-proof), instant `localStorage` auto-save + periodic cloud sync, color-coded Question Navigator Palette (answered / skipped / marked for review), configurable negative marking (`-0.25` / `-0.50`), secret answer key strictly blocked during active exam, server-graded breakdown & Bangla + KaTeX explanations on submit.
  - **Written Mode:** Strict 90-minute timer with section pace budgets, full question paper with UTF-8 Bangla (*Hind Siliguri* / *Noto Sans Bengali*) + KaTeX math (`$x^3 - 6x^2 + 11x - 6$`), typed responses + handwritten answer-script photo/PDF upload, and post-submit self-grading against the official marking rubric.
- **Analytics & Mistake Vault:** Recharts subject-wise accuracy & score trend charts, attempt history, and an **Automated Mistake Vault** where wrong MCQ items clear in **Mistake Practice Mode** only after being answered correctly **twice in a row**.
- **Diagnostic & Resource Hub:** Admin-published personalized HTML/Markdown diagnostic guides with recovery checklists, searchable **BBS 2025–2026 Official Data Dossier** (with Active Recall blur mode), empirical 2016–2025 weightage charts, ranked NCTB Chapter Matrix, and Viva Voce Document Checklist.

### Admin Side (`/admin`)
- **Exam & Question Builder:** Create/edit/publish MCQ & Written exams, configure negative marking & batch targets, bulk-import questions via **JSON or CSV**, live Bangla + KaTeX preview, split secret answer keys, and 1-click **Seed Official BBS 2026–27 Pack**.
- **Student & Batch Manager:** Create exam batches, assign students to batches, flag inactive students (&ge;3 days), and reset locked exam attempts.
- **Written Grading & Diagnostic Publisher:** Side-by-side grading desk for student scripts (typed answers & uploaded photos/PDFs) with section-wise marks (`/20` per section) & examiner remarks, plus an HTML/Markdown Diagnostic Guide Publisher targeting a specific student or entire batch.
- **Cohort Analytics:** Average mock scores chart, student leaderboard rankings, Merit-Zone rate, and **Most Missed Questions** across the cohort to spot teaching gaps.

## Core Security & Firebase Configuration

- **Firebase Project:** `job-preparations` (configured in `firebase-config.json` and `.firebaserc`).
- **Firestore Security Rules (`firestore.rules`):**
  - Default-deny safety net with verified Admin RBAC (`mehedi.oarcreative@gmail.com` or `/admins/{uid}`).
  - Anti-escalation locks on `users/{uid}` (students cannot elevate `role` or alter `batchIds`).
  - Split paper collections: `exams/{examId}/paper/questions` contains zero answer keys; `exams/{examId}/paper/answerKey` is strictly gated on an existing `attempts/${examId}_${uid}` document in `submitted` or `graded` status.
  - Server-timestamp enforcement (`startedAt == request.time`, `submittedAt == request.time`).

## Getting Started Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` (or the live Firebase Hosting site at `https://job-preparations.web.app`). Sign in with your verified administrator Google account (`mehedi.oarcreative@gmail.com`) to access `/admin`, click **Publish BBS 2026–27 Pack** to initialize the batches, 25-day plan, 3 official mocks, and diagnostic guide in Firestore, and invite students to register on `/app`.

## Scripts

- `npm run dev` — Starts local Express + Vite full-stack server with `/api/grade-attempt` & `/api/health`.
- `npm run typecheck` — Runs `tsc --noEmit`.
- `npm test` — Runs Vitest unit tests for grading, timer, Mistake Vault 2-in-a-row mastery, and CSV/JSON bulk importers.
- `npm run build` — Production Vite bundle (deployable to Vercel or Firebase Hosting).
