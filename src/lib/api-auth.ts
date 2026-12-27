import "server-only";

import { NextResponse } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/auth";

export async function authorizeApi(permission: string) {
  const user = await getCurrentUser();

  if (!user) {
    return {
      response: NextResponse.json({ pesan: "Sesi login diperlukan." }, { status: 401 }),
    };
  }

  if (!hasPermission(user, permission)) {
    return {
      response: NextResponse.json({ pesan: "Anda tidak memiliki akses." }, { status: 403 }),
    };
  }

  return { user };
}
