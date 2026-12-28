import "server-only";

import type { DatabaseSync } from "node:sqlite";

export type SppFrequency = "bulanan" | "semester" | "tahunan" | "sekali";
export type SppPaymentMethod = "tunai" | "transfer" | "lainnya";

export type SppPayment = {
  id: number;
  tanggal: string;
  nominal: number;
  metode: SppPaymentMethod;
  referensi: string | null;
  catatan: string | null;
  isDemo: number;
};

export type SppBill = {
  id: number;
  jenisTagihanId: number;
  namaJenis: string;
  frekuensi: SppFrequency;
  siswaId: number;
  nis: string;
  siswa: string;
  periode: string;
  jatuhTempo: string;
  nominal: number;
  jumlahDibayar: number;
  sisa: number;
  status: "lunas" | "belum_lunas";
  isDemo: number;
  diarsipkanPada: string | null;
  pembayaran: SppPayment[];
};

export class SppError extends Error {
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
    throw new SppError(`${label} wajib diisi.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximum) {
    throw new SppError(`${label} maksimal ${maximum} karakter.`, 400);
  }
  return normalized;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
  label: string,
  maximum = 500,
) {
  const value = body[key];
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new SppError(`${label} tidak valid.`, 400);
  }
  const normalized = value.trim();
  if (normalized.length > maximum) {
    throw new SppError(`${label} maksimal ${maximum} karakter.`, 400);
  }
  return normalized || null;
}

function positiveId(value: unknown, label: string) {
  const id = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new SppError(`${label} tidak valid.`, 400);
  }
  return id;
}

function positiveAmount(value: unknown, label: string) {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    throw new SppError(`${label} harus berupa jumlah rupiah bulat di atas nol.`, 400);
  }
  return amount;
}

function dateValue(value: unknown, label: string) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) ||
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value
  ) {
    throw new SppError(`${label} harus berupa tanggal yang valid.`, 400);
  }
  return value;
}

function frequencyValue(value: unknown): SppFrequency {
  if (
    value !== "bulanan" &&
    value !== "semester" &&
    value !== "tahunan" &&
    value !== "sekali"
  ) {
    throw new SppError("Frekuensi tagihan tidak valid.", 400);
  }
  return value;
}

function periodValue(value: unknown, frequency: SppFrequency) {
  if (typeof value !== "string") {
    throw new SppError("Periode tagihan wajib diisi.", 400);
  }
  const period = value.trim();
  const patterns: Record<SppFrequency, RegExp> = {
    bulanan: /^\d{4}-(0[1-9]|1[0-2])$/,
    semester: /^\d{4}-S[12]$/,
    tahunan: /^\d{4}$/,
    sekali: /^sekali$/,
  };
  if (!patterns[frequency].test(period)) {
    throw new SppError(
      frequency === "bulanan"
        ? "Periode bulanan harus menggunakan format YYYY-MM."
        : frequency === "semester"
          ? "Periode semester harus menggunakan format YYYY-S1 atau YYYY-S2."
          : frequency === "tahunan"
            ? "Periode tahunan harus menggunakan format YYYY."
            : "Periode tagihan sekali harus berisi kata sekali.",
      400,
    );
  }
  return period;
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

function feeFields(body: Record<string, unknown>) {
  const nama = requiredText(body, "nama", "Nama jenis tagihan");
  const frekuensi = frequencyValue(body.frekuensi);
  const nominal = positiveAmount(body.nominal, "Nominal tagihan");
  const aktif = body.aktif === undefined ? true : body.aktif === true;
  if (body.aktif !== undefined && typeof body.aktif !== "boolean") {
    throw new SppError("Status jenis tagihan tidak valid.", 400);
  }
  return {
    nama,
    frekuensi,
    nominal,
    aktif,
    keterangan: optionalText(body, "keterangan", "Keterangan", 1000) ?? "",
  };
}

export function getSppData(database: DatabaseSync, includeArchived = false) {
  const feeTypes = database
    .prepare(
      `SELECT id, nama, keterangan, frekuensi, nominal, aktif,
              is_demo, diarsipkan_pada
       FROM jenis_tagihan_spp
       WHERE (? = 1 OR diarsipkan_pada IS NULL)
       ORDER BY nama COLLATE NOCASE`,
    )
    .all(includeArchived ? 1 : 0)
    .map((row) => ({
      id: Number(row.id),
      nama: String(row.nama),
      keterangan: String(row.keterangan),
      frekuensi: String(row.frekuensi) as SppFrequency,
      nominal: Number(row.nominal),
      aktif: Number(row.aktif) === 1,
      isDemo: Number(row.is_demo),
      diarsipkanPada:
        typeof row.diarsipkan_pada === "string" ? row.diarsipkan_pada : null,
    }));
  const bills = database
    .prepare(
      `SELECT tagihan_spp.id, tagihan_spp.jenis_tagihan_id,
              tagihan_spp.nama_jenis, tagihan_spp.frekuensi,
              tagihan_spp.siswa_id, siswa.nis, siswa.nama AS siswa,
              tagihan_spp.periode, tagihan_spp.jatuh_tempo,
              tagihan_spp.nominal, tagihan_spp.is_demo,
              tagihan_spp.diarsipkan_pada,
              COALESCE(SUM(pembayaran_spp.nominal), 0) AS jumlah_dibayar
       FROM tagihan_spp
       JOIN siswa ON siswa.id = tagihan_spp.siswa_id
       LEFT JOIN pembayaran_spp
         ON pembayaran_spp.tagihan_id = tagihan_spp.id
        AND (tagihan_spp.is_demo = 1 OR pembayaran_spp.is_demo = 0)
       WHERE (? = 1 OR tagihan_spp.diarsipkan_pada IS NULL)
       GROUP BY tagihan_spp.id
       ORDER BY tagihan_spp.jatuh_tempo DESC, tagihan_spp.id DESC
       LIMIT 5000`,
    )
    .all(includeArchived ? 1 : 0)
    .map((row) => {
      const nominal = Number(row.nominal);
      const jumlahDibayar = Number(row.jumlah_dibayar);
      return {
        id: Number(row.id),
        jenisTagihanId: Number(row.jenis_tagihan_id),
        namaJenis: String(row.nama_jenis),
        frekuensi: String(row.frekuensi) as SppFrequency,
        siswaId: Number(row.siswa_id),
        nis: String(row.nis),
        siswa: String(row.siswa),
        periode: String(row.periode),
        jatuhTempo: String(row.jatuh_tempo),
        nominal,
        jumlahDibayar,
        sisa: Math.max(0, nominal - jumlahDibayar),
        status: (jumlahDibayar >= nominal ? "lunas" : "belum_lunas") as
          | "lunas"
          | "belum_lunas",
        isDemo: Number(row.is_demo),
        diarsipkanPada:
          typeof row.diarsipkan_pada === "string" ? row.diarsipkan_pada : null,
        pembayaran: [] as SppPayment[],
      };
    }) as SppBill[];

  if (bills.length) {
    const payments = database
      .prepare(
        `SELECT pembayaran_spp.id, pembayaran_spp.tagihan_id,
                pembayaran_spp.tanggal, pembayaran_spp.nominal,
                pembayaran_spp.metode, pembayaran_spp.referensi,
                pembayaran_spp.catatan, pembayaran_spp.is_demo
         FROM pembayaran_spp
         JOIN tagihan_spp ON tagihan_spp.id = pembayaran_spp.tagihan_id
         WHERE pembayaran_spp.tagihan_id IN (${bills.map(() => "?").join(", ")})
           AND (tagihan_spp.is_demo = 1 OR pembayaran_spp.is_demo = 0)
         ORDER BY pembayaran_spp.tanggal DESC, pembayaran_spp.id DESC`,
      )
      .all(...bills.map((bill) => bill.id));
    const billsById = new Map(bills.map((bill) => [bill.id, bill]));
    for (const payment of payments) {
      billsById.get(Number(payment.tagihan_id))?.pembayaran.push({
        id: Number(payment.id),
        tanggal: String(payment.tanggal),
        nominal: Number(payment.nominal),
        metode: String(payment.metode) as SppPaymentMethod,
        referensi:
          typeof payment.referensi === "string" ? payment.referensi : null,
        catatan: typeof payment.catatan === "string" ? payment.catatan : null,
        isDemo: Number(payment.is_demo),
      });
    }
  }

  return {
    jenisTagihan: feeTypes,
    tagihan: bills,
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

export function createSppFeeType(
  database: DatabaseSync,
  body: Record<string, unknown>,
  actorId: number,
) {
  const fields = feeFields(body);
  try {
    const result = database
      .prepare(
        `INSERT INTO jenis_tagihan_spp
           (nama, keterangan, frekuensi, nominal, aktif, dibuat_oleh)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        fields.nama,
        fields.keterangan,
        fields.frekuensi,
        fields.nominal,
        fields.aktif ? 1 : 0,
        actorId,
      );
    return Number(result.lastInsertRowid);
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      throw new SppError("Nama jenis tagihan sudah digunakan.", 409);
    }
    throw error;
  }
}

export function createSppBill(
  database: DatabaseSync,
  body: Record<string, unknown>,
  actorId: number,
) {
  const feeTypeId = positiveId(body.jenis_tagihan_id, "Jenis tagihan");
  const studentId = positiveId(body.siswa_id, "Siswa");
  const feeType = database
    .prepare(
      `SELECT id, nama, frekuensi, nominal FROM jenis_tagihan_spp
       WHERE id = ? AND aktif = 1 AND is_demo = 0
         AND diarsipkan_pada IS NULL`,
    )
    .get(feeTypeId);
  if (!feeType) {
    throw new SppError("Jenis tagihan tidak ditemukan atau tidak aktif.", 404);
  }
  const student = database
    .prepare(
      `SELECT id FROM siswa WHERE id = ? AND status = 'aktif'
       AND diarsipkan_pada IS NULL AND is_demo = 0`,
    )
    .get(studentId);
  if (!student) {
    throw new SppError("Siswa tidak ditemukan atau tidak aktif.", 404);
  }
  const frekuensi = String(feeType.frekuensi) as SppFrequency;
  const periode = periodValue(body.periode, frekuensi);
  const jatuhTempo = dateValue(body.jatuh_tempo, "Tanggal jatuh tempo");
  try {
    const result = database
      .prepare(
        `INSERT INTO tagihan_spp
           (jenis_tagihan_id, nama_jenis, frekuensi, siswa_id, periode,
            jatuh_tempo, nominal, dibuat_oleh)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        feeTypeId,
        feeType.nama,
        frekuensi,
        studentId,
        periode,
        jatuhTempo,
        Number(feeType.nominal),
        actorId,
      );
    return Number(result.lastInsertRowid);
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      throw new SppError("Tagihan dengan jenis dan periode tersebut sudah ada.", 409);
    }
    throw error;
  }
}

export function createSppPayment(
  database: DatabaseSync,
  body: Record<string, unknown>,
  actorId: number,
) {
  const billId = positiveId(body.tagihan_id, "Tagihan");
  const tanggal = dateValue(body.tanggal, "Tanggal pembayaran");
  const nominal = positiveAmount(body.nominal, "Nominal pembayaran");
  const metode = body.metode;
  if (metode !== "tunai" && metode !== "transfer" && metode !== "lainnya") {
    throw new SppError("Metode pembayaran tidak valid.", 400);
  }
  const referensi = optionalText(body, "referensi", "Referensi", 150);
  const catatan = optionalText(body, "catatan", "Catatan", 500);

  return transaction(database, () => {
    const bill = database
      .prepare(
        `SELECT id, nominal, is_demo, diarsipkan_pada
         FROM tagihan_spp WHERE id = ?`,
      )
      .get(billId);
    if (!bill || bill.diarsipkan_pada !== null) {
      throw new SppError("Tagihan tidak ditemukan atau telah diarsipkan.", 404);
    }
    if (bill.is_demo === 1) {
      throw new SppError("Tagihan demo tidak dapat menerima pembayaran.", 409);
    }
    const paid = database
      .prepare(
        "SELECT COALESCE(SUM(nominal), 0) AS jumlah FROM pembayaran_spp WHERE tagihan_id = ?",
      )
      .get(billId);
    const balance = Number(bill.nominal) - Number(paid?.jumlah ?? 0);
    if (balance <= 0) {
      throw new SppError("Tagihan sudah lunas.", 409);
    }
    if (nominal > balance) {
      throw new SppError(
        `Pembayaran melebihi sisa tagihan sebesar Rp${balance.toLocaleString("id-ID")}.`,
        409,
      );
    }
    const result = database
      .prepare(
        `INSERT INTO pembayaran_spp
           (tagihan_id, tanggal, nominal, metode, referensi, catatan, dicatat_oleh)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        billId,
        tanggal,
        nominal,
        metode,
        referensi,
        catatan,
        actorId,
      );
    return Number(result.lastInsertRowid);
  });
}

export function updateSppRecord(
  database: DatabaseSync,
  body: Record<string, unknown>,
) {
  const id = positiveId(body.id, "ID data");
  const action = body.aksi;
  if (action === "pulihkan_tagihan") {
    const result = database
      .prepare(
        `UPDATE tagihan_spp
         SET diarsipkan_pada = NULL,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND is_demo = 0 AND diarsipkan_pada IS NOT NULL`,
      )
      .run(id);
    if (Number(result.changes) === 0) {
      throw new SppError("Tagihan tidak ditemukan atau tidak dapat dipulihkan.", 404);
    }
    return id;
  }
  if (action === "arsipkan_tagihan") {
    const result = database
      .prepare(
        `UPDATE tagihan_spp
         SET diarsipkan_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND is_demo = 0 AND diarsipkan_pada IS NULL`,
      )
      .run(id);
    if (Number(result.changes) === 0) {
      throw new SppError("Tagihan tidak ditemukan atau tidak dapat diarsipkan.", 404);
    }
    return id;
  }

  const current = database
    .prepare(
      `SELECT is_demo, diarsipkan_pada, frekuensi
       FROM jenis_tagihan_spp WHERE id = ?`,
    )
    .get(id);
  if (!current) {
    throw new SppError("Jenis tagihan tidak ditemukan.", 404);
  }
  if (current.is_demo === 1) {
    throw new SppError("Data demo tidak dapat diubah.", 409);
  }
  if (action === "pulihkan_jenis") {
    const result = database
      .prepare(
        `UPDATE jenis_tagihan_spp
         SET diarsipkan_pada = NULL,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND diarsipkan_pada IS NOT NULL`,
      )
      .run(id);
    if (Number(result.changes) === 0) {
      throw new SppError("Jenis tagihan tidak ditemukan atau tidak dapat dipulihkan.", 404);
    }
    return id;
  }
  if (current.diarsipkan_pada !== null) {
    throw new SppError("Jenis tagihan telah diarsipkan.", 404);
  }
  if (action === "arsipkan_jenis") {
    database
      .prepare(
        `UPDATE jenis_tagihan_spp
         SET aktif = 0,
             diarsipkan_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(id);
    return id;
  }

  const fields = feeFields(body);
  const hasInvoices = database
    .prepare("SELECT id FROM tagihan_spp WHERE jenis_tagihan_id = ? LIMIT 1")
    .get(id);
  if (hasInvoices && current.frekuensi !== fields.frekuensi) {
    throw new SppError(
      "Frekuensi tidak dapat diubah karena jenis tagihan sudah digunakan.",
      409,
    );
  }
  try {
    database
      .prepare(
        `UPDATE jenis_tagihan_spp
         SET nama = ?, keterangan = ?, frekuensi = ?, nominal = ?, aktif = ?,
             diperbarui_pada = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .run(
        fields.nama,
        fields.keterangan,
        fields.frekuensi,
        fields.nominal,
        fields.aktif ? 1 : 0,
        id,
      );
    return id;
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      throw new SppError("Nama jenis tagihan sudah digunakan.", 409);
    }
    throw error;
  }
}
