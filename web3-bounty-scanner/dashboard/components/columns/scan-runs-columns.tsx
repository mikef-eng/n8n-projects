"use client";

import { createColumnHelper, type FilterFn } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { SortableHeader } from "@/components/data-table/sortable-header";
import { formatDateTime, formatDuration, formatRelativeTime } from "@/lib/format";
import type { ScanRun } from "@/lib/types";

const helper = createColumnHelper<ScanRun>();

export const scanRunEqualsFilterFn: FilterFn<ScanRun> = (row, columnId, filterValue: string) => {
  if (!filterValue || filterValue === "all") return true;
  return row.getValue(columnId) === filterValue;
};

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive"> = {
  success: "default",
  running: "secondary",
  failed: "destructive",
};

export const scanRunsColumns = [
  helper.accessor("run_type", {
    id: "run_type",
    header: ({ column }) => <SortableHeader column={column}>Run type</SortableHeader>,
    filterFn: scanRunEqualsFilterFn,
    cell: ({ getValue }) => (
      <Badge variant="outline">
        {getValue() === "master_rescan" ? "Master rescan" : "Incremental"}
      </Badge>
    ),
  }),
  helper.accessor("started_at", {
    id: "started_at",
    header: ({ column }) => <SortableHeader column={column}>Started</SortableHeader>,
    cell: ({ getValue }) => (
      <span className="text-sm whitespace-nowrap" title={formatDateTime(getValue())}>
        {formatRelativeTime(getValue())}
      </span>
    ),
  }),
  helper.display({
    id: "duration",
    header: "Duration",
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground whitespace-nowrap">
        {formatDuration(row.original.started_at, row.original.finished_at)}
      </span>
    ),
  }),
  helper.accessor("repos_discovered", {
    id: "repos_discovered",
    header: ({ column }) => <SortableHeader column={column}>Discovered</SortableHeader>,
  }),
  helper.accessor("repos_updated", {
    id: "repos_updated",
    header: ({ column }) => <SortableHeader column={column}>Updated</SortableHeader>,
  }),
  helper.accessor("status", {
    id: "status",
    header: ({ column }) => <SortableHeader column={column}>Status</SortableHeader>,
    filterFn: scanRunEqualsFilterFn,
    cell: ({ getValue }) => {
      const status = getValue();
      return (
        <Badge variant={STATUS_VARIANT[status] ?? "outline"} className="capitalize">
          {status}
        </Badge>
      );
    },
  }),
  helper.accessor("errors", {
    id: "errors",
    header: "Errors",
    enableSorting: false,
    cell: ({ getValue }) => {
      const errors = getValue();
      if (!errors?.length) return <span className="text-muted-foreground">—</span>;
      return (
        <details>
          <summary className="cursor-pointer text-sm">
            <Badge variant="destructive">{errors.length}</Badge>
          </summary>
          <pre className="mt-2 max-w-md max-h-48 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap">
            {JSON.stringify(errors, null, 2)}
          </pre>
        </details>
      );
    },
  }),
];
