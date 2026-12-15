import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { EstadoVista } from '../componentes/ui/EstadoVista.jsx';
import { useSesionOpcional } from '../contextos/SesionContexto.jsx';
import { RutaProtegida } from './RutaProtegida.jsx';
import { RutaTenant } from './RutaTenant.jsx';
import { LandingConciergePagina } from '../paginas/publico/LandingConciergePagina.jsx';
import { LoginPagina } from '../paginas/publico/LoginPagina.jsx';
import { ActivarCuentaPagina } from '../paginas/publico/ActivarCuentaPagina.jsx';
import { RecuperarContrasenaPagina } from '../paginas/publico/RecuperarContrasenaPagina.jsx';
import { PoliticaPrivacidadPagina } from '../paginas/publico/PoliticaPrivacidadPagina.jsx';
import { TerminosCondicionesPagina } from '../paginas/publico/TerminosCondicionesPagina.jsx';
import { SelectorEntornoPagina } from '../paginas/publico/SelectorEntornoPagina.jsx';
import { TenantPortadaPagina } from '../paginas/publico/TenantPortadaPagina.jsx';
import { InicioBasePagina } from '../paginas/publico/InicioBasePagina.jsx';
import { NoEncontradaPagina } from '../paginas/publico/NoEncontradaPagina.jsx';

function cargarPagina(importador, nombreExport) {
  return lazy(() => importador().then((modulo) => ({ default: modulo[nombreExport] })));
}

const SuperAdminLayout = cargarPagina(
  () => import('../paginas/superAdmin/SuperAdminLayout.jsx'),
  'SuperAdminLayout',
);
const SuperAdminBandejaPagina = cargarPagina(
  () => import('../paginas/superAdmin/SuperAdminBandejaPagina.jsx'),
  'SuperAdminBandejaPagina',
);
const SuperAdminTenantsPagina = cargarPagina(
  () => import('../paginas/superAdmin/SuperAdminTenantsPagina.jsx'),
  'SuperAdminTenantsPagina',
);
const SuperAdminEstadisticasPagina = cargarPagina(
  () => import('../paginas/superAdmin/SuperAdminEstadisticasPagina.jsx'),
  'SuperAdminEstadisticasPagina',
);
const SuperAdminProspeccionPagina = cargarPagina(
  () => import('../paginas/superAdmin/SuperAdminProspeccionPagina.jsx'),
  'SuperAdminProspeccionPagina',
);
const SuperAdminInvestigadoraPagina = cargarPagina(
  () => import('../paginas/superAdmin/SuperAdminInvestigadoraPagina.jsx'),
  'SuperAdminInvestigadoraPagina',
);
const SuperAdminEstudioMarcaPagina = cargarPagina(
  () => import('../paginas/superAdmin/SuperAdminEstudioMarcaPagina.jsx'),
  'SuperAdminEstudioMarcaPagina',
);
const SuperAdminAnimacionesPagina = cargarPagina(
  () => import('../paginas/superAdmin/SuperAdminAnimacionesPagina.jsx'),
  'SuperAdminAnimacionesPagina',
);

const EmpresaLayout = cargarPagina(
  () => import('../paginas/empresa/EmpresaLayout.jsx'),
  'EmpresaLayout',
);
const EmpresaResumenPagina = cargarPagina(
  () => import('../paginas/empresa/EmpresaResumenPagina.jsx'),
  'EmpresaResumenPagina',
);
const EmpresaMiembrosPagina = cargarPagina(
  () => import('../paginas/empresa/EmpresaMiembrosPagina.jsx'),
  'EmpresaMiembrosPagina',
);
const EmpresaPagosPagina = cargarPagina(
  () => import('../paginas/empresa/EmpresaPagosPagina.jsx'),
  'EmpresaPagosPagina',
);
const EmpresaBuzonPagina = cargarPagina(
  () => import('../paginas/empresa/EmpresaBuzonPagina.jsx'),
  'EmpresaBuzonPagina',
);
const EmpresaEventosPagina = cargarPagina(
  () => import('../paginas/empresa/EmpresaEventosPagina.jsx'),
  'EmpresaEventosPagina',
);
const EmpresaPersonalPagina = cargarPagina(
  () => import('../paginas/empresa/EmpresaPersonalPagina.jsx'),
  'EmpresaPersonalPagina',
);

const GuardiaPinRecepcion = cargarPagina(
  () => import('./GuardiaPinRecepcion.jsx'),
  'GuardiaPinRecepcion',
);
const RecepcionKioscoPagina = cargarPagina(
  () => import('../paginas/recepcion/RecepcionKioscoPagina.jsx'),
  'RecepcionKioscoPagina',
);
const RecepcionPinPagina = cargarPagina(
  () => import('../paginas/recepcion/RecepcionPinPagina.jsx'),
  'RecepcionPinPagina',
);

const ClienteLayout = cargarPagina(
  () => import('../paginas/cliente/ClienteLayout.jsx'),
  'ClienteLayout',
);
const ClienteInicioPagina = cargarPagina(
  () => import('../paginas/cliente/ClienteInicioPagina.jsx'),
  'ClienteInicioPagina',
);
const ClienteEntrenoPagina = cargarPagina(
  () => import('../paginas/cliente/ClienteEntrenoPagina.jsx'),
  'ClienteEntrenoPagina',
);
const ClienteEventosPagina = cargarPagina(
  () => import('../paginas/cliente/ClienteEventosPagina.jsx'),
  'ClienteEventosPagina',
);
const ClientePerfilPagina = cargarPagina(
  () => import('../paginas/cliente/ClientePerfilPagina.jsx'),
  'ClientePerfilPagina',
);

const EntrenadorLayout = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorLayout.jsx'),
  'EntrenadorLayout',
);
const EntrenadorHoyPagina = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorHoyPagina.jsx'),
  'EntrenadorHoyPagina',
);
const EntrenadorEstudioRutinaPagina = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorEstudioRutinaPagina.jsx'),
  'EntrenadorEstudioRutinaPagina',
);
const EntrenadorClientesPagina = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorClientesPagina.jsx'),
  'EntrenadorClientesPagina',
);
const EntrenadorFichaPagina = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorFichaPagina.jsx'),
  'EntrenadorFichaPagina',
);
const EntrenadorBandejaIaPagina = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorBandejaIaPagina.jsx'),
  'EntrenadorBandejaIaPagina',
);
const EntrenadorAgendaPagina = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorAgendaPagina.jsx'),
  'EntrenadorAgendaPagina',
);
const EntrenadorChatPagina = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorChatPagina.jsx'),
  'EntrenadorChatPagina',
);
const EntrenadorEventosPagina = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorEventosPagina.jsx'),
  'EntrenadorEventosPagina',
);
const EntrenadorPagosPagina = cargarPagina(
  () => import('../paginas/entrenador/EntrenadorPagosPagina.jsx'),
  'EntrenadorPagosPagina',
);

function CargandoRutaFallback() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <EstadoVista estado="loading" />
    </main>
  );
}

function renderSubrutasCliente() {
  return (
    <>
      <Route index element={<Navigate to="inicio" replace />} />
      <Route path="inicio" element={<ClienteInicioPagina />} />
      <Route path="entreno" element={<ClienteEntrenoPagina />} />
      <Route path="eventos" element={<ClienteEventosPagina />} />
      <Route path="perfil" element={<ClientePerfilPagina />} />
    </>
  );
}

function RedirigirSubrutaEntrenador({ destino }) {
  const { slug } = useParams();
  const base = slug ? `/g/${slug}/entrenador` : '/entrenador';
  return <Navigate to={`${base}/${destino}`} replace />;
}

function RedirigirPerfilSegunRol() {
  const sesion = useSesionOpcional();
  const slug = sesion?.entornoActivo?.slug;
  const rol = String(sesion?.rolActual || '').toUpperCase();
  if (rol === 'CLIENT' || rol === 'CLIENTE') {
    return <Navigate to={slug ? `/g/${slug}/cliente/perfil` : '/cliente/perfil'} replace />;
  }
  if (rol.includes('TRAINER') || rol.includes('ENTRENADOR')) {
    return <Navigate to={slug ? `/g/${slug}/entrenador/hoy` : '/entrenador/hoy'} replace />;
  }
  if (['COMPANY_ADMIN', 'GYM_OWNER', 'ADMIN_GIMNASIO', 'BRANCH_MANAGER', 'ENCARGADO_SEDE'].includes(rol)) {
    return <Navigate to="/empresa/resumen" replace />;
  }
  return <Navigate to="/selector-entorno" replace />;
}

function renderSubrutasEntrenador() {
  return (
    <>
      <Route index element={<Navigate to="hoy" replace />} />
      <Route path="hoy" element={<EntrenadorHoyPagina />} />
      <Route path="estudio-rutina" element={<RedirigirSubrutaEntrenador destino="estudio-rutina/activo" />} />
      <Route path="estudio-rutina/:clienteId" element={<EntrenadorEstudioRutinaPagina />} />
      <Route path="ejercicios" element={<RedirigirSubrutaEntrenador destino="estudio-rutina/activo" />} />
      <Route path="plantillas" element={<RedirigirSubrutaEntrenador destino="estudio-rutina/activo?vista=estudio" />} />
      <Route path="perfil" element={<RedirigirSubrutaEntrenador destino="hoy" />} />
      <Route path="clientes" element={<EntrenadorClientesPagina />} />
      <Route path="clientes/:clienteId" element={<EntrenadorFichaPagina />} />
      <Route path="bandeja-ia" element={<EntrenadorBandejaIaPagina />} />
      <Route path="agenda" element={<EntrenadorAgendaPagina />} />
      <Route path="eventos" element={<EntrenadorEventosPagina />} />
      <Route path="chat" element={<EntrenadorChatPagina />} />
      <Route path="pagos" element={<EntrenadorPagosPagina />} />
    </>
  );
}

export function EnrutadorApp() {
  return (
    <Suspense fallback={<CargandoRutaFallback />}>
      <Routes>
      {/* Rutas públicas */}
      <Route path="/" element={<LandingConciergePagina />} />
      <Route path="/estado" element={<InicioBasePagina />} />
      <Route path="/login" element={<LoginPagina />} />
      <Route path="/activar/:token" element={<ActivarCuentaPagina />} />
      <Route path="/activate/:token" element={<ActivarCuentaPagina />} />
      <Route path="/recuperar-contrasena" element={<RecuperarContrasenaPagina />} />
      <Route path="/restablecer-contrasena/:token" element={<RecuperarContrasenaPagina />} />
      <Route path="/privacidad" element={<PoliticaPrivacidadPagina />} />
      <Route path="/terminos" element={<TerminosCondicionesPagina />} />

      {/* Selector de entorno para cuentas multi-espacio y rutas directas amigables */}
      <Route element={<RutaProtegida />}>
        <Route path="/selector-entorno" element={<SelectorEntornoPagina />} />
        <Route path="/perfil" element={<RedirigirPerfilSegunRol />} />
      </Route>
      <Route
        element={
          <RutaProtegida
            rolesPermitidos={[
              'ENTRENADOR',
              'ENTRENADOR_INDEPENDIENTE',
              'TRAINER',
              'INDEPENDENT_TRAINER',
            ]}
          />
        }
      >
        <Route path="/ejercicios" element={<Navigate to="/entrenador/estudio-rutina/activo" replace />} />
        <Route
          path="/plantillas"
          element={<Navigate to="/entrenador/estudio-rutina/activo?vista=estudio" replace />}
        />
      </Route>

      {/* Entorno brandeado por gimnasio (/g/:slug) */}
      <Route path="/g/:slug" element={<RutaTenant />}>
        <Route index element={<TenantPortadaPagina />} />
        <Route path="login" element={<LoginPagina />} />

        <Route element={<RutaProtegida rolesPermitidos={['CLIENTE', 'CLIENT']} />}>
          <Route path="cliente" element={<ClienteLayout />}>
            {renderSubrutasCliente()}
          </Route>
        </Route>

        <Route
          element={
            <RutaProtegida
              rolesPermitidos={[
                'ENTRENADOR',
                'ENTRENADOR_INDEPENDIENTE',
                'TRAINER',
                'INDEPENDENT_TRAINER',
              ]}
            />
          }
        >
          <Route path="entrenador" element={<EntrenadorLayout />}>
            {renderSubrutasEntrenador()}
          </Route>
        </Route>
      </Route>

      {/* PWA Cliente (ruta directa /cliente/*) */}
      <Route element={<RutaProtegida rolesPermitidos={['CLIENTE', 'CLIENT']} />}>
        <Route path="/cliente" element={<ClienteLayout />}>
          {renderSubrutasCliente()}
        </Route>
      </Route>

      {/* Entrenador Adaptativo (ruta directa /entrenador/*) */}
      <Route
        element={
          <RutaProtegida
            rolesPermitidos={[
              'ENTRENADOR',
              'ENTRENADOR_INDEPENDIENTE',
              'TRAINER',
              'INDEPENDENT_TRAINER',
            ]}
          />
        }
      >
        <Route path="/entrenador" element={<EntrenadorLayout />}>
          {renderSubrutasEntrenador()}
        </Route>
      </Route>

      {/* Consola Super-Admin ("Nosotros") */}
      <Route element={<RutaProtegida rolesPermitidos={['PLATFORM_SUPER_ADMIN']} />}>
        <Route path="/super-admin" element={<SuperAdminLayout />}>
          <Route index element={<Navigate to="estadisticas" replace />} />
          <Route path="estadisticas" element={<SuperAdminEstadisticasPagina />} />
          <Route path="prospeccion" element={<SuperAdminProspeccionPagina />} />
          <Route path="investigadora" element={<SuperAdminInvestigadoraPagina />} />
          <Route path="bandeja" element={<SuperAdminBandejaPagina />} />
          <Route path="tenants" element={<SuperAdminTenantsPagina />} />
          <Route path="estudio-marca" element={<SuperAdminEstudioMarcaPagina />} />
          <Route path="estudio-marca/:tenantId" element={<SuperAdminEstudioMarcaPagina />} />
          <Route path="animaciones" element={<SuperAdminAnimacionesPagina />} />
        </Route>
      </Route>

      {/* Panel Empresa Multi-Sede */}
      <Route
        element={
          <RutaProtegida
            rolesPermitidos={[
              'COMPANY_ADMIN',
              'GYM_OWNER',
              'ADMIN_GIMNASIO',
              'BRANCH_MANAGER',
              'ENCARGADO_SEDE',
            ]}
          />
        }
      >
        <Route path="/empresa" element={<EmpresaLayout />}>
          <Route index element={<Navigate to="resumen" replace />} />
          <Route path="resumen" element={<EmpresaResumenPagina />} />
          <Route path="miembros" element={<EmpresaMiembrosPagina />} />
          <Route path="pagos" element={<EmpresaPagosPagina />} />
          <Route path="buzon" element={<EmpresaBuzonPagina />} />
          <Route path="eventos" element={<EmpresaEventosPagina />} />
          <Route path="personal" element={<EmpresaPersonalPagina />} />
        </Route>
      </Route>

      {/* Modo Recepción / Kiosco aislado con PIN */}
      <Route path="/recepcion/pin" element={<RecepcionPinPagina />} />
      <Route
        path="/recepcion/kiosco"
        element={
          <GuardiaPinRecepcion>
            <RecepcionKioscoPagina />
          </GuardiaPinRecepcion>
        }
      />
      <Route
        path="/recepcion"
        element={
          <GuardiaPinRecepcion>
            <RecepcionKioscoPagina />
          </GuardiaPinRecepcion>
        }
      />

      {/* Fallback 404 */}
      <Route path="*" element={<NoEncontradaPagina />} />
      </Routes>
    </Suspense>
  );
}
