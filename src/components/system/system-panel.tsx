"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { RecentActivity } from "@/lib/activity";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type Backup = {
  id: number;
  nama_file: string;
  ukuran: number;
  dibuat_pada: string;
  dibuat_oleh: string | null;
  dipulihkan_pada: string | null;
  dipulihkan_oleh: string | null;
};

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

async function readResponse(response: Response) {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Respons server tidak dapat dibaca.");
  }
  const body = objectValue(payload);
  if (!response.ok) {
    throw new Error(
      typeof body?.pesan === "string"
        ? body.pesan
        : "Permintaan belum dapat diproses.",
    );
  }
  if (!body || !("data" in body)) {
    throw new Error("Format respons server tidak valid.");
  }
  return body.data;
}

function isBackup(value: unknown): value is Backup {
  const row = objectValue(value);
  return (
    row !== null &&
    typeof row.id === "number" &&
    typeof row.nama_file === "string" &&
    typeof row.ukuran === "number" &&
    typeof row.dibuat_pada === "string" &&
    (typeof row.dibuat_oleh === "string" || row.dibuat_oleh === null) &&
    (typeof row.dipulihkan_pada === "string" ||
      row.dipulihkan_pada === null) &&
    (typeof row.dipulihkan_oleh === "string" ||
      row.dipulihkan_oleh === null)
  );
}

function isActivity(value: unknown): value is RecentActivity {
  const row = objectValue(value);
  return (
    row !== null &&
    typeof row.id === "number" &&
    typeof row.aksi === "string" &&
    (typeof row.entitas === "string" || row.entitas === null) &&
    (typeof row.entitas_id === "number" || row.entitas_id === null) &&
    typeof row.dibuat_pada === "string" &&
    typeof row.aktor === "string"
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(1)} KB`;
  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

export function SystemPanel({
  backupAwal,
  aktivitasAwal,
  dapatMengubahBackup,
  dapatMelihatAktivitas,
}: {
  backupAwal: Backup[];
  aktivitasAwal: RecentActivity[];
  dapatMengubahBackup: boolean;
  dapatMelihatAktivitas: boolean;
}) {
  const router = useRouter();
  const [backups, setBackups] = useState(backupAwal);
  const [activities, setActivities] = useState<RecentActivity[]>(aktivitasAwal);
  const [loading, setLoading] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const backupResponse = await fetch("/api/backup", {
        cache: "no-store",
      });
      const backupData = objectValue(await readResponse(backupResponse));
      if (!Array.isArray(backupData?.items) || !backupData.items.every(isBackup)) {
        throw new Error("Daftar backup dari server tidak valid.");
      }
      setBackups(backupData.items);

      if (dapatMelihatAktivitas) {
        const activityResponse = await fetch("/api/aktivitas", {
          cache: "no-store",
        });
        const activityData = objectValue(await readResponse(activityResponse));
        if (
          !Array.isArray(activityData?.items) ||
          !activityData.items.every(isActivity)
        ) {
          throw new Error("Riwayat aktivitas dari server tidak valid.");
        }
        setActivities(activityData.items);
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Data sistem belum dapat dimuat.",
      );
    } finally {
      setLoading(false);
    }
  }, [dapatMelihatAktivitas]);

  async function createBackup() {
    setCreatingBackup(true);
    try {
      const response = await fetch("/api/backup", { method: "POST" });
      await readResponse(response);
      toast.success("Backup database berhasil dibuat.");
      await loadData();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Backup belum dapat dibuat.",
      );
    } finally {
      setCreatingBackup(false);
    }
  }

  async function restoreBackup(backup: Backup) {
    const confirmed = window.confirm(
      `Pulihkan database dari ${backup.nama_file}?\n\nSemua perubahan database setelah waktu backup ini akan digantikan. Berkas unggahan tidak diubah. Pastikan data terbaru sudah dicadangkan.`,
    );
    if (!confirmed) return;

    setRestoringId(backup.id);
    try {
      const response = await fetch("/api/backup", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: backup.id, konfirmasi: true }),
      });
      await readResponse(response);
      toast.success("Database dipulihkan. Silakan masuk kembali.");
      window.setTimeout(() => router.replace("/login"), 1200);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Database belum dapat dipulihkan.",
      );
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Backup database</CardTitle>
          <CardDescription>
            Backup disimpan secara privat di data/private/backups. Backup lama
            tidak dihapus otomatis; pantau kapasitas penyimpanan dan salin
            backup penting ke lokasi terpisah.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {dapatMengubahBackup ? (
            <Button
              type="button"
              onClick={() => void createBackup()}
              disabled={creatingBackup || loading}
            >
              {creatingBackup ? "Membuat backup..." : "Buat backup sekarang"}
            </Button>
          ) : null}

          {loading ? (
            <p className="text-sm text-muted-foreground">Memuat riwayat backup...</p>
          ) : backups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada file backup. Buat backup pertama untuk menyiapkan titik
              pemulihan.
            </p>
          ) : (
            <div className="max-h-[32rem] overflow-auto rounded-lg border">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Waktu backup</th>
                    <th className="px-3 py-2 font-medium">Ukuran</th>
                    <th className="px-3 py-2 font-medium">Dibuat oleh</th>
                    <th className="px-3 py-2 font-medium">Pemulihan</th>
                    {dapatMengubahBackup ? (
                      <th className="px-3 py-2 font-medium">Tindakan</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {backups.map((backup) => (
                    <tr key={backup.id} className="border-t align-top">
                      <td className="px-3 py-3">
                        <p>{formatDate(backup.dibuat_pada)}</p>
                        <code className="break-all text-xs text-muted-foreground">
                          {backup.nama_file}
                        </code>
                      </td>
                      <td className="px-3 py-3">{formatSize(backup.ukuran)}</td>
                      <td className="px-3 py-3">
                        {backup.dibuat_oleh ?? "Tidak tercatat"}
                      </td>
                      <td className="px-3 py-3">
                        {backup.dipulihkan_pada
                          ? `${formatDate(backup.dipulihkan_pada)}${
                              backup.dipulihkan_oleh
                                ? ` oleh ${backup.dipulihkan_oleh}`
                                : ""
                            }`
                          : "Belum pernah"}
                      </td>
                      {dapatMengubahBackup ? (
                        <td className="px-3 py-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={restoringId !== null || loading}
                            onClick={() => void restoreBackup(backup)}
                          >
                            {restoringId === backup.id
                              ? "Memulihkan..."
                              : "Pulihkan"}
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {dapatMelihatAktivitas ? (
        <Card>
          <CardHeader>
            <CardTitle>Aktivitas terbaru</CardTitle>
            <CardDescription>
              Menampilkan hingga 100 aktivitas terakhir. Password dan token
              sesi tidak dicatat.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">
                Memuat riwayat aktivitas...
              </p>
            ) : activities.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada aktivitas yang tercatat.
              </p>
            ) : (
              <div className="max-h-[28rem] overflow-auto rounded-lg border">
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <thead className="sticky top-0 bg-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">Waktu</th>
                      <th className="px-3 py-2 font-medium">Pengguna</th>
                      <th className="px-3 py-2 font-medium">Aktivitas</th>
                      <th className="px-3 py-2 font-medium">Data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activities.map((activity) => (
                      <tr key={activity.id} className="border-t">
                        <td className="whitespace-nowrap px-3 py-2">
                          {formatDate(activity.dibuat_pada)}
                        </td>
                        <td className="px-3 py-2">{activity.aktor}</td>
                        <td className="px-3 py-2">{activity.aksi}</td>
                        <td className="px-3 py-2">
                          {activity.entitas
                            ? `${activity.entitas}${
                                activity.entitas_id
                                  ? ` #${activity.entitas_id}`
                                  : ""
                              }`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
