import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { listarCitasEntrenador } from '../../servicios/rutinasServicio.js';

export function EntrenadorAgendaPagina() {
  const { tf } = useEntrenamientoI18n();

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const resp = await listarCitasEntrenador({}, { signal });
      return Array.isArray(resp?.datos) ? resp.datos : [];
    },
    { datosIniciales: [] },
  );

  const citas = Array.isArray(datos) ? datos : [];

  return (
    <div className="space-y-5">
      <h1 className="sem-serif text-3xl text-ink">{tf('entrenador.agenda.titulo')}</h1>
      <EstadoVista
        estado={estado}
        tituloVacio={tf('entrenador.agenda.vacio')}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        <div className="space-y-3">
          {citas.map((cita, idx) => {
            const esOpaco = cita.status === 'busy_opaque';
            return (
              <TarjetaWashi key={cita.id || `slot-${idx}`} as="article">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="sem-serif text-xl text-ink">
                    {esOpaco ? tf('entrenador.agenda.bloqueoOpaco') : cita.clientName || 'Evaluación'}
                  </p>
                  <SelloHanko tono={esOpaco ? 'neutro' : 'oliva'}>
                    {cita.status || 'confirmed'}
                  </SelloHanko>
                </div>
                <p className="sem-tabular mt-1 text-xs text-muted">
                  {cita.startsAt || cita.start} — {cita.endsAt || cita.end}
                </p>
              </TarjetaWashi>
            );
          })}
        </div>
      </EstadoVista>
    </div>
  );
}
