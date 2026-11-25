import type { ArtifactFilename, GenerateSpecRequest } from "@/types/spec";

export function resolveTargetFiles(targetFile: GenerateSpecRequest["targetFile"]): ArtifactFilename[] {
  if (targetFile === "ALL") {
    return ["SPEC.md", "AGENTS.md", "TASKS.md", "README.md"];
  }
  return [targetFile];
}

function buildSystemPrompt(filename: ArtifactFilename): string {
  return [
    "You are a principal software architect generating deterministic Markdown engineering artifacts.",
    `Target file: ${filename}.`,
    "Start with a single `#` H1 heading and use clean `##` H2 sections.",
    "Include concrete technical details, edge cases, and actionable items. Do not wrap the entire document in outer code fences."
  ].join(" ");
}

function buildUserPrompt(req: GenerateSpecRequest, filename: ArtifactFilename): string {
  return [
    `Project Title: ${req.title.trim() || "Untitled Project"}`,
    `Product Description: ${req.promptInput.trim()}`,
    `Preferred Stack: ${req.stackNotes?.trim() || "TypeScript, Next.js, PostgreSQL"}`,
    `Generate a complete, practical ${filename} for this project.`
  ].join("\n");
}

export function createSpecStream(req: GenerateSpecRequest): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const files = resolveTargetFiles(req.targetFile);
  const apiKey = process.env.LLM_API_KEY?.trim();
  const baseUrl = (process.env.LLM_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = process.env.LLM_MODEL?.trim() || "gpt-4o-mini";

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      try {
        for (const file of files) {
          if (!apiKey || apiKey === "your_api_key_here") {
            const sample = `# ${req.title.trim() || "Project"} — ${file}\n\n## Overview\n${req.promptInput.trim()}\n\n## Stack\n- ${req.stackNotes?.trim() || "TypeScript, Next.js, PostgreSQL"}\n\n## Next Steps\n- [ ] Configure a real LLM_API_KEY in .env.local\n- [ ] Refine requirements and acceptance criteria\n`;
            sendEvent({ file, chunk: sample });
            sendEvent({ file, done: true });
            continue;
          }

          const response = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify({
              model,
              stream: true,
              messages: [
                { role: "system", content: buildSystemPrompt(file) },
                { role: "user", content: buildUserPrompt(req, file) }
              ]
            })
          });

          if (!response.ok || !response.body) {
            throw new Error(`Upstream LLM request failed with status ${response.status}`);
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const dataStr = trimmed.slice(5).trim();
              if (dataStr === "[DONE]") continue;

              const parsed = JSON.parse(dataStr) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const deltaText = parsed.choices?.[0]?.delta?.content;
              if (deltaText) {
                sendEvent({ file, chunk: deltaText });
              }
            }
          }

          sendEvent({ file, done: true });
        }

        controller.close();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Streaming generation failed";
        sendEvent({ file: files[0], error: message, done: true });
        controller.close();
      }
    }
  });
}