import "server-only";

import type { DatabaseSync } from "node:sqlite";

export type StudentGuardianRow = {
  id: number;
  nama: string;
  telepon: string | null;
  email: string | null;
  hubungan: string;
  utama: number;
};

export type StudentClassPlacementRow = {
  id: number;
  mulai_pada: string;
  selesai_pada: string | null;
  kelas_id: number;
  nama_kelas: string;
  tahun_ajaran_id: number;
  nama_tahun_ajaran: string;
};

export class StudentRelationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function beginTransaction(database: DatabaseSync) {
  database.exec("BEGIN IMMEDIATE");
}

function finishTransaction(database: DatabaseSync, action: () => number) {
  beginTransaction(database);
  try {
    const result = action();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function assertStudent(database: DatabaseSync, studentId: number) {
  const student = database
    .prepare("SELECT id FROM siswa WHERE id = ?")
    .get(studentId);
  if (!student) {
    throw new StudentRelationError("Siswa tidak ditemukan.", 404);
  }
}

function requiredId(value: unknown, label: string) {
  const id = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new StudentRelationError(`${label} tidak valid.`, 400);
  }
  return id;
}

function requiredDate(value: unknown, label: string) {
  const timestamp =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? Date.parse(`${value}T00:00:00.000Z`)
      : NaN;
  if (
    typeof value !== "string" ||
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString().slice(0, 10) !== value
  ) {
    throw new StudentRelationError(`${label} harus berupa tanggal yang valid.`, 400);
  }
  return value;
}

export function listStudentGuardians(database: DatabaseSync, studentId: number) {
  assertStudent(database, studentId);
  return database
    .prepare(
      `SELECT orang_tua.id, orang_tua.nama, orang_tua.telepon,
              orang_tua.email, siswa_orang_tua.hubungan, siswa_orang_tua.utama
       FROM siswa_orang_tua
       JOIN orang_tua ON orang_tua.id = siswa_orang_tua.orang_tua_id
       WHERE siswa_orang_tua.siswa_id = ?
       ORDER BY siswa_orang_tua.utama DESC, orang_tua.nama COLLATE NOCASE`,
    )
    .all(studentId)
    .map((row): StudentGuardianRow => {
      if (
        typeof row.id !== "number" ||
        typeof row.nama !== "string" ||
        typeof row.hubungan !== "string" ||
        typeof row.utama !== "number"
      ) {
        throw new Error("The student guardian record has an invalid shape.");
      }
      return {
        id: row.id,
        nama: row.nama,
        telepon: typeof row.telepon === "string" ? row.telepon : null,
        email: typeof row.email === "string" ? row.email : null,
        hubungan: row.hubungan,
        utama: row.utama,
      };
    });
}

export function saveStudentGuardian(
  database: DatabaseSync,
  studentId: number,
  body: Record<string, unknown>,
) {
  const guardianId = requiredId(body.orang_tua_id, "Orang tua/wali");
  const relationship = body.hubungan;
  if (
    typeof relationship !== "string" ||
    !["Ayah", "Ibu", "Wali"].includes(relationship)
  ) {
    throw new StudentRelationError("Hubungan wali tidak dikenal.", 400);
  }
  if (body.utama !== undefined && typeof body.utama !== "boolean") {
    throw new StudentRelationError("Status wali utama tidak valid.", 400);
  }
  const primary = body.utama === true;

  const guardian = database
    .prepare(
      "SELECT id FROM orang_tua WHERE id = ? AND diarsipkan_pada IS NULL",
    )
    .get(guardianId);
  if (!guardian) {
    throw new StudentRelationError("Orang tua/wali tidak ditemukan atau diarsipkan.", 404);
  }

  return finishTransaction(database, () => {
    assertStudent(database, studentId);
    if (primary) {
      database
        .prepare(
          "UPDATE siswa_orang_tua SET utama = 0 WHERE siswa_id = ? AND orang_tua_id <> ?",
        )
        .run(studentId, guardianId);
    }
    database
      .prepare(
        `INSERT INTO siswa_orang_tua (siswa_id, orang_tua_id, hubungan, utama)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(siswa_id, orang_tua_id) DO UPDATE SET
           hubungan = excluded.hubungan, utama = excluded.utama`,
      )
      .run(studentId, guardianId, relationship, primary ? 1 : 0);
    return guardianId;
  });
}

export function removeStudentGuardian(
  database: DatabaseSync,
  studentId: number,
  guardianId: number,
) {
  return finishTransaction(database, () => {
    assertStudent(database, studentId);
    const result = database
      .prepare(
        "DELETE FROM siswa_orang_tua WHERE siswa_id = ? AND orang_tua_id = ?",
      )
      .run(studentId, guardianId);
    if (Number(result.changes) === 0) {
      throw new StudentRelationError("Relasi wali tidak ditemukan.", 404);
    }
    return guardianId;
  });
}

export function listStudentClassHistory(
  database: DatabaseSync,
  studentId: number,
) {
  assertStudent(database, studentId);
  return database
    .prepare(
      `SELECT anggota_kelas.id, anggota_kelas.mulai_pada,
              anggota_kelas.selesai_pada, kelas.id AS kelas_id,
              kelas.nama AS nama_kelas, tahun_ajaran.id AS tahun_ajaran_id,
              tahun_ajaran.nama AS nama_tahun_ajaran
       FROM anggota_kelas
       JOIN kelas ON kelas.id = anggota_kelas.kelas_id
       JOIN tahun_ajaran ON tahun_ajaran.id = anggota_kelas.tahun_ajaran_id
       WHERE anggota_kelas.siswa_id = ?
       ORDER BY tahun_ajaran.mulai_pada DESC, anggota_kelas.mulai_pada DESC`,
    )
    .all(studentId)
    .map((row): StudentClassPlacementRow => {
      if (
        typeof row.id !== "number" ||
        typeof row.mulai_pada !== "string" ||
        typeof row.kelas_id !== "number" ||
        typeof row.nama_kelas !== "string" ||
        typeof row.tahun_ajaran_id !== "number" ||
        typeof row.nama_tahun_ajaran !== "string"
      ) {
        throw new Error("The student class placement record has an invalid shape.");
      }
      return {
        id: row.id,
        mulai_pada: row.mulai_pada,
        selesai_pada:
          typeof row.selesai_pada === "string" ? row.selesai_pada : null,
        kelas_id: row.kelas_id,
        nama_kelas: row.nama_kelas,
        tahun_ajaran_id: row.tahun_ajaran_id,
        nama_tahun_ajaran: row.nama_tahun_ajaran,
      };
    });
}

export function createStudentClassPlacement(
  database: DatabaseSync,
  studentId: number,
  body: Record<string, unknown>,
) {
  const classId = requiredId(body.kelas_id, "Kelas");
  const schoolYearId = requiredId(body.tahun_ajaran_id, "Tahun ajaran");
  const startDate = requiredDate(body.mulai_pada, "Tanggal mulai");

  return finishTransaction(database, () => {
    const student = database
      .prepare(
        "SELECT id FROM siswa WHERE id = ? AND status = 'aktif' AND diarsipkan_pada IS NULL",
      )
      .get(studentId);
    if (!student) {
      throw new StudentRelationError("Siswa tidak ditemukan atau tidak aktif.", 404);
    }
    const schoolClass = database
      .prepare(
        `SELECT kelas.kapasitas,
                (SELECT COUNT(*) FROM anggota_kelas
                 WHERE anggota_kelas.kelas_id = kelas.id
                   AND anggota_kelas.tahun_ajaran_id = ?
                   AND anggota_kelas.selesai_pada IS NULL) AS jumlah_siswa
         FROM kelas
         WHERE kelas.id = ? AND kelas.diarsipkan_pada IS NULL`,
      )
      .get(schoolYearId, classId);
    if (!schoolClass) {
      throw new StudentRelationError("Kelas tidak ditemukan atau diarsipkan.", 404);
    }
    const schoolYear = database
      .prepare("SELECT id FROM tahun_ajaran WHERE id = ?")
      .get(schoolYearId);
    if (!schoolYear) {
      throw new StudentRelationError("Tahun ajaran tidak ditemukan.", 404);
    }
    const existingPlacement = database
      .prepare(
        `SELECT id FROM anggota_kelas
         WHERE siswa_id = ? AND tahun_ajaran_id = ? AND selesai_pada IS NULL`,
      )
      .get(studentId, schoolYearId);
    if (existingPlacement) {
      throw new StudentRelationError(
        "Siswa sudah memiliki penempatan aktif pada tahun ajaran tersebut.",
        409,
      );
    }
    const overlappingPlacement = database
      .prepare(
        `SELECT id FROM anggota_kelas
         WHERE siswa_id = ? AND tahun_ajaran_id = ?
           AND (mulai_pada >= ? OR selesai_pada > ?)
         LIMIT 1`,
      )
      .get(studentId, schoolYearId, startDate, startDate);
    if (overlappingPlacement) {
      throw new StudentRelationError(
        "Tanggal mulai bertumpang tindih dengan riwayat kelas yang sudah ada.",
        409,
      );
    }
    if (Number(schoolClass.jumlah_siswa) >= Number(schoolClass.kapasitas)) {
      throw new StudentRelationError("Kapasitas kelas sudah penuh.", 409);
    }

    const result = database
      .prepare(
        `INSERT INTO anggota_kelas
           (siswa_id, kelas_id, tahun_ajaran_id, mulai_pada)
         VALUES (?, ?, ?, ?)`,
      )
      .run(studentId, classId, schoolYearId, startDate);
    return Number(result.lastInsertRowid);
  });
}

export function closeStudentClassPlacement(
  database: DatabaseSync,
  studentId: number,
  body: Record<string, unknown>,
) {
  const placementId = requiredId(body.id, "Penempatan kelas");
  const endDate = requiredDate(body.selesai_pada, "Tanggal selesai");

  return finishTransaction(database, () => {
    const placement = database
      .prepare(
        `SELECT mulai_pada FROM anggota_kelas
         WHERE id = ? AND siswa_id = ? AND selesai_pada IS NULL`,
      )
      .get(placementId, studentId);
    if (!placement || typeof placement.mulai_pada !== "string") {
      throw new StudentRelationError("Penempatan aktif tidak ditemukan.", 404);
    }
    if (endDate <= placement.mulai_pada) {
      throw new StudentRelationError(
        "Tanggal selesai harus setelah tanggal mulai.",
        400,
      );
    }
    database
      .prepare("UPDATE anggota_kelas SET selesai_pada = ? WHERE id = ?")
      .run(endDate, placementId);
    return placementId;
  });
}
