import "server-only";

import { randomUUID } from "node:crypto";
import {
  chmod,
  mkdir,
  readdir,
  rename,
  stat,
  unlink,
} from "node:fs/promises";
import {
  renameSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";
import { backup as sqliteBackup, DatabaseSync } from "node:sqlite";
import { recordActivity } from "@/lib/activity";
import {
  getDatabase,
  getDatabasePath,
  getDataDirectory,
  replaceDatabaseConnection,
} from "@/lib/db";

const currentSchemaVersion = 6;
const backupFilePattern =
  /^sias-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9-]{36}\.db$/;
const backupDirectory = path.join(getDataDirectory(), "private", "backups");

let operationQueue = Promise.resolve();

export class BackupError extends Error {
  constructor(
    message: string,
    readonly status = 500,
  ) {
    super(message);
  }
}

type BackupRecord = {
  id: number;
  nama_file: string;
  ukuran: number;
  dibuat_pada: string;
  dibuat_oleh: string | null;
  dipulihkan_pada: string | null;
  dipulihkan_oleh: string | null;
};

function serialized<T>(operation: () => Promise<T>) {
  const result = operationQueue.then(operation);
  operationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

async function prepareBackupDirectory() {
  await mkdir(backupDirectory, { recursive: true, mode: 0o700 });
  await chmod(backupDirectory, 0o700);
}

function isMissingFile(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

async function removeIfPresent(filePath: string) {
  try {
    await unlink(filePath);
  } catch (error) {
    if (!isMissingFile(error)) {
      throw error;
    }
  }
}

function verifyDatabaseFile(filePath: string) {
  const database = new DatabaseSync(filePath, { readOnly: true });
  try {
    const integrity = database.prepare("PRAGMA integrity_check").all();
    if (
      integrity.length !== 1 ||
      integrity[0].integrity_check !== "ok"
    ) {
      throw new BackupError("Database tidak lolos pemeriksaan integritas.", 409);
    }
    if (database.prepare("PRAGMA foreign_key_check").all().length > 0) {
      throw new BackupError("Database memiliki relasi yang tidak konsisten.", 409);
    }
    const version = database.prepare("PRAGMA user_version").get();
    if (Number(version?.user_version) !== currentSchemaVersion) {
      throw new BackupError(
        "Versi database backup tidak sesuai dengan versi aplikasi.",
        409,
      );
    }
  } finally {
    database.close();
  }
}

function readBackupRecord(row: Record<string, unknown> | undefined) {
  if (
    !row ||
    typeof row.id !== "number" ||
    typeof row.nama_file !== "string" ||
    typeof row.ukuran !== "number" ||
    typeof row.dibuat_pada !== "string" ||
    (row.dibuat_oleh !== null && typeof row.dibuat_oleh !== "string") ||
    (row.dipulihkan_pada !== null &&
      typeof row.dipulihkan_pada !== "string") ||
    (row.dipulihkan_oleh !== null &&
      typeof row.dipulihkan_oleh !== "string")
  ) {
    throw new Error("Riwayat backup memiliki format yang tidak valid.");
  }

  return {
    id: row.id,
    nama_file: row.nama_file,
    ukuran: row.ukuran,
    dibuat_pada: row.dibuat_pada,
    dibuat_oleh: row.dibuat_oleh,
    dipulihkan_pada: row.dipulihkan_pada,
    dipulihkan_oleh: row.dipulihkan_oleh,
  };
}

async function reconcileBackupFiles() {
  await prepareBackupDirectory();
  const database = await getDatabase();
  const entries = await readdir(backupDirectory, { withFileTypes: true });
  const files = entries.filter(
    (entry) => entry.isFile() && backupFilePattern.test(entry.name),
  );
  const insertBackup = database.prepare(
    `INSERT OR IGNORE INTO backup
       (nama_file, ukuran, dibuat_pada)
     VALUES (?, ?, ?)`,
  );
  const readBackup = database.prepare(
    `SELECT backup.id, backup.nama_file, backup.ukuran, backup.dibuat_pada,
            pembuat.nama AS dibuat_oleh, backup.dipulihkan_pada,
            pemulih.nama AS dipulihkan_oleh
     FROM backup
     LEFT JOIN pengguna AS pembuat ON pembuat.id = backup.dibuat_oleh
     LEFT JOIN pengguna AS pemulih ON pemulih.id = backup.dipulihkan_oleh
     WHERE backup.nama_file = ?`,
  );

  const records: BackupRecord[] = [];
  for (const file of files) {
    const filePath = path.join(backupDirectory, file.name);
    const fileInfo = await stat(filePath);
    insertBackup.run(file.name, fileInfo.size, fileInfo.mtime.toISOString());
    records.push(readBackupRecord(readBackup.get(file.name)));
  }

  return records.sort((left, right) =>
    right.dibuat_pada.localeCompare(left.dibuat_pada),
  );
}

export async function listDatabaseBackups() {
  return reconcileBackupFiles();
}

export async function createDatabaseBackup(
  userId: number,
  userName: string,
) {
  return serialized(async () => {
    await prepareBackupDirectory();
    const database = await getDatabase();
    verifyDatabaseFile(getDatabasePath());

    const fileId = randomUUID();
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `sias-${timestamp}-${fileId}.db`;
    const temporaryPath = path.join(backupDirectory, `.tmp-${fileId}`);
    const finalPath = path.join(backupDirectory, fileName);
    let finalCreated = false;

    try {
      await sqliteBackup(database, temporaryPath);
      await chmod(temporaryPath, 0o600);
      verifyDatabaseFile(temporaryPath);
      await rename(temporaryPath, finalPath);
      finalCreated = true;
      const fileInfo = await stat(finalPath);
      const createdAt = new Date().toISOString();

      database.exec("BEGIN IMMEDIATE");
      try {
        const result = database
          .prepare(
            `INSERT INTO backup (nama_file, ukuran, dibuat_oleh, dibuat_pada)
             VALUES (?, ?, ?, ?)`,
          )
          .run(fileName, fileInfo.size, userId, createdAt);
        const backupId = Number(result.lastInsertRowid);
        recordActivity(
          database,
          userId,
          "backup.dibuat",
          "backup",
          backupId,
          userName,
        );
        database.exec("COMMIT");
        return {
          id: backupId,
          nama_file: fileName,
          ukuran: fileInfo.size,
          dibuat_pada: createdAt,
          dibuat_oleh: userName,
          dipulihkan_pada: null,
          dipulihkan_oleh: null,
        } satisfies BackupRecord;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    } catch (error) {
      await removeIfPresent(temporaryPath);
      if (finalCreated) {
        await removeIfPresent(finalPath);
      }
      throw error;
    }
  });
}

export async function restoreDatabaseBackup(
  backupId: number,
  userId: number,
  userName: string,
) {
  return serialized(async () => {
    await prepareBackupDirectory();
    const database = await getDatabase();
    const backupRow = database
      .prepare(
        `SELECT id, nama_file, ukuran, dibuat_oleh, dibuat_pada
         FROM backup
         WHERE id = ?`,
      )
      .get(backupId);
    if (
      !backupRow ||
      typeof backupRow.nama_file !== "string" ||
      !backupFilePattern.test(backupRow.nama_file)
    ) {
      throw new BackupError("File backup tidak ditemukan.", 404);
    }

    const fileName = backupRow.nama_file;
    const sourcePath = path.join(backupDirectory, fileName);
    const sourceInfo = await stat(sourcePath);
    verifyDatabaseFile(sourcePath);

    const restoreId = randomUUID();
    const preparedPath = path.join(backupDirectory, `.restore-${restoreId}`);
    const previousPath = path.join(backupDirectory, `.previous-${restoreId}`);
    const failedPath = path.join(backupDirectory, `.failed-${restoreId}`);

    try {
      const sourceDatabase = new DatabaseSync(sourcePath, { readOnly: true });
      try {
        await sqliteBackup(sourceDatabase, preparedPath);
      } finally {
        sourceDatabase.close();
      }
      await chmod(preparedPath, 0o600);
      verifyDatabaseFile(preparedPath);
    } catch (error) {
      await removeIfPresent(preparedPath);
      throw error;
    }

    const activePath = getDatabasePath();
    let previousMoved = false;
    let restoredMoved = false;
    let restoredDatabase: DatabaseSync | null = null;

    try {
      database.close();
      renameSync(activePath, previousPath);
      previousMoved = true;
      renameSync(preparedPath, activePath);
      restoredMoved = true;

      restoredDatabase = new DatabaseSync(activePath);
      restoredDatabase.exec("PRAGMA foreign_keys = ON");
      replaceDatabaseConnection(restoredDatabase);

      const now = new Date().toISOString();
      restoredDatabase.exec("BEGIN IMMEDIATE");
      try {
        const existing = restoredDatabase
          .prepare("SELECT id FROM backup WHERE nama_file = ?")
          .get(fileName);
        const creatorId =
          typeof backupRow.dibuat_oleh === "number" &&
          restoredDatabase
            .prepare("SELECT id FROM pengguna WHERE id = ?")
            .get(backupRow.dibuat_oleh)
            ? backupRow.dibuat_oleh
            : null;
        let restoredBackupId: number;
        if (typeof existing?.id === "number") {
          restoredBackupId = existing.id;
        } else {
          const inserted = restoredDatabase
            .prepare(
              `INSERT INTO backup
                 (nama_file, ukuran, dibuat_oleh, dibuat_pada)
               VALUES (?, ?, ?, ?)`,
            )
            .run(
              fileName,
              sourceInfo.size,
              creatorId,
              typeof backupRow.dibuat_pada === "string"
                ? backupRow.dibuat_pada
                : sourceInfo.mtime.toISOString(),
            );
          restoredBackupId = Number(inserted.lastInsertRowid);
        }
        const restoreActorId = restoredDatabase
          .prepare("SELECT id FROM pengguna WHERE id = ?")
          .get(userId)
          ? userId
          : null;
        restoredDatabase
          .prepare(
            `UPDATE backup
             SET ukuran = ?, dipulihkan_oleh = ?, dipulihkan_pada = ?
             WHERE id = ?`,
          )
          .run(sourceInfo.size, restoreActorId, now, restoredBackupId);
        recordActivity(
          restoredDatabase,
          restoreActorId,
          "backup.dipulihkan",
          "backup",
          restoredBackupId,
          userName,
        );
        restoredDatabase.exec("COMMIT");
      } catch (error) {
        restoredDatabase.exec("ROLLBACK");
        throw error;
      }

      try {
        unlinkSync(previousPath);
      } catch (error) {
        console.error("Salinan database sebelum restore belum dapat dibersihkan:", error);
      }
      return;
    } catch (error) {
      if (restoredDatabase?.isOpen) {
        restoredDatabase.close();
      }
      if (restoredMoved) {
        renameSync(activePath, failedPath);
      }
      if (previousMoved) {
        renameSync(previousPath, activePath);
      }
      const recoveredDatabase = new DatabaseSync(activePath);
      recoveredDatabase.exec("PRAGMA foreign_keys = ON");
      replaceDatabaseConnection(recoveredDatabase);
      try {
        unlinkSync(failedPath);
      } catch (cleanupError) {
        if (!isMissingFile(cleanupError)) {
          console.error("Database restore yang gagal belum dapat dibersihkan:", cleanupError);
        }
      }
      await removeIfPresent(preparedPath);
      throw error;
    }
  });
}
