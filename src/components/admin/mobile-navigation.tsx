"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Archive,
  ClipboardList,
  Building2,
  CalendarDays,
  Dumbbell,
  FileSpreadsheet,
  House,
  Menu,
  School,
  ShieldCheck,
  UserRound,
  UserRoundCog,
  Users,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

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
};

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

export function MobileNavigation({
  items,
  hrefAktif,
}: {
  items: NavigationItem[];
  hrefAktif: string;
}) {
  const [terbuka, setTerbuka] = useState(false);

  return (
    <Sheet open={terbuka} onOpenChange={setTerbuka}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="md:hidden"
          aria-label="Buka navigasi"
        >
          <Menu aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72">
        <SheetHeader className="border-b px-5 py-5">
          <SheetTitle className="flex items-center gap-3 text-left">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <School aria-hidden="true" className="size-5" />
            </span>
            <span>
              <span className="block font-semibold">SIAS</span>
              <span className="block text-xs font-normal text-muted-foreground">
                Administrasi Sekolah
              </span>
            </span>
          </SheetTitle>
        </SheetHeader>
        <nav aria-label="Navigasi utama" className="space-y-1 p-3">
          {items.map((item) => {
            const Ikon = ikonNavigasi[item.icon];
            const aktif = item.href === hrefAktif;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setTerbuka(false)}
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
      </SheetContent>
    </Sheet>
  );
}
