-- Add separate columns for boys and girls hostel room assignments
ALTER TABLE universities 
  DROP COLUMN IF EXISTS nxtwave_assigned_rooms;

ALTER TABLE universities 
  ADD COLUMN nxtwave_boys_hostel_rooms integer DEFAULT 0,
  ADD COLUMN nxtwave_girls_hostel_rooms integer DEFAULT 0;