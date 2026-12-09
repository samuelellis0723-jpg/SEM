import { useCallback, useEffect, useState } from 'react';

const ANCHO_ESTUDIO = 1024;
const CLAVE_PREFERENCIA_MODO = 'sem_modo_entrenador';

function leerPreferenciaPersistida() {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const val = window.sessionStorage?.getItem(CLAVE_PREFERENCIA_MODO);
    if (val === 'estudio' || val === 'piso') return val;
    // En desktop (>= 1024px) al iniciar sesión, priorizar Modo Estudio Desktop
    if (window.innerWidth >= ANCHO_ESTUDIO) {
      return 'estudio';
    }
    return null;
  } catch {
    return null;
  }
}

function guardarPreferenciaPersistida(modo) {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (modo === 'estudio' || modo === 'piso') {
      window.sessionStorage?.setItem(CLAVE_PREFERENCIA_MODO, modo);
    }
  } catch {
    // Ignorar límites de almacenamiento
  }
}

function detectarModoAutomatico() {
  if (typeof window === 'undefined') {
    return 'estudio';
  }
  return window.innerWidth < ANCHO_ESTUDIO ? 'piso' : 'estudio';
}

/**
 * Conmuta entre Modo Estudio Desktop (>= 1024px) y Modo Piso PWA a 1 pulgar (< 1024px),
 * persistiendo la preferencia manual en localStorage entre rutas y recargas.
 */
export function useModoEntrenador(modoInicial) {
  const [overrideManual, setOverrideManual] = useState(
    () => modoInicial || leerPreferenciaPersistida() || null,
  );
  const [modoAutomatico, setModoAutomatico] = useState(detectarModoAutomatico);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    function alRedimensionar() {
      setModoAutomatico(detectarModoAutomatico());
    }
    window.addEventListener('resize', alRedimensionar);
    return () => window.removeEventListener('resize', alRedimensionar);
  }, []);

  const modo = overrideManual || modoAutomatico;

  const cambiarModo = useCallback((nuevoModo) => {
    if (nuevoModo === 'estudio' || nuevoModo === 'piso') {
      setOverrideManual(nuevoModo);
      guardarPreferenciaPersistida(nuevoModo);
    }
  }, []);

  const alternarModo = useCallback(() => {
    setOverrideManual((prev) => {
      const actual = prev || modoAutomatico;
      const siguiente = actual === 'piso' ? 'estudio' : 'piso';
      guardarPreferenciaPersistida(siguiente);
      return siguiente;
    });
  }, [modoAutomatico]);

  return {
    modo,
    esModoPiso: modo === 'piso',
    esModoEstudio: modo === 'estudio',
    cambiarModo,
    alternarModo,
  };
}
