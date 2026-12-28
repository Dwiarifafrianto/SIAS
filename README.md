# SIAS

Sistem Informasi Administrasi Sekolah.

## Persyaratan

- Node.js 24
- npm

## Menjalankan aplikasi

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`. Saat server pertama kali dijalankan, SIAS membuat
folder `data` dan database SQLite `data/sias.db`. Pada lingkungan lokal, akun
administrator awal dibuat otomatis dan kredensial sementara ditampilkan satu
kali pada terminal server. Simpan kata sandi tersebut dengan aman; kata sandi
tidak ditulis ke file proyek.

Untuk menentukan kredensial sebelum database dibuat, salin `.env.example` ke
`.env.local`, lalu isi `SIAS_ADMIN_EMAIL` dan `SIAS_ADMIN_PASSWORD`. Kata sandi
harus memiliki panjang 12–72 byte UTF-8. Kredensial tidak dapat diganti dengan
mengatur ulang variabel setelah akun awal dibuat.

Sebelum menjalankan aplikasi di produksi, tetapkan `SIAS_ADMIN_EMAIL` dan
`SIAS_ADMIN_PASSWORD` di lingkungan server. Kata sandi awal tidak boleh
dimasukkan ke repository atau dokumentasi publik.

## Pemeriksaan

```bash
npm run lint
npm run typecheck
npm run build
```

Halaman pendaftaran publik tersedia di `/spmb`; calon murid dapat memeriksa
status melalui `/spmb/hasil`. Petugas mengelola gelombang dan pendaftar di
`/spmb/admin` sesuai izin akun. Dokumen pendaftaran disimpan privat di
`data/private/spmb` dan hanya dapat diunduh melalui endpoint yang memeriksa
izin. Pastikan direktori `data` berada pada penyimpanan persisten dan termasuk
dalam prosedur backup sekolah.

Modul akademik tersedia melalui menu **Akademik**: kalender, jadwal, absensi,
nilai, dan prestasi. Akun berperan Guru harus ditautkan ke profil guru aktif
pada menu Pengguna agar hanya dapat mengakses jadwal yang ditugaskan kepadanya.
Data contoh ditandai dan tidak dapat diubah.

Modul administrasi tersedia melalui menu **Ekstrakurikuler**, **SPP**, dan
**Surat & arsip**. Operator mengelola kegiatan dan arsip, sedangkan Bendahara
mengelola tagihan serta pembayaran SPP. Pembayaran SPP dapat dicicil, tetapi
tidak dapat melebihi sisa tagihan. Rekap pembayaran bulanan dan tahunan tersedia
di menu **Laporan** sesuai hak akses. File surat dan arsip disimpan privat di
`data/private/arsip` dan hanya dapat diunduh melalui API berizin; sertakan
direktori `data/private` dalam penyimpanan persisten dan prosedur backup.

Tahap yang sudah selesai dan urutan pengembangan selanjutnya dicatat di
[TAHAP.md](./TAHAP.md).
