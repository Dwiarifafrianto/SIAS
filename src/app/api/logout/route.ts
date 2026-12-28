import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  endSession,
  getUserForSession,
  sessionCookieName,
} from "@/lib/auth";
import { rejectCrossOriginRequest } from "@/lib/api-auth";

export async function POST(request: Request) {
  const originError = rejectCrossOriginRequest(request);
  if (originError) {
    return originError;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;

  try {
    const user = await getUserForSession(token);
    await endSession(token, user);
    const response = NextResponse.json({ berhasil: true, data: {} });
    response.cookies.set(sessionCookieName, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (error) {
    console.error("Gagal memproses logout SIAS:", error);
    return NextResponse.json(
      { pesan: "Terjadi kesalahan pada server." },
      { status: 500 },
    );
  }
}
