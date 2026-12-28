import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import {
  readLimitedFormData,
  RequestBodyTooLargeError,
} from "@/lib/request-body";

const batasUkuran = 2 * 1024 * 1024;
const batasPermintaan = batasUkuran + 64 * 1024;
const direktoriLogo = path.join(process.cwd(), "public", "uploads", "logos");

type FormatLogo = {
  mime: string;
  ekstensi: string;
  cocok: (data: Buffer) => boolean;
};

const formatLogo: FormatLogo[] = [
  {
    mime: "image/png",
    ekstensi: "png",
    cocok: (data) =>
      data.length >= 8 &&
      data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  {
    mime: "image/jpeg",
    ekstensi: "jpg",
    cocok: (data) =>
      data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff,
  },
  {
    mime: "image/webp",
    ekstensi: "webp",
    cocok: (data) =>
      data.length >= 12 &&
      data.toString("ascii", 0, 4) === "RIFF" &&
      data.toString("ascii", 8, 12) === "WEBP",
  },
];

function failure(message: string, status: number) {
  return NextResponse.json({ pesan: message }, { status });
}

async function hapusFile(pathFile: string) {
  try {
    await unlink(pathFile);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return;
    }
    throw error;
  }
}

export async function POST(request: Request) {
  const authorization = await authorizeApi("sekolah.ubah", request);
  if ("response" in authorization) {
    return authorization.response;
  }

  if (!request.headers.get("content-type")?.includes("multipart/form-data")) {
    return failure("Unggahan harus menggunakan format multipart/form-data.", 415);
  }

  let file: FormDataEntryValue | null;
  try {
    const formData = await readLimitedFormData(request, batasPermintaan);
    file = formData.get("logo");
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return failure("Ukuran logo maksimal 2 MB.", 413);
    }
    return failure("Formulir unggahan tidak valid.", 400);
  }

  if (!(file instanceof File) || file.size === 0) {
    return failure("Pilih file logo terlebih dahulu.", 400);
  }
  if (file.size > batasUkuran) {
    return failure("Ukuran logo maksimal 2 MB.", 400);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const format = formatLogo.find(
    (candidate) => candidate.mime === file.type && candidate.cocok(bytes),
  );
  if (!format) {
    return failure("Logo harus berupa gambar PNG, JPEG, atau WebP yang valid.", 400);
  }

  const namaFile = `${randomUUID()}.${format.ekstensi}`;
  const pathFile = path.join(direktoriLogo, namaFile);
  const lokasiPublik = `/uploads/logos/${namaFile}`;

  try {
    await mkdir(direktoriLogo, { recursive: true });
    await writeFile(pathFile, bytes, { flag: "wx" });

    try {
      const database = await getDatabase();
      const logoSebelumnya = database
        .prepare("SELECT logo FROM sekolah WHERE id = 1")
        .get();
      database.exec("BEGIN IMMEDIATE");
      try {
        database
          .prepare("UPDATE sekolah SET logo = ?, is_demo = 0 WHERE id = 1")
          .run(lokasiPublik);
        recordActivity(
          database,
          authorization.user.id,
          "sekolah.logo.diubah",
          "sekolah",
          1,
          authorization.user.nama,
        );
        database.exec("COMMIT");
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }

      if (
        typeof logoSebelumnya?.logo === "string" &&
        /^\/uploads\/logos\/[a-f0-9-]+\.(png|jpg|webp)$/.test(
          logoSebelumnya.logo,
        )
      ) {
        try {
          await hapusFile(
            path.join(direktoriLogo, path.basename(logoSebelumnya.logo)),
          );
        } catch (error) {
          console.error("Logo baru disimpan, tetapi logo lama belum terhapus:", error);
        }
      }
    } catch (error) {
      await hapusFile(pathFile);
      throw error;
    }

    return NextResponse.json({
      berhasil: true,
      data: { logo: lokasiPublik },
    });
  } catch (error) {
    console.error("Gagal menyimpan logo sekolah:", error);
    return failure("Logo belum dapat disimpan.", 500);
  }
}

export async function DELETE(request: Request) {
  const authorization = await authorizeApi("sekolah.ubah", request);
  if ("response" in authorization) {
    return authorization.response;
  }

  try {
    const database = await getDatabase();
    const result = database
      .prepare("SELECT logo FROM sekolah WHERE id = 1")
      .get();
    database.exec("BEGIN IMMEDIATE");
    try {
      database.prepare("UPDATE sekolah SET logo = NULL WHERE id = 1").run();
      recordActivity(
        database,
        authorization.user.id,
        "sekolah.logo.dihapus",
        "sekolah",
        1,
        authorization.user.nama,
      );
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }

    if (
      typeof result?.logo === "string" &&
      /^\/uploads\/logos\/[a-f0-9-]+\.(png|jpg|webp)$/.test(result.logo)
    ) {
      try {
        await hapusFile(path.join(direktoriLogo, path.basename(result.logo)));
      } catch (error) {
        console.error("Logo profil dihapus, tetapi file lama belum terhapus:", error);
      }
    }

    return NextResponse.json({ berhasil: true, data: {} });
  } catch (error) {
    console.error("Gagal menghapus logo sekolah:", error);
    return failure("Logo belum dapat dihapus.", 500);
  }
}
