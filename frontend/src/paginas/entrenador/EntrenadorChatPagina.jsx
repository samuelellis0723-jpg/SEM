import { useState } from 'react';
import { GrabadorDictadoVoz } from '../../componentes/entrenador/GrabadorDictadoVoz.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { enviarMensajeChat } from '../../servicios/rutinasServicio.js';

export function EntrenadorChatPagina({ roomId = 'sala-equipo-1' }) {
  const { tf } = useEntrenamientoI18n();
  const [mensajes, setMensajes] = useState([
    { id: 'm-1', sender: 'Equipo Sede', type: 'text', body: 'Turno de tarde activo en sala.' },
  ]);
  const [texto, setTexto] = useState('');

  async function enviarTexto(evento) {
    evento.preventDefault();
    if (!texto.trim()) return;
    const cuerpo = texto.trim();
    setMensajes((prev) => [...prev, { id: `m-${Date.now()}`, sender: 'Tú', type: 'text', body: cuerpo }]);
    setTexto('');
    await enviarMensajeChat(roomId, { type: 'text', body: cuerpo }).catch(() => {});
  }

  async function enviarNotaVoz() {
    setMensajes((prev) => [
      ...prev,
      { id: `v-${Date.now()}`, sender: 'Tú', type: 'audio', body: '🎙 Nota de voz (0:12)' },
    ]);
    await enviarMensajeChat(roomId, { type: 'audio', audioStoragePath: 'voice/demo.webm' }).catch(
      () => {},
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="sem-serif text-3xl text-ink">{tf('entrenador.chat.titulo')}</h1>

      <TarjetaWashi className="space-y-4">
        <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl border border-line bg-paper p-4">
          {mensajes.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl px-3 py-2 text-sm ${
                m.sender === 'Tú' ? 'ml-auto max-w-md bg-accent/15 text-ink' : 'max-w-md bg-surface text-ink'
              }`}
            >
              <p className="text-[11px] font-semibold text-muted">{m.sender}</p>
              <p>{m.body}</p>
            </div>
          ))}
        </div>

        <form onSubmit={enviarTexto} className="space-y-3">
          <label htmlFor="chat-mensaje-input" className="sr-only">
            {tf('entrenador.chat.placeholder')}
          </label>
          <input
            id="chat-mensaje-input"
            type="text"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={tf('entrenador.chat.placeholder')}
            className="min-h-[48px] w-full rounded-xl border border-line bg-paper px-4 text-sm text-ink"
          />

          <div className="flex flex-wrap items-center gap-2">
            <Boton type="submit">{tf('entrenador.chat.enviar')}</Boton>
            <Boton variante="secundario" onClick={enviarNotaVoz}>
              {tf('entrenador.chat.notaVoz')}
            </Boton>
            <GrabadorDictadoVoz
              onTranscripcion={(transcripcion) =>
                setTexto((prev) => (prev ? `${prev} ${transcripcion}` : transcripcion))
              }
            />
          </div>
        </form>
      </TarjetaWashi>
    </div>
  );
}
