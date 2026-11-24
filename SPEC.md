# GitPulse MVP — System Specification (`SPEC.md`)

## 1. Overview & Goal
GitPulse is a web application that converts a short product description or repository file summary into four deterministic, AI-ready Markdown engineering artifacts: `SPEC.md`, `AGENTS.md`, `TASKS.md`, and `README.md`.

## 2. MVP Scope Boundaries

### In Scope
- Single-page workspace accepting a project idea, tech stack constraints, and optional file tree/snippet context.
- Streaming generation of four distinct `.md` artifacts via a single backend endpoint.
- Client-side Markdown AST parsing (`unified` + `remark-parse` + `remark-gfm`) to extract `- [ ]` task checklists and verify required sections.
- PostgreSQL persistence for saved projects, generated `.md` files, and checklist toggle states.
- One-click copy and `.md` file download per artifact.

### Out of Scope (Non-Goals)
- Multi-user authentication, OAuth, or team workspaces.
- Direct GitHub OAuth write-back or automated PR creation.
- Multi-agent autonomous code execution inside GitPulse itself.

## 3. Tech Stack
- **Framework:** Next.js (App Router) + TypeScript
- **Styling:** Tailwind CSS
- **Markdown AST:** `unified`, `remark-parse`, `remark-gfm`, `remark-stringify`
- **Database & ORM:** PostgreSQL + Prisma
- **LLM Integration:** OpenAI-compatible streaming chat completions API

## 4. Data Model (PostgreSQL / Prisma)

```prisma
model Project {
  id          String     @id @default(cuid())
  title       String
  promptInput String     @db.Text
  stackNotes  String?    @db.Text
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
  artifacts   Artifact[]
}

model Artifact {
  id        String   @id @default(cuid())
  projectId String
  filename  String   // "SPEC.md" | "AGENTS.md" | "TASKS.md" | "README.md"
  content   String   @db.Text
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  project   Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@unique([projectId, filename])
}
```

## 5. API Contracts

### POST /api/generate
Generates one or all four `.md` artifacts from user input and streams progress via Server-Sent Events (`text/event-stream`).

**Request Body (`application/json`):**

```json
{
  "title": "Smart Expense Tracker",
  "promptInput": "A personal finance tracker with receipt categorization and monthly budget alerts.",
  "stackNotes": "Next.js, TypeScript, PostgreSQL, Tailwind CSS",
  "targetFile": "SPEC.md"
}
```

> **Note:** `targetFile` accepts `"SPEC.md"`, `"AGENTS.md"`, `"TASKS.md"`, `"README.md"`, or `"ALL"`.

**Stream Event Format (`text/event-stream`):**

```text
data: {"file":"SPEC.md","chunk":"# Smart Expense Tracker\n\n"}

data: {"file":"SPEC.md","done":true}
```

### GET /api/projects & POST /api/projects
- **GET /api/projects:** Returns a list of saved projects ordered by `updatedAt DESC`.
- **POST /api/projects:** Saves a new project along with its generated `Artifact` records.

### PATCH /api/artifacts/[id]
Updates an artifact's raw Markdown content (used when toggling `- [ ]` to `- [x]` in `TASKS.md` or editing text).

## 6. Edge Cases & Validation Rules
- **Empty or short prompt:** Reject `promptInput` under 15 characters with HTTP 400 and `{ "error": "Provide at least 15 characters describing your project." }`.
- **Missing API key:** Fail fast on the server with HTTP 500 and a clear configuration error without leaking environment details.
- **Malformed Markdown output:** AST parser must safely handle incomplete code fences during live streaming without throwing uncaught exceptions.