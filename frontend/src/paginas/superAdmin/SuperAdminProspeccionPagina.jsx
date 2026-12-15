import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import {
  actualizarProspectoIa,
  descubrirProspectosIa,
  listarProspectosIa,
} from '../../servicios/tenantServicio.js';

const ETAPAS = {
  discovered: { label: 'Descubierto', tone: 'bg-[#FDF2F1] text-accent border-accent/30' },
  contacted: { label: 'Contactado', tone: 'bg-paper text-ink border-line' },
  demo: { label: 'Demo', tone: 'bg-[#EEF3EE] text-olive border-olive/30' },
  converted: { label: 'Convertido', tone: 'bg-olive text-paper border-olive' },
  discarded: { label: 'Descartado', tone: 'bg-paper text-muted border-line' },
};

export function SuperAdminProspeccionPagina() {
  const { idioma } = useI18n();
  const es = idioma !== 'en';

  const [prospectos, setProspectos] = useState([]);
  const [conteos, setConteos] = useState({ discovered: 0, contacted: 0, demo: 0, converted: 0 });
  const [filtroTipo, setFiltroTipo] = useState('all');
  const [filtroCiudad, setFiltroCiudad] = useState('all');
  const [filtroEtapa, setFiltroEtapa] = useState('all');
  const [busqueda, setBusqueda] = useState('');
  const [seleccionadoId, setSeleccionadoId] = useState(null);
  const [borradorEditable, setBorradorEditable] = useState('');
  const [cargando, setCargando] = useState(true);
  const [buscandoIa, setBuscandoIa] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');

  async function cargarProspectos() {
    setCargando(true);
    try {
      const res = await listarProspectosIa({
        type: filtroTipo,
        city: filtroCiudad,
        stage: filtroEtapa,
        search: busqueda || undefined,
      });
      const items = res?.dato?.items || [];
      setProspectos(items);
      if (res?.dato?.counts) setConteos(res.dato.counts);
      if (items.length > 0 && !items.some((p) => p.id === seleccionadoId)) {
        setSeleccionadoId(items[0].id);
        setBorradorEditable(items[0].aiDraftMessage || '');
      }
    } catch {
      setProspectos([]);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarProspectos();
  }, [filtroTipo, filtroCiudad, filtroEtapa]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return prospectos;
    return prospectos.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.city || '').toLowerCase().includes(q) ||
        (p.contactEmail || '').toLowerCase().includes(q),
    );
  }, [prospectos, busqueda]);

  const activo = useMemo(
    () => filtrados.find((p) => p.id === seleccionadoId) || filtrados[0] || null,
    [filtrados, seleccionadoId],
  );

  useEffect(() => {
    if (activo) {
      setBorradorEditable(activo.aiDraftMessage || '');
    }
  }, [activo?.id]);

  const tasaRespuesta = useMemo(() => {
    const totalIntentos = conteos.contacted + conteos.demo + conteos.converted;
    if (totalIntentos === 0) return 0;
    return Math.round(((conteos.demo + conteos.converted) / totalIntentos) * 100);
  }, [conteos]);

  async function buscarNuevosConIa() {
    setBuscandoIa(true);
    setAviso('');
    try {
      const res = await descubrirProspectosIa({
        prospectType: filtroTipo,
        city: filtroCiudad === 'all' ? 'San José' : filtroCiudad,
        country: 'Costa Rica',
        count: 3,
      });
      const nuevos = res?.dato?.items || [];
      setAviso(
        es
          ? `Prospección IA completada (${res?.dato?.provider || 'IA'}): ${nuevos.length} prospectos nuevos guardados.`
          : `AI Prospecting completed: ${nuevos.length} new leads saved.`,
      );
      await cargarProspectos();
      if (nuevos[0]) {
        setSeleccionadoId(nuevos[0].id);
        setBorradorEditable(nuevos[0].aiDraftMessage || '');
      }
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo ejecutar la Prospección IA.');
    } finally {
      setBuscandoIa(false);
    }
  }

  async function actualizarEstadoOBorrador(nuevaEtapa) {
    if (!activo) return;
    setGuardando(true);
    try {
      const res = await actualizarProspectoIa(activo.id, {
        ...(nuevaEtapa ? { stage: nuevaEtapa } : {}),
        aiDraftMessage: borradorEditable,
      });
      const actualizado = res?.dato;
      if (actualizado) {
        setProspectos((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
      }
      setAviso(
        nuevaEtapa
          ? `Prospecto marcado como "${ETAPAS[nuevaEtapa]?.label || nuevaEtapa}".`
          : 'Borrador comercial guardado.',
      );
      await cargarProspectos();
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo actualizar el prospecto.');
    } finally {
      setGuardando(false);
    }
  }

  async function copiarWhatsapp() {
    try {
      await navigator.clipboard?.writeText(borradorEditable);
    } catch {
      // ignore clipboard fallback
    }
    setAviso('Mensaje comercial copiado al portapapeles para WhatsApp.');
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {es ? 'BUSCADOR INTELIGENTE DE CLIENTES' : 'INTELLIGENT LEAD DISCOVERY'}
          </span>
          <h1 className="sem-serif text-3xl text-ink sm:text-[36px] sm:leading-[44px]">
            {es ? 'Prospección IA · Nuevos Clientes' : 'AI Prospecting · New Leads'}
          </h1>
          <p className="text-sm text-muted">
            {es
              ? 'Descubre gimnasios B2B y coaches independientes ideales para ofrecer SEM'
              : 'Discover ideal B2B gyms and independent coaches for SEM'}
          </p>
        </div>

        <button
          type="button"
          disabled={buscandoIa}
          onClick={buscarNuevosConIa}
          className="inline-flex items-center gap-2 rounded-[10px] bg-accent px-5 py-2.5 text-sm font-semibold text-paper transition-opacity hover:opacity-95 disabled:opacity-60"
        >
          <span aria-hidden="true">✦</span>
          <span>
            {buscandoIa
              ? es
                ? 'Buscando prospectos...'
                : 'Searching leads...'
              : es
                ? 'Buscar nuevos prospectos con IA'
                : 'Find new prospects with AI'}
          </span>
        </button>
      </header>

      {aviso ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-olive/30 bg-[#EEF3EE] px-4 py-2.5 text-sm text-[#334B37]"
        >
          <span>{aviso}</span>
          <button
            type="button"
            onClick={() => setAviso('')}
            aria-label="Cerrar aviso"
            className="text-xs font-semibold"
          >
            ✕
          </button>
        </div>
      ) : null}

      {/* 4 Contadores */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="flex items-baseline justify-between rounded-xl border border-line bg-surface px-4 py-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            LEADS NUEVOS
          </span>
          <span className="sem-serif text-[22px] text-ink tabular-nums">{conteos.discovered}</span>
        </div>
        <div className="flex items-baseline justify-between rounded-xl border border-line bg-surface px-4 py-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            CONTACTADOS
          </span>
          <span className="sem-serif text-[22px] text-ink tabular-nums">{conteos.contacted}</span>
        </div>
        <div className="flex items-baseline justify-between rounded-xl border border-line bg-surface px-4 py-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            DEMOS AGENDADAS
          </span>
          <span className="sem-serif text-[22px] text-olive tabular-nums">{conteos.demo}</span>
        </div>
        <div className="flex items-baseline justify-between rounded-xl border border-line bg-surface px-4 py-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            TASA DE RESPUESTA
          </span>
          <span className="sem-serif text-[22px] text-olive tabular-nums">{tasaRespuesta}%</span>
        </div>
      </section>

      {/* Barra de filtros */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3.5">
        <div role="group" aria-label="Tipo de prospecto" className="inline-flex rounded-[10px] border border-line bg-paper p-1">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'gym_b2b', label: 'Gimnasios B2B' },
            { id: 'independent_coach', label: 'Coaches Independientes' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={filtroTipo === opt.id}
              onClick={() => setFiltroTipo(opt.id)}
              className={`rounded-[6px] px-3 py-1 text-xs font-semibold transition-colors ${
                filtroTipo === opt.id ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar por ciudad"
            value={filtroCiudad}
            onChange={(e) => setFiltroCiudad(e.target.value)}
            className="rounded-[10px] border border-line bg-paper px-3 py-1.5 text-xs text-ink"
          >
            <option value="all">Todas las ciudades</option>
            <option value="San José">San José, CR</option>
            <option value="Heredia">Heredia, CR</option>
            <option value="Escazú">Escazú, CR</option>
            <option value="Alajuela">Alajuela, CR</option>
            <option value="Cartago">Cartago, CR</option>
          </select>

          <select
            aria-label="Filtrar por etapa"
            value={filtroEtapa}
            onChange={(e) => setFiltroEtapa(e.target.value)}
            className="rounded-[10px] border border-line bg-paper px-3 py-1.5 text-xs text-ink"
          >
            <option value="all">Todas las etapas</option>
            <option value="discovered">Descubiertos</option>
            <option value="contacted">Contactados</option>
            <option value="demo">Demo</option>
            <option value="converted">Convertidos</option>
          </select>

          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar gimnasio o coach..."
            className="min-w-[200px] rounded-[10px] border border-line bg-paper px-3 py-1.5 text-xs text-ink placeholder:text-muted"
          />
        </div>
      </section>

      {/* Layout 2 columnas 60% / 40% */}
      <section className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-3">
          {cargando ? (
            <div className="rounded-xl border border-line bg-surface p-6 text-sm text-muted">
              Cargando prospectos...
            </div>
          ) : filtrados.length === 0 ? (
            <div className="rounded-xl border border-line bg-surface p-8 text-center">
              <p className="sem-serif text-lg text-ink">Aún no hay prospectos en esta vista</p>
              <p className="mt-1 text-xs text-muted">
                Pulsa «Buscar nuevos prospectos con IA» para que el agente descubra gimnasios y coaches con borrador comercial listo.
              </p>
            </div>
          ) : (
            filtrados.map((p) => {
              const esActivo = activo?.id === p.id;
              const etapaInfo = ETAPAS[p.stage] || ETAPAS.discovered;
              return (
                <article
                  key={p.id}
                  onClick={() => setSeleccionadoId(p.id)}
                  className={`cursor-pointer rounded-xl bg-surface p-5 transition-colors ${
                    esActivo
                      ? 'border-2 border-accent'
                      : 'border border-line hover:border-ink/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-[6px] border px-2 py-0.5 text-[11px] font-semibold ${
                            p.prospectType === 'independent_coach'
                              ? 'border-accent/25 bg-[#FDF2F1] text-accent'
                              : 'border-line bg-paper text-ink'
                          }`}
                        >
                          {p.prospectType === 'independent_coach' ? 'Independiente' : 'Gimnasio B2B'}
                        </span>
                        <span className="rounded-[6px] border border-olive/30 bg-[#EEF3EE] px-2 py-0.5 text-[11px] font-semibold text-olive tabular-nums">
                          {p.matchScore}% match
                        </span>
                      </div>
                      <h2 className="sem-serif text-lg text-ink">
                        {p.name} · {p.city}
                      </h2>
                    </div>

                    <span
                      className={`shrink-0 rounded-[6px] border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${etapaInfo.tone}`}
                    >
                      {etapaInfo.label}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs text-muted">
                    <span className="tabular-nums">
                      ~{p.estimatedClients} clientes · {p.estimatedTrainers} entrenador(es)
                    </span>
                    <div className="flex items-center gap-2">
                      {p.contactWhatsapp ? <span>WhatsApp</span> : null}
                      {p.instagramHandle ? <span>{p.instagramHandle}</span> : null}
                      {p.contactEmail ? <span>Email</span> : null}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Panel derecho: Contacto asistido por IA */}
        <aside className="rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-6">
          {activo ? (
            <div className="flex flex-col gap-4">
              <div className="border-b border-line pb-3">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">
                  CONTACTO ASISTIDO POR IA
                </span>
                <h2 className="sem-serif mt-1 text-xl text-ink">{activo.name}</h2>
                <p className="text-xs text-muted">
                  {activo.city}, {activo.country} · {activo.matchScore}% compatibilidad
                </p>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-muted">
                  {activo.contactEmail ? <span>✉ {activo.contactEmail}</span> : null}
                  {activo.contactWhatsapp ? <span>✆ {activo.contactWhatsapp}</span> : null}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  ¿Por qué la IA lo recomienda?
                </p>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-ink">
                  {(activo.aiReasons || []).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>

              <div>
                <label
                  htmlFor="prospect-draft"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted"
                >
                  Borrador de mensaje comercial (editable)
                </label>
                <textarea
                  id="prospect-draft"
                  rows={6}
                  value={borradorEditable}
                  onChange={(e) => setBorradorEditable(e.target.value)}
                  className="mt-1.5 w-full rounded-[10px] border border-line bg-paper p-3 text-xs leading-relaxed text-ink"
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={copiarWhatsapp}
                    className="rounded-[10px] bg-accent px-3 py-2 text-xs font-semibold text-paper hover:opacity-95"
                  >
                    Copiar para WhatsApp
                  </button>
                  <a
                    href={
                      activo.contactEmail
                        ? `mailto:${activo.contactEmail}?subject=${encodeURIComponent('SEM · Plataforma biomecánica')}&body=${encodeURIComponent(borradorEditable)}`
                        : '#correo'
                    }
                    className="inline-flex items-center justify-center rounded-[10px] border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink hover:bg-[#E6E3D8]"
                  >
                    Enviar correo
                  </a>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={guardando}
                    onClick={() => actualizarEstadoOBorrador('contacted')}
                    className="rounded-[8px] border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-ink hover:bg-paper"
                  >
                    Contactado
                  </button>
                  <button
                    type="button"
                    disabled={guardando}
                    onClick={() => actualizarEstadoOBorrador('demo')}
                    className="rounded-[8px] border border-olive/30 bg-[#EEF3EE] px-2.5 py-1.5 text-[11px] font-semibold text-olive"
                  >
                    Agendar Demo
                  </button>
                  <button
                    type="button"
                    disabled={guardando}
                    onClick={() => actualizarEstadoOBorrador('converted')}
                    className="rounded-[8px] bg-olive px-2.5 py-1.5 text-[11px] font-semibold text-paper"
                  >
                    Convertido
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted">
              Selecciona un prospecto para ver el análisis de IA y editar el mensaje comercial.
            </p>
          )}
        </aside>
      </section>
    </div>
  );
}
