import "server-only";

import type { DatabaseSync } from "node:sqlite";

export type RecentActivity = {
  id: number;
  aksi: string;
  entitas: string | null;
  entitas_id: number | null;
  dibuat_pada: string;
  aktor: string;
};

export function recordActivity(
  database: DatabaseSync,
  userId: number | null,
  action: string,
  entity?: string,
  entityId?: number,
  actorName?: string,
) {
  database
    .prepare(
      `INSERT INTO aktivitas
         (pengguna_id, nama_pengguna, aksi, entitas, entitas_id)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(userId, actorName ?? null, action, entity ?? null, entityId ?? null);
}

export function listRecentActivities(database: DatabaseSync) {
  const rows = database
    .prepare(
      `SELECT aktivitas.id, aktivitas.aksi, aktivitas.entitas,
              aktivitas.entitas_id, aktivitas.dibuat_pada,
              COALESCE(
                aktivitas.nama_pengguna,
                pengguna.nama,
                CASE
                  WHEN aktivitas.pengguna_id IS NULL THEN 'Publik atau sistem'
                  ELSE 'Pengguna tidak ditemukan'
                END
              ) AS aktor
       FROM aktivitas
       LEFT JOIN pengguna ON pengguna.id = aktivitas.pengguna_id
       ORDER BY aktivitas.id DESC
       LIMIT 100`,
    )
    .all();

  return rows.map((row): RecentActivity => {
    if (
      typeof row.id !== "number" ||
      typeof row.aksi !== "string" ||
      (row.entitas !== null && typeof row.entitas !== "string") ||
      (row.entitas_id !== null && typeof row.entitas_id !== "number") ||
      typeof row.dibuat_pada !== "string" ||
      typeof row.aktor !== "string"
    ) {
      throw new Error("Riwayat aktivitas memiliki format yang tidak valid.");
    }

    return {
      id: row.id,
      aksi: row.aksi,
      entitas: row.entitas,
      entitas_id: row.entitas_id,
      dibuat_pada: row.dibuat_pada,
      aktor: row.aktor,
    };
  });
}
