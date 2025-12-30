-- Add nxtwave_assigned_rooms column to universities table
ALTER TABLE public.universities 
ADD COLUMN nxtwave_assigned_rooms INTEGER DEFAULT 0;

-- Add policy for inspectors to update nxtwave_assigned_rooms
CREATE POLICY "Inspectors can update nxtwave_assigned_rooms"
ON public.universities 
FOR UPDATE
USING (has_role(auth.uid(), 'inspector'::app_role))
WITH CHECK (has_role(auth.uid(), 'inspector'::app_role));