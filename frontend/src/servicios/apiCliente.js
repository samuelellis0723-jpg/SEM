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

// --- Deduplicación de GET en vuelo -------------------------------------------------
// Varias vistas/efectos (StrictMode, contextos, recargas en ráfaga) pueden pedir el mismo
// GET a la vez. Se comparte UNA petición de red; cada consumidor conserva su propia señal
// de cancelación. La petición real solo se aborta cuando TODOS los consumidores cancelaron
// y nadie se unió durante una breve gracia (un remontaje de StrictMode ocurre en el mismo
// tick, así que reutiliza la petición en vez de cancelarla y relanzarla).
const GRACIA_ABORTO_MS = 30;
const getsEnVuelo = new Map();

function crearAbortError() {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

function claveGetEnVuelo(ruta, { query, headers, idioma, tenantId, branchId }) {
  return JSON.stringify([
    construirUrl(ruta, query),
    idioma || detectarIdiomaInicial(),
    tenantId || '',
    branchId || '',
    headers && Object.keys(headers).length > 0 ? headers : '',
  ]);
}

function solicitarGetCompartido(ruta, opciones) {
  const { signal, ...resto } = opciones;
  const clave = claveGetEnVuelo(ruta, resto);
  let entrada = getsEnVuelo.get(clave);

  if (!entrada) {
    const controlador = new AbortController();
    entrada = { controlador, consumidores: 0, temporizador: null, promesa: null };
    entrada.promesa = ejecutarSolicitud(ruta, { ...resto, signal: controlador.signal }).finally(
      () => {
        clearTimeout(entrada.temporizador);
        if (getsEnVuelo.get(clave) === entrada) getsEnVuelo.delete(clave);
      },
    );
    getsEnVuelo.set(clave, entrada);
  }

  const compartida = entrada;
  clearTimeout(compartida.temporizador);
  compartida.consumidores += 1;

  return new Promise((resolver, rechazar) => {
    let liberado = false;
    const liberar = () => {
      if (liberado) return;
      liberado = true;
      signal?.removeEventListener?.('abort', alAbortar);
      compartida.consumidores -= 1;
      if (compartida.consumidores <= 0) {
        compartida.temporizador = setTimeout(() => {
          if (compartida.consumidores <= 0) {
            if (getsEnVuelo.get(clave) === compartida) getsEnVuelo.delete(clave);
            compartida.controlador.abort();
          }
        }, GRACIA_ABORTO_MS);
      }
    };
    function alAbortar() {
      liberar();
      rechazar(crearAbortError());
    }

    if (signal?.aborted) {
      alAbortar();
      return;
    }
    signal?.addEventListener?.('abort', alAbortar, { once: true });

    compartida.promesa.then(
      (valor) => {
        if (liberado) return;
        liberado = true;
        signal?.removeEventListener?.('abort', alAbortar);
        resolver(valor);
      },
      (error) => {
        if (liberado) return;
        liberado = true;
        signal?.removeEventListener?.('abort', alAbortar);
        rechazar(error);
      },
    );
  });
}

/**
 * Cliente HTTP estándar de SEM con soporte para AbortController,
 * refresh automático de sesión, deduplicación de GET en vuelo y manejo seguro de errores.
 */
export function solicitarApi(ruta, opciones = {}) {
  const metodo = String(opciones.method || 'GET').toUpperCase();
  if (metodo === 'GET' && opciones.body === undefined) {
    return solicitarGetCompartido(ruta, opciones);
  }
  return ejecutarSolicitud(ruta, opciones);
}

async function ejecutarSolicitud(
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
      return ejecutarSolicitud(ruta, {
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
