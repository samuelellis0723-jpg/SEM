import { useEffect, useMemo, useState } from 'react';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { MarkdownRespuesta } from '../../componentes/ui/MarkdownRespuesta.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import {
  actualizarEstudioInvestigacion,
  consultarChatMemoriaAgentica,
  listarEstudiosInvestigacion,
  sincronizarEvidenciaCientifica,
  subirFuenteMemoriaAgentica,
} from '../../servicios/tenantServicio.js';

const TEMAS = ['all', 'Rodilla', 'Lumbar', 'Hombro', 'Hipertrofia', 'Fuerza'];

const ETIQUETA_TIPO = {
  pdf: 'PDF',
  markdown: 'MD',
  pptx: 'PPTX',
  web_url: 'WEB',
  text: 'NOTA',
  scientific_api: 'PubMed',
};

function formatearFechaCorta(raw) {
  if (!raw) return 'Reciente';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
  return new Intl.DateTimeFormat('es-CR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function SuperAdminInvestigadoraPagina() {
  const { idioma } = useI18n();
  const es = idioma !== 'en';

  const [todasLasFuentes, setTodasLasFuentes] = useState([]);
  const [conteos, setConteos] = useState({
    pending: 0,
    published: 0,
    discarded: 0,
    activeInPrescription: 0,
  });
  const [tabEstado, setTabEstado] = useState('pending');
  const [temaActivo, setTemaActivo] = useState('all');
  const [modoCentro, setModoCentro] = useState('cards'); // 'cards' | 'chat'
  const [busquedaFuentes, setBusquedaFuentes] = useState('');
  const [seleccionadoId, setSeleccionadoId] = useState(null);
  const [editando, setEditando] = useState(false);
  const [tituloEdit, setTituloEdit] = useState('');
  const [notasEdit, setNotasEdit] = useState('');
  const [cargando, setCargando] = useState(true);
  const [sincronizando, setSincronizando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');

  // Modal "+ Añadir fuente"
  const [modalFuenteAbierto, setModalFuenteAbierto] = useState(false);
  const [tabSubida, setTabSubida] = useState('archivo'); // 'archivo' | 'enlace' | 'texto'
  const [archivoSel, setArchivoSel] = useState(null);
  const [urlFuente, setUrlFuente] = useState('');
  const [textoFuente, setTextoFuente] = useState('');
  const [tituloFuente, setTituloFuente] = useState('');
  const [tagsFuente, setTagsFuente] = useState('');
  const [subiendoFuente, setSubiendoFuente] = useState(false);
  const [errorSubida, setErrorSubida] = useState('');

  // Chat con la Memoria (NotebookLM)
  const [preguntaChat, setPreguntaChat] = useState('');
  const [preguntaRapida, setPreguntaRapida] = useState('');
  const [enviandoChat, setEnviandoChat] = useState(false);
  const [mensajesChat, setMensajesChat] = useState([
    {
      id: 'welcome-mem',
      role: 'ai',
      text: 'Pregúntame sobre cualquier protocolo, PDF, Markdown, presentación o estudio activo en la memoria agéntica para comprobar qué evidencia citará el motor de prescripción.',
      sources: [],
    },
  ]);

  async function cargarFuentes() {
    setCargando(true);
    try {
      const res = await listarEstudiosInvestigacion({ status: 'all' });
      const items = res?.dato?.items || [];
      setTodasLasFuentes(items);
      if (res?.dato?.counts) setConteos(res.dato.counts);
      if (items.length > 0 && !items.some((s) => s.id === seleccionadoId)) {
        setSeleccionadoId(items[0].id);
      }
    } catch {
      setTodasLasFuentes([]);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarFuentes();
  }, []);

  const fuentesSidebar = useMemo(() => {
    const q = busquedaFuentes.trim().toLowerCase();
    return todasLasFuentes.filter((f) => {
      if (f.reviewStatus === 'discarded') return false;
      if (!q) return true;
      return (
        String(f.title || '').toLowerCase().includes(q) ||
        String(f.fileName || '').toLowerCase().includes(q) ||
        String(f.sourceType || '').toLowerCase().includes(q)
      );
    });
  }, [todasLasFuentes, busquedaFuentes]);

  const publicadas = useMemo(
    () => todasLasFuentes.filter((f) => f.reviewStatus === 'published'),
    [todasLasFuentes],
  );
  const todasPublicadasActivas =
    publicadas.length > 0 && publicadas.every((f) => Boolean(f.isActiveInPrescription));

  const estudiosFiltrados = useMemo(() => {
    return todasLasFuentes.filter((s) => {
      if (tabEstado !== 'all' && s.reviewStatus !== tabEstado) return false;
      if (temaActivo !== 'all') {
        const needle = temaActivo.toLowerCase();
        const blob = [
          s.title,
          s.summaryMarkdown,
          ...(s.pathologyTags || []),
          ...(s.muscleGroups || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!blob.includes(needle)) return false;
      }
      return true;
    });
  }, [todasLasFuentes, tabEstado, temaActivo]);

  const activo = useMemo(
    () =>
      todasLasFuentes.find((s) => s.id === seleccionadoId) ||
      estudiosFiltrados[0] ||
      todasLasFuentes[0] ||
      null,
    [todasLasFuentes, estudiosFiltrados, seleccionadoId],
  );

  const ultimaRespuestaAi = useMemo(() => {
    const aiMsgs = mensajesChat.filter((m) => m.role === 'ai');
    return aiMsgs[aiMsgs.length - 1] || null;
  }, [mensajesChat]);

  useEffect(() => {
    if (activo) {
      setTituloEdit(activo.title || '');
      setNotasEdit(activo.structured?.prescriptionNotes || '');
      setEditando(false);
    }
  }, [activo?.id]);

  async function sincronizarAhora() {
    setSincronizando(true);
    setAviso('');
    try {
      const topicQuery =
        temaActivo === 'all'
          ? 'resistance training biomechanics rehabilitation hypertrophy'
          : `resistance training ${temaActivo} biomechanics`;
      const res = await sincronizarEvidenciaCientifica({
        topic: topicQuery,
        pathologyTags: temaActivo === 'all' ? [] : [temaActivo.toLowerCase()],
        persist: true,
      });
      const count = res?.dato?.documents?.length || 0;
      setAviso(
        `Sincronización PubMed completada: ${count} estudio(s) ingresados como Borrador IA para tu revisión.`,
      );
      setTabEstado('pending');
      await cargarFuentes();
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo sincronizar la evidencia científica.');
    } finally {
      setSincronizando(false);
    }
  }

  async function manejarSubirFuente(evento) {
    if (evento?.preventDefault) evento.preventDefault();
    setSubiendoFuente(true);
    setErrorSubida('');
    try {
      const payload =
        tabSubida === 'archivo'
          ? { file: archivoSel, title: tituloFuente.trim(), pathologyTags: tagsFuente }
          : tabSubida === 'enlace'
            ? { url: urlFuente.trim(), title: tituloFuente.trim(), pathologyTags: tagsFuente }
            : { rawText: textoFuente.trim(), title: tituloFuente.trim(), pathologyTags: tagsFuente };

      const res = await subirFuenteMemoriaAgentica(payload);
      const creada = res?.dato;
      setModalFuenteAbierto(false);
      setArchivoSel(null);
      setUrlFuente('');
      setTextoFuente('');
      setTituloFuente('');
      setTagsFuente('');
      setTabEstado('pending');
      setAviso(
        `Fuente "${creada?.title || 'Nueva fuente'}" sintetizada por IA como Borrador. Revísala y apruébala para activarla en prescripción.`,
      );
      await cargarFuentes();
      if (creada?.id) setSeleccionadoId(creada.id);
    } catch (err) {
      setErrorSubida(err?.mensaje || 'No se pudo procesar la fuente.');
    } finally {
      setSubiendoFuente(false);
    }
  }

  async function cambiarEstadoEstudio(studyId, cambios) {
    setGuardando(true);
    try {
      await actualizarEstudioInvestigacion(studyId, cambios);
      if (cambios.reviewStatus === 'published') {
        setAviso('Fuente aprobada y publicada en la memoria agéntica (Copiloto + Generador + RAG).');
      } else if (cambios.reviewStatus === 'discarded') {
        setAviso('Fuente descartada (no se usará en prescripción).');
      } else if (typeof cambios.isActiveInPrescription === 'boolean') {
        setAviso(
          cambios.isActiveInPrescription
            ? 'Fuente activada para prescripción.'
            : 'Fuente pausada en prescripción (se conserva en tu biblioteca).',
        );
      }
      await cargarFuentes();
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo actualizar la fuente.');
    } finally {
      setGuardando(false);
    }
  }

  async function alternarTodasActivas(activar) {
    if (publicadas.length === 0) return;
    setGuardando(true);
    try {
      await Promise.all(
        publicadas
          .filter((f) => Boolean(f.isActiveInPrescription) !== activar)
          .map((f) => actualizarEstudioInvestigacion(f.id, { isActiveInPrescription: activar })),
      );
      setAviso(
        activar
          ? `Todas las fuentes publicadas (${publicadas.length}) quedaron activas para prescripción.`
          : 'Todas las fuentes publicadas quedaron pausadas.',
      );
      await cargarFuentes();
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo actualizar el estado masivo.');
    } finally {
      setGuardando(false);
    }
  }

  async function guardarEdicion() {
    if (!activo) return;
    setGuardando(true);
    try {
      await actualizarEstudioInvestigacion(activo.id, {
        title: tituloEdit.trim(),
        prescriptionNotes: notasEdit.trim(),
      });
      setEditando(false);
      setAviso('Ficha clínica actualizada.');
      await cargarFuentes();
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo guardar la edición.');
    } finally {
      setGuardando(false);
    }
  }

  async function consultarMemoria(textoPregunta) {
    const q = String(textoPregunta || '').trim();
    if (!q || enviandoChat) return;
    setEnviandoChat(true);
    setMensajesChat((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    try {
      const activeIds = todasLasFuentes
        .filter((f) => f.reviewStatus === 'published' && f.isActiveInPrescription)
        .map((f) => f.id);
      const res = await consultarChatMemoriaAgentica({
        question: q,
        sourceIds: activeIds.length > 0 ? activeIds : undefined,
      });
      setMensajesChat((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'ai',
          text: res?.dato?.answer || 'Sin respuesta generada.',
          sources: res?.dato?.sources || [],
        },
      ]);
    } catch (err) {
      setMensajesChat((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'ai',
          text: err?.mensaje || 'No se pudo consultar la memoria agéntica.',
          sources: [],
        },
      ]);
    } finally {
      setEnviandoChat(false);
    }
  }

  function seleccionarFuentePorCita(src) {
    const match = todasLasFuentes.find(
      (f) => f.externalRef === src.id || f.title === src.title,
    );
    if (match) setSeleccionadoId(match.id);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Cabecera Editorial */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {es
              ? 'MEMORIA AGÉNTICA GLOBAL · RESPUESTA CLÍNICA Y PRESCRIPCIÓN'
              : 'GLOBAL AGENTIC MEMORY · CLINICAL PRESCRIPTION'}
          </span>
          <h1 className="sem-serif text-3xl text-ink sm:text-[36px] sm:leading-[44px]">
            {es ? 'IA Investigadora · Laboratorio de Fuentes' : 'AI Research · Source Lab'}
          </h1>
          <p className="text-sm text-muted">
            {es
              ? 'Agrega estudios, PDFs, Markdowns, presentaciones y enlaces para potenciar al Copiloto IA y al Generador de Rutinas'
              : 'Add studies, PDFs, Markdowns, presentations, and links to power the AI Copilot & Routine Generator'}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={sincronizando}
            onClick={sincronizarAhora}
            className="inline-flex items-center gap-2 rounded-[10px] border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-[#E6E3D8] disabled:opacity-60"
          >
            <span aria-hidden="true">↻</span>
            <span>{sincronizando ? 'Sincronizando...' : 'Sincronizar PubMed (IA)'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorSubida('');
              setModalFuenteAbierto(true);
            }}
            className="inline-flex items-center gap-2 rounded-[10px] bg-accent px-4 py-2.5 text-xs font-semibold text-paper transition-opacity hover:opacity-95"
          >
            <span>+ Añadir fuente</span>
          </button>
        </div>
      </header>

      {aviso ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-olive/30 bg-[#EEF3EE] px-4 py-2.5 text-sm text-[#334B37]"
        >
          <span>{aviso}</span>
          <button type="button" onClick={() => setAviso('')} aria-label="Cerrar aviso">
            ✕
          </button>
        </div>
      ) : null}

      {/* Layout 3 Columnas exactas estilo Stitch NotebookLM (26% | 44% | 30%) */}
      <section
        aria-label="Espacio de trabajo de Memoria Agéntica"
        className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,26fr)_minmax(0,44fr)_minmax(0,30fr)]"
      >
        {/* COLUMNA 1 — IZQUIERDA (26%): Fuentes en Memoria */}
        <aside
          aria-label="Fuentes en Memoria"
          className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-ink">Fuentes ({fuentesSidebar.length})</h2>
            <span className="shrink-0 rounded-[6px] bg-[#EEF3EE] px-1.5 py-0.5 text-[11px] font-semibold text-[#334B37] tabular-nums">
              {conteos.activeInPrescription} activas
            </span>
          </div>

          <input
            type="search"
            value={busquedaFuentes}
            onChange={(e) => setBusquedaFuentes(e.target.value)}
            placeholder="Filtrar fuentes en memoria..."
            aria-label="Filtrar fuentes en memoria"
            className="w-full rounded-[10px] border border-line bg-paper px-3 py-1.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
          />

          <button
            type="button"
            onClick={() => {
              setErrorSubida('');
              setModalFuenteAbierto(true);
            }}
            className="w-full rounded-[10px] border border-dashed border-[#B9B6A8] bg-paper px-2.5 py-2 text-[11px] font-semibold text-ink transition-colors hover:bg-[#E6E3D8]"
          >
            + Subir PDF, MD, PPTX o Enlace
          </button>

          <label className="flex cursor-pointer select-none items-center gap-2 rounded-[6px] border border-line bg-paper px-2 py-1.5">
            <input
              type="checkbox"
              checked={todasPublicadasActivas}
              disabled={publicadas.length === 0 || guardando}
              onChange={(e) => alternarTodasActivas(e.target.checked)}
              className="h-3.5 w-3.5 shrink-0 rounded-sm border-line accent-[#45624A]"
            />
            <span className="truncate text-[11px] font-semibold text-ink">
              Seleccionar todas activas ({conteos.activeInPrescription}/{publicadas.length})
            </span>
          </label>

          <ul
            aria-label="Lista de fuentes en memoria"
            className="flex max-h-[430px] flex-col gap-1.5 overflow-y-auto pr-0.5"
          >
            {fuentesSidebar.map((f) => {
              const sel = activo?.id === f.id;
              const badgeTipo = ETIQUETA_TIPO[f.sourceType] || 'DOC';
              return (
                <li
                  key={f.id}
                  onClick={() => setSeleccionadoId(f.id)}
                  className={`flex cursor-pointer items-center gap-2 rounded-[10px] border px-2 py-2 transition-colors ${
                    sel
                      ? 'border-accent/40 bg-[#FDF2F1]'
                      : 'border-line bg-paper hover:border-ink/35'
                  }`}
                >
                  <input
                    type="checkbox"
                    aria-label={`Activa en prescripción: ${f.title}`}
                    checked={Boolean(f.reviewStatus === 'published' && f.isActiveInPrescription)}
                    disabled={f.reviewStatus !== 'published' || guardando}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      cambiarEstadoEstudio(f.id, { isActiveInPrescription: e.target.checked })
                    }
                    className="h-3.5 w-3.5 shrink-0 rounded-sm border-line accent-[#45624A] disabled:opacity-40"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-ink">
                      <span className="font-semibold text-muted">{badgeTipo} · </span>
                      {f.title}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-[6px] px-1.5 py-0.5 text-[10px] font-semibold ${
                      f.reviewStatus === 'published'
                        ? f.isActiveInPrescription
                          ? 'bg-[#EEF3EE] text-[#334B37]'
                          : 'bg-[#E6E3D8] text-ink'
                        : 'bg-[#FDF2F1] text-accent'
                    }`}
                  >
                    {f.reviewStatus === 'published'
                      ? f.isActiveInPrescription
                        ? 'Activa'
                        : 'Pausada'
                      : 'Borrador IA'}
                  </span>
                </li>
              );
            })}
            {!cargando && fuentesSidebar.length === 0 ? (
              <li className="py-4 text-center text-xs text-muted">
                Sube tu primer PDF, Markdown o enlace para construir la memoria agéntica.
              </li>
            ) : null}
          </ul>

          <div className="flex items-center gap-1.5 border-t border-line pt-2.5">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-olive" aria-hidden="true" />
            <p className="text-[11px] font-semibold text-muted">
              Alimentando: Copiloto IA · Generador · RAG
            </p>
          </div>
        </aside>

        {/* COLUMNA 2 — CENTRO (44%): Curaduría + Chat con la Memoria */}
        <div className="flex min-w-0 flex-col gap-3">
          <div
            role="tablist"
            aria-label="Modo del área de trabajo"
            className="grid grid-cols-2 gap-1 rounded-[10px] border border-line bg-surface p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={modoCentro === 'cards'}
              onClick={() => setModoCentro('cards')}
              className={`rounded-[6px] px-3 py-2 text-center text-xs font-semibold transition-colors ${
                modoCentro === 'cards' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              }`}
            >
              Mini Cards de Curaduría
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modoCentro === 'chat'}
              onClick={() => setModoCentro('chat')}
              className={`rounded-[6px] px-3 py-2 text-center text-xs font-semibold transition-colors ${
                modoCentro === 'chat' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              }`}
            >
              Chat con la Memoria (NotebookLM)
            </button>
          </div>

          {modoCentro === 'chat' ? (
            <div className="flex h-[580px] flex-col rounded-xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                <div>
                  <h3 className="sem-serif text-lg text-ink">Cuaderno Agéntico SEM</h3>
                  <p className="text-xs text-muted">
                    Consultando {conteos.activeInPrescription} fuentes activas con citas verificadas
                  </p>
                </div>
                <span className="rounded-[6px] bg-[#EEF3EE] px-2 py-0.5 text-[11px] font-semibold text-[#334B37]">
                  RAG Activo
                </span>
              </div>

              <div className="my-3 flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
                {mensajesChat.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'max-w-[88%] self-end border-line bg-paper text-ink'
                        : 'border-line bg-paper text-ink'
                    }`}
                  >
                    <MarkdownRespuesta contenido={m.text} />
                    {Array.isArray(m.sources) && m.sources.length > 0 ? (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line pt-2">
                        <span className="text-[11px] font-semibold text-muted">
                          Fuentes citadas:
                        </span>
                        {m.sources.map((src, i) => (
                          <button
                            key={`${src.id}-${i}`}
                            type="button"
                            onClick={() => seleccionarFuentePorCita(src)}
                            className="rounded-[6px] border border-line bg-surface px-2 py-0.5 text-[11px] font-semibold text-ink hover:border-accent"
                          >
                            [{i + 1}] {src.title}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = preguntaChat;
                  setPreguntaChat('');
                  consultarMemoria(q);
                }}
                className="flex items-center gap-2 border-t border-line pt-3"
              >
                <input
                  type="text"
                  value={preguntaChat}
                  onChange={(e) => setPreguntaChat(e.target.value)}
                  placeholder={`Pregunta a tus ${conteos.activeInPrescription} fuentes activas sobre dosificación, RIR o contraindicaciones...`}
                  className="min-w-0 flex-1 rounded-[10px] border border-line bg-paper px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={enviandoChat || !preguntaChat.trim()}
                  className="shrink-0 rounded-[10px] bg-accent px-3.5 py-2 text-xs font-semibold text-paper hover:opacity-95 disabled:opacity-50"
                >
                  {enviandoChat ? '...' : 'Preguntar'}
                </button>
              </form>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Pestañas de estado + chips de tema */}
              <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3">
                <div role="tablist" aria-label="Estado de curaduría" className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'pending', label: `Pendientes (${conteos.pending})` },
                    { id: 'published', label: `Publicados (${conteos.published})` },
                    { id: 'discarded', label: `Descartados (${conteos.discarded})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={tabEstado === tab.id}
                      onClick={() => setTabEstado(tab.id)}
                      className={`rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        tabEstado === tab.id
                          ? 'bg-ink text-paper'
                          : 'border border-line bg-paper text-muted hover:text-ink'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div
                  role="group"
                  aria-label="Filtrar por tema"
                  className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2"
                >
                  {TEMAS.map((tema) => (
                    <button
                      key={tema}
                      type="button"
                      aria-pressed={temaActivo === tema}
                      onClick={() => setTemaActivo(tema)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                        temaActivo === tema
                          ? 'bg-ink text-paper'
                          : 'border border-line bg-paper text-ink hover:bg-[#E6E3D8]'
                      }`}
                    >
                      {tema === 'all' ? 'Todos' : tema}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cuadrícula 2 columnas de MINI CARDS */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {cargando ? (
                  <div className="col-span-full rounded-xl border border-line bg-surface p-6 text-xs text-muted">
                    Cargando memoria agéntica...
                  </div>
                ) : estudiosFiltrados.length === 0 ? (
                  <div className="col-span-full rounded-xl border border-line bg-surface p-8 text-center">
                    <p className="sem-serif text-lg text-ink">No hay fuentes en esta pestaña</p>
                    <p className="mt-1 text-xs text-muted">
                      Usa «+ Añadir fuente» para subir un PDF, Markdown, PPTX o enlace, o sincroniza PubMed.
                    </p>
                  </div>
                ) : (
                  estudiosFiltrados.map((study) => {
                    const esSeleccionado = activo?.id === study.id;
                    const tags = [
                      ...(study.pathologyTags || []),
                      ...(study.muscleGroups || []),
                    ].slice(0, 2);
                    const conclusion =
                      study.structured?.keyFindings?.[0] ||
                      study.structured?.prescriptionNotes ||
                      study.summaryMarkdown?.slice(0, 120);

                    return (
                      <article
                        key={study.id}
                        onClick={() => setSeleccionadoId(study.id)}
                        className={`flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl bg-surface p-3.5 transition-colors ${
                          esSeleccionado
                            ? 'border-2 border-accent'
                            : 'border border-line hover:border-ink/40'
                        }`}
                      >
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-[6px] border border-line bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-ink">
                              {ETIQUETA_TIPO[study.sourceType] || 'DOC'} ·{' '}
                              {study.journal || study.sourceApi}
                            </span>
                            <span
                              className={`shrink-0 rounded-[6px] px-2 py-0.5 text-[10px] font-semibold ${
                                study.reviewStatus === 'published'
                                  ? 'bg-[#EEF3EE] text-[#334B37]'
                                  : study.reviewStatus === 'discarded'
                                    ? 'bg-paper text-muted'
                                    : 'bg-[#FDF2F1] text-accent'
                              }`}
                            >
                              {study.reviewStatus === 'published'
                                ? 'Publicada'
                                : study.reviewStatus === 'discarded'
                                  ? 'Descartada'
                                  : 'Borrador IA'}
                            </span>
                          </div>

                          <h3 className="sem-serif line-clamp-2 text-[17px] leading-snug text-ink">
                            {study.title}
                          </h3>

                          {tags.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-[6px] border border-line bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-muted"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          ) : null}

                          <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                            {conclusion}
                          </p>
                        </div>

                        <footer className="flex items-center justify-between gap-2 border-t border-line pt-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSeleccionadoId(study.id);
                            }}
                            className="text-[11px] font-semibold text-ink underline underline-offset-4 hover:text-accent"
                          >
                            Ver ficha
                          </button>
                          {study.reviewStatus !== 'published' ? (
                            <button
                              type="button"
                              disabled={guardando}
                              onClick={(e) => {
                                e.stopPropagation();
                                cambiarEstadoEstudio(study.id, {
                                  reviewStatus: 'published',
                                  isActiveInPrescription: true,
                                });
                              }}
                              className="rounded-[6px] border border-olive/30 bg-[#EEF3EE] px-2.5 py-1 text-[11px] font-semibold text-[#334B37] hover:opacity-90"
                            >
                              Publicar
                            </button>
                          ) : null}
                        </footer>
                      </article>
                    );
                  })
                )}
              </div>

              {/* Mini-bloque inferior: Chat con la Memoria · Vista rápida */}
              <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink">
                    Chat con la Memoria · Vista rápida
                  </span>
                  <button
                    type="button"
                    onClick={() => setModoCentro('chat')}
                    className="text-[11px] font-semibold text-accent underline-offset-4 hover:underline"
                  >
                    Abrir chat completo
                  </button>
                </div>

                {ultimaRespuestaAi ? (
                  <div className="rounded-[6px] border border-line bg-paper px-2.5 py-2 text-xs text-ink">
                    <div className="line-clamp-4">
                      <MarkdownRespuesta contenido={ultimaRespuestaAi.text} />
                    </div>
                    {Array.isArray(ultimaRespuestaAi.sources) &&
                    ultimaRespuestaAi.sources.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {ultimaRespuestaAi.sources.slice(0, 3).map((src, idx) => (
                          <button
                            key={`${src.id}-${idx}`}
                            type="button"
                            onClick={() => seleccionarFuentePorCita(src)}
                            className="rounded-[6px] bg-[#EEF3EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#334B37] hover:opacity-85"
                          >
                            [{idx + 1}] {src.title}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = preguntaRapida;
                    setPreguntaRapida('');
                    consultarMemoria(q);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={preguntaRapida}
                    onChange={(e) => setPreguntaRapida(e.target.value)}
                    placeholder={`Pregunta a tus ${conteos.activeInPrescription} fuentes activas cómo prescribir...`}
                    aria-label="Pregunta rápida a tus fuentes activas"
                    className="min-w-0 flex-1 rounded-[10px] border border-line bg-paper px-3 py-1.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={enviandoChat || !preguntaRapida.trim()}
                    className="shrink-0 rounded-[10px] bg-accent px-3 py-1.5 text-[11px] font-semibold text-paper hover:opacity-95 disabled:opacity-50"
                  >
                    {enviandoChat ? '...' : 'Consultar'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* COLUMNA 3 — DERECHA (30%): Estudio y Vista Previa de Publicación */}
        <aside
          aria-label="Estudio y Vista Previa de Publicación"
          className="flex min-w-0 flex-col gap-3.5 rounded-xl border border-line bg-surface p-4 lg:sticky lg:top-6"
        >
          <header className="border-b border-line pb-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
              CÓMO LO USA LA IA AL PRESCRIBIR
            </span>
          </header>

          {activo ? (
            <div className="flex flex-col gap-3.5">
              {editando ? (
                <div className="flex flex-col gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-muted" htmlFor="edit-study-title">
                      Título editorial
                    </label>
                    <input
                      id="edit-study-title"
                      type="text"
                      value={tituloEdit}
                      onChange={(e) => setTituloEdit(e.target.value)}
                      className="mt-1 w-full rounded-[8px] border border-line bg-paper px-3 py-2 text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-muted" htmlFor="edit-study-notes">
                      Aplicación práctica en prescripción
                    </label>
                    <textarea
                      id="edit-study-notes"
                      rows={5}
                      value={notasEdit}
                      onChange={(e) => setNotasEdit(e.target.value)}
                      className="mt-1 w-full rounded-[8px] border border-line bg-paper p-3 text-xs text-ink"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={guardando}
                      onClick={guardarEdicion}
                      className="rounded-[8px] bg-ink px-3 py-1.5 text-xs font-semibold text-paper"
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditando(false)}
                      className="rounded-[8px] border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-3 rounded-xl border border-line bg-paper p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-[6px] border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink">
                        {ETIQUETA_TIPO[activo.sourceType] || 'DOC'} ·{' '}
                        {activo.journal || activo.sourceApi}
                      </span>
                      <span className="text-[11px] font-semibold text-muted tabular-nums">
                        {formatearFechaCorta(activo.publishedAt || activo.updatedAt)}
                      </span>
                    </div>

                    <h3 className="sem-serif text-[21px] leading-snug text-ink">{activo.title}</h3>

                    <div className="flex flex-col gap-1.5 border-t border-line pt-2.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        Hallazgos clave extraídos por IA
                      </span>
                      <ul className="flex flex-col gap-1.5 text-xs text-ink">
                        {(
                          activo.structured?.keyFindings || [
                            'Evidencia sintetizada para prescripción segura.',
                          ]
                        ).map((f, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-olive"
                              aria-hidden="true"
                            />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex flex-col gap-1 border-t border-line pt-2.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                        Aplicación práctica en prescripción
                      </span>
                      <p className="text-xs leading-relaxed text-ink">
                        {activo.structured?.prescriptionNotes ||
                          'Respaldo científico informativo para el entrenador.'}
                      </p>
                    </div>

                    {[...(activo.pathologyTags || []), ...(activo.muscleGroups || [])].length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
                        {[...(activo.pathologyTags || []), ...(activo.muscleGroups || [])].map(
                          (tag) => (
                            <span
                              key={tag}
                              className="rounded-[6px] border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted"
                            >
                              {tag}
                            </span>
                          ),
                        )}
                      </div>
                    ) : null}

                    {activo.fileName || activo.citationUrl ? (
                      <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
                        <span className="truncate text-[11px] text-muted">
                          {activo.fileName || activo.externalRef}
                        </span>
                        {activo.citationUrl ? (
                          <a
                            href={activo.citationUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 text-[11px] font-semibold text-accent underline-offset-4 hover:underline"
                          >
                            Ver original ↗
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {activo.reviewStatus === 'published' ? (
                    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-line bg-paper px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-ink">
                        Activa en prescripción (Copiloto + Generador + RAG)
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(activo.isActiveInPrescription)}
                        disabled={guardando}
                        onChange={(e) =>
                          cambiarEstadoEstudio(activo.id, {
                            isActiveInPrescription: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded border-line accent-[#45624A]"
                      />
                    </label>
                  ) : null}

                  <div className="flex flex-col gap-2">
                    {activo.reviewStatus !== 'published' ? (
                      <button
                        type="button"
                        disabled={guardando}
                        onClick={() =>
                          cambiarEstadoEstudio(activo.id, {
                            reviewStatus: 'published',
                            isActiveInPrescription: true,
                          })
                        }
                        className="w-full rounded-[10px] bg-olive px-4 py-2.5 text-xs font-semibold text-paper hover:opacity-95 disabled:opacity-60"
                      >
                        Aprobar y publicar en memoria
                      </button>
                    ) : null}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setEditando(true)}
                        className="flex-1 rounded-[10px] border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink hover:bg-[#E6E3D8]"
                      >
                        Editar ficha
                      </button>
                      {activo.reviewStatus !== 'discarded' ? (
                        <button
                          type="button"
                          disabled={guardando}
                          onClick={() =>
                            cambiarEstadoEstudio(activo.id, {
                              reviewStatus: 'discarded',
                              isActiveInPrescription: false,
                            })
                          }
                          className="rounded-[10px] px-3 py-2 text-xs font-semibold text-accent hover:underline"
                        >
                          Descartar
                        </button>
                      ) : null}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted">
              Selecciona una fuente para ver cómo la usará el motor de prescripción.
            </p>
          )}
        </aside>
      </section>

      {/* Modal "+ Añadir fuente" */}
      <ModalAccesible
        abierto={modalFuenteAbierto}
        onCerrar={() => setModalFuenteAbierto(false)}
        titulo="Añadir fuente a la Memoria Agéntica"
        pie={
          <>
            <Boton variante="secundario" onClick={() => setModalFuenteAbierto(false)}>
              Cancelar
            </Boton>
            <Boton
              variante="primario"
              disabled={
                subiendoFuente ||
                (tabSubida === 'archivo' && !archivoSel) ||
                (tabSubida === 'enlace' && !urlFuente.trim()) ||
                (tabSubida === 'texto' && !textoFuente.trim())
              }
              onClick={manejarSubirFuente}
            >
              {subiendoFuente ? 'Analizando con IA...' : 'Procesar y guardar borrador'}
            </Boton>
          </>
        }
      >
        <form onSubmit={manejarSubirFuente} className="space-y-4">
          {errorSubida ? (
            <p
              role="alert"
              className="rounded-xl border border-accent/40 bg-[#FDF2F1] px-3 py-2 text-xs font-semibold text-accent"
            >
              {errorSubida}
            </p>
          ) : null}

          <div className="inline-flex rounded-[10px] border border-line bg-paper p-1">
            {[
              { id: 'archivo', label: 'Archivo (PDF / MD / PPTX)' },
              { id: 'enlace', label: 'Enlace web' },
              { id: 'texto', label: 'Pegar texto' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTabSubida(t.id)}
                className={`rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tabSubida === t.id ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tabSubida === 'archivo' ? (
            <div className="rounded-xl border border-dashed border-line bg-paper p-5 text-center">
              <label
                htmlFor="upload-source-file"
                className="block cursor-pointer text-xs font-semibold text-ink"
              >
                {archivoSel
                  ? `Archivo seleccionado: ${archivoSel.name}`
                  : 'Selecciona un PDF, Markdown (.md), TXT o Presentación (.pptx)'}
              </label>
              <input
                id="upload-source-file"
                type="file"
                accept=".pdf,.md,.txt,.pptx,.csv,.json"
                onChange={(e) => setArchivoSel(e.target.files?.[0] || null)}
                className="mt-3 block w-full text-xs text-muted"
              />
            </div>
          ) : tabSubida === 'enlace' ? (
            <div>
              <label htmlFor="upload-source-url" className="block text-xs font-semibold text-ink">
                URL del artículo o estudio científico
              </label>
              <input
                id="upload-source-url"
                type="url"
                value={urlFuente}
                onChange={(e) => setUrlFuente(e.target.value)}
                placeholder="https://pubmed.ncbi.nlm.nih.gov/..."
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="upload-source-text" className="block text-xs font-semibold text-ink">
                Contenido técnico, apunte o protocolo Markdown
              </label>
              <textarea
                id="upload-source-text"
                rows={5}
                value={textoFuente}
                onChange={(e) => setTextoFuente(e.target.value)}
                placeholder="Pega aquí las guías biomecánicas, notas de seminario o criterios de progresión..."
                className="mt-1 w-full rounded-xl border border-line bg-paper p-3 text-xs text-ink"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="upload-source-title" className="block text-xs font-semibold text-ink">
                Título (opcional, la IA lo detecta)
              </label>
              <input
                id="upload-source-title"
                type="text"
                value={tituloFuente}
                onChange={(e) => setTituloFuente(e.target.value)}
                placeholder="Ej. Guía de fuerza en tendinopatía"
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label htmlFor="upload-source-tags" className="block text-xs font-semibold text-ink">
                Etiquetas (separadas por coma)
              </label>
              <input
                id="upload-source-tags"
                type="text"
                value={tagsFuente}
                onChange={(e) => setTagsFuente(e.target.value)}
                placeholder="rodilla, hipertrofia, lumbar"
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink"
              />
            </div>
          </div>

          <p className="text-[11px] text-muted">
            Claude extraerá los hallazgos clave y creará un <strong>Borrador IA</strong>. Solo
            alimentará al Copiloto IA, Generador de Mesociclos y RAG cuando la apruebes.
          </p>
        </form>
      </ModalAccesible>
    </div>
  );
}
