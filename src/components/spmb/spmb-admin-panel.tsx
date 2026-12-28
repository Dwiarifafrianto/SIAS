"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Download, Plus, Search, UserRoundPlus } from "lucide-react";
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
import type {
  SpmbApplicant,
  SpmbCycle,
  SpmbStatus,
} from "@/lib/spmb";

type SchoolYear = { id: number; nama: string };
type SchoolClass = { id: number; nama: string; tingkat: number };
type PermissionFlags = {
  ubah: boolean;
  verifikasi: boolean;
  seleksi: boolean;
};
type ApiData = {
  gelombang: SpmbCycle[];
  pendaftar: SpmbApplicant[];
};
type ApiResponse = { data: ApiData };

const statusLabel: Record<SpmbStatus, string> = {
  diajukan: "Diajukan",
  perlu_perbaikan: "Perlu perbaikan",
  terverifikasi: "Terverifikasi",
  dalam_seleksi: "Dalam seleksi",
  diterima: "Diterima",
  tidak_diterima: "Tidak diterima",
  registrasi_ulang: "Registrasi ulang",
};

const transitions: Record<SpmbStatus, SpmbStatus[]> = {
  diajukan: ["perlu_perbaikan", "terverifikasi"],
  perlu_perbaikan: ["terverifikasi"],
  terverifikasi: ["dalam_seleksi"],
  dalam_seleksi: ["diterima", "tidak_diterima"],
  diterima: ["registrasi_ulang"],
  tidak_diterima: [],
  registrasi_ulang: [],
};

function messageFrom(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "pesan" in value &&
    typeof value.pesan === "string"
    ? value.pesan
    : "Permintaan belum dapat diproses.";
}

function validApiData(value: unknown): value is ApiResponse {
  if (typeof value !== "object" || value === null || !("data" in value)) {
    return false;
  }
  const data = value.data;
  return (
    typeof data === "object" &&
    data !== null &&
    "gelombang" in data &&
    Array.isArray(data.gelombang) &&
    "pendaftar" in data &&
    Array.isArray(data.pendaftar)
  );
}

async function sendJson(url: string, method: string, body: object) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result: unknown = await response.json();
  if (!response.ok) throw new Error(messageFrom(result));
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function ApplicantDetails({
  applicant,
  permissions,
  classes,
  schoolYears,
  reload,
}: {
  applicant: SpmbApplicant;
  permissions: PermissionFlags;
  classes: SchoolClass[];
  schoolYears: SchoolYear[];
  reload: () => Promise<void>;
}) {
  const [status, setStatus] = useState<SpmbStatus>(
    transitions[applicant.status][0] ?? applicant.status,
  );
  const [note, setNote] = useState("");
  const [stage, setStage] = useState("");
  const [selectionResult, setSelectionResult] = useState("menunggu");
  const [selectionNote, setSelectionNote] = useState("");
  const [documentReview, setDocumentReview] = useState<Record<number, string>>({});
  const [documentNotes, setDocumentNotes] = useState<Record<number, string>>({});
  const [nis, setNis] = useState("");
  const [classId, setClassId] = useState("");
  const [yearId, setYearId] = useState(
    schoolYears[0]?.id.toString() ?? "",
  );
  const [enrollmentDate, setEnrollmentDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      await reload();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Permintaan belum dapat diproses.",
      );
    } finally {
      setBusy(false);
    }
  }

  const possibleStatuses = transitions[applicant.status].filter((nextStatus) =>
    nextStatus === "perlu_perbaikan" || nextStatus === "terverifikasi"
      ? permissions.verifikasi
      : permissions.seleksi,
  );

  return (
    <details className="rounded-lg border p-4">
      <summary className="cursor-pointer font-medium">
        Detail pendaftar — {applicant.nomorPendaftaran}
      </summary>
      <div className="mt-4 space-y-6">
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Jenis kelamin / lahir</dt>
            <dd>
              {applicant.jenisKelamin === "L" ? "Laki-laki" : "Perempuan"},{" "}
              {applicant.tanggalLahir}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">NISN</dt>
            <dd>{applicant.nisn ?? "Belum diisi"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Orang tua/wali</dt>
            <dd>
              {applicant.waliNama} ({applicant.waliHubungan})
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Kontak wali</dt>
            <dd>
              {applicant.waliTelepon}
              {applicant.waliEmail ? ` · ${applicant.waliEmail}` : ""}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">Alamat</dt>
            <dd>{applicant.alamat}</dd>
          </div>
          {applicant.catatan ? (
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">Catatan terakhir</dt>
              <dd>{applicant.catatan}</dd>
            </div>
          ) : null}
        </dl>

        <section className="space-y-3">
          <h3 className="font-semibold">Dokumen</h3>
          {applicant.documents.length ? (
            <ul className="space-y-3">
              {applicant.documents.map((document) => (
                <li
                  key={document.id}
                  className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <Link
                      className="break-all text-sm font-medium text-primary underline-offset-4 hover:underline"
                      href={`/api/spmb/admin/dokumen/${document.id}`}
                      target="_blank"
                    >
                      <Download aria-hidden="true" className="mr-1 inline size-4" />
                      {document.namaAsli}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {document.status} · {(document.ukuran / 1024).toFixed(0)} KB
                      {document.catatan ? ` · ${document.catatan}` : ""}
                    </p>
                  </div>
                  {permissions.verifikasi ? (
                    <div className="flex flex-wrap gap-2">
                      <select
                        aria-label={`Status dokumen ${document.namaAsli}`}
                        value={documentReview[document.id] ?? "diterima"}
                        onChange={(event) =>
                          setDocumentReview((current) => ({
                            ...current,
                            [document.id]: event.target.value,
                          }))
                        }
                        className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
                      >
                        <option value="diterima">Diterima</option>
                        <option value="perlu_perbaikan">Perlu perbaikan</option>
                      </select>
                      <Input
                        aria-label={`Catatan dokumen ${document.namaAsli}`}
                        value={documentNotes[document.id] ?? ""}
                        onChange={(event) =>
                          setDocumentNotes((current) => ({
                            ...current,
                            [document.id]: event.target.value,
                          }))
                        }
                        maxLength={1000}
                        placeholder="Catatan"
                        className="w-40"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          void run(() =>
                            sendJson(
                              `/api/spmb/admin/dokumen/${document.id}`,
                              "PATCH",
                              {
                                status: documentReview[document.id] ?? "diterima",
                                catatan: documentNotes[document.id] ?? "",
                              },
                            ),
                          )
                        }
                      >
                        Simpan pemeriksaan
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Pendaftar tidak melampirkan dokumen.
            </p>
          )}
        </section>

        {possibleStatuses.length ? (
          <section className="space-y-3 border-t pt-4">
            <h3 className="font-semibold">Perbarui status</h3>
            <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
              <select
                aria-label="Status berikutnya"
                value={status}
                onChange={(event) => setStatus(event.target.value as SpmbStatus)}
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
              >
                {possibleStatuses.map((next) => (
                  <option key={next} value={next}>
                    {statusLabel[next]}
                  </option>
                ))}
              </select>
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={1000}
                placeholder="Catatan (wajib untuk perbaikan/penolakan)"
              />
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    sendJson(
                      `/api/spmb/admin/${applicant.id}/status`,
                      "PATCH",
                      { status, catatan: note },
                    ),
                  )
                }
              >
                Simpan status
              </Button>
            </div>
          </section>
        ) : null}

        {permissions.seleksi &&
        (applicant.status === "terverifikasi" ||
          applicant.status === "dalam_seleksi") ? (
          <section className="space-y-3 border-t pt-4">
            <h3 className="font-semibold">Tahapan seleksi</h3>
            {applicant.seleksi.length ? (
              <ul className="list-inside list-disc text-sm text-muted-foreground">
                {applicant.seleksi.map((selection) => (
                  <li key={selection.id}>
                    {selection.tahap}: {selection.hasil}
                    {selection.catatan ? ` — ${selection.catatan}` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(event: FormEvent<HTMLFormElement>) => {
                event.preventDefault();
                void run(async () => {
                  await sendJson(
                    `/api/spmb/admin/${applicant.id}/seleksi`,
                    "POST",
                    {
                      tahap: stage,
                      hasil: selectionResult,
                      catatan: selectionNote,
                    },
                  );
                  setStage("");
                  setSelectionNote("");
                });
              }}
            >
              <Input
                value={stage}
                onChange={(event) => setStage(event.target.value)}
                maxLength={100}
                placeholder="Nama tahap, misalnya tes wawancara"
                required
              />
              <select
                value={selectionResult}
                onChange={(event) => setSelectionResult(event.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="menunggu">Menunggu</option>
                <option value="lulus">Lulus</option>
                <option value="tidak_lulus">Tidak lulus</option>
              </select>
              <Input
                value={selectionNote}
                onChange={(event) => setSelectionNote(event.target.value)}
                maxLength={1000}
                placeholder="Catatan (opsional)"
              />
              <Button type="submit" disabled={busy}>
                Catat tahap seleksi
              </Button>
            </form>
          </section>
        ) : null}

        {permissions.ubah && applicant.status === "registrasi_ulang" ? (
          <section className="space-y-3 border-t pt-4">
            <h3 className="font-semibold">Konversi menjadi siswa</h3>
            {applicant.siswaId ? (
              <p className="text-sm text-muted-foreground">
                Sudah dikonversi menjadi siswa #{applicant.siswaId}.
              </p>
            ) : (
              <form
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                onSubmit={(event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  void run(() =>
                    sendJson(
                      `/api/spmb/admin/${applicant.id}/konversi`,
                      "POST",
                      {
                        nis,
                        kelas_id: classId || null,
                        tahun_ajaran_id: classId ? yearId || null : null,
                        mulai_pada: classId ? enrollmentDate : null,
                      },
                    ),
                  );
                }}
              >
                <Input
                  aria-label="NIS siswa"
                  value={nis}
                  onChange={(event) => setNis(event.target.value)}
                  maxLength={50}
                  placeholder="NIS baru"
                  required
                />
                <select
                  aria-label="Tahun ajaran penempatan"
                  value={yearId}
                  required={Boolean(classId)}
                  onChange={(event) => setYearId(event.target.value)}
                  className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Tanpa penempatan kelas</option>
                  {schoolYears.map((year) => (
                    <option key={year.id} value={year.id}>
                      {year.nama}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Kelas penempatan"
                  value={classId}
                  required={Boolean(classId)}
                  onChange={(event) => setClassId(event.target.value)}
                  className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Tanpa penempatan kelas</option>
                  {classes.map((schoolClass) => (
                    <option key={schoolClass.id} value={schoolClass.id}>
                      {schoolClass.nama} — tingkat {schoolClass.tingkat}
                    </option>
                  ))}
                </select>
                <Input
                  aria-label="Tanggal mulai penempatan"
                  type="date"
                  value={enrollmentDate}
                  onChange={(event) => setEnrollmentDate(event.target.value)}
                />
                <Button type="submit" disabled={busy}>
                  <UserRoundPlus aria-hidden="true" />
                  Buat data siswa
                </Button>
              </form>
            )}
          </section>
        ) : null}

        <section className="space-y-2 border-t pt-4">
          <h3 className="font-semibold">Riwayat status</h3>
          <ol className="space-y-1 text-sm text-muted-foreground">
            {applicant.riwayat.map((history, index) => (
              <li key={`${history.dibuatPada}-${index}`}>
                {formatDate(history.dibuatPada)} —{" "}
                {history.statusSebelumnya
                  ? `${statusLabel[history.statusSebelumnya as SpmbStatus] ?? history.statusSebelumnya} → `
                  : ""}
                {statusLabel[history.statusBaru as SpmbStatus] ??
                  history.statusBaru}
                {history.catatan ? `: ${history.catatan}` : ""}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </details>
  );
}

export function SpmbAdminPanel({
  gelombang: initialCycles,
  pendaftar: initialApplicants,
  tahunAjaran,
  kelas,
  izin,
}: {
  gelombang: SpmbCycle[];
  pendaftar: SpmbApplicant[];
  tahunAjaran: SchoolYear[];
  kelas: SchoolClass[];
  izin: PermissionFlags;
}) {
  const [cycles, setCycles] = useState(initialCycles);
  const [applicants, setApplicants] = useState(initialApplicants);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [busy, setBusy] = useState(false);

  async function reload(nextSearch = search, nextStatus = statusFilter) {
    const params = new URLSearchParams();
    if (nextSearch.trim()) params.set("cari", nextSearch.trim());
    if (nextStatus) params.set("status", nextStatus);
    const query = params.toString();
    const response = await fetch(
      `/api/spmb/admin${query ? `?${query}` : ""}`,
      { cache: "no-store" },
    );
    const result: unknown = await response.json();
    if (!response.ok) throw new Error(messageFrom(result));
    if (!validApiData(result)) throw new Error("Respons SPMB tidak sesuai format.");
    setCycles(result.data.gelombang);
    setApplicants(result.data.pendaftar);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      await reload();
      toast.success("Perubahan SPMB berhasil disimpan.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Permintaan belum dapat diproses.",
      );
    } finally {
      setBusy(false);
    }
  }

  const demoCount = useMemo(
    () => applicants.filter((applicant) => applicant.isDemo === 1).length,
    [applicants],
  );

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(() => reload(search, statusFilter));
  }

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">
          Penerimaan Murid Baru
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Kelola gelombang, berkas, seleksi, dan registrasi ulang pendaftar.
          Data demo diberi label dan tidak masuk hitungan publik.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Gelombang pendaftaran</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {cycles.length ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Gelombang</TableHead>
                    <TableHead>Tahun ajaran</TableHead>
                    <TableHead>Periode</TableHead>
                    <TableHead>Pendaftar / kuota</TableHead>
                    <TableHead>Status</TableHead>
                    {izin.ubah ? <TableHead>Aksi</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cycles.map((cycle) => (
                    <TableRow key={cycle.id}>
                      <TableCell className="font-medium">
                        {cycle.nama}
                        {cycle.isDemo ? (
                          <span className="ml-2 text-xs text-muted-foreground">
                            Demo
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>{cycle.tahunAjaran}</TableCell>
                      <TableCell>
                        {cycle.mulaiPendaftaran} – {cycle.akhirPendaftaran}
                      </TableCell>
                      <TableCell>
                        {cycle.jumlahPendaftar} / {cycle.kuota}
                      </TableCell>
                      <TableCell>{cycle.status}</TableCell>
                      {izin.ubah ? (
                        <TableCell>
                          <select
                            aria-label={`Status gelombang ${cycle.nama}`}
                            value={cycle.status}
                            disabled={busy}
                            onChange={(event) =>
                              void run(() =>
                                sendJson("/api/spmb/admin", "PATCH", {
                                  id: cycle.id,
                                  status: event.target.value,
                                }),
                              )
                            }
                            className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
                          >
                            <option value="konsep">Konsep</option>
                            <option value="buka">Buka</option>
                            <option value="tutup">Tutup</option>
                          </select>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Belum ada gelombang pendaftaran.
            </p>
          )}

          {izin.ubah ? (
            <form
              className="grid gap-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={(event: FormEvent<HTMLFormElement>) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const formElement = event.currentTarget;
                void run(async () => {
                  await sendJson("/api/spmb/admin", "POST", {
                    nama: form.get("nama"),
                    tahun_ajaran_id: form.get("tahun_ajaran_id"),
                    mulai_pendaftaran: form.get("mulai_pendaftaran"),
                    akhir_pendaftaran: form.get("akhir_pendaftaran"),
                    kuota: form.get("kuota"),
                    informasi: form.get("informasi"),
                    status: form.get("status"),
                  });
                  formElement.reset();
                });
              }}
            >
              <Input name="nama" required maxLength={150} placeholder="Nama gelombang" />
              <select
                name="tahun_ajaran_id"
                required
                defaultValue=""
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="" disabled>
                  Pilih tahun ajaran
                </option>
                {tahunAjaran.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.nama}
                  </option>
                ))}
              </select>
              <Input
                name="mulai_pendaftaran"
                type="date"
                required
                aria-label="Tanggal mulai pendaftaran"
              />
              <Input
                name="akhir_pendaftaran"
                type="date"
                required
                aria-label="Tanggal akhir pendaftaran"
              />
              <Input
                name="kuota"
                type="number"
                min={1}
                max={10000}
                required
                placeholder="Kuota pendaftar"
              />
              <select
                name="status"
                defaultValue="konsep"
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="konsep">Konsep</option>
                <option value="buka">Buka</option>
                <option value="tutup">Tutup</option>
              </select>
              <Input
                name="informasi"
                maxLength={2000}
                placeholder="Informasi untuk calon murid"
                className="lg:col-span-2"
              />
              <Button type="submit" disabled={busy || tahunAjaran.length === 0}>
                <Plus aria-hidden="true" />
                Buat gelombang
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pendaftar ({applicants.length})</CardTitle>
          <p className="text-sm text-muted-foreground">
            Daftar dibatasi maksimal 500 data per hasil pencarian.
            {demoCount ? ` ${demoCount} pendaftar demo ditampilkan.` : ""}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={filter} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <div className="space-y-2">
              <Label htmlFor="spmb-cari">Cari pendaftar</Label>
              <Input
                id="spmb-cari"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                maxLength={100}
                placeholder="Nama, nomor pendaftaran, NISN, atau wali"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="spmb-filter-status">Status</Label>
              <select
                id="spmb-filter-status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="">Semua status</option>
                {Object.entries(statusLabel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <Button type="submit" variant="outline" disabled={busy}>
                <Search aria-hidden="true" />
                Terapkan
              </Button>
            </div>
          </form>

          {applicants.length ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nomor / nama</TableHead>
                    <TableHead>Gelombang</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Diajukan</TableHead>
                    <TableHead>Detail</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {applicants.map((applicant) => (
                    <TableRow                     key={`${applicant.id}-${applicant.status}`}>
                      <TableCell>
                        <p className="font-medium">{applicant.nama}</p>
                        <p className="text-xs text-muted-foreground">
                          {applicant.nomorPendaftaran}
                          {applicant.isDemo ? " · Demo" : ""}
                        </p>
                      </TableCell>
                      <TableCell>{applicant.namaGelombang}</TableCell>
                      <TableCell>
                        {statusLabel[applicant.status] ?? applicant.status}
                      </TableCell>
                      <TableCell>{formatDate(applicant.diajukanPada)}</TableCell>
                      <TableCell className="min-w-[340px]">
                        <ApplicantDetails
                          applicant={applicant}
                          permissions={izin}
                          classes={kelas}
                          schoolYears={tahunAjaran}
                          reload={reload}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed px-6 py-10 text-center">
              <p className="font-medium">Tidak ada pendaftar yang cocok.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ubah filter atau bagikan halaman pendaftaran publik di{" "}
                <a className="underline" href="/spmb">
                  /spmb
                </a>
                .
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
