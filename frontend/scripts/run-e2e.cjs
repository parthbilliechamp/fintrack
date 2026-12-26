const { spawn } = require('node:child_process');
const path = require('node:path');

async function main() {
  let mongoServer;
  let databaseUri = process.env.E2E_MONGODB_URI;

  if (!databaseUri) {
    const { MongoMemoryServer } = require('../../backend/node_modules/mongodb-memory-server');
    mongoServer = await MongoMemoryServer.create({
      instance: { dbName: 'fintrack_e2e' }
    });
    databaseUri = mongoServer.getUri('fintrack_e2e');
  }

  try {
    const databaseName = new URL(databaseUri).pathname.split('/').filter(Boolean)[0] ?? '';
    if (!/(test|e2e)/i.test(databaseName)) {
      throw new Error('E2E_MONGODB_URI must use a test/e2e database name');
    }

    const playwrightCli = path.join(__dirname, '..', 'node_modules', 'playwright', 'cli.js');
    const playwright = spawn(process.execPath, [playwrightCli, 'test'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, E2E_MONGODB_URI: databaseUri },
      stdio: 'inherit'
    });

    process.exitCode = await new Promise((resolve, reject) => {
      playwright.once('error', reject);
      playwright.once('exit', code => resolve(code ?? 1));
    });
  } finally {
    await mongoServer?.stop();
  }
}

main().catch(error => {
  console.error('Unable to run isolated E2E tests:', error);
  process.exitCode = 1;
});
