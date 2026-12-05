import { useEffect, useState } from 'react';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { Boton } from '../ui/Boton.jsx';

export function TimerDescanso({ segundosIniciales = 90 }) {
  const { tf } = useEntrenamientoI18n();
  const [restantes, setRestantes] = useState(segundosIniciales);
  const [corriendo, setCorriendo] = useState(false);

  useEffect(() => {
    setRestantes(segundosIniciales);
    setCorriendo(false);
  }, [segundosIniciales]);

  useEffect(() => {
    if (!corriendo) {
      return undefined;
    }
    const id = window.setInterval(() => {
      setRestantes((prev) => {
        if (prev <= 1) {
          setCorriendo(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [corriendo]);

  const minutos = Math.floor(restantes / 60);
  const segs = restantes % 60;
  const reloj = `${String(minutos).padStart(2, '0')}:${String(segs).padStart(2, '0')}`;

  return (
    <div
      data-testid="timer-descanso"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3"
    >
      <div>
        <p className="sem-meta text-[11px] text-muted">{tf('cliente.entreno.timerTitulo')}</p>
        <p aria-live="polite" className="sem-tabular text-xl font-semibold text-ink">
          {reloj}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Boton
          variante={corriendo ? 'secundario' : 'primario'}
          tamano="sm"
          onClick={() => setCorriendo((c) => !c)}
        >
          {corriendo ? tf('cliente.entreno.pausarTimer') : tf('cliente.entreno.iniciarTimer')}
        </Boton>
        <Boton
          variante="fantasma"
          tamano="sm"
          onClick={() => {
            setCorriendo(false);
            setRestantes(segundosIniciales);
          }}
        >
          {tf('cliente.entreno.reiniciarTimer')}
        </Boton>
      </div>
    </div>
  );
}
