import { useState } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { solicitarAnimacionEjercicio } from '../../servicios/tenantServicio.js';
import { Boton } from '../ui/Boton.jsx';
import { SelloHanko } from '../ui/SelloHanko.jsx';

export function TarjetaRespaldoPrivado({
  ejercicio,
  onSolicitarAnimacion,
  solicitudYaEnviada = false,
}) {
  const { idioma, t } = useI18n();
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(
    Boolean(solicitudYaEnviada || ejercicio?.animationRequested),
  );
  const [errorSolicitud, setErrorSolicitud] = useState(null);

  const nombre =
    (idioma === 'en' ? ejercicio?.nameEn : ejercicio?.nameEs) ||
    ejercicio?.nombre ||
    ejercicio?.nameEs ||
    ejercicio?.nameEn ||
    'Ejercicio privado';
  const musculoPrimario = ejercicio?.primaryMuscle || ejercicio?.musculoPrimario || 'General';
  const explicacion = ejercicio?.whyBiomechanics || ejercicio?.technicalCues || '';
  const alternativa = ejercicio?.alternativeName || ejercicio?.alternativaEquivalente || '';

  async function manejarSolicitud() {
    if (enviado || enviando) {
      return;
    }
    setEnviando(true);
    setErrorSolicitud(null);

    const payload = {
      privateExerciseId: ejercicio?.id,
      proposedName: nombre,
      primaryMuscle: musculoPrimario,
      description: explicacion || undefined,
    };

    try {
      if (typeof onSolicitarAnimacion === 'function') {
        await onSolicitarAnimacion(payload);
      } else {
        await solicitarAnimacionEjercicio(payload);
      }
      setEnviado(true);
    } catch (err) {
      setErrorSolicitud(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div
      data-testid="tarjeta-respaldo-privado"
      className="flex flex-col gap-4 rounded-2xl border border-line bg-paper p-5 text-ink"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SelloHanko tono="neutro">🔒 {t('anatomia.soloParaTi')}</SelloHanko>
        <SelloHanko tono="acento">{t('anatomia.sinAnimacionOficial')}</SelloHanko>
      </div>

      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-xl border border-line bg-surface p-3">
          <svg
            viewBox="0 0 100 120"
            role="img"
            aria-label={t('anatomia.altAnimacion', { nombre, musculo: musculoPrimario })}
            className="h-full w-full"
          >
            <circle
              cx="50"
              cy="18"
              r="10"
              fill="none"
              stroke="var(--ink-primary)"
              strokeWidth="2.5"
            />
            <line
              x1="50"
              y1="28"
              x2="50"
              y2="72"
              stroke="var(--ink-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <line
              x1="28"
              y1="44"
              x2="72"
              y2="44"
              stroke="var(--ink-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <line
              x1="50"
              y1="72"
              x2="34"
              y2="108"
              stroke="var(--ink-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <line
              x1="50"
              y1="72"
              x2="66"
              y2="108"
              stroke="var(--ink-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <ellipse
              cx="50"
              cy="50"
              rx="14"
              ry="10"
              fill="var(--accent-terracotta)"
              fillOpacity="0.85"
            />
          </svg>
        </div>

        <div className="flex-1 space-y-2 text-left">
          <p className="sem-meta text-xs text-muted">
            {t('anatomia.musculoPrimario')}: <strong className="text-ink">{musculoPrimario}</strong>
          </p>
          <h3 className="sem-serif text-xl text-ink">{nombre}</h3>
          {explicacion ? (
            <p className="text-sm text-muted">
              <strong className="text-ink">{t('anatomia.porQueBiomecanica')}: </strong>
              {explicacion}
            </p>
          ) : null}
          {alternativa ? (
            <p className="text-xs text-muted">
              {t('anatomia.varianteEquivalente')}: <span className="text-ink">{alternativa}</span>
            </p>
          ) : null}
        </div>
      </div>

      {errorSolicitud ? (
        <p role="alert" className="text-xs text-clinical-red">
          {errorSolicitud}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <Boton
          variante={enviado ? 'oliva' : 'secundario'}
          tamano="sm"
          cargando={enviando}
          disabled={enviado}
          onClick={manejarSolicitud}
        >
          {enviando
            ? t('anatomia.solicitando')
            : enviado
              ? t('anatomia.solicitudEnviada')
              : t('anatomia.solicitarAnimacion')}
        </Boton>
      </div>
    </div>
  );
}
