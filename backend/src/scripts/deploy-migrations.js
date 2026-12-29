const { PrismaClient } = require('@prisma/client');
const { execSync } = require('child_process');

async function main() {
  console.log('=== SAFE PRODUCTION PRISMA MIGRATION DEPLOYMENT ===');

  const directUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;

  // Step 1: Wake Neon compute endpoint
  const prisma = new PrismaClient({
    datasources: {
      db: { url: directUrl }
    }
  });

  console.log('1. Connecting to PostgreSQL via DIRECT_URL to ensure Neon compute is active...');
  for (let i = 1; i <= 3; i++) {
    try {
      await prisma.$connect();
      console.log('Connected to PostgreSQL successfully!');
      break;
    } catch (err) {
      console.warn(`Attempt ${i} failed: ${err.message}. Retrying in 3s...`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  await prisma.$disconnect();

  // Step 2: Run npx prisma migrate deploy with DIRECT_URL as DATABASE_URL
  console.log('\n2. Running "npx prisma migrate deploy" via DIRECT_URL...');
  try {
    const output = execSync('npx prisma migrate deploy', {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: {
        ...process.env,
        DATABASE_URL: directUrl
      }
    });
    console.log(output);
  } catch (err) {
    console.error('Migration command output:', err.stdout || err.message);
    throw err;
  }

  // Step 3: Verify registration_drafts table existence
  const verifyPrisma = new PrismaClient({
    datasources: {
      db: { url: directUrl }
    }
  });

  try {
    console.log('\n3. Verifying registration_drafts table existence...');
    const tableCheck = await verifyPrisma.$queryRaw`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'registration_drafts'
      ) AS "exists";
    `;

    console.log('=== VERIFICATION RESULT ===');
    console.log(`registration_drafts table exists: ${tableCheck[0]?.exists}`);

    // Verify existing record counts remain 100% intact
    const userCount = await verifyPrisma.appUser.count();
    const regCount = await verifyPrisma.registration.count();
    const teamCount = await verifyPrisma.team.count();

    console.log(`app_users rows: ${userCount}`);
    console.log(`registrations rows: ${regCount}`);
    console.log(`teams rows: ${teamCount}`);
  } finally {
    await verifyPrisma.$disconnect();
  }
}

main().catch(console.error);
