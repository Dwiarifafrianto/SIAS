import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import { isMasterModule } from "@/lib/master-definitions";
import {
  createMasterRecord,
  listMasterRecords,
  MasterDataError,
  permissionForModule,
  updateMasterRecord,
} from "@/lib/master-data";

type RouteContext = {
  params: Promise<{ modul: string }>;
};

function failure(message: string, status: number) {
  return NextResponse.json({ pesan: message }, { status });
}

function reportError(error: unknown, message: string) {
  if (error instanceof MasterDataError) {
    return failure(error.message, error.status);
  }
  console.error(message, error);
  return failure("Terjadi kesalahan pada server.", 500);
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

export async function GET(_request: Request, context: RouteContext) {
  const { modul } = await context.params;
  if (!isMasterModule(modul)) {
    return failure("Data tidak ditemukan.", 404);
  }

  const authorization = await authorizeApi(permissionForModule(modul, "baca"));
  if ("response" in authorization) {
    return authorization.response;
  }

  try {
    const database = await getDatabase();
    return NextResponse.json({
      berhasil: true,
      data: { items: listMasterRecords(database, modul) },
    });
  } catch (error) {
    return reportError(error, `Gagal membaca data ${modul}:`);
  }
}

export async function POST(request: Request, context: RouteContext) {
  const { modul } = await context.params;
  if (!isMasterModule(modul)) {
    return failure("Data tidak ditemukan.", 404);
  }
  const authorization = await authorizeApi(
    permissionForModule(modul, "ubah"),
    request,
  );
  if ("response" in authorization) {
    return authorization.response;
  }
  const parsed = await readJsonBody(request);
  if ("response" in parsed) {
    return parsed.response;
  }

  try {
    const database = await getDatabase();
    const id = await createMasterRecord(database, modul, parsed.body);
    recordActivity(
      database,
      authorization.user.id,
      `data.${modul}.dibuat`,
      modul,
      id,
      authorization.user.nama,
    );
    return NextResponse.json(
      { berhasil: true, data: { id } },
      { status: 201 },
    );
  } catch (error) {
    return reportError(error, `Gagal menambahkan data ${modul}:`);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const { modul } = await context.params;
  if (!isMasterModule(modul)) {
    return failure("Data tidak ditemukan.", 404);
  }
  const authorization = await authorizeApi(
    permissionForModule(modul, "ubah"),
    request,
  );
  if ("response" in authorization) {
    return authorization.response;
  }
  const parsed = await readJsonBody(request);
  if ("response" in parsed) {
    return parsed.response;
  }

  try {
    const database = await getDatabase();
    const id = await updateMasterRecord(
      database,
      modul,
      parsed.body,
      authorization.user.id,
    );
    recordActivity(
      database,
      authorization.user.id,
      `data.${modul}.diubah`,
      modul,
      id,
      authorization.user.nama,
    );
    return NextResponse.json({ berhasil: true, data: { id } });
  } catch (error) {
    return reportError(error, `Gagal memperbarui data ${modul}:`);
  }
}
