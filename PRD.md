# PRD — Sistem Informasi Administrasi Sekolah (SIAS)

**Versi:** 1.0  
**Status:** Baseline disetujui untuk desain dan pengembangan  
**Jenis produk:** Web application responsif  
**Nama produk:** Sistem Informasi Administrasi Sekolah (SIAS) — nama sementara

---

## 1. Ringkasan

SIAS adalah aplikasi berbasis web untuk mengelola administrasi sekolah secara terpusat dan terintegrasi. Aplikasi membantu sekolah mengelola data siswa, orang tua/wali, guru dan pegawai, kelas, akademik, penerimaan murid baru (SPMB), pembayaran SPP, serta laporan administrasi.

### Masalah yang ingin diselesaikan

1. Administrasi sekolah belum terpusat; data tersimpan di banyak file atau media.
2. Pengelolaan data kurang efisien dan menyulitkan pencarian serta pembaruan.
3. Pembuatan laporan membutuhkan waktu karena rekap masih dilakukan secara manual.
4. Data antarbagian sekolah belum terintegrasi sehingga berisiko tidak konsisten.

### Tujuan produk

Membangun aplikasi administrasi sekolah terintegrasi yang memudahkan pengelolaan data dan aktivitas sekolah dalam satu sistem, mulai dari kesiswaan, kepegawaian, akademik, SPMB, keuangan, hingga pelaporan.

### Target pengguna

Sekolah yang membutuhkan sistem administrasi terpusat dan mudah digunakan oleh operator maupun staf sekolah.

---

## 2. Prinsip

1. Satu instalasi aplikasi digunakan untuk satu sekolah dan satu database SQLite.
2. Database disimpan sebagai satu file dan dibuat otomatis ketika aplikasi pertama kali dijalankan.
3. Pengembangan lokal dibuat sederhana menggunakan Node.js 24.
4. Tampilan modern, profesional, dan responsif.
5. Halaman administrasi dioptimalkan untuk laptop, tetapi tetap nyaman digunakan melalui tablet dan HP.
6. Kode mudah dibaca dan dipelihara oleh pengembang pemula.
7. Nama fungsi dan variabel boleh menggunakan bahasa Indonesia jika membuat kode lebih mudah dipahami.
8. Komentar singkat diberikan pada bagian penting atau yang tidak langsung jelas.
9. Data penting memiliki relasi dan riwayat yang terjaga.
10. Data siswa yang lulus atau pindah tetap dapat disimpan sebagai arsip.
11. Setiap siswa memiliki identitas internal unik.
12. Fitur dikembangkan bertahap; fitur yang belum selesai tidak boleh ditampilkan seolah-olah sudah berfungsi.

---

## 3. Stack

| Bagian | Teknologi |
|---|---|
| Runtime | Node.js 24 |
| Framework | Next.js App Router |
| Frontend | React + TypeScript |
| Styling | Tailwind CSS |
| Komponen UI | shadcn/ui (Radix UI + Tailwind) |
| Ikon | lucide-react |
| Font | Plus Jakarta Sans |
| Database | SQLite melalui `node:sqlite` (`DatabaseSync`) |
| File database | `data/sias.db` |
| Password | `bcryptjs` |
| Sesi login | Tabel sesi dan cookie `httpOnly` |
| Grafik | Recharts |
| Notifikasi | Sonner |
| Tema | next-themes |
| Ekspor Excel | ExcelJS |

### Perintah pengembangan

```bash
npm install
npm run dev
```

Aplikasi harus membuat folder `data` dan database SQLite secara otomatis jika belum tersedia.

### Catatan teknis

- Gunakan `node:sqlite` bawaan Node.js, bukan server database terpisah.
- Jangan menambahkan Prisma atau ORM lain pada baseline ini.
- Operasi database sinkron harus dibuat terstruktur dan tidak memblokir proses terlalu lama.
- Periksa kompatibilitas seluruh dependensi dengan Node.js 24 dan Next.js yang digunakan.
- Untuk deployment produksi, evaluasi kembali kesesuaian SQLite dengan lingkungan hosting, kebutuhan backup, konkurensi pengguna, dan strategi pemulihan data.

---

## 4. Peran

Aplikasi dirancang menggunakan hak akses berbasis peran (role-based access control).

| Peran | Hak akses utama |
|---|---|
| Administrator | Mengelola seluruh aplikasi, pengguna, konfigurasi, dan backup |
| Operator sekolah | Mengelola data siswa, orang tua, guru, kelas, dan administrasi |
| Guru | Mengelola fitur akademik yang diberikan, seperti jadwal, absensi, dan nilai |
| Kepala sekolah | Melihat dashboard, monitoring, dan laporan |
| Bendahara | Mengelola tagihan, pembayaran SPP, dan laporan pembayaran |
| Orang tua/wali | Melihat informasi anak, absensi, dan pembayaran apabila portal orang tua telah dikembangkan |

### Ketentuan hak akses

- Hak akses diperiksa di sisi server untuk setiap halaman dan API yang dilindungi.
- Menyembunyikan menu di antarmuka bukan pengganti pemeriksaan hak akses.
- Akun hanya memperoleh akses sesuai peran dan izin yang ditetapkan.
- Portal orang tua/wali termasuk pengembangan lanjutan dan bukan bagian MVP awal.

---

## 5. Fitur

Fitur diurutkan berdasarkan prioritas pengembangan.

### Prioritas 1 — MVP inti

| No. | Modul | Fitur utama |
|---:|---|---|
| 1 | Dashboard | Ringkasan jumlah siswa, guru, kelas, agenda, statistik SPMB, dan informasi SPP |
| 2 | Data siswa | Tambah, lihat, ubah, arsipkan, cari, dan filter data siswa |
| 3 | Data orang tua/wali | Identitas, hubungan dengan siswa, alamat, dan kontak |
| 4 | Data guru/pegawai | Identitas, jabatan, mata pelajaran, kontak, dan status kepegawaian |
| 5 | Data kelas | Nama kelas, wali kelas, kapasitas, ruangan, dan jumlah anggota |
| 6 | Tahun ajaran | Pengelolaan periode tahun ajaran |
| 7 | Mata pelajaran | Pengelolaan data mata pelajaran |
| 8 | SPMB | Pendaftaran, dokumen, verifikasi, seleksi, pengumuman, dan registrasi ulang |
| 9 | Pengguna | Pengelolaan akun dan peran pengguna |
| 10 | Profil sekolah | Nama, NPSN, alamat, logo, dan kontak sekolah |
| 11 | Laporan | Laporan data inti dan ekspor Excel |

### Detail SPMB — bagian MVP

Alur SPMB:

1. Calon murid atau petugas mengisi formulir pendaftaran.
2. Data dan dokumen persyaratan dicatat atau diunggah.
3. Petugas memeriksa kelengkapan dan memverifikasi berkas.
4. Petugas melakukan proses seleksi.
5. Hasil diumumkan dengan status yang jelas.
6. Calon murid yang diterima melakukan registrasi ulang.
7. Data calon murid yang diterima dapat dikonversi menjadi data siswa tanpa memasukkan ulang data yang sama.

Status pendaftaran yang disarankan: `draft`, `diajukan`, `perlu_perbaikan`, `terverifikasi`, `dalam_seleksi`, `diterima`, `tidak_diterima`, dan `registrasi_ulang`.

### Prioritas 2 — Akademik dan administrasi

- Kalender akademik dan agenda sekolah.
- Jadwal pelajaran.
- Absensi siswa.
- Input dan pengelolaan nilai.
- Prestasi siswa.
- Ekstrakurikuler, pembina, jadwal, dan anggota.
- Tagihan dan pembayaran SPP.
- Surat dan arsip administrasi.

### Prioritas 3 — Pengembangan lanjutan

- Lapor digital.
- Mutasi siswa.
- Kelulusan dan alumni.
- Portal orang tua/wali.
- Integrasi payment gateway.
- Notifikasi WhatsApp otomatis.
- Aplikasi Android/iOS khusus.

### Dashboard sekolah

Dashboard menampilkan informasi sesuai hak akses pengguna. Rancangan ringkasan meliputi:

- Total siswa, guru/pegawai, kelas, dan ekstrakurikuler.
- Komposisi siswa laki-laki dan perempuan.
- Rekap agenda sekolah.
- Statistik pendaftaran SPMB.
- Informasi pembayaran SPP yang tercatat.
- Grafik dan kartu statistik berdasarkan data aktual.

Dashboard tidak boleh menampilkan angka contoh sebagai data nyata setelah aplikasi digunakan dengan data sekolah sebenarnya.

### Laporan dan ekspor

MVP menyediakan laporan untuk data inti, sekurang-kurangnya:

- Data siswa.
- Data guru/pegawai.
- Data kelas.
- Data pendaftar SPMB dan hasil penerimaan.

Laporan untuk absensi, kalender akademik, ekstrakurikuler, nilai, dan pembayaran ditambahkan ketika modul terkait sudah tersedia. Ekspor menggunakan format `.xlsx`.

---

## 6. Struktur data

Seluruh tabel berada di satu database SQLite `data/sias.db`.

### Tabel utama

| Tabel | Fungsi |
|---|---|
| `sekolah` | Profil sekolah |
| `pengguna` | Akun pengguna |
| `peran` | Daftar peran pengguna |
| `sesi` | Sesi login |
| `siswa` | Data induk siswa |
| `orang_tua` | Data orang tua/wali |
| `siswa_orang_tua` | Relasi siswa dengan satu atau lebih wali |
| `guru` | Data guru dan pegawai |
| `jabatan` | Data jabatan |
| `kelas` | Data kelas |
| `anggota_kelas` | Riwayat penempatan siswa pada kelas |
| `tahun_ajaran` | Periode tahun ajaran |
| `mata_pelajaran` | Data mata pelajaran |
| `jadwal` | Jadwal pembelajaran |
| `absensi` | Catatan kehadiran siswa |
| `nilai` | Nilai akademik |
| `prestasi` | Prestasi siswa |
| `kalender_akademik` | Agenda dan kalender akademik |
| `ekstrakurikuler` | Data kegiatan ekstrakurikuler |
| `anggota_ekskul` | Relasi siswa dan ekstrakurikuler |
| `spmb_gelombang` | Periode pendaftaran dan kuota SPMB |
| `pendaftar` | Data calon murid SPMB |
| `dokumen_spmb` | Dokumen persyaratan pendaftaran |
| `seleksi_spmb` | Tahapan dan hasil seleksi |
| `spmb_riwayat_status` | Riwayat perubahan status pendaftar |
| `tagihan_spp` | Tagihan pembayaran SPP |
| `pembayaran_spp` | Catatan pembayaran SPP |
| `surat_arsip` | Surat dan arsip administrasi |
| `aktivitas` | Riwayat aktivitas pengguna |
| `backup` | Riwayat proses backup |

### Aturan data

1. Setiap tabel memiliki primary key yang unik.
2. Relasi antartabel menggunakan foreign key.
3. NIS dan NISN divalidasi agar tidak terjadi duplikasi sesuai kebijakan sekolah.
4. NISN dapat kosong untuk calon/siswa yang belum memilikinya, tetapi jika diisi harus unik.
5. Setiap siswa memiliki ID internal yang tidak berubah.
6. Riwayat penempatan kelas disimpan agar perpindahan dan kenaikan kelas dapat ditelusuri.
7. Siswa lulus atau pindah tidak dihapus permanen dari data induk.
8. Data penting menggunakan soft delete atau mekanisme arsip yang sesuai.
9. Nominal uang disimpan sebagai integer dalam satuan rupiah.
10. Password disimpan dalam bentuk hash.
11. Dokumen unggahan disimpan sebagai file di penyimpanan aplikasi, sedangkan database menyimpan metadata dan lokasi file.
12. Validasi tipe, ukuran, dan akses file diterapkan pada unggahan dokumen.
13. Kode rahasia untuk pemeriksaan hasil pendaftaran tidak disimpan sebagai
    teks biasa.

### Data contoh

Pada database baru, aplikasi membuat data contoh untuk pengujian:

- Profil sekolah contoh.
- Satu akun administrator awal.
- Beberapa siswa dan orang tua/wali.
- Beberapa guru/pegawai.
- Data kelas dan tahun ajaran.
- Data mata pelajaran.
- Data ekstrakurikuler.
- Contoh pendaftar SPMB.
- Contoh tagihan dan pembayaran SPP.
- Contoh agenda sekolah.

Data contoh harus ditandai sebagai data demo dan tidak boleh tercampur dengan data produksi. Kredensial awal hanya untuk pengembangan lokal dan wajib diganti sebelum produksi.

---

## 7. API

Semua API mengembalikan JSON, kecuali endpoint unggah file yang menggunakan `multipart/form-data`.

### Format respons sukses

```json
{
  "berhasil": true,
  "data": {}
}
```

### Format respons error

```json
{
  "pesan": "Data tidak ditemukan"
}
```

Gunakan status HTTP yang sesuai, misalnya `400`, `401`, `403`, `404`, `409`, dan `500`.

### API publik

| Endpoint | Fungsi |
|---|---|
| `POST /api/login` | Login pengguna |
| `POST /api/logout` | Logout pengguna |
| `GET /api/spmb` | Informasi SPMB yang boleh diakses publik |
| `POST /api/spmb/daftar` | Mengirim pendaftaran calon murid |

### API admin

| Endpoint | Fungsi |
|---|---|
| `GET /api/dashboard` | Data statistik dashboard |
| `/api/siswa` | CRUD data siswa |
| `/api/guru` | CRUD data guru/pegawai |
| `/api/kelas` | CRUD data kelas |
| `/api/mata-pelajaran` | CRUD mata pelajaran |
| `/api/tahun-ajaran` | CRUD tahun ajaran |
| `/api/spmb` | Pengelolaan pendaftar dan seleksi |
| `/api/absensi` | Pengelolaan absensi ketika modul tersedia |
| `/api/nilai` | Pengelolaan nilai ketika modul tersedia |
| `/api/spp` | Pengelolaan pembayaran ketika modul tersedia |
| `/api/laporan` | Pembuatan laporan |
| `/api/pengguna` | Pengelolaan pengguna |
| `/api/backup` | Backup dan pemulihan database |

### Aturan API

- Semua endpoint admin wajib memeriksa sesi login.
- Hak akses diperiksa di sisi server.
- Permintaan yang mengubah data menggunakan `Content-Type: application/json`.
- Endpoint unggah file menggunakan `multipart/form-data` dan validasi khusus.
- Input divalidasi di server.
- Gunakan parameter SQL, bukan menyusun query dari input pengguna.
- Error tidak boleh membocorkan password, token, query sensitif, atau detail internal server.

---

## 8. Data contoh

Data contoh dibuat otomatis hanya ketika database baru dibuat dan belum memiliki penanda inisialisasi.

Ketentuan:

1. Proses inisialisasi tidak boleh menggandakan data ketika server dimulai ulang.
2. Akun administrator awal dibuat dengan mekanisme kredensial sementara yang aman.
3. Password awal tidak boleh ditulis permanen di dokumentasi publik atau repository.
4. Data demo dapat dibedakan dari data sekolah sebenarnya.
5. Aplikasi menyediakan petunjuk untuk mengganti password awal.
6. Data contoh tidak boleh dimasukkan ulang ke database yang sudah berisi data pengguna.

---

## 9. Di luar versi ini

Hal-hal berikut tidak termasuk MVP:

1. Payment gateway atau pembayaran otomatis melalui bank/e-wallet.
2. Notifikasi WhatsApp otomatis.
3. Aplikasi Android/iOS khusus.
4. Integrasi otomatis dengan sistem pemerintah.
5. Banyak sekolah dalam satu instalasi/database (multi-school).
6. Struktur persetujuan dan hak akses organisasi yang sangat kompleks.
7. Integrasi perangkat absensi biometrik.
8. Portal orang tua/wali lengkap.

Fitur yang belum termasuk MVP boleh disiapkan dari sisi rancangan, tetapi tidak boleh menghambat penyelesaian fitur inti.

---

## 10. Kriteria selesai

### Instalasi dan teknis

- [ ] Menggunakan Node.js 24.
- [ ] `npm install` berhasil pada komputer baru.
- [ ] `npm run dev` berjalan tanpa langkah instalasi database tambahan.
- [ ] `npm run build` berhasil tanpa error.
- [ ] Folder dan database SQLite dibuat otomatis.
- [ ] Inisialisasi data contoh hanya berjalan satu kali.

### Fitur dan data

- [ ] Login dan logout berfungsi.
- [ ] Hak akses diperiksa di server.
- [ ] CRUD siswa, orang tua/wali, guru, dan kelas berfungsi.
- [ ] Pengelolaan tahun ajaran dan mata pelajaran berfungsi.
- [ ] SPMB menerima pendaftaran dan dokumen.
- [ ] Verifikasi, seleksi, pengumuman, dan registrasi ulang SPMB berfungsi.
- [ ] Data calon murid yang diterima dapat dikonversi menjadi data siswa.
- [ ] Dashboard menampilkan data aktual.
- [ ] Laporan inti dapat diekspor ke Excel.
- [ ] Backup dan restore telah diuji.

### Keamanan dan pengalaman pengguna

- [ ] Password di-hash.
- [ ] Cookie sesi menggunakan `httpOnly` dan konfigurasi aman saat produksi.
- [ ] Validasi input dilakukan di server.
- [ ] Aktivitas penting tercatat.
- [ ] Data penting dapat diarsipkan tanpa hilang permanen.
- [ ] Tampilan responsif untuk HP dan laptop.
- [ ] Formulir menampilkan pesan validasi yang mudah dipahami.
- [ ] Tidak ada tombol atau menu MVP yang hanya berupa tampilan tanpa fungsi.
- [ ] Pengujian alur utama berhasil dilakukan.

---

**Acuan pengembangan:** Dokumen PRD ini menjadi sumber kebutuhan utama. Sebelum mengubah struktur fitur, data, API, atau keputusan teknis, periksa dokumen ini dan perbarui PRD jika ada keputusan baru.
