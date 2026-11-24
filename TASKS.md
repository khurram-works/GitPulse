# GitPulse MVP — Task Checklist (`TASKS.md`)

## Phase 0: Repository & Control Plane
- [x] Initialize Git repository on `main` and create root Markdown files
- [x] Draft `SPEC.md` defining scope, Prisma models, SSE stream format, and API contracts
- [x] Draft `AGENTS.md` defining directory rules, TypeScript constraints, and AST rules
- [x] Draft `TASKS.md` and `README.md`
- [ ] Commit Phase 0 control plane (`git add . && git commit -m "docs: add Phase 0 control plane"`)

## Phase 1: Vertical Slice (Text-to-Spec)
- [ ] Initialize Next.js (App Router) + TypeScript + Tailwind CSS in `gitpulse-mvp`
- [ ] Configure `.env.local` (gitignored) and add `.env.example` with required variables
- [ ] Create shared TypeScript types in `src/types/spec.ts`
- [ ] Implement `POST /api/generate` with payload validation and `text/event-stream` response
- [ ] Build basic single-page UI to submit a prompt, stream raw Markdown, and copy output

## Phase 2: Markdown AST Engine & Validation
- [ ] Install `unified`, `remark-parse`, `remark-gfm`, and `remark-stringify`
- [ ] Implement AST helpers in `src/lib/markdown/` to extract task items, toggle checkboxes, and check required sections
- [ ] Render interactive checklist items in the UI that toggle `- [ ]` to `- [x]` via AST mutation

## Phase 3: Persistence & Export Polish
- [ ] Set up PostgreSQL and Prisma schema (`Project` and `Artifact` models) and run initial migration
- [ ] Implement `GET /api/projects`, `POST /api/projects`, and `PATCH /api/artifacts/[id]`
- [ ] Add `.md` file download action per artifact and verify `npm run lint`, `npx tsc --noEmit`, and `npm run build`