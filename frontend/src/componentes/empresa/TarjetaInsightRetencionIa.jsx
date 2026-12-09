import { useState } from 'react';
import { Boton } from '../ui/Boton.jsx';
import { SelloHanko } from '../ui/SelloHanko.jsx';
import { TarjetaWashi } from '../ui/TarjetaWashi.jsx';
import { obtenerResumenRetencionIa } from '../../servicios/rutinasServicio.js';

export function TarjetaInsightRetencionIa({ metrics = {}, idioma = 'es' }) {
  const es = idioma !== 'en';
  const [cargando, setCargando] = useState(false);
  const [dato, setDato] = useState(null);
  const [error, setError] = useState(null);

  async function generarResumen() {
    setCargando(true);
    setError(null);
    try {
      const resp = await obtenerResumenRetencionIa(metrics);
      setDato(resp?.dato || null);
    } catch (err) {
      setError(err?.mensaje || (es ? 'No se pudo generar el análisis.' : 'Analysis failed.'));
    } finally {
      setCargando(false);
    }
  }

  return (
    <TarjetaWashi className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <SelloHanko tono="acento">IA · Retención</SelloHanko>
          <h3 className="sem-serif mt-1 text-lg text-ink">
            {es ? 'Analista de Retención y Adherencia' : 'Retention & Adherence Analyst'}
          </h3>
        </div>
        <Boton type="button" tamano="sm" cargando={cargando} onClick={generarResumen}>
          {es ? 'Generar recomendaciones' : 'Generate insights'}
        </Boton>
      </div>
      {error ? <p role="alert" className="text-xs text-clinical-red">{error}</p> : null}
      {dato ? (
        <div className="space-y-2 rounded-xl border border-line bg-paper p-3 text-xs">
          <p className="font-medium text-ink">{dato.summary}</p>
          <ul className="list-disc space-y-1 pl-4 text-muted">
            {(dato.recommendations || []).map((rec, idx) => (
              <li key={idx}>{rec}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-xs text-muted">
          {es
            ? 'Analiza agregados anónimos (sin datos personales) para priorizar seguimiento de socios y mantenimiento.'
            : 'Analyzes anonymized aggregates (zero PII) to prioritize member follow-up and maintenance.'}
        </p>
      )}
    </TarjetaWashi>
  );
}
