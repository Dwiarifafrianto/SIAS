"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type SchoolProfile = {
  nama: string;
  npsn: string | null;
  alamat: string | null;
  kontak: string | null;
  email: string | null;
  logo: string | null;
};

export function SchoolProfileForm({
  profilAwal,
  dapatMengubah,
}: {
  profilAwal: SchoolProfile;
  dapatMengubah: boolean;
}) {
  const [profil, setProfil] = useState(profilAwal);
  const [fileLogo, setFileLogo] = useState<File>();
  const [sedangMenyimpan, setSedangMenyimpan] = useState(false);
  const [sedangMengunggah, setSedangMengunggah] = useState(false);
  const [sedangMenghapus, setSedangMenghapus] = useState(false);

  async function simpanProfil(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSedangMenyimpan(true);
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/sekolah", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: formData.get("nama"),
          npsn: formData.get("npsn"),
          alamat: formData.get("alamat"),
          kontak: formData.get("kontak"),
          email: formData.get("email"),
        }),
      });
      const hasil: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          typeof hasil === "object" &&
            hasil !== null &&
            "pesan" in hasil &&
            typeof hasil.pesan === "string"
            ? hasil.pesan
            : "Profil sekolah belum dapat disimpan.",
        );
      }
      if (
        typeof hasil !== "object" ||
        hasil === null ||
        !("data" in hasil) ||
        typeof hasil.data !== "object" ||
        hasil.data === null
      ) {
        throw new Error("Respons server tidak sesuai format.");
      }
      const data = hasil.data as Record<string, unknown>;
      if (typeof data.nama !== "string") {
        throw new Error("Nama sekolah pada respons tidak valid.");
      }
      setProfil({
        nama: data.nama,
        npsn: typeof data.npsn === "string" ? data.npsn : null,
        alamat: typeof data.alamat === "string" ? data.alamat : null,
        kontak: typeof data.kontak === "string" ? data.kontak : null,
        email: typeof data.email === "string" ? data.email : null,
        logo: typeof data.logo === "string" ? data.logo : null,
      });
      toast.success("Profil sekolah berhasil disimpan.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Profil sekolah belum dapat disimpan.",
      );
    } finally {
      setSedangMenyimpan(false);
    }
  }

  async function unggahLogo() {
    if (!fileLogo) {
      return;
    }
    setSedangMengunggah(true);
    try {
      const formData = new FormData();
      formData.set("logo", fileLogo);
      const response = await fetch("/api/sekolah/logo", {
        method: "POST",
        body: formData,
      });
      const hasil: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          typeof hasil === "object" &&
            hasil !== null &&
            "pesan" in hasil &&
            typeof hasil.pesan === "string"
            ? hasil.pesan
            : "Logo belum dapat diunggah.",
        );
      }
      if (typeof hasil !== "object" || hasil === null || !("data" in hasil)) {
        throw new Error("Respons unggahan logo tidak valid.");
      }
      const data = hasil.data;
      if (
        typeof data !== "object" ||
        data === null ||
        !("logo" in data) ||
        typeof data.logo !== "string"
      ) {
        throw new Error("Respons unggahan logo tidak valid.");
      }
      const logo = data.logo;
      setProfil((current) => ({ ...current, logo }));
      setFileLogo(undefined);
      toast.success("Logo sekolah berhasil diperbarui.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Logo belum dapat diunggah.");
    } finally {
      setSedangMengunggah(false);
    }
  }

  async function hapusLogo() {
    setSedangMenghapus(true);
    try {
      const response = await fetch("/api/sekolah/logo", { method: "DELETE" });
      const hasil: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          typeof hasil === "object" &&
            hasil !== null &&
            "pesan" in hasil &&
            typeof hasil.pesan === "string"
            ? hasil.pesan
            : "Logo belum dapat dihapus.",
        );
      }
      setProfil((current) => ({ ...current, logo: null }));
      toast.success("Logo sekolah berhasil dihapus.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Logo belum dapat dihapus.");
    } finally {
      setSedangMenghapus(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <CardHeader>
          <CardTitle>Informasi sekolah</CardTitle>
          <p className="text-sm text-muted-foreground">
            Perbarui identitas dan kontak resmi sekolah.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={simpanProfil} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="nama">Nama sekolah</Label>
              <Input
                id="nama"
                name="nama"
                defaultValue={profil.nama}
                required
                maxLength={150}
                disabled={!dapatMengubah}
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="npsn">NPSN</Label>
                <Input
                  id="npsn"
                  name="npsn"
                  inputMode="numeric"
                  pattern="[0-9]{8}"
                  maxLength={8}
                  defaultValue={profil.npsn ?? ""}
                  aria-describedby="npsn-hint"
                  disabled={!dapatMengubah}
                />
                <p id="npsn-hint" className="text-xs text-muted-foreground">
                  NPSN terdiri dari 8 angka.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email sekolah</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  defaultValue={profil.email ?? ""}
                  disabled={!dapatMengubah}
                />
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="kontak">Nomor kontak</Label>
                <Input
                  id="kontak"
                  name="kontak"
                  type="tel"
                  autoComplete="tel"
                  defaultValue={profil.kontak ?? ""}
                  disabled={!dapatMengubah}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="alamat">Alamat</Label>
                <Input
                  id="alamat"
                  name="alamat"
                  autoComplete="street-address"
                  defaultValue={profil.alamat ?? ""}
                  disabled={!dapatMengubah}
                />
              </div>
            </div>
            {dapatMengubah ? (
              <Button type="submit" disabled={sedangMenyimpan}>
                {sedangMenyimpan ? "Menyimpan..." : "Simpan profil"}
              </Button>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Logo sekolah</CardTitle>
          <p className="text-sm text-muted-foreground">
            PNG, JPEG, atau WebP, maksimal 2 MB.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex aspect-square max-h-56 items-center justify-center overflow-hidden rounded-xl border bg-muted/30">
            {profil.logo ? (
              <Image
                src={profil.logo}
                alt={`Logo ${profil.nama}`}
                width={224}
                height={224}
                unoptimized
                className="size-full object-contain p-4"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
                <ImagePlus aria-hidden="true" className="size-8" />
                Belum ada logo
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="logo">Pilih file logo</Label>
            <Input
              id="logo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={!dapatMengubah}
              onChange={(event) =>
                setFileLogo(event.target.files?.[0] ?? undefined)
              }
            />
          </div>
          {dapatMengubah ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void unggahLogo()}
                disabled={!fileLogo || sedangMengunggah}
              >
                <Upload aria-hidden="true" />
                {sedangMengunggah ? "Mengunggah..." : "Unggah logo"}
              </Button>
              {profil.logo ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void hapusLogo()}
                  disabled={sedangMenghapus}
                  aria-label="Hapus logo sekolah"
                >
                  <Trash2 aria-hidden="true" />
                  Hapus
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
