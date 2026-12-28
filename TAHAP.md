# TAHAP — Roadmap Pengembangan SIAS

**Produk:** Sistem Informasi Administrasi Sekolah (SIAS)  
**Versi roadmap:** 1.0  
**Acuan utama:** `PRD.md`  
**Status:** Tahap 1–7 selesai; Tahap 8 berikutnya

---

## Petunjuk penggunaan dokumen

Dokumen ini mengatur urutan pengerjaan aplikasi. Simpan file ini di folder utama proyek bersama `PRD.md`.

**Aturan untuk AI coding assistant:**

1. Baca `PRD.md` dan `TAHAP.md` sebelum mulai mengerjakan tugas.
2. Kerjakan hanya tahap yang sedang diminta.
3. Jangan melompat ke tahap berikutnya sebelum kriteria selesai tahap aktif terpenuhi.
4. Jangan menghapus atau mengubah fitur yang sudah selesai tanpa alasan dan persetujuan.
5. Jika ada kebutuhan yang bertentangan, utamakan `PRD.md` dan minta klarifikasi sebelum mengubah keputusan produk.
6. Setelah mengerjakan, laporkan file yang dibuat/diubah, fitur yang selesai, cara menguji, dan masalah yang masih ada.
7. Jangan membuat tombol, menu, data, atau API palsu yang terlihat berfungsi padahal belum terhubung.
8. Pastikan aplikasi tetap dapat dijalankan dan dibangun setelah setiap tahap.

---

## Gambaran roadmap

| Tahap | Nama | Hasil utama |
|---:|---|---|
| 0 | Persiapan proyek | Struktur folder dan aturan kerja |
| 1 | Fondasi aplikasi | Next.js, tema, layout, database, autentikasi |
| 2 | Hak akses dan data master | Role, pengguna, sekolah, siswa, wali, guru, kelas |
| 3 | Dashboard dan laporan dasar | Statistik aktual dan ekspor data inti |
| 4 | Modul SPMB | Pendaftaran sampai registrasi ulang |
| 5 | Akademik dasar | Tahun ajaran, mata pelajaran, jadwal, absensi, nilai |
| 6 | Administrasi sekolah | SPP, ekstrakurikuler, surat dan arsip |
| 7 | Sistem, keamanan, dan backup | Audit, backup/restore, penguatan keamanan |
| 8 | Pengujian dan rilis MVP | Uji menyeluruh, dokumentasi, build produksi |

Tahap 5 dan 6 merupakan pengembangan lanjutan terhadap baseline MVP inti. Jika ingin mempertahankan MVP paling ramping, rilis awal dapat dilakukan setelah tahap 4 dan fitur inti tahap 7–8 selesai.

---

## Tahap 0 — Persiapan proyek

### Tujuan

Menyiapkan folder proyek, dokumen acuan, dan aturan kerja sebelum kode dibuat.

### Pekerjaan

- [ ] Buat folder utama proyek.
- [ ] Simpan `PRD.md` di folder utama.
- [ ] Simpan `TAHAP.md` di folder utama.
- [ ] Pastikan Node.js 24 tersedia.
- [ ] Siapkan Git repository jika digunakan.
- [ ] Tetapkan bahwa dokumen PRD dan roadmap menjadi acuan AI.

### Struktur awal yang diharapkan

```text
sias/
├── PRD.md
├── TAHAP.md
├── package.json
└── ...
```

### Kriteria selesai

- [ ] Kedua dokumen tersedia di folder utama.
- [ ] Versi Node.js yang digunakan adalah 24.
- [ ] Ruang kerja siap untuk inisialisasi Next.js.

---

## Tahap 1 — Fondasi aplikasi

### Tujuan

Membuat kerangka aplikasi yang bisa dijalankan, memiliki tampilan dasar, database SQLite, dan autentikasi awal.

### Pekerjaan

**Setup aplikasi**
- [ ] Buat proyek Next.js App Router dengan TypeScript.
- [ ] Pasang Tailwind CSS.
- [ ] Pasang dan konfigurasi shadcn/ui.
- [ ] Pasang lucide-react.
- [ ] Pasang Plus Jakarta Sans.
- [ ] Pasang Sonner dan next-themes.
- [ ] Buat konfigurasi tema warna utama merah melalui variabel tema.
- [ ] Buat layout responsif dasar.

**Database**
- [ ] Siapkan koneksi `node:sqlite` menggunakan `DatabaseSync`.
- [ ] Buat folder `data` secara otomatis.
- [ ] Buat file database `data/sias.db` secara otomatis.
- [ ] Buat mekanisme inisialisasi skema database.
- [ ] Aktifkan foreign key.
- [ ] Buat mekanisme versi/migrasi skema sederhana.
- [ ] Siapkan data contoh yang hanya dibuat pada database baru.

**Antarmuka**
- [ ] Buat halaman login.
- [ ] Buat layout admin dengan sidebar.
- [ ] Buat header/topbar.
- [ ] Buat area konten utama.
- [ ] Buat komponen kartu statistik.
- [ ] Buat komponen tabel, pencarian, filter, dialog, dan formulir dasar.
- [ ] Pastikan sidebar dapat digunakan di layar kecil.

**Autentikasi**
- [ ] Buat proses login email dan password.
- [ ] Hash password menggunakan bcryptjs.
- [ ] Buat tabel sesi.
- [ ] Buat token sesi acak yang aman.
- [ ] Simpan token sesi pada cookie `httpOnly`.
- [ ] Buat proses logout.
- [ ] Buat pemeriksaan sesi di server.
- [ ] Siapkan penanganan akun awal untuk pengembangan lokal.

### Kriteria selesai

- [ ] `npm install` berhasil.
- [ ] `npm run dev` berjalan.
- [ ] Database dibuat otomatis.
- [ ] Halaman login dapat dibuka.
- [ ] Login dan logout berfungsi.
- [ ] Layout admin responsif.
- [ ] `npm run build` berhasil.

---

## Tahap 2 — Hak akses dan data master

### Tujuan

Membuat pengelolaan akun, peran, profil sekolah, dan data induk utama.

### Pekerjaan

**Pengguna dan hak akses**
- [x] Buat data peran.
- [x] Buat pengelolaan pengguna.
- [x] Buat penetapan peran pengguna.
- [x] Batasi halaman berdasarkan hak akses.
- [x] Batasi API berdasarkan hak akses.
- [x] Buat status aktif/nonaktif pengguna.

**Profil sekolah**
- [x] Buat halaman profil sekolah.
- [x] Simpan nama, NPSN, alamat, logo, dan kontak.
- [x] Buat validasi data profil.

**Data siswa dan wali**
- [x] Buat daftar siswa.
- [x] Buat formulir tambah dan ubah siswa.
- [x] Buat detail siswa.
- [x] Buat pencarian dan filter siswa.
- [x] Buat status siswa.
- [x] Buat data orang tua/wali.
- [x] Hubungkan siswa dengan satu atau lebih wali.
- [x] Buat mekanisme arsip siswa.
- [x] Validasi NIS/NISN dan identitas lain sesuai kebutuhan.

**Data guru/pegawai**
- [x] Buat daftar guru/pegawai.
- [x] Buat formulir tambah dan ubah.
- [x] Buat detail guru/pegawai.
- [x] Kelola jabatan, mata pelajaran, kontak, dan status kepegawaian.

**Data kelas**
- [x] Buat daftar kelas.
- [x] Buat formulir kelas.
- [x] Atur wali kelas.
- [x] Atur kapasitas dan ruangan.
- [x] Tampilkan jumlah siswa.
- [x] Buat riwayat penempatan siswa pada kelas.

**Data akademik dasar**
- [x] Buat pengelolaan tahun ajaran.
- [x] Buat pengelolaan mata pelajaran.

### Kriteria selesai

- [x] CRUD data master berfungsi.
- [x] Pencarian dan filter berfungsi.
- [x] Validasi mencegah data penting ganda.
- [x] Relasi siswa, wali, kelas, dan guru tersimpan benar.
- [x] Pengguna hanya dapat mengakses fitur sesuai hak akses.
- [x] Data yang diarsipkan tetap dapat ditelusuri.

---

## Tahap 3 — Dashboard dan laporan dasar

### Tujuan

Menyediakan ringkasan administrasi dan laporan yang mengambil data langsung dari database.

### Pekerjaan

**Dashboard**
- [x] Tampilkan total siswa.
- [x] Tampilkan total guru/pegawai.
- [x] Tampilkan total kelas.
- [x] Tampilkan komposisi siswa laki-laki dan perempuan.
- [x] Tampilkan ringkasan agenda sekolah setelah modul kalender tersedia.
- [x] Tampilkan ringkasan SPMB setelah data pendaftar tersedia pada Tahap 4.
- [x] Tampilkan informasi bahwa data SPP belum tersedia jika modul pembayaran belum ada.
- [x] Tampilkan statistik sesuai hak akses pengguna.
- [x] Tambahkan keadaan kosong ketika belum ada data sekolah non-demo.

**Laporan**
- [x] Laporan data siswa.
- [x] Laporan data guru/pegawai.
- [x] Laporan data kelas.
- [x] Laporan pendaftar SPMB setelah modul dan skema pendaftar tersedia pada Tahap 4.
- [x] Filter laporan.
- [x] Ekspor ke Excel menggunakan ExcelJS.
- [x] Pastikan data hasil ekspor sesuai filter yang dipilih.

### Kriteria selesai

- [x] Angka dashboard berasal dari database, bukan angka statis.
- [x] Dashboard menampilkan keadaan kosong dengan benar.
- [x] Laporan data master yang tersedia dapat difilter.
- [x] File Excel dapat dibuka dan isinya sesuai untuk laporan data master.
- [x] Laporan pendaftar SPMB dapat difilter dan diekspor ke Excel.
- [x] Hak akses laporan diterapkan.

**Catatan status:** Ringkasan dashboard dan laporan SPMB kini membaca data
pendaftaran aktual, mengecualikan data demo dari statistik dashboard, dan
menandai data demo pada laporan.

**Pembaruan Tahap 5:** Dashboard menampilkan hingga lima agenda mendatang
non-demo kepada pengguna yang memiliki izin baca akademik.

---

## Tahap 4 — Modul SPMB

### Tujuan

Membuat proses penerimaan murid baru dari pendaftaran sampai calon murid diterima menjadi siswa.

### Pekerjaan

**Informasi dan pendaftaran**
- [x] Buat halaman informasi SPMB.
- [x] Buat formulir pendaftaran.
- [x] Buat nomor pendaftaran unik.
- [x] Simpan identitas calon murid.
- [x] Simpan informasi orang tua/wali.
- [x] Buat validasi formulir.
- [x] Buat unggah dokumen persyaratan.

**Pengelolaan pendaftar**
- [x] Buat daftar pendaftar.
- [x] Buat detail pendaftar.
- [x] Buat pencarian dan filter.
- [x] Buat pemeriksaan dokumen.
- [x] Buat status perlu perbaikan.
- [x] Buat proses verifikasi.

**Seleksi dan hasil**
- [x] Buat tahapan seleksi.
- [x] Simpan hasil seleksi.
- [x] Buat status diterima dan tidak diterima.
- [x] Buat halaman atau mekanisme pengumuman hasil.
- [x] Catat pengguna dan waktu perubahan status.

**Registrasi ulang**
- [x] Buat proses registrasi ulang.
- [x] Konversi pendaftar yang diterima menjadi data siswa.
- [x] Cegah pembuatan siswa ganda.
- [x] Hubungkan data orang tua/wali.
- [x] Tempatkan siswa pada tahun ajaran/kelas sesuai proses sekolah.

### Kriteria selesai

- [x] Pendaftar dapat mengirim formulir.
- [x] Dokumen tersimpan dan dapat diakses petugas berwenang.
- [x] Petugas dapat memverifikasi dan memperbarui status.
- [x] Hasil seleksi tersimpan.
- [x] Calon murid yang diterima dapat dikonversi menjadi siswa.
- [x] Proses konversi tidak menggandakan data.

**Catatan implementasi:** Periode publik harus berstatus buka, masih berada
dalam rentang tanggal, dan belum melampaui kuota. Kode hasil hanya ditampilkan
satu kali dan disimpan sebagai hash. Unggahan dibatasi ke PDF/JPEG/PNG dengan
validasi tanda tangan file, maksimal 2 MB per file dan 8 MB keseluruhan; berkas
disimpan di `data/private/spmb` dan diunduh melalui API yang memeriksa izin.
Gelombang dan pendaftar demo tidak ditampilkan pada halaman publik.

---

## Tahap 5 — Akademik dasar

### Tujuan

Menambahkan kegiatan akademik yang diperlukan untuk operasional sekolah.

### Pekerjaan

- [x] Kalender akademik dan agenda sekolah.
- [x] Pengelolaan jadwal pelajaran.
- [x] Penugasan guru pada jadwal/mata pelajaran.
- [x] Pengelolaan absensi siswa.
- [x] Rekap absensi berdasarkan siswa, kelas, dan periode.
- [x] Input nilai.
- [x] Rekap nilai siswa.
- [x] Pengelolaan prestasi siswa.

### Kriteria selesai

- [x] Jadwal terhubung dengan kelas, guru, dan mata pelajaran.
- [x] Absensi tersimpan dengan tanggal dan status yang benar.
- [x] Nilai terhubung dengan siswa dan konteks akademik.
- [x] Rekap dapat ditampilkan dan difilter.
- [x] Hak akses guru dan operator diterapkan.

**Catatan implementasi:** Akun Guru harus ditautkan ke satu profil guru aktif.
Guru hanya melihat dan mengelola jadwal yang ditugaskan kepadanya; absensi dan
nilai divalidasi terhadap roster kelas pada tanggal terkait. Kalender, jadwal,
absensi, nilai, dan prestasi demo hanya dapat dilihat. Arsip jadwal tetap
mempertahankan catatan untuk rekap historis.

---

## Tahap 6 — Administrasi sekolah

### Tujuan

Melengkapi modul kegiatan dan administrasi pendukung sekolah.

### Pekerjaan

**Ekstrakurikuler**
- [x] Data kegiatan.
- [x] Data pembina.
- [x] Jadwal kegiatan.
- [x] Anggota kegiatan.
- [x] Jumlah anggota dan status keanggotaan.

**SPP**
- [x] Pengaturan jenis/periode tagihan.
- [x] Pembuatan tagihan siswa.
- [x] Pencatatan pembayaran manual.
- [x] Riwayat pembayaran per siswa.
- [x] Status lunas/belum lunas.
- [x] Rekap pembayaran per bulan dan tahun.
- [x] Laporan pembayaran.

**Surat dan arsip**
- [x] Pencatatan surat.
- [x] Kategori arsip.
- [x] Metadata dokumen.
- [x] Unggah dan unduh dokumen sesuai hak akses.

### Kriteria selesai

- [x] Data ekstrakurikuler dan anggotanya dapat dikelola.
- [x] Tagihan dan pembayaran SPP tercatat.
- [x] Riwayat transaksi tidak hilang ketika data terkait diarsipkan.
- [x] Laporan SPP sesuai dengan transaksi yang tercatat.
- [x] Dokumen hanya dapat diakses pengguna berwenang.

**Catatan status:** Cicilan pembayaran SPP diperbolehkan dan pembayaran
melebihi sisa tagihan ditolak. Dokumen surat/arsip disimpan di direktori privat
dan diakses melalui API berizin; data demo dikecualikan dari statistik dan
laporan administrasi. Rekap SPP bulanan dan tahunan mengikuti tanggal transaksi
pembayaran; mengarsipkan tagihan tidak menghapus riwayat pembayarannya.

---

## Tahap 7 — Sistem, keamanan, dan backup

### Tujuan

Memastikan aplikasi aman, data dapat dipulihkan, dan aktivitas penting dapat ditelusuri.

### Pekerjaan

**Aktivitas**
- [x] Catat login dan logout.
- [x] Catat perubahan data penting.
- [x] Catat pengguna, waktu, dan jenis aktivitas.
- [x] Hindari menyimpan password atau token ke log.

**Keamanan**
- [x] Validasi semua input di server.
- [x] Gunakan query SQL berparameter.
- [x] Terapkan pemeriksaan hak akses di server.
- [x] Atur cookie sesi dengan benar.
- [x] Terapkan pembatasan ukuran dan tipe file unggahan.
- [x] Cegah akses langsung ke file privat.
- [x] Tangani error tanpa membocorkan informasi internal.
- [x] Tinjau perlindungan CSRF sesuai pola autentikasi dan endpoint.

**Backup dan restore**
- [x] Buat fitur backup database.
- [x] Simpan backup pada lokasi yang aman dan terpisah dari file database aktif.
- [x] Buat daftar riwayat backup.
- [x] Buat proses restore dengan konfirmasi administrator.
- [x] Pastikan database konsisten sebelum dan sesudah backup.
- [x] Uji pemulihan dari file backup.
- [x] Dokumentasikan prosedur backup dan restore.

### Kriteria selesai

- [x] Aktivitas penting tercatat.
- [x] API terlindungi.
- [x] File privat tidak dapat diakses tanpa izin.
- [x] Backup berhasil dibuat.
- [x] Restore berhasil diuji pada salinan database.
- [x] Prosedur pemulihan terdokumentasi.

---

## Tahap 8 — Pengujian dan rilis MVP

### Tujuan

Memastikan fitur yang termasuk rilis berjalan stabil dan aplikasi siap dipasang pada lingkungan penggunaan yang ditentukan.

### Pekerjaan

**Pengujian fungsional**
- [ ] Uji login dan logout.
- [ ] Uji hak akses setiap peran.
- [ ] Uji CRUD data siswa, wali, guru, dan kelas.
- [ ] Uji pencarian, filter, dan validasi.
- [ ] Uji alur SPMB dari pendaftaran sampai konversi siswa.
- [ ] Uji dashboard dan laporan.
- [ ] Uji ekspor Excel.
- [ ] Uji backup dan restore.

**Pengujian teknis**
- [ ] Jalankan `npm run build`.
- [ ] Periksa error TypeScript dan lint.
- [ ] Periksa log server.
- [ ] Uji tampilan pada lebar HP mulai 360 px.
- [ ] Uji tampilan tablet dan laptop.
- [ ] Uji keadaan kosong, loading, sukses, dan error.
- [ ] Uji data dengan jumlah yang lebih besar dari data contoh.
- [ ] Uji akses bersamaan sesuai perkiraan penggunaan.

**Persiapan rilis**
- [ ] Siapkan panduan instalasi.
- [ ] Siapkan panduan administrator.
- [ ] Siapkan prosedur backup.
- [ ] Ganti kredensial awal.
- [ ] Pastikan konfigurasi produksi aman.
- [ ] Tentukan lokasi penyimpanan database dan dokumen.
- [ ] Tentukan strategi backup di server.
- [ ] Lakukan uji pemulihan sebelum aplikasi dipakai secara operasional.

### Kriteria selesai

- [ ] Seluruh kriteria MVP pada `PRD.md` terpenuhi.
- [ ] `npm run build` berhasil tanpa error.
- [ ] Tidak ada alur MVP utama yang hanya berupa tampilan.
- [ ] Pengujian alur pengguna utama berhasil.
- [ ] Backup dan restore telah diuji.
- [ ] Dokumentasi penggunaan tersedia.
- [ ] Aplikasi siap dipasang pada lingkungan target yang telah dipilih.

---

## Format laporan setiap tahap

Setelah menyelesaikan satu tahap, AI coding assistant wajib memberikan laporan berikut:

```text
TAHAP:
STATUS: Selesai / Sebagian / Terhambat

PEKERJAAN SELESAI:
- ...

FILE DIBUAT:
- ...

FILE DIUBAH:
- ...

CARA PENGUJIAN:
1. ...
2. ...

HASIL PENGUJIAN:
- ...

MASALAH / CATATAN:
- ...

TAHAP BERIKUTNYA:
- ...
```

Jangan menandai tahap selesai jika kriteria selesai belum diuji.

---

## Prompt pembuka untuk AI coding assistant

Gunakan prompt berikut ketika mulai mengerjakan proyek:

```text
Baca dan pahami PRD.md serta TAHAP.md di folder utama proyek sebelum melakukan perubahan apa pun.

Kita sedang membangun Sistem Informasi Administrasi Sekolah (SIAS).

Aturan kerja:
1. Ikuti kebutuhan dan keputusan dalam PRD.md.
2. Ikuti urutan pekerjaan dalam TAHAP.md.
3. Kerjakan hanya Tahap 1: Fondasi aplikasi, kecuali saya meminta tahap lain.
4. Jangan membuat fitur tahap berikutnya lebih dahulu.
5. Gunakan Node.js 24, Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, dan SQLite melalui node:sqlite.
6. Buat kode yang mudah dibaca dan dipelihara pemula.
7. Jangan membuat tombol atau fitur palsu.
8. Jalankan pemeriksaan yang tersedia dan pastikan aplikasi dapat dijalankan.
9. Jangan menghapus keputusan atau fitur yang sudah disepakati tanpa meminta persetujuan.
10. Setelah selesai, berikan laporan mengikuti format laporan pada TAHAP.md.

Mulai dengan memeriksa kondisi folder proyek dan jelaskan rencana pekerjaan Tahap 1 sebelum mengubah file.
```

---

**Prinsip utama:** selesaikan satu tahap, uji hasilnya, perbarui status pekerjaan, lalu lanjut ke tahap berikutnya. `PRD.md` menjelaskan apa yang harus dibangun; `TAHAP.md` menjelaskan urutan membangunnya.
