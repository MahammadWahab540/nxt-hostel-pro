-- Enable realtime for inspections table
ALTER PUBLICATION supabase_realtime ADD TABLE public.inspections;

-- Enable realtime for issues table  
ALTER PUBLICATION supabase_realtime ADD TABLE public.issues;

-- Enable realtime for rooms table
ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;

-- Enable realtime for universities table
ALTER PUBLICATION supabase_realtime ADD TABLE public.universities;