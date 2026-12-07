import { useEffect, useState } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';

const RING_CIRC = 144.51;

export function TimerDescanso({
  segundosIniciales = 90,
  ejercicioNombre = '',
  abierto = true,
  autoIniciar = false,
  triggerTick = 0,
  dockFlotante = false,
  onCerrar,
}) {
  const { idioma } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const [total, setTotal] = useState(segundosIniciales);
  const [restantes, setRestantes] = useState(segundosIniciales);
  const [corriendo, setCorriendo] = useState(autoIniciar);

  useEffect(() => {
    setTotal(segundosIniciales);
    setRestantes(segundosIniciales);
    setCorriendo(autoIniciar);
  }, [segundosIniciales, autoIniciar, triggerTick]);

  useEffect(() => {
    if (!corriendo || !abierto) {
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
  }, [corriendo, abierto]);

  if (!abierto) {
    return null;
  }

  const terminado = restantes <= 0;
  const minutos = Math.floor(restantes / 60);
  const segs = restantes % 60;
  const reloj = `${String(minutos).padStart(2, '0')}:${String(segs).padStart(2, '0')}`;
  const ratio = total > 0 ? Math.max(0, Math.min(1, restantes / total)) : 0;
  const dashOffset = (1 - ratio) * RING_CIRC;

  const tituloEstado = terminado
    ? idioma === 'en'
      ? '✓ Rest completed'
      : '✓ Descanso completado'
    : corriendo
      ? tf('cliente.entreno.timerTitulo')
      : idioma === 'en'
        ? 'Rest paused'
        : 'Descanso en pausa';

  const claseContenedor = dockFlotante
    ? `fixed left-1/2 -translate-x-1/2 bottom-[84px] z-30 w-[min(402px,calc(100vw-28px))] rounded-[20px] border border-paper/15 px-4 py-3.5 text-paper shadow-[0_18px_40px_rgba(37,37,32,0.34)] transition-colors duration-200 ${
        terminado ? 'bg-olive' : 'bg-ink'
      }`
    : `rounded-[20px] border border-paper/15 px-4 py-3.5 text-paper shadow-sm transition-colors duration-200 ${
        terminado ? 'bg-olive' : 'bg-ink'
      }`;

  return (
    <div
      data-testid="timer-descanso"
      role="timer"
      aria-live="polite"
      aria-label={tf('cliente.entreno.timerTitulo')}
      className={claseContenedor}
    >
      <div className="flex items-center gap-3.5">
        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
          <svg
            width="56"
            height="56"
            viewBox="0 0 56 56"
            className="-rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="28"
              cy="28"
              r="23"
              fill="none"
              stroke="rgba(245,243,237,0.18)"
              strokeWidth="4"
            />
            <circle
              cx="28"
              cy="28"
              r="23"
              fill="none"
              stroke={terminado ? '#F5F3ED' : '#C84A3E'}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={RING_CIRC}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 0.9s linear' }}
            />
          </svg>
          <span className="sem-serif sem-tabular absolute text-sm font-bold text-paper">
            {reloj}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-bold uppercase tracking-wider ${
                terminado ? 'text-paper' : 'text-[#E8968E]'
              }`}
            >
              {tituloEstado}
            </span>
            {onCerrar ? (
              <button
                type="button"
                onClick={onCerrar}
                className="min-h-[32px] cursor-pointer rounded-md bg-paper/15 px-2.5 py-0.5 text-xs font-semibold text-paper transition hover:bg-paper/25"
              >
                {terminado
                  ? idioma === 'en'
                    ? 'Done'
                    : 'Listo'
                  : idioma === 'en'
                    ? 'Skip'
                    : 'Saltar'}
              </button>
            ) : null}
          </div>

          <p className="mt-0.5 truncate text-xs text-line">
            {ejercicioNombre
              ? `${ejercicioNombre} · ${segundosIniciales} s`
              : idioma === 'en'
                ? `${segundosIniciales} s suggested`
                : `${segundosIniciales} s sugeridos`}
          </p>

          <div className="mt-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setRestantes((prev) => {
                  const sig = Math.max(0, prev - 15);
                  if (sig === 0) setCorriendo(false);
                  return sig;
                });
              }}
              className="min-h-[34px] cursor-pointer rounded-lg bg-paper/15 px-2.5 py-1 text-xs font-semibold text-paper transition hover:bg-paper/25"
            >
              −15s
            </button>
            <button
              type="button"
              onClick={() => {
                setRestantes((prev) => {
                  const sig = prev + 15;
                  setTotal((t) => Math.max(t, sig));
                  return sig;
                });
                if (terminado) setCorriendo(true);
              }}
              className="min-h-[34px] cursor-pointer rounded-lg bg-paper/15 px-2.5 py-1 text-xs font-semibold text-paper transition hover:bg-paper/25"
            >
              +15s
            </button>
            {!terminado ? (
              <button
                type="button"
                onClick={() => setCorriendo((c) => !c)}
                className="ml-auto min-h-[34px] cursor-pointer rounded-lg bg-paper px-3 py-1 text-xs font-semibold text-ink transition hover:bg-surface"
              >
                {corriendo
                  ? tf('cliente.entreno.pausarTimer')
                  : idioma === 'en'
                    ? 'Resume'
                    : 'Reanudar'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTotal(segundosIniciales);
                  setRestantes(segundosIniciales);
                  setCorriendo(true);
                }}
                className="ml-auto min-h-[34px] cursor-pointer rounded-lg bg-paper px-3 py-1 text-xs font-semibold text-ink transition hover:bg-surface"
              >
                {tf('cliente.entreno.reiniciarTimer')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
