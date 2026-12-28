"use client";

import { useState, type FormEvent } from "react";
import { Archive, Check, Pencil, Plus, RotateCcw, WalletCards } from "lucide-react";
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

type Frequency = "bulanan" | "semester" | "tahunan" | "sekali";
type FeeType = {
  id: number;
  nama: string;
  keterangan: string;
  frekuensi: Frequency;
  nominal: number;
  aktif: boolean;
  isDemo: number;
  diarsipkanPada: string | null;
};
type Payment = {
  id: number;
  tanggal: string;
  nominal: number;
  metode: string;
  referensi: string | null;
  catatan: string | null;
  isDemo: number;
};
type Bill = {
  id: number;
  jenisTagihanId: number;
  namaJenis: string;
  frekuensi: Frequency;
  siswaId: number;
  nis: string;
  siswa: string;
  periode: string;
  jatuhTempo: string;
  nominal: number;
  jumlahDibayar: number;
  sisa: number;
  status: "lunas" | "belum_lunas";
  isDemo: number;
  diarsipkanPada: string | null;
  pembayaran: Payment[];
};
type Data = {
  jenisTagihan: FeeType[];
  tagihan: Bill[];
  siswa: { id: number; nis: string; nama: string }[];
};
type FeeForm = {
  nama: string;
  keterangan: string;
  frekuensi: Frequency;
  nominal: string;
  aktif: boolean;
};

const emptyFee: FeeForm = {
  nama: "",
  keterangan: "",
  frekuensi: "bulanan",
  nominal: "",
  aktif: true,
};
const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const frequencyNames: Record<Frequency, string> = {
  bulanan: "Bulanan",
  semester: "Semester",
  tahunan: "Tahunan",
  sekali: "Sekali",
};

function message(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "pesan" in value &&
    typeof value.pesan === "string"
    ? value.pesan
    : "Permintaan SPP belum dapat diproses.";
}

function validData(value: unknown): value is { data: Data } {
  if (typeof value !== "object" || value === null || !("data" in value)) return false;
  const data = value.data;
  return typeof data === "object" && data !== null &&
    "jenisTagihan" in data && Array.isArray(data.jenisTagihan) &&
    "tagihan" in data && Array.isArray(data.tagihan) &&
    "siswa" in data && Array.isArray(data.siswa);
}

async function sendJson(method: string, body: object) {
  const response = await fetch("/api/spp", {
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
  if (!response.ok) throw new Error(message(result));
}

export function SppPanel({
  dataAwal,
  dapatMengubah,
  dapatMencatatPembayaran,
}: {
  dataAwal: Data;
  dapatMengubah: boolean;
  dapatMencatatPembayaran: boolean;
}) {
  const [data, setData] = useState(dataAwal);
  const [feeForm, setFeeForm] = useState(emptyFee);
  const [feeId, setFeeId] = useState<number | null>(null);
  const [billForm, setBillForm] = useState({
    jenis_tagihan_id: "",
    siswa_id: "",
    periode: "",
    jatuh_tempo: new Date().toISOString().slice(0, 10),
  });
  const [paymentForm, setPaymentForm] = useState({
    tagihan_id: "",
    tanggal: new Date().toISOString().slice(0, 10),
    nominal: "",
    metode: "tunai",
    referensi: "",
    catatan: "",
  });
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(false);

  async function reload(archived = showArchived) {
    const response = await fetch(`/api/spp${archived ? "?arsip=1" : ""}`, {
      cache: "no-store",
    });
    let result: unknown;
    try {
      result = await response.json();
    } catch {
      throw new Error("Respons data SPP tidak dapat dibaca.");
    }
    if (!response.ok || !validData(result)) throw new Error(message(result));
    setData(result.data);
  }

  async function saveFee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      await sendJson(feeId === null ? "POST" : "PATCH", {
        aksi: feeId === null ? "jenis_tagihan" : "ubah_jenis",
        ...(feeId === null ? {} : { id: feeId }),
        ...feeForm,
      });
      await reload();
      setFeeForm(emptyFee);
      setFeeId(null);
      toast.success(feeId === null ? "Jenis tagihan ditambahkan." : "Jenis tagihan diperbarui.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Jenis tagihan belum dapat disimpan.");
    } finally {
      setLoading(false);
    }
  }

  async function saveBill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      await sendJson("POST", { aksi: "tagihan", ...billForm });
      await reload();
      setBillForm((current) => ({ ...current, siswa_id: "", periode: "" }));
      toast.success("Tagihan siswa dibuat.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Tagihan belum dapat dibuat.");
    } finally {
      setLoading(false);
    }
  }

  async function savePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      await sendJson("POST", { aksi: "pembayaran", ...paymentForm });
      await reload();
      setPaymentForm((current) => ({ ...current, nominal: "", referensi: "", catatan: "" }));
      toast.success("Pembayaran berhasil dicatat.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Pembayaran belum dapat dicatat.");
    } finally {
      setLoading(false);
    }
  }

  async function changeArchive(id: number, action: string) {
    setLoading(true);
    try {
      await sendJson("PATCH", { id, aksi: action });
      await reload();
      toast.success(action.startsWith("pulihkan") ? "Data dipulihkan." : "Data diarsipkan.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Status arsip belum dapat diperbarui.");
    } finally {
      setLoading(false);
    }
  }

  const bills = data.tagihan.filter((bill) => {
    const matchSearch = `${bill.siswa} ${bill.nis} ${bill.namaJenis} ${bill.periode}`
      .toLocaleLowerCase("id")
      .includes(search.toLocaleLowerCase("id"));
    return matchSearch && (showArchived || bill.diarsipkanPada === null);
  });
  const selectedFee = data.jenisTagihan.find(
    (fee) => String(fee.id) === billForm.jenis_tagihan_id,
  );
  const payableBills = data.tagihan.filter(
    (bill) => !bill.isDemo && !bill.diarsipkanPada && bill.sisa > 0,
  );

  return (
    <div className="space-y-6">
      {dapatMengubah ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{feeId === null ? "Jenis tagihan" : "Ubah jenis tagihan"}</CardTitle>
              <p className="text-sm text-muted-foreground">Tentukan nama, frekuensi, dan nominal tagihan.</p>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveFee} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-2">
                  <Label htmlFor="jenis-spp-nama">Nama</Label>
                  <Input id="jenis-spp-nama" required maxLength={150} value={feeForm.nama} onChange={(event) => setFeeForm({ ...feeForm, nama: event.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="jenis-spp-frekuensi">Frekuensi</Label>
                  <select id="jenis-spp-frekuensi" value={feeForm.frekuensi} onChange={(event) => setFeeForm({ ...feeForm, frekuensi: event.target.value as Frequency })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                    {Object.entries(frequencyNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="jenis-spp-nominal">Nominal (Rp)</Label>
                  <Input id="jenis-spp-nominal" type="number" min={1} step={1} required value={feeForm.nominal} onChange={(event) => setFeeForm({ ...feeForm, nominal: event.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="jenis-spp-keterangan">Keterangan</Label>
                  <Input id="jenis-spp-keterangan" maxLength={1000} value={feeForm.keterangan} onChange={(event) => setFeeForm({ ...feeForm, keterangan: event.target.value })} />
                </div>
                <div className="flex items-end gap-2">
                  <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" checked={feeForm.aktif} onChange={(event) => setFeeForm({ ...feeForm, aktif: event.target.checked })} />Aktif</label>
                  <Button type="submit" disabled={loading}><Plus aria-hidden="true" />Simpan</Button>
                  {feeId !== null ? <Button type="button" variant="outline" onClick={() => { setFeeId(null); setFeeForm(emptyFee); }}>Batal</Button> : null}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Buat tagihan siswa</CardTitle>
              <p className="text-sm text-muted-foreground">Tagihan dibuat satu per siswa dan jenis pada periode yang dipilih.</p>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveBill} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="tagihan-jenis">Jenis tagihan</Label>
                  <select id="tagihan-jenis" required value={billForm.jenis_tagihan_id} onChange={(event) => setBillForm({ ...billForm, jenis_tagihan_id: event.target.value, periode: "" })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="">Pilih jenis tagihan</option>
                    {data.jenisTagihan.filter((fee) => fee.aktif && !fee.isDemo && !fee.diarsipkanPada).map((fee) => <option key={fee.id} value={fee.id}>{fee.nama} — {currency.format(fee.nominal)}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tagihan-siswa">Siswa</Label>
                  <select id="tagihan-siswa" required value={billForm.siswa_id} onChange={(event) => setBillForm({ ...billForm, siswa_id: event.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="">Pilih siswa</option>
                    {data.siswa.map((student) => <option key={student.id} value={student.id}>{student.nis} — {student.nama}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tagihan-periode">Periode</Label>
                  <Input id="tagihan-periode" required maxLength={10} placeholder={selectedFee?.frekuensi === "bulanan" ? "YYYY-MM" : selectedFee?.frekuensi === "semester" ? "YYYY-S1" : selectedFee?.frekuensi === "tahunan" ? "YYYY" : "sekali"} value={billForm.periode} onChange={(event) => setBillForm({ ...billForm, periode: event.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tagihan-jatuh-tempo">Jatuh tempo</Label>
                  <Input id="tagihan-jatuh-tempo" type="date" required value={billForm.jatuh_tempo} onChange={(event) => setBillForm({ ...billForm, jatuh_tempo: event.target.value })} />
                </div>
                <Button type="submit" disabled={loading || !data.jenisTagihan.some((fee) => fee.aktif && !fee.isDemo && !fee.diarsipkanPada) || !data.siswa.length}><Plus aria-hidden="true" />Buat tagihan</Button>
              </form>
            </CardContent>
          </Card>
        </>
      ) : null}

      {dapatMencatatPembayaran ? (
        <Card>
          <CardHeader>
            <CardTitle>Catat pembayaran</CardTitle>
            <p className="text-sm text-muted-foreground">Pembayaran sebagian diperbolehkan; sistem menolak pembayaran melebihi sisa tagihan.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={savePayment} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              <div className="space-y-2 lg:col-span-2">
                <Label htmlFor="pembayaran-tagihan">Tagihan belum lunas</Label>
                <select id="pembayaran-tagihan" required value={paymentForm.tagihan_id} onChange={(event) => setPaymentForm({ ...paymentForm, tagihan_id: event.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="">Pilih tagihan</option>
                  {payableBills.map((bill) => <option key={bill.id} value={bill.id}>{bill.nis} — {bill.siswa} · {bill.namaJenis} ({bill.periode}) · sisa {currency.format(bill.sisa)}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pembayaran-tanggal">Tanggal</Label>
                <Input id="pembayaran-tanggal" type="date" required value={paymentForm.tanggal} onChange={(event) => setPaymentForm({ ...paymentForm, tanggal: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pembayaran-nominal">Nominal (Rp)</Label>
                <Input id="pembayaran-nominal" type="number" min={1} step={1} required value={paymentForm.nominal} onChange={(event) => setPaymentForm({ ...paymentForm, nominal: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pembayaran-metode">Metode</Label>
                <select id="pembayaran-metode" value={paymentForm.metode} onChange={(event) => setPaymentForm({ ...paymentForm, metode: event.target.value })} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="tunai">Tunai</option><option value="transfer">Transfer</option><option value="lainnya">Lainnya</option>
                </select>
              </div>
              <Button type="submit" disabled={loading || payableBills.length === 0}><Check aria-hidden="true" />Simpan pembayaran</Button>
              <div className="space-y-2 lg:col-span-3">
                <Label htmlFor="pembayaran-referensi">Referensi</Label>
                <Input id="pembayaran-referensi" maxLength={150} value={paymentForm.referensi} onChange={(event) => setPaymentForm({ ...paymentForm, referensi: event.target.value })} placeholder="Nomor bukti transfer (opsional)" />
              </div>
              <div className="space-y-2 lg:col-span-3">
                <Label htmlFor="pembayaran-catatan">Catatan</Label>
                <Input id="pembayaran-catatan" maxLength={500} value={paymentForm.catatan} onChange={(event) => setPaymentForm({ ...paymentForm, catatan: event.target.value })} />
              </div>
              {!payableBills.length ? <p className="text-sm text-muted-foreground lg:col-span-6">Tidak ada tagihan aktif yang belum lunas.</p> : null}
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Jenis tagihan dan riwayat pembayaran</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Saldo dihitung dari nominal tagihan dikurangi seluruh pembayaran yang tercatat.</p>
          </div>
          <div className="flex items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="cari-spp">Cari tagihan</Label>
              <Input id="cari-spp" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nama/NIS/periode" />
            </div>
            <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" checked={showArchived} onChange={async (event) => {
              setShowArchived(event.target.checked);
              try { await reload(event.target.checked); } catch (error) {
                toast.error(error instanceof Error ? error.message : "Data SPP belum dapat dimuat.");
              }
            }} />Arsip</label>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <section className="space-y-3">
            <h3 className="font-medium">Daftar jenis tagihan</h3>
            {data.jenisTagihan.length ? data.jenisTagihan.map((fee) => {
              const archived = fee.diarsipkanPada !== null;
              return (
                <div key={fee.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">{fee.nama} {fee.isDemo ? <span className="text-xs text-muted-foreground">(Demo)</span> : null}</p>
                    <p className="text-sm text-muted-foreground">{frequencyNames[fee.frekuensi]} · {currency.format(fee.nominal)} {fee.keterangan ? `· ${fee.keterangan}` : ""}</p>
                    <p className="text-xs text-muted-foreground">{archived ? "Diarsipkan" : fee.aktif ? "Aktif" : "Nonaktif"}</p>
                  </div>
                  {dapatMengubah && !fee.isDemo ? (
                    <div className="flex gap-2">
                      {archived ? <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void changeArchive(fee.id, "pulihkan_jenis")}><RotateCcw aria-hidden="true" />Pulihkan</Button> : (
                        <>
                          <Button type="button" variant="outline" size="sm" onClick={() => {
                            setFeeId(fee.id);
                            setFeeForm({ nama: fee.nama, keterangan: fee.keterangan, frekuensi: fee.frekuensi, nominal: String(fee.nominal), aktif: fee.aktif });
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}><Pencil aria-hidden="true" />Ubah</Button>
                          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void changeArchive(fee.id, "arsipkan_jenis")}><Archive aria-hidden="true" />Arsipkan</Button>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            }) : <p className="text-sm text-muted-foreground">Belum ada jenis tagihan.</p>}
          </section>

          <section className="space-y-3">
            <h3 className="font-medium">Tagihan siswa</h3>
            {bills.length ? bills.map((bill) => {
              const archived = bill.diarsipkanPada !== null;
              return (
                <details key={bill.id} className="rounded-lg border p-3">
                  <summary className="cursor-pointer list-none">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-medium">{bill.nis} — {bill.siswa}{bill.isDemo ? <span className="ml-2 text-xs text-muted-foreground">(Demo)</span> : null}</p>
                        <p className="text-sm text-muted-foreground">{bill.namaJenis} · {bill.periode} · Jatuh tempo {bill.jatuhTempo}</p>
                      </div>
                      <div className="text-sm sm:text-right">
                        <p>{currency.format(bill.jumlahDibayar)} / {currency.format(bill.nominal)}</p>
                        <p className={bill.sisa > 0 ? "text-amber-700" : "text-green-700"}>{archived ? "Diarsipkan" : bill.status === "lunas" ? "Lunas" : `Sisa ${currency.format(bill.sisa)}`}</p>
                      </div>
                    </div>
                  </summary>
                  <div className="mt-4 space-y-3 border-t pt-3">
                    <p className="text-sm font-medium">Riwayat pembayaran</p>
                    {bill.pembayaran.length ? (
                      <ul className="space-y-2">
                        {bill.pembayaran.map((payment) => (
                          <li key={payment.id} className="flex flex-col gap-1 text-sm sm:flex-row sm:justify-between">
                            <span>{payment.tanggal} · {payment.metode} {payment.referensi ? `· ${payment.referensi}` : ""}{payment.isDemo ? " · Demo" : ""}</span>
                            <span className="font-medium">{currency.format(payment.nominal)}</span>
                            {payment.catatan ? <span className="text-muted-foreground sm:basis-full">{payment.catatan}</span> : null}
                          </li>
                        ))}
                      </ul>
                    ) : <p className="text-sm text-muted-foreground">Belum ada pembayaran.</p>}
                    <div className="flex flex-wrap gap-2">
                      {dapatMencatatPembayaran && !archived && bill.sisa > 0 && !bill.isDemo ? <Button type="button" size="sm" variant="outline" onClick={() => {
                        setPaymentForm((current) => ({ ...current, tagihan_id: String(bill.id) }));
                        document.getElementById("pembayaran-tagihan")?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }}><WalletCards aria-hidden="true" />Catat pembayaran</Button> : null}
                      {dapatMengubah && !bill.isDemo ? archived ? (
                        <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => void changeArchive(bill.id, "pulihkan_tagihan")}><RotateCcw aria-hidden="true" />Pulihkan tagihan</Button>
                      ) : (
                        <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => void changeArchive(bill.id, "arsipkan_tagihan")}><Archive aria-hidden="true" />Arsipkan tagihan</Button>
                      ) : null}
                    </div>
                  </div>
                </details>
              );
            }) : <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">Belum ada tagihan yang cocok dengan pencarian.</p>}
          </section>
        </CardContent>
      </Card>
    </div>
  );
}
