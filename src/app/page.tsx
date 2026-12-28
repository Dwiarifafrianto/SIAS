import { redirect } from "next/navigation";
import Link from "next/link";
import {
  BookOpenCheck,
  CalendarDays,
  Dumbbell,
  GraduationCap,
  Users,
  WalletCards,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AdminShell } from "@/components/admin/admin-shell";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { getDashboardSummary } from "@/lib/dashboard-data";

export const instant = false;

const angka = new Intl.NumberFormat("id-ID");
const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default async function HomePage() {
  const pengguna = await getCurrentUser();
  if (!pengguna) {
    redirect("/login");
  }

  const database = await getDatabase();
  const ringkasan = getDashboardSummary(database, pengguna);
  const gender = ringkasan.gender;
  const totalKomposisi = gender
    ? gender.lakiLaki + gender.perempuan
    : 0;
  const persenLakiLaki =
    totalKomposisi > 0
      ? Math.round(((gender?.lakiLaki ?? 0) / totalKomposisi) * 100)
      : 0;
  const persenPerempuan = totalKomposisi > 0 ? 100 - persenLakiLaki : 0;

  return (
    <AdminShell pengguna={pengguna} judul="Beranda" hrefAktif="/">
      <div className="space-y-6">
        <section>
          <p className="text-sm font-medium text-primary">Ringkasan administrasi</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Selamat datang, {pengguna.nama}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Statistik di bawah dihitung langsung dari data sekolah dan dibatasi
            sesuai hak akses akun Anda.
          </p>
        </section>

        {ringkasan.metrics.length ? (
          <section
            aria-label="Statistik sekolah"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            {ringkasan.metrics.map((metric) => (
              <Card key={metric.label}>
                <CardHeader className="flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {metric.label}
                  </CardTitle>
                  {metric.label === "Total siswa" ? (
                    <GraduationCap aria-hidden="true" className="size-5 text-primary" />
                  ) : metric.label === "Total guru/pegawai" ? (
                    <Users aria-hidden="true" className="size-5 text-primary" />
                  ) : metric.label === "Ekstrakurikuler" ? (
                    <Dumbbell aria-hidden="true" className="size-5 text-primary" />
                  ) : (
                    <BookOpenCheck aria-hidden="true" className="size-5 text-primary" />
                  )}
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-semibold tracking-tight">
                    {angka.format(metric.value)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {metric.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </section>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Statistik belum tersedia</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Akun Anda belum memiliki izin untuk melihat statistik data master.
            </CardContent>
          </Card>
        )}

        {gender ? (
          <Card>
            <CardHeader>
              <CardTitle>Komposisi siswa</CardTitle>
              <p className="text-sm text-muted-foreground">
                Berdasarkan jenis kelamin, tanpa data demo atau arsip.
              </p>
            </CardHeader>
            <CardContent>
              {totalKomposisi > 0 ? (
                <div className="space-y-4">
                  <div
                    className="flex h-3 overflow-hidden rounded-full bg-muted"
                    role="img"
                    aria-label={`${angka.format(gender.lakiLaki)} siswa laki-laki dan ${angka.format(gender.perempuan)} siswa perempuan`}
                  >
                    {persenLakiLaki > 0 ? (
                      <span
                        className="bg-primary"
                        style={{ width: `${persenLakiLaki}%` }}
                      />
                    ) : null}
                    {persenPerempuan > 0 ? (
                      <span
                        className="bg-primary/30"
                        style={{ width: `${persenPerempuan}%` }}
                      />
                    ) : null}
                  </div>
                  <div className="grid gap-3 text-sm sm:grid-cols-2">
                    <p className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <span className="size-2.5 rounded-full bg-primary" />
                        Laki-laki
                      </span>
                      <span className="font-medium">
                        {angka.format(gender.lakiLaki)} ({persenLakiLaki}%)
                      </span>
                    </p>
                    <p className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <span className="size-2.5 rounded-full bg-primary/30" />
                        Perempuan
                      </span>
                      <span className="font-medium">
                        {angka.format(gender.perempuan)} ({persenPerempuan}%)
                      </span>
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Belum ada data siswa sekolah untuk ditampilkan.
                </p>
              )}
            </CardContent>
          </Card>
        ) : null}

        <section className="grid gap-4 lg:grid-cols-2">
          {ringkasan.agenda !== null && (
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
                <div className="flex items-center gap-3">
                  <CalendarDays aria-hidden="true" className="size-5 text-muted-foreground" />
                  <CardTitle>Agenda sekolah</CardTitle>
                </div>
                <Link href="/akademik/kalender" className="text-sm text-primary hover:underline">
                  Lihat kalender
                </Link>
              </CardHeader>
              <CardContent>
                {ringkasan.agenda.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Belum ada agenda sekolah mendatang.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {ringkasan.agenda.map((event) => (
                      <li key={event.id} className="flex flex-col gap-1 border-b pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                        <span className="font-medium">{event.judul}</span>
                        <span className="text-sm text-muted-foreground">
                          {event.mulaiPada === event.selesaiPada
                            ? event.mulaiPada
                            : `${event.mulaiPada} – ${event.selesaiPada}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
          {ringkasan.spp ? (
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
                <div className="flex items-center gap-3">
                  <WalletCards aria-hidden="true" className="size-5 text-muted-foreground" />
                  <CardTitle>Pembayaran SPP</CardTitle>
                </div>
                <Link href="/spp" className="text-sm text-primary hover:underline">
                  Lihat SPP
                </Link>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-sm text-muted-foreground">Diterima bulan ini</p>
                  <p className="mt-1 text-xl font-semibold">
                    {rupiah.format(ringkasan.spp.pembayaranBulanIni)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Tunggakan jatuh tempo</p>
                  <p className="mt-1 text-xl font-semibold">
                    {rupiah.format(ringkasan.spp.tunggakan)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {angka.format(ringkasan.spp.tagihanBelumLunas)} tagihan belum lunas.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </section>
      </div>
    </AdminShell>
  );
}
