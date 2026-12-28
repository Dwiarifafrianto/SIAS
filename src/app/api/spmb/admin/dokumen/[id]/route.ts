import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import { getSpmbDocument, reviewSpmbDocument, SpmbError } from "@/lib/spmb";

type RouteContext = { params: Promise<{ id: string }> };

function documentId(rawId: string) {
  const id = Number(rawId);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function GET(_request: Request, context: RouteContext) {
  const authorization = await authorizeApi("spmb.baca");
  if ("response" in authorization) return authorization.response;
  const { id: rawId } = await context.params;
  const id = documentId(rawId);
  if (id === null) {
    return NextResponse.json({ pesan: "ID dokumen tidak valid." }, { status: 400 });
  }
  try {
    const database = await getDatabase();
    const document = getSpmbDocument(database, id);
    const bytes = await readFile(document.filePath);
    return new Response(bytes, {
      headers: {
        "Content-Type": document.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(document.originalName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json({ pesan: error.message }, { status: error.status });
    }
    console.error("Gagal membaca dokumen pendaftar SPMB:", error);
    return NextResponse.json(
      { pesan: "Dokumen belum dapat diunduh." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await authorizeApi("spmb.verifikasi", request);
  if ("response" in authorization) return authorization.response;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { pesan: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { pesan: "Isi permintaan tidak valid." },
      { status: 400 },
    );
  }
  const { id: rawId } = await context.params;
  const id = documentId(rawId);
  if (id === null) {
    return NextResponse.json({ pesan: "ID dokumen tidak valid." }, { status: 400 });
  }
  try {
    const database = await getDatabase();
    reviewSpmbDocument(
      database,
      id,
      body as Record<string, unknown>,
      authorization.user.id,
    );
    recordActivity(
      database,
      authorization.user.id,
      "spmb.dokumen.ditinjau",
      "dokumen_spmb",
      id,
      authorization.user.nama,
    );
    return NextResponse.json({ berhasil: true, data: { id } });
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json({ pesan: error.message }, { status: error.status });
    }
    console.error("Gagal meninjau dokumen pendaftar SPMB:", error);
    return NextResponse.json(
      { pesan: "Status dokumen belum dapat diperbarui." },
      { status: 500 },
    );
  }
}
