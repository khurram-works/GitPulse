"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  extractTaskItems,
  toggleTaskCheckboxInMarkdown,
  validateSpecStructure,
} from "@/lib/markdown/astEngine";
import type {
  ArtifactFilename,
  GenerateTarget,
  StreamChunkEvent,
} from "@/types/spec";

const TARGET_OPTIONS: GenerateTarget[] = [
  "SPEC.md",
  "AGENTS.md",
  "TASKS.md",
  "README.md",
  "ALL",
];

interface SavedArtifact {
  id: string;
  projectId: string;
  filename: string;
  content: string;
}

interface SavedProject {
  id: string;
  title: string;
  promptInput: string;
  stackNotes: string | null;
  artifacts: SavedArtifact[];
}

export function SpecGenerator() {
  const [title, setTitle] = useState("");
  const [promptInput, setPromptInput] = useState("");
  const [stackNotes, setStackNotes] = useState(
    "Next.js, TypeScript, Tailwind CSS, PostgreSQL",
  );
  const [targetFile, setTargetFile] = useState<GenerateTarget>("SPEC.md");
  const [outputByFile, setOutputByFile] = useState<
    Partial<Record<ArtifactFilename, string>>
  >({});
  const [artifactIdsByFile, setArtifactIdsByFile] = useState<
    Partial<Record<ArtifactFilename, string>>
  >({});
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>([]);
  const [activeTab, setActiveTab] = useState<ArtifactFilename>("SPEC.md");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const refreshSavedProjects = useCallback(async () => {
    try {
      const res = await fetch("/api/projects");
      if (!res.ok) return;
      const data = (await res.json()) as { projects?: SavedProject[] };
      if (Array.isArray(data.projects)) {
        setSavedProjects(data.projects);
      }
    } catch {
      // Ignore error if DB is not yet started
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function initLoad() {
      try {
        const res = await fetch("/api/projects");
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { projects?: SavedProject[] };
        if (!cancelled && Array.isArray(data.projects)) {
          setSavedProjects(data.projects);
        }
      } catch {
        // Ignore initial load error if DB is not yet started
      }
    }

    void initLoad();

    return () => {
      cancelled = true;
    };
  }, []);
  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setCopied(false);
    setIsGenerating(true);
    setActiveProjectId(null);
    setArtifactIdsByFile({});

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
        body: JSON.stringify({ title, promptInput, stackNotes, targetFile }),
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
              [ev.file]: `${prev[ev.file] ?? ""}${ev.chunk}`,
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

  async function handleSaveProject() {
    setErrorMsg(null);
    setStatusMsg(null);
    setIsSaving(true);

    const artifactsToSave = (
      Object.entries(outputByFile) as Array<
        [ArtifactFilename, string | undefined]
      >
    )
      .filter((entry): entry is [ArtifactFilename, string] =>
        Boolean(entry[1] && entry[1].trim().length > 0),
      )
      .map(([filename, content]) => ({ filename, content }));

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          promptInput,
          stackNotes,
          artifacts: artifactsToSave,
        }),
      });

      const data = (await res.json()) as {
        project?: SavedProject;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error || "Failed to save project");
      }

      setActiveProjectId(data.project.id);
      const idMap: Partial<Record<ArtifactFilename, string>> = {};
      for (const art of data.project.artifacts) {
        idMap[art.filename as ArtifactFilename] = art.id;
      }
      setArtifactIdsByFile(idMap);
      setStatusMsg(`Saved "${data.project.title}" to PostgreSQL.`);
      await refreshSavedProjects();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save project",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleSelectSavedProject(proj: SavedProject) {
    setErrorMsg(null);
    setStatusMsg(`Loaded "${proj.title}".`);
    setActiveProjectId(proj.id);
    setTitle(proj.title);
    setPromptInput(proj.promptInput);
    setStackNotes(proj.stackNotes ?? "");

    const nextOutput: Partial<Record<ArtifactFilename, string>> = {};
    const nextIds: Partial<Record<ArtifactFilename, string>> = {};

    for (const art of proj.artifacts) {
      const fname = art.filename as ArtifactFilename;
      nextOutput[fname] = art.content;
      nextIds[fname] = art.id;
    }

    setOutputByFile(nextOutput);
    setArtifactIdsByFile(nextIds);
    const firstArtifact = proj.artifacts[0]?.filename as
      | ArtifactFilename
      | undefined;
    if (firstArtifact) {
      setActiveTab(firstArtifact);
    }
  }

  async function handleToggleTask(taskIndex: number) {
    const current = outputByFile[activeTab] ?? "";
    if (!current) return;

    const updated = toggleTaskCheckboxInMarkdown(current, taskIndex);
    setOutputByFile((prev) => ({
      ...prev,
      [activeTab]: updated,
    }));

    const artifactId = artifactIdsByFile[activeTab];
    if (artifactId) {
      try {
        await fetch(`/api/artifacts/${artifactId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: updated }),
        });
      } catch {
        // Keep local state responsive even if network patch fails
      }
    }
  }

  async function handleCopy() {
    const text = outputByFile[activeTab] ?? "";
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function handleDownloadMd() {
    const text = outputByFile[activeTab] ?? "";
    if (!text) return;
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = activeTab;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  const currentMarkdown = outputByFile[activeTab] ?? "";
  const hasAnyGeneratedContent = Object.values(outputByFile).some(
    (val) => typeof val === "string" && val.trim().length > 0,
  );

  const tasks = useMemo(() => {
    if (!currentMarkdown) return [];
    return extractTaskItems(currentMarkdown);
  }, [currentMarkdown]);

  const structureCheck = useMemo(() => {
    if (!currentMarkdown) return null;
    return validateSpecStructure(currentMarkdown);
  }, [currentMarkdown]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">
          GitPulse MVP — Spec & AST Workspace
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Generate structured Markdown artifacts, toggle AST checklists, save to
          PostgreSQL, and download `.md` files.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-lg border border-neutral-200 p-5 dark:border-neutral-800"
        >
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

          {errorMsg && (
            <p className="text-sm text-red-600 dark:text-red-400">{errorMsg}</p>
          )}
          {statusMsg && (
            <p className="text-sm text-emerald-700 dark:text-emerald-400">
              {statusMsg}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isGenerating}
              className="flex-1 rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
            >
              {isGenerating ? "Generating..." : "Generate Markdown"}
            </button>

            <button
              type="button"
              onClick={handleSaveProject}
              disabled={isSaving || !hasAnyGeneratedContent}
              className="rounded border border-neutral-300 px-4 py-2 text-sm font-medium disabled:opacity-40 dark:border-neutral-700"
            >
              {isSaving ? "Saving..." : "Save Project"}
            </button>
          </div>

          {savedProjects.length > 0 && (
            <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Saved Projects ({savedProjects.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {savedProjects.map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => handleSelectSavedProject(proj)}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${
                      activeProjectId === proj.id
                        ? "bg-black text-white dark:bg-white dark:text-black"
                        : "bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200"
                    }`}
                  >
                    {proj.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>

        <section className="flex flex-col space-y-4 rounded-lg border border-neutral-200 p-5 dark:border-neutral-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  "SPEC.md",
                  "AGENTS.md",
                  "TASKS.md",
                  "README.md",
                ] as ArtifactFilename[]
              ).map((tab) => (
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

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!currentMarkdown}
                className="rounded border border-neutral-300 px-2.5 py-1 text-xs font-medium disabled:opacity-40 dark:border-neutral-700"
              >
                {copied ? "Copied" : "Copy .md"}
              </button>

              <button
                type="button"
                onClick={handleDownloadMd}
                disabled={!currentMarkdown}
                className="rounded border border-neutral-300 px-2.5 py-1 text-xs font-medium disabled:opacity-40 dark:border-neutral-700"
              >
                Download .md
              </button>
            </div>
          </div>

          {structureCheck && (
            <div className="rounded border border-neutral-200 p-3 text-xs dark:border-neutral-800">
              <p className="font-medium">
                H1 Title: {structureCheck.hasH1Title ? "Present" : "Missing"} ·
                Sections Found: {structureCheck.foundH2Headings.length}
              </p>
              {activeTab === "SPEC.md" &&
                structureCheck.missingRecommendedSections.length > 0 && (
                  <p className="mt-1 text-amber-700 dark:text-amber-400">
                    Suggested sections to add:{" "}
                    {structureCheck.missingRecommendedSections.join(", ")}
                  </p>
                )}
            </div>
          )}

          {tasks.length > 0 && (
            <div className="rounded border border-neutral-200 p-3 dark:border-neutral-800">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Interactive Checklist ({tasks.filter((t) => t.checked).length}/
                {tasks.length} done)
              </p>
              <ul className="space-y-1.5 text-sm">
                {tasks.map((task) => (
                  <li key={task.index} className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={task.checked}
                      onChange={() => handleToggleTask(task.index)}
                      className="mt-1 h-4 w-4 cursor-pointer"
                    />
                    <span
                      className={task.checked ? "line-through opacity-60" : ""}
                    >
                      {task.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <pre className="h-64 flex-1 overflow-auto rounded bg-neutral-950 p-4 font-mono text-xs text-neutral-100">
            {currentMarkdown || "Generated Markdown will stream here..."}
          </pre>
        </section>
      </div>
    </main>
  );
}
