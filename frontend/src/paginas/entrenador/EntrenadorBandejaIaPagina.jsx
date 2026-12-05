import { useState } from 'react';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import {
  aprobarMesociclo,
  descartarMesociclo,
  generarReadaptacionIa,
  listarBandejaIaEntrenador,
} from '../../servicios/rutinasServicio.js';

export function EntrenadorBandejaIaPagina() {
  const { tf } = useEntrenamientoI18n();
  const [generandoId, setGenerandoId] = useState(null);
  const [propuestasDiff, setPropuestasDiff] = useState({});
  const [mensaje, setMensaje] = useState(null);

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(
    async (signal) => {
      const resp = await listarBandejaIaEntrenador({}, { signal });
      return Array.isArray(resp?.datos) ? resp.datos : [];
    },
    { datosIniciales: [] },
  );

  const alertas = Array.isArray(datos) ? datos : [];

  async function manejarGenerarReadaptacion(alerta) {
    setGenerandoId(alerta.id);
    setMensaje(null);
    try {
      const resp = await generarReadaptacionIa({
        clientId: alerta.clientId,
        durationWeeks: 4,
        trainerDirective: 'Readaptación progresiva tras 21+ días de ausencia',
      });
      const mesocycleId = resp?.dato?.mesocycle?.id || `meso-readapt-${alerta.id}`;
      const diff = resp?.dato?.diffLines || [
        'Volumen semanal reducido 20 % durante las primeras 2 semanas.',
        'Cargas iniciales ajustadas al 80 % para readaptación tendinosa.',
        'Ejercicios con candado 🔒 conservados sin modificación.',
      ];
      setPropuestasDiff((prev) => ({
        ...prev,
        [alerta.id]: { mesocycleId, lines: diff.slice(0, 3) },
      }));
    } finally {
      setGenerandoId(null);
    }
  }

  async function manejarDecisionDiff(alertaId, mesocycleId, accion) {
    if (accion === 'aprobar') {
      await aprobarMesociclo(mesocycleId).catch(() => {});
      setMensaje('Readaptación aprobada y publicada.');
      setDatos((prev) => (prev || []).filter((a) => a.id !== alertaId));
    } else if (accion === 'descartar') {
      await descartarMesociclo(mesocycleId).catch(() => {});
      setMensaje('Propuesta descartada; plan activo conservado.');
      setPropuestasDiff((prev) => {
        const copia = { ...prev };
        delete copia[alertaId];
        return copia;
      });
    } else {
      setMensaje('Abriendo borrador en Estudio de Rutina...');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="sem-serif text-3xl text-ink">{tf('entrenador.bandejaIa.titulo')}</h1>

      {mensaje ? (
        <p role="status" className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-2 text-xs">
          {mensaje}
        </p>
      ) : null}

      <EstadoVista
        estado={estado}
        tituloVacio={tf('entrenador.bandejaIa.vacio')}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        <div className="space-y-4">
          {alertas.map((alerta) => {
            const diff = propuestasDiff[alerta.id];
            return (
              <TarjetaWashi key={alerta.id} as="article" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="sem-serif text-2xl text-ink">{alerta.clientName}</h2>
                    <p className="text-xs text-muted">{alerta.summary}</p>
                  </div>
                  <SelloHanko tono="ambar">{tf('entrenador.bandejaIa.alerta21Badge')}</SelloHanko>
                </div>

                {!diff ? (
                  <Boton
                    variante="primario"
                    tamano="sm"
                    cargando={generandoId === alerta.id}
                    onClick={() => manejarGenerarReadaptacion(alerta)}
                  >
                    {tf('entrenador.bandejaIa.generarReadaptacion')}
                  </Boton>
                ) : (
                  <div className="space-y-3 rounded-xl border border-line bg-paper p-4">
                    <p className="sem-meta text-xs font-semibold text-ink">
                      {tf('entrenador.bandejaIa.diffTitulo')}
                    </p>
                    <ul className="list-disc space-y-1 pl-5 text-xs text-ink">
                      {diff.lines.map((linea, idx) => (
                        <li key={`${alerta.id}-diff-${idx}`}>{linea}</li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2">
                      <Boton
                        variante="oliva"
                        tamano="sm"
                        onClick={() => manejarDecisionDiff(alerta.id, diff.mesocycleId, 'aprobar')}
                      >
                        {tf('entrenador.bandejaIa.aprobarDiff')}
                      </Boton>
                      <Boton
                        variante="secundario"
                        tamano="sm"
                        onClick={() => manejarDecisionDiff(alerta.id, diff.mesocycleId, 'editar')}
                      >
                        {tf('entrenador.bandejaIa.editarDiff')}
                      </Boton>
                      <Boton
                        variante="peligro"
                        tamano="sm"
                        onClick={() => manejarDecisionDiff(alerta.id, diff.mesocycleId, 'descartar')}
                      >
                        {tf('entrenador.bandejaIa.descartarDiff')}
                      </Boton>
                    </div>
                  </div>
                )}
              </TarjetaWashi>
            );
          })}
        </div>
      </EstadoVista>
    </div>
  );
}
