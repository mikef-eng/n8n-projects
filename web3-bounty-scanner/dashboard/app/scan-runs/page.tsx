import { getScanRuns } from "@/lib/queries";
import { ScanRunsChart } from "@/components/scan-runs-chart";
import { ScanRunsTable } from "@/components/scan-runs-table";

export const dynamic = "force-dynamic";

export default async function ScanRunsPage() {
  const scanRuns = await getScanRuns();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Scan Runs</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Observability log for the daily discovery and weekly master
          rescan workflow executions.
        </p>
      </div>
      <ScanRunsChart data={scanRuns} />
      <ScanRunsTable data={scanRuns} />
    </div>
  );
}
