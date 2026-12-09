import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useSocket } from '../../contextos/SocketContexto.jsx';
import {
  cancelarLlamadoCliente,
  obtenerLlamadoActivoCliente,
} from '../../servicios/rutinasServicio.js';

const ClienteUiContexto = createContext(null);

export function ClienteUiProveedor({ children }) {
  const sesion = useSesionOpcional();
  const { suscribirEvento } = useSocket();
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
      callId: llamado.callId || llamado.id || 'call-1',
      position: llamado.position ?? 1,
      status: llamado.status || 'queued',
      contextLabel: llamado.contextLabel || '',
      trainerName: llamado.trainerName || '',
    });
  }, []);

  // Al recargar o abrir la app, recupera el llamado que ya estaba en curso.
  useEffect(() => {
    if (!sesion?.estaAutenticado) return undefined;
    let activo = true;
    obtenerLlamadoActivoCliente()
      .then((respuesta) => {
        if (!activo) return;
        const dato = respuesta?.dato;
        if (dato?.callId || dato?.id) {
          setLlamadoActivo((previo) => ({
            callId: dato.callId || dato.id,
            position: dato.position ?? previo?.position ?? 1,
            status: dato.status || 'queued',
            contextLabel: previo?.contextLabel || dato.machineLabel || '',
            trainerName: previo?.trainerName || '',
          }));
        }
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, [sesion?.estaAutenticado]);

  // Eventos privados del propio cliente (el backend publica a user:<id>).
  useEffect(() => {
    if (!sesion?.estaAutenticado) return undefined;

    return suscribirEvento('queue:updated', ({ action, call } = {}) => {
      if (!call) return;
      setLlamadoActivo((previo) => {
        if (action === 'completed' || action === 'cancelled') {
          return null;
        }
        if (action === 'claimed') {
          return previo
            ? { ...previo, status: 'claimed', trainerName: call.trainerName || previo.trainerName }
            : previo;
        }
        if (action === 'released') {
          return previo ? { ...previo, status: 'queued' } : previo;
        }
        if (action === 'enqueued') {
          return {
            callId: call.callId || call.id,
            position: call.position ?? previo?.position ?? 1,
            status: call.status || 'queued',
            contextLabel: previo?.contextLabel || '',
            trainerName: '',
          };
        }
        return previo;
      });
    });
  }, [sesion?.estaAutenticado, suscribirEvento]);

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
