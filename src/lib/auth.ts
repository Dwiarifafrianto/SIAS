import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";

export const sessionCookieName = "sias_sesi";
const sessionLifetimeMilliseconds = 7 * 24 * 60 * 60 * 1000;

export type AuthenticatedUser = {
  id: number;
  nama: string;
  email: string;
  peran: string;
  izin: string[];
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function readAuthenticatedUser(
  row: Record<string, unknown> | undefined,
  izin: string[],
): AuthenticatedUser | null {
  if (!row) {
    return null;
  }

  const { id, nama, email, peran } = row;
  if (
    typeof id !== "number" ||
    typeof nama !== "string" ||
    typeof email !== "string" ||
    typeof peran !== "string"
  ) {
    throw new Error("The authenticated user record has an invalid shape.");
  }

  return { id, nama, email, peran, izin };
}

function getRolePermissions(database: DatabaseSync, peranId: number) {
  return database
    .prepare(
      `SELECT izin.kode
       FROM peran_izin
       JOIN izin ON izin.id = peran_izin.izin_id
       WHERE peran_izin.peran_id = ?
       ORDER BY izin.kode`,
    )
    .all(peranId)
    .map((row) => {
      if (typeof row.kode !== "string") {
        throw new Error("The permission record has an invalid shape.");
      }
      return row.kode;
    });
}

export async function authenticateCredentials(email: string, password: string) {
  const database = await getDatabase();
  const row = database
    .prepare(
      `SELECT pengguna.id, pengguna.nama, pengguna.email, pengguna.peran_id,
              pengguna.password_hash, pengguna.aktif, peran.nama AS peran
       FROM pengguna
       JOIN peran ON peran.id = pengguna.peran_id
       WHERE pengguna.email = ? COLLATE NOCASE`,
    )
    .get(email.trim().toLowerCase());

  if (!row || row.aktif !== 1 || typeof row.password_hash !== "string") {
    return null;
  }

  if (!(await bcrypt.compare(password, row.password_hash))) {
    return null;
  }

  if (typeof row.peran_id !== "number") {
    throw new Error("The user role record has an invalid shape.");
  }

  return readAuthenticatedUser(row, getRolePermissions(database, row.peran_id));
}

export async function createSession(penggunaId: number) {
  const database = await getDatabase();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionLifetimeMilliseconds);

  database
    .prepare(
      "INSERT INTO sesi (pengguna_id, token_hash, kedaluwarsa_pada) VALUES (?, ?, ?)",
    )
    .run(penggunaId, hashToken(token), expiresAt.toISOString());

  return { token, expiresAt };
}

export async function getUserForSession(token?: string) {
  if (!token) {
    return null;
  }

  const database = await getDatabase();
  const tokenHash = hashToken(token);
  database
    .prepare(
      `DELETE FROM sesi
       WHERE token_hash = ?
         AND kedaluwarsa_pada <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    )
    .run(tokenHash);

  const row = database
    .prepare(
      `SELECT pengguna.id, pengguna.nama, pengguna.email, pengguna.peran_id,
              peran.nama AS peran
       FROM sesi
       JOIN pengguna ON pengguna.id = sesi.pengguna_id
       JOIN peran ON peran.id = pengguna.peran_id
       WHERE sesi.token_hash = ?
         AND sesi.kedaluwarsa_pada > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         AND pengguna.aktif = 1`,
    )
    .get(tokenHash);

  if (!row) {
    return null;
  }

  if (typeof row.peran_id !== "number") {
    throw new Error("The session user role record has an invalid shape.");
  }

  return readAuthenticatedUser(row, getRolePermissions(database, row.peran_id));
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  return getUserForSession(cookieStore.get(sessionCookieName)?.value);
}

export async function deleteSession(token?: string) {
  if (!token) {
    return;
  }

  const database = await getDatabase();
  database.prepare("DELETE FROM sesi WHERE token_hash = ?").run(hashToken(token));
}

export async function endSession(
  token: string | undefined,
  user: AuthenticatedUser | null,
) {
  const database = await getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    if (token) {
      database
        .prepare("DELETE FROM sesi WHERE token_hash = ?")
        .run(hashToken(token));
    }
    if (user) {
      recordActivity(
        database,
        user.id,
        "logout",
        undefined,
        undefined,
        user.nama,
      );
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

export function hasPermission(user: AuthenticatedUser, permission: string) {
  return user.izin.includes(permission);
}
