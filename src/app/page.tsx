import { redirect } from "next/navigation";
import { CheckCircle2, Layers3 } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AdminShell } from "@/components/admin/admin-shell";
import { getCurrentUser } from "@/lib/auth";

export const instant = false;

export default async function HomePage() {
  const pengguna = await getCurrentUser();
  if (!pengguna) {
    redirect("/login");
  }

  return (
    <AdminShell pengguna={pengguna} judul="Beranda" hrefAktif="/">
      <div className="space-y-6">
        <section>
          <p className="text-sm font-medium text-primary">Ruang administrasi</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Selamat datang, {pengguna.nama}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Fondasi SIAS sudah berjalan. Modul administrasi akan tersedia
            bertahap sesuai roadmap proyek.
          </p>
        </section>

        <Card className="max-w-3xl">
          <CardHeader className="flex-row items-center gap-3 space-y-0">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <CheckCircle2 aria-hidden="true" className="size-5" />
            </span>
            <div>
              <CardTitle>Aplikasi siap digunakan</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Sesi Anda aktif dan tersimpan dengan aman.
              </p>
            </div>
          </CardHeader>
          <CardContent className="flex items-start gap-3 border-t pt-4 text-sm text-muted-foreground">
            <Layers3 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p>
              Belum ada modul administrasi yang ditampilkan. Fitur akan
              ditambahkan setelah tahap fondasi dinyatakan selesai.
            </p>
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
