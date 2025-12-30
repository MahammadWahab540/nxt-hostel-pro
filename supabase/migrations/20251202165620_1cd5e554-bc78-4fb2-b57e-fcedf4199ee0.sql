-- Create inspector_assignments table to track which universities are assigned to which inspectors
CREATE TABLE public.inspector_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspector_id uuid NOT NULL,
  university_id uuid NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  assigned_by uuid NOT NULL,
  assigned_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (inspector_id, university_id)
);

-- Enable RLS
ALTER TABLE public.inspector_assignments ENABLE ROW LEVEL SECURITY;

-- Function to check if inspector is assigned to a university
CREATE OR REPLACE FUNCTION public.is_inspector_assigned_to_university(_inspector_id uuid, _university_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.inspector_assignments
    WHERE inspector_id = _inspector_id
      AND university_id = _university_id
  )
$$;

-- RLS Policies for inspector_assignments

-- Super admins can do anything
CREATE POLICY "Super admins can manage all assignments"
ON public.inspector_assignments
FOR ALL
USING (has_role(auth.uid(), 'super_admin'::app_role));

-- Managers can manage assignments
CREATE POLICY "Managers can view all assignments"
ON public.inspector_assignments
FOR SELECT
USING (has_role(auth.uid(), 'manager'::app_role));

CREATE POLICY "Managers can create assignments"
ON public.inspector_assignments
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'manager'::app_role));

CREATE POLICY "Managers can delete assignments"
ON public.inspector_assignments
FOR DELETE
USING (has_role(auth.uid(), 'manager'::app_role));

-- Inspectors can view their own assignments
CREATE POLICY "Inspectors can view their own assignments"
ON public.inspector_assignments
FOR SELECT
USING (inspector_id = auth.uid());

-- Update universities RLS policy for inspectors to only see assigned universities
DROP POLICY IF EXISTS "Inspectors can view all universities" ON public.universities;

CREATE POLICY "Inspectors can view assigned universities"
ON public.universities
FOR SELECT
USING (
  has_role(auth.uid(), 'inspector'::app_role) 
  AND is_inspector_assigned_to_university(auth.uid(), id)
);

-- Update rooms RLS policy for inspectors to only see rooms from assigned universities
DROP POLICY IF EXISTS "Inspectors can view all rooms" ON public.rooms;

CREATE POLICY "Inspectors can view rooms from assigned universities"
ON public.rooms
FOR SELECT
USING (
  has_role(auth.uid(), 'inspector'::app_role)
  AND is_inspector_assigned_to_university(auth.uid(), university_id)
);

-- Update inspector's insert policy for rooms to only allow for assigned universities
DROP POLICY IF EXISTS "Inspectors can create rooms during inspection" ON public.rooms;

CREATE POLICY "Inspectors can create rooms for assigned universities"
ON public.rooms
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'inspector'::app_role)
  AND is_inspector_assigned_to_university(auth.uid(), university_id)
);

-- Update universities update policy for inspectors
DROP POLICY IF EXISTS "Inspectors can update nxtwave_assigned_rooms" ON public.universities;

CREATE POLICY "Inspectors can update assigned universities"
ON public.universities
FOR UPDATE
USING (
  has_role(auth.uid(), 'inspector'::app_role)
  AND is_inspector_assigned_to_university(auth.uid(), id)
)
WITH CHECK (
  has_role(auth.uid(), 'inspector'::app_role)
  AND is_inspector_assigned_to_university(auth.uid(), id)
);