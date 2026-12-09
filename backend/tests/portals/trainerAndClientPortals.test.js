const crypto = require('crypto');
const request = require('supertest');

const { createApp } = require('../../src/app');
const { createTrainerService } = require('../../src/services/trainerService');
const { createRoutineService, resolvePublicGifUrl } = require('../../src/services/routineService');
const { signAccessToken, signKioskToken } = require('../../src/middlewares/auth');
const { ERROR_CODES } = require('../../src/utils/errors');

const IDS = {
  tenantId: 'd1111111-1111-4111-8111-111111111111',
  branchId: 'd2222222-2222-4222-8222-222222222222',
  trainerId: 'd3333333-3333-4333-8333-333333333333',
  adminId: 'd4444444-4444-4444-8444-444444444444',
  clientActiveUserId: 'd5555555-5555-4555-8555-555555555555',
  clientActiveProfileId: 'd6666666-6666-4666-8666-666666666666',
  clientDayZeroUserId: 'd7777777-7777-4777-8777-777777777777',
  clientDayZeroProfileId: 'd8888888-8888-4888-8888-888888888888',
  mesocycleId: 'd9999999-9999-4999-8999-999999999999',
  routineDayId: 'daaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  callId: 'dbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  exerciseId1: 'dccccccc-cccc-4ccc-8ccc-cccccccccccc',
  exerciseId2: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
};

describe('Portales Entrenador y Cliente — Endpoints de Operación, Home, Eventos y Rutina Hoy', () => {
  let app;
  let trainerToken;
  let adminToken;
  let clientActiveToken;
  let clientDayZeroToken;
  let kioskToken;

  beforeAll(() => {
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);

    const queueStore = new Map([
      [
        IDS.callId,
        {
          id: IDS.callId,
          status: 'waiting',
          client_profile_id: IDS.clientActiveProfileId,
          client_name: 'Cliente Activo Demo',
          exercise_name_es: 'Sentadilla Goblet',
          machine_or_zone_label: 'Zona Peso Libre',
          precaution_snapshot: null,
          claimed_by_trainer_id: null,
          resolved_by_trainer_id: null,
          micro_stamp: null,
          claimed_at: null,
          resolved_at: null,
          created_at: nowIso,
        },
      ],
    ]);
    let activeClientCall = null;

    const trainerRepo = {
      async listFloorQueue() {
        const baseCalls = [
          {
            id: 'call-1',
            status: 'waiting',
            client_profile_id: IDS.clientActiveProfileId,
            client_name: 'Cliente Activo Demo',
            exercise_name_es: 'Sentadilla Goblet con Talón Elevado',
            machine_or_zone_label: 'Zona Peso Libre',
            precaution_snapshot: null,
            claimed_by_trainer_id: null,
            created_at: nowIso,
          },
          {
            id: 'call-2',
            status: 'claimed',
            client_profile_id: IDS.clientDayZeroProfileId,
            client_name: 'Cliente Día Cero Demo',
            exercise_name_es: 'Press de Pecho en Máquina',
            machine_or_zone_label: 'Máquina 04',
            precaution_snapshot: 'Cuidado hombro',
            claimed_by_trainer_id: IDS.trainerId,
            created_at: nowIso,
          },
        ];
        return activeClientCall ? [...baseCalls, activeClientCall] : baseCalls;
      },
      async listLiveFloorPresence() {
        return [
          {
            id: 'att-1',
            user_id: IDS.clientActiveUserId,
            client_profile_id: IDS.clientActiveProfileId,
            client_name: 'Cliente Activo Demo',
            payment_semaphore: 'green',
            checked_in_at: nowIso,
            expires_at: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
          },
          {
            id: 'att-older',
            user_id: IDS.clientActiveUserId,
            client_profile_id: IDS.clientActiveProfileId,
            client_name: 'Cliente Activo Demo',
            payment_semaphore: 'green',
            checked_in_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
            expires_at: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
          },
        ];
      },
      async listTrainerClients() {
        return [
          {
            id: IDS.clientActiveProfileId,
            user_id: IDS.clientActiveUserId,
            full_name: 'Cliente Activo Demo',
            email: 'cliente.activo@sem.fit',
            onboarding_state: 'active',
            assigned_trainer_id: IDS.trainerId,
            last_attendance_at: nowIso,
            primary_goal: 'Hipertrofia',
            has_approved_mesocycle: true,
            latest_payment_status: 'paid',
          },
          {
            id: IDS.clientDayZeroProfileId,
            user_id: IDS.clientDayZeroUserId,
            full_name: 'Cliente Día Cero Demo',
            email: 'cliente.dia0@sem.fit',
            onboarding_state: 'day_zero',
            assigned_trainer_id: IDS.trainerId,
            last_attendance_at: null,
            primary_goal: 'Adaptación',
            has_approved_mesocycle: false,
            latest_payment_status: null,
          },
        ];
      },
      async listInboxItems() {
        return {
          mesoRows: [
            {
              id: 'meso-prop-1',
              client_profile_id: IDS.clientDayZeroProfileId,
              title: 'Propuesta IA — Adaptación Inicial',
              approval_status: 'ai_proposal',
              client_name: 'Cliente Día Cero Demo',
              created_at: nowIso,
            },
          ],
          absenceRows: [
            {
              client_profile_id: IDS.clientActiveProfileId,
              client_name: 'Cliente Activo Demo',
              last_attendance_at: new Date(Date.now() - 25 * 24 * 3600 * 1000).toISOString(),
              absence_alert_sent_at: nowIso,
            },
          ],
        };
      },
      appointments: null,
      async listTrainerAppointments() {
        return this.appointments || [
          {
            id: 'appt-1',
            client_profile_id: IDS.clientDayZeroProfileId,
            client_name: 'Cliente Día Cero Demo',
            appointment_type: 'initial_evaluation',
            starts_at: nowIso,
            ends_at: new Date(Date.now() + 3600 * 1000).toISOString(),
            status: 'scheduled',
            notes: 'Evaluación inicial Day Zero',
          },
        ];
      },
      async createTrainerAppointment(_ctx, payload) {
        const created = {
          id: crypto.randomUUID(), client_profile_id: payload.clientProfileId,
          appointment_type: payload.appointmentType || 'virtual_checkin',
          starts_at: payload.startsAt, ends_at: payload.endsAt, status: 'scheduled', notes: payload.notes || null,
        };
        this.appointments = [...(this.appointments || await this.listTrainerAppointments()), created];
        return created;
      },
      async findClientFullProfile(ctx, { clientId, role }) {
        if (clientId !== IDS.clientActiveProfileId && clientId !== IDS.clientActiveUserId) {
          return null;
        }
        const profile = {
          id: IDS.clientActiveProfileId,
          user_id: IDS.clientActiveUserId,
          assigned_trainer_id: IDS.trainerId,
          national_id: '1-1000-0011',
          primary_goal: 'Hipertrofia y fuerza general',
          onboarding_state: 'active',
          medical_flags_json: { knee_caution: true },
          full_name: 'Cliente Activo Demo',
          email: 'cliente.activo@sem.fit',
          phone: '+506 8811-0011',
          latest_payment_status: 'paid',
        };
        const mesocycles = [
          {
            id: IDS.mesocycleId,
            title: 'Mesociclo Base SEM',
            phase: 'adaptation',
            approval_status: 'approved_by_trainer',
            duration_weeks: 4,
            origin_type: 'ai_generated',
            start_date: todayStr,
            end_date: null,
            approved_at: nowIso,
            created_at: nowIso,
          },
        ];
        if (role === 'company_admin') {
          return {
            profile,
            mesocycles,
            anthropometry: [],
            physicalTests: [],
            inbody: [],
            privateNotesCount: 0,
          };
        }
        return {
          profile,
          mesocycles,
          anthropometry: [
            {
              id: 'anthro-1',
              capture_mode: 'quick',
              height_cm: 175,
              lever_lower_vs_upper: 'long_femur',
              lever_arms_vs_torso: 'balanced',
              lever_neck_profile: 'balanced',
              measurements_cm: {},
              derived_lever_tags: ['long_femur'],
              recorded_at: nowIso,
            },
          ],
          physicalTests: [
            {
              id: 'test-1',
              test_category: 'mobility',
              status: 'completed',
              results_json: { ankleDorsiflexion: 'limited' },
              computed_metrics_json: {},
              joint_flags_json: ['ankle_limited'],
              evaluated_at: nowIso,
              created_at: nowIso,
            },
          ],
          inbody: [
            {
              id: 'ib-1',
              source_mode: 'manual',
              weight_lb: 170,
              body_fat_pct: 16.5,
              skeletal_muscle_lb: 78,
              measured_at: nowIso,
            },
          ],
          privateNotesCount: 2,
        };
      },
      async findClientCallContext(_ctx, { userId }) {
        if (userId !== IDS.clientActiveUserId) return null;
        return {
          profile: {
            client_profile_id: IDS.clientActiveProfileId,
            user_id: IDS.clientActiveUserId,
            home_branch_id: IDS.branchId,
            assigned_trainer_id: IDS.trainerId,
            medical_flags_json: { knee_pain: true },
            onboarding_state: 'active',
            client_name: 'Cliente Activo Demo',
          },
          session: {
            id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
            exercise_id: IDS.exerciseId1,
            exercise_name_es: 'Sentadilla Goblet',
            exercise_name_en: 'Goblet Squat',
          },
        };
      },
      async findActiveClientCall() {
        return activeClientCall;
      },
      async createClientQueueCall(_ctx, data) {
        activeClientCall = {
          id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
          status: 'waiting',
          branch_id: data.branchId,
          client_profile_id: data.clientProfileId,
          client_user_id: IDS.clientActiveUserId,
          client_name: 'Cliente Activo Demo',
          workout_session_id: data.workoutSessionId,
          active_exercise_id: data.activeExerciseId,
          exercise_name_es: 'Sentadilla Goblet',
          machine_or_zone_label: data.machineOrZoneLabel,
          precaution_snapshot: data.precautionSnapshot,
          claimed_by_trainer_id: null,
          resolved_by_trainer_id: null,
          micro_stamp: null,
          claimed_at: null,
          resolved_at: null,
          created_at: new Date().toISOString(),
        };
        return { row: activeClientCall, position: 1 };
      },
      async cancelClientQueueCall(_ctx, { callId }) {
        if (!activeClientCall || activeClientCall.id !== callId) return null;
        const cancelled = { ...activeClientCall, status: 'cancelled' };
        activeClientCall = null;
        return cancelled;
      },
      async claimQueueCall(ctx, { callId }) {
        const call = queueStore.get(callId);
        if (!call) return { ok: false, reason: 'not_found' };
        if (call.status !== 'waiting') return { ok: false, reason: 'conflict' };
        call.status = 'claimed';
        call.claimed_by_trainer_id = ctx.userId;
        call.claimed_at = new Date().toISOString();
        return { ok: true, row: call };
      },
      async releaseQueueCall(ctx, { callId, role, targetTrainerId }) {
        const call = queueStore.get(callId);
        if (!call) return { ok: false, reason: 'not_found' };
        if (call.status !== 'claimed') return { ok: false, reason: 'conflict' };
        if (role !== 'company_admin' && call.claimed_by_trainer_id !== ctx.userId) {
          return { ok: false, reason: 'forbidden' };
        }
        if (targetTrainerId) {
          call.claimed_by_trainer_id = targetTrainerId;
        } else {
          call.status = 'waiting';
          call.claimed_by_trainer_id = null;
          call.claimed_at = null;
        }
        return { ok: true, row: call };
      },
      async stampQueueCall(_ctx, { callId, microStamp }) {
        const call = queueStore.get(callId);
        if (!call) return { ok: false, reason: 'not_found' };
        call.micro_stamp = microStamp;
        return { ok: true, row: call };
      },
      async completeQueueCall(ctx, { callId, microStamp }) {
        const call = queueStore.get(callId);
        if (!call) return { ok: false, reason: 'not_found' };
        if (call.status === 'done' || call.status === 'cancelled') {
          return { ok: false, reason: 'conflict' };
        }
        call.status = 'done';
        call.resolved_by_trainer_id = ctx.userId;
        call.resolved_at = new Date().toISOString();
        if (microStamp) call.micro_stamp = microStamp;
        return { ok: true, row: call };
      },
    };

    const customMesocycles = new Map();
    const exerciseCatalogMock = [
      {
        id: IDS.exerciseId1,
        scope: 'global',
        slug: 'goblet-squat',
        name_es: 'Sentadilla Goblet',
        name_en: 'Goblet Squat',
        primary_muscle_group: 'quadriceps',
        equipment_type: 'dumbbell',
        gif_storage_path: 'exercises/global/goblet-squat.gif',
        is_active: true,
      },
      {
        id: IDS.exerciseId2,
        scope: 'global',
        slug: 'machine-chest-press',
        name_es: 'Press de Pecho en Máquina',
        name_en: 'Machine Chest Press',
        primary_muscle_group: 'chest',
        equipment_type: 'machine',
        gif_storage_path: 'exercises/global/machine-chest-press.gif',
        is_active: true,
      },
    ];

    const routineRepo = {
      async listExercises(_ctx, { muscleGroup, search } = {}) {
        return exerciseCatalogMock.filter((ex) => {
          if (muscleGroup && ex.primary_muscle_group !== muscleGroup) return false;
          if (search) {
            const q = search.toLowerCase();
            if (!ex.name_es.toLowerCase().includes(q) && !ex.name_en.toLowerCase().includes(q)) {
              return false;
            }
          }
          return true;
        });
      },
      async findClientProfile(_ctx, clientProfileId) {
        if (clientProfileId === IDS.clientActiveProfileId) {
          return {
            id: IDS.clientActiveProfileId,
            tenant_id: IDS.tenantId,
            user_id: IDS.clientActiveUserId,
            assigned_trainer_id: IDS.trainerId,
            onboarding_state: 'active',
          };
        }
        return null;
      },
      async createMesocycleHierarchy(ctx, data) {
        const mesoId = crypto.randomUUID();
        const weeks = (data.weeks || []).map((w) => ({
          id: crypto.randomUUID(),
          week_number: w.weekNumber,
          focus_label: w.focusLabel || null,
          is_ramp_week: Boolean(w.isRampWeek),
          days: (w.days || []).map((d) => ({
            id: crypto.randomUUID(),
            day_index: d.dayIndex,
            title: d.title,
            target_muscle_groups: d.targetMuscleGroups || [],
            warmup_protocol_json: d.warmup_protocol_json || d.warmupProtocol || [],
            exercises: [],
          })),
        }));
        const meso = {
          id: mesoId,
          tenant_id: ctx.tenantId,
          client_profile_id: data.clientProfileId,
          trainer_user_id: ctx.userId,
          title: data.title,
          phase: data.phase,
          approval_status: data.approvalStatus || 'ai_proposal',
          duration_weeks: data.durationWeeks,
          origin_type: data.originType || 'manual',
          created_at: nowIso,
          weeks,
        };
        customMesocycles.set(mesoId, meso);
        return meso;
      },
      async findMesocycleFullById(_ctx, mesocycleId) {
        return customMesocycles.get(mesocycleId) || null;
      },
      async insertWeekDay(_ctx, { mesocycleId, weekId, trainerUserId, dayIndex, title, targetMuscleGroups, warmupProtocol }) {
        const meso = customMesocycles.get(mesocycleId);
        if (!meso) return { ok: false, reason: 'meso_not_found' };
        if (meso.trainer_user_id !== trainerUserId) return { ok: false, reason: 'forbidden' };
        const week = meso.weeks.find((w) => w.id === weekId);
        if (!week) return { ok: false, reason: 'week_not_found' };
        const resolvedIdx = dayIndex || week.days.length + 1;
        if (resolvedIdx > 7) return { ok: false, reason: 'max_days' };
        if (week.days.some((d) => d.day_index === resolvedIdx)) {
          return { ok: false, reason: 'duplicate_day' };
        }
        const day = {
          id: crypto.randomUUID(),
          microcycle_week_id: weekId,
          day_index: resolvedIdx,
          title,
          target_muscle_groups: targetMuscleGroups || [],
          warmup_protocol_json: Array.isArray(warmupProtocol) ? warmupProtocol : [],
          exercises: [],
        };
        week.days.push(day);
        return { ok: true, day };
      },
      async updateDayAndExercises(_ctx, { mesocycleId, dayId, trainerUserId, title, targetMuscleGroups, warmupProtocol, exercises }) {
        const meso = customMesocycles.get(mesocycleId);
        if (!meso) return { ok: false, reason: 'meso_not_found' };
        if (meso.trainer_user_id !== trainerUserId) return { ok: false, reason: 'forbidden' };
        let targetDay = null;
        for (const w of meso.weeks) {
          targetDay = w.days.find((d) => d.id === dayId);
          if (targetDay) break;
        }
        if (!targetDay) return { ok: false, reason: 'day_not_found' };
        if (title) targetDay.title = title;
        if (targetMuscleGroups !== undefined) targetDay.target_muscle_groups = targetMuscleGroups;
        if (warmupProtocol !== undefined) targetDay.warmup_protocol_json = warmupProtocol;
        if (Array.isArray(exercises)) {
          const prevExercises = Array.isArray(targetDay.exercises) ? targetDay.exercises : [];
          const consumedIds = new Set();
          targetDay.exercises = exercises.map((ex, i) => {
            const candidateId = ex.id || ex.routineExerciseId;
            let matched = candidateId
              ? prevExercises.find((prev) => prev.id === candidateId && !consumedIds.has(prev.id))
              : null;
            if (!matched) {
              matched = prevExercises.find(
                (prev) => prev.exercise_id === ex.exerciseId && !consumedIds.has(prev.id)
              );
            }
            if (matched) consumedIds.add(matched.id);
            const cat = exerciseCatalogMock.find((c) => c.id === ex.exerciseId) || {};
            return {
              id: matched ? matched.id : crypto.randomUUID(),
              exercise_id: ex.exerciseId,
              alternative_exercise_id: ex.alternativeExerciseId || null,
              order_index: ex.sortOrder ?? ex.orderIndex ?? i + 1,
              sets_count: ex.sets ?? 3,
              target_reps: String(ex.reps ?? '10-12'),
              target_weight_kg: ex.targetWeightKg ?? null,
              rest_seconds: ex.restSeconds ?? 90,
              approval_state: 'ai_proposal',
              is_locked_by_trainer: Boolean(ex.trainerLocked),
              why_capsule_es: ex.whyNote ?? null,
              name_es: cat.name_es || null,
              primary_muscle_group: cat.primary_muscle_group || null,
              equipment_type: cat.equipment_type || null,
              gif_storage_path: cat.gif_storage_path || null,
            };
          });
        }
        return { ok: true, day: targetDay };
      },
      async discardMesocycle(_ctx, { mesocycleId, trainerUserId }) {
        const meso = customMesocycles.get(mesocycleId);
        if (!meso) return { ok: false, reason: 'not_found' };
        if (meso.trainer_user_id !== trainerUserId) return { ok: false, reason: 'forbidden' };
        if (meso.approval_status !== 'ai_proposal') return { ok: false, reason: 'conflict' };
        meso.approval_status = 'discarded';
        return { ok: true, row: { id: meso.id, approval_status: 'discarded' } };
      },
      async findClientProfileByUserId(_ctx, userId) {
        if (userId === IDS.clientActiveUserId) {
          return {
            id: IDS.clientActiveProfileId,
            tenant_id: IDS.tenantId,
            user_id: IDS.clientActiveUserId,
            assigned_trainer_id: IDS.trainerId,
            onboarding_state: 'active',
            last_attendance_at: nowIso,
          };
        }
        if (userId === IDS.clientDayZeroUserId) {
          return {
            id: IDS.clientDayZeroProfileId,
            tenant_id: IDS.tenantId,
            user_id: IDS.clientDayZeroUserId,
            assigned_trainer_id: IDS.trainerId,
            onboarding_state: 'day_zero',
            last_attendance_at: null,
          };
        }
        return null;
      },
      async findClientHomeContext(_ctx, userId) {
        if (userId === IDS.clientActiveUserId) {
          return {
            profile: {
              id: IDS.clientActiveProfileId,
              tenant_id: IDS.tenantId,
              user_id: IDS.clientActiveUserId,
              assigned_trainer_id: IDS.trainerId,
              primary_goal: 'Hipertrofia y fuerza general',
              training_days_per_week: 4,
              onboarding_state: 'active',
              full_name: 'Cliente Activo Demo',
              email: 'cliente.activo@sem.fit',
              payment_status: 'paid',
            },
            assignedTrainer: {
              id: IDS.trainerId,
              name: 'Entrenador Mixto Demo',
              fullName: 'Entrenador Mixto Demo',
              onFloor: true,
            },
            weeklySessionsDone: 2,
            activityDates: [todayStr],
          };
        }
        if (userId === IDS.clientDayZeroUserId) {
          return {
            profile: {
              id: IDS.clientDayZeroProfileId,
              tenant_id: IDS.tenantId,
              user_id: IDS.clientDayZeroUserId,
              assigned_trainer_id: IDS.trainerId,
              primary_goal: 'Adaptación biomecánica inicial',
              training_days_per_week: 3,
              onboarding_state: 'day_zero',
              full_name: 'Cliente Día Cero Demo',
              email: 'cliente.dia0@sem.fit',
              payment_status: null,
            },
            assignedTrainer: {
              id: IDS.trainerId,
              name: 'Entrenador Mixto Demo',
              fullName: 'Entrenador Mixto Demo',
              onFloor: true,
            },
            weeklySessionsDone: 0,
            activityDates: [],
          };
        }
        return null;
      },
      async findApprovedActiveMesocycleForClient(_ctx, clientProfileId) {
        if (clientProfileId !== IDS.clientActiveProfileId) return null;
        return {
          id: IDS.mesocycleId,
          tenant_id: IDS.tenantId,
          client_profile_id: IDS.clientActiveProfileId,
          title: 'Mesociclo Base SEM — Adaptación 4 Semanas',
          phase: 'adaptation',
          approval_status: 'approved_by_trainer',
          default_day_id: IDS.routineDayId,
          default_day_index: 1,
          default_day_title: 'Día 1 — Full Body Biomecánico',
          default_day_warmup_protocol_json: [
            {
              id: 'warmup-1',
              exerciseId: IDS.exerciseId1,
              name: 'Movilidad de cadera 90/90',
              sets: 2,
              reps: '8 por lado',
              cue: 'Controla el torso al rotar la cadera.',
              primaryMuscle: 'glutes',
              gifUrl: null,
            },
          ],
          default_day_exercise_count: 3,
        };
      },
      async listDayExercises(_ctx, dayId) {
        if (dayId !== IDS.routineDayId) return [];
        return [
          {
            id: crypto.randomUUID(),
            exercise_id: crypto.randomUUID(),
            order_index: 1,
            sets_count: 3,
            target_reps: '10-12',
            target_weight_kg: 20,
            rest_seconds: 90,
            name_es: 'Sentadilla Goblet',
            primary_muscle_group: 'quadriceps',
            gif_storage_path: 'exercises/global/goblet-squat-heel-elevated.gif',
            why_capsule_es: 'Control articular inicial.',
          },
          {
            id: crypto.randomUUID(),
            exercise_id: crypto.randomUUID(),
            order_index: 2,
            sets_count: 3,
            target_reps: '10-12',
            target_weight_kg: 40,
            rest_seconds: 90,
            name_es: 'Press de Pecho en Máquina',
            primary_muscle_group: 'chest',
            gif_storage_path: 'exercises/global/machine-chest-press.gif',
            why_capsule_es: 'Estabilidad escapular guiada.',
          },
          {
            id: crypto.randomUUID(),
            exercise_id: crypto.randomUUID(),
            order_index: 3,
            sets_count: 3,
            target_reps: '10-12',
            target_weight_kg: 35,
            rest_seconds: 90,
            name_es: 'Remo en Máquina con Apoyo',
            primary_muscle_group: 'back',
            gif_storage_path: 'exercises/global/chest-supported-row-machine.gif',
            why_capsule_es: 'Tracción horizontal sin carga lumbar.',
          },
        ];
      },
      async listPublishedEvents() {
        return [
          {
            id: '99999999-9999-4999-8999-999999999991',
            tenant_id: IDS.tenantId,
            branch_id: IDS.branchId,
            branch_name: 'Sede Central SEM',
            title: 'Reto Biomecánico Diciembre',
            description: 'Evaluación técnica gratuita para miembros activos.',
            event_type: 'challenge',
            starts_at: nowIso,
            ends_at: null,
            banner_storage_path: null,
            is_published: true,
            created_at: nowIso,
          },
        ];
      },
      async findPublishedEventById(_ctx, eventId) {
        if (eventId === '99999999-9999-4999-8999-999999999991') {
          return { id: eventId, tenant_id: IDS.tenantId, title: 'Reto Biomecánico Diciembre' };
        }
        return null;
      },
      async listClientEventRsvps(_ctx, clientProfileId) {
        return globalThis.__testEventRsvps?.get(clientProfileId) || new Map();
      },
      async saveClientEventRsvp(_ctx, { clientProfileId, eventId, reserved }) {
        if (!globalThis.__testEventRsvps) globalThis.__testEventRsvps = new Map();
        if (!globalThis.__testEventRsvps.has(clientProfileId)) {
          globalThis.__testEventRsvps.set(clientProfileId, new Map());
        }
        globalThis.__testEventRsvps.get(clientProfileId).set(eventId, Boolean(reserved));
        return {
          eventId,
          reserved: Boolean(reserved),
          status: reserved ? 'reserved' : 'cancelled',
          reservedAt: new Date().toISOString(),
        };
      },
    };

    const trainerService = createTrainerService({ repo: trainerRepo });
    const routineService = createRoutineService({ repo: routineRepo });
    const receptionService = {
      async generateEntryQr({ auth }) {
        return {
          qrToken: 'sem_entry_v1.eyJ0IjoiZGVtbyJ9.firma-hmac',
          token: 'sem_entry_v1.eyJ0IjoiZGVtbyJ9.firma-hmac',
          tokenType: 'attendance_entry',
          tenantId: auth.tenantId,
          userId: auth.userId,
          branchId: auth.branchId,
          step: 1,
          stepSeconds: 60,
          issuedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 60 * 1000).toISOString(),
          ttlSeconds: 60,
          clientName: 'Cliente Activo Demo',
        };
      },
    };
    const biomechanicsService = {
      async reportClientAbsence({ auth, reasonType, expectedDaysOff }) {
        return { id: 'absence-test', clientProfileId: auth.userId, reasonType, expectedDaysOff };
      },
    };
    app = createApp(undefined, { trainerService, routineService, receptionService, biomechanicsService });

    trainerToken = signAccessToken({
      sub: IDS.trainerId,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'trainer',
    }).token;
    adminToken = signAccessToken({
      sub: IDS.adminId,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'company_admin',
    }).token;
    clientActiveToken = signAccessToken({
      sub: IDS.clientActiveUserId,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'client',
    }).token;
    clientDayZeroToken = signAccessToken({
      sub: IDS.clientDayZeroUserId,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'client',
    }).token;
    kioskToken = signKioskToken({ tenantId: IDS.tenantId, branchId: IDS.branchId }).token;
  });

  test('Portal Entrenador: /queue, /floor/live, /clients, /inbox y /appointments devuelven contratos esperados y bloquean 403 a cliente/kiosco', async () => {
    for (const path of [
      '/api/v1/trainer/queue',
      '/api/v1/trainer/floor/live',
      '/api/v1/trainer/clients',
      '/api/v1/trainer/inbox',
      '/api/v1/trainer/appointments',
    ]) {
      const deniedClient = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${clientActiveToken}`);
      expect(deniedClient.status).toBe(403);
      expect(deniedClient.body.error.codigo).toBe(ERROR_CODES.SIN_PERMISO);

      const deniedKiosk = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${kioskToken}`);
      expect(deniedKiosk.status).toBe(403);

      const okAdmin = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(okAdmin.status).toBe(200);
    }

    const queueRes = await request(app)
      .get('/api/v1/trainer/queue')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(queueRes.status).toBe(200);
    expect(queueRes.body.dato.items).toHaveLength(2);
    expect(queueRes.body.dato.items[0]).toMatchObject({
      callId: 'call-1',
      status: 'queued',
      clientName: 'Cliente Activo Demo',
      machineLabel: 'Zona Peso Libre',
    });
    expect(queueRes.body.dato.items[1].status).toBe('claimed');

    const floorRes = await request(app)
      .get('/api/v1/trainer/floor/live')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(floorRes.status).toBe(200);
    expect(floorRes.body.dato.activeCount).toBe(1);
    expect(floorRes.body.dato.items[0].clientName).toBe('Cliente Activo Demo');
    expect(floorRes.body.dato.items[0].id).toBe('att-1');

    const clientsRes = await request(app)
      .get('/api/v1/trainer/clients')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(clientsRes.status).toBe(200);
    expect(clientsRes.body.dato.items).toHaveLength(2);
    expect(clientsRes.body.dato.items[0]).toMatchObject({
      id: IDS.clientActiveProfileId,
      appState: 'active',
      paymentStatus: 'paid',
    });
    expect(clientsRes.body.dato.items[1]).toMatchObject({
      id: IDS.clientDayZeroProfileId,
      appState: 'day_zero',
      paymentStatus: 'pending',
    });

    const inboxRes = await request(app)
      .get('/api/v1/trainer/inbox')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(inboxRes.status).toBe(200);
    expect(inboxRes.body.dato.items.some((i) => i.type === 'ai_proposal')).toBe(true);
    expect(inboxRes.body.dato.items.some((i) => i.type === 'absence_alert')).toBe(true);

    const apptRes = await request(app)
      .get('/api/v1/trainer/appointments')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(apptRes.status).toBe(200);
    expect(apptRes.body.dato.items).toHaveLength(1);
    expect(apptRes.body.dato.items[0].status).toBe('scheduled');

    const createdAppointment = await request(app)
      .post('/api/v1/trainer/appointments')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        clientProfileId: IDS.clientActiveProfileId,
        appointmentType: 'virtual_checkin',
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        endsAt: new Date(Date.now() + 90000000).toISOString(),
        notes: 'Seguimiento',
      });
    expect(createdAppointment.status).toBe(201);
    const reloadedAppointments = await request(app)
      .get('/api/v1/trainer/appointments')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(reloadedAppointments.body.dato.items.some((item) => item.id === createdAppointment.body.dato.id)).toBe(true);
  });

  test('Portal Cliente: /home, /events y /workouts/today respetan DAY_ZERO vs ACTIVE_PLAN y devuelven ejercicios reales', async () => {
    const homeDayZero = await request(app)
      .get('/api/v1/client/home')
      .set('Authorization', `Bearer ${clientDayZeroToken}`);
    expect(homeDayZero.status).toBe(200);
    expect(homeDayZero.body.dato.state).toBe('DAY_ZERO');
    expect(homeDayZero.body.dato.appState).toBe('day_zero');
    expect(homeDayZero.body.dato.todayPreview).toBeNull();
    expect(homeDayZero.body.dato.streakDays).toBe(0);

    const todayDayZero = await request(app)
      .get('/api/v1/client/workouts/today')
      .set('Authorization', `Bearer ${clientDayZeroToken}`);
    expect(todayDayZero.status).toBe(200);
    expect(todayDayZero.body.dato.state).toBe('DAY_ZERO');
    expect(todayDayZero.body.dato.routine).toBeNull();
    expect(todayDayZero.body.dato.warmup).toEqual([]);
    expect(todayDayZero.body.dato.exercises).toEqual([]);

    const homeActive = await request(app)
      .get('/api/v1/client/home')
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(homeActive.status).toBe(200);
    expect(homeActive.body.dato).toMatchObject({
      state: 'ACTIVE_PLAN',
      appState: 'active',
      weeklySessionsDone: 2,
      weeklySessionsTarget: 4,
      streakDays: 1,
      adherencePct: 50,
      assignedTrainer: {
        id: IDS.trainerId,
        name: 'Entrenador Mixto Demo',
        onFloor: true,
      },
      todayPreview: {
        mesocycleId: IDS.mesocycleId,
        exerciseCount: 3,
      },
    });

    const todayActive = await request(app)
      .get('/api/v1/client/workouts/today')
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(todayActive.status).toBe(200);
    expect(todayActive.body.dato.state).toBe('ACTIVE_PLAN');
    expect(todayActive.body.dato.activeSession).toBeTruthy();
    expect(todayActive.body.dato.activeSession.id).toBeTruthy();
    expect(todayActive.body.dato.warmup).toEqual([
      {
        id: 'warmup-1',
        name: 'Movilidad de cadera 90/90',
        sets: 2,
        reps: '8 por lado',
        cue: 'Controla el torso al rotar la cadera.',
        primaryMuscle: 'glutes',
        gifUrl: null,
      },
    ]);
    expect(todayActive.body.dato.exercises).toHaveLength(3);
    expect(todayActive.body.dato.exercises[0]).toMatchObject({
      name: 'Sentadilla Goblet',
      exerciseName: 'Sentadilla Goblet',
      sets: 3,
      reps: '10-12',
      targetWeightKg: 20,
      weight: 20,
      primaryMuscle: 'quadriceps',
    });

    const eventsRes = await request(app)
      .get('/api/v1/client/events')
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.dato.items).toHaveLength(1);
    expect(eventsRes.body.dato.items[0].title).toBe('Reto Biomecánico Diciembre');
  });

  test('Portal Cliente: POST /absences registra y responde sin 404', async () => {
    const response = await request(app)
      .post('/api/v1/client/absences')
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({ reasonType: 'travel', expectedDaysOff: 5 });
    expect(response.status).toBe(201);
    expect(response.body.dato).toMatchObject({ reasonType: 'travel', expectedDaysOff: 5 });
  });

  test('Portal Cliente: endpoints de sesión activa (/start, /:id/sets, /:id/order, /:id/active-exercise, /:id/finish) devuelven 200', async () => {
    // Bloqueo Day Zero en /start -> 403
    const dayZeroStart = await request(app)
      .post('/api/v1/client/workouts/sessions/start')
      .set('Authorization', `Bearer ${clientDayZeroToken}`)
      .send({});
    expect(dayZeroStart.status).toBe(403);
    expect(dayZeroStart.body.error.codigo).toBe(ERROR_CODES.MODO_DIA_CERO_BLOQUEADO);

    // RBAC: trainer no puede invocar endpoints de sesión del cliente -> 403
    const trainerDenied = await request(app)
      .post('/api/v1/client/workouts/sessions/ses-local/sets')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ logs: [] });
    expect(trainerDenied.status).toBe(403);

    // Cliente activo: iniciar sesión
    const startRes = await request(app)
      .post('/api/v1/client/workouts/sessions/start')
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({});
    expect(startRes.status).toBe(200);
    expect(startRes.body.dato.status).toBe('in_progress');
    const sessionId = startRes.body.dato.sessionId;
    expect(sessionId).toBeTruthy();

    // Registrar series con sessionId retornado y con alias 'ses-local'
    const setsRes = await request(app)
      .post(`/api/v1/client/workouts/sessions/${sessionId}/sets`)
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({
        logs: [
          {
            dayItemId: IDS.exerciseId1,
            setNumber: 1,
            completedReps: 10,
            confirmedWeightKg: 20,
            usedAlternative: false,
          },
        ],
      });
    expect(setsRes.status).toBe(200);
    expect(setsRes.body.dato).toEqual({
      synced: true,
      sessionId,
      savedCount: 1,
    });

    const localSetsRes = await request(app)
      .post('/api/v1/client/workouts/sessions/ses-local/sets')
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({
        logs: [
          {
            exerciseId: IDS.exerciseId1,
            setNumber: 2,
            reps: 12,
            weightKg: 22.5,
          },
        ],
      });
    expect(localSetsRes.status).toBe(200);
    expect(localSetsRes.body.dato).toEqual({
      synced: true,
      sessionId: 'ses-local',
      savedCount: 1,
    });

    // Reordenar ejercicios y actualizar ejercicio activo
    const orderRes = await request(app)
      .patch(`/api/v1/client/workouts/sessions/${sessionId}/order`)
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({ orderedItemIds: [IDS.exerciseId2, IDS.exerciseId1] });
    expect(orderRes.status).toBe(200);
    expect(orderRes.body.dato).toMatchObject({ updated: true, sessionId });

    const activeExRes = await request(app)
      .patch(`/api/v1/client/workouts/sessions/${sessionId}/active-exercise`)
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({ routineExerciseId: IDS.exerciseId2 });
    expect(activeExRes.status).toBe(200);
    expect(activeExRes.body.dato).toEqual({ updated: true, sessionId });

    // Finalizar sesión
    const finishRes = await request(app)
      .post(`/api/v1/client/workouts/sessions/${sessionId}/finish`)
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({
        physicalFeel: 'good',
        floorSupportRating: 'clear',
        rpe: 8,
        notes: 'Buena técnica',
        satisfaction: 5,
      });
    expect(finishRes.status).toBe(200);
    expect(finishRes.body.dato).toMatchObject({
      finished: true,
      sessionId,
      status: 'completed',
    });
  });

  test('Entrenador: /clients/:clientId/profile respeta privacidad admin vs trainer', async () => {
    const trainerRes = await request(app)
      .get(`/api/v1/trainer/clients/${IDS.clientActiveProfileId}/profile`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(trainerRes.status).toBe(200);
    expect(trainerRes.body.dato).toMatchObject({
      id: IDS.clientActiveProfileId,
      fullName: 'Cliente Activo Demo',
      privateNotesCount: 2,
    });
    expect(trainerRes.body.dato.anthropometry).toHaveLength(1);
    expect(trainerRes.body.dato.physicalTests).toHaveLength(1);
    expect(trainerRes.body.dato.inbody).toHaveLength(1);
    expect(trainerRes.body.dato.mesocycles).toHaveLength(1);
    expect(trainerRes.body.dato.privateNotes).toBeUndefined();

    // Admin ve ficha básica/mesociclos pero SIN clínicos ni notas privadas
    const adminRes = await request(app)
      .get(`/api/v1/trainer/clients/${IDS.clientActiveProfileId}/profile`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.dato.anthropometry).toEqual([]);
    expect(adminRes.body.dato.physicalTests).toEqual([]);
    expect(adminRes.body.dato.inbody).toEqual([]);
    expect(adminRes.body.dato.privateNotesCount).toBe(0);
    expect(adminRes.body.dato.privateNotes).toBeUndefined();
  });

  test('Entrenador: Mesociclos (POST, GET, weeks/:weekId/days, PATCH days/:dayId, discard) y /api/v1/exercises', async () => {
    // Alias /api/v1/exercises con ?q= y ?muscle=
    const exRes = await request(app)
      .get('/api/v1/exercises?q=sentadilla&muscle=quadriceps')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(exRes.status).toBe(200);
    expect(exRes.body.datos).toHaveLength(1);
    expect(exRes.body.dato.items).toHaveLength(1);
    expect(exRes.body.dato.items[0].nameEs).toBe('Sentadilla Goblet');

    // Crear mesociclo nuevo
    const createRes = await request(app)
      .post('/api/v1/trainer/mesocycles')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        clientProfileId: IDS.clientActiveProfileId,
        title: 'Mesociclo Fuerza Base',
        phase: 'progression',
        durationWeeks: 2,
        daysPerWeek: 2,
        goal: 'Fuerza máxima segura',
        approvalStatus: 'draft',
      });
    expect(createRes.status).toBe(201);
    const createdMeso = createRes.body.dato;
    expect(createdMeso.approvalStatus).toBe('ai_proposal');
    expect(createdMeso.weeks).toHaveLength(2);
    expect(createdMeso.weeks[0].days).toHaveLength(2);
    expect(createdMeso.weeks[0].days[0].warmupProtocol).toHaveLength(3);

    // Consultar mesociclo completo
    const getRes = await request(app)
      .get(`/api/v1/trainer/mesocycles/${createdMeso.id}`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.dato.id).toBe(createdMeso.id);

    // Agregar nuevo día a la semana 1
    const week1Id = createdMeso.weeks[0].id;
    const addDayRes = await request(app)
      .post(`/api/v1/trainer/mesocycles/${createdMeso.id}/weeks/${week1Id}/days`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ dayNumber: 3, title: 'Día 3 — Empuje Superior', focusLabel: 'chest' });
    expect(addDayRes.status).toBe(201);
    expect(addDayRes.body.dato.dayNumber).toBe(3);
    expect(addDayRes.body.dato.warmupProtocol).toHaveLength(3);

    // Actualizar título, warmupProtocol y ejercicios de un día
    const day1Id = createdMeso.weeks[0].days[0].id;
    const invalidWarmupRes = await request(app)
      .patch(`/api/v1/trainer/mesocycles/${createdMeso.id}/days/${day1Id}`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        warmupProtocol: [{ name: '', sets: 20 }],
      });
    expect(invalidWarmupRes.status).toBe(422);

    const patchDayRes = await request(app)
      .patch(`/api/v1/trainer/mesocycles/${createdMeso.id}/days/${day1Id}`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        title: 'Día 1 — Pierna y Empuje',
        warmupProtocol: [
          {
            exerciseId: IDS.exerciseId1,
            name: 'Activación de cuádriceps sin carga',
            sets: 2,
            reps: 12,
            cue: 'Controla el descenso en 3 segundos',
            primaryMuscle: 'quadriceps',
          },
        ],
        exercises: [
          {
            exerciseId: IDS.exerciseId1,
            sortOrder: 1,
            sets: 4,
            reps: '8-10',
            targetWeightKg: 24,
            restSeconds: 120,
            trainerLocked: true,
            whyNote: 'Fémur largo controlado con talón elevado',
            alternativeExerciseId: IDS.exerciseId2,
          },
        ],
      });
    expect(patchDayRes.status).toBe(200);
    expect(patchDayRes.body.dato.title).toBe('Día 1 — Pierna y Empuje');
    expect(patchDayRes.body.dato.warmupProtocol).toEqual([
      {
        id: `warmup-${IDS.exerciseId1}`,
        exerciseId: IDS.exerciseId1,
        name: 'Activación de cuádriceps sin carga',
        sets: 2,
        reps: '12',
        cue: 'Controla el descenso en 3 segundos',
        primaryMuscle: 'quadriceps',
        gifUrl: null,
      },
    ]);
    expect(patchDayRes.body.dato.exercises).toHaveLength(1);
    expect(patchDayRes.body.dato.exercises[0]).toMatchObject({
      exerciseId: IDS.exerciseId1,
      sets: 4,
      reps: '8-10',
      trainerLocked: true,
      nameEs: 'Sentadilla Goblet',
    });

    // Re-editar el mismo día enviando id explícito debe preservar el id del ejercicio y el warmupProtocol
    const existingRoutineExId = patchDayRes.body.dato.exercises[0].id;
    const patchDayInPlaceRes = await request(app)
      .patch(`/api/v1/trainer/mesocycles/${createdMeso.id}/days/${day1Id}`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        exercises: [
          {
            id: existingRoutineExId,
            exerciseId: IDS.exerciseId1,
            sortOrder: 1,
            sets: 5,
            reps: '6-8',
            targetWeightKg: 30,
            restSeconds: 90,
            trainerLocked: false,
          },
          {
            exerciseId: IDS.exerciseId2,
            sortOrder: 2,
            sets: 3,
            reps: '12',
          },
        ],
      });
    expect(patchDayInPlaceRes.status).toBe(200);
    expect(patchDayInPlaceRes.body.dato.warmupProtocol).toHaveLength(1);
    expect(patchDayInPlaceRes.body.dato.exercises).toHaveLength(2);
    expect(patchDayInPlaceRes.body.dato.exercises[0].id).toBe(existingRoutineExId);
    expect(patchDayInPlaceRes.body.dato.exercises[0].sets).toBe(5);

    // Descartar propuesta
    const discardRes = await request(app)
      .post(`/api/v1/trainer/mesocycles/${createdMeso.id}/discard`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(discardRes.status).toBe(200);
    expect(discardRes.body.dato).toEqual({
      id: createdMeso.id,
      approvalStatus: 'discarded',
    });
  });

  test('Cliente publica llamado al entrenador: aparece en la cola FIFO del portal y puede cancelarlo', async () => {
    const crearRes = await request(app)
      .post('/api/v1/client/trainer-calls')
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({});
    expect(crearRes.status).toBe(201);
    expect(crearRes.body.dato).toMatchObject({
      status: 'queued',
      position: 1,
      clientProfileId: IDS.clientActiveProfileId,
      clientUserId: IDS.clientActiveUserId,
      clientName: 'Cliente Activo Demo',
      exerciseName: 'Sentadilla Goblet',
    });
    expect(crearRes.body.dato.precautionSnapshot).toContain('knee pain');

    const callId = crearRes.body.dato.callId;

    // El entrenador ve el llamado real en su cola
    const colaRes = await request(app)
      .get('/api/v1/trainer/queue')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(colaRes.status).toBe(200);
    const llamadoEnCola = colaRes.body.dato.items.find((item) => item.callId === callId);
    expect(llamadoEnCola).toMatchObject({
      status: 'queued',
      clientName: 'Cliente Activo Demo',
      exerciseName: 'Sentadilla Goblet',
    });

    // Segundo POST no duplica: devuelve el mismo llamado activo
    const duplicadoRes = await request(app)
      .post('/api/v1/client/trainer-calls')
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({});
    expect(duplicadoRes.status).toBe(201);
    expect(duplicadoRes.body.dato.callId).toBe(callId);

    const activoRes = await request(app)
      .get('/api/v1/client/trainer-calls/active')
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(activoRes.status).toBe(200);
    expect(activoRes.body.dato.callId).toBe(callId);

    const cancelarRes = await request(app)
      .delete(`/api/v1/client/trainer-calls/${callId}`)
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(cancelarRes.status).toBe(200);
    expect(cancelarRes.body.dato.status).toBe('cancelled');

    const activoTrasCancelar = await request(app)
      .get('/api/v1/client/trainer-calls/active')
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(activoTrasCancelar.status).toBe(200);
    expect(activoTrasCancelar.body.dato).toBeNull();

    const cancelarDeNuevo = await request(app)
      .delete(`/api/v1/client/trainer-calls/${callId}`)
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(cancelarDeNuevo.status).toBe(404);

    // El entrenador y el kiosco no pueden usar el endpoint de cliente
    for (const token of [trainerToken, kioskToken]) {
      const prohibido = await request(app)
        .post('/api/v1/client/trainer-calls')
        .set('Authorization', `Bearer ${token}`)
        .send({});
      expect(prohibido.status).toBe(403);
    }
  });

  test('Cliente obtiene QR de entrada rotativo real y el endpoint queda restringido a clientes', async () => {
    const qrRes = await request(app)
      .get('/api/v1/client/qr/entry')
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(qrRes.status).toBe(200);
    expect(qrRes.headers['cache-control']).toContain('no-store');
    expect(qrRes.body.dato.qrToken).toMatch(/^sem_entry_v1\./);
    expect(qrRes.body.dato.ttlSeconds).toBe(60);
    expect(qrRes.body.dato.branchId).toBe(IDS.branchId);

    const trainerRes = await request(app)
      .get('/api/v1/client/qr/entry')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(trainerRes.status).toBe(403);
    expect(trainerRes.body.error.codigo).toBe(ERROR_CODES.SIN_PERMISO);
  });

  test('Entrenador: Acciones de cola FIFO (/claim, /release, /stamp, /complete) y mapeo de micro-sellos', async () => {
    const claimRes = await request(app)
      .post(`/api/v1/trainer/queue/${IDS.callId}/claim`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(claimRes.status).toBe(200);
    expect(claimRes.body.dato.status).toBe('claimed');
    expect(claimRes.body.dato.claimedByTrainerId).toBe(IDS.trainerId);

    // Doble claim -> 409
    const doubleClaim = await request(app)
      .post(`/api/v1/trainer/queue/${IDS.callId}/claim`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(doubleClaim.status).toBe(409);

    // Release -> vuelve a queued
    const releaseRes = await request(app)
      .post(`/api/v1/trainer/queue/${IDS.callId}/release`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({});
    expect(releaseRes.status).toBe(200);
    expect(releaseRes.body.dato.status).toBe('queued');

    // Re-claim y stamp con alias frontend 'mastered' -> 'technique_mastered'
    await request(app)
      .post(`/api/v1/trainer/queue/${IDS.callId}/claim`)
      .set('Authorization', `Bearer ${trainerToken}`);

    const stampRes = await request(app)
      .post(`/api/v1/trainer/queue/${IDS.callId}/stamp`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ microStamp: 'mastered' });
    expect(stampRes.status).toBe(200);
    expect(stampRes.body.dato.microStamp).toBe('technique_mastered');

    // Complete con alias 'pain_persists' -> 'persisting_discomfort'
    const completeRes = await request(app)
      .post(`/api/v1/trainer/queue/${IDS.callId}/complete`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ microStamp: 'pain_persists' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.dato.status).toBe('done');
    expect(completeRes.body.dato.microStamp).toBe('persisting_discomfort');
  });

  test('resolvePublicGifUrl y endpoints de ejercicios resuelven gifUrl público en sem-public-assets', async () => {
    expect(resolvePublicGifUrl(null, 'https://proj.supabase.co')).toBeNull();
    expect(resolvePublicGifUrl('', 'https://proj.supabase.co')).toBeNull();
    expect(resolvePublicGifUrl('exercises/squat.gif', '')).toBeNull();
    expect(
      resolvePublicGifUrl('https://cdn.example.com/squat.gif', '')
    ).toBe('https://cdn.example.com/squat.gif');
    expect(
      resolvePublicGifUrl('data:image/gif;base64,R0lGODlh', '')
    ).toBe('data:image/gif;base64,R0lGODlh');
    expect(
      resolvePublicGifUrl('blob:https://app.sem.fit/123', '')
    ).toBe('blob:https://app.sem.fit/123');
    expect(
      resolvePublicGifUrl('/exercises/global/goblet-squat.gif', 'https://proj.supabase.co/')
    ).toBe(
      'https://proj.supabase.co/storage/v1/object/public/sem-public-assets/exercises/global/goblet-squat.gif'
    );

    const exRes = await request(app)
      .get('/api/v1/exercises?q=sentadilla')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(exRes.status).toBe(200);
    const firstCatalogEx = exRes.body.dato.items[0];
    expect(firstCatalogEx).toHaveProperty('gifUrl');
    expect(firstCatalogEx.gifUrl).toBe(resolvePublicGifUrl(firstCatalogEx.gifStoragePath));

    const todayRes = await request(app)
      .get('/api/v1/client/workouts/today')
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(todayRes.status).toBe(200);
    const firstTodayEx = todayRes.body.dato.exercises[0];
    expect(firstTodayEx).toHaveProperty('gifUrl');
    expect(firstTodayEx.gifUrl).toBe(resolvePublicGifUrl(firstTodayEx.gifStoragePath));
  });

  test('Portal Cliente: POST /api/v1/client/events/:eventId/rsvp persiste reserva y GET /events refleja reserved: true y location', async () => {
    const eventId = '99999999-9999-4999-8999-999999999991';
    const rsvpRes = await request(app)
      .post(`/api/v1/client/events/${eventId}/rsvp`)
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({ reserved: true });

    expect(rsvpRes.status).toBe(200);
    expect(rsvpRes.body.dato.eventId).toBe(eventId);
    expect(rsvpRes.body.dato.reserved).toBe(true);

    const listAfter = await request(app)
      .get('/api/v1/client/events')
      .set('Authorization', `Bearer ${clientActiveToken}`);
    expect(listAfter.status).toBe(200);
    expect(listAfter.body.dato.items[0].reserved).toBe(true);
    expect(listAfter.body.dato.items[0].location).toBe('Sede Central SEM');

    const missingRes = await request(app)
      .post('/api/v1/client/events/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/rsvp')
      .set('Authorization', `Bearer ${clientActiveToken}`)
      .send({ reserved: true });
    expect(missingRes.status).toBe(404);
  });
});
