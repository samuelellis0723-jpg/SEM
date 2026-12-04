import { useEffect, useState } from 'react';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

function generarTokenRotativo(prefijo, ciclo) {
  return `${prefijo}-${String(ciclo).padStart(4, '0')}`;
}

/**
 * QR rotativo cada 60 s exclusivamente para Entrada / Asistencia.
 * Distinto del QR estático de Acceso a la PWA.
 */
export function QrEntradaRotativo({ prefijo = 'SEM-IN', intervaloSegundos = 60 }) {
  const { te } = useEmpresaI18n();
  const [segundosRestantes, setSegundosRestantes] = useState(intervaloSegundos);
  const [ciclo, setCiclo] = useState(1);

  useEffect(() => {
    const temporizador = window.setInterval(() => {
      setSegundosRestantes((anterior) => {
        if (anterior <= 1) {
          setCiclo((c) => c + 1);
          return intervaloSegundos;
        }
        return anterior - 1;
      });
    }, 1000);

    return () => window.clearInterval(temporizador);
  }, [intervaloSegundos]);

  const token = generarTokenRotativo(prefijo, ciclo);

  return (
    <section
      aria-labelledby="qr-rotativo-titulo"
      className="rounded-lg border border-line bg-surface p-5"
    >
      <h2 id="qr-rotativo-titulo" className="text-lg text-ink">
        {te('qr.rotativoTitulo')}
      </h2>
      <p className="mt-1 text-xs text-muted">{te('qr.rotativoSubtitulo')}</p>

      <div className="mt-4 flex flex-col items-center rounded-md border border-line bg-paper p-4">
        <svg
          width="112"
          height="112"
          viewBox="0 0 112 112"
          role="img"
          aria-label={`${te('qr.rotativoTitulo')} ${token}`}
          className="text-ink"
        >
          <rect width="112" height="112" fill="var(--bg-surface)" />
          <rect x="8" y="8" width="28" height="28" fill="currentColor" />
          <rect x="14" y="14" width="16" height="16" fill="var(--bg-surface)" />
          <rect x="18" y="18" width="8" height="8" fill="currentColor" />
          <rect x="76" y="8" width="28" height="28" fill="currentColor" />
          <rect x="82" y="14" width="16" height="16" fill="var(--bg-surface)" />
          <rect x="86" y="18" width="8" height="8" fill="currentColor" />
          <rect x="8" y="76" width="28" height="28" fill="currentColor" />
          <rect x="14" y="82" width="16" height="16" fill="var(--bg-surface)" />
          <rect x="18" y="86" width="8" height="8" fill="currentColor" />
          <rect x="46" y="46" width="20" height="20" fill="var(--accent-terracotta)" />
          <rect x="76" y="76" width="12" height="12" fill="currentColor" />
          <rect x="92" y="92" width="12" height="12" fill="currentColor" />
        </svg>

        <p className="sem-tabular mt-3 text-xs font-semibold text-ink">{token}</p>
        <p className="sem-tabular mt-1 text-xs text-muted">
          {te('qr.rotativoRenuevaEn', { segundos: segundosRestantes })}
        </p>
      </div>
    </section>
  );
}
