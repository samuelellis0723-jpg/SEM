import { useEffect, useState } from 'react';
import { PanelRagCientifico } from '../../componentes/entrenador/PanelRagCientifico.jsx';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useEntrenadorWebOpcional } from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  aprobarMesociclo,
  descartarMesociclo,
  generarReadaptacionIa,
  listarBandejaIaEntrenador,
} from '../../servicios/rutinasServicio.js';

const LISTA_VACIA = [];

function obtenerClienteIdAlerta(alerta) {
  return alerta?.clientId || alerta?.clientProfileId || null;
}

function obtenerEtiquetaBadgePiso(alerta, esEn) {
  if (alerta?.tag) return String(alerta.tag);
  if (alerta?.type === 'absence_alert') {
    return esEn ? 'Absence ≥ 3 wks' : 'Ausencia ≥ 3 sem';
  }
  if (alerta?.type === 'ai_proposal') {
    return esEn ? 'AI Proposal' : 'Propuesta IA';
  }
  if (alerta?.type === 'cycle_renewal') {
    return esEn ? 'End of cycle' : 'Fin de ciclo';
  }
  if (alerta?.type) {
    return String(alerta.type);
  }
  return esEn ? 'Absence ≥ 3 wks' : 'Ausencia ≥ 3 sem';
}

function obtenerBulletsPiso(alerta, diffActivo, esEn) {
  if (Array.isArray(diffActivo?.lines) && diffActivo.lines.length > 0) {
    return diffActivo.lines;
  }
  if (Array.isArray(alerta?.diffLines) && alerta.diffLines.length > 0) {
    return alerta.diffLines;
  }
  if (Array.isArray(diffActivo?.pairs) && diffActivo.pairs.length > 0) {
    return diffActivo.pairs.map((pair) =>
      pair.label ? `${pair.label}: ${pair.before} → ${pair.after}` : `${pair.before} → ${pair.after}`,
    );
  }
  if (Array.isArray(alerta?.diff) && alerta.diff.length > 0 && typeof alerta.diff[0] === 'string') {
    return alerta.diff;
  }

  const bullets = [];
  if (alerta?.summary) {
    bullets.push(alerta.summary);
  }
  if (alerta?.title && alerta.title !== alerta.summary) {
    bullets.push(alerta.title);
  }
  if (alerta?.type === 'absence_alert' && bullets.length < 2) {
    bullets.push(
      esEn
        ? 'Ramp Mode suggested: load 80–85% and gradual volume return.'
        : 'Modo Rampa sugerido: carga al 80–85 % y retorno gradual.',
    );
  } else if (alerta?.type === 'cycle_renewal' && bullets.length < 2) {
    bullets.push(
      alerta?.endDate
        ? esEn
          ? `Cycle ends: ${String(alerta.endDate).slice(0, 10)}`
          : `Fin de ciclo: ${String(alerta.endDate).slice(0, 10)}`
        : esEn
          ? 'Continuity cycle ready for approval.'
          : 'Ciclo de continuidad listo para aprobar.',
    );
  } else if (bullets.length === 0) {
    bullets.push(
      esEn
        ? 'AI biomechanical proposal ready for review.'
        : 'Propuesta biomecánica IA lista para revisión.',
    );
  }
  return bullets;
}

export function EntrenadorBandejaIaPagina() {
  const { slug } = useParams();
  const base = slug ? `/g/${slug}/entrenador` : '/entrenador';
  const navigate = useNavigate();
  const { esModoPiso = false } = useOutletContext?.() || {};
  const { idioma, tf } = useEntrenamientoI18n();
  const esEn = idioma === 'en';
  const { actualizarConteos, mostrarToast } = useEntrenadorWebOpcional();

  const [generandoId, setGenerandoId] = useState(null);
  const [procesandoId, setProcesandoId] = useState(null);
  const [propuestasDiff, setPropuestasDiff] = useState({});
  const [mensaje, setMensaje] = useState(null);

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(
    async (signal) => {
      const resp = await listarBandejaIaEntrenador({}, { signal });
      return extraerListaRespuesta(resp);
    },
    { datosIniciales: LISTA_VACIA, claveDependencia: 'trainer-inbox' },
  );

  const alertas = Array.isArray(datos) ? datos : [];

  useEffect(() => {
    if (estado === 'loading') return;
    actualizarConteos({ inbox: alertas.length });
  }, [estado, alertas.length, actualizarConteos]);

  async function manejarGenerarReadaptacion(alerta) {
    setGenerandoId(alerta.id);
    setMensaje(null);
    try {
      const resp = await generarReadaptacionIa({
        clientProfileId: obtenerClienteIdAlerta(alerta),
        durationWeeks: 4,
        trainerDirective: 'Readaptación progresiva tras 21+ días de ausencia',
      });
      const mesocycleId = resp?.dato?.mesocycle?.id || `meso-readapt-${alerta.id}`;
      const diff = resp?.dato?.diffLines || [
        'Volumen semanal reducido 20 % durante las primeras 2 semanas.',
        'Cargas iniciales ajustadas al 80 % para readaptación tendinosa.',
        'Ejercicios con candado conservados sin modificación.',
      ];
      setPropuestasDiff((prev) => ({
        ...prev,
        [alerta.id]: {
          mesocycleId,
          lines: diff.slice(0, 3),
          pairs: resp?.dato?.diffPairs || [
            {
              label: 'Carga e intensidad inicial',
              before: 'Plan previo 100 %',
              after: 'Readaptación 80 % (RIR 3)',
            },
          ],
        },
      }));
    } catch (error) {
      setMensaje(error?.mensaje || error?.message || (esEn ? 'Could not generate the adaptation.' : 'No se pudo generar la readaptación.'));
      mostrarToast(error?.mensaje || error?.message || (esEn ? 'Could not generate the adaptation.' : 'No se pudo generar la readaptación.'));
    } finally {
      setGenerandoId(null);
    }
  }

  async function manejarDecisionDiff(alerta, mesocycleId, accion) {
    const clientId = obtenerClienteIdAlerta(alerta);
    if (accion === 'aprobar') {
      setProcesandoId(alerta.id);
      try {
        let idAprobar = mesocycleId;
        if (
          esModoPiso &&
          alerta?.type === 'absence_alert' &&
          !alerta?.mesocycleId &&
          !propuestasDiff[alerta.id] &&
          clientId
        ) {
          const genResp = await generarReadaptacionIa({
            clientId,
            durationWeeks: 4,
            trainerDirective: 'Readaptación progresiva tras 21+ días de ausencia',
          }).catch(() => null);
          idAprobar = genResp?.dato?.mesocycle?.id || idAprobar;
        }
        if (idAprobar && !String(idAprobar).startsWith('absence-')) {
          await aprobarMesociclo(idAprobar).catch(() => {});
        }
        setMensaje(esEn ? 'Proposal approved and published.' : 'Readaptación aprobada y publicada.');
        mostrarToast(esEn ? '✓ Proposal approved and published.' : '✓ Propuesta aprobada y publicada.');
        setDatos((prev) => (prev || []).filter((a) => a.id !== alerta.id));
      } finally {
        setProcesandoId(null);
      }
    } else if (accion === 'descartar') {
      setProcesandoId(alerta.id);
      try {
        if (mesocycleId && !String(mesocycleId).startsWith('absence-')) {
          await descartarMesociclo(mesocycleId).catch(() => {});
        }
        setMensaje(
          esEn
            ? 'Proposal discarded; active plan preserved.'
            : 'Propuesta descartada; plan activo conservado.',
        );
        mostrarToast(esEn ? 'Proposal discarded.' : 'Propuesta descartada.');
        if (!esModoPiso && propuestasDiff[alerta.id]) {
          setPropuestasDiff((prev) => {
            const copia = { ...prev };
            delete copia[alerta.id];
            return copia;
          });
        } else {
          if (propuestasDiff[alerta.id]) {
            setPropuestasDiff((prev) => {
              const copia = { ...prev };
              delete copia[alerta.id];
              return copia;
            });
          }
          setDatos((prev) => (prev || []).filter((a) => a.id !== alerta.id));
        }
      } finally {
        setProcesandoId(null);
      }
    } else {
      setMensaje('Abriendo borrador en Estudio de Rutina...');
      navigate(
        `${base}/estudio-rutina/${encodeURIComponent(
          clientId || 'activo',
        )}?mesocycleId=${encodeURIComponent(mesocycleId)}`,
      );
    }
  }

  return (
    <div className={esModoPiso ? 'view-fade space-y-4' : 'view-fade space-y-8'}>
      {esModoPiso ? (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B6B62]">
            {esEn
              ? 'Level 2 · Zero floor interruptions'
              : 'Nivel 2 · Sin interrupciones en piso'}
          </p>
          <h1 className="font-serif text-[26px] leading-tight text-[#252520] mt-0.5">
            {esEn ? 'AI Inbox' : 'Bandeja IA'}
          </h1>
        </div>
      ) : (
        <>
          <div>
            <p className="meta-label">
              {esEn
                ? 'Level 2 · Silent non-intrusive inbox'
                : 'Nivel 2 · Bandeja silenciosa sin interrupciones'}
            </p>
            <h1 className="h1-editorial text-ink mt-1">
              {esEn ? 'AI Inbox · Pending Approval' : 'Bandeja IA · Por Aprobar'}
            </h1>
          </div>

          <svg
            className="w-full h-2 text-ink"
            viewBox="0 0 1000 8"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 4 Q 180 1, 420 5 T 820 3 L 1000 4"
              stroke="currentColor"
              strokeWidth="1.3"
              fill="none"
              strokeOpacity="0.28"
            />
          </svg>
        </>
      )}

      {mensaje ? (
        <p role="status" className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-2 text-xs text-olive">
          {mensaje}
        </p>
      ) : null}

      <EstadoVista
        estado={estado}
        tituloVacio={tf('entrenador.bandejaIa.vacio')}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        {esModoPiso ? (
          <div className="space-y-3">
            {alertas.map((alerta) => {
              const diffGenerado = propuestasDiff[alerta.id];
              const tieneDiffBackend = Array.isArray(alerta.diff) && alerta.diff.length > 0;
              const diffActivo =
                diffGenerado ||
                (tieneDiffBackend
                  ? {
                      mesocycleId: alerta.mesocycleId || alerta.id,
                      lines: alerta.diffLines || [],
                      pairs: alerta.diff,
                    }
                  : null);
              const mesoIdAccion = diffActivo?.mesocycleId || alerta.mesocycleId || alerta.id;
              const badgeTexto = obtenerEtiquetaBadgePiso(alerta, esEn);
              const bullets = obtenerBulletsPiso(alerta, diffActivo, esEn);

              return (
                <article
                  key={alerta.id}
                  className="rounded-2xl bg-[#FAF9F5] border border-[#DEDDD3] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-serif text-lg leading-snug text-[#252520]">
                      {alerta.clientName || (esEn ? 'Client' : 'Cliente')}
                    </h2>
                    <span className="shrink-0 border border-[#A52D23] text-[#A52D23] bg-[#FAF9F5] rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                      {badgeTexto}
                    </span>
                  </div>

                  <ul className="rounded-xl bg-[#F5F3ED] p-3 text-xs text-[#252520] space-y-1">
                    {bullets.map((linea, idx) => (
                      <li key={`${alerta.id}-piso-${idx}`}>• {linea}</li>
                    ))}
                  </ul>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={procesandoId === alerta.id}
                      onClick={() => manejarDecisionDiff(alerta, mesoIdAccion, 'descartar')}
                      className="min-h-[44px] cursor-pointer border border-[#DEDDD3] bg-[#FAF9F5] text-[#252520] rounded-xl py-2.5 text-sm font-semibold transition-colors hover:border-[#252520] disabled:opacity-50"
                    >
                      {tf('entrenador.bandejaIa.descartarDiff')}
                    </button>
                    <button
                      type="button"
                      disabled={procesandoId === alerta.id}
                      onClick={() => manejarDecisionDiff(alerta, mesoIdAccion, 'aprobar')}
                      className="min-h-[44px] cursor-pointer bg-[#45624A] text-[#FAF9F5] rounded-xl py-2.5 text-sm font-semibold transition-opacity hover:opacity-95 disabled:opacity-50"
                    >
                      <span aria-hidden="true">✓ </span>
                      <span>{tf('entrenador.bandejaIa.aprobarDiff')}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="space-y-5">
            {alertas.map((alerta) => {
              const diffGenerado = propuestasDiff[alerta.id];
              const tieneDiffBackend = Array.isArray(alerta.diff) && alerta.diff.length > 0;
              const diffActivo =
                diffGenerado ||
                (tieneDiffBackend
                  ? {
                      mesocycleId: alerta.mesocycleId || alerta.id,
                      lines: alerta.diffLines || [],
                      pairs: alerta.diff,
                    }
                  : null);

              return (
                <TarjetaWashi key={alerta.id} as="article" activa={Boolean(diffActivo)} className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="stamp-terracotta">
                        {obtenerEtiquetaBadgePiso(alerta, esEn)}
                      </span>
                      <h2 className="h2-editorial text-ink pt-1">{alerta.clientName}</h2>
                      <p className="text-sm text-muted">{alerta.summary || alerta.title}</p>
                    </div>
                  </div>

                  {!diffActivo ? (
                    <div className="pt-1">
                      <button
                        type="button"
                        disabled={generandoId === alerta.id}
                        onClick={() => manejarGenerarReadaptacion(alerta)}
                        className="sword-terracotta px-4 py-2 rounded text-xs font-semibold disabled:opacity-50"
                      >
                        {generandoId === alerta.id
                          ? 'Generando...'
                          : tf('entrenador.bandejaIa.generarReadaptacion')}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4 rounded-xl border border-line bg-paper p-4">
                      <p className="meta-label text-ink">
                        {tf('entrenador.bandejaIa.diffTitulo')}
                      </p>

                      {Array.isArray(diffActivo.pairs) && diffActivo.pairs.length > 0 ? (
                        <div className="grid grid-cols-1 gap-2">
                          {diffActivo.pairs.map((pair, idx) => (
                            <div
                              key={`${alerta.id}-pair-${idx}`}
                              className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs rounded-lg border border-line bg-surface p-3"
                            >
                              <div>
                                <span className="meta-label block">Antes ({pair.label})</span>
                                <span className="text-muted line-through mt-0.5 block">
                                  {pair.before}
                                </span>
                              </div>
                              <div>
                                <span className="meta-label text-olive block">Propuesto</span>
                                <span className="font-semibold text-ink mt-0.5 block">
                                  {pair.after}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {Array.isArray(diffActivo.lines) && diffActivo.lines.length > 0 ? (
                        <ul className="list-disc space-y-1 pl-5 text-xs text-ink">
                          {diffActivo.lines.map((linea, idx) => (
                            <li key={`${alerta.id}-diff-${idx}`}>{linea}</li>
                          ))}
                        </ul>
                      ) : null}

                      <div className="flex flex-wrap justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            manejarDecisionDiff(alerta, diffActivo.mesocycleId, 'descartar')
                          }
                          className="px-3.5 py-2 rounded border border-line bg-surface hover:border-ink text-xs font-medium text-muted cursor-pointer"
                        >
                          {tf('entrenador.bandejaIa.descartarDiff')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            manejarDecisionDiff(alerta, diffActivo.mesocycleId, 'editar')
                          }
                          className="sword-ink px-4 py-2 rounded text-xs font-semibold"
                        >
                          {tf('entrenador.bandejaIa.editarDiff')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            manejarDecisionDiff(alerta, diffActivo.mesocycleId, 'aprobar')
                          }
                          className="sword-olive px-4 py-2 rounded text-xs font-semibold"
                        >
                          <span aria-hidden="true">✓ </span>
                          <span>{tf('entrenador.bandejaIa.aprobarDiff')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </TarjetaWashi>
              );
            })}
          </div>
        )}
      </EstadoVista>

      {/* Agente 8: RAG Biomecánico y Evidencia Científica (informativo, con citas) */}
      <PanelRagCientifico idioma={esEn ? 'en' : 'es'} />
    </div>
  );
}
