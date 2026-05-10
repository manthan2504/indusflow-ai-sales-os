# ENCON AI Sales Copilot

ENCON AI Sales Copilot is a production-oriented portfolio SaaS monorepo for industrial B2B sales teams. It is designed to support lead management, structured meeting notes, quotations, follow-ups, reminders, pipeline visibility, and AI-assisted sales intelligence workflows.

## Project Architecture

```text
ENCON-AI-Sales-Copilot/
├── docs/         # Product and technical documentation
├── frontend/     # Next.js App Router client application
├── backend/      # Express API service
├── database/     # Schema, migrations, and seed assets
├── prompts/      # AI prompt templates (reserved)
├── shared/       # Cross-package types and interfaces
├── .gitignore
├── package.json
└── README.md
```

## Tech Stack

- Frontend: Next.js (App Router), React, Tailwind CSS, Framer Motion, TypeScript
- Backend: Node.js, Express.js, TypeScript
- Database: PostgreSQL
- Authentication: JWT (to be implemented in feature phase)

## Setup

### 1) Install dependencies

```bash
npm install
```

### 2) Start frontend

```bash
npm run dev:frontend
```

### 3) Start backend

```bash
npm run dev:backend
```

## Current Scope

This repository currently includes enterprise-grade scaffolding only:

- Monorepo package structure and shared workspace strategy
- Frontend dashboard shell and route placeholders
- Backend service layering and health-check API
- Database folder conventions for upcoming schema and migration work

Business features are intentionally not implemented yet.
