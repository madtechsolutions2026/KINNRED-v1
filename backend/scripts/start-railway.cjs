// One image, separate API and queue-worker services. Apply only checked-in migrations.
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');
const mode = process.env.APP_PROCESS || 'api';
if (!['api', 'worker'].includes(mode)) throw new Error('APP_PROCESS must be api or worker');

async function prepareOtaDatabase() {
  // OTA updates (D-083) are served by the API only. Its schema lives in its own
  // database; create it on first boot, then let Hot Updater migrate it (a no-op
  // when current). A failure here refuses to start, like a Prisma failure does.
  const url = process.env.OTA_DATABASE_URL;
  if (mode !== 'api' || !url) return;
  const target = new URL(url);
  const dbName = decodeURIComponent(target.pathname.replace(/^\//, ''));
  if (!/^[a-z_][a-z0-9_]*$/.test(dbName)) throw new Error(`Refusing unusual OTA database name: ${dbName}`);
  const { Client } = require('pg');
  const server = new URL(url);
  server.pathname = '/postgres';
  const client = new Client({ connectionString: server.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (!rowCount) {
      console.log(`Creating OTA database ${dbName}`);
      await client.query(`CREATE DATABASE "${dbName}"`); // name validated above
    }
  } finally {
    await client.end();
  }
  const otaMigration = spawnSync(
    process.execPath,
    [path.join(__dirname, '../node_modules/hot-updater/dist/index.mjs'), 'db', 'migrate', path.join(__dirname, '../dist/ota/hot-updater.js'), '--yes'],
    { stdio: 'inherit', cwd: path.join(__dirname, '..') },
  );
  if (otaMigration.error || otaMigration.status !== 0) throw new Error('OTA schema migration failed');
}

async function main() {
  const migration = spawnSync(process.execPath, [path.join(__dirname, '../node_modules/prisma/build/index.js'), 'migrate', 'deploy'], { stdio: 'inherit' });
  if (migration.error || migration.status !== 0) {
    console.error('Database migration failed; refusing to start.');
    process.exit(migration.status || 1);
  }
  await prepareOtaDatabase();
  const child = spawn(process.execPath, [path.join(__dirname, mode === 'worker' ? '../dist/worker.js' : '../dist/main.js')], { stdio: 'inherit' });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('error', (error) => { console.error(error.message); process.exit(1); });
  child.on('exit', (code, signal) => process.exit(code === null ? (signal ? 1 : 0) : code));
}

main().catch((error) => {
  console.error(`Startup failed; refusing to start: ${error.message}`);
  process.exit(1);
});
