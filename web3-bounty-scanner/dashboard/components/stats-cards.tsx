import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/format";
import type { DashboardStats } from "@/lib/types";

function statusVariant(status: string | undefined) {
  switch (status) {
    case "success":
      return "default" as const;
    case "failed":
      return "destructive" as const;
    case "running":
      return "secondary" as const;
    default:
      return "outline" as const;
  }
}

export function StatsCards({ stats }: { stats: DashboardStats }) {
  const lastRun = stats.lastScanRun;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-muted-foreground text-sm font-normal">
            Bounty programs
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-semibold">{stats.totalPrograms}</div>
          <p className="text-xs text-muted-foreground mt-1">
            {stats.activeCount} active
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-muted-foreground text-sm font-normal">
            Repos scanned
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-semibold">{stats.totalRepos}</div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-muted-foreground text-sm font-normal">
            Needs review
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-semibold">
            {stats.needsReviewCount}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            parsing failed or low confidence
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-muted-foreground text-sm font-normal">
            Last scan run
          </CardTitle>
        </CardHeader>
        <CardContent>
          {lastRun ? (
            <div className="flex items-center gap-2">
              <Badge variant={statusVariant(lastRun.status)}>
                {lastRun.status}
              </Badge>
              <span className="text-sm text-muted-foreground">
                {lastRun.run_type === "master_rescan"
                  ? "master rescan"
                  : "incremental"}
              </span>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">No runs yet</div>
          )}
          {lastRun && (
            <p className="text-xs text-muted-foreground mt-1">
              {formatRelativeTime(lastRun.started_at)}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
