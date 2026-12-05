import { useState } from 'react';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import {
  enviarFeedbackEmpresaCliente,
  reportarMaquinaCliente,
} from '../../servicios/rutinasServicio.js';
import { Boton } from '../ui/Boton.jsx';

export function BuzonEmpresaForm() {
  const { tf } = useEntrenamientoI18n();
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
          machineId: 'general',
          branchId: 'default',
          issueDescription: mensaje.trim(),
        });
      } else {
        await enviarFeedbackEmpresaCliente({
          category: 'anonymous_conduct',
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

  return (
    <form onSubmit={manejarEnvio} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Boton
          variante={tipo === 'machine' ? 'primario' : 'secundario'}
          tamano="sm"
          aria-pressed={tipo === 'machine'}
          onClick={() => setTipo('machine')}
        >
          {tf('cliente.perfil.tipoMaquina')}
        </Boton>
        <Boton
          variante={tipo === 'anonymous_conduct' ? 'primario' : 'secundario'}
          tamano="sm"
          aria-pressed={tipo === 'anonymous_conduct'}
          onClick={() => setTipo('anonymous_conduct')}
        >
          {tf('cliente.perfil.tipoDenuncia')}
        </Boton>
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
          onChange={(e) => setMensaje(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-line bg-paper p-3 text-sm text-ink"
        />
      </div>

      {error ? (
        <p role="alert" className="text-xs text-clinical-red">
          {error}
        </p>
      ) : null}
      {confirmado ? (
        <p role="status" className="text-xs text-olive">
          {tf('cliente.perfil.buzonOk')}
        </p>
      ) : null}

      <Boton type="submit" tamano="sm" cargando={enviando}>
        {tf('cliente.perfil.enviarBuzon')}
      </Boton>
    </form>
  );
}
