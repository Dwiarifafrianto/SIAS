"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const [sedangKeluar, setSedangKeluar] = useState(false);
  const router = useRouter();

  async function keluar() {
    setSedangKeluar(true);
    try {
      const response = await fetch("/api/logout", { method: "POST" });
      if (!response.ok) {
        toast.error("Sesi belum dapat diakhiri. Silakan coba lagi.");
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Tidak dapat terhubung ke server. Silakan coba lagi.");
    } finally {
      setSedangKeluar(false);
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={sedangKeluar}
      onClick={keluar}
      className="text-muted-foreground"
    >
      <LogOut aria-hidden="true" />
      <span>{sedangKeluar ? "Keluar..." : "Keluar"}</span>
    </Button>
  );
}
