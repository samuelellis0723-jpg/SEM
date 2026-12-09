import { Outlet } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { ShellEditorial } from '../../componentes/ui/ShellEditorial.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';

const ENLACES_NAV = [
  { ruta: '/super-admin/bandeja', clave: 'superAdmin.nav.bandeja' },
  { ruta: '/super-admin/tenants', clave: 'superAdmin.nav.tenants' },
  { ruta: '/super-admin/estudio-marca/sem-flagship', clave: 'superAdmin.nav.marca' },
  { ruta: '/super-admin/animaciones', clave: 'superAdmin.nav.animaciones' },
];

export function SuperAdminLayout({ children }) {
  const { t, idioma } = useI18n();
  const sesion = useSesionOpcional();

  const enlaces = ENLACES_NAV.map(({ ruta, clave }) => ({
    to: ruta,
    label: t(clave),
  }));

  return (
    <ShellEditorial
      contenidoId="super-admin-contenido"
      saltarTexto={t('accesibilidad.saltarContenido')}
      eyebrow={idioma === 'en' ? 'MASTER CONSOLE' : 'CONSOLA MAESTRA'}
      tituloPortal={t('superAdmin.sello')}
      insigniaPortal={<SelloHanko tono="neutro">{t('superAdmin.badgeAislado')}</SelloHanko>}
      navLabel="Navegación Super-Admin"
      enlaces={enlaces}
      maxWidthClass="max-w-7xl"
      usuarioResumen={
        sesion?.usuario
          ? {
              nombre: sesion.usuario.fullName || sesion.usuario.email || 'Super-Admin',
              detalle: 'PLATFORM_SUPER_ADMIN',
            }
          : null
      }
      controlesHeader={
        <>
          <SelectorIdioma />
          {sesion?.estaAutenticado ? (
            <Boton
              variante="secundario"
              tamano="sm"
              onClick={() => sesion.cerrarSesionCuenta()}
            >
              {t('superAdmin.cerrarSesion')}
            </Boton>
          ) : null}
        </>
      }
    >
      {children || <Outlet />}
    </ShellEditorial>
  );
}
