import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import { SpmbError, updateSpmbApplicantStatus } from "@/lib/spmb";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { pesan: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    !("status" in body) ||
    typeof body.status !== "string"
  ) {
    return NextResponse.json(
      { pesan: "Status pendaftar wajib diisi." },
      { status: 400 },
    );
  }
  const permission =
    body.status === "perlu_perbaikan" || body.status === "terverifikasi"
      ? "spmb.verifikasi"
      : "spmb.seleksi";
  const authorization = await authorizeApi(permission, request);
  if ("response" in authorization) return authorization.response;

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ pesan: "ID pendaftar tidak valid." }, { status: 400 });
  }
  try {
    const database = await getDatabase();
    updateSpmbApplicantStatus(
      database,
      id,
      body as Record<string, unknown>,
      authorization.user.id,
    );
    recordActivity(
      database,
      authorization.user.id,
      "spmb.pendaftar.status_diubah",
      "pendaftar",
      id,
      authorization.user.nama,
    );
    return NextResponse.json({ berhasil: true, data: { id } });
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json({ pesan: error.message }, { status: error.status });
    }
    console.error("Gagal mengubah status pendaftar SPMB:", error);
    return NextResponse.json(
      { pesan: "Status pendaftar belum dapat diperbarui." },
      { status: 500 },
    );
  }
}
