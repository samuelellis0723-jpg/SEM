import es from './es.json';
import en from './en.json';

export const IDIOMAS_SOPORTADOS = Object.freeze(['es', 'en']);
export const IDIOMA_POR_DEFECTO = 'es';
export const CLAVE_IDIOMA_STORAGE = 'sem.idioma';

const DICCIONARIOS = Object.freeze({ es, en });

export function normalizarIdioma(codigo) {
  if (typeof codigo !== 'string') {
    return IDIOMA_POR_DEFECTO;
  }
  const corto = codigo.trim().toLowerCase().slice(0, 2);
  return IDIOMAS_SOPORTADOS.includes(corto) ? corto : IDIOMA_POR_DEFECTO;
}

export function detectarIdiomaInicial() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const guardado = window.localStorage.getItem(CLAVE_IDIOMA_STORAGE);
      if (guardado) {
        return normalizarIdioma(guardado);
      }
    }
  } catch {
    return IDIOMA_POR_DEFECTO;
  }
  return IDIOMA_POR_DEFECTO;
}

export function guardarIdioma(idioma) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CLAVE_IDIOMA_STORAGE, normalizarIdioma(idioma));
    }
  } catch {
    // Entornos sin almacenamiento persistente disponible continúan en memoria.
  }
}

function resolverClaveAnidada(diccionario, clave) {
  return clave.split('.').reduce((acumulado, segmento) => {
    if (acumulado && typeof acumulado === 'object' && segmento in acumulado) {
      return acumulado[segmento];
    }
    return undefined;
  }, diccionario);
}

export function traducir(idioma, clave, parametros = {}) {
  const idiomaSeguro = normalizarIdioma(idioma);
  const plantilla =
    resolverClaveAnidada(DICCIONARIOS[idiomaSeguro], clave) ??
    resolverClaveAnidada(DICCIONARIOS[IDIOMA_POR_DEFECTO], clave);

  if (typeof plantilla !== 'string') {
    return clave;
  }

  return plantilla.replace(/\{\{(\w+)\}\}/g, (_, nombreParam) =>
    Object.prototype.hasOwnProperty.call(parametros, nombreParam)
      ? String(parametros[nombreParam])
      : `{{${nombreParam}}}`,
  );
}
