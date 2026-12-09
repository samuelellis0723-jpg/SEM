const {
  filterSafeExercises,
  validateNoNullHallucination,
  validateLockedExercisesPreserved,
  applyDeterministicRampMode,
} = require('../../src/ai/biomechanicalPrefilter');

describe('Motor biomecánico determinista ($0) — biomechanicalPrefilter', () => {
  const sampleCatalog = [
    {
      id: 'ex-barbell-back-squat',
      name_es: 'Sentadilla trasera con barra',
      name_en: 'Barbell Back Squat',
      equipment_type: 'barbell',
      movement_pattern: 'knee_dominant',
      contraindications_json: ['lumbar_pain', 'knee_pain', 'hypertension_valsalva'],
      default_alternative_exercise_id: 'ex-leg-press',
      is_active: true,
    },
    {
      id: 'ex-overhead-press',
      name_es: 'Press militar con barra',
      name_en: 'Barbell Overhead Press',
      equipment_type: 'barbell',
      movement_pattern: 'push_vertical',
      contraindications_json: ['shoulder_impingement', 'hypertension_valsalva'],
      default_alternative_exercise_id: 'ex-landmine-press',
      is_active: true,
    },
    {
      id: 'ex-leg-press',
      name_es: 'Prensa de piernas en máquina',
      name_en: 'Machine Leg Press',
      equipment_type: 'machine',
      movement_pattern: 'knee_dominant',
      contraindications_json: ['hypertension_valsalva'],
      default_alternative_exercise_id: 'ex-goblet-squat',
      is_active: true,
    },
    {
      id: 'ex-goblet-squat',
      name_es: 'Sentadilla goblet con mancuerna',
      name_en: 'Dumbbell Goblet Squat',
      equipment_type: 'dumbbell',
      movement_pattern: 'knee_dominant',
      contraindications_json: ['knee_pain'],
      default_alternative_exercise_id: 'ex-glute-bridge',
      is_active: true,
    },
    {
      id: 'ex-glute-bridge',
      name_es: 'Puente de glúteo en colchoneta',
      name_en: 'Floor Glute Bridge',
      equipment_type: 'bodyweight',
      movement_pattern: 'hip_hinge',
      contraindications_json: [],
      default_alternative_exercise_id: null,
      is_active: true,
    },
    {
      id: 'ex-landmine-press',
      name_es: 'Press landmine unilateral',
      name_en: 'Single-Arm Landmine Press',
      equipment_type: 'barbell',
      movement_pattern: 'push_vertical',
      contraindications_json: [],
      default_alternative_exercise_id: 'ex-incline-db-press',
      is_active: true,
    },
    {
      id: 'ex-incline-db-press',
      name_es: 'Press inclinado con mancuernas',
      name_en: 'Incline Dumbbell Press',
      equipment_type: 'dumbbell',
      movement_pattern: 'push_horizontal',
      contraindications_json: [],
      default_alternative_exercise_id: null,
      is_active: true,
    },
    {
      id: 'ex-seated-cable-row',
      name_es: 'Remo sentado en polea',
      name_en: 'Seated Cable Row',
      equipment_type: 'machine',
      movement_pattern: 'pull_horizontal',
      contraindications_json: [],
      default_alternative_exercise_id: 'ex-chest-supported-row',
      is_active: true,
    },
    {
      id: 'ex-chest-supported-row',
      name_es: 'Remo con pecho apoyado',
      name_en: 'Chest-Supported Dumbbell Row',
      equipment_type: 'dumbbell',
      movement_pattern: 'pull_horizontal',
      contraindications_json: [],
      default_alternative_exercise_id: null,
      is_active: true,
    },
    {
      id: 'ex-retired-machine',
      name_es: 'Máquina retirada',
      name_en: 'Retired Machine',
      equipment_type: 'machine',
      movement_pattern: 'isolation',
      contraindications_json: [],
      is_active: false,
    },
  ];

  describe('BIO-01 y BIO-03 — filterSafeExercises', () => {
    test('bloquea ejercicios contraindicados por banderas médicas (objeto) y articulares (array) devolviendo razón exacta', () => {
      const result = filterSafeExercises({
        catalog: sampleCatalog,
        medicalFlags: {
          hypertension_valsalva: true,
          asthma_controlled: false,
        },
        jointFlags: ['lumbar_pain', 'shoulder_impingement'],
        anthropometry: {
          lever_lower_vs_upper: 'long_femur',
          lever_arms_vs_torso: null,
          lever_neck_profile: null,
        },
      });

      const allowedIds = result.allowedExercises.map((ex) => ex.id);
      const blockedById = Object.fromEntries(
        result.blockedExercises.map((item) => [item.exercise_id, item])
      );

      expect(allowedIds).toEqual([
        'ex-goblet-squat',
        'ex-glute-bridge',
        'ex-landmine-press',
        'ex-incline-db-press',
        'ex-seated-cable-row',
        'ex-chest-supported-row',
      ]);

      expect(blockedById['ex-barbell-back-squat']).toMatchObject({
        exercise_id: 'ex-barbell-back-squat',
        matchedFlags: expect.arrayContaining(['lumbar_pain', 'hypertension_valsalva']),
      });
      expect(blockedById['ex-barbell-back-squat'].reason).toMatch(/lumbar_pain/);
      expect(blockedById['ex-barbell-back-squat'].reason).toMatch(/hypertension_valsalva/);

      expect(blockedById['ex-overhead-press']).toMatchObject({
        exercise_id: 'ex-overhead-press',
        matchedFlags: expect.arrayContaining(['shoulder_impingement', 'hypertension_valsalva']),
      });
      expect(blockedById['ex-leg-press']).toMatchObject({
        exercise_id: 'ex-leg-press',
        matchedFlags: ['hypertension_valsalva'],
      });
      expect(blockedById['ex-retired-machine'].reason).toMatch(/inactivo/i);
      expect(result.measuredFields).toContain('lever_lower_vs_upper');
    });

    test('incluye medidas no nulas de measurements_cm dentro de measuredFields', () => {
      const result = filterSafeExercises({
        catalog: sampleCatalog.slice(0, 2),
        medicalFlags: {},
        jointFlags: [],
        anthropometry: {
          lever_lower_vs_upper: 'balanced',
          measurements_cm: {
            waist_cm: 78,
            femur_cm: null,
          },
        },
      });

      expect(result.measuredFields).toEqual(
        expect.arrayContaining(['lever_lower_vs_upper', 'measurements_cm.waist_cm'])
      );
      expect(result.measuredFields).not.toContain('measurements_cm.femur_cm');
    });

    test('soporta banderas como arrays de objetos y contraindications alternativas', () => {
      const customCatalog = [
        {
          exercise_id: 'ex-1',
          name_es: 'Extensión de rodilla',
          contraindications: ['KNEE_PAIN'],
        },
        {
          exercise_id: 'ex-2',
          name_es: 'Remo neutro',
          contraindications: [],
        },
      ];

      const result = filterSafeExercises({
        catalog: customCatalog,
        medicalFlags: [{ code: 'knee_pain', active: true }, { code: 'old_flag', active: false }],
        jointFlags: [{ flag: 'ankle_sprain' }],
        anthropometry: null,
      });

      expect(result.allowedExercises).toHaveLength(1);
      expect(result.allowedExercises[0].exercise_id).toBe('ex-2');
      expect(result.blockedExercises).toHaveLength(1);
      expect(result.blockedExercises[0].matchedFlags).toEqual(['knee_pain']);
    });

    test('BIO-03: ejercicios en máquina permitidos conservan alternativa equivalente validada dentro del subconjunto seguro', () => {
      const result = filterSafeExercises({
        catalog: sampleCatalog,
        medicalFlags: {},
        jointFlags: ['knee_pain'],
        anthropometry: {},
      });

      const allowedIds = new Set(result.allowedExercises.map((ex) => ex.id));
      const cableRow = result.allowedExercises.find((ex) => ex.id === 'ex-seated-cable-row');
      const legPress = result.allowedExercises.find((ex) => ex.id === 'ex-leg-press');

      expect(cableRow).toBeDefined();
      expect(allowedIds.has(cableRow.default_alternative_exercise_id)).toBe(true);

      // En Prensa de piernas, su alternativa por defecto (ex-goblet-squat) fue bloqueada por knee_pain,
      // por lo que el prefiltro limpia o reasigna la alternativa insegura para no filtrar un ejercicio contraindicado.
      expect(legPress).toBeDefined();
      expect(legPress.default_alternative_exercise_id).not.toBe('ex-goblet-squat');
      if (legPress.default_alternative_exercise_id) {
        expect(allowedIds.has(legPress.default_alternative_exercise_id)).toBe(true);
      }
    });

    test('maneja catálogo vacío o ausente sin lanzar errores', () => {
      const result = filterSafeExercises({});
      expect(result.allowedExercises).toEqual([]);
      expect(result.blockedExercises).toEqual([]);
      expect(result.activeFlags).toEqual([]);
    });
  });

  describe('BIO-02 — validateNoNullHallucination (candado anti-alucinación ES/EN)', () => {
    test('rechaza cápsula en español que cita fémur/piernas largas cuando lever_lower_vs_upper es null', () => {
      const check = validateNoNullHallucination({
        whyCapsule:
          'Elegimos prensa inclinada porque tienes un fémur largo respecto al torso y así reducimos estrés lumbar.',
        anthropometry: {
          lever_lower_vs_upper: null,
          lever_arms_vs_torso: 'balanced',
          lever_neck_profile: 'balanced',
        },
      });

      expect(check.valid).toBe(false);
      expect(check.violations.length).toBeGreaterThan(0);
      expect(check.violations[0].field).toBe('lever_lower_vs_upper');
    });

    test('rechaza cápsula en inglés que cita long arms cuando lever_arms_vs_torso es null', () => {
      const check = validateNoNullHallucination({
        whyCapsule:
          'Dumbbell floor press protects your shoulder joint given your long arms relative to your torso.',
        anthropometry: {
          lever_lower_vs_upper: 'balanced',
          lever_arms_vs_torso: null,
          lever_neck_profile: 'balanced',
        },
      });

      expect(check.valid).toBe(false);
      expect(check.violations.some((v) => v.field === 'lever_arms_vs_torso')).toBe(true);
    });

    test('rechaza cápsula ES/EN que cita cuello/neck cuando lever_neck_profile es undefined o null', () => {
      const check = validateNoNullHallucination({
        whyCapsule: {
          es: 'Evitamos carga axial directa por tu perfil de cuello corto.',
          en: 'We avoid direct axial loading due to your short neck profile.',
        },
        anthropometry: {
          lever_lower_vs_upper: 'balanced',
          lever_arms_vs_torso: 'balanced',
          lever_neck_profile: undefined,
        },
      });

      expect(check.valid).toBe(false);
      expect(check.violations.some((v) => v.field === 'lever_neck_profile' && v.language === 'es')).toBe(true);
      expect(check.violations.some((v) => v.field === 'lever_neck_profile' && v.language === 'en')).toBe(true);
    });

    test('rechaza cuando measurements_cm contiene segmentos en null y la cápsula los cita (tibia, cintura, envergadura, fémur en cm)', () => {
      const checkTibia = validateNoNullHallucination({
        whyCapsule: 'Tu tibia corta favorece una sentadilla más vertical.',
        anthropometry: {
          lever_lower_vs_upper: 'balanced',
          measurements_cm: {
            tibia_cm: null,
            waist_cm: 78,
          },
        },
      });
      expect(checkTibia.valid).toBe(false);
      expect(checkTibia.violations.some((v) => v.field === 'measurements_cm.tibia_cm')).toBe(true);

      const checkFemurCm = validateNoNullHallucination({
        whyCapsule: 'Con un fémur de 48 cm conviene elevar talones.',
        anthropometry: {
          lever_lower_vs_upper: 'long_femur',
          measurements_cm: {
            femur_cm: null,
          },
        },
      });
      expect(checkFemurCm.valid).toBe(false);
      expect(checkFemurCm.violations.some((v) => v.field === 'measurements_cm.femur_cm')).toBe(true);

      const checkCustomCm = validateNoNullHallucination({
        whyCapsule: 'Ajustamos la barra según tu clavicula.',
        anthropometry: {
          measurements_cm: {
            clavicula_cm: null,
          },
        },
      });
      expect(checkCustomCm.valid).toBe(false);
      expect(checkCustomCm.violations.some((v) => v.field === 'measurements_cm.clavicula_cm')).toBe(true);
    });

    test('rechaza cita a métricas clínicas/InBody en null (body_fat_pct, inbody_score)', () => {
      const check = validateNoNullHallucination({
        whyCapsule: 'Dado tu porcentaje de grasa corporal y tu resultado InBody priorizamos hipertrofia.',
        anthropometry: {
          lever_lower_vs_upper: 'balanced',
          body_fat_pct: null,
          inbody_score: null,
        },
      });

      expect(check.valid).toBe(false);
      expect(check.violations.map((v) => v.field)).toEqual(
        expect.arrayContaining(['body_fat_pct', 'inbody_score'])
      );
    });

    test('aprueba cápsula bilingüe que solo cita palancas medidas (no nulas) o pruebas físicas reales', () => {
      const check = validateNoNullHallucination({
        whyCapsule: {
          es: 'Al contar con fémur largo confirmado en evaluación, la prensa con pies altos protege tu zona lumbar.',
          en: 'With a confirmed long femur in your assessment, high-foot leg press keeps lumbar torque low.',
        },
        anthropometry: {
          lever_lower_vs_upper: 'long_femur',
          lever_arms_vs_torso: null,
          lever_neck_profile: null,
          measurements_cm: {
            femur_cm: null,
            tibia_cm: null,
          },
        },
      });

      expect(check).toEqual({ valid: true, violations: [] });
    });

    test('cuando anthropometry es null, rechaza menciones a palancas pero aprueba justificación basada en patrón de movimiento', () => {
      const badCheck = validateNoNullHallucination({
        whyCapsule: 'Ideal por tus brazos largos.',
        anthropometry: null,
      });
      expect(badCheck.valid).toBe(false);

      const goodCheck = validateNoNullHallucination({
        whyCapsule: 'Fortalece el patrón de empuje horizontal con estabilidad escapular controlada.',
        anthropometry: null,
      });
      expect(goodCheck).toEqual({ valid: true, violations: [] });
    });

    test('retorna valid: true cuando whyCapsule está vacío o null e ignora claves _cm vacías', () => {
      expect(validateNoNullHallucination({ whyCapsule: null, anthropometry: {} })).toEqual({
        valid: true,
        violations: [],
      });
      expect(
        validateNoNullHallucination({
          whyCapsule: 'Movimiento seguro de control motor.',
          anthropometry: { measurements_cm: { _cm: null } },
        })
      ).toEqual({ valid: true, violations: [] });
    });
  });

  describe('IA-04 — validateLockedExercisesPreserved (candado 🔒)', () => {
    const previousExercises = [
      {
        id: 'row-1',
        exercise_id: 'ex-landmine-press',
        sets_count: 4,
        target_reps: '8-10',
        target_weight_kg: 30,
        is_locked_by_trainer: true,
      },
      {
        id: 'row-2',
        exercise_id: 'ex-seated-cable-row',
        sets_count: 3,
        target_reps: '12',
        target_weight_kg: 45,
        is_locked_by_trainer: false,
      },
    ];

    test('aprueba cuando ejercicios con 🔒 permanecen idénticos y los desbloqueados cambian libremente', () => {
      const proposedExercises = [
        {
          id: 'row-1',
          exercise_id: 'ex-landmine-press',
          sets_count: 4,
          target_reps: '8-10',
          target_weight_kg: 30.0,
          is_locked_by_trainer: true,
        },
        {
          id: 'row-2',
          exercise_id: 'ex-chest-supported-row',
          sets_count: 4,
          target_reps: '10-12',
          target_weight_kg: 22.5,
          is_locked_by_trainer: false,
        },
      ];

      expect(
        validateLockedExercisesPreserved({ previousExercises, proposedExercises })
      ).toEqual({ valid: true, violations: [] });
    });

    test('rechaza cuando un ejercicio con 🔒 es eliminado', () => {
      const proposedExercises = [
        {
          id: 'row-2',
          exercise_id: 'ex-seated-cable-row',
          sets_count: 3,
          target_reps: '12',
          target_weight_kg: 45,
          is_locked_by_trainer: false,
        },
      ];

      const result = validateLockedExercisesPreserved({ previousExercises, proposedExercises });
      expect(result.valid).toBe(false);
      expect(result.violations[0].type).toBe('LOCKED_EXERCISE_REMOVED');
    });

    test('rechaza cuando un ejercicio con 🔒 cambia de exercise_id, series, reps o carga', () => {
      const replaced = validateLockedExercisesPreserved({
        previousExercises,
        proposedExercises: [
          { ...previousExercises[0], exercise_id: 'ex-incline-db-press' },
          previousExercises[1],
        ],
      });
      expect(replaced.valid).toBe(false);
      expect(replaced.violations.some((v) => v.type === 'LOCKED_EXERCISE_REPLACED')).toBe(true);

      const modifiedMetrics = validateLockedExercisesPreserved({
        previousExercises,
        proposedExercises: [
          {
            ...previousExercises[0],
            sets_count: 3,
            target_reps: '12',
            target_weight_kg: 25,
          },
          previousExercises[1],
        ],
      });
      expect(modifiedMetrics.valid).toBe(false);
      expect(modifiedMetrics.violations.map((v) => v.field)).toEqual(
        expect.arrayContaining(['sets_count', 'target_reps', 'target_weight_kg'])
      );
    });

    test('soporta emparejamiento por exercise_id cuando las filas no tienen id de fila', () => {
      const prev = [
        {
          exerciseId: 'ex-glute-bridge',
          sets: 3,
          targetReps: '15',
          targetWeightKg: null,
          isLocked: true,
        },
      ];
      const ok = validateLockedExercisesPreserved({
        previousExercises: prev,
        proposedExercises: [
          {
            exerciseId: 'ex-glute-bridge',
            sets: 3,
            targetReps: '15',
            targetWeightKg: undefined,
            isLocked: true,
          },
        ],
      });
      expect(ok.valid).toBe(true);
    });
  });

  describe('IA-05 — applyDeterministicRampMode (< 21 días $0 vs >= 21 días)', () => {
    const baseExercises = [
      {
        id: 'r1',
        exercise_id: 'ex-leg-press',
        sets_count: 4,
        target_reps: '10',
        target_weight_kg: 65,
      },
      {
        id: 'r2',
        exercise_id: 'ex-glute-bridge',
        sets_count: 3,
        target_reps: '15',
        target_weight_kg: null,
      },
      {
        id: 'r3',
        exercise_id: 'ex-plank',
        sets_count: 1,
        target_reps: '45s',
        target_weight_kg: 0,
      },
    ];

    test('ausencia de 10 días (< 21 d): aplica -15% redondeado a 0.5 kg en carga y -1 serie (mín 1) sin carga, con 0 IA', () => {
      const result = applyDeterministicRampMode({
        exercises: baseExercises,
        daysAbsent: 10,
      });

      expect(result.rampApplied).toBe(true);
      expect(result.requiresTrainerClickForAiReadaptation).toBe(false);
      expect(result.aiInvoked).toBe(false);

      // 65 * 0.85 = 55.25 -> redondeado a 0.5 kg = 55.5 kg
      expect(result.exercises[0].target_weight_kg).toBe(55.5);
      expect(result.exercises[0].sets_count).toBe(4);

      // Sin carga: -1 serie (3 -> 2)
      expect(result.exercises[1].target_weight_kg).toBeNull();
      expect(result.exercises[1].sets_count).toBe(2);

      // Sin carga con 1 serie: respeta mínimo de 1
      expect(result.exercises[2].sets_count).toBe(1);
    });

    test('soporta rampConfig personalizado (mode: "both" y mode: "sets")', () => {
      const both = applyDeterministicRampMode({
        exercises: [baseExercises[0]],
        daysAbsent: 14,
        rampConfig: { mode: 'both', weightReductionPct: 20, setsReduction: 1 },
      });
      expect(both.exercises[0].target_weight_kg).toBe(52);
      expect(both.exercises[0].sets_count).toBe(3);

      const setsOnly = applyDeterministicRampMode({
        exercises: [baseExercises[0]],
        daysAbsent: 12,
        rampConfig: { mode: 'sets', setsReduction: 2 },
      });
      expect(setsOnly.exercises[0].target_weight_kg).toBe(65);
      expect(setsOnly.exercises[0].sets_count).toBe(2);
    });

    test('daysAbsent === 0 no aplica reducción ni solicita readaptación IA', () => {
      const result = applyDeterministicRampMode({
        exercises: baseExercises,
        daysAbsent: 0,
      });
      expect(result.rampApplied).toBe(false);
      expect(result.requiresTrainerClickForAiReadaptation).toBe(false);
      expect(result.exercises[0].target_weight_kg).toBe(65);
    });

    test('ausencia >= 21 días devuelve requiresTrainerClickForAiReadaptation: true sin invocar IA automáticamente', () => {
      const result = applyDeterministicRampMode({
        exercises: baseExercises,
        daysAbsent: 21,
      });

      expect(result.rampApplied).toBe(false);
      expect(result.requiresTrainerClickForAiReadaptation).toBe(true);
      expect(result.aiInvoked).toBe(false);
      expect(result.exercises[0].target_weight_kg).toBe(65);
      expect(result.exercises[1].sets_count).toBe(3);
    });

    test('rechaza daysAbsent negativo o inválido', () => {
      expect(() =>
        applyDeterministicRampMode({ exercises: baseExercises, daysAbsent: -3 })
      ).toThrow();
      expect(() =>
        applyDeterministicRampMode({ exercises: baseExercises, daysAbsent: Number.NaN })
      ).toThrow();
    });
  });
});
