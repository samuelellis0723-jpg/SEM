const crypto = require('crypto');

const { withTenantTransaction } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const { getTenantDbContext } = require('../middlewares/auth');

const FORMULA_INJECTION_REGEX = /^[=+\-@\t\r]/;

const MACHINE_REPORT_TRANSITIONS = Object.freeze({
  reported: new Set(['in_repair', 'operational']),
  in_repair: new Set(['operational', 'reported']),
  operational: new Set(['reported']),
});

/**
 * Neutraliza Formula Injection (CSV/Excel Injection) prefijando una comilla simple
 * si el valor inicia con =, +, -, @, \t o \r.
 */
function sanitizeCsvCell(value) {
  if (value === null || value === undefined) {
    return { value: '', neutralized: false };
  }
  const str = String(value);
  const trimmedLeading = str.replace(/^ +/, '');
  if (FORMULA_INJECTION_REGEX.test(str) || FORMULA_INJECTION_REGEX.test(trimmedLeading)) {
    return {
      value: `'${str}`,
      neutralized: true,
    };
  }
  return {
    value: str.trim(),
    neutralized: false,
  };
}

/**
 * Parser CSV simple y determinista sin ejecución de fórmulas ni macros.
 */
function parseCsvText(csvText) {
  const lines = String(csvText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) {
    return [];
  }

  function splitCsvLine(line) {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current);
    return cells;
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  const rows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const values = splitCsvLine(lines[i]);
    const rowObj = {};
    headers.forEach((header, idx) => {
      rowObj[header] = values[idx] !== undefined ? values[idx] : '';
    });
    rows.push(rowObj);
  }

  return rows;
}

function sanitizeImportRow(rawRow) {
  const fullNameRaw = rawRow.fullName ?? rawRow.full_name ?? rawRow.nombre ?? '';
  const nationalIdRaw = rawRow.nationalId ?? rawRow.national_id ?? rawRow.cedula ?? '';
  const emailRaw = rawRow.email ?? rawRow.correo ?? '';
  const phoneRaw = rawRow.phone ?? rawRow.telefono ?? '';
  const goalRaw = rawRow.primaryGoal ?? rawRow.primary_goal ?? rawRow.objetivo ?? '';

  const fullName = sanitizeCsvCell(fullNameRaw);
  const nationalId = sanitizeCsvCell(nationalIdRaw);
  const email = sanitizeCsvCell(emailRaw);
  const phone = sanitizeCsvCell(phoneRaw);
  const primaryGoal = sanitizeCsvCell(goalRaw);

  const neutralizedCount = [fullName, nationalId, email, phone, primaryGoal].filter(
    (c) => c.neutralized
  ).length;

  return {
    row: {
      fullName: fullName.value,
      nationalId: nationalId.value,
      email: email.value || null,
      phone: phone.value || null,
      primaryGoal: primaryGoal.value || null,
    },
    neutralizedCount,
  };
}

function truncateTimestampToHour(date = new Date()) {
  const d = new Date(date.getTime());
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString();
}

function createPgCompanyRepository() {
  return {
    async listBranches(ctx) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, manager_user_id, name, code, address, timezone,
                  biometric_adapter_type, is_primary, is_active, created_at
             FROM public.branches
            WHERE tenant_id = $1 AND deleted_at IS NULL
            ORDER BY is_primary DESC, created_at ASC`,
          [ctx.tenantId]
        );
        return rows;
      });
    },

    async createBranch(ctx, { name, code, address, timezone, isPrimary }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.branches (tenant_id, name, code, address, timezone, is_primary)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, tenant_id, name, code, address, timezone, is_primary, is_active, created_at`,
          [ctx.tenantId, name, code, address || null, timezone || 'America/Costa_Rica', Boolean(isPrimary)]
        );
        return rows[0];
      });
    },

    async findExistingNationalIds(ctx, nationalIds) {
      if (!nationalIds || nationalIds.length === 0) return new Set();
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT national_id
             FROM public.client_profiles
            WHERE tenant_id = $1 AND national_id = ANY($2::text[]) AND deleted_at IS NULL`,
          [ctx.tenantId, nationalIds]
        );
        return new Set(rows.map((r) => r.national_id));
      });
    },

    async upsertMembersBatch(ctx, { branchId, rows }) {
      return withTenantTransaction(ctx, async (client) => {
        let createdCount = 0;
        let updatedCount = 0;

        for (const item of rows) {
          const { rows: existing } = await client.query(
            `SELECT id, user_id FROM public.client_profiles
              WHERE tenant_id = $1 AND national_id = $2 AND deleted_at IS NULL
              LIMIT 1`,
            [ctx.tenantId, item.nationalId]
          );

          if (existing.length > 0) {
            await client.query(
              `UPDATE public.client_profiles
                  SET home_branch_id = COALESCE($2, home_branch_id),
                      primary_goal = COALESCE($3, primary_goal)
                WHERE id = $1`,
              [existing[0].id, branchId || null, item.primaryGoal || null]
            );
            await client.query(
              `UPDATE public.users
                  SET full_name = COALESCE(NULLIF($2, ''), full_name),
                      phone = COALESCE($3, phone)
                WHERE id = $1`,
              [existing[0].user_id, item.fullName, item.phone || null]
            );
            updatedCount += 1;
          } else {
            const generatedEmail =
              item.email || `${item.nationalId.replace(/[^a-zA-Z0-9]/g, '')}@sem.fit`;
            const { rows: uRows } = await client.query(
              `INSERT INTO public.users (email, password_hash, full_name, national_id, phone)
               VALUES ($1, $2, $3, $4, $5)
               ON CONFLICT (email_normalized) WHERE deleted_at IS NULL
               DO UPDATE SET full_name = EXCLUDED.full_name
               RETURNING id`,
              [generatedEmail, '$2a$12$placeholder.hash.requires.pwa.activation.000000000000000', item.fullName, item.nationalId, item.phone || null]
            );
            const userId = uRows[0].id;

            await client.query(
              `INSERT INTO public.tenant_memberships (tenant_id, user_id, default_branch_id, active_branch_id, role, status)
               VALUES ($1, $2, $3, $3, 'client', 'invited')
               ON CONFLICT (tenant_id, user_id) DO NOTHING`,
              [ctx.tenantId, userId, branchId || null]
            );

            await client.query(
              `INSERT INTO public.client_profiles
                 (tenant_id, user_id, home_branch_id, national_id, primary_goal, onboarding_state)
               VALUES ($1, $2, $3, $4, $5, 'day_zero')`,
              [ctx.tenantId, userId, branchId || null, item.nationalId, item.primaryGoal || null]
            );
            createdCount += 1;
          }
        }

        return { createdCount, updatedCount, preservedHistoryCount: updatedCount };
      });
    },

    async listPayments(ctx, { branchId, status, clientProfileId } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['tenant_id = $1'];
        const params = [ctx.tenantId];
        if (branchId) {
          params.push(branchId);
          conditions.push(`branch_id = $${params.length}`);
        }
        if (status) {
          params.push(status);
          conditions.push(`status = $${params.length}`);
        }
        if (clientProfileId) {
          params.push(clientProfileId);
          conditions.push(`client_profile_id = $${params.length}`);
        }
        const { rows } = await client.query(
          `SELECT id, tenant_id, branch_id, client_profile_id, recorded_by_user_id, record_type,
                  amount, currency, payment_method, reference_code, period_start, period_end,
                  grace_days_override, status, notes, paid_at, created_at
             FROM public.memberships_payments
            WHERE ${conditions.join(' AND ')}
            ORDER BY created_at DESC`,
          params
        );
        return rows;
      });
    },

    async createPayment(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.memberships_payments
             (tenant_id, branch_id, client_profile_id, recorded_by_user_id, record_type,
              amount, currency, payment_method, reference_code, period_start, period_end,
              grace_days_override, status, notes, paid_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now())
           RETURNING id, tenant_id, branch_id, client_profile_id, recorded_by_user_id, record_type,
                     amount, currency, payment_method, reference_code, period_start, period_end,
                     grace_days_override, status, notes, paid_at, created_at`,
          [
            ctx.tenantId,
            data.branchId || ctx.branchId || null,
            data.clientProfileId,
            ctx.userId,
            data.recordType || 'membership',
            data.amount,
            data.currency,
            data.paymentMethod,
            data.referenceCode || null,
            data.periodStart,
            data.periodEnd,
            data.graceDaysOverride ?? null,
            data.status || 'paid',
            data.notes || null,
          ]
        );
        return rows[0];
      });
    },

    async voidPayment(ctx, { paymentId, reason }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.memberships_payments
              SET status = 'voided',
                  notes = CASE
                    WHEN $3::text IS NOT NULL THEN COALESCE(notes || ' | ', '') || 'Anulado: ' || $3::text
                    ELSE notes
                  END
            WHERE id = $1 AND tenant_id = $2
            RETURNING id, status, notes, updated_at`,
          [paymentId, ctx.tenantId, reason || null]
        );
        return rows[0] || null;
      });
    },

    async listMachineReports(ctx, { branchId, status } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['tenant_id = $1'];
        const params = [ctx.tenantId];
        if (branchId) {
          params.push(branchId);
          conditions.push(`branch_id = $${params.length}`);
        }
        if (status) {
          params.push(status);
          conditions.push(`status = $${params.length}`);
        }
        const { rows } = await client.query(
          `SELECT id, tenant_id, branch_id, machine_key, machine_name, related_exercise_ids,
                  status, confirmations_count, description, resolved_at, created_at, updated_at
             FROM public.machine_reports
            WHERE ${conditions.join(' AND ')}
            ORDER BY confirmations_count DESC, updated_at DESC`,
          params
        );
        return rows;
      });
    },

    async createOrVoteMachineReport(ctx, { branchId, machineKey, machineName, description, relatedExerciseIds }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: existingRows } = await client.query(
          `SELECT id, status, confirmations_count, machine_key, machine_name
             FROM public.machine_reports
            WHERE tenant_id = $1 AND branch_id = $2 AND machine_key = $3
              AND status IN ('reported', 'in_repair')
            LIMIT 1`,
          [ctx.tenantId, branchId, machineKey]
        );

        if (existingRows.length > 0) {
          const existing = existingRows[0];
          const { rowCount } = await client.query(
            `INSERT INTO public.machine_report_votes (report_id, user_id, tenant_id)
             VALUES ($1, $2, $3)
             ON CONFLICT (report_id, user_id) DO NOTHING`,
            [existing.id, ctx.userId, ctx.tenantId]
          );

          let report = existing;
          if (rowCount > 0) {
            const { rows: updated } = await client.query(
              `UPDATE public.machine_reports
                  SET confirmations_count = confirmations_count + 1
                WHERE id = $1
                RETURNING id, tenant_id, branch_id, machine_key, machine_name, status, confirmations_count, description`,
              [existing.id]
            );
            report = updated[0];
          }
          return { action: 'confirmed_plus_one', voteAdded: rowCount > 0, report };
        }

        const { rows: createdRows } = await client.query(
          `INSERT INTO public.machine_reports
             (tenant_id, branch_id, first_reported_by_user_id, machine_key, machine_name,
              related_exercise_ids, status, confirmations_count, description)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'reported', 1, $7)
           RETURNING id, tenant_id, branch_id, machine_key, machine_name, status, confirmations_count, description`,
          [
            ctx.tenantId,
            branchId,
            ctx.userId,
            machineKey,
            machineName,
            JSON.stringify(relatedExerciseIds || []),
            description || null,
          ]
        );
        const created = createdRows[0];

        await client.query(
          `INSERT INTO public.machine_report_votes (report_id, user_id, tenant_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (report_id, user_id) DO NOTHING`,
          [created.id, ctx.userId, ctx.tenantId]
        );

        return { action: 'created', voteAdded: true, report: created };
      });
    },

    async findMachineReportById(ctx, reportId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, branch_id, machine_key, machine_name, status, confirmations_count
             FROM public.machine_reports
            WHERE id = $1 AND tenant_id = $2
            LIMIT 1`,
          [reportId, ctx.tenantId]
        );
        return rows[0] || null;
      });
    },

    async updateMachineReportStatus(ctx, { reportId, status }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.machine_reports
              SET status = $3,
                  updated_by_user_id = $4,
                  resolved_at = CASE WHEN $3 = 'operational' THEN now() ELSE NULL END
            WHERE id = $1 AND tenant_id = $2
            RETURNING id, tenant_id, branch_id, machine_key, machine_name, status, confirmations_count, resolved_at`,
          [reportId, ctx.tenantId, status, ctx.userId]
        );
        return rows[0] || null;
      });
    },

    async insertInboxMessage(ctx, sanitizedPayload) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.company_inbox
             (tenant_id, branch_id, sender_user_id, category, is_anonymous, subject, message, status, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'unread', $8)
           RETURNING id, tenant_id, branch_id, sender_user_id, category, is_anonymous, subject, message, status, created_at`,
          [
            ctx.tenantId,
            sanitizedPayload.branchId || null,
            sanitizedPayload.senderUserId, // estrictamente null si isAnonymous === true
            sanitizedPayload.category,
            sanitizedPayload.isAnonymous,
            sanitizedPayload.subject || null,
            sanitizedPayload.message,
            sanitizedPayload.createdAt,
          ]
        );
        return rows[0];
      });
    },

    async listAnonymousInbox(ctx, { branchId, status } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['tenant_id = $1', 'is_anonymous = true'];
        const params = [ctx.tenantId];
        if (branchId) {
          params.push(branchId);
          conditions.push(`branch_id = $${params.length}`);
        }
        if (status) {
          params.push(status);
          conditions.push(`status = $${params.length}`);
        }
        const { rows } = await client.query(
          `SELECT id, tenant_id, branch_id, category, is_anonymous, subject, message, status, created_at
             FROM public.company_inbox
            WHERE ${conditions.join(' AND ')}
            ORDER BY created_at DESC`,
          params
        );
        return rows;
      });
    },

    async listEvents(ctx, { branchId, activeOnly = false } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['tenant_id = $1', 'deleted_at IS NULL'];
        const params = [ctx.tenantId];
        if (branchId) {
          params.push(branchId);
          conditions.push(`(branch_id IS NULL OR branch_id = $${params.length})`);
        }
        if (activeOnly) {
          conditions.push('is_published = true');
          conditions.push('(ends_at IS NULL OR ends_at >= now())');
        }
        const { rows } = await client.query(
          `SELECT id, tenant_id, branch_id, title, description, event_type, starts_at, ends_at,
                  banner_storage_path, is_published, created_at
             FROM public.gym_events
            WHERE ${conditions.join(' AND ')}
            ORDER BY starts_at DESC`,
          params
        );
        return rows;
      });
    },

    async createEvent(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.gym_events
             (tenant_id, branch_id, created_by_user_id, title, description, event_type,
              starts_at, ends_at, banner_storage_path, is_published)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)
           RETURNING id, tenant_id, branch_id, title, description, event_type, starts_at, ends_at, is_published`,
          [
            ctx.tenantId,
            data.branchId || null,
            ctx.userId,
            data.title,
            data.description,
            data.eventType,
            data.startsAt,
            data.endsAt || null,
            data.bannerStoragePath || null,
          ]
        );
        return rows[0];
      });
    },

    async reassignPortfolio(ctx, { fromTrainerId, toTrainerId, clientProfileIds }) {
      return withTenantTransaction(ctx, async (client) => {
        const params = [ctx.tenantId, toTrainerId, fromTrainerId];
        let extra = '';
        if (Array.isArray(clientProfileIds) && clientProfileIds.length > 0) {
          params.push(clientProfileIds);
          extra = ` AND id = ANY($4::uuid[])`;
        }
        const { rows } = await client.query(
          `UPDATE public.client_profiles
              SET assigned_trainer_id = $2
            WHERE tenant_id = $1 AND assigned_trainer_id = $3 AND deleted_at IS NULL ${extra}
            RETURNING id`,
          params
        );
        return rows.map((r) => r.id);
      });
    },
  };
}

function createCompanyService({ repo = createPgCompanyRepository() } = {}) {
  const importPreviews = new Map();

  async function listBranches({ auth }) {
    const branches = await repo.listBranches(getTenantDbContext(auth));
    return {
      branches,
      isMultiBranch: branches.length > 1,
    };
  }

  async function createBranch({ auth, name, code, address, timezone, isPrimary }) {
    const normalizedCode =
      code ||
      name
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .slice(0, 20);
    return repo.createBranch(getTenantDbContext(auth), {
      name,
      code: normalizedCode,
      address,
      timezone,
      isPrimary,
    });
  }

  async function previewMembersImport({ auth, branchId, rows, csv }) {
    const rawRows = Array.isArray(rows) ? rows : parseCsvText(csv);
    if (rawRows.length === 0) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'No se encontraron filas válidas para importar.',
      });
    }

    const sanitizedRows = [];
    const invalidRows = [];
    let formulasNeutralizedCount = 0;

    rawRows.forEach((rawRow, idx) => {
      const { row, neutralizedCount } = sanitizeImportRow(rawRow);
      formulasNeutralizedCount += neutralizedCount;

      if (!row.fullName || !row.nationalId) {
        invalidRows.push({
          rowIndex: idx + 1,
          reason: 'fullName y nationalId (cédula) son obligatorios.',
          raw: row,
        });
      } else {
        sanitizedRows.push(row);
      }
    });

    const nationalIds = sanitizedRows.map((r) => r.nationalId);
    const existingSet = await repo.findExistingNationalIds(getTenantDbContext(auth), nationalIds);

    const classifiedRows = sanitizedRows.map((row) => ({
      ...row,
      action: existingSet.has(row.nationalId) ? 'update' : 'create',
    }));

    const toCreateCount = classifiedRows.filter((r) => r.action === 'create').length;
    const toUpdateCount = classifiedRows.filter((r) => r.action === 'update').length;
    const previewId = `imp_${crypto.randomUUID()}`;

    importPreviews.set(previewId, {
      tenantId: auth.tenantId,
      branchId: branchId || auth.branchId || null,
      rows: classifiedRows,
      formulasNeutralizedCount,
      createdAt: Date.now(),
    });

    return {
      previewId,
      toCreateCount,
      toUpdateCount,
      invalidRows,
      formulasNeutralizedCount,
      rows: classifiedRows,
      aiUsed: false,
    };
  }

  async function commitMembersImport({ auth, previewId, rows, csv, branchId }) {
    let targetRows;
    let targetBranchId = branchId || auth.branchId || null;
    let formulasNeutralizedCount = 0;

    if (previewId) {
      const cached = importPreviews.get(previewId);
      if (!cached || cached.tenantId !== auth.tenantId) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'Vista previa de importación no encontrada o expirada.',
        });
      }
      targetRows = cached.rows;
      targetBranchId = cached.branchId || targetBranchId;
      formulasNeutralizedCount = cached.formulasNeutralizedCount;
      importPreviews.delete(previewId);
    } else {
      const rawRows = Array.isArray(rows) ? rows : parseCsvText(csv);
      targetRows = [];
      for (const rawRow of rawRows) {
        const { row, neutralizedCount } = sanitizeImportRow(rawRow);
        formulasNeutralizedCount += neutralizedCount;
        if (row.fullName && row.nationalId) {
          targetRows.push(row);
        }
      }
    }

    if (!targetRows || targetRows.length === 0) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'No hay filas válidas para confirmar la importación.',
      });
    }

    const result = await repo.upsertMembersBatch(getTenantDbContext(auth), {
      branchId: targetBranchId,
      rows: targetRows,
    });

    return {
      ...result,
      formulasNeutralizedCount,
      aiUsed: false,
    };
  }

  async function listPayments({ auth, branchId, status, clientProfileId }) {
    const payments = await repo.listPayments(getTenantDbContext(auth), {
      branchId,
      status,
      clientProfileId,
    });
    return {
      payments,
      aiUsed: false,
      paymentsAiCostUsd: 0,
    };
  }

  async function createPayment({
    auth,
    clientProfileId,
    branchId,
    amount,
    currency,
    paymentMethod,
    periodStart,
    periodEnd,
    graceDaysOverride,
    referenceCode,
    notes,
    recordType = 'membership',
  }) {
    if (periodEnd < periodStart) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'periodEnd debe ser mayor o igual a periodStart.',
      });
    }

    const payment = await repo.createPayment(getTenantDbContext(auth), {
      clientProfileId,
      branchId: branchId || auth.branchId || null,
      amount,
      currency,
      paymentMethod,
      periodStart,
      periodEnd,
      graceDaysOverride,
      referenceCode,
      notes,
      recordType,
      status: recordType === 'day_pass' ? 'day_pass_authorized' : 'paid',
    });

    return {
      payment,
      aiUsed: false,
      paymentsAiCostUsd: 0,
    };
  }

  async function voidPayment({ auth, paymentId, reason }) {
    const updated = await repo.voidPayment(getTenantDbContext(auth), {
      paymentId,
      reason,
    });
    if (!updated) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Registro de pago no encontrado.',
      });
    }
    return updated;
  }

  async function listMachineReports({ auth, branchId, status }) {
    return repo.listMachineReports(getTenantDbContext(auth), { branchId, status });
  }

  async function createOrVoteMachineReport({
    auth,
    branchId,
    machineKey,
    machineName,
    description,
    relatedExerciseIds,
  }) {
    const resolvedBranchId = branchId || auth.branchId;
    if (!resolvedBranchId) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'branchId es obligatorio para reportar una máquina.',
      });
    }

    return repo.createOrVoteMachineReport(getTenantDbContext(auth), {
      branchId: resolvedBranchId,
      machineKey: machineKey.trim().toLowerCase(),
      machineName: machineName.trim(),
      description,
      relatedExerciseIds,
    });
  }

  async function updateMachineReportStatus({ auth, reportId, status }) {
    const ctx = getTenantDbContext(auth);
    const existing = await repo.findMachineReportById(ctx, reportId);
    if (!existing) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Reporte de máquina no encontrado.',
      });
    }

    const allowed = MACHINE_REPORT_TRANSITIONS[existing.status];
    if (existing.status !== status && (!allowed || !allowed.has(status))) {
      throw new ErrorAplicacion({
        statusCode: 409,
        codigo: ERROR_CODES.CONFLICTO_ESTADO,
        mensaje: `No se puede cambiar el estado de "${existing.status}" a "${status}".`,
      });
    }

    return repo.updateMachineReportStatus(ctx, { reportId, status });
  }

  /**
   * Buzón Empresa y Denuncias Anónimas.
   * Si isAnonymous === true (o category === 'anonymous_conduct_report'),
   * elimina irreversiblemente sender_user_id, IP y user-agent antes de persistir.
   */
  async function submitInboxMessage({ auth, branchId, category, isAnonymous, subject, message }) {
    const forceAnonymous = Boolean(isAnonymous) || category === 'anonymous_conduct_report';

    const sanitizedPayload = {
      branchId: forceAnonymous ? null : branchId || auth.branchId || null,
      senderUserId: forceAnonymous ? null : auth.userId,
      category,
      isAnonymous: forceAnonymous,
      subject: subject || null,
      message,
      createdAt: forceAnonymous ? truncateTimestampToHour(new Date()) : new Date().toISOString(),
    };

    const created = await repo.insertInboxMessage(getTenantDbContext(auth), sanitizedPayload);

    return {
      id: created.id,
      category: created.category,
      isAnonymous: Boolean(created.is_anonymous),
      status: created.status,
      routedTo: forceAnonymous ? 'company_admin_only' : 'company_inbox',
      createdAt: created.created_at,
    };
  }

  async function listAnonymousInbox({ auth, branchId, status }) {
    const rows = await repo.listAnonymousInbox(getTenantDbContext(auth), { branchId, status });
    // Lista blanca estricta: jamás devuelve sender_user_id, IP ni user-agent.
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id || row.tenantId,
      branchId: row.branch_id ?? null,
      category: row.category,
      isAnonymous: true,
      subject: row.subject || null,
      message: row.message,
      status: row.status,
      createdAt: row.created_at || row.createdAt,
    }));
  }

  async function listEvents({ auth, branchId, activeOnly }) {
    return repo.listEvents(getTenantDbContext(auth), { branchId, activeOnly });
  }

  async function createEvent({
    auth,
    branchId,
    title,
    description,
    eventType,
    startsAt,
    endsAt,
    bannerStoragePath,
  }) {
    if (endsAt && new Date(endsAt).getTime() < new Date(startsAt).getTime()) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'endsAt debe ser mayor o igual a startsAt.',
      });
    }

    return repo.createEvent(getTenantDbContext(auth), {
      branchId: branchId || null,
      title,
      description,
      eventType,
      startsAt,
      endsAt,
      bannerStoragePath,
    });
  }

  async function reassignStaffPortfolio({
    auth,
    fromTrainerId,
    toTrainerId,
    mode,
    clientProfileIds,
    endsAt,
  }) {
    if (fromTrainerId === toTrainerId) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'El entrenador origen y destino deben ser distintos.',
      });
    }
    if (mode === 'temporary' && !endsAt) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'Las reasignaciones temporales requieren fecha endsAt.',
      });
    }

    const reassignedIds = await repo.reassignPortfolio(getTenantDbContext(auth), {
      fromTrainerId,
      toTrainerId,
      clientProfileIds,
    });

    return {
      reassignedCount: reassignedIds.length,
      reassignedClientProfileIds: reassignedIds,
      fromTrainerId,
      toTrainerId,
      mode,
      endsAt: mode === 'temporary' ? endsAt : null,
      privateNotesTransferred: false,
    };
  }

  return {
    listBranches,
    createBranch,
    previewMembersImport,
    commitMembersImport,
    listPayments,
    createPayment,
    voidPayment,
    listMachineReports,
    createOrVoteMachineReport,
    updateMachineReportStatus,
    submitInboxMessage,
    listAnonymousInbox,
    listEvents,
    createEvent,
    reassignStaffPortfolio,
  };
}

const defaultCompanyService = createCompanyService();

module.exports = {
  sanitizeCsvCell,
  parseCsvText,
  createPgCompanyRepository,
  createCompanyService,
  defaultCompanyService,
};
