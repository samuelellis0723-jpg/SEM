const ORIGEN_FICTICIO = 'https://sem.local';
const PREFIJOS_RUTA_LOCAL = ['/animations/', '/icons/'];
const RUTA_BUCKET_PUBLICO = '/storage/v1/object/public/sem-public-assets/';

function contieneParametroToken(searchParams, urlCruda) {
  for (const clave of searchParams.keys()) {
    if (clave.toLowerCase() === 'token') {
      return true;
    }
  }
  return /[?&]token=/i.test(urlCruda);
}

/**
 * Valida que una URL recibida por el Service Worker sea segura para precarga en caché.
 * Acepta únicamente rutas relativas del mismo origen bajo `/animations/` o `/icons/`,
 * o URLs HTTPS cuyo pathname pertenezca al bucket público `sem-public-assets`,
 * rechazando URLs externas arbitrarias, buckets privados o URLs firmadas con `?token=`.
 */
export function esUrlPrecargaSegura(url) {
  if (typeof url !== 'string') {
    return false;
  }

  const candidata = url.trim();
  if (!candidata || candidata !== url || /[\s\\]/.test(candidata)) {
    return false;
  }

  // Rechaza rutas protocol-relative (`//host/...`) o intentos de path traversal codificados
  if (candidata.startsWith('//') || /%2e%2e/i.test(candidata)) {
    return false;
  }

  if (candidata.startsWith('/')) {
    try {
      const parsed = new URL(candidata, ORIGEN_FICTICIO);
      if (parsed.origin !== ORIGEN_FICTICIO) {
        return false;
      }
      if (contieneParametroToken(parsed.searchParams, candidata)) {
        return false;
      }
      return PREFIJOS_RUTA_LOCAL.some((prefijo) => parsed.pathname.startsWith(prefijo));
    } catch {
      return false;
    }
  }

  if (/^https:\/\//i.test(candidata)) {
    try {
      const parsed = new URL(candidata);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
        return false;
      }
      if (contieneParametroToken(parsed.searchParams, candidata)) {
        return false;
      }
      return parsed.pathname.includes(RUTA_BUCKET_PUBLICO);
    } catch {
      return false;
    }
  }

  return false;
}

export function filtrarUrlsPrecargaSeguras(urls) {
  if (!Array.isArray(urls)) {
    return [];
  }
  return urls.filter(esUrlPrecargaSegura);
}
