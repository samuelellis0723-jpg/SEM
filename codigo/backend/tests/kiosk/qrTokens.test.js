const {
  PWA_INVITE_PREFIX,
  ATTENDANCE_QR_PREFIX,
  PWA_INVITE_TTL_MS,
  ATTENDANCE_STEP_SECONDS,
  QR_ERROR_CODES,
  generatePwaInviteToken,
  hashPwaInviteToken,
  verifyPwaInviteTokenFormat,
  generateAttendanceQrToken,
  verifyAttendanceQrToken,
} = require('../../src/utils/qrTokens');

const TEST_SECRET = 'sem-test-attendance-hmac-secret-key-256bits-strong';
const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const BRANCH_1 = '33333333-3333-4333-8333-333333333333';
const USER_1 = '44444444-4444-4444-8444-444444444444';

describe('Suite C — Separación Criptográfica de los Dos QR (qrTokens)', () => {
  describe('QR de Acceso a la PWA (256 bits, prefijo sem_pwa_v1., hash SHA-256, TTL 48 h)', () => {
    test('genera token de 256 bits con prefijo sem_pwa_v1., hash SHA-256 y expiración exacta de 48 h', () => {
      const fixedNow = Date.UTC(2026, 11, 4, 10, 0, 0);
      const invite = generatePwaInviteToken({ nowMs: fixedNow });

      expect(invite.token.startsWith(PWA_INVITE_PREFIX)).toBe(true);
      expect(invite.tokenType).toBe('pwa_invite');

      // 32 bytes (256 bits) en base64url = 43 caracteres
      const rawPart = invite.token.slice(PWA_INVITE_PREFIX.length);
      expect(rawPart).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(Buffer.from(rawPart, 'base64url').length).toBe(32);

      // Hash SHA-256 hex de 64 caracteres determinista
      expect(invite.tokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(hashPwaInviteToken(invite.token)).toBe(invite.tokenHash);
      expect(invite.tokenHash).not.toBe(invite.token);

      // Expiración exacta de 48 h
      expect(invite.ttlSeconds).toBe(48 * 60 * 60);
      expect(invite.expiresAtMs - fixedNow).toBe(PWA_INVITE_TTL_MS);
      expect(new Date(invite.expiresAt).getTime()).toBe(fixedNow + 48 * 60 * 60 * 1000);

      // Dos invocaciones consecutivas producen tokens distintos (entropía CSPRNG) y soporta reloj por defecto
      const second = generatePwaInviteToken();
      expect(second.token).not.toBe(invite.token);
      expect(second.tokenHash).not.toBe(invite.tokenHash);
      expect(second.ttlSeconds).toBe(48 * 60 * 60);
    });

    test('verifyPwaInviteTokenFormat valida formato correcto, expiración opcional y rechaza malformados', () => {
      const fixedNow = Date.UTC(2026, 11, 4, 10, 0, 0);
      const invite = generatePwaInviteToken({ nowMs: fixedNow });

      const ok = verifyPwaInviteTokenFormat(invite.token);
      expect(ok.valid).toBe(true);
      expect(ok.tokenType).toBe('pwa_invite');
      expect(ok.tokenHash).toBe(invite.tokenHash);

      // Dentro de 48 h (ISO y numérico) es válido; después de 48 h devuelve QR_EXPIRED
      const withinTtl = verifyPwaInviteTokenFormat(invite.token, {
        expiresAt: invite.expiresAt,
        nowMs: fixedNow + PWA_INVITE_TTL_MS,
      });
      expect(withinTtl.valid).toBe(true);

      const liveInvite = generatePwaInviteToken();
      const withinNumericTtl = verifyPwaInviteTokenFormat(liveInvite.token, {
        expiresAt: liveInvite.expiresAtMs,
      });
      expect(withinNumericTtl.valid).toBe(true);

      const expired = verifyPwaInviteTokenFormat(invite.token, {
        expiresAt: invite.expiresAt,
        nowMs: fixedNow + PWA_INVITE_TTL_MS + 1,
      });
      expect(expired.valid).toBe(false);
      expect(expired.code).toBe(QR_ERROR_CODES.QR_EXPIRED);

      // Formatos inválidos
      expect(verifyPwaInviteTokenFormat('').code).toBe(QR_ERROR_CODES.QR_INVALID_FORMAT);
      expect(verifyPwaInviteTokenFormat(null).code).toBe(QR_ERROR_CODES.QR_INVALID_FORMAT);
      expect(verifyPwaInviteTokenFormat('sem_pwa_v1.corto').code).toBe(QR_ERROR_CODES.QR_INVALID_FORMAT);
      expect(verifyPwaInviteTokenFormat('otro_prefijo.' + 'a'.repeat(43)).code).toBe(
        QR_ERROR_CODES.QR_INVALID_FORMAT
      );

      expect(() => hashPwaInviteToken('')).toThrow();
      expect(() => hashPwaInviteToken(null)).toThrow();
    });
  });

  describe('QR-01 — Rechazo cruzado estricto (QR_TYPE_MISMATCH) entre QR Acceso PWA y QR Entrada', () => {
    test('rechaza un token sem_pwa_v1.* en verifyAttendanceQrToken con código QR_TYPE_MISMATCH', () => {
      const fixedNow = Date.UTC(2026, 11, 4, 12, 0, 0);
      const pwaInvite = generatePwaInviteToken({ nowMs: fixedNow });

      const scanResult = verifyAttendanceQrToken(pwaInvite.token, {
        secret: TEST_SECRET,
        expectedTenantId: TENANT_A,
        nowMs: fixedNow,
      });

      expect(scanResult.valid).toBe(false);
      expect(scanResult.code).toBe(QR_ERROR_CODES.QR_TYPE_MISMATCH);
      expect(scanResult.expectedType).toBe('attendance_entry');
      expect(scanResult.receivedType).toBe('pwa_invite');
    });

    test('rechaza un token sem_entry_v1.* en verifyPwaInviteTokenFormat con código QR_TYPE_MISMATCH', () => {
      const fixedNow = Date.UTC(2026, 11, 4, 12, 0, 0);
      const entryQr = generateAttendanceQrToken({
        tenantId: TENANT_A,
        userId: USER_1,
        branchId: BRANCH_1,
        secret: TEST_SECRET,
        nowMs: fixedNow,
      });

      const inviteResult = verifyPwaInviteTokenFormat(entryQr.token);

      expect(inviteResult.valid).toBe(false);
      expect(inviteResult.code).toBe(QR_ERROR_CODES.QR_TYPE_MISMATCH);
      expect(inviteResult.expectedType).toBe('pwa_invite');
      expect(inviteResult.receivedType).toBe('attendance_entry');
    });
  });

  describe('QR-02 — QR de Entrada rotativo HMAC-SHA256 (ventana 60 s y tolerancia ±1 paso)', () => {
    test('genera y valida token HMAC-SHA256 con rotación determinista cada 60 s', () => {
      const baseMs = 1_764_850_800_000; // múltiplo exacto de 60_000 ms
      const generated = generateAttendanceQrToken({
        tenantId: TENANT_A,
        userId: USER_1,
        branchId: BRANCH_1,
        secret: TEST_SECRET,
        nowMs: baseMs,
      });

      expect(generated.token.startsWith(ATTENDANCE_QR_PREFIX)).toBe(true);
      expect(generated.qrToken).toBe(generated.token);
      expect(generated.ttlSeconds).toBe(ATTENDANCE_STEP_SECONDS);
      expect(generated.step).toBe(Math.floor(baseMs / 60_000));

      // Mismo paso (t + 30 s): mismo token determinista
      const sameStep = generateAttendanceQrToken({
        tenantId: TENANT_A,
        userId: USER_1,
        branchId: BRANCH_1,
        secret: TEST_SECRET,
        nowMs: baseMs + 30_000,
      });
      expect(sameStep.token).toBe(generated.token);

      // Siguiente paso (t + 60 s): rota a un token distinto
      const nextStep = generateAttendanceQrToken({
        tenantId: TENANT_A,
        userId: USER_1,
        branchId: BRANCH_1,
        secret: TEST_SECRET,
        nowMs: baseMs + 60_000,
      });
      expect(nextStep.token).not.toBe(generated.token);
      expect(nextStep.step).toBe(generated.step + 1);

      // Verificación válida en el mismo paso
      const verified = verifyAttendanceQrToken(generated.token, {
        secret: TEST_SECRET,
        expectedTenantId: TENANT_A,
        nowMs: baseMs + 45_000,
      });
      expect(verified.valid).toBe(true);
      expect(verified.tenantId).toBe(TENANT_A);
      expect(verified.userId).toBe(USER_1);
      expect(verified.branchId).toBe(BRANCH_1);
      expect(verified.stepDelta).toBe(0);
      expect(verified.dedupKey).toBe(`${TENANT_A}:${USER_1}:${generated.step}`);
    });

    test('acepta tolerancia ±1 paso por defecto (windowSteps = 1) y permite configurarla en 0', () => {
      const baseMs = 1_764_850_800_000;
      const generated = generateAttendanceQrToken({
        tenantId: TENANT_A,
        userId: USER_1,
        secret: TEST_SECRET,
        nowMs: baseMs,
      });

      // +1 paso (+60 s .. +119.999 s): válido con windowSteps = 1
      const plusOne = verifyAttendanceQrToken(generated.token, {
        secret: TEST_SECRET,
        expectedTenantId: TENANT_A,
        nowMs: baseMs + 119_999,
      });
      expect(plusOne.valid).toBe(true);
      expect(plusOne.stepDelta).toBe(1);
      expect(plusOne.branchId).toBeNull();

      // -1 paso (reloj del escáner 1 paso atrás): válido con windowSteps = 1
      const minusOne = verifyAttendanceQrToken(generated.token, {
        secret: TEST_SECRET,
        expectedTenantId: TENANT_A,
        nowMs: baseMs - 1_000,
      });
      expect(minusOne.valid).toBe(true);
      expect(minusOne.stepDelta).toBe(-1);

      // Con windowSteps = 0, +1 paso ya expira inmediatamente
      const strictExpired = verifyAttendanceQrToken(generated.token, {
        secret: TEST_SECRET,
        expectedTenantId: TENANT_A,
        nowMs: baseMs + 60_000,
        windowSteps: 0,
      });
      expect(strictExpired.valid).toBe(false);
      expect(strictExpired.code).toBe(QR_ERROR_CODES.QR_EXPIRED);
    });
  });

  describe('QR-03 — Expiración > 120 s, aislamiento de tenant y resistencia a manipulación de firma', () => {
    test('rechaza con QR_EXPIRED tras superar la ventana (> 120 s / +2 pasos o -2 pasos)', () => {
      const baseMs = 1_764_850_800_000;
      const generated = generateAttendanceQrToken({
        tenantId: TENANT_A,
        userId: USER_1,
        secret: TEST_SECRET,
        nowMs: baseMs,
      });

      const expiredPast = verifyAttendanceQrToken(generated.token, {
        secret: TEST_SECRET,
        expectedTenantId: TENANT_A,
        nowMs: baseMs + 120_000,
      });
      expect(expiredPast.valid).toBe(false);
      expect(expiredPast.code).toBe(QR_ERROR_CODES.QR_EXPIRED);

      const expiredWayPast = verifyAttendanceQrToken(generated.token, {
        secret: TEST_SECRET,
        expectedTenantId: TENANT_A,
        nowMs: baseMs + 185_000,
      });
      expect(expiredWayPast.valid).toBe(false);
      expect(expiredWayPast.code).toBe(QR_ERROR_CODES.QR_EXPIRED);

      const tooFarFuture = verifyAttendanceQrToken(generated.token, {
        secret: TEST_SECRET,
        expectedTenantId: TENANT_A,
        nowMs: baseMs - 120_000,
      });
      expect(tooFarFuture.valid).toBe(false);
      expect(tooFarFuture.code).toBe(QR_ERROR_CODES.QR_EXPIRED);
    });

    test('rechaza con QR_INVALID_SIGNATURE ante alteración de payload, firma, secreto o cruce de tenant', () => {
      const baseMs = 1_764_850_800_000;
      const generated = generateAttendanceQrToken({
        tenantId: TENANT_A,
        userId: USER_1,
        secret: TEST_SECRET,
        nowMs: baseMs,
      });

      const body = generated.token.slice(ATTENDANCE_QR_PREFIX.length);
      const [payloadB64, sigB64] = body.split('.');

      // 1. Alteración de 1 carácter en la firma
      const flippedChar = sigB64[0] === 'A' ? 'B' : 'A';
      const tamperedSigToken = `${ATTENDANCE_QR_PREFIX}${payloadB64}.${flippedChar}${sigB64.slice(1)}`;
      expect(
        verifyAttendanceQrToken(tamperedSigToken, {
          secret: TEST_SECRET,
          expectedTenantId: TENANT_A,
          nowMs: baseMs,
        }).code
      ).toBe(QR_ERROR_CODES.QR_INVALID_SIGNATURE);

      // 2. Alteración del payload (cambiar userId manteniendo la firma original)
      const forgedPayload = Buffer.from(
        JSON.stringify({ t: TENANT_A, u: '99999999-9999-4999-8999-999999999999', s: generated.step }),
        'utf8'
      ).toString('base64url');
      const forgedPayloadToken = `${ATTENDANCE_QR_PREFIX}${forgedPayload}.${sigB64}`;
      expect(
        verifyAttendanceQrToken(forgedPayloadToken, {
          secret: TEST_SECRET,
          expectedTenantId: TENANT_A,
          nowMs: baseMs,
        }).code
      ).toBe(QR_ERROR_CODES.QR_INVALID_SIGNATURE);

      // 3. Secreto distinto
      expect(
        verifyAttendanceQrToken(generated.token, {
          secret: 'otro-secreto-completamente-diferente-32chars',
          expectedTenantId: TENANT_A,
          nowMs: baseMs,
        }).code
      ).toBe(QR_ERROR_CODES.QR_INVALID_SIGNATURE);

      // 4. Token válido de Tenant A escaneado en Tenant B -> rechazado por derivación de clave por tenant
      expect(
        verifyAttendanceQrToken(generated.token, {
          secret: TEST_SECRET,
          expectedTenantId: TENANT_B,
          nowMs: baseMs,
        }).code
      ).toBe(QR_ERROR_CODES.QR_INVALID_SIGNATURE);

      // 5. Firma truncada o con longitud inválida
      const truncatedSigToken = `${ATTENDANCE_QR_PREFIX}${payloadB64}.${sigB64.slice(0, 10)}`;
      expect(
        verifyAttendanceQrToken(truncatedSigToken, {
          secret: TEST_SECRET,
          expectedTenantId: TENANT_A,
          nowMs: baseMs,
        }).code
      ).toBe(QR_ERROR_CODES.QR_INVALID_SIGNATURE);
    });

    test('rechaza formatos corruptos y falla cerrado ante configuración inválida', () => {
      const baseMs = 1_764_850_800_000;

      expect(verifyAttendanceQrToken('', { secret: TEST_SECRET, nowMs: baseMs }).code).toBe(
        QR_ERROR_CODES.QR_INVALID_FORMAT
      );
      expect(verifyAttendanceQrToken(null, { secret: TEST_SECRET, nowMs: baseMs }).code).toBe(
        QR_ERROR_CODES.QR_INVALID_FORMAT
      );
      expect(verifyAttendanceQrToken('unknown_v1.abc.def', { secret: TEST_SECRET, nowMs: baseMs }).code).toBe(
        QR_ERROR_CODES.QR_INVALID_FORMAT
      );
      expect(verifyAttendanceQrToken('sem_entry_v1.onlyonepart', { secret: TEST_SECRET, nowMs: baseMs }).code).toBe(
        QR_ERROR_CODES.QR_INVALID_FORMAT
      );

      // JSON corrupto dentro del payload
      const badJsonB64 = Buffer.from('not-json', 'utf8').toString('base64url');
      expect(
        verifyAttendanceQrToken(`sem_entry_v1.${badJsonB64}.${'A'.repeat(43)}`, {
          secret: TEST_SECRET,
          nowMs: baseMs,
        }).code
      ).toBe(QR_ERROR_CODES.QR_INVALID_FORMAT);

      // JSON válido pero campos incompletos
      const incompleteB64 = Buffer.from(JSON.stringify({ t: TENANT_A }), 'utf8').toString('base64url');
      expect(
        verifyAttendanceQrToken(`sem_entry_v1.${incompleteB64}.${'A'.repeat(43)}`, {
          secret: TEST_SECRET,
          nowMs: baseMs,
        }).code
      ).toBe(QR_ERROR_CODES.QR_INVALID_FORMAT);

      // Verificación sin expectedTenantId y con reloj por defecto
      const liveGenerated = generateAttendanceQrToken({
        tenantId: TENANT_A,
        userId: USER_1,
        secret: TEST_SECRET,
      });
      expect(verifyAttendanceQrToken(liveGenerated.token, { secret: TEST_SECRET }).valid).toBe(true);

      // Falla cerrado si faltan parámetros obligatorios
      expect(() => generateAttendanceQrToken()).toThrow();
      expect(() =>
        generateAttendanceQrToken({ tenantId: '', userId: USER_1, secret: TEST_SECRET })
      ).toThrow();
      expect(() =>
        generateAttendanceQrToken({ tenantId: TENANT_A, userId: '', secret: TEST_SECRET })
      ).toThrow();
      expect(() =>
        generateAttendanceQrToken({ tenantId: TENANT_A, userId: USER_1, secret: 'short' })
      ).toThrow();
      expect(() => verifyAttendanceQrToken(liveGenerated.token)).toThrow();
      expect(() => verifyAttendanceQrToken(liveGenerated.token, { secret: '' })).toThrow();
    });
  });
});
