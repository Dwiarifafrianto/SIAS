"use client";

import { useState, type FormEvent } from "react";
import { Archive, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Option = { id: number; nama: string };
type GuardianLink = {
  id: number;
  nama: string;
  telepon: string | null;
  email: string | null;
  hubungan: string;
  utama: number;
};
type ClassPlacement = {
  id: number;
  mulai_pada: string;
  selesai_pada: string | null;
  kelas_id: number;
  nama_kelas: string;
  tahun_ajaran_id: number;
  nama_tahun_ajaran: string;
};

export type StudentDetail = {
  nama: string;
  nis: string;
  nisn: string | null;
  status: string;
  dapatMengubah: boolean;
  guardiansAwal: GuardianLink[];
  placementsAwal: ClassPlacement[];
  guardiansTersedia: Option[];
  classes: Option[];
  schoolYears: Option[];
};

function pesanApi(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "pesan" in value &&
    typeof value.pesan === "string"
    ? value.pesan
    : "Permintaan belum berhasil. Silakan coba lagi.";
}

export function StudentDetailPanel({
  studentId,
  detail,
}: {
  studentId: number;
  detail: StudentDetail;
}) {
  const [guardians, setGuardians] = useState(detail.guardiansAwal);
  const [placements, setPlacements] = useState(detail.placementsAwal);
  const [sedangMenyimpan, setSedangMenyimpan] = useState(false);

  async function muatWali() {
    const response = await fetch(`/api/siswa/${studentId}/wali`, {
      cache: "no-store",
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      throw new Error(pesanApi(result));
    }
    if (
      typeof result !== "object" ||
      result === null ||
      !("data" in result) ||
      typeof result.data !== "object" ||
      result.data === null ||
      !("items" in result.data) ||
      !Array.isArray(result.data.items)
    ) {
      throw new Error("Respons data wali tidak valid.");
    }
    setGuardians(result.data.items as GuardianLink[]);
  }

  async function muatPenempatan() {
    const response = await fetch(`/api/siswa/${studentId}/kelas`, {
      cache: "no-store",
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      throw new Error(pesanApi(result));
    }
    if (
      typeof result !== "object" ||
      result === null ||
      !("data" in result) ||
      typeof result.data !== "object" ||
      result.data === null ||
      !("items" in result.data) ||
      !Array.isArray(result.data.items)
    ) {
      throw new Error("Respons riwayat kelas tidak valid.");
    }
    setPlacements(result.data.items as ClassPlacement[]);
  }

  async function tambahWali(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSedangMenyimpan(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch(`/api/siswa/${studentId}/wali`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orang_tua_id: Number(form.get("orang_tua_id")),
          hubungan: form.get("hubungan"),
          utama: form.get("utama") === "on",
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(pesanApi(result));
      }
      await muatWali();
      formElement.reset();
      toast.success("Relasi orang tua/wali berhasil disimpan.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Relasi wali belum berhasil.");
    } finally {
      setSedangMenyimpan(false);
    }
  }

  async function hapusWali(guardianId: number) {
    try {
      const response = await fetch(`/api/siswa/${studentId}/wali`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orang_tua_id: guardianId }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(pesanApi(result));
      }
      await muatWali();
      toast.success("Relasi orang tua/wali berhasil dihapus.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Relasi wali belum berhasil dihapus.");
    }
  }

  async function tambahPenempatan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSedangMenyimpan(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch(`/api/siswa/${studentId}/kelas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelas_id: Number(form.get("kelas_id")),
          tahun_ajaran_id: Number(form.get("tahun_ajaran_id")),
          mulai_pada: form.get("mulai_pada"),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(pesanApi(result));
      }
      await muatPenempatan();
      formElement.reset();
      toast.success("Penempatan kelas berhasil disimpan.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Penempatan kelas belum berhasil.");
    } finally {
      setSedangMenyimpan(false);
    }
  }

  async function akhiriPenempatan(event: FormEvent<HTMLFormElement>, placementId: number) {
    event.preventDefault();
    setSedangMenyimpan(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/siswa/${studentId}/kelas`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: placementId,
          selesai_pada: form.get("selesai_pada"),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(pesanApi(result));
      }
      await muatPenempatan();
      toast.success("Penempatan kelas berhasil diakhiri.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Penempatan kelas belum berhasil diakhiri.");
    } finally {
      setSedangMenyimpan(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Identitas siswa</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-sm text-muted-foreground">Nama</p>
            <p className="font-medium">{detail.nama}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">NIS</p>
            <p className="font-medium">{detail.nis}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">NISN</p>
            <p className="font-medium">{detail.nisn ?? "—"}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Status</p>
            <p className="font-medium">{detail.status}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Orang tua/wali</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {guardians.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama</TableHead>
                  <TableHead>Hubungan</TableHead>
                  <TableHead>Kontak</TableHead>
                  <TableHead>Status</TableHead>
                  {detail.dapatMengubah ? <TableHead>Aksi</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {guardians.map((guardian) => (
                  <TableRow key={guardian.id}>
                    <TableCell>{guardian.nama}</TableCell>
                    <TableCell>{guardian.hubungan}</TableCell>
                    <TableCell>{guardian.telepon ?? guardian.email ?? "—"}</TableCell>
                    <TableCell>{guardian.utama ? "Wali utama" : "—"}</TableCell>
                    {detail.dapatMengubah ? (
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Hapus relasi ${guardian.nama}`}
                          onClick={() => void hapusWali(guardian.id)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">Belum ada wali terhubung.</p>
          )}

          {detail.dapatMengubah ? (
            detail.guardiansTersedia.length ? (
              <form
                onSubmit={tambahWali}
                className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="orang_tua_id">Orang tua/wali</Label>
                  <select
                    id="orang_tua_id"
                    name="orang_tua_id"
                    required
                    defaultValue=""
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    <option value="" disabled>
                      Pilih orang tua/wali
                    </option>
                    {detail.guardiansTersedia.map((guardian) => (
                      <option key={guardian.id} value={guardian.id}>
                        {guardian.nama}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="hubungan">Hubungan</Label>
                  <select
                    id="hubungan"
                    name="hubungan"
                    required
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    <option value="Ayah">Ayah</option>
                    <option value="Ibu">Ibu</option>
                    <option value="Wali">Wali</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 self-end pb-2 text-sm">
                  <input type="checkbox" name="utama" className="size-4 accent-primary" />
                  Jadikan wali utama
                </label>
                <Button type="submit" disabled={sedangMenyimpan} className="self-end">
                  <Plus aria-hidden="true" />
                  Simpan relasi
                </Button>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">
                Tambahkan data orang tua/wali sebelum menghubungkannya.
              </p>
            )
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Riwayat kelas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {placements.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tahun ajaran</TableHead>
                  <TableHead>Kelas</TableHead>
                  <TableHead>Mulai</TableHead>
                  <TableHead>Selesai</TableHead>
                  {detail.dapatMengubah ? <TableHead>Aksi</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {placements.map((placement) => (
                  <TableRow key={placement.id}>
                    <TableCell>{placement.nama_tahun_ajaran}</TableCell>
                    <TableCell>{placement.nama_kelas}</TableCell>
                    <TableCell>{placement.mulai_pada}</TableCell>
                    <TableCell>{placement.selesai_pada ?? "Aktif"}</TableCell>
                    {detail.dapatMengubah ? (
                      <TableCell>
                        {placement.selesai_pada ? (
                          "—"
                        ) : (
                          <form
                            onSubmit={(event) =>
                              void akhiriPenempatan(event, placement.id)
                            }
                            className="flex flex-wrap items-center gap-2"
                          >
                            <Input
                              name="selesai_pada"
                              type="date"
                              required
                              aria-label={`Tanggal selesai ${placement.nama_kelas}`}
                              className="w-40"
                            />
                            <Button
                              type="submit"
                              variant="outline"
                              size="sm"
                              disabled={sedangMenyimpan}
                            >
                              <Archive aria-hidden="true" />
                              Akhiri
                            </Button>
                          </form>
                        )}
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">Belum ada riwayat kelas.</p>
          )}

          {detail.dapatMengubah ? (
            <form
              onSubmit={tambahPenempatan}
              className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-2">
                <Label htmlFor="kelas_id">Kelas</Label>
                <select
                  id="kelas_id"
                  name="kelas_id"
                  required
                  defaultValue=""
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="" disabled>
                    Pilih kelas
                  </option>
                  {detail.classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tahun_ajaran_id">Tahun ajaran</Label>
                <select
                  id="tahun_ajaran_id"
                  name="tahun_ajaran_id"
                  required
                  defaultValue=""
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="" disabled>
                    Pilih tahun ajaran
                  </option>
                  {detail.schoolYears.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="mulai_pada">Tanggal mulai</Label>
                <Input id="mulai_pada" name="mulai_pada" type="date" required />
              </div>
              <Button
                type="submit"
                disabled={
                  sedangMenyimpan ||
                  detail.classes.length === 0 ||
                  detail.schoolYears.length === 0
                }
                className="self-end"
              >
                <Plus aria-hidden="true" />
                Tambah penempatan
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
