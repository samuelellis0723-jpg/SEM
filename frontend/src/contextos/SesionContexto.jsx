import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  cambiarEntorno as cambiarEntornoApi,
  cerrarSesion as cerrarSesionApi,
  iniciarSesion as iniciarSesionApi,
  obtenerSesionActual,
} from '../servicios/authServicio.js';

const SesionContexto = createContext(null);

const EQUIVALENCIAS_ROL = Object.freeze({
  PLATFORM_SUPER_ADMIN: ['PLATFORM_SUPER_ADMIN'],
  GYM_OWNER: ['GYM_OWNER', 'ADMIN_GIMNASIO'],
  ADMIN_GIMNASIO: ['GYM_OWNER', 'ADMIN_GIMNASIO'],
  BRANCH_MANAGER: ['BRANCH_MANAGER', 'ENCARGADO_SEDE'],
  ENCARGADO_SEDE: ['BRANCH_MANAGER', 'ENCARGADO_SEDE'],
  RECEPTION_KIOSK: ['RECEPTION_KIOSK'],
  TRAINER: ['TRAINER', 'ENTRENADOR'],
  ENTRENADOR: ['TRAINER', 'ENTRENADOR'],
  INDEPENDENT_TRAINER: ['INDEPENDENT_TRAINER', 'ENTRENADOR_INDEPENDIENTE'],
  ENTRENADOR_INDEPENDIENTE: ['INDEPENDENT_TRAINER', 'ENTRENADOR_INDEPENDIENTE'],
  CLIENT: ['CLIENT', 'CLIENTE'],
  CLIENTE: ['CLIENT', 'CLIENTE'],
});

export function normalizarRol(rol) {
  return typeof rol === 'string' ? rol.trim().toUpperCase() : '';
}

export function coincideRol(rolActual, rolesPermitidos = []) {
  if (!Array.isArray(rolesPermitidos) || rolesPermitidos.length === 0) {
    return true;
  }
  const actual = normalizarRol(rolActual);
  if (!actual) {
    return false;
  }
  const equivalentesActual = EQUIVALENCIAS_ROL[actual] || [actual];
  return rolesPermitidos.some((rol) => {
    const objetivo = normalizarRol(rol);
    const equivalentesObjetivo = EQUIVALENCIAS_ROL[objetivo] || [objetivo];
    return equivalentesActual.some((item) => equivalentesObjetivo.includes(item));
  });
}

export function SesionProveedor({ children, sesionInicial = null, omitirRestauracion = false }) {
  const [estado, setEstado] = useState(() => {
    if (sesionInicial?.usuario) {
      return 'authenticated';
    }
    if (omitirRestauracion) {
      return 'unauthenticated';
    }
    return 'loading';
  });
  const [usuario, setUsuario] = useState(sesionInicial?.usuario || null);
  const [entornoActivo, setEntornoActivo] = useState(sesionInicial?.entornoActivo || null);
  const [entornos, setEntornos] = useState(sesionInicial?.entornos || []);
  const [preferencias, setPreferencias] = useState(sesionInicial?.preferencias || {});
  const [error, setError] = useState(null);

  const aplicarDatoSesion = useCallback((dato) => {
    if (!dato?.user) {
      setUsuario(null);
      setEntornoActivo(null);
      setEntornos([]);
      setEstado('unauthenticated');
      return;
    }
    setUsuario(dato.user);
    setEntornoActivo(dato.activeWorkspace || dato.workspaces?.[0] || null);
    setEntornos(Array.isArray(dato.workspaces) ? dato.workspaces : []);
    setPreferencias(dato.preferences || {});
    setError(null);
    setEstado('authenticated');
  }, []);

  const recargarSesion = useCallback(
    async (signal) => {
      setEstado('loading');
      setError(null);
      try {
        const respuesta = await obtenerSesionActual({ signal });
        aplicarDatoSesion(respuesta?.dato);
        return respuesta?.dato || null;
      } catch (err) {
        if (err?.name === 'AbortError') {
          return null;
        }
        setUsuario(null);
        setEntornoActivo(null);
        setEntornos([]);
        setEstado('unauthenticated');
        if (err?.status && err.status !== 401) {
          setError(err);
        }
        return null;
      }
    },
    [aplicarDatoSesion],
  );

  useEffect(() => {
    if (sesionInicial || omitirRestauracion) {
      return undefined;
    }
    const controlador = new AbortController();
    recargarSesion(controlador.signal);
    return () => controlador.abort();
  }, [sesionInicial, omitirRestauracion, recargarSesion]);

  const iniciarSesionCuenta = useCallback(
    async ({ identifier, password }) => {
      const respuesta = await iniciarSesionApi({ identifier, password });
      const dato = respuesta?.dato || null;
      aplicarDatoSesion(dato);
      return dato;
    },
    [aplicarDatoSesion],
  );

  const cerrarSesionCuenta = useCallback(async ({ allDevices = false } = {}) => {
    try {
      await cerrarSesionApi({ allDevices });
    } finally {
      setUsuario(null);
      setEntornoActivo(null);
      setEntornos([]);
      setPreferencias({});
      setEstado('unauthenticated');
    }
  }, []);

  const seleccionarEntorno = useCallback(async ({ tenantId, branchId }) => {
    const respuesta = await cambiarEntornoApi({ tenantId, branchId });
    const dato = respuesta?.dato || null;
    if (dato?.activeWorkspace) {
      setEntornoActivo(dato.activeWorkspace);
    }
    return dato;
  }, []);

  const rolActual = entornoActivo?.role || usuario?.role || null;

  const tieneRol = useCallback(
    (rolesPermitidos) => coincideRol(rolActual, rolesPermitidos),
    [rolActual],
  );

  const valor = useMemo(
    () => ({
      estado,
      estaCargando: estado === 'loading',
      estaAutenticado: estado === 'authenticated',
      usuario,
      rolActual,
      entornoActivo,
      entornos,
      preferencias,
      error,
      iniciarSesionCuenta,
      cerrarSesionCuenta,
      seleccionarEntorno,
      recargarSesion,
      aplicarDatoSesion,
      tieneRol,
    }),
    [
      estado,
      usuario,
      rolActual,
      entornoActivo,
      entornos,
      preferencias,
      error,
      iniciarSesionCuenta,
      cerrarSesionCuenta,
      seleccionarEntorno,
      recargarSesion,
      aplicarDatoSesion,
      tieneRol,
    ],
  );

  return <SesionContexto.Provider value={valor}>{children}</SesionContexto.Provider>;
}

export function useSesion() {
  const contexto = useContext(SesionContexto);
  if (!contexto) {
    throw new Error('useSesion debe utilizarse dentro de <SesionProveedor>.');
  }
  return contexto;
}
