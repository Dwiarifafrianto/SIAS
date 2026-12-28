import "server-only";

import { randomUUID } from "node:crypto";
import { chmod, mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { recordActivity } from "@/lib/activity";
import { getDataDirectory } from "@/lib/db";

const privateArchiveDirectory = path.join(
  getDataDirectory(),
  "private",
  "arsip",
);
const maximumDocumentBytes = 2 * 1024 * 1024;

type ArchiveFileFormat = {
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  extension: "pdf" | "jpg" | "png";
  matches: (bytes: Buffer) => boolean;
};

type DocumentKind = "surat_masuk" | "surat_keluar" | "arsip";

function isDocumentKind(value: string): value is DocumentKind {
  return value === "surat_masuk" || value === "surat_keluar" || value === "arsip";
}

const documentFormats: ArchiveFileFormat[] = [
  {
    mimeType: "application/pdf",
    extension: "pdf",
    matches: (bytes) => bytes.length >= 5 && bytes.toString("ascii", 0, 5) === "%PDF-",
  },
  {
    mimeType: "image/jpeg",
    extension: "jpg",
    matches: (bytes) =>
      bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  {
    mimeType: "image/png",
    extension: "png",
    matches: (bytes) =>
      bytes.length >= 8 &&
      bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
];

export class ArchiveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function requiredText(
  value: FormDataEntryValue | unknown,
  label: string,
  maximum = 150,
) {
  if (typeof value !== "string" || !value.trim()) {
    throw new ArchiveError(`${label} wajib diisi.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximum) {
    throw new ArchiveError(`${label} maksimal ${maximum} karakter.`, 400);
  }
  return normalized;
}

function optionalText(
  value: FormDataEntryValue | unknown,
  label: string,
  maximum = 500,
) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new ArchiveError(`${label} tidak valid.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximum) {
    throw new ArchiveError(`${label} maksimal ${maximum} karakter.`, 400);
  }
  return normalized || null;
}

function dateValue(value: FormDataEntryValue | unknown, label: string) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) ||
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value
  ) {
    throw new ArchiveError(`${label} harus berupa tanggal yang valid.`, 400);
  }
  return value;
}

function positiveId(value: unknown) {
  const id = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ArchiveError("ID dokumen tidak valid.", 400);
  }
  return id;
}

function safeOriginalName(name: string) {
  const baseName = name.replaceAll("\\", "/").split("/").pop() ?? "";
  const safeName = baseName.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!safeName || safeName.length > 180) {
    throw new ArchiveError("Nama file dokumen tidak valid.", 400);
  }
  return safeName;
}

function archiveFields(source: FormData | Record<string, unknown>) {
  const get = (name: string) =>
    source instanceof FormData ? source.get(name) : source[name];
  const jenis = get("jenis");
  if (
    jenis !== "surat_masuk" &&
    jenis !== "surat_keluar" &&
    jenis !== "arsip"
  ) {
    throw new ArchiveError("Jenis dokumen tidak dikenal.", 400);
  }
  return {
    jenis,
    kategori: requiredText(get("kategori"), "Kategori", 80),
    nomorSurat: optionalText(get("nomor_surat"), "Nomor surat", 100),
    judul: requiredText(get("judul"), "Judul dokumen"),
    tanggalSurat: dateValue(get("tanggal_surat"), "Tanggal dokumen"),
    pihakTerkait: optionalText(get("pihak_terkait"), "Asal atau tujuan", 180) ?? "",
    deskripsi: optionalText(get("deskripsi"), "Deskripsi", 2000) ?? "",
  };
}

export function getAdministrativeArchive(
  database: DatabaseSync,
  includeArchived = false,
) {
  return database
    .prepare(
      `SELECT id, jenis, kategori, nomor_surat, judul, tanggal_surat,
              pihak_terkait, deskripsi, nama_asli, mime_type, ukuran,
              is_demo, diarsipkan_pada
       FROM surat_arsip
       WHERE (? = 1 OR diarsipkan_pada IS NULL)
       ORDER BY tanggal_surat DESC, id DESC
       LIMIT 5000`,
    )
    .all(includeArchived ? 1 : 0)
    .map((row) => {
      const kind = String(row.jenis);
      if (!isDocumentKind(kind)) {
        throw new Error("The stored administrative archive kind is invalid.");
      }
      return {
        id: Number(row.id),
        jenis: kind,
        kategori: String(row.kategori),
        nomorSurat:
          typeof row.nomor_surat === "string" ? row.nomor_surat : null,
        judul: String(row.judul),
        tanggalSurat: String(row.tanggal_surat),
        pihakTerkait: String(row.pihak_terkait),
        deskripsi: String(row.deskripsi),
        namaAsli: String(row.nama_asli),
        mimeType: String(row.mime_type),
        ukuran: Number(row.ukuran),
        isDemo: Number(row.is_demo),
        diarsipkanPada:
          typeof row.diarsipkan_pada === "string" ? row.diarsipkan_pada : null,
      };
    });
}

export async function createAdministrativeArchive(
  database: DatabaseSync,
  formData: FormData,
  actorId: number,
  actorName: string,
) {
  const values = archiveFields(formData);
  const uploads = formData.getAll("file");
  if (uploads.length !== 1 || !(uploads[0] instanceof File)) {
    throw new ArchiveError("Pilih satu file dokumen.", 400);
  }
  const file = uploads[0];
  if (file.size < 1 || file.size > maximumDocumentBytes) {
    throw new ArchiveError("Ukuran dokumen harus lebih dari 0 dan maksimal 2 MB.", 400);
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const format = documentFormats.find(
    (item) => item.mimeType === file.type && item.matches(bytes),
  );
  if (!format) {
    throw new ArchiveError(
      "Dokumen hanya boleh berupa PDF, JPEG, atau PNG dengan isi file yang valid.",
      400,
    );
  }
  const originalName = safeOriginalName(file.name);
  const storedName = `${randomUUID()}.${format.extension}`;
  let savedPath: string | null = null;
  try {
    await mkdir(privateArchiveDirectory, { recursive: true, mode: 0o700 });
    await chmod(privateArchiveDirectory, 0o700);
    savedPath = path.join(privateArchiveDirectory, storedName);
    await writeFile(savedPath, bytes, { flag: "wx", mode: 0o600 });
    database.exec("BEGIN IMMEDIATE");
    try {
      const result = database
        .prepare(
          `INSERT INTO surat_arsip
             (jenis, kategori, nomor_surat, judul, tanggal_surat,
              pihak_terkait, deskripsi, nama_asli, nama_file,
              mime_type, ukuran, dibuat_oleh)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          values.jenis,
          values.kategori,
          values.nomorSurat,
          values.judul,
          values.tanggalSurat,
          values.pihakTerkait,
          values.deskripsi,
          originalName,
          storedName,
          format.mimeType,
          bytes.length,
          actorId,
        );
      const id = Number(result.lastInsertRowid);
      recordActivity(
        database,
        actorId,
        "surat_arsip.dibuat",
        "surat_arsip",
        id,
        actorName,
      );
      database.exec("COMMIT");
      return id;
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  } catch (error) {
    if (savedPath) {
      try {
        await unlink(savedPath);
      } catch (cleanupError) {
        console.error("Gagal membersihkan file arsip yang tidak tersimpan:", cleanupError);
      }
    }
    throw error;
  }
}

export function updateAdministrativeArchive(
  database: DatabaseSync,
  body: Record<string, unknown>,
  actorId: number,
  actorName: string,
) {
  const id = positiveId(body.id);
  const existing = database
    .prepare("SELECT is_demo FROM surat_arsip WHERE id = ?")
    .get(id);
  if (!existing) {
    throw new ArchiveError("Dokumen tidak ditemukan.", 404);
  }
  if (existing.is_demo === 1) {
    throw new ArchiveError("Data demo tidak dapat diubah.", 409);
  }
  if (body.arsipkan === true || body.arsipkan === false) {
    const action = body.arsipkan ? "diarsipkan" : "dipulihkan";
    database.exec("BEGIN IMMEDIATE");
    try {
      database
        .prepare(
          `UPDATE surat_arsip
           SET diarsipkan_pada = ?,
               diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`,
        )
        .run(body.arsipkan ? new Date().toISOString() : null, id);
      recordActivity(
        database,
        actorId,
        `surat_arsip.${action}`,
        "surat_arsip",
        id,
        actorName,
      );
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
    return id;
  }

  const source = new FormData();
  for (const [key, value] of Object.entries(body)) {
    if (typeof value === "string") source.set(key, value);
  }
  const values = archiveFields(source);
  database.exec("BEGIN IMMEDIATE");
  try {
    database
      .prepare(
        `UPDATE surat_arsip
         SET jenis = ?, kategori = ?, nomor_surat = ?, judul = ?,
             tanggal_surat = ?, pihak_terkait = ?, deskripsi = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(
        values.jenis,
        values.kategori,
        values.nomorSurat,
        values.judul,
        values.tanggalSurat,
        values.pihakTerkait,
        values.deskripsi,
        id,
      );
    recordActivity(
      database,
      actorId,
      "surat_arsip.diubah",
      "surat_arsip",
      id,
      actorName,
    );
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  return id;
}

export function getAdministrativeArchiveFile(
  database: DatabaseSync,
  rawId: string,
) {
  const id = positiveId(rawId);
  const row = database
    .prepare(
      `SELECT nama_asli, nama_file, mime_type, ukuran
       FROM surat_arsip WHERE id = ?`,
    )
    .get(id);
  if (!row || typeof row.nama_file !== "string") {
    throw new ArchiveError("Dokumen tidak ditemukan.", 404);
  }
  if (
    !/^[a-f0-9-]+\.(pdf|jpg|png)$/.test(row.nama_file) ||
    !["application/pdf", "image/jpeg", "image/png"].includes(
      String(row.mime_type),
    )
  ) {
    throw new Error("The stored administrative archive path or MIME type is invalid.");
  }
  return {
    filePath: path.join(privateArchiveDirectory, row.nama_file),
    originalName: String(row.nama_asli),
    mimeType: String(row.mime_type),
    ukuran: Number(row.ukuran),
  };
}
