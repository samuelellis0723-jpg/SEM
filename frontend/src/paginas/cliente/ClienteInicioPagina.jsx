import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QrEntradaRotativo } from '../../componentes/qr/QrEntradaRotativo.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { obtenerInicioCliente } from '../../servicios/rutinasServicio.js';

export function ClienteInicioPagina() {
  const { slug } = useParams();
  const { tf } = useEntrenamientoI18n();
  const [citaSolicitada, setCitaSolicitada] = useState(false);

  const { estado, datos, error, recargar } = useConsultaApi(async (signal) => {
    const resp = await obtenerInicioCliente({ signal });
    return resp?.dato || null;
  });

  const rutaEntreno = slug ? `/g/${slug}/cliente/entreno` : '/cliente/entreno';

  // Estado Día 0 blindado: jamás muestra borradores ni propuestas de IA (`ai_proposal`).
  const esDiaCero =
    datos?.appState === 'day_zero' ||
    datos?.appState === 'onboarding' ||
    datos?.mesocycleStatus === 'ai_proposal' ||
    datos?.mesocycleStatus === 'draft';

  return (
    <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
      {esDiaCero ? (
        <div data-testid="cliente-estado-dia-cero" className="space-y-5">
          <TarjetaWashi className="space-y-4">
            <SelloHanko tono="ambar">{tf('cliente.diaCero.sello')}</SelloHanko>
            <h1 className="sem-serif text-3xl text-ink">{tf('cliente.diaCero.titulo')}</h1>
            <p className="text-sm leading-relaxed text-muted">
              {tf('cliente.diaCero.descripcion')}
            </p>

            {datos?.assignedTrainer ? (
              <div className="rounded-xl border border-line bg-paper p-4">
                <p className="sem-meta text-[11px] text-muted">
                  {tf('cliente.diaCero.entrenadorAsignado')}
                </p>
                <p className="sem-serif mt-1 text-xl text-ink">{datos.assignedTrainer.name}</p>
              </div>
            ) : null}

            <Boton
              variante={citaSolicitada ? 'oliva' : 'primario'}
              disabled={citaSolicitada}
              onClick={() => setCitaSolicitada(true)}
            >
              {citaSolicitada
                ? tf('cliente.diaCero.citaSolicitada')
                : tf('cliente.diaCero.agendarCita')}
            </Boton>
          </TarjetaWashi>
        </div>
      ) : (
        <div className="space-y-5">
          <TarjetaWashi className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SelloHanko tono="oliva">{tf('cliente.inicio.saludo')}</SelloHanko>
              {datos?.rampModeActive ? (
                <SelloHanko tono="ambar">{tf('cliente.inicio.modoRampa')}</SelloHanko>
              ) : null}
            </div>
            <h1 className="sem-serif text-3xl text-ink">
              {datos?.todayPreview?.dayLabel || tf('cliente.inicio.saludo')}
            </h1>
            {datos?.cycleGoal ? (
              <p className="text-sm text-muted">
                <strong className="text-ink">{tf('cliente.inicio.metaCiclo')}: </strong>
                {datos.cycleGoal}
              </p>
            ) : null}

            <Link
              to={rutaEntreno}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-accent px-6 text-sm font-medium text-surface hover:opacity-95"
            >
              {tf('cliente.inicio.irEntreno')}
            </Link>
          </TarjetaWashi>

          <QrEntradaRotativo prefijo="SEM-IN" />
        </div>
      )}
    </EstadoVista>
  );
}
