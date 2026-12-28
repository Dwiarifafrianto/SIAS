import "server-only";

import { NextResponse } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/auth";

export function rejectCrossOriginRequest(request: Request) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  const requestUrl = new URL(request.url);

  if (origin === null) {
    return fetchSite === "cross-site"
      ? NextResponse.json({ pesan: "Asal permintaan tidak diizinkan." }, { status: 403 })
      : null;
  }

  let parsedOrigin: URL;
  let expectedOrigin: string;
  try {
    parsedOrigin = new URL(origin);
    const forwardedHost = request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      .trim();
    const host = forwardedHost || request.headers.get("host") || requestUrl.host;
    const forwardedProtocol = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      .trim();
    const protocol = forwardedProtocol || requestUrl.protocol.slice(0, -1);
    expectedOrigin = new URL(`${protocol}://${host}`).origin;
  } catch {
    return NextResponse.json(
      { pesan: "Asal permintaan tidak diizinkan." },
      { status: 403 },
    );
  }
  if (
    parsedOrigin.origin === expectedOrigin &&
    origin === parsedOrigin.origin
  ) {
    return null;
  }

  return NextResponse.json(
    { pesan: "Asal permintaan tidak diizinkan." },
    { status: 403 },
  );
}

export async function authorizeApi(permission: string, request?: Request) {
  if (request) {
    const originError = rejectCrossOriginRequest(request);
    if (originError) {
      return { response: originError };
    }
  }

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
