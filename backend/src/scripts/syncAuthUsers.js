/**
 * CLI script to synchronize Supabase Auth users with PostgreSQL app_users table.
 * Usage: npm run sync:auth-users
 *
 * SECURITY: roles are SERVER-CONTROLLED. Supabase user_metadata.role is NOT
 * trusted here either - it is writable by the account owner and must never
 * assign an application role. New profiles are created as USER unless the
 * email appears in the SUPER_ADMIN_EMAILS allow-list. Existing profiles keep
 * whatever role they already have; promotion is done via
 * `npm run promote:admin` or the SUPER_ADMIN API.
 */
const { supabaseAdmin } = require('../config/supabase');
const { prisma } = require('../config/db');
const { env } = require('../config/env');

async function syncAuthUsers() {
  console.log('--- Starting Supabase Auth -> PostgreSQL User Synchronization ---');

  let page = 1;
  const perPage = 50;
  let totalProcessed = 0;
  let totalCreated = 0;
  let totalUpdated = 0;

  try {
    while (true) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage
      });

      if (error) {
        throw new Error(`Failed to list users from Supabase Auth: ${error.message}`);
      }

      const users = data?.users || [];
      if (users.length === 0) {
        break;
      }

      for (const user of users) {
        totalProcessed++;
        const email = (user.email || '').trim().toLowerCase();
        const isSuperAdminEmail = env.SUPER_ADMIN_EMAILS.includes(email);
        // Server-controlled only. user_metadata.role is client-writable and is
        // deliberately ignored - see the security note at the top of this file.
        const defaultRole = isSuperAdminEmail ? 'SUPER_ADMIN' : 'USER';

        const existing = await prisma.appUser.findFirst({
          where: {
            OR: [
              { supabaseUserId: user.id },
              ...(email ? [{ email }] : [])
            ]
          }
        });

        if (!existing) {
          await prisma.appUser.create({
            data: {
              supabaseUserId: user.id,
              email: email || `user_${user.id.slice(0, 8)}@placeholder.local`,
              role: defaultRole,
              status: 'ACTIVE',
              emailVerifiedAt: user.email_confirmed_at ? new Date(user.email_confirmed_at) : null
            }
          });
          totalCreated++;
          console.log(`[CREATED] Mapped ${email || user.id} -> Role: ${defaultRole}`);
        } else {
          const updateData = {
            supabaseUserId: user.id,
            emailVerifiedAt: user.email_confirmed_at ? new Date(user.email_confirmed_at) : existing.emailVerifiedAt
          };

          // Elevate to SUPER_ADMIN if email is configured in environment
          if (isSuperAdminEmail && existing.role !== 'SUPER_ADMIN') {
            updateData.role = 'SUPER_ADMIN';
          }

          await prisma.appUser.update({
            where: { id: existing.id },
            data: updateData
          });
          totalUpdated++;
          console.log(`[UPDATED] Synced ${email || user.id}`);
        }
      }

      if (users.length < perPage) {
        break;
      }
      page++;
    }

    console.log('\n--- Synchronization Completed ---');
    console.log(`Total Processed: ${totalProcessed}`);
    console.log(`New Profiles Created: ${totalCreated}`);
    console.log(`Existing Profiles Synced: ${totalUpdated}`);
  } catch (err) {
    console.error('Synchronization failed:', err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

syncAuthUsers();
