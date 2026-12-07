import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { cancelarLlamadoCliente } from '../../servicios/rutinasServicio.js';

const ClienteUiContexto = createContext(null);

export function ClienteUiProveedor({ children }) {
  const [llamadoActivo, setLlamadoActivo] = useState(null);
  const [qrAbierto, setQrAbierto] = useState(false);
  const [toastMensaje, setToastMensaje] = useState(null);
  const toastTimerRef = useRef(null);

  const mostrarToast = useCallback((mensaje) => {
    if (!mensaje) return;
    setToastMensaje(mensaje);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMensaje(null);
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const registrarLlamado = useCallback((llamado) => {
    if (!llamado) {
      setLlamadoActivo(null);
      return;
    }
    setLlamadoActivo({
      callId: llamado.callId || 'call-1',
      position: llamado.position ?? 1,
      status: llamado.status || 'queued',
      contextLabel: llamado.contextLabel || '',
      trainerName: llamado.trainerName || '',
    });
  }, []);

  const completarLlamado = useCallback(
    async (mensajeExito) => {
      const callId = llamadoActivo?.callId;
      setLlamadoActivo(null);
      if (callId) {
        await cancelarLlamadoCliente(callId).catch(() => {});
      }
      if (mensajeExito) {
        mostrarToast(mensajeExito);
      }
    },
    [llamadoActivo?.callId, mostrarToast],
  );

  const abrirModalQr = useCallback(() => setQrAbierto(true), []);
  const cerrarModalQr = useCallback(() => setQrAbierto(false), []);

  const valor = {
    llamadoActivo,
    registrarLlamado,
    completarLlamado,
    qrAbierto,
    abrirModalQr,
    cerrarModalQr,
    toastMensaje,
    mostrarToast,
  };

  return <ClienteUiContexto.Provider value={valor}>{children}</ClienteUiContexto.Provider>;
}

export function useClienteUiOpcional() {
  return useContext(ClienteUiContexto);
}
