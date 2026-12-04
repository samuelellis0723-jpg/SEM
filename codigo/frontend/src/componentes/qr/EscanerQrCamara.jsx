import { useId, useState } from 'react';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

/**
 * Escáner de QR de Entrada / Asistencia para recepción.
 * Diferenciado explícitamente del QR de Acceso a la PWA.
 */
export function EscanerQrCamara({ alEscanearCodigo, mostrarSimulacion = true }) {
  const { te } = useEmpresaI18n();
  const inputId = useId();
  const [codigoManual, setCodigoManual] = useState('');

  function manejarEnvio(evento) {
    evento.preventDefault();
    const limpio = codigoManual.trim();
    if (!limpio) return;
    alEscanearCodigo?.(limpio);
    setCodigoManual('');
  }

  return (
    <section
      aria-labelledby="escaner-qr-titulo"
      className="rounded-lg border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="escaner-qr-titulo" className="text-lg text-ink">
            {te('qr.escanerTitulo')}
          </h2>
          <p className="mt-1 text-xs text-muted">{te('qr.escanerNotaDiferencia')}</p>
        </div>
        <span className="sem-meta rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-semibold text-ink">
          QR Entrada
        </span>
      </div>

      <div
        aria-hidden="true"
        className="mt-4 flex h-32 items-center justify-center rounded-md border border-dashed border-accent/50 bg-paper"
      >
        <div className="h-20 w-20 rounded border-2 border-accent/70" />
      </div>

      <form onSubmit={manejarEnvio} className="mt-4 flex flex-wrap gap-2">
        <label htmlFor={inputId} className="sr-only">
          {te('qr.codigoManualLabel')}
        </label>
        <input
          id={inputId}
          type="text"
          value={codigoManual}
          onChange={(evento) => setCodigoManual(evento.target.value)}
          placeholder={te('qr.codigoManualPlaceholder')}
          className="min-h-[44px] flex-1 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
        />
        <button
          type="submit"
          className="min-h-[44px] cursor-pointer rounded-md bg-accent px-4 py-2 text-sm font-medium text-surface"
        >
          {te('qr.procesarQrBtn')}
        </button>
      </form>

      {mostrarSimulacion ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => alEscanearCodigo?.('SEM-IN-VERDE-001')}
            className="min-h-[44px] cursor-pointer rounded-md border border-olive/40 bg-olive/10 px-3 py-2 text-xs font-semibold text-olive"
          >
            {te('qr.simularVerde')}
          </button>
          <button
            type="button"
            onClick={() => alEscanearCodigo?.('SEM-IN-AMBAR-002')}
            className="min-h-[44px] cursor-pointer rounded-md border border-amber/50 bg-amber/10 px-3 py-2 text-xs font-semibold text-amber"
          >
            {te('qr.simularAmbar')}
          </button>
          <button
            type="button"
            onClick={() => alEscanearCodigo?.('SEM-IN-TERRACOTA-003')}
            className="min-h-[44px] cursor-pointer rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-xs font-semibold text-accent"
          >
            {te('qr.simularTerracota')}
          </button>
          <button
            type="button"
            onClick={() => alEscanearCodigo?.('SEM-IN-ENTRENADOR-004')}
            className="min-h-[44px] cursor-pointer rounded-md border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink"
          >
            {te('qr.simularSuplente')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
