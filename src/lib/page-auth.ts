import "server-only";

import { notFound, redirect } from "next/navigation";
import { getCurrentUser, hasPermission, type AuthenticatedUser } from "@/lib/auth";

export async function requirePagePermission(
  permission: string,
): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (!hasPermission(user, permission)) {
    notFound();
  }

  return user;
}
