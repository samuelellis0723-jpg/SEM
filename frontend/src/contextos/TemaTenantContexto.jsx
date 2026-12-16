import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  TOKENS_SEMANTICOS_INTOCABLES,
  TOKENS_WABI_SABI_OFICIAL,
  calcularMatrizFeColorMatrix,
  filtrarTokensEditablesTenant,
} from '../servicios/colorOklch.js';
import { obtenerTemaPublicoTenant } from '../servicios/tenantServicio.js';

const TemaTenantContexto = createContext(null);

export const TEMA_OFICIAL_SEM = Object.freeze({
  tenantId: 'sem-official',
  slug: null,
  name: 'SEM',
  logoUrl: '/icons/sem-icon-512.png?v=20261216-2',
  poweredBySem: true,
  esOficialSem: true,
  mode: 'light',
  cssTokens: { ...TOKENS_WABI_SABI_OFICIAL },
  semanticTokensLocked: { ...TOKENS_SEMANTICOS_INTOCABLES },
  feColorMatrix: calcularMatrizFeColorMatrix(
    TOKENS_WABI_SABI_OFICIAL['--accent-terracotta'],
    'light',
  ),
  welcomeCopy: null,
});

function aplicarTokensEnDocumento(cssTokens, mode, slug) {
  if (typeof document === 'undefined') {
    return;
  }

  const raiz = document.documentElement;
  const tokensSeguros = {
    ...TOKENS_WABI_SABI_OFICIAL,
    ...filtrarTokensEditablesTenant(cssTokens),
  };

  for (const [propiedad, valor] of Object.entries(tokensSeguros)) {
    raiz.style.setProperty(propiedad, valor);
  }

  // Garantizar que los 3 colores semánticos del sistema nunca sean alterados.
  for (const propiedadSemantica of Object.keys(TOKENS_SEMANTICOS_INTOCABLES)) {
    raiz.style.removeProperty(propiedadSemantica);
  }

  raiz.dataset.semThemeMode = mode === 'dark' ? 'dark' : 'light';

  const rutaManifiesto = slug
    ? `/g/${encodeURIComponent(slug)}/manifest.webmanifest`
    : '/manifest.webmanifest';

  let enlaceManifest = document.querySelector('link[rel="manifest"]');
  if (!enlaceManifest) {
    enlaceManifest = document.createElement('link');
    enlaceManifest.setAttribute('rel', 'manifest');
    document.head.appendChild(enlaceManifest);
  }
  enlaceManifest.setAttribute('href', rutaManifiesto);

  let metaTheme = document.querySelector('meta[name="theme-color"]');
  if (!metaTheme) {
    metaTheme = document.createElement('meta');
    metaTheme.setAttribute('name', 'theme-color');
    document.head.appendChild(metaTheme);
  }
  metaTheme.setAttribute('content', tokensSeguros['--bg-paper']);
}

export function TemaTenantProveedor({ children, temaInicial = TEMA_OFICIAL_SEM }) {
  const [tema, setTema] = useState(temaInicial);
  const [estado, setEstado] = useState('idle');
  const [error, setError] = useState(null);

  useEffect(() => {
    aplicarTokensEnDocumento(tema.cssTokens, tema.mode, tema.slug);
  }, [tema]);

  const aplicarTema = useCallback((nuevoTema) => {
    if (!nuevoTema) {
      setTema(TEMA_OFICIAL_SEM);
      setEstado('success');
      setError(null);
      return;
    }

    const tokensEditables = filtrarTokensEditablesTenant(nuevoTema.cssTokens || {});
    const tokensCombinados = {
      ...TOKENS_WABI_SABI_OFICIAL,
      ...tokensEditables,
    };
    const modo = nuevoTema.mode === 'dark' ? 'dark' : 'light';
    const matriz =
      typeof nuevoTema.feColorMatrix === 'string' && nuevoTema.feColorMatrix.trim().length > 0
        ? nuevoTema.feColorMatrix
        : calcularMatrizFeColorMatrix(tokensCombinados['--accent-terracotta'], modo);

    setTema({
      tenantId: nuevoTema.tenantId || null,
      slug: nuevoTema.slug || null,
      name: nuevoTema.name || 'SEM',
      logoUrl:
        nuevoTema.logoUrl && !String(nuevoTema.logoUrl).includes('sem-icon.svg')
          ? nuevoTema.logoUrl
          : '/icons/sem-icon-512.png?v=20261216-2',
      poweredBySem: true,
      esOficialSem: !nuevoTema.slug || nuevoTema.slug === 'sem-flagship',
      mode: modo,
      cssTokens: tokensCombinados,
      semanticTokensLocked: { ...TOKENS_SEMANTICOS_INTOCABLES },
      feColorMatrix: matriz,
      welcomeCopy: nuevoTema.welcomeCopy || null,
    });
    setEstado('success');
    setError(null);
  }, []);

  const restaurarTemaOficial = useCallback(() => {
    setTema(TEMA_OFICIAL_SEM);
    setEstado('idle');
    setError(null);
  }, []);

  const cargarTemaPorSlug = useCallback(
    async (slug, { signal } = {}) => {
      if (!slug) {
        restaurarTemaOficial();
        return TEMA_OFICIAL_SEM;
      }

      setEstado('loading');
      setError(null);

      try {
        const respuesta = await obtenerTemaPublicoTenant(slug, { signal });
        const dato = respuesta?.dato;
        if (!dato) {
          throw new Error('Tema del gimnasio no disponible.');
        }
        aplicarTema({ ...dato, slug: dato.slug || slug });
        return dato;
      } catch (err) {
        if (err?.name === 'AbortError') {
          return null;
        }
        setError(err);
        setEstado('error');
        return null;
      }
    },
    [aplicarTema, restaurarTemaOficial],
  );

  const valor = useMemo(
    () => ({
      tema,
      estado,
      error,
      feColorMatrix: tema.feColorMatrix,
      tokensSemanticosIntocables: TOKENS_SEMANTICOS_INTOCABLES,
      aplicarTema,
      cargarTemaPorSlug,
      restaurarTemaOficial,
    }),
    [tema, estado, error, aplicarTema, cargarTemaPorSlug, restaurarTemaOficial],
  );

  return <TemaTenantContexto.Provider value={valor}>{children}</TemaTenantContexto.Provider>;
}

export function useTemaTenant() {
  const contexto = useContext(TemaTenantContexto);
  if (!contexto) {
    return {
      tema: TEMA_OFICIAL_SEM,
      estado: 'idle',
      error: null,
      feColorMatrix: TEMA_OFICIAL_SEM.feColorMatrix,
      tokensSemanticosIntocables: TOKENS_SEMANTICOS_INTOCABLES,
      aplicarTema: () => {},
      cargarTemaPorSlug: async () => TEMA_OFICIAL_SEM,
      restaurarTemaOficial: () => {},
    };
  }
  return contexto;
}
