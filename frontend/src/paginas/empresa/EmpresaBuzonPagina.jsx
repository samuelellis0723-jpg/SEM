import { useState } from 'react';
import { TarjetaMaquinaBuzon } from '../../componentes/empresa/TarjetaMaquinaBuzon.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

const MAQUINAS_DEFAULT = [
  {
    id: 'maq-1',
    sedeNombre: 'Sede Central',
    nombre: 'Prensa Inclinada 45° #2',
    detalle: 'Tope izquierdo con vibración al desbloquear carga.',
    confirmaciones: 3,
    yaConfirmada: false,
    estado: 'reportada',
  },
  {
    id: 'maq-2',
    sedeNombre: 'Sede Central',
    nombre: 'Polea Alta Doble #1',
    detalle: 'Cable desgastado en polea superior.',
    confirmaciones: 5,
    yaConfirmada: false,
    estado: 'en_reparacion',
  },
];

const COMENTARIOS_DEFAULT = [
  {
    id: 'com-1',
    fecha: '2026-12-03',
    autor: 'Camila Rojas Méndez',
    sede: 'Sede Central',
    texto: 'Excelente limpieza en vestidores y buena temperatura en el horario de las 6 a. m.',
  },
];

const DENUNCIAS_DEFAULT = [
  {
    id: 'den-1',
    fecha: '2026-12-02',
    sede: 'Sede Central',
    detalle: 'Reporte confidencial sobre conducta inapropiada en zona de peso libre.',
    estado: 'recibida',
  },
];

export function EmpresaBuzonPagina({
  estadoVista = 'success',
  maquinasIniciales = MAQUINAS_DEFAULT,
  comentariosIniciales = COMENTARIOS_DEFAULT,
  denunciasIniciales = DENUNCIAS_DEFAULT,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const [pestanaActiva, setPestanaActiva] = useState('maquinas');
  const [maquinas, setMaquinas] = useState(maquinasIniciales);
  const [denuncias, setDenuncias] = useState(denunciasIniciales);

  if (estadoVista === 'loading') {
    return (
      <section role="status" className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-sm text-muted">{te('comun.cargando')}</p>
      </section>
    );
  }

  if (estadoVista === 'error') {
    return (
      <section role="alert" className="rounded-lg border border-clinical-red/40 bg-surface p-8 text-center">
        <h1 className="text-2xl text-ink">{te('comun.errorTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
        <button
          type="button"
          onClick={() => alReintentar?.()}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  function confirmarAveria(id) {
    setMaquinas((prev) =>
      prev.map((m) =>
        m.id === id && !m.yaConfirmada
          ? { ...m, confirmaciones: m.confirmaciones + 1, yaConfirmada: true }
          : m,
      ),
    );
  }

  function cambiarEstadoMaquina(id, nuevoEstado) {
    setMaquinas((prev) =>
      prev.map((m) => (m.id === id ? { ...m, estado: nuevoEstado } : m)),
    );
  }

  function cambiarEstadoDenuncia(id, nuevoEstado) {
    setDenuncias((prev) =>
      prev.map((d) => (d.id === id ? { ...d, estado: nuevoEstado } : d)),
    );
  }

  const pestanas = [
    { id: 'maquinas', etiqueta: te('buzon.tabMaquinas') },
    { id: 'comentarios', etiqueta: te('buzon.tabComentarios') },
    { id: 'denuncias', etiqueta: te('buzon.tabDenuncias') },
  ];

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
          {estadoVista === 'empty' || maquinas.length === 0 ? (
            <p role="status" className="rounded-lg border border-line bg-surface p-6 text-sm text-muted">
              {te('buzon.sinItems')}
            </p>
          ) : (
            maquinas.map((maquina) => (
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

          {estadoVista === 'empty' || comentariosIniciales.length === 0 ? (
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

          {estadoVista === 'empty' || denuncias.length === 0 ? (
            <p role="status" className="rounded-lg border border-line bg-surface p-6 text-sm text-muted">
              {te('buzon.sinItems')}
            </p>
          ) : (
            denuncias.map((denuncia) => (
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

                  <select
                    aria-label={te('buzon.tabDenuncias')}
                    value={denuncia.estado}
                    onChange={(e) => cambiarEstadoDenuncia(denuncia.id, e.target.value)}
                    className="min-h-[44px] rounded-md border border-line bg-paper px-3 py-2 text-xs text-ink"
                  >
                    <option value="recibida">{te('buzon.denunciaRecibida')}</option>
                    <option value="en_protocolo">{te('buzon.denunciaEnProtocolo')}</option>
                    <option value="cerrada">{te('buzon.denunciaCerrada')}</option>
                  </select>
                </div>
                <p className="mt-3 text-sm text-ink">{denuncia.detalle}</p>
              </article>
            ))
          )}
        </section>
      ) : null}
    </div>
  );
}
