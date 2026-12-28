import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { checkSpmbResult, SpmbError } from "@/lib/spmb";

export async function POST(request: Request) {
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

  const payload = body as Record<string, unknown>;
  if (
    typeof payload.nomor_pendaftaran !== "string" ||
    typeof payload.kode_hasil !== "string"
  ) {
    return NextResponse.json(
      { pesan: "Nomor pendaftaran dan kode hasil wajib diisi." },
      { status: 400 },
    );
  }

  try {
    const database = await getDatabase();
    const data = checkSpmbResult(
      database,
      payload.nomor_pendaftaran,
      payload.kode_hasil,
    );
    return NextResponse.json({ berhasil: true, data });
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json(
        { pesan: error.message },
        { status: error.status },
      );
    }
    console.error("Gagal memeriksa hasil SPMB:", error);
    return NextResponse.json(
      { pesan: "Hasil pendaftaran belum dapat diperiksa." },
      { status: 500 },
    );
  }
}
