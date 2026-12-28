import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import {
  createSpmbCycle,
  listSpmbAdminData,
  SpmbError,
  updateSpmbCycleStatus,
} from "@/lib/spmb";

function readJsonError(error: unknown) {
  return NextResponse.json(
    {
      pesan:
        error instanceof SpmbError
          ? error.message
          : "Format permintaan tidak valid.",
    },
    { status: error instanceof SpmbError ? error.status : 400 },
  );
}

async function jsonBody(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    return { response: readJsonError(error) };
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

export async function GET(request: Request) {
  const authorization = await authorizeApi("spmb.baca");
  if ("response" in authorization) return authorization.response;
  try {
    const database = await getDatabase();
    const url = new URL(request.url);
    const data = listSpmbAdminData(database, {
      cari: url.searchParams.get("cari") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    return NextResponse.json({ berhasil: true, data });
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json({ pesan: error.message }, { status: error.status });
    }
    console.error("Gagal membaca data pendaftar SPMB:", error);
    return NextResponse.json(
      { pesan: "Data pendaftar belum dapat dimuat." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const authorization = await authorizeApi("spmb.ubah", request);
  if ("response" in authorization) return authorization.response;
  const parsed = await jsonBody(request);
  if ("response" in parsed) return parsed.response;
  try {
    const database = await getDatabase();
    const id = createSpmbCycle(database, parsed.body);
    recordActivity(
      database,
      authorization.user.id,
      "spmb.gelombang.dibuat",
      "spmb_gelombang",
      id,
      authorization.user.nama,
    );
    return NextResponse.json(
      { berhasil: true, data: { id } },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json({ pesan: error.message }, { status: error.status });
    }
    console.error("Gagal membuat gelombang SPMB:", error);
    return NextResponse.json(
      { pesan: "Gelombang pendaftaran belum dapat disimpan." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const authorization = await authorizeApi("spmb.ubah", request);
  if ("response" in authorization) return authorization.response;
  const parsed = await jsonBody(request);
  if ("response" in parsed) return parsed.response;
  try {
    const database = await getDatabase();
    const id = updateSpmbCycleStatus(database, parsed.body);
    recordActivity(
      database,
      authorization.user.id,
      "spmb.gelombang.diubah",
      "spmb_gelombang",
      id,
      authorization.user.nama,
    );
    return NextResponse.json({ berhasil: true, data: { id } });
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json({ pesan: error.message }, { status: error.status });
    }
    console.error("Gagal mengubah status gelombang SPMB:", error);
    return NextResponse.json(
      { pesan: "Status gelombang belum dapat diperbarui." },
      { status: 500 },
    );
  }
}
