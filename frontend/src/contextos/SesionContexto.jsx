import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { limpiarCacheConsultas } from '../hooks/useConsultaApi.js';
import { EVENTO_SESION_INVALIDADA } from '../servicios/apiCliente.js';
import {
  cambiarEntorno as cambiarEntornoApi,
  cerrarSesion as cerrarSesionApi,
  iniciarSesion as iniciarSesionApi,
  obtenerSesionActual,
} from '../servicios/authServicio.js';

const SesionContexto = createContext(null);
const CLAVE_INDICIO_SESION = 'sem_sesion_hint';

function tieneIndicioSesion() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }
  try {
    return window.localStorage.getItem(CLAVE_INDICIO_SESION) === '1';
  } catch {
    return false;
  }
}

function guardarIndicioSesion(activo) {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    if (activo) {
      window.localStorage.setItem(CLAVE_INDICIO_SESION, '1');
    } else {
      window.localStorage.removeItem(CLAVE_INDICIO_SESION);
    }
  } catch {
    // Ignorar restricciones de almacenamiento en modo privado
  }
}

export function esRutaPublicaActual(pathname) {
  const ruta =
    typeof pathname === 'string'
      ? pathname
      : typeof window !== 'undefined' && window.location?.pathname
        ? window.location.pathname
        : '/';
  const limpia = ruta.replace(/\/+$/, '') || '/';
  if (
    limpia === '/' ||
    limpia === '/login' ||
    limpia === '/estado' ||
    limpia === '/privacidad' ||
    limpia === '/terminos' ||
    limpia === '/recuperar-contrasena'
  ) {
    return true;
  }
  if (
    limpia.startsWith('/activar/') ||
    limpia.startsWith('/activate/') ||
    limpia.startsWith('/restablecer-contrasena/')
  ) {
    return true;
  }
  return /^\/g\/[^/]+(\/login)?$/.test(limpia);
}

const EQUIVALENCIAS_ROL = Object.freeze({
  PLATFORM_SUPER_ADMIN: ['PLATFORM_SUPER_ADMIN'],
  COMPANY_ADMIN: ['GYM_OWNER', 'ADMIN_GIMNASIO', 'COMPANY_ADMIN'],
  GYM_OWNER: ['GYM_OWNER', 'ADMIN_GIMNASIO', 'COMPANY_ADMIN'],
  ADMIN_GIMNASIO: ['GYM_OWNER', 'ADMIN_GIMNASIO', 'COMPANY_ADMIN'],
  BRANCH_MANAGER: ['BRANCH_MANAGER', 'ENCARGADO_SEDE'],
  ENCARGADO_SEDE: ['BRANCH_MANAGER', 'ENCARGADO_SEDE'],
  RECEPTION: ['RECEPTION_KIOSK', 'RECEPTION'],
  RECEPTION_KIOSK: ['RECEPTION_KIOSK', 'RECEPTION'],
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

export function resolverRutaInicialSesion({
  user,
  usuario,
  activeWorkspace,
  entornoActivo,
  workspaces,
  entornos,
  requiresWorkspaceSelection,
  kiosk,
} = {}) {
  const cuenta = user || usuario || null;
  const entorno = activeWorkspace || entornoActivo || null;
  const listaEntornos = Array.isArray(workspaces)
    ? workspaces
    : Array.isArray(entornos)
      ? entornos
      : [];

  const rol = normalizarRol(
    entorno?.role ||
      (cuenta?.isPlatformSuperAdmin ? 'PLATFORM_SUPER_ADMIN' : cuenta?.role) ||
      (kiosk ? 'RECEPTION_KIOSK' : ''),
  );

  if (kiosk || rol === 'RECEPTION_KIOSK' || rol === 'RECEPTION') {
    return '/recepcion/kiosco';
  }

  if ((requiresWorkspaceSelection || listaEntornos.length > 1) && !cuenta?.isPlatformSuperAdmin) {
    return '/selector-entorno';
  }

  if (rol === 'PLATFORM_SUPER_ADMIN' || cuenta?.isPlatformSuperAdmin) {
    return '/super-admin/bandeja';
  }

  if (
    ['COMPANY_ADMIN', 'GYM_OWNER', 'ADMIN_GIMNASIO', 'BRANCH_MANAGER', 'ENCARGADO_SEDE'].includes(
      rol,
    )
  ) {
    return '/empresa/resumen';
  }

  if (['TRAINER', 'INDEPENDENT_TRAINER', 'ENTRENADOR', 'ENTRENADOR_INDEPENDIENTE'].includes(rol)) {
    return '/entrenador/hoy';
  }

  return '/cliente/inicio';
}

export function SesionProveedor({ children, sesionInicial = null, omitirRestauracion = false }) {
  const [estado, setEstado] = useState(() => {
    if (sesionInicial?.usuario || sesionInicial?.kiosk) {
      return 'authenticated';
    }
    if (omitirRestauracion || (esRutaPublicaActual() && !tieneIndicioSesion())) {
      return 'unauthenticated';
    }
    return 'loading';
  });
  const [usuario, setUsuario] = useState(() => {
    if (sesionInicial?.usuario) return sesionInicial.usuario;
    if (sesionInicial?.kiosk) {
      return { fullName: 'Recepción Kiosco', role: 'RECEPTION_KIOSK', isKiosk: true };
    }
    return null;
  });
  const [entornoActivo, setEntornoActivo] = useState(() => {
    if (sesionInicial?.entornoActivo) return sesionInicial.entornoActivo;
    if (sesionInicial?.kiosk) {
      return {
        tenantId: sesionInicial.kiosk.tenantId,
        branchId: sesionInicial.kiosk.branchId,
        role: 'RECEPTION_KIOSK',
        scope: sesionInicial.kiosk.scope || 'kiosk:reception',
      };
    }
    return null;
  });
  const [entornos, setEntornos] = useState(sesionInicial?.entornos || []);
  const [preferencias, setPreferencias] = useState(sesionInicial?.preferencias || {});
  const [error, setError] = useState(null);
  const [avisoSesion, setAvisoSesion] = useState(null);

  const limpiarAvisoSesion = useCallback(() => {
    setAvisoSesion(null);
  }, []);

  const aplicarDatoSesion = useCallback((dato) => {
    if (!dato?.user && dato?.kiosk) {
      guardarIndicioSesion(true);
      setUsuario({
        fullName: 'Recepción Kiosco',
        role: 'RECEPTION_KIOSK',
        isKiosk: true,
      });
      setEntornoActivo({
        tenantId: dato.kiosk.tenantId,
        branchId: dato.kiosk.branchId,
        role: 'RECEPTION_KIOSK',
        scope: dato.kiosk.scope || 'kiosk:reception',
      });
      setEntornos([]);
      setPreferencias(dato.preferences || {});
      setError(null);
      setEstado('authenticated');
      return;
    }

    if (!dato?.user) {
      guardarIndicioSesion(false);
      limpiarCacheConsultas();
      setUsuario(null);
      setEntornoActivo(null);
      setEntornos([]);
      setEstado('unauthenticated');
      return;
    }

    guardarIndicioSesion(true);
    setUsuario(dato.user);
    setEntornoActivo(dato.activeWorkspace || dato.workspaces?.[0] || null);
    setEntornos(Array.isArray(dato.workspaces) ? dato.workspaces : []);
    setPreferencias(dato.preferences || {});
    setError(null);
    setEstado('authenticated');
  }, []);

  const recargarSesion = useCallback(
    async (signal, { permitirRefresh } = {}) => {
      setEstado('loading');
      setError(null);
      const debeRefrescar =
        typeof permitirRefresh === 'boolean' ? permitirRefresh : tieneIndicioSesion();
      try {
        const respuesta = await obtenerSesionActual({
          signal,
          reintentarRefresh: debeRefrescar,
        });
        aplicarDatoSesion(respuesta?.dato);
        return respuesta?.dato || null;
      } catch (err) {
        if (err?.name === 'AbortError') {
          return null;
        }
        if (err?.status === 401) {
          guardarIndicioSesion(false);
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
    if (esRutaPublicaActual() && !tieneIndicioSesion()) {
      setEstado('unauthenticated');
      return undefined;
    }
    const controlador = new AbortController();
    recargarSesion(controlador.signal, { permitirRefresh: tieneIndicioSesion() });
    return () => controlador.abort();
  }, [sesionInicial, omitirRestauracion, recargarSesion]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const alInvalidarSesion = (evento) => {
      const mensaje = evento?.detail?.mensaje || 'Tu sesión ha expirado. Inicia sesión nuevamente.';
      guardarIndicioSesion(false);
      limpiarCacheConsultas();
      setUsuario(null);
      setEntornoActivo(null);
      setEntornos([]);
      setPreferencias({});
      setError(null);
      setAvisoSesion(mensaje);
      setEstado('unauthenticated');
    };
    window.addEventListener(EVENTO_SESION_INVALIDADA, alInvalidarSesion);
    return () => window.removeEventListener(EVENTO_SESION_INVALIDADA, alInvalidarSesion);
  }, []);

  const iniciarSesionCuenta = useCallback(
    async ({ identifier, password }) => {
      const respuesta = await iniciarSesionApi({ identifier, password });
      const dato = respuesta?.dato || null;
      setAvisoSesion(null);
      limpiarCacheConsultas();
      aplicarDatoSesion(dato);
      return dato;
    },
    [aplicarDatoSesion],
  );

  const cerrarSesionCuenta = useCallback(async ({ allDevices = false } = {}) => {
    try {
      await cerrarSesionApi({ allDevices });
    } finally {
      guardarIndicioSesion(false);
      limpiarCacheConsultas();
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
      limpiarCacheConsultas();
      setEntornoActivo(dato.activeWorkspace);
    }
    return dato;
  }, []);

  const rolActual =
    entornoActivo?.role ||
    (usuario?.isPlatformSuperAdmin ? 'PLATFORM_SUPER_ADMIN' : usuario?.role) ||
    null;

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
      avisoSesion,
      limpiarAvisoSesion,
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
      avisoSesion,
      limpiarAvisoSesion,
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

export function useSesionOpcional() {
  return useContext(SesionContexto);
}
