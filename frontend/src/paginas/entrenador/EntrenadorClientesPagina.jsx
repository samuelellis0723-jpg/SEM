import { Link, useParams } from 'react-router-dom';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { listarClientesEntrenador } from '../../servicios/rutinasServicio.js';

export function EntrenadorClientesPagina() {
  const { slug } = useParams();
  const { tf } = useEntrenamientoI18n();
  const base = slug ? `/g/${slug}/entrenador` : '/entrenador';

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const resp = await listarClientesEntrenador({}, { signal });
      return Array.isArray(resp?.datos) ? resp.datos : [];
    },
    { datosIniciales: [] },
  );

  const clientes = Array.isArray(datos) ? datos : [];

  return (
    <div className="space-y-5">
      <h1 className="sem-serif text-3xl text-ink">{tf('entrenador.clientes.titulo')}</h1>
      <EstadoVista
        estado={estado}
        tituloVacio={tf('entrenador.clientes.vacio')}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {clientes.map((cli) => (
            <TarjetaWashi key={cli.id} as="article" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="sem-serif text-2xl text-ink">{cli.fullName || cli.name}</h2>
                <SelloHanko tono={cli.appState === 'day_zero' ? 'ambar' : 'oliva'}>
                  {cli.appState || 'active_plan'}
                </SelloHanko>
              </div>
              <p className="text-xs text-muted">{cli.goalText || 'Fuerza e hipertrofia'}</p>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`${base}/clientes/${encodeURIComponent(cli.id)}`}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-paper px-4 text-xs font-semibold text-ink"
                >
                  {tf('entrenador.clientes.verFicha')}
                </Link>
                <Link
                  to={`${base}/estudio-rutina/${encodeURIComponent(cli.id)}`}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-accent px-4 text-xs font-semibold text-surface"
                >
                  {tf('entrenador.nav.estudio')}
                </Link>
              </div>
            </TarjetaWashi>
          ))}
        </div>
      </EstadoVista>
    </div>
  );
}
