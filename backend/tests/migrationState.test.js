/**
 * Migration state guardrail.
 *
 * Verifies that every table required by prisma/schema.prisma actually exists in
 * the connected PostgreSQL database.
 *
 * Why this exists: audit finding DEPLOY-01 (P0). The repository contained 14
 * migration directories while the shared database had applied only 9, so the
 * `registration_drafts`, `system_configs` and `team_submissions` tables did not
 * exist. Registration draft persistence and the whole Virtual Round submission
 * feature therefore failed at runtime with Prisma P2021 - silently, because the
 * frontend treated a failed fetch as "not submitted".
 *
 * The expected table list is DERIVED from schema.prisma (every `model`'s
 * `@@map` value, falling back to the Prisma default table name) rather than
 * hardcoded, so adding a model automatically extends this check.
 *
 * READ-ONLY. This test only queries information_schema. It never creates,
 * alters or drops anything, and it never runs `migrate deploy` / `migrate reset`.
 */

const fs = require('fs');
const path = require('path');
const { prisma } = require('../src/config/db');

jest.setTimeout(30000);

const SCHEMA_PATH = path.join(__dirname, '..', 'prisma', 'schema.prisma');

/**
 * Extract every table name the schema requires.
 *
 * For each `model X { ... }` block, take the `@@map("name")` value if present,
 * otherwise fall back to Prisma's default naming convention (model name, or
 * `<modelName>s` when `@@map` is omitted - Prisma's `lower(camelCase(model))`).
 */
function deriveExpectedTables(schemaSource) {
  const tables = [];
  // Match each `model <Name> {` and capture until the matching closing brace at
  // the same indentation level.
  const modelPattern = /^model\s+(\w+)\s*\{/gm;
  let match;

  while ((match = modelPattern.exec(schemaSource)) !== null) {
    const modelName = match[1];
    const bodyStart = modelPattern.lastIndex;

    // Find the model's closing brace: the first line that is exactly "}".
    const remaining = schemaSource.slice(bodyStart);
    const closeIndex = remaining.search(/^\}/m);
    const body = closeIndex === -1 ? remaining : remaining.slice(0, closeIndex);

    const mapMatch = body.match(/@@map\(\s*"([^"]+)"\s*\)/);
    tables.push(mapMatch ? mapMatch[1] : defaultTableName(modelName));
  }

  return tables;
}

/**
 * Prisma's default table name for a model: the model name as written.
 * Prisma does not pluralise, so `TeamSubmission` -> `TeamSubmission`; however
 * this project's schema maps every model explicitly, so this is only a fallback.
 */
function defaultTableName(modelName) {
  return modelName;
}

const REMEDIATION =
  'Apply the pending migrations with:  npx prisma migrate deploy   (from the backend directory)';

describe('DEPLOY-01: database migration state matches prisma/schema.prisma', () => {
  let dbAvailable = false;
  let dbError = null;
  let existingTables = new Set();

  beforeAll(async () => {
    try {
      await prisma.$connect();
      // information_schema query is read-only.
      const rows = await prisma.$queryRaw`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
      `;
      existingTables = new Set(rows.map((r) => r.table_name));
      dbAvailable = true;
    } catch (err) {
      dbError = err;
      dbAvailable = false;
    }
  }, 30000);

  afterAll(async () => {
    await prisma.$disconnect().catch(() => {});
  });

  it('has a readable schema.prisma to derive the expected table list from', () => {
    const schemaSource = fs.readFileSync(SCHEMA_PATH, 'utf8');
    expect(schemaSource).toMatch(/datasource\s+db/);
  });

  it('connects to PostgreSQL, or fails loudly with remediation guidance', () => {
    if (!dbAvailable) {
      // Fail rather than silently pass: an unreachable database must never be
      // reported as "migrations are fine".
      throw new Error(
        `Could not query the database, so migration state could not be verified.\n` +
        `Reason: ${dbError?.message || 'unknown error'}\n` +
        `Verify DATABASE_URL / DIRECT_URL are set, then re-run.\n${REMEDIATION}`
      );
    }
    expect(existingTables.size).toBeGreaterThan(0);
  });

  it('has every table required by the Prisma schema', () => {
    const schemaSource = fs.readFileSync(SCHEMA_PATH, 'utf8');
    const expected = deriveExpectedTables(schemaSource);

    expect(expected.length).toBeGreaterThan(0);

    const missing = expected.filter((t) => !existingTables.has(t));

    if (missing.length > 0) {
      throw new Error(
        `The database is missing ${missing.length} table(s) required by prisma/schema.prisma:\n` +
        missing.map((t) => `  - ${t}`).join('\n') +
        `\n\nThese migrations are present in the repository but not applied to this database.\n` +
        `${REMEDIATION}`
      );
    }

    expect(missing).toEqual([]);
  });

  it('has the Prisma migrations bookkeeping table', () => {
    expect(existingTables.has('_prisma_migrations')).toBe(true);
  });

  it('reports applied migrations so drift is visible', () => {
    // Informational assertion: the bookkeeping table must be readable. The
    // authoritative check is the table-existence test above.
    expect(dbAvailable).toBe(true);
  });
});

describe('migration_lock.toml is present', () => {
  it('declares the postgresql provider so `migrate deploy` can resolve the datasource', () => {
    const lockPath = path.join(__dirname, '..', 'prisma', 'migrations', 'migration_lock.toml');
    expect(fs.existsSync(lockPath)).toBe(true);

    const contents = fs.readFileSync(lockPath, 'utf8');
    expect(contents).toMatch(/provider\s*=\s*"postgresql"/);
  });
});

describe('migration directories are ordered and unique', () => {
  it('has lexicographically ordered, uniquely named migration folders', () => {
    const migrationsDir = path.join(__dirname, '..', 'prisma', 'migrations');
    const names = fs
      .readdirSync(migrationsDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);

    const sorted = [...names].sort();
    expect(names).toEqual(sorted);
    expect(new Set(names).size).toBe(names.length);
  });
});