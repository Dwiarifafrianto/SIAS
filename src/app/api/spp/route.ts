import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import {
  createSppBill,
  createSppFeeType,
  createSppPayment,
  getSppData,
  SppError,
  updateSppRecord,
} from "@/lib/tuition";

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
  if (error instanceof SppError) {
    return NextResponse.json({ pesan: error.message }, { status: error.status });
  }
  console.error(context, error);
  return NextResponse.json(
    { pesan: "Data SPP belum dapat diproses." },
    { status: 500 },
  );
}

export async function GET(request: Request) {
  const authorization = await authorizeApi("spp.baca");
  if ("response" in authorization) return authorization.response;
  try {
    const includeArchived = new URL(request.url).searchParams.get("arsip") === "1";
    const database = await getDatabase();
    return NextResponse.json({
      berhasil: true,
      data: getSppData(database, includeArchived),
    });
  } catch (error) {
    return failure(error, "Gagal membaca data SPP:");
  }
}

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if ("response" in parsed) return parsed.response;
  const permission =
    parsed.body.aksi === "pembayaran" ? "spp.bayar" : "spp.ubah";
  const authorization = await authorizeApi(permission, request);
  if ("response" in authorization) return authorization.response;
  try {
    const database = await getDatabase();
    const id =
      parsed.body.aksi === "jenis_tagihan"
        ? createSppFeeType(database, parsed.body, authorization.user.id)
        : parsed.body.aksi === "tagihan"
          ? createSppBill(database, parsed.body, authorization.user.id)
          : parsed.body.aksi === "pembayaran"
            ? createSppPayment(database, parsed.body, authorization.user.id)
            : null;
    if (id === null) {
      return NextResponse.json(
        { pesan: "Jenis operasi SPP tidak dikenal." },
        { status: 400 },
      );
    }
    const action =
      parsed.body.aksi === "jenis_tagihan"
        ? "spp.jenis_tagihan.dibuat"
        : parsed.body.aksi === "tagihan"
          ? "spp.tagihan.dibuat"
          : "spp.pembayaran.dicatat";
    recordActivity(
      database,
      authorization.user.id,
      action,
      "spp",
      id,
      authorization.user.nama,
    );
    return NextResponse.json(
      { berhasil: true, data: { id } },
      { status: 201 },
    );
  } catch (error) {
    return failure(error, "Gagal menyimpan data SPP:");
  }
}

export async function PATCH(request: Request) {
  const authorization = await authorizeApi("spp.ubah", request);
  if ("response" in authorization) return authorization.response;
  const parsed = await readJson(request);
  if ("response" in parsed) return parsed.response;
  try {
    const database = await getDatabase();
    const id = updateSppRecord(database, parsed.body);
    recordActivity(
      database,
      authorization.user.id,
      "spp.data.diubah",
      "spp",
      id,
      authorization.user.nama,
    );
    return NextResponse.json({ berhasil: true, data: { id } });
  } catch (error) {
    return failure(error, "Gagal memperbarui data SPP:");
  }
}
