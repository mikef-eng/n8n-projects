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
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable } from "@/components/data-table/data-table";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { DataTableColumnToggle } from "@/components/data-table/data-table-column-toggle";
import { reposColumns, reposGlobalFilterFn } from "@/components/columns/repos-columns";
import type { Repo } from "@/lib/types";

export function ReposTable({ data }: { data: Repo[] }) {
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "discovered_at", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [language, setLanguage] = React.useState("all");

  const languages = React.useMemo(() => {
    const set = new Set<string>();
    for (const repo of data) {
      if (repo.primary_language) set.add(repo.primary_language);
    }
    return Array.from(set).sort();
  }, [data]);

  React.useEffect(() => {
    setColumnFilters((prev) => {
      const next = prev.filter((f) => !["status", "primary_language"].includes(f.id));
      if (status !== "all") next.push({ id: "status", value: status });
      if (language !== "all") next.push({ id: "primary_language", value: language });
      return next;
    });
  }, [status, language]);

  const table = useReactTable({
    data,
    columns: reposColumns,
    state: { sorting, columnFilters, globalFilter },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: reposGlobalFilterFn,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search name, description, topic…"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            className="pl-8"
          />
        </div>

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger size="sm" className="w-36">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="removed">Removed</SelectItem>
          </SelectContent>
        </Select>

        {languages.length > 0 && (
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger size="sm" className="w-40">
              <SelectValue placeholder="Language" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All languages</SelectItem>
              {languages.map((lang) => (
                <SelectItem key={lang} value={lang}>
                  {lang}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <div className="ml-auto">
          <DataTableColumnToggle table={table} />
        </div>
      </div>

      <DataTable table={table} emptyMessage="No repos match these filters." />
      <DataTablePagination table={table} />
    </div>
  );
}
