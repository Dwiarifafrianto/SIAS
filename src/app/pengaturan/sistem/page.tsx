import { AdminShell } from "@/components/admin/admin-shell";
import { SystemPanel } from "@/components/system/system-panel";
import { listRecentActivities } from "@/lib/activity";
import { getDatabase } from "@/lib/db";
import { requirePagePermission } from "@/lib/page-auth";
import { listDatabaseBackups } from "@/lib/system-backups";

export const instant = false;

export default async function SystemPage() {
  const user = await requirePagePermission("backup.baca");
  const database = await getDatabase();
  const backups = await listDatabaseBackups();
  const activities = user.izin.includes("aktivitas.baca")
    ? listRecentActivities(database)
    : [];

  return (
    <AdminShell
      pengguna={user}
      judul="Sistem & backup"
      hrefAktif="/pengaturan/sistem"
    >
      <SystemPanel
        backupAwal={backups}
        aktivitasAwal={activities}
        dapatMengubahBackup={user.izin.includes("backup.ubah")}
        dapatMelihatAktivitas={user.izin.includes("aktivitas.baca")}
      />
    </AdminShell>
  );
}
