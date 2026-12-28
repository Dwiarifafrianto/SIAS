import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AcademicPanel } from "@/components/academic/academic-panel";
import {
  getAcademicActor,
  getAcademicPageData,
  type AcademicModule,
} from "@/lib/academic";
import { getDatabase } from "@/lib/db";
import { requirePagePermission } from "@/lib/page-auth";

type PageProps = {
  params: Promise<{ modul: string }>;
};

const modules: readonly AcademicModule[] = [
  "kalender",
  "jadwal",
  "absensi",
  "nilai",
  "prestasi",
];

const titles: Record<AcademicModule, string> = {
  kalender: "Kalender akademik",
  jadwal: "Jadwal pelajaran",
  absensi: "Absensi siswa",
  nilai: "Nilai siswa",
  prestasi: "Prestasi siswa",
};

export const instant = false;

export default async function AcademicPage({ params }: PageProps) {
  const { modul } = await params;
  if (!modules.includes(modul as AcademicModule)) {
    notFound();
  }

  const academicModule = modul as AcademicModule;
  const pengguna = await requirePagePermission("akademik.baca");
  const database = await getDatabase();
  const data = getAcademicPageData(
    database,
    academicModule,
    getAcademicActor(database, pengguna.id),
  );

  return (
    <AdminShell
      pengguna={pengguna}
      judul={titles[academicModule]}
      hrefAktif="/akademik/kalender"
    >
      <AcademicPanel
        modul={academicModule}
        judul={titles[academicModule]}
        dataAwal={data}
        izin={pengguna.izin}
      />
    </AdminShell>
  );
}
