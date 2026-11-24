# AGENTS.md — Repository Rules & Engineering Standards

## 1. Prime Directive
Read `SPEC.md` and `TASKS.md` before modifying any code. Never implement features marked **Out of Scope** in `SPEC.md` without explicit human approval.

## 2. Tech Stack & Directory Conventions
- Language: Strict TypeScript (`"strict": true` in `tsconfig.json`). Never use `any`; define explicit interfaces in `src/types/`.
- Framework: Next.js App Router (`src/app/`). Keep Route Handlers thin; put business logic in `src/lib/`.
- Folder Structure:
  - `src/app/api/` — Next.js Route Handlers only
  - `src/lib/llm/` — Prompt templates and streaming LLM client
  - `src/lib/markdown/` — `unified` / `remark` AST parsers, validators, and task-checkbox togglers
  - `src/lib/db/` — Prisma client singleton and data access helpers
  - `src/components/` — Reusable React UI components
  - `src/types/` — Shared TypeScript types and API contracts

## 3. Coding & Component Rules
- Keep React components focused and modular; extract Markdown parsing logic into `src/lib/markdown/` rather than inside JSX components.
- Validate all incoming API payloads on the server before invoking an LLM or database query.
- Never hardcode API keys, secrets, or database URLs. Read strictly from `process.env`.

## 4. Markdown Handling Rules
- Always parse and mutate `.md` task checkboxes (`- [ ]` / `- [x]`) via the `unified` + `remark-gfm` AST utilities in `src/lib/markdown/`—never via fragile regex replacements.
- Ensure every generated `.md` file starts with a single `#` H1 heading and uses consistent `##` H2 section headers.

## 5. Verification Commands
Before marking any task complete in `TASKS.md`, run:
- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`