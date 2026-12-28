import "server-only";

import type { DatabaseSync } from "node:sqlite";

export type ExtracurricularMember = {
  id: number;
  siswaId: number;
  nis: string;
  nama: string;
  mulaiPada: string;
  selesaiPada: string | null;
  status: string;
};

export type ExtracurricularActivity = {
  id: number;
  nama: string;
  deskripsi: string;
  pembinaId: number;
  pembina: string;
  hari: number;
  mulaiPukul: string;
  selesaiPukul: string;
  ruangan: string | null;
  status: string;
  jumlahAnggota: number;
  isDemo: number;
  diarsipkanPada: string | null;
  anggota: ExtracurricularMember[];
};

export class ExtracurricularError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function requiredText(
  body: Record<string, unknown>,
  key: string,
  label: string,
  maximum = 150,
) {
  const value = body[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new ExtracurricularError(`${label} wajib diisi.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximum) {
    throw new ExtracurricularError(`${label} maksimal ${maximum} karakter.`, 400);
  }
  return normalized;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
  label: string,
  maximum = 1000,
) {
  const value = body[key];
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new ExtracurricularError(`${label} tidak valid.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximum) {
    throw new ExtracurricularError(`${label} maksimal ${maximum} karakter.`, 400);
  }
  return normalized || null;
}

function idValue(value: unknown, label: string) {
  const id = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ExtracurricularError(`${label} tidak valid.`, 400);
  }
  return id;
}

function validDate(value: unknown, label: string) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) ||
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value
  ) {
    throw new ExtracurricularError(`${label} harus berupa tanggal yang valid.`, 400);
  }
  return value;
}

function activityFields(body: Record<string, unknown>) {
  const nama = requiredText(body, "nama", "Nama kegiatan");
  const pembinaId = idValue(body.pembina_id, "Pembina");
  const hari = Number(body.hari);
  if (!Number.isInteger(hari) || hari < 0 || hari > 6) {
    throw new ExtracurricularError("Hari kegiatan tidak valid.", 400);
  }
  const mulai = requiredText(body, "mulai_pukul", "Jam mulai", 5);
  const selesai = requiredText(body, "selesai_pukul", "Jam selesai", 5);
  if (
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(mulai) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(selesai) ||
    mulai >= selesai
  ) {
    throw new ExtracurricularError("Rentang waktu kegiatan tidak valid.", 400);
  }
  const status = body.status ?? "aktif";
  if (status !== "aktif" && status !== "nonaktif") {
    throw new ExtracurricularError("Status kegiatan tidak valid.", 400);
  }
  return {
    nama,
    pembinaId,
    hari,
    mulai,
    selesai,
    ruangan: optionalText(body, "ruangan", "Ruangan", 100),
    deskripsi: optionalText(body, "deskripsi", "Deskripsi", 2000) ?? "",
    status,
  };
}

function ensureActiveTeacher(database: DatabaseSync, teacherId: number) {
  const row = database
    .prepare(
      `SELECT id FROM guru WHERE id = ? AND status = 'aktif'
       AND diarsipkan_pada IS NULL AND is_demo = 0`,
    )
    .get(teacherId);
  if (!row) {
    throw new ExtracurricularError("Pembina tidak ditemukan atau tidak aktif.", 404);
  }
}

function ensureActiveStudent(database: DatabaseSync, studentId: number) {
  const row = database
    .prepare(
      `SELECT id FROM siswa WHERE id = ? AND status = 'aktif'
       AND diarsipkan_pada IS NULL AND is_demo = 0`,
    )
    .get(studentId);
  if (!row) {
    throw new ExtracurricularError("Siswa tidak ditemukan atau tidak aktif.", 404);
  }
}

export function getExtracurricularData(
  database: DatabaseSync,
  includeArchived = false,
) {
  const activities = database
    .prepare(
      `SELECT ekstrakurikuler.id, ekstrakurikuler.nama,
              ekstrakurikuler.deskripsi, ekstrakurikuler.pembina_id,
              guru.nama AS pembina, ekstrakurikuler.hari,
              ekstrakurikuler.mulai_pukul, ekstrakurikuler.selesai_pukul,
              ekstrakurikuler.ruangan, ekstrakurikuler.status,
              ekstrakurikuler.is_demo, ekstrakurikuler.diarsipkan_pada,
              COUNT(anggota_ekskul.id) FILTER (
                WHERE anggota_ekskul.status = 'aktif'
              ) AS jumlah_anggota
       FROM ekstrakurikuler
       JOIN guru ON guru.id = ekstrakurikuler.pembina_id
       LEFT JOIN anggota_ekskul
         ON anggota_ekskul.ekstrakurikuler_id = ekstrakurikuler.id
       WHERE (? = 1 OR ekstrakurikuler.diarsipkan_pada IS NULL)
       GROUP BY ekstrakurikuler.id
       ORDER BY ekstrakurikuler.nama COLLATE NOCASE`,
    )
    .all(includeArchived ? 1 : 0)
    .map((row) => ({
      id: Number(row.id),
      nama: String(row.nama),
      deskripsi: String(row.deskripsi),
      pembinaId: Number(row.pembina_id),
      pembina: String(row.pembina),
      hari: Number(row.hari),
      mulaiPukul: String(row.mulai_pukul),
      selesaiPukul: String(row.selesai_pukul),
      ruangan: typeof row.ruangan === "string" ? row.ruangan : null,
      status: String(row.status),
      jumlahAnggota: Number(row.jumlah_anggota),
      isDemo: Number(row.is_demo),
      diarsipkanPada:
        typeof row.diarsipkan_pada === "string" ? row.diarsipkan_pada : null,
      anggota: [] as ExtracurricularMember[],
    })) as ExtracurricularActivity[];

  if (activities.length) {
    const memberRows = database
      .prepare(
        `SELECT anggota_ekskul.id, anggota_ekskul.ekstrakurikuler_id,
                anggota_ekskul.siswa_id, siswa.nis, siswa.nama,
                anggota_ekskul.mulai_pada, anggota_ekskul.selesai_pada,
                anggota_ekskul.status
         FROM anggota_ekskul
         JOIN siswa ON siswa.id = anggota_ekskul.siswa_id
         WHERE anggota_ekskul.ekstrakurikuler_id IN (
           ${activities.map(() => "?").join(", ")}
         )
         ORDER BY siswa.nama COLLATE NOCASE, anggota_ekskul.mulai_pada`,
      )
      .all(...activities.map((activity) => activity.id));
    const activitiesById = new Map(activities.map((item) => [item.id, item]));
    for (const row of memberRows) {
      const activity = activitiesById.get(Number(row.ekstrakurikuler_id));
      if (activity) {
        activity.anggota.push({
          id: Number(row.id),
          siswaId: Number(row.siswa_id),
          nis: String(row.nis),
          nama: String(row.nama),
          mulaiPada: String(row.mulai_pada),
          selesaiPada:
            typeof row.selesai_pada === "string" ? row.selesai_pada : null,
          status: String(row.status),
        });
      }
    }
  }

  return {
    items: activities,
    pembina: database
      .prepare(
        `SELECT id, nama FROM guru
         WHERE status = 'aktif' AND diarsipkan_pada IS NULL AND is_demo = 0
         ORDER BY nama COLLATE NOCASE`,
      )
      .all()
      .map((row) => ({ id: Number(row.id), nama: String(row.nama) })),
    siswa: database
      .prepare(
        `SELECT id, nis, nama FROM siswa
         WHERE status = 'aktif' AND diarsipkan_pada IS NULL AND is_demo = 0
         ORDER BY nama COLLATE NOCASE`,
      )
      .all()
      .map((row) => ({
        id: Number(row.id),
        nis: String(row.nis),
        nama: String(row.nama),
      })),
  };
}

export function createExtracurricularActivity(
  database: DatabaseSync,
  body: Record<string, unknown>,
  actorId: number,
) {
  const value = activityFields(body);
  ensureActiveTeacher(database, value.pembinaId);
  try {
    const result = database
      .prepare(
        `INSERT INTO ekstrakurikuler
           (nama, deskripsi, pembina_id, hari, mulai_pukul, selesai_pukul,
            ruangan, status, dibuat_oleh)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        value.nama,
        value.deskripsi,
        value.pembinaId,
        value.hari,
        value.mulai,
        value.selesai,
        value.ruangan,
        value.status,
        actorId,
      );
    return Number(result.lastInsertRowid);
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      throw new ExtracurricularError("Nama kegiatan sudah digunakan.", 409);
    }
    throw error;
  }
}

export function addExtracurricularMember(
  database: DatabaseSync,
  body: Record<string, unknown>,
) {
  const activityId = idValue(body.ekstrakurikuler_id, "Kegiatan");
  const studentId = idValue(body.siswa_id, "Siswa");
  const startDate = validDate(body.mulai_pada, "Tanggal mulai");
  const activity = database
    .prepare(
      `SELECT id FROM ekstrakurikuler
       WHERE id = ? AND status = 'aktif' AND is_demo = 0
         AND diarsipkan_pada IS NULL`,
    )
    .get(activityId);
  if (!activity) {
    throw new ExtracurricularError("Kegiatan tidak ditemukan atau tidak aktif.", 404);
  }
  ensureActiveStudent(database, studentId);
  try {
    const result = database
      .prepare(
        `INSERT INTO anggota_ekskul
           (ekstrakurikuler_id, siswa_id, mulai_pada, status)
         VALUES (?, ?, ?, 'aktif')`,
      )
      .run(activityId, studentId, startDate);
    return Number(result.lastInsertRowid);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("UNIQUE constraint failed")
    ) {
      throw new ExtracurricularError(
        "Siswa tersebut sudah menjadi anggota aktif kegiatan ini.",
        409,
      );
    }
    throw error;
  }
}

export function updateExtracurricularRecord(
  database: DatabaseSync,
  body: Record<string, unknown>,
) {
  const action = body.aksi;
  const id = idValue(body.id, "ID data");
  if (action === "status_anggota") {
    const status = body.status;
    if (status !== "aktif" && status !== "nonaktif" && status !== "keluar") {
      throw new ExtracurricularError("Status keanggotaan tidak valid.", 400);
    }
    const membership = database
      .prepare(
        `SELECT anggota_ekskul.id, anggota_ekskul.mulai_pada,
                ekstrakurikuler.is_demo, ekstrakurikuler.status,
                ekstrakurikuler.diarsipkan_pada
         FROM anggota_ekskul
         JOIN ekstrakurikuler
           ON ekstrakurikuler.id = anggota_ekskul.ekstrakurikuler_id
         WHERE anggota_ekskul.id = ?`,
      )
      .get(id);
    if (!membership) {
      throw new ExtracurricularError("Data anggota tidak ditemukan.", 404);
    }
    if (membership.is_demo === 1) {
      throw new ExtracurricularError("Data demo tidak dapat diubah.", 409);
    }
    if (
      status === "aktif" &&
      (membership.status !== "aktif" ||
        membership.diarsipkan_pada !== null)
    ) {
      throw new ExtracurricularError(
        "Anggota tidak dapat diaktifkan pada kegiatan nonaktif atau arsip.",
        409,
      );
    }
    const endDate =
      status === "aktif"
        ? null
        : validDate(body.selesai_pada, "Tanggal keluar");
    if (endDate && endDate < String(membership.mulai_pada)) {
      throw new ExtracurricularError(
        "Tanggal keluar tidak boleh sebelum tanggal mulai.",
        400,
      );
    }
    database
      .prepare(
        `UPDATE anggota_ekskul
         SET status = ?, selesai_pada = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(status, endDate, id);
    return id;
  }

  const existing = database
    .prepare(
      `SELECT is_demo, diarsipkan_pada FROM ekstrakurikuler WHERE id = ?`,
    )
    .get(id);
  if (!existing) {
    throw new ExtracurricularError("Kegiatan tidak ditemukan.", 404);
  }
  if (existing.is_demo === 1) {
    throw new ExtracurricularError("Data demo tidak dapat diubah.", 409);
  }
  if (action === "pulihkan") {
    database
      .prepare(
        `UPDATE ekstrakurikuler
         SET diarsipkan_pada = NULL,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(id);
    return id;
  }
  if (existing.diarsipkan_pada !== null) {
    throw new ExtracurricularError("Kegiatan telah diarsipkan.", 404);
  }

  if (action === "arsipkan") {
    database
      .prepare(
        `UPDATE ekstrakurikuler
         SET diarsipkan_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(id);
    return id;
  }

  const value = activityFields(body);
  ensureActiveTeacher(database, value.pembinaId);
  try {
    database
      .prepare(
        `UPDATE ekstrakurikuler
         SET nama = ?, deskripsi = ?, pembina_id = ?, hari = ?,
             mulai_pukul = ?, selesai_pukul = ?, ruangan = ?, status = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(
        value.nama,
        value.deskripsi,
        value.pembinaId,
        value.hari,
        value.mulai,
        value.selesai,
        value.ruangan,
        value.status,
        id,
      );
    return id;
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      throw new ExtracurricularError("Nama kegiatan sudah digunakan.", 409);
    }
    throw error;
  }
}
