import { useEffect, useRef, useState } from 'react';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { crearSesionDictadoVoz, soportaDictadoVoz } from '../../servicios/vozServicio.js';
import { Boton } from '../ui/Boton.jsx';

export function GrabadorDictadoVoz({ onTranscripcion, mostrarFallback = false }) {
  const { idioma, tf } = useEntrenamientoI18n();
  const [escuchando, setEscuchando] = useState(false);
  const [parcial, setParcial] = useState('');
  const sesionRef = useRef(null);
  const soportado = soportaDictadoVoz();

  useEffect(() => {
    return () => {
      sesionRef.current?.abortar?.();
    };
  }, []);

  if (!soportado && !mostrarFallback) {
    return null;
  }

  function alternarDictado() {
    if (escuchando) {
      sesionRef.current?.detener?.();
      setEscuchando(false);
      return;
    }
    const sesion = crearSesionDictadoVoz({
      idioma,
      onResultadoParcial: (texto) => setParcial(texto),
      onResultadoFinal: (texto) => {
        setParcial('');
        if (texto) {
          onTranscripcion?.(texto);
        }
      },
      onError: () => setEscuchando(false),
      onFin: () => setEscuchando(false),
    });
    if (sesion) {
      sesionRef.current = sesion;
      setEscuchando(true);
      sesion.iniciar();
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Boton
        variante={escuchando ? 'peligro' : 'secundario'}
        tamano="lg"
        disabled={!soportado}
        aria-pressed={soportado ? escuchando : undefined}
        title={
          soportado
            ? tf('entrenador.chat.dictar')
            : idioma === 'en'
              ? 'Voice dictation requires Web Speech API in this browser'
              : 'Dictado por voz disponible en navegadores con Web Speech API'
        }
        onClick={alternarDictado}
      >
        🎙 {escuchando ? tf('entrenador.chat.detenerDictado') : tf('entrenador.chat.dictar')}
      </Boton>
      {parcial ? (
        <span aria-live="polite" className="text-xs text-muted">
          {parcial}
        </span>
      ) : null}
    </div>
  );
}
