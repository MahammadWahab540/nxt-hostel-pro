-- Update RLS policies to grant managers similar permissions as super_admins

-- Universities: Managers can view and manage all universities (but not delete)
CREATE POLICY "Managers can view all universities"
ON public.universities
FOR SELECT
USING (has_role(auth.uid(), 'manager'::app_role));

CREATE POLICY "Managers can update universities"
ON public.universities
FOR UPDATE
USING (has_role(auth.uid(), 'manager'::app_role));

-- Rooms: Managers can view all rooms
CREATE POLICY "Managers can view all rooms"
ON public.rooms
FOR SELECT
USING (has_role(auth.uid(), 'manager'::app_role));

-- Inspections: Managers can view all inspections
CREATE POLICY "Managers can view all inspections"
ON public.inspections
FOR SELECT
USING (has_role(auth.uid(), 'manager'::app_role));

-- Issues: Managers can view and update all issues
CREATE POLICY "Managers can view all issues"
ON public.issues
FOR SELECT
USING (has_role(auth.uid(), 'manager'::app_role));

CREATE POLICY "Managers can update issues"
ON public.issues
FOR UPDATE
USING (has_role(auth.uid(), 'manager'::app_role));

-- Inspection Media: Managers can view all media
CREATE POLICY "Managers can view all media"
ON public.inspection_media
FOR SELECT
USING (has_role(auth.uid(), 'manager'::app_role));

-- User Roles: Managers can view all roles and insert new ones (to create users)
CREATE POLICY "Managers can view all roles"
ON public.user_roles
FOR SELECT
USING (has_role(auth.uid(), 'manager'::app_role));

CREATE POLICY "Managers can insert user roles"
ON public.user_roles
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'manager'::app_role) 
  AND role != 'super_admin'::app_role  -- Managers cannot create super_admins
);