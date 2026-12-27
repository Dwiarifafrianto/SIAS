import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { deleteSession, sessionCookieName } from "@/lib/auth";

export async function POST() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;

  try {
    await deleteSession(token);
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
