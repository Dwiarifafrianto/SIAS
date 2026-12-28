import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { GraduationCap, SearchCheck } from "lucide-react";
import { SpmbRegistrationForm } from "@/components/spmb/spmb-registration-form";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getDatabase } from "@/lib/db";
import { getPublicSpmbInfo } from "@/lib/spmb";

export const instant = false;

const tanggal = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long",
  timeZone: "UTC",
});

export default function SpmbPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-10 sm:px-6 lg:py-16">
          <p className="text-sm text-muted-foreground">
            Memuat informasi pendaftaran...
          </p>
        </main>
      }
    >
      <SpmbPageContent />
    </Suspense>
  );
}

async function SpmbPageContent() {
  await connection();
  const database = await getDatabase();
  const info = getPublicSpmbInfo(database);

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl space-y-6 px-4 py-10 sm:px-6 lg:py-16">
      <header className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <GraduationCap aria-hidden="true" className="size-6" />
          </span>
          <div>
            <p className="text-sm text-muted-foreground">
              Penerimaan Murid Baru
            </p>
            <h1 className="text-xl font-semibold">{info.sekolah}</h1>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link href="/spmb/hasil">
            <SearchCheck aria-hidden="true" />
            Periksa hasil pendaftaran
          </Link>
        </Button>
      </header>

      {info.gelombang ? (
        <Card>
          <CardHeader>
            <CardTitle>{info.gelombang.nama}</CardTitle>
            <p className="text-sm text-muted-foreground">
              Tahun ajaran {info.gelombang.tahunAjaran}
            </p>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              Periode pendaftaran:{" "}
              <strong>
                {tanggal.format(
                  new Date(`${info.gelombang.mulaiPendaftaran}T00:00:00Z`),
                )}
              </strong>{" "}
              sampai{" "}
              <strong>
                {tanggal.format(
                  new Date(`${info.gelombang.akhirPendaftaran}T00:00:00Z`),
                )}
              </strong>
            </p>
            <p>{info.pesan}</p>
            {info.gelombang.informasi ? (
              <p className="whitespace-pre-wrap text-muted-foreground">
                {info.gelombang.informasi}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-6 text-sm text-muted-foreground">
            {info.pesan}
          </CardContent>
        </Card>
      )}

      {info.pendaftaranDibuka ? (
        <SpmbRegistrationForm />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Pendaftaran belum tersedia</CardTitle>
            <p className="text-sm text-muted-foreground">
              Silakan kembali ketika sekolah membuka pendaftaran.
            </p>
          </CardHeader>
        </Card>
      )}
    </main>
  );
}
