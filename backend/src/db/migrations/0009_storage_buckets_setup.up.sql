-- 0009_storage_buckets_setup.up.sql
-- Declaración idempotente de los 5 buckets oficiales de SEM en Supabase Storage
-- (1 público CDN + 4 privados con límites de tamaño y MIME estrictos).

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      (
        'sem-public-assets',
        'sem-public-assets',
        true,
        5242880,
        ARRAY['image/gif', 'image/webp', 'image/png', 'image/svg+xml']
      ),
      (
        'sem-progress-photos-private',
        'sem-progress-photos-private',
        false,
        10485760,
        ARRAY['image/jpeg', 'image/png', 'image/webp']
      ),
      (
        'sem-inbody-private',
        'sem-inbody-private',
        false,
        10485760,
        ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
      ),
      (
        'sem-chat-audio-private',
        'sem-chat-audio-private',
        false,
        5242880,
        ARRAY['audio/webm', 'audio/mp4', 'audio/ogg']
      ),
      (
        'sem-receipts-private',
        'sem-receipts-private',
        false,
        10485760,
        ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
      )
    ON CONFLICT (id) DO UPDATE SET
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS "sem_public_assets_read_only" ON storage.objects';
    EXECUTE '
      CREATE POLICY "sem_public_assets_read_only"
        ON storage.objects
        FOR SELECT
        USING (bucket_id = ''sem-public-assets'')
    ';
  END IF;
END
$$;
