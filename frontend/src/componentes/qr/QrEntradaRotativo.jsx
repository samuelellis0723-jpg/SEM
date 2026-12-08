import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { obtenerQrEntradaCliente } from '../../servicios/rutinasServicio.js';

function construirRutaQr(modulos) {
  if (!modulos || !Number.isInteger(modulos.size) || !modulos.data) {
    return '';
  }
  const partes = [];
  const size = modulos.size;
  for (let fila = 0; fila < size; fila += 1) {
    for (let columna = 0; columna < size; columna += 1) {
      if (modulos.data[fila * size + columna]) {
        partes.push(`M${columna} ${fila}h1v1h-1z`);
      }
    }
  }
  return partes.join('');
}

/**
 * QR rotativo real de Entrada / Asistencia.
 * El token se solicita al backend (HMAC con ventana de 60 s) y se dibuja
 * como QR escaneable. Nunca muestra un código fijo de demostración.
 */
export function QrEntradaRotativo({ intervaloSegundos = 60 }) {
  const { te } = useEmpresaI18n();
  const [datos, setDatos] = useState(null);
  const [segundosRestantes, setSegundosRestantes] = useState(intervaloSegundos);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(true);
  const cargandoRef = useRef(false);

  const cargarToken = useCallback(async () => {
    if (cargandoRef.current) return;
    cargandoRef.current = true;
    setCargando(true);
    try {
      const respuesta = await obtenerQrEntradaCliente();
      const dato = respuesta?.dato || null;
      if (!dato?.qrToken) {
        throw new Error(te('qr.rotativoError'));
      }
      setDatos(dato);
      setError(null);
      const expiraMs = dato.expiresAt ? new Date(dato.expiresAt).getTime() : NaN;
      const restantes = Number.isFinite(expiraMs)
        ? Math.max(1, Math.ceil((expiraMs - Date.now()) / 1000))
        : intervaloSegundos;
      setSegundosRestantes(Math.min(intervaloSegundos, restantes));
    } catch (err) {
      setDatos(null);
      setError(err?.mensaje || te('qr.rotativoError'));
    } finally {
      cargandoRef.current = false;
      setCargando(false);
    }
  }, [intervaloSegundos, te]);

  useEffect(() => {
    cargarToken();
    const temporizador = window.setInterval(() => {
      setSegundosRestantes((anterior) => {
        if (anterior <= 1) {
          cargarToken();
          return intervaloSegundos;
        }
        return anterior - 1;
      });
    }, 1000);

    return () => window.clearInterval(temporizador);
  }, [cargarToken, intervaloSegundos]);

  const codigoQr = useMemo(() => {
    if (!datos?.qrToken) return { ruta: '', tamano: 25 };
    try {
      const codigo = QRCode.create(datos.qrToken, { errorCorrectionLevel: 'M' });
      return {
        ruta: construirRutaQr(codigo.modules),
        tamano: codigo.modules.size,
      };
    } catch {
      return { ruta: '', tamano: 25 };
    }
  }, [datos?.qrToken]);
  const rutaQr = codigoQr.ruta;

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
        {rutaQr ? (
          <svg
            width="160"
            height="160"
            viewBox={`0 0 ${codigoQr.tamano} ${codigoQr.tamano}`}
            role="img"
            aria-label={`${te('qr.rotativoTitulo')} ${datos?.qrToken || ''}`}
            className="h-40 w-40 text-ink"
            shapeRendering="crispEdges"
          >
            <rect width={codigoQr.tamano} height={codigoQr.tamano} fill="var(--bg-surface)" />
            <path d={rutaQr} fill="currentColor" />
          </svg>
        ) : (
          <div
            role="status"
            className="flex h-40 w-40 items-center justify-center rounded border border-dashed border-line px-3 text-center text-xs text-muted"
          >
            {cargando ? te('qr.rotativoCargando') : te('qr.rotativoError')}
          </div>
        )}

        {error ? (
          <div role="alert" className="mt-3 space-y-2 text-center">
            <p className="text-xs font-medium text-clinical-red">{error}</p>
            <button
              type="button"
              onClick={cargarToken}
              className="min-h-[44px] cursor-pointer rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink"
            >
              {te('qr.rotativoReintentar')}
            </button>
          </div>
        ) : (
          <>
            <p className="sem-tabular mt-3 max-w-full break-all text-center text-[10px] font-semibold text-ink">
              {datos?.qrToken || te('qr.rotativoCargando')}
            </p>
            <p className="sem-tabular mt-1 text-xs text-muted">
              {te('qr.rotativoRenuevaEn', { segundos: segundosRestantes })}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
