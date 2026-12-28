"use client";

import { useState, type FormEvent } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

type Result = {
  nomorPendaftaran: string;
  nama: string;
  status: string;
  catatan: string | null;
  gelombang: string;
  tahunAjaran: string;
};

function responseMessage(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "pesan" in value &&
    typeof value.pesan === "string"
    ? value.pesan
    : "Hasil pendaftaran belum dapat diperiksa.";
}

export function SpmbResultForm() {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/spmb/hasil", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomor_pendaftaran: form.get("nomor_pendaftaran"),
          kode_hasil: form.get("kode_hasil"),
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(payload));
      if (
        typeof payload !== "object" ||
        payload === null ||
        !("data" in payload) ||
        typeof payload.data !== "object" ||
        payload.data === null ||
        !("nomorPendaftaran" in payload.data) ||
        typeof payload.data.nomorPendaftaran !== "string" ||
        !("nama" in payload.data) ||
        typeof payload.data.nama !== "string" ||
        !("status" in payload.data) ||
        typeof payload.data.status !== "string" ||
        !("gelombang" in payload.data) ||
        typeof payload.data.gelombang !== "string" ||
        !("tahunAjaran" in payload.data) ||
        typeof payload.data.tahunAjaran !== "string"
      ) {
        throw new Error("Respons hasil pendaftaran tidak sesuai format.");
      }
      setResult({
        nomorPendaftaran: payload.data.nomorPendaftaran,
        nama: payload.data.nama,
        status: payload.data.status,
        catatan:
          "catatan" in payload.data && typeof payload.data.catatan === "string"
            ? payload.data.catatan
            : null,
        gelombang: payload.data.gelombang,
        tahunAjaran: payload.data.tahunAjaran,
      });
    } catch (lookupError) {
      setError(
        lookupError instanceof Error
          ? lookupError.message
          : "Hasil pendaftaran belum dapat diperiksa.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Data pendaftaran</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={lookup} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="nomor-pendaftaran">Nomor pendaftaran</Label>
              <Input
                id="nomor-pendaftaran"
                name="nomor_pendaftaran"
                placeholder="SPMB-2026-000001"
                required
                maxLength={20}
                pattern="SPMB-[0-9]{4}-[0-9]{6}"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="kode-hasil">Kode hasil rahasia</Label>
              <Input
                id="kode-hasil"
                name="kode_hasil"
                required
                minLength={32}
                maxLength={100}
                autoComplete="off"
              />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={loading}>
              {loading ? "Memeriksa..." : "Periksa hasil"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {result ? (
        <Card>
          <CardHeader>
            <CardTitle>Status pendaftaran</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Nama</dt>
                <dd className="font-medium">{result.nama}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Nomor pendaftaran</dt>
                <dd className="font-medium">{result.nomorPendaftaran}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-semibold">{result.status.replaceAll("_", " ")}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Gelombang / tahun ajaran</dt>
                <dd>
                  {result.gelombang} — {result.tahunAjaran}
                </dd>
              </div>
            </dl>
            {result.catatan ? (
              <p className="mt-4 rounded-lg bg-muted p-3 text-sm">
                Catatan: {result.catatan}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
