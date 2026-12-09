/**
 * Script operativo de sincronización del rack completo (+1,300 GIFs anatómicos)
 * hacia Supabase Storage (`sem-public-assets/exercises/global/<slug>.gif`) y
 * `public.exercises_catalog`.
 *
 * Fuentes abiertas soportadas:
 *   1. ExerciseGymGifsDB (GIFs anatómicos locales por slug)
 *   2. free-exercise-db (metadatos JSON bilingües / mapeo ES-EN)
 *
 * Uso (cuando sem-dev o sem-prod estén conectados en .env):
 *   node src/db/seeds/sync-exercise-gifs.js --manifest=/ruta/al/rack.json --gifs-dir=/ruta/a/gifs
 *
 * Este script NO realiza descargas no autorizadas ni se ejecuta automáticamente en `npm test`.
 */

const fs = require('fs');
const path = require('path');
const { getDirectClient } = require('../pool');
const { getSupabaseAdminClient, ensureStorageBuckets } = require('../storage');

const PUBLIC_BUCKET = 'sem-public-assets';

function parseArgs(argv = process.argv.slice(2)) {
  const manifestArg = argv.find((a) => a.startsWith('--manifest='));
  const gifsDirArg = argv.find((a) => a.startsWith('--gifs-dir='));
  const dryRun = argv.includes('--dry-run');

  return {
    manifestPath: manifestArg ? manifestArg.split('=')[1] : null,
    gifsDir: gifsDirArg ? gifsDirArg.split('=')[1] : null,
    dryRun,
  };
}

async function syncExerciseRack({ manifestPath, gifsDir, dryRun = false }) {
  if (!manifestPath || !fs.existsSync(manifestPath)) {
    throw new Error(
      'Debes indicar --manifest=/ruta/al/rack.json con el listado de ejercicios (+1,300) a sincronizar.'
    );
  }

  const entries = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('El manifiesto de ejercicios está vacío.');
  }

  if (dryRun) {
    return { dryRun: true, totalEntries: entries.length, uploadedGifs: 0, upsertedRows: 0 };
  }

  const supabase = getSupabaseAdminClient();
  await ensureStorageBuckets(supabase);

  const client = getDirectClient();
  await client.connect();

  let uploadedGifs = 0;
  let upsertedRows = 0;

  try {
    for (const item of entries) {
      const storagePath = `exercises/global/${item.slug}.gif`;

      if (gifsDir) {
        const localGifPath = path.join(gifsDir, `${item.slug}.gif`);
        if (fs.existsSync(localGifPath)) {
          const buffer = fs.readFileSync(localGifPath);
          const { error } = await supabase.storage.from(PUBLIC_BUCKET).upload(storagePath, buffer, {
            contentType: 'image/gif',
            upsert: true,
          });
          if (error) {
            throw new Error(`Error subiendo GIF ${storagePath}: ${error.message}`);
          }
          uploadedGifs += 1;
        }
      }

      await client.query(
        `
          INSERT INTO public.exercises_catalog (
            scope, slug, name_es, name_en, primary_muscle_group,
            secondary_muscles, movement_pattern, equipment_type,
            difficulty_level, contraindications_json, lever_tags_json,
            gif_storage_path, is_active
          )
          VALUES (
            'global', $1, $2, $3, $4, $5::jsonb, $6, $7, $8,
            $9::jsonb, $10::jsonb, $11, true
          )
          ON CONFLICT (slug) WHERE scope = 'global'
          DO UPDATE SET
            name_es = EXCLUDED.name_es,
            name_en = EXCLUDED.name_en,
            primary_muscle_group = EXCLUDED.primary_muscle_group,
            secondary_muscles = EXCLUDED.secondary_muscles,
            movement_pattern = EXCLUDED.movement_pattern,
            equipment_type = EXCLUDED.equipment_type,
            difficulty_level = EXCLUDED.difficulty_level,
            contraindications_json = EXCLUDED.contraindications_json,
            lever_tags_json = EXCLUDED.lever_tags_json,
            gif_storage_path = EXCLUDED.gif_storage_path,
            is_active = true
        `,
        [
          item.slug,
          item.name_es,
          item.name_en,
          item.primary_muscle_group,
          JSON.stringify(item.secondary_muscles || []),
          item.movement_pattern,
          item.equipment_type,
          item.difficulty_level || 'intermediate',
          JSON.stringify(item.contraindications_json || []),
          JSON.stringify(item.lever_tags_json || []),
          storagePath,
        ]
      );
      upsertedRows += 1;
    }
  } finally {
    await client.end();
  }

  return { dryRun: false, totalEntries: entries.length, uploadedGifs, upsertedRows };
}

if (require.main === module) {
  const args = parseArgs();
  syncExerciseRack(args)
    .then((summary) => {
      console.info('Sincronización del rack de ejercicios completada:', summary);
    })
    .catch((err) => {
      console.error('Error sincronizando rack de ejercicios:', err.message);
      process.exit(1);
    });
}

module.exports = {
  PUBLIC_BUCKET,
  parseArgs,
  syncExerciseRack,
};
