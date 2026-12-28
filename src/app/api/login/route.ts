import { NextResponse } from "next/server";
import {
  authenticateCredentials,
  createSession,
  deleteSession,
  sessionCookieName,
  sessionCookieOptions,
} from "@/lib/auth";
import { rejectCrossOriginRequest } from "@/lib/api-auth";
import { recordActivity } from "@/lib/activity";
import { getDatabase } from "@/lib/db";

function errorResponse(pesan: string, status: number) {
  return NextResponse.json({ pesan }, { status });
}

export async function POST(request: Request) {
  const originError = rejectCrossOriginRequest(request);
  if (originError) {
    return originError;
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return errorResponse("Permintaan harus menggunakan format JSON.", 415);
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return errorResponse("Format permintaan tidak valid.", 400);
  }

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return errorResponse("Email dan kata sandi wajib diisi.", 400);
  }

  const body = input as Record<string, unknown>;
  const { email, password } = body;
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    password.length === 0 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return errorResponse("Email atau kata sandi tidak valid.", 400);
  }

  try {
    const user = await authenticateCredentials(email, password);
    if (!user) {
      return errorResponse("Email atau kata sandi salah.", 401);
    }

    const session = await createSession(user.id);
    try {
      const database = await getDatabase();
      recordActivity(
        database,
        user.id,
        "login.berhasil",
        undefined,
        undefined,
        user.nama,
      );
    } catch (error) {
      await deleteSession(session.token);
      throw error;
    }
    const response = NextResponse.json({
      berhasil: true,
      data: { nama: user.nama, email: user.email },
    });
    response.cookies.set(
      sessionCookieName,
      session.token,
      sessionCookieOptions(session.expiresAt),
    );
    return response;
  } catch (error) {
    console.error("Gagal memproses login SIAS:", error);
    return errorResponse("Terjadi kesalahan pada server.", 500);
  }
}
