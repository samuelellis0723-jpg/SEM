import { entorno } from '../config/entorno.js';
import { detectarIdiomaInicial } from '../i18n/index.js';

export const EVENTO_SESION_INVALIDADA = 'sem:sesion-invalidada';
const CLAVE_AVISO_SESION = 'sem_aviso_sesion';
const CODIGOS_403_NEGOCIO = new Set([
  'MODO_DIA_CERO_BLOQUEADO',
  'EDICION_CLIENTE_BLOQUEADA',
  'AI_PRIVACY_VIOLATION',
  'AI_TRIGGER_REQUIRES_TRAINER_CLICK',
  'ORIGEN_NO_PERMITIDO',
]);

function esRutaCicloAuth(ruta) {
  const r = String(ruta || '');
  return (
    r.includes('/auth/login') ||
    r.includes('/auth/me') ||
    r.includes('/auth/refresh') ||
    r.includes('/auth/logout') ||
    r.includes('/auth/activate') ||
    r.includes('/auth/kiosk/unlock')
  );
}

function esErrorDeSesionORol(ruta, status, errorServidor) {
  if (esRutaCicloAuth(ruta)) return false;
  if (status === 401) return true;
  if (status !== 403) return false;

  const codigo = String(errorServidor?.codigo || '');
  if (CODIGOS_403_NEGOCIO.has(codigo)) return false;
  if (codigo === 'TENANT_SUSPENDIDO') return true;

  const mensaje = String(errorServidor?.mensaje || '');
  if (!mensaje) return true;
  return /no tienes permisos suficientes|acceso restringido exclusivamente|modo recepción.*no tiene permiso|requiere una sesión activa|x-tenant-id no coincide|sesión.*expir|rol/i.test(
    mensaje,
  );
}

function notificarSesionInvalidada({ status, codigo, mensaje }) {
  if (typeof window === 'undefined') return;
  const idioma = detectarIdiomaInicial();
  const aviso =
    mensaje ||
    (status === 403
      ? idioma === 'en'
        ? 'Your active session does not have permission for this portal. Please sign in again.'
        : 'Tu sesión actual no corresponde a este rol o perdió permisos. Inicia sesión nuevamente.'
      : idioma === 'en'
        ? 'Your session has expired. Please sign in again.'
        : 'Tu sesión ha expirado. Inicia sesión nuevamente.');

  try {
    window.localStorage?.removeItem('sem_sesion_hint');
  } catch {
    // Ignorar restricciones de almacenamiento
  }
  try {
    window.sessionStorage?.setItem(CLAVE_AVISO_SESION, aviso);
  } catch {
    // Ignorar restricciones de almacenamiento
  }

  window.dispatchEvent(
    new CustomEvent(EVENTO_SESION_INVALIDADA, {
      detail: { status, codigo, mensaje: aviso },
    }),
  );
}

export function consumirAvisoSesionExpirada() {
  if (typeof window === 'undefined') return null;
  try {
    const aviso = window.sessionStorage?.getItem(CLAVE_AVISO_SESION) || null;
    if (aviso) {
      window.sessionStorage?.removeItem(CLAVE_AVISO_SESION);
    }
    return aviso;
  } catch {
    return null;
  }
}

export class ErrorApi extends Error {
  constructor({
    mensaje = 'No pudimos completar la solicitud. Intenta nuevamente.',
    status = 0,
    codigo = 'ERROR_RED',
    detalles = [],
    requestId = null,
  } = {}) {
    super(mensaje);
    this.name = 'ErrorApi';
    this.status = status;
    this.codigo = codigo;
    this.mensaje = mensaje;
    this.detalles = Array.isArray(detalles) ? detalles : [];
    this.requestId = requestId;
  }
}

let promesaRefreshActiva = null;

async function intentarRefrescarSesion() {
  if (!promesaRefreshActiva) {
    promesaRefreshActiva = fetch(`${entorno.apiUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
      },
    })
      .then((respuesta) => respuesta.ok)
      .catch(() => false)
      .finally(() => {
        promesaRefreshActiva = null;
      });
  }
  return promesaRefreshActiva;
}

function construirUrl(ruta, query) {
  const rutaLimpia = ruta.startsWith('/') ? ruta : `/${ruta}`;
  const base =
    entorno.apiUrl ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:4000');
  const url = new URL(`${entorno.apiUrl}${rutaLimpia}`, base);
  if (query && typeof query === 'object') {
    for (const [clave, valor] of Object.entries(query)) {
      if (valor !== undefined && valor !== null && valor !== '') {
        url.searchParams.set(clave, String(valor));
      }
    }
  }
  return entorno.apiUrl ? url.toString() : `${url.pathname}${url.search}`;
}

async function parsearRespuestaSegura(respuesta) {
  if (respuesta.status === 204) {
    return null;
  }
  const contentType = respuesta.headers?.get?.('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      return await respuesta.json();
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Cliente HTTP estándar de SEM con soporte para AbortController,
 * refresh automático de sesión y manejo seguro de errores.
 */
export async function solicitarApi(
  ruta,
  {
    method = 'GET',
    body,
    query,
    signal,
    headers = {},
    idioma,
    tenantId,
    branchId,
    idempotencyKey,
    reintentarRefresh = true,
  } = {},
) {
  const esFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const cabeceras = {
    Accept: 'application/json',
    'Accept-Language': idioma || detectarIdiomaInicial(),
    ...headers,
  };

  if (body !== undefined && !esFormData && !cabeceras['Content-Type']) {
    cabeceras['Content-Type'] = 'application/json';
  }
  if (tenantId) {
    cabeceras['X-Tenant-Id'] = tenantId;
  }
  if (branchId) {
    cabeceras['X-Branch-Id'] = branchId;
  }
  if (idempotencyKey) {
    cabeceras['Idempotency-Key'] = idempotencyKey;
  }

  const url = construirUrl(ruta, query);
  const opcionesFetch = {
    method,
    credentials: 'include',
    headers: cabeceras,
    signal,
  };

  if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
    opcionesFetch.body = esFormData ? body : JSON.stringify(body);
  }

  let respuesta;
  try {
    respuesta = await fetch(url, opcionesFetch);
  } catch (error) {
    if (error && error.name === 'AbortError') {
      throw error;
    }
    throw new ErrorApi({
      status: 0,
      codigo: 'ERROR_RED',
      mensaje: 'No fue posible conectar con el servidor de SEM. Verifica tu conexión.',
    });
  }

  if (
    respuesta.status === 401 &&
    reintentarRefresh &&
    !ruta.includes('/auth/refresh') &&
    !ruta.includes('/auth/login')
  ) {
    const refrescado = await intentarRefrescarSesion();
    if (refrescado) {
      return solicitarApi(ruta, {
        method,
        body,
        query,
        signal,
        headers,
        idioma,
        tenantId,
        branchId,
        idempotencyKey,
        reintentarRefresh: false,
      });
    }
  }

  const cuerpo = await parsearRespuestaSegura(respuesta);

  if (!respuesta.ok) {
    const errorServidor = cuerpo?.error || {};
    const codigo = errorServidor.codigo || `HTTP_${respuesta.status}`;
    const mensaje =
      errorServidor.mensaje ||
      'Ocurrió un inconveniente al procesar tu solicitud. Intenta de nuevo.';

    if (esErrorDeSesionORol(ruta, respuesta.status, errorServidor)) {
      notificarSesionInvalidada({
        status: respuesta.status,
        codigo,
        mensaje,
      });
    }

    throw new ErrorApi({
      status: respuesta.status,
      codigo,
      mensaje,
      detalles: errorServidor.detalles || [],
      requestId: errorServidor.requestId || null,
    });
  }

  return cuerpo;
}

/**
 * Extrae una colección de forma resiliente desde contratos `{ datos: [...] }`,
 * `{ dato: { items: [...] } }`, `{ dato: [...] }` o claves personalizadas dentro de `dato`.
 */
export function extraerListaRespuesta(respuesta, clavesDato = ['items']) {
  if (Array.isArray(respuesta)) {
    return respuesta;
  }
  if (Array.isArray(respuesta?.datos)) {
    return respuesta.datos;
  }
  if (Array.isArray(respuesta?.dato)) {
    return respuesta.dato;
  }
  for (const clave of clavesDato) {
    if (Array.isArray(respuesta?.dato?.[clave])) {
      return respuesta.dato[clave];
    }
  }
  if (Array.isArray(respuesta?.items)) {
    return respuesta.items;
  }
  return [];
}
