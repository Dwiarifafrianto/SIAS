import type { LucideIcon } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type StatCardProps = {
  judul: string;
  nilai: string | number;
  keterangan?: string;
  ikon: LucideIcon;
};

export function StatCard({
  judul,
  nilai,
  keterangan,
  ikon: Ikon,
}: StatCardProps) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {judul}
        </CardTitle>
        <Ikon aria-hidden="true" className="size-4 text-primary" />
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold tracking-tight">{nilai}</p>
        {keterangan ? (
          <p className="mt-1 text-xs text-muted-foreground">{keterangan}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
