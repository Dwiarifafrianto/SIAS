import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { SpmbError, submitSpmbApplication } from "@/lib/spmb";

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 9 * 1024 * 1024) {
    return NextResponse.json(
      { pesan: "Ukuran seluruh permintaan maksimal 9 MB." },
      { status: 413 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { pesan: "Format formulir pendaftaran tidak valid." },
      { status: 400 },
    );
  }

  try {
    const database = await getDatabase();
    const data = await submitSpmbApplication(database, formData);
    return NextResponse.json({ berhasil: true, data }, { status: 201 });
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json(
        { pesan: error.message },
        { status: error.status },
      );
    }
    console.error("Gagal menyimpan pendaftaran SPMB:", error);
    return NextResponse.json(
      { pesan: "Pendaftaran belum dapat disimpan." },
      { status: 500 },
    );
  }
}
