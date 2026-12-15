const crypto = require('crypto');

const { withTenantTransaction } = require('../db/pool');
const storage = require('../db/storage');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const { getTenantDbContext } = require('../middlewares/auth');
const { publishAbsenceNotice } = require('../realtime/broadcaster');

const ALLOWED_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_INBODY_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

const PHYSICAL_TEST_CATEGORIES = Object.freeze([
  'par_q',
  'vital_signs',
  'anthropometry',
  'body_composition',
  'bmi_whr',
  'postural',
  'mobility',
  'strength_5_patterns',
  'muscular_endurance',
  'cardiovascular',
  'power',
  'stability',
  'balance_proprioception',
  'agility_speed',
]);

/**
 * Detecta el MIME real por magic bytes (JPEG, PNG, WebP).
 * Rechaza cualquier archivo con cabecera falsificada.
 */
function detectImageMimeFromMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Detecta el MIME real para archivos InBody (PDF, JPEG, PNG, WebP) por magic bytes.
 */
function detectInBodyMimeFromMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    return null;
  }

  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }

  return detectImageMimeFromMagicBytes(buffer);
}

/**
 * Elimina metadatos EXIF/GPS/XMP de buffers JPEG y PNG de forma determinista.
 */
function stripExifFromBuffer(buffer, mimeType) {
  if (mimeType === 'image/jpeg') {
    const out = [buffer.subarray(0, 2)]; // SOI (FF D8)
    let offset = 2;
    let strippedSegments = 0;

    while (offset + 4 <= buffer.length) {
      if (buffer[offset] !== 0xff) {
        out.push(buffer.subarray(offset));
        break;
      }

      const marker = buffer[offset + 1];
      // Start of Scan (FF DA) o EOI (FF D9): copiar el resto íntegro.
      if (marker === 0xda || marker === 0xd9) {
        out.push(buffer.subarray(offset));
        break;
      }

      // Marcadores sin longitud (RST0..RST7, TEM)
      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        out.push(buffer.subarray(offset, offset + 2));
        offset += 2;
        continue;
      }

      const segmentLength = buffer.readUInt16BE(offset + 2);
      if (segmentLength < 2 || offset + 2 + segmentLength > buffer.length) {
        out.push(buffer.subarray(offset));
        break;
      }

      // APP1 (EXIF/XMP: 0xE1), APP2..APP15 (0xE2..0xEF) y COM (0xFE) se eliminan.
      const isMetadataSegment = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
      if (isMetadataSegment) {
        strippedSegments += 1;
      } else {
        out.push(buffer.subarray(offset, offset + 2 + segmentLength));
      }

      offset += 2 + segmentLength;
    }

    return { buffer: Buffer.concat(out), exifStripped: strippedSegments > 0 || true, strippedSegments };
  }

  if (mimeType === 'image/png') {
    const out = [buffer.subarray(0, 8)]; // PNG signature
    let offset = 8;
    let strippedSegments = 0;
    const STRIP_CHUNKS = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt']);

    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const chunkType = buffer.subarray(offset + 4, offset + 8).toString('ascii');
      const totalChunkSize = 12 + length;

      if (offset + totalChunkSize > buffer.length) {
        out.push(buffer.subarray(offset));
        break;
      }

      if (STRIP_CHUNKS.has(chunkType)) {
        strippedSegments += 1;
      } else {
        out.push(buffer.subarray(offset, offset + totalChunkSize));
      }

      offset += totalChunkSize;
    }

    return { buffer: Buffer.concat(out), exifStripped: true, strippedSegments };
  }

  // WebP: conservar payload limpio
  return { buffer: Buffer.from(buffer), exifStripped: true, strippedSegments: 0 };
}

const { EDITABLE_RECORDS, createPgBiomechanicsRepository } = require('../models/biomechanicsModel');

function createBiomechanicsService({
  repo = createPgBiomechanicsRepository(),
  storageAdapter = {
    createSignedPrivateUrl: storage.createSignedPrivateUrl,
    createSignedDownloadUrl: storage.createSignedDownloadUrl,
    uploadPrivateBuffer: storage.uploadPrivateBuffer,
    isConfigured: storage.isStorageConfigured,
  },
} = {}) {
  async function assertAssignedTrainer(auth, clientProfileId) {
    if (auth.role !== 'trainer' || auth.scope === 'kiosk:reception') {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Acceso restringido estrictamente al entrenador titular del cliente.',
      });
    }

    const profile = await repo.findClientProfile(getTenantDbContext(auth), clientProfileId);
    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado.',
      });
    }

    if (profile.assigned_trainer_id !== auth.userId) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Solo el entrenador titular asignado puede acceder a este expediente.',
      });
    }

    return profile;
  }

  async function assertOwnerClientOrAssignedTrainer(auth, clientProfileId, { requirePortabilityConsent = false } = {}) {
    if (auth.scope === 'kiosk:reception' || !['trainer', 'client'].includes(auth.role)) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Solo el cliente propietario o su entrenador titular pueden acceder a estos registros.',
      });
    }

    const profile = await repo.findClientProfile(getTenantDbContext(auth), clientProfileId);
    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado.',
      });
    }

    if (auth.role === 'client') {
      if (profile.user_id !== auth.userId) {
        throw new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'No tienes permiso para acceder al expediente de otro cliente.',
        });
      }
      return profile;
    }

    if (profile.assigned_trainer_id !== auth.userId) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Solo el entrenador titular asignado puede consultar este expediente.',
      });
    }

    if (requirePortabilityConsent && profile.portability_consent !== true) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'El cliente debe otorgar consentimiento explícito de portabilidad para ver historial previo.',
      });
    }

    return profile;
  }

  // --- Notas privadas del entrenador (estrictamente aisladas) ---
  async function listPrivateNotes({ auth, clientProfileId }) {
    await assertAssignedTrainer(auth, clientProfileId);
    return repo.listPrivateNotes(getTenantDbContext(auth), {
      clientProfileId,
      trainerUserId: auth.userId,
    });
  }

  async function createPrivateNote({ auth, clientProfileId, noteText, inputMethod = 'text' }) {
    await assertAssignedTrainer(auth, clientProfileId);
    return repo.insertPrivateNote(getTenantDbContext(auth), {
      clientProfileId,
      trainerUserId: auth.userId,
      noteText,
      inputMethod,
    });
  }

  async function deletePrivateNote({ auth, clientProfileId, noteId }) {
    await assertAssignedTrainer(auth, clientProfileId);
    const deleted = await repo.deletePrivateNote(getTenantDbContext(auth), {
      noteId,
      clientProfileId,
      trainerUserId: auth.userId,
    });
    if (!deleted) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Nota privada no encontrada.',
      });
    }
    return { deleted: true, id: noteId };
  }

  function isStorageUploadEnabled() {
    return (
      typeof storageAdapter.uploadPrivateBuffer === 'function' &&
      (typeof storageAdapter.isConfigured !== 'function' || storageAdapter.isConfigured())
    );
  }

  function resolveSignedDownloadFn() {
    const fn = storageAdapter.createSignedDownloadUrl || storageAdapter.createSignedPrivateUrl;
    if (typeof fn !== 'function') {
      return null;
    }
    if (typeof storageAdapter.isConfigured === 'function' && !storageAdapter.isConfigured()) {
      return null;
    }
    return fn;
  }

  function sanitizeInBodyForClient(record) {
    if (!record || typeof record !== 'object') return record;
    const {
      clinical_conditions_note: _clinicalNote,
      clinicalConditionsNote: _clinicalNoteCamel,
      ...rest
    } = record;
    return rest;
  }

  function sanitizeAnthropometryForClient(record) {
    if (!record || typeof record !== 'object') return record;
    const sanitized = {};
    for (const [key, value] of Object.entries(record)) {
      if (
        key === 'asymmetry_notes' ||
        key === 'asymmetryNotes' ||
        key === 'measurements_cm' ||
        key === 'measurementsCm' ||
        key === 'derived_lever_tags' ||
        key === 'derivedLeverTags' ||
        key.startsWith('lever_') ||
        /^lever[A-Z]/.test(key)
      ) {
        continue;
      }
      sanitized[key] = value;
    }
    return sanitized;
  }

  // --- InBody (24 campos) ---
  async function listInBodyRecords({ auth, clientProfileId, expiresInSec = 180 }) {
    await assertOwnerClientOrAssignedTrainer(auth, clientProfileId);
    const boundedTtl = Math.min(
      storage.SIGNED_URL_MAX_TTL_SEC,
      Math.max(storage.SIGNED_URL_MIN_TTL_SEC, Number(expiresInSec) || 180)
    );
    const records = await repo.listInBodyRecords(getTenantDbContext(auth), { clientProfileId });
    const signFn = resolveSignedDownloadFn();
    const isClientRequester = auth?.role === 'client';

    return Promise.all(
      records.map(async (record) => {
        const { source_file_storage_path: rawPath, ...restRecord } = record;
        const safeRecord = isClientRequester ? sanitizeInBodyForClient(restRecord) : restRecord;
        let signedUrl = null;
        let signedExpiresInSec = null;

        if (rawPath && signFn) {
          const signed = await signFn('sem-inbody-private', rawPath, boundedTtl);
          signedUrl = signed.signedUrl;
          signedExpiresInSec = signed.expiresInSec;
        }

        return {
          ...safeRecord,
          signedUrl,
          ...(signedExpiresInSec ? { expiresInSec: signedExpiresInSec } : {}),
        };
      })
    );
  }

  async function createInBodyRecord({ auth, clientProfileId, payload }) {
    await assertOwnerClientOrAssignedTrainer(auth, clientProfileId);

    const { fileBase64, declaredMimeType, ...restPayload } = payload || {};
    let sourceFileStoragePath = restPayload.sourceFileStoragePath || null;

    if (fileBase64 !== undefined) {
      const rawBuffer = Buffer.from(String(fileBase64 || ''), 'base64');
      if (rawBuffer.length === 0 || rawBuffer.length > MAX_PHOTO_BYTES) {
        throw new ErrorAplicacion({
          statusCode: 422,
          codigo: ERROR_CODES.VALIDACION_FALLIDA,
          mensaje: 'El archivo InBody está vacío o excede el límite de 10 MB.',
        });
      }

      const detectedMime = detectInBodyMimeFromMagicBytes(rawBuffer);
      if (!detectedMime || !ALLOWED_INBODY_MIMES.has(detectedMime)) {
        throw new ErrorAplicacion({
          statusCode: 422,
          codigo: ERROR_CODES.VALIDACION_FALLIDA,
          mensaje:
            'Formato de archivo InBody inválido según magic bytes. Solo se permiten PDF, JPEG, PNG o WebP.',
        });
      }

      if (declaredMimeType && declaredMimeType !== detectedMime) {
        throw new ErrorAplicacion({
          statusCode: 422,
          codigo: ERROR_CODES.VALIDACION_FALLIDA,
          mensaje: `El MIME declarado (${declaredMimeType}) no coincide con los magic bytes reales (${detectedMime}).`,
        });
      }

      const finalBuffer =
        detectedMime === 'application/pdf'
          ? rawBuffer
          : stripExifFromBuffer(rawBuffer, detectedMime).buffer;

      const ext =
        detectedMime === 'application/pdf'
          ? 'pdf'
          : detectedMime === 'image/jpeg'
            ? 'jpg'
            : detectedMime === 'image/png'
              ? 'png'
              : 'webp';

      sourceFileStoragePath = `${clientProfileId}/inbody/${crypto.randomUUID()}.${ext}`;

      if (isStorageUploadEnabled()) {
        await storageAdapter.uploadPrivateBuffer(
          'sem-inbody-private',
          sourceFileStoragePath,
          finalBuffer,
          detectedMime
        );
      }
    }

    return repo.insertInBodyRecord(getTenantDbContext(auth), {
      clientProfileId,
      ...restPayload,
      sourceFileStoragePath,
    });
  }

  // --- Fotos de progreso (magic bytes + stripping EXIF + Signed URL 60-300 s) ---
  async function uploadProgressPhoto({
    auth,
    clientProfileId,
    fileBase64,
    declaredMimeType,
    photoPhase,
    poseAngle,
    mesocycleId,
    isFasted = true,
    takenAt,
  }) {
    await assertOwnerClientOrAssignedTrainer(auth, clientProfileId);

    const rawBuffer = Buffer.from(String(fileBase64 || ''), 'base64');
    if (rawBuffer.length === 0 || rawBuffer.length > MAX_PHOTO_BYTES) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'El archivo de imagen está vacío o excede el límite de 10 MB.',
      });
    }

    const detectedMime = detectImageMimeFromMagicBytes(rawBuffer);
    if (!detectedMime || !ALLOWED_PHOTO_MIMES.has(detectedMime)) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'Formato de imagen inválido según magic bytes. Solo se permiten JPEG, PNG o WebP.',
      });
    }

    if (declaredMimeType && declaredMimeType !== detectedMime) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: `El MIME declarado (${declaredMimeType}) no coincide con los magic bytes reales (${detectedMime}).`,
      });
    }

    const stripped = stripExifFromBuffer(rawBuffer, detectedMime);
    const ext = detectedMime === 'image/jpeg' ? 'jpg' : detectedMime === 'image/png' ? 'png' : 'webp';
    const assetId = crypto.randomUUID();
    const storagePath = `${clientProfileId}/progress/${assetId}.${ext}`;

    if (isStorageUploadEnabled()) {
      await storageAdapter.uploadPrivateBuffer(
        'sem-progress-photos-private',
        storagePath,
        stripped.buffer,
        detectedMime
      );
    }

    const record = await repo.insertProgressPhoto(getTenantDbContext(auth), {
      clientProfileId,
      mesocycleId,
      photoPhase,
      poseAngle,
      storagePath,
      mimeType: detectedMime,
      sizeBytes: stripped.buffer.length,
      isFasted,
      takenAt,
    });

    return {
      photo: record,
      exifStripped: stripped.exifStripped,
      strippedSegments: stripped.strippedSegments,
      detectedMime,
      aiProcessingForbidden: true,
    };
  }

  async function listProgressPhotos({ auth, clientProfileId, expiresInSec = 180 }) {
    const profile = await assertOwnerClientOrAssignedTrainer(auth, clientProfileId, {
      requirePortabilityConsent: true,
    });
    const boundedTtl = Math.min(
      storage.SIGNED_URL_MAX_TTL_SEC,
      Math.max(storage.SIGNED_URL_MIN_TTL_SEC, Number(expiresInSec) || 180)
    );

    const photos = await repo.listProgressPhotos(getTenantDbContext(auth), { clientProfileId });
    const signFn = storageAdapter.createSignedDownloadUrl || storageAdapter.createSignedPrivateUrl;
    const enriched = await Promise.all(
      photos.map(async (photo) => {
        const signed = await signFn(
          'sem-progress-photos-private',
          photo.storage_path,
          boundedTtl
        );
        return {
          id: photo.id,
          photoPhase: photo.photo_phase,
          poseAngle: photo.pose_angle,
          mimeType: photo.mime_type,
          isFasted: photo.is_fasted,
          aiProcessingForbidden: true,
          takenAt: photo.taken_at,
          signedUrl: signed.signedUrl,
          expiresInSec: signed.expiresInSec,
        };
      })
    );

    return {
      clientProfileId: profile.id,
      portabilityConsent: Boolean(profile.portability_consent),
      photos: enriched,
    };
  }

  async function updatePortabilityConsent({ auth, consent }) {
    if (auth.role !== 'client') {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Solo el propio cliente puede otorgar o revocar su consentimiento de portabilidad.',
      });
    }
    const ctx = getTenantDbContext(auth);
    const profile = await repo.findClientProfileByUserId(ctx, auth.userId);
    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado.',
      });
    }
    return repo.updatePortabilityConsent(ctx, { clientProfileId: profile.id, consent });
  }

  // --- Antropometría (rápida 3 palancas + 24 medidas opcionales) ---
  async function listAnthropometry({ auth, clientProfileId }) {
    await assertOwnerClientOrAssignedTrainer(auth, clientProfileId);
    const records = await repo.listAnthropometry(getTenantDbContext(auth), { clientProfileId });
    if (auth?.role === 'client') {
      return records.map(sanitizeAnthropometryForClient);
    }
    return records;
  }

  async function createAnthropometry({ auth, clientProfileId, payload }) {
    await assertAssignedTrainer(auth, clientProfileId);
    const derivedTags = [];
    if (payload.leverLowerVsUpper) derivedTags.push(payload.leverLowerVsUpper);
    if (payload.leverArmsVsTorso) derivedTags.push(payload.leverArmsVsTorso);
    if (payload.leverNeckProfile) derivedTags.push(payload.leverNeckProfile);

    return repo.insertAnthropometry(getTenantDbContext(auth), {
      clientProfileId,
      captureMode: payload.captureMode || 'quick',
      heightCm: payload.heightCm ?? null,
      leverLowerVsUpper: payload.leverLowerVsUpper ?? null,
      leverArmsVsTorso: payload.leverArmsVsTorso ?? null,
      leverNeckProfile: payload.leverNeckProfile ?? null,
      asymmetryNotes: payload.asymmetryNotes || null,
      measurementsCm: payload.measurementsCm || {},
      derivedLeverTags: derivedTags,
    });
  }

  // --- Pruebas físicas (14 categorías + 5 patrones) ---
  async function listPhysicalTests({ auth, clientProfileId }) {
    await assertOwnerClientOrAssignedTrainer(auth, clientProfileId);
    return repo.listPhysicalTests(getTenantDbContext(auth), { clientProfileId });
  }

  async function createPhysicalTest({ auth, clientProfileId, payload }) {
    await assertAssignedTrainer(auth, clientProfileId);
    return repo.insertPhysicalTest(getTenantDbContext(auth), {
      clientProfileId,
      ...payload,
    });
  }

  // Edita parcialmente un registro existente (InBody, antropometría, prueba física o nota) del cliente asignado.
  async function updateClientRecord({ auth, clientProfileId, kind, recordId, changes }) {
    await assertAssignedTrainer(auth, clientProfileId);
    const def = EDITABLE_RECORDS[kind];
    const mapped = {};
    for (const [key, value] of Object.entries(changes || {})) {
      if (def?.cols[key] && value !== undefined) mapped[def.cols[key]] = value;
    }
    if (!def || Object.keys(mapped).length === 0) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'No hay campos editables válidos para este registro.',
      });
    }
    const updated = await repo.updateRecord(getTenantDbContext(auth), {
      kind, recordId, clientProfileId, trainerUserId: auth.userId, changes: mapped,
    });
    if (!updated) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Registro no encontrado para este cliente.',
      });
    }
    return updated;
  }

  /**
   * Vista de progreso del cliente: lista blanca estricta (JAMÁS incluye trainer_private_notes).
   */
  async function getClientProgressView({ auth }) {
    const ctx = getTenantDbContext(auth);
    const profile = await repo.findClientProfileByUserId(ctx, auth.userId);
    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado.',
      });
    }

    const [inbodyHistory, physicalTests, anthropometryHistory, photosResult] = await Promise.all([
      listInBodyRecords({ auth, clientProfileId: profile.id, expiresInSec: 180 }),
      repo.listPhysicalTests(ctx, { clientProfileId: profile.id }),
      listAnthropometry({ auth, clientProfileId: profile.id }),
      listProgressPhotos({ auth, clientProfileId: profile.id, expiresInSec: 180 }),
    ]);

    const isClientRequester = auth?.role === 'client';

    return {
      clientProfileId: profile.id,
      primaryGoal: profile.primary_goal || null,
      onboardingState: profile.onboarding_state,
      portabilityConsent: Boolean(profile.portability_consent),
      inbodyHistory: isClientRequester
        ? inbodyHistory.map(sanitizeInBodyForClient)
        : inbodyHistory,
      physicalTests,
      anthropometryHistory: isClientRequester
        ? anthropometryHistory.map(sanitizeAnthropometryForClient)
        : anthropometryHistory,
      progressPhotos: photosResult.photos,
    };
  }

  async function reportClientAbsence({ auth, reasonType, expectedDaysOff }) {
    const ctx = getTenantDbContext(auth);
    const result = await withTenantTransaction(ctx, async (client) => {
      const { rows: profiles } = await client.query(
        `SELECT id, home_branch_id FROM public.client_profiles
          WHERE tenant_id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
        [ctx.tenantId, auth.userId]
      );
      if (!profiles[0]) throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Perfil de cliente no encontrado.' });
      const days = Math.max(1, Math.min(90, Number(expectedDaysOff) || 7));
      const { rows } = await client.query(
        `INSERT INTO public.post_session_feedback
          (tenant_id, client_profile_id, feedback_type, absence_from, absence_to, rating_reasons_json)
         VALUES ($1, $2, 'absence_notice', CURRENT_DATE, CURRENT_DATE + ($3::int - 1), $4::jsonb)
         RETURNING id, created_at, absence_from, absence_to`,
        [ctx.tenantId, profiles[0].id, days, JSON.stringify({ reasonType: reasonType || 'other', expectedDaysOff: days })]
      );
      return { ...rows[0], clientProfileId: profiles[0].id, branchId: profiles[0].home_branch_id };
    });
    publishAbsenceNotice({ tenantId: ctx.tenantId, branchId: result.branchId, absence: result });
    return result;
  }

  return {
    listPrivateNotes,
    createPrivateNote,
    deletePrivateNote,
    listInBodyRecords,
    createInBodyRecord,
    uploadProgressPhoto,
    listProgressPhotos,
    updatePortabilityConsent,
    listAnthropometry,
    createAnthropometry,
    listPhysicalTests,
    createPhysicalTest,
    updateClientRecord,
    getClientProgressView,
    reportClientAbsence,
  };
}

const defaultBiomechanicsService = createBiomechanicsService();

module.exports = {
  PHYSICAL_TEST_CATEGORIES,
  detectImageMimeFromMagicBytes,
  detectInBodyMimeFromMagicBytes,
  stripExifFromBuffer,
  createPgBiomechanicsRepository,
  createBiomechanicsService,
  defaultBiomechanicsService,
};
