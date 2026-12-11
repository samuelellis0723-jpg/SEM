jest.mock('../../src/config/env', () => ({
  env: {
    IS_TEST: false,
    IS_PRODUCTION: false,
    DATABASE_URL: 'postgres://mock',
    JWT_ACCESS_SECRET: 'x'.repeat(32),
    FRONTEND_ORIGINS: [],
  },
}));

const mockQuery = jest.fn();
jest.mock('../../src/db/pool', () => ({
  getPool: () => ({ query: mockQuery }),
}));

const { verifySessionAgainstDb, KIOSK_SCOPE } = require('../../src/middlewares/auth');

const TENANT = '11111111-1111-4111-8111-111111111111';
const baseRow = {
  is_active: true,
  deleted_at: null,
  is_platform_super_admin: false,
  token_version: 1,
  is_revoked: false,
  membership_role: 'trainer',
  membership_status: 'active',
  tenant_status: 'active',
};
const decoded = { sub: 'user-1', jti: 'jti-1', activeTenantId: TENANT, tokenVersion: 1, role: 'trainer' };

beforeEach(() => mockQuery.mockReset());

describe('verifySessionAgainstDb — una sola consulta por petición', () => {
  test('camino feliz: 1 consulta y rol proveniente de la membresía', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...baseRow, membership_role: 'company_admin' }] });
    const out = await verifySessionAgainstDb(decoded);
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(out).toEqual({ role: 'company_admin', isSuperAdmin: false });
  });

  test.each([
    ['token revocado', { is_revoked: true }, 'REVOKED_TOKEN'],
    ['usuario inactivo', { is_active: false }, 'USER_INACTIVE'],
    ['usuario eliminado', { deleted_at: new Date() }, 'USER_INACTIVE'],
    ['token_version distinta', { token_version: 2 }, 'REVOKED_TOKEN'],
    ['membresía inactiva', { membership_status: 'suspended' }, 'MEMBERSHIP_INACTIVE'],
    ['sin membresía', { membership_role: null, membership_status: null, tenant_status: null }, 'MEMBERSHIP_INACTIVE'],
    ['tenant suspendido', { tenant_status: 'suspended' }, 'MEMBERSHIP_INACTIVE'],
  ])('rechaza: %s', async (_n, patch, code) => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...baseRow, ...patch }] });
    await expect(verifySessionAgainstDb(decoded)).rejects.toMatchObject({ code });
  });

  test('usuario inexistente => USER_INACTIVE', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    await expect(verifySessionAgainstDb(decoded)).rejects.toMatchObject({ code: 'USER_INACTIVE' });
  });

  test('super-admin sin tenant activo no exige membresía', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ ...baseRow, is_platform_super_admin: true, membership_role: null, membership_status: null, tenant_status: null }],
    });
    const out = await verifySessionAgainstDb({
      sub: 'sa', jti: 'j', tokenVersion: 1, role: 'platform_super_admin',
    });
    expect(out).toEqual({ role: 'platform_super_admin', isSuperAdmin: true });
  });

  test('kiosk: solo consulta la lista de revocación', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const out = await verifySessionAgainstDb({ scope: KIOSK_SCOPE, jti: 'k1', sub: 'kiosk:b' });
    expect(out).toBeNull();
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][0]).toMatch(/revoked_tokens/);

    mockQuery.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });
    await expect(
      verifySessionAgainstDb({ scope: KIOSK_SCOPE, jti: 'k1', sub: 'kiosk:b' })
    ).rejects.toMatchObject({ code: 'REVOKED_TOKEN' });
  });
});
