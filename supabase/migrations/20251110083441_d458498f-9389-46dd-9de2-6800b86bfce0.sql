-- Allow inspectors to insert new rooms when starting inspections
CREATE POLICY "Inspectors can create rooms during inspection"
ON public.rooms
FOR INSERT
TO authenticated
WITH CHECK (has_role(auth.uid(), 'inspector'::app_role));