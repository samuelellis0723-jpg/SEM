import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useTemaTenant } from '../../contextos/TemaTenantContexto.jsx';
import { Boton } from '../ui/Boton.jsx';
import { TarjetaRespaldoPrivado } from './TarjetaRespaldoPrivado.jsx';

const URLS_IMAGEN_FALLIDAS = new Set();

function detectarMovimientoReducido() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const MUSCULOS_I18N = Object.freeze({
  quadriceps: { es: 'Cuádriceps', en: 'Quadriceps' },
  cuadriceps: { es: 'Cuádriceps', en: 'Quadriceps' },
  chest: { es: 'Pectoral', en: 'Chest' },
  pectoral: { es: 'Pectoral', en: 'Chest' },
  back: { es: 'Espalda', en: 'Back' },
  espalda: { es: 'Espalda', en: 'Back' },
  core: { es: 'Core', en: 'Core' },
  glutes: { es: 'Glúteos', en: 'Glutes' },
  gluteos: { es: 'Glúteos', en: 'Glutes' },
  hamstrings: { es: 'Isquiotibiales', en: 'Hamstrings' },
  isquiotibiales: { es: 'Isquiotibiales', en: 'Hamstrings' },
  shoulders: { es: 'Hombros', en: 'Shoulders' },
  hombros: { es: 'Hombros', en: 'Shoulders' },
  arms: { es: 'Brazos', en: 'Arms' },
  brazos: { es: 'Brazos', en: 'Arms' },
});

function normalizarClaveTexto(texto) {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function traducirGrupoMuscular(musculo, idioma = 'es') {
  if (!musculo || typeof musculo !== 'string' || !musculo.trim()) {
    return idioma === 'en' ? 'Active muscle' : 'Músculo activo';
  }
  const clave = normalizarClaveTexto(musculo);
  const entrada = MUSCULOS_I18N[clave];
  if (entrada) {
    return idioma === 'en' ? entrada.en : entrada.es;
  }
  return musculo.trim();
}

function esUrlImagenValida(url) {
  if (typeof url !== 'string') {
    return false;
  }
  const limpia = url.trim();
  if (!limpia) {
    return false;
  }
  return /^(https?:\/\/|data:|blob:)/i.test(limpia);
}

function resolverZonaAnatomica(musculo) {
  if (!musculo || typeof musculo !== 'string') {
    return 'general';
  }
  const clave = normalizarClaveTexto(musculo);
  if (clave.includes('quad') || clave.includes('cuadricep')) return 'quadriceps';
  if (clave.includes('hamstring') || clave.includes('isquio')) return 'hamstrings';
  if (clave.includes('glute')) return 'glutes';
  if (clave.includes('chest') || clave.includes('pector') || clave.includes('pecho')) return 'chest';
  if (clave.includes('back') || clave.includes('espalda') || clave.includes('dorsal')) return 'back';
  if (clave.includes('core') || clave.includes('abdom')) return 'core';
  if (clave.includes('shoulder') || clave.includes('hombro') || clave.includes('deltoid')) {
    return 'shoulders';
  }
  if (clave.includes('arm') || clave.includes('brazo') || clave.includes('bicep') || clave.includes('tricep')) {
    return 'arms';
  }
  return 'general';
}

function IlustracionAnatomicaWabiSabi({ zona, filterId, altTexto, decorativa = false }) {
  return (
    <svg
      viewBox="0 0 180 200"
      role={decorativa ? undefined : 'img'}
      aria-label={decorativa ? undefined : altTexto}
      aria-hidden={decorativa ? 'true' : undefined}
      data-testid="visor-anatomico-svg"
      style={{ filter: `url(#${filterId})` }}
      className="h-44 w-40"
    >
      {/* Eje axial editorial */}
      <line
        x1="90"
        y1="14"
        x2="90"
        y2="188"
        stroke="var(--border-line)"
        strokeWidth="1"
        strokeDasharray="3 4"
      />

      {/* Cabeza y cuello */}
      <circle
        cx="90"
        cy="26"
        r="12"
        fill="none"
        stroke="var(--ink-primary)"
        strokeWidth="2.2"
      />
      <line
        x1="90"
        y1="38"
        x2="90"
        y2="48"
        stroke="var(--ink-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Clavículas y caja torácica */}
      <path
        d="M58 54 Q90 46 122 54 L114 96 Q90 102 66 96 Z"
        fill="none"
        stroke="var(--ink-primary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Pelvis */}
      <path
        d="M68 102 L112 102 L106 118 Q90 123 74 118 Z"
        fill="none"
        stroke="var(--ink-primary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Columna */}
      <line
        x1="90"
        y1="48"
        x2="90"
        y2="116"
        stroke="var(--ink-primary)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Brazos */}
      <path
        d="M58 54 L44 84 L38 114"
        fill="none"
        stroke="var(--ink-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M122 54 L136 84 L142 114"
        fill="none"
        stroke="var(--ink-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Piernas */}
      <path
        d="M76 118 L70 154 L66 186"
        fill="none"
        stroke="var(--ink-primary)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M104 118 L110 154 L114 186"
        fill="none"
        stroke="var(--ink-primary)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Nodos articulares */}
      {[
        [58, 54],
        [122, 54],
        [44, 84],
        [136, 84],
        [76, 118],
        [104, 118],
        [70, 154],
        [110, 154],
      ].map(([cx, cy], idx) => (
        <circle key={`art-${idx}`} cx={cx} cy={cy} r="2.3" fill="var(--ink-primary)" />
      ))}

      {/* Grupo muscular destacado en terracota editorial */}
      {zona === 'chest' ? (
        <g fill="var(--accent-terracotta)" fillOpacity="0.82" stroke="var(--ink-primary)" strokeWidth="1">
          <path d="M64 56 Q77 53 88 60 L88 74 Q74 76 64 68 Z" />
          <path d="M116 56 Q103 53 92 60 L92 74 Q106 76 116 68 Z" />
        </g>
      ) : null}

      {zona === 'back' ? (
        <g fill="var(--accent-terracotta)" fillOpacity="0.82" stroke="var(--ink-primary)" strokeWidth="1">
          <path d="M62 56 L88 60 L86 92 Q71 86 64 70 Z" />
          <path d="M118 56 L92 60 L94 92 Q109 86 116 70 Z" />
        </g>
      ) : null}

      {zona === 'shoulders' ? (
        <g fill="var(--accent-terracotta)" fillOpacity="0.84" stroke="var(--ink-primary)" strokeWidth="1">
          <ellipse cx="55" cy="57" rx="9" ry="7" transform="rotate(-18 55 57)" />
          <ellipse cx="125" cy="57" rx="9" ry="7" transform="rotate(18 125 57)" />
        </g>
      ) : null}

      {zona === 'arms' ? (
        <g fill="var(--accent-terracotta)" fillOpacity="0.84" stroke="var(--ink-primary)" strokeWidth="1">
          <ellipse cx="48" cy="72" rx="5.5" ry="12" transform="rotate(22 48 72)" />
          <ellipse cx="132" cy="72" rx="5.5" ry="12" transform="rotate(-22 132 72)" />
        </g>
      ) : null}

      {zona === 'core' ? (
        <g fill="var(--accent-terracotta)" fillOpacity="0.82" stroke="var(--ink-primary)" strokeWidth="1">
          <rect x="76" y="74" width="28" height="24" rx="6" />
        </g>
      ) : null}

      {zona === 'glutes' ? (
        <g fill="var(--accent-terracotta)" fillOpacity="0.84" stroke="var(--ink-primary)" strokeWidth="1">
          <ellipse cx="79" cy="112" rx="10" ry="8" />
          <ellipse cx="101" cy="112" rx="10" ry="8" />
        </g>
      ) : null}

      {zona === 'quadriceps' ? (
        <g fill="var(--accent-terracotta)" fillOpacity="0.84" stroke="var(--ink-primary)" strokeWidth="1">
          <ellipse cx="73" cy="135" rx="7" ry="15" transform="rotate(6 73 135)" />
          <ellipse cx="107" cy="135" rx="7" ry="15" transform="rotate(-6 107 135)" />
        </g>
      ) : null}

      {zona === 'hamstrings' ? (
        <g fill="var(--accent-terracotta)" fillOpacity="0.84" stroke="var(--ink-primary)" strokeWidth="1">
          <ellipse cx="73" cy="138" rx="6" ry="14" transform="rotate(6 73 138)" />
          <ellipse cx="107" cy="138" rx="6" ry="14" transform="rotate(-6 107 138)" />
          <ellipse cx="68" cy="168" rx="4" ry="9" />
          <ellipse cx="112" cy="168" rx="4" ry="9" />
        </g>
      ) : null}

      {zona === 'general' ? (
        <g fill="var(--accent-terracotta)" fillOpacity="0.82" stroke="var(--ink-primary)" strokeWidth="1">
          <ellipse cx="90" cy="72" rx="18" ry="14" />
        </g>
      ) : null}
    </svg>
  );
}

/**
 * Visor anatómico oficial de SEM.
 * Garantías:
 * 1. Un solo bucle activo en foco (`isActive` / `estaActivo`) + IntersectionObserver.
 * 2. Filtro SVG `<feColorMatrix>` en vivo ligado al tema multi-tenant.
 * 3. Tarjeta de respaldo privada automática si el ejercicio es privado y no tiene animación oficial.
 * 4. Soporte completo para `prefers-reduced-motion` y respaldo SVG Wabi-Sabi si falta o falla el recurso.
 */
export function VisorAnatomico({
  ejercicio,
  gifUrl: gifUrlProp,
  isActive,
  estaActivo,
  feColorMatrixPersonalizada,
  onSolicitarAnimacion,
  className = '',
}) {
  const { idioma, t } = useI18n();
  const { feColorMatrix: matrizContexto } = useTemaTenant();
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
  const [pausadoManual, setPausadoManual] = useState(false);

  const rawMediaUrl =
    gifUrlProp ||
    ejercicio?.gifUrl ||
    ejercicio?.animationUrl ||
    ejercicio?.animationAssetUrl ||
    ejercicio?.gifStoragePath ||
    null;
  const rawPosterUrl = ejercicio?.posterUrl || null;
  const mediaUrlLimpia = esUrlImagenValida(rawMediaUrl) ? rawMediaUrl.trim() : null;
  const posterUrlLimpia = esUrlImagenValida(rawPosterUrl) ? rawPosterUrl.trim() : null;

  const [imagenFallida, setImagenFallida] = useState(() =>
    Boolean(mediaUrlLimpia && URLS_IMAGEN_FALLIDAS.has(mediaUrlLimpia)),
  );
  const [imagenCargada, setImagenCargada] = useState(false);
  const [posterFallido, setPosterFallido] = useState(() =>
    Boolean(posterUrlLimpia && URLS_IMAGEN_FALLIDAS.has(posterUrlLimpia)),
  );
  const [posterCargado, setPosterCargado] = useState(false);

  useEffect(() => {
    setImagenFallida(Boolean(mediaUrlLimpia && URLS_IMAGEN_FALLIDAS.has(mediaUrlLimpia)));
    setImagenCargada(false);
  }, [mediaUrlLimpia]);

  useEffect(() => {
    setPosterFallido(Boolean(posterUrlLimpia && URLS_IMAGEN_FALLIDAS.has(posterUrlLimpia)));
    setPosterCargado(false);
  }, [posterUrlLimpia]);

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

  const esPrivado = Boolean(
    ejercicio?.esPrivado ||
      ejercicio?.isPrivate ||
      ejercicio?.visibility === 'private_only',
  );

  if (esPrivado && !rawMediaUrl) {
    return (
      <TarjetaRespaldoPrivado
        ejercicio={ejercicio}
        onSolicitarAnimacion={onSolicitarAnimacion}
      />
    );
  }

  const animationUrl = mediaUrlLimpia && !imagenFallida ? mediaUrlLimpia : null;
  const posterUrl = posterUrlLimpia && !posterFallido ? posterUrlLimpia : null;

  const nombre =
    (idioma === 'en' ? ejercicio?.nameEn : ejercicio?.nameEs) ||
    ejercicio?.nombre ||
    ejercicio?.nameEs ||
    ejercicio?.nameEn ||
    'Ejercicio';
  const musculoCrudo =
    ejercicio?.primaryMuscle ||
    ejercicio?.primaryMuscleGroup ||
    ejercicio?.musculoPrimario ||
    null;
  const musculoPrimario = traducirGrupoMuscular(musculoCrudo, idioma);
  const zonaAnatomica = resolverZonaAnatomica(musculoCrudo);
  const matrizActiva = feColorMatrixPersonalizada || matrizContexto;

  const debeReproducir =
    activoEnFoco &&
    esVisible &&
    documentoVisible &&
    !pausadoManual;

  const altTexto = t('anatomia.altAnimacion', {
    nombre,
    musculo: musculoPrimario,
  });

  return (
    <figure
      ref={contenedorRef}
      data-testid="visor-anatomico"
      data-active={String(debeReproducir)}
      data-color-matrix={matrizActiva}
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

      <div className="relative flex min-h-[180px] flex-col items-center justify-center rounded-xl bg-surface p-3">
        {debeReproducir && animationUrl ? (
          <>
            {!imagenCargada ? (
              <div className="flex flex-col items-center gap-2">
                <IlustracionAnatomicaWabiSabi
                  zona={zonaAnatomica}
                  filterId={filterId}
                  altTexto={altTexto}
                  decorativa
                />
                <span
                  data-testid="visor-anatomico-etiqueta-musculo"
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--accent-terracotta)' }}
                  />
                  {musculoPrimario}
                </span>
              </div>
            ) : null}
            <img
              src={animationUrl}
              alt={altTexto}
              loading="eager"
              decoding="async"
              onLoad={(evento) => {
                if (evento.currentTarget.naturalWidth === 0) {
                  URLS_IMAGEN_FALLIDAS.add(animationUrl);
                  setImagenFallida(true);
                  return;
                }
                setImagenCargada(true);
              }}
              onError={() => {
                URLS_IMAGEN_FALLIDAS.add(animationUrl);
                setImagenFallida(true);
              }}
              className={
                imagenCargada
                  ? 'max-h-56 w-full rounded-xl object-contain'
                  : 'pointer-events-none absolute h-0 w-0 opacity-0'
              }
            />
          </>
        ) : posterUrl ? (
          <>
            {!posterCargado ? (
              <div className="flex flex-col items-center gap-2">
                <IlustracionAnatomicaWabiSabi
                  zona={zonaAnatomica}
                  filterId={filterId}
                  altTexto={altTexto}
                  decorativa
                />
                <span
                  data-testid="visor-anatomico-etiqueta-musculo"
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--accent-terracotta)' }}
                  />
                  {musculoPrimario}
                </span>
              </div>
            ) : null}
            <img
              src={posterUrl}
              alt={altTexto}
              onLoad={(evento) => {
                if (evento.currentTarget.naturalWidth === 0) {
                  URLS_IMAGEN_FALLIDAS.add(posterUrl);
                  setPosterFallido(true);
                  return;
                }
                setPosterCargado(true);
              }}
              onError={() => {
                URLS_IMAGEN_FALLIDAS.add(posterUrl);
                setPosterFallido(true);
              }}
              className={
                posterCargado
                  ? 'max-h-56 w-full rounded-xl object-contain opacity-85'
                  : 'pointer-events-none absolute h-0 w-0 opacity-0'
              }
            />
          </>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <IlustracionAnatomicaWabiSabi
              zona={zonaAnatomica}
              filterId={filterId}
              altTexto={altTexto}
            />
            <span
              data-testid="visor-anatomico-etiqueta-musculo"
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink"
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--accent-terracotta)' }}
              />
              {musculoPrimario}
            </span>
          </div>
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
            onClick={() => setPausadoManual((prev) => !prev)}
          >
            {pausadoManual
              ? t('anatomia.reproducirAnimacion')
              : t('anatomia.pausarAnimacion')}
          </Boton>
        ) : null}
      </figcaption>
    </figure>
  );
}
