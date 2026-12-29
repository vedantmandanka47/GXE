/**
 * CLI script to bootstrap or elevate a user to SUPER_ADMIN.
 * Usage: npm run create:superadmin -- admin@example.com
 */
const { prisma } = require('../config/db');
const { supabaseAdmin } = require('../config/supabase');

async function main() {
  const args = process.argv.slice(2);
  const email = (args[0] || '').trim().toLowerCase();

  if (!email || !email.includes('@')) {
    console.error('Usage: npm run create:superadmin -- <email>');
    process.exit(1);
  }

  console.log(`--- Bootstrapping SUPER_ADMIN: ${email} ---`);

  try {
    // 1. Check if user exists in Supabase Auth
    let supabaseUserId = null;
    const { data: usersData, error: listError } = await supabaseAdmin.auth.admin.listUsers();
    if (!listError && usersData?.users) {
      const match = usersData.users.find(u => (u.email || '').toLowerCase() === email);
      if (match) {
        supabaseUserId = match.id;
      }
    }

    // 2. Find or create in app_users
    let appUser = await prisma.appUser.findUnique({
      where: { email }
    });

    if (!appUser) {
      if (!supabaseUserId) {
        console.warn(`[WARNING] No existing Supabase Auth account found for ${email}. Creating pending profile in database.`);
      }
      appUser = await prisma.appUser.create({
        data: {
          supabaseUserId: supabaseUserId || `pending_superadmin_${Date.now()}`,
          email,
          role: 'SUPER_ADMIN',
          status: 'ACTIVE'
        }
      });
      console.log(`[SUCCESS] Created new AppUser profile for ${email} with SUPER_ADMIN role.`);
    } else {
      appUser = await prisma.appUser.update({
        where: { id: appUser.id },
        data: {
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
          ...(supabaseUserId ? { supabaseUserId } : {})
        }
      });
      console.log(`[SUCCESS] Elevated existing user ${email} to SUPER_ADMIN role.`);
    }

    // 3. System audit log
    await prisma.systemAuditLog.create({
      data: {
        actorId: 'CLI_BOOTSTRAP',
        actorRole: 'SUPER_ADMIN',
        action: 'BOOTSTRAP_SUPER_ADMIN',
        targetType: 'APP_USER',
        targetId: appUser.id,
        metadata: JSON.stringify({ email, elevatedBy: 'CLI' })
      }
    });

    console.log(`User ID: ${appUser.id}`);
    console.log(`Email: ${appUser.email}`);
    console.log(`Role: ${appUser.role}`);
    console.log(`Status: ${appUser.status}`);
  } catch (err) {
    console.error('Failed to create/elevate SUPER_ADMIN:', err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
