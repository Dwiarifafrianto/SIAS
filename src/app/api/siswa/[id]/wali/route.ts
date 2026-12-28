import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import {
  listStudentGuardians,
  removeStudentGuardian,
  saveStudentGuardian,
  StudentRelationError,
} from "@/lib/student-relations";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function failure(message: string, status: number) {
  return NextResponse.json({ pesan: message }, { status });
}

function readStudentId(value: string) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function readJsonBody(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return { response: failure("Permintaan harus menggunakan format JSON.", 415) };
  }
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    return { response: failure("Format permintaan tidak valid.", 400) };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { response: failure("Isi permintaan tidak valid.", 400) };
  }
  return { body: value as Record<string, unknown> };
}

function reportError(error: unknown) {
  if (error instanceof StudentRelationError) {
    return failure(error.message, error.status);
  }
  console.error("Gagal mengelola relasi wali siswa:", error);
  return failure("Terjadi kesalahan pada server.", 500);
}

export async function GET(_request: Request, context: RouteContext) {
  const authorization = await authorizeApi("siswa.baca");
  if ("response" in authorization) {
    return authorization.response;
  }
  const studentId = readStudentId((await context.params).id);
  if (studentId === null) {
    return failure("ID siswa tidak valid.", 400);
  }
  try {
    const database = await getDatabase();
    return NextResponse.json({
      berhasil: true,
      data: { items: listStudentGuardians(database, studentId) },
    });
  } catch (error) {
    return reportError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  const authorization = await authorizeApi("siswa.ubah", request);
  if ("response" in authorization) {
    return authorization.response;
  }
  const studentId = readStudentId((await context.params).id);
  if (studentId === null) {
    return failure("ID siswa tidak valid.", 400);
  }
  const parsed = await readJsonBody(request);
  if ("response" in parsed) {
    return parsed.response;
  }
  try {
    const database = await getDatabase();
    const id = saveStudentGuardian(database, studentId, parsed.body);
    recordActivity(
      database,
      authorization.user.id,
      "siswa.wali.ditautkan",
      "siswa",
      studentId,
      authorization.user.nama,
    );
    return NextResponse.json(
      { berhasil: true, data: { id } },
      { status: 201 },
    );
  } catch (error) {
    return reportError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const authorization = await authorizeApi("siswa.ubah", request);
  if ("response" in authorization) {
    return authorization.response;
  }
  const studentId = readStudentId((await context.params).id);
  if (studentId === null) {
    return failure("ID siswa tidak valid.", 400);
  }
  const parsed = await readJsonBody(request);
  if ("response" in parsed) {
    return parsed.response;
  }
  try {
    const database = await getDatabase();
    const guardianId = Number(parsed.body.orang_tua_id);
    if (!Number.isSafeInteger(guardianId) || guardianId < 1) {
      return failure("ID orang tua/wali tidak valid.", 400);
    }
    removeStudentGuardian(database, studentId, guardianId);
    recordActivity(
      database,
      authorization.user.id,
      "siswa.wali.dihapus",
      "siswa",
      studentId,
      authorization.user.nama,
    );
    return NextResponse.json({ berhasil: true, data: { id: guardianId } });
  } catch (error) {
    return reportError(error);
  }
}
