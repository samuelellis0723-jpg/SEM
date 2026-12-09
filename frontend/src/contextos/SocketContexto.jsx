import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { entorno } from '../config/entorno.js';

const SocketContexto = createContext(null);

export function SocketProveedor({ children, habilitado = false }) {
  const socketRef = useRef(null);
  const suscripcionesRef = useRef(new Map());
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

    // Las páginas pueden suscribirse antes de que el handshake termine
    // (los efectos de los hijos corren antes que el de este proveedor).
    for (const [evento, manejadores] of suscripcionesRef.current) {
      for (const manejador of manejadores) {
        cliente.on(evento, manejador);
      }
    }

    cliente.on('connect', () => setConectado(true));
    cliente.on('disconnect', () => setConectado(false));

    return () => {
      for (const [evento, manejadores] of suscripcionesRef.current) {
        for (const manejador of manejadores) {
          cliente.off(evento, manejador);
        }
      }
      cliente.disconnect();
      socketRef.current = null;
      setConectado(false);
    };
  }, [habilitado]);

  const suscribirEvento = useCallback((evento, manejador) => {
    if (typeof manejador !== 'function') return () => {};

    let manejadores = suscripcionesRef.current.get(evento);
    if (!manejadores) {
      manejadores = new Set();
      suscripcionesRef.current.set(evento, manejadores);
    }
    manejadores.add(manejador);
    socketRef.current?.on(evento, manejador);

    return () => {
      manejadores.delete(manejador);
      socketRef.current?.off(evento, manejador);
      if (manejadores.size === 0) {
        suscripcionesRef.current.delete(evento);
      }
    };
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
