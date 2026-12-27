import { redirect } from "next/navigation";
import { School } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoginForm } from "@/components/login/login-form";
import { getCurrentUser } from "@/lib/auth";

export const instant = false;

export default async function LoginPage() {
  if (await getCurrentUser()) {
    redirect("/");
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,oklch(0.56_0.22_28_/_0.11),transparent_45%)]"
      />
      <section className="relative w-full max-w-md">
        <div className="mb-8 text-center">
          <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <School aria-hidden="true" className="size-7" />
          </span>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
            SIAS
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Sistem Informasi Administrasi Sekolah
          </h1>
        </div>

        <Card className="border-border/80 shadow-xl shadow-foreground/5">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">Masuk ke akun Anda</CardTitle>
            <CardDescription>
              Gunakan akun administrasi sekolah untuk melanjutkan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm />
          </CardContent>
        </Card>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Akses hanya untuk pengguna SIAS yang terdaftar.
        </p>
      </section>
    </main>
  );
}
