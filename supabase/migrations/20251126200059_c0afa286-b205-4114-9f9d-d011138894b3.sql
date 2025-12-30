-- Allow university admins to update their own university's total_rooms
CREATE POLICY "University admins can update their university"
ON public.universities 
FOR UPDATE
USING (id = get_user_university(auth.uid()))
WITH CHECK (id = get_user_university(auth.uid()));