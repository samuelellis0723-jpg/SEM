import { entorno } from '../config/entorno.js';
import { detectarIdiomaInicial } from '../i18n/index.js';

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
    throw new ErrorApi({
      status: respuesta.status,
      codigo: errorServidor.codigo || `HTTP_${respuesta.status}`,
      mensaje:
        errorServidor.mensaje ||
        'Ocurrió un inconveniente al procesar tu solicitud. Intenta de nuevo.',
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
