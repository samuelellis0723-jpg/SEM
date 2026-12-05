import { useState } from 'react';
import { BuzonEmpresaForm } from '../../componentes/cliente/BuzonEmpresaForm.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { reportarAusenciaCliente } from '../../servicios/rutinasServicio.js';

export function ClientePerfilPagina() {
  const { tf } = useEntrenamientoI18n();
  const [motivoAusencia, setMotivoAusencia] = useState('travel');
  const [diasAusencia, setDiasAusencia] = useState('7');
  const [ausenciaOk, setAusenciaOk] = useState(false);

  async function enviarAusencia(evento) {
    evento.preventDefault();
    await reportarAusenciaCliente({
      reasonType: motivoAusencia,
      expectedDaysOff: Number(diasAusencia) || 7,
    }).catch(() => {});
    setAusenciaOk(true);
  }

  return (
    <div className="space-y-6">
      <h1 className="sem-serif text-3xl text-ink">{tf('cliente.perfil.titulo')}</h1>

      <TarjetaWashi className="space-y-2">
        <h2 className="sem-serif text-xl text-ink">{tf('cliente.perfil.fotosTitulo')}</h2>
        <p className="text-xs text-muted">{tf('cliente.perfil.fotosNota')}</p>
      </TarjetaWashi>

      <TarjetaWashi className="space-y-4">
        <h2 className="sem-serif text-xl text-ink">{tf('cliente.perfil.ausenciaTitulo')}</h2>
        <form onSubmit={enviarAusencia} className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="ausencia-motivo" className="block text-xs font-semibold text-ink">
              Motivo
            </label>
            <select
              id="ausencia-motivo"
              value={motivoAusencia}
              onChange={(e) => setMotivoAusencia(e.target.value)}
              className="mt-1 min-h-[44px] rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            >
              <option value="travel">Viaje</option>
              <option value="illness">Salud</option>
              <option value="schedule_change">Cambio de horario</option>
            </select>
          </div>
          <div className="w-28">
            <label htmlFor="ausencia-dias" className="block text-xs font-semibold text-ink">
              Días
            </label>
            <input
              id="ausencia-dias"
              type="number"
              min="1"
              max="60"
              value={diasAusencia}
              onChange={(e) => setDiasAusencia(e.target.value)}
              className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            />
          </div>
          <Boton type="submit" tamano="sm">
            {tf('cliente.perfil.ausenciaEnviar')}
          </Boton>
        </form>
        {ausenciaOk ? (
          <p role="status" className="text-xs text-olive">
            {tf('cliente.perfil.ausenciaOk')}
          </p>
        ) : null}
      </TarjetaWashi>

      <TarjetaWashi className="space-y-3">
        <h2 className="sem-serif text-xl text-ink">{tf('cliente.perfil.buzonTitulo')}</h2>
        <p className="text-xs text-muted">{tf('cliente.perfil.buzonNota')}</p>
        <BuzonEmpresaForm />
      </TarjetaWashi>
    </div>
  );
}
