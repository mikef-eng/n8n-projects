"use client";

import * as React from "react";
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnFiltersState,
  type SortingState,
} from "@tanstack/react-table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable } from "@/components/data-table/data-table";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { scanRunsColumns } from "@/components/columns/scan-runs-columns";
import type { ScanRun } from "@/lib/types";

export function ScanRunsTable({ data }: { data: ScanRun[] }) {
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "started_at", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [runType, setRunType] = React.useState("all");
  const [status, setStatus] = React.useState("all");

  React.useEffect(() => {
    setColumnFilters((prev) => {
      const next = prev.filter((f) => !["run_type", "status"].includes(f.id));
      if (runType !== "all") next.push({ id: "run_type", value: runType });
      if (status !== "all") next.push({ id: "status", value: status });
      return next;
    });
  }, [runType, status]);

  const table = useReactTable({
    data,
    columns: scanRunsColumns,
    state: { sorting, columnFilters },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={runType} onValueChange={setRunType}>
          <SelectTrigger size="sm" className="w-40">
            <SelectValue placeholder="Run type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All run types</SelectItem>
            <SelectItem value="incremental">Incremental</SelectItem>
            <SelectItem value="master_rescan">Master rescan</SelectItem>
          </SelectContent>
        </Select>

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger size="sm" className="w-36">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="running">Running</SelectItem>
            <SelectItem value="success">Success</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable table={table} emptyMessage="No scan runs recorded yet." />
      <DataTablePagination table={table} />
    </div>
  );
}
