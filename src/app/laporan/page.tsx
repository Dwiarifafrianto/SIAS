import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { ReportPanel } from "@/components/reports/report-panel";
import { getDatabase } from "@/lib/db";
import { requireAnyPagePermission } from "@/lib/page-auth";
import { getReportRows } from "@/lib/reports";
import {
  reportDefinitions,
  reportPermissions,
  type ReportModule,
} from "@/lib/report-types";

export const instant = false;

export default async function ReportsPage() {
  const permissions = Object.values(reportPermissions);
  const user = await requireAnyPagePermission(permissions);
  const reports = (Object.keys(reportDefinitions) as ReportModule[])
    .filter((module) => user.izin.includes(reportPermissions[module]))
    .map((module) => reportDefinitions[module]);
  const firstReport = reports[0];
  if (!firstReport) {
    notFound();
  }

  const database = await getDatabase();
  const data = getReportRows(database, firstReport.module);

  return (
    <AdminShell pengguna={user} judul="Laporan" hrefAktif="/laporan">
      <ReportPanel
        reports={reports}
        reportAwal={firstReport.module}
        dataAwal={data}
      />
    </AdminShell>
  );
}
