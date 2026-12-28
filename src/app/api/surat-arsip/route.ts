import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { getDatabase } from "@/lib/db";
import {
  readLimitedFormData,
  RequestBodyTooLargeError,
} from "@/lib/request-body";
import {
  ArchiveError,
  createAdministrativeArchive,
  getAdministrativeArchive,
} from "@/lib/administrative-archive";

const maximumRequestBytes = 3 * 1024 * 1024;

function failure(error: unknown, context: string) {
  if (error instanceof ArchiveError) {
    return NextResponse.json({ pesan: error.message }, { status: error.status });
  }
  console.error(context, error);
  return NextResponse.json(
    { pesan: "Dokumen administrasi belum dapat diproses." },
    { status: 500 },
  );
}

export async function GET(request: Request) {
  const authorization = await authorizeApi("surat_arsip.baca");
  if ("response" in authorization) return authorization.response;
  try {
    const includeArchived = new URL(request.url).searchParams.get("arsip") === "1";
    const database = await getDatabase();
    return NextResponse.json({
      berhasil: true,
      data: getAdministrativeArchive(database, includeArchived),
    });
  } catch (error) {
    return failure(error, "Gagal membaca surat dan arsip:");
  }
}

export async function POST(request: Request) {
  const authorization = await authorizeApi("surat_arsip.ubah", request);
  if ("response" in authorization) return authorization.response;
  if (!request.headers.get("content-type")?.includes("multipart/form-data")) {
    return NextResponse.json(
      { pesan: "Unggahan harus menggunakan format multipart/form-data." },
      { status: 415 },
    );
  }
  let formData: FormData;
  try {
    formData = await readLimitedFormData(request, maximumRequestBytes);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json(
        { pesan: "Ukuran permintaan unggah maksimal 3 MB." },
        { status: 413 },
      );
    }
    console.error("Gagal membaca isi unggahan surat dan arsip:", error);
    return NextResponse.json(
      { pesan: "Isi unggahan tidak dapat dibaca." },
      { status: 400 },
    );
  }
  try {
    const database = await getDatabase();
    const id = await createAdministrativeArchive(
      database,
      formData,
      authorization.user.id,
      authorization.user.nama,
    );
    return NextResponse.json(
      { berhasil: true, data: { id } },
      { status: 201 },
    );
  } catch (error) {
    return failure(error, "Gagal menyimpan dokumen administrasi:");
  }
}
