import "server-only";

import type { DatabaseSync } from "node:sqlite";

export type AcademicModule =
  | "kalender"
  | "jadwal"
  | "absensi"
  | "nilai"
  | "prestasi";

export type AcademicActor = {
  id: number;
  role: string;
  guruId: number | null;
};

export type AcademicRow = Record<
  string,
  string | number | null | undefined
> & { id: number };

export type AcademicPageData = {
  tahunAjaran: AcademicRow[];
  kelas: AcademicRow[];
  mataPelajaran: AcademicRow[];
  guru: AcademicRow[];
  siswa: AcademicRow[];
  jadwal: AcademicRow[];
  items: AcademicRow[];
};

export type AcademicAttendanceFilters = {
  tanggalAwal?: string;
  tanggalAkhir?: string;
  kelasId?: number;
  tahunAjaranId?: number;
  cari?: string;
};

export class AcademicError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const attendanceStatuses = ["hadir", "sakit", "izin", "alpa"] as const;
const gradeTypes = ["tugas", "ulangan", "praktik", "proyek", "lainnya"] as const;
const eventTypes = ["agenda", "ujian", "libur", "rapat", "lainnya"] as const;
const achievementCategories = ["akademik", "nonakademik"] as const;
const achievementLevels = [
  "sekolah",
  "kecamatan",
  "kabupaten",
  "provinsi",
  "nasional",
  "internasional",
] as const;

function text(
  body: Record<string, unknown>,
  key: string,
  label: string,
  maximumLength = 150,
) {
  const value = body[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new AcademicError(`${label} wajib diisi.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximumLength) {
    throw new AcademicError(`${label} terlalu panjang.`, 400);
  }
  return normalized;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
  label: string,
  maximumLength = 1000,
) {
  const value = body[key];
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    throw new AcademicError(`${label} tidak valid.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximumLength) {
    throw new AcademicError(`${label} terlalu panjang.`, 400);
  }
  return normalized || null;
}

function idValue(value: unknown, label: string) {
  const id = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AcademicError(`${label} tidak valid.`, 400);
  }
  return id;
}

function dateValue(value: unknown, label: string) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) ||
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value
  ) {
    throw new AcademicError(`${label} harus menggunakan tanggal yang valid.`, 400);
  }
  return value;
}

function choice<const T extends readonly string[]>(
  body: Record<string, unknown>,
  key: string,
  label: string,
  choices: T,
): T[number] {
  const value = text(body, key, label, 30);
  if (!choices.includes(value)) {
    throw new AcademicError(`${label} tidak dikenal.`, 400);
  }
  return value as T[number];
}

function recordId(body: Record<string, unknown>) {
  return idValue(body.id, "ID data");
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

function rows(database: DatabaseSync, query: string, ...parameters: (string | number)[]) {
  return database
    .prepare(query)
    .all(...parameters)
    .map((row) => ({ ...row })) as AcademicRow[];
}

function rowExists(
  database: DatabaseSync,
  table: string,
  id: number,
  label: string,
  extraCondition = "",
) {
  const result = database
    .prepare(`SELECT id FROM ${table} WHERE id = ? ${extraCondition}`)
    .get(id);
  if (!result) {
    throw new AcademicError(`${label} tidak ditemukan atau tidak aktif.`, 404);
  }
}

export function getAcademicActor(database: DatabaseSync, userId: number): AcademicActor {
  const row = database
    .prepare(
      `SELECT pengguna.id, pengguna.guru_id, peran.kode AS role
       FROM pengguna
       JOIN peran ON peran.id = pengguna.peran_id
       WHERE pengguna.id = ? AND pengguna.aktif = 1`,
    )
    .get(userId);
  if (
    typeof row?.id !== "number" ||
    typeof row.role !== "string" ||
    (row.guru_id !== null && typeof row.guru_id !== "number")
  ) {
    throw new AcademicError("Akun akademik tidak ditemukan.", 403);
  }
  return {
    id: row.id,
    role: row.role,
    guruId: typeof row.guru_id === "number" ? row.guru_id : null,
  };
}

function scheduleFilter(actor: AcademicActor) {
  if (actor.role === "guru") {
    return actor.guruId === null
      ? { sql: "AND 1 = 0", parameters: [] as number[] }
      : { sql: "AND jadwal.guru_id = ?", parameters: [actor.guruId] };
  }
  return { sql: "", parameters: [] as number[] };
}

export function getAcademicPageData(
  database: DatabaseSync,
  module: AcademicModule,
  actor: AcademicActor,
  filters: AcademicAttendanceFilters = {},
): AcademicPageData {
  const assignedTeacher = scheduleFilter(actor);
  const academicYears = rows(
    database,
    `SELECT id, nama, mulai_pada, selesai_pada, aktif, is_demo
     FROM tahun_ajaran ORDER BY mulai_pada DESC`,
  );
  const classes = rows(
    database,
    `SELECT id, nama, tingkat, kapasitas, is_demo
     FROM kelas
     WHERE diarsipkan_pada IS NULL
     ORDER BY tingkat, nama COLLATE NOCASE`,
  );
  const subjects = rows(
    database,
    `SELECT id, kode, nama, is_demo FROM mata_pelajaran
     WHERE aktif = 1 ORDER BY nama COLLATE NOCASE`,
  );
  const teachers = rows(
    database,
    `SELECT id, nama, status, is_demo FROM guru
     WHERE status = 'aktif' AND diarsipkan_pada IS NULL
     ORDER BY nama COLLATE NOCASE`,
  );
  const students =
    actor.role === "guru"
      ? rows(
          database,
          `SELECT DISTINCT siswa.id, siswa.nis, siswa.nama, siswa.is_demo
           FROM siswa
           JOIN anggota_kelas ON anggota_kelas.siswa_id = siswa.id
           JOIN jadwal
             ON jadwal.kelas_id = anggota_kelas.kelas_id
            AND jadwal.tahun_ajaran_id = anggota_kelas.tahun_ajaran_id
           JOIN tahun_ajaran ON tahun_ajaran.id = jadwal.tahun_ajaran_id
           WHERE jadwal.guru_id = ?
             AND jadwal.diarsipkan_pada IS NULL
             AND anggota_kelas.mulai_pada <= tahun_ajaran.selesai_pada
             AND (anggota_kelas.selesai_pada IS NULL
                  OR anggota_kelas.selesai_pada > tahun_ajaran.mulai_pada)
             AND siswa.status = 'aktif'
             AND siswa.diarsipkan_pada IS NULL
           ORDER BY siswa.nama COLLATE NOCASE`,
          actor.guruId ?? -1,
        )
      : rows(
          database,
          `SELECT id, nis, nama, is_demo FROM siswa
           WHERE status = 'aktif' AND diarsipkan_pada IS NULL
           ORDER BY nama COLLATE NOCASE`,
        );
  const schedules = rows(
    database,
    `SELECT jadwal.id, jadwal.tahun_ajaran_id, tahun_ajaran.nama AS tahun_ajaran,
            tahun_ajaran.mulai_pada AS tahun_mulai,
            tahun_ajaran.selesai_pada AS tahun_selesai,
            jadwal.kelas_id, kelas.nama AS kelas, jadwal.mata_pelajaran_id,
            mata_pelajaran.nama AS mata_pelajaran, jadwal.guru_id,
            guru.nama AS guru, jadwal.hari, jadwal.mulai_pukul,
            jadwal.selesai_pukul, jadwal.ruangan, jadwal.is_demo,
            jadwal.diarsipkan_pada
     FROM jadwal
     JOIN tahun_ajaran ON tahun_ajaran.id = jadwal.tahun_ajaran_id
     JOIN kelas ON kelas.id = jadwal.kelas_id
     JOIN mata_pelajaran ON mata_pelajaran.id = jadwal.mata_pelajaran_id
     JOIN guru ON guru.id = jadwal.guru_id
     WHERE jadwal.diarsipkan_pada IS NULL
       ${assignedTeacher.sql}
     ORDER BY jadwal.hari, jadwal.mulai_pukul
     LIMIT 1000`,
    ...assignedTeacher.parameters,
  );

  let items: AcademicRow[] = [];
  if (module === "kalender") {
    items = rows(
      database,
      `SELECT kalender_akademik.id, kalender_akademik.tahun_ajaran_id,
              tahun_ajaran.nama AS tahun_ajaran, kalender_akademik.judul,
              kalender_akademik.jenis, kalender_akademik.mulai_pada,
              kalender_akademik.selesai_pada, kalender_akademik.deskripsi,
              kalender_akademik.is_demo, kalender_akademik.diarsipkan_pada
       FROM kalender_akademik
       JOIN tahun_ajaran ON tahun_ajaran.id = kalender_akademik.tahun_ajaran_id
       WHERE kalender_akademik.diarsipkan_pada IS NULL
       ORDER BY kalender_akademik.mulai_pada DESC, kalender_akademik.id DESC
       LIMIT 1000`,
    );
  } else if (module === "jadwal") {
    items = schedules;
  } else if (module === "absensi") {
    items = getAttendanceSummary(database, actor, filters);
  } else if (module === "nilai") {
    items = getGradeRows(database, actor, filters);
  } else {
    items = rows(
      database,
      `SELECT prestasi.id, prestasi.siswa_id, siswa.nama AS siswa,
              siswa.nis, prestasi.tahun_ajaran_id,
              tahun_ajaran.nama AS tahun_ajaran, prestasi.judul,
              prestasi.kategori, prestasi.tingkat, prestasi.tanggal,
              prestasi.deskripsi, prestasi.is_demo, prestasi.diarsipkan_pada
       FROM prestasi
       JOIN siswa ON siswa.id = prestasi.siswa_id
       JOIN tahun_ajaran ON tahun_ajaran.id = prestasi.tahun_ajaran_id
       WHERE prestasi.diarsipkan_pada IS NULL
       ORDER BY prestasi.tanggal DESC, prestasi.id DESC
       LIMIT 1000`,
    );
  }

  return {
    tahunAjaran: academicYears,
    kelas: classes,
    mataPelajaran: subjects,
    guru: teachers,
    siswa: students,
    jadwal: schedules,
    items,
  };
}

function getSchedule(database: DatabaseSync, scheduleId: number, actor: AcademicActor) {
  const schedule = database
    .prepare(
      `SELECT jadwal.id, jadwal.tahun_ajaran_id, jadwal.kelas_id,
              jadwal.guru_id, jadwal.hari, jadwal.mulai_pukul,
              jadwal.selesai_pukul, jadwal.is_demo,
              tahun_ajaran.nama AS tahun_ajaran,
              tahun_ajaran.mulai_pada AS tahun_mulai,
              tahun_ajaran.selesai_pada AS tahun_selesai,
              kelas.nama AS nama_kelas, mata_pelajaran.nama AS nama_mapel,
              guru.nama AS nama_guru
       FROM jadwal
       JOIN tahun_ajaran ON tahun_ajaran.id = jadwal.tahun_ajaran_id
       JOIN kelas ON kelas.id = jadwal.kelas_id
       JOIN mata_pelajaran ON mata_pelajaran.id = jadwal.mata_pelajaran_id
       JOIN guru ON guru.id = jadwal.guru_id
       WHERE jadwal.id = ? AND jadwal.diarsipkan_pada IS NULL`,
    )
    .get(scheduleId);
  if (!schedule) {
    throw new AcademicError("Jadwal tidak ditemukan atau telah diarsipkan.", 404);
  }
  if (actor.role === "guru" && schedule.guru_id !== actor.guruId) {
    throw new AcademicError("Anda hanya dapat mengakses jadwal yang ditugaskan kepada Anda.", 403);
  }
  return schedule;
}

function studentRoster(
  database: DatabaseSync,
  scheduleId: number,
  date: string,
  actor: AcademicActor,
) {
  const schedule = getSchedule(database, scheduleId, actor);
  if (
    date < String(schedule.tahun_mulai) ||
    date > String(schedule.tahun_selesai)
  ) {
    throw new AcademicError("Tanggal berada di luar periode tahun ajaran jadwal.", 400);
  }
  const weekday = Number(
    database.prepare("SELECT CAST(strftime('%w', ?) AS INTEGER) AS hari").get(date)?.hari,
  );
  if (weekday !== schedule.hari) {
    throw new AcademicError("Tanggal tidak sesuai dengan hari jadwal pelajaran.", 400);
  }
  const roster = database
    .prepare(
      `SELECT siswa.id, siswa.nis, siswa.nama
       FROM anggota_kelas
       JOIN siswa ON siswa.id = anggota_kelas.siswa_id
       WHERE anggota_kelas.kelas_id = ?
         AND anggota_kelas.tahun_ajaran_id = ?
         AND anggota_kelas.mulai_pada <= ?
         AND (anggota_kelas.selesai_pada IS NULL
              OR anggota_kelas.selesai_pada > ?)
         AND siswa.status = 'aktif'
         AND siswa.diarsipkan_pada IS NULL
         AND siswa.is_demo = ?
       ORDER BY siswa.nama COLLATE NOCASE`,
    )
    .all(schedule.kelas_id, schedule.tahun_ajaran_id, date, date, schedule.is_demo)
    .map((row) => ({ ...row })) as AcademicRow[];
  return { schedule, roster };
}

export function getAttendanceSheet(
  database: DatabaseSync,
  scheduleId: number,
  date: string,
  actor: AcademicActor,
) {
  const validDate = dateValue(date, "Tanggal absensi");
  const { schedule, roster } = studentRoster(database, scheduleId, validDate, actor);
  const attendance = database
    .prepare("SELECT siswa_id, status, catatan FROM absensi WHERE jadwal_id = ? AND tanggal = ?")
    .all(scheduleId, validDate);
  const byStudent = new Map(
    attendance.map((row) => [
      Number(row.siswa_id),
      {
        status: String(row.status),
        catatan: typeof row.catatan === "string" ? row.catatan : "",
      },
    ]),
  );
  return {
    jadwal: {
      id: Number(schedule.id),
      kelas: String(schedule.nama_kelas),
      mataPelajaran: String(schedule.nama_mapel),
      guru: String(schedule.nama_guru),
      hari: Number(schedule.hari),
      mulaiPukul: String(schedule.mulai_pukul),
      selesaiPukul: String(schedule.selesai_pukul),
    },
    tanggal: validDate,
    siswa: roster.map((student) => ({
      id: Number(student.id),
      nis: String(student.nis),
      nama: String(student.nama),
      status: byStudent.get(Number(student.id))?.status ?? "",
      catatan: byStudent.get(Number(student.id))?.catatan ?? "",
    })),
  };
}

export function getGradeRoster(
  database: DatabaseSync,
  scheduleId: number,
  date: string,
  actor: AcademicActor,
) {
  const schedule = getSchedule(database, scheduleId, actor);
  if (schedule.is_demo === 1) {
    throw new AcademicError("Data demo tidak dapat digunakan untuk penilaian.", 409);
  }
  const validDate = dateValue(date, "Tanggal penilaian");
  if (
    validDate < String(schedule.tahun_mulai) ||
    validDate > String(schedule.tahun_selesai)
  ) {
    throw new AcademicError("Tanggal penilaian berada di luar tahun ajaran.", 400);
  }
  const students = database
    .prepare(
      `SELECT siswa.id, siswa.nis, siswa.nama
       FROM anggota_kelas
       JOIN siswa ON siswa.id = anggota_kelas.siswa_id
       WHERE anggota_kelas.kelas_id = ?
         AND anggota_kelas.tahun_ajaran_id = ?
         AND anggota_kelas.mulai_pada <= ?
         AND (anggota_kelas.selesai_pada IS NULL
              OR anggota_kelas.selesai_pada > ?)
         AND siswa.status = 'aktif'
         AND siswa.diarsipkan_pada IS NULL
         AND siswa.is_demo = 0
       ORDER BY siswa.nama COLLATE NOCASE`,
    )
    .all(
      schedule.kelas_id,
      schedule.tahun_ajaran_id,
      validDate,
      validDate,
    )
    .map((row) => ({ ...row })) as AcademicRow[];
  return {
    jadwal: {
      id: Number(schedule.id),
      tahunAjaran: String(schedule.tahun_ajaran),
      kelas: String(schedule.nama_kelas),
      mataPelajaran: String(schedule.nama_mapel),
      mulaiPukul: String(schedule.mulai_pukul),
      selesaiPukul: String(schedule.selesai_pukul),
      tahunMulai: String(schedule.tahun_mulai),
      tahunSelesai: String(schedule.tahun_selesai),
    },
    siswa: students.map((student) => ({
      id: Number(student.id),
      nis: String(student.nis),
      nama: String(student.nama),
    })),
  };
}

function getAttendanceSummary(
  database: DatabaseSync,
  actor: AcademicActor,
  filters: AcademicAttendanceFilters,
) {
  const conditions = ["absensi.id IS NOT NULL"];
  const parameters: (string | number)[] = [];
  if (actor.role === "guru") {
    if (actor.guruId === null) {
      conditions.push("1 = 0");
    } else {
      conditions.push("jadwal.guru_id = ?");
      parameters.push(actor.guruId);
    }
  }
  if (filters.tanggalAwal || filters.tanggalAkhir) {
    if (!filters.tanggalAwal || !filters.tanggalAkhir) {
      throw new AcademicError(
        "Tanggal awal dan akhir rekap harus diisi bersama.",
        400,
      );
    }
    const start = dateValue(filters.tanggalAwal, "Tanggal awal rekap");
    const end = dateValue(filters.tanggalAkhir, "Tanggal akhir rekap");
    if (start > end) {
      throw new AcademicError("Tanggal akhir rekap harus setelah tanggal awal.", 400);
    }
    conditions.push("absensi.tanggal BETWEEN ? AND ?");
    parameters.push(start, end);
  }
  if (filters.kelasId !== undefined) {
    conditions.push("jadwal.kelas_id = ?");
    parameters.push(idValue(filters.kelasId, "Kelas"));
  }
  if (filters.tahunAjaranId !== undefined) {
    conditions.push("jadwal.tahun_ajaran_id = ?");
    parameters.push(idValue(filters.tahunAjaranId, "Tahun ajaran"));
  }
  const search = filters.cari?.trim();
  if (search) {
    if (search.length > 100) {
      throw new AcademicError("Kata pencarian maksimal 100 karakter.", 400);
    }
    conditions.push("(siswa.nama LIKE ? OR siswa.nis LIKE ?)");
    parameters.push(`%${search}%`, `%${search}%`);
  }
  return rows(
    database,
    `SELECT siswa.id, siswa.nis, siswa.nama, kelas.nama AS kelas,
            jadwal.tahun_ajaran_id, tahun_ajaran.nama AS tahun_ajaran,
            jadwal.is_demo,
            COUNT(absensi.id) AS jumlah,
            SUM(CASE WHEN absensi.status = 'hadir' THEN 1 ELSE 0 END) AS hadir,
            SUM(CASE WHEN absensi.status = 'sakit' THEN 1 ELSE 0 END) AS sakit,
            SUM(CASE WHEN absensi.status = 'izin' THEN 1 ELSE 0 END) AS izin,
            SUM(CASE WHEN absensi.status = 'alpa' THEN 1 ELSE 0 END) AS alpa,
            MIN(absensi.tanggal) AS tanggal_awal,
            MAX(absensi.tanggal) AS tanggal_akhir
     FROM absensi
     JOIN siswa ON siswa.id = absensi.siswa_id
     JOIN jadwal ON jadwal.id = absensi.jadwal_id
     JOIN kelas ON kelas.id = jadwal.kelas_id
     JOIN tahun_ajaran ON tahun_ajaran.id = jadwal.tahun_ajaran_id
     WHERE ${conditions.join(" AND ")}
     GROUP BY siswa.id, kelas.id, jadwal.tahun_ajaran_id, jadwal.is_demo
     ORDER BY siswa.nama COLLATE NOCASE
     LIMIT 5000`,
    ...parameters,
  );
}

function getGradeRows(
  database: DatabaseSync,
  actor: AcademicActor,
  filters: AcademicAttendanceFilters,
) {
  const conditions = ["nilai.id IS NOT NULL"];
  const parameters: (string | number)[] = [];
  if (actor.role === "guru") {
    if (actor.guruId === null) {
      conditions.push("1 = 0");
    } else {
      conditions.push("jadwal.guru_id = ?");
      parameters.push(actor.guruId);
    }
  }
  if (filters.kelasId !== undefined) {
    conditions.push("jadwal.kelas_id = ?");
    parameters.push(idValue(filters.kelasId, "Kelas"));
  }
  if (filters.tahunAjaranId !== undefined) {
    conditions.push("jadwal.tahun_ajaran_id = ?");
    parameters.push(idValue(filters.tahunAjaranId, "Tahun ajaran"));
  }
  if (filters.tanggalAwal || filters.tanggalAkhir) {
    if (!filters.tanggalAwal || !filters.tanggalAkhir) {
      throw new AcademicError(
        "Tanggal awal dan akhir rekap harus diisi bersama.",
        400,
      );
    }
    const start = dateValue(filters.tanggalAwal, "Tanggal awal rekap");
    const end = dateValue(filters.tanggalAkhir, "Tanggal akhir rekap");
    if (start > end) {
      throw new AcademicError("Tanggal akhir rekap harus setelah tanggal awal.", 400);
    }
    conditions.push("nilai.tanggal BETWEEN ? AND ?");
    parameters.push(start, end);
  }
  const search = filters.cari?.trim();
  if (search) {
    if (search.length > 100) {
      throw new AcademicError("Kata pencarian maksimal 100 karakter.", 400);
    }
    conditions.push(
      "(siswa.nama LIKE ? OR siswa.nis LIKE ? OR nilai.judul LIKE ? OR mata_pelajaran.nama LIKE ?)",
    );
    parameters.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  return rows(
    database,
    `SELECT nilai.id, nilai.siswa_id, siswa.nis, siswa.nama AS siswa,
            jadwal.tahun_ajaran_id, tahun_ajaran.nama AS tahun_ajaran,
            jadwal.kelas_id, kelas.nama AS kelas,
            jadwal.mata_pelajaran_id, mata_pelajaran.nama AS mata_pelajaran,
            jadwal.guru_id, guru.nama AS guru, nilai.judul, nilai.jenis,
            nilai.nilai, nilai.tanggal, nilai.catatan,
            jadwal.is_demo
     FROM nilai
     JOIN siswa ON siswa.id = nilai.siswa_id
     JOIN jadwal ON jadwal.id = nilai.jadwal_id
     JOIN tahun_ajaran ON tahun_ajaran.id = jadwal.tahun_ajaran_id
     JOIN kelas ON kelas.id = jadwal.kelas_id
     JOIN mata_pelajaran ON mata_pelajaran.id = jadwal.mata_pelajaran_id
     JOIN guru ON guru.id = jadwal.guru_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY nilai.tanggal DESC, nilai.id DESC
     LIMIT 5000`,
    ...parameters,
  );
}

function yearDates(database: DatabaseSync, yearId: number, date: string) {
  const year = database
    .prepare(
      "SELECT mulai_pada, selesai_pada, is_demo FROM tahun_ajaran WHERE id = ?",
    )
    .get(yearId);
  if (!year) {
    throw new AcademicError("Tahun ajaran tidak ditemukan.", 404);
  }
  if (year.is_demo === 1) {
    throw new AcademicError("Data demo tidak dapat digunakan untuk data baru.", 409);
  }
  if (
    typeof year.mulai_pada !== "string" ||
    typeof year.selesai_pada !== "string" ||
    date < year.mulai_pada ||
    date > year.selesai_pada
  ) {
    throw new AcademicError("Tanggal harus berada dalam periode tahun ajaran.", 400);
  }
}

function validateEvent(database: DatabaseSync, body: Record<string, unknown>) {
  const yearId = idValue(body.tahun_ajaran_id, "Tahun ajaran");
  const title = text(body, "judul", "Judul kegiatan");
  const type = choice(body, "jenis", "Jenis kegiatan", eventTypes);
  const startDate = dateValue(body.mulai_pada, "Tanggal mulai");
  const endDate = dateValue(body.selesai_pada, "Tanggal selesai");
  if (startDate > endDate) {
    throw new AcademicError("Tanggal selesai harus sama atau setelah tanggal mulai.", 400);
  }
  yearDates(database, yearId, startDate);
  yearDates(database, yearId, endDate);
  const description = optionalText(body, "deskripsi", "Deskripsi", 2000) ?? "";
  return { yearId, title, type, startDate, endDate, description };
}

function validateSchedule(database: DatabaseSync, body: Record<string, unknown>) {
  const yearId = idValue(body.tahun_ajaran_id, "Tahun ajaran");
  const classId = idValue(body.kelas_id, "Kelas");
  const subjectId = idValue(body.mata_pelajaran_id, "Mata pelajaran");
  const teacherId = idValue(body.guru_id, "Guru");
  const day = Number(body.hari);
  if (!Number.isInteger(day) || day < 0 || day > 6) {
    throw new AcademicError("Hari jadwal tidak valid.", 400);
  }
  const start = text(body, "mulai_pukul", "Jam mulai", 5);
  const end = text(body, "selesai_pukul", "Jam selesai", 5);
  if (
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(start) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) ||
    start >= end
  ) {
    throw new AcademicError("Rentang waktu jadwal tidak valid.", 400);
  }
  rowExists(database, "tahun_ajaran", yearId, "Tahun ajaran", "AND is_demo = 0");
  rowExists(
    database,
    "kelas",
    classId,
    "Kelas",
    "AND diarsipkan_pada IS NULL AND is_demo = 0",
  );
  rowExists(
    database,
    "mata_pelajaran",
    subjectId,
    "Mata pelajaran",
    "AND aktif = 1 AND is_demo = 0",
  );
  rowExists(
    database,
    "guru",
    teacherId,
    "Guru",
    "AND status = 'aktif' AND diarsipkan_pada IS NULL AND is_demo = 0",
  );
  const room = optionalText(body, "ruangan", "Ruangan", 100);
  return { yearId, classId, subjectId, teacherId, day, start, end, room };
}

function assertNoScheduleConflict(
  database: DatabaseSync,
  value: ReturnType<typeof validateSchedule>,
  id?: number,
) {
  const conflict = database
    .prepare(
      `SELECT jadwal.id, jadwal.guru_id, jadwal.kelas_id,
              guru.nama AS guru, kelas.nama AS kelas
       FROM jadwal
       JOIN guru ON guru.id = jadwal.guru_id
       JOIN kelas ON kelas.id = jadwal.kelas_id
       WHERE jadwal.tahun_ajaran_id = ? AND jadwal.hari = ?
         AND jadwal.diarsipkan_pada IS NULL
         AND jadwal.id <> ?
         AND jadwal.mulai_pukul < ? AND jadwal.selesai_pukul > ?
         AND (jadwal.guru_id = ? OR jadwal.kelas_id = ?)
       LIMIT 1`,
    )
    .get(
      value.yearId,
      value.day,
      id ?? -1,
      value.end,
      value.start,
      value.teacherId,
      value.classId,
    );
  if (conflict) {
    const detail =
      conflict.guru_id === value.teacherId
        ? `Guru ${String(conflict.guru)}`
        : `Kelas ${String(conflict.kelas)}`;
    throw new AcademicError(`${detail} memiliki jadwal lain pada waktu tersebut.`, 409);
  }
}

function validateMembership(
  database: DatabaseSync,
  studentId: number,
  scheduleId: number,
  date: string,
  actor: AcademicActor,
) {
  const schedule = getSchedule(database, scheduleId, actor);
  if (schedule.is_demo === 1) {
    throw new AcademicError("Data demo tidak dapat diubah.", 409);
  }
  if (
    date < String(schedule.tahun_mulai) ||
    date > String(schedule.tahun_selesai)
  ) {
    throw new AcademicError("Tanggal penilaian berada di luar tahun ajaran.", 400);
  }
  const enrollment = database
    .prepare(
      `SELECT anggota_kelas.id FROM anggota_kelas
       JOIN siswa ON siswa.id = anggota_kelas.siswa_id
       WHERE siswa.id = ?
         AND anggota_kelas.kelas_id = ?
         AND anggota_kelas.tahun_ajaran_id = ?
         AND anggota_kelas.mulai_pada <= ?
         AND (anggota_kelas.selesai_pada IS NULL
              OR anggota_kelas.selesai_pada > ?)
         AND siswa.status = 'aktif'
         AND siswa.diarsipkan_pada IS NULL
         AND siswa.is_demo = 0`,
    )
    .get(
      studentId,
      schedule.kelas_id,
      schedule.tahun_ajaran_id,
      date,
      date,
    );
  if (!enrollment) {
    throw new AcademicError("Siswa tidak terdaftar pada kelas untuk tanggal tersebut.", 409);
  }
  return schedule;
}

export function createAcademicRecord(
  database: DatabaseSync,
  module: AcademicModule,
  body: Record<string, unknown>,
  actor: AcademicActor,
) {
  if (module === "kalender") {
    const value = validateEvent(database, body);
    return Number(
      database
        .prepare(
          `INSERT INTO kalender_akademik
             (tahun_ajaran_id, judul, jenis, mulai_pada, selesai_pada,
              deskripsi, dibuat_oleh)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          value.yearId,
          value.title,
          value.type,
          value.startDate,
          value.endDate,
          value.description,
          actor.id,
        ).lastInsertRowid,
    );
  }
  if (module === "jadwal") {
    const value = validateSchedule(database, body);
    return transaction(database, () => {
      assertNoScheduleConflict(database, value);
      return Number(
        database
          .prepare(
            `INSERT INTO jadwal
               (tahun_ajaran_id, kelas_id, mata_pelajaran_id, guru_id,
                hari, mulai_pukul, selesai_pukul, ruangan, dibuat_oleh)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            value.yearId,
            value.classId,
            value.subjectId,
            value.teacherId,
            value.day,
            value.start,
            value.end,
            value.room,
            actor.id,
          ).lastInsertRowid,
      );
    });
  }
  if (module === "absensi") {
    const scheduleId = idValue(body.jadwal_id, "Jadwal");
    const date = dateValue(body.tanggal, "Tanggal absensi");
    const entries = body.siswa;
    if (!Array.isArray(entries) || entries.length > 500) {
      throw new AcademicError("Daftar absensi tidak valid.", 400);
    }
    const parsed = entries.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new AcademicError("Data siswa pada absensi tidak valid.", 400);
      }
      const item = entry as Record<string, unknown>;
      const studentId = idValue(item.siswa_id, "Siswa");
      const status = choice(item, "status", "Status kehadiran", attendanceStatuses);
      const note = optionalText(item, "catatan", "Catatan absensi", 500);
      return { studentId, status, note };
    });
    if (new Set(parsed.map((item) => item.studentId)).size !== parsed.length) {
      throw new AcademicError("Siswa yang sama tidak boleh muncul lebih dari sekali.", 400);
    }

    return transaction(database, () => {
      const { schedule, roster } = studentRoster(
        database,
        scheduleId,
        date,
        actor,
      );
      if (schedule.is_demo === 1) {
        throw new AcademicError("Data demo tidak dapat diubah.", 409);
      }
      if (
        parsed.length !== roster.length ||
        roster.some(
          (student) => !parsed.some((item) => item.studentId === student.id),
        )
      ) {
        throw new AcademicError(
          "Absensi harus memuat semua siswa aktif pada kelas tersebut.",
          409,
        );
      }
      const save = database.prepare(
        `INSERT INTO absensi
           (siswa_id, jadwal_id, tanggal, status, catatan, dicatat_oleh)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(siswa_id, jadwal_id, tanggal) DO UPDATE SET
           status = excluded.status, catatan = excluded.catatan,
           dicatat_oleh = excluded.dicatat_oleh,
           diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
      );
      for (const item of parsed) {
        save.run(item.studentId, scheduleId, date, item.status, item.note, actor.id);
      }
      return scheduleId;
    });
  }
  if (module === "nilai") {
    const scheduleId = idValue(body.jadwal_id, "Jadwal");
    const studentId = idValue(body.siswa_id, "Siswa");
    const title = text(body, "judul", "Nama penilaian");
    const type = choice(body, "jenis", "Jenis penilaian", gradeTypes);
    const score =
      typeof body.nilai === "number"
        ? body.nilai
        : typeof body.nilai === "string"
          ? Number(body.nilai)
          : NaN;
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      throw new AcademicError("Nilai harus berupa angka antara 0 dan 100.", 400);
    }
    const date = dateValue(body.tanggal, "Tanggal penilaian");
    const note = optionalText(body, "catatan", "Catatan", 1000);
    validateMembership(database, studentId, scheduleId, date, actor);
    const result = database
      .prepare(
        `INSERT INTO nilai
           (siswa_id, jadwal_id, judul, jenis, nilai, tanggal, catatan, dicatat_oleh)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(studentId, scheduleId, title, type, score, date, note, actor.id);
    return Number(result.lastInsertRowid);
  }

  const studentId = idValue(body.siswa_id, "Siswa");
  const yearId = idValue(body.tahun_ajaran_id, "Tahun ajaran");
  const title = text(body, "judul", "Nama prestasi");
  const category = choice(
    body,
    "kategori",
    "Kategori prestasi",
    achievementCategories,
  );
  const level = choice(body, "tingkat", "Tingkat prestasi", achievementLevels);
  const date = dateValue(body.tanggal, "Tanggal prestasi");
  const description = optionalText(body, "deskripsi", "Deskripsi", 2000) ?? "";
  yearDates(database, yearId, date);
  rowExists(
    database,
    "siswa",
    studentId,
    "Siswa",
    "AND status = 'aktif' AND diarsipkan_pada IS NULL AND is_demo = 0",
  );
  const result = database
    .prepare(
      `INSERT INTO prestasi
         (siswa_id, tahun_ajaran_id, judul, kategori, tingkat, tanggal,
          deskripsi, dicatat_oleh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(studentId, yearId, title, category, level, date, description, actor.id);
  return Number(result.lastInsertRowid);
}

export function updateAcademicRecord(
  database: DatabaseSync,
  module: AcademicModule,
  body: Record<string, unknown>,
  actor: AcademicActor,
) {
  const id = recordId(body);
  const exists = (table: string) => {
    const row = database
      .prepare(`SELECT id, is_demo, diarsipkan_pada FROM ${table} WHERE id = ?`)
      .get(id);
    if (!row) throw new AcademicError("Data akademik tidak ditemukan.", 404);
    if (row.is_demo === 1) {
      throw new AcademicError("Data demo tidak dapat diubah.", 409);
    }
    if (row.diarsipkan_pada !== null) {
      throw new AcademicError("Data telah diarsipkan.", 404);
    }
  };

  if (module === "kalender") {
    exists("kalender_akademik");
    const value = validateEvent(database, body);
    database
      .prepare(
        `UPDATE kalender_akademik
         SET tahun_ajaran_id = ?, judul = ?, jenis = ?, mulai_pada = ?,
             selesai_pada = ?, deskripsi = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND diarsipkan_pada IS NULL`,
      )
      .run(
        value.yearId,
        value.title,
        value.type,
        value.startDate,
        value.endDate,
        value.description,
        id,
      );
    return id;
  }
  if (module === "jadwal") {
    exists("jadwal");
    const value = validateSchedule(database, body);
    return transaction(database, () => {
      assertNoScheduleConflict(database, value, id);
      const result = database
        .prepare(
          `UPDATE jadwal
           SET tahun_ajaran_id = ?, kelas_id = ?, mata_pelajaran_id = ?,
               guru_id = ?, hari = ?, mulai_pukul = ?, selesai_pukul = ?,
               ruangan = ?, diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ? AND diarsipkan_pada IS NULL`,
        )
        .run(
          value.yearId,
          value.classId,
          value.subjectId,
          value.teacherId,
          value.day,
          value.start,
          value.end,
          value.room,
          id,
        );
      if (Number(result.changes) === 0) {
        throw new AcademicError("Jadwal tidak ditemukan.", 404);
      }
      return id;
    });
  }
  if (module === "nilai") {
    const grade = database
      .prepare(
        `SELECT nilai.id, jadwal.is_demo, jadwal.diarsipkan_pada
         FROM nilai JOIN jadwal ON jadwal.id = nilai.jadwal_id
         WHERE nilai.id = ?`,
      )
      .get(id);
    if (!grade || grade.diarsipkan_pada !== null) {
      throw new AcademicError("Data nilai tidak ditemukan.", 404);
    }
    if (grade.is_demo === 1) {
      throw new AcademicError("Data demo tidak dapat diubah.", 409);
    }
    const scheduleId = idValue(body.jadwal_id, "Jadwal");
    const studentId = idValue(body.siswa_id, "Siswa");
    const title = text(body, "judul", "Nama penilaian");
    const type = choice(body, "jenis", "Jenis penilaian", gradeTypes);
    const score =
      typeof body.nilai === "number"
        ? body.nilai
        : typeof body.nilai === "string"
          ? Number(body.nilai)
          : NaN;
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      throw new AcademicError("Nilai harus berupa angka antara 0 dan 100.", 400);
    }
    const date = dateValue(body.tanggal, "Tanggal penilaian");
    const note = optionalText(body, "catatan", "Catatan", 1000);
    validateMembership(database, studentId, scheduleId, date, actor);
    database
      .prepare(
        `UPDATE nilai
         SET siswa_id = ?, jadwal_id = ?, judul = ?, jenis = ?, nilai = ?,
             tanggal = ?, catatan = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(studentId, scheduleId, title, type, score, date, note, id);
    return id;
  }
  if (module === "prestasi") {
    exists("prestasi");
    const studentId = idValue(body.siswa_id, "Siswa");
    const yearId = idValue(body.tahun_ajaran_id, "Tahun ajaran");
    const title = text(body, "judul", "Nama prestasi");
    const category = choice(
      body,
      "kategori",
      "Kategori prestasi",
      achievementCategories,
    );
    const level = choice(body, "tingkat", "Tingkat prestasi", achievementLevels);
    const date = dateValue(body.tanggal, "Tanggal prestasi");
    const description = optionalText(body, "deskripsi", "Deskripsi", 2000) ?? "";
    yearDates(database, yearId, date);
    rowExists(
      database,
      "siswa",
      studentId,
      "Siswa",
      "AND status = 'aktif' AND diarsipkan_pada IS NULL AND is_demo = 0",
    );
    database
      .prepare(
        `UPDATE prestasi
         SET siswa_id = ?, tahun_ajaran_id = ?, judul = ?, kategori = ?,
             tingkat = ?, tanggal = ?, deskripsi = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND diarsipkan_pada IS NULL`,
      )
      .run(studentId, yearId, title, category, level, date, description, id);
    return id;
  }
  throw new AcademicError("Data absensi hanya dapat diperbarui melalui rekap jadwal.", 405);
}

export function archiveAcademicRecord(
  database: DatabaseSync,
  module: AcademicModule,
  body: Record<string, unknown>,
) {
  if (!["kalender", "jadwal", "prestasi"].includes(module)) {
    throw new AcademicError("Data ini tidak dapat diarsipkan.", 405);
  }
  const id = recordId(body);
  const table =
    module === "kalender"
      ? "kalender_akademik"
      : module === "jadwal"
        ? "jadwal"
        : "prestasi";
  const result = database
    .prepare(
      `UPDATE ${table}
       SET diarsipkan_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
           diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND diarsipkan_pada IS NULL AND is_demo = 0`,
    )
    .run(id);
  if (Number(result.changes) === 0) {
    throw new AcademicError("Data tidak ditemukan atau tidak dapat diarsipkan.", 404);
  }
  return id;
}
