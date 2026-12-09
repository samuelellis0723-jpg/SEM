import { useEffect, useId, useRef } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { Boton } from './Boton.jsx';

export function ModalAccesible({ abierto, onCerrar, titulo, descripcion, children, pie }) {
  const { t } = useI18n();
  const idTitulo = useId();
  const idDescripcion = useId();
  const disparadorPrevioRef = useRef(null);
  const contenedorRef = useRef(null);
  const onCerrarRef = useRef(onCerrar);

  useEffect(() => {
    onCerrarRef.current = onCerrar;
  }, [onCerrar]);

  useEffect(() => {
    if (!abierto) {
      return undefined;
    }

    disparadorPrevioRef.current = document.activeElement;
    if (
      contenedorRef.current &&
      !contenedorRef.current.contains(document.activeElement)
    ) {
      contenedorRef.current.focus();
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

  if (!abierto) {
    return null;
  }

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
        ref={contenedorRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={descripcion ? idDescripcion : undefined}
        tabIndex={-1}
        className="w-full max-w-lg rounded-[20px] border border-line bg-surface p-6 text-ink shadow-[0_24px_60px_rgba(37,37,32,0.34)] outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={idTitulo} className="sem-serif text-2xl text-ink">
              {titulo}
            </h2>
            {descripcion ? (
              <p id={idDescripcion} className="mt-1 text-sm text-muted">
                {descripcion}
              </p>
            ) : null}
          </div>
          <Boton
            variante="fantasma"
            tamano="sm"
            onClick={onCerrar}
            aria-label={t('accesibilidad.cerrarModal')}
          >
            ✕
          </Boton>
        </div>

        <div className="mt-4">{children}</div>

        {pie ? <div className="mt-6 flex flex-wrap justify-end gap-3">{pie}</div> : null}
      </div>
    </div>
  );
}
