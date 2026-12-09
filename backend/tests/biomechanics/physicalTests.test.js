const { createBiomechanicsService } = require('../../src/services/biomechanicsService');

describe('Tests físicos del cliente — acumulación de historial', () => {
  test('dos registros consecutivos de la misma categoría se acumulan en lugar de sobrescribirse', async () => {
    const store = [];

    const repo = {
      async findClientProfile(_ctx, clientProfileId) {
        return { id: clientProfileId, assigned_trainer_id: 'trainer-1' };
      },
      async insertPhysicalTest(ctx, data) {
        const row = {
          id: `pt-${store.length + 1}`,
          tenant_id: ctx.tenantId,
          client_profile_id: data.clientProfileId,
          test_category: data.testCategory,
          status: data.status || 'completed',
          results_json: data.results || {},
          computed_metrics_json: data.computedMetrics || {},
          joint_flags_json: data.jointFlags || [],
          evaluated_at: data.evaluatedAt || new Date().toISOString(),
        };
        store.push(row);
        return row;
      },
      async listPhysicalTests(_ctx, { clientProfileId }) {
        return store
          .filter((registro) => registro.client_profile_id === clientProfileId)
          .slice()
          .reverse();
      },
    };

    const service = createBiomechanicsService({
      repo,
      storageAdapter: { isConfigured: () => false },
    });
    const auth = {
      tenantId: 'tenant-test',
      userId: 'trainer-1',
      role: 'trainer',
      branchId: 'branch-test',
    };

    const primero = await service.createPhysicalTest({
      auth,
      clientProfileId: 'client-1',
      payload: {
        testCategory: 'mobility',
        status: 'completed',
        results: { summary: 'Movilidad limitada de tobillo' },
        jointFlags: ['ankle_limited'],
      },
    });

    const segundo = await service.createPhysicalTest({
      auth,
      clientProfileId: 'client-1',
      payload: {
        testCategory: 'mobility',
        status: 'completed',
        results: { summary: 'Movilidad normal de tobillo' },
        jointFlags: [],
      },
    });

    const historial = await service.listPhysicalTests({
      auth,
      clientProfileId: 'client-1',
    });

    expect(primero.id).not.toBe(segundo.id);
    expect(historial).toHaveLength(2);
    expect(historial.every((registro) => registro.test_category === 'mobility')).toBe(true);
    expect(historial.map((registro) => registro.id)).toEqual([segundo.id, primero.id]);
  });
});
