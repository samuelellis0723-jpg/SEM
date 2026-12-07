import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';

export function SelectorModoEstudioPiso({ modo, onCambiarModo, compacto = false }) {
  const { idioma, tf } = useEntrenamientoI18n();
  const labelEstudio = tf('entrenador.modoEstudio');
  const labelPiso = tf('entrenador.modoPiso');

  return (
    <div
      role="group"
      aria-label="Modo de interfaz del entrenador"
      className={`inline-flex items-center rounded-full border border-line bg-paper shrink-0 ${
        compacto ? 'p-0.5' : 'p-1'
      }`}
    >
      <button
        type="button"
        aria-pressed={modo === 'estudio'}
        aria-label={compacto ? 'Modo Estudio Desktop' : undefined}
        onClick={() => onCambiarModo('estudio')}
        className={`cursor-pointer rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
          compacto ? 'px-2.5 py-1' : 'min-h-[44px] px-3.5'
        } ${
          modo === 'estudio' ? 'bg-ink text-paper' : 'bg-transparent text-ink hover:bg-surface'
        }`}
      >
        {compacto ? (idioma === 'en' ? 'Studio' : 'Estudio') : labelEstudio}
      </button>
      <button
        type="button"
        aria-pressed={modo === 'piso'}
        aria-label={compacto ? 'Modo Piso PWA' : undefined}
        onClick={() => onCambiarModo('piso')}
        className={`cursor-pointer rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
          compacto ? 'px-2.5 py-1' : 'min-h-[44px] px-3.5'
        } ${
          modo === 'piso' ? 'bg-ink text-paper' : 'bg-transparent text-ink hover:bg-surface'
        }`}
      >
        {compacto ? (idioma === 'en' ? 'Floor' : 'Piso') : labelPiso}
      </button>
    </div>
  );
}
