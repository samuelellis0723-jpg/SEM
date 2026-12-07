const { createClient } = require('@supabase/supabase-js');
const { env } = require('../config/env');

const SIGNED_URL_MIN_TTL_SEC = 60;
const SIGNED_URL_MAX_TTL_SEC = 300;
const SIGNED_URL_DEFAULT_TTL_SEC = 180;

const STORAGE_BUCKETS = Object.freeze([
  Object.freeze({
    id: 'sem-public-assets',
    name: 'sem-public-assets',
    public: true,
    fileSizeLimit: 5 * 1024 * 1024, // 5 MB
    allowedMimeTypes: Object.freeze([
      'image/gif',
      'image/webp',
      'image/png',
      'image/svg+xml',
    ]),
  }),
  Object.freeze({
    id: 'sem-progress-photos-private',
    name: 'sem-progress-photos-private',
    public: false,
    fileSizeLimit: 10 * 1024 * 1024, // 10 MB
    allowedMimeTypes: Object.freeze(['image/jpeg', 'image/png', 'image/webp']),
  }),
  Object.freeze({
    id: 'sem-inbody-private',
    name: 'sem-inbody-private',
    public: false,
    fileSizeLimit: 10 * 1024 * 1024, // 10 MB
    allowedMimeTypes: Object.freeze([
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
    ]),
  }),
  Object.freeze({
    id: 'sem-chat-audio-private',
    name: 'sem-chat-audio-private',
    public: false,
    fileSizeLimit: 5 * 1024 * 1024, // 5 MB
    allowedMimeTypes: Object.freeze(['audio/webm', 'audio/mp4', 'audio/ogg']),
  }),
  Object.freeze({
    id: 'sem-receipts-private',
    name: 'sem-receipts-private',
    public: false,
    fileSizeLimit: 10 * 1024 * 1024, // 10 MB
    allowedMimeTypes: Object.freeze([
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
    ]),
  }),
]);

const PRIVATE_BUCKET_IDS = new Set(
  STORAGE_BUCKETS.filter((bucket) => !bucket.public).map((bucket) => bucket.id)
);

let adminClient = null;

/**
 * Cliente Supabase exclusivo del backend usando SUPABASE_SERVICE_ROLE_KEY.
 * Jamás debe exponerse en frontend ni en variables VITE_*.
 */
function getSupabaseAdminClient(config = env) {
  if (config === env && adminClient) {
    return adminClient;
  }

  const supabaseUrl = config.SUPABASE_URL;
  const serviceRoleKey = config.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Faltan SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY en .env para operar Supabase Storage.'
    );
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  if (config === env) {
    adminClient = client;
  }

  return client;
}

/**
 * Crea o actualiza de forma idempotente los 5 buckets oficiales de SEM en Supabase Storage.
 */
async function ensureStorageBuckets(supabaseClient = null) {
  const client = supabaseClient || getSupabaseAdminClient();
  const { data: existingBuckets, error: listError } = await client.storage.listBuckets();

  if (listError) {
    throw new Error(`Error listando buckets de Supabase Storage: ${listError.message}`);
  }

  const existingById = new Map((existingBuckets || []).map((b) => [b.id || b.name, b]));
  const summary = [];

  for (const bucket of STORAGE_BUCKETS) {
    const options = {
      public: bucket.public,
      fileSizeLimit: bucket.fileSizeLimit,
      allowedMimeTypes: [...bucket.allowedMimeTypes],
    };

    if (!existingById.has(bucket.id)) {
      const { error: createError } = await client.storage.createBucket(bucket.id, options);
      if (createError) {
        throw new Error(
          `Error creando bucket "${bucket.id}" en Supabase Storage: ${createError.message}`
        );
      }
      summary.push({ id: bucket.id, action: 'created', public: bucket.public });
    } else {
      const { error: updateError } = await client.storage.updateBucket(bucket.id, options);
      if (updateError) {
        throw new Error(
          `Error actualizando configuración del bucket "${bucket.id}": ${updateError.message}`
        );
      }
      summary.push({ id: bucket.id, action: 'verified', public: bucket.public });
    }
  }

  return summary;
}

function validateObjectPath(objectPath) {
  if (typeof objectPath !== 'string' || objectPath.trim().length === 0) {
    throw new Error('La ruta del objeto en Storage es obligatoria.');
  }

  const cleaned = objectPath.trim();
  if (cleaned.startsWith('/') || cleaned.includes('..') || cleaned.includes('\\')) {
    throw new Error(`Ruta de objeto inválida en Storage: "${objectPath}".`);
  }

  return cleaned;
}

/**
 * Emite una URL firmada temporal para un objeto en uno de los 4 buckets privados.
 * El TTL queda estrictamente acotado a [60, 300] segundos.
 */
async function createSignedPrivateUrl(
  bucket,
  objectPath,
  expiresInSec = SIGNED_URL_DEFAULT_TTL_SEC,
  supabaseClient = null
) {
  if (!PRIVATE_BUCKET_IDS.has(bucket)) {
    throw new Error(
      `Bucket inválido para URL firmada privada: "${bucket}". Solo se permiten: ${Array.from(
        PRIVATE_BUCKET_IDS
      ).join(', ')}.`
    );
  }

  const safePath = validateObjectPath(objectPath);

  if (
    typeof expiresInSec !== 'number' ||
    !Number.isInteger(expiresInSec) ||
    expiresInSec < SIGNED_URL_MIN_TTL_SEC ||
    expiresInSec > SIGNED_URL_MAX_TTL_SEC
  ) {
    throw new RangeError(
      `expiresInSec debe ser un entero entre ${SIGNED_URL_MIN_TTL_SEC} y ${SIGNED_URL_MAX_TTL_SEC} segundos (recibido: ${expiresInSec}).`
    );
  }

  const client = supabaseClient || getSupabaseAdminClient();
  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(safePath, expiresInSec);

  if (error || !data || !data.signedUrl) {
    throw new Error(
      `No se pudo generar URL firmada para ${bucket}/${safePath}: ${
        error ? error.message : 'respuesta vacía'
      }`
    );
  }

  return {
    bucket,
    path: safePath,
    signedUrl: data.signedUrl,
    expiresInSec,
  };
}

function isStorageConfigured(config = env) {
  return Boolean(config?.SUPABASE_URL && config?.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Sube un buffer binario a uno de los 4 buckets privados de Supabase Storage.
 */
async function uploadPrivateBuffer(
  bucket,
  objectPath,
  buffer,
  contentType,
  supabaseClient = null
) {
  if (!PRIVATE_BUCKET_IDS.has(bucket)) {
    throw new Error(
      `Bucket inválido para subida privada: "${bucket}". Solo se permiten: ${Array.from(
        PRIVATE_BUCKET_IDS
      ).join(', ')}.`
    );
  }

  const safePath = validateObjectPath(objectPath);
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('El buffer binario a subir es obligatorio.');
  }

  const client = supabaseClient || getSupabaseAdminClient();
  const { data, error } = await client.storage.from(bucket).upload(safePath, buffer, {
    contentType,
    upsert: false,
  });

  if (error) {
    throw new Error(`No se pudo subir objeto privado a ${bucket}/${safePath}: ${error.message}`);
  }

  return {
    bucket,
    path: (data && data.path) || safePath,
  };
}

/**
 * Devuelve la URL pública CDN de un activo en sem-public-assets.
 */
function getPublicAssetUrl(objectPath, supabaseClient = null) {
  const safePath = validateObjectPath(objectPath);
  const client = supabaseClient || getSupabaseAdminClient();
  const { data } = client.storage.from('sem-public-assets').getPublicUrl(safePath);
  return data.publicUrl;
}

module.exports = {
  STORAGE_BUCKETS,
  PRIVATE_BUCKET_IDS,
  SIGNED_URL_MIN_TTL_SEC,
  SIGNED_URL_MAX_TTL_SEC,
  SIGNED_URL_DEFAULT_TTL_SEC,
  isStorageConfigured,
  getSupabaseAdminClient,
  ensureStorageBuckets,
  uploadPrivateBuffer,
  createSignedPrivateUrl,
  createSignedDownloadUrl: createSignedPrivateUrl,
  getPublicAssetUrl,
};
