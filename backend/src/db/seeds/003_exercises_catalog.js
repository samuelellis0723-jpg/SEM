const fs = require('fs');
const path = require('path');

const CATALOG_PATH = path.resolve(__dirname, '../../data/exercises-catalog.json');

function loadExercisesCatalog(catalogPath = CATALOG_PATH) {
  const raw = fs.readFileSync(catalogPath, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('El catálogo src/data/exercises-catalog.json debe ser un arreglo no vacío.');
  }
  return parsed;
}

/**
 * Upsert idempotente del catálogo base bilingüe ES/EN en public.exercises_catalog.
 * Nota: Para sincronizar el rack completo de +1,300 GIFs anatómicos desde
 * ExerciseGymGifsDB / free-exercise-db hacia el bucket sem-public-assets,
 * ver y ejecutar src/db/seeds/sync-exercise-gifs.js.
 */
async function run(client, options = {}) {
  const catalog = loadExercisesCatalog(options.catalogPath || CATALOG_PATH);
  const slugToId = new Map();

  // Pasada 1: upsert idempotente de todos los ejercicios globales
  for (const item of catalog) {
    const result = await client.query(
      `
        INSERT INTO public.exercises_catalog (
          scope,
          slug,
          name_es,
          name_en,
          primary_muscle_group,
          secondary_muscles,
          movement_pattern,
          equipment_type,
          difficulty_level,
          contraindications_json,
          lever_tags_json,
          gif_storage_path,
          is_active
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
        RETURNING id, slug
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
        item.gif_storage_path || `exercises/global/${item.slug}.gif`,
      ]
    );

    slugToId.set(result.rows[0].slug, result.rows[0].id);
  }

  // Pasada 2: enlazar default_alternative_exercise_id usando default_alternative_slug
  let linkedAlternatives = 0;
  for (const item of catalog) {
    if (!item.default_alternative_slug) {
      continue;
    }
    const exerciseId = slugToId.get(item.slug);
    const altId = slugToId.get(item.default_alternative_slug);
    if (!exerciseId || !altId) {
      continue;
    }

    await client.query(
      `
        UPDATE public.exercises_catalog
        SET default_alternative_exercise_id = $1
        WHERE id = $2
      `,
      [altId, exerciseId]
    );
    linkedAlternatives += 1;
  }

  return {
    seed: '003_exercises_catalog',
    upsertedCount: catalog.length,
    linkedAlternatives,
  };
}

module.exports = {
  name: '003_exercises_catalog',
  allowInProduction: true,
  CATALOG_PATH,
  loadExercisesCatalog,
  run,
};
