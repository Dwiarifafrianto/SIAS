import "server-only";

import type { DatabaseSync } from "node:sqlite";
import type { MasterRow } from "@/lib/master-definitions";
import {
  reportDefinitions,
  type ReportFilters,
  type ReportModule,
} from "@/lib/report-types";
import { getSpmbReportRows } from "@/lib/spmb";

export function isReportModule(value: string): value is ReportModule {
  return Object.hasOwn(reportDefinitions, value);
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function textFilter(value: string | undefined) {
  const normalized = value?.trim();
  if (!normalized) {
    return null;
  }
  if (normalized.length > 100) {
    throw new RangeError("Kata pencarian maksimal 100 karakter.");
  }
  return `%${escapeLike(normalized)}%`;
}

function validateFilters(module: ReportModule, filters: ReportFilters) {
  const search = textFilter(filters.cari);
  if (filters.status) {
    const allowed =
      module === "siswa"
        ? ["aktif", "lulus", "pindah", "keluar"]
        : module === "guru"
          ? ["aktif", "nonaktif"]
          : module === "ekstrakurikuler"
            ? ["aktif", "nonaktif"]
            : module === "spmb"
              ? [
                  "diajukan",
                  "perlu_perbaikan",
                  "terverifikasi",
                  "dalam_seleksi",
                  "diterima",
                  "tidak_diterima",
                  "registrasi_ulang",
                ]
              : [];
    if (!allowed.includes(filters.status)) {
      throw new RangeError("Filter status tidak valid.");
    }
  }
  if (
    filters.jenisKelamin !== undefined &&
    module === "siswa" &&
    !["L", "P"].includes(filters.jenisKelamin)
  ) {
    throw new RangeError("Filter jenis kelamin tidak valid.");
  }
  if (filters.tingkat !== undefined) {
    if (
      module !== "kelas" ||
      !Number.isInteger(filters.tingkat) ||
      filters.tingkat < 1 ||
      filters.tingkat > 12
    ) {
      throw new RangeError("Filter tingkat kelas tidak valid.");
    }
  }
  if (filters.tahun !== undefined) {
    if (
      !["spp", "spp_tahunan"].includes(module) ||
      !Number.isInteger(filters.tahun) ||
      filters.tahun < 1900 ||
      filters.tahun > 2200
    ) {
      throw new RangeError("Filter tahun tidak valid.");
    }
  }
  if (filters.bulan !== undefined) {
    if (
      module !== "spp" ||
      !/^(0[1-9]|1[0-2])$/.test(filters.bulan)
    ) {
      throw new RangeError("Filter bulan tidak valid.");
    }
  }
  return search;
}

function plainRows(database: DatabaseSync, query: string, ...parameters: (string | number)[]) {
  return database
    .prepare(query)
    .all(...parameters)
    .map((row) => ({ ...row })) as MasterRow[];
}

export function getReportRows(
  database: DatabaseSync,
  module: ReportModule,
  filters: ReportFilters = {},
): MasterRow[] {
  const search = validateFilters(module, filters);

  if (module === "spmb") {
    return getSpmbReportRows(database, filters).map((row) => {
      if (
        typeof row.id !== "number" ||
        typeof row.nomor_pendaftaran !== "string" ||
        typeof row.nama !== "string" ||
        typeof row.status !== "string" ||
        typeof row.gelombang !== "string" ||
        typeof row.diajukan_pada !== "string" ||
        typeof row.jenis_data !== "string"
      ) {
        throw new Error("The SPMB report row has an invalid shape.");
      }
      return {
        id: row.id,
        nomor_pendaftaran: row.nomor_pendaftaran,
        nama: row.nama,
        nisn: typeof row.nisn === "string" ? row.nisn : null,
        jenis_kelamin:
          typeof row.jenis_kelamin === "string" ? row.jenis_kelamin : null,
        status: row.status,
        gelombang: row.gelombang,
        diajukan_pada: row.diajukan_pada,
        jenis_data: row.jenis_data,
      };
    });
  }

  if (module === "ekstrakurikuler") {
    const conditions: string[] = ["ekstrakurikuler.is_demo = 0"];
    const parameters: (string | number)[] = [];
    if (filters.status) {
      conditions.push("ekstrakurikuler.status = ?");
      parameters.push(filters.status);
    }
    if (search) {
      conditions.push(
        "(ekstrakurikuler.nama LIKE ? ESCAPE '\\' OR guru.nama LIKE ? ESCAPE '\\' OR ekstrakurikuler.ruangan LIKE ? ESCAPE '\\')",
      );
      parameters.push(search, search, search);
    }
    return plainRows(
      database,
      `SELECT ekstrakurikuler.id, ekstrakurikuler.nama, guru.nama AS pembina,
              CASE ekstrakurikuler.hari
                WHEN 0 THEN 'Minggu' WHEN 1 THEN 'Senin' WHEN 2 THEN 'Selasa'
                WHEN 3 THEN 'Rabu' WHEN 4 THEN 'Kamis' WHEN 5 THEN 'Jumat'
                ELSE 'Sabtu'
              END || ', ' || ekstrakurikuler.mulai_pukul || '–' ||
              ekstrakurikuler.selesai_pukul AS jadwal,
              ekstrakurikuler.ruangan, ekstrakurikuler.status,
              (SELECT COUNT(*) FROM anggota_ekskul
               WHERE anggota_ekskul.ekstrakurikuler_id = ekstrakurikuler.id
                 AND anggota_ekskul.status = 'aktif') AS jumlah_anggota,
              'Data sekolah' AS jenis_data
       FROM ekstrakurikuler
       JOIN guru ON guru.id = ekstrakurikuler.pembina_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY ekstrakurikuler.nama COLLATE NOCASE`,
      ...parameters,
    );
  }

  if (module === "spp" || module === "spp_tahunan") {
    const conditions: string[] = [
      "tagihan_spp.is_demo = 0",
      "pembayaran_spp.is_demo = 0",
    ];
    const parameters: (string | number)[] = [];
    if (filters.tahun !== undefined) {
      conditions.push("substr(pembayaran_spp.tanggal, 1, 4) = ?");
      parameters.push(String(filters.tahun));
    }
    if (module === "spp" && filters.bulan) {
      conditions.push("substr(pembayaran_spp.tanggal, 6, 2) = ?");
      parameters.push(filters.bulan);
    }
    if (search) {
      conditions.push(
        "(siswa.nama LIKE ? ESCAPE '\\' OR siswa.nis LIKE ? ESCAPE '\\' OR tagihan_spp.nama_jenis LIKE ? ESCAPE '\\')",
      );
      parameters.push(search, search, search);
    }
    const period = module === "spp"
      ? `substr(pembayaran_spp.tanggal, 1, 4) AS tahun,
         substr(pembayaran_spp.tanggal, 6, 2) AS bulan`
      : `substr(pembayaran_spp.tanggal, 1, 4) AS tahun`;
    const groupedPeriod = module === "spp"
      ? "substr(pembayaran_spp.tanggal, 1, 7)"
      : "substr(pembayaran_spp.tanggal, 1, 4)";
    return plainRows(
      database,
      `SELECT MIN(pembayaran_spp.id) AS id, ${period},
              COUNT(pembayaran_spp.id) AS jumlah_transaksi,
              COUNT(DISTINCT tagihan_spp.id) AS jumlah_tagihan,
              COUNT(DISTINCT tagihan_spp.siswa_id) AS jumlah_siswa,
              SUM(pembayaran_spp.nominal) AS jumlah_dibayar
       FROM pembayaran_spp
       JOIN tagihan_spp ON tagihan_spp.id = pembayaran_spp.tagihan_id
       JOIN siswa ON siswa.id = tagihan_spp.siswa_id
       WHERE ${conditions.join(" AND ")}
       GROUP BY ${groupedPeriod}
       ORDER BY ${groupedPeriod} DESC`,
      ...parameters,
    );
  }

  if (module === "siswa") {
    const conditions: string[] = [];
    const parameters: (string | number)[] = [];
    if (filters.status) {
      conditions.push("siswa.status = ?");
      parameters.push(filters.status);
    }
    if (filters.jenisKelamin) {
      conditions.push("siswa.jenis_kelamin = ?");
      parameters.push(filters.jenisKelamin);
    }
    if (search) {
      conditions.push(
        "(siswa.nama LIKE ? ESCAPE '\\' OR siswa.nis LIKE ? ESCAPE '\\' OR siswa.nisn LIKE ? ESCAPE '\\')",
      );
      parameters.push(search, search, search);
    }
    return plainRows(
      database,
      `SELECT siswa.id, siswa.nis, siswa.nisn, siswa.nama,
              siswa.jenis_kelamin, siswa.status, siswa.diarsipkan_pada,
              CASE WHEN siswa.is_demo = 1 THEN 'Demo' ELSE 'Data sekolah' END AS jenis_data,
              (SELECT kelas.nama
               FROM anggota_kelas
               JOIN kelas ON kelas.id = anggota_kelas.kelas_id
               WHERE anggota_kelas.siswa_id = siswa.id
                 AND anggota_kelas.selesai_pada IS NULL
               ORDER BY anggota_kelas.mulai_pada DESC LIMIT 1) AS nama_kelas,
              (SELECT COUNT(*) FROM siswa_orang_tua
               WHERE siswa_orang_tua.siswa_id = siswa.id) AS jumlah_wali
       FROM siswa
       ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY siswa.nama COLLATE NOCASE`,
      ...parameters,
    );
  }

  if (module === "guru") {
    const conditions: string[] = [];
    const parameters: (string | number)[] = [];
    if (filters.status) {
      conditions.push("guru.status = ?");
      parameters.push(filters.status);
    }
    if (search) {
      conditions.push(
        "(guru.nama LIKE ? ESCAPE '\\' OR guru.nip LIKE ? ESCAPE '\\' OR guru.email LIKE ? ESCAPE '\\')",
      );
      parameters.push(search, search, search);
    }
    return plainRows(
      database,
      `SELECT guru.id, guru.nip, guru.nama, jabatan.nama AS jabatan,
              COALESCE(GROUP_CONCAT(DISTINCT mata_pelajaran.nama), '') AS mata_pelajaran,
              guru.email, guru.telepon, guru.status, guru.diarsipkan_pada,
              CASE WHEN guru.is_demo = 1 THEN 'Demo' ELSE 'Data sekolah' END AS jenis_data
       FROM guru
       LEFT JOIN jabatan ON jabatan.id = guru.jabatan_id
       LEFT JOIN guru_mata_pelajaran ON guru_mata_pelajaran.guru_id = guru.id
       LEFT JOIN mata_pelajaran
         ON mata_pelajaran.id = guru_mata_pelajaran.mata_pelajaran_id
       ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
       GROUP BY guru.id
       ORDER BY guru.nama COLLATE NOCASE`,
      ...parameters,
    );
  }

  const conditions: string[] = [];
  const parameters: (string | number)[] = [];
  if (filters.tingkat !== undefined) {
    conditions.push("kelas.tingkat = ?");
    parameters.push(filters.tingkat);
  }
  if (search) {
    conditions.push(
      "(kelas.nama LIKE ? ESCAPE '\\' OR guru.nama LIKE ? ESCAPE '\\' OR kelas.ruangan LIKE ? ESCAPE '\\')",
    );
    parameters.push(search, search, search);
  }
  return plainRows(
    database,
    `SELECT kelas.id, kelas.nama, kelas.tingkat,
            guru.nama AS wali_kelas, kelas.kapasitas, kelas.ruangan,
            kelas.diarsipkan_pada,
            CASE WHEN kelas.is_demo = 1 THEN 'Demo' ELSE 'Data sekolah' END AS jenis_data,
            (SELECT COUNT(*) FROM anggota_kelas
             JOIN tahun_ajaran ON tahun_ajaran.id = anggota_kelas.tahun_ajaran_id
             WHERE anggota_kelas.kelas_id = kelas.id
               AND anggota_kelas.selesai_pada IS NULL
               AND tahun_ajaran.aktif = 1) AS jumlah_siswa
     FROM kelas
     LEFT JOIN guru ON guru.id = kelas.wali_kelas_id
     ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
     ORDER BY kelas.tingkat, kelas.nama COLLATE NOCASE`,
    ...parameters,
  );
}
