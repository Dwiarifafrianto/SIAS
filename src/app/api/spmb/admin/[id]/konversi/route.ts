import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import { convertSpmbApplicant, SpmbError } from "@/lib/spmb";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const authorization = await authorizeApi("spmb.ubah", request);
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
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ pesan: "ID pendaftar tidak valid." }, { status: 400 });
  }
  try {
    const database = await getDatabase();
    const studentId = convertSpmbApplicant(
      database,
      id,
      body as Record<string, unknown>,
    );
    recordActivity(
      database,
      authorization.user.id,
      "spmb.pendaftar.dikonversi",
      "siswa",
      studentId,
      authorization.user.nama,
    );
    return NextResponse.json(
      { berhasil: true, data: { siswaId: studentId } },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json({ pesan: error.message }, { status: error.status });
    }
    console.error("Gagal mengonversi pendaftar menjadi siswa:", error);
    return NextResponse.json(
      { pesan: "Pendaftar belum dapat dikonversi menjadi siswa." },
      { status: 500 },
    );
  }
}
