# Socialvert Ops — Employee Productivity & Client Progress Automation System

Event-driven, scalable operations platform built for **Socialvert's** Content Strategists, Video Editors, and Account Leads.

## Monorepo Structure

```text
socialvert-ops/
├── packages/
│   ├── shared/   # Zod schemas, SLA escalation rules, role templates, SHA-256 hash & TZ utils
│   └── db/       # Drizzle ORM PostgreSQL schema, indexes, migrations & seed script
├── apps/
│   ├── api/      # Fastify 5 REST API + Redis SSE stream + BullMQ producers + rate limiting
│   ├── bot/      # Discord.js v14 bot (/sod, /eod, /blocker, /task-new, /client-status, /weekly-report)
│   ├── worker/   # BullMQ workers (SLA scanner cron, coalesced Google Sheets batch sync, Map-Reduce AI, notifications)
│   └── web/      # Next.js 15 App Router dashboard (Pulse, Clients, Team, AI Weekly Insights)
└── tests/        # Vitest unit & verification suite
```

## Quick Start (5 Minutes)

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```
2. **Install dependencies & build packages:**
   ```bash
   pnpm install
   pnpm build
   ```
3. **Start PostgreSQL & Redis (Docker):**
   ```bash
   docker compose up -d postgres redis
   ```
4. **Push schema & seed sample agency data:**
   ```bash
   pnpm db:push
   pnpm db:seed
   ```
5. **Run all apps locally:**
   ```bash
   pnpm dev
   ```
   - Operations Dashboard: `http://localhost:3000`
   - Fastify API & Health: `http://localhost:4000/health`

## Offline / Local Demo Mode
- If `GOOGLE_PRIVATE_KEY` or `OPENAI_API_KEY` are omitted, the worker automatically logs coalesced `spreadsheets.values.batchUpdate` payloads and runs a deterministic Map-Reduce AI report fallback passing strict Zod schemas—allowing complete end-to-end testing without paid keys.
- Use the **Live Pipeline Simulator** on `http://localhost:3000` to dispatch `/sod` and `/eod` events live over SSE even without connecting a Discord server.
