"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import type {
  MasterColumn,
  MasterDefinition,
  MasterField,
  MasterRow,
} from "@/lib/master-definitions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

type MasterDataPanelProps = {
  definisi: MasterDefinition;
  dataAwal: MasterRow[];
  dapatMengubah: boolean;
};

type NilaiForm = string | boolean | string[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function bacaBaris(value: unknown): value is MasterRow {
  if (!isRecord(value) || typeof value.id !== "number") {
    return false;
  }
  return Object.values(value).every(
    (item) =>
      item === null ||
      item === undefined ||
      typeof item === "string" ||
      typeof item === "number" ||
      typeof item === "boolean" ||
      (Array.isArray(item) && item.every((entry) => typeof entry === "string")),
  );
}

function bacaDaftar(value: unknown): MasterRow[] {
  if (!isRecord(value) || !isRecord(value.data) || !Array.isArray(value.data.items)) {
    throw new Error("Respons server tidak sesuai format.");
  }
  if (!value.data.items.every(bacaBaris)) {
    throw new Error("Data yang diterima tidak valid.");
  }
  return value.data.items;
}

function pesanApi(value: unknown) {
  return isRecord(value) && typeof value.pesan === "string"
    ? value.pesan
    : "Permintaan belum berhasil. Silakan coba lagi.";
}

function nilaiTampilan(row: MasterRow, column: MasterColumn) {
  const value = row[column.key];
  if (column.format === "boolean") {
    return value === true || value === 1 ? "Aktif" : "Nonaktif";
  }
  if (column.format === "gender") {
    return value === "L" ? "Laki-laki" : value === "P" ? "Perempuan" : "—";
  }
  if (column.format === "status" && typeof value === "string") {
    const labels: Record<string, string> = {
      aktif: "Aktif",
      nonaktif: "Nonaktif",
      lulus: "Lulus",
      pindah: "Pindah",
      keluar: "Keluar",
    };
    return labels[value] ?? value;
  }
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

function nilaiAwalForm(
  fields: MasterField[],
  row?: MasterRow,
): Record<string, NilaiForm> {
  return Object.fromEntries(
    fields.map((field) => {
      if (field.type === "checkbox") {
        const value = row?.[field.name];
        return [field.name, value === true || value === 1 || (!row && field.name === "aktif")];
      }
      if (field.type === "multiselect") {
        const value = row?.[field.name];
        return [
          field.name,
          typeof value === "string" && value
            ? value.split(",").filter(Boolean)
            : [],
        ];
      }
      if (field.type === "password") {
        return [field.name, ""];
      }
      const value = row?.[field.name];
      return [field.name, value === null || value === undefined ? "" : String(value)];
    }),
  );
}

function FormField({
  field,
  value,
  required,
  onChange,
}: {
  field: MasterField;
  value: NilaiForm;
  required: boolean;
  onChange: (value: NilaiForm) => void;
}) {
  if (field.type === "checkbox") {
    return (
      <div className="flex items-center gap-2">
        <input
          id={field.name}
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
          className="size-4 rounded border-input accent-primary"
        />
        <Label htmlFor={field.name}>{field.label}</Label>
      </div>
    );
  }

  if (field.type === "select") {
    return (
      <div className="space-y-2">
        <Label htmlFor={field.name}>{field.label}</Label>
        <select
          id={field.name}
          value={String(value)}
          required={required}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="">Pilih {field.label.toLowerCase()}</option>
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {field.help ? (
          <p className="text-xs text-muted-foreground">{field.help}</p>
        ) : null}
      </div>
    );
  }

  if (field.type === "multiselect") {
    const selected = Array.isArray(value) ? value : [];
    return (
      <div className="space-y-2">
        <Label htmlFor={field.name}>{field.label}</Label>
        <select
          id={field.name}
          multiple
          value={selected}
          onChange={(event) =>
            onChange(
              Array.from(event.target.selectedOptions, (option) => option.value),
            )
          }
          className="min-h-28 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">
          Pilih satu atau lebih dengan Ctrl/Cmd.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={field.name}>{field.label}</Label>
      <Input
        id={field.name}
        name={field.name}
        type={field.type}
        required={required}
        min={field.type === "number" ? field.min : undefined}
        max={field.type === "number" ? field.max : undefined}
        autoComplete={field.type === "password" ? "new-password" : undefined}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
      />
      {field.help ? (
        <p className="text-xs text-muted-foreground">{field.help}</p>
      ) : null}
    </div>
  );
}

export function MasterDataPanel({
  definisi,
  dataAwal,
  dapatMengubah,
}: MasterDataPanelProps) {
  const dapatMelihatDetail = ["siswa", "guru"].includes(definisi.modul);
  const tampilkanAksi = dapatMengubah || dapatMelihatDetail;
  const [items, setItems] = useState(dataAwal);
  const [pencarian, setPencarian] = useState("");
  const [tampilkanArsip, setTampilkanArsip] = useState(false);
  const [filterStatusSiswa, setFilterStatusSiswa] = useState("");
  const [dialogTerbuka, setDialogTerbuka] = useState(false);
  const [sedangMenyimpan, setSedangMenyimpan] = useState(false);
  const [barisEdit, setBarisEdit] = useState<MasterRow>();
  const [form, setForm] = useState<Record<string, NilaiForm>>(() =>
    nilaiAwalForm(definisi.fields),
  );

  const dataTersaring = useMemo(() => {
    const kataKunci = pencarian.trim().toLocaleLowerCase("id");
    return items.filter((row) => {
      if (!tampilkanArsip && row.diarsipkan_pada) {
        return false;
      }
      if (
        definisi.modul === "siswa" &&
        filterStatusSiswa &&
        row.status !== filterStatusSiswa
      ) {
        return false;
      }
      if (!kataKunci) {
        return true;
      }
      return definisi.columns.some((column) =>
        String(row[column.key] ?? "")
          .toLocaleLowerCase("id")
          .includes(kataKunci),
      );
    });
  }, [definisi.columns, definisi.modul, filterStatusSiswa, items, pencarian, tampilkanArsip]);

  function bukaForm(row?: MasterRow) {
    setBarisEdit(row);
    setForm(nilaiAwalForm(definisi.fields, row));
    setDialogTerbuka(true);
  }

  async function muatUlang() {
    const response = await fetch(`/api/${definisi.modul}`, { cache: "no-store" });
    const result: unknown = await response.json();
    if (!response.ok) {
      throw new Error(pesanApi(result));
    }
    setItems(bacaDaftar(result));
  }

  async function simpan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSedangMenyimpan(true);
    const payload: Record<
      string,
      string | number | boolean | string[] | null
    > = {};
    for (const field of definisi.fields) {
      const value = form[field.name];
      if (field.type === "checkbox") {
        payload[field.name] = Boolean(value);
      } else if (field.type === "multiselect") {
        payload[field.name] = Array.isArray(value) ? value : [];
      } else if (field.type === "number") {
        payload[field.name] = value === "" ? null : Number(value);
      } else {
        payload[field.name] = value === "" ? null : String(value);
      }
    }
    if (barisEdit) {
      payload.id = barisEdit.id;
    }

    try {
      const response = await fetch(`/api/${definisi.modul}`, {
        method: barisEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(pesanApi(result));
      }
      await muatUlang();
      toast.success(`${definisi.judul} berhasil disimpan.`);
      setDialogTerbuka(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Data belum dapat disimpan.",
      );
    } finally {
      setSedangMenyimpan(false);
    }
  }

  async function ubahArsip(row: MasterRow) {
    const akanDiarsipkan = !row.diarsipkan_pada;
    try {
      const response = await fetch(`/api/${definisi.modul}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, arsipkan: akanDiarsipkan }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(pesanApi(result));
      }
      await muatUlang();
      toast.success(
        akanDiarsipkan ? "Data berhasil diarsipkan." : "Arsip berhasil dipulihkan.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Perubahan belum berhasil.");
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{definisi.judul}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {definisi.deskripsi}
            </p>
          </div>
          {dapatMengubah && !definisi.hanyaBaca ? (
            <Button onClick={() => bukaForm()}>
              <Plus aria-hidden="true" />
              Tambah data
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-sm">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                aria-label={`Cari ${definisi.judul.toLowerCase()}`}
                value={pencarian}
                onChange={(event) => setPencarian(event.target.value)}
                placeholder="Cari data..."
                className="pl-9"
              />
            </div>
            {definisi.arsipkan ? (
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  checked={tampilkanArsip}
                  onChange={(event) => setTampilkanArsip(event.target.checked)}
                  className="size-4 rounded border-input accent-primary"
                />
                Tampilkan arsip
              </label>
            ) : null}
            {definisi.modul === "siswa" ? (
              <div className="w-full sm:w-48">
                <Label className="sr-only" htmlFor="filter-status-siswa">
                  Filter status siswa
                </Label>
                <select
                  id="filter-status-siswa"
                  value={filterStatusSiswa}
                  onChange={(event) => setFilterStatusSiswa(event.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Semua status</option>
                  <option value="aktif">Aktif</option>
                  <option value="lulus">Lulus</option>
                  <option value="pindah">Pindah</option>
                  <option value="keluar">Keluar</option>
                </select>
              </div>
            ) : null}
          </div>

          {dataTersaring.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  {definisi.columns.map((column) => (
                    <TableHead key={column.key}>{column.label}</TableHead>
                  ))}
                  {tampilkanAksi ? <TableHead>Aksi</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {dataTersaring.map((row) => (
                  <TableRow key={row.id}>
                    {definisi.columns.map((column) => (
                      <TableCell key={column.key}>
                        {nilaiTampilan(row, column)}
                        {row.is_demo === 1 && column.key === definisi.columns[0]?.key ? (
                          <span className="ml-2 text-xs text-muted-foreground">
                            Demo
                          </span>
                        ) : null}
                      </TableCell>
                    ))}
                    {tampilkanAksi ? (
                      <TableCell>
                        <div className="flex items-center gap-1">
                          {definisi.modul === "siswa" ? (
                            <Button asChild variant="ghost" size="sm">
                              <Link href={`/master/siswa/${row.id}`}>Detail</Link>
                            </Button>
                          ) : null}
                          {definisi.modul === "guru" ? (
                            <Button asChild variant="ghost" size="sm">
                              <Link href={`/master/guru/${row.id}`}>Detail</Link>
                            </Button>
                          ) : null}
                          {!definisi.hanyaBaca ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Ubah ${String(row.nama ?? row.kode ?? "")}`}
                              onClick={() => bukaForm(row)}
                            >
                              <Pencil aria-hidden="true" />
                            </Button>
                          ) : null}
                          {definisi.arsipkan ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={
                                row.diarsipkan_pada ? "Pulihkan arsip" : "Arsipkan data"
                              }
                              onClick={() => void ubahArsip(row)}
                            >
                              {row.diarsipkan_pada ? (
                                <ArchiveRestore aria-hidden="true" />
                              ) : (
                                <Archive aria-hidden="true" />
                              )}
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="rounded-xl border border-dashed px-6 py-12 text-center">
              <p className="font-medium">
                {pencarian || tampilkanArsip
                  ? "Data tidak ditemukan."
                  : "Belum ada data."}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {pencarian
                  ? "Ubah kata kunci pencarian atau filter."
                  : "Data akan tampil di sini setelah ditambahkan."}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {dapatMengubah && !definisi.hanyaBaca ? (
        <Dialog open={dialogTerbuka} onOpenChange={setDialogTerbuka}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {barisEdit ? `Ubah ${definisi.judul}` : `Tambah ${definisi.judul}`}
              </DialogTitle>
              <DialogDescription>
                Isi data dengan benar. Kolom wajib ditandai pada formulir.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={simpan} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                {definisi.fields.map((field) => {
                  const required =
                    Boolean(field.required) ||
                    (Boolean(field.requiredOnCreate) && !barisEdit);
                  return (
                    <div
                      key={field.name}
                      className={
                        field.type === "checkbox" ? "sm:col-span-2" : undefined
                      }
                    >
                      <FormField
                        field={field}
                        value={form[field.name] ?? ""}
                        required={required}
                        onChange={(value) =>
                          setForm((current) => ({
                            ...current,
                            [field.name]: value,
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogTerbuka(false)}
                  disabled={sedangMenyimpan}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={sedangMenyimpan}>
                  {sedangMenyimpan ? "Menyimpan..." : "Simpan"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
