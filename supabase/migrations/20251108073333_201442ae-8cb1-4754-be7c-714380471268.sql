-- Create user role enum
CREATE TYPE public.app_role AS ENUM ('super_admin', 'university_admin', 'inspector');

-- Create room type enum
CREATE TYPE public.room_type AS ENUM (
  '2_sharing_ac',
  '2_sharing_non_ac',
  '3_sharing_ac',
  '3_sharing_non_ac',
  '4_sharing_ac',
  '4_sharing_non_ac'
);

-- Create issue severity enum
CREATE TYPE public.issue_severity AS ENUM ('critical', 'high', 'medium', 'low');

-- Create issue status enum
CREATE TYPE public.issue_status AS ENUM ('open', 'in_progress', 'resolved');

-- Create inspection status enum
CREATE TYPE public.inspection_status AS ENUM ('draft', 'submitted', 'approved', 'requires_reinspection');

-- Create profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create user_roles table (separate for security)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  university_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, role)
);

-- Create universities table
CREATE TABLE public.universities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  total_rooms INTEGER NOT NULL DEFAULT 0,
  opening_date DATE,
  contact_person TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create rooms table
CREATE TABLE public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  room_number TEXT NOT NULL,
  room_type public.room_type NOT NULL,
  floor INTEGER NOT NULL,
  capacity INTEGER NOT NULL,
  price_per_semester DECIMAL(10,2) NOT NULL,
  has_ac BOOLEAN NOT NULL,
  current_status TEXT DEFAULT 'not_inspected',
  latest_score INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(university_id, room_number)
);

-- Create inspections table
CREATE TABLE public.inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  inspector_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  inspection_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status public.inspection_status NOT NULL DEFAULT 'draft',
  overall_score INTEGER CHECK (overall_score >= 0 AND overall_score <= 100),
  ai_analysis JSONB,
  manual_checklist JSONB,
  notes TEXT,
  is_reinspection BOOLEAN NOT NULL DEFAULT FALSE,
  parent_inspection_id UUID REFERENCES public.inspections(id),
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create inspection_media table
CREATE TABLE public.inspection_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id UUID NOT NULL REFERENCES public.inspections(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('photo', 'video', 'voice')),
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB
);

-- Create issues table
CREATE TABLE public.issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id UUID NOT NULL REFERENCES public.inspections(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  severity public.issue_severity NOT NULL,
  status public.issue_status NOT NULL DEFAULT 'open',
  category TEXT NOT NULL,
  estimated_fix_cost DECIMAL(10,2),
  estimated_fix_time INTEGER,
  evidence_media_ids UUID[],
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX idx_user_roles_university_id ON public.user_roles(university_id);
CREATE INDEX idx_rooms_university_id ON public.rooms(university_id);
CREATE INDEX idx_inspections_room_id ON public.inspections(room_id);
CREATE INDEX idx_inspections_inspector_id ON public.inspections(inspector_id);
CREATE INDEX idx_inspections_date ON public.inspections(inspection_date);
CREATE INDEX idx_inspection_media_inspection_id ON public.inspection_media(inspection_id);
CREATE INDEX idx_issues_inspection_id ON public.issues(inspection_id);
CREATE INDEX idx_issues_room_id ON public.issues(room_id);
CREATE INDEX idx_issues_status ON public.issues(status);

-- Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.universities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspection_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;

-- Security definer function to check user role
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Security definer function to get user's university
CREATE OR REPLACE FUNCTION public.get_user_university(_user_id UUID)
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT university_id
  FROM public.user_roles
  WHERE user_id = _user_id AND role = 'university_admin'
  LIMIT 1
$$;

-- RLS Policies for profiles
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

-- RLS Policies for user_roles
CREATE POLICY "Super admins can view all roles"
  ON public.user_roles FOR SELECT
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT
  USING (auth.uid() = user_id);

-- RLS Policies for universities
CREATE POLICY "Super admins can do anything with universities"
  ON public.universities FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "University admins can view their university"
  ON public.universities FOR SELECT
  USING (id = public.get_user_university(auth.uid()));

CREATE POLICY "Inspectors can view all universities"
  ON public.universities FOR SELECT
  USING (public.has_role(auth.uid(), 'inspector'));

-- RLS Policies for rooms
CREATE POLICY "Super admins can do anything with rooms"
  ON public.rooms FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "University admins can view their rooms"
  ON public.rooms FOR SELECT
  USING (university_id = public.get_user_university(auth.uid()));

CREATE POLICY "Inspectors can view all rooms"
  ON public.rooms FOR SELECT
  USING (public.has_role(auth.uid(), 'inspector'));

-- RLS Policies for inspections
CREATE POLICY "Super admins can view all inspections"
  ON public.inspections FOR SELECT
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Inspectors can manage their own inspections"
  ON public.inspections FOR ALL
  USING (inspector_id = auth.uid());

CREATE POLICY "University admins can view their university's inspections"
  ON public.inspections FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.rooms
      WHERE rooms.id = inspections.room_id
        AND rooms.university_id = public.get_user_university(auth.uid())
    )
  );

-- RLS Policies for inspection_media
CREATE POLICY "Super admins can view all media"
  ON public.inspection_media FOR SELECT
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Inspectors can manage media for their inspections"
  ON public.inspection_media FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.inspections
      WHERE inspections.id = inspection_media.inspection_id
        AND inspections.inspector_id = auth.uid()
    )
  );

CREATE POLICY "University admins can view media for their university"
  ON public.inspection_media FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.inspections
      JOIN public.rooms ON rooms.id = inspections.room_id
      WHERE inspections.id = inspection_media.inspection_id
        AND rooms.university_id = public.get_user_university(auth.uid())
    )
  );

-- RLS Policies for issues
CREATE POLICY "Super admins can do anything with issues"
  ON public.issues FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Inspectors can manage issues from their inspections"
  ON public.issues FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.inspections
      WHERE inspections.id = issues.inspection_id
        AND inspections.inspector_id = auth.uid()
    )
  );

CREATE POLICY "University admins can view and update their university's issues"
  ON public.issues FOR SELECT
  USING (room_id IN (
    SELECT id FROM public.rooms
    WHERE university_id = public.get_user_university(auth.uid())
  ));

CREATE POLICY "University admins can update issue status"
  ON public.issues FOR UPDATE
  USING (room_id IN (
    SELECT id FROM public.rooms
    WHERE university_id = public.get_user_university(auth.uid())
  ));

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_universities_updated_at
  BEFORE UPDATE ON public.universities
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_rooms_updated_at
  BEFORE UPDATE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_inspections_updated_at
  BEFORE UPDATE ON public.inspections
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_issues_updated_at
  BEFORE UPDATE ON public.issues
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger to automatically create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'User')
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Create storage bucket for inspection media
INSERT INTO storage.buckets (id, name, public)
VALUES ('inspection-media', 'inspection-media', false)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS policies
CREATE POLICY "Super admins can access all media"
  ON storage.objects FOR ALL
  USING (bucket_id = 'inspection-media' AND public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Inspectors can upload media"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'inspection-media' AND public.has_role(auth.uid(), 'inspector'));

CREATE POLICY "Inspectors can view media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'inspection-media' AND public.has_role(auth.uid(), 'inspector'));

CREATE POLICY "University admins can view media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'inspection-media' AND public.has_role(auth.uid(), 'university_admin'));