import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { TarjetaMaquinaBuzon } from '../../componentes/empresa/TarjetaMaquinaBuzon.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  actualizarEstadoReporteMaquina,
  listarFeedbackEmpresa,
  listarReportesMaquinas,
} from '../../servicios/operacionServicio.js';
import { reportarMaquinaCliente } from '../../servicios/rutinasServicio.js';

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ESTADO_DESDE_BACKEND = {
  reported: 'reportada',
  in_repair: 'en_reparacion',
  operational: 'reparada',
};

const ESTADO_A_BACKEND = {
  reportada: 'reported',
  en_reparacion: 'in_repair',
  reparada: 'operational',
};

const ESTADO_DENUNCIA = {
  unread: 'recibida',
  in_protocol: 'en_protocolo',
  closed: 'cerrada',
};

function normalizarSede(branchId, sedes = []) {
  if (!branchId) {
    return sedes.length > 0 ? sedes[0].nombre : '—';
  }
  return sedes.find((sede) => String(sede.id) === String(branchId))?.nombre || '—';
}

function mapearMaquina(raw, sedes) {
  return {
    id: raw.id,
    machineKey: raw.machine_key || raw.machineKey || 'general',
    branchId: raw.branch_id || raw.branchId || null,
    sedeNombre: normalizarSede(raw.branch_id || raw.branchId, sedes),
    nombre: raw.machine_name || raw.machineName || 'Equipo SEM',
    detalle: raw.description || '—',
    confirmaciones: Number(raw.confirmations_count ?? raw.confirmationsCount ?? 0),
    yaConfirmada: false,
    estado: ESTADO_DESDE_BACKEND[raw.status] || 'reportada',
  };
}

function mapearDenuncia(raw, sedes) {
  return {
    id: raw.id,
    fecha: String(raw.createdAt || raw.created_at || '').slice(0, 10) || '—',
    sede: normalizarSede(raw.branchId || raw.branch_id, sedes),
    detalle: raw.message || '—',
    asunto: raw.subject || null,
    estado: ESTADO_DENUNCIA[raw.status] || 'recibida',
  };
}

export function EmpresaBuzonPagina({
  estadoVista = 'success',
  maquinasIniciales,
  comentariosIniciales = [],
  denunciasIniciales,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const contexto = useOutletContext?.() || {};
  const sedesContexto = contexto.sedes;
  const sedes = useMemo(
    () => (Array.isArray(sedesContexto) ? sedesContexto : []),
    [sedesContexto],
  );
  const sedeActivaId = contexto.sedeActivaId;
  const [pestanaActiva, setPestanaActiva] = useState('maquinas');
  const [maquinas, setMaquinas] = useState(maquinasIniciales || []);
  const [denuncias, setDenuncias] = useState(denunciasIniciales || []);
  const [estadoCarga, setEstadoCarga] = useState(
    estadoVista === 'loading' ? 'loading' : 'success',
  );
  const [errorCarga, setErrorCarga] = useState(estadoVista === 'error');

  const cargarBandejas = useCallback(
    async (signal) => {
      const query = ES_UUID_RE.test(String(sedeActivaId || '')) ? { branchId: sedeActivaId } : {};
      setEstadoCarga('loading');
      setErrorCarga(false);
      try {
        const [respMaquinas, respDenuncias] = await Promise.all([
          listarReportesMaquinas(query, { signal }),
          listarFeedbackEmpresa(query, { signal }),
        ]);
        setMaquinas(
          extraerListaRespuesta(respMaquinas, ['reports', 'items']).map((item) =>
            mapearMaquina(item, sedes),
          ),
        );
        setDenuncias(
          extraerListaRespuesta(respDenuncias, ['messages', 'items']).map((item) =>
            mapearDenuncia(item, sedes),
          ),
        );
        setEstadoCarga('success');
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setErrorCarga(true);
        setEstadoCarga('error');
      }
    },
    [sedeActivaId, sedes],
  );

  useEffect(() => {
    if (maquinasIniciales || denunciasIniciales) return undefined;
    const controlador = new AbortController();
    cargarBandejas(controlador.signal);
    return () => controlador.abort();
  }, [cargarBandejas, maquinasIniciales, denunciasIniciales]);

  if (estadoVista === 'loading' || estadoCarga === 'loading') {
    return (
      <section role="status" className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-sm text-muted">{te('comun.cargando')}</p>
      </section>
    );
  }

  if (errorCarga) {
    return (
      <section role="alert" className="rounded-lg border border-clinical-red/40 bg-surface p-8 text-center">
        <h1 className="text-2xl text-ink">{te('comun.errorTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
        <button
          type="button"
          onClick={() => {
            if (alReintentar) {
              alReintentar();
              return;
            }
            cargarBandejas();
          }}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  async function confirmarAveria(id) {
    const maquina = maquinas.find((m) => m.id === id);
    if (!maquina || maquina.yaConfirmada) return;

    setMaquinas((prev) =>
      prev.map((m) =>
        m.id === id ? { ...m, confirmaciones: m.confirmaciones + 1, yaConfirmada: true } : m,
      ),
    );

    try {
      await reportarMaquinaCliente({
        machineKey: maquina.machineKey,
        machineName: maquina.nombre,
        description: maquina.detalle,
        branchId: maquina.branchId,
      });
    } catch {
      setMaquinas((prev) =>
        prev.map((m) => (m.id === id ? { ...m, yaConfirmada: false } : m)),
      );
    }
  }

  async function cambiarEstadoMaquina(id, nuevoEstado) {
    const anterior = maquinas.find((m) => m.id === id);
    if (!anterior || anterior.estado === nuevoEstado) return;

    setMaquinas((prev) =>
      prev.map((m) => (m.id === id ? { ...m, estado: nuevoEstado } : m)),
    );

    try {
      await actualizarEstadoReporteMaquina(id, {
        status: ESTADO_A_BACKEND[nuevoEstado] || 'reported',
      });
    } catch {
      setMaquinas((prev) =>
        prev.map((m) => (m.id === id ? { ...m, estado: anterior.estado } : m)),
      );
    }
  }

  const pestanas = [
    { id: 'maquinas', etiqueta: te('buzon.tabMaquinas') },
    { id: 'comentarios', etiqueta: te('buzon.tabComentarios') },
    { id: 'denuncias', etiqueta: te('buzon.tabDenuncias') },
  ];

  const listaMaquinas = estadoVista === 'empty' ? [] : maquinas;
  const listaDenuncias = estadoVista === 'empty' ? [] : denuncias;

  return (
    <div className="space-y-6">
      <header>
        <p className="sem-meta text-xs font-semibold text-accent">CONVIVENCIA Y SALA</p>
        <h1 className="sem-serif mt-0.5 text-3xl text-ink">{te('buzon.titulo')}</h1>
        <p className="mt-1 text-sm text-muted">{te('buzon.subtitulo')}</p>
      </header>

      <div
        role="tablist"
        aria-label={te('buzon.titulo')}
        className="flex flex-wrap gap-2 border-b border-line pb-3"
      >
        {pestanas.map((tab) => {
          const activa = pestanaActiva === tab.id;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activa}
              aria-controls={`panel-${tab.id}`}
              onClick={() => setPestanaActiva(tab.id)}
              className={`min-h-[44px] cursor-pointer rounded-md border px-4 py-2 text-sm font-medium transition-colors ${
                activa
                  ? 'border-accent bg-accent text-surface'
                  : 'border-line bg-surface text-ink hover:border-ink'
              }`}
            >
              {tab.etiqueta}
            </button>
          );
        })}
      </div>

      {pestanaActiva === 'maquinas' ? (
        <section
          id="panel-maquinas"
          role="tabpanel"
          aria-labelledby="tab-maquinas"
          className="space-y-4"
        >
          {listaMaquinas.length === 0 ? (
            <p role="status" className="rounded-lg border border-line bg-surface p-6 text-sm text-muted">
              {te('buzon.sinItems')}
            </p>
          ) : (
            listaMaquinas.map((maquina) => (
              <TarjetaMaquinaBuzon
                key={maquina.id}
                maquina={maquina}
                alConfirmarAveria={confirmarAveria}
                alCambiarEstado={cambiarEstadoMaquina}
              />
            ))
          )}
        </section>
      ) : null}

      {pestanaActiva === 'comentarios' ? (
        <section
          id="panel-comentarios"
          role="tabpanel"
          aria-labelledby="tab-comentarios"
          className="space-y-4"
        >
          <p className="rounded-md border border-line bg-surface px-4 py-3 text-xs text-muted">
            {te('buzon.notaComentarios')}
          </p>

          {comentariosIniciales.length === 0 ? (
            <p role="status" className="rounded-lg border border-line bg-surface p-6 text-sm text-muted">
              {te('buzon.sinItems')}
            </p>
          ) : (
            comentariosIniciales.map((comentario) => (
              <article
                key={comentario.id}
                className="rounded-lg border border-line bg-surface p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base text-ink">{comentario.autor}</h2>
                  <span className="sem-tabular text-xs text-muted">
                    {comentario.sede} · {comentario.fecha}
                  </span>
                </div>
                <p className="mt-2 text-sm text-muted">{comentario.texto}</p>
              </article>
            ))
          )}
        </section>
      ) : null}

      {pestanaActiva === 'denuncias' ? (
        <section
          id="panel-denuncias"
          role="tabpanel"
          aria-labelledby="tab-denuncias"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-accent/40 bg-accent/5 px-4 py-3">
            <p className="text-xs text-ink">{te('buzon.notaDenuncias')}</p>
            <span className="sem-meta rounded-full border border-accent bg-surface px-3 py-1 text-[11px] font-semibold text-accent">
              {te('buzon.selloSoloGerencia')}
            </span>
          </div>

          {listaDenuncias.length === 0 ? (
            <p role="status" className="rounded-lg border border-line bg-surface p-6 text-sm text-muted">
              {te('buzon.sinItems')}
            </p>
          ) : (
            listaDenuncias.map((denuncia) => (
              <article
                key={denuncia.id}
                className="rounded-lg border border-line bg-surface p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink">
                      {te('buzon.anonimoVerificado')}
                    </span>
                    <span className="text-xs text-muted">
                      {denuncia.sede} · {denuncia.fecha}
                    </span>
                  </div>

                  <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink">
                    {denuncia.estado === 'en_protocolo'
                      ? te('buzon.denunciaEnProtocolo')
                      : denuncia.estado === 'cerrada'
                        ? te('buzon.denunciaCerrada')
                        : te('buzon.denunciaRecibida')}
                  </span>
                </div>

                {denuncia.asunto ? (
                  <p className="mt-3 text-xs font-semibold text-ink">{denuncia.asunto}</p>
                ) : null}
                <p className="mt-3 text-sm text-ink">{denuncia.detalle}</p>
              </article>
            ))
          )}
        </section>
      ) : null}
    </div>
  );
}
