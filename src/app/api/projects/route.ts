import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import type { ArtifactFilename } from "@/types/spec";

interface SaveArtifactInput {
  filename: ArtifactFilename;
  content: string;
}

interface CreateProjectBody {
  title?: string;
  promptInput?: string;
  stackNotes?: string;
  artifacts?: SaveArtifactInput[];
}

export async function GET() {
  try {
    const projects = await prisma.project.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        artifacts: {
          orderBy: { filename: "asc" }
        }
      }
    });

    return NextResponse.json({ projects }, { status: 200 });
  } catch (err) {
    console.error("GET /api/projects error:", err);
    return NextResponse.json({ error: "Failed to load saved projects." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let body: CreateProjectBody;

  try {
    body = (await request.json()) as CreateProjectBody;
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

  const title =
    typeof body.title === "string" && body.title.trim().length > 0
      ? body.title.trim()
      : "Untitled Project";
  const stackNotes = typeof body.stackNotes === "string" ? body.stackNotes.trim() : "";

  const validArtifacts = Array.isArray(body.artifacts)
    ? body.artifacts.filter(
        (item): item is SaveArtifactInput =>
          typeof item?.filename === "string" &&
          typeof item?.content === "string" &&
          item.content.trim().length > 0
      )
    : [];

  try {
    const created = await prisma.project.create({
      data: {
        title,
        promptInput,
        stackNotes,
        artifacts: {
          create: validArtifacts.map((art) => ({
            filename: art.filename,
            content: art.content
          }))
        }
      },
      include: {
        artifacts: true
      }
    });

    return NextResponse.json({ project: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/projects error:", err);
    return NextResponse.json({ error: "Failed to save project to database." }, { status: 500 });
  }
}