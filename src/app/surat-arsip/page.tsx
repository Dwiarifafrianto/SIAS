import { AdminShell } from "@/components/admin/admin-shell";
import { AdministrativeArchivePanel } from "@/components/archive/administrative-archive-panel";
import { getAdministrativeArchive } from "@/lib/administrative-archive";
import { getDatabase } from "@/lib/db";
import { requirePagePermission } from "@/lib/page-auth";

export const instant = false;

export default async function AdministrativeArchivePage() {
  const user = await requirePagePermission("surat_arsip.baca");
  const database = await getDatabase();
  const documents = getAdministrativeArchive(database);

  return (
    <AdminShell pengguna={user} judul="Surat & arsip" hrefAktif="/surat-arsip">
      <AdministrativeArchivePanel
        dataAwal={documents}
        dapatMengubah={user.izin.includes("surat_arsip.ubah")}
      />
    </AdminShell>
  );
}
