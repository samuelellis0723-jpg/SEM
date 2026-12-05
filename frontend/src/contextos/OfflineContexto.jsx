import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  NOMBRE_BD_OFFLINE,
  encolarMutacionOffline,
  listarMutacionesPendientes,
} from '../servicios/offlineDb.js';
import {
  registrarListenersSincronizacion,
  sincronizarColaOffline,
} from '../servicios/sincronizadorOffline.js';

const OfflineContexto = createContext(null);

export function OfflineProveedor({ children, nombreBd = NOMBRE_BD_OFFLINE }) {
  const [enLinea, setEnLinea] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );
  const [pendientesCount, setPendientesCount] = useState(0);
  const [sincronizando, setSincronizando] = useState(false);
  const [ultimoSync, setUltimoSync] = useState(null);

  const refrescarPendientes = useCallback(async () => {
    try {
      const lista = await listarMutacionesPendientes(nombreBd);
      setPendientesCount(lista.length);
      return lista.length;
    } catch {
      return 0;
    }
  }, [nombreBd]);

  const sincronizarAhora = useCallback(
    async ({ ejecutor } = {}) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return { procesadas: 0, fallidas: 0, restantes: pendientesCount, sincronizadasIds: [] };
      }
      setSincronizando(true);
      try {
        const res = await sincronizarColaOffline({ nombreBd, ejecutor });
        setPendientesCount(res.restantes);
        if (res.procesadas > 0) {
          setUltimoSync(new Date().toISOString());
        }
        return res;
      } finally {
        setSincronizando(false);
      }
    },
    [nombreBd, pendientesCount],
  );

  const encolarAccionOffline = useCallback(
    async ({ endpoint, method = 'POST', payload, client_sync_id }) => {
      const registro = await encolarMutacionOffline(
        { endpoint, method, payload, client_sync_id },
        nombreBd,
      );
      await refrescarPendientes();
      return registro;
    },
    [nombreBd, refrescarPendientes],
  );

  useEffect(() => {
    refrescarPendientes();
  }, [refrescarPendientes]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    function alConectar() {
      setEnLinea(true);
    }
    function alDesconectar() {
      setEnLinea(false);
    }
    window.addEventListener('online', alConectar);
    window.addEventListener('offline', alDesconectar);

    const limpiarSync = registrarListenersSincronizacion(() => {
      sincronizarAhora();
    });

    return () => {
      window.removeEventListener('online', alConectar);
      window.removeEventListener('offline', alDesconectar);
      limpiarSync();
    };
  }, [sincronizarAhora]);

  const valor = useMemo(
    () => ({
      enLinea,
      pendientesCount,
      sincronizando,
      ultimoSync,
      encolarAccionOffline,
      sincronizarAhora,
      refrescarPendientes,
    }),
    [
      enLinea,
      pendientesCount,
      sincronizando,
      ultimoSync,
      encolarAccionOffline,
      sincronizarAhora,
      refrescarPendientes,
    ],
  );

  return <OfflineContexto.Provider value={valor}>{children}</OfflineContexto.Provider>;
}

export function useOffline() {
  const contexto = useContext(OfflineContexto);
  if (!contexto) {
    return {
      enLinea: true,
      pendientesCount: 0,
      sincronizando: false,
      ultimoSync: null,
      encolarAccionOffline: async (accion) => encolarMutacionOffline(accion),
      sincronizarAhora: async () => ({
        procesadas: 0,
        fallidas: 0,
        restantes: 0,
        sincronizadasIds: [],
      }),
      refrescarPendientes: async () => 0,
    };
  }
  return contexto;
}
