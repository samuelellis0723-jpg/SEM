const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const { withTenantTransaction, getPool } = require('../db/pool');
const { getTenantDbContext } = require('../middlewares/auth');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const { defaultProspectingAgent } = require('./agents/prospectingAgent');

function createExtendedOpsService() {
  async function updateBranch({ auth, branchId, name, address, timezone, isActive }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.branches
            SET name = COALESCE($3, name),
                address = COALESCE($4, address),
                timezone = COALESCE($5, timezone),
                is_active = COALESCE($6, is_active)
          WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
          RETURNING id, tenant_id, name, code, address, timezone, is_primary, is_active`,
        [branchId, ctx.tenantId, name || null, address ?? null, timezone || null, isActive ?? null]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Sede no encontrada.' });
      }
      return rows[0];
    });
  }

  async function setReceptionPin({ auth, branchId, pin }) {
    const ctx = getTenantDbContext(auth);
    const pinHash = await bcrypt.hash(String(pin), 10);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.branches
            SET kiosk_pin_hash = $3
          WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
          RETURNING id, tenant_id, name`,
        [branchId, ctx.tenantId, pinHash]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Sede no encontrada.' });
      }
      return { branchId: rows[0].id, updated: true };
    });
  }

  async function createStaffMember({ auth, fullName, email, role, branchId, temporaryPassword }) {
    const ctx = getTenantDbContext(auth);
    const passwordHash = await bcrypt.hash(temporaryPassword || crypto.randomBytes(12).toString('base64url'), 12);
    return withTenantTransaction(ctx, async (client) => {
      const { rows: userRows } = await client.query(
        `INSERT INTO public.users (email, password_hash, full_name, preferred_locale, is_verified_trainer, is_active)
         VALUES ($1, $2, $3, 'es', $4, true)
         ON CONFLICT (email_normalized) WHERE deleted_at IS NULL
         DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id, email, full_name`,
        [email, passwordHash, fullName, role === 'trainer']
      );
      const user = userRows[0];
      await client.query(
        `INSERT INTO public.tenant_memberships (tenant_id, user_id, default_branch_id, active_branch_id, role, status)
         VALUES ($1, $2, $3, $3, $4, 'active')
         ON CONFLICT (tenant_id, user_id)
         DO UPDATE SET role = EXCLUDED.role, status = 'active', active_branch_id = COALESCE(EXCLUDED.active_branch_id, public.tenant_memberships.active_branch_id)`,
        [ctx.tenantId, user.id, branchId || ctx.branchId || null, role]
      );
      return { id: user.id, email: user.email, fullName: user.full_name, role };
    });
  }

  async function updateGraceDays({ auth, graceDays }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.tenants
            SET grace_days = $2
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, grace_days`,
        [ctx.tenantId, graceDays]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Tenant no encontrado.' });
      }
      return rows[0];
    });
  }

  async function getSaturationAnalytics({ auth, branchId }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `SELECT EXTRACT(HOUR FROM checked_in_at)::int AS hour_of_day,
                COUNT(*)::int AS check_ins
           FROM public.attendance_logs
          WHERE tenant_id = $1
            AND ($2::uuid IS NULL OR branch_id = $2)
            AND checked_in_at >= now() - INTERVAL '30 days'
          GROUP BY 1
          ORDER BY 1 ASC`,
        [ctx.tenantId, branchId || null]
      );
      return { items: rows };
    });
  }

  async function getRetentionAnalytics({ auth }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `SELECT
            COUNT(*)::int AS total_clients,
            COUNT(*) FILTER (WHERE last_attendance_at >= now() - INTERVAL '7 days')::int AS active_7d,
            COUNT(*) FILTER (WHERE last_attendance_at < now() - INTERVAL '21 days')::int AS absent_21d_plus,
            COUNT(*) FILTER (WHERE onboarding_state = 'day_zero')::int AS day_zero_clients
           FROM public.client_profiles
          WHERE tenant_id = $1 AND deleted_at IS NULL`,
        [ctx.tenantId]
      );
      const stats = rows[0] || { total_clients: 0, active_7d: 0, absent_21d_plus: 0, day_zero_clients: 0 };
      const retentionPct =
        stats.total_clients > 0
          ? Math.round(((stats.total_clients - stats.absent_21d_plus) / stats.total_clients) * 100)
          : 100;
      return { ...stats, retentionPct };
    });
  }

  async function listMachines({ auth, branchId }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `SELECT DISTINCT ON (machine_key)
                id, branch_id, machine_key, machine_name, status, vote_count, updated_at
           FROM public.machine_reports
          WHERE tenant_id = $1
            AND ($2::uuid IS NULL OR branch_id = $2)
          ORDER BY machine_key, updated_at DESC`,
        [ctx.tenantId, branchId || null]
      );
      return rows;
    });
  }

  async function updateFeedbackStatus({ auth, feedbackId, status }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.company_inbox
            SET status = $3
          WHERE id = $1 AND tenant_id = $2
          RETURNING id, status, category, created_at`,
        [feedbackId, ctx.tenantId, status]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Mensaje no encontrado.' });
      }
      return rows[0];
    });
  }

  async function deleteEvent({ auth, eventId }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.gym_events
            SET deleted_at = now()
          WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
          RETURNING id`,
        [eventId, ctx.tenantId]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Evento no encontrado.' });
      }
      return { deleted: true, id: rows[0].id };
    });
  }

  async function receptionCheckOut({ auth, presenceSessionId }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.attendance_logs
            SET checked_out_at = now(),
                checkout_reason = 'manual_reception'
          WHERE id = $1 AND tenant_id = $2 AND checked_out_at IS NULL
          RETURNING id, checked_out_at, checkout_reason`,
        [presenceSessionId, ctx.tenantId]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Sesión de presencia activa no encontrada.' });
      }
      return rows[0];
    });
  }

  async function createIndependentTrainerPayment({ auth, clientProfileId, amount, currency, paymentMethod, periodStart, periodEnd, referenceCode, notes }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `INSERT INTO public.memberships_payments
           (tenant_id, branch_id, client_profile_id, recorded_by_user_id, amount, currency,
            payment_method, period_start, period_end, status, record_type, reference_code, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'paid', 'membership', $10, $11)
         RETURNING id, client_profile_id, amount, currency, payment_method, period_start, period_end, status`,
        [
          ctx.tenantId,
          ctx.branchId || null,
          clientProfileId,
          ctx.userId,
          amount,
          currency || 'CRC',
          paymentMethod || 'sinpe',
          periodStart,
          periodEnd,
          referenceCode || null,
          notes || null,
        ]
      );
      return rows[0];
    });
  }

  async function getSuperAdminDashboard({ range = '30d' } = {}) {
    const pool = getPool();
    const intervalSql =
      range === '1y' ? "INTERVAL '12 months'" : range === '90d' ? "INTERVAL '90 days'" : "INTERVAL '30 days'";

    const [
      { rows: tenants },
      { rows: concierge },
      { rows: ai },
      { rows: anim },
      { rows: clients },
      { rows: research },
      { rows: prospects },
      { rows: topOrgs },
    ] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'active')::int AS active,
                COUNT(*) FILTER (WHERE status = 'active' AND tenant_type = 'gym_b2b')::int AS active_gyms_b2b,
                COUNT(*) FILTER (WHERE status = 'active' AND tenant_type = 'independent')::int AS verified_coaches
           FROM public.tenants
          WHERE deleted_at IS NULL`
      ),
      pool.query(`SELECT COUNT(*)::int AS pending FROM public.concierge_requests WHERE status = 'pending'`),
      pool.query(
        `SELECT COUNT(*) FILTER (WHERE created_at >= date_trunc('day', now()))::int AS calls_today,
                COUNT(*) FILTER (WHERE created_at >= now() - ${intervalSql})::int AS calls_period
           FROM public.ai_usage_logs`
      ),
      pool.query(`SELECT COUNT(*)::int AS pending FROM public.animation_requests WHERE status = 'pending'`),
      pool.query(
        `SELECT COUNT(*)::int AS total_clients,
                COUNT(*) FILTER (WHERE onboarding_state IN ('active', 'ramp_mode', 'pending_approval'))::int AS active_clients,
                COUNT(*) FILTER (WHERE last_attendance_at < now() - INTERVAL '21 days')::int AS absent_21d
           FROM public.client_profiles
          WHERE deleted_at IS NULL`
      ),
      pool
        .query(
          `SELECT COUNT(*) FILTER (WHERE review_status = 'pending')::int AS pending,
                  COUNT(*) FILTER (WHERE review_status = 'published')::int AS published,
                  COUNT(*) FILTER (WHERE review_status = 'discarded')::int AS discarded
             FROM public.scientific_evidence_docs`
        )
        .catch(() => ({ rows: [{ pending: 0, published: 0, discarded: 0 }] })),
      pool
        .query(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE stage = 'discovered')::int AS discovered,
                  COUNT(*) FILTER (WHERE stage = 'contacted')::int AS contacted,
                  COUNT(*) FILTER (WHERE stage = 'demo')::int AS demos
             FROM public.super_admin_prospects`
        )
        .catch(() => ({ rows: [{ total: 0, discovered: 0, contacted: 0, demos: 0 }] })),
      pool.query(
        `SELECT t.id, t.slug, t.name, t.tenant_type, t.status, t.branch_quota,
                (SELECT COUNT(*)::int FROM public.branches b WHERE b.tenant_id = t.id AND b.deleted_at IS NULL) AS branches_count,
                (SELECT COUNT(*)::int FROM public.tenant_memberships tm WHERE tm.tenant_id = t.id AND tm.role = 'trainer' AND tm.status = 'active') AS trainers_count,
                (SELECT COUNT(*)::int FROM public.client_profiles cp WHERE cp.tenant_id = t.id AND cp.deleted_at IS NULL) AS clients_count
           FROM public.tenants t
          WHERE t.deleted_at IS NULL
          ORDER BY clients_count DESC, t.created_at ASC
          LIMIT 8`
      ),
    ]);

    const totalClients = clients[0]?.total_clients || 0;
    const absent21d = clients[0]?.absent_21d || 0;
    const monthlyRetentionPct =
      totalClients > 0 ? Number((((totalClients - absent21d) / totalClients) * 100).toFixed(1)) : 100;

    return {
      range,
      tenantsTotal: tenants[0]?.total || 0,
      tenantsActive: tenants[0]?.active || 0,
      activeGymsB2b: tenants[0]?.active_gyms_b2b || 0,
      verifiedCoaches: tenants[0]?.verified_coaches || 0,
      activeClientsTotal: clients[0]?.active_clients || totalClients,
      totalClientsRegistered: totalClients,
      monthlyRetentionPct,
      pendingConcierge: concierge[0]?.pending || 0,
      aiCallsToday: ai[0]?.calls_today || 0,
      aiCallsPeriod: ai[0]?.calls_period || 0,
      pendingAnimations: anim[0]?.pending || 0,
      pendingResearchDocs: research[0]?.pending || 0,
      publishedResearchDocs: research[0]?.published || 0,
      prospectsTotal: prospects[0]?.total || 0,
      prospectsNew: prospects[0]?.discovered || 0,
      prospectsContacted: prospects[0]?.contacted || 0,
      prospectsDemos: prospects[0]?.demos || 0,
      topOrganizations: topOrgs.map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        tenantType: row.tenant_type,
        status: row.status,
        branchesCount: row.branches_count,
        trainersCount: row.trainers_count,
        clientsCount: row.clients_count,
      })),
      paymentsAiCostUsd: 0,
    };
  }

  async function listSuperAdminProspects({ type, city, stage, search } = {}) {
    const pool = getPool();
    const conditions = [];
    const params = [];

    if (type && type !== 'all') {
      params.push(type);
      conditions.push(`prospect_type = $${params.length}`);
    }
    if (city && city !== 'all') {
      params.push(`%${city}%`);
      conditions.push(`city ILIKE $${params.length}`);
    }
    if (stage && stage !== 'all') {
      params.push(stage);
      conditions.push(`stage = $${params.length}`);
    }
    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      conditions.push(`(name ILIKE $${params.length} OR city ILIKE $${params.length} OR COALESCE(contact_email, '') ILIKE $${params.length})`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [{ rows }, { rows: statsRows }] = await Promise.all([
      pool.query(
        `SELECT id, name, prospect_type, city, country, estimated_clients, estimated_trainers,
                match_score, stage, contact_email, contact_whatsapp, instagram_handle,
                website_url, ai_reasons_json, ai_draft_message, source, created_at, updated_at
           FROM public.super_admin_prospects
           ${whereClause}
          ORDER BY match_score DESC, created_at DESC
          LIMIT 100`,
        params
      ),
      pool.query(
        `SELECT COUNT(*) FILTER (WHERE stage = 'discovered')::int AS discovered,
                COUNT(*) FILTER (WHERE stage = 'contacted')::int AS contacted,
                COUNT(*) FILTER (WHERE stage = 'demo')::int AS demo,
                COUNT(*) FILTER (WHERE stage = 'converted')::int AS converted
           FROM public.super_admin_prospects`
      ),
    ]);

    return {
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        prospectType: r.prospect_type,
        city: r.city,
        country: r.country,
        estimatedClients: r.estimated_clients,
        estimatedTrainers: r.estimated_trainers,
        matchScore: r.match_score,
        stage: r.stage,
        contactEmail: r.contact_email,
        contactWhatsapp: r.contact_whatsapp,
        instagramHandle: r.instagram_handle,
        websiteUrl: r.website_url,
        aiReasons: Array.isArray(r.ai_reasons_json) ? r.ai_reasons_json : [],
        aiDraftMessage: r.ai_draft_message,
        source: r.source,
        createdAt: r.created_at,
      })),
      counts: statsRows[0] || { discovered: 0, contacted: 0, demo: 0, converted: 0 },
    };
  }

  async function discoverSuperAdminProspects({ userId, prospectType = 'all', city = 'San José', country = 'Costa Rica', niche, count = 3 } = {}) {
    const discovery = await defaultProspectingAgent.discoverProspects({
      prospectType,
      city,
      country,
      niche,
      count,
    });
    const pool = getPool();
    const inserted = [];
    for (const item of discovery.items) {
      const { rows } = await pool.query(
        `INSERT INTO public.super_admin_prospects
           (name, prospect_type, city, country, estimated_clients, estimated_trainers,
            match_score, stage, contact_email, contact_whatsapp, instagram_handle,
            website_url, ai_reasons_json, ai_draft_message, source, created_by_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'discovered', $8, $9, $10, $11, $12::jsonb, $13, $14, $15)
         RETURNING id, name, prospect_type, city, country, estimated_clients, estimated_trainers,
                   match_score, stage, contact_email, contact_whatsapp, instagram_handle,
                   website_url, ai_reasons_json, ai_draft_message, source, created_at`,
        [
          item.name,
          item.prospectType,
          item.city,
          item.country,
          item.estimatedClients,
          item.estimatedTrainers,
          item.matchScore,
          item.contactEmail,
          item.contactWhatsapp,
          item.instagramHandle,
          item.websiteUrl,
          JSON.stringify(item.aiReasons || []),
          item.aiDraftMessage || '',
          `ai_${discovery.provider}`,
          userId || null,
        ]
      );
      if (rows[0]) {
        const r = rows[0];
        inserted.push({
          id: r.id,
          name: r.name,
          prospectType: r.prospect_type,
          city: r.city,
          country: r.country,
          estimatedClients: r.estimated_clients,
          estimatedTrainers: r.estimated_trainers,
          matchScore: r.match_score,
          stage: r.stage,
          contactEmail: r.contact_email,
          contactWhatsapp: r.contact_whatsapp,
          instagramHandle: r.instagram_handle,
          websiteUrl: r.website_url,
          aiReasons: Array.isArray(r.ai_reasons_json) ? r.ai_reasons_json : [],
          aiDraftMessage: r.ai_draft_message,
          source: r.source,
          createdAt: r.created_at,
        });
      }
    }
    return { items: inserted, provider: discovery.provider, telemetry: discovery.telemetry };
  }

  async function updateSuperAdminProspect({ id, stage, aiDraftMessage, contactEmail, contactWhatsapp }) {
    const pool = getPool();
    const { rows } = await pool.query(
      `UPDATE public.super_admin_prospects
          SET stage = COALESCE($2, stage),
              ai_draft_message = COALESCE($3, ai_draft_message),
              contact_email = COALESCE($4, contact_email),
              contact_whatsapp = COALESCE($5, contact_whatsapp)
        WHERE id = $1
        RETURNING id, name, prospect_type, city, country, estimated_clients, estimated_trainers,
                  match_score, stage, contact_email, contact_whatsapp, instagram_handle,
                  website_url, ai_reasons_json, ai_draft_message, source, updated_at`,
      [id, stage || null, aiDraftMessage ?? null, contactEmail ?? null, contactWhatsapp ?? null]
    );
    if (!rows[0]) {
      throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Prospecto no encontrado.' });
    }
    const r = rows[0];
    return {
      id: r.id,
      name: r.name,
      prospectType: r.prospect_type,
      city: r.city,
      country: r.country,
      estimatedClients: r.estimated_clients,
      estimatedTrainers: r.estimated_trainers,
      matchScore: r.match_score,
      stage: r.stage,
      contactEmail: r.contact_email,
      contactWhatsapp: r.contact_whatsapp,
      instagramHandle: r.instagram_handle,
      websiteUrl: r.website_url,
      aiReasons: Array.isArray(r.ai_reasons_json) ? r.ai_reasons_json : [],
      aiDraftMessage: r.ai_draft_message,
      source: r.source,
      updatedAt: r.updated_at,
    };
  }

  async function listSuperAdminResearch({ status, topic } = {}) {
    const pool = getPool();
    const conditions = [];
    const params = [];
    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`review_status = $${params.length}`);
    }
    if (topic && topic !== 'all') {
      params.push(`%${topic}%`);
      conditions.push(
        `(title ILIKE $${params.length} OR summary_markdown ILIKE $${params.length} OR pathology_tags_json::text ILIKE $${params.length} OR muscle_groups_json::text ILIKE $${params.length})`
      );
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [{ rows }, { rows: countsRows }] = await Promise.all([
      pool.query(
        `SELECT id, external_ref, source_api, title, journal, published_at,
                pathology_tags_json, muscle_groups_json, summary_markdown,
                structured_json, citation_url, review_status, reviewed_at, created_at, updated_at
           FROM public.scientific_evidence_docs
           ${whereClause}
          ORDER BY updated_at DESC
          LIMIT 80`,
        params
      ),
      pool.query(
        `SELECT COUNT(*) FILTER (WHERE review_status = 'pending')::int AS pending,
                COUNT(*) FILTER (WHERE review_status = 'published')::int AS published,
                COUNT(*) FILTER (WHERE review_status = 'discarded')::int AS discarded
           FROM public.scientific_evidence_docs`
      ),
    ]);

    return {
      items: rows.map((r) => ({
        id: r.id,
        externalRef: r.external_ref,
        sourceApi: r.source_api,
        title: r.title,
        journal: r.journal,
        publishedAt: r.published_at,
        pathologyTags: Array.isArray(r.pathology_tags_json) ? r.pathology_tags_json : [],
        muscleGroups: Array.isArray(r.muscle_groups_json) ? r.muscle_groups_json : [],
        summaryMarkdown: r.summary_markdown,
        structured: r.structured_json || {},
        citationUrl: r.citation_url,
        reviewStatus: r.review_status,
        reviewedAt: r.reviewed_at,
        updatedAt: r.updated_at,
      })),
      counts: countsRows[0] || { pending: 0, published: 0, discarded: 0 },
    };
  }

  async function updateSuperAdminResearch({ id, userId, reviewStatus, title, summaryMarkdown, prescriptionNotes, pathologyTags, muscleGroups }) {
    const pool = getPool();
    const { rows: existingRows } = await pool.query(
      `SELECT id, structured_json FROM public.scientific_evidence_docs WHERE id = $1 LIMIT 1`,
      [id]
    );
    if (!existingRows[0]) {
      throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Estudio científico no encontrado.' });
    }
    const nextStructured = { ...(existingRows[0].structured_json || {}) };
    if (prescriptionNotes !== undefined) nextStructured.prescriptionNotes = prescriptionNotes;
    if (title !== undefined) nextStructured.title = title;

    const { rows } = await pool.query(
      `UPDATE public.scientific_evidence_docs
          SET review_status = COALESCE($2, review_status),
              title = COALESCE($3, title),
              summary_markdown = COALESCE($4, summary_markdown),
              structured_json = $5::jsonb,
              pathology_tags_json = COALESCE($6::jsonb, pathology_tags_json),
              muscle_groups_json = COALESCE($7::jsonb, muscle_groups_json),
              reviewed_by_user_id = CASE WHEN $2 IS NOT NULL THEN $8 ELSE reviewed_by_user_id END,
              reviewed_at = CASE WHEN $2 IS NOT NULL THEN now() ELSE reviewed_at END,
              updated_at = now()
        WHERE id = $1
        RETURNING id, external_ref, source_api, title, journal, published_at,
                  pathology_tags_json, muscle_groups_json, summary_markdown,
                  structured_json, citation_url, review_status, reviewed_at, updated_at`,
      [
        id,
        reviewStatus || null,
        title || null,
        summaryMarkdown || null,
        JSON.stringify(nextStructured),
        pathologyTags ? JSON.stringify(pathologyTags) : null,
        muscleGroups ? JSON.stringify(muscleGroups) : null,
        userId || null,
      ]
    );
    const r = rows[0];
    return {
      id: r.id,
      externalRef: r.external_ref,
      sourceApi: r.source_api,
      title: r.title,
      journal: r.journal,
      publishedAt: r.published_at,
      pathologyTags: Array.isArray(r.pathology_tags_json) ? r.pathology_tags_json : [],
      muscleGroups: Array.isArray(r.muscle_groups_json) ? r.muscle_groups_json : [],
      summaryMarkdown: r.summary_markdown,
      structured: r.structured_json || {},
      citationUrl: r.citation_url,
      reviewStatus: r.review_status,
      reviewedAt: r.reviewed_at,
      updatedAt: r.updated_at,
    };
  }

  async function createSuperAdminTenant({ name, slug, tenantType = 'gym_b2b', currency = 'CRC', branchQuota = 1, graceDays = 3 }) {
    const pool = getPool();
    const { WABI_SABI_BRAND_TOKENS, WABI_SABI_SVG_COLOR_MATRIX } = require('../db/seeds/002_flagship_sem');
    const normalizedSlug = String(slug || name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);

    if (!normalizedSlug || normalizedSlug.length < 2) {
      throw new ErrorAplicacion({ statusCode: 422, codigo: ERROR_CODES.VALIDACION_FALLIDA, mensaje: 'El slug del cliente es inválido.' });
    }

    const qrSecret = crypto.randomBytes(32).toString('hex');
    const safeGraceDays = Math.max(0, Math.min(3, Number(graceDays) || 3));

    try {
      const { rows } = await pool.query(
        `INSERT INTO public.tenants
           (slug, name, tenant_type, status, currency, grace_days, branch_quota,
            brand_tokens_json, svg_color_matrix, wcag_contrast_ratio, brand_theme_mode, brand_locked, qr_hmac_secret_enc)
         VALUES ($1, $2, $3, 'active', $4, $5, $6, $7::jsonb, $8, 6.14, 'light', true, $9)
         RETURNING id, slug, name, tenant_type, status, currency, grace_days, branch_quota, created_at`,
        [
          normalizedSlug,
          name.trim(),
          tenantType,
          currency,
          safeGraceDays,
          branchQuota,
          JSON.stringify(WABI_SABI_BRAND_TOKENS),
          WABI_SABI_SVG_COLOR_MATRIX,
          qrSecret,
        ]
      );
      return rows[0];
    } catch (err) {
      if (err?.code === '23505') {
        throw new ErrorAplicacion({
          statusCode: 409,
          codigo: ERROR_CODES.CONFLICTO,
          mensaje: `Ya existe un cliente registrado con el slug "${normalizedSlug}".`,
        });
      }
      throw err;
    }
  }

  async function listGlobalExercises({ pattern, search } = {}) {
    const pool = getPool();
    const conditions = [`scope = 'global'`, `is_active = true`];
    const params = [];
    if (pattern && pattern !== 'all') {
      params.push(pattern);
      conditions.push(`movement_pattern = $${params.length}`);
    }
    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      conditions.push(`(name_es ILIKE $${params.length} OR name_en ILIKE $${params.length} OR primary_muscle_group ILIKE $${params.length})`);
    }
    const { rows } = await pool.query(
      `SELECT id, slug, name_es, name_en, primary_muscle_group, secondary_muscles,
              movement_pattern, equipment_type, difficulty_level, contraindications_json,
              lever_tags_json, gif_storage_path, updated_at
         FROM public.exercises_catalog
        WHERE ${conditions.join(' AND ')}
        ORDER BY name_es ASC
        LIMIT 120`,
      params
    );
    return { items: rows };
  }

  async function createGlobalExercise({
    nameEs,
    nameEn,
    primaryMuscleGroup,
    movementPattern,
    equipmentType = 'bodyweight',
    difficultyLevel = 'intermediate',
    gifStoragePath = null,
    contraindications = [],
  }) {
    const pool = getPool();
    const slug = `${String(nameEs)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')}-${Date.now().toString(36).slice(-4)}`;
    const { rows } = await pool.query(
      `INSERT INTO public.exercises_catalog
         (scope, slug, name_es, name_en, primary_muscle_group, movement_pattern,
          equipment_type, difficulty_level, contraindications_json, gif_storage_path)
       VALUES ('global', $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
       RETURNING id, slug, name_es, name_en, primary_muscle_group, movement_pattern,
                 equipment_type, difficulty_level, contraindications_json, gif_storage_path, updated_at`,
      [
        slug,
        nameEs.trim(),
        (nameEn || nameEs).trim(),
        primaryMuscleGroup.trim(),
        movementPattern,
        equipmentType.trim(),
        difficultyLevel,
        JSON.stringify(contraindications || []),
        gifStoragePath || null,
      ]
    );
    return rows[0];
  }

  async function updateGlobalExercise({
    id,
    nameEs,
    nameEn,
    primaryMuscleGroup,
    movementPattern,
    equipmentType,
    difficultyLevel,
    gifStoragePath,
    contraindications,
  }) {
    const pool = getPool();
    const { rows } = await pool.query(
      `UPDATE public.exercises_catalog
          SET name_es = COALESCE($2, name_es),
              name_en = COALESCE($3, name_en),
              primary_muscle_group = COALESCE($4, primary_muscle_group),
              movement_pattern = COALESCE($5, movement_pattern),
              equipment_type = COALESCE($6, equipment_type),
              difficulty_level = COALESCE($7, difficulty_level),
              gif_storage_path = COALESCE($8, gif_storage_path),
              contraindications_json = COALESCE($9::jsonb, contraindications_json),
              updated_at = now()
        WHERE id = $1 AND scope = 'global'
        RETURNING id, slug, name_es, name_en, primary_muscle_group, movement_pattern,
                  equipment_type, difficulty_level, contraindications_json, gif_storage_path, updated_at`,
      [
        id,
        nameEs || null,
        nameEn || null,
        primaryMuscleGroup || null,
        movementPattern || null,
        equipmentType || null,
        difficultyLevel || null,
        gifStoragePath ?? null,
        contraindications ? JSON.stringify(contraindications) : null,
      ]
    );
    if (!rows[0]) {
      throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Ejercicio global no encontrado.' });
    }
    return rows[0];
  }

  async function getSuperAdminTenantById(idOrSlug) {
    const pool = getPool();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(idOrSlug));
    const { rows } = await pool.query(
      `SELECT id, slug, name, tenant_type, status, currency, grace_days, branch_quota,
              brand_tokens_json, svg_color_matrix, wcag_contrast_ratio, brand_theme_mode,
              brand_locked, logo_storage_path, created_at
         FROM public.tenants
        WHERE deleted_at IS NULL AND ${isUuid ? 'id = $1' : 'slug = $1'}
        LIMIT 1`,
      [idOrSlug]
    );
    if (!rows[0]) {
      throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Tenant no encontrado.' });
    }
    return rows[0];
  }

  async function updateSuperAdminTenantAiQuota({ idOrSlug, dailyLimit }) {
    const tenant = await getSuperAdminTenantById(idOrSlug);
    const pool = getPool();
    const { rows } = await pool.query(
      `UPDATE public.tenants
          SET brand_tokens_json = jsonb_set(COALESCE(brand_tokens_json, '{}'::jsonb), '{aiDailyLimit}', to_jsonb($2::int), true)
        WHERE id = $1
        RETURNING id, slug, brand_tokens_json`,
      [tenant.id, dailyLimit]
    );
    return { tenantId: rows[0].id, aiDailyLimit: dailyLimit };
  }

  return {
    updateBranch,
    setReceptionPin,
    createStaffMember,
    updateGraceDays,
    getSaturationAnalytics,
    getRetentionAnalytics,
    listMachines,
    updateFeedbackStatus,
    deleteEvent,
    receptionCheckOut,
    createIndependentTrainerPayment,
    getSuperAdminDashboard,
    getSuperAdminTenantById,
    updateSuperAdminTenantAiQuota,
    listSuperAdminProspects,
    discoverSuperAdminProspects,
    updateSuperAdminProspect,
    listSuperAdminResearch,
    updateSuperAdminResearch,
    createSuperAdminTenant,
    listGlobalExercises,
    createGlobalExercise,
    updateGlobalExercise,
  };
}

const defaultExtendedOpsService = createExtendedOpsService();

module.exports = {
  createExtendedOpsService,
  defaultExtendedOpsService,
};
