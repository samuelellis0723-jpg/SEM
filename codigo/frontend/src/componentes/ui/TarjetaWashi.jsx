export function TarjetaWashi({
  children,
  as: Etiqueta = 'section',
  className = '',
  ...resto
}) {
  return (
    <Etiqueta
      className={`rounded-2xl border border-line bg-surface p-5 shadow-xs sm:p-6 ${className}`}
      {...resto}
    >
      {children}
    </Etiqueta>
  );
}
