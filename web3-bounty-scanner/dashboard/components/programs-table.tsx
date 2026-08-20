"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnFiltersState,
  type SortingState,
} from "@tanstack/react-table";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
import {
  programsColumns,
  programsGlobalFilterFn,
} from "@/components/columns/programs-columns";
import { formatUsd, PLATFORM_LABELS } from "@/lib/format";
import type { BountyProgramListItem } from "@/lib/types";

type ReviewFilter = "all" | "needs_review" | "reviewed";
type ActiveFilter = "all" | "active" | "inactive";

function roundUpRewardBound(value: number): number {
  if (value <= 1000) return 1000;
  const magnitude = 10 ** (Math.floor(Math.log10(value)) );
  return Math.ceil(value / magnitude) * magnitude;
}

export function ProgramsTable({ data }: { data: BountyProgramListItem[] }) {
  const router = useRouter();

  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "last_updated_at", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    []
  );
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [reviewFilter, setReviewFilter] = React.useState<ReviewFilter>("all");
  const [activeFilter, setActiveFilter] = React.useState<ActiveFilter>("all");
  const [selectedPlatforms, setSelectedPlatforms] = React.useState<string[]>(
    []
  );

  const maxRewardBound = React.useMemo(() => {
    const max = data.reduce(
      (acc, program) =>
        Math.max(acc, program.max_reward_usd ?? program.min_reward_usd ?? 0),
      0
    );
    return roundUpRewardBound(max);
  }, [data]);

  const [rewardRange, setRewardRange] = React.useState<[number, number]>([
    0,
    maxRewardBound,
  ]);

  React.useEffect(() => {
    setRewardRange([0, maxRewardBound]);
  }, [maxRewardBound]);

  React.useEffect(() => {
    setColumnFilters((prev) => {
      const next = prev.filter(
        (f) => !["platform", "needs_review", "is_active", "reward"].includes(f.id)
      );
      if (selectedPlatforms.length) {
        next.push({ id: "platform", value: selectedPlatforms });
      }
      if (reviewFilter !== "all") {
        next.push({ id: "needs_review", value: reviewFilter === "needs_review" });
      }
      if (activeFilter !== "all") {
        next.push({ id: "is_active", value: activeFilter === "active" });
      }
      if (rewardRange[0] > 0 || rewardRange[1] < maxRewardBound) {
        next.push({ id: "reward", value: rewardRange });
      }
      return next;
    });
  }, [selectedPlatforms, reviewFilter, activeFilter, rewardRange, maxRewardBound]);

  const table = useReactTable({
    data,
    columns: programsColumns,
    state: { sorting, columnFilters, globalFilter },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: programsGlobalFilterFn,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
  });

  const activeFilterCount =
    (selectedPlatforms.length ? 1 : 0) +
    (reviewFilter !== "all" ? 1 : 0) +
    (activeFilter !== "all" ? 1 : 0) +
    (rewardRange[0] > 0 || rewardRange[1] < maxRewardBound ? 1 : 0);

  function resetFilters() {
    setSelectedPlatforms([]);
    setReviewFilter("all");
    setActiveFilter("all");
    setRewardRange([0, maxRewardBound]);
    setGlobalFilter("");
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search repo or title…"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            className="pl-8"
          />
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm">
              Platform
              {selectedPlatforms.length > 0 && (
                <span className="ml-1 rounded-full bg-muted px-1.5 text-xs">
                  {selectedPlatforms.length}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-56" align="start">
            <div className="flex flex-col gap-1">
              {Object.entries(PLATFORM_LABELS).map(([value, label]) => {
                const checked = selectedPlatforms.includes(value);
                return (
                  <label
                    key={value}
                    className="flex items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted cursor-pointer"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(value_) => {
                        setSelectedPlatforms((prev) =>
                          value_
                            ? [...prev, value]
                            : prev.filter((p) => p !== value)
                        );
                      }}
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        <Select
          value={reviewFilter}
          onValueChange={(value) => setReviewFilter(value as ReviewFilter)}
        >
          <SelectTrigger size="sm" className="w-36">
            <SelectValue placeholder="Review" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All reviews</SelectItem>
            <SelectItem value="needs_review">Needs review</SelectItem>
            <SelectItem value="reviewed">Reviewed</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={activeFilter}
          onValueChange={(value) => setActiveFilter(value as ActiveFilter)}
        >
          <SelectTrigger size="sm" className="w-32">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm">
              Reward range
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64" align="start">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-sm font-medium">
                <span>{formatUsd(rewardRange[0])}</span>
                <span>{formatUsd(rewardRange[1])}</span>
              </div>
              <Slider
                min={0}
                max={maxRewardBound}
                step={Math.max(1, Math.round(maxRewardBound / 100))}
                value={rewardRange}
                onValueChange={(value) =>
                  setRewardRange([value[0], value[1]] as [number, number])
                }
              />
            </div>
          </PopoverContent>
        </Popover>

        {activeFilterCount > 0 && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            <X className="size-4" />
            Reset filters
          </Button>
        )}

        <div className="ml-auto">
          <DataTableColumnToggle table={table} />
        </div>
      </div>

      <DataTable
        table={table}
        onRowClick={(program) => router.push(`/programs/${program.id}`)}
        emptyMessage="No bounty programs match these filters."
      />
      <DataTablePagination table={table} />
    </div>
  );
}
