import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { getDatabase } from "@/lib/db";
import { getReportRows, isReportModule } from "@/lib/reports";
import { reportPermissions } from "@/lib/report-types";

type RouteContext = {
  params: Promise<{ modul: string }>;
};

function failure(message: string, status: number) {
  return NextResponse.json({ pesan: message }, { status });
}

function parseFilters(url: URL) {
  const search = url.searchParams.get("cari") ?? undefined;
  const status = url.searchParams.get("status") ?? undefined;
  const gender = url.searchParams.get("jenis_kelamin") ?? undefined;
  const rawGrade = url.searchParams.get("tingkat");
  const grade = rawGrade === null || rawGrade === "" ? undefined : Number(rawGrade);
  const rawYear = url.searchParams.get("tahun");
  const year = rawYear === null || rawYear === "" ? undefined : Number(rawYear);
  const month = url.searchParams.get("bulan") ?? undefined;
  if (grade !== undefined && (!Number.isSafeInteger(grade) || grade < 1 || grade > 12)) {
    throw new RangeError("Filter tingkat kelas tidak valid.");
  }
  if (year !== undefined && !Number.isSafeInteger(year)) {
    throw new RangeError("Filter tahun tidak valid.");
  }
  return {
    cari: search,
    status,
    jenisKelamin: gender,
    tingkat: grade,
    tahun: year,
    bulan: month,
  };
}

export async function GET(request: Request, context: RouteContext) {
  const { modul } = await context.params;
  if (!isReportModule(modul)) {
    return failure("Laporan tidak ditemukan.", 404);
  }
  const authorization = await authorizeApi(reportPermissions[modul]);
  if ("response" in authorization) {
    return authorization.response;
  }

  try {
    const filters = parseFilters(new URL(request.url));
    const database = await getDatabase();
    const items = getReportRows(database, modul, filters);
    return NextResponse.json({
      berhasil: true,
      data: { items, jumlah: items.length },
    });
  } catch (error) {
    if (error instanceof RangeError) {
      return failure(error.message, 400);
    }
    console.error(`Gagal membaca laporan ${modul}:`, error);
    return failure("Laporan belum dapat dibaca.", 500);
  }
}
