const ESTILOS_VARIANTE = Object.freeze({
  primario: 'bg-accent text-surface border-accent hover:opacity-95',
  secundario: 'bg-surface text-ink border-line hover:bg-paper',
  fantasma: 'bg-transparent text-ink border-transparent hover:bg-paper',
  peligro: 'bg-clinical-red text-surface border-clinical-red hover:opacity-95',
  oliva: 'bg-olive text-surface border-olive hover:opacity-95',
});

const ESTILOS_TAMANO = Object.freeze({
  sm: 'min-h-[44px] px-3 py-2 text-xs',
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
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50 ${claseVariante} ${claseTamano} ${className}`}
      {...resto}
    >
      {children}
    </button>
  );
}
