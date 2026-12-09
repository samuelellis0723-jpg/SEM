const { ErrorAplicacion, ERROR_CODES } = require('./errors');

const WCAG_AA_MIN_CONTRAST = 4.5;
const WCAG_AA_LARGE_MIN_CONTRAST = 3.0;

// Colores semánticos intocables de SEM: jamás se alteran por ningún Libro de Marca.
const SEMANTIC_COLORS = Object.freeze({
  statusOlive: '#45624A',
  statusAmber: '#B47B2B',
  statusClinicalRed: '#B42318',
});

// Paletas editoriales Wabi-Sabi base por modo de tema.
const BASE_EDITORIAL_THEMES = Object.freeze({
  light: Object.freeze({
    bgPaper: '#F5F3ED',
    bgSurface: '#FAF9F5',
    inkPrimary: '#252520',
    borderLine: '#DEDDD3',
    textSecondary: '#69685E',
  }),
  dark: Object.freeze({
    bgPaper: '#161614',
    bgSurface: '#1F1F1B',
    inkPrimary: '#F2F0EA',
    borderLine: '#33332D',
    textSecondary: '#B5B4A8',
  }),
});

const HEX_SHORT_REGEX = /^#([0-9a-fA-F]{3})$/;
const HEX_FULL_REGEX = /^#([0-9a-fA-F]{6})$/;

function validationError(mensaje) {
  return new ErrorAplicacion({
    statusCode: 422,
    codigo: ERROR_CODES.VALIDACION_FALLIDA,
    mensaje,
  });
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value, decimals = 6) {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Convierte un color hexadecimal (#RGB o #RRGGBB) a { r, g, b } en [0..255].
 */
function hexToRgb(hex) {
  if (typeof hex !== 'string') {
    throw validationError('El color hexadecimal debe ser una cadena válida.');
  }

  const trimmed = hex.trim();
  let expanded = null;

  const shortMatch = HEX_SHORT_REGEX.exec(trimmed);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    expanded = `${r}${r}${g}${g}${b}${b}`;
  } else {
    const fullMatch = HEX_FULL_REGEX.exec(trimmed);
    if (fullMatch) {
      expanded = fullMatch[1];
    }
  }

  if (!expanded) {
    throw validationError(`Color hexadecimal inválido: "${hex}".`);
  }

  return {
    r: parseInt(expanded.slice(0, 2), 16),
    g: parseInt(expanded.slice(2, 4), 16),
    b: parseInt(expanded.slice(4, 6), 16),
  };
}

/**
 * Convierte { r, g, b } en [0..255] a cadena hexadecimal #RRGGBB en mayúsculas.
 */
function rgbToHex(rgb) {
  if (
    !rgb ||
    typeof rgb !== 'object' ||
    !Number.isFinite(rgb.r) ||
    !Number.isFinite(rgb.g) ||
    !Number.isFinite(rgb.b)
  ) {
    throw validationError('El objeto RGB debe contener canales finitos r, g y b.');
  }

  const toHexByte = (channel) =>
    Math.round(clamp(channel, 0, 255)).toString(16).padStart(2, '0').toUpperCase();

  return `#${toHexByte(rgb.r)}${toHexByte(rgb.g)}${toHexByte(rgb.b)}`;
}

function srgbChannelToLinear(channel255) {
  const v = clamp(channel255 / 255, 0, 1);
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearChannelToSrgb255(linear) {
  const x = clamp(linear, 0, 1);
  const srgb = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  return Math.round(clamp(srgb * 255, 0, 255));
}

/**
 * Convierte sRGB ({ r, g, b } en 0..255) a OKLCH ({ l, c, h }) usando las matrices exactas de Björn Ottosson.
 */
function srgbToOklch(rgb) {
  if (
    !rgb ||
    typeof rgb !== 'object' ||
    !Number.isFinite(rgb.r) ||
    !Number.isFinite(rgb.g) ||
    !Number.isFinite(rgb.b)
  ) {
    throw validationError('Se requiere un objeto sRGB válido con r, g y b finitos.');
  }

  const r = srgbChannelToLinear(rgb.r);
  const g = srgbChannelToLinear(rgb.g);
  const b = srgbChannelToLinear(rgb.b);

  const lCone = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const mCone = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const sCone = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(lCone);
  const m_ = Math.cbrt(mCone);
  const s_ = Math.cbrt(sCone);

  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const bLab = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;

  const C = Math.hypot(a, bLab);
  let H = C < 1e-7 ? 0 : (Math.atan2(bLab, a) * 180) / Math.PI;
  if (H < 0) {
    H += 360;
  }

  return {
    l: clamp(L, 0, 1),
    c: Math.max(0, C),
    h: H,
  };
}

function oklchToLinearSrgbRaw(L, C, H) {
  const hRad = (H * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const bLab = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * bLab;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * bLab;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * bLab;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  return {
    r: +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    g: -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    b: -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3,
  };
}

function isInLinearSrgbGamut({ r, g, b }) {
  const eps = 1e-6;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

/**
 * Convierte OKLCH ({ l, c, h }) a sRGB ({ r, g, b } en 0..255) con gamut mapping preservando L y H.
 */
function oklchToSrgb(oklch) {
  if (
    !oklch ||
    typeof oklch !== 'object' ||
    !Number.isFinite(oklch.l) ||
    !Number.isFinite(oklch.c) ||
    !Number.isFinite(oklch.h)
  ) {
    throw validationError('Se requiere un objeto OKLCH válido con l, c y h finitos.');
  }

  const L = clamp(oklch.l, 0, 1);
  if (L <= 0) {
    return { r: 0, g: 0, b: 0 };
  }
  if (L >= 1) {
    return { r: 255, g: 255, b: 255 };
  }

  const C = Math.max(0, oklch.c);
  const H = ((oklch.h % 360) + 360) % 360;

  let linear = oklchToLinearSrgbRaw(L, C, H);

  if (!isInLinearSrgbGamut(linear)) {
    // Búsqueda binaria sobre croma [0, C] preservando luminancia L y matiz H exactos.
    let low = 0;
    let high = C;
    for (let i = 0; i < 24; i += 1) {
      const mid = (low + high) / 2;
      const candidate = oklchToLinearSrgbRaw(L, mid, H);
      if (isInLinearSrgbGamut(candidate)) {
        low = mid;
        linear = candidate;
      } else {
        high = mid;
      }
    }
  }

  return {
    r: linearChannelToSrgb255(linear.r),
    g: linearChannelToSrgb255(linear.g),
    b: linearChannelToSrgb255(linear.b),
  };
}

/**
 * Calcula la luminancia relativa WCAG 2.2 en [0..1].
 */
function relativeLuminance(hexOrRgb) {
  const rgb = typeof hexOrRgb === 'string' ? hexToRgb(hexOrRgb) : hexOrRgb;
  const r = srgbChannelToLinear(rgb.r);
  const g = srgbChannelToLinear(rgb.g);
  const b = srgbChannelToLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Calcula el ratio de contraste WCAG 2.2 entre dos colores hexadecimales (rango [1..21]).
 */
function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function searchLightnessForContrast({ oklch, backgroundHex, minContrast, direction }) {
  const extremeHex = direction === 'darken' ? '#000000' : '#FFFFFF';
  const extremeRatio = contrastRatio(extremeHex, backgroundHex);
  if (extremeRatio < minContrast) {
    return null;
  }

  let bestHex = extremeHex;
  let bestRatio = extremeRatio;

  if (direction === 'darken') {
    let low = 0;
    let high = oklch.l;
    for (let i = 0; i < 32; i += 1) {
      const mid = (low + high) / 2;
      const candidateHex = rgbToHex(oklchToSrgb({ l: mid, c: oklch.c, h: oklch.h }));
      const candidateRatio = contrastRatio(candidateHex, backgroundHex);
      if (candidateRatio >= minContrast) {
        bestHex = candidateHex;
        bestRatio = candidateRatio;
        low = mid;
      } else {
        high = mid;
      }
    }
  } else {
    let low = oklch.l;
    let high = 1;
    for (let i = 0; i < 32; i += 1) {
      const mid = (low + high) / 2;
      const candidateHex = rgbToHex(oklchToSrgb({ l: mid, c: oklch.c, h: oklch.h }));
      const candidateRatio = contrastRatio(candidateHex, backgroundHex);
      if (candidateRatio >= minContrast) {
        bestHex = candidateHex;
        bestRatio = candidateRatio;
        high = mid;
      } else {
        low = mid;
      }
    }
  }

  return { hex: bestHex, ratio: bestRatio };
}

/**
 * Ajusta únicamente la luminancia OKLCH de foregroundHex (preservando matiz H) hasta alcanzar minContrast WCAG AA.
 */
function autoAdjustToWcagAA({
  foregroundHex,
  backgroundHex,
  minContrast = WCAG_AA_MIN_CONTRAST,
  preferDirection,
}) {
  const normalizedFg = rgbToHex(hexToRgb(foregroundHex));
  const normalizedBg = rgbToHex(hexToRgb(backgroundHex));
  const initialRatio = contrastRatio(normalizedFg, normalizedBg);

  if (initialRatio >= minContrast) {
    return {
      hex: normalizedFg,
      adjusted: false,
      contrastRatio: roundTo(initialRatio, 2),
      rawContrastRatio: initialRatio,
      oklch: srgbToOklch(hexToRgb(normalizedFg)),
    };
  }

  const fgOklch = srgbToOklch(hexToRgb(normalizedFg));
  const bgLum = relativeLuminance(normalizedBg);
  const primaryDirection = preferDirection || (bgLum > 0.179 ? 'darken' : 'lighten');
  const fallbackDirection = primaryDirection === 'darken' ? 'lighten' : 'darken';

  const result =
    searchLightnessForContrast({
      oklch: fgOklch,
      backgroundHex: normalizedBg,
      minContrast,
      direction: primaryDirection,
    }) ||
    searchLightnessForContrast({
      oklch: fgOklch,
      backgroundHex: normalizedBg,
      minContrast,
      direction: fallbackDirection,
    });

  return {
    hex: result.hex,
    adjusted: true,
    contrastRatio: roundTo(result.ratio, 2),
    rawContrastRatio: result.ratio,
    oklch: srgbToOklch(hexToRgb(result.hex)),
  };
}

/**
 * Construye la matriz 4x5 (20 floats) para SVG <feColorMatrix type="matrix"> separando
 * la señal roja del músculo activo d = R - (G + B)/2 y la base neutra u = (G + B)/2.
 *
 * Propiedades exactas:
 * - Píxel rojo puro [1, 0, 0, 1] -> [t_r, t_g, t_b, 1] (acento del tenant) en light y dark.
 * - Píxel neutro [v, v, v, 1] -> exactamente neutro [v', v', v', 1] (cero teñido en trazos).
 * - En dark mode, invierte el lienzo blanco [1,1,1] al papel oscuro y las líneas negras [0,0,0] a tinta clara.
 */
function buildSvgColorMatrix({ accentHex, themeMode = 'light', bgPaperHex, inkPrimaryHex }) {
  if (themeMode !== 'light' && themeMode !== 'dark') {
    throw validationError(`themeMode inválido: "${themeMode}". Usa "light" o "dark".`);
  }

  const accentRgb = hexToRgb(accentHex);
  const tr = accentRgb.r / 255;
  const tg = accentRgb.g / 255;
  const tb = accentRgb.b / 255;

  if (themeMode === 'light') {
    return [
      roundTo(tr), roundTo((1 - tr) / 2), roundTo((1 - tr) / 2), 0, 0,
      roundTo(tg), roundTo((1 - tg) / 2), roundTo((1 - tg) / 2), 0, 0,
      roundTo(tb), roundTo((1 - tb) / 2), roundTo((1 - tb) / 2), 0, 0,
      0, 0, 0, 1, 0,
    ];
  }

  const resolvedBg = hexToRgb(bgPaperHex || BASE_EDITORIAL_THEMES.dark.bgPaper);
  const resolvedInk = hexToRgb(inkPrimaryHex || BASE_EDITORIAL_THEMES.dark.inkPrimary);
  const bgLevel = (resolvedBg.r + resolvedBg.g + resolvedBg.b) / (3 * 255);
  const inkLevel = (resolvedInk.r + resolvedInk.g + resolvedInk.b) / (3 * 255);
  const span = inkLevel - bgLevel;

  return [
    roundTo(tr - inkLevel), roundTo((inkLevel - tr - span) / 2), roundTo((inkLevel - tr - span) / 2), 0, roundTo(inkLevel),
    roundTo(tg - inkLevel), roundTo((inkLevel - tg - span) / 2), roundTo((inkLevel - tg - span) / 2), 0, roundTo(inkLevel),
    roundTo(tb - inkLevel), roundTo((inkLevel - tb - span) / 2), roundTo((inkLevel - tb - span) / 2), 0, roundTo(inkLevel),
    0, 0, 0, 1, 0,
  ];
}

/**
 * Aplica una matriz <feColorMatrix> de 20 floats a un píxel RGBA normalizado en [0..1].
 */
function applyColorMatrixToPixel(matrix, pixel) {
  if (!Array.isArray(matrix) || matrix.length !== 20) {
    throw validationError('La matriz feColorMatrix debe tener exactamente 20 valores.');
  }
  if (!Array.isArray(pixel) || pixel.length !== 4) {
    throw validationError('El píxel RGBA debe tener exactamente 4 canales [r, g, b, a].');
  }

  const [r, g, b, a] = pixel;
  const out = [];
  for (let row = 0; row < 4; row += 1) {
    const offset = row * 5;
    const value =
      matrix[offset] * r +
      matrix[offset + 1] * g +
      matrix[offset + 2] * b +
      matrix[offset + 3] * a +
      matrix[offset + 4];
    out.push(clamp(value, 0, 1));
  }
  return out;
}

/**
 * Motor Matemático $0 de Estudio de Marca de SEM.
 * Normaliza un color primario de marca en OKLCH, valida los 3 pares de contraste WCAG 2.2 AA (>= 4.5),
 * auto-ajusta luminancia si corresponde, mantiene inmutables los 3 colores semánticos y genera <feColorMatrix>.
 */
function normalizeTenantBrand(options) {
  if (!options || typeof options !== 'object') {
    throw validationError('Se requiere un objeto de configuración con primaryHex.');
  }

  const { primaryHex, themeMode = 'light', autoAdjust = true } = options;

  if (themeMode !== 'light' && themeMode !== 'dark') {
    throw validationError(`themeMode inválido: "${themeMode}". Usa "light" o "dark".`);
  }

  const normalizedPrimary = rgbToHex(hexToRgb(primaryHex));
  const primaryOklch = srgbToOklch(hexToRgb(normalizedPrimary));
  const base = BASE_EDITORIAL_THEMES[themeMode];

  const initialInkOnPaper = contrastRatio(base.inkPrimary, base.bgPaper);
  const initialAccentOnPaper = contrastRatio(normalizedPrimary, base.bgPaper);
  const initialAccentOnSurface = contrastRatio(normalizedPrimary, base.bgSurface);
  const initialPassesAA =
    initialInkOnPaper >= WCAG_AA_MIN_CONTRAST &&
    initialAccentOnPaper >= WCAG_AA_MIN_CONTRAST &&
    initialAccentOnSurface >= WCAG_AA_MIN_CONTRAST;

  let accentBrand = normalizedPrimary;
  let adjusted = false;
  let adjustedOklch = primaryOklch;

  if (!initialPassesAA && autoAdjust) {
    // En light, bgPaper (#F5F3ED) es más estricto que bgSurface (#FAF9F5);
    // en dark, bgSurface (#1F1F1B) es más estricto que bgPaper (#161614).
    const strictBackground = themeMode === 'light' ? base.bgPaper : base.bgSurface;
    const adjustedResult = autoAdjustToWcagAA({
      foregroundHex: normalizedPrimary,
      backgroundHex: strictBackground,
      minContrast: WCAG_AA_MIN_CONTRAST,
    });
    accentBrand = adjustedResult.hex;
    adjusted = adjustedResult.adjusted;
    adjustedOklch = adjustedResult.oklch;
  }

  const inkOnPaperRaw = contrastRatio(base.inkPrimary, base.bgPaper);
  const accentOnPaperRaw = contrastRatio(accentBrand, base.bgPaper);
  const accentOnSurfaceRaw = contrastRatio(accentBrand, base.bgSurface);
  const textSecondaryOnPaperRaw = contrastRatio(base.textSecondary, base.bgPaper);

  const pairs = [
    {
      id: 'inkOnPaper',
      foreground: base.inkPrimary,
      background: base.bgPaper,
      ratio: roundTo(inkOnPaperRaw, 2),
      passesAA: inkOnPaperRaw >= WCAG_AA_MIN_CONTRAST,
    },
    {
      id: 'accentOnPaper',
      foreground: accentBrand,
      background: base.bgPaper,
      ratio: roundTo(accentOnPaperRaw, 2),
      passesAA: accentOnPaperRaw >= WCAG_AA_MIN_CONTRAST,
    },
    {
      id: 'accentOnSurface',
      foreground: accentBrand,
      background: base.bgSurface,
      ratio: roundTo(accentOnSurfaceRaw, 2),
      passesAA: accentOnSurfaceRaw >= WCAG_AA_MIN_CONTRAST,
    },
  ];

  const passesAA = pairs.every((pair) => pair.passesAA);

  const tokens = {
    bgPaper: base.bgPaper,
    bgSurface: base.bgSurface,
    inkPrimary: base.inkPrimary,
    accentBrand,
    borderLine: base.borderLine,
    textSecondary: base.textSecondary,
    ...SEMANTIC_COLORS,
  };

  const cssTokens = {
    '--bg-paper': tokens.bgPaper,
    '--bg-surface': tokens.bgSurface,
    '--ink-primary': tokens.inkPrimary,
    '--accent-brand': tokens.accentBrand,
    '--border-line': tokens.borderLine,
    '--text-secondary': tokens.textSecondary,
    '--status-olive': SEMANTIC_COLORS.statusOlive,
    '--status-amber': SEMANTIC_COLORS.statusAmber,
    '--status-clinical-red': SEMANTIC_COLORS.statusClinicalRed,
  };

  const svgColorMatrix = buildSvgColorMatrix({
    accentHex: accentBrand,
    themeMode,
    bgPaperHex: base.bgPaper,
    inkPrimaryHex: base.inkPrimary,
  });

  return {
    themeMode,
    inputHex: normalizedPrimary,
    oklch: {
      primary: primaryOklch,
      adjustedAccent: adjustedOklch,
    },
    tokens,
    cssTokens,
    semanticTokensLocked: { ...SEMANTIC_COLORS },
    wcagReport: {
      thresholdAA: WCAG_AA_MIN_CONTRAST,
      thresholdLargeAA: WCAG_AA_LARGE_MIN_CONTRAST,
      initial: {
        inkOnPaper: roundTo(initialInkOnPaper, 2),
        accentOnPaper: roundTo(initialAccentOnPaper, 2),
        accentOnSurface: roundTo(initialAccentOnSurface, 2),
        passesAA: initialPassesAA,
      },
      inkOnPaper: roundTo(inkOnPaperRaw, 2),
      accentOnPaper: roundTo(accentOnPaperRaw, 2),
      accentOnSurface: roundTo(accentOnSurfaceRaw, 2),
      textSecondaryOnPaper: roundTo(textSecondaryOnPaperRaw, 2),
      pairs,
      adjusted,
      originalAccentHex: normalizedPrimary,
      finalAccentHex: accentBrand,
      passesAA,
    },
    svgColorMatrix,
    svgColorMatrixString: svgColorMatrix.join(' '),
  };
}

module.exports = {
  SEMANTIC_COLORS,
  BASE_EDITORIAL_THEMES,
  WCAG_AA_MIN_CONTRAST,
  WCAG_AA_LARGE_MIN_CONTRAST,
  hexToRgb,
  rgbToHex,
  srgbToOklch,
  oklchToSrgb,
  relativeLuminance,
  contrastRatio,
  autoAdjustToWcagAA,
  buildSvgColorMatrix,
  applyColorMatrixToPixel,
  normalizeTenantBrand,
};
