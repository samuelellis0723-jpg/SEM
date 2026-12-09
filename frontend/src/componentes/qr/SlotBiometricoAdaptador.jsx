import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

/**
 * Slot Biométrico preparado para futuras integraciones USB/SDK.
 * En v1.0 muestra el estado explícito sin SDK físico y permite simular lectura.
 */
export function SlotBiometricoAdaptador({ alSimularLectura }) {
  const { te } = useEmpresaI18n();

  return (
    <section
      aria-labelledby="slot-biometrico-titulo"
      className="rounded-lg border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="slot-biometrico-titulo" className="text-base text-ink">
            {te('qr.biometricoTitulo')}
          </h2>
          <p className="mt-1 text-xs text-muted">{te('qr.biometricoEstado')}</p>
        </div>

        <button
          type="button"
          onClick={() => alSimularLectura?.('BIO-HUELLA-001')}
          className="min-h-[44px] cursor-pointer rounded-md border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-ink"
        >
          {te('qr.biometricoSimularBtn')}
        </button>
      </div>
    </section>
  );
}
