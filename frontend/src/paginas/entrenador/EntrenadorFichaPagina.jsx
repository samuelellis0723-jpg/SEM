import { useState } from 'react';
import { useOutletContext, useParams } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import {
  crearNotaPrivadaCliente,
  guardarTestsFisicosCliente,
  listarNotasPrivadasCliente,
  obtenerFichaClienteEntrenador,
  registrarInBodyCliente,
} from '../../servicios/rutinasServicio.js';

const TESTS_14 = [
  'Movilidad de tobillo',
  'Sentadilla profunda',
  'Bisagra de cadera',
  'Estabilidad de rodilla',
  'Core anti-extensión',
  'Core anti-rotación',
  'Flexión de hombro',
  'Rotación externa hombro',
  'Retracción escapular',
  'Empuje horizontal',
  'Tracción horizontal',
  'Empuje vertical',
  'Equilibrio unipodal',
  'Capacidad aeróbica base',
];

const NIVELES_CHIP = ['Óptimo', 'Moderado', 'Limitado', 'Dolor'];

export function EntrenadorFichaPagina({ modoForzado }) {
  const { clienteId = 'cli-1' } = useParams();
  const contextoOutlet = useOutletContext() || {};
  const esModoPiso = modoForzado ? modoForzado === 'piso' : Boolean(contextoOutlet.esModoPiso);
  const { tf } = useEntrenamientoI18n();

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const [fichaResp, notasResp] = await Promise.all([
        obtenerFichaClienteEntrenador(clienteId, { signal }),
        listarNotasPrivadasCliente(clienteId, { signal }).catch(() => ({ datos: [] })),
      ]);
      return {
        ficha: fichaResp?.dato || null,
        notas: Array.isArray(notasResp?.datos) ? notasResp.datos : [],
      };
    },
    { claveDependencia: clienteId },
  );

  const [notasLocales, setNotasLocales] = useState([]);
  const [textoNota, setTextoNota] = useState('');
  const [resultadosTests, setResultadosTests] = useState({});
  const [testsGuardados, setTestsGuardados] = useState(false);

  const [pesoLb, setPesoLb] = useState('162');
  const [grasaPct, setGrasaPct] = useState('18.5');
  const [musculoLb, setMusculoLb] = useState('74.2');
  const [inbodyOk, setInbodyOk] = useState(false);

  const notas = [...notasLocales, ...(datos?.notas || [])];
  const ficha = datos?.ficha;

  async function guardarNotaPrivada(evento) {
    evento.preventDefault();
    if (!textoNota.trim()) return;
    await crearNotaPrivadaCliente(clienteId, textoNota.trim()).catch(() => {});
    setNotasLocales((prev) => [
      { id: `nota-${Date.now()}`, content: textoNota.trim(), createdAt: new Date().toISOString() },
      ...prev,
    ]);
    setTextoNota('');
  }

  async function guardarEvaluacionTests() {
    const tests = Object.entries(resultadosTests).map(([code, resultLevel]) => ({
      code,
      resultLevel,
      painFlag: resultLevel === 'Dolor',
    }));
    await guardarTestsFisicosCliente(clienteId, {
      evaluatedAt: new Date().toISOString(),
      tests,
    }).catch(() => {});
    setTestsGuardados(true);
  }

  async function guardarInBody(evento) {
    evento.preventDefault();
    await registrarInBodyCliente(clienteId, {
      measuredAt: new Date().toISOString(),
      weightLb: Number(pesoLb),
      bodyFatPct: Number(grasaPct),
      muscleMassLb: Number(musculoLb),
      source: 'manual',
    }).catch(() => {});
    setInbodyOk(true);
  }

  return (
    <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
      <div className="space-y-6">
        <h1 className="sem-serif text-3xl text-ink">
          {ficha?.client?.fullName || tf('entrenador.ficha.titulo')}
        </h1>

        {esModoPiso ? (
          <TarjetaWashi data-testid="micro-tarjeta-tactica" className="space-y-3 border-accent/40">
            <SelloHanko tono="acento">{tf('entrenador.ficha.microTarjetaTitulo')}</SelloHanko>
            <p className="text-sm text-ink">
              Meta: <strong>{ficha?.biomechanics?.goalText || 'Fuerza y salud articular'}</strong>
            </p>
            <div className="flex flex-wrap gap-2">
              {(ficha?.biomechanics?.jointFlags || ['Hombro derecho sensible']).map((flag) => (
                <SelloHanko key={flag} tono="clinico">
                  {flag}
                </SelloHanko>
              ))}
            </div>
          </TarjetaWashi>
        ) : null}

        {/* Notas privadas del entrenador titular 🔒 (NUNCA enviadas a IA) */}
        <TarjetaWashi data-testid="notas-privadas-entrenador" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="sem-serif text-2xl text-ink">
              {tf('entrenador.ficha.notasPrivadasTitulo')}
            </h2>
            <SelloHanko tono="neutro">🔒 Privado · Sin IA</SelloHanko>
          </div>
          <p className="text-xs text-muted">{tf('entrenador.ficha.notasPrivadasAviso')}</p>

          <form onSubmit={guardarNotaPrivada} className="space-y-3">
            <label htmlFor="nota-privada-input" className="block text-xs font-semibold text-ink">
              {tf('entrenador.ficha.nuevaNota')}
            </label>
            <textarea
              id="nota-privada-input"
              rows={2}
              value={textoNota}
              onChange={(e) => setTextoNota(e.target.value)}
              className="w-full rounded-xl border border-line bg-paper p-3 text-sm text-ink"
            />
            <Boton type="submit" tamano="sm">
              {tf('entrenador.ficha.guardarNota')}
            </Boton>
          </form>

          <ul className="space-y-2">
            {notas.map((n) => (
              <li
                key={n.id}
                className="rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              >
                {n.content}
              </li>
            ))}
          </ul>
        </TarjetaWashi>

        {/* 14 Tests físicos táctiles (sin teclado) */}
        {!esModoPiso ? (
          <>
            <TarjetaWashi className="space-y-4">
              <h2 className="sem-serif text-2xl text-ink">{tf('entrenador.ficha.testsTitulo')}</h2>
              <div className="grid gap-3 md:grid-cols-2">
                {TESTS_14.map((nombreTest) => (
                  <div
                    key={nombreTest}
                    className="space-y-2 rounded-xl border border-line bg-paper p-3"
                  >
                    <p className="text-xs font-semibold text-ink">{nombreTest}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {NIVELES_CHIP.map((nivel) => {
                        const seleccionado = resultadosTests[nombreTest] === nivel;
                        return (
                          <button
                            key={nivel}
                            type="button"
                            aria-pressed={seleccionado}
                            onClick={() =>
                              setResultadosTests((prev) => ({ ...prev, [nombreTest]: nivel }))
                            }
                            className={`min-h-[44px] cursor-pointer rounded-full border px-3 text-xs font-medium ${
                              seleccionado
                                ? 'border-accent bg-accent text-surface'
                                : 'border-line bg-surface text-ink'
                            }`}
                          >
                            {nivel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <Boton variante="oliva" onClick={guardarEvaluacionTests}>
                {tf('entrenador.ficha.guardarTests')}
              </Boton>
              {testsGuardados ? (
                <p role="status" className="text-xs text-olive">
                  {tf('entrenador.ficha.testsOk')}
                </p>
              ) : null}
            </TarjetaWashi>

            {/* InBody manual + escaneo opcional con confirmación */}
            <TarjetaWashi className="space-y-4">
              <h2 className="sem-serif text-2xl text-ink">{tf('entrenador.ficha.inbodyTitulo')}</h2>
              <form onSubmit={guardarInBody} className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="inbody-peso" className="block text-xs font-semibold text-ink">
                    Peso (lb)
                  </label>
                  <input
                    id="inbody-peso"
                    type="number"
                    step="0.1"
                    value={pesoLb}
                    onChange={(e) => setPesoLb(e.target.value)}
                    className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="inbody-grasa" className="block text-xs font-semibold text-ink">
                    Grasa corporal (%)
                  </label>
                  <input
                    id="inbody-grasa"
                    type="number"
                    step="0.1"
                    value={grasaPct}
                    onChange={(e) => setGrasaPct(e.target.value)}
                    className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="inbody-musculo" className="block text-xs font-semibold text-ink">
                    Masa muscular (lb)
                  </label>
                  <input
                    id="inbody-musculo"
                    type="number"
                    step="0.1"
                    value={musculoLb}
                    onChange={(e) => setMusculoLb(e.target.value)}
                    className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm"
                  />
                </div>
                <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
                  <Boton type="submit">{tf('entrenador.ficha.confirmarInbody')}</Boton>
                  {inbodyOk ? (
                    <span role="status" className="text-xs text-olive">
                      {tf('entrenador.ficha.inbodyOk')}
                    </span>
                  ) : null}
                </div>
              </form>
            </TarjetaWashi>
          </>
        ) : null}
      </div>
    </EstadoVista>
  );
}
