import { useState } from 'react';
import { Boton } from '../ui/Boton.jsx';
import { MarkdownRespuesta } from '../ui/MarkdownRespuesta.jsx';
import { SelloHanko } from '../ui/SelloHanko.jsx';
import { TarjetaWashi } from '../ui/TarjetaWashi.jsx';
import { consultarRagBiomecanico } from '../../servicios/rutinasServicio.js';

export function PanelRagCientifico({ idioma = 'es', clientContext = {} }) {
  const es = idioma !== 'en';
  const [pregunta, setPregunta] = useState('');
  const [cargando, setCargando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState(null);

  async function manejarConsulta(evento) {
    evento.preventDefault();
    if (!pregunta.trim()) return;
    setCargando(true);
    setError(null);
    try {
      const resp = await consultarRagBiomecanico({ question: pregunta.trim(), clientContext });
      setResultado(resp?.dato || null);
    } catch (err) {
      setError(err?.mensaje || (es ? 'No se pudo consultar la evidencia.' : 'Query failed.'));
    } finally {
      setCargando(false);
    }
  }

  return (
    <TarjetaWashi className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <SelloHanko tono="acento">RAG · Evidencia Científica</SelloHanko>
          <h2 className="sem-serif mt-2 text-xl text-ink">
            {es ? 'Respaldo biomecánico y científico' : 'Biomechanical & scientific evidence'}
          </h2>
          <p className="text-xs text-muted">
            {es
              ? 'Consulta informativa con citas verificables (PubMed, Europe PMC, BJSM y bóveda SEM). No restringe tu prescripción.'
              : 'Advisory evidence query with verifiable citations (PubMed, Europe PMC, BJSM & SEM vault).'}
          </p>
        </div>
      </div>

      <form onSubmit={manejarConsulta} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={pregunta}
          onChange={(e) => setPregunta(e.target.value)}
          placeholder={
            es
              ? 'Ej. ¿Qué variantes de empuje favorecen estabilidad escapular en molestia de hombro?'
              : 'e.g. Which push variants support scapular stability?'
          }
          className="min-h-[44px] flex-1 rounded-xl border border-line bg-paper px-3 text-xs text-ink"
        />
        <Boton type="submit" tamano="sm" cargando={cargando}>
          {es ? 'Consultar evidencia' : 'Query evidence'}
        </Boton>
      </form>

      {error ? <p role="alert" className="text-xs text-clinical-red">{error}</p> : null}

      {resultado ? (
        <div className="space-y-3 rounded-xl border border-line bg-paper p-4 text-xs text-ink">
          <MarkdownRespuesta contenido={resultado.answer} />
          {Array.isArray(resultado.sources) && resultado.sources.length > 0 ? (
            <div className="border-t border-line pt-2.5">
              <p className="mb-1.5 font-semibold text-muted">
                {es ? 'Fuentes citadas:' : 'Cited sources:'}
              </p>
              <ul className="space-y-1">
                {resultado.sources.map((src) => (
                  <li key={src.id} className="text-[11px] text-muted">
                    <strong className="text-ink">{src.title}</strong> · {src.reference}
                    {src.url ? (
                      <>
                        {' '}
                        (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="underline hover:text-ink"
                        >
                          enlace
                        </a>
                        )
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </TarjetaWashi>
  );
}
