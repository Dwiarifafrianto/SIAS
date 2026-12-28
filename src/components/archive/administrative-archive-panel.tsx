"use client";

import { useState, type FormEvent } from "react";
import { Archive, Download, Pencil, RotateCcw, Upload } from "lucide-react";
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

type DocumentKind = "surat_masuk" | "surat_keluar" | "arsip";
type ArchiveRecord = {
  id: number;
  jenis: DocumentKind;
  kategori: string;
  nomorSurat: string | null;
  judul: string;
  tanggalSurat: string;
  pihakTerkait: string;
  deskripsi: string;
  namaAsli: string;
  mimeType: string;
  ukuran: number;
  isDemo: number;
  diarsipkanPada: string | null;
};
type ArchiveForm = {
  jenis: DocumentKind;
  kategori: string;
  nomor_surat: string;
  judul: string;
  tanggal_surat: string;
  pihak_terkait: string;
  deskripsi: string;
};

const emptyForm = (): ArchiveForm => ({
  jenis: "surat_masuk",
  kategori: "",
  nomor_surat: "",
  judul: "",
  tanggal_surat: new Date().toISOString().slice(0, 10),
  pihak_terkait: "",
  deskripsi: "",
});
const kindNames: Record<DocumentKind, string> = {
  surat_masuk: "Surat masuk",
  surat_keluar: "Surat keluar",
  arsip: "Arsip",
};

function message(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "pesan" in value &&
    typeof value.pesan === "string"
    ? value.pesan
    : "Permintaan surat dan arsip belum dapat diproses.";
}

function validData(value: unknown): value is { data: ArchiveRecord[] } {
  return typeof value === "object" &&
    value !== null &&
    "data" in value &&
    Array.isArray(value.data);
}

export function AdministrativeArchivePanel({
  dataAwal,
  dapatMengubah,
}: {
  dataAwal: ArchiveRecord[];
  dapatMengubah: boolean;
}) {
  const [documents, setDocuments] = useState(dataAwal);
  const [form, setForm] = useState<ArchiveForm>(emptyForm());
  const [file, setFile] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  async function reload(archived = showArchived) {
    const response = await fetch(`/api/surat-arsip${archived ? "?arsip=1" : ""}`, {
      cache: "no-store",
    });
    let result: unknown;
    try {
      result = await response.json();
    } catch {
      throw new Error("Respons data surat dan arsip tidak dapat dibaca.");
    }
    if (!response.ok || !validData(result)) throw new Error(message(result));
    setDocuments(result.data);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      if (editingId !== null) {
        const response = await fetch(`/api/surat-arsip/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
        let result: unknown;
        try {
          result = await response.json();
        } catch {
          throw new Error("Respons server tidak dapat dibaca.");
        }
        if (!response.ok) throw new Error(message(result));
      } else {
        if (!file) {
          throw new Error("Pilih file dokumen terlebih dahulu.");
        }
        const body = new FormData();
        for (const [key, value] of Object.entries(form)) body.set(key, value);
        body.set("file", file);
        const response = await fetch("/api/surat-arsip", {
          method: "POST",
          body,
        });
        let result: unknown;
        try {
          result = await response.json();
        } catch {
          throw new Error("Respons server tidak dapat dibaca.");
        }
        if (!response.ok) throw new Error(message(result));
      }
      await reload();
      setForm(emptyForm());
      setFile(null);
      setEditingId(null);
      const fileInput = document.getElementById("arsip-file");
      if (fileInput instanceof HTMLInputElement) fileInput.value = "";
      toast.success(editingId === null ? "Dokumen berhasil disimpan." : "Metadata dokumen diperbarui.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Dokumen belum dapat disimpan.");
    } finally {
      setLoading(false);
    }
  }

  async function changeArchive(document: ArchiveRecord, restore: boolean) {
    setLoading(true);
    try {
      const response = await fetch(`/api/surat-arsip/${document.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ arsipkan: !restore }),
      });
      let result: unknown;
      try {
        result = await response.json();
      } catch {
        throw new Error("Respons server tidak dapat dibaca.");
      }
      if (!response.ok) throw new Error(message(result));
      await reload();
      toast.success(restore ? "Dokumen dipulihkan." : "Dokumen diarsipkan.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Status arsip belum dapat diperbarui.");
    } finally {
      setLoading(false);
    }
  }

  const visibleDocuments = documents.filter((document) => {
    const value = `${document.judul} ${document.kategori} ${document.nomorSurat ?? ""} ${document.pihakTerkait}`
      .toLocaleLowerCase("id");
    return value.includes(search.toLocaleLowerCase("id")) &&
      (showArchived || document.diarsipkanPada === null);
  });

  return (
    <div className="space-y-6">
      {dapatMengubah ? (
        <Card>
          <CardHeader>
            <CardTitle>{editingId === null ? "Catat surat atau arsip" : "Ubah metadata dokumen"}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {editingId === null
                ? "Dokumen disimpan secara privat dan hanya dapat diunduh oleh pengguna yang berwenang."
                : "Perubahan metadata tidak mengganti file dokumen yang telah diunggah."}
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="arsip-jenis">Jenis</Label>
                <select id="arsip-jenis" value={form.jenis} onChange={(event) => setForm({ ...form, jenis: event.target.value as DocumentKind })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  {Object.entries(kindNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="arsip-kategori">Kategori</Label>
                <Input id="arsip-kategori" required maxLength={80} value={form.kategori} onChange={(event) => setForm({ ...form, kategori: event.target.value })} placeholder="Contoh: Kepegawaian" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="arsip-nomor">Nomor surat</Label>
                <Input id="arsip-nomor" maxLength={100} value={form.nomor_surat} onChange={(event) => setForm({ ...form, nomor_surat: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="arsip-tanggal">Tanggal</Label>
                <Input id="arsip-tanggal" type="date" required value={form.tanggal_surat} onChange={(event) => setForm({ ...form, tanggal_surat: event.target.value })} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="arsip-judul">Judul dokumen</Label>
                <Input id="arsip-judul" required maxLength={150} value={form.judul} onChange={(event) => setForm({ ...form, judul: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="arsip-pihak">Asal/tujuan</Label>
                <Input id="arsip-pihak" maxLength={180} value={form.pihak_terkait} onChange={(event) => setForm({ ...form, pihak_terkait: event.target.value })} />
              </div>
              <div className="space-y-2 sm:col-span-2 lg:col-span-4">
                <Label htmlFor="arsip-deskripsi">Deskripsi</Label>
                <textarea id="arsip-deskripsi" maxLength={2000} value={form.deskripsi} onChange={(event) => setForm({ ...form, deskripsi: event.target.value })} className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" />
              </div>
              {editingId === null ? (
                <div className="space-y-2 sm:col-span-2 lg:col-span-4">
                  <Label htmlFor="arsip-file">File (PDF, JPEG, atau PNG; maksimal 2 MB)</Label>
                  <Input id="arsip-file" type="file" accept="application/pdf,image/jpeg,image/png" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
                </div>
              ) : null}
              <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
                <Button type="submit" disabled={loading}>
                  {editingId === null ? <Upload aria-hidden="true" /> : <Pencil aria-hidden="true" />}
                  {loading ? "Menyimpan..." : editingId === null ? "Simpan dokumen" : "Simpan metadata"}
                </Button>
                {editingId !== null ? <Button type="button" variant="outline" onClick={() => { setEditingId(null); setForm(emptyForm()); }}>Batal</Button> : null}
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Daftar surat dan arsip</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">File tidak disajikan dari direktori publik.</p>
          </div>
          <div className="flex items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="cari-arsip">Cari dokumen</Label>
              <Input id="cari-arsip" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Judul, kategori, nomor" />
            </div>
            <label className="flex h-9 items-center gap-2 text-sm">
              <input type="checkbox" checked={showArchived} onChange={async (event) => {
                setShowArchived(event.target.checked);
                try {
                  await reload(event.target.checked);
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Data arsip belum dapat dimuat.");
                }
              }} />
              Arsip
            </label>
          </div>
        </CardHeader>
        <CardContent>
          {visibleDocuments.length ? (
            <div className="space-y-3">
              {visibleDocuments.map((document) => {
                const archived = document.diarsipkanPada !== null;
                return (
                  <article key={document.id} className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium">{document.judul}</h3>
                        <span className="rounded-full border px-2 py-0.5 text-xs">{kindNames[document.jenis]}</span>
                        {document.isDemo ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Demo</span> : null}
                        {archived ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Diarsipkan</span> : null}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {document.kategori} · {document.tanggalSurat}
                        {document.nomorSurat ? ` · ${document.nomorSurat}` : ""}
                        {document.pihakTerkait ? ` · ${document.pihakTerkait}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {document.namaAsli} · {(document.ukuran / 1024).toFixed(0)} KB
                      </p>
                      {document.deskripsi ? <p className="mt-2 text-sm">{document.deskripsi}</p> : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild type="button" variant="outline" size="sm">
                        <a href={`/api/surat-arsip/${document.id}`} download>
                          <Download aria-hidden="true" />Unduh
                        </a>
                      </Button>
                      {dapatMengubah && !document.isDemo ? archived ? (
                        <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void changeArchive(document, true)}><RotateCcw aria-hidden="true" />Pulihkan</Button>
                      ) : (
                        <>
                          <Button type="button" variant="outline" size="sm" onClick={() => {
                            setEditingId(document.id);
                            setForm({
                              jenis: document.jenis,
                              kategori: document.kategori,
                              nomor_surat: document.nomorSurat ?? "",
                              judul: document.judul,
                              tanggal_surat: document.tanggalSurat,
                              pihak_terkait: document.pihakTerkait,
                              deskripsi: document.deskripsi,
                            });
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}><Pencil aria-hidden="true" />Ubah</Button>
                          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void changeArchive(document, false)}><Archive aria-hidden="true" />Arsipkan</Button>
                        </>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : <p className="rounded-lg border border-dashed px-5 py-10 text-center text-sm text-muted-foreground">Belum ada dokumen yang sesuai. Catat surat dan unggah file untuk memulai arsip sekolah.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
