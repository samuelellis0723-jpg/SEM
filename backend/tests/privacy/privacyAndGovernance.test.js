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

  beforeEach(() => {
    aiUsageLogs = [];
    mesocyclesStore = new Map();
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
        return id === IDS.clientProfile ? profileState : null;
      },
      async findClientProfileByUserId(_ctx, userId) {
        return userId === IDS.clientUser ? profileState : null;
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
        const rec = { id: crypto.randomUUID(), ...data };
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
        const rec = { id: crypto.randomUUID(), ...data };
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

    const storageAdapter = {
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
        return id === IDS.clientProfile ? profileState : null;
      },
      async findClientProfileByUserId(_ctx, userId) {
        return userId === IDS.clientUser ? profileState : null;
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

    // 3. Listado devuelve Signed URL acotada a 60-300 s + Cache-Control: no-store
    const listPhotos = await request(app)
      .get(`/api/v1/trainer/clients/${IDS.clientProfile}/progress-photos?expiresInSec=9999`)
      .set('Authorization', `Bearer ${trainerOwnerToken}`);
    expect(listPhotos.status).toBe(200);
    expect(listPhotos.headers['cache-control']).toContain('no-store');
    expect(listPhotos.body.dato.photos[0].expiresInSec).toBe(300);

    // 4. Terceros (otro entrenador, admin, kiosk) reciben 403
    for (const forbiddenToken of [trainerOtherToken, adminToken, kioskToken]) {
      const denied = await request(app)
        .get(`/api/v1/trainer/clients/${IDS.clientProfile}/progress-photos`)
        .set('Authorization', `Bearer ${forbiddenToken}`);
      expect(denied.status).toBe(403);
    }

    // 5. Consentimiento explícito de portabilidad por el cliente
    const consentRes = await request(app)
      .patch('/api/v1/client/portability-consent')
      .set('Authorization', `Bearer ${clientToken}`)
      .send({ consent: true });
    expect(consentRes.status).toBe(200);
    expect(consentRes.body.dato.portability_consent).toBe(true);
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
});
