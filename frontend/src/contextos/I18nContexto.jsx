import { createContext, useContext, useEffect, useState } from 'react';
import {
  IDIOMAS_SOPORTADOS,
  detectarIdiomaInicial,
  guardarIdioma,
  normalizarIdioma,
  traducir,
} from '../i18n/index.js';

const I18nContexto = createContext(null);

export function I18nProveedor({ children, idiomaInicial }) {
  const [idioma, setIdioma] = useState(() =>
    idiomaInicial ? normalizarIdioma(idiomaInicial) : detectarIdiomaInicial(),
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = idioma;
    }
    guardarIdioma(idioma);
  }, [idioma]);

  function cambiarIdioma(nuevoIdioma) {
    setIdioma(normalizarIdioma(nuevoIdioma));
  }

  function t(clave, parametros) {
    return traducir(idioma, clave, parametros);
  }

  const valor = {
    idioma,
    cambiarIdioma,
    t,
    idiomasDisponibles: IDIOMAS_SOPORTADOS,
  };

  return <I18nContexto.Provider value={valor}>{children}</I18nContexto.Provider>;
}

export function useI18n() {
  const contexto = useContext(I18nContexto);
  if (!contexto) {
    throw new Error('useI18n debe utilizarse dentro de <I18nProveedor>.');
  }
  return contexto;
}
