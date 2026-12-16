const crypto = require('crypto');

const { getPool, withTenantTransaction } = require('../db/pool');

function createPgSuperAdminRepository() {
  return {
    // --- Públicos (Concierge + Theme + Manifest) ---
    async insertConciergeRequest(data) {
      const pool = getPool();
      const { rows } = await pool.query(
        `INSERT INTO public.concierge_requests
           (request_type, contact_name, contact_email, contact_phone, organization_name,
            estimated_branches, estimated_clients, status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8)
         RETURNING id, request_type, contact_name, contact_email, contact_phone,
                   organization_name, estimated_branches, estimated_clients, status, notes, created_at`,
        [
          data.requestType,
          data.contactName,
          data.contactEmail,
          data.contactPhone || null,
          data.organizationName || null,
          data.estimatedBranches ?? 1,
          data.estimatedClients ?? null,
          data.notes || null,
        ]
      );
      return rows[0];
    },

    async findTenantBySlug(slug) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT id, slug, name, tenant_type, status, currency, logo_storage_path,
                brand_tokens_json, svg_color_matrix, wcag_contrast_ratio, brand_theme_mode, brand_locked
           FROM public.tenants
          WHERE slug = $1 AND deleted_at IS NULL
          LIMIT 1`,
        [slug]
      );
      return rows[0] || null;
    },

    // --- Super-Admin ---
    async listConciergeRequests(ctx, { status, requestType, limit = 50 } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = [];
        const params = [];
        if (status) {
          params.push(status);
          conditions.push(`status = $${params.length}`);
        }
        if (requestType) {
          params.push(requestType);
          conditions.push(`request_type = $${params.length}`);
        }
        params.push(Math.min(100, Math.max(1, limit)));
        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const { rows } = await client.query(
          `SELECT id, assigned_admin_id, created_tenant_id, request_type, contact_name,
                  contact_email, contact_phone, organization_name, estimated_branches,
                  estimated_clients, status, notes, created_at, updated_at
             FROM public.concierge_requests
             ${where}
            ORDER BY created_at DESC
            LIMIT $${params.length}`,
          params
        );
        return rows;
      });
    },

    async findConciergeById(ctx, id) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, assigned_admin_id, created_tenant_id, request_type, contact_name,
                  contact_email, contact_phone, organization_name, estimated_branches,
                  estimated_clients, status, notes, created_at, updated_at
             FROM public.concierge_requests
            WHERE id = $1
            LIMIT 1`,
          [id]
        );
        return rows[0] || null;
      });
    },

    async findUserByEmail(ctx, email) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, email, full_name, is_verified_trainer
             FROM public.users
            WHERE email_normalized = lower(trim($1)) AND deleted_at IS NULL
            LIMIT 1`,
          [email]
        );
        return rows[0] || null;
      });
    },

    async updateConciergeStatus(ctx, { id, status, notes, adminUserId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.concierge_requests
              SET status = $2,
                  notes = COALESCE($3, notes),
                  assigned_admin_id = COALESCE($4, assigned_admin_id)
            WHERE id = $1
            RETURNING id, assigned_admin_id, created_tenant_id, request_type, contact_name,
                      contact_email, contact_phone, organization_name, estimated_branches,
                      estimated_clients, status, notes, updated_at`,
          [id, status, notes ?? null, adminUserId || null]
        );
        return rows[0] || null;
      });
    },

    async findTenantById(ctx, tenantId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, owner_user_id, slug, name, tenant_type, status, currency, grace_days,
                  client_quota, branch_quota, logo_storage_path, brand_tokens_json,
                  svg_color_matrix, wcag_contrast_ratio, brand_theme_mode, brand_locked, created_at
             FROM public.tenants
            WHERE id = $1 AND deleted_at IS NULL
            LIMIT 1`,
          [tenantId]
        );
        return rows[0] || null;
      });
    },

    async updateTenantBrand(ctx, { tenantId, brandTokensJson, svgColorMatrix, wcagContrastRatio, brandThemeMode, logoStoragePath }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.tenants
              SET brand_tokens_json = (
                    CASE
                      WHEN brand_tokens_json IS NULL THEN '{}'::jsonb
                      ELSE jsonb_strip_nulls(
                        jsonb_build_object(
                          'aiDailyLimit', brand_tokens_json->'aiDailyLimit',
                          'aiMonthlyTokenLimit', brand_tokens_json->'aiMonthlyTokenLimit',
                          'aiBranchTokenLimits', brand_tokens_json->'aiBranchTokenLimits'
                        )
                      )
                    END
                  ) || $2::jsonb,
                  svg_color_matrix = $3,
                  wcag_contrast_ratio = $4,
                  brand_theme_mode = $5,
                  brand_locked = true,
                  logo_storage_path = COALESCE($6, logo_storage_path)
            WHERE id = $1 AND deleted_at IS NULL
            RETURNING id, slug, name, brand_tokens_json, svg_color_matrix,
                      wcag_contrast_ratio, brand_theme_mode, brand_locked, logo_storage_path`,
          [
            tenantId,
            JSON.stringify(brandTokensJson),
            svgColorMatrix,
            wcagContrastRatio,
            brandThemeMode,
            logoStoragePath || null,
          ]
        );
        return rows[0] || null;
      });
    },

    async approveTenantAndCreateInvite(ctx, { tenantId, adminUserId, tokenHash, expiresAt }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: tenantRows } = await client.query(
          `UPDATE public.tenants
              SET status = 'active'
            WHERE id = $1 AND deleted_at IS NULL
            RETURNING id, owner_user_id, slug, name, tenant_type, status`,
          [tenantId]
        );
        const tenant = tenantRows[0];
        if (!tenant) return null;

        let ownerUser = null;
        let existingWorkspacesCount = 0;

        if (tenant.owner_user_id) {
          const { rows: uRows } = await client.query(
            `SELECT id, email, full_name FROM public.users WHERE id = $1 LIMIT 1`,
            [tenant.owner_user_id]
          );
          ownerUser = uRows[0] || null;

          const { rows: mCountRows } = await client.query(
            `SELECT COUNT(*)::int AS cnt
               FROM public.tenant_memberships
              WHERE user_id = $1 AND tenant_id <> $2 AND status = 'active'`,
            [tenant.owner_user_id, tenant.id]
          );
          existingWorkspacesCount = mCountRows[0]?.cnt || 0;

          const ownerRole = tenant.tenant_type === 'independent' ? 'trainer' : 'company_admin';
          await client.query(
            `INSERT INTO public.tenant_memberships (tenant_id, user_id, role, status)
             VALUES ($1, $2, $3, 'active')
             ON CONFLICT (tenant_id, user_id)
             DO UPDATE SET status = 'active', role = EXCLUDED.role`,
            [tenant.id, tenant.owner_user_id, ownerRole]
          );

          await client.query(
            `INSERT INTO public.pwa_invite_tokens
               (tenant_id, target_user_id, created_by_user_id, target_email, target_role, token_hash, expires_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              tenant.id,
              tenant.owner_user_id,
              adminUserId,
              ownerUser?.email || null,
              ownerRole,
              tokenHash,
              expiresAt,
            ]
          );
        }

        return {
          tenant,
          ownerUser,
          mergedIntoExistingAccount: existingWorkspacesCount > 0,
        };
      });
    },

    async updateTenantStatus(ctx, { tenantId, status }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.tenants
              SET status = $2
            WHERE id = $1 AND deleted_at IS NULL
            RETURNING id, owner_user_id, slug, name, tenant_type, status`,
          [tenantId, status]
        );
        return rows[0] || null;
      });
    },

    async listTenantsWithAiUsage(ctx, { status, tenantType } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['t.deleted_at IS NULL'];
        const params = [];
        if (status) {
          params.push(status);
          conditions.push(`t.status = $${params.length}`);
        }
        if (tenantType) {
          params.push(tenantType);
          conditions.push(`t.tenant_type = $${params.length}`);
        }
        const { rows } = await client.query(
          `SELECT t.id, t.slug, t.name, t.tenant_type, t.status, t.currency, t.grace_days,
                  t.client_quota, t.branch_quota, t.brand_tokens_json, t.wcag_contrast_ratio,
                  t.brand_theme_mode, t.brand_locked, t.created_at,
                  COALESCE(br.cnt, 0)::int AS branches_count,
                  COALESCE(br_list.branches_json, '[]'::jsonb) AS branches_json,
                  COALESCE(tr.cnt, 0)::int AS trainers_count,
                  COALESCE(cl.cnt, 0)::int AS clients_count,
                  COALESCE(ai.total_requests, 0)::int AS ai_total_requests,
                  COALESCE(ai.total_input_tokens, 0)::bigint AS ai_input_tokens,
                  COALESCE(ai.total_output_tokens, 0)::bigint AS ai_output_tokens,
                  COALESCE(ai.total_cost_usd, 0)::numeric(10,6) AS ai_estimated_cost_usd
             FROM public.tenants t
             LEFT JOIN (
               SELECT tenant_id, COUNT(*) AS cnt
                 FROM public.branches
                WHERE deleted_at IS NULL
                GROUP BY tenant_id
             ) br ON br.tenant_id = t.id
             LEFT JOIN LATERAL (
               SELECT jsonb_agg(
                        jsonb_build_object(
                          'id', b.id,
                          'name', b.name,
                          'code', b.code,
                          'isPrimary', b.is_primary,
                          'isActive', b.is_active,
                          'totalRequests', COALESCE(bai.total_requests, 0),
                          'inputTokens', COALESCE(bai.input_tokens, 0),
                          'outputTokens', COALESCE(bai.output_tokens, 0),
                          'estimatedCostUsd', COALESCE(bai.cost_usd, 0)
                        )
                        ORDER BY b.is_primary DESC, b.created_at ASC
                      ) AS branches_json
                 FROM public.branches b
                 LEFT JOIN (
                   SELECT COALESCE(
                            tm.active_branch_id,
                            tm.default_branch_id,
                            (
                              SELECT bp.id
                                FROM public.branches bp
                               WHERE bp.tenant_id = l.tenant_id
                                 AND bp.deleted_at IS NULL
                               ORDER BY bp.is_primary DESC, bp.created_at ASC
                               LIMIT 1
                            )
                          ) AS resolved_branch_id,
                          COUNT(*)::int AS total_requests,
                          COALESCE(SUM(l.input_tokens), 0)::bigint AS input_tokens,
                          COALESCE(SUM(l.output_tokens), 0)::bigint AS output_tokens,
                          COALESCE(SUM(l.estimated_cost_usd), 0)::numeric(10,6) AS cost_usd
                     FROM public.ai_usage_logs l
                     LEFT JOIN public.tenant_memberships tm
                       ON tm.tenant_id = l.tenant_id AND tm.user_id = l.user_id
                    WHERE l.tenant_id = t.id
                    GROUP BY 1
                 ) bai ON bai.resolved_branch_id = b.id
                WHERE b.tenant_id = t.id AND b.deleted_at IS NULL
             ) br_list ON true
             LEFT JOIN (
               SELECT tenant_id, COUNT(*) AS cnt
                 FROM public.tenant_memberships
                WHERE role = 'trainer' AND status = 'active'
                GROUP BY tenant_id
             ) tr ON tr.tenant_id = t.id
             LEFT JOIN (
               SELECT tenant_id, COUNT(*) AS cnt
                 FROM public.tenant_memberships
                WHERE role = 'client' AND status = 'active'
                GROUP BY tenant_id
             ) cl ON cl.tenant_id = t.id
             LEFT JOIN (
               SELECT tenant_id,
                      COUNT(*) AS total_requests,
                      SUM(input_tokens) AS total_input_tokens,
                      SUM(output_tokens) AS total_output_tokens,
                      SUM(estimated_cost_usd) AS total_cost_usd
                 FROM public.ai_usage_logs
                GROUP BY tenant_id
             ) ai ON ai.tenant_id = t.id
            WHERE ${conditions.join(' AND ')}
            ORDER BY t.created_at DESC`,
          params
        );
        return rows;
      });
    },

    async listAnimationRequests(ctx, { status } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const params = [];
        let where = '';
        if (status) {
          params.push(status);
          where = `WHERE ar.status = $1`;
        }
        const { rows } = await client.query(
          `SELECT ar.id, ar.tenant_id, ar.private_exercise_id, ar.requested_by_user_id,
                  ar.published_global_exercise_id, ar.reviewed_by_admin_id, ar.requested_by_role,
                  ar.technical_notes, ar.status, ar.reviewed_at, ar.created_at,
                  ec.name_es AS private_name_es, ec.name_en AS private_name_en,
                  ec.primary_muscle_group, ec.movement_pattern, ec.equipment_type
             FROM public.animation_requests ar
             JOIN public.exercises_catalog ec ON ec.id = ar.private_exercise_id
             ${where}
            ORDER BY ar.created_at DESC`,
          params
        );
        return rows;
      });
    },

    async publishAnimationRequest(ctx, { id, adminUserId, payload }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: reqRows } = await client.query(
          `SELECT ar.id, ar.status, ar.private_exercise_id,
                  ec.name_es, ec.name_en, ec.primary_muscle_group, ec.movement_pattern,
                  ec.equipment_type, ec.secondary_muscles, ec.contraindications_json
             FROM public.animation_requests ar
             JOIN public.exercises_catalog ec ON ec.id = ar.private_exercise_id
            WHERE ar.id = $1
            LIMIT 1`,
          [id]
        );
        const animReq = reqRows[0];
        if (!animReq) return null;

        const slugBase = (payload.slug || payload.nameEs || animReq.name_es || 'exercise')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        const uniqueSlug = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;

        const { rows: exRows } = await client.query(
          `INSERT INTO public.exercises_catalog
             (scope, slug, name_es, name_en, primary_muscle_group, secondary_muscles,
              movement_pattern, equipment_type, contraindications_json, gif_storage_path, is_active)
           VALUES ('global', $1, $2, $3, $4, $5::jsonb, $6, $7, $8::jsonb, $9, true)
           RETURNING id, scope, slug, name_es, name_en, primary_muscle_group, movement_pattern, equipment_type, gif_storage_path`,
          [
            uniqueSlug,
            payload.nameEs || animReq.name_es,
            payload.nameEn || animReq.name_en || payload.nameEs || animReq.name_es,
            payload.primaryMuscleGroup || animReq.primary_muscle_group,
            JSON.stringify(payload.secondaryMuscles || animReq.secondary_muscles || []),
            payload.movementPattern || animReq.movement_pattern,
            payload.equipmentType || animReq.equipment_type,
            JSON.stringify(payload.contraindications || animReq.contraindications_json || []),
            payload.gifStoragePath || null,
          ]
        );
        const globalExercise = exRows[0];

        const { rows: updatedReq } = await client.query(
          `UPDATE public.animation_requests
              SET status = 'published',
                  published_global_exercise_id = $2,
                  reviewed_by_admin_id = $3,
                  reviewed_at = now()
            WHERE id = $1
            RETURNING id, status, published_global_exercise_id, reviewed_by_admin_id, reviewed_at`,
          [id, globalExercise.id, adminUserId]
        );

        return { request: updatedReq[0], globalExercise };
      });
    },

    async rejectAnimationRequest(ctx, { id, adminUserId, reason }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.animation_requests
              SET status = 'rejected',
                  technical_notes = COALESCE($3, technical_notes),
                  reviewed_by_admin_id = $2,
                  reviewed_at = now()
            WHERE id = $1
            RETURNING id, status, technical_notes, reviewed_by_admin_id, reviewed_at`,
          [id, adminUserId, reason || null]
        );
        return rows[0] || null;
      });
    },
  };
}

module.exports = {
  createPgSuperAdminRepository,
};
