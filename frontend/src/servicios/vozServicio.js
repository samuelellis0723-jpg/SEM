/**
 * Encapsulación progresiva de Web Speech API para dictado rápido en Modo Piso.
 * Si el navegador no soporta SpeechRecognition, degrada limpiamente sin errores.
 */

function obtenerConstructorSpeech() {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function soportaDictadoVoz() {
  return Boolean(obtenerConstructorSpeech());
}

export function crearSesionDictadoVoz({
  idioma = 'es',
  onResultadoParcial,
  onResultadoFinal,
  onError,
  onFin,
} = {}) {
  const Constructor = obtenerConstructorSpeech();
  if (!Constructor) {
    return null;
  }

  const reconocimiento = new Constructor();
  reconocimiento.lang = idioma === 'en' ? 'en-US' : 'es-CR';
  reconocimiento.continuous = false;
  reconocimiento.interimResults = true;

  reconocimiento.onresult = (evento) => {
    let textoParcial = '';
    let textoFinal = '';
    for (let i = evento.resultIndex; i < evento.results.length; i += 1) {
      const transcripcion = evento.results[i][0]?.transcript || '';
      if (evento.results[i].isFinal) {
        textoFinal += transcripcion;
      } else {
        textoParcial += transcripcion;
      }
    }
    if (textoParcial && typeof onResultadoParcial === 'function') {
      onResultadoParcial(textoParcial.trim());
    }
    if (textoFinal && typeof onResultadoFinal === 'function') {
      onResultadoFinal(textoFinal.trim());
    }
  };

  reconocimiento.onerror = (evento) => {
    if (typeof onError === 'function') {
      onError(evento?.error || 'speech_error');
    }
  };

  reconocimiento.onend = () => {
    if (typeof onFin === 'function') {
      onFin();
    }
  };

  return {
    iniciar: () => reconocimiento.start(),
    detener: () => reconocimiento.stop(),
    abortar: () => reconocimiento.abort(),
  };
}
