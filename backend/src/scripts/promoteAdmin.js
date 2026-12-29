/**
 * CLI script to promote a user to ADMIN.
 * Usage: npm run promote:admin -- admin@example.com
 */
const { prisma } = require('../config/db');

async function main() {
  const args = process.argv.slice(2);
  const email = (args[0] || '').trim().toLowerCase();

  if (!email || !email.includes('@')) {
    console.error('Usage: npm run promote:admin -- <email>');
    process.exit(1);
  }

  console.log(`--- Promoting User to ADMIN: ${email} ---`);

  try {
    const appUser = await prisma.appUser.findUnique({
      where: { email }
    });

    if (!appUser) {
      console.error(`User with email ${email} was not found in application database.`);
      console.error('Hint: Run `npm run sync:auth-users` first if the user already registered in Supabase.');
      process.exit(1);
    }

    const updated = await prisma.appUser.update({
      where: { id: appUser.id },
      data: {
        role: 'ADMIN',
        status: 'ACTIVE'
      }
    });

    // System audit log
    await prisma.systemAuditLog.create({
      data: {
        actorId: 'CLI_PROMOTION',
        actorRole: 'SUPER_ADMIN',
        action: 'CLI_PROMOTE_ADMIN',
        targetType: 'APP_USER',
        targetId: updated.id,
        metadata: JSON.stringify({ email, previousRole: appUser.role, newRole: 'ADMIN' })
      }
    });

    console.log(`[SUCCESS] Promoted ${email} to ADMIN.`);
    console.log(`User ID: ${updated.id}`);
    console.log(`Role: ${updated.role}`);
    console.log(`Status: ${updated.status}`);
  } catch (err) {
    console.error('Failed to promote user to ADMIN:', err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
