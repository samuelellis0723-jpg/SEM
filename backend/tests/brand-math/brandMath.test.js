const {
  SEMANTIC_COLORS,
  WCAG_AA_MIN_CONTRAST,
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
} = require('../../src/utils/brandMath');

describe('Suite E — Motor Matemático $0 de Estudio de Marca (brandMath)', () => {
  describe('Conversiones exactas Hex ↔ sRGB ↔ OKLCH y luminancia WCAG 2.2', () => {
    test('hexToRgb y rgbToHex convierten formatos de 3 y 6 dígitos y rechazan inválidos', () => {
      expect(hexToRgb('#A52D23')).toEqual({ r: 165, g: 45, b: 35 });
      expect(hexToRgb(' #f5f3ed ')).toEqual({ r: 245, g: 243, b: 237 });
      expect(hexToRgb('#abc')).toEqual({ r: 170, g: 187, b: 204 });

      expect(rgbToHex({ r: 165, g: 45, b: 35 })).toBe('#A52D23');
      expect(rgbToHex({ r: 0, g: 0, b: 0 })).toBe('#000000');
      expect(rgbToHex({ r: 255, g: 255, b: 255 })).toBe('#FFFFFF');
      // Clamping de límites fuera de rango
      expect(rgbToHex({ r: -10, g: 260, b: 127.6 })).toBe('#00FF80');

      expect(() => hexToRgb('')).toThrow();
      expect(() => hexToRgb('#12')).toThrow();
      expect(() => hexToRgb('#GGGGGG')).toThrow();
      expect(() => hexToRgb(null)).toThrow();
      expect(() => rgbToHex(null)).toThrow();
      expect(() => rgbToHex({ r: NaN, g: 0, b: 0 })).toThrow();
    });

    test('srgbToOklch ↔ oklchToSrgb realiza ida y vuelta exacta (Björn Ottosson OKLab)', () => {
      const samples = ['#000000', '#FFFFFF', '#A52D23', '#F5F3ED', '#252520', '#1A2B5C', '#F2C94C', '#45624A'];

      for (const hex of samples) {
        const rgb = hexToRgb(hex);
        const oklch = srgbToOklch(rgb);

        expect(Number.isFinite(oklch.l)).toBe(true);
        expect(Number.isFinite(oklch.c)).toBe(true);
        expect(Number.isFinite(oklch.h)).toBe(true);
        expect(oklch.l).toBeGreaterThanOrEqual(0);
        expect(oklch.l).toBeLessThanOrEqual(1);
        expect(oklch.c).toBeGreaterThanOrEqual(0);

        const roundtrip = oklchToSrgb(oklch);
        expect(Math.abs(roundtrip.r - rgb.r)).toBeLessThanOrEqual(1);
        expect(Math.abs(roundtrip.g - rgb.g)).toBeLessThanOrEqual(1);
        expect(Math.abs(roundtrip.b - rgb.b)).toBeLessThanOrEqual(1);
      }
    });

    test('oklchToSrgb aplica gamut mapping seguro para croma extremo y luminancias límite', () => {
      // Croma fuera de gamut sRGB debe mapearse sin NaN ni canales fuera de [0, 255]
      const outOfGamut = oklchToSrgb({ l: 0.72, c: 0.45, h: 145 });
      expect(outOfGamut.r).toBeGreaterThanOrEqual(0);
      expect(outOfGamut.r).toBeLessThanOrEqual(255);
      expect(outOfGamut.g).toBeGreaterThanOrEqual(0);
      expect(outOfGamut.g).toBeLessThanOrEqual(255);
      expect(outOfGamut.b).toBeGreaterThanOrEqual(0);
      expect(outOfGamut.b).toBeLessThanOrEqual(255);

      expect(oklchToSrgb({ l: 0, c: 0.2, h: 40 })).toEqual({ r: 0, g: 0, b: 0 });
      expect(oklchToSrgb({ l: 1, c: 0.2, h: 40 })).toEqual({ r: 255, g: 255, b: 255 });
      expect(oklchToSrgb({ l: -0.2, c: 0.1, h: 10 })).toEqual({ r: 0, g: 0, b: 0 });
      expect(oklchToSrgb({ l: 1.5, c: 0.1, h: 10 })).toEqual({ r: 255, g: 255, b: 255 });

      expect(() => srgbToOklch(null)).toThrow();
      expect(() => oklchToSrgb(null)).toThrow();
    });

    test('relativeLuminance y contrastRatio cumplen valores exactos WCAG 2.2', () => {
      expect(relativeLuminance('#000000')).toBeCloseTo(0, 6);
      expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 6);
      expect(relativeLuminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 6);

      expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 2);
      expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 2);
      expect(contrastRatio('#A52D23', '#A52D23')).toBeCloseTo(1, 5);

      // Paleta oficial SEM: Terracota (#A52D23) y Tinta (#252520) sobre Papel (#F5F3ED)
      expect(contrastRatio('#252520', '#F5F3ED')).toBeGreaterThanOrEqual(13);
      expect(contrastRatio('#A52D23', '#F5F3ED')).toBeGreaterThanOrEqual(6);
      expect(contrastRatio('#69685E', '#F5F3ED')).toBeGreaterThanOrEqual(4.5);
    });
  });

  describe('COLOR-01 — Normalización OKLCH ante colores extremos sin NaN ni hex inválidos', () => {
    const hexRegex = /^#[0-9A-F]{6}$/;

    test.each([
      ['amarillo neón', '#FFFF00', 'light'],
      ['blanco puro', '#FFFFFF', 'light'],
      ['negro puro', '#000000', 'dark'],
      ['azul corporativo', '#0052CC', 'light'],
      ['azul corporativo oscuro', '#0052CC', 'dark'],
      ['terracota SEM', '#A52D23', 'light'],
      ['terracota SEM oscuro', '#A52D23', 'dark'],
    ])('normaliza %s (%s) en modo %s de forma segura y determinista', (_label, primaryHex, themeMode) => {
      const result = normalizeTenantBrand({ primaryHex, themeMode });

      expect(result.themeMode).toBe(themeMode);
      for (const value of Object.values(result.tokens)) {
        expect(value).toMatch(hexRegex);
      }
      expect(result.wcagReport.passesAA).toBe(true);
      expect(result.wcagReport.inkOnPaper).toBeGreaterThanOrEqual(WCAG_AA_MIN_CONTRAST);
      expect(result.wcagReport.accentOnPaper).toBeGreaterThanOrEqual(WCAG_AA_MIN_CONTRAST);
      expect(result.wcagReport.accentOnSurface).toBeGreaterThanOrEqual(WCAG_AA_MIN_CONTRAST);

      // Para colores cromáticos, conserva el matiz (H) dentro de tolerancia editorial
      const inputOklch = srgbToOklch(hexToRgb(primaryHex));
      if (inputOklch.c > 0.02) {
        const finalOklch = srgbToOklch(hexToRgb(result.tokens.accentBrand));
        const hueDiff = Math.abs(inputOklch.h - finalOklch.h);
        const circularHueDiff = Math.min(hueDiff, 360 - hueDiff);
        expect(circularHueDiff).toBeLessThanOrEqual(6);
      }
    });

    test('rechaza themeMode inválido o hex mal formado', () => {
      expect(() => normalizeTenantBrand({ primaryHex: '#A52D23', themeMode: 'sepia' })).toThrow();
      expect(() => normalizeTenantBrand({ primaryHex: 'not-a-color', themeMode: 'light' })).toThrow();
      expect(() => normalizeTenantBrand()).toThrow();
    });
  });

  describe('COLOR-02 — Validación WCAG 2.2 AA y auto-ajuste de luminancia OKLCH', () => {
    test('detecta fallo y auto-ajusta #F2C94C (amarillo claro) sobre tema light hasta >= 4.5:1', () => {
      // Sin auto-ajuste reporta fallo explícito
      const unadjusted = normalizeTenantBrand({
        primaryHex: '#F2C94C',
        themeMode: 'light',
        autoAdjust: false,
      });
      expect(unadjusted.wcagReport.passesAA).toBe(false);
      expect(unadjusted.wcagReport.accentOnPaper).toBeLessThan(4.5);
      expect(unadjusted.tokens.accentBrand).toBe('#F2C94C');

      // Con auto-ajuste (por defecto) oscurece luminancia OKLCH preservando matiz
      const adjusted = normalizeTenantBrand({ primaryHex: '#F2C94C', themeMode: 'light' });
      expect(adjusted.wcagReport.initial.passesAA).toBe(false);
      expect(adjusted.wcagReport.adjusted).toBe(true);
      expect(adjusted.wcagReport.passesAA).toBe(true);
      expect(adjusted.wcagReport.accentOnPaper).toBeGreaterThanOrEqual(4.5);
      expect(adjusted.wcagReport.accentOnSurface).toBeGreaterThanOrEqual(4.5);
      expect(adjusted.tokens.accentBrand).not.toBe('#F2C94C');
    });

    test('detecta fallo y auto-ajusta #1A2B5C (azul marino oscuro) sobre tema dark hasta >= 4.5:1', () => {
      const unadjusted = normalizeTenantBrand({
        primaryHex: '#1A2B5C',
        themeMode: 'dark',
        autoAdjust: false,
      });
      expect(unadjusted.wcagReport.passesAA).toBe(false);
      expect(unadjusted.wcagReport.accentOnPaper).toBeLessThan(4.5);

      const adjusted = normalizeTenantBrand({ primaryHex: '#1A2B5C', themeMode: 'dark' });
      expect(adjusted.wcagReport.initial.passesAA).toBe(false);
      expect(adjusted.wcagReport.adjusted).toBe(true);
      expect(adjusted.wcagReport.passesAA).toBe(true);
      expect(adjusted.wcagReport.accentOnPaper).toBeGreaterThanOrEqual(4.5);
      expect(adjusted.wcagReport.accentOnSurface).toBeGreaterThanOrEqual(4.5);
      expect(adjusted.wcagReport.pairs).toHaveLength(3);
      for (const pair of adjusted.wcagReport.pairs) {
        expect(pair.passesAA).toBe(true);
        expect(pair.ratio).toBeGreaterThanOrEqual(4.5);
      }
    });

    test('no altera un acento que ya cumple WCAG AA (ej. Terracota #A52D23 en light por defecto)', () => {
      const result = normalizeTenantBrand({ primaryHex: '#A52D23' });
      expect(result.themeMode).toBe('light');
      expect(result.tokens.accentBrand).toBe('#A52D23');
      expect(result.tokens.bgPaper).toBe('#F5F3ED');
      expect(result.tokens.bgSurface).toBe('#FAF9F5');
      expect(result.tokens.inkPrimary).toBe('#252520');
      expect(result.tokens.borderLine).toBe('#DEDDD3');
      expect(result.tokens.textSecondary).toBe('#69685E');
      expect(result.wcagReport.adjusted).toBe(false);
      expect(result.wcagReport.passesAA).toBe(true);
    });

    test('autoAdjustToWcagAA funciona de forma directa incluyendo fallback sobre fondo gris medio', () => {
      const alreadyOk = autoAdjustToWcagAA({
        foregroundHex: '#252520',
        backgroundHex: '#F5F3ED',
      });
      expect(alreadyOk.adjusted).toBe(false);
      expect(alreadyOk.hex).toBe('#252520');
      expect(alreadyOk.contrastRatio).toBeGreaterThanOrEqual(4.5);

      // Fondo medio-oscuro con dirección forzada hacia oscurecer debe caer al extremo opuesto si no alcanza
      const fallback = autoAdjustToWcagAA({
        foregroundHex: '#444444',
        backgroundHex: '#333333',
        minContrast: 4.5,
        preferDirection: 'darken',
      });
      expect(fallback.adjusted).toBe(true);
      expect(fallback.contrastRatio).toBeGreaterThanOrEqual(4.5);
    });
  });

  describe('COLOR-03 — Inmutabilidad absoluta de los 3 colores semánticos', () => {
    test('mantiene intactos statusOlive, statusAmber y statusClinicalRed bajo cualquier marca o modo', () => {
      const inputs = [
        { primaryHex: '#A52D23', themeMode: 'light' },
        { primaryHex: '#00FF00', themeMode: 'light' },
        { primaryHex: '#1A2B5C', themeMode: 'dark' },
        { primaryHex: '#F2C94C', themeMode: 'dark' },
      ];

      for (const input of inputs) {
        const result = normalizeTenantBrand(input);
        expect(result.tokens.statusOlive).toBe('#45624A');
        expect(result.tokens.statusAmber).toBe('#B47B2B');
        expect(result.tokens.statusClinicalRed).toBe('#B42318');

        expect(result.cssTokens['--status-olive']).toBe('#45624A');
        expect(result.cssTokens['--status-amber']).toBe('#B47B2B');
        expect(result.cssTokens['--status-clinical-red']).toBe('#B42318');

        expect(result.semanticTokensLocked).toEqual(SEMANTIC_COLORS);
      }

      expect(Object.isFrozen(SEMANTIC_COLORS)).toBe(true);
    });
  });

  describe('COLOR-04 — Matriz SVG <feColorMatrix> (4×5 = 20 floats) sin teñir trazos neutros', () => {
    test('modo light: tiñe píxel rojo puro al color de acento y mantiene invariantes trazos neutros (R=G=B)', () => {
      const brand = normalizeTenantBrand({ primaryHex: '#0052CC', themeMode: 'light' });
      const matrix = brand.svgColorMatrix;

      expect(Array.isArray(matrix)).toBe(true);
      expect(matrix).toHaveLength(20);
      expect(matrix.every((v) => typeof v === 'number' && Number.isFinite(v))).toBe(true);
      expect(brand.svgColorMatrixString.split(' ')).toHaveLength(20);

      // 1. Píxel rojo puro [1, 0, 0, 1] -> converge al color de acento normalizado
      const accentRgb = hexToRgb(brand.tokens.accentBrand);
      const redOut = applyColorMatrixToPixel(matrix, [1, 0, 0, 1]);
      expect(redOut[0]).toBeCloseTo(accentRgb.r / 255, 3);
      expect(redOut[1]).toBeCloseTo(accentRgb.g / 255, 3);
      expect(redOut[2]).toBeCloseTo(accentRgb.b / 255, 3);
      expect(redOut[3]).toBeCloseTo(1, 5);

      // 2. Píxeles estrictamente neutros (R=G=B): negro, tinta, gris medio y blanco
      for (const v of [0, 0.15, 0.5, 1]) {
        const neutralOut = applyColorMatrixToPixel(matrix, [v, v, v, 1]);
        expect(neutralOut[0]).toBeCloseTo(v, 4);
        expect(neutralOut[1]).toBeCloseTo(v, 4);
        expect(neutralOut[2]).toBeCloseTo(v, 4);
        expect(neutralOut[3]).toBeCloseTo(1, 5);
      }

      // 3. Tinta cálida casi neutra [0.15, 0.15, 0.13, 1] conserva neutralidad y luminosidad sin mancharse
      const inkOut = applyColorMatrixToPixel(matrix, [0.15, 0.15, 0.13, 1]);
      const spread = Math.max(inkOut[0], inkOut[1], inkOut[2]) - Math.min(inkOut[0], inkOut[1], inkOut[2]);
      expect(spread).toBeLessThanOrEqual(0.015);
      expect(inkOut[0]).toBeGreaterThanOrEqual(0.13);
      expect(inkOut[0]).toBeLessThanOrEqual(0.16);
    });

    test('modo dark: tiñe rojo puro al acento ajustado e invierte papel blanco y trazos oscuros sin teñir neutros', () => {
      const brand = normalizeTenantBrand({ primaryHex: '#1A2B5C', themeMode: 'dark' });
      const matrix = brand.svgColorMatrix;

      expect(matrix).toHaveLength(20);
      expect(matrix.every((v) => typeof v === 'number' && Number.isFinite(v))).toBe(true);

      // 1. Píxel rojo puro [1, 0, 0, 1] -> converge exactamente al acento ajustado del tema oscuro
      const accentRgb = hexToRgb(brand.tokens.accentBrand);
      const redOut = applyColorMatrixToPixel(matrix, [1, 0, 0, 1]);
      expect(redOut[0]).toBeCloseTo(accentRgb.r / 255, 3);
      expect(redOut[1]).toBeCloseTo(accentRgb.g / 255, 3);
      expect(redOut[2]).toBeCloseTo(accentRgb.b / 255, 3);
      expect(redOut[3]).toBeCloseTo(1, 5);

      // 2. Píxeles neutros (R=G=B) permanecen estrictamente neutros (R'=G'=B') sin teñido de color
      for (const v of [0, 0.15, 0.5, 1]) {
        const neutralOut = applyColorMatrixToPixel(matrix, [v, v, v, 1]);
        expect(neutralOut[0]).toBeCloseTo(neutralOut[1], 4);
        expect(neutralOut[1]).toBeCloseTo(neutralOut[2], 4);
      }

      // 3. Papel blanco original [1, 1, 1, 1] se oscurece; trazo negro [0, 0, 0, 1] se aclara para tema oscuro
      const whitePaperOut = applyColorMatrixToPixel(matrix, [1, 1, 1, 1]);
      const blackLineOut = applyColorMatrixToPixel(matrix, [0, 0, 0, 1]);
      expect(whitePaperOut[0]).toBeLessThan(0.15);
      expect(blackLineOut[0]).toBeGreaterThan(0.85);

      // 4. Tinta casi neutra [0.15, 0.15, 0.13, 1] se mantiene clara y neutra sobre fondo oscuro
      const inkOut = applyColorMatrixToPixel(matrix, [0.15, 0.15, 0.13, 1]);
      const spread = Math.max(inkOut[0], inkOut[1], inkOut[2]) - Math.min(inkOut[0], inkOut[1], inkOut[2]);
      expect(spread).toBeLessThanOrEqual(0.015);
      expect(inkOut[0]).toBeGreaterThan(0.7);
    });

    test('buildSvgColorMatrix soporta defaults de light/dark y valida argumentos', () => {
      const defaultLight = buildSvgColorMatrix({ accentHex: '#A52D23' });
      const defaultDark = buildSvgColorMatrix({ accentHex: '#6EA8FE', themeMode: 'dark' });
      expect(defaultLight).toHaveLength(20);
      expect(defaultDark).toHaveLength(20);
      expect(defaultDark.every((v) => Number.isFinite(v) && !Object.is(v, -0))).toBe(true);

      expect(() => buildSvgColorMatrix({ accentHex: '#A52D23', themeMode: 'invalid' })).toThrow();
      expect(() => applyColorMatrixToPixel([1, 2, 3], [1, 0, 0, 1])).toThrow();
      expect(() => applyColorMatrixToPixel(new Array(20).fill(0), [1, 0])).toThrow();
    });
  });
});
