"use client";

import { useState } from "react";
import type { ArtifactFilename, GenerateTarget, StreamChunkEvent } from "@/types/spec";

const TARGET_OPTIONS: GenerateTarget[] = ["SPEC.md", "AGENTS.md", "TASKS.md", "README.md", "ALL"];

export function SpecGenerator() {
  const [title, setTitle] = useState("");
  const [promptInput, setPromptInput] = useState("");
  const [stackNotes, setStackNotes] = useState("Next.js, TypeScript, Tailwind CSS, PostgreSQL");
  const [targetFile, setTargetFile] = useState<GenerateTarget>("SPEC.md");
  const [outputByFile, setOutputByFile] = useState<Partial<Record<ArtifactFilename, string>>>({});
  const [activeTab, setActiveTab] = useState<ArtifactFilename>("SPEC.md");
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setCopied(false);
    setIsGenerating(true);

    if (targetFile !== "ALL") {
      setActiveTab(targetFile);
      setOutputByFile((prev) => ({ ...prev, [targetFile]: "" }));
    } else {
      setOutputByFile({});
    }

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, promptInput, stackNotes, targetFile })
      });

      if (!res.ok) {
        const errData = (await res.json()) as { error?: string };
        throw new Error(errData.error || "Request failed");
      }

      if (!res.body) {
        throw new Error("No response stream received");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let firstFileSeen = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const line = rawEvent.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          const ev = JSON.parse(jsonStr) as StreamChunkEvent;

          if (!firstFileSeen && ev.file) {
            setActiveTab(ev.file);
            firstFileSeen = true;
          }

          if (ev.error) {
            setErrorMsg(ev.error);
          }

          if (ev.chunk) {
            setOutputByFile((prev) => ({
              ...prev,
              [ev.file]: `${prev[ev.file] ?? ""}${ev.chunk}`
            }));
          }
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleCopy() {
    const text = outputByFile[activeTab] ?? "";
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const currentMarkdown = outputByFile[activeTab] ?? "";

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">GitPulse MVP — Spec Generator</h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Turn a raw project idea into a structured Markdown engineering artifact.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={handleGenerate} className="space-y-4 rounded-lg border border-neutral-200 p-5 dark:border-neutral-800">
          <div>
            <label className="block text-sm font-medium">Project Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Smart Expense Tracker"
              className="mt-1 w-full rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium">Project Idea *</label>
            <textarea
              rows={4}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="Describe what the app does, who uses it, and core workflows (at least 15 chars)..."
              className="mt-1 w-full rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium">Stack Notes</label>
            <input
              type="text"
              value={stackNotes}
              onChange={(e) => setStackNotes(e.target.value)}
              className="mt-1 w-full rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium">Artifact Target</label>
            <select
              value={targetFile}
              onChange={(e) => setTargetFile(e.target.value as GenerateTarget)}
              className="mt-1 w-full rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
            >
              {TARGET_OPTIONS.map((opt) => (
                <option key={opt} value={opt} className="text-black">
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {errorMsg && <p className="text-sm text-red-600 dark:text-red-400">{errorMsg}</p>}

          <button
            type="submit"
            disabled={isGenerating}
            className="w-full rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
          >
            {isGenerating ? "Generating..." : "Generate Markdown"}
          </button>
        </form>

        <section className="flex flex-col rounded-lg border border-neutral-200 p-5 dark:border-neutral-800">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {(["SPEC.md", "AGENTS.md", "TASKS.md", "README.md"] as ArtifactFilename[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    activeTab === tab
                      ? "bg-black text-white dark:bg-white dark:text-black"
                      : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              disabled={!currentMarkdown}
              className="rounded border border-neutral-300 px-2.5 py-1 text-xs font-medium disabled:opacity-40 dark:border-neutral-700"
            >
              {copied ? "Copied" : "Copy .md"}
            </button>
          </div>

          <pre className="h-80 flex-1 overflow-auto rounded bg-neutral-950 p-4 font-mono text-xs text-neutral-100">
            {currentMarkdown || "Generated Markdown will stream here..."}
          </pre>
        </section>
      </div>
    </main>
  );
}