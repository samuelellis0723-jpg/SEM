import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';

export function SelectorModoEstudioPiso({ modo, onCambiarModo }) {
  const { tf } = useEntrenamientoI18n();

  return (
    <div
      role="group"
      aria-label="Modo de interfaz del entrenador"
      className="inline-flex items-center rounded-full border border-line bg-surface p-1"
    >
      <button
        type="button"
        aria-pressed={modo === 'estudio'}
        onClick={() => onCambiarModo('estudio')}
        className={`min-h-[44px] cursor-pointer rounded-full px-3 text-xs font-semibold transition-colors ${
          modo === 'estudio' ? 'bg-accent text-surface' : 'bg-transparent text-ink hover:bg-paper'
        }`}
      >
        {tf('entrenador.modoEstudio')}
      </button>
      <button
        type="button"
        aria-pressed={modo === 'piso'}
        onClick={() => onCambiarModo('piso')}
        className={`min-h-[44px] cursor-pointer rounded-full px-3 text-xs font-semibold transition-colors ${
          modo === 'piso' ? 'bg-accent text-surface' : 'bg-transparent text-ink hover:bg-paper'
        }`}
      >
        {tf('entrenador.modoPiso')}
      </button>
    </div>
  );
}
