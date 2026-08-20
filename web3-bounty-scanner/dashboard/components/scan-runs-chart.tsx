"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import type { ScanRun } from "@/lib/types";

const CHART_RUN_COUNT = 20;

export function ScanRunsChart({ data }: { data: ScanRun[] }) {
  const chartData = data
    .slice(0, CHART_RUN_COUNT)
    .slice()
    .reverse()
    .map((run) => ({
      label: new Date(run.started_at).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      startedAt: run.started_at,
      discovered: run.repos_discovered,
      updated: run.repos_updated,
    }));

  if (chartData.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-normal text-muted-foreground">
          Repos discovered / updated - last {chartData.length} runs
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
              <XAxis
                dataKey="label"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                className="fill-muted-foreground"
              />
              <YAxis
                fontSize={12}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                className="fill-muted-foreground"
                width={28}
              />
              <Tooltip
                labelFormatter={(_, payload) =>
                  payload?.[0]?.payload?.startedAt
                    ? formatDateTime(payload[0].payload.startedAt)
                    : ""
                }
                contentStyle={{
                  fontSize: 12,
                  borderRadius: 8,
                }}
              />
              <Bar dataKey="discovered" name="Discovered" fill="var(--chart-1)" radius={3} />
              <Bar dataKey="updated" name="Updated" fill="var(--chart-3)" radius={3} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
