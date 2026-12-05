import { useCallback, useEffect, useRef, useState } from 'react';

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
 * Gestiona los 4 estados de UI ('loading' | 'success' | 'empty' | 'error')
 * y cancela peticiones obsoletas mediante AbortController.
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
  const [estado, setEstado] = useState(habilitado ? 'loading' : 'empty');
  const [datos, setDatos] = useState(datosIniciales);
  const [error, setError] = useState(null);
  const [contadorRecarga, setContadorRecarga] = useState(0);
  const funcionRef = useRef(funcionConsulta);

  useEffect(() => {
    funcionRef.current = funcionConsulta;
  }, [funcionConsulta]);

  const recargar = useCallback(() => {
    setContadorRecarga((previo) => previo + 1);
  }, []);

  useEffect(() => {
    if (!habilitado) {
      return undefined;
    }

    const controlador = new AbortController();
    let activo = true;

    async function ejecutar() {
      setEstado('loading');
      setError(null);
      try {
        const resultado = await funcionRef.current(controlador.signal);
        if (!activo || controlador.signal.aborted) {
          return;
        }
        setDatos(resultado);
        setEstado(determinarSiVacio(resultado, esVacio) ? 'empty' : 'success');
      } catch (err) {
        if (!activo || err?.name === 'AbortError' || controlador.signal.aborted) {
          return;
        }
        setError(err);
        setEstado('error');
      }
    }

    ejecutar();

    return () => {
      activo = false;
      controlador.abort();
    };
  }, [habilitado, claveDependencia, contadorRecarga, esVacio]);

  return {
    estado,
    datos,
    error,
    recargar,
    setDatos,
  };
}
