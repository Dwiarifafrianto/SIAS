import Link from "next/link";
import {
  BookOpen,
  Archive,
  ClipboardList,
  Dumbbell,
  FileSpreadsheet,
  Building2,
  CalendarDays,
  House,
  School,
  ShieldCheck,
  Users,
  UserRound,
  UserRoundCog,
  UsersRound,
  WalletCards,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AuthenticatedUser } from "@/lib/auth";
import { LogoutButton } from "@/components/admin/logout-button";
import { MobileNavigation } from "@/components/admin/mobile-navigation";

type NavigationItem = {
  href: string;
  label: string;
  icon:
    | "House"
    | "Building2"
    | "Users"
    | "UserRoundCog"
    | "UsersRound"
    | "UserRound"
    | "CalendarDays"
    | "BookOpen"
    | "ClipboardList"
    | "FileSpreadsheet"
    | "Dumbbell"
    | "WalletCards"
    | "Archive"
    | "ShieldCheck";
  permission?: string;
  permissions?: string[];
};

type AdminShellProps = {
  pengguna: AuthenticatedUser;
  judul: string;
  hrefAktif: string;
  children: ReactNode;
};

const navigasi: NavigationItem[] = [
  { href: "/", label: "Beranda", icon: "House" },
  {
    href: "/pengaturan/sekolah",
    label: "Profil sekolah",
    icon: "Building2",
    permission: "sekolah.baca",
  },
  {
    href: "/master/pengguna",
    label: "Pengguna",
    icon: "Users",
    permission: "pengguna.baca",
  },
  {
    href: "/pengaturan/sistem",
    label: "Sistem & backup",
    icon: "ShieldCheck",
    permission: "backup.baca",
  },
  {
    href: "/master/peran",
    label: "Peran dan hak akses",
    icon: "UserRoundCog",
    permission: "peran.baca",
  },
  {
    href: "/master/siswa",
    label: "Siswa",
    icon: "UsersRound",
    permission: "siswa.baca",
  },
  {
    href: "/master/orang-tua",
    label: "Orang tua/wali",
    icon: "UserRound",
    permission: "orang_tua.baca",
  },
  {
    href: "/master/guru",
    label: "Guru/pegawai",
    icon: "Users",
    permission: "guru.baca",
  },
  {
    href: "/master/kelas",
    label: "Kelas",
    icon: "Building2",
    permission: "kelas.baca",
  },
  {
    href: "/master/tahun-ajaran",
    label: "Tahun ajaran",
    icon: "CalendarDays",
    permission: "tahun_ajaran.baca",
  },
  {
    href: "/master/mata-pelajaran",
    label: "Mata pelajaran",
    icon: "BookOpen",
    permission: "mata_pelajaran.baca",
  },
  {
    href: "/akademik/kalender",
    label: "Akademik",
    icon: "CalendarDays",
    permission: "akademik.baca",
  },
  {
    href: "/ekstrakurikuler",
    label: "Ekstrakurikuler",
    icon: "Dumbbell",
    permission: "ekstrakurikuler.baca",
  },
  {
    href: "/spp",
    label: "SPP",
    icon: "WalletCards",
    permission: "spp.baca",
  },
  {
    href: "/surat-arsip",
    label: "Surat & arsip",
    icon: "Archive",
    permission: "surat_arsip.baca",
  },
  {
    href: "/spmb/admin",
    label: "SPMB",
    icon: "ClipboardList",
    permission: "spmb.baca",
  },
  {
    href: "/laporan",
    label: "Laporan",
    icon: "FileSpreadsheet",
    permissions: [
      "siswa.baca",
      "guru.baca",
      "kelas.baca",
      "spmb.baca",
      "ekstrakurikuler.baca",
      "spp.baca",
    ],
  },
];

const ikonNavigasi = {
  House,
  Building2,
  Users,
  UserRoundCog,
  UsersRound,
  UserRound,
  CalendarDays,
  BookOpen,
  ClipboardList,
  FileSpreadsheet,
  Dumbbell,
  WalletCards,
  Archive,
  ShieldCheck,
};

export function AdminShell({
  pengguna,
  judul,
  hrefAktif,
  children,
}: AdminShellProps) {
  const tautan = navigasi.filter(
    (item) =>
      (!item.permission || pengguna.izin.includes(item.permission)) &&
      (!item.permissions ||
        item.permissions.some((permission) =>
          pengguna.izin.includes(permission),
        )),
  );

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
        <nav aria-label="Navigasi utama" className="flex-1 space-y-1 overflow-y-auto p-4">
          {tautan.map((item) => {
            const Ikon = ikonNavigasi[item.icon];
            const aktif = item.href === hrefAktif;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={aktif ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                  aktif
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Ikon aria-hidden="true" className="size-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t p-4 text-xs text-muted-foreground">
          Sistem Informasi Administrasi Sekolah
        </div>
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b bg-background/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <MobileNavigation items={tautan} hrefAktif={hrefAktif} />
            <div>
              <p className="text-sm font-semibold">{judul}</p>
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
