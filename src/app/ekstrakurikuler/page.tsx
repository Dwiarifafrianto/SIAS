import { AdminShell } from "@/components/admin/admin-shell";
import { ExtracurricularPanel } from "@/components/activities/extracurricular-panel";
import { getDatabase } from "@/lib/db";
import { getExtracurricularData } from "@/lib/extracurricular";
import { requirePagePermission } from "@/lib/page-auth";

export const instant = false;

export default async function ExtracurricularPage() {
  const user = await requirePagePermission("ekstrakurikuler.baca");
  const database = await getDatabase();
  const data = getExtracurricularData(database);

  return (
    <AdminShell
      pengguna={user}
      judul="Ekstrakurikuler"
      hrefAktif="/ekstrakurikuler"
    >
      <ExtracurricularPanel
        dataAwal={data}
        dapatMengubah={user.izin.includes("ekstrakurikuler.ubah")}
      />
    </AdminShell>
  );
}
