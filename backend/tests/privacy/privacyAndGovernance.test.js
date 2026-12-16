const crypto = require('crypto');
const request = require('supertest');

const { createApp } = require('../../src/app');
const {
  createBiomechanicsService,
  detectImageMimeFromMagicBytes,
  stripExifFromBuffer,
} = require('../../src/services/biomechanicsService');
const { createRoutineService } = require('../../src/services/routineService');
const { signAccessToken, signKioskToken } = require('../../src/middlewares/auth');
const { ERROR_CODES } = require('../../src/utils/errors');

const IDS = {
  tenantId: 'f1111111-1111-4111-8111-111111111111',
  branchId: 'f2222222-2222-4222-8222-222222222222',
  trainerOwner: 'f3333333-3333-4333-8333-333333333333',
  trainerOther: 'f4444444-4444-4444-8444-444444444444',
  companyAdmin: 'f5555555-5555-4555-8555-555555555555',
  superAdmin: 'f6666666-6666-4666-8666-666666666666',
  clientUser: 'f7777777-7777-4777-8777-777777777777',
  clientProfile: 'f8888888-8888-4888-8888-888888888888',
  exSafe1: 'a1000000-0000-4000-8000-000000000001',
  exSafe2: 'a1000000-0000-4000-8000-000000000002',
  exBlocked: 'a1000000-0000-4000-8000-000000000003',
};

function createFakeJpegWithExif() {
  const soi = Buffer.from([0xff, 0xd8]);
  // APP1 EXIF segment: FF E1 + length(12) + "Exif\0\0GPS!"
  const exifPayload = Buffer.from('Exif\0\0GPS!', 'ascii');
  const app1Header = Buffer.from([0xff, 0xe1, 0x00, exifPayload.length + 2]);
  const sosAndData = Buffer.from([0xff, 0xda, 0x00, 0x04, 0x01, 0x02, 0xff, 0xd9]);
  return Buffer.concat([soi, app1Header, exifPayload, sosAndData]);
}

describe('Fase 4 — Suites A (IA-01..05) y B (PRIV-01..05): Privacidad, Expediente y Gobernanza IA', () => {
  let app;
  let trainerOwnerToken;
  let trainerOtherToken;
  let clientToken;
  let adminToken;
  let superAdminToken;
  let kioskToken;
  let aiUsageLogs;
  let profileState;
  let mesocyclesStore;

  let storageAdapter;
  let uploadedBuffers;
  let secondClientToken;
  let secondClientProfile;

  beforeEach(() => {
    aiUsageLogs = [];
    mesocyclesStore = new Map();
    uploadedBuffers = [];
    const notesStore = [];
    const inbodyStore = [];
    const photosStore = [];
    const anthroStore = [];
    const testsStore = [];
    const privateExercises = [];
    const animRequests = [];

    profileState = {
      id: IDS.clientProfile,
      tenant_id: IDS.tenantId,
      user_id: IDS.clientUser,
      assigned_trainer_id: IDS.trainerOwner,
      primary_goal: 'Hipertrofia segura',
      onboarding_state: 'day_zero',
      medical_flags_json: { herniated_disc: true },
      blocked_patterns_json: [],
      portability_consent: false,
      last_attendance_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    };

    secondClientProfile = {
      id: 'f9999999-9999-4999-8999-999999999999',
      tenant_id: IDS.tenantId,
      user_id: 'faaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      assigned_trainer_id: IDS.trainerOwner,
      primary_goal: 'Resistencia',
      onboarding_state: 'active',
      medical_flags_json: {},
      blocked_patterns_json: [],
      portability_consent: false,
      last_attendance_at: new Date().toISOString(),
    };

    const catalog = [
      {
        id: IDS.exSafe1,
        scope: 'global',
        name_es: 'Prensa de piernas',
        name_en: 'Leg Press',
        primary_muscle_group: 'quads',
        movement_pattern: 'knee_dominant',
        equipment_type: 'machine',
        contraindications_json: [],
        default_alternative_exercise_id: IDS.exSafe2,
        is_active: true,
      },
      {
        id: IDS.exSafe2,
        scope: 'global',
        name_es: 'Sentadilla Goblet',
        name_en: 'Goblet Squat',
        primary_muscle_group: 'quads',
        movement_pattern: 'knee_dominant',
        equipment_type: 'dumbbell',
        contraindications_json: [],
        is_active: true,
      },
      {
        id: IDS.exBlocked,
        scope: 'global',
        name_es: 'Peso Muerto Convencional Pesado',
        name_en: 'Heavy Conventional Deadlift',
        primary_muscle_group: 'hamstrings',
        movement_pattern: 'hip_hinge',
        equipment_type: 'barbell',
        contraindications_json: ['herniated_disc'],
        is_active: true,
      },
    ];

    const bioRepo = {
      async findClientProfile(_ctx, id) {
        if (id === IDS.clientProfile) return profileState;
        if (id === secondClientProfile.id) return secondClientProfile;
        return null;
      },
      async findClientProfileByUserId(_ctx, userId) {
        if (userId === IDS.clientUser) return profileState;
        if (userId === secondClientProfile.user_id) return secondClientProfile;
        return null;
      },
      async updatePortabilityConsent(_ctx, { consent }) {
        profileState.portability_consent = Boolean(consent);
        return { id: profileState.id, portability_consent: profileState.portability_consent };
      },
      async listPrivateNotes(_ctx, { clientProfileId, trainerUserId }) {
        return notesStore.filter(
          (n) => n.client_profile_id === clientProfileId && n.trainer_user_id === trainerUserId && !n.deleted_at
        );
      },
      async insertPrivateNote(_ctx, { clientProfileId, trainerUserId, noteText, inputMethod }) {
        const note = {
          id: crypto.randomUUID(),
          client_profile_id: clientProfileId,
          trainer_user_id: trainerUserId,
          note_text: noteText,
          input_method: inputMethod,
          ai_excluded: true,
          deleted_at: null,
        };
        notesStore.push(note);
        return note;
      },
      async deletePrivateNote(_ctx, { noteId, trainerUserId }) {
        const n = notesStore.find((item) => item.id === noteId && item.trainer_user_id === trainerUserId);
        if (!n) return null;
        n.deleted_at = new Date().toISOString();
        return n;
      },
      async listInBodyRecords() {
        return inbodyStore;
      },
      async insertInBodyRecord(_ctx, data) {
        const rec = {
          id: crypto.randomUUID(),
          ...data,
          clinical_conditions_note: data.clinicalConditionsNote || null,
          source_file_storage_path: data.sourceFileStoragePath || null,
        };
        inbodyStore.push(rec);
        return rec;
      },
      async listProgressPhotos() {
        return photosStore;
      },
      async insertProgressPhoto(_ctx, data) {
        const rec = {
          id: crypto.randomUUID(),
          photo_phase: data.photoPhase,
          pose_angle: data.poseAngle,
          storage_path: data.storagePath,
          mime_type: data.mimeType,
          size_bytes: data.sizeBytes,
          is_fasted: data.isFasted,
          ai_processing_forbidden: true,
          taken_at: new Date().toISOString(),
        };
        photosStore.push(rec);
        return rec;
      },
      async listAnthropometry() {
        return anthroStore;
      },
      async insertAnthropometry(_ctx, data) {
        const rec = {
          id: crypto.randomUUID(),
          ...data,
          asymmetry_notes: data.asymmetryNotes || null,
          measurements_cm: data.measurementsCm || {},
          derived_lever_tags: data.derivedLeverTags || [],
        };
        anthroStore.push(rec);
        return rec;
      },
      async listPhysicalTests() {
        return testsStore;
      },
      async insertPhysicalTest(_ctx, data) {
        const rec = { id: crypto.randomUUID(), ...data };
        testsStore.push(rec);
        return rec;
      },
    };

    storageAdapter = {
      async uploadPrivateBuffer(bucket, objectPath, buffer, contentType) {
        uploadedBuffers.push({ bucket, objectPath, buffer, contentType });
        return { bucket, path: objectPath };
      },
      async createSignedPrivateUrl(bucket, objectPath, expiresInSec) {
        return {
          bucket,
          path: objectPath,
          signedUrl: `https://storage.sem.test/signed/${bucket}/${objectPath}?ttl=${expiresInSec}`,
          expiresInSec,
        };
      },
    };

    const routineRepo = {
      async listExercises() {
        return [...catalog, ...privateExercises];
      },
      async insertPrivateExercise(_ctx, data) {
        const ex = { id: crypto.randomUUID(), scope: 'trainer_private', ...data };
        privateExercises.push(ex);
        return ex;
      },
      async insertAnimationRequest(_ctx, data) {
        const reqItem = { id: crypto.randomUUID(), status: 'pending', ...data };
        animRequests.push(reqItem);
        return reqItem;
      },
      async findClientProfile(_ctx, id) {
        if (id === IDS.clientProfile) return profileState;
        if (id === secondClientProfile.id) return secondClientProfile;
        return null;
      },
      async findClientProfileByUserId(_ctx, userId) {
        if (userId === IDS.clientUser) return profileState;
        if (userId === secondClientProfile.user_id) return secondClientProfile;
        return null;
      },
      async findLatestAnthropometry() {
        return { lever_lower_vs_upper: null, lever_arms_vs_torso: null, lever_neck_profile: null };
      },
      async createMesocycleHierarchy(_ctx, data) {
        const id = crypto.randomUUID();
        const meso = {
          id,
          tenant_id: IDS.tenantId,
          client_profile_id: data.clientProfileId,
          trainer_user_id: IDS.trainerOwner,
          title: data.title,
          approval_status: data.approvalStatus,
          duration_weeks: data.durationWeeks,
          weeks: data.weeks,
        };
        mesocyclesStore.set(id, meso);
        return meso;
      },
      async findMesocycleById(_ctx, id) {
        return mesocyclesStore.get(id) || null;
      },
      async approveMesocycle(_ctx, { mesocycleId }) {
        const m = mesocyclesStore.get(mesocycleId);
        if (!m) return null;
        m.approval_status = 'approved_by_trainer';
        profileState.onboarding_state = 'active';
        return m;
      },
      async findApprovedActiveMesocycleForClient() {
        for (const m of mesocyclesStore.values()) {
          if (m.approval_status === 'approved_by_trainer') return m;
        }
        return null;
      },
      async listDayExercises() {
        return [
          {
            id: crypto.randomUUID(),
            exercise_id: IDS.exSafe1,
            sets_count: 4,
            target_reps: '10',
            target_weight_kg: 100,
          },
        ];
      },
      async logAiUsage(_ctx, entry) {
        aiUsageLogs.push(entry);
        return entry;
      },
    };

    const biomechanicsService = createBiomechanicsService({ repo: bioRepo, storageAdapter });
    const routineService = createRoutineService({ repo: routineRepo });
    app = createApp(undefined, { biomechanicsService, routineService });

    trainerOwnerToken = signAccessToken({
      sub: IDS.trainerOwner,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'trainer',
    }).token;

    trainerOtherToken = signAccessToken({
      sub: IDS.trainerOther,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'trainer',
    }).token;

    clientToken = signAccessToken({
      sub: IDS.clientUser,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'client',
    }).token;

    secondClientToken = signAccessToken({
      sub: secondClientProfile.user_id,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'client',
    }).token;

    adminToken = signAccessToken({
      sub: IDS.companyAdmin,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'company_admin',
    }).token;

    superAdminToken = signAccessToken({
      sub: IDS.superAdmin,
      role: 'platform_super_admin',
      isSuperAdmin: true,
    }).token;

    kioskToken = signKioskToken({ tenantId: IDS.tenantId, branchId: IDS.branchId }).token;
  });

  test('PRIV-01 & PRIV-02: Notas privadas aisladas al entrenador titular (403 a cliente/colega/kiosco/admin) y ausentes en DTO cliente', async () => {
    const createRes = await request(app)
      .post(`/api/v1/trainer/clients/${IDS.clientProfile}/private-notes`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({ noteText: 'Nota privada sensible del coach titular.' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.dato.ai_excluded).toBe(true);

    // Cliente, otro entrenador, company_admin y kiosk reciben 403 duro
    for (const forbiddenToken of [clientToken, trainerOtherToken, adminToken, kioskToken]) {
      const denied = await request(app)
        .get(`/api/v1/trainer/clients/${IDS.clientProfile}/private-notes`)
        .set('Authorization', `Bearer ${forbiddenToken}`);
      expect(denied.status).toBe(403);
    }

    // DTO de progreso del cliente jamás contiene notas privadas
    const progressRes = await request(app)
      .get('/api/v1/client/progress')
      .set('Authorization', `Bearer ${clientToken}`);
    expect(progressRes.status).toBe(200);
    expect(JSON.stringify(progressRes.body)).not.toContain('Nota privada sensible');
    expect(progressRes.body.dato.privateNotes).toBeUndefined();
    expect(progressRes.body.dato.trainerPrivateNotes).toBeUndefined();
  });

  test('PRIV-03 & PRIV-04: Fotos validan magic bytes, eliminan EXIF, emiten Signed URL (60-300 s) con no-store y bloquean terceros', async () => {
    // 1. Archivo spoofed (texto plano disfrazado de JPEG) -> 422
    const spoofed = await request(app)
      .post(`/api/v1/trainer/clients/${IDS.clientProfile}/progress-photos`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        fileBase64: Buffer.from('NOT_A_REAL_JPEG_EXECUTABLE_SCRIPT').toString('base64'),
        declaredMimeType: 'image/jpeg',
        photoPhase: 'baseline',
        poseAngle: 'front',
      });
    expect(spoofed.status).toBe(422);

    // 2. JPEG real con segmento APP1 EXIF -> aceptado con EXIF eliminado
    const jpegWithExif = createFakeJpegWithExif();
    expect(detectImageMimeFromMagicBytes(jpegWithExif)).toBe('image/jpeg');
    const strippedDirect = stripExifFromBuffer(jpegWithExif, 'image/jpeg');
    expect(strippedDirect.buffer.includes(Buffer.from('Exif'))).toBe(false);

    const uploadOk = await request(app)
      .post(`/api/v1/trainer/clients/${IDS.clientProfile}/progress-photos`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        fileBase64: jpegWithExif.toString('base64'),
        declaredMimeType: 'image/jpeg',
        photoPhase: 'baseline',
        poseAngle: 'front',
      });
    expect(uploadOk.status).toBe(201);
    expect(uploadOk.body.dato.exifStripped).toBe(true);
    expect(uploadOk.body.dato.aiProcessingForbidden).toBe(true);
    expect(uploadedBuffers).toHaveLength(1);
    expect(uploadedBuffers[0].bucket).toBe('sem-progress-photos-private');
    expect(uploadedBuffers[0].buffer.includes(Buffer.from('Exif'))).toBe(false);

    // 3. Sin consentimiento de portabilidad, entrenador recibe 403 al listar fotos
    const listBeforeConsent = await request(app)
      .get(`/api/v1/trainer/clients/${IDS.clientProfile}/progress-photos`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`);
    expect(listBeforeConsent.status).toBe(403);
    expect(listBeforeConsent.body.error.codigo).toBe(ERROR_CODES.SIN_PERMISO);

    // 4. Consentimiento explícito de portabilidad por el cliente
    const consentRes = await request(app)
      .patch('/api/v1/client/portability-consent')
      .set('Authorization', `Bearer ${clientToken}`)
      .send({ consent: true });
    expect(consentRes.status).toBe(200);
    expect(consentRes.body.dato.portability_consent).toBe(true);

    // 5. Listado tras consentimiento devuelve Signed URL acotada a 60-300 s + Cache-Control: no-store
    const listPhotos = await request(app)
      .get(`/api/v1/trainer/clients/${IDS.clientProfile}/progress-photos?expiresInSec=9999`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`);
    expect(listPhotos.status).toBe(200);
    expect(listPhotos.headers['cache-control']).toContain('no-store');
    expect(listPhotos.body.dato.photos[0].expiresInSec).toBe(300);

    // 6. Terceros (otro entrenador, admin, kiosk) reciben 403
    for (const forbiddenToken of [trainerOtherToken, adminToken, kioskToken]) {
      const denied = await request(app)
        .get(`/api/v1/trainer/clients/${IDS.clientProfile}/progress-photos`)
        .set('Authorization', `Bearer ${forbiddenToken}`);
      expect(denied.status).toBe(403);
    }

    // 7. InBody valida magic bytes (PDF/JPEG/PNG/WebP), sube a bucket privado y listInBody entrega signedUrl sin ruta cruda
    const fakePdf = await request(app)
      .post(`/api/v1/trainer/clients/${IDS.clientProfile}/inbody`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        fileBase64: Buffer.from('NOT_A_REAL_PDF_FILE').toString('base64'),
        declaredMimeType: 'application/pdf',
        weightLb: 170,
      });
    expect(fakePdf.status).toBe(422);

    const realPdf = await request(app)
      .post(`/api/v1/trainer/clients/${IDS.clientProfile}/inbody`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        fileBase64: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n').toString('base64'),
        declaredMimeType: 'application/pdf',
        weightLb: 170.5,
      });
    expect(realPdf.status).toBe(201);
    expect(uploadedBuffers.some((b) => b.bucket === 'sem-inbody-private')).toBe(true);

    const listInBodyRes = await request(app)
      .get(`/api/v1/trainer/clients/${IDS.clientProfile}/inbody`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`);
    expect(listInBodyRes.status).toBe(200);
    expect(listInBodyRes.headers['cache-control']).toContain('no-store');
    expect(listInBodyRes.body.datos[0].source_file_storage_path).toBeUndefined();
    expect(listInBodyRes.body.datos[0].signedUrl).toContain('sem-inbody-private');
    expect(listInBodyRes.body.datos[0].expiresInSec).toBe(180);
  });

  test('IA-01 & IA-02 & PRIV-05: Prefiltro + ai_proposal + Día 0 + aprobación humana + bloqueo edición cliente + Modo Rampa $0', async () => {
    // PRIV-05: intentar enviar notas privadas a IA -> 403 AI_PRIVACY_VIOLATION
    const privacyLeakAttempt = await request(app)
      .post('/api/v1/ai/routines/generate')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        clientProfileId: IDS.clientProfile,
        trainerPrivateNotes: ['No debe llegar nunca a Claude'],
      });
    expect(privacyLeakAttempt.status).toBe(403);
    expect(privacyLeakAttempt.body.error.codigo).toBe('AI_PRIVACY_VIOLATION');

    // IA-01: Generación con prefiltro biomecánico (bloquea peso muerto por herniated_disc)
    const genRes = await request(app)
      .post('/api/v1/ai/routines/generate')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        clientProfileId: IDS.clientProfile,
        durationWeeks: 4,
        daysPerWeek: 3,
      });

    expect(genRes.status).toBe(201);
    expect(genRes.body.dato.approvalStatus).toBe('ai_proposal');
    expect(genRes.body.dato.prefilterSummary.blockedCount).toBe(1);
    expect(genRes.body.dato.mesocycle.weeks[0].days[0].warmup_protocol_json).toHaveLength(3);
    expect(JSON.stringify(genRes.body.dato.mesocycle)).not.toContain(IDS.exBlocked);

    const proposalId = genRes.body.dato.mesocycle.id;

    // Cliente sigue en Día 0 y recibe 403 al intentar leer la propuesta no aprobada
    const todayBefore = await request(app)
      .get('/api/v1/client/workouts/today')
      .set('Authorization', `Bearer ${clientToken}`);
    expect(todayBefore.status).toBe(200);
    expect(todayBefore.body.dato.state).toBe('DAY_ZERO');
    expect(todayBefore.body.dato.routine).toBeNull();

    const directProposal = await request(app)
      .get(`/api/v1/client/mesocycles/${proposalId}`)
      .set('Authorization', `Bearer ${clientToken}`);
    expect(directProposal.status).toBe(403);
    expect(directProposal.body.error.codigo).toBe(ERROR_CODES.MODO_DIA_CERO_BLOQUEADO);

    // Entrenador aprueba el mesociclo -> cliente sale de Día 0 y recibe Modo Rampa determinista (< 21 días, $0)
    const approveRes = await request(app)
      .post(`/api/v1/trainer/mesocycles/${proposalId}/approve`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.dato.approvalStatus).toBe('approved_by_trainer');

    const todayAfter = await request(app)
      .get('/api/v1/client/workouts/today?daysAbsent=10')
      .set('Authorization', `Bearer ${clientToken}`);
    expect(todayAfter.status).toBe(200);
    expect(todayAfter.body.dato.state).toBe('ACTIVE_PLAN');
    expect(todayAfter.body.dato.rampMode.active).toBe(true);
    expect(todayAfter.body.dato.rampMode.aiInvoked).toBe(false);
    expect(todayAfter.body.dato.exercises[0].target_weight_kg).toBe(85); // -15% de 100 kg

    // IA-02: Bloqueo duro 403 EDICION_CLIENTE_BLOQUEADA si cliente intenta editar rutina base
    const editAttempt = await request(app)
      .patch(`/api/v1/client/mesocycles/${proposalId}/exercises`)
      .set('Authorization', `Bearer ${clientToken}`)
      .send({ sets: 8 });
    expect(editAttempt.status).toBe(403);
    expect(editAttempt.body.error.codigo).toBe(ERROR_CODES.EDICION_CLIENTE_BLOQUEADA);
  });

  test('IA-03, IA-04, IA-05: Copiloto (candados 🔒 + SSE), Readaptación (exige clic), Excel, InBody, Brand PDF (solo Super-Admin) y Catálogo Privado', async () => {
    const lockedRow = {
      id: 'row-locked-1',
      exercise_id: IDS.exSafe1,
      sets_count: 4,
      target_reps: '8',
      target_weight_kg: 90,
      is_locked_by_trainer: true,
    };

    // IA-03: Copiloto JSON respetando candado 🔒
    const copilotJson = await request(app)
      .post('/api/v1/ai/copilot/chat')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        message: 'Reduce el volumen general esta semana',
        mode: 'quick_feedback',
        previousExercises: [lockedRow],
      });
    expect(copilotJson.status).toBe(200);
    expect(copilotJson.body.dato.locksVerified).toBe(true);
    expect(copilotJson.body.dato.proposedExercises[0].sets_count).toBe(4);
    expect(copilotJson.body.dato.proposedExercises[0].target_weight_kg).toBe(90);

    // IA-03 SSE
    const copilotSse = await request(app)
      .post('/api/v1/ai/copilot/chat')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        message: 'Reestructura el bloque',
        mode: 'restructure_block',
        stream: true,
        previousExercises: [lockedRow],
      });
    expect(copilotSse.status).toBe(200);
    expect(copilotSse.headers['content-type']).toContain('text/event-stream');
    expect(copilotSse.text).toContain('event: diff_proposal');

    // IA-04: Readaptación sin clic explícito -> 403; con clic -> 201 ai_proposal
    const readaptBlocked = await request(app)
      .post('/api/v1/ai/routines/readapt')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({ triggeredByTrainerClick: false, daysAbsent: 24 });
    expect(readaptBlocked.status).toBe(403);
    expect(readaptBlocked.body.error.codigo).toBe('AI_TRIGGER_REQUIRES_TRAINER_CLICK');

    const readaptOk = await request(app)
      .post('/api/v1/ai/routines/readapt')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({ triggeredByTrainerClick: true, daysAbsent: 24, previousExercises: [lockedRow] });
    expect(readaptOk.status).toBe(201);
    expect(readaptOk.body.dato.approval_status).toBe('ai_proposal');
    expect(readaptOk.body.dato.diffSummary).toHaveLength(3);

    // IA-05: Import Excel, InBody Extract, Brand PDF (solo Super-Admin)
    const excelRes = await request(app)
      .post('/api/v1/ai/routines/import-excel')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({ rows: [{ rawName: 'Prensa de piernas', sets: 4, reps: '10' }] });
    expect(excelRes.status).toBe(200);
    expect(excelRes.body.dato.matchedExercises).toHaveLength(1);

    const inbodyRes = await request(app)
      .post('/api/v1/ai/inbody/extract')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({ rawText: 'Weight: 172.5 Body Fat: 16.4 Skeletal Muscle: 81.2 BMR: 1810' });
    expect(inbodyRes.status).toBe(200);
    expect(inbodyRes.body.dato.requiresHumanConfirmation).toBe(true);
    expect(inbodyRes.body.dato.extractedFields.weight_lb).toBe(172.5);

    const brandPdfForbidden = await request(app)
      .post('/api/v1/ai/brand/extract-pdf')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({ pdfText: 'Brand primary color #1E3A5F' });
    expect(brandPdfForbidden.status).toBe(403);

    const brandPdfOk = await request(app)
      .post('/api/v1/ai/brand/extract-pdf')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ pdfText: 'Manual de marca color principal #1E3A5F', brandName: 'Iron Lab' });
    expect(brandPdfOk.status).toBe(200);
    expect(brandPdfOk.body.dato.computedBrand.wcagReport.passesAA).toBe(true);

    // Catálogo privado ("🔒 Solo para ti") + solicitud de animación a SEM
    const privEx = await request(app)
      .post('/api/v1/trainer/exercises/private')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        nameEs: 'Remo Pendlay con Pausa',
        primaryMuscleGroup: 'back',
        movementPattern: 'pull_horizontal',
        equipmentType: 'barbell',
      });
    expect(privEx.status).toBe(201);
    expect(privEx.body.dato.label).toBe('🔒 Solo para ti');

    const animReq = await request(app)
      .post('/api/v1/trainer/animation-requests')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        privateExerciseId: privEx.body.dato.exercise.id,
        technicalNotes: 'Mostrar pausa isométrica 2 segundos.',
      });
    expect(animReq.status).toBe(201);
    expect(animReq.body.dato.status).toBe('pending');

    // Telemetría IA registrada
    expect(aiUsageLogs.length).toBeGreaterThanOrEqual(4);
  });

  test('H-01: Cliente A recibe 403 SIN_PERMISO al intentar leer el mesociclo aprobado de Cliente B dentro del mismo tenant', async () => {
    const genRes = await request(app)
      .post('/api/v1/ai/routines/generate')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({ clientProfileId: secondClientProfile.id });
    expect(genRes.status).toBe(201);
    const mesoBId = genRes.body.dato.mesocycle.id;

    const approveRes = await request(app)
      .post(`/api/v1/trainer/mesocycles/${mesoBId}/approve`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`);
    expect(approveRes.status).toBe(200);

    // Propietario (Cliente B) sí puede leerlo
    const ownerRead = await request(app)
      .get(`/api/v1/client/mesocycles/${mesoBId}`)
      .set('Authorization', `Bearer ${secondClientToken}`);
    expect(ownerRead.status).toBe(200);

    // Cliente A en el mismo tenant recibe 403 SIN_PERMISO (IDOR/BOLA cerrado)
    const idorRead = await request(app)
      .get(`/api/v1/client/mesocycles/${mesoBId}`)
      .set('Authorization', `Bearer ${clientToken}`);
    expect(idorRead.status).toBe(403);
    expect(idorRead.body.error.codigo).toBe(ERROR_CODES.SIN_PERMISO);
  });

  test('M-03: En producción ignora overrides clínicos del body, limita a 10 req/min por entrenador y bloquea cuota de 50/día por tenant con 429', async () => {
    let dbDailyUsage = 0;
    const prodCatalog = [
      {
        id: IDS.exSafe1,
        scope: 'global',
        name_es: 'Prensa de piernas',
        name_en: 'Leg Press',
        primary_muscle_group: 'quads',
        movement_pattern: 'knee_dominant',
        equipment_type: 'machine',
        contraindications_json: [],
        is_active: true,
      },
      {
        id: IDS.exBlocked,
        scope: 'global',
        name_es: 'Peso Muerto Convencional',
        name_en: 'Conventional Deadlift',
        primary_muscle_group: 'hamstrings',
        movement_pattern: 'hip_hinge',
        equipment_type: 'barbell',
        contraindications_json: ['herniated_disc'],
        is_active: true,
      },
    ];

    const prodRoutineRepo = {
      async findClientProfile() {
        return {
          ...profileState,
          medical_flags_json: { herniated_disc: true },
          blocked_patterns_json: ['hip_hinge'],
        };
      },
      async listExercises() {
        return prodCatalog;
      },
      async findLatestAnthropometry() {
        return { lever_lower_vs_upper: null, lever_arms_vs_torso: null, lever_neck_profile: null };
      },
      async findLatestJointFlags() {
        return ['lumbar_flexion_pain'];
      },
      async countDailyAiUsage() {
        return dbDailyUsage;
      },
      async createMesocycleHierarchy(_ctx, data) {
        return { id: crypto.randomUUID(), ...data };
      },
      async logAiUsage(_ctx, entry) {
        if (entry.status === 'success') dbDailyUsage += 1;
        return entry;
      },
    };

    const prodConfig = {
      IS_PRODUCTION: true,
      NODE_ENV: 'production',
      AI_DAILY_TENANT_LIMIT: 50,
      FRONTEND_ORIGINS: ['http://localhost:5173'],
    };

    const prodRoutineService = createRoutineService({ repo: prodRoutineRepo, config: prodConfig });
    const prodApp = createApp(prodConfig, { routineService: prodRoutineService });

    // 1. En producción, req.body intenta vaciar medicalFlags/jointFlags e inyectar un catálogo falso sin contraindicaciones -> ignorado
    const overrideRes = await request(prodApp)
      .post('/api/v1/ai/routines/generate')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        clientProfileId: IDS.clientProfile,
        medicalFlags: {},
        jointFlags: [],
        anthropometry: { lever_lower_vs_upper: 'long_femur' },
        catalog: [
          {
            id: IDS.exBlocked,
            name_es: 'Peso Muerto Hackeado',
            movement_pattern: 'hip_hinge',
            contraindications_json: [],
          },
        ],
      });
    expect(overrideRes.status).toBe(201);
    expect(overrideRes.body.dato.prefilterSummary.blockedCount).toBe(1);
    expect(JSON.stringify(overrideRes.body.dato.mesocycle)).not.toContain(IDS.exBlocked);

    // 2. Cuota diaria de 50/día por tenant -> al llegar a 50, la siguiente falla con 429 CUOTA_IA_EXCEDIDA
    dbDailyUsage = 50;
    const quotaRes = await request(prodApp)
      .post('/api/v1/ai/routines/generate')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({ clientProfileId: IDS.clientProfile });
    expect(quotaRes.status).toBe(429);
    expect(quotaRes.body.error.codigo).toBe(ERROR_CODES.CUOTA_IA_EXCEDIDA);

    // 3. Rate-limit de 10 req/min por entrenador -> la 11.ª petición en la misma ventana responde 429 LIMITE_EXCEDIDO
    dbDailyUsage = 0;
    const rateLimitedApp = createApp(
      { IS_PRODUCTION: false, AI_DAILY_TENANT_LIMIT: 50 },
      { routineService: createRoutineService({ repo: prodRoutineRepo }) }
    );
    for (let i = 0; i < 10; i += 1) {
      const ok = await request(rateLimitedApp)
        .post('/api/v1/ai/inbody/extract')
        .set('Authorization', `Bearer ${trainerOwnerToken}`)
        .send({ rawText: 'Weight: 170 lb Body Fat: 15%' });
      expect(ok.status).toBe(200);
    }
    const eleventh = await request(rateLimitedApp)
      .post('/api/v1/ai/inbody/extract')
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({ rawText: 'Weight: 170 lb Body Fat: 15%' });
    expect(eleventh.status).toBe(429);
    expect(eleventh.body.error.codigo).toBe(ERROR_CODES.LIMITE_EXCEDIDO);
  });

  test('PRIV-06: GET /api/v1/client/progress filtra clinical_conditions_note, asymmetry_notes, measurements_cm y derived_lever_tags para rol client', async () => {
    const inbodyCreate = await request(app)
      .post(`/api/v1/trainer/clients/${IDS.clientProfile}/inbody`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        weightLb: 168.4,
        bodyFatPct: 17.2,
        clinicalConditionsNote: 'Protusión L4-L5 controlada por entrenador',
      });
    expect(inbodyCreate.status).toBe(201);

    const anthroCreate = await request(app)
      .post(`/api/v1/trainer/clients/${IDS.clientProfile}/anthropometry`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`)
      .send({
        captureMode: 'full',
        heightCm: 176,
        leverLowerVsUpper: 'long_femur',
        asymmetryNotes: 'Leve rotación pélvica izquierda',
        measurementsCm: { femur_cm: 46.5, tibia_cm: 40.2 },
      });
    expect(anthroCreate.status).toBe(201);

    // Entrenador mantiene acceso completo a los campos exclusivos
    const trainerInbody = await request(app)
      .get(`/api/v1/trainer/clients/${IDS.clientProfile}/inbody`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`);
    expect(trainerInbody.status).toBe(200);
    expect(
      trainerInbody.body.datos.some(
        (r) => r.clinical_conditions_note === 'Protusión L4-L5 controlada por entrenador'
      )
    ).toBe(true);

    const trainerAnthro = await request(app)
      .get(`/api/v1/trainer/clients/${IDS.clientProfile}/anthropometry`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`);
    expect(trainerAnthro.status).toBe(200);
    expect(trainerAnthro.body.datos[0].asymmetry_notes).toBe('Leve rotación pélvica izquierda');
    expect(trainerAnthro.body.datos[0].measurements_cm).toEqual({ femur_cm: 46.5, tibia_cm: 40.2 });
    expect(trainerAnthro.body.datos[0].derived_lever_tags).toEqual(['long_femur']);

    // Cliente en /api/v1/client/progress NO recibe ninguno de los 4 campos exclusivos del entrenador
    const clientProgress = await request(app)
      .get('/api/v1/client/progress')
      .set('Authorization', `Bearer ${clientToken}`);
    expect(clientProgress.status).toBe(200);
    expect(clientProgress.body.dato.inbodyHistory.length).toBeGreaterThanOrEqual(1);
    expect(clientProgress.body.dato.anthropometryHistory.length).toBeGreaterThanOrEqual(1);

    for (const ib of clientProgress.body.dato.inbodyHistory) {
      expect(ib).not.toHaveProperty('clinical_conditions_note');
      expect(ib).not.toHaveProperty('clinicalConditionsNote');
    }
    for (const ant of clientProgress.body.dato.anthropometryHistory) {
      expect(ant).not.toHaveProperty('asymmetry_notes');
      expect(ant).not.toHaveProperty('asymmetryNotes');
      expect(ant).not.toHaveProperty('measurements_cm');
      expect(ant).not.toHaveProperty('measurementsCm');
      expect(ant).not.toHaveProperty('derived_lever_tags');
      expect(ant).not.toHaveProperty('derivedLeverTags');
    }

    const serialized = JSON.stringify(clientProgress.body);
    expect(serialized).not.toContain('Protusión L4-L5');
    expect(serialized).not.toContain('rotación pélvica');
    expect(serialized).not.toContain('clinical_conditions_note');
    expect(serialized).not.toContain('asymmetry_notes');
    expect(serialized).not.toContain('measurements_cm');
    expect(serialized).not.toContain('derived_lever_tags');
  });

  test('Bloquea solicitudes IA con 429 CUOTA_IA_EXCEDIDA al alcanzar el consumo máximo de tokens por tenant o por sede', async () => {
    const quotaState = {
      aiDailyLimit: 100,
      monthlyTokenLimit: 50000,
      usedMonthlyTokens: 50000,
      branchTokenLimit: null,
      usedBranchMonthlyTokens: 0,
    };
    const tokenCapService = createRoutineService({
      repo: {
        async getTenantAiQuotaSummary() {
          return quotaState;
        },
        async countDailyAiUsage() {
          return 1;
        },
        async logAiUsage(_ctx, entry) {
          return entry;
        },
      },
    });

    await expect(
      tokenCapService.assertAiDailyQuota(
        { tenantId: IDS.tenantId, userId: IDS.trainerOwner, role: 'trainer' },
        { feature: 'copilot_chat' }
      )
    ).rejects.toMatchObject({
      statusCode: 429,
      codigo: ERROR_CODES.CUOTA_IA_EXCEDIDA,
    });

    // También bloquea si la sede individual alcanzó su propio tope aunque el tenant tenga saldo
    quotaState.usedMonthlyTokens = 10000;
    quotaState.branchTokenLimit = 15000;
    quotaState.usedBranchMonthlyTokens = 15000;

    await expect(
      tokenCapService.assertAiDailyQuota(
        { tenantId: IDS.tenantId, branchId: 'branch-norte', userId: IDS.trainerOwner, role: 'trainer' },
        { feature: 'copilot_chat' }
      )
    ).rejects.toMatchObject({
      statusCode: 429,
      codigo: ERROR_CODES.CUOTA_IA_EXCEDIDA,
    });
  });
});
