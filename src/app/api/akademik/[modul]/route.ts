import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import {
  AcademicError,
  archiveAcademicRecord,
  createAcademicRecord,
  getAcademicActor,
  getAcademicPageData,
  getAttendanceSheet,
  getGradeRoster,
  updateAcademicRecord,
  type AcademicModule,
} from "@/lib/academic";

type RouteContext = { params: Promise<{ modul: string }> };
const modules: readonly AcademicModule[] = [
  "kalender",
  "jadwal",
  "absensi",
  "nilai",
  "prestasi",
];

function failure(error: unknown, context: string) {
  if (error instanceof AcademicError) {
    return NextResponse.json(
      { pesan: error.message },
      { status: error.status },
    );
  }
  console.error(context, error);
  return NextResponse.json(
    { pesan: "Permintaan akademik belum dapat diproses." },
    { status: 500 },
  );
}

async function readBody(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return {
      response: NextResponse.json(
        { pesan: "Permintaan harus menggunakan format JSON." },
        { status: 415 },
      ),
    };
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return {
      response: NextResponse.json(
        { pesan: "Format permintaan tidak valid." },
        { status: 400 },
      ),
    };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      response: NextResponse.json(
        { pesan: "Isi permintaan tidak valid." },
        { status: 400 },
      ),
    };
  }
  return { body: body as Record<string, unknown> };
}

function writePermission(module: AcademicModule) {
  if (module === "absensi") return "akademik.absensi";
  if (module === "nilai") return "akademik.nilai";
  return "akademik.ubah";
}

export async function GET(request: Request, context: RouteContext) {
  const { modul } = await context.params;
  if (!modules.includes(modul as AcademicModule)) {
    return NextResponse.json({ pesan: "Modul akademik tidak ditemukan." }, { status: 404 });
  }
  const academicModule = modul as AcademicModule;
  const authorization = await authorizeApi("akademik.baca");
  if ("response" in authorization) return authorization.response;
  try {
    const database = await getDatabase();
    const actor = getAcademicActor(database, authorization.user.id);
    const url = new URL(request.url);
    const scheduleId = url.searchParams.get("jadwal_id");
    const attendanceDate = url.searchParams.get("tanggal");
    if (academicModule === "absensi" && (scheduleId !== null || attendanceDate !== null)) {
      if (scheduleId === null || attendanceDate === null) {
        return NextResponse.json(
          { pesan: "Jadwal dan tanggal absensi harus dikirim bersama." },
          { status: 400 },
        );
      }
      const id = Number(scheduleId);
      if (!Number.isSafeInteger(id) || id < 1) {
        return NextResponse.json({ pesan: "ID jadwal tidak valid." }, { status: 400 });
      }
      return NextResponse.json({
        berhasil: true,
        data: getAttendanceSheet(database, id, attendanceDate, actor),
      });
    }
    const gradeDate = url.searchParams.get("tanggal");
    if (
      academicModule === "nilai" &&
      (scheduleId !== null || gradeDate !== null)
    ) {
      if (scheduleId === null || gradeDate === null) {
        return NextResponse.json(
          { pesan: "Jadwal dan tanggal penilaian harus dikirim bersama." },
          { status: 400 },
        );
      }
      const id = Number(scheduleId);
      if (!Number.isSafeInteger(id) || id < 1) {
        return NextResponse.json({ pesan: "ID jadwal tidak valid." }, { status: 400 });
      }
      return NextResponse.json({
        berhasil: true,
        data: getGradeRoster(database, id, gradeDate, actor),
      });
    }
    const rawClassId = url.searchParams.get("kelas_id");
    const rawYearId = url.searchParams.get("tahun_ajaran_id");
    const data = getAcademicPageData(database, academicModule, actor, {
      tanggalAwal: url.searchParams.get("tanggal_awal") ?? undefined,
      tanggalAkhir: url.searchParams.get("tanggal_akhir") ?? undefined,
      kelasId:
        rawClassId === null || rawClassId === ""
          ? undefined
          : Number(rawClassId),
      tahunAjaranId:
        rawYearId === null || rawYearId === ""
          ? undefined
          : Number(rawYearId),
      cari: url.searchParams.get("cari") ?? undefined,
    });
    return NextResponse.json({ berhasil: true, data });
  } catch (error) {
    return failure(error, `Gagal membaca modul akademik ${academicModule}:`);
  }
}

export async function POST(request: Request, context: RouteContext) {
  const { modul } = await context.params;
  if (!modules.includes(modul as AcademicModule)) {
    return NextResponse.json({ pesan: "Modul akademik tidak ditemukan." }, { status: 404 });
  }
  const academicModule = modul as AcademicModule;
  const authorization = await authorizeApi(
    writePermission(academicModule),
    request,
  );
  if ("response" in authorization) return authorization.response;
  const parsed = await readBody(request);
  if ("response" in parsed) return parsed.response;
  try {
    const database = await getDatabase();
    const actor = getAcademicActor(database, authorization.user.id);
    const id = createAcademicRecord(database, academicModule, parsed.body, actor);
    recordActivity(
      database,
      authorization.user.id,
      `akademik.${academicModule}.dibuat`,
      academicModule,
      id,
      authorization.user.nama,
    );
    return NextResponse.json({ berhasil: true, data: { id } }, { status: 201 });
  } catch (error) {
    return failure(error, `Gagal menyimpan data akademik ${academicModule}:`);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const { modul } = await context.params;
  if (!modules.includes(modul as AcademicModule)) {
    return NextResponse.json({ pesan: "Modul akademik tidak ditemukan." }, { status: 404 });
  }
  const academicModule = modul as AcademicModule;
  const authorization = await authorizeApi(
    writePermission(academicModule),
    request,
  );
  if ("response" in authorization) return authorization.response;
  const parsed = await readBody(request);
  if ("response" in parsed) return parsed.response;
  try {
    const database = await getDatabase();
    const id =
      parsed.body.arsipkan === true
        ? archiveAcademicRecord(database, academicModule, parsed.body)
        : updateAcademicRecord(
            database,
            academicModule,
            parsed.body,
            getAcademicActor(database, authorization.user.id),
          );
    const action =
      parsed.body.arsipkan === true
        ? "diarsipkan"
        : parsed.body.arsipkan === false
          ? "dipulihkan"
          : "diubah";
    recordActivity(
      database,
      authorization.user.id,
      `akademik.${academicModule}.${action}`,
      academicModule,
      id,
      authorization.user.nama,
    );
    return NextResponse.json({ berhasil: true, data: { id } });
  } catch (error) {
    return failure(error, `Gagal memperbarui data akademik ${academicModule}:`);
  }
}
