import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getDatabase } from "@/lib/db";
import { getPublicSpmbInfo } from "@/lib/spmb";

export async function GET() {
  await connection();
  try {
    const database = await getDatabase();
    return NextResponse.json({
      berhasil: true,
      data: getPublicSpmbInfo(database),
    });
  } catch (error) {
    console.error("Gagal membaca informasi pendaftaran SPMB:", error);
    return NextResponse.json(
      { pesan: "Informasi pendaftaran belum dapat dimuat." },
      { status: 500 },
    );
  }
}
