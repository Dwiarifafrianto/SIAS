import Link from "next/link";
import { House, School } from "lucide-react";
import type { ReactNode } from "react";
import type { AuthenticatedUser } from "@/lib/auth";
import { LogoutButton } from "@/components/admin/logout-button";
import { MobileNavigation } from "@/components/admin/mobile-navigation";

type AdminShellProps = {
  pengguna: AuthenticatedUser;
  children: ReactNode;
};

export function AdminShell({ pengguna, children }: AdminShellProps) {
  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r bg-sidebar md:flex md:flex-col">
        <Link href="/" className="flex items-center gap-3 border-b px-6 py-5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <School aria-hidden="true" className="size-5" />
          </span>
          <span>
            <span className="block font-semibold tracking-tight">SIAS</span>
            <span className="block text-xs text-muted-foreground">
              Administrasi Sekolah
            </span>
          </span>
        </Link>
        <nav aria-label="Navigasi utama" className="flex-1 space-y-1 p-4">
          <Link
            href="/"
            aria-current="page"
            className="flex items-center gap-3 rounded-lg bg-primary/10 px-3 py-2.5 text-sm font-medium text-primary"
          >
            <House aria-hidden="true" className="size-4" />
            Beranda
          </Link>
        </nav>
        <div className="border-t p-4 text-xs text-muted-foreground">
          Fondasi aplikasi SIAS
        </div>
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b bg-background/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <MobileNavigation />
            <div>
              <p className="text-sm font-semibold">Beranda</p>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Sistem Informasi Administrasi Sekolah
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium">{pengguna.nama}</p>
              <p className="text-xs text-muted-foreground">{pengguna.email}</p>
            </div>
            <LogoutButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
