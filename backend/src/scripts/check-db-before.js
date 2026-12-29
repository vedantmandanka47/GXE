const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: process.env.DIRECT_URL || process.env.DATABASE_URL
      }
    }
  });

  try {
    const migrations = await prisma.$queryRaw`
      SELECT id, migration_name, started_at, finished_at, applied_steps_count
      FROM _prisma_migrations
      ORDER BY started_at ASC;
    `;
    console.log('=== _PRISMA_MIGRATIONS JSON ===');
    console.log(JSON.stringify(migrations, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(console.error);
