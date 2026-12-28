"use client";

import { useState, type FormEvent } from "react";
import { Check, Copy, FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type RegistrationResult = {
  nomorPendaftaran: string;
  kodeHasil: string;
};

function messageFrom(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "pesan" in value &&
    typeof value.pesan === "string"
    ? value.pesan
    : "Pendaftaran belum dapat dikirim.";
}

export function SpmbRegistrationForm() {
  const [sedangMengirim, setSedangMengirim] = useState(false);
  const [result, setResult] = useState<RegistrationResult | null>(null);
  const [error, setError] = useState("");
  const [tersalin, setTersalin] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSedangMengirim(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/spmb/daftar", {
        method: "POST",
        body: form,
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(messageFrom(payload));
      if (
        typeof payload !== "object" ||
        payload === null ||
        !("data" in payload) ||
        typeof payload.data !== "object" ||
        payload.data === null ||
        !("nomorPendaftaran" in payload.data) ||
        typeof payload.data.nomorPendaftaran !== "string" ||
        !("kodeHasil" in payload.data) ||
        typeof payload.data.kodeHasil !== "string"
      ) {
        throw new Error("Respons pendaftaran tidak sesuai format.");
      }
      setResult({
        nomorPendaftaran: payload.data.nomorPendaftaran,
        kodeHasil: payload.data.kodeHasil,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Pendaftaran belum dapat dikirim.",
      );
    } finally {
      setSedangMengirim(false);
    }
  }

  async function salinKredensial() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(
        `Nomor pendaftaran: ${result.nomorPendaftaran}\nKode hasil: ${result.kodeHasil}`,
      );
      setTersalin(true);
    } catch {
      setError("Tidak dapat menyalin kode. Silakan simpan secara manual.");
    }
  }

  if (result) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Pendaftaran berhasil dikirim</CardTitle>
          <p className="text-sm text-muted-foreground">
            Simpan kedua informasi berikut. Kode hasil tidak dapat ditampilkan
            kembali setelah halaman ini ditutup.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 rounded-lg bg-muted/50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Nomor pendaftaran</dt>
              <dd className="mt-1 font-mono font-semibold">
                {result.nomorPendaftaran}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Kode hasil rahasia</dt>
              <dd className="mt-1 break-all font-mono font-semibold">
                {result.kodeHasil}
              </dd>
            </div>
          </dl>
          <Button type="button" onClick={() => void salinKredensial()}>
            {tersalin ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {tersalin ? "Tersalin" : "Salin nomor dan kode"}
          </Button>
          <p className="text-sm text-muted-foreground">
            Gunakan nomor dan kode tersebut untuk melihat status pada halaman
            pemeriksaan hasil.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Formulir pendaftaran</CardTitle>
        <p className="text-sm text-muted-foreground">
          Isi data calon murid dan orang tua/wali. Dokumen PDF, JPEG, atau PNG
          bersifat opsional; maksimal 5 file dan 2 MB per file.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="spmb-nama">Nama lengkap calon murid *</Label>
              <Input id="spmb-nama" name="nama" required maxLength={150} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="spmb-nisn">NISN (jika ada)</Label>
              <Input
                id="spmb-nisn"
                name="nisn"
                inputMode="numeric"
                pattern="[0-9]{10}"
                maxLength={10}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="spmb-gender">Jenis kelamin *</Label>
              <select
                id="spmb-gender"
                name="jenis_kelamin"
                required
                defaultValue=""
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="" disabled>
                  Pilih jenis kelamin
                </option>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="spmb-tempat-lahir">Tempat lahir *</Label>
              <Input
                id="spmb-tempat-lahir"
                name="tempat_lahir"
                required
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="spmb-tanggal-lahir">Tanggal lahir *</Label>
              <Input
                id="spmb-tanggal-lahir"
                name="tanggal_lahir"
                type="date"
                required
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="spmb-alamat">Alamat calon murid *</Label>
              <textarea
                id="spmb-alamat"
                name="alamat"
                required
                maxLength={1000}
                rows={3}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </section>

          <section className="space-y-4 border-t pt-5">
            <h2 className="font-semibold">Orang tua atau wali</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="spmb-wali-nama">Nama orang tua/wali *</Label>
                <Input
                  id="spmb-wali-nama"
                  name="wali_nama"
                  required
                  maxLength={150}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="spmb-wali-hubungan">Hubungan *</Label>
                <select
                  id="spmb-wali-hubungan"
                  name="wali_hubungan"
                  required
                  defaultValue=""
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="" disabled>
                    Pilih hubungan
                  </option>
                  <option value="Ayah">Ayah</option>
                  <option value="Ibu">Ibu</option>
                  <option value="Wali">Wali</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="spmb-wali-nik">NIK (jika ada)</Label>
                <Input
                  id="spmb-wali-nik"
                  name="wali_nik"
                  inputMode="numeric"
                  maxLength={32}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="spmb-wali-telepon">Nomor telepon *</Label>
                <Input
                  id="spmb-wali-telepon"
                  name="wali_telepon"
                  type="tel"
                  required
                  maxLength={40}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="spmb-wali-email">Email (jika ada)</Label>
                <Input
                  id="spmb-wali-email"
                  name="wali_email"
                  type="email"
                  maxLength={254}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="spmb-wali-alamat">Alamat wali (jika berbeda)</Label>
                <Input
                  id="spmb-wali-alamat"
                  name="wali_alamat"
                  maxLength={1000}
                />
              </div>
            </div>
          </section>

          <section className="space-y-2 border-t pt-5">
            <Label htmlFor="spmb-dokumen">Dokumen pendukung (opsional)</Label>
            <Input
              id="spmb-dokumen"
              name="dokumen"
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              aria-describedby="spmb-dokumen-bantuan"
            />
            <p id="spmb-dokumen-bantuan" className="text-xs text-muted-foreground">
              Maksimal 5 file; format PDF/JPEG/PNG; maksimal 2 MB per file dan
              8 MB keseluruhan.
            </p>
          </section>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={sedangMengirim}>
            <FileUp aria-hidden="true" />
            {sedangMengirim ? "Mengirim pendaftaran..." : "Kirim pendaftaran"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
