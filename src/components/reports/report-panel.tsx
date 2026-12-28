"use client";

import { useState, type FormEvent } from "react";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { MasterRow } from "@/lib/master-definitions";
import type {
  ReportColumn,
  ReportModule,
} from "@/lib/report-types";

type ReportOption = {
  module: ReportModule;
  title: string;
  columns: ReportColumn[];
};

type Filters = {
  cari: string;
  status: string;
  jenisKelamin: string;
  tingkat: string;
  tahun: string;
  bulan: string;
};

function createQuery(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.cari.trim()) params.set("cari", filters.cari.trim());
  if (filters.status) params.set("status", filters.status);
  if (filters.jenisKelamin) {
    params.set("jenis_kelamin", filters.jenisKelamin);
  }
  if (filters.tingkat) params.set("tingkat", filters.tingkat);
  if (filters.tahun) params.set("tahun", filters.tahun);
  if (filters.bulan) params.set("bulan", filters.bulan);
  return params;
}

function readRows(value: unknown): MasterRow[] {
  if (
    typeof value !== "object" ||
    value === null ||
    !("data" in value) ||
    typeof value.data !== "object" ||
    value.data === null ||
    !("items" in value.data) ||
    !Array.isArray(value.data.items)
  ) {
    throw new Error("Respons laporan tidak sesuai format.");
  }
  if (
    !value.data.items.every(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        !Array.isArray(item) &&
        "id" in item &&
        typeof item.id === "number",
    )
  ) {
    throw new Error("Data laporan tidak valid.");
  }
  return value.data.items as MasterRow[];
}

function errorMessage(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "pesan" in value &&
    typeof value.pesan === "string"
    ? value.pesan
    : "Laporan belum dapat dimuat.";
}

export function ReportPanel({
  reports,
  reportAwal,
  dataAwal,
}: {
  reports: ReportOption[];
  reportAwal: ReportModule;
  dataAwal: MasterRow[];
}) {
  const [module, setModule] = useState(reportAwal);
  const [items, setItems] = useState(dataAwal);
  const [filters, setFilters] = useState<Filters>({
    cari: "",
    status: "",
    jenisKelamin: "",
    tingkat: "",
    tahun: "",
    bulan: "",
  });
  const [sedangMemuat, setSedangMemuat] = useState(false);
  const report = reports.find((item) => item.module === module);

  async function muatLaporan(
    modul = module,
    filterBerikutnya = filters,
  ) {
    setSedangMemuat(true);
    try {
      const query = createQuery(filterBerikutnya);
      const queryString = query.toString();
      const response = await fetch(
        `/api/laporan/${modul}${queryString ? `?${queryString}` : ""}`,
        { cache: "no-store" },
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(errorMessage(result));
      }
      setItems(readRows(result));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Laporan belum dapat dimuat.",
      );
    } finally {
      setSedangMemuat(false);
    }
  }

  function cariLaporan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void muatLaporan();
  }

  function ubahModul(value: ReportModule) {
    setModule(value);
    const bersih = {
      cari: "",
      status: "",
      jenisKelamin: "",
      tingkat: "",
      tahun: "",
      bulan: "",
    };
    setFilters(bersih);
    void muatLaporan(value, bersih);
  }

  if (!report) {
    return null;
  }

  const query = createQuery(filters).toString();
  const exportUrl = `/api/laporan/${module}/excel${query ? `?${query}` : ""}`;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Pilih laporan</CardTitle>
          <p className="text-sm text-muted-foreground">
            Data dan hasil ekspor mengikuti filter yang diterapkan.
          </p>
        </CardHeader>
        <CardContent>
          <div className="max-w-sm space-y-2">
            <Label htmlFor="jenis-laporan">Jenis laporan</Label>
            <select
              id="jenis-laporan"
              value={module}
              onChange={(event) => {
                const selected = reports.find(
                  (item) => item.module === event.target.value,
                );
                if (selected) {
                  ubahModul(selected.module);
                }
              }}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              {reports.map((item) => (
                <option key={item.module} value={item.module}>
                  {item.title}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{report.title}</CardTitle>
          <p className="text-sm text-muted-foreground">
            Pencarian mencakup identitas dan informasi utama pada laporan.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={cariLaporan}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="space-y-2">
              <Label htmlFor="cari-laporan">Pencarian</Label>
              <Input
                id="cari-laporan"
                value={filters.cari}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    cari: event.target.value,
                  }))
                }
                maxLength={100}
                placeholder="Nama, nomor, atau kontak"
              />
            </div>
            {["siswa", "guru", "ekstrakurikuler"].includes(module) ? (
              <div className="space-y-2">
                <Label htmlFor="status-laporan">Status</Label>
                <select
                  id="status-laporan"
                  value={filters.status}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      status: event.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Semua status</option>
                  {module === "siswa" ? (
                    <>
                      <option value="aktif">Aktif</option>
                      <option value="lulus">Lulus</option>
                      <option value="pindah">Pindah</option>
                      <option value="keluar">Keluar</option>
                    </>
                  ) : (
                    <>
                      <option value="aktif">Aktif</option>
                      <option value="nonaktif">Nonaktif</option>
                    </>
                  )}
                </select>
              </div>
            ) : null}
            {module === "spmb" ? (
              <div className="space-y-2">
                <Label htmlFor="status-laporan">Status pendaftaran</Label>
                <select
                  id="status-laporan"
                  value={filters.status}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      status: event.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Semua status</option>
                  <option value="diajukan">Diajukan</option>
                  <option value="perlu_perbaikan">Perlu perbaikan</option>
                  <option value="terverifikasi">Terverifikasi</option>
                  <option value="dalam_seleksi">Dalam seleksi</option>
                  <option value="diterima">Diterima</option>
                  <option value="tidak_diterima">Tidak diterima</option>
                  <option value="registrasi_ulang">Registrasi ulang</option>
                </select>
              </div>
            ) : null}
            {module === "siswa" ? (
              <div className="space-y-2">
                <Label htmlFor="gender-laporan">Jenis kelamin</Label>
                <select
                  id="gender-laporan"
                  value={filters.jenisKelamin}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      jenisKelamin: event.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Semua</option>
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
            ) : null}
            {module === "kelas" ? (
              <div className="space-y-2">
                <Label htmlFor="tingkat-laporan">Tingkat</Label>
                <select
                  id="tingkat-laporan"
                  value={filters.tingkat}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      tingkat: event.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Semua tingkat</option>
                  {Array.from({ length: 12 }, (_, index) => index + 1).map(
                    (grade) => (
                      <option key={grade} value={grade}>
                        Tingkat {grade}
                      </option>
                    ),
                  )}
                </select>
              </div>
            ) : null}
            {module === "spp" || module === "spp_tahunan" ? (
              <div className="space-y-2">
                <Label htmlFor="tahun-laporan-spp">Tahun</Label>
                <Input
                  id="tahun-laporan-spp"
                  type="number"
                  min={1900}
                  max={2200}
                  value={filters.tahun}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      tahun: event.target.value,
                    }))
                  }
                />
              </div>
            ) : null}
            {module === "spp" ? (
              <div className="space-y-2">
                <Label htmlFor="bulan-laporan-spp">Bulan transaksi</Label>
                <select
                  id="bulan-laporan-spp"
                  value={filters.bulan}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      bulan: event.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Semua bulan</option>
                  {Array.from({ length: 12 }, (_, index) => index + 1).map(
                    (month) => (
                      <option key={month} value={String(month).padStart(2, "0")}>
                        {new Intl.DateTimeFormat("id-ID", {
                          month: "long",
                        }).format(new Date(2024, month - 1, 1))}
                      </option>
                    ),
                  )}
                </select>
              </div>
            ) : null}
            <div className="flex items-end gap-2">
              <Button type="submit" variant="outline" disabled={sedangMemuat}>
                <Search aria-hidden="true" />
                {sedangMemuat ? "Memuat..." : "Terapkan filter"}
              </Button>
              <Button asChild>
                <a href={exportUrl} download>
                  <Download aria-hidden="true" />
                  Ekspor Excel
                </a>
              </Button>
            </div>
          </form>

          <div aria-live="polite" className="text-sm text-muted-foreground">
            {items.length} baris ditemukan.
          </div>
          {items.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  {report.columns.map((column) => (
                    <TableHead key={column.key}>{column.label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row) => (
                  <TableRow key={row.id}>
                    {report.columns.map((column) => (
                      <TableCell key={column.key}>
                        {row[column.key] === null ||
                        row[column.key] === undefined ||
                        row[column.key] === ""
                          ? "—"
                          : String(row[column.key])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="rounded-xl border border-dashed px-6 py-10 text-center">
              <p className="font-medium">Tidak ada data yang cocok.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ubah filter atau tambahkan data master untuk membuat laporan.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
