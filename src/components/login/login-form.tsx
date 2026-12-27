"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const [pesanError, setPesanError] = useState("");
  const [sedangMasuk, setSedangMasuk] = useState(false);
  const router = useRouter();

  async function masuk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPesanError("");
    setSedangMasuk(true);

    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      const hasil: unknown = await response.json();

      if (!response.ok) {
        const pesan =
          typeof hasil === "object" &&
          hasil !== null &&
          "pesan" in hasil &&
          typeof hasil.pesan === "string"
            ? hasil.pesan
            : "Login belum berhasil. Silakan coba lagi.";
        setPesanError(pesan);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setPesanError("Tidak dapat terhubung ke server. Silakan coba lagi.");
    } finally {
      setSedangMasuk(false);
    }
  }

  return (
    <form onSubmit={masuk} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="nama@sekolah.sch.id"
          required
          disabled={sedangMasuk}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Kata sandi</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Masukkan kata sandi"
          required
          disabled={sedangMasuk}
        />
      </div>

      {pesanError ? (
        <p role="alert" className="text-sm text-destructive">
          {pesanError}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={sedangMasuk}>
        {sedangMasuk ? (
          <>
            <LoaderCircle aria-hidden="true" className="animate-spin" />
            Memeriksa...
          </>
        ) : (
          <>
            Masuk ke SIAS
            <ArrowRight aria-hidden="true" />
          </>
        )}
      </Button>
    </form>
  );
}
