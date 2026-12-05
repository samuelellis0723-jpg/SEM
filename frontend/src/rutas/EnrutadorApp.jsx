import { Navigate, Route, Routes } from 'react-router-dom';
import { RutaProtegida } from './RutaProtegida.jsx';
import { RutaTenant } from './RutaTenant.jsx';
import { GuardiaPinRecepcion } from './GuardiaPinRecepcion.jsx';
import { LandingConciergePagina } from '../paginas/publico/LandingConciergePagina.jsx';
import { LoginPagina } from '../paginas/publico/LoginPagina.jsx';
import { ActivarCuentaPagina } from '../paginas/publico/ActivarCuentaPagina.jsx';
import { SelectorEntornoPagina } from '../paginas/publico/SelectorEntornoPagina.jsx';
import { TenantPortadaPagina } from '../paginas/publico/TenantPortadaPagina.jsx';
import { InicioBasePagina } from '../paginas/publico/InicioBasePagina.jsx';
import { NoEncontradaPagina } from '../paginas/publico/NoEncontradaPagina.jsx';
import { SuperAdminLayout } from '../paginas/superAdmin/SuperAdminLayout.jsx';
import { SuperAdminBandejaPagina } from '../paginas/superAdmin/SuperAdminBandejaPagina.jsx';
import { SuperAdminTenantsPagina } from '../paginas/superAdmin/SuperAdminTenantsPagina.jsx';
import { SuperAdminEstudioMarcaPagina } from '../paginas/superAdmin/SuperAdminEstudioMarcaPagina.jsx';
import { SuperAdminAnimacionesPagina } from '../paginas/superAdmin/SuperAdminAnimacionesPagina.jsx';
import { EmpresaLayout } from '../paginas/empresa/EmpresaLayout.jsx';
import { EmpresaResumenPagina } from '../paginas/empresa/EmpresaResumenPagina.jsx';
import { EmpresaMiembrosPagina } from '../paginas/empresa/EmpresaMiembrosPagina.jsx';
import { EmpresaPagosPagina } from '../paginas/empresa/EmpresaPagosPagina.jsx';
import { EmpresaBuzonPagina } from '../paginas/empresa/EmpresaBuzonPagina.jsx';
import { EmpresaEventosPagina } from '../paginas/empresa/EmpresaEventosPagina.jsx';
import { EmpresaPersonalPagina } from '../paginas/empresa/EmpresaPersonalPagina.jsx';
import { RecepcionKioscoPagina } from '../paginas/recepcion/RecepcionKioscoPagina.jsx';
import { RecepcionPinPagina } from '../paginas/recepcion/RecepcionPinPagina.jsx';
import { ClienteLayout } from '../paginas/cliente/ClienteLayout.jsx';
import { ClienteInicioPagina } from '../paginas/cliente/ClienteInicioPagina.jsx';
import { ClienteEntrenoPagina } from '../paginas/cliente/ClienteEntrenoPagina.jsx';
import { ClienteEventosPagina } from '../paginas/cliente/ClienteEventosPagina.jsx';
import { ClientePerfilPagina } from '../paginas/cliente/ClientePerfilPagina.jsx';
import { EntrenadorLayout } from '../paginas/entrenador/EntrenadorLayout.jsx';
import { EntrenadorHoyPagina } from '../paginas/entrenador/EntrenadorHoyPagina.jsx';
import { EntrenadorEstudioRutinaPagina } from '../paginas/entrenador/EntrenadorEstudioRutinaPagina.jsx';
import { EntrenadorClientesPagina } from '../paginas/entrenador/EntrenadorClientesPagina.jsx';
import { EntrenadorFichaPagina } from '../paginas/entrenador/EntrenadorFichaPagina.jsx';
import { EntrenadorBandejaIaPagina } from '../paginas/entrenador/EntrenadorBandejaIaPagina.jsx';
import { EntrenadorAgendaPagina } from '../paginas/entrenador/EntrenadorAgendaPagina.jsx';
import { EntrenadorChatPagina } from '../paginas/entrenador/EntrenadorChatPagina.jsx';
import { EntrenadorPagosPagina } from '../paginas/entrenador/EntrenadorPagosPagina.jsx';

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

function renderSubrutasEntrenador() {
  return (
    <>
      <Route index element={<Navigate to="hoy" replace />} />
      <Route path="hoy" element={<EntrenadorHoyPagina />} />
      <Route path="estudio-rutina/:clienteId" element={<EntrenadorEstudioRutinaPagina />} />
      <Route path="clientes" element={<EntrenadorClientesPagina />} />
      <Route path="clientes/:clienteId" element={<EntrenadorFichaPagina />} />
      <Route path="bandeja-ia" element={<EntrenadorBandejaIaPagina />} />
      <Route path="agenda" element={<EntrenadorAgendaPagina />} />
      <Route path="chat" element={<EntrenadorChatPagina />} />
      <Route path="pagos" element={<EntrenadorPagosPagina />} />
    </>
  );
}

export function EnrutadorApp() {
  return (
    <Routes>
      {/* Rutas públicas */}
      <Route path="/" element={<LandingConciergePagina />} />
      <Route path="/estado" element={<InicioBasePagina />} />
      <Route path="/login" element={<LoginPagina />} />
      <Route path="/activar/:token" element={<ActivarCuentaPagina />} />

      {/* Selector de entorno para cuentas multi-espacio */}
      <Route element={<RutaProtegida />}>
        <Route path="/selector-entorno" element={<SelectorEntornoPagina />} />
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
          <Route index element={<Navigate to="bandeja" replace />} />
          <Route path="bandeja" element={<SuperAdminBandejaPagina />} />
          <Route path="tenants" element={<SuperAdminTenantsPagina />} />
          <Route path="estudio-marca" element={<SuperAdminEstudioMarcaPagina />} />
          <Route path="estudio-marca/:tenantId" element={<SuperAdminEstudioMarcaPagina />} />
          <Route path="animaciones" element={<SuperAdminAnimacionesPagina />} />
        </Route>
      </Route>

      {/* Panel Empresa Multi-Sede */}
      <Route element={<RutaProtegida rolesPermitidos={['ADMIN_GIMNASIO', 'ENCARGADO_SEDE']} />}>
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
  );
}
