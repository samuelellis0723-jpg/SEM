import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { listarEventosCliente } from '../../servicios/rutinasServicio.js';

export function ClienteEventosPagina() {
  const { idioma, tf } = useEntrenamientoI18n();

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const resp = await listarEventosCliente({}, { signal });
      return Array.isArray(resp?.datos) ? resp.datos : [];
    },
    { datosIniciales: [] },
  );

  const eventos = Array.isArray(datos) ? datos : [];

  return (
    <div className="space-y-5">
      <h1 className="sem-serif text-3xl text-ink">{tf('cliente.eventos.titulo')}</h1>
      <EstadoVista
        estado={estado}
        tituloVacio={tf('cliente.eventos.vacio')}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        <div className="space-y-4">
          {eventos.map((ev) => (
            <TarjetaWashi key={ev.id} as="article" className="space-y-2">
              <SelloHanko tono="acento">{ev.scope || 'Evento'}</SelloHanko>
              <h2 className="sem-serif text-2xl text-ink">
                {idioma === 'en' ? ev.titleEn || ev.titleEs : ev.titleEs}
              </h2>
              <p className="text-sm text-muted">
                {idioma === 'en' ? ev.bodyEn || ev.bodyEs : ev.bodyEs}
              </p>
            </TarjetaWashi>
          ))}
        </div>
      </EstadoVista>
    </div>
  );
}
