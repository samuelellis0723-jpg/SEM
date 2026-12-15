const net = require('net');

const { env } = require('../config/env');
const { withTenantTransaction } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const { getTenantDbContext } = require('../middlewares/auth');

const PRIVATE_HOSTNAME_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^metadata\.google\.internal$/i,
];

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  return false;
}

function isPrivateIpv6(ip) {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, '');
  return (
    normalized === '::1' ||
    normalized === '::' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80') ||
    normalized.startsWith('::ffff:127.') ||
    normalized.startsWith('::ffff:10.') ||
    normalized.startsWith('::ffff:169.254.') ||
    normalized.startsWith('::ffff:192.168.')
  );
}

/**
 * Validación anti-SSRF para endpoints de suscripción Web Push VAPID:
 * exige esquema https:, prohíbe IPs privadas/link-local/loopback y hosts internos.
 */
function assertSafePushEndpoint(endpoint) {
  let parsed;
  try {
    parsed = new URL(String(endpoint || ''));
  } catch {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'El endpoint de suscripción Web Push no es una URL válida.',
    });
  }

  if (parsed.protocol !== 'https:') {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'El endpoint Web Push debe usar HTTPS estrictamente.',
    });
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (PRIVATE_HOSTNAME_PATTERNS.some((rx) => rx.test(hostname))) {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'Endpoint Web Push bloqueado por política anti-SSRF (host interno).',
    });
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion === 4 && isPrivateIpv4(hostname)) {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'Endpoint Web Push bloqueado por política anti-SSRF (IPv4 privada/link-local).',
    });
  }
  if (ipVersion === 6 && isPrivateIpv6(hostname)) {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'Endpoint Web Push bloqueado por política anti-SSRF (IPv6 privada/loopback).',
    });
  }

  if (ipVersion === 0 && !hostname.includes('.')) {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'Endpoint Web Push inválido (requiere FQDN público).',
    });
  }

  return parsed.toString();
}

const { createPgPushAndAppointmentsRepository } = require('../models/pushModel');

function createPushService({
  repo = createPgPushAndAppointmentsRepository(),
  transport = null,
  config = env,
} = {}) {
  let vapidConfigured = false;
  let webpushLib = null;

  async function ensureVapid() {
    if (!webpushLib) {
      const mod = await import('web-push');
      webpushLib = mod.default || mod;
    }
    if (vapidConfigured) return webpushLib;
    if (config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY) {
      webpushLib.setVapidDetails(
        config.VAPID_SUBJECT || 'mailto:soporte@sem.fit',
        config.VAPID_PUBLIC_KEY,
        config.VAPID_PRIVATE_KEY
      );
      vapidConfigured = true;
    }
    return webpushLib;
  }

  async function subscribe({ auth, endpoint, keys, deviceLabel }) {
    const safeEndpoint = assertSafePushEndpoint(endpoint);
    return repo.upsertSubscription(getTenantDbContext(auth), {
      endpoint: safeEndpoint,
      p256dh: keys.p256dh,
      authKey: keys.auth,
      deviceLabel,
    });
  }

  async function sendNotification({ auth, userId, payload }) {
    const ctx = getTenantDbContext(auth);
    const subs = await repo.listActiveSubscriptions(ctx, { userId });
    const results = { sent: 0, purged: 0, failed: 0 };

    const sender =
      transport ||
      (async (sub, body) => {
        const wp = await ensureVapid();
        return wp.sendNotification(sub, body);
      });

    for (const sub of subs) {
      assertSafePushEndpoint(sub.endpoint);
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh_key, auth: sub.auth_key },
      };

      try {
        await sender(pushSubscription, JSON.stringify(payload));
        results.sent += 1;
      } catch (err) {
        const statusCode = err?.statusCode || err?.status;
        if (statusCode === 410 || statusCode === 404) {
          await repo.deleteSubscriptionById(ctx, sub.id);
          results.purged += 1;
        } else {
          results.failed += 1;
        }
      }
    }

    return results;
  }

  /**
   * Crea una cita respetando el bloqueo cruzado ciego entre múltiples workspaces del entrenador.
   * Traduce PostgreSQL 23P01 (exclusion_violation) a 409 HORARIO_NO_DISPONIBLE sin revelar otro gym/cartera.
   */
  async function createAppointment({
    auth,
    trainerUserId,
    clientProfileId,
    branchId,
    appointmentType,
    startsAt,
    endsAt,
    notes,
  }) {
    if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'endsAt debe ser posterior a startsAt.',
      });
    }

    try {
      return await repo.insertAppointment(getTenantDbContext(auth), {
        trainerUserId,
        clientProfileId,
        branchId,
        appointmentType,
        startsAt,
        endsAt,
        notes,
      });
    } catch (err) {
      if (err && (err.code === '23P01' || err.constraint === 'ex_appointments_trainer_no_overlap')) {
        throw new ErrorAplicacion({
          statusCode: 409,
          codigo: 'HORARIO_NO_DISPONIBLE',
          mensaje: 'El entrenador no tiene disponibilidad en el horario seleccionado.',
        });
      }
      throw err;
    }
  }

  async function getOpaqueBusySlots({ auth, trainerUserId, from, to }) {
    const slots = await repo.getTrainerBusySlots(getTenantDbContext(auth), {
      trainerUserId,
      from,
      to,
    });
    // Lista blanca ciega: jamás devuelve tenant_id ni client_profile_id.
    return slots.map((s) => ({
      startsAt: s.starts_at || s.startsAt,
      endsAt: s.ends_at || s.endsAt,
      status: 'busy_opaque',
    }));
  }

  function getVapidPublicKey() {
    const publicKey = config.VAPID_PUBLIC_KEY || null;
    return {
      publicKey,
      configured: Boolean(publicKey && config.VAPID_PRIVATE_KEY),
    };
  }

  return {
    getVapidPublicKey,
    subscribe,
    sendNotification,
    createAppointment,
    getOpaqueBusySlots,
  };
}

const defaultPushService = createPushService();

module.exports = {
  assertSafePushEndpoint,
  createPgPushAndAppointmentsRepository,
  createPushService,
  defaultPushService,
};
