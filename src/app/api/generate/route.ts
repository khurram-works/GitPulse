import { NextResponse } from "next/server";
import { createSpecStream } from "@/lib/llm/streamSpec";
import type { GenerateSpecRequest, GenerateTarget } from "@/types/spec";

const VALID_TARGETS: GenerateTarget[] = ["SPEC.md", "AGENTS.md", "TASKS.md", "README.md", "ALL"];

export async function POST(request: Request) {
  let body: Partial<GenerateSpecRequest>;

  try {
    body = (await request.json()) as Partial<GenerateSpecRequest>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const promptInput = typeof body.promptInput === "string" ? body.promptInput.trim() : "";
  if (promptInput.length < 15) {
    return NextResponse.json(
      { error: "Provide at least 15 characters describing your project." },
      { status: 400 }
    );
  }

  const targetFile: GenerateTarget =
    body.targetFile && VALID_TARGETS.includes(body.targetFile) ? body.targetFile : "SPEC.md";

  const payload: GenerateSpecRequest = {
    title: typeof body.title === "string" ? body.title : "Untitled Project",
    promptInput,
    stackNotes: typeof body.stackNotes === "string" ? body.stackNotes : "",
    targetFile
  };

  const stream = createSpecStream(payload);

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}