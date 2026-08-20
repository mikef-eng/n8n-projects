import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Star } from "lucide-react";
import { getBountyProgramById } from "@/lib/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatDateTime,
  formatPlatform,
  formatRelativeTime,
  formatRewardRange,
} from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ProgramDetailPage({
  params,
}: PageProps<"/programs/[id]">) {
  const { id } = await params;
  const program = await getBountyProgramById(id);

  if (!program) {
    notFound();
  }

  const hasDetails =
    program.summary || program.scope_summary || program.contact || program.kyc_required !== null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/"
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          All programs
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">
                {program.title ?? program.repo_full_name}
              </h1>
              <Badge variant="outline">{formatPlatform(program.platform)}</Badge>
              {program.is_active ? (
                <Badge>Active</Badge>
              ) : (
                <Badge variant="outline">Inactive</Badge>
              )}
              {program.needs_review && (
                <Badge variant="destructive">Needs review</Badge>
              )}
            </div>
            <a
              href={program.repo_html_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline"
            >
              {program.repo_full_name}
              <ExternalLink className="size-3.5" />
            </a>
            <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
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

          {program.program_url && (
            <Button variant="outline" size="sm" asChild>
              <a href={program.program_url} target="_blank" rel="noopener noreferrer">
                Program page
                <ExternalLink className="size-4" />
              </a>
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">
              Reward range
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">
              {formatRewardRange(program.min_reward_usd, program.max_reward_usd)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">
              Parsed by
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-sm capitalize">
              {program.parsed_by}
              {program.parse_confidence !== null &&
                ` · ${Math.round(program.parse_confidence * 100)}% confidence`}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Source: {program.source_file_path ?? "—"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">
              Timeline
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-muted-foreground">
            <div>First seen: {formatDateTime(program.first_seen_at)}</div>
            <div>Last verified: {formatDateTime(program.last_verified_at)}</div>
            <div>Last changed: {formatDateTime(program.last_updated_at)}</div>
          </CardContent>
        </Card>
      </div>

      {hasDetails && (
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {program.summary && (
              <div>
                <div className="font-medium mb-1">Summary</div>
                <p className="text-muted-foreground whitespace-pre-wrap">
                  {program.summary}
                </p>
              </div>
            )}
            {program.scope_summary && (
              <div>
                <div className="font-medium mb-1">Scope</div>
                <p className="text-muted-foreground whitespace-pre-wrap">
                  {program.scope_summary}
                </p>
              </div>
            )}
            {program.contact && (
              <div>
                <div className="font-medium mb-1">Contact</div>
                <p className="text-muted-foreground">{program.contact}</p>
              </div>
            )}
            {program.kyc_required !== null && (
              <div>
                <div className="font-medium mb-1">KYC required</div>
                <p className="text-muted-foreground">
                  {program.kyc_required ? "Yes" : "No"}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {program.reward_tiers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Reward tiers</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Severity</TableHead>
                  <TableHead>Reward</TableHead>
                  <TableHead>Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {program.reward_tiers.map((tier) => (
                  <TableRow key={tier.id}>
                    <TableCell className="font-medium capitalize">
                      {tier.severity}
                    </TableCell>
                    <TableCell>
                      {formatRewardRange(tier.reward_min, tier.reward_max)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {tier.notes ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {program.raw_content && (
        <Card>
          <CardHeader>
            <CardTitle>
              Raw source ({program.source_file_path ?? "unknown file"})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <details>
              <summary className="cursor-pointer text-sm text-muted-foreground select-none hover:text-foreground">
                Show raw content
              </summary>
              <pre className="mt-3 max-h-[32rem] overflow-auto rounded-md bg-muted p-4 text-xs whitespace-pre-wrap">
                {program.raw_content}
              </pre>
            </details>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Change history</CardTitle>
        </CardHeader>
        <CardContent>
          {program.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No recorded content changes yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Changed</TableHead>
                  <TableHead>Previous hash</TableHead>
                  <TableHead>New hash</TableHead>
                  <TableHead>Summary</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {program.history.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell title={formatDateTime(entry.changed_at)}>
                      {formatRelativeTime(entry.changed_at)}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {entry.previous_hash?.slice(0, 10) ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {entry.new_hash?.slice(0, 10) ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {entry.diff_summary ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
