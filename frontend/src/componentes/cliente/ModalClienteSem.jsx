import { useEffect, useId, useRef } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';

/**
 * Diálogo Wabi-Sabi compacto (`.sem-dialog`) compatible con navegador y jsdom/jest-axe.
 */
export function ModalClienteSem({
  abierto,
  onCerrar,
  eyebrow,
  eyebrowTono = 'acento',
  titulo,
  children,
  mostrarCerrar = true,
}) {
  const { idioma, t } = useI18n();
  const idTitulo = useId();
  const disparadorPrevioRef = useRef(null);
  const dialogoRef = useRef(null);
  const onCerrarRef = useRef(onCerrar);

  useEffect(() => {
    onCerrarRef.current = onCerrar;
  }, [onCerrar]);

  useEffect(() => {
    if (!abierto) return undefined;

    disparadorPrevioRef.current = document.activeElement;
    if (dialogoRef.current && !dialogoRef.current.contains(document.activeElement)) {
      dialogoRef.current.focus();
    }

    function manejarTecla(evento) {
      if (evento.key === 'Escape' && typeof onCerrarRef.current === 'function') {
        onCerrarRef.current();
      }
    }

    window.addEventListener('keydown', manejarTecla);
    return () => {
      window.removeEventListener('keydown', manejarTecla);
      if (
        disparadorPrevioRef.current &&
        typeof disparadorPrevioRef.current.focus === 'function'
      ) {
        disparadorPrevioRef.current.focus();
      }
    };
  }, [abierto]);

  if (!abierto) return null;

  const colorEyebrow =
    eyebrowTono === 'oliva'
      ? 'text-olive'
      : eyebrowTono === 'neutro'
        ? 'text-muted'
        : 'text-accent';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(25,25,21,0.56)] p-4 backdrop-blur-[3px]"
      onClick={(evento) => {
        if (evento.target === evento.currentTarget && typeof onCerrar === 'function') {
          onCerrar();
        }
      }}
    >
      <div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className="sem-dialog max-h-[85vh] w-[min(350px,calc(100vw-32px))] overflow-y-auto rounded-[20px] border border-line bg-surface p-5 text-ink shadow-[0_24px_60px_rgba(37,37,32,0.34)] outline-none"
      >
        <div className="flex items-center justify-between gap-2">
          {eyebrow ? (
            <span className={`text-xs font-bold uppercase tracking-wider ${colorEyebrow}`}>
              {eyebrow}
            </span>
          ) : (
            <span />
          )}
          {mostrarCerrar ? (
            <button
              type="button"
              onClick={onCerrar}
              aria-label={t('accesibilidad.cerrarModal')}
              className="min-h-[36px] cursor-pointer rounded-lg border border-line bg-paper px-3 py-1 text-xs font-semibold text-ink transition hover:border-ink/40"
            >
              {idioma === 'en' ? 'Close' : 'Cerrar'}
            </button>
          ) : null}
        </div>

        <h2 id={idTitulo} className="sem-serif mt-2 text-xl font-semibold text-ink">
          {titulo}
        </h2>

        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}
