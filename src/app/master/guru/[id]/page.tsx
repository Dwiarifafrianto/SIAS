import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminShell } from "@/components/admin/admin-shell";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getDatabase } from "@/lib/db";
import { requirePagePermission } from "@/lib/page-auth";

type PageProps = {
  params: Promise<{ id: string }>;
};

export const instant = false;

export default async function TeacherDetailPage({ params }: PageProps) {
  const pengguna = await requirePagePermission("guru.baca");
  const teacherId = Number((await params).id);
  if (!Number.isSafeInteger(teacherId) || teacherId < 1) {
    notFound();
  }

  const database = await getDatabase();
  const row = database
    .prepare(
      `SELECT guru.id, guru.nama, guru.nip, guru.email, guru.telepon,
              guru.alamat, guru.status, guru.diarsipkan_pada,
              jabatan.nama AS nama_jabatan,
              COALESCE(GROUP_CONCAT(DISTINCT mata_pelajaran.nama), '') AS mata_pelajaran
       FROM guru
       LEFT JOIN jabatan ON jabatan.id = guru.jabatan_id
       LEFT JOIN guru_mata_pelajaran ON guru_mata_pelajaran.guru_id = guru.id
       LEFT JOIN mata_pelajaran
         ON mata_pelajaran.id = guru_mata_pelajaran.mata_pelajaran_id
       WHERE guru.id = ?
       GROUP BY guru.id`,
    )
    .get(teacherId);

  if (!row || typeof row.nama !== "string") {
    notFound();
  }

  const mataPelajaran =
    typeof row.mata_pelajaran === "string" && row.mata_pelajaran
      ? row.mata_pelajaran.split(",")
      : [];

  return (
    <AdminShell
      pengguna={pengguna}
      judul="Detail guru/pegawai"
      hrefAktif="/master/guru"
    >
      <div className="mb-5">
        <Button asChild variant="outline" size="sm">
          <Link href="/master/guru">
            <ArrowLeft aria-hidden="true" />
            Kembali ke data guru/pegawai
          </Link>
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{row.nama}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {row.diarsipkan_pada ? "Diarsipkan" : "Data guru/pegawai"}
          </p>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-sm text-muted-foreground">NIP</p>
            <p className="font-medium">
              {typeof row.nip === "string" ? row.nip : "—"}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Jabatan</p>
            <p className="font-medium">
              {typeof row.nama_jabatan === "string" ? row.nama_jabatan : "—"}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Status kepegawaian</p>
            <p className="font-medium">
              {row.status === "aktif" ? "Aktif" : "Nonaktif"}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Email</p>
            <p className="font-medium">
              {typeof row.email === "string" ? row.email : "—"}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Nomor telepon</p>
            <p className="font-medium">
              {typeof row.telepon === "string" ? row.telepon : "—"}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Alamat</p>
            <p className="font-medium">
              {typeof row.alamat === "string" ? row.alamat : "—"}
            </p>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <p className="text-sm text-muted-foreground">Mata pelajaran</p>
            <p className="font-medium">
              {mataPelajaran.length ? mataPelajaran.join(", ") : "Belum ada"}
            </p>
          </div>
        </CardContent>
      </Card>
    </AdminShell>
  );
}
