import postgres from "postgres";

export type Sql = ReturnType<typeof postgres>;

// Lazy singleton: Next.js imports route modules to collect page data during
// `next build` (even for fully dynamic, server-rendered-on-demand routes),
// so constructing the client eagerly at module scope would require
// DATABASE_URL to be present at build time. Deferring construction until the
// first actual query means the build never needs database connectivity.
const globalForSql = globalThis as unknown as { __dashboardSql?: Sql };

function createClient(): Sql {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. It should point at the read-only " +
        "`dashboard_reader` Postgres role, e.g. " +
        "postgres://dashboard_reader:<password>@db:5432/postgres"
    );
  }
  return postgres(connectionString, {
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
  });
}

export function getSql(): Sql {
  if (!globalForSql.__dashboardSql) {
    globalForSql.__dashboardSql = createClient();
  }
  return globalForSql.__dashboardSql;
}
