"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Plus, RotateCcw, Search, Trash2, UsersRound } from "lucide-react";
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

type Member = {
  id: number;
  siswaId: number;
  nis: string;
  nama: string;
  mulaiPada: string;
  selesaiPada: string | null;
  status: string;
};

type Activity = {
  id: number;
  nama: string;
  deskripsi: string;
  pembinaId: number;
  pembina: string;
  hari: number;
  mulaiPukul: string;
  selesaiPukul: string;
  ruangan: string | null;
  status: string;
  jumlahAnggota: number;
  isDemo: number;
  diarsipkanPada: string | null;
  anggota: Member[];
};

type Option = { id: number; nama: string };
type StudentOption = Option & { nis: string };
type Data = {
  items: Activity[];
  pembina: Option[];
  siswa: StudentOption[];
};

type ActivityForm = {
  nama: string;
  deskripsi: string;
  pembina_id: string;
  hari: string;
  mulai_pukul: string;
  selesai_pukul: string;
  ruangan: string;
  status: string;
};

const emptyActivity: ActivityForm = {
  nama: "",
  deskripsi: "",
  pembina_id: "",
  hari: "1",
  mulai_pukul: "15:00",
  selesai_pukul: "16:00",
  ruangan: "",
  status: "aktif",
};

const hari = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function pesanError(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "pesan" in value &&
    typeof value.pesan === "string"
    ? value.pesan
    : "Permintaan ekstrakurikuler belum dapat diproses.";
}

function validData(value: unknown): value is { data: Data } {
  if (typeof value !== "object" || value === null || !("data" in value)) {
    return false;
  }
  const data = value.data;
  return (
    typeof data === "object" &&
    data !== null &&
    "items" in data &&
    Array.isArray(data.items) &&
    "pembina" in data &&
    Array.isArray(data.pembina) &&
    "siswa" in data &&
    Array.isArray(data.siswa)
  );
}

async function sendJson(method: string, body: object) {
  const response = await fetch("/api/ekstrakurikuler", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error("Respons server tidak dapat dibaca.");
  }
  if (!response.ok) throw new Error(pesanError(result));
}

export function ExtracurricularPanel({
  dataAwal,
  dapatMengubah,
}: {
  dataAwal: Data;
  dapatMengubah: boolean;
}) {
  const [data, setData] = useState(dataAwal);
  const [form, setForm] = useState(emptyActivity);
  const [mengedit, setMengedit] = useState<number | null>(null);
  const [anggotaBaru, setAnggotaBaru] = useState({
    ekstrakurikuler_id: "",
    siswa_id: "",
    mulai_pada: new Date().toISOString().slice(0, 10),
  });
  const [cari, setCari] = useState("");
  const [tampilkanArsip, setTampilkanArsip] = useState(false);
  const [sedangMemuat, setSedangMemuat] = useState(false);

  async function muatData(arsip = tampilkanArsip) {
    const response = await fetch(
      `/api/ekstrakurikuler${arsip ? "?arsip=1" : ""}`,
      { cache: "no-store" },
    );
    let result: unknown;
    try {
      result = await response.json();
    } catch {
      throw new Error("Respons data ekstrakurikuler tidak dapat dibaca.");
    }
    if (!response.ok || !validData(result)) {
      throw new Error(pesanError(result));
    }
    setData(result.data);
  }

  async function simpanKegiatan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSedangMemuat(true);
    try {
      await sendJson(mengedit === null ? "POST" : "PATCH", {
        ...form,
        ...(mengedit === null ? {} : { id: mengedit }),
      });
      await muatData();
      setForm(emptyActivity);
      setMengedit(null);
      toast.success(mengedit === null ? "Kegiatan ditambahkan." : "Kegiatan diperbarui.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Kegiatan belum dapat disimpan.");
    } finally {
      setSedangMemuat(false);
    }
  }

  async function simpanAnggota(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSedangMemuat(true);
    try {
      await sendJson("POST", { aksi: "anggota", ...anggotaBaru });
      await muatData();
      toast.success("Siswa ditambahkan sebagai anggota.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Anggota belum dapat ditambahkan.");
    } finally {
      setSedangMemuat(false);
    }
  }

  async function ubahStatusAnggota(member: Member, status: "nonaktif" | "keluar") {
    const tanggalKeluar = window.prompt(
      "Tanggal keluar (YYYY-MM-DD):",
      new Date().toISOString().slice(0, 10),
    );
    if (tanggalKeluar === null) return;
    setSedangMemuat(true);
    try {
      await sendJson("PATCH", {
        aksi: "status_anggota",
        id: member.id,
        status,
        selesai_pada: tanggalKeluar,
      });
      await muatData();
      toast.success("Status keanggotaan diperbarui.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Status anggota belum dapat diperbarui.");
    } finally {
      setSedangMemuat(false);
    }
  }

  async function ubahArsip(activity: Activity, restore: boolean) {
    setSedangMemuat(true);
    try {
      await sendJson("PATCH", {
        id: activity.id,
        aksi: restore ? "pulihkan" : "arsipkan",
      });
      await muatData();
      toast.success(restore ? "Kegiatan dipulihkan." : "Kegiatan diarsipkan.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Status arsip belum dapat diperbarui.");
    } finally {
      setSedangMemuat(false);
    }
  }

  const kegiatanTampil = data.items.filter((item) => {
    const matchSearch = `${item.nama} ${item.pembina} ${item.ruangan ?? ""}`
      .toLocaleLowerCase("id")
      .includes(cari.toLocaleLowerCase("id"));
    return matchSearch && (tampilkanArsip || item.diarsipkanPada === null);
  });

  return (
    <div className="space-y-6">
      {dapatMengubah ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{mengedit === null ? "Tambah kegiatan" : "Ubah kegiatan"}</CardTitle>
              <p className="text-sm text-muted-foreground">
                Atur pembina, jadwal, dan tempat kegiatan.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={simpanKegiatan} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="ekskul-nama">Nama kegiatan</Label>
                  <Input id="ekskul-nama" required maxLength={150} value={form.nama} onChange={(event) => setForm({ ...form, nama: event.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ekskul-pembina">Pembina</Label>
                  <select id="ekskul-pembina" required value={form.pembina_id} onChange={(event) => setForm({ ...form, pembina_id: event.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="">Pilih guru/pegawai</option>
                    {data.pembina.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.nama}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ekskul-hari">Hari</Label>
                  <select id="ekskul-hari" value={form.hari} onChange={(event) => setForm({ ...form, hari: event.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                    {hari.map((name, index) => <option key={name} value={index}>{name}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="ekskul-mulai">Mulai</Label>
                    <Input id="ekskul-mulai" type="time" required value={form.mulai_pukul} onChange={(event) => setForm({ ...form, mulai_pukul: event.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ekskul-selesai">Selesai</Label>
                    <Input id="ekskul-selesai" type="time" required value={form.selesai_pukul} onChange={(event) => setForm({ ...form, selesai_pukul: event.target.value })} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ekskul-ruangan">Ruangan</Label>
                  <Input id="ekskul-ruangan" maxLength={100} value={form.ruangan} onChange={(event) => setForm({ ...form, ruangan: event.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ekskul-status">Status</Label>
                  <select id="ekskul-status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
                <div className="space-y-2 sm:col-span-2 lg:col-span-4">
                  <Label htmlFor="ekskul-deskripsi">Deskripsi</Label>
                  <textarea id="ekskul-deskripsi" maxLength={2000} value={form.deskripsi} onChange={(event) => setForm({ ...form, deskripsi: event.target.value })} className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" />
                </div>
                <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
                  <Button type="submit" disabled={sedangMemuat || !data.pembina.length}>
                    <Plus aria-hidden="true" />{sedangMemuat ? "Menyimpan..." : "Simpan kegiatan"}
                  </Button>
                  {mengedit !== null ? (
                    <Button type="button" variant="outline" onClick={() => { setMengedit(null); setForm(emptyActivity); }}>Batal ubah</Button>
                  ) : null}
                  {!data.pembina.length ? <p className="self-center text-sm text-muted-foreground">Tambahkan guru/pegawai aktif terlebih dahulu.</p> : null}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tambah anggota</CardTitle>
              <p className="text-sm text-muted-foreground">Keanggotaan aktif tercatat sebagai riwayat pada kegiatan.</p>
            </CardHeader>
            <CardContent>
              <form onSubmit={simpanAnggota} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="anggota-kegiatan">Kegiatan</Label>
                  <select id="anggota-kegiatan" required value={anggotaBaru.ekstrakurikuler_id} onChange={(event) => setAnggotaBaru({ ...anggotaBaru, ekstrakurikuler_id: event.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="">Pilih kegiatan</option>
                    {data.items.filter((item) => item.status === "aktif" && item.isDemo === 0 && !item.diarsipkanPada).map((item) => <option key={item.id} value={item.id}>{item.nama}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="anggota-siswa">Siswa</Label>
                  <select id="anggota-siswa" required value={anggotaBaru.siswa_id} onChange={(event) => setAnggotaBaru({ ...anggotaBaru, siswa_id: event.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="">Pilih siswa</option>
                    {data.siswa.map((student) => <option key={student.id} value={student.id}>{student.nis} — {student.nama}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="anggota-mulai">Tanggal mulai</Label>
                  <Input id="anggota-mulai" type="date" required value={anggotaBaru.mulai_pada} onChange={(event) => setAnggotaBaru({ ...anggotaBaru, mulai_pada: event.target.value })} />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={sedangMemuat || !data.siswa.length || !data.items.some((item) => item.status === "aktif" && item.isDemo === 0 && !item.diarsipkanPada)}>
                    <UsersRound aria-hidden="true" /> Tambahkan anggota
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Daftar kegiatan dan anggota</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Jumlah anggota dihitung dari keanggotaan aktif.</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="cari-ekskul">Cari kegiatan</Label>
              <div className="relative">
                <Search aria-hidden="true" className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input id="cari-ekskul" value={cari} onChange={(event) => setCari(event.target.value)} className="pl-9" placeholder="Nama, pembina, ruangan" />
              </div>
            </div>
            <label className="flex h-9 items-center gap-2 text-sm">
              <input type="checkbox" checked={tampilkanArsip} onChange={async (event) => {
                setTampilkanArsip(event.target.checked);
                try {
                  await muatData(event.target.checked);
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Data belum dapat dimuat.");
                }
              }} />
              Tampilkan arsip
            </label>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {kegiatanTampil.length ? kegiatanTampil.map((activity) => {
            const isArchived = activity.diarsipkanPada !== null;
            const locked = activity.isDemo === 1 || isArchived;
            return (
              <article key={activity.id} className="rounded-xl border p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{activity.nama}</h3>
                      {activity.isDemo ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Demo</span> : null}
                      {isArchived ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Diarsipkan</span> : null}
                      <span className="rounded-full border px-2 py-0.5 text-xs capitalize">{activity.status}</span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {activity.pembina} · {hari[activity.hari]}, {activity.mulaiPukul}–{activity.selesaiPukul}
                      {activity.ruangan ? ` · ${activity.ruangan}` : ""}
                    </p>
                    {activity.deskripsi ? <p className="mt-2 text-sm">{activity.deskripsi}</p> : null}
                    <p className="mt-2 text-sm font-medium">{activity.jumlahAnggota} anggota aktif</p>
                  </div>
                  {dapatMengubah && activity.isDemo === 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {isArchived ? (
                        <Button type="button" variant="outline" size="sm" disabled={sedangMemuat} onClick={() => void ubahArsip(activity, true)}><RotateCcw aria-hidden="true" /> Pulihkan</Button>
                      ) : (
                        <>
                          <Button type="button" variant="outline" size="sm" disabled={sedangMemuat} onClick={() => {
                            setMengedit(activity.id);
                            setForm({
                              nama: activity.nama,
                              deskripsi: activity.deskripsi,
                              pembina_id: String(activity.pembinaId),
                              hari: String(activity.hari),
                              mulai_pukul: activity.mulaiPukul,
                              selesai_pukul: activity.selesaiPukul,
                              ruangan: activity.ruangan ?? "",
                              status: activity.status,
                            });
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}><Pencil aria-hidden="true" /> Ubah</Button>
                          <Button type="button" variant="outline" size="sm" disabled={sedangMemuat} onClick={() => void ubahArsip(activity, false)}><Trash2 aria-hidden="true" /> Arsipkan</Button>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
                {activity.anggota.length ? (
                  <div className="mt-4 overflow-x-auto rounded-lg border">
                    <table className="w-full min-w-[560px] text-left text-sm">
                      <thead className="bg-muted/50">
                        <tr><th className="px-3 py-2 font-medium">NIS</th><th className="px-3 py-2 font-medium">Nama siswa</th><th className="px-3 py-2 font-medium">Mulai</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Keluar</th></tr>
                      </thead>
                      <tbody>
                        {activity.anggota.map((member) => (
                          <tr key={member.id} className="border-t">
                            <td className="px-3 py-2">{member.nis}</td>
                            <td className="px-3 py-2">{member.nama}</td>
                            <td className="px-3 py-2">{member.mulaiPada}</td>
                            <td className="px-3 py-2 capitalize">{member.status}</td>
                            <td className="px-3 py-2">
                              {dapatMengubah && member.status === "aktif" && !locked ? (
                                <div className="flex gap-2">
                                  <Button type="button" variant="outline" size="sm" disabled={sedangMemuat} onClick={() => void ubahStatusAnggota(member, "nonaktif")}>Nonaktifkan</Button>
                                  <Button type="button" variant="outline" size="sm" disabled={sedangMemuat} onClick={() => void ubahStatusAnggota(member, "keluar")}>Tandai keluar</Button>
                                </div>
                              ) : member.selesaiPada ?? "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="mt-3 text-sm text-muted-foreground">Belum ada anggota.</p>}
              </article>
            );
          }) : <p className="rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">Belum ada kegiatan yang sesuai. Tambahkan kegiatan setelah menyiapkan guru/pegawai aktif.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
