import { useCallback, useEffect, useState } from 'react';

const ANCHO_ESTUDIO = 1024;

function detectarModoAutomatico() {
  if (typeof window === 'undefined') {
    return 'estudio';
  }
  const esPantallaCompacta = window.innerWidth < ANCHO_ESTUDIO;
  const esPunteroTactil =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return esPantallaCompacta || esPunteroTactil ? 'piso' : 'estudio';
}

/**
 * Conmuta entre Modo Estudio Desktop (>= 1024px) y Modo Piso PWA a 1 pulgar (< 1024px),
 * permitiendo override manual en cualquier momento.
 */
export function useModoEntrenador(modoInicial) {
  const [overrideManual, setOverrideManual] = useState(modoInicial || null);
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
    }
  }, []);

  const alternarModo = useCallback(() => {
    setOverrideManual((prev) => {
      const actual = prev || modoAutomatico;
      return actual === 'piso' ? 'estudio' : 'piso';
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
