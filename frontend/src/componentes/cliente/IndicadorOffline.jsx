import { useOffline } from '../../contextos/OfflineContexto.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { Boton } from '../ui/Boton.jsx';

export function IndicadorOffline() {
  const { enLinea, pendientesCount, sincronizando, sincronizarAhora } = useOffline();
  const { tf } = useEntrenamientoI18n();

  if (enLinea && pendientesCount === 0 && !sincronizando) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="indicador-offline"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber/40 bg-amber/10 px-4 py-2 text-xs text-ink"
    >
      <span>
        {!enLinea
          ? tf('offline.sinConexion')
          : sincronizando
            ? tf('offline.sincronizando')
            : tf('offline.pendientes', { n: pendientesCount })}
      </span>
      {enLinea && pendientesCount > 0 ? (
        <Boton variante="secundario" tamano="sm" cargando={sincronizando} onClick={() => sincronizarAhora()}>
          {tf('offline.sincronizarAhora')}
        </Boton>
      ) : null}
    </div>
  );
}
