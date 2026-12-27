import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { MasterDataPanel } from "@/components/master/master-data-panel";
import {
  getMasterDefinition,
  isMasterModule,
} from "@/lib/master-definitions";
import { getDatabase } from "@/lib/db";
import { requirePagePermission } from "@/lib/page-auth";
import { getMasterOptions, listMasterRecords } from "@/lib/master-data";

type PageProps = {
  params: Promise<{ modul: string }>;
};

export const instant = false;

export default async function MasterPage({ params }: PageProps) {
  const { modul } = await params;
  if (!isMasterModule(modul)) {
    notFound();
  }

  const definisiAwal = getMasterDefinition(modul);
  const pengguna = await requirePagePermission(definisiAwal.izinBaca);
  const database = await getDatabase();
  const definisi = getMasterDefinition(modul, getMasterOptions(database, modul));
  const data = listMasterRecords(database, modul);

  return (
    <AdminShell
      pengguna={pengguna}
      judul={definisi.judul}
      hrefAktif={`/master/${modul}`}
    >
      <MasterDataPanel
        definisi={definisi}
        dataAwal={data}
        dapatMengubah={pengguna.izin.includes(definisi.izinUbah)}
      />
    </AdminShell>
  );
}
