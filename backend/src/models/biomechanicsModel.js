const { withTenantTransaction } = require('../db/pool');

const EDITABLE_RECORDS = {
  inbody: {
    table: 'inbody_records',
    soft: true,
    cols: {
      weightLb: 'weight_lb', bodyFatPct: 'body_fat_pct', skeletalMuscleLb: 'skeletal_muscle_lb',
      totalMuscleLb: 'total_muscle_lb', boneMassLb: 'bone_mass_lb', bodyWaterPct: 'body_water_pct',
      proteinPct: 'protein_pct', visceralFatLevel: 'visceral_fat_level', bmrKcal: 'bmr_kcal',
      extendedMetrics: 'extended_metrics_json', clinicalConditionsNote: 'clinical_conditions_note',
      measuredAt: 'measured_at',
    },
    json: new Set(['extended_metrics_json']),
    merge: new Set(['extended_metrics_json']),
  },
  anthropometry: {
    table: 'anthropometry_records',
    cols: {
      heightCm: 'height_cm', leverLowerVsUpper: 'lever_lower_vs_upper',
      leverArmsVsTorso: 'lever_arms_vs_torso', leverNeckProfile: 'lever_neck_profile',
      asymmetryNotes: 'asymmetry_notes', measurementsCm: 'measurements_cm',
    },
    json: new Set(['measurements_cm']),
    merge: new Set(['measurements_cm']),
  },
  physical_test: {
    table: 'physical_tests',
    cols: {
      status: 'status', results: 'results_json', computedMetrics: 'computed_metrics_json',
      jointFlags: 'joint_flags_json', evaluatedAt: 'evaluated_at',
    },
    json: new Set(['results_json', 'computed_metrics_json', 'joint_flags_json']),
    merge: new Set(['results_json', 'computed_metrics_json']),
  },
  note: {
    table: 'trainer_private_notes',
    soft: true,
    cols: { noteText: 'note_text' },
    json: new Set(),
    merge: new Set(),
  },
};

function createPgBiomechanicsRepository() {
  return {
    async findClientProfile(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, user_id, home_branch_id, assigned_trainer_id, national_id,
                  primary_goal, onboarding_state, medical_flags_json, blocked_patterns_json,
                  portability_consent, last_attendance_at
             FROM public.client_profiles
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            LIMIT 1`,
          [clientProfileId, ctx.tenantId]
        );
        return rows[0] || null;
      });
    },

    async findClientProfileByUserId(ctx, userId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, user_id, home_branch_id, assigned_trainer_id, national_id,
                  primary_goal, onboarding_state, medical_flags_json, blocked_patterns_json,
                  portability_consent, last_attendance_at
             FROM public.client_profiles
            WHERE user_id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            LIMIT 1`,
          [userId, ctx.tenantId]
        );
        return rows[0] || null;
      });
    },

    async updatePortabilityConsent(ctx, { clientProfileId, consent }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.client_profiles
              SET portability_consent = $3
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            RETURNING id, portability_consent, updated_at`,
          [clientProfileId, ctx.tenantId, Boolean(consent)]
        );
        return rows[0] || null;
      });
    },

    // --- trainer_private_notes ---
    async listPrivateNotes(ctx, { clientProfileId, trainerUserId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, client_profile_id, trainer_user_id, note_text, input_method,
                  ai_excluded, created_at, updated_at
             FROM public.trainer_private_notes
            WHERE tenant_id = $1 AND client_profile_id = $2 AND trainer_user_id = $3
              AND deleted_at IS NULL
            ORDER BY created_at DESC`,
          [ctx.tenantId, clientProfileId, trainerUserId]
        );
        return rows;
      });
    },

    async insertPrivateNote(ctx, { clientProfileId, trainerUserId, noteText, inputMethod }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.trainer_private_notes
             (tenant_id, client_profile_id, trainer_user_id, note_text, input_method, ai_excluded)
           VALUES ($1, $2, $3, $4, $5, true)
           RETURNING id, tenant_id, client_profile_id, trainer_user_id, note_text, input_method,
                     ai_excluded, created_at`,
          [ctx.tenantId, clientProfileId, trainerUserId, noteText, inputMethod || 'text']
        );
        return rows[0];
      });
    },

    async deletePrivateNote(ctx, { noteId, clientProfileId, trainerUserId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.trainer_private_notes
              SET deleted_at = now()
            WHERE id = $1 AND tenant_id = $2 AND client_profile_id = $3
              AND trainer_user_id = $4 AND deleted_at IS NULL
            RETURNING id`,
          [noteId, ctx.tenantId, clientProfileId, trainerUserId]
        );
        return rows[0] || null;
      });
    },

    // --- inbody_records ---
    async listInBodyRecords(ctx, { clientProfileId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, client_profile_id, source_mode, ai_confirmed_at,
                  source_file_storage_path, weight_lb, body_fat_pct, skeletal_muscle_lb,
                  total_muscle_lb, bone_mass_lb, body_water_pct, protein_pct,
                  visceral_fat_level, bmr_kcal, extended_metrics_json,
                  clinical_conditions_note, measured_at, created_at
             FROM public.inbody_records
            WHERE tenant_id = $1 AND client_profile_id = $2 AND deleted_at IS NULL
            ORDER BY measured_at DESC`,
          [ctx.tenantId, clientProfileId]
        );
        return rows;
      });
    },

    async insertInBodyRecord(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const isAiConfirmed = data.sourceMode === 'ai_extracted_confirmed';
        const { rows } = await client.query(
          `INSERT INTO public.inbody_records
             (tenant_id, client_profile_id, uploaded_by_user_id, ai_confirmed_by_user_id,
              source_mode, ai_confirmed_at, source_file_storage_path, weight_lb, body_fat_pct,
              skeletal_muscle_lb, total_muscle_lb, bone_mass_lb, body_water_pct, protein_pct,
              visceral_fat_level, bmr_kcal, extended_metrics_json, clinical_conditions_note, measured_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb, $18, COALESCE($19, now()))
           RETURNING id, tenant_id, client_profile_id, source_mode, ai_confirmed_at,
                     weight_lb, body_fat_pct, skeletal_muscle_lb, total_muscle_lb, bone_mass_lb,
                     body_water_pct, protein_pct, visceral_fat_level, bmr_kcal,
                     extended_metrics_json, clinical_conditions_note, measured_at`,
          [
            ctx.tenantId,
            data.clientProfileId,
            ctx.userId,
            isAiConfirmed ? ctx.userId : null,
            data.sourceMode || 'manual',
            isAiConfirmed ? new Date().toISOString() : null,
            data.sourceFileStoragePath || null,
            data.weightLb ?? null,
            data.bodyFatPct ?? null,
            data.skeletalMuscleLb ?? null,
            data.totalMuscleLb ?? null,
            data.boneMassLb ?? null,
            data.bodyWaterPct ?? null,
            data.proteinPct ?? null,
            data.visceralFatLevel ?? null,
            data.bmrKcal ?? null,
            JSON.stringify(data.extendedMetrics || {}),
            data.clinicalConditionsNote || null,
            data.measuredAt || null,
          ]
        );
        return rows[0];
      });
    },

    // --- progress_photos ---
    async listProgressPhotos(ctx, { clientProfileId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, client_profile_id, uploaded_by_user_id, mesocycle_id,
                  photo_phase, pose_angle, storage_path, mime_type, size_bytes,
                  is_fasted, ai_processing_forbidden, taken_at, created_at
             FROM public.progress_photos
            WHERE tenant_id = $1 AND client_profile_id = $2 AND deleted_at IS NULL
            ORDER BY taken_at DESC`,
          [ctx.tenantId, clientProfileId]
        );
        return rows;
      });
    },

    async insertProgressPhoto(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.progress_photos
             (tenant_id, client_profile_id, uploaded_by_user_id, mesocycle_id,
              photo_phase, pose_angle, storage_path, mime_type, size_bytes,
              is_fasted, ai_processing_forbidden, taken_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, COALESCE($11, now()))
           RETURNING id, tenant_id, client_profile_id, mesocycle_id, photo_phase, pose_angle,
                     storage_path, mime_type, size_bytes, is_fasted, ai_processing_forbidden, taken_at`,
          [
            ctx.tenantId,
            data.clientProfileId,
            ctx.userId,
            data.mesocycleId || null,
            data.photoPhase,
            data.poseAngle,
            data.storagePath,
            data.mimeType,
            data.sizeBytes,
            data.isFasted !== false,
            data.takenAt || null,
          ]
        );
        return rows[0];
      });
    },

    // --- anthropometry_records ---
    async listAnthropometry(ctx, { clientProfileId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, client_profile_id, capture_mode, height_cm,
                  lever_lower_vs_upper, lever_arms_vs_torso, lever_neck_profile,
                  asymmetry_notes, measurements_cm, derived_lever_tags, recorded_at
             FROM public.anthropometry_records
            WHERE tenant_id = $1 AND client_profile_id = $2
            ORDER BY recorded_at DESC`,
          [ctx.tenantId, clientProfileId]
        );
        return rows;
      });
    },

    async insertAnthropometry(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.anthropometry_records
             (tenant_id, client_profile_id, recorded_by_user_id, capture_mode, height_cm,
              lever_lower_vs_upper, lever_arms_vs_torso, lever_neck_profile,
              asymmetry_notes, measurements_cm, derived_lever_tags)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb)
           RETURNING id, tenant_id, client_profile_id, capture_mode, height_cm,
                     lever_lower_vs_upper, lever_arms_vs_torso, lever_neck_profile,
                     asymmetry_notes, measurements_cm, derived_lever_tags, recorded_at`,
          [
            ctx.tenantId,
            data.clientProfileId,
            ctx.userId,
            data.captureMode || 'quick',
            data.heightCm ?? null,
            data.leverLowerVsUpper ?? null,
            data.leverArmsVsTorso ?? null,
            data.leverNeckProfile ?? null,
            data.asymmetryNotes || null,
            JSON.stringify(data.measurementsCm || {}),
            JSON.stringify(data.derivedLeverTags || []),
          ]
        );
        return rows[0];
      });
    },

    // --- physical_tests ---
    async listPhysicalTests(ctx, { clientProfileId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, client_profile_id, test_category, status,
                  results_json, computed_metrics_json, joint_flags_json, evaluated_at, created_at
             FROM public.physical_tests
            WHERE tenant_id = $1 AND client_profile_id = $2
            ORDER BY created_at DESC`,
          [ctx.tenantId, clientProfileId]
        );
        return rows;
      });
    },

    async insertPhysicalTest(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.physical_tests
             (tenant_id, client_profile_id, evaluated_by_user_id, test_category, status,
              results_json, computed_metrics_json, joint_flags_json, evaluated_at)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, COALESCE($9, now()))
           RETURNING id, tenant_id, client_profile_id, test_category, status,
                     results_json, computed_metrics_json, joint_flags_json, evaluated_at`,
          [
            ctx.tenantId,
            data.clientProfileId,
            ctx.userId,
            data.testCategory,
            data.status || 'completed',
            JSON.stringify(data.results || {}),
            JSON.stringify(data.computedMetrics || {}),
            JSON.stringify(data.jointFlags || []),
            data.evaluatedAt || null,
          ]
        );
        return rows[0];
      });
    },

    // Edición parcial por lista blanca (el SQL solo usa columnas de EDITABLE_RECORDS, nunca claves del usuario).
    async updateRecord(ctx, { kind, recordId, clientProfileId, trainerUserId, changes }) {
      const def = EDITABLE_RECORDS[kind];
      const params = [recordId, ctx.tenantId, clientProfileId];
      const sets = Object.entries(changes).map(([col, val]) => {
        params.push(def.json.has(col) ? JSON.stringify(val) : val);
        const ph = `$${params.length}`;
        if (!def.json.has(col)) return `${col} = ${ph}`;
        return def.merge.has(col) ? `${col} = COALESCE(${col}, '{}'::jsonb) || ${ph}::jsonb` : `${col} = ${ph}::jsonb`;
      });
      let where = 'id = $1 AND tenant_id = $2 AND client_profile_id = $3';
      if (def.soft) where += ' AND deleted_at IS NULL';
      if (kind === 'note') {
        params.push(trainerUserId);
        where += ` AND trainer_user_id = $${params.length}`;
      }
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.${def.table} SET ${sets.join(', ')} WHERE ${where} RETURNING id`,
          params
        );
        return rows[0] || null;
      });
    },
  };
}

module.exports = {
  EDITABLE_RECORDS,
  createPgBiomechanicsRepository,
};
