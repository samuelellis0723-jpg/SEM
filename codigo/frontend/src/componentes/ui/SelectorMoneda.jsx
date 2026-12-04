import { useI18n } from '../../contextos/I18nContexto.jsx';

const MONEDAS = Object.freeze([
  { codigo: 'CRC', etiqueta: 'CRC ₡' },
  { codigo: 'USD', etiqueta: 'USD $' },
]);

export function SelectorMoneda({ valor = 'CRC', onChange, deshabilitado = false }) {
  const { t } = useI18n();

  return (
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
  );
}
