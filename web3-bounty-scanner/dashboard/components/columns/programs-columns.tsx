"use client";

import { ExternalLink, Star } from "lucide-react";
import { createColumnHelper, type FilterFn } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { SortableHeader } from "@/components/data-table/sortable-header";
import {
  formatDateTime,
  formatPlatform,
  formatRelativeTime,
  formatRewardRange,
} from "@/lib/format";
import type { BountyProgramListItem } from "@/lib/types";

const helper = createColumnHelper<BountyProgramListItem>();

export const platformFilterFn: FilterFn<BountyProgramListItem> = (
  row,
  columnId,
  filterValue: string[]
) => {
  if (!filterValue?.length) return true;
  return filterValue.includes(row.getValue(columnId));
};

export const booleanFilterFn: FilterFn<BountyProgramListItem> = (
  row,
  columnId,
  filterValue: boolean
) => {
  if (filterValue === undefined) return true;
  return row.getValue(columnId) === filterValue;
};

export const rewardRangeFilterFn: FilterFn<BountyProgramListItem> = (
  row,
  columnId,
  filterValue: [number, number]
) => {
  const value = row.getValue<number | null>(columnId);
  if (value === null || value === undefined) return true;
  const [min, max] = filterValue;
  return value >= min && value <= max;
};

export const programsGlobalFilterFn: FilterFn<BountyProgramListItem> = (
  row,
  _columnId,
  filterValue: string
) => {
  const search = filterValue.trim().toLowerCase();
  if (!search) return true;
  const program = row.original;
  return (
    program.repo_full_name.toLowerCase().includes(search) ||
    (program.title ?? "").toLowerCase().includes(search) ||
    formatPlatform(program.platform).toLowerCase().includes(search)
  );
};

const SEVERITY_VARIANT: Record<string, "destructive" | "secondary" | "outline"> = {
  critical: "destructive",
  high: "destructive",
  medium: "secondary",
  low: "outline",
};

export const programsColumns = [
  helper.accessor("repo_full_name", {
    id: "repo_full_name",
    header: ({ column }) => (
      <SortableHeader column={column}>Repo</SortableHeader>
    ),
    cell: ({ row }) => {
      const program = row.original;
      return (
        <div className="flex flex-col gap-0.5 max-w-64">
          <div className="flex items-center gap-1.5">
            <a
              href={program.repo_html_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="font-medium hover:underline truncate inline-flex items-center gap-1"
            >
              {program.repo_full_name}
              <ExternalLink className="size-3 shrink-0 opacity-50" />
            </a>
          </div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Star className="size-3" />
            {program.repo_stargazers_count}
            {program.repo_primary_language && (
              <>
                <span>·</span>
                <span>{program.repo_primary_language}</span>
              </>
            )}
          </div>
        </div>
      );
    },
  }),
  helper.accessor("platform", {
    id: "platform",
    header: ({ column }) => (
      <SortableHeader column={column}>Platform</SortableHeader>
    ),
    filterFn: platformFilterFn,
    cell: ({ getValue }) => (
      <Badge variant="outline">{formatPlatform(getValue())}</Badge>
    ),
  }),
  helper.accessor("title", {
    id: "title",
    header: "Title",
    cell: ({ row }) => (
      <span className="line-clamp-2 max-w-72 text-sm">
        {row.original.title ?? row.original.source_file_path ?? "—"}
      </span>
    ),
  }),
  helper.accessor(
    (row) => row.max_reward_usd ?? row.min_reward_usd ?? null,
    {
      id: "reward",
      header: ({ column }) => (
        <SortableHeader column={column}>Reward</SortableHeader>
      ),
      filterFn: rewardRangeFilterFn,
      sortUndefined: "last",
      cell: ({ row }) => (
        <span className="font-medium whitespace-nowrap">
          {formatRewardRange(
            row.original.min_reward_usd,
            row.original.max_reward_usd
          )}
        </span>
      ),
    }
  ),
  helper.accessor("reward_tiers", {
    id: "severity",
    header: "Severity tiers",
    enableSorting: false,
    cell: ({ row }) => {
      const tiers = row.original.reward_tiers;
      if (!tiers.length) return <span className="text-muted-foreground">—</span>;
      return (
        <div className="flex flex-wrap gap-1 max-w-56">
          {tiers.map((tier) => (
            <Badge
              key={tier.id}
              variant={SEVERITY_VARIANT[tier.severity.toLowerCase()] ?? "outline"}
              title={formatRewardRange(tier.reward_min, tier.reward_max)}
            >
              {tier.severity}
            </Badge>
          ))}
        </div>
      );
    },
  }),
  helper.accessor("needs_review", {
    id: "needs_review",
    header: ({ column }) => (
      <SortableHeader column={column}>Review</SortableHeader>
    ),
    filterFn: booleanFilterFn,
    cell: ({ getValue }) =>
      getValue() ? (
        <Badge variant="destructive">Needs review</Badge>
      ) : (
        <Badge variant="secondary">Reviewed</Badge>
      ),
  }),
  helper.accessor("is_active", {
    id: "is_active",
    header: ({ column }) => (
      <SortableHeader column={column}>Status</SortableHeader>
    ),
    filterFn: booleanFilterFn,
    cell: ({ getValue }) =>
      getValue() ? (
        <Badge>Active</Badge>
      ) : (
        <Badge variant="outline">Inactive</Badge>
      ),
  }),
  helper.accessor("last_verified_at", {
    id: "last_verified_at",
    header: ({ column }) => (
      <SortableHeader column={column}>Last verified</SortableHeader>
    ),
    cell: ({ getValue }) => (
      <span
        className="text-sm text-muted-foreground whitespace-nowrap"
        title={formatDateTime(getValue())}
      >
        {formatRelativeTime(getValue())}
      </span>
    ),
  }),
  helper.accessor("last_updated_at", {
    id: "last_updated_at",
    header: ({ column }) => (
      <SortableHeader column={column}>Last changed</SortableHeader>
    ),
    cell: ({ getValue }) => (
      <span
        className="text-sm text-muted-foreground whitespace-nowrap"
        title={formatDateTime(getValue())}
      >
        {formatRelativeTime(getValue())}
      </span>
    ),
  }),
];
