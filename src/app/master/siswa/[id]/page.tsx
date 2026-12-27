import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminShell } from "@/components/admin/admin-shell";
import {
  StudentDetailPanel,
  type StudentDetail,
} from "@/components/student/student-detail-panel";
import { Button } from "@/components/ui/button";
import { getDatabase } from "@/lib/db";
import { requirePagePermission } from "@/lib/page-auth";
import {
  listStudentClassHistory,
  listStudentGuardians,
} from "@/lib/student-relations";

type PageProps = {
  params: Promise<{ id: string }>;
};

export const instant = false;

function readOptions(rows: Record<string, unknown>[]) {
  return rows.flatMap((row) =>
    typeof row.id === "number" && typeof row.nama === "string"
      ? [{ id: row.id, nama: row.nama }]
      : [],
  );
}

export default async function StudentDetailPage({ params }: PageProps) {
  const pengguna = await requirePagePermission("siswa.baca");
  const studentId = Number((await params).id);
  if (!Number.isSafeInteger(studentId) || studentId < 1) {
    notFound();
  }

  const database = await getDatabase();
  const student = database
    .prepare(
      `SELECT nama, nis, nisn, status
       FROM siswa WHERE id = ?`,
    )
    .get(studentId);
  if (
    !student ||
    typeof student.nama !== "string" ||
    typeof student.nis !== "string" ||
    typeof student.status !== "string"
  ) {
    notFound();
  }

  const guardians = listStudentGuardians(database, studentId);
  const placements = listStudentClassHistory(database, studentId);
  const availableGuardians = readOptions(
    database
      .prepare(
        `SELECT id, nama FROM orang_tua
         WHERE diarsipkan_pada IS NULL
         ORDER BY nama COLLATE NOCASE`,
      )
      .all(),
  );
  const classes = readOptions(
    database
      .prepare(
        `SELECT id, nama FROM kelas
         WHERE diarsipkan_pada IS NULL
         ORDER BY tingkat, nama COLLATE NOCASE`,
      )
      .all(),
  );
  const schoolYears = readOptions(
    database
      .prepare(
        "SELECT id, nama FROM tahun_ajaran ORDER BY mulai_pada DESC",
      )
      .all(),
  );

  const detail: StudentDetail = {
    nama: student.nama,
    nis: student.nis,
    nisn: typeof student.nisn === "string" ? student.nisn : null,
    status: student.status,
    dapatMengubah: pengguna.izin.includes("siswa.ubah"),
    guardiansAwal: guardians,
    placementsAwal: placements,
    guardiansTersedia: availableGuardians,
    classes,
    schoolYears,
  };

  return (
    <AdminShell
      pengguna={pengguna}
      judul="Detail siswa"
      hrefAktif="/master/siswa"
    >
      <div className="mb-5">
        <Button asChild variant="outline" size="sm">
          <Link href="/master/siswa">
            <ArrowLeft aria-hidden="true" />
            Kembali ke data siswa
          </Link>
        </Button>
      </div>
      <StudentDetailPanel studentId={studentId} detail={detail} />
    </AdminShell>
  );
}
