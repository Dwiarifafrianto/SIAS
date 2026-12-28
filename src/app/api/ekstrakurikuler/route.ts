import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import {
  addExtracurricularMember,
  createExtracurricularActivity,
  ExtracurricularError,
  getExtracurricularData,
  updateExtracurricularRecord,
} from "@/lib/extracurricular";

async function readJson(request: Request) {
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

function failure(error: unknown, context: string) {
  if (error instanceof ExtracurricularError) {
    return NextResponse.json({ pesan: error.message }, { status: error.status });
  }
  console.error(context, error);
  return NextResponse.json(
    { pesan: "Data ekstrakurikuler belum dapat diproses." },
    { status: 500 },
  );
}

export async function GET(request: Request) {
  const authorization = await authorizeApi("ekstrakurikuler.baca");
  if ("response" in authorization) return authorization.response;
  try {
    const includeArchived =
      new URL(request.url).searchParams.get("arsip") === "1";
    const database = await getDatabase();
    return NextResponse.json({
      berhasil: true,
      data: getExtracurricularData(database, includeArchived),
    });
  } catch (error) {
    return failure(error, "Gagal membaca data ekstrakurikuler:");
  }
}

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if ("response" in parsed) return parsed.response;
  const authorization = await authorizeApi("ekstrakurikuler.ubah", request);
  if ("response" in authorization) return authorization.response;
  try {
    const database = await getDatabase();
    const id =
      parsed.body.aksi === "anggota"
        ? addExtracurricularMember(database, parsed.body)
        : createExtracurricularActivity(
            database,
            parsed.body,
            authorization.user.id,
          );
    recordActivity(
      database,
      authorization.user.id,
      parsed.body.aksi === "anggota"
          ? "ekstrakurikuler.anggota.ditambahkan"
          : "ekstrakurikuler.dibuat",
      parsed.body.aksi === "anggota" ? "anggota_ekskul" : "ekstrakurikuler",
      id,
      authorization.user.nama,
    );
    return NextResponse.json(
      { berhasil: true, data: { id } },
      { status: 201 },
    );
  } catch (error) {
    return failure(error, "Gagal menyimpan data ekstrakurikuler:");
  }
}

export async function PATCH(request: Request) {
  const authorization = await authorizeApi("ekstrakurikuler.ubah", request);
  if ("response" in authorization) return authorization.response;
  const parsed = await readJson(request);
  if ("response" in parsed) return parsed.response;
  try {
    const database = await getDatabase();
    const id = updateExtracurricularRecord(database, parsed.body);
    recordActivity(
      database,
      authorization.user.id,
      "ekstrakurikuler.diubah",
      "ekstrakurikuler",
      id,
      authorization.user.nama,
    );
    return NextResponse.json({ berhasil: true, data: { id } });
  } catch (error) {
    return failure(error, "Gagal memperbarui data ekstrakurikuler:");
  }
}
