import "server-only";

import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";

type GlobalWithSiasDatabase = typeof globalThis & {
  __siasDatabasePromise?: Promise<DatabaseSync>;
};

const globalForSias = globalThis as GlobalWithSiasDatabase;
const currentSchemaVersion = 1;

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

    database.exec(`PRAGMA user_version = ${currentSchemaVersion}`);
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

async function initializeDatabase() {
  const dataDirectory = path.join(process.cwd(), "data");
  await mkdir(dataDirectory, { recursive: true });

  const database = new DatabaseSync(path.join(dataDirectory, "sias.db"));
  database.exec("PRAGMA foreign_keys = ON");

  const versionRow = database.prepare("PRAGMA user_version").get();
  const schemaVersion = Number(versionRow?.user_version ?? 0);

  if (schemaVersion > currentSchemaVersion) {
    database.close();
    throw new Error(
      `Database schema version ${schemaVersion} is newer than this application supports.`,
    );
  }

  if (schemaVersion === 0) {
    await migrateToVersionOne(database);
  }

  return database;
}

export function getDatabase(): Promise<DatabaseSync> {
  globalForSias.__siasDatabasePromise ??= initializeDatabase();
  return globalForSias.__siasDatabasePromise;
}
