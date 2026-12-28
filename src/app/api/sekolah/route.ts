import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";

function failure(message: string, status: number) {
  return NextResponse.json({ pesan: message }, { status });
}

function readProfile(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

class SchoolProfileInputError extends Error {}

function text(
  body: Record<string, unknown>,
  key: string,
  label: string,
  required = false,
  maximumLength = 300,
) {
  const value = body[key];
  if (value === undefined || value === null || value === "") {
    if (required) {
      throw new SchoolProfileInputError(`${label} wajib diisi.`);
    }
    return null;
  }
  if (typeof value !== "string" || value.trim().length > maximumLength) {
    throw new SchoolProfileInputError(`${label} tidak valid.`);
  }
  const normalized = value.trim();
  if (required && !normalized) {
    throw new SchoolProfileInputError(`${label} wajib diisi.`);
  }
  return normalized || null;
}

export async function GET() {
  const authorization = await authorizeApi("sekolah.baca");
  if ("response" in authorization) {
    return authorization.response;
  }

  try {
    const database = await getDatabase();
    const sekolah = database
      .prepare(
        "SELECT id, nama, npsn, alamat, kontak, email, logo, is_demo FROM sekolah WHERE id = 1",
      )
      .get();
    if (!sekolah) {
      return failure("Profil sekolah tidak ditemukan.", 404);
    }
    return NextResponse.json({ berhasil: true, data: sekolah });
  } catch (error) {
    console.error("Gagal membaca profil sekolah:", error);
    return failure("Terjadi kesalahan pada server.", 500);
  }
}

export async function PATCH(request: Request) {
  const authorization = await authorizeApi("sekolah.ubah", request);
  if ("response" in authorization) {
    return authorization.response;
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return failure("Permintaan harus menggunakan format JSON.", 415);
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return failure("Format permintaan tidak valid.", 400);
  }
  const body = readProfile(input);
  if (!body) {
    return failure("Isi permintaan tidak valid.", 400);
  }

  try {
    const nama = text(body, "nama", "Nama sekolah", true, 150);
    const npsn = text(body, "npsn", "NPSN", false, 20);
    const alamat = text(body, "alamat", "Alamat", false, 1000);
    const kontak = text(body, "kontak", "Kontak", false, 100);
    const email = text(body, "email", "Email", false, 254)?.toLowerCase() ?? null;
    if (npsn && !/^\d{8}$/.test(npsn)) {
      return failure("NPSN harus terdiri dari 8 angka.", 400);
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return failure("Format email sekolah tidak valid.", 400);
    }

    const database = await getDatabase();
    database.exec("BEGIN IMMEDIATE");
    try {
      database
        .prepare(
          `UPDATE sekolah
           SET nama = ?, npsn = ?, alamat = ?, kontak = ?, email = ?, is_demo = 0
           WHERE id = 1`,
        )
        .run(nama, npsn, alamat, kontak, email);
      recordActivity(
        database,
        authorization.user.id,
        "sekolah.profil.diubah",
        "sekolah",
        1,
        authorization.user.nama,
      );
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }

    const sekolah = database
      .prepare(
        "SELECT id, nama, npsn, alamat, kontak, email, logo, is_demo FROM sekolah WHERE id = 1",
      )
      .get();
    return NextResponse.json({ berhasil: true, data: sekolah });
  } catch (error) {
    if (error instanceof SchoolProfileInputError) {
      return failure(error.message, 400);
    }
    console.error("Gagal memperbarui profil sekolah:", error);
    return failure("Terjadi kesalahan pada server.", 500);
  }
}
