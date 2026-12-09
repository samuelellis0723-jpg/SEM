import { useCallback, useEffect, useRef, useState } from 'react';

const cacheSwr = new Map();
const cargasEnVuelo = new Map();

function esEntornoPruebas() {
  return import.meta.env?.MODE === 'test' || import.meta.env?.NODE_ENV === 'test';
}

function puedeUsarCacheSwr() {
  return import.meta.env?.MODE !== 'test' && import.meta.env?.NODE_ENV !== 'test';
}

function normalizarClaveCache(claveDependencia) {
  if (!puedeUsarCacheSwr() || typeof claveDependencia !== 'string') {
    return '';
  }
  return claveDependencia.trim();
}

export async function precargarConsultaApi(clave, fn) {
  const claveCache = normalizarClaveCache(clave);
  if (!claveCache || typeof fn !== 'function') {
    return null;
  }
  if (cacheSwr.has(claveCache)) {
    return cacheSwr.get(claveCache);
  }
  if (cargasEnVuelo.has(claveCache)) {
    return cargasEnVuelo.get(claveCache);
  }
  const promesa = Promise.resolve()
    .then(() => fn())
    .then((resultado) => {
      cacheSwr.set(claveCache, resultado);
      return resultado;
    })
    .catch(() => null)
    .finally(() => {
      cargasEnVuelo.delete(claveCache);
    });
  cargasEnVuelo.set(claveCache, promesa);
  return promesa;
}

export function limpiarCacheConsultas() {
  cacheSwr.clear();
  cargasEnVuelo.clear();
}

function determinarSiVacio(datos, validadorPersonalizado) {
  if (typeof validadorPersonalizado === 'function') {
    return Boolean(validadorPersonalizado(datos));
  }
  if (datos === null || datos === undefined) {
    return true;
  }
  if (Array.isArray(datos)) {
    return datos.length === 0;
  }
  return false;
}

/**
 * Hook estándar de consulta asíncrona de SEM.
 * Gestiona los 4 estados de UI ('loading' | 'success' | 'empty' | 'error'),
 * aplica caché Stale-While-Revalidate en memoria cuando `claveDependencia`
 * está definida y cancela peticiones obsoletas mediante AbortController.
 */
export function useConsultaApi(
  funcionConsulta,
  {
    habilitado = true,
    esVacio,
    datosIniciales = null,
    claveDependencia = '',
  } = {},
) {
  const claveCache = normalizarClaveCache(claveDependencia);
  const tieneCacheInicial = Boolean(habilitado && claveCache && cacheSwr.has(claveCache));
  const datosCacheInicial = tieneCacheInicial ? cacheSwr.get(claveCache) : datosIniciales;

  const [estado, setEstado] = useState(() => {
    if (!habilitado) {
      return 'empty';
    }
    if (tieneCacheInicial) {
      return determinarSiVacio(datosCacheInicial, esVacio) ? 'empty' : 'success';
    }
    return 'loading';
  });
  const [datos, setDatos] = useState(datosCacheInicial);
  const [error, setError] = useState(null);
  const [contadorRecarga, setContadorRecarga] = useState(0);
  const funcionRef = useRef(funcionConsulta);
  funcionRef.current = funcionConsulta;

  const esVacioRef = useRef(esVacio);
  esVacioRef.current = esVacio;

  const recargar = useCallback(() => {
    setContadorRecarga((previo) => previo + 1);
  }, []);

  useEffect(() => {
    if (!habilitado) {
      return undefined;
    }

    const controlador = new AbortController();
    let activo = true;
    let iniciado = false;
    let timer = null;
    const esEntornoTest = esEntornoPruebas();
    const tieneCache = Boolean(claveCache && cacheSwr.has(claveCache));

    if (tieneCache) {
      const datoCacheado = cacheSwr.get(claveCache);
      setDatos(datoCacheado);
      setEstado(determinarSiVacio(datoCacheado, esVacioRef.current) ? 'empty' : 'success');
      setError(null);
    }

    async function ejecutar() {
      if (!activo) {
        return;
      }
      iniciado = true;
      if (!tieneCache) {
        setEstado('loading');
        setError(null);
      }
      try {
        const resultado = await funcionRef.current(controlador.signal);
        if (!activo || controlador.signal.aborted) {
          return;
        }
        if (claveCache && puedeUsarCacheSwr()) {
          cacheSwr.set(claveCache, resultado);
        }
        setDatos(resultado);
        setError(null);
        setEstado(determinarSiVacio(resultado, esVacioRef.current) ? 'empty' : 'success');
      } catch (err) {
        if (!activo || err?.name === 'AbortError' || controlador.signal.aborted) {
          return;
        }
        if (!tieneCache) {
          setError(err);
          setEstado('error');
        }
      }
    }

    if (esEntornoTest) {
      ejecutar();
    } else {
      timer = setTimeout(ejecutar, 0);
    }

    return () => {
      activo = false;
      if (timer !== null) {
        clearTimeout(timer);
      }
      if (iniciado) {
        controlador.abort();
      }
    };
  }, [habilitado, claveDependencia, claveCache, contadorRecarga]);

  return {
    estado,
    datos,
    error,
    recargar,
    setDatos,
  };
}
