import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { getDatabase } from "@/lib/db";
import {
  ArchiveError,
  getAdministrativeArchiveFile,
  updateAdministrativeArchive,
} from "@/lib/administrative-archive";

type RouteContext = { params: Promise<{ id: string }> };

function failure(error: unknown, context: string) {
  if (error instanceof ArchiveError) {
    return NextResponse.json({ pesan: error.message }, { status: error.status });
  }
  console.error(context, error);
  return NextResponse.json(
    { pesan: "Dokumen administrasi belum dapat diproses." },
    { status: 500 },
  );
}

export async function GET(_request: Request, context: RouteContext) {
  const authorization = await authorizeApi("surat_arsip.baca");
  if ("response" in authorization) return authorization.response;
  try {
    const { id } = await context.params;
    const database = await getDatabase();
    const document = getAdministrativeArchiveFile(database, id);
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
    return failure(error, "Gagal mengunduh dokumen administrasi:");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await authorizeApi("surat_arsip.ubah", request);
  if ("response" in authorization) return authorization.response;
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json(
      { pesan: "Permintaan harus menggunakan format JSON." },
      { status: 415 },
    );
  }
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
  try {
    const { id } = await context.params;
    const database = await getDatabase();
    const updatedId = updateAdministrativeArchive(database, {
      ...(body as Record<string, unknown>),
      id,
    }, authorization.user.id, authorization.user.nama);
    return NextResponse.json({ berhasil: true, data: { id: updatedId } });
  } catch (error) {
    return failure(error, "Gagal memperbarui dokumen administrasi:");
  }
}
