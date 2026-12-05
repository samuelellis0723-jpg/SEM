import { useI18n } from '../../contextos/I18nContexto.jsx';

const OPCIONES_IDIOMA = [
  { codigo: 'es', sigla: 'ES', claveNombre: 'accesibilidad.idiomaEspanol' },
  { codigo: 'en', sigla: 'EN', claveNombre: 'accesibilidad.idiomaIngles' },
];

export function SelectorIdioma() {
  const { idioma, cambiarIdioma, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t('accesibilidad.selectorIdioma')}
      className="inline-flex items-center rounded-full border border-line bg-surface p-1"
    >
      {OPCIONES_IDIOMA.map(({ codigo, sigla, claveNombre }) => {
        const estaActivo = idioma === codigo;

        return (
          <button
            key={codigo}
            type="button"
            aria-pressed={estaActivo}
            onClick={() => cambiarIdioma(codigo)}
            className={`min-h-[44px] min-w-[44px] cursor-pointer rounded-full px-3 text-xs font-semibold tracking-wider transition-colors ${
              estaActivo
                ? 'bg-accent text-surface'
                : 'bg-transparent text-ink hover:bg-paper'
            }`}
          >
            {sigla}
            <span className="sr-only"> ({t(claveNombre)})</span>
          </button>
        );
      })}
    </div>
  );
}
