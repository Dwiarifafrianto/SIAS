import { AdminShell } from "@/components/admin/admin-shell";
import { SpmbAdminPanel } from "@/components/spmb/spmb-admin-panel";
import { getDatabase } from "@/lib/db";
import { listSpmbAdminData } from "@/lib/spmb";
import { requirePagePermission } from "@/lib/page-auth";

export const instant = false;

type SchoolYear = { id: number; nama: string };
type SchoolClass = { id: number; nama: string; tingkat: number };

export default async function SpmbAdminPage() {
  const user = await requirePagePermission("spmb.baca");
  const database = await getDatabase();
  const initialData = listSpmbAdminData(database);
  const schoolYears: SchoolYear[] = database
    .prepare("SELECT id, nama FROM tahun_ajaran ORDER BY mulai_pada DESC")
    .all()
    .map((row) => {
      if (typeof row.id !== "number" || typeof row.nama !== "string") {
        throw new Error("The academic-year record has an invalid shape.");
      }
      return { id: row.id, nama: row.nama };
    });
  const classes: SchoolClass[] = database
    .prepare(
      `SELECT id, nama, tingkat FROM kelas
       WHERE diarsipkan_pada IS NULL ORDER BY tingkat, nama`,
    )
    .all()
    .map((row) => {
      if (
        typeof row.id !== "number" ||
        typeof row.nama !== "string" ||
        typeof row.tingkat !== "number"
      ) {
        throw new Error("The class record has an invalid shape.");
      }
      return { id: row.id, nama: row.nama, tingkat: row.tingkat };
    });

  return (
    <AdminShell pengguna={user} judul="SPMB" hrefAktif="/spmb/admin">
      <SpmbAdminPanel
        gelombang={initialData.gelombang}
        pendaftar={initialData.pendaftar}
        tahunAjaran={schoolYears}
        kelas={classes}
        izin={{
          ubah: user.izin.includes("spmb.ubah"),
          verifikasi: user.izin.includes("spmb.verifikasi"),
          seleksi: user.izin.includes("spmb.seleksi"),
        }}
      />
    </AdminShell>
  );
}
