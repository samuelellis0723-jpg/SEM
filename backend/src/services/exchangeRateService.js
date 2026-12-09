const { env } = require('../config/env');
const { getPool } = require('../db/pool');

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas
const REQUEST_TIMEOUT_MS = 5000;
const HACIENDA_BCCR_URL = 'https://api.hacienda.go.cr/indicadores/tc/dolar';

function createExchangeRateService({ config = env, fetchFn = null } = {}) {
  let cachedRate = null;

  async function logIntegration({ status, httpStatus = null, latencyMs = 0, metadata = {} }) {
    if (config.IS_TEST || !config.DATABASE_URL) return;
    try {
      const pool = getPool();
      await pool.query(
        `INSERT INTO public.integration_logs (integration_name, direction, status, http_status, latency_ms, metadata_json)
         VALUES ('bccr_exchange_rate', 'outbound', $1, $2, $3, $4::jsonb)`,
        [status, httpStatus, latencyMs, JSON.stringify(metadata)]
      );
    } catch {
      // non-blocking
    }
  }

  async function getUsdToCrcRate({ forceRefresh = false } = {}) {
    if (!forceRefresh && cachedRate && Date.now() < cachedRate.expiresAt) {
      return cachedRate.data;
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const doFetch =
        fetchFn ||
        (async (url, opts) => {
          const resp = await fetch(url, opts);
          if (!resp.ok) {
            const err = new Error(`HTTP ${resp.status}`);
            err.httpStatus = resp.status;
            throw err;
          }
          return resp.json();
        });

      const payload = await doFetch(HACIENDA_BCCR_URL, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      const buy = Number(payload?.compra?.valor || payload?.buy || 505);
      const sell = Number(payload?.venta?.valor || payload?.sell || 515);
      const rateDate = payload?.venta?.fecha || payload?.compra?.fecha || new Date().toISOString().slice(0, 10);

      const data = {
        base: 'USD',
        quote: 'CRC',
        buy,
        sell,
        referenceDate: rateDate,
        source: 'BCCR / Ministerio de Hacienda Costa Rica',
        live: true,
        fetchedAt: new Date().toISOString(),
      };

      cachedRate = { data, expiresAt: Date.now() + CACHE_TTL_MS };
      await logIntegration({ status: 'success', httpStatus: 200, latencyMs: Date.now() - startedAt, metadata: { buy, sell } });
      return data;
    } catch (err) {
      const isTimeout = err?.name === 'AbortError';
      await logIntegration({
        status: isTimeout ? 'timeout' : 'error',
        httpStatus: err?.httpStatus || null,
        latencyMs: Date.now() - startedAt,
        metadata: { reason: err?.message || 'unknown' },
      });

      return {
        base: 'USD',
        quote: 'CRC',
        buy: 505,
        sell: 515,
        referenceDate: new Date().toISOString().slice(0, 10),
        source: 'BCCR (respaldo local por indisponibilidad temporal)',
        live: false,
        fetchedAt: new Date().toISOString(),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function clearCache() {
    cachedRate = null;
  }

  return {
    getUsdToCrcRate,
    clearCache,
  };
}

const defaultExchangeRateService = createExchangeRateService();

module.exports = {
  HACIENDA_BCCR_URL,
  createExchangeRateService,
  defaultExchangeRateService,
};
