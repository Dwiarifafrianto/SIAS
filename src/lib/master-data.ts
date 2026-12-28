import "server-only";

import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type { DatabaseSync } from "node:sqlite";
import type { MasterModule, MasterRow } from "@/lib/master-definitions";

export class MasterDataError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const permissionByModule: Record<MasterModule, string> = {
  pengguna: "pengguna",
  peran: "peran",
  siswa: "siswa",
  "orang-tua": "orang_tua",
  guru: "guru",
  kelas: "kelas",
  "tahun-ajaran": "tahun_ajaran",
  "mata-pelajaran": "mata_pelajaran",
};

export function permissionForModule(
  module: MasterModule,
  action: "baca" | "ubah",
) {
  return `${permissionByModule[module]}.${action}`;
}

function requiredText(
  body: Record<string, unknown>,
  key: string,
  label: string,
  maximumLength = 150,
) {
  const value = body[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new MasterDataError(`${label} wajib diisi.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximumLength) {
    throw new MasterDataError(`${label} terlalu panjang.`, 400);
  }
  return normalized;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
  label: string,
  maximumLength = 500,
) {
  const value = body[key];
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    throw new MasterDataError(`${label} tidak valid.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximumLength) {
    throw new MasterDataError(`${label} terlalu panjang.`, 400);
  }
  return normalized || null;
}

function optionalEmail(body: Record<string, unknown>, key: string, label: string) {
  const email = optionalText(body, key, label, 254)?.toLowerCase() ?? null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new MasterDataError(`${label} tidak valid.`, 400);
  }
  return email;
}

function requiredEmail(body: Record<string, unknown>) {
  const email = requiredText(body, "email", "Email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new MasterDataError("Format email tidak valid.", 400);
  }
  return email;
}

function integer(
  body: Record<string, unknown>,
  key: string,
  label: string,
  options: { required?: boolean; minimum?: number; maximum?: number } = {},
) {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === "") {
    if (options.required) {
      throw new MasterDataError(`${label} wajib diisi.`, 400);
    }
    return null;
  }
  const value =
    typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  if (
    !Number.isSafeInteger(value) ||
    (options.minimum !== undefined && value < options.minimum) ||
    (options.maximum !== undefined && value > options.maximum)
  ) {
    throw new MasterDataError(`${label} tidak valid.`, 400);
  }
  return value;
}

function booleanValue(
  body: Record<string, unknown>,
  key: string,
  defaultValue = false,
) {
  const value = body[key];
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== "boolean") {
    throw new MasterDataError("Nilai status tidak valid.", 400);
  }
  return value;
}

function dateValue(
  body: Record<string, unknown>,
  key: string,
  label: string,
  required = false,
) {
  const value = required
    ? requiredText(body, key, label, 10)
    : optionalText(body, key, label, 10);
  if (value === null) {
    return null;
  }
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(`${value}T00:00:00.000Z`)
    : NaN;
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString().slice(0, 10) !== value
  ) {
    throw new MasterDataError(`${label} harus menggunakan tanggal yang valid.`, 400);
  }
  return value;
}

function choice(
  body: Record<string, unknown>,
  key: string,
  label: string,
  allowed: readonly string[],
) {
  const value = requiredText(body, key, label, 30);
  if (!allowed.includes(value)) {
    throw new MasterDataError(`${label} tidak dikenal.`, 400);
  }
  return value;
}

function recordId(body: Record<string, unknown>) {
  const id = integer(body, "id", "ID", { required: true, minimum: 1 });
  if (id === null) {
    throw new MasterDataError("ID tidak valid.", 400);
  }
  return id;
}

function assertUnique(
  database: DatabaseSync,
  table: string,
  column: string,
  value: string | null,
  id?: number,
  insensitive = false,
) {
  if (value === null) {
    return;
  }
  const comparison = insensitive
    ? `lower(${column}) = lower(?)`
    : `${column} = ?`;
  const existing = database
    .prepare(`SELECT id FROM ${table} WHERE ${comparison} AND id <> ?`)
    .get(value, id ?? -1);
  if (existing) {
    throw new MasterDataError("Data dengan nilai tersebut sudah terdaftar.", 409);
  }
}

function assertExists(
  database: DatabaseSync,
  table: string,
  id: number | null,
  label: string,
  where = "",
) {
  if (id === null) {
    return;
  }
  const suffix = where ? ` AND ${where}` : "";
  const exists = database
    .prepare(`SELECT id FROM ${table} WHERE id = ?${suffix}`)
    .get(id);
  if (!exists) {
    throw new MasterDataError(`${label} tidak ditemukan atau tidak aktif.`, 400);
  }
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

function integerList(body: Record<string, unknown>, key: string, label: string) {
  const value = body[key];
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new MasterDataError(`${label} tidak valid.`, 400);
  }
  const ids = value.map((item) =>
    typeof item === "number"
      ? item
      : typeof item === "string" && item
        ? Number(item)
        : NaN,
  );
  if (ids.some((id) => !Number.isSafeInteger(id) || id < 1)) {
    throw new MasterDataError(`${label} tidak valid.`, 400);
  }
  return [...new Set(ids)];
}

function assertActiveSubjects(database: DatabaseSync, ids: number[]) {
  for (const id of ids) {
    assertExists(
      database,
      "mata_pelajaran",
      id,
      "Mata pelajaran",
      "aktif = 1",
    );
  }
}

function assertClassCapacity(
  database: DatabaseSync,
  classId: number,
  capacity: number,
) {
  const enrollment = database
    .prepare(
      `SELECT MAX(jumlah) AS terbanyak
       FROM (
         SELECT COUNT(*) AS jumlah
         FROM anggota_kelas
         WHERE kelas_id = ? AND selesai_pada IS NULL
         GROUP BY tahun_ajaran_id
       )`,
    )
    .get(classId);
  if (Number(enrollment?.terbanyak ?? 0) > capacity) {
    throw new MasterDataError(
      "Kapasitas tidak boleh lebih kecil dari jumlah siswa yang sudah ditempatkan.",
      409,
    );
  }
}

function getOrCreatePosition(database: DatabaseSync, name: string | null) {
  if (!name) {
    return null;
  }
  database.prepare("INSERT OR IGNORE INTO jabatan (nama) VALUES (?)").run(name);
  const row = database
    .prepare("SELECT id FROM jabatan WHERE nama = ? COLLATE NOCASE")
    .get(name);
  if (typeof row?.id !== "number") {
    throw new Error("Gagal menyimpan jabatan.");
  }
  return row.id;
}

function teacherForAccount(
  database: DatabaseSync,
  roleCode: string,
  value: unknown,
  userId?: number,
) {
  const teacherId = integer(
    { guru_id: value },
    "guru_id",
    "Profil guru",
    { minimum: 1 },
  );
  if (roleCode !== "guru") {
    if (teacherId !== null) {
      throw new MasterDataError(
        "Profil guru hanya dapat ditautkan ke akun dengan peran Guru.",
        400,
      );
    }
    return null;
  }
  if (teacherId === null) {
    throw new MasterDataError(
      "Pilih profil guru untuk akun dengan peran Guru.",
      400,
    );
  }

  assertExists(
    database,
    "guru",
    teacherId,
    "Profil guru",
    "status = 'aktif' AND diarsipkan_pada IS NULL",
  );
  const existing = database
    .prepare("SELECT id FROM pengguna WHERE guru_id = ? AND id <> ?")
    .get(teacherId, userId ?? -1);
  if (existing) {
    throw new MasterDataError(
      "Profil guru tersebut sudah ditautkan ke akun lain.",
      409,
    );
  }
  return teacherId;
}

export function listMasterRecords(
  database: DatabaseSync,
  module: MasterModule,
): MasterRow[] {
  const queries: Record<MasterModule, string> = {
    pengguna: `
      SELECT pengguna.id, pengguna.nama, pengguna.email, pengguna.peran_id,
             pengguna.guru_id, guru.nama AS nama_guru,
             peran.nama AS nama_peran, pengguna.aktif, pengguna.is_demo
      FROM pengguna JOIN peran ON peran.id = pengguna.peran_id
      LEFT JOIN guru ON guru.id = pengguna.guru_id
      ORDER BY pengguna.nama COLLATE NOCASE`,
    peran: `
      SELECT peran.id, peran.kode, peran.nama, peran.deskripsi,
             COUNT(DISTINCT pengguna.id) AS jumlah_pengguna,
             GROUP_CONCAT(DISTINCT izin.kode) AS daftar_izin
      FROM peran
      LEFT JOIN pengguna ON pengguna.peran_id = peran.id
      LEFT JOIN peran_izin ON peran_izin.peran_id = peran.id
      LEFT JOIN izin ON izin.id = peran_izin.izin_id
      GROUP BY peran.id
      ORDER BY peran.id`,
    siswa: `
      SELECT siswa.id, siswa.id_internal, siswa.nis, siswa.nisn, siswa.nama,
             siswa.jenis_kelamin, siswa.tempat_lahir, siswa.tanggal_lahir,
             siswa.alamat, siswa.status, siswa.diarsipkan_pada, siswa.is_demo,
             COUNT(DISTINCT siswa_orang_tua.orang_tua_id) AS jumlah_wali,
             (SELECT kelas.nama
              FROM anggota_kelas
              JOIN kelas ON kelas.id = anggota_kelas.kelas_id
              WHERE anggota_kelas.siswa_id = siswa.id
                AND anggota_kelas.selesai_pada IS NULL
              ORDER BY anggota_kelas.mulai_pada DESC LIMIT 1) AS nama_kelas_aktif
      FROM siswa
      LEFT JOIN siswa_orang_tua ON siswa_orang_tua.siswa_id = siswa.id
      GROUP BY siswa.id
      ORDER BY siswa.nama COLLATE NOCASE`,
    "orang-tua": `
      SELECT orang_tua.id, orang_tua.nama, orang_tua.nik, orang_tua.email,
             orang_tua.telepon, orang_tua.alamat, orang_tua.diarsipkan_pada,
             orang_tua.is_demo,
             COUNT(DISTINCT siswa_orang_tua.siswa_id) AS jumlah_siswa
      FROM orang_tua
      LEFT JOIN siswa_orang_tua ON siswa_orang_tua.orang_tua_id = orang_tua.id
      GROUP BY orang_tua.id
      ORDER BY orang_tua.nama COLLATE NOCASE`,
    guru: `
      SELECT guru.id, guru.nip, guru.nama, guru.jabatan_id,
             jabatan.nama AS nama_jabatan, guru.email, guru.telepon, guru.alamat,
             guru.status, guru.diarsipkan_pada, guru.is_demo,
             COALESCE(GROUP_CONCAT(DISTINCT mata_pelajaran.nama), '') AS mata_pelajaran,
             (SELECT GROUP_CONCAT(mata_pelajaran_id)
              FROM guru_mata_pelajaran
              WHERE guru_id = guru.id) AS mata_pelajaran_ids
      FROM guru
      LEFT JOIN jabatan ON jabatan.id = guru.jabatan_id
      LEFT JOIN guru_mata_pelajaran ON guru_mata_pelajaran.guru_id = guru.id
      LEFT JOIN mata_pelajaran
        ON mata_pelajaran.id = guru_mata_pelajaran.mata_pelajaran_id
      GROUP BY guru.id
      ORDER BY guru.nama COLLATE NOCASE`,
    kelas: `
      SELECT kelas.id, kelas.nama, kelas.tingkat, kelas.wali_kelas_id,
             guru.nama AS nama_wali_kelas, kelas.kapasitas, kelas.ruangan,
             kelas.diarsipkan_pada, kelas.is_demo,
             COUNT(DISTINCT anggota_kelas.siswa_id) AS jumlah_siswa
      FROM kelas
      LEFT JOIN guru ON guru.id = kelas.wali_kelas_id
      LEFT JOIN tahun_ajaran ON tahun_ajaran.aktif = 1
      LEFT JOIN anggota_kelas
        ON anggota_kelas.kelas_id = kelas.id
        AND anggota_kelas.tahun_ajaran_id = tahun_ajaran.id
        AND anggota_kelas.selesai_pada IS NULL
      GROUP BY kelas.id
      ORDER BY kelas.tingkat, kelas.nama COLLATE NOCASE`,
    "tahun-ajaran": `
      SELECT id, nama, mulai_pada, selesai_pada, aktif, is_demo
      FROM tahun_ajaran
      ORDER BY mulai_pada DESC`,
    "mata-pelajaran": `
      SELECT id, kode, nama, deskripsi, aktif, is_demo
      FROM mata_pelajaran
      ORDER BY nama COLLATE NOCASE`,
  };

  return database
    .prepare(queries[module])
    .all()
    .map((row) => ({ ...row })) as MasterRow[];
}

export function getMasterOptions(
  database: DatabaseSync,
  module: MasterModule,
) {
  if (module === "pengguna") {
    return {
      roles: database
        .prepare("SELECT id AS value, nama AS label FROM peran ORDER BY id")
        .all()
        .map((row) => ({ value: String(row.value), label: String(row.label) })),
      teachers: database
        .prepare(
          `SELECT guru.id AS value, guru.nama AS label
           FROM guru
           WHERE guru.status = 'aktif' AND guru.diarsipkan_pada IS NULL
           ORDER BY guru.nama COLLATE NOCASE`,
        )
        .all()
        .map((row) => ({ value: String(row.value), label: String(row.label) })),
    };
  }

  if (module === "guru") {
    return {
      subjects: database
        .prepare(
          "SELECT id AS value, nama AS label FROM mata_pelajaran WHERE aktif = 1 ORDER BY nama",
        )
        .all()
        .map((row) => ({ value: String(row.value), label: String(row.label) })),
    };
  }

  if (module === "kelas") {
    return {
      teachers: database
        .prepare(
          `SELECT id AS value, nama AS label FROM guru
           WHERE status = 'aktif' AND diarsipkan_pada IS NULL
           ORDER BY nama COLLATE NOCASE`,
        )
        .all()
        .map((row) => ({ value: String(row.value), label: String(row.label) })),
    };
  }

  return {};
}

export async function createMasterRecord(
  database: DatabaseSync,
  module: MasterModule,
  body: Record<string, unknown>,
) {
  if (module === "peran") {
    throw new MasterDataError("Data peran hanya dapat dikelola oleh migrasi.", 405);
  }

  if (module === "pengguna") {
    const nama = requiredText(body, "nama", "Nama");
    const email = requiredEmail(body);
    const peranId = integer(body, "peran_id", "Peran", {
      required: true,
      minimum: 1,
    });
    const password = requiredText(body, "password", "Kata sandi", 72);
    if (Buffer.byteLength(password, "utf8") < 12 || Buffer.byteLength(password, "utf8") > 72) {
      throw new MasterDataError("Kata sandi harus 12–72 byte UTF-8.", 400);
    }
    assertExists(database, "peran", peranId, "Peran");
    assertUnique(database, "pengguna", "email", email, undefined, true);
    const role = database.prepare("SELECT kode FROM peran WHERE id = ?").get(peranId);
    if (typeof role?.kode !== "string") {
      throw new MasterDataError("Peran tidak ditemukan.", 400);
    }
    const guruId = teacherForAccount(database, role.kode, body.guru_id);
    const passwordHash = await bcrypt.hash(password, 12);
    const result = database
      .prepare(
        `INSERT INTO pengguna
           (nama, email, password_hash, peran_id, guru_id, aktif, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(
        nama,
        email,
        passwordHash,
        peranId,
        guruId,
        booleanValue(body, "aktif", true) ? 1 : 0,
      );
    return Number(result.lastInsertRowid);
  }

  if (module === "siswa") {
    const nama = requiredText(body, "nama", "Nama");
    const nis = requiredText(body, "nis", "NIS", 50);
    const nisn = optionalText(body, "nisn", "NISN", 50);
    const jenisKelamin = choice(body, "jenis_kelamin", "Jenis kelamin", ["L", "P"]);
    const tempatLahir = optionalText(body, "tempat_lahir", "Tempat lahir", 100);
    const tanggalLahir = dateValue(body, "tanggal_lahir", "Tanggal lahir");
    const alamat = optionalText(body, "alamat", "Alamat");
    const status = choice(body, "status", "Status siswa", [
      "aktif",
      "lulus",
      "pindah",
      "keluar",
    ]);
    assertUnique(database, "siswa", "nis", nis);
    assertUnique(database, "siswa", "nisn", nisn);
    const result = database
      .prepare(
        `INSERT INTO siswa
          (id_internal, nis, nisn, nama, jenis_kelamin, tempat_lahir,
           tanggal_lahir, alamat, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        randomUUID(),
        nis,
        nisn,
        nama,
        jenisKelamin,
        tempatLahir,
        tanggalLahir,
        alamat,
        status,
      );
    return Number(result.lastInsertRowid);
  }

  if (module === "orang-tua") {
    const nama = requiredText(body, "nama", "Nama");
    const nik = optionalText(body, "nik", "NIK", 32);
    const email = optionalEmail(body, "email", "Email");
    const telepon = optionalText(body, "telepon", "Nomor telepon", 40);
    const alamat = optionalText(body, "alamat", "Alamat");
    assertUnique(database, "orang_tua", "nik", nik);
    const result = database
      .prepare(
        `INSERT INTO orang_tua (nama, nik, email, telepon, alamat)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(nama, nik, email, telepon, alamat);
    return Number(result.lastInsertRowid);
  }

  if (module === "guru") {
    const nama = requiredText(body, "nama", "Nama");
    const nip = optionalText(body, "nip", "NIP", 50);
    const namaJabatan = optionalText(body, "jabatan", "Jabatan", 100);
    const email = optionalEmail(body, "email", "Email");
    const telepon = optionalText(body, "telepon", "Nomor telepon", 40);
    const alamat = optionalText(body, "alamat", "Alamat");
    const subjectIds = integerList(
      body,
      "mata_pelajaran_ids",
      "Mata pelajaran",
    );
    const status = choice(body, "status", "Status kepegawaian", [
      "aktif",
      "nonaktif",
    ]);
    assertUnique(database, "guru", "nip", nip);
    assertActiveSubjects(database, subjectIds);
    return transaction(database, () => {
      const jabatanId = getOrCreatePosition(database, namaJabatan);
      const result = database
        .prepare(
          `INSERT INTO guru (nama, nip, jabatan_id, email, telepon, alamat, status)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(nama, nip, jabatanId, email, telepon, alamat, status);
      const guruId = Number(result.lastInsertRowid);
      const assignSubject = database.prepare(
        "INSERT INTO guru_mata_pelajaran (guru_id, mata_pelajaran_id) VALUES (?, ?)",
      );
      for (const subjectId of subjectIds) {
        assignSubject.run(guruId, subjectId);
      }
      return guruId;
    });
  }

  if (module === "kelas") {
    const nama = requiredText(body, "nama", "Nama kelas");
    const tingkat = integer(body, "tingkat", "Tingkat", {
      required: true,
      minimum: 1,
      maximum: 12,
    });
    const waliKelasId = integer(body, "wali_kelas_id", "Wali kelas", {
      minimum: 1,
    });
    const kapasitas = integer(body, "kapasitas", "Kapasitas", {
      required: true,
      minimum: 1,
      maximum: 500,
    });
    if (kapasitas === null) {
      throw new MasterDataError("Kapasitas wajib diisi.", 400);
    }
    const ruangan = optionalText(body, "ruangan", "Ruangan", 100);
    assertUnique(database, "kelas", "nama", nama);
    assertExists(
      database,
      "guru",
      waliKelasId,
      "Wali kelas",
      "status = 'aktif' AND diarsipkan_pada IS NULL",
    );
    const result = database
      .prepare(
        `INSERT INTO kelas (nama, tingkat, wali_kelas_id, kapasitas, ruangan)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(nama, tingkat, waliKelasId, kapasitas, ruangan);
    return Number(result.lastInsertRowid);
  }

  if (module === "tahun-ajaran") {
    const nama = requiredText(body, "nama", "Nama periode", 30);
    const mulaiPada = dateValue(body, "mulai_pada", "Tanggal mulai", true);
    const selesaiPada = dateValue(body, "selesai_pada", "Tanggal selesai", true);
    const aktif = booleanValue(body, "aktif");
    if (mulaiPada === null || selesaiPada === null || mulaiPada >= selesaiPada) {
      throw new MasterDataError("Rentang tanggal tahun ajaran tidak valid.", 400);
    }
    assertUnique(database, "tahun_ajaran", "nama", nama);
    return transaction(database, () => {
      if (aktif) {
        database.prepare("UPDATE tahun_ajaran SET aktif = 0").run();
      }
      const result = database
        .prepare(
          `INSERT INTO tahun_ajaran (nama, mulai_pada, selesai_pada, aktif)
           VALUES (?, ?, ?, ?)`,
        )
        .run(nama, mulaiPada, selesaiPada, aktif ? 1 : 0);
      return Number(result.lastInsertRowid);
    });
  }

  const kode = requiredText(body, "kode", "Kode", 30).toUpperCase();
  const nama = requiredText(body, "nama", "Nama mata pelajaran");
  const deskripsi = optionalText(body, "deskripsi", "Deskripsi");
  assertUnique(database, "mata_pelajaran", "kode", kode, undefined, true);
  assertUnique(database, "mata_pelajaran", "nama", nama, undefined, true);
  const result = database
    .prepare(
      `INSERT INTO mata_pelajaran (kode, nama, deskripsi, aktif)
       VALUES (?, ?, ?, ?)`,
    )
    .run(kode, nama, deskripsi, booleanValue(body, "aktif", true) ? 1 : 0);
  return Number(result.lastInsertRowid);
}

export async function updateMasterRecord(
  database: DatabaseSync,
  module: MasterModule,
  body: Record<string, unknown>,
  penggunaAktifId: number,
) {
  const id = recordId(body);
  if (module === "peran") {
    throw new MasterDataError("Data peran hanya dapat dikelola oleh migrasi.", 405);
  }

  const archived = body.arsipkan;
  if (archived !== undefined) {
    if (typeof archived !== "boolean") {
      throw new MasterDataError("Status arsip tidak valid.", 400);
    }
    const archiveTables: Partial<Record<MasterModule, string>> = {
      siswa: "siswa",
      "orang-tua": "orang_tua",
      guru: "guru",
      kelas: "kelas",
    };
    const table = archiveTables[module];
    if (!table) {
      throw new MasterDataError("Data ini tidak dapat diarsipkan.", 400);
    }
    if (
      module === "guru" &&
      archived &&
      database
        .prepare("SELECT id FROM pengguna WHERE guru_id = ? AND aktif = 1")
        .get(id)
    ) {
      throw new MasterDataError(
        "Putuskan atau nonaktifkan akun guru sebelum mengarsipkan profilnya.",
        409,
      );
    }
    const result = archived
      ? database
          .prepare(
            `UPDATE ${table} SET diarsipkan_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ? AND diarsipkan_pada IS NULL`,
          )
          .run(id)
      : database
          .prepare(
            `UPDATE ${table} SET diarsipkan_pada = NULL,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?`,
          )
          .run(id);
    if (Number(result.changes) === 0) {
      throw new MasterDataError("Data tidak ditemukan atau sudah berubah.", 404);
    }
    return id;
  }

  if (module === "pengguna") {
    const current = database
      .prepare(
        `SELECT pengguna.id, pengguna.peran_id, pengguna.aktif, peran.kode AS kode_peran
         FROM pengguna JOIN peran ON peran.id = pengguna.peran_id
         WHERE pengguna.id = ?`,
      )
      .get(id);
    if (!current) {
      throw new MasterDataError("Pengguna tidak ditemukan.", 404);
    }

    const nama = requiredText(body, "nama", "Nama");
    const email = requiredEmail(body);
    const peranId = integer(body, "peran_id", "Peran", {
      required: true,
      minimum: 1,
    });
    const aktif = booleanValue(body, "aktif");
    const password = optionalText(body, "password", "Kata sandi", 72);
    if (
      password &&
      (Buffer.byteLength(password, "utf8") < 12 ||
        Buffer.byteLength(password, "utf8") > 72)
    ) {
      throw new MasterDataError("Kata sandi harus 12–72 byte UTF-8.", 400);
    }
    assertExists(database, "peran", peranId, "Peran");
    assertUnique(database, "pengguna", "email", email, id, true);

    const newRole = database
      .prepare("SELECT kode FROM peran WHERE id = ?")
      .get(peranId);
    if (typeof newRole?.kode !== "string") {
      throw new MasterDataError("Peran tidak ditemukan.", 400);
    }
    const guruId = teacherForAccount(database, newRole.kode, body.guru_id, id);
    const changingAdmin =
      current.kode_peran === "administrator" &&
      (newRole.kode !== "administrator" || !aktif);
    if (changingAdmin) {
      const activeAdmins = database
        .prepare(
          `SELECT COUNT(*) AS jumlah FROM pengguna
           JOIN peran ON peran.id = pengguna.peran_id
           WHERE peran.kode = 'administrator' AND pengguna.aktif = 1`,
        )
        .get();
      if (Number(activeAdmins?.jumlah ?? 0) <= 1) {
        throw new MasterDataError(
          "Akun administrator aktif terakhir tidak dapat dinonaktifkan atau diubah perannya.",
          409,
        );
      }
    }
    if (
      id === penggunaAktifId &&
      (newRole.kode !== "administrator" || !aktif)
    ) {
      throw new MasterDataError(
        "Anda tidak dapat menonaktifkan atau mengubah peran akun sendiri.",
        409,
      );
    }

    if (password) {
      const passwordHash = await bcrypt.hash(password, 12);
      database
        .prepare(
          `UPDATE pengguna
           SET nama = ?, email = ?, peran_id = ?, guru_id = ?, aktif = ?,
               password_hash = ?
           WHERE id = ?`,
        )
        .run(nama, email, peranId, guruId, aktif ? 1 : 0, passwordHash, id);
    } else {
      database
        .prepare(
          `UPDATE pengguna
           SET nama = ?, email = ?, peran_id = ?, guru_id = ?, aktif = ?
           WHERE id = ?`,
        )
        .run(nama, email, peranId, guruId, aktif ? 1 : 0, id);
    }
    return id;
  }

  if (module === "siswa") {
    const nama = requiredText(body, "nama", "Nama");
    const nis = requiredText(body, "nis", "NIS", 50);
    const nisn = optionalText(body, "nisn", "NISN", 50);
    const jenisKelamin = choice(body, "jenis_kelamin", "Jenis kelamin", ["L", "P"]);
    const tempatLahir = optionalText(body, "tempat_lahir", "Tempat lahir", 100);
    const tanggalLahir = dateValue(body, "tanggal_lahir", "Tanggal lahir");
    const alamat = optionalText(body, "alamat", "Alamat");
    const status = choice(body, "status", "Status siswa", [
      "aktif",
      "lulus",
      "pindah",
      "keluar",
    ]);
    assertUnique(database, "siswa", "nis", nis, id);
    assertUnique(database, "siswa", "nisn", nisn, id);
    const result = database
      .prepare(
        `UPDATE siswa
         SET nama = ?, nis = ?, nisn = ?, jenis_kelamin = ?, tempat_lahir = ?,
             tanggal_lahir = ?, alamat = ?, status = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(
        nama,
        nis,
        nisn,
        jenisKelamin,
        tempatLahir,
        tanggalLahir,
        alamat,
        status,
        id,
      );
    if (Number(result.changes) === 0) {
      throw new MasterDataError("Siswa tidak ditemukan.", 404);
    }
    return id;
  }

  if (module === "orang-tua") {
    const nama = requiredText(body, "nama", "Nama");
    const nik = optionalText(body, "nik", "NIK", 32);
    const email = optionalEmail(body, "email", "Email");
    const telepon = optionalText(body, "telepon", "Nomor telepon", 40);
    const alamat = optionalText(body, "alamat", "Alamat");
    assertUnique(database, "orang_tua", "nik", nik, id);
    const result = database
      .prepare(
        `UPDATE orang_tua
         SET nama = ?, nik = ?, email = ?, telepon = ?, alamat = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(nama, nik, email, telepon, alamat, id);
    if (Number(result.changes) === 0) {
      throw new MasterDataError("Orang tua/wali tidak ditemukan.", 404);
    }
    return id;
  }

  if (module === "guru") {
    const nama = requiredText(body, "nama", "Nama");
    const nip = optionalText(body, "nip", "NIP", 50);
    const namaJabatan = optionalText(body, "jabatan", "Jabatan", 100);
    const email = optionalEmail(body, "email", "Email");
    const telepon = optionalText(body, "telepon", "Nomor telepon", 40);
    const alamat = optionalText(body, "alamat", "Alamat");
    const subjectIds = integerList(
      body,
      "mata_pelajaran_ids",
      "Mata pelajaran",
    );
    const status = choice(body, "status", "Status kepegawaian", [
      "aktif",
      "nonaktif",
    ]);
    assertUnique(database, "guru", "nip", nip, id);
    assertActiveSubjects(database, subjectIds);
    return transaction(database, () => {
      const jabatanId = getOrCreatePosition(database, namaJabatan);
      const result = database
        .prepare(
          `UPDATE guru
           SET nama = ?, nip = ?, jabatan_id = ?, email = ?, telepon = ?, alamat = ?,
               status = ?, diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`,
        )
        .run(nama, nip, jabatanId, email, telepon, alamat, status, id);
      if (Number(result.changes) === 0) {
        throw new MasterDataError("Guru/pegawai tidak ditemukan.", 404);
      }
      database
        .prepare("DELETE FROM guru_mata_pelajaran WHERE guru_id = ?")
        .run(id);
      const assignSubject = database.prepare(
        "INSERT INTO guru_mata_pelajaran (guru_id, mata_pelajaran_id) VALUES (?, ?)",
      );
      for (const subjectId of subjectIds) {
        assignSubject.run(id, subjectId);
      }
      return id;
    });
  }

  if (module === "kelas") {
    const nama = requiredText(body, "nama", "Nama kelas");
    const tingkat = integer(body, "tingkat", "Tingkat", {
      required: true,
      minimum: 1,
      maximum: 12,
    });
    const waliKelasId = integer(body, "wali_kelas_id", "Wali kelas", {
      minimum: 1,
    });
    const kapasitas = integer(body, "kapasitas", "Kapasitas", {
      required: true,
      minimum: 1,
      maximum: 500,
    });
    if (kapasitas === null) {
      throw new MasterDataError("Kapasitas wajib diisi.", 400);
    }
    const ruangan = optionalText(body, "ruangan", "Ruangan", 100);
    assertUnique(database, "kelas", "nama", nama, id, true);
    assertExists(
      database,
      "guru",
      waliKelasId,
      "Wali kelas",
      "status = 'aktif' AND diarsipkan_pada IS NULL",
    );
    assertClassCapacity(database, id, kapasitas);
    const result = database
      .prepare(
        `UPDATE kelas
         SET nama = ?, tingkat = ?, wali_kelas_id = ?, kapasitas = ?, ruangan = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(nama, tingkat, waliKelasId, kapasitas, ruangan, id);
    if (Number(result.changes) === 0) {
      throw new MasterDataError("Kelas tidak ditemukan.", 404);
    }
    return id;
  }

  if (module === "tahun-ajaran") {
    const nama = requiredText(body, "nama", "Nama periode", 30);
    const mulaiPada = dateValue(body, "mulai_pada", "Tanggal mulai", true);
    const selesaiPada = dateValue(body, "selesai_pada", "Tanggal selesai", true);
    const aktif = booleanValue(body, "aktif");
    if (mulaiPada === null || selesaiPada === null || mulaiPada >= selesaiPada) {
      throw new MasterDataError("Rentang tanggal tahun ajaran tidak valid.", 400);
    }
    assertUnique(database, "tahun_ajaran", "nama", nama, id, true);
    return transaction(database, () => {
      if (aktif) {
        database
          .prepare("UPDATE tahun_ajaran SET aktif = 0 WHERE id <> ?")
          .run(id);
      }
      const result = database
        .prepare(
          `UPDATE tahun_ajaran
           SET nama = ?, mulai_pada = ?, selesai_pada = ?, aktif = ?,
               diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`,
        )
        .run(nama, mulaiPada, selesaiPada, aktif ? 1 : 0, id);
      if (Number(result.changes) === 0) {
        throw new MasterDataError("Tahun ajaran tidak ditemukan.", 404);
      }
      return id;
    });
  }

  const kode = requiredText(body, "kode", "Kode", 30).toUpperCase();
  const nama = requiredText(body, "nama", "Nama mata pelajaran");
  const deskripsi = optionalText(body, "deskripsi", "Deskripsi");
  assertUnique(database, "mata_pelajaran", "kode", kode, id, true);
  assertUnique(database, "mata_pelajaran", "nama", nama, id, true);
  const result = database
    .prepare(
      `UPDATE mata_pelajaran
       SET kode = ?, nama = ?, deskripsi = ?, aktif = ?,
           diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
    )
    .run(kode, nama, deskripsi, booleanValue(body, "aktif", true) ? 1 : 0, id);
  if (Number(result.changes) === 0) {
    throw new MasterDataError("Mata pelajaran tidak ditemukan.", 404);
  }
  return id;
}
