import { formatDistanceToNow } from "date-fns";

export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatRewardRange(
  min: number | null,
  max: number | null
): string {
  if (min === null && max === null) return "—";
  if (min !== null && max !== null) {
    if (min === max) return formatUsd(min);
    return `${formatUsd(min)} – ${formatUsd(max)}`;
  }
  return formatUsd(min ?? max);
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return "—";
  try {
    return formatDistanceToNow(new Date(value), { addSuffix: true });
  } catch {
    return "—";
  }
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return "—";
  }
}

export const PLATFORM_LABELS: Record<string, string> = {
  immunefi: "Immunefi",
  code4rena: "Code4rena",
  sherlock: "Sherlock",
  cantina: "Cantina",
  hackenproof: "HackenProof",
  hats_finance: "Hats Finance",
  native: "Native",
  unknown: "Unknown",
};

export function formatPlatform(platform: string): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

export function formatDuration(
  startedAt: string,
  finishedAt: string | null
): string {
  if (!finishedAt) return "running…";
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  if (Number.isNaN(ms) || ms < 0) return "—";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remSeconds = seconds % 60;
  if (minutes < 60) return `${minutes}m ${remSeconds}s`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return `${hours}h ${remMinutes}m`;
}
