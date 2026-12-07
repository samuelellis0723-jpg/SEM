const URL_API_POR_DEFECTO = 'http://localhost:4000';
const URL_SOCKET_POR_DEFECTO = 'http://localhost:4000';

/**
 * Indica si una URL apunta a localhost o 127.0.0.1.
 * @param {string | undefined} url
 * @returns {boolean}
 */
export function esUrlLocalhost(url) {
  if (typeof url !== 'string' || url.trim().length === 0) {
    return false;
  }

  try {
    const { hostname } = new URL(url.trim());
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

/**
 * Valida que una URL de configuración use protocolo http: o https: seguro.
 * @param {string | undefined} valor
 * @param {string} respaldo
 * @returns {string}
 */
export function normalizarUrlSegura(valor, respaldo) {
  if (typeof valor !== 'string' || valor.trim().length === 0) {
    return respaldo;
  }

  try {
    const urlParseada = new URL(valor.trim());
    if (urlParseada.protocol !== 'http:' && urlParseada.protocol !== 'https:') {
      return respaldo;
    }
    return urlParseada.origin + urlParseada.pathname.replace(/\/+$/, '');
  } catch {
    return respaldo;
  }
}

function leerVariablesVite() {
  const fuente = import.meta.env || {};
  return {
    VITE_API_URL: fuente.VITE_API_URL,
    VITE_SOCKET_URL: fuente.VITE_SOCKET_URL,
    MODE: fuente.MODE || 'development',
  };
}

/**
 * Construye la configuración pública de entorno (sin secretos).
 * Compatible tanto con Vite runtime como con Jest/Babel.
 * @param {Record<string, string | undefined>} [fuentePersonalizada]
 */
export function obtenerConfigEntorno(fuentePersonalizada) {
  const origen = fuentePersonalizada ?? leerVariablesVite();

  const enNavegadorRemoto =
    typeof window !== 'undefined' &&
    Boolean(window.location?.hostname) &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1' &&
    window.location.hostname !== '';

  const apiPorDefecto = enNavegadorRemoto ? '' : URL_API_POR_DEFECTO;
  const socketPorDefecto =
    enNavegadorRemoto && window.location?.origin
      ? window.location.origin
      : URL_SOCKET_POR_DEFECTO;

  const apiConfigurada =
    enNavegadorRemoto && esUrlLocalhost(origen.VITE_API_URL) ? '' : origen.VITE_API_URL;
  const socketConfigurada =
    enNavegadorRemoto && esUrlLocalhost(origen.VITE_SOCKET_URL) ? '' : origen.VITE_SOCKET_URL;

  return Object.freeze({
    apiUrl: normalizarUrlSegura(apiConfigurada, apiPorDefecto),
    socketUrl: normalizarUrlSegura(socketConfigurada, socketPorDefecto),
    modo: origen.MODE || 'development',
  });
}

export const entorno = obtenerConfigEntorno();
