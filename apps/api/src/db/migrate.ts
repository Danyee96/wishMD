/** Applies SQL migrations from ./drizzle. Run on every deploy before the API starts. */
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

// Local development: read the repo-root .env if DATABASE_URL is not already set (Docker sets it directly).
if (!process.env.DATABASE_URL) {
  for (const f of ['.env', '../../.env']) {
    try {
      process.loadEnvFile(f);
      break;
    } catch {
      /* file not found */
    }
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool);
  // dist/src/db/migrate.js -> ../../../drizzle
  const folder = path.resolve(__dirname, '../../../drizzle');
  await migrate(db, { migrationsFolder: folder });
  await pool.end();
  console.log('Migrations applied');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
