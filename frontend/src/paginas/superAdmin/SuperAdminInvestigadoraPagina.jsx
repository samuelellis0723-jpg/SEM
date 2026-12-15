import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import {
  actualizarEstudioInvestigacion,
  listarEstudiosInvestigacion,
  sincronizarEvidenciaCientifica,
} from '../../servicios/tenantServicio.js';

const TEMAS = ['all', 'Rodilla', 'Lumbar', 'Hombro', 'Hipertrofia', 'Fuerza'];

export function SuperAdminInvestigadoraPagina() {
  const { idioma } = useI18n();
  const es = idioma !== 'en';

  const [estudios, setEstudios] = useState([]);
  const [conteos, setConteos] = useState({ pending: 0, published: 0, discarded: 0 });
  const [tabEstado, setTabEstado] = useState('pending');
  const [temaActivo, setTemaActivo] = useState('all');
  const [seleccionadoId, setSeleccionadoId] = useState(null);
  const [editando, setEditando] = useState(false);
  const [tituloEdit, setTituloEdit] = useState('');
  const [notasEdit, setNotasEdit] = useState('');
  const [cargando, setCargando] = useState(true);
  const [sincronizando, setSincronizando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');

  async function cargarEstudios() {
    setCargando(true);
    try {
      const res = await listarEstudiosInvestigacion({
        status: tabEstado,
        topic: temaActivo === 'all' ? undefined : temaActivo,
      });
      const items = res?.dato?.items || [];
      setEstudios(items);
      if (res?.dato?.counts) setConteos(res.dato.counts);
      if (items.length > 0 && !items.some((s) => s.id === seleccionadoId)) {
        setSeleccionadoId(items[0].id);
      }
    } catch {
      setEstudios([]);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarEstudios();
  }, [tabEstado, temaActivo]);

  const activo = useMemo(
    () => estudios.find((s) => s.id === seleccionadoId) || estudios[0] || null,
    [estudios, seleccionadoId],
  );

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
        `Sincronización completada: ${count} estudio(s) científico(s) ingresados como Borrador IA para tu revisión.`,
      );
      setTabEstado('pending');
      await cargarEstudios();
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo sincronizar la evidencia científica.');
    } finally {
      setSincronizando(false);
    }
  }

  async function cambiarEstadoEstudio(studyId, reviewStatus) {
    setGuardando(true);
    try {
      await actualizarEstudioInvestigacion(studyId, { reviewStatus });
      const msg =
        reviewStatus === 'published'
          ? 'Estudio aprobado y publicado en el RAG biomecánico de los entrenadores.'
          : reviewStatus === 'discarded'
            ? 'Estudio descartado (no será visible para entrenadores).'
            : 'Estudio devuelto a pendientes de revisión.';
      setAviso(msg);
      await cargarEstudios();
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo actualizar el estado del estudio.');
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
      setAviso('Texto clínico del estudio actualizado.');
      await cargarEstudios();
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo guardar la edición.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {es ? 'BASE BIOMECÁNICA · CURADURÍA CLÍNICA' : 'BIOMECHANICAL BASE · CLINICAL CURATION'}
          </span>
          <h1 className="sem-serif text-3xl text-ink sm:text-[36px] sm:leading-[44px]">
            {es ? 'IA Investigadora · Evidencia Científica' : 'AI Research · Scientific Evidence'}
          </h1>
          <p className="text-sm text-muted">
            {es
              ? 'Revisa y aprueba los nuevos hallazgos antes de publicarlos al RAG de los entrenadores'
              : 'Review and approve new findings before publishing to trainers RAG'}
          </p>
        </div>

        <button
          type="button"
          disabled={sincronizando}
          onClick={sincronizarAhora}
          className="inline-flex items-center gap-2 rounded-[10px] bg-accent px-5 py-2.5 text-sm font-semibold text-paper transition-opacity hover:opacity-95 disabled:opacity-60"
        >
          <span aria-hidden="true">↻</span>
          <span>
            {sincronizando
              ? 'Sincronizando...'
              : es
                ? 'Sincronizar nuevos estudios (IA)'
                : 'Sync new studies (AI)'}
          </span>
        </button>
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

      {/* Pestañas de estado + chips de tema */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Estado de revisión"
          className="inline-flex rounded-[10px] border border-line bg-surface p-1"
        >
          {[
            { id: 'pending', label: `Pendientes de revisión (${conteos.pending})` },
            { id: 'published', label: `Publicados (${conteos.published})` },
            { id: 'discarded', label: `Descartados (${conteos.discarded})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={tabEstado === tab.id}
              onClick={() => setTabEstado(tab.id)}
              className={`rounded-[6px] px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tabEstado === tab.id ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TEMAS.map((tema) => (
            <button
              key={tema}
              type="button"
              aria-pressed={temaActivo === tema}
              onClick={() => setTemaActivo(tema)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                temaActivo === tema
                  ? 'bg-ink text-paper'
                  : 'border border-line bg-surface text-ink hover:bg-[#E6E3D8]'
              }`}
            >
              {tema === 'all' ? 'Todos' : tema}
            </button>
          ))}
        </div>
      </section>

      {/* 65% Mini Cards Grid + 35% Vista Previa */}
      <section className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,13fr)_minmax(0,7fr)]">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {cargando ? (
            <div className="col-span-full rounded-xl border border-line bg-surface p-6 text-sm text-muted">
              Cargando estudios científicos...
            </div>
          ) : estudios.length === 0 ? (
            <div className="col-span-full rounded-xl border border-line bg-surface p-8 text-center">
              <p className="sem-serif text-lg text-ink">No hay estudios en esta pestaña</p>
              <p className="mt-1 text-xs text-muted">
                Pulsa «Sincronizar nuevos estudios (IA)» para consultar PubMed / Europe PMC y sintetizar nuevos hallazgos.
              </p>
            </div>
          ) : (
            estudios.map((study) => {
              const esSeleccionado = activo?.id === study.id;
              const tags = [...(study.pathologyTags || []), ...(study.muscleGroups || [])].slice(0, 3);
              const year = study.publishedAt ? String(study.publishedAt).slice(0, 4) : '2026';
              const conclusion =
                study.structured?.keyFindings?.[0] ||
                study.structured?.prescriptionNotes ||
                study.summaryMarkdown?.slice(0, 140);

              return (
                <article
                  key={study.id}
                  onClick={() => setSeleccionadoId(study.id)}
                  className={`flex cursor-pointer flex-col justify-between gap-3 rounded-xl bg-surface p-4 transition-colors ${
                    esSeleccionado
                      ? 'border-2 border-accent'
                      : 'border border-line hover:border-ink/40'
                  }`}
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-[6px] px-2 py-0.5 text-[10px] font-semibold ${
                          study.reviewStatus === 'published'
                            ? 'bg-[#EEF3EE] text-olive'
                            : study.reviewStatus === 'discarded'
                              ? 'bg-paper text-muted'
                              : 'bg-[#FDF2F1] text-accent'
                        }`}
                      >
                        {study.reviewStatus === 'published'
                          ? 'Publicado'
                          : study.reviewStatus === 'discarded'
                            ? 'Descartado'
                            : 'Borrador IA'}
                      </span>
                      <span className="truncate text-[11px] font-semibold text-muted tabular-nums">
                        {study.journal || study.sourceApi} · {year}
                      </span>
                    </div>

                    <h2 className="sem-serif line-clamp-2 text-[17px] leading-snug text-ink">
                      {study.title}
                    </h2>

                    {tags.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-[6px] border border-line bg-paper px-2 py-0.5 text-[10px] font-semibold text-muted"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <p className="line-clamp-2 text-xs leading-relaxed text-muted">{conclusion}</p>
                  </div>

                  <footer className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSeleccionadoId(study.id);
                      }}
                      className="text-xs font-semibold text-ink underline underline-offset-4 hover:text-accent"
                    >
                      Vista previa
                    </button>
                    {study.reviewStatus !== 'published' ? (
                      <button
                        type="button"
                        disabled={guardando}
                        onClick={(e) => {
                          e.stopPropagation();
                          cambiarEstadoEstudio(study.id, 'published');
                        }}
                        className="rounded-[6px] border border-olive/30 bg-[#EEF3EE] px-2.5 py-1 text-[11px] font-semibold text-olive hover:opacity-90"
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

        {/* Panel derecho fijo: Cómo se va a publicar */}
        <aside className="rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-6">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">
            CÓMO SE VA A PUBLICAR AL ENTRENADOR
          </span>

          {activo ? (
            <div className="mt-3 flex flex-col gap-4">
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
                      Aplicación práctica (visible al entrenador)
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
                      Guardar cambios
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
                  <div className="rounded-[10px] border border-line bg-paper p-4">
                    <p className="text-[11px] font-semibold text-olive">
                      ✦ Respaldo biomecánico SEM · {activo.journal || activo.sourceApi}
                    </p>
                    <h3 className="sem-serif mt-1.5 text-lg leading-snug text-ink">
                      {activo.title}
                    </h3>

                    <div className="mt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        Hallazgos clave
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink">
                        {(activo.structured?.keyFindings || ['Evidencia sintetizada para prescripción segura.']).map(
                          (f, idx) => (
                            <li key={idx}>{f}</li>
                          ),
                        )}
                      </ul>
                    </div>

                    <div className="mt-3 border-t border-line pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        Aplicación clínica para el entrenador
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-ink">
                        {activo.structured?.prescriptionNotes ||
                          'Respaldo científico informativo para el entrenador.'}
                      </p>
                    </div>

                    {activo.citationUrl ? (
                      <a
                        href={activo.citationUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-block text-[11px] font-semibold text-accent underline"
                      >
                        Ver fuente original ({activo.externalRef}) ↗
                      </a>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-2">
                    {activo.reviewStatus !== 'published' ? (
                      <button
                        type="button"
                        disabled={guardando}
                        onClick={() => cambiarEstadoEstudio(activo.id, 'published')}
                        className="w-full rounded-[10px] bg-olive px-4 py-2.5 text-xs font-semibold text-paper hover:opacity-95 disabled:opacity-60"
                      >
                        Aprobar y publicar ahora
                      </button>
                    ) : null}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setEditando(true)}
                        className="flex-1 rounded-[10px] border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink hover:bg-[#E6E3D8]"
                      >
                        Editar texto
                      </button>
                      {activo.reviewStatus !== 'discarded' ? (
                        <button
                          type="button"
                          disabled={guardando}
                          onClick={() => cambiarEstadoEstudio(activo.id, 'discarded')}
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
            <p className="mt-2 text-xs text-muted">
              Selecciona una mini card de la izquierda para inspeccionar cómo se publicará al entrenador.
            </p>
          )}
        </aside>
      </section>
    </div>
  );
}
