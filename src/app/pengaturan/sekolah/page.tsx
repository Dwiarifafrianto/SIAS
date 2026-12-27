import { AdminShell } from "@/components/admin/admin-shell";
import {
  SchoolProfileForm,
  type SchoolProfile,
} from "@/components/school/school-profile-form";
import { getDatabase } from "@/lib/db";
import { requirePagePermission } from "@/lib/page-auth";

export const instant = false;

export default async function SchoolProfilePage() {
  const pengguna = await requirePagePermission("sekolah.baca");
  const database = await getDatabase();
  const row = database
    .prepare("SELECT nama, npsn, alamat, kontak, email, logo FROM sekolah WHERE id = 1")
    .get();

  if (!row || typeof row.nama !== "string") {
    throw new Error("Profil sekolah belum tersedia.");
  }

  const profil: SchoolProfile = {
    nama: row.nama,
    npsn: typeof row.npsn === "string" ? row.npsn : null,
    alamat: typeof row.alamat === "string" ? row.alamat : null,
    kontak: typeof row.kontak === "string" ? row.kontak : null,
    email: typeof row.email === "string" ? row.email : null,
    logo: typeof row.logo === "string" ? row.logo : null,
  };

  return (
    <AdminShell
      pengguna={pengguna}
      judul="Profil sekolah"
      hrefAktif="/pengaturan/sekolah"
    >
      <SchoolProfileForm
        profilAwal={profil}
        dapatMengubah={pengguna.izin.includes("sekolah.ubah")}
      />
    </AdminShell>
  );
}
