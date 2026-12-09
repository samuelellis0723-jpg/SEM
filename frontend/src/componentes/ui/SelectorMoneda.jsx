import { useEffect, useState } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { obtenerTipoCambioPublico } from '../../servicios/tenantServicio.js';

const MONEDAS = Object.freeze([
  { codigo: 'CRC', etiqueta: 'CRC ₡' },
  { codigo: 'USD', etiqueta: 'USD $' },
]);

export function SelectorMoneda({
  valor = 'CRC',
  onChange,
  deshabilitado = false,
  mostrarTipoCambio = false,
}) {
  const { t } = useI18n();
  const [tipoCambio, setTipoCambio] = useState(null);

  useEffect(() => {
    if (!mostrarTipoCambio) return undefined;
    let cancelado = false;
    obtenerTipoCambioPublico()
      .then((resp) => {
        if (!cancelado && resp?.dato) {
          setTipoCambio(resp.dato);
        }
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [mostrarTipoCambio]);

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label={t('accesibilidad.selectorMoneda')}
        className="inline-flex items-center rounded-full border border-line bg-surface p-1"
      >
        {MONEDAS.map(({ codigo, etiqueta }) => {
          const activo = valor === codigo;
          return (
            <button
              key={codigo}
              type="button"
              disabled={deshabilitado}
              aria-pressed={activo}
              onClick={() => onChange?.(codigo)}
              className={`min-h-[44px] cursor-pointer rounded-full px-3 text-xs font-semibold tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                activo ? 'bg-accent text-surface' : 'bg-transparent text-ink hover:bg-paper'
              }`}
            >
              {etiqueta}
            </button>
          );
        })}
      </div>
      {mostrarTipoCambio && tipoCambio?.sell ? (
        <span
          className="sem-tabular rounded-full border border-line bg-paper px-2.5 py-1 text-[11px] text-muted"
          title={tipoCambio.source || 'BCCR'}
        >
          BCCR 1 USD ≈ ₡{Number(tipoCambio.sell).toFixed(0)}
        </span>
      ) : null}
    </div>
  );
}
