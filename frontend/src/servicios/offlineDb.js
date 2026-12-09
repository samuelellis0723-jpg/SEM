import { openDB } from 'idb';

export const NOMBRE_BD_OFFLINE = 'sem-offline-v1';
export const VERSION_BD_OFFLINE = 1;

export const STORE_SESION_ACTIVA = 'sesion_activa';
export const STORE_COLA_MUTACIONES = 'cola_mutaciones';
export const STORE_PERFIL_CACHE = 'perfil_cache';

export function generarClientSyncId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sync-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function abrirBaseOffline(nombreBd = NOMBRE_BD_OFFLINE) {
  return openDB(nombreBd, VERSION_BD_OFFLINE, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_SESION_ACTIVA)) {
        db.createObjectStore(STORE_SESION_ACTIVA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_COLA_MUTACIONES)) {
        const store = db.createObjectStore(STORE_COLA_MUTACIONES, {
          keyPath: 'client_sync_id',
        });
        store.createIndex('creadoEn', 'creadoEn');
        store.createIndex('estado', 'estado');
      }
      if (!db.objectStoreNames.contains(STORE_PERFIL_CACHE)) {
        db.createObjectStore(STORE_PERFIL_CACHE, { keyPath: 'clave' });
      }
    },
  });
}

export async function guardarSesionActivaOffline(sesion, nombreBd = NOMBRE_BD_OFFLINE) {
  const db = await abrirBaseOffline(nombreBd);
  try {
    const registro = {
      id: sesion.id || 'actual',
      ...sesion,
      actualizadoEn: new Date().toISOString(),
    };
    await db.put(STORE_SESION_ACTIVA, registro);
    return registro;
  } finally {
    db.close();
  }
}

export async function obtenerSesionActivaOffline(id = 'actual', nombreBd = NOMBRE_BD_OFFLINE) {
  const db = await abrirBaseOffline(nombreBd);
  try {
    return (await db.get(STORE_SESION_ACTIVA, id)) || null;
  } finally {
    db.close();
  }
}

export async function encolarMutacionOffline(
  { endpoint, method = 'POST', payload, client_sync_id },
  nombreBd = NOMBRE_BD_OFFLINE,
) {
  const db = await abrirBaseOffline(nombreBd);
  try {
    const syncId = client_sync_id || generarClientSyncId();
    const existente = await db.get(STORE_COLA_MUTACIONES, syncId);
    if (existente) {
      return existente;
    }
    const registro = {
      client_sync_id: syncId,
      endpoint,
      method,
      payload,
      estado: 'pendiente',
      reintentos: 0,
      creadoEn: new Date().toISOString(),
    };
    await db.put(STORE_COLA_MUTACIONES, registro);
    return registro;
  } finally {
    db.close();
  }
}

export async function listarMutacionesPendientes(nombreBd = NOMBRE_BD_OFFLINE) {
  const db = await abrirBaseOffline(nombreBd);
  try {
    const todas = await db.getAll(STORE_COLA_MUTACIONES);
    return todas
      .filter((item) => item.estado === 'pendiente')
      .sort((a, b) => String(a.creadoEn).localeCompare(String(b.creadoEn)));
  } finally {
    db.close();
  }
}

export async function eliminarMutacionOffline(clientSyncId, nombreBd = NOMBRE_BD_OFFLINE) {
  const db = await abrirBaseOffline(nombreBd);
  try {
    await db.delete(STORE_COLA_MUTACIONES, clientSyncId);
  } finally {
    db.close();
  }
}

export async function registrarReintentoMutacion(
  clientSyncId,
  mensajeError,
  nombreBd = NOMBRE_BD_OFFLINE,
) {
  const db = await abrirBaseOffline(nombreBd);
  try {
    const item = await db.get(STORE_COLA_MUTACIONES, clientSyncId);
    if (!item) {
      return null;
    }
    const actualizado = {
      ...item,
      reintentos: (item.reintentos || 0) + 1,
      ultimoError: mensajeError || 'Error de sincronización',
    };
    await db.put(STORE_COLA_MUTACIONES, actualizado);
    return actualizado;
  } finally {
    db.close();
  }
}

export async function guardarPerfilCacheOffline(clave, datos, nombreBd = NOMBRE_BD_OFFLINE) {
  const db = await abrirBaseOffline(nombreBd);
  try {
    const registro = {
      clave,
      datos,
      actualizadoEn: new Date().toISOString(),
    };
    await db.put(STORE_PERFIL_CACHE, registro);
    return registro;
  } finally {
    db.close();
  }
}

export async function obtenerPerfilCacheOffline(clave, nombreBd = NOMBRE_BD_OFFLINE) {
  const db = await abrirBaseOffline(nombreBd);
  try {
    const registro = await db.get(STORE_PERFIL_CACHE, clave);
    return registro?.datos ?? null;
  } finally {
    db.close();
  }
}

export async function limpiarBaseOffline(nombreBd = NOMBRE_BD_OFFLINE) {
  const db = await abrirBaseOffline(nombreBd);
  try {
    await Promise.all([
      db.clear(STORE_SESION_ACTIVA),
      db.clear(STORE_COLA_MUTACIONES),
      db.clear(STORE_PERFIL_CACHE),
    ]);
  } finally {
    db.close();
  }
}
