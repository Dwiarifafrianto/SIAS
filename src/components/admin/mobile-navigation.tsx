"use client";

import { useState } from "react";
import Link from "next/link";
import { House, Menu, School } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function MobileNavigation() {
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
        <nav aria-label="Navigasi utama" className="p-3">
          <Link
            href="/"
            onClick={() => setTerbuka(false)}
            className="flex items-center gap-3 rounded-lg bg-primary/10 px-3 py-2.5 text-sm font-medium text-primary"
          >
            <House aria-hidden="true" className="size-4" />
            Beranda
          </Link>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
