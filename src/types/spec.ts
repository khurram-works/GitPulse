export type ArtifactFilename = "SPEC.md" | "AGENTS.md" | "TASKS.md" | "README.md";

export type GenerateTarget = ArtifactFilename | "ALL";

export interface GenerateSpecRequest {
  title: string;
  promptInput: string;
  stackNotes?: string;
  targetFile: GenerateTarget;
}

export interface StreamChunkEvent {
  file: ArtifactFilename;
  chunk?: string;
  done?: boolean;
  error?: string;
}