import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { listRecentActivities } from "@/lib/activity";
import { getDatabase } from "@/lib/db";

export async function GET() {
  const authorization = await authorizeApi("aktivitas.baca");
  if ("response" in authorization) {
    return authorization.response;
  }

  try {
    const database = await getDatabase();
    return NextResponse.json(
      {
        berhasil: true,
        data: { items: listRecentActivities(database) },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Gagal membaca riwayat aktivitas:", error);
    return NextResponse.json(
      { pesan: "Riwayat aktivitas belum dapat dimuat." },
      { status: 500 },
    );
  }
}
