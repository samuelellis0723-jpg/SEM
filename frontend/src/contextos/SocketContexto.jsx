import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { entorno } from '../config/entorno.js';

const SocketContexto = createContext(null);

export function SocketProveedor({ children, habilitado = false }) {
  const socketRef = useRef(null);
  const [conectado, setConectado] = useState(false);

  useEffect(() => {
    if (!habilitado || typeof window === 'undefined') {
      return undefined;
    }

    const cliente = io(entorno.socketUrl, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
    socketRef.current = cliente;

    cliente.on('connect', () => setConectado(true));
    cliente.on('disconnect', () => setConectado(false));

    return () => {
      cliente.disconnect();
      socketRef.current = null;
      setConectado(false);
    };
  }, [habilitado]);

  const suscribirEvento = useCallback((evento, manejador) => {
    const cliente = socketRef.current;
    if (!cliente) {
      return () => {};
    }
    cliente.on(evento, manejador);
    return () => cliente.off(evento, manejador);
  }, []);

  const emitirEvento = useCallback((evento, payload) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit(evento, payload);
    }
  }, []);

  const valor = useMemo(
    () => ({
      conectado,
      suscribirEvento,
      emitirEvento,
    }),
    [conectado, suscribirEvento, emitirEvento],
  );

  return <SocketContexto.Provider value={valor}>{children}</SocketContexto.Provider>;
}

export function useSocket() {
  const contexto = useContext(SocketContexto);
  if (!contexto) {
    return {
      conectado: false,
      suscribirEvento: () => () => {},
      emitirEvento: () => {},
    };
  }
  return contexto;
}
