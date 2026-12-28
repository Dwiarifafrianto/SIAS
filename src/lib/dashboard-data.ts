import "server-only";

import type { DatabaseSync } from "node:sqlite";
import type { AuthenticatedUser } from "@/lib/auth";

export type DashboardMetric = {
  label: string;
  value: number;
  description: string;
};

export type StudentGenderSummary = {
  lakiLaki: number;
  perempuan: number;
};

export type DashboardAgenda = {
  id: number;
  judul: string;
  jenis: string;
  mulaiPada: string;
  selesaiPada: string;
};

export type SppDashboardSummary = {
  pembayaranBulanIni: number;
  tagihanBelumLunas: number;
  tunggakan: number;
};

export type DashboardSummary = {
  metrics: DashboardMetric[];
  gender: StudentGenderSummary | null;
  agenda: DashboardAgenda[] | null;
  spp: SppDashboardSummary | null;
};

function count(database: DatabaseSync, query: string) {
  const row = database.prepare(query).get();
  if (typeof row?.jumlah !== "number") {
    throw new Error("The dashboard metric query returned an invalid count.");
  }
  return row.jumlah;
}

export function getDashboardSummary(
  database: DatabaseSync,
  user: AuthenticatedUser,
): DashboardSummary {
  const metrics: DashboardMetric[] = [];
  let gender: StudentGenderSummary | null = null;
  let agenda: DashboardAgenda[] | null = null;
  let spp: SppDashboardSummary | null = null;

  if (user.izin.includes("siswa.baca")) {
    const jumlah = count(
      database,
      `SELECT COUNT(*) AS jumlah FROM siswa
       WHERE diarsipkan_pada IS NULL AND is_demo = 0`,
    );
    const komposisi = database
      .prepare(
        `SELECT
           SUM(CASE WHEN jenis_kelamin = 'L' THEN 1 ELSE 0 END) AS laki_laki,
           SUM(CASE WHEN jenis_kelamin = 'P' THEN 1 ELSE 0 END) AS perempuan
         FROM siswa
        WHERE diarsipkan_pada IS NULL AND is_demo = 0`,
      )
      .get();

    metrics.push({
      label: "Total siswa",
      value: jumlah,
      description:
        jumlah === 0
          ? "Belum ada data siswa sekolah."
          : "Tidak termasuk data demo atau arsip.",
    });
    gender = {
      lakiLaki: Number(komposisi?.laki_laki ?? 0),
      perempuan: Number(komposisi?.perempuan ?? 0),
    };
  }

  if (user.izin.includes("guru.baca")) {
    const jumlah = count(
      database,
      `SELECT COUNT(*) AS jumlah FROM guru
       WHERE diarsipkan_pada IS NULL AND is_demo = 0`,
    );
    metrics.push({
      label: "Total guru/pegawai",
      value: jumlah,
      description:
        jumlah === 0
          ? "Belum ada data guru/pegawai sekolah."
          : "Tidak termasuk data demo atau arsip.",
    });
  }

  if (user.izin.includes("kelas.baca")) {
    const jumlah = count(
      database,
      "SELECT COUNT(*) AS jumlah FROM kelas WHERE diarsipkan_pada IS NULL AND is_demo = 0",
    );
    metrics.push({
      label: "Kelas",
      value: jumlah,
      description:
        jumlah === 0
          ? "Belum ada data kelas sekolah."
          : "Tidak termasuk data demo atau arsip.",
    });
  }

  if (user.izin.includes("ekstrakurikuler.baca")) {
    const jumlah = count(
      database,
      `SELECT COUNT(*) AS jumlah FROM ekstrakurikuler
       WHERE diarsipkan_pada IS NULL AND is_demo = 0`,
    );
    metrics.push({
      label: "Ekstrakurikuler",
      value: jumlah,
      description:
        jumlah === 0
          ? "Belum ada kegiatan ekstrakurikuler sekolah."
            : "Tidak termasuk data demo atau arsip.",
    });
  }

  if (user.izin.includes("spp.baca")) {
    const payments = database
      .prepare(
        `SELECT COALESCE(SUM(pembayaran_spp.nominal), 0) AS dibayar
         FROM pembayaran_spp
         JOIN tagihan_spp ON tagihan_spp.id = pembayaran_spp.tagihan_id
         WHERE pembayaran_spp.is_demo = 0 AND tagihan_spp.is_demo = 0
           AND substr(pembayaran_spp.tanggal, 1, 7) = strftime('%Y-%m', 'now')`,
      )
      .get();
    const unpaid = database
      .prepare(
        `SELECT COUNT(*) AS jumlah,
                COALESCE(SUM(CASE WHEN jatuh_tempo < date('now')
                                  THEN sisa ELSE 0 END), 0) AS tunggakan
         FROM (
           SELECT tagihan_spp.id, tagihan_spp.jatuh_tempo,
                  MAX(tagihan_spp.nominal - COALESCE(SUM(pembayaran_spp.nominal), 0), 0) AS sisa
           FROM tagihan_spp
           LEFT JOIN pembayaran_spp
             ON pembayaran_spp.tagihan_id = tagihan_spp.id
            AND pembayaran_spp.is_demo = 0
           WHERE tagihan_spp.is_demo = 0
             AND tagihan_spp.diarsipkan_pada IS NULL
           GROUP BY tagihan_spp.id
           HAVING sisa > 0
         )`,
      )
      .get();
    if (typeof payments?.dibayar !== "number" || typeof unpaid?.jumlah !== "number") {
      throw new Error("The SPP dashboard query returned invalid summary data.");
    }
    spp = {
      pembayaranBulanIni: payments.dibayar,
      tagihanBelumLunas: unpaid.jumlah,
      tunggakan: Number(unpaid.tunggakan ?? 0),
    };
  }

  if (user.izin.includes("spmb.baca")) {
    const applicants = database
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status IN ('diajukan', 'perlu_perbaikan',
                                         'terverifikasi', 'dalam_seleksi')
                         THEN 1 ELSE 0 END) AS diproses,
                SUM(CASE WHEN status IN ('diterima', 'registrasi_ulang')
                         THEN 1 ELSE 0 END) AS diterima
         FROM pendaftar WHERE is_demo = 0`,
      )
      .get();
    if (typeof applicants?.total !== "number") {
      throw new Error("The SPMB dashboard query returned an invalid count.");
    }
    metrics.push({
      label: "Pendaftar SPMB",
      value: applicants.total,
      description:
        applicants.total === 0
          ? "Belum ada pendaftaran SPMB sekolah."
          : `${Number(applicants.diproses ?? 0)} masih diproses; ${Number(applicants.diterima ?? 0)} diterima/registrasi ulang.`,
    });
  }

  if (user.izin.includes("akademik.baca")) {
    agenda = database
      .prepare(
        `SELECT id, judul, jenis, mulai_pada, selesai_pada
         FROM kalender_akademik
         WHERE is_demo = 0 AND diarsipkan_pada IS NULL
           AND selesai_pada >= date('now')
         ORDER BY mulai_pada, id
         LIMIT 5`,
      )
      .all()
      .map((row) => {
        if (
          typeof row.id !== "number" ||
          typeof row.judul !== "string" ||
          typeof row.jenis !== "string" ||
          typeof row.mulai_pada !== "string" ||
          typeof row.selesai_pada !== "string"
        ) {
          throw new Error("The dashboard agenda query returned an invalid record.");
        }
        return {
          id: row.id,
          judul: row.judul,
          jenis: row.jenis,
          mulaiPada: row.mulai_pada,
          selesaiPada: row.selesai_pada,
        };
      });
  }

  return { metrics, gender, agenda, spp };
}
