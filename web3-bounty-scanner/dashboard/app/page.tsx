import { getBountyPrograms, getDashboardStats } from "@/lib/queries";
import { StatsCards } from "@/components/stats-cards";
import { ProgramsTable } from "@/components/programs-table";

export const dynamic = "force-dynamic";

export default async function ProgramsPage() {
  const [programs, stats] = await Promise.all([
    getBountyPrograms(),
    getDashboardStats(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Bounty Programs
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Every bounty-relevant program the scanner has cataloged, joined
          with its source repo and severity reward tiers.
        </p>
      </div>
      <StatsCards stats={stats} />
      <ProgramsTable data={programs} />
    </div>
  );
}
