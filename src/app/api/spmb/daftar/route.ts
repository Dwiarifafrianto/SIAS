import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { SpmbError, submitSpmbApplication } from "@/lib/spmb";
import {
  readLimitedFormData,
  RequestBodyTooLargeError,
} from "@/lib/request-body";

const maximumRequestBytes = 9 * 1024 * 1024;

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.includes("multipart/form-data")) {
    return NextResponse.json(
      { pesan: "Formulir pendaftaran harus menggunakan multipart/form-data." },
      { status: 415 },
    );
  }

  let formData: FormData;
  try {
    formData = await readLimitedFormData(request, maximumRequestBytes);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json(
        { pesan: "Ukuran seluruh permintaan maksimal 9 MB." },
        { status: 413 },
      );
    }
    return NextResponse.json(
      { pesan: "Format formulir pendaftaran tidak valid." },
      { status: 400 },
    );
  }

  try {
    const database = await getDatabase();
    const data = await submitSpmbApplication(database, formData);
    return NextResponse.json({ berhasil: true, data }, { status: 201 });
  } catch (error) {
    if (error instanceof SpmbError) {
      return NextResponse.json(
        { pesan: error.message },
        { status: error.status },
      );
    }
    console.error("Gagal menyimpan pendaftaran SPMB:", error);
    return NextResponse.json(
      { pesan: "Pendaftaran belum dapat disimpan." },
      { status: 500 },
    );
  }
}
