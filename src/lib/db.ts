import "server-only";

import { randomBytes } from "node:crypto";
import { chmod, mkdir } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";

type GlobalWithSiasDatabase = typeof globalThis & {
  __siasDatabasePromise?: Promise<DatabaseSync>;
};

const globalForSias = globalThis as GlobalWithSiasDatabase;
const currentSchemaVersion = 6;

const hakAkses = [
  ["sekolah.baca", "Melihat profil sekolah"],
  ["sekolah.ubah", "Mengubah profil sekolah"],
  ["pengguna.baca", "Melihat pengguna"],
  ["pengguna.ubah", "Mengelola pengguna"],
  ["peran.baca", "Melihat peran dan hak akses"],
  ["siswa.baca", "Melihat data siswa"],
  ["siswa.ubah", "Mengelola data siswa"],
  ["orang_tua.baca", "Melihat data orang tua/wali"],
  ["orang_tua.ubah", "Mengelola data orang tua/wali"],
  ["guru.baca", "Melihat data guru/pegawai"],
  ["guru.ubah", "Mengelola data guru/pegawai"],
  ["kelas.baca", "Melihat data kelas"],
  ["kelas.ubah", "Mengelola data kelas"],
  ["tahun_ajaran.baca", "Melihat tahun ajaran"],
  ["tahun_ajaran.ubah", "Mengelola tahun ajaran"],
  ["mata_pelajaran.baca", "Melihat mata pelajaran"],
  ["mata_pelajaran.ubah", "Mengelola mata pelajaran"],
] as const;

function initialAdminCredentials() {
  const isProduction = process.env.NODE_ENV === "production";
  const email = process.env.SIAS_ADMIN_EMAIL?.trim().toLowerCase() ||
    (isProduction ? "" : "admin@sias.local");
  const configuredPassword = process.env.SIAS_ADMIN_PASSWORD;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(
      "Set SIAS_ADMIN_EMAIL to a valid email before initializing the database.",
    );
  }

  if (configuredPassword) {
    const passwordBytes = Buffer.byteLength(configuredPassword, "utf8");
    if (passwordBytes < 12 || passwordBytes > 72) {
      throw new Error(
        "SIAS_ADMIN_PASSWORD must be between 12 and 72 UTF-8 bytes.",
      );
    }

    return { email, password: configuredPassword, generated: false };
  }

  if (isProduction) {
    throw new Error(
      "Set SIAS_ADMIN_EMAIL and SIAS_ADMIN_PASSWORD before the first production startup.",
    );
  }

  return {
    email,
    password: randomBytes(24).toString("base64url"),
    generated: true,
  };
}

async function migrateToVersionOne(database: DatabaseSync) {
  const credentials = initialAdminCredentials();
  const passwordHash = await bcrypt.hash(credentials.password, 12);

  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(`
      CREATE TABLE sekolah (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        nama TEXT NOT NULL,
        npsn TEXT,
        alamat TEXT,
        kontak TEXT,
        is_demo INTEGER NOT NULL DEFAULT 1 CHECK (is_demo IN (0, 1))
      );

      CREATE TABLE peran (
        id INTEGER PRIMARY KEY,
        kode TEXT NOT NULL UNIQUE,
        nama TEXT NOT NULL
      );

      CREATE TABLE pengguna (
        id INTEGER PRIMARY KEY,
        nama TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        peran_id INTEGER NOT NULL REFERENCES peran(id),
        aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
        is_demo INTEGER NOT NULL DEFAULT 1 CHECK (is_demo IN (0, 1)),
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE sesi (
        id INTEGER PRIMARY KEY,
        pengguna_id INTEGER NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        kedaluwarsa_pada TEXT NOT NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE INDEX sesi_token_hash_idx ON sesi(token_hash);
      CREATE INDEX sesi_kedaluwarsa_idx ON sesi(kedaluwarsa_pada);

      INSERT INTO peran (kode, nama) VALUES ('administrator', 'Administrator');
      INSERT INTO sekolah (id, nama, is_demo)
        VALUES (1, 'Sekolah Demo SIAS', 1);
    `);

    database
      .prepare(
        `INSERT INTO pengguna (nama, email, password_hash, peran_id, is_demo)
         VALUES (?, ?, ?, 1, ?)`,
      )
      .run(
        "Administrator SIAS",
        credentials.email,
        passwordHash,
        process.env.NODE_ENV === "production" ? 0 : 1,
      );

    database.exec("PRAGMA user_version = 1");
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }

  if (credentials.generated) {
    console.info(
      [
        "",
        "Akun administrator lokal SIAS dibuat untuk database baru.",
        `Email: ${credentials.email}`,
        `Kata sandi sementara: ${credentials.password}`,
        "Simpan kredensial ini dengan aman; kata sandi tidak disimpan sebagai teks biasa.",
        "",
      ].join("\n"),
    );
  }
}

async function migrateToVersionTwo(database: DatabaseSync) {
  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(`
      ALTER TABLE sekolah ADD COLUMN email TEXT;
      ALTER TABLE sekolah ADD COLUMN logo TEXT;
      ALTER TABLE peran ADD COLUMN deskripsi TEXT NOT NULL DEFAULT '';

      CREATE TABLE izin (
        id INTEGER PRIMARY KEY,
        kode TEXT NOT NULL UNIQUE,
        nama TEXT NOT NULL
      );

      CREATE TABLE peran_izin (
        peran_id INTEGER NOT NULL REFERENCES peran(id) ON DELETE CASCADE,
        izin_id INTEGER NOT NULL REFERENCES izin(id) ON DELETE CASCADE,
        PRIMARY KEY (peran_id, izin_id)
      );

      CREATE TABLE orang_tua (
        id INTEGER PRIMARY KEY,
        nama TEXT NOT NULL,
        nik TEXT UNIQUE,
        email TEXT,
        telepon TEXT,
        alamat TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        diarsipkan_pada TEXT,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE siswa (
        id INTEGER PRIMARY KEY,
        id_internal TEXT NOT NULL UNIQUE,
        nis TEXT NOT NULL UNIQUE,
        nisn TEXT UNIQUE,
        nama TEXT NOT NULL,
        jenis_kelamin TEXT NOT NULL CHECK (jenis_kelamin IN ('L', 'P')),
        tempat_lahir TEXT,
        tanggal_lahir TEXT,
        alamat TEXT,
        status TEXT NOT NULL DEFAULT 'aktif'
          CHECK (status IN ('aktif', 'lulus', 'pindah', 'keluar')),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        diarsipkan_pada TEXT,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE siswa_orang_tua (
        siswa_id INTEGER NOT NULL REFERENCES siswa(id) ON DELETE CASCADE,
        orang_tua_id INTEGER NOT NULL REFERENCES orang_tua(id) ON DELETE RESTRICT,
        hubungan TEXT NOT NULL CHECK (hubungan IN ('Ayah', 'Ibu', 'Wali')),
        utama INTEGER NOT NULL DEFAULT 0 CHECK (utama IN (0, 1)),
        PRIMARY KEY (siswa_id, orang_tua_id)
      );

      CREATE UNIQUE INDEX siswa_satu_wali_utama_idx
        ON siswa_orang_tua(siswa_id) WHERE utama = 1;

      CREATE TABLE jabatan (
        id INTEGER PRIMARY KEY,
        nama TEXT NOT NULL UNIQUE COLLATE NOCASE
      );

      CREATE TABLE guru (
        id INTEGER PRIMARY KEY,
        nip TEXT UNIQUE,
        nama TEXT NOT NULL,
        jabatan_id INTEGER REFERENCES jabatan(id) ON DELETE SET NULL,
        email TEXT,
        telepon TEXT,
        alamat TEXT,
        status TEXT NOT NULL DEFAULT 'aktif'
          CHECK (status IN ('aktif', 'nonaktif')),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        diarsipkan_pada TEXT,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE tahun_ajaran (
        id INTEGER PRIMARY KEY,
        nama TEXT NOT NULL UNIQUE,
        mulai_pada TEXT NOT NULL,
        selesai_pada TEXT NOT NULL,
        aktif INTEGER NOT NULL DEFAULT 0 CHECK (aktif IN (0, 1)),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        CHECK (mulai_pada < selesai_pada)
      );

      CREATE UNIQUE INDEX tahun_ajaran_satu_aktif_idx
        ON tahun_ajaran(aktif) WHERE aktif = 1;

      CREATE TABLE mata_pelajaran (
        id INTEGER PRIMARY KEY,
        kode TEXT NOT NULL UNIQUE,
        nama TEXT NOT NULL UNIQUE,
        deskripsi TEXT,
        aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE guru_mata_pelajaran (
        guru_id INTEGER NOT NULL REFERENCES guru(id) ON DELETE CASCADE,
        mata_pelajaran_id INTEGER NOT NULL REFERENCES mata_pelajaran(id) ON DELETE RESTRICT,
        PRIMARY KEY (guru_id, mata_pelajaran_id)
      );

      CREATE TABLE kelas (
        id INTEGER PRIMARY KEY,
        nama TEXT NOT NULL UNIQUE,
        tingkat INTEGER NOT NULL CHECK (tingkat BETWEEN 1 AND 12),
        wali_kelas_id INTEGER REFERENCES guru(id) ON DELETE SET NULL,
        kapasitas INTEGER NOT NULL CHECK (kapasitas > 0),
        ruangan TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        diarsipkan_pada TEXT,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE anggota_kelas (
        id INTEGER PRIMARY KEY,
        siswa_id INTEGER NOT NULL REFERENCES siswa(id) ON DELETE RESTRICT,
        kelas_id INTEGER NOT NULL REFERENCES kelas(id) ON DELETE RESTRICT,
        tahun_ajaran_id INTEGER NOT NULL REFERENCES tahun_ajaran(id) ON DELETE RESTRICT,
        mulai_pada TEXT NOT NULL,
        selesai_pada TEXT,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        CHECK (selesai_pada IS NULL OR mulai_pada < selesai_pada)
      );

      CREATE UNIQUE INDEX anggota_kelas_aktif_per_tahun_idx
        ON anggota_kelas(siswa_id, tahun_ajaran_id)
        WHERE selesai_pada IS NULL;

      CREATE INDEX siswa_nama_idx ON siswa(nama);
      CREATE INDEX orang_tua_nama_idx ON orang_tua(nama);
      CREATE INDEX guru_nama_idx ON guru(nama);
      CREATE INDEX kelas_tingkat_idx ON kelas(tingkat);
    `);

    const insertRole = database.prepare(
      "INSERT INTO peran (kode, nama, deskripsi) VALUES (?, ?, ?)",
    );
    const roles = [
      ["operator", "Operator sekolah", "Mengelola administrasi dan data master."],
      ["guru", "Guru", "Akses akademik sesuai penugasan."],
      ["kepala_sekolah", "Kepala sekolah", "Melihat monitoring dan laporan."],
      ["bendahara", "Bendahara", "Mengelola administrasi pembayaran."],
      ["orang_tua", "Orang tua/wali", "Akses portal orang tua jika tersedia."],
    ] as const;
    for (const role of roles) {
      insertRole.run(...role);
    }
    database
      .prepare("UPDATE peran SET deskripsi = ? WHERE kode = 'administrator'")
      .run("Mengelola seluruh aplikasi dan konfigurasi.");

    const insertPermission = database.prepare(
      "INSERT INTO izin (kode, nama) VALUES (?, ?)",
    );
    for (const permission of hakAkses) {
      insertPermission.run(...permission);
    }

    const adminRole = database
      .prepare("SELECT id FROM peran WHERE kode = 'administrator'")
      .get();
    const operatorRole = database
      .prepare("SELECT id FROM peran WHERE kode = 'operator'")
      .get();
    const principalRole = database
      .prepare("SELECT id FROM peran WHERE kode = 'kepala_sekolah'")
      .get();

    if (
      typeof adminRole?.id !== "number" ||
      typeof operatorRole?.id !== "number" ||
      typeof principalRole?.id !== "number"
    ) {
      throw new Error("Gagal membuat peran awal untuk SIAS.");
    }

    const permissionIds = new Map<string, number>();
    for (const row of database
      .prepare("SELECT id, kode FROM izin")
      .all()) {
      if (typeof row.id === "number" && typeof row.kode === "string") {
        permissionIds.set(row.kode, row.id);
      }
    }

    const grantPermission = database.prepare(
      "INSERT INTO peran_izin (peran_id, izin_id) VALUES (?, ?)",
    );
    for (const permission of hakAkses) {
      const permissionId = permissionIds.get(permission[0]);
      if (!permissionId) {
        throw new Error(`Hak akses ${permission[0]} tidak ditemukan.`);
      }
      grantPermission.run(adminRole.id, permissionId);
    }

    const permissionGroups = [
      "siswa",
      "orang_tua",
      "guru",
      "kelas",
      "tahun_ajaran",
      "mata_pelajaran",
    ];
    for (const group of permissionGroups) {
      for (const action of ["baca", "ubah"]) {
        const permissionId = permissionIds.get(`${group}.${action}`);
        if (!permissionId) {
          throw new Error(`Hak akses ${group}.${action} tidak ditemukan.`);
        }
        grantPermission.run(operatorRole.id, permissionId);
        if (action === "baca") {
          grantPermission.run(principalRole.id, permissionId);
        }
      }
    }
    for (const key of ["sekolah.baca", "peran.baca"]) {
      const permissionId = permissionIds.get(key);
      if (!permissionId) {
        throw new Error(`Hak akses ${key} tidak ditemukan.`);
      }
      grantPermission.run(principalRole.id, permissionId);
    }

    const insertPosition = database.prepare(
      "INSERT INTO jabatan (nama) VALUES (?)",
    );
    insertPosition.run("Guru");
    insertPosition.run("Kepala sekolah");
    insertPosition.run("Tenaga kependidikan");

    const insertSubject = database.prepare(
      "INSERT INTO mata_pelajaran (kode, nama, deskripsi, is_demo) VALUES (?, ?, ?, 1)",
    );
    insertSubject.run("DEMO-BIN", "Bahasa Indonesia", "Mata pelajaran contoh.");
    insertSubject.run("DEMO-MAT", "Matematika", "Mata pelajaran contoh.");

    database
      .prepare(
        "INSERT INTO tahun_ajaran (nama, mulai_pada, selesai_pada, aktif, is_demo) VALUES (?, ?, ?, 1, 1)",
      )
      .run("2026/2027", "2026-07-01", "2027-06-30");

    const insertGuardian = database.prepare(
      "INSERT INTO orang_tua (nama, email, telepon, alamat, is_demo) VALUES (?, ?, ?, ?, 1)",
    );
    insertGuardian.run(
      "Dewi Putri",
      "dewi.demo@example.test",
      "081200000001",
      "Alamat demo SIAS",
    );
    insertGuardian.run(
      "Hendra Putra",
      "hendra.demo@example.test",
      "081200000002",
      "Alamat demo SIAS",
    );

    const insertTeacher = database.prepare(
      `INSERT INTO guru (nip, nama, jabatan_id, email, telepon, alamat, is_demo)
       VALUES (?, ?, (SELECT id FROM jabatan WHERE nama = ?), ?, ?, ?, 1)`,
    );
    insertTeacher.run(
      "DEMO-GURU-001",
      "Budi Santoso",
      "Guru",
      "budi.demo@example.test",
      "081200000003",
      "Alamat demo SIAS",
    );
    insertTeacher.run(
      "DEMO-GURU-002",
      "Siti Rahmawati",
      "Guru",
      "siti.demo@example.test",
      "081200000004",
      "Alamat demo SIAS",
    );

    const insertTeacherSubject = database.prepare(
      `INSERT INTO guru_mata_pelajaran (guru_id, mata_pelajaran_id)
       VALUES (
         (SELECT id FROM guru WHERE nip = ?),
         (SELECT id FROM mata_pelajaran WHERE kode = ?)
       )`,
    );
    insertTeacherSubject.run("DEMO-GURU-001", "DEMO-BIN");
    insertTeacherSubject.run("DEMO-GURU-002", "DEMO-MAT");

    const insertStudent = database.prepare(
      `INSERT INTO siswa
         (id_internal, nis, nisn, nama, jenis_kelamin, tempat_lahir, tanggal_lahir, alamat, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    );
    insertStudent.run(
      randomBytes(16).toString("hex"),
      "DEMO-001",
      "0000000001",
      "Nadia Putri",
      "P",
      "Bandung",
      "2012-04-12",
      "Alamat demo SIAS",
    );
    insertStudent.run(
      randomBytes(16).toString("hex"),
      "DEMO-002",
      null,
      "Rafi Pratama",
      "L",
      "Bandung",
      "2012-08-20",
      "Alamat demo SIAS",
    );

    const insertGuardianLink = database.prepare(
      `INSERT INTO siswa_orang_tua (siswa_id, orang_tua_id, hubungan, utama)
       VALUES (
         (SELECT id FROM siswa WHERE nis = ?),
         (SELECT id FROM orang_tua WHERE email = ?),
         ?, ?
       )`,
    );
    insertGuardianLink.run("DEMO-001", "dewi.demo@example.test", "Ibu", 1);
    insertGuardianLink.run("DEMO-001", "hendra.demo@example.test", "Ayah", 0);
    insertGuardianLink.run("DEMO-002", "hendra.demo@example.test", "Ayah", 1);

    const insertClass = database.prepare(
      `INSERT INTO kelas (nama, tingkat, wali_kelas_id, kapasitas, ruangan, is_demo)
       VALUES (?, ?, (SELECT id FROM guru WHERE nip = ?), ?, ?, 1)`,
    );
    insertClass.run("VII A", 7, "DEMO-GURU-001", 32, "Ruang A");
    insertClass.run("VII B", 7, "DEMO-GURU-002", 32, "Ruang B");

    const insertMembership = database.prepare(
      `INSERT INTO anggota_kelas
         (siswa_id, kelas_id, tahun_ajaran_id, mulai_pada)
       VALUES (
         (SELECT id FROM siswa WHERE nis = ?),
         (SELECT id FROM kelas WHERE nama = ?),
         (SELECT id FROM tahun_ajaran WHERE nama = ?),
         '2026-07-01'
       )`,
    );
    insertMembership.run("DEMO-001", "VII A", "2026/2027");
    insertMembership.run("DEMO-002", "VII B", "2026/2027");

    database.exec(`PRAGMA user_version = 2`);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function migrateToVersionThree(database: DatabaseSync) {
  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(`
      CREATE TABLE spmb_gelombang (
        id INTEGER PRIMARY KEY,
        nama TEXT NOT NULL,
        tahun_ajaran_id INTEGER NOT NULL
          REFERENCES tahun_ajaran(id) ON DELETE RESTRICT,
        mulai_pendaftaran TEXT NOT NULL,
        akhir_pendaftaran TEXT NOT NULL,
        kuota INTEGER NOT NULL CHECK (kuota > 0),
        informasi TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'konsep'
          CHECK (status IN ('konsep', 'buka', 'tutup')),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        CHECK (mulai_pendaftaran <= akhir_pendaftaran)
      );

      CREATE UNIQUE INDEX spmb_satu_gelombang_dibuka_idx
        ON spmb_gelombang(status) WHERE status = 'buka';

      CREATE TABLE pendaftar (
        id INTEGER PRIMARY KEY,
        nomor_pendaftaran TEXT UNIQUE,
        gelombang_id INTEGER NOT NULL
          REFERENCES spmb_gelombang(id) ON DELETE RESTRICT,
        nisn TEXT,
        nama TEXT NOT NULL,
        jenis_kelamin TEXT NOT NULL CHECK (jenis_kelamin IN ('L', 'P')),
        tempat_lahir TEXT NOT NULL,
        tanggal_lahir TEXT NOT NULL,
        alamat TEXT NOT NULL,
        wali_nama TEXT NOT NULL,
        wali_nik TEXT,
        wali_hubungan TEXT NOT NULL
          CHECK (wali_hubungan IN ('Ayah', 'Ibu', 'Wali')),
        wali_telepon TEXT NOT NULL,
        wali_email TEXT,
        wali_alamat TEXT,
        status TEXT NOT NULL DEFAULT 'diajukan'
          CHECK (status IN (
            'diajukan', 'perlu_perbaikan', 'terverifikasi',
            'dalam_seleksi', 'diterima', 'tidak_diterima',
            'registrasi_ulang'
          )),
        catatan TEXT,
        token_hasil_hash TEXT NOT NULL UNIQUE,
        siswa_id INTEGER UNIQUE REFERENCES siswa(id) ON DELETE RESTRICT,
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        diajukan_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE UNIQUE INDEX pendaftar_nisn_unik_idx
        ON pendaftar(nisn) WHERE nisn IS NOT NULL AND nisn <> '';
      CREATE INDEX pendaftar_status_idx ON pendaftar(status, diajukan_pada);

      CREATE TABLE dokumen_spmb (
        id INTEGER PRIMARY KEY,
        pendaftar_id INTEGER NOT NULL
          REFERENCES pendaftar(id) ON DELETE CASCADE,
        nama_asli TEXT NOT NULL,
        nama_file TEXT NOT NULL UNIQUE,
        mime_type TEXT NOT NULL
          CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
        ukuran INTEGER NOT NULL CHECK (ukuran > 0),
        status TEXT NOT NULL DEFAULT 'menunggu'
          CHECK (status IN ('menunggu', 'diterima', 'perlu_perbaikan')),
        catatan TEXT,
        ditinjau_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        ditinjau_pada TEXT,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE seleksi_spmb (
        id INTEGER PRIMARY KEY,
        pendaftar_id INTEGER NOT NULL
          REFERENCES pendaftar(id) ON DELETE CASCADE,
        tahap TEXT NOT NULL,
        hasil TEXT NOT NULL
          CHECK (hasil IN ('menunggu', 'lulus', 'tidak_lulus')),
        catatan TEXT,
        dibuat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE spmb_riwayat_status (
        id INTEGER PRIMARY KEY,
        pendaftar_id INTEGER NOT NULL
          REFERENCES pendaftar(id) ON DELETE CASCADE,
        status_sebelumnya TEXT,
        status_baru TEXT NOT NULL,
        catatan TEXT,
        pengguna_id INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE INDEX spmb_status_riwayat_idx
        ON spmb_riwayat_status(pendaftar_id, dibuat_pada);
    `);

    const izin = [
      ["spmb.baca", "Melihat informasi dan pendaftar SPMB"],
      ["spmb.ubah", "Mengelola gelombang dan pendaftar SPMB"],
      ["spmb.verifikasi", "Memeriksa dokumen dan verifikasi SPMB"],
      ["spmb.seleksi", "Mencatat hasil seleksi SPMB"],
    ] as const;
    const insertPermission = database.prepare(
      "INSERT INTO izin (kode, nama) VALUES (?, ?)",
    );
    for (const permission of izin) {
      insertPermission.run(...permission);
    }

    const roleId = (code: string) => {
      const row = database
        .prepare("SELECT id FROM peran WHERE kode = ?")
        .get(code);
      if (typeof row?.id !== "number") {
        throw new Error(`Peran ${code} tidak ditemukan saat migrasi SPMB.`);
      }
      return row.id;
    };
    const permissionId = (code: string) => {
      const row = database
        .prepare("SELECT id FROM izin WHERE kode = ?")
        .get(code);
      if (typeof row?.id !== "number") {
        throw new Error(`Izin ${code} tidak ditemukan saat migrasi SPMB.`);
      }
      return row.id;
    };
    const grant = database.prepare(
      "INSERT INTO peran_izin (peran_id, izin_id) VALUES (?, ?)",
    );
    const adminId = roleId("administrator");
    const operatorId = roleId("operator");
    const principalId = roleId("kepala_sekolah");
    for (const [code] of izin) {
      grant.run(adminId, permissionId(code));
      if (code !== "spmb.baca") {
        grant.run(operatorId, permissionId(code));
      } else {
        grant.run(operatorId, permissionId(code));
        grant.run(principalId, permissionId(code));
      }
    }

    const tahunAjaran = database
      .prepare(
        `SELECT id, substr(nama, 1, 4) AS tahun
         FROM tahun_ajaran WHERE is_demo = 1 ORDER BY id LIMIT 1`,
      )
      .get();
    if (
      typeof tahunAjaran?.id !== "number" ||
      typeof tahunAjaran.tahun !== "string"
    ) {
      throw new Error("Tahun ajaran demo tidak ditemukan untuk contoh SPMB.");
    }

    const gelombang = database
      .prepare(
        `INSERT INTO spmb_gelombang
           (nama, tahun_ajaran_id, mulai_pendaftaran, akhir_pendaftaran,
            kuota, informasi, status, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, 'tutup', 1)`,
      )
      .run(
        `SPMB Demo ${tahunAjaran.tahun}`,
        tahunAjaran.id,
        `${tahunAjaran.tahun}-01-01`,
        `${tahunAjaran.tahun}-02-28`,
        30,
        "Gelombang contoh untuk pengujian; bukan periode pendaftaran aktif.",
      );
    const applicant = database
      .prepare(
        `INSERT INTO pendaftar
           (gelombang_id, nama, jenis_kelamin, tempat_lahir, tanggal_lahir,
            alamat, wali_nama, wali_hubungan, wali_telepon, status,
            token_hasil_hash, is_demo)
         VALUES (?, ?, 'P', ?, ?, ?, ?, 'Wali', ?, 'diajukan', ?, 1)`,
      )
      .run(
        Number(gelombang.lastInsertRowid),
        "Calon Murid Demo",
        "Kota Contoh",
        `${Number(tahunAjaran.tahun) - 12}-01-01`,
        "Alamat contoh",
        "Wali Demo",
        "080000000000",
        randomBytes(32).toString("hex"),
      );
    const applicantId = Number(applicant.lastInsertRowid);
    database
      .prepare(
        `UPDATE pendaftar SET nomor_pendaftaran = ? WHERE id = ?`,
      )
      .run(`SPMB-${tahunAjaran.tahun}-${String(applicantId).padStart(6, "0")}`, applicantId);
    database
      .prepare(
        `INSERT INTO spmb_riwayat_status
           (pendaftar_id, status_baru, catatan)
         VALUES (?, 'diajukan', 'Pendaftar demo pada migrasi awal.')`,
      )
      .run(applicantId);

    database.exec("PRAGMA user_version = 3");
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function migrateToVersionFour(database: DatabaseSync) {
  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(`
      ALTER TABLE pengguna
        ADD COLUMN guru_id INTEGER REFERENCES guru(id) ON DELETE RESTRICT;
      CREATE UNIQUE INDEX pengguna_guru_tertaut_idx
        ON pengguna(guru_id) WHERE guru_id IS NOT NULL;

      CREATE TABLE kalender_akademik (
        id INTEGER PRIMARY KEY,
        tahun_ajaran_id INTEGER NOT NULL
          REFERENCES tahun_ajaran(id) ON DELETE RESTRICT,
        judul TEXT NOT NULL,
        jenis TEXT NOT NULL
          CHECK (jenis IN ('agenda', 'ujian', 'libur', 'rapat', 'lainnya')),
        mulai_pada TEXT NOT NULL,
        selesai_pada TEXT NOT NULL,
        deskripsi TEXT NOT NULL DEFAULT '',
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        dibuat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        diarsipkan_pada TEXT,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        CHECK (mulai_pada <= selesai_pada)
      );

      CREATE INDEX kalender_akademik_periode_idx
        ON kalender_akademik(tahun_ajaran_id, mulai_pada);

      CREATE TABLE jadwal (
        id INTEGER PRIMARY KEY,
        tahun_ajaran_id INTEGER NOT NULL
          REFERENCES tahun_ajaran(id) ON DELETE RESTRICT,
        kelas_id INTEGER NOT NULL REFERENCES kelas(id) ON DELETE RESTRICT,
        mata_pelajaran_id INTEGER NOT NULL
          REFERENCES mata_pelajaran(id) ON DELETE RESTRICT,
        guru_id INTEGER NOT NULL REFERENCES guru(id) ON DELETE RESTRICT,
        hari INTEGER NOT NULL CHECK (hari BETWEEN 0 AND 6),
        mulai_pukul TEXT NOT NULL,
        selesai_pukul TEXT NOT NULL,
        ruangan TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        dibuat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        diarsipkan_pada TEXT,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        CHECK (mulai_pukul < selesai_pukul)
      );

      CREATE INDEX jadwal_kelas_hari_idx
        ON jadwal(tahun_ajaran_id, kelas_id, hari, mulai_pukul);
      CREATE INDEX jadwal_guru_hari_idx
        ON jadwal(tahun_ajaran_id, guru_id, hari, mulai_pukul);

      CREATE TABLE absensi (
        id INTEGER PRIMARY KEY,
        siswa_id INTEGER NOT NULL REFERENCES siswa(id) ON DELETE RESTRICT,
        jadwal_id INTEGER NOT NULL REFERENCES jadwal(id) ON DELETE RESTRICT,
        tanggal TEXT NOT NULL,
        status TEXT NOT NULL
          CHECK (status IN ('hadir', 'sakit', 'izin', 'alpa')),
        catatan TEXT,
        dicatat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE (siswa_id, jadwal_id, tanggal)
      );

      CREATE INDEX absensi_tanggal_jadwal_idx
        ON absensi(tanggal, jadwal_id, status);

      CREATE TABLE nilai (
        id INTEGER PRIMARY KEY,
        siswa_id INTEGER NOT NULL REFERENCES siswa(id) ON DELETE RESTRICT,
        jadwal_id INTEGER NOT NULL REFERENCES jadwal(id) ON DELETE RESTRICT,
        judul TEXT NOT NULL,
        jenis TEXT NOT NULL
          CHECK (jenis IN ('tugas', 'ulangan', 'praktik', 'proyek', 'lainnya')),
        nilai REAL NOT NULL CHECK (nilai BETWEEN 0 AND 100),
        tanggal TEXT NOT NULL,
        catatan TEXT,
        dicatat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE INDEX nilai_siswa_jadwal_tanggal_idx
        ON nilai(siswa_id, jadwal_id, tanggal);

      CREATE TABLE prestasi (
        id INTEGER PRIMARY KEY,
        siswa_id INTEGER NOT NULL REFERENCES siswa(id) ON DELETE RESTRICT,
        tahun_ajaran_id INTEGER NOT NULL
          REFERENCES tahun_ajaran(id) ON DELETE RESTRICT,
        judul TEXT NOT NULL,
        kategori TEXT NOT NULL
          CHECK (kategori IN ('akademik', 'nonakademik')),
        tingkat TEXT NOT NULL
          CHECK (tingkat IN ('sekolah', 'kecamatan', 'kabupaten', 'provinsi', 'nasional', 'internasional')),
        tanggal TEXT NOT NULL,
        deskripsi TEXT NOT NULL DEFAULT '',
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        dicatat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        diarsipkan_pada TEXT,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE INDEX prestasi_siswa_tanggal_idx
        ON prestasi(siswa_id, tanggal);
    `);

    const permissions = [
      ["akademik.baca", "Melihat kalender dan data akademik"],
      ["akademik.ubah", "Mengelola kalender, jadwal, dan prestasi"],
      ["akademik.absensi", "Mencatat dan mengubah absensi"],
      ["akademik.nilai", "Mencatat dan mengubah nilai"],
    ] as const;
    const insertPermission = database.prepare(
      "INSERT INTO izin (kode, nama) VALUES (?, ?)",
    );
    for (const permission of permissions) {
      insertPermission.run(...permission);
    }

    const getRoleId = (code: string) => {
      const row = database
        .prepare("SELECT id FROM peran WHERE kode = ?")
        .get(code);
      if (typeof row?.id !== "number") {
        throw new Error(`Peran ${code} tidak ditemukan saat migrasi akademik.`);
      }
      return row.id;
    };
    const getPermissionId = (code: string) => {
      const row = database
        .prepare("SELECT id FROM izin WHERE kode = ?")
        .get(code);
      if (typeof row?.id !== "number") {
        throw new Error(`Izin ${code} tidak ditemukan saat migrasi akademik.`);
      }
      return row.id;
    };
    const grant = database.prepare(
      "INSERT INTO peran_izin (peran_id, izin_id) VALUES (?, ?)",
    );
    const roles = {
      administrator: getRoleId("administrator"),
      operator: getRoleId("operator"),
      guru: getRoleId("guru"),
      kepalaSekolah: getRoleId("kepala_sekolah"),
    };
    for (const [code] of permissions) {
      const permissionId = getPermissionId(code);
      grant.run(roles.administrator, permissionId);
      if (code !== "akademik.baca") {
        grant.run(roles.operator, permissionId);
      } else {
        grant.run(roles.operator, permissionId);
        grant.run(roles.guru, permissionId);
        grant.run(roles.kepalaSekolah, permissionId);
      }
      if (code === "akademik.absensi" || code === "akademik.nilai") {
        grant.run(roles.guru, permissionId);
      }
    }

    const demoYear = database
      .prepare(
        `SELECT id, mulai_pada FROM tahun_ajaran
         WHERE is_demo = 1 ORDER BY id LIMIT 1`,
      )
      .get();
    const demoClass = database
      .prepare("SELECT id FROM kelas WHERE is_demo = 1 ORDER BY id LIMIT 1")
      .get();
    const demoStudent = database
      .prepare("SELECT id FROM siswa WHERE is_demo = 1 ORDER BY id LIMIT 1")
      .get();
    const demoSubject = database
      .prepare("SELECT id FROM mata_pelajaran WHERE is_demo = 1 ORDER BY id LIMIT 1")
      .get();
    const demoTeacher = database
      .prepare("SELECT id FROM guru WHERE is_demo = 1 ORDER BY id LIMIT 1")
      .get();
    if (
      typeof demoYear?.id !== "number" ||
      typeof demoYear.mulai_pada !== "string" ||
      typeof demoClass?.id !== "number" ||
      typeof demoStudent?.id !== "number" ||
      typeof demoSubject?.id !== "number" ||
      typeof demoTeacher?.id !== "number"
    ) {
      throw new Error("Data demo akademik tidak lengkap untuk migrasi.");
    }

    const demoDate = `${demoYear.mulai_pada.slice(0, 4)}-07-06`;
    database
      .prepare(
        `INSERT INTO kalender_akademik
           (tahun_ajaran_id, judul, jenis, mulai_pada, selesai_pada,
            deskripsi, is_demo)
         VALUES (?, 'Contoh kegiatan sekolah', 'agenda', ?, ?, ?, 1)`,
      )
      .run(
        demoYear.id,
        demoYear.mulai_pada,
        demoYear.mulai_pada,
        "Agenda contoh untuk data demo.",
      );
    const demoSchedule = database
      .prepare(
        `INSERT INTO jadwal
           (tahun_ajaran_id, kelas_id, mata_pelajaran_id, guru_id,
            hari, mulai_pukul, selesai_pukul, ruangan, is_demo)
         VALUES (?, ?, ?, ?, 1, '07:00', '08:00', 'Ruang A', 1)`,
      )
      .run(
        demoYear.id,
        demoClass.id,
        demoSubject.id,
        demoTeacher.id,
      );
    const scheduleId = Number(demoSchedule.lastInsertRowid);
    database
      .prepare(
        `INSERT INTO absensi (siswa_id, jadwal_id, tanggal, status, catatan)
         VALUES (?, ?, ?, 'hadir', 'Contoh absensi demo.')`,
      )
      .run(demoStudent.id, scheduleId, demoDate);
    database
      .prepare(
        `INSERT INTO nilai
           (siswa_id, jadwal_id, judul, jenis, nilai, tanggal, catatan)
         VALUES (?, ?, 'Contoh tugas', 'tugas', 85, ?, 'Contoh nilai demo.')`,
      )
      .run(demoStudent.id, scheduleId, demoDate);
    database
      .prepare(
        `INSERT INTO prestasi
           (siswa_id, tahun_ajaran_id, judul, kategori, tingkat, tanggal,
            deskripsi, is_demo)
         VALUES (?, ?, 'Contoh prestasi akademik', 'akademik',
                 'sekolah', ?, 'Prestasi contoh untuk data demo.', 1)`,
      )
      .run(demoStudent.id, demoYear.id, demoDate);

    database.exec("PRAGMA user_version = 4");
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function migrateToVersionFive(database: DatabaseSync) {
  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(`
      CREATE TABLE ekstrakurikuler (
        id INTEGER PRIMARY KEY,
        nama TEXT NOT NULL UNIQUE COLLATE NOCASE,
        deskripsi TEXT NOT NULL DEFAULT '',
        pembina_id INTEGER NOT NULL REFERENCES guru(id) ON DELETE RESTRICT,
        hari INTEGER NOT NULL CHECK (hari BETWEEN 0 AND 6),
        mulai_pukul TEXT NOT NULL,
        selesai_pukul TEXT NOT NULL,
        ruangan TEXT,
        status TEXT NOT NULL DEFAULT 'aktif'
          CHECK (status IN ('aktif', 'nonaktif')),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        diarsipkan_pada TEXT,
        dibuat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        CHECK (mulai_pukul < selesai_pukul)
      );

      CREATE TABLE anggota_ekskul (
        id INTEGER PRIMARY KEY,
        ekstrakurikuler_id INTEGER NOT NULL
          REFERENCES ekstrakurikuler(id) ON DELETE RESTRICT,
        siswa_id INTEGER NOT NULL REFERENCES siswa(id) ON DELETE RESTRICT,
        mulai_pada TEXT NOT NULL,
        selesai_pada TEXT,
        status TEXT NOT NULL DEFAULT 'aktif'
          CHECK (status IN ('aktif', 'nonaktif', 'keluar')),
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        CHECK (selesai_pada IS NULL OR mulai_pada <= selesai_pada)
      );

      CREATE UNIQUE INDEX anggota_ekskul_aktif_idx
        ON anggota_ekskul(ekstrakurikuler_id, siswa_id)
        WHERE status = 'aktif';
      CREATE INDEX anggota_ekskul_siswa_idx
        ON anggota_ekskul(siswa_id, status);

      CREATE TABLE jenis_tagihan_spp (
        id INTEGER PRIMARY KEY,
        nama TEXT NOT NULL UNIQUE COLLATE NOCASE,
        keterangan TEXT NOT NULL DEFAULT '',
        frekuensi TEXT NOT NULL
          CHECK (frekuensi IN ('bulanan', 'semester', 'tahunan', 'sekali')),
        nominal INTEGER NOT NULL CHECK (nominal > 0),
        aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        diarsipkan_pada TEXT,
        dibuat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE tagihan_spp (
        id INTEGER PRIMARY KEY,
        jenis_tagihan_id INTEGER NOT NULL
          REFERENCES jenis_tagihan_spp(id) ON DELETE RESTRICT,
        nama_jenis TEXT NOT NULL,
        frekuensi TEXT NOT NULL
          CHECK (frekuensi IN ('bulanan', 'semester', 'tahunan', 'sekali')),
        siswa_id INTEGER NOT NULL REFERENCES siswa(id) ON DELETE RESTRICT,
        periode TEXT NOT NULL,
        jatuh_tempo TEXT NOT NULL,
        nominal INTEGER NOT NULL CHECK (nominal > 0),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        diarsipkan_pada TEXT,
        dibuat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE (jenis_tagihan_id, siswa_id, periode)
      );

      CREATE INDEX tagihan_spp_periode_idx
        ON tagihan_spp(periode, diarsipkan_pada);
      CREATE INDEX tagihan_spp_siswa_idx
        ON tagihan_spp(siswa_id, jatuh_tempo);

      CREATE TABLE pembayaran_spp (
        id INTEGER PRIMARY KEY,
        tagihan_id INTEGER NOT NULL
          REFERENCES tagihan_spp(id) ON DELETE RESTRICT,
        tanggal TEXT NOT NULL,
        nominal INTEGER NOT NULL CHECK (nominal > 0),
        metode TEXT NOT NULL CHECK (metode IN ('tunai', 'transfer', 'lainnya')),
        referensi TEXT,
        catatan TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        dicatat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE INDEX pembayaran_spp_tagihan_idx
        ON pembayaran_spp(tagihan_id, tanggal);
      CREATE INDEX pembayaran_spp_tanggal_idx
        ON pembayaran_spp(tanggal, is_demo);

      CREATE TABLE surat_arsip (
        id INTEGER PRIMARY KEY,
        jenis TEXT NOT NULL
          CHECK (jenis IN ('surat_masuk', 'surat_keluar', 'arsip')),
        kategori TEXT NOT NULL,
        nomor_surat TEXT,
        judul TEXT NOT NULL,
        tanggal_surat TEXT NOT NULL,
        pihak_terkait TEXT NOT NULL DEFAULT '',
        deskripsi TEXT NOT NULL DEFAULT '',
        nama_asli TEXT NOT NULL,
        nama_file TEXT NOT NULL UNIQUE,
        mime_type TEXT NOT NULL
          CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
        ukuran INTEGER NOT NULL CHECK (ukuran > 0),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        diarsipkan_pada TEXT,
        dibuat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        diperbarui_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE INDEX surat_arsip_tanggal_idx
        ON surat_arsip(tanggal_surat, jenis, diarsipkan_pada);
    `);

    const permissions = [
      ["ekstrakurikuler.baca", "Melihat kegiatan ekstrakurikuler"],
      ["ekstrakurikuler.ubah", "Mengelola kegiatan dan anggota ekstrakurikuler"],
      ["spp.baca", "Melihat tagihan dan pembayaran SPP"],
      ["spp.ubah", "Mengelola jenis tagihan dan tagihan SPP"],
      ["spp.bayar", "Mencatat pembayaran SPP"],
      ["surat_arsip.baca", "Melihat surat dan arsip administrasi"],
      ["surat_arsip.ubah", "Mengelola surat dan arsip administrasi"],
    ] as const;
    const insertPermission = database.prepare(
      "INSERT INTO izin (kode, nama) VALUES (?, ?)",
    );
    for (const permission of permissions) {
      insertPermission.run(...permission);
    }

    const roleId = (code: string) => {
      const row = database
        .prepare("SELECT id FROM peran WHERE kode = ?")
        .get(code);
      if (typeof row?.id !== "number") {
        throw new Error(`Peran ${code} tidak ditemukan saat migrasi administrasi.`);
      }
      return row.id;
    };
    const permissionId = (code: string) => {
      const row = database
        .prepare("SELECT id FROM izin WHERE kode = ?")
        .get(code);
      if (typeof row?.id !== "number") {
        throw new Error(`Izin ${code} tidak ditemukan saat migrasi administrasi.`);
      }
      return row.id;
    };
    const roles = {
      administrator: roleId("administrator"),
      operator: roleId("operator"),
      bendahara: roleId("bendahara"),
      kepalaSekolah: roleId("kepala_sekolah"),
    };
    const grant = database.prepare(
      "INSERT INTO peran_izin (peran_id, izin_id) VALUES (?, ?)",
    );
    for (const [code] of permissions) {
      const id = permissionId(code);
      grant.run(roles.administrator, id);
      if (code.startsWith("ekstrakurikuler.") || code.startsWith("surat_arsip.")) {
        if (code.endsWith(".baca")) grant.run(roles.kepalaSekolah, id);
        grant.run(roles.operator, id);
      }
      if (code.startsWith("spp.")) {
        if (code === "spp.baca") grant.run(roles.kepalaSekolah, id);
        grant.run(roles.bendahara, id);
      }
    }

    const demoYear = database
      .prepare(
        "SELECT id FROM tahun_ajaran WHERE is_demo = 1 ORDER BY id LIMIT 1",
      )
      .get();
    const demoTeacher = database
      .prepare("SELECT id FROM guru WHERE is_demo = 1 ORDER BY id LIMIT 1")
      .get();
    const demoStudent = database
      .prepare("SELECT id FROM siswa WHERE is_demo = 1 ORDER BY id LIMIT 1")
      .get();
    if (
      typeof demoYear?.id !== "number" ||
      typeof demoTeacher?.id !== "number" ||
      typeof demoStudent?.id !== "number"
    ) {
      throw new Error("Data contoh administrasi tidak lengkap untuk migrasi.");
    }

    const activity = database
      .prepare(
        `INSERT INTO ekstrakurikuler
           (nama, deskripsi, pembina_id, hari, mulai_pukul, selesai_pukul,
            ruangan, is_demo)
         VALUES ('Pramuka Demo', 'Kegiatan contoh SIAS.', ?, 5,
                 '14:00', '15:30', 'Lapangan', 1)`,
      )
      .run(demoTeacher.id);
    database
      .prepare(
        `INSERT INTO anggota_ekskul
           (ekstrakurikuler_id, siswa_id, mulai_pada, status)
         VALUES (?, ?, '2026-07-01', 'aktif')`,
      )
      .run(Number(activity.lastInsertRowid), demoStudent.id);

    const fee = database
      .prepare(
        `INSERT INTO jenis_tagihan_spp
           (nama, keterangan, frekuensi, nominal, is_demo)
         VALUES ('SPP Demo', 'Contoh tagihan bulanan.', 'bulanan', 250000, 1)`,
      )
      .run();
    const invoice = database
      .prepare(
        `INSERT INTO tagihan_spp
           (jenis_tagihan_id, nama_jenis, frekuensi, siswa_id, periode,
            jatuh_tempo, nominal, is_demo)
         VALUES (?, 'SPP Demo', 'bulanan', ?, '2026-12',
                 '2026-12-10', 250000, 1)`,
      )
      .run(Number(fee.lastInsertRowid), demoStudent.id);
    database
      .prepare(
        `INSERT INTO pembayaran_spp
           (tagihan_id, tanggal, nominal, metode, catatan, is_demo)
         VALUES (?, '2026-12-02', 100000, 'tunai', 'Contoh cicilan demo.', 1)`,
      )
      .run(Number(invoice.lastInsertRowid));

    database.exec("PRAGMA user_version = 5");
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function migrateToVersionSix(database: DatabaseSync) {
  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(`
      CREATE TABLE aktivitas (
        id INTEGER PRIMARY KEY,
        pengguna_id INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        nama_pengguna TEXT,
        aksi TEXT NOT NULL,
        entitas TEXT,
        entitas_id INTEGER,
        dibuat_pada TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE INDEX aktivitas_dibuat_pada_idx ON aktivitas(dibuat_pada DESC);
      CREATE INDEX aktivitas_pengguna_id_idx ON aktivitas(pengguna_id);

      CREATE TABLE backup (
        id INTEGER PRIMARY KEY,
        nama_file TEXT NOT NULL UNIQUE,
        ukuran INTEGER NOT NULL CHECK (ukuran > 0),
        dibuat_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dibuat_pada TEXT NOT NULL,
        dipulihkan_oleh INTEGER REFERENCES pengguna(id) ON DELETE SET NULL,
        dipulihkan_pada TEXT
      );

      CREATE INDEX backup_dibuat_pada_idx ON backup(dibuat_pada DESC);
    `);

    const permissions = [
      ["aktivitas.baca", "Melihat riwayat aktivitas"],
      ["backup.baca", "Melihat riwayat backup"],
      ["backup.ubah", "Membuat dan memulihkan backup"],
    ] as const;
    const insertPermission = database.prepare(
      "INSERT INTO izin (kode, nama) VALUES (?, ?)",
    );
    const adminRole = database
      .prepare("SELECT id FROM peran WHERE kode = 'administrator'")
      .get();
    if (typeof adminRole?.id !== "number") {
      throw new Error("Peran administrator tidak ditemukan saat migrasi sistem.");
    }

    const grantPermission = database.prepare(
      "INSERT INTO peran_izin (peran_id, izin_id) VALUES (?, ?)",
    );
    for (const permission of permissions) {
      insertPermission.run(...permission);
      const insertedPermission = database
        .prepare("SELECT id FROM izin WHERE kode = ?")
        .get(permission[0]);
      if (typeof insertedPermission?.id !== "number") {
        throw new Error(`Izin ${permission[0]} tidak ditemukan saat migrasi.`);
      }
      grantPermission.run(adminRole.id, insertedPermission.id);
    }

    database.exec("PRAGMA user_version = 6");
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

async function initializeDatabase() {
  const dataDirectory = getDataDirectory();
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  await chmod(dataDirectory, 0o700);

  const databasePath = getDatabasePath();
  const database = new DatabaseSync(databasePath);
  await chmod(databasePath, 0o600);
  database.exec("PRAGMA foreign_keys = ON");

  const versionRow = database.prepare("PRAGMA user_version").get();
  let schemaVersion = Number(versionRow?.user_version ?? 0);

  if (schemaVersion > currentSchemaVersion) {
    database.close();
    throw new Error(
      `Database schema version ${schemaVersion} is newer than this application supports.`,
    );
  }

  if (schemaVersion === 0) {
    await migrateToVersionOne(database);
    schemaVersion = 1;
  }

  if (schemaVersion === 1) {
    await migrateToVersionTwo(database);
    schemaVersion = 2;
  }

  if (schemaVersion === 2) {
    migrateToVersionThree(database);
    schemaVersion = 3;
  }

  if (schemaVersion === 3) {
    migrateToVersionFour(database);
    schemaVersion = 4;
  }

  if (schemaVersion === 4) {
    migrateToVersionFive(database);
    schemaVersion = 5;
  }

  if (schemaVersion === 5) {
    migrateToVersionSix(database);
  }

  return database;
}

export function getDatabasePath() {
  return path.join(getDataDirectory(), "sias.db");
}

export function getDataDirectory() {
  const configuredDirectory = process.env.SIAS_DATA_DIR?.trim();
  return configuredDirectory
    ? path.resolve(configuredDirectory)
    : path.join(process.cwd(), "data");
}

export function replaceDatabaseConnection(database: DatabaseSync) {
  globalForSias.__siasDatabasePromise = Promise.resolve(database);
}

export function getDatabase(): Promise<DatabaseSync> {
  globalForSias.__siasDatabasePromise ??= initializeDatabase();
  return globalForSias.__siasDatabasePromise;
}
