const VARIANTES_TARJETA = Object.freeze({
  estandar: 'rounded-2xl border border-line bg-surface p-5 sm:p-6',
  compacta: 'rounded-2xl border border-line bg-surface p-3.5 sm:p-4',
  interactiva:
    'sem-card-interactive rounded-[18px] border-[1.5px] border-line bg-surface p-4 active:scale-[0.985]',
  oscura: 'sem-callout-dark rounded-[20px] border border-ink bg-ink p-4 text-paper sm:p-5',
  completada:
    'sem-card-done rounded-[18px] border border-[#B9B6A8] bg-surface-done p-4 opacity-75 transition-opacity hover:opacity-90',
});

export function TarjetaWashi({
  children,
  as: Etiqueta = 'section',
  variante = 'estandar',
  activa = false,
  className = '',
  ...resto
}) {
  const claseVariante = VARIANTES_TARJETA[variante] || VARIANTES_TARJETA.estandar;
  const claseActiva = activa
    ? 'border-l-[3.5px] border-l-accent shadow-[0_6px_20px_rgba(37,37,32,0.08)]'
    : '';

  return (
    <Etiqueta className={`${claseVariante} ${claseActiva} ${className}`.trim()} {...resto}>
      {children}
    </Etiqueta>
  );
}
