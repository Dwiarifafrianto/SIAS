import Link from "next/link";
import { ArrowLeft, SearchCheck } from "lucide-react";
import { SpmbResultForm } from "@/components/spmb/spmb-result-form";
import { Button } from "@/components/ui/button";

export default function SpmbResultPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl space-y-6 px-4 py-10 sm:px-6 lg:py-16">
      <Button asChild variant="ghost">
        <Link href="/spmb">
          <ArrowLeft aria-hidden="true" />
          Informasi pendaftaran
        </Link>
      </Button>
      <header className="space-y-2">
        <SearchCheck aria-hidden="true" className="size-8 text-primary" />
        <h1 className="text-2xl font-semibold">Periksa hasil pendaftaran</h1>
        <p className="text-sm text-muted-foreground">
          Masukkan nomor pendaftaran dan kode rahasia yang diberikan saat
          pendaftaran dikirim.
        </p>
      </header>
      <SpmbResultForm />
    </main>
  );
}
