import { useEffect, useMemo, useState } from 'react';
import { useInstalacionPwa } from '../../hooks/useInstalacionPwa.js';
import { ModalAccesible } from './ModalAccesible.jsx';
import { TarjetaQrDescargaPwa } from './TarjetaQrDescargaPwa.jsx';

/**
 * Botón "Descargar app" + modal de instalación PWA (Android/iOS/Desktop + QR móvil).
 * Si el navegador expone beforeinstallprompt en móvil, instala directo en 1 toque;
 * en escritorio o iOS Safari abre la guía + QR escaneable.
 */
export function BotonDescargarAppPwa({
  etiqueta = 'Descargar app',
  etiquetaInstalada = 'App instalada',
  variante = 'secundario',
  tamano = 'md',
  urlDescarga,
  nombreApp = 'SEM',
  autoAbrirConParametro = false,
  className = '',
}) {
  const {
    puedeInstalarNativo,
    estaInstalada,
    instalando,
    resultadoInstalacion,
    esIos,
    esMovil,
    instalar,
  } = useInstalacionPwa();

  const [modalAbierto, setModalAbierto] = useState(false);

  const urlQr = useMemo(() => {
    if (urlDescarga) return urlDescarga;
    if (typeof window !== 'undefined' && window.location?.origin) {
      const ruta = window.location.pathname || '/';
      return `${window.location.origin}${ruta}?instalar=1`;
    }
    return 'https://app.sem.fit/?instalar=1';
  }, [urlDescarga]);

  useEffect(() => {
    if (!autoAbrirConParametro || typeof window === 'undefined' || estaInstalada) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('instalar') === '1') {
      setModalAbierto(true);
    }
  }, [autoAbrirConParametro, estaInstalada]);

  async function manejarClickPrincipal() {
    if (estaInstalada) return;
    if (puedeInstalarNativo && esMovil) {
      const res = await instalar();
      if (res?.outcome === 'accepted') return;
    }
    setModalAbierto(true);
  }

  const estilosVariante =
    variante === 'primario'
      ? 'border border-ink bg-ink text-paper hover:bg-ink/90'
      : variante === 'oliva'
        ? 'border border-olive bg-olive text-surface hover:bg-ink hover:border-ink'
        : 'border border-line bg-surface text-ink hover:border-ink/40';

  const estilosTamano =
    tamano === 'sm'
      ? 'min-h-[44px] px-4 text-xs'
      : 'min-h-[48px] px-5 text-sm';

  if (estaInstalada) {
    return (
      <span
        className={`inline-flex items-center gap-2 rounded-xl border border-olive/40 bg-olive/10 px-4 py-2 text-xs font-semibold text-olive ${className}`}
      >
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-olive" />
        {etiquetaInstalada}
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={manejarClickPrincipal}
        disabled={instalando}
        data-testid="boton-descargar-app"
        className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition ${estilosVariante} ${estilosTamano} ${className}`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4 shrink-0"
        >
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M5 21h14" />
        </svg>
        <span>{instalando ? 'Instalando...' : etiqueta}</span>
      </button>

      <ModalAccesible
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        titulo={`Descargar app ${nombreApp}`}
        descripcion="Instala la PWA directamente en tu teléfono o computadora sin pasar por tiendas."
        pie={
          <button
            type="button"
            onClick={() => setModalAbierto(false)}
            className="min-h-[42px] cursor-pointer rounded-xl border border-line bg-paper px-4 text-xs font-semibold text-ink hover:border-ink/40"
          >
            Cerrar
          </button>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-paper p-3.5">
            <img
              src="/icons/sem-icon-512.png?v=20261216-2"
              alt={`Icono ${nombreApp}`}
              className="h-14 w-14 shrink-0 rounded-2xl border border-line bg-surface object-cover shadow-xs"
            />
            <div className="min-w-0">
              <p className="sem-serif text-base font-semibold text-ink">{nombreApp}</p>
              <p className="text-xs text-muted">
                Aplicación oficial SEM · Acceso directo sin landing
              </p>
            </div>
          </div>

          {puedeInstalarNativo ? (
            <div className="rounded-2xl border border-olive/40 bg-olive/10 p-4 text-center">
              <p className="text-xs font-medium text-ink">
                Este dispositivo permite instalación directa en 1 toque.
              </p>
              <button
                type="button"
                onClick={async () => {
                  const res = await instalar();
                  if (res?.outcome === 'accepted') {
                    setModalAbierto(false);
                  }
                }}
                disabled={instalando}
                className="mt-3 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-olive px-5 text-sm font-semibold text-surface transition hover:bg-ink"
              >
                {instalando ? 'Abriendo instalador...' : `Instalar ${nombreApp} ahora`}
              </button>
            </div>
          ) : null}

          {resultadoInstalacion === 'dismissed' ? (
            <p className="rounded-xl border border-line bg-paper px-3 py-2 text-xs text-muted">
              Cancelaste el diálogo de instalación. Puedes volver a intentarlo cuando gustes o seguir los pasos de abajo.
            </p>
          ) : null}

          {!esMovil ? (
            <TarjetaQrDescargaPwa
              url={urlQr}
              titulo={`Escanea con tu celular para descargar ${nombreApp}`}
              descripcion="Abre la cámara de tu teléfono, escanea el código QR y toca «Descargar app» o «Agregar a pantalla de inicio»."
              tamano="md"
            />
          ) : null}

          <div className="space-y-2.5 rounded-2xl border border-line bg-paper p-4 text-xs text-ink">
            <p className="font-semibold">
              {esIos
                ? 'Cómo instalar en iPhone / iPad (Safari):'
                : 'Cómo instalar manualmente en tu teléfono:'}
            </p>
            {esIos ? (
              <ol className="list-decimal space-y-1.5 pl-4 text-muted">
                <li>
                  Abre este enlace en <strong className="text-ink">Safari</strong>.
                </li>
                <li>
                  Toca el botón <strong className="text-ink">Compartir</strong> (cuadro con flecha hacia arriba).
                </li>
                <li>
                  Selecciona <strong className="text-ink">Agregar a pantalla de inicio</strong> y pulsa <strong className="text-ink">Agregar</strong>.
                </li>
              </ol>
            ) : (
              <ol className="list-decimal space-y-1.5 pl-4 text-muted">
                <li>
                  <strong className="text-ink">Android (Chrome / Edge):</strong> toca el menú{' '}
                  <strong className="text-ink">⋮</strong> y elige{' '}
                  <strong className="text-ink">Instalar aplicación</strong> o{' '}
                  <strong className="text-ink">Agregar a la pantalla principal</strong>.
                </li>
                <li>
                  <strong className="text-ink">iPhone / iPad (Safari):</strong> toca{' '}
                  <strong className="text-ink">Compartir</strong> y elige{' '}
                  <strong className="text-ink">Agregar a pantalla de inicio</strong>.
                </li>
              </ol>
            )}
          </div>
        </div>
      </ModalAccesible>
    </>
  );
}
