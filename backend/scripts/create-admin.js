/**
 * Creates an admin-dashboard account (DECISIONS.md D-077).
 *
 *   npm run build                      # once — this uses the compiled client
 *   node scripts/create-admin.js --email you@company.com --name "Your Name"
 *   node scripts/create-admin.js --email mod@company.com --name Mod --role MODERATOR
 *
 * Prints a one-time password ONCE. Sign in to the dashboard with it, then
 * change it under "Account". Run against production with the production
 * DATABASE_URL (e.g. `railway run node scripts/create-admin.js ...`).
 *
 * Further admins are better created from the dashboard itself (Admins page,
 * owners only), which records who created them in the audit log. This script
 * exists for the first owner, when there is nobody to do that yet.
 *
 * Re-running with an existing email RESETS that admin's password and
 * re-activates them — the recovery path if the only owner is locked out.
 */
require('dotenv').config();
const crypto = require('node:crypto');
const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('../dist/generated/prisma/client');
const { hashLowEntropySecret } = require('../dist/common/crypto/secret-hash');

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const email = (arg('--email') || '').trim().toLowerCase();
const name = (arg('--name') || '').trim();
const role = (arg('--role') || 'OWNER').toUpperCase();

if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) {
  console.error('Usage: node scripts/create-admin.js --email <email> --name <name> [--role OWNER|MODERATOR]');
  process.exit(1);
}
if (!['OWNER', 'MODERATOR'].includes(role)) {
  console.error('--role must be OWNER or MODERATOR');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

(async () => {
  const password = crypto.randomBytes(18).toString('base64url');
  const passwordHash = await hashLowEntropySecret(password);

  const existing = await prisma.adminUser.findUnique({ where: { email } });
  const admin = await prisma.adminUser.upsert({
    where: { email },
    create: { email, name, role, passwordHash },
    update: { passwordHash, active: true },
    select: { id: true, email: true, role: true },
  });

  console.log('');
  console.log(existing ? 'Admin password reset:' : 'Admin created:');
  console.log(`  email:    ${admin.email}`);
  console.log(`  role:     ${admin.role}`);
  console.log(`  password: ${password}`);
  console.log('');
  console.log('This password is shown once. Change it after signing in.');
})()
  .catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
