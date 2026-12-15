import { useMemo, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Construye una matriz SVG escaneable sin dependencias externas de red.
 */
function construirQrSvg(texto) {
  const valor = String(texto || '').trim();
  if (!valor) return null;
  try {
    const qr = QRCode.create(valor, { errorCorrectionLevel: 'M' });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const margen = 2;
    const totalSize = size + margen * 2;
    const comandos = [];
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (data[y * size + x]) {
          comandos.push(`M${x + margen},${y + margen}h1v1h-1z`);
        }
      }
    }
    return { size: totalSize, pathD: comandos.join('') };
  } catch {
    return null;
  }
}

/**
 * Tarjeta editorial Wabi-Sabi con código QR escaneable para descargar la PWA
 * o abrir el enlace directo de activación/acceso desde el móvil.
 */
export function TarjetaQrDescargaPwa({
  url,
  titulo = 'Código QR para descargar la app en el móvil',
  descripcion = 'Escanea con la cámara del teléfono para abrir el enlace, instalar la PWA de SEM y activar o iniciar sesión.',
  etiquetaEnlace = 'Enlace directo',
  tamano = 'md',
  mostrarEnlace = true,
  className = '',
}) {
  const [copiado, setCopiado] = useState(false);

  const urlNormalizada = useMemo(() => {
    if (url && String(url).trim()) {
      return String(url).trim();
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/?instalar=1`;
    }
    return 'https://app.sem.fit/?instalar=1';
  }, [url]);

  const qrSvg = useMemo(() => construirQrSvg(urlNormalizada), [urlNormalizada]);

  async function copiarUrl() {
    try {
      await navigator.clipboard?.writeText?.(urlNormalizada);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(true);
    }
  }

  const cajaQrClases =
    tamano === 'sm' ? 'h-36 w-36 p-2.5' : tamano === 'lg' ? 'h-52 w-52 p-3.5' : 'h-44 w-44 p-3';

  return (
    <div
      className={`rounded-2xl border border-line bg-paper p-4 text-center ${className}`}
      data-testid="tarjeta-qr-pwa"
    >
      <p className="text-xs font-semibold text-ink">{titulo}</p>
      {descripcion ? (
        <p className="mt-1 text-[11px] leading-relaxed text-muted">{descripcion}</p>
      ) : null}

      {qrSvg ? (
        <div
          className={`mx-auto mt-3 flex items-center justify-center rounded-xl border-2 border-ink bg-[#FAF9F5] shadow-xs ${cajaQrClases}`}
        >
          <svg
            viewBox={`0 0 ${qrSvg.size} ${qrSvg.size}`}
            className="h-full w-full text-ink"
            shapeRendering="crispEdges"
            role="img"
            aria-label={titulo}
          >
            <rect width={qrSvg.size} height={qrSvg.size} fill="#FAF9F5" />
            <path fill="currentColor" d={qrSvg.pathD} />
          </svg>
        </div>
      ) : null}

      {mostrarEnlace ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-left">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {etiquetaEnlace}
            </p>
            <a
              href={urlNormalizada}
              target="_blank"
              rel="noreferrer"
              className="block truncate font-mono text-[11px] text-olive underline hover:text-ink"
            >
              {urlNormalizada}
            </a>
          </div>
          <button
            type="button"
            onClick={copiarUrl}
            className="shrink-0 cursor-pointer rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11px] font-semibold text-ink transition hover:border-ink/40"
          >
            {copiado ? 'Copiado' : 'Copiar'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
