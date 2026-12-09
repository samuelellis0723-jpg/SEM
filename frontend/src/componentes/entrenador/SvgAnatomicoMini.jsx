import { useEffect, useState } from 'react';

const MAPA_MUSCULOS = Object.freeze({
  pierna: 'Pierna',
  piernas: 'Pierna',
  quadriceps: 'Pierna',
  glutes: 'Pierna',
  hamstrings: 'Pierna',
  cuadriceps: 'Pierna',
  'cuádriceps': 'Pierna',
  gluteo: 'Pierna',
  'glúteo': 'Pierna',
  isquios: 'Pierna',
  isquiosurales: 'Pierna',
  pectoral: 'Pectoral',
  chest: 'Pectoral',
  pecho: 'Pectoral',
  hombro: 'Hombro',
  hombros: 'Hombro',
  shoulders: 'Hombro',
  shoulder: 'Hombro',
  deltoides: 'Hombro',
  dorsal: 'Dorsal',
  back: 'Dorsal',
  espalda: 'Dorsal',
  core: 'Core',
  abdomen: 'Core',
  abs: 'Core',
  cuello: 'Cuello',
  neck: 'Cuello',
  cervical: 'Cuello',
});

function normalizarMusculo(musculo) {
  const clave = String(musculo || 'Pierna')
    .trim()
    .toLowerCase();
  return MAPA_MUSCULOS[clave] || 'Pierna';
}

export function SvgAnatomicoMini({ musculo = 'Pierna', className = 'w-14 h-20' }) {
  const grupo = normalizarMusculo(musculo);
  const activo = (g) => (grupo === g ? '#A52D23' : 'none');
  const opacidad = (g) => (grupo === g ? '0.88' : '0');

  return (
    <svg
      viewBox="0 0 80 110"
      className={`shrink-0 bg-[#F5F3ED] rounded border border-[#DEDDD3] p-1 ${className}`.trim()}
      role="img"
      aria-label={musculo || grupo}
    >
      <circle cx="40" cy="14" r="7" fill="none" stroke="#252520" strokeWidth="1.5" />
      <path
        d="M36 21 L36 26 M44 21 L44 26"
        stroke={grupo === 'Cuello' ? '#A52D23' : '#252520'}
        strokeWidth={grupo === 'Cuello' ? '3' : '1.5'}
      />
      <circle
        cx="24"
        cy="30"
        r="5"
        fill={activo('Hombro')}
        fillOpacity={opacidad('Hombro')}
        stroke="#252520"
        strokeWidth="1.4"
      />
      <circle
        cx="56"
        cy="30"
        r="5"
        fill={activo('Hombro')}
        fillOpacity={opacidad('Hombro')}
        stroke="#252520"
        strokeWidth="1.4"
      />
      <path d="M27 27 L53 27 L50 56 L30 56 Z" fill="none" stroke="#252520" strokeWidth="1.5" />
      <path
        d="M29 30 L39 30 L39 40 L30 40 Z M41 30 L51 30 L50 40 L41 40 Z"
        fill={activo('Pectoral')}
        fillOpacity={opacidad('Pectoral')}
        stroke="#252520"
        strokeWidth="0.9"
      />
      <path
        d="M27 33 L32 48 L29 50 Z M53 33 L48 48 L51 50 Z"
        fill={activo('Dorsal')}
        fillOpacity={opacidad('Dorsal')}
        stroke="none"
      />
      <rect
        x="33"
        y="42"
        width="14"
        height="13"
        rx="2"
        fill={activo('Core')}
        fillOpacity={opacidad('Core')}
        stroke="#252520"
        strokeWidth="0.9"
      />
      <path d="M21 35 L15 58 M59 35 L65 58" stroke="#252520" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M31 57 L28 84 L35 84 L38 61 Z M49 57 L52 84 L45 84 L42 61 Z"
        fill={activo('Pierna')}
        fillOpacity={opacidad('Pierna')}
        stroke="#252520"
        strokeWidth="1.4"
      />
      <path d="M31 85 L29 104 M49 85 L51 104" stroke="#252520" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Candado minimalista de trazo fino Wabi-Sabi (cerrado o abierto) en currentColor.
 */
export function IconoCandadoWabiSabi({ bloqueado = true, className = 'w-4 h-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`.trim()}
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="10" rx="2.5" />
      <path d="M12 15v2" />
      {bloqueado ? (
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      ) : (
        <path d="M8 11V7a4 4 0 0 1 7.4-2.1" />
      )}
    </svg>
  );
}

/**
 * Muestra el GIF animado del ejercicio si `gifUrl` existe y carga bien;
 * ante ausencia de URL o error de red, cae limpiamente a `SvgAnatomicoMini`.
 */
export function MediaAnatomicaMini({
  gifUrl,
  alt,
  musculo = 'Pierna',
  resetKey,
  lazy = false,
  imgClassName = 'w-14 h-14 rounded-lg object-cover border border-line bg-paper shrink-0',
  svgClassName = 'w-14 h-20',
}) {
  const [errorCarga, setErrorCarga] = useState(false);

  useEffect(() => {
    setErrorCarga(false);
  }, [gifUrl, resetKey]);

  if (gifUrl && !errorCarga) {
    return (
      <img
        src={gifUrl}
        alt={alt || musculo || 'Ejercicio'}
        loading={lazy ? 'lazy' : undefined}
        className={imgClassName}
        onError={() => setErrorCarga(true)}
      />
    );
  }

  return <SvgAnatomicoMini musculo={musculo} className={svgClassName} />;
}
