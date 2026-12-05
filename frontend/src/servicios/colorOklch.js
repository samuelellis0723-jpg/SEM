/**
 * Motor matemático puro ($0) de color OKLCH, contraste WCAG 2.2 AA
 * y matriz SVG <feColorMatrix> para el sistema multi-tenant de SEM.
 */

export const TOKENS_WABI_SABI_OFICIAL = Object.freeze({
  '--bg-paper': '#F5F3ED',
  '--bg-surface': '#FAF9F5',
  '--ink-primary': '#252520',
  '--accent-terracotta': '#A52D23',
  '--border-line': '#DEDDD3',
  '--text-secondary': '#69685E',
});

export const TOKENS_SEMANTICOS_INTOCABLES = Object.freeze({
  '--status-olive': '#45624A',
  '--status-amber': '#B47B2B',
  '--status-clinical-red': '#B42318',
});

export const CLAVES_SEMANTICAS_PROTEGIDAS = Object.freeze(
  Object.keys(TOKENS_SEMANTICOS_INTOCABLES),
);

const LIMITE_WCAG_AA_TEXTO = 4.5;

function limitar(valor, min, max) {
  return Math.min(max, Math.max(min, valor));
}

export function normalizarHex(valor) {
  if (typeof valor !== 'string') {
    return null;
  }
  const limpio = valor.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(limpio)) {
    const expandido = limpio
      .split('')
      .map((c) => c + c)
      .join('');
    return `#${expandido.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(limpio)) {
    return `#${limpio.toUpperCase()}`;
  }
  return null;
}

export function hexARgb(hex) {
  const normalizado = normalizarHex(hex);
  if (!normalizado) {
    throw new Error(`Color hexadecimal inválido: ${hex}`);
  }
  const numero = parseInt(normalizado.slice(1), 16);
  return {
    r: (numero >> 16) & 255,
    g: (numero >> 8) & 255,
    b: numero & 255,
  };
}

export function rgbAHex({ r, g, b }) {
  const canal = (v) =>
    limitar(Math.round(v), 0, 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${canal(r)}${canal(g)}${canal(b)}`;
}

function srgbALineal(canal8Bit) {
  const s = canal8Bit / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linealASrgb(valorLineal) {
  const c = limitar(valorLineal, 0, 1);
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(limitar(s, 0, 1) * 255);
}

/**
 * Convierte un color Hex sRGB a OKLCH ({ l, c, h }).
 * @param {string} hex
 * @returns {{ l: number, c: number, h: number }}
 */
export function hexAOklch(hex) {
  const { r, g, b } = hexARgb(hex);
  const rl = srgbALineal(r);
  const gl = srgbALineal(g);
  const bl = srgbALineal(b);

  const lComp = 0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl;
  const mComp = 0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl;
  const sComp = 0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl;

  const l_ = Math.cbrt(lComp);
  const m_ = Math.cbrt(mComp);
  const s_ = Math.cbrt(sComp);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bOklab = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.sqrt(a * a + bOklab * bOklab);
  let H = (Math.atan2(bOklab, a) * 180) / Math.PI;
  if (H < 0) {
    H += 360;
  }

  return {
    l: Number(limitar(L, 0, 1).toFixed(4)),
    c: Number(Math.max(0, C).toFixed(4)),
    h: Number((C < 1e-5 ? 0 : H).toFixed(2)),
  };
}

/**
 * Convierte OKLCH ({ l, c, h }) a Hex sRGB.
 * @param {{ l: number, c: number, h: number }} oklch
 * @returns {string}
 */
export function oklchAHex({ l, c, h }) {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const bOklab = c * Math.sin(rad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * bOklab;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * bOklab;
  const s_ = l - 0.0894841775 * a - 1.291485548 * bOklab;

  const lCubo = l_ * l_ * l_;
  const mCubo = m_ * m_ * m_;
  const sCubo = s_ * s_ * s_;

  const rl = +4.0767416621 * lCubo - 3.3077115913 * mCubo + 0.2309699292 * sCubo;
  const gl = -1.2684380046 * lCubo + 2.6097574011 * mCubo - 0.3413193965 * sCubo;
  const bl = -0.0041960863 * lCubo - 0.7034186147 * mCubo + 1.707614701 * sCubo;

  return rgbAHex({
    r: linealASrgb(rl),
    g: linealASrgb(gl),
    b: linealASrgb(bl),
  });
}

/**
 * Luminancia relativa WCAG 2.2 (0..1).
 * @param {string} hex
 * @returns {number}
 */
export function calcularLuminanciaRelativa(hex) {
  const { r, g, b } = hexARgb(hex);
  return 0.2126 * srgbALineal(r) + 0.7152 * srgbALineal(g) + 0.0722 * srgbALineal(b);
}

/**
 * Ratio de contraste WCAG 2.2 ((L1 + 0.05) / (L2 + 0.05)).
 * @param {string} hexA
 * @param {string} hexB
 * @returns {number}
 */
export function calcularContrasteWcag(hexA, hexB) {
  const lumA = calcularLuminanciaRelativa(hexA);
  const lumB = calcularLuminanciaRelativa(hexB);
  const clara = Math.max(lumA, lumB);
  const oscura = Math.min(lumA, lumB);
  return Number(((clara + 0.05) / (oscura + 0.05)).toFixed(2));
}

/**
 * Calcula los 20 coeficientes de la matriz SVG <feColorMatrix> para teñir
 * exclusivamente el canal muscular rojo hacia el color de acento del tenant,
 * preservando los trazos anatómicos neutros en tema claro u oscuro.
 * @param {string} accentHex
 * @param {'light' | 'dark'} [modo='light']
 * @returns {string}
 */
export function calcularMatrizFeColorMatrix(accentHex, modo = 'light') {
  const hexSeguro = normalizarHex(accentHex) || TOKENS_WABI_SABI_OFICIAL['--accent-terracotta'];
  const { r, g, b } = hexARgb(hexSeguro);
  const tr = r / 255;
  const tg = g / 255;
  const tb = b / 255;

  // El canal rojo puro de las ilustraciones anatómicas tiene exceso (R - 0.5*G - 0.5*B).
  // Para píxeles neutros (R ≈ G ≈ B), las filas suman 1 en modo claro (o se invierten suave en oscuro).
  if (modo === 'dark') {
    const filaR = [
      (tr - 0.75).toFixed(3),
      (0.5 - tr * 0.5).toFixed(3),
      (0.5 - tr * 0.5).toFixed(3),
      '0',
      '0.120',
    ];
    const filaG = [
      (tg - 0.75).toFixed(3),
      (0.5 - tg * 0.5).toFixed(3),
      (0.5 - tg * 0.5).toFixed(3),
      '0',
      '0.120',
    ];
    const filaB = [
      (tb - 0.75).toFixed(3),
      (0.5 - tb * 0.5).toFixed(3),
      (0.5 - tb * 0.5).toFixed(3),
      '0',
      '0.120',
    ];
    const filaA = ['0', '0', '0', '1', '0'];
    return [...filaR, ...filaG, ...filaB, ...filaA].join(' ');
  }

  const filaR = [
    tr.toFixed(3),
    ((1 - tr) * 0.5).toFixed(3),
    ((1 - tr) * 0.5).toFixed(3),
    '0',
    '0',
  ];
  const filaG = [
    tg.toFixed(3),
    ((1 - tg) * 0.5 + 0.25).toFixed(3),
    ((1 - tg) * 0.5 - 0.25).toFixed(3),
    '0',
    '0',
  ];
  const filaB = [
    tb.toFixed(3),
    ((1 - tb) * 0.5 - 0.25).toFixed(3),
    ((1 - tb) * 0.5 + 0.25).toFixed(3),
    '0',
    '0',
  ];
  const filaA = ['0', '0', '0', '1', '0'];

  return [...filaR, ...filaG, ...filaB, ...filaA].join(' ');
}

/**
 * Ajusta automáticamente la luminancia OKLCH del color de acento hasta cumplir
 * contraste WCAG 2.2 AA (>= 4.5:1) contra el fondo y el texto del botón.
 * @param {string} accentHex
 * @param {'light' | 'dark'} modo
 * @param {string} paperHex
 * @returns {string}
 */
export function autoAjustarAcentoOklch(accentHex, modo = 'light', paperHex) {
  const base = hexAOklch(accentHex);
  const fondo = paperHex || (modo === 'dark' ? '#171714' : '#F5F3ED');
  const textoBoton = modo === 'dark' ? '#171714' : '#FAF9F5';

  let mejorHex = normalizarHex(accentHex) || TOKENS_WABI_SABI_OFICIAL['--accent-terracotta'];
  let mejorMinimo = Math.min(
    calcularContrasteWcag(mejorHex, fondo),
    calcularContrasteWcag(mejorHex, textoBoton),
  );

  const cNormalizada = limitar(base.c, 0.06, 0.19);
  for (let paso = 0; paso <= 80; paso += 1) {
    const lCandidata = modo === 'dark' ? 0.52 + paso * 0.005 : 0.62 - paso * 0.005;
    if (lCandidata < 0.2 || lCandidata > 0.9) {
      continue;
    }
    const candidato = oklchAHex({ l: lCandidata, c: cNormalizada, h: base.h });
    const contrasteFondo = calcularContrasteWcag(candidato, fondo);
    const contrasteBoton = calcularContrasteWcag(candidato, textoBoton);
    const minimo = Math.min(contrasteFondo, contrasteBoton);

    if (minimo > mejorMinimo) {
      mejorMinimo = minimo;
      mejorHex = candidato;
    }
    if (contrasteFondo >= LIMITE_WCAG_AA_TEXTO && contrasteBoton >= LIMITE_WCAG_AA_TEXTO) {
      return candidato;
    }
  }

  return mejorHex;
}

/**
 * Genera el paquete completo de tema editorial multi-tenant (tokens CSS, reporte WCAG AA
 * y matriz <feColorMatrix>) preservando intocables los colores semánticos del sistema.
 * @param {{ accentHex?: string, mode?: 'light' | 'dark', autoAjustar?: boolean }} [opciones]
 */
export function calcularTemaTenant({
  accentHex = TOKENS_WABI_SABI_OFICIAL['--accent-terracotta'],
  mode = 'light',
  autoAjustar = false,
} = {}) {
  const modoSeguro = mode === 'dark' ? 'dark' : 'light';
  const acentoValido = normalizarHex(accentHex) || TOKENS_WABI_SABI_OFICIAL['--accent-terracotta'];
  const oklchOriginal = hexAOklch(acentoValido);

  const esModoOscuro = modoSeguro === 'dark';
  const bgPaper = esModoOscuro
    ? oklchAHex({ l: 0.18, c: 0.008, h: oklchOriginal.h })
    : '#F5F3ED';
  const bgSurface = esModoOscuro
    ? oklchAHex({ l: 0.23, c: 0.01, h: oklchOriginal.h })
    : '#FAF9F5';
  const inkPrimary = esModoOscuro ? '#F2F0E8' : '#252520';
  const borderLine = esModoOscuro ? '#3A3A33' : '#DEDDD3';
  const textSecondary = esModoOscuro ? '#B7B5A9' : '#69685E';

  const acentoFinal = autoAjustar
    ? autoAjustarAcentoOklch(acentoValido, modoSeguro, bgPaper)
    : acentoValido;

  const textoBotonAcento = esModoOscuro ? '#171714' : '#FAF9F5';

  const textOnPaperRatio = calcularContrasteWcag(inkPrimary, bgPaper);
  const secondaryOnSurfaceRatio = calcularContrasteWcag(textSecondary, bgSurface);
  const accentOnPaperRatio = calcularContrasteWcag(acentoFinal, bgPaper);
  const accentButtonRatio = calcularContrasteWcag(textoBotonAcento, acentoFinal);

  const passesAA =
    textOnPaperRatio >= LIMITE_WCAG_AA_TEXTO &&
    secondaryOnSurfaceRatio >= LIMITE_WCAG_AA_TEXTO &&
    accentOnPaperRatio >= LIMITE_WCAG_AA_TEXTO &&
    accentButtonRatio >= LIMITE_WCAG_AA_TEXTO;

  const cssTokens = {
    '--bg-paper': bgPaper,
    '--bg-surface': bgSurface,
    '--ink-primary': inkPrimary,
    '--accent-terracotta': acentoFinal,
    '--border-line': borderLine,
    '--text-secondary': textSecondary,
  };

  return {
    mode: modoSeguro,
    oklchOriginal,
    oklchFinal: hexAOklch(acentoFinal),
    cssTokens,
    semanticTokensLocked: { ...TOKENS_SEMANTICOS_INTOCABLES },
    wcagReport: {
      textOnPaperRatio,
      secondaryOnSurfaceRatio,
      accentOnPaperRatio,
      accentButtonRatio,
      threshold: LIMITE_WCAG_AA_TEXTO,
      passesAA,
    },
    feColorMatrix: calcularMatrizFeColorMatrix(acentoFinal, modoSeguro),
  };
}

/**
 * Filtra un mapa de tokens CSS garantizando que nunca se sobrescriban
 * los 3 colores semánticos del sistema (--status-olive, --status-amber, --status-clinical-red).
 * @param {Record<string, string>} tokens
 * @returns {Record<string, string>}
 */
export function filtrarTokensEditablesTenant(tokens = {}) {
  const permitidos = new Set(Object.keys(TOKENS_WABI_SABI_OFICIAL));
  const resultado = {};
  for (const [clave, valor] of Object.entries(tokens)) {
    if (
      permitidos.has(clave) &&
      !CLAVES_SEMANTICAS_PROTEGIDAS.includes(clave) &&
      typeof valor === 'string' &&
      valor.trim().length > 0
    ) {
      resultado[clave] = valor.trim();
    }
  }
  return resultado;
}
