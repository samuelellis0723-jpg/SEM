import { useState } from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import {
  enviarFeedbackEmpresaCliente,
  reportarMaquinaCliente,
} from '../../servicios/rutinasServicio.js';
import { Boton } from '../ui/Boton.jsx';

export function BuzonEmpresaForm() {
  const { idioma } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const sesion = useSesionOpcional();
  const branchId = sesion?.entornoActivo?.branchId || undefined;
  const [tipo, setTipo] = useState('machine');
  const [mensaje, setMensaje] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [confirmado, setConfirmado] = useState(false);
  const [error, setError] = useState(null);

  async function manejarEnvio(evento) {
    evento.preventDefault();
    if (!mensaje.trim()) return;
    setEnviando(true);
    setError(null);
    setConfirmado(false);
    try {
      if (tipo === 'machine') {
        await reportarMaquinaCliente({
          machineKey: 'general',
          machineName: 'Reporte general de máquina',
          description: mensaje.trim(),
          branchId,
        });
      } else {
        await enviarFeedbackEmpresaCliente({
          category: 'anonymous_conduct_report',
          isAnonymous: true,
          message: mensaje.trim(),
        });
      }
      setMensaje('');
      setConfirmado(true);
    } catch (err) {
      setError(err?.mensaje || 'No se pudo enviar el reporte.');
    } finally {
      setEnviando(false);
    }
  }

  const placeholder =
    tipo === 'machine'
      ? idioma === 'en'
        ? 'E.g., Low pulley #2 has a loose cable...'
        : 'Ej. La polea baja #2 tiene el cable flojo...'
      : idioma === 'en'
        ? 'Your 100% anonymous comment straight to management...'
        : 'Tu comentario o reporte 100 % anónimo directo a administración...';

  return (
    <form onSubmit={manejarEnvio} className="space-y-3">
      <div className="grid grid-cols-2 items-stretch gap-1.5">
        <button
          type="button"
          aria-pressed={tipo === 'machine'}
          onClick={() => setTipo('machine')}
          className={`flex h-11 min-h-[44px] w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border px-2 text-center text-xs font-semibold transition ${
            tipo === 'machine'
              ? 'border-ink bg-ink text-paper'
              : 'border-line bg-paper text-ink hover:border-ink/40'
          }`}
        >
          {tf('cliente.perfil.tipoMaquina')}
        </button>
        <button
          type="button"
          aria-pressed={tipo === 'anonymous_conduct'}
          onClick={() => setTipo('anonymous_conduct')}
          className={`flex h-11 min-h-[44px] w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border px-2 text-center text-xs font-semibold transition ${
            tipo === 'anonymous_conduct'
              ? 'border-ink bg-ink text-paper'
              : 'border-line bg-paper text-ink hover:border-ink/40'
          }`}
        >
          {tf('cliente.perfil.tipoDenuncia')}
        </button>
      </div>

      <div>
        <label htmlFor="buzon-empresa-msg" className="block text-xs font-semibold text-ink">
          {tf('cliente.perfil.mensajeLabel')}
        </label>
        <textarea
          id="buzon-empresa-msg"
          rows={3}
          required
          value={mensaje}
          placeholder={placeholder}
          onChange={(e) => setMensaje(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-line bg-paper p-3 text-xs text-ink placeholder:text-muted"
        />
      </div>

      {error ? (
        <p role="alert" className="text-xs text-clinical-red">
          {error}
        </p>
      ) : null}
      {confirmado ? (
        <p role="status" className="text-xs font-semibold text-olive">
          {tf('cliente.perfil.buzonOk')}
        </p>
      ) : null}

      <Boton type="submit" variante="acento" tamano="sm" cargando={enviando} className="w-full">
        {tf('cliente.perfil.enviarBuzon')}
      </Boton>
    </form>
  );
}
