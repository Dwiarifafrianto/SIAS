import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import {
  BackupError,
  createDatabaseBackup,
  listDatabaseBackups,
  restoreDatabaseBackup,
} from "@/lib/system-backups";
import {
  readLimitedRequestBody,
  RequestBodyTooLargeError,
} from "@/lib/request-body";

function failure(error: unknown, message: string) {
  if (error instanceof BackupError) {
    return NextResponse.json(
      { pesan: error.message },
      {
        status: error.status,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  }
  console.error(message, error);
  return NextResponse.json(
    { pesan: "Operasi backup belum dapat diproses." },
    {
      status: 500,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

export async function GET() {
  const authorization = await authorizeApi("backup.baca");
  if ("response" in authorization) {
    return authorization.response;
  }
  try {
    const items = await listDatabaseBackups();
    return NextResponse.json(
      { berhasil: true, data: { items } },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return failure(error, "Gagal membaca riwayat backup:");
  }
}

export async function POST(request: Request) {
  const authorization = await authorizeApi("backup.ubah", request);
  if ("response" in authorization) {
    return authorization.response;
  }
  try {
    const backup = await createDatabaseBackup(
      authorization.user.id,
      authorization.user.nama,
    );
    return NextResponse.json(
      { berhasil: true, data: backup },
      {
        status: 201,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch (error) {
    return failure(error, "Gagal membuat backup database:");
  }
}

export async function PATCH(request: Request) {
  const authorization = await authorizeApi("backup.ubah", request);
  if ("response" in authorization) {
    return authorization.response;
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json(
      { pesan: "Permintaan harus menggunakan format JSON." },
      { status: 415 },
    );
  }

  let input: unknown;
  try {
    const body = await readLimitedRequestBody(request, 2048);
    input = JSON.parse(new TextDecoder().decode(body));
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json(
        { pesan: "Isi konfirmasi restore terlalu besar." },
        { status: 413 },
      );
    }
    return NextResponse.json(
      { pesan: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    !("id" in input) ||
    typeof input.id !== "number" ||
    !Number.isSafeInteger(input.id) ||
    input.id < 1 ||
    !("konfirmasi" in input) ||
    input.konfirmasi !== true
  ) {
    return NextResponse.json(
      { pesan: "Pilih backup dan konfirmasikan proses restore." },
      { status: 400 },
    );
  }

  try {
    await restoreDatabaseBackup(
      input.id,
      authorization.user.id,
      authorization.user.nama,
    );
    return NextResponse.json(
      { berhasil: true, data: {} },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return failure(error, "Gagal memulihkan database dari backup:");
  }
}
