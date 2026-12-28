"use client";

import {
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  AcademicModule,
  AcademicPageData,
  AcademicRow,
} from "@/lib/academic";

type Column = { key: string; label: string };
type AttendanceSheet = {
  jadwal: { kelas: string; mataPelajaran: string; guru: string };
  tanggal: string;
  siswa: { id: number; nis: string; nama: string; status: string; catatan: string }[];
};
type GradeRoster = {
  jadwal: {
    id: number;
    tahunAjaran: string;
    kelas: string;
    mataPelajaran: string;
    tahunMulai: string;
    tahunSelesai: string;
  };
  siswa: { id: number; nis: string; nama: string }[];
};

const moduleLinks: { module: AcademicModule; label: string }[] = [
  { module: "kalender", label: "Kalender" },
  { module: "jadwal", label: "Jadwal" },
  { module: "absensi", label: "Absensi" },
  { module: "nilai", label: "Nilai" },
  { module: "prestasi", label: "Prestasi" },
];

const columns: Record<AcademicModule, Column[]> = {
  kalender: [
    { key: "mulai_pada", label: "Tanggal mulai" },
    { key: "selesai_pada", label: "Tanggal selesai" },
    { key: "judul", label: "Kegiatan" },
    { key: "jenis", label: "Jenis" },
    { key: "tahun_ajaran", label: "Tahun ajaran" },
  ],
  jadwal: [
    { key: "hari", label: "Hari" },
    { key: "mulai_pukul", label: "Jam" },
    { key: "kelas", label: "Kelas" },
    { key: "mata_pelajaran", label: "Mata pelajaran" },
    { key: "guru", label: "Guru" },
    { key: "ruangan", label: "Ruangan" },
  ],
  absensi: [
    { key: "nis", label: "NIS" },
    { key: "nama", label: "Siswa" },
    { key: "kelas", label: "Kelas" },
    { key: "tahun_ajaran", label: "Tahun ajaran" },
    { key: "jumlah", label: "Pertemuan" },
    { key: "hadir", label: "Hadir" },
    { key: "sakit", label: "Sakit" },
    { key: "izin", label: "Izin" },
    { key: "alpa", label: "Alpa" },
  ],
  nilai: [
    { key: "tanggal", label: "Tanggal" },
    { key: "siswa", label: "Siswa" },
    { key: "kelas", label: "Kelas" },
    { key: "mata_pelajaran", label: "Mata pelajaran" },
    { key: "judul", label: "Penilaian" },
    { key: "jenis", label: "Jenis" },
    { key: "nilai", label: "Nilai" },
  ],
  prestasi: [
    { key: "tanggal", label: "Tanggal" },
    { key: "siswa", label: "Siswa" },
    { key: "judul", label: "Prestasi" },
    { key: "kategori", label: "Kategori" },
    { key: "tingkat", label: "Tingkat" },
    { key: "tahun_ajaran", label: "Tahun ajaran" },
  ],
};

const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const attendanceStatuses = [
  ["hadir", "Hadir"],
  ["sakit", "Sakit"],
  ["izin", "Izin"],
  ["alpa", "Alpa"],
];

function value(row: AcademicRow, key: string) {
  const result = row[key];
  return result === null || result === undefined ? "—" : String(result);
}

function isDemo(row: AcademicRow) {
  return row.is_demo === 1;
}

function rowLabel(row: AcademicRow, key: "nama" | "judul") {
  return value(row, key);
}

function defaultScheduleDate(schedule: AcademicRow | undefined) {
  if (!schedule) return "";
  const start = value(schedule, "tahun_mulai");
  const end = value(schedule, "tahun_selesai");
  const weekday = Number(schedule.hari);
  const today = new Date().toISOString().slice(0, 10);
  const candidate = today >= start && today <= end ? today : start;
  const date = new Date(`${candidate}T00:00:00.000Z`);
  for (let offset = 0; offset < 7; offset += 1) {
    if (date.toISOString().slice(0, 10) > end) return "";
    if (date.getUTCDay() === weekday) return date.toISOString().slice(0, 10);
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return "";
}

function currentDateForYear(start: string, end: string) {
  const today = new Date().toISOString().slice(0, 10);
  return today < start ? start : today > end ? end : today;
}

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, options);
  const result = (await response.json()) as {
    berhasil?: boolean;
    pesan?: string;
    data?: unknown;
  };
  if (!response.ok || result.berhasil === false) {
    throw new Error(result.pesan ?? "Permintaan gagal diproses.");
  }
  return result.data;
}

function SelectField({
  name,
  label,
  children,
  defaultValue,
  value,
  required = true,
  onChange,
}: {
  name: string;
  label: string;
  children: ReactNode;
  defaultValue?: string | number;
  value?: string | number;
  required?: boolean;
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      <select
        name={name}
        defaultValue={value === undefined ? defaultValue : undefined}
        value={value}
        required={required}
        onChange={onChange}
        className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      >
        {children}
      </select>
    </label>
  );
}

function TextField({
  name,
  label,
  type = "text",
  defaultValue,
  required = true,
  min,
  max,
  step,
  value,
  onChange,
}: {
  name: string;
  label: string;
  type?: string;
  defaultValue?: string | number;
  required?: boolean;
  min?: string | number;
  max?: string | number;
  step?: string;
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      <Input
        name={name}
        type={type}
        defaultValue={defaultValue}
        required={required}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={onChange}
      />
    </label>
  );
}

export function AcademicPanel({
  modul,
  judul,
  dataAwal,
  izin,
}: {
  modul: AcademicModule;
  judul: string;
  dataAwal: AcademicPageData;
  izin: string[];
}) {
  const [items, setItems] = useState(dataAwal.items);
  const [editing, setEditing] = useState<AcademicRow | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [filterStart, setFilterStart] = useState("");
  const [filterEnd, setFilterEnd] = useState("");
  const [filterClass, setFilterClass] = useState("");
  const [filterYear, setFilterYear] = useState("");
  const [attendanceSchedule, setAttendanceSchedule] = useState(
    dataAwal.jadwal.find((row) => !isDemo(row)),
  );
  const [attendanceDate, setAttendanceDate] = useState(() =>
    defaultScheduleDate(dataAwal.jadwal.find((row) => !isDemo(row))),
  );
  const [attendanceSheet, setAttendanceSheet] = useState<AttendanceSheet | null>(
    null,
  );
  const [gradeRoster, setGradeRoster] = useState<GradeRoster | null>(null);
  const [gradeScheduleId, setGradeScheduleId] = useState("");
  const [gradeStudentId, setGradeStudentId] = useState("");
  const [gradeDate, setGradeDate] = useState("");

  const canManage =
    modul === "absensi"
      ? izin.includes("akademik.absensi")
      : modul === "nilai"
        ? izin.includes("akademik.nilai")
        : izin.includes("akademik.ubah");
  const schedules = dataAwal.jadwal.filter((row) => !isDemo(row));
  const years = dataAwal.tahunAjaran.filter((row) => !isDemo(row));
  const classes = dataAwal.kelas.filter((row) => !isDemo(row));
  const subjects = dataAwal.mataPelajaran.filter((row) => !isDemo(row));
  const teachers = dataAwal.guru.filter((row) => !isDemo(row));
  const students = dataAwal.siswa.filter((row) => !isDemo(row));

  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id");
    return items.filter((row) => {
      if (!query) return true;
      return Object.values(row).some((entry) =>
        String(entry ?? "").toLocaleLowerCase("id").includes(query),
      );
    });
  }, [items, search]);

  async function reload(query = "") {
    const data = (await requestJson(
      `/api/akademik/${modul}${query ? `?${query}` : ""}`,
    )) as AcademicPageData;
    setItems(data.items);
  }

  async function loadAttendance() {
    if (!attendanceSchedule || !attendanceDate) {
      setError("Jadwal aktif dan tanggal yang sesuai diperlukan.");
      return;
    }
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const result = (await requestJson(
        `/api/akademik/absensi?jadwal_id=${attendanceSchedule.id}&tanggal=${attendanceDate}`,
      )) as AttendanceSheet;
      setAttendanceSheet(result);
    } catch (caught) {
      setAttendanceSheet(null);
      setError(
        caught instanceof Error ? caught.message : "Daftar absensi gagal dimuat.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadGradeRoster(scheduleId: number, date: string) {
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const result = (await requestJson(
        `/api/akademik/nilai?jadwal_id=${scheduleId}&tanggal=${date}`,
      )) as GradeRoster;
      setGradeRoster(result);
      setGradeScheduleId(String(scheduleId));
      setGradeDate(date);
    } catch (caught) {
      setGradeRoster(null);
      setError(
        caught instanceof Error ? caught.message : "Daftar siswa gagal dimuat.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const payload: Record<string, FormDataEntryValue | number> = Object.fromEntries(
        new FormData(event.currentTarget).entries(),
      );
      for (const key of [
        "tahun_ajaran_id",
        "kelas_id",
        "mata_pelajaran_id",
        "guru_id",
        "hari",
        "jadwal_id",
        "siswa_id",
        "nilai",
      ]) {
        if (payload[key] !== undefined) payload[key] = Number(payload[key]);
      }
      if (editing) payload.id = editing.id;
      await requestJson(`/api/akademik/${modul}`, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setEditing(null);
      setGradeRoster(null);
      setGradeStudentId("");
      setGradeDate("");
      setSuccess(editing ? "Perubahan berhasil disimpan." : "Data berhasil ditambahkan.");
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Data gagal disimpan.");
    } finally {
      setLoading(false);
    }
  }

  async function saveAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!attendanceSheet || !attendanceSchedule) return;
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const formData = new FormData(event.currentTarget);
      const payload = {
        jadwal_id: attendanceSchedule.id,
        tanggal: attendanceDate,
        siswa: attendanceSheet.siswa.map((student) => ({
          siswa_id: student.id,
          status: formData.get(`status_${student.id}`),
          catatan: formData.get(`catatan_${student.id}`),
        })),
      };
      await requestJson("/api/akademik/absensi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setSuccess("Absensi berhasil disimpan.");
      await reload();
      await loadAttendance();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Absensi gagal disimpan.");
    } finally {
      setLoading(false);
    }
  }

  async function archiveRecord(row: AcademicRow) {
    if (!window.confirm(`Arsipkan data "${value(row, "judul")}"?`)) return;
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      await requestJson(`/api/akademik/${modul}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, arsipkan: true }),
      });
      setSuccess("Data berhasil diarsipkan.");
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Data gagal diarsipkan.");
    } finally {
      setLoading(false);
    }
  }

  function editRecord(row: AcademicRow) {
    setError("");
    setSuccess("");
    setEditing(row);
    if (modul === "nilai") {
      setGradeRoster(null);
      setGradeScheduleId(String(row.jadwal_id));
      setGradeStudentId(String(row.siswa_id ?? ""));
      setGradeDate(String(row.tanggal ?? ""));
      void loadGradeRoster(Number(row.jadwal_id), String(row.tanggal ?? ""));
    }
  }

  async function applyRecapFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Boolean(filterStart) !== Boolean(filterEnd)) {
      setError("Tanggal awal dan akhir harus diisi bersama.");
      return;
    }
    const query = new URLSearchParams();
    if (filterStart) {
      query.set("tanggal_awal", filterStart);
      query.set("tanggal_akhir", filterEnd);
    }
    if (filterClass) query.set("kelas_id", filterClass);
    if (filterYear) query.set("tahun_ajaran_id", filterYear);
    if (search.trim()) query.set("cari", search.trim());
    setError("");
    setLoading(true);
    try {
      await reload(query.toString());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Filter gagal diterapkan.");
    } finally {
      setLoading(false);
    }
  }

  const noMasterData =
    (modul === "kalender" && years.length === 0) ||
    (modul === "jadwal" &&
      (!years.length || !classes.length || !subjects.length || !teachers.length)) ||
    (modul === "absensi" && schedules.length === 0) ||
    (modul === "nilai" && schedules.length === 0) ||
    (modul === "prestasi" && (!years.length || !students.length));

  return (
    <section className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">
          Kelola data akademik sekolah. Data contoh ditandai dan hanya dapat dilihat.
        </p>
        <nav aria-label="Modul akademik" className="mt-4 flex flex-wrap gap-2">
          {moduleLinks.map((item) => (
            <Link
              key={item.module}
              href={`/akademik/${item.module}`}
              aria-current={modul === item.module ? "page" : undefined}
              className={`rounded-md border px-3 py-2 text-sm ${
                modul === item.module
                  ? "border-primary bg-primary/10 font-medium text-primary"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-md border border-green-700/30 bg-green-700/5 p-3 text-sm text-green-800">
          {success}
        </p>
      )}

      {noMasterData && (
        <div className="rounded-lg border p-4 text-sm">
          <p className="font-medium">Data dasar untuk modul ini belum tersedia.</p>
          <p className="mt-1 text-muted-foreground">
            Lengkapi data tahun ajaran, kelas, mata pelajaran, guru, dan siswa
            terlebih dahulu sesuai modul yang dipilih.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {[
              ["Tahun ajaran", "/master/tahun-ajaran"],
              ["Kelas", "/master/kelas"],
              ["Mata pelajaran", "/master/mata-pelajaran"],
              ["Guru", "/master/guru"],
              ["Siswa", "/master/siswa"],
            ].map(([label, href]) => (
              <Link key={href} className="text-primary underline" href={href}>
                {label}
              </Link>
            ))}
          </div>
        </div>
      )}

      {modul === "absensi" && (
        <div className="space-y-4 rounded-lg border p-4">
          <h2 className="font-semibold">Catat absensi kelas</h2>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <SelectField
              name="jadwal_absensi"
              label="Jadwal"
              defaultValue={attendanceSchedule?.id ?? ""}
              required={false}
              onChange={(event) => {
                const selected = schedules.find(
                  (row) => row.id === Number(event.currentTarget.value),
                );
                setAttendanceSchedule(selected);
                setAttendanceDate(defaultScheduleDate(selected));
                setAttendanceSheet(null);
              }}
            >
              <option value="">Pilih jadwal</option>
              {schedules.map((row) => (
                <option key={row.id} value={row.id}>
                  {dayNames[Number(row.hari)]} · {value(row, "mulai_pukul")} · {value(row, "kelas")} · {value(row, "mata_pelajaran")}
                </option>
              ))}
            </SelectField>
            <TextField
              name="tanggal_absensi"
              label="Tanggal"
              type="date"
              required={false}
              value={attendanceDate}
              onChange={(event) => {
                setAttendanceDate(event.currentTarget.value);
                setAttendanceSheet(null);
              }}
            />
            <Button
              type="button"
              disabled={loading || !attendanceSchedule || !attendanceDate}
              onClick={() => void loadAttendance()}
            >
              {loading ? "Memuat..." : "Muat daftar siswa"}
            </Button>
          </div>
          {attendanceSheet && (
            <form onSubmit={saveAttendance} className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {attendanceSheet.jadwal.kelas} · {attendanceSheet.jadwal.mataPelajaran} · {attendanceSheet.tanggal}
              </p>
              {attendanceSheet.siswa.length === 0 ? (
                <p className="rounded-md bg-muted p-3 text-sm">
                  Belum ada siswa aktif pada kelas dan tanggal ini.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="border-b text-muted-foreground">
                      <tr>
                        <th className="p-2">NIS</th>
                        <th className="p-2">Nama siswa</th>
                        <th className="p-2">Status</th>
                        <th className="p-2">Catatan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendanceSheet.siswa.map((student) => (
                        <tr key={student.id} className="border-b">
                          <td className="p-2">{student.nis}</td>
                          <td className="p-2">{student.nama}</td>
                          <td className="p-2">
                            <select
                              name={`status_${student.id}`}
                              defaultValue={student.status}
                              required
                              className="h-9 rounded-md border bg-background px-2"
                            >
                              <option value="">Pilih status</option>
                              {attendanceStatuses.map(([status, label]) => (
                                <option key={status} value={status}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2">
                            <Input
                              name={`catatan_${student.id}`}
                              defaultValue={student.catatan}
                              maxLength={500}
                              aria-label={`Catatan ${student.nama}`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {canManage && attendanceSheet.siswa.length > 0 && (
                <Button disabled={loading}>
                  {loading ? "Menyimpan..." : "Simpan absensi"}
                </Button>
              )}
              {!canManage && (
                <p className="text-sm text-muted-foreground">
                  Akun ini hanya dapat melihat lembar absensi.
                </p>
              )}
            </form>
          )}
        </div>
      )}

      {modul !== "absensi" && canManage && (
        <details open={Boolean(editing)} className="rounded-lg border p-4">
          <summary className="cursor-pointer font-semibold">
            {editing ? `Ubah ${judul.toLowerCase()}` : `Tambah ${judul.toLowerCase()}`}
          </summary>
          {noMasterData ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Lengkapi data dasar di atas sebelum menambahkan data akademik.
            </p>
          ) : (
            <form
              key={`${modul}-${editing?.id ?? "baru"}`}
              onSubmit={saveRecord}
              className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {modul === "kalender" && (
                <>
                  <SelectField name="tahun_ajaran_id" label="Tahun ajaran" defaultValue={editing?.tahun_ajaran_id ?? years[0]?.id}>
                    {years.map((row) => <option key={row.id} value={row.id}>{rowLabel(row, "nama")}</option>)}
                  </SelectField>
                  <TextField name="judul" label="Nama kegiatan" defaultValue={editing?.judul as string | undefined} />
                  <SelectField name="jenis" label="Jenis kegiatan" defaultValue={editing?.jenis as string | undefined}>
                    <option value="agenda">Agenda</option><option value="ujian">Ujian</option><option value="libur">Libur</option><option value="rapat">Rapat</option><option value="lainnya">Lainnya</option>
                  </SelectField>
                  <TextField name="mulai_pada" label="Tanggal mulai" type="date" defaultValue={editing?.mulai_pada as string | undefined} />
                  <TextField name="selesai_pada" label="Tanggal selesai" type="date" defaultValue={editing?.selesai_pada as string | undefined} />
                  <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Deskripsi<textarea name="deskripsi" maxLength={2000} defaultValue={editing?.deskripsi as string | undefined} className="min-h-20 rounded-md border bg-background p-3 text-sm" /></label>
                </>
              )}
              {modul === "jadwal" && (
                <>
                  <SelectField name="tahun_ajaran_id" label="Tahun ajaran" defaultValue={editing?.tahun_ajaran_id ?? years[0]?.id}>
                    {years.map((row) => <option key={row.id} value={row.id}>{rowLabel(row, "nama")}</option>)}
                  </SelectField>
                  <SelectField name="kelas_id" label="Kelas" defaultValue={editing?.kelas_id ?? classes[0]?.id}>
                    {classes.map((row) => <option key={row.id} value={row.id}>{rowLabel(row, "nama")}</option>)}
                  </SelectField>
                  <SelectField name="mata_pelajaran_id" label="Mata pelajaran" defaultValue={editing?.mata_pelajaran_id ?? subjects[0]?.id}>
                    {subjects.map((row) => <option key={row.id} value={row.id}>{rowLabel(row, "nama")}</option>)}
                  </SelectField>
                  <SelectField name="guru_id" label="Guru" defaultValue={editing?.guru_id ?? teachers[0]?.id}>
                    {teachers.map((row) => <option key={row.id} value={row.id}>{rowLabel(row, "nama")}</option>)}
                  </SelectField>
                  <SelectField name="hari" label="Hari" defaultValue={editing?.hari ?? 1}>
                    {dayNames.map((day, index) => <option key={day} value={index}>{day}</option>)}
                  </SelectField>
                  <TextField name="mulai_pukul" label="Jam mulai" type="time" defaultValue={editing?.mulai_pukul as string | undefined} />
                  <TextField name="selesai_pukul" label="Jam selesai" type="time" defaultValue={editing?.selesai_pukul as string | undefined} />
                  <TextField name="ruangan" label="Ruangan" required={false} defaultValue={editing?.ruangan as string | undefined} />
                </>
              )}
              {modul === "nilai" && (
                <>
                  <SelectField
                    name="jadwal_id"
                    label="Jadwal/mata pelajaran"
                    defaultValue={editing?.jadwal_id ?? gradeScheduleId}
                    onChange={(event) => {
                      const selected = schedules.find(
                        (row) => row.id === Number(event.currentTarget.value),
                      );
                      setGradeRoster(null);
                      setGradeScheduleId(event.currentTarget.value);
                      setGradeStudentId("");
                      setGradeDate(
                        selected
                          ? currentDateForYear(
                              value(selected, "tahun_mulai"),
                              value(selected, "tahun_selesai"),
                            )
                          : "",
                      );
                    }}
                  >
                    <option value="">Pilih jadwal</option>
                    {schedules.map((row) => <option key={row.id} value={row.id}>{value(row, "kelas")} · {value(row, "mata_pelajaran")} · {value(row, "guru")}</option>)}
                  </SelectField>
                  <div className="flex items-end">
                    <Button type="button" variant="outline" disabled={loading || !gradeScheduleId || !gradeDate} onClick={() => void loadGradeRoster(Number(gradeScheduleId), gradeDate)}>
                      Muat siswa dari kelas
                    </Button>
                  </div>
                  <SelectField name="siswa_id" label="Siswa" value={gradeStudentId} onChange={(event) => setGradeStudentId(event.currentTarget.value)} required>
                    <option value="">Pilih siswa</option>
                    {(gradeRoster?.siswa ?? []).map((student) => <option key={student.id} value={student.id}>{student.nis} · {student.nama}</option>)}
                  </SelectField>
                  <TextField name="judul" label="Nama penilaian" defaultValue={editing?.judul as string | undefined} />
                  <SelectField name="jenis" label="Jenis penilaian" defaultValue={editing?.jenis as string | undefined}>
                    <option value="tugas">Tugas</option><option value="ulangan">Ulangan</option><option value="praktik">Praktik</option><option value="proyek">Proyek</option><option value="lainnya">Lainnya</option>
                  </SelectField>
                  <TextField name="nilai" label="Nilai (0–100)" type="number" min={0} max={100} step="0.01" defaultValue={editing?.nilai as number | undefined} />
                  <TextField name="tanggal" label="Tanggal penilaian" type="date" value={gradeDate} onChange={(event) => {
                    setGradeDate(event.currentTarget.value);
                    setGradeRoster(null);
                    setGradeStudentId("");
                  }} />
                  <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Catatan<textarea name="catatan" maxLength={1000} defaultValue={editing?.catatan as string | undefined} className="min-h-20 rounded-md border bg-background p-3 text-sm" /></label>
                  {gradeRoster && gradeRoster.siswa.length === 0 && (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      Tidak ada siswa aktif pada kelas untuk tanggal penilaian ini.
                    </p>
                  )}
                </>
              )}
              {modul === "prestasi" && (
                <>
                  <SelectField name="siswa_id" label="Siswa" defaultValue={editing?.siswa_id ?? students[0]?.id}>
                    {students.map((row) => <option key={row.id} value={row.id}>{value(row, "nis")} · {rowLabel(row, "nama")}</option>)}
                  </SelectField>
                  <SelectField name="tahun_ajaran_id" label="Tahun ajaran" defaultValue={editing?.tahun_ajaran_id ?? years[0]?.id}>
                    {years.map((row) => <option key={row.id} value={row.id}>{rowLabel(row, "nama")}</option>)}
                  </SelectField>
                  <TextField name="judul" label="Nama prestasi" defaultValue={editing?.judul as string | undefined} />
                  <SelectField name="kategori" label="Kategori" defaultValue={editing?.kategori as string | undefined}>
                    <option value="akademik">Akademik</option><option value="nonakademik">Nonakademik</option>
                  </SelectField>
                  <SelectField name="tingkat" label="Tingkat" defaultValue={editing?.tingkat as string | undefined}>
                    {["sekolah", "kecamatan", "kabupaten", "provinsi", "nasional", "internasional"].map((level) => <option key={level} value={level}>{level[0].toUpperCase() + level.slice(1)}</option>)}
                  </SelectField>
                  <TextField name="tanggal" label="Tanggal prestasi" type="date" defaultValue={editing?.tanggal as string | undefined} />
                  <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Deskripsi<textarea name="deskripsi" maxLength={2000} defaultValue={editing?.deskripsi as string | undefined} className="min-h-20 rounded-md border bg-background p-3 text-sm" /></label>
                </>
              )}
              <div className="flex items-end gap-2">
                <Button disabled={loading || (modul === "nilai" && !gradeRoster?.siswa.length)}>
                  {loading ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah data"}
                </Button>
                {editing && (
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                    Batal
                  </Button>
                )}
              </div>
            </form>
          )}
        </details>
      )}

      {modul === "absensi" || modul === "nilai" ? (
        <form onSubmit={applyRecapFilters} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <h2 className="font-semibold sm:col-span-2 lg:col-span-6">
            {modul === "absensi" ? "Rekap absensi" : "Rekap nilai siswa"}
          </h2>
          <TextField name="filter_awal" label="Tanggal awal" type="date" required={false} value={filterStart} onChange={(event) => setFilterStart(event.currentTarget.value)} />
          <TextField name="filter_akhir" label="Tanggal akhir" type="date" required={false} value={filterEnd} onChange={(event) => setFilterEnd(event.currentTarget.value)} />
          <SelectField name="filter_kelas" label="Kelas" required={false} defaultValue={filterClass} onChange={(event) => setFilterClass(event.currentTarget.value)}>
            <option value="">Semua kelas</option>
            {classes.map((row) => <option key={row.id} value={row.id}>{rowLabel(row, "nama")}</option>)}
          </SelectField>
          <SelectField name="filter_tahun" label="Tahun ajaran" required={false} defaultValue={filterYear} onChange={(event) => setFilterYear(event.currentTarget.value)}>
            <option value="">Semua tahun</option>
            {years.map((row) => <option key={row.id} value={row.id}>{rowLabel(row, "nama")}</option>)}
          </SelectField>
          <label className="grid gap-1.5 text-sm font-medium">{modul === "absensi" ? "Cari siswa" : "Cari nilai"}<Input value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder={modul === "absensi" ? "Nama atau NIS" : "Nama, NIS, penilaian, mapel"} /></label>
          <Button disabled={loading}>{loading ? "Memuat..." : "Terapkan filter"}</Button>
        </form>
      ) : (
        <div className="max-w-sm">
          <Input value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder={`Cari ${judul.toLowerCase()}...`} aria-label={`Cari ${judul.toLowerCase()}`} />
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        {visibleItems.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {search ? "Tidak ada data yang cocok dengan pencarian." : "Belum ada data untuk ditampilkan."}
          </p>
        ) : (
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b bg-muted/40 text-muted-foreground">
              <tr>
                {columns[modul].map((column) => <th key={column.key} className="p-3 font-medium">{column.label}</th>)}
                <th className="p-3 font-medium">Status</th>
                {canManage && <th className="p-3 font-medium">Tindakan</th>}
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((row) => (
                <tr key={`${row.id}-${row.is_demo}`} className="border-b last:border-0">
                  {columns[modul].map((column) => (
                    <td key={column.key} className="p-3">
                      {column.key === "hari"
                        ? dayNames[Number(row.hari)] ?? "—"
                        : column.key === "mulai_pukul"
                          ? `${value(row, "mulai_pukul")}–${value(row, "selesai_pukul")}`
                          : value(row, column.key)}
                    </td>
                  ))}
                  <td className="p-3">
                    {isDemo(row) ? (
                      <span className="rounded-full bg-muted px-2 py-1 text-xs">Demo</span>
                    ) : (
                      <span className="text-muted-foreground">Aktif</span>
                    )}
                  </td>
                  {canManage && (
                    <td className="p-3">
                      {isDemo(row) ? (
                        <span className="text-xs text-muted-foreground">Hanya lihat</span>
                      ) : (
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" disabled={loading} onClick={() => editRecord(row)}>Ubah</Button>
                          {modul !== "nilai" && modul !== "absensi" && (
                            <Button size="sm" variant="outline" disabled={loading} onClick={() => void archiveRecord(row)}>Arsipkan</Button>
                          )}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {!canManage && (
        <p className="text-sm text-muted-foreground">
          Anda memiliki akses baca untuk modul ini.
        </p>
      )}
    </section>
  );
}
