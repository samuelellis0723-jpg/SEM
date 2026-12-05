import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useTemaTenant } from '../../contextos/TemaTenantContexto.jsx';
import { Boton } from '../ui/Boton.jsx';
import { TarjetaRespaldoPrivado } from './TarjetaRespaldoPrivado.jsx';

function detectarMovimientoReducido() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Visor anatómico oficial de SEM.
 * Garantías:
 * 1. Un solo bucle activo en foco (`isActive` / `estaActivo`) + IntersectionObserver.
 * 2. Filtro SVG `<feColorMatrix>` en vivo ligado al tema multi-tenant.
 * 3. Tarjeta de respaldo privada automática si el ejercicio es privado y no tiene animación oficial.
 * 4. Soporte completo para `prefers-reduced-motion`.
 */
export function VisorAnatomico({
  ejercicio,
  isActive,
  estaActivo,
  feColorMatrixPersonalizada,
  onSolicitarAnimacion,
  className = '',
}) {
  const { idioma, t } = useI18n();
  const { feColorMatrix: matrizContexto, tema } = useTemaTenant();
  const idBase = useId().replace(/:/g, '');
  const filterId = `sem-muscle-tint-${idBase}`;
  const contenedorRef = useRef(null);

  const activoEnFoco =
    typeof isActive === 'boolean'
      ? isActive
      : typeof estaActivo === 'boolean'
        ? estaActivo
        : true;

  const [esVisible, setEsVisible] = useState(true);
  const [documentoVisible, setDocumentoVisible] = useState(true);
  const [prefiereMovimientoReducido] = useState(detectarMovimientoReducido);
  const [reproduccionManual, setReproduccionManual] = useState(false);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !contenedorRef.current) {
      return undefined;
    }
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas[0]) {
          setEsVisible(entradas[0].isIntersecting);
        }
      },
      { threshold: 0.25 },
    );
    observador.observe(contenedorRef.current);
    return () => observador.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }
    function manejarVisibilidad() {
      setDocumentoVisible(document.visibilityState !== 'hidden');
    }
    document.addEventListener('visibilitychange', manejarVisibilidad);
    return () => document.removeEventListener('visibilitychange', manejarVisibilidad);
  }, []);

  const animationUrl = ejercicio?.animationUrl || ejercicio?.animationAssetUrl || null;
  const posterUrl = ejercicio?.posterUrl || null;
  const esPrivado = Boolean(
    ejercicio?.esPrivado ||
      ejercicio?.isPrivate ||
      ejercicio?.visibility === 'private_only',
  );

  if (esPrivado && !animationUrl) {
    return (
      <TarjetaRespaldoPrivado
        ejercicio={ejercicio}
        onSolicitarAnimacion={onSolicitarAnimacion}
      />
    );
  }

  const nombre =
    (idioma === 'en' ? ejercicio?.nameEn : ejercicio?.nameEs) ||
    ejercicio?.nombre ||
    ejercicio?.nameEs ||
    ejercicio?.nameEn ||
    'Ejercicio';
  const musculoPrimario = ejercicio?.primaryMuscle || ejercicio?.musculoPrimario || 'Músculo activo';
  const matrizActiva = feColorMatrixPersonalizada || matrizContexto;

  const debeReproducir =
    activoEnFoco &&
    esVisible &&
    documentoVisible &&
    (!prefiereMovimientoReducido || reproduccionManual);

  const altTexto = t('anatomia.altAnimacion', {
    nombre,
    musculo: musculoPrimario,
  });

  return (
    <figure
      ref={contenedorRef}
      data-testid="visor-anatomico"
      data-active={String(debeReproducir)}
      className={`relative overflow-hidden rounded-2xl border border-line bg-paper p-4 ${className}`}
    >
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        className="pointer-events-none absolute h-0 w-0"
      >
        <defs>
          <filter id={filterId} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={matrizActiva} />
          </filter>
        </defs>
      </svg>

      <div className="flex min-h-[180px] items-center justify-center rounded-xl bg-surface p-3">
        {debeReproducir && animationUrl ? (
          <img
            src={animationUrl}
            alt={altTexto}
            decoding="async"
            style={{
              filter: `url(#${filterId})`,
              mixBlendMode: tema?.mode === 'dark' ? 'normal' : 'multiply',
            }}
            className="max-h-56 w-auto object-contain"
          />
        ) : posterUrl ? (
          <img
            src={posterUrl}
            alt={altTexto}
            style={{ filter: `url(#${filterId})` }}
            className="max-h-56 w-auto object-contain opacity-85"
          />
        ) : (
          <svg
            viewBox="0 0 120 150"
            role="img"
            aria-label={altTexto}
            style={{ filter: `url(#${filterId})` }}
            className="h-44 w-44"
          >
            <circle cx="60" cy="22" r="12" fill="none" stroke="#252520" strokeWidth="3" />
            <line
              x1="60"
              y1="34"
              x2="60"
              y2="92"
              stroke="#252520"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <line
              x1="32"
              y1="52"
              x2="88"
              y2="52"
              stroke="#252520"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <line
              x1="60"
              y1="92"
              x2="40"
              y2="136"
              stroke="#252520"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <line
              x1="60"
              y1="92"
              x2="80"
              y2="136"
              stroke="#252520"
              strokeWidth="3"
              strokeLinecap="round"
            />
            {/* Músculo rojo base que el filtro <feColorMatrix> tiñe dinámicamente al color de marca */}
            <ellipse cx="60" cy="60" rx="16" ry="12" fill="#E11D2E" />
          </svg>
        )}
      </div>

      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          <strong className="text-ink">{nombre}</strong> · {musculoPrimario}
        </span>

        {!activoEnFoco ? (
          <span className="sem-meta text-[11px] text-muted">{t('anatomia.enPausaFoco')}</span>
        ) : prefiereMovimientoReducido ? (
          <Boton
            variante="secundario"
            tamano="sm"
            onClick={() => setReproduccionManual((prev) => !prev)}
          >
            {reproduccionManual
              ? t('anatomia.pausarAnimacion')
              : t('anatomia.reproducirAnimacion')}
          </Boton>
        ) : null}
      </figcaption>
    </figure>
  );
}
