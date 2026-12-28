# Panduan rilis SIAS pada VPS Linux

Panduan ini untuk satu VPS Linux, satu proses SIAS, dan disk lokal persisten.
SQLite tidak boleh ditempatkan di NFS/network filesystem dan tidak mendukung
beberapa instance SIAS yang menulis ke file database yang sama. Jika kebutuhan
konkurensi atau ketersediaan melewati satu VPS, evaluasi PostgreSQL sebelum
menambah instance aplikasi.

## 1. Siapkan server

1. Gunakan Linux yang masih didukung, disk persisten dengan ruang untuk
   database, unggahan, dan backup, serta Node.js **24.x**.
2. Buat akun layanan tanpa hak administrator (contoh: `sias`) dan direktori
   aplikasi `/opt/sias/app`.
3. Batasi akses firewall publik ke SSH yang diperlukan dan port 80/443. Port
   Next.js hanya boleh diakses lokal melalui reverse proxy.
4. Siapkan hostname DNS dan sertifikat HTTPS sebelum membuka layanan kepada
   pengguna.

## 2. Pasang dan konfigurasi aplikasi

Sebagai akun layanan:

```bash
cd /opt/sias/app
npm ci
npm run lint
npm run typecheck
npm run build
```

Siapkan direktori persisten dan direktori logo. Jangan menghapus atau
menimpa direktori logo saat memperbarui kode:

```bash
sudo install -d -o sias -g sias -m 700 /var/lib/sias
sudo install -d -o sias -g sias -m 700 /opt/sias/app/public/uploads/logos
```

Buat `/etc/sias/sias.env`, milik root dan hanya dapat dibaca root serta grup
layanan. Isi dengan nilai rahasia yang dibuat untuk sekolah; jangan memakai
contoh kata sandi atau memasukkan rahasia ke Git:

```ini
NODE_ENV=production
SIAS_DATA_DIR=/var/lib/sias
SIAS_ADMIN_EMAIL=admin@sekolah.example
SIAS_ADMIN_PASSWORD=GANTI_DENGAN_KATA_SANDI_UNIK_MINIMAL_12_KARAKTER
```

Atur kepemilikan dan izin file konfigurasi secara ketat (contoh:
`root:sias`, mode `640`). Kata sandi awal hanya digunakan saat database
pertama kali dibuat. Setelah login pertama berhasil, ubah kata sandi melalui
aplikasi, hapus `SIAS_ADMIN_PASSWORD` dari file lingkungan, lalu mulai ulang
layanan. Mengubah variabel tersebut setelah akun dibuat tidak mengganti
kata sandi akun.

`SIAS_DATA_DIR` harus berada pada filesystem lokal persisten. Database ada di
`$SIAS_DATA_DIR/sias.db`; dokumen SPMB dan arsip privat ada di
`$SIAS_DATA_DIR/private`; backup database aplikasi ada di
`$SIAS_DATA_DIR/private/backups`. Logo sekolah tetap berada di
`public/uploads/logos` pada direktori aplikasi dan harus disimpan saat deploy.

## 3. Jalankan dengan systemd

Buat `/etc/systemd/system/sias.service`:

```ini
[Unit]
Description=SIAS school administration
After=network.target

[Service]
Type=simple
User=sias
Group=sias
WorkingDirectory=/opt/sias/app
EnvironmentFile=/etc/sias/sias.env
ExecStart=/usr/bin/npm run start -- --hostname 127.0.0.1 --port 3000
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/sias /opt/sias/app/public/uploads/logos

[Install]
WantedBy=multi-user.target
```

Pastikan lokasi Node/npm sesuai hasil `command -v npm`. Muat dan mulai layanan:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now sias
sudo systemctl status sias
sudo journalctl -u sias -n 100 --no-pager
```

Login pertama membuat database. Jika aplikasi tidak dapat menulis, periksa
kepemilikan `SIAS_DATA_DIR` dan direktori logo; jangan memberikan akses tulis
ke seluruh direktori aplikasi.

## 4. Reverse proxy dan HTTPS

Konfigurasikan Nginx atau reverse proxy setara agar hanya menerima HTTPS publik
dan meneruskan permintaan ke `127.0.0.1:3000`. Contoh blok lokasi Nginx:

```nginx
location / {
    client_max_body_size 10m;
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

Aktifkan sertifikat TLS yang valid, perpanjangan otomatis, dan redirect HTTP ke
HTTPS. Jangan mengekspos port 3000 ke Internet. Pastikan `Host` dan
`X-Forwarded-Proto` diteruskan agar pemeriksaan asal permintaan dan cookie aman
berjalan sesuai konfigurasi HTTPS.

## 5. Rilis versi baru

1. Jadwalkan waktu pemeliharaan dan buat backup database melalui menu SIAS.
2. Cadangkan direktori data dan logo ke lokasi di luar VPS.
3. Hentikan layanan sebelum mengganti file aplikasi atau melakukan operasi
   SQLite offline:

   ```bash
   sudo systemctl stop sias
   ```

4. Perbarui kode tanpa menghapus `public/uploads/logos`, jalankan `npm ci`,
   pemeriksaan lint/typecheck, dan `npm run build`.
5. Mulai layanan, lalu periksa status systemd, log, login, dashboard, dan
   halaman penting sebelum mengumumkan rilis:

   ```bash
   sudo systemctl start sias
   sudo systemctl status sias
   sudo journalctl -u sias -n 100 --no-pager
   ```

Migrasi skema berjalan otomatis saat aplikasi pertama kali mengakses database
setelah pembaruan. Jangan menghapus backup sampai verifikasi pascarilis selesai.

## 6. Backup dan uji pemulihan

- Buat backup database melalui menu **Sistem & backup** secara berkala, lalu
  salin backup keluar dari VPS dengan akses terenkripsi/terbatas.
- Backup aplikasi tidak menyertakan dokumen privat dan logo. Untuk snapshot
  konsisten seluruh data, hentikan SIAS terlebih dahulu, arsipkan seluruh
  `$SIAS_DATA_DIR` dan `public/uploads/logos`, pindahkan arsip ke media terpisah,
  lalu hidupkan kembali layanan. Pastikan layanan kembali aktif walaupun proses
  arsip gagal.
- Tetapkan masa simpan dan pantau kapasitas disk. Jangan menyimpan satu-satunya
  backup pada disk yang sama dengan database.
- Uji pemulihan pada VPS atau direktori terisolasi secara berkala. Untuk
  pemulihan penuh, hentikan layanan, simpan salinan data saat ini, pulihkan
  database beserta berkas privat dan logo dari titik waktu yang sama, periksa
  kepemilikan/izin, lalu mulai layanan dan validasi login serta data.
- Jika memakai fitur restore di aplikasi, pahami bahwa fitur tersebut hanya
  mengganti database. Pulihkan berkas unggahan terpisah jika diperlukan.

## 7. Pemeriksaan sebelum penggunaan operasional

- Pastikan hanya HTTPS dapat diakses dari Internet dan administrator telah
  mengganti kata sandi awal.
- Pastikan disk dan direktori data persisten, izin file privat ketat, serta
  backup di lokasi terpisah.
- Uji login/logout, akun dengan peran berbeda, alur pendaftaran, laporan,
  unduhan dokumen, serta pemulihan.
- Periksa log dengan `journalctl -u sias`; pantau ruang disk, status backup,
  masa berlaku TLS, dan pembaruan keamanan Node.js/Linux.
