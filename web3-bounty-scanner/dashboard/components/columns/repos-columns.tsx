"use client";

import { ExternalLink, Star } from "lucide-react";
import { createColumnHelper, type FilterFn } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { SortableHeader } from "@/components/data-table/sortable-header";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import type { Repo } from "@/lib/types";

const helper = createColumnHelper<Repo>();

export const repoStatusFilterFn: FilterFn<Repo> = (row, columnId, filterValue: string) => {
  if (!filterValue || filterValue === "all") return true;
  return row.getValue(columnId) === filterValue;
};

export const repoLanguageFilterFn: FilterFn<Repo> = (row, columnId, filterValue: string) => {
  if (!filterValue || filterValue === "all") return true;
  return row.getValue(columnId) === filterValue;
};

export const reposGlobalFilterFn: FilterFn<Repo> = (row, _columnId, filterValue: string) => {
  const search = filterValue.trim().toLowerCase();
  if (!search) return true;
  const repo = row.original;
  return (
    repo.full_name.toLowerCase().includes(search) ||
    (repo.description ?? "").toLowerCase().includes(search) ||
    repo.topics.some((topic) => topic.toLowerCase().includes(search))
  );
};

const STATUS_VARIANT: Record<string, "default" | "outline" | "destructive"> = {
  active: "default",
  inactive: "outline",
  removed: "destructive",
};

export const reposColumns = [
  helper.accessor("full_name", {
    id: "full_name",
    header: ({ column }) => <SortableHeader column={column}>Repo</SortableHeader>,
    cell: ({ row }) => {
      const repo = row.original;
      return (
        <div className="flex flex-col gap-0.5 max-w-72">
          <a
            href={repo.html_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="font-medium hover:underline truncate inline-flex items-center gap-1"
          >
            {repo.full_name}
            <ExternalLink className="size-3 shrink-0 opacity-50" />
          </a>
          {repo.description && (
            <span className="text-xs text-muted-foreground line-clamp-1">
              {repo.description}
            </span>
          )}
        </div>
      );
    },
  }),
  helper.accessor("primary_language", {
    id: "primary_language",
    header: ({ column }) => <SortableHeader column={column}>Language</SortableHeader>,
    filterFn: repoLanguageFilterFn,
    cell: ({ getValue }) => getValue() ?? <span className="text-muted-foreground">—</span>,
  }),
  helper.accessor("topics", {
    id: "topics",
    header: "Topics",
    enableSorting: false,
    cell: ({ row }) => {
      const topics = row.original.topics;
      if (!topics.length) return <span className="text-muted-foreground">—</span>;
      return (
        <div className="flex flex-wrap gap-1 max-w-64">
          {topics.slice(0, 4).map((topic) => (
            <Badge key={topic} variant="outline">
              {topic}
            </Badge>
          ))}
          {topics.length > 4 && (
            <span className="text-xs text-muted-foreground">+{topics.length - 4}</span>
          )}
        </div>
      );
    },
  }),
  helper.accessor("stargazers_count", {
    id: "stargazers_count",
    header: ({ column }) => <SortableHeader column={column}>Stars</SortableHeader>,
    cell: ({ getValue }) => (
      <span className="inline-flex items-center gap-1">
        <Star className="size-3.5 text-muted-foreground" />
        {getValue()}
      </span>
    ),
  }),
  helper.accessor("status", {
    id: "status",
    header: ({ column }) => <SortableHeader column={column}>Status</SortableHeader>,
    filterFn: repoStatusFilterFn,
    cell: ({ getValue }) => {
      const status = getValue();
      return (
        <Badge variant={STATUS_VARIANT[status] ?? "outline"} className="capitalize">
          {status}
        </Badge>
      );
    },
  }),
  helper.accessor("discovery_source", {
    id: "discovery_source",
    header: "Discovery source",
    cell: ({ getValue }) => (
      <span className="text-sm text-muted-foreground max-w-48 truncate block">
        {getValue() ?? "—"}
      </span>
    ),
  }),
  helper.accessor("discovered_at", {
    id: "discovered_at",
    header: ({ column }) => <SortableHeader column={column}>Discovered</SortableHeader>,
    cell: ({ getValue }) => (
      <span className="text-sm text-muted-foreground whitespace-nowrap" title={formatDateTime(getValue())}>
        {formatRelativeTime(getValue())}
      </span>
    ),
  }),
  helper.accessor("last_scanned_at", {
    id: "last_scanned_at",
    header: ({ column }) => <SortableHeader column={column}>Last scanned</SortableHeader>,
    cell: ({ getValue }) => (
      <span className="text-sm text-muted-foreground whitespace-nowrap" title={formatDateTime(getValue())}>
        {formatRelativeTime(getValue())}
      </span>
    ),
  }),
];
