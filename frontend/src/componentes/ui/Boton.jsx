const ESTILOS_VARIANTE = Object.freeze({
  primario: 'bg-ink text-paper border-ink hover:bg-ink/90',
  acento: 'bg-accent text-paper border-accent hover:bg-accent/90',
  secundario: 'bg-paper text-ink border-line hover:border-ink/40',
  fantasma: 'bg-transparent text-ink border-transparent hover:bg-paper',
  peligro: 'bg-clinical-red text-paper border-clinical-red hover:bg-clinical-red/90',
  oliva: 'bg-olive text-paper border-olive hover:bg-olive/90',
});

const ESTILOS_TAMANO = Object.freeze({
  sm: 'min-h-[44px] px-3.5 py-2 text-xs',
  md: 'min-h-[44px] px-4 py-2.5 text-sm',
  lg: 'min-h-[48px] px-6 py-3 text-base',
});

export function Boton({
  children,
  variante = 'primario',
  tamano = 'md',
  type = 'button',
  cargando = false,
  disabled = false,
  className = '',
  ...resto
}) {
  const claseVariante = ESTILOS_VARIANTE[variante] || ESTILOS_VARIANTE.primario;
  const claseTamano = ESTILOS_TAMANO[tamano] || ESTILOS_TAMANO.md;

  return (
    <button
      type={type}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border font-semibold transition active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50 ${claseVariante} ${claseTamano} ${className}`}
      {...resto}
    >
      {children}
    </button>
  );
}
