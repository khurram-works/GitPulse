# GitPulse MVP

GitPulse turns a product idea or repository context into structured, version-controlled Markdown engineering artifacts (`SPEC.md`, `AGENTS.md`, `TASKS.md`, and `README.md`).

## Control Plane Files
- `SPEC.md` — Product scope, data models, API contracts, and validation rules
- `AGENTS.md` — Coding conventions, directory boundaries, and AST rules for AI agents
- `TASKS.md` — Phased build checklist from zero to MVP

## Planned Stack
- **Frontend & API:** Next.js (App Router), TypeScript, Tailwind CSS
- **Markdown AST:** `unified`, `remark-parse`, `remark-gfm`, `remark-stringify`
- **Database:** PostgreSQL + Prisma

## Getting Started (Phase 1+)
1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in your environment variables.

3. Run the development server:

   ```bash
   npm run dev
   ```