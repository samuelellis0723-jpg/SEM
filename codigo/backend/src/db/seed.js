const fs = require('fs');
const path = require('path');
const { getDirectClient } = require('./pool');
const { env } = require('../config/env');

const SEEDS_DIR = path.join(__dirname, 'seeds');

/**
 * Lista los módulos de semillas ordenados numéricamente (001_*.js .. 004_*.js).
 */
function listSeedFiles(seedsDir = SEEDS_DIR) {
  if (!fs.existsSync(seedsDir)) {
    return [];
  }
  return fs
    .readdirSync(seedsDir)
    .filter((file) => /^\d{3}_.+\.js$/.test(file))
    .sort()
    .map((file) => ({
      file,
      fullPath: path.join(seedsDir, file),
    }));
}

async function runSeeds({ seedsDir = SEEDS_DIR, connectionString, sourceEnv = process.env } = {}) {
  const seedEntries = listSeedFiles(seedsDir);
  if (seedEntries.length === 0) {
    console.info('No hay scripts de semilla en src/db/seeds/.');
    return { executed: [], skipped: [] };
  }

  const directUrl = connectionString || env.DATABASE_DIRECT_URL;
  if (!directUrl) {
    throw new Error(
      'Falta DATABASE_DIRECT_URL en codigo/backend/.env para ejecutar semillas idempotentes.'
    );
  }

  const isProd = sourceEnv.NODE_ENV === 'production';
  const client = getDirectClient(directUrl);
  await client.connect();

  const executed = [];
  const skipped = [];

  try {
    for (const entry of seedEntries) {
      // eslint-disable-next-line global-require, import/no-dynamic-require
      const seedModule = require(entry.fullPath);

      if (isProd && seedModule.allowInProduction === false) {
        skipped.push(entry.file);
        console.info(`[SKIP] ${entry.file} omitido en producción.`);
        continue;
      }

      await client.query('BEGIN');
      try {
        const result = await seedModule.run(client, { env: sourceEnv });
        await client.query('COMMIT');
        executed.push({ file: entry.file, result });
        console.info(`[SEED] Aplicado: ${entry.file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Error ejecutando semilla ${entry.file}: ${err.message}`);
      }
    }
  } finally {
    await client.end();
  }

  return { executed, skipped };
}

if (require.main === module) {
  runSeeds().catch((err) => {
    console.error('Error ejecutando semillas SEM:', err.message);
    process.exit(1);
  });
}

module.exports = {
  SEEDS_DIR,
  listSeedFiles,
  runSeeds,
};
