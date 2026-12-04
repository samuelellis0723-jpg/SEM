const TONOS_HANKO = Object.freeze({
  acento: 'border-accent/40 bg-accent/10 text-accent',
  oliva: 'border-olive/40 bg-olive/10 text-olive',
  ambar: 'border-amber/40 bg-amber/10 text-amber',
  clinico: 'border-clinical-red/40 bg-clinical-red/10 text-clinical-red',
  neutro: 'border-line bg-paper text-ink',
});

export function SelloHanko({ children, tono = 'acento', className = '', ...resto }) {
  const claseTono = TONOS_HANKO[tono] || TONOS_HANKO.acento;

  return (
    <span
      className={`sem-meta inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${claseTono} ${className}`}
      {...resto}
    >
      {children}
    </span>
  );
}
