const URL_API_POR_DEFECTO = 'http://localhost:4000';
const URL_SOCKET_POR_DEFECTO = 'http://localhost:4000';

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

  return Object.freeze({
    apiUrl: normalizarUrlSegura(origen.VITE_API_URL, URL_API_POR_DEFECTO),
    socketUrl: normalizarUrlSegura(origen.VITE_SOCKET_URL, URL_SOCKET_POR_DEFECTO),
    modo: origen.MODE || 'development',
  });
}

export const entorno = obtenerConfigEntorno();
