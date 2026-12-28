import { AdminShell } from "@/components/admin/admin-shell";
import { SppPanel } from "@/components/tuition/spp-panel";
import { getDatabase } from "@/lib/db";
import { getSppData } from "@/lib/tuition";
import { requirePagePermission } from "@/lib/page-auth";

export const instant = false;

export default async function SppPage() {
  const user = await requirePagePermission("spp.baca");
  const database = await getDatabase();
  const data = getSppData(database);

  return (
    <AdminShell pengguna={user} judul="SPP" hrefAktif="/spp">
      <SppPanel
        dataAwal={data}
        dapatMengubah={user.izin.includes("spp.ubah")}
        dapatMencatatPembayaran={user.izin.includes("spp.bayar")}
      />
    </AdminShell>
  );
}
