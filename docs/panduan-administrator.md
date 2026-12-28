# Panduan administrator SIAS

## Akun dan peran

Masuk melalui `/login` dengan akun yang dibuat administrator. Buat akun
individual untuk setiap petugas melalui menu **Pengguna**; jangan memakai satu
akun bersama. Tetapkan peran sesuai tanggung jawab:

- **Administrator** mengelola seluruh aplikasi, pengguna, dan backup.
- **Operator sekolah** mengelola data master, pendaftaran SPMB, dan administrasi
  yang diberikan.
- **Guru** mendapat akses akademik sesuai profil guru dan penugasan.
- **Kepala sekolah** melihat data monitoring dan laporan.
- **Bendahara** mengelola tagihan, pembayaran, dan laporan SPP.
- **Orang tua/wali** belum memiliki portal pada MVP; jangan berikan peran ini
  untuk kebutuhan akses operasional.

Gunakan kata sandi unik dengan panjang minimal 12 karakter. Untuk akun Guru,
tautkan profil guru aktif pada saat membuat pengguna. Nonaktifkan akun yang
tidak lagi digunakan melalui menu **Pengguna**.

## Data dan pendaftaran

- Kelola siswa, wali, guru, kelas, dan tahun ajaran melalui menu **Master**.
- Data bertanda **Demo** hanya contoh, tidak mewakili data sekolah, dan tidak
  dapat diubah.
- Untuk pendaftaran baru, buat gelombang SPMB, lalu ubah statusnya menjadi
  **Buka**. Periksa setiap dokumen sebelum memverifikasi pendaftar. Catat hasil
  seleksi, ubah status menjadi **Diterima**, selesaikan daftar ulang, lalu
  konversikan pendaftar menjadi siswa.
- Periksa laporan dan ekspor Excel sebelum didistribusikan karena laporan
  dapat memuat data pribadi. Simpan berkas hanya di tempat yang berizin.

## Backup dan pemulihan

Administrator dapat menggunakan menu **Sistem & backup** untuk membuat,
memeriksa, dan memulihkan backup database.

1. Buat backup sebelum perubahan data besar atau pemutakhiran aplikasi.
2. Unduh/salin backup ke lokasi lain yang terlindungi; backup yang hanya berada
   di server yang sama tidak melindungi dari kehilangan server atau disk.
3. Backup aplikasi mencakup database SQLite saja. Cadangkan juga berkas SPMB
   dan surat/arsip di direktori `private`, serta logo sekolah di
   `public/uploads/logos`.
4. Pemulihan database mengganti semua data database ke waktu backup. Berkas
   unggahan tidak otomatis dikembalikan; pulihkan salinan berkas yang sesuai
   secara terpisah.
5. Setelah pemulihan, masuk kembali dan periksa siswa, akun, laporan, dan
   berkas yang penting.

Lakukan uji pemulihan berkala pada salinan terisolasi, bukan pada data produksi.
