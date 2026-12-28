import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { chmod, mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { recordActivity } from "@/lib/activity";
import { getDataDirectory } from "@/lib/db";

const privateUploadDirectory = path.join(
  getDataDirectory(),
  "private",
  "spmb",
);
const maximumDocumentCount = 5;
const maximumDocumentBytes = 2 * 1024 * 1024;
const maximumTotalDocumentBytes = 8 * 1024 * 1024;
const allowedStatuses = [
  "diajukan",
  "perlu_perbaikan",
  "terverifikasi",
  "dalam_seleksi",
  "diterima",
  "tidak_diterima",
  "registrasi_ulang",
] as const;

export type SpmbStatus = (typeof allowedStatuses)[number];

export type SpmbDocument = {
  id: number;
  namaAsli: string;
  mimeType: string;
  ukuran: number;
  status: string;
  catatan: string | null;
};

export type SpmbCycle = {
  id: number;
  nama: string;
  tahunAjaranId: number;
  tahunAjaran: string;
  mulaiPendaftaran: string;
  akhirPendaftaran: string;
  kuota: number;
  informasi: string;
  status: string;
  isDemo: number;
  jumlahPendaftar: number;
};

export type SpmbSelection = {
  id: number;
  tahap: string;
  hasil: string;
  catatan: string | null;
  dibuatPada: string;
};

export type SpmbStatusHistory = {
  statusSebelumnya: string | null;
  statusBaru: string;
  catatan: string | null;
  dibuatPada: string;
};

export type SpmbApplicant = {
  id: number;
  nomorPendaftaran: string;
  nama: string;
  nisn: string | null;
  jenisKelamin: string;
  tanggalLahir: string;
  alamat: string;
  waliNama: string;
  waliNIK: string | null;
  waliHubungan: string;
  waliTelepon: string;
  waliEmail: string | null;
  waliAlamat: string | null;
  status: SpmbStatus;
  catatan: string | null;
  namaGelombang: string;
  isDemo: number;
  siswaId: number | null;
  diajukanPada: string;
  documents: SpmbDocument[];
  seleksi: SpmbSelection[];
  riwayat: SpmbStatusHistory[];
};

export class SpmbError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function requiredText(
  source: FormData | Record<string, unknown>,
  key: string,
  label: string,
  maximumLength = 150,
) {
  const value =
    source instanceof FormData ? source.get(key) : source[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new SpmbError(`${label} wajib diisi.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximumLength) {
    throw new SpmbError(`${label} terlalu panjang.`, 400);
  }
  return normalized;
}

function optionalText(
  source: FormData | Record<string, unknown>,
  key: string,
  label: string,
  maximumLength = 300,
) {
  const value =
    source instanceof FormData ? source.get(key) : source[key];
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.trim().length > maximumLength) {
    throw new SpmbError(`${label} tidak valid.`, 400);
  }
  return value.trim() || null;
}

function validDate(value: string, label: string) {
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(`${value}T00:00:00.000Z`)
    : NaN;
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString().slice(0, 10) !== value
  ) {
    throw new SpmbError(`${label} harus berupa tanggal yang valid.`, 400);
  }
  return value;
}

function optionalEmail(value: string | null) {
  const email = value?.toLowerCase() ?? null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new SpmbError("Format email wali tidak valid.", 400);
  }
  return email;
}

function validNisn(value: string | null) {
  if (value && !/^\d{10}$/.test(value)) {
    throw new SpmbError("NISN harus kosong atau terdiri dari 10 angka.", 400);
  }
  return value;
}

function transaction<T>(database: DatabaseSync, action: () => T): T {
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = action();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function getCurrentOpenPeriod(database: DatabaseSync) {
  return database
    .prepare(
      `SELECT spmb_gelombang.id, spmb_gelombang.nama,
              spmb_gelombang.tahun_ajaran_id, spmb_gelombang.mulai_pendaftaran,
              spmb_gelombang.akhir_pendaftaran, spmb_gelombang.kuota,
              spmb_gelombang.informasi, tahun_ajaran.nama AS nama_tahun_ajaran,
              (SELECT COUNT(*) FROM pendaftar
               WHERE pendaftar.gelombang_id = spmb_gelombang.id
                 AND pendaftar.is_demo = 0) AS jumlah_pendaftar
       FROM spmb_gelombang
       JOIN tahun_ajaran ON tahun_ajaran.id = spmb_gelombang.tahun_ajaran_id
       WHERE spmb_gelombang.status = 'buka'
         AND spmb_gelombang.is_demo = 0
         AND date('now') BETWEEN spmb_gelombang.mulai_pendaftaran
                             AND spmb_gelombang.akhir_pendaftaran
       ORDER BY spmb_gelombang.id DESC
       LIMIT 1`,
    )
    .get();
}

export function getPublicSpmbInfo(database: DatabaseSync) {
  const school = database
    .prepare("SELECT nama FROM sekolah WHERE id = 1")
    .get();
  const period = database
    .prepare(
      `SELECT spmb_gelombang.id, spmb_gelombang.nama,
              spmb_gelombang.mulai_pendaftaran,
              spmb_gelombang.akhir_pendaftaran, spmb_gelombang.kuota,
              spmb_gelombang.informasi, spmb_gelombang.status,
              tahun_ajaran.nama AS nama_tahun_ajaran,
              (SELECT COUNT(*) FROM pendaftar
               WHERE pendaftar.gelombang_id = spmb_gelombang.id
                 AND pendaftar.is_demo = 0) AS jumlah_pendaftar
       FROM spmb_gelombang
       JOIN tahun_ajaran ON tahun_ajaran.id = spmb_gelombang.tahun_ajaran_id
       WHERE spmb_gelombang.is_demo = 0
       ORDER BY
         CASE WHEN spmb_gelombang.status = 'buka'
                    AND date('now') BETWEEN spmb_gelombang.mulai_pendaftaran
                                        AND spmb_gelombang.akhir_pendaftaran
              THEN 0 ELSE 1 END,
         spmb_gelombang.id DESC
       LIMIT 1`,
    )
    .get();

  const openNow =
    period?.status === "buka" &&
    typeof period.mulai_pendaftaran === "string" &&
    typeof period.akhir_pendaftaran === "string" &&
    Boolean(
      database
        .prepare(
          `SELECT 1 AS terbuka
           WHERE date('now') BETWEEN ? AND ?`,
        )
        .get(period.mulai_pendaftaran, period.akhir_pendaftaran),
    );
  const kuota = typeof period?.kuota === "number" ? period.kuota : 0;
  const terisi =
    typeof period?.jumlah_pendaftar === "number"
      ? period.jumlah_pendaftar
      : 0;
  const kuotaTersedia = openNow && terisi < kuota;

  return {
    sekolah:
      typeof school?.nama === "string" ? school.nama : "Sekolah",
    pendaftaranDibuka: kuotaTersedia,
    pesan:
      !period
        ? "Belum ada informasi gelombang pendaftaran."
        : !openNow
          ? "Pendaftaran saat ini tidak dibuka."
          : !kuotaTersedia
            ? "Kuota pendaftaran telah terpenuhi."
            : "Pendaftaran sedang dibuka.",
    gelombang: period
      ? {
          id: Number(period.id),
          nama: String(period.nama),
          tahunAjaran: String(period.nama_tahun_ajaran),
          mulaiPendaftaran: String(period.mulai_pendaftaran),
          akhirPendaftaran: String(period.akhir_pendaftaran),
          kuota,
          jumlahPendaftar: terisi,
          informasi: String(period.informasi ?? ""),
        }
      : null,
  };
}

type DocumentFormat = {
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  extension: "pdf" | "jpg" | "png";
  matches: (bytes: Buffer) => boolean;
};

const documentFormats: DocumentFormat[] = [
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

type SavedDocument = {
  originalName: string;
  storedName: string;
  mimeType: DocumentFormat["mimeType"];
  size: number;
  bytes: Buffer;
};

function safeOriginalName(name: string) {
  const baseName = name.replaceAll("\\", "/").split("/").pop() ?? "";
  const safeName = baseName.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!safeName || safeName.length > 180) {
    throw new SpmbError("Nama file dokumen tidak valid.", 400);
  }
  return safeName;
}

async function readDocuments(formData: FormData): Promise<SavedDocument[]> {
  const entries = formData.getAll("dokumen");
  if (entries.length > maximumDocumentCount + 1) {
    throw new SpmbError(`Maksimal ${maximumDocumentCount} file dokumen.`, 400);
  }
  if (entries.some((entry) => !(entry instanceof File))) {
    throw new SpmbError("Format dokumen tidak valid.", 400);
  }
  const files = entries.filter(
    (entry): entry is File => entry instanceof File && entry.size > 0,
  );
  if (files.length > maximumDocumentCount) {
    throw new SpmbError(`Maksimal ${maximumDocumentCount} file dokumen.`, 400);
  }

  let totalSize = 0;
  const documents: SavedDocument[] = [];
  for (const file of files) {
    if (file.size > maximumDocumentBytes) {
      throw new SpmbError("Ukuran setiap dokumen maksimal 2 MB.", 400);
    }
    totalSize += file.size;
    if (totalSize > maximumTotalDocumentBytes) {
      throw new SpmbError("Ukuran seluruh dokumen maksimal 8 MB.", 400);
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const format = documentFormats.find(
      (candidate) =>
        candidate.mimeType === file.type && candidate.matches(bytes),
    );
    if (!format) {
      throw new SpmbError(
        "Dokumen hanya boleh berupa PDF, JPEG, atau PNG dengan isi file yang valid.",
        400,
      );
    }
    documents.push({
      originalName: safeOriginalName(file.name),
      storedName: `${randomUUID()}.${format.extension}`,
      mimeType: format.mimeType,
      size: bytes.length,
      bytes,
    });
  }
  return documents;
}

function applicationFields(formData: FormData) {
  const nama = requiredText(formData, "nama", "Nama calon murid");
  const nisn = validNisn(optionalText(formData, "nisn", "NISN", 10));
  const gender = requiredText(formData, "jenis_kelamin", "Jenis kelamin", 1);
  if (gender !== "L" && gender !== "P") {
    throw new SpmbError("Jenis kelamin tidak dikenal.", 400);
  }
  const tempatLahir = requiredText(formData, "tempat_lahir", "Tempat lahir", 100);
  const tanggalLahir = validDate(
    requiredText(formData, "tanggal_lahir", "Tanggal lahir", 10),
    "Tanggal lahir",
  );
  if (tanggalLahir > new Date().toISOString().slice(0, 10)) {
    throw new SpmbError("Tanggal lahir tidak boleh di masa depan.", 400);
  }
  const alamat = requiredText(formData, "alamat", "Alamat", 1000);
  const waliNama = requiredText(formData, "wali_nama", "Nama orang tua/wali");
  const waliNik = optionalText(formData, "wali_nik", "NIK wali", 32);
  const waliHubungan = requiredText(
    formData,
    "wali_hubungan",
    "Hubungan dengan calon murid",
    10,
  );
  if (!["Ayah", "Ibu", "Wali"].includes(waliHubungan)) {
    throw new SpmbError("Hubungan orang tua/wali tidak dikenal.", 400);
  }
  const waliTelepon = requiredText(
    formData,
    "wali_telepon",
    "Nomor telepon wali",
    40,
  );
  if (!/^[+()\d .-]{6,40}$/.test(waliTelepon)) {
    throw new SpmbError("Nomor telepon wali tidak valid.", 400);
  }
  const waliEmail = optionalEmail(
    optionalText(formData, "wali_email", "Email wali", 254),
  );
  const waliAlamat = optionalText(formData, "wali_alamat", "Alamat wali", 1000);

  return {
    nama,
    nisn,
    gender,
    tempatLahir,
    tanggalLahir,
    alamat,
    waliNama,
    waliNik,
    waliHubungan,
    waliTelepon,
    waliEmail,
    waliAlamat,
  };
}

function hashResultCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export async function submitSpmbApplication(
  database: DatabaseSync,
  formData: FormData,
) {
  const period = getCurrentOpenPeriod(database);
  if (!period) {
    throw new SpmbError("Pendaftaran saat ini tidak dibuka.", 409);
  }
  if (Number(period.jumlah_pendaftar) >= Number(period.kuota)) {
    throw new SpmbError("Kuota pendaftaran telah terpenuhi.", 409);
  }

  const fields = applicationFields(formData);
  const documents = await readDocuments(formData);
  const resultCode = randomUUID() + randomUUID();
  const savedPaths: string[] = [];

  try {
    await mkdir(privateUploadDirectory, { recursive: true, mode: 0o700 });
    await chmod(privateUploadDirectory, 0o700);
    for (const document of documents) {
      const filePath = path.join(privateUploadDirectory, document.storedName);
      await writeFile(filePath, document.bytes, { flag: "wx", mode: 0o600 });
      savedPaths.push(filePath);
    }

    const result = transaction(database, () => {
      const currentPeriod = getCurrentOpenPeriod(database);
      if (!currentPeriod || currentPeriod.id !== period.id) {
        throw new SpmbError("Periode pendaftaran sudah berubah atau ditutup.", 409);
      }
      if (Number(currentPeriod.jumlah_pendaftar) >= Number(currentPeriod.kuota)) {
        throw new SpmbError("Kuota pendaftaran telah terpenuhi.", 409);
      }
      if (fields.nisn) {
        const existingStudent = database
          .prepare("SELECT id FROM siswa WHERE nisn = ?")
          .get(fields.nisn);
        const existingApplicant = database
          .prepare("SELECT id FROM pendaftar WHERE nisn = ?")
          .get(fields.nisn);
        if (existingStudent || existingApplicant) {
          throw new SpmbError("NISN sudah terdaftar.", 409);
        }
      }

      const inserted = database
        .prepare(
          `INSERT INTO pendaftar
             (gelombang_id, nisn, nama, jenis_kelamin, tempat_lahir,
              tanggal_lahir, alamat, wali_nama, wali_nik, wali_hubungan,
              wali_telepon, wali_email, wali_alamat, status, token_hasil_hash)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'diajukan', ?)`,
        )
        .run(
          Number(period.id),
          fields.nisn,
          fields.nama,
          fields.gender,
          fields.tempatLahir,
          fields.tanggalLahir,
          fields.alamat,
          fields.waliNama,
          fields.waliNik,
          fields.waliHubungan,
          fields.waliTelepon,
          fields.waliEmail,
          fields.waliAlamat,
          hashResultCode(resultCode),
        );
      const applicantId = Number(inserted.lastInsertRowid);
      const year = String(period.nama_tahun_ajaran).slice(0, 4);
      const applicationNumber = `SPMB-${year}-${String(applicantId).padStart(6, "0")}`;
      database
        .prepare("UPDATE pendaftar SET nomor_pendaftaran = ? WHERE id = ?")
        .run(applicationNumber, applicantId);

      const insertDocument = database.prepare(
        `INSERT INTO dokumen_spmb
           (pendaftar_id, nama_asli, nama_file, mime_type, ukuran)
         VALUES (?, ?, ?, ?, ?)`,
      );
      for (const document of documents) {
        insertDocument.run(
          applicantId,
          document.originalName,
          document.storedName,
          document.mimeType,
          document.size,
        );
      }
      database
        .prepare(
          `INSERT INTO spmb_riwayat_status
             (pendaftar_id, status_baru, catatan)
           VALUES (?, 'diajukan', 'Pendaftaran diterima.')`,
        )
        .run(applicantId);
      recordActivity(
        database,
        null,
        "spmb.pendaftaran.dikirim",
        "pendaftar",
        applicantId,
        "Pendaftar publik",
      );

      return { id: applicantId, nomorPendaftaran: applicationNumber };
    });

    return {
      ...result,
      status: "diajukan" as const,
      kodeHasil: resultCode,
    };
  } catch (error) {
    await Promise.all(
      savedPaths.map(async (filePath) => {
        try {
          await unlink(filePath);
        } catch (cleanupError) {
          if (
            !(cleanupError instanceof Error) ||
            !("code" in cleanupError) ||
            cleanupError.code !== "ENOENT"
          ) {
            console.error("Gagal membersihkan file pendaftaran SPMB:", cleanupError);
          }
        }
      }),
    );
    throw error;
  }
}

export function checkSpmbResult(
  database: DatabaseSync,
  applicationNumber: string,
  resultCode: string,
) {
  if (
    !/^SPMB-\d{4}-\d{6}$/.test(applicationNumber) ||
    resultCode.length < 32 ||
    resultCode.length > 100
  ) {
    throw new SpmbError("Nomor pendaftaran atau kode hasil tidak valid.", 400);
  }
  const row = database
    .prepare(
      `SELECT pendaftar.nomor_pendaftaran, pendaftar.nama, pendaftar.status,
              pendaftar.catatan, spmb_gelombang.nama AS nama_gelombang,
              tahun_ajaran.nama AS nama_tahun_ajaran
       FROM pendaftar
       JOIN spmb_gelombang ON spmb_gelombang.id = pendaftar.gelombang_id
       JOIN tahun_ajaran ON tahun_ajaran.id = spmb_gelombang.tahun_ajaran_id
       WHERE pendaftar.nomor_pendaftaran = ?
         AND pendaftar.token_hasil_hash = ?
         AND pendaftar.is_demo = 0`,
    )
    .get(applicationNumber, hashResultCode(resultCode));
  if (!row) {
    throw new SpmbError("Data pendaftaran atau kode hasil tidak cocok.", 404);
  }
  return {
    nomorPendaftaran: String(row.nomor_pendaftaran),
    nama: String(row.nama),
    status: String(row.status) as SpmbStatus,
    catatan: typeof row.catatan === "string" ? row.catatan : null,
    gelombang: String(row.nama_gelombang),
    tahunAjaran: String(row.nama_tahun_ajaran),
  };
}

export function listSpmbAdminData(
  database: DatabaseSync,
  filters: { cari?: string; status?: string } = {},
) {
  const search = filters.cari?.trim();
  if (search && search.length > 100) {
    throw new SpmbError("Kata pencarian maksimal 100 karakter.", 400);
  }
  if (
    filters.status &&
    !allowedStatuses.includes(filters.status as SpmbStatus)
  ) {
    throw new SpmbError("Filter status pendaftar tidak valid.", 400);
  }

  const cycles: SpmbCycle[] = database
    .prepare(
      `SELECT spmb_gelombang.id, spmb_gelombang.nama,
              spmb_gelombang.tahun_ajaran_id, tahun_ajaran.nama AS tahun_ajaran,
              spmb_gelombang.mulai_pendaftaran, spmb_gelombang.akhir_pendaftaran,
              spmb_gelombang.kuota, spmb_gelombang.informasi,
              spmb_gelombang.status, spmb_gelombang.is_demo,
              (SELECT COUNT(*) FROM pendaftar
               WHERE pendaftar.gelombang_id = spmb_gelombang.id
                 AND pendaftar.is_demo = 0) AS jumlah_pendaftar
       FROM spmb_gelombang
       JOIN tahun_ajaran ON tahun_ajaran.id = spmb_gelombang.tahun_ajaran_id
       ORDER BY spmb_gelombang.id DESC`,
    )
    .all()
    .map((row) => {
      if (
        typeof row.id !== "number" ||
        typeof row.nama !== "string" ||
        typeof row.tahun_ajaran_id !== "number" ||
        typeof row.tahun_ajaran !== "string" ||
        typeof row.mulai_pendaftaran !== "string" ||
        typeof row.akhir_pendaftaran !== "string" ||
        typeof row.kuota !== "number" ||
        typeof row.status !== "string"
      ) {
        throw new Error("The SPMB cycle record has an invalid shape.");
      }
      return {
        id: row.id,
        nama: row.nama,
        tahunAjaranId: row.tahun_ajaran_id,
        tahunAjaran: row.tahun_ajaran,
        mulaiPendaftaran: row.mulai_pendaftaran,
        akhirPendaftaran: row.akhir_pendaftaran,
        kuota: row.kuota,
        informasi: typeof row.informasi === "string" ? row.informasi : "",
        status: row.status,
        isDemo: Number(row.is_demo),
        jumlahPendaftar: Number(row.jumlah_pendaftar ?? 0),
      };
    });

  const conditions: string[] = [];
  const parameters: string[] = [];
  if (filters.status) {
    conditions.push("pendaftar.status = ?");
    parameters.push(filters.status);
  }
  if (search) {
    conditions.push(
      `(pendaftar.nama LIKE ? ESCAPE '\\'
        OR pendaftar.nomor_pendaftaran LIKE ? ESCAPE '\\'
        OR pendaftar.nisn LIKE ? ESCAPE '\\'
        OR pendaftar.wali_nama LIKE ? ESCAPE '\\')`,
    );
    const escaped = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    parameters.push(escaped, escaped, escaped, escaped);
  }
  const applicants = database
    .prepare(
      `SELECT pendaftar.id, pendaftar.nomor_pendaftaran,
              pendaftar.nama, pendaftar.nisn, pendaftar.jenis_kelamin,
              pendaftar.tanggal_lahir, pendaftar.alamat, pendaftar.wali_nama,
              pendaftar.wali_nik, pendaftar.wali_hubungan,
              pendaftar.wali_telepon, pendaftar.wali_email,
              pendaftar.wali_alamat, pendaftar.status, pendaftar.catatan,
              pendaftar.siswa_id, pendaftar.is_demo, pendaftar.diajukan_pada,
              pendaftar.gelombang_id, spmb_gelombang.nama AS nama_gelombang
       FROM pendaftar
       JOIN spmb_gelombang ON spmb_gelombang.id = pendaftar.gelombang_id
       ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY pendaftar.diajukan_pada DESC
       LIMIT 500`,
    )
    .all(...parameters)
    .map((row): SpmbApplicant => {
      if (
        typeof row.id !== "number" ||
        typeof row.nomor_pendaftaran !== "string" ||
        typeof row.nama !== "string" ||
        typeof row.jenis_kelamin !== "string" ||
        typeof row.tanggal_lahir !== "string" ||
        typeof row.wali_nama !== "string" ||
        typeof row.wali_telepon !== "string" ||
        typeof row.status !== "string" ||
        typeof row.nama_gelombang !== "string"
      ) {
        throw new Error("The SPMB applicant record has an invalid shape.");
      }
      const documents = database
        .prepare(
          `SELECT id, nama_asli, mime_type, ukuran, status, catatan
           FROM dokumen_spmb WHERE pendaftar_id = ? ORDER BY id`,
        )
        .all(row.id)
        .map((document): SpmbDocument => ({
          id: Number(document.id),
          namaAsli: String(document.nama_asli),
          mimeType: String(document.mime_type),
          ukuran: Number(document.ukuran),
          status: String(document.status),
          catatan: typeof document.catatan === "string" ? document.catatan : null,
        }));
      const seleksi = database
        .prepare(
          `SELECT id, tahap, hasil, catatan, dibuat_pada
           FROM seleksi_spmb WHERE pendaftar_id = ? ORDER BY id`,
        )
        .all(row.id)
        .map((selection): SpmbSelection => ({
          id: Number(selection.id),
          tahap: String(selection.tahap),
          hasil: String(selection.hasil),
          catatan:
            typeof selection.catatan === "string" ? selection.catatan : null,
          dibuatPada: String(selection.dibuat_pada),
        }));
      const riwayat = database
        .prepare(
          `SELECT status_sebelumnya, status_baru, catatan, dibuat_pada
           FROM spmb_riwayat_status WHERE pendaftar_id = ? ORDER BY id`,
        )
        .all(row.id)
        .map((history): SpmbStatusHistory => ({
          statusSebelumnya:
            typeof history.status_sebelumnya === "string"
              ? history.status_sebelumnya
              : null,
          statusBaru: String(history.status_baru),
          catatan: typeof history.catatan === "string" ? history.catatan : null,
          dibuatPada: String(history.dibuat_pada),
        }));

      return {
        id: row.id,
        nomorPendaftaran: row.nomor_pendaftaran,
        nama: row.nama,
        nisn: typeof row.nisn === "string" ? row.nisn : null,
        jenisKelamin: row.jenis_kelamin,
        tanggalLahir: row.tanggal_lahir,
        alamat: String(row.alamat),
        waliNama: row.wali_nama,
        waliNIK: typeof row.wali_nik === "string" ? row.wali_nik : null,
        waliHubungan: String(row.wali_hubungan),
        waliTelepon: row.wali_telepon,
        waliEmail:
          typeof row.wali_email === "string" ? row.wali_email : null,
        waliAlamat:
          typeof row.wali_alamat === "string" ? row.wali_alamat : null,
        status: row.status as SpmbStatus,
        catatan: typeof row.catatan === "string" ? row.catatan : null,
        namaGelombang: row.nama_gelombang,
        isDemo: Number(row.is_demo),
        siswaId: typeof row.siswa_id === "number" ? row.siswa_id : null,
        diajukanPada: String(row.diajukan_pada),
        documents,
        seleksi,
        riwayat,
      };
    });

  return { gelombang: cycles, pendaftar: applicants };
}

function requiredId(value: unknown, label: string) {
  const id = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new SpmbError(`${label} tidak valid.`, 400);
  }
  return id;
}

function validateCycleInput(body: Record<string, unknown>) {
  const nama = requiredText(body, "nama", "Nama gelombang");
  const yearId = requiredId(body.tahun_ajaran_id, "Tahun ajaran");
  const startDate = validDate(
    requiredText(body, "mulai_pendaftaran", "Tanggal mulai", 10),
    "Tanggal mulai pendaftaran",
  );
  const endDate = validDate(
    requiredText(body, "akhir_pendaftaran", "Tanggal selesai", 10),
    "Tanggal akhir pendaftaran",
  );
  if (startDate > endDate) {
    throw new SpmbError("Tanggal akhir harus sama atau setelah tanggal mulai.", 400);
  }
  const quota = Number(body.kuota);
  if (!Number.isSafeInteger(quota) || quota < 1 || quota > 10000) {
    throw new SpmbError("Kuota harus berupa angka antara 1 sampai 10.000.", 400);
  }
  const info = optionalText(body, "informasi", "Informasi", 2000) ?? "";
  const status = body.status;
  if (!["konsep", "buka", "tutup"].includes(String(status))) {
    throw new SpmbError("Status gelombang tidak valid.", 400);
  }
  return { nama, yearId, startDate, endDate, quota, info, status: String(status) };
}

export function createSpmbCycle(
  database: DatabaseSync,
  body: Record<string, unknown>,
) {
  const value = validateCycleInput(body);
  return transaction(database, () => {
    const year = database
      .prepare("SELECT id FROM tahun_ajaran WHERE id = ?")
      .get(value.yearId);
    if (!year) {
      throw new SpmbError("Tahun ajaran tidak ditemukan.", 404);
    }
    if (
      value.status === "buka" &&
      database
        .prepare("SELECT id FROM spmb_gelombang WHERE status = 'buka' LIMIT 1")
        .get()
    ) {
      throw new SpmbError(
        "Tutup gelombang lain sebelum membuka gelombang ini.",
        409,
      );
    }
    const result = database
      .prepare(
        `INSERT INTO spmb_gelombang
           (nama, tahun_ajaran_id, mulai_pendaftaran, akhir_pendaftaran,
            kuota, informasi, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        value.nama,
        value.yearId,
        value.startDate,
        value.endDate,
        value.quota,
        value.info,
        value.status,
      );
    return Number(result.lastInsertRowid);
  });
}

export function updateSpmbCycleStatus(
  database: DatabaseSync,
  body: Record<string, unknown>,
) {
  const id = requiredId(body.id, "ID gelombang");
  const status = body.status;
  if (
    typeof status !== "string" ||
    !["konsep", "buka", "tutup"].includes(status)
  ) {
    throw new SpmbError("Status gelombang tidak valid.", 400);
  }
  return transaction(database, () => {
    const cycle = database
      .prepare("SELECT is_demo FROM spmb_gelombang WHERE id = ?")
      .get(id);
    if (!cycle) {
      throw new SpmbError("Gelombang pendaftaran tidak ditemukan.", 404);
    }
    if (status === "buka" && cycle.is_demo === 1) {
      throw new SpmbError(
        "Gelombang demo tidak dapat dibuka untuk pendaftaran.",
        409,
      );
    }
    if (
      status === "buka" &&
      database
        .prepare(
          "SELECT id FROM spmb_gelombang WHERE status = 'buka' AND id <> ? LIMIT 1",
        )
        .get(id)
    ) {
      throw new SpmbError(
        "Tutup gelombang lain sebelum membuka gelombang ini.",
        409,
      );
    }
    database
      .prepare(
        `UPDATE spmb_gelombang
         SET status = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(status, id);
    return id;
  });
}

export function updateSpmbApplicantStatus(
  database: DatabaseSync,
  applicantId: number,
  body: Record<string, unknown>,
  userId: number,
) {
  const nextStatus = body.status;
  if (
    typeof nextStatus !== "string" ||
    !allowedStatuses.includes(nextStatus as SpmbStatus)
  ) {
    throw new SpmbError("Status pendaftar tidak dikenal.", 400);
  }
  const note = optionalText(body, "catatan", "Catatan", 1000);
  if (nextStatus === "perlu_perbaikan" && !note) {
    throw new SpmbError("Catatan perbaikan wajib diisi.", 400);
  }
  if (nextStatus === "tidak_diterima" && !note) {
    throw new SpmbError("Alasan keputusan wajib diisi.", 400);
  }

  return transaction(database, () => {
    const current = database
      .prepare("SELECT status, siswa_id FROM pendaftar WHERE id = ?")
      .get(applicantId);
    if (!current || typeof current.status !== "string") {
      throw new SpmbError("Pendaftar tidak ditemukan.", 404);
    }
    if (current.siswa_id !== null) {
      throw new SpmbError("Pendaftar yang sudah menjadi siswa tidak dapat diubah statusnya.", 409);
    }
    const transitions: Record<SpmbStatus, readonly SpmbStatus[]> = {
      diajukan: ["perlu_perbaikan", "terverifikasi"],
      perlu_perbaikan: ["terverifikasi"],
      terverifikasi: ["dalam_seleksi"],
      dalam_seleksi: ["diterima", "tidak_diterima"],
      diterima: ["registrasi_ulang"],
      tidak_diterima: [],
      registrasi_ulang: [],
    };
    const fromStatus = current.status as SpmbStatus;
    if (!transitions[fromStatus]?.includes(nextStatus as SpmbStatus)) {
      throw new SpmbError(
        `Perubahan status ${fromStatus} menjadi ${nextStatus} tidak diperbolehkan.`,
        409,
      );
    }
    if (nextStatus === "terverifikasi") {
      const pendingDocument = database
        .prepare(
          `SELECT id FROM dokumen_spmb
           WHERE pendaftar_id = ?
             AND status IN ('menunggu', 'perlu_perbaikan')
           LIMIT 1`,
        )
        .get(applicantId);
      if (pendingDocument) {
        throw new SpmbError(
          "Periksa semua dokumen yang diunggah sebelum verifikasi.",
          409,
        );
      }
    }

    database
      .prepare(
        `UPDATE pendaftar
         SET status = ?, catatan = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(nextStatus, note, applicantId);
    database
      .prepare(
        `INSERT INTO spmb_riwayat_status
           (pendaftar_id, status_sebelumnya, status_baru, catatan, pengguna_id)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(applicantId, fromStatus, nextStatus, note, userId);
    return applicantId;
  });
}

export function reviewSpmbDocument(
  database: DatabaseSync,
  documentId: number,
  body: Record<string, unknown>,
  userId: number,
) {
  const status = body.status;
  if (
    typeof status !== "string" ||
    !["diterima", "perlu_perbaikan"].includes(status)
  ) {
    throw new SpmbError("Status dokumen tidak valid.", 400);
  }
  const note = optionalText(body, "catatan", "Catatan dokumen", 1000);
  if (status === "perlu_perbaikan" && !note) {
    throw new SpmbError("Catatan perbaikan dokumen wajib diisi.", 400);
  }
  const result = database
    .prepare(
      `UPDATE dokumen_spmb
       SET status = ?, catatan = ?, ditinjau_oleh = ?,
           ditinjau_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
    )
    .run(status, note, userId, documentId);
  if (Number(result.changes) === 0) {
    throw new SpmbError("Dokumen tidak ditemukan.", 404);
  }
  return documentId;
}

export function addSpmbSelection(
  database: DatabaseSync,
  applicantId: number,
  body: Record<string, unknown>,
  userId: number,
) {
  const stage = requiredText(body, "tahap", "Tahap seleksi", 100);
  const result = body.hasil;
  if (
    typeof result !== "string" ||
    !["menunggu", "lulus", "tidak_lulus"].includes(result)
  ) {
    throw new SpmbError("Hasil seleksi tidak dikenal.", 400);
  }
  const note = optionalText(body, "catatan", "Catatan seleksi", 1000);

  return transaction(database, () => {
    const applicant = database
      .prepare("SELECT status, siswa_id FROM pendaftar WHERE id = ?")
      .get(applicantId);
    if (!applicant) {
      throw new SpmbError("Pendaftar tidak ditemukan.", 404);
    }
    if (
      applicant.status !== "terverifikasi" &&
      applicant.status !== "dalam_seleksi"
    ) {
      throw new SpmbError(
        "Pendaftar harus terverifikasi sebelum hasil seleksi dicatat.",
        409,
      );
    }
    if (applicant.siswa_id !== null) {
      throw new SpmbError("Data seleksi pendaftar sudah dikonversi.", 409);
    }
    database
      .prepare(
        `INSERT INTO seleksi_spmb
           (pendaftar_id, tahap, hasil, catatan, dibuat_oleh)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(applicantId, stage, result, note, userId);

    if (applicant.status === "terverifikasi") {
      database
        .prepare(
          `UPDATE pendaftar
           SET status = 'dalam_seleksi',
               diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`,
        )
        .run(applicantId);
      database
        .prepare(
          `INSERT INTO spmb_riwayat_status
             (pendaftar_id, status_sebelumnya, status_baru, catatan, pengguna_id)
           VALUES (?, 'terverifikasi', 'dalam_seleksi', ?, ?)`,
        )
        .run(applicantId, "Seleksi dimulai.", userId);
    }
    return applicantId;
  });
}

export function convertSpmbApplicant(
  database: DatabaseSync,
  applicantId: number,
  body: Record<string, unknown>,
) {
  const nis = requiredText(body, "nis", "NIS", 50);
  const classValue = body.kelas_id;
  const yearValue = body.tahun_ajaran_id;
  const startValue = body.mulai_pada;
  const hasClass = classValue !== undefined && classValue !== null && classValue !== "";
  const hasYear = yearValue !== undefined && yearValue !== null && yearValue !== "";
  if (hasClass !== hasYear) {
    throw new SpmbError("Kelas dan tahun ajaran harus dipilih bersama.", 400);
  }
  const classId = hasClass ? requiredId(classValue, "Kelas") : null;
  const yearId = hasYear ? requiredId(yearValue, "Tahun ajaran") : null;
  const startDate =
    classId !== null
      ? validDate(
          typeof startValue === "string" ? startValue : "",
          "Tanggal mulai kelas",
        )
      : null;

  return transaction(database, () => {
    const applicant = database
      .prepare("SELECT * FROM pendaftar WHERE id = ?")
      .get(applicantId);
    if (!applicant) {
      throw new SpmbError("Pendaftar tidak ditemukan.", 404);
    }
    if (applicant.status !== "registrasi_ulang") {
      throw new SpmbError("Pendaftar harus menyelesaikan daftar ulang terlebih dahulu.", 409);
    }
    if (applicant.siswa_id !== null) {
      throw new SpmbError("Pendaftar ini sudah dikonversi menjadi siswa.", 409);
    }
    if (typeof applicant.nama !== "string" || typeof applicant.nisn !== "string" && applicant.nisn !== null) {
      throw new Error("The SPMB applicant record has an invalid shape.");
    }
    const duplicateNis = database
      .prepare("SELECT id FROM siswa WHERE nis = ?")
      .get(nis);
    if (duplicateNis) {
      throw new SpmbError("NIS sudah digunakan oleh siswa lain.", 409);
    }
    if (applicant.nisn) {
      const duplicateNisn = database
        .prepare("SELECT id FROM siswa WHERE nisn = ?")
        .get(applicant.nisn);
      if (duplicateNisn) {
        throw new SpmbError("NISN sudah digunakan oleh siswa lain.", 409);
      }
    }

    let guardianId: number | null = null;
    if (typeof applicant.wali_nik === "string" && applicant.wali_nik) {
      const existingGuardian = database
        .prepare("SELECT id FROM orang_tua WHERE nik = ?")
        .get(applicant.wali_nik);
      if (typeof existingGuardian?.id === "number") {
        guardianId = existingGuardian.id;
      }
    }
    if (guardianId === null) {
      const guardian = database
        .prepare(
          `INSERT INTO orang_tua
             (nama, nik, email, telepon, alamat, is_demo)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          applicant.wali_nama,
          applicant.wali_nik,
          applicant.wali_email,
          applicant.wali_telepon,
          applicant.wali_alamat,
          applicant.is_demo,
        );
      guardianId = Number(guardian.lastInsertRowid);
    }

    const student = database
      .prepare(
        `INSERT INTO siswa
           (id_internal, nis, nisn, nama, jenis_kelamin, tempat_lahir,
            tanggal_lahir, alamat, status, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?)`,
      )
      .run(
        randomUUID(),
        nis,
        applicant.nisn,
        applicant.nama,
        applicant.jenis_kelamin,
        applicant.tempat_lahir,
        applicant.tanggal_lahir,
        applicant.alamat,
        applicant.is_demo,
      );
    const studentId = Number(student.lastInsertRowid);
    database
      .prepare(
        `INSERT INTO siswa_orang_tua
           (siswa_id, orang_tua_id, hubungan, utama)
         VALUES (?, ?, ?, 1)`,
      )
      .run(studentId, guardianId, applicant.wali_hubungan);

    if (classId !== null && yearId !== null && startDate !== null) {
      const schoolClass = database
        .prepare(
          `SELECT kapasitas FROM kelas
           WHERE id = ? AND diarsipkan_pada IS NULL`,
        )
        .get(classId);
      if (typeof schoolClass?.kapasitas !== "number") {
        throw new SpmbError("Kelas tidak ditemukan atau diarsipkan.", 404);
      }
      const year = database
        .prepare("SELECT id FROM tahun_ajaran WHERE id = ?")
        .get(yearId);
      if (!year) {
        throw new SpmbError("Tahun ajaran tidak ditemukan.", 404);
      }
      const enrollment = database
        .prepare(
          `SELECT COUNT(*) AS jumlah FROM anggota_kelas
           WHERE kelas_id = ? AND tahun_ajaran_id = ? AND selesai_pada IS NULL`,
        )
        .get(classId, yearId);
      if (Number(enrollment?.jumlah ?? 0) >= schoolClass.kapasitas) {
        throw new SpmbError("Kapasitas kelas sudah penuh.", 409);
      }
      database
        .prepare(
          `INSERT INTO anggota_kelas
             (siswa_id, kelas_id, tahun_ajaran_id, mulai_pada)
           VALUES (?, ?, ?, ?)`,
        )
        .run(studentId, classId, yearId, startDate);
    }

    database
      .prepare(
        `UPDATE pendaftar
         SET siswa_id = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND siswa_id IS NULL`,
      )
      .run(studentId, applicantId);
    return studentId;
  });
}

export function getSpmbDocument(
  database: DatabaseSync,
  documentId: number,
) {
  const row = database
    .prepare(
      `SELECT id, nama_asli, nama_file, mime_type, ukuran
       FROM dokumen_spmb WHERE id = ?`,
    )
    .get(documentId);
  if (!row || typeof row.nama_file !== "string") {
    throw new SpmbError("Dokumen tidak ditemukan.", 404);
  }
  if (
    !/^[a-f0-9-]+\.(pdf|jpg|png)$/.test(row.nama_file) ||
    !["application/pdf", "image/jpeg", "image/png"].includes(
      String(row.mime_type),
    )
  ) {
    throw new Error("The stored SPMB document path or MIME type is invalid.");
  }
  return {
    filePath: path.join(privateUploadDirectory, row.nama_file),
    originalName: String(row.nama_asli),
    mimeType: String(row.mime_type),
    size: Number(row.ukuran),
  };
}

export function getSpmbReportRows(
  database: DatabaseSync,
  filters: { cari?: string; status?: string } = {},
) {
  const search = filters.cari?.trim();
  if (search && search.length > 100) {
    throw new RangeError("Kata pencarian maksimal 100 karakter.");
  }
  if (
    filters.status &&
    !allowedStatuses.includes(filters.status as SpmbStatus)
  ) {
    throw new RangeError("Filter status SPMB tidak valid.");
  }
  const conditions: string[] = [];
  const parameters: string[] = [];
  if (filters.status) {
    conditions.push("pendaftar.status = ?");
    parameters.push(filters.status);
  }
  if (search) {
    conditions.push(
      `(pendaftar.nama LIKE ? ESCAPE '\\'
        OR pendaftar.nomor_pendaftaran LIKE ? ESCAPE '\\'
        OR pendaftar.nisn LIKE ? ESCAPE '\\')`,
    );
    const escaped = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    parameters.push(escaped, escaped, escaped);
  }
  return database
    .prepare(
      `SELECT pendaftar.id, pendaftar.nomor_pendaftaran,
              pendaftar.nama, pendaftar.nisn,
              pendaftar.jenis_kelamin, pendaftar.status,
              spmb_gelombang.nama AS gelombang,
              pendaftar.diajukan_pada,
              CASE WHEN pendaftar.is_demo = 1 THEN 'Demo'
                   ELSE 'Data sekolah' END AS jenis_data
       FROM pendaftar
       JOIN spmb_gelombang ON spmb_gelombang.id = pendaftar.gelombang_id
       ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY pendaftar.diajukan_pada DESC
       LIMIT 10000`,
    )
    .all(...parameters)
    .map((row) => ({ ...row }));
}
