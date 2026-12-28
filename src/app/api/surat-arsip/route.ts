import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { getDatabase } from "@/lib/db";
import {
  ArchiveError,
  createAdministrativeArchive,
  getAdministrativeArchive,
} from "@/lib/administrative-archive";

const maximumRequestBytes = 3 * 1024 * 1024;

class UploadTooLargeError extends Error {}

async function readUploadBody(request: Request): Promise<ArrayBuffer> {
  if (!request.body) {
    throw new Error("Unggahan tidak memiliki isi.");
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maximumRequestBytes) {
      await reader.cancel();
      throw new UploadTooLargeError();
    }
    chunks.push(value);
  }
  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer;
}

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
  const authorization = await authorizeApi("surat_arsip.ubah");
  if ("response" in authorization) return authorization.response;
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > maximumRequestBytes) {
    return NextResponse.json(
      { pesan: "Ukuran permintaan unggah maksimal 3 MB." },
      { status: 413 },
    );
  }
  if (!request.headers.get("content-type")?.includes("multipart/form-data")) {
    return NextResponse.json(
      { pesan: "Unggahan harus menggunakan format multipart/form-data." },
      { status: 415 },
    );
  }
  let body: ArrayBuffer;
  try {
    body = await readUploadBody(request);
  } catch (error) {
    if (error instanceof UploadTooLargeError) {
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
  let formData: FormData;
  try {
    formData = await new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body,
    }).formData();
  } catch {
    return NextResponse.json(
      { pesan: "Format unggahan tidak valid." },
      { status: 400 },
    );
  }
  try {
    const database = await getDatabase();
    const id = await createAdministrativeArchive(
      database,
      formData,
      authorization.user.id,
    );
    return NextResponse.json(
      { berhasil: true, data: { id } },
      { status: 201 },
    );
  } catch (error) {
    return failure(error, "Gagal menyimpan dokumen administrasi:");
  }
}
