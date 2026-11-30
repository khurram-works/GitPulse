import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

interface PatchArtifactBody {
  content?: string;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || typeof id !== "string") {
    return NextResponse.json({ error: "Missing artifact id." }, { status: 400 });
  }

  let body: PatchArtifactBody;
  try {
    body = (await request.json()) as PatchArtifactBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (typeof body.content !== "string") {
    return NextResponse.json({ error: "Field 'content' must be a string." }, { status: 400 });
  }

  try {
    const updated = await prisma.artifact.update({
      where: { id },
      data: { content: body.content }
    });

    return NextResponse.json({ artifact: updated }, { status: 200 });
  } catch (err) {
    console.error(`PATCH /api/artifacts/${id} error:`, err);
    return NextResponse.json({ error: "Artifact not found or update failed." }, { status: 404 });
  }
}