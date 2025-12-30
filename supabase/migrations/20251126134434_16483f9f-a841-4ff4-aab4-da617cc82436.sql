-- Make inspection-media bucket public for report viewing
UPDATE storage.buckets SET public = true WHERE id = 'inspection-media';

-- Add policy for public read access to inspection media
CREATE POLICY "Public can view inspection media"
ON storage.objects FOR SELECT
USING (bucket_id = 'inspection-media');

-- Add policy for inspectors to upload media
CREATE POLICY "Inspectors can upload inspection media"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'inspection-media' 
  AND auth.uid() IS NOT NULL
);