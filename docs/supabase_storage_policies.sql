-- ============================================================================
-- Supabase Storage Configuration & Row Level Security (RLS) Policies
-- Bucket: student-id-cards (Private Bucket for Student ID Proofs)
-- ============================================================================
--
-- TARGET STORAGE STRUCTURE:
-- student-id-cards/{teamId}/{userId}/{uuid}.{extension}
-- student-id-cards/unassigned/{userId}/{uuid}.{extension} (when not in a team)
--
-- ARCHITECTURE NOTE:
-- In this application, uploads and signed URL generation are performed
-- EXCLUSIVELY through the backend Express server using the Supabase Service-Role
-- client (supabaseAdmin).
-- - teamId: Authoritatively determined server-side from PostgreSQL Team UUID.
--   Frontend cannot select or spoof teamId or teamCode.
-- - userId: Authoritatively extracted from verified Supabase Auth JWT (req.user.id).
-- - bucket: Remains PRIVATE. Direct public access is disabled.
-- - downloads: Served exclusively via short-lived signed URLs (15 minutes).
--
-- The RLS policies below serve as defense-in-depth in case direct authenticated client
-- access is ever permitted. They ensure users can only ever access files within
-- their own user folder segment, supporting:
-- 1. Assigned team-aware structure: {teamId}/{userId}/{file} -> foldername segment 2 = auth.uid()
-- 2. Unassigned neutral structure: unassigned/{userId}/{file} -> foldername segment 2 = auth.uid()
-- 3. Legacy backward-compatible structure: {userId}/{file} -> foldername segment 1 = auth.uid()
-- ============================================================================

-- 1. Create or ensure private storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'student-id-cards',
  'student-id-cards',
  false,
  5242880, -- 5 Megabytes
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- 2. Ensure RLS is enabled on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- 3. Storage Policy: Authenticated users can only upload files into their own userId subfolder
CREATE POLICY "Users can upload their own ID card"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'student-id-cards' AND
  (
    -- Team-aware path: {teamId}/{userId}/{filename}
    (storage.foldername(name))[2] = auth.uid()::text
    OR
    -- Legacy path: {userId}/{filename}
    (storage.foldername(name))[1] = auth.uid()::text
  )
);

-- 4. Storage Policy: Authenticated users can only read files from their own userId subfolder
CREATE POLICY "Users can view their own ID card"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'student-id-cards' AND
  (
    -- Team-aware path: {teamId}/{userId}/{filename}
    (storage.foldername(name))[2] = auth.uid()::text
    OR
    -- Legacy path: {userId}/{filename}
    (storage.foldername(name))[1] = auth.uid()::text
  )
);

-- 5. Storage Policy: Authenticated users can update their own file
CREATE POLICY "Users can update their own ID card"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'student-id-cards' AND
  (
    (storage.foldername(name))[2] = auth.uid()::text
    OR
    (storage.foldername(name))[1] = auth.uid()::text
  )
);

-- 6. Storage Policy: Authenticated users can delete their own file
CREATE POLICY "Users can delete their own ID card"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'student-id-cards' AND
  (
    (storage.foldername(name))[2] = auth.uid()::text
    OR
    (storage.foldername(name))[1] = auth.uid()::text
  )
);
