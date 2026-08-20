import { getRepos } from "@/lib/queries";
import { ReposTable } from "@/components/repos-table";

export const dynamic = "force-dynamic";

export default async function ReposPage() {
  const repos = await getRepos();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Repos</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Every GitHub repository the scanner has discovered, whether or not
          it turned up a bounty program.
        </p>
      </div>
      <ReposTable data={repos} />
    </div>
  );
}
