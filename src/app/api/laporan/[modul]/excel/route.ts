import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { getDatabase } from "@/lib/db";
import { getReportRows, isReportModule } from "@/lib/reports";
import { reportDefinitions, reportPermissions } from "@/lib/report-types";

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
    const rows = getReportRows(database, modul, filters);
    const definition = reportDefinitions[modul];
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SIAS";
    workbook.created = new Date();
    const worksheet = workbook.addWorksheet("Laporan");
    worksheet.columns = definition.columns.map((column) => ({
      header: column.label,
      key: column.key,
      width: Math.min(
        40,
        Math.max(14, column.label.length + 4),
      ),
    }));
    worksheet.addRows(
      rows.map((row) =>
        Object.fromEntries(
          definition.columns.map((column) => [
            column.key,
            row[column.key] === null || row[column.key] === undefined
              ? ""
              : String(row[column.key]),
          ]),
        ),
      ),
    );
    worksheet.views = [{ state: "frozen", ySplit: 1 }];
    worksheet.autoFilter = {
      from: "A1",
      to: `${String.fromCharCode(64 + definition.columns.length)}1`,
    };
    worksheet.getRow(1).font = { bold: true };

    const file = await workbook.xlsx.writeBuffer();
    return new Response(file, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sias-laporan-${modul}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof RangeError) {
      return failure(error.message, 400);
    }
    console.error(`Gagal mengekspor laporan ${modul}:`, error);
    return failure("File laporan belum dapat dibuat.", 500);
  }
}
