-- 0009_storage_buckets_setup.down.sql
-- Elimina únicamente la política de lectura del bucket público sin borrar objetos productivos.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS "sem_public_assets_read_only" ON storage.objects';
  END IF;
END
$$;
