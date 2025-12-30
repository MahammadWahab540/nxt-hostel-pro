import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/layouts/DashboardLayout";
import { Card } from "@/components/ui/card";
import { InspectionsTable, InspectionData } from "@/components/admin/InspectionsTable";
import { supabase } from "@/integrations/supabase/client";

export default function InspectedRooms() {
  const [loading, setLoading] = useState(true);
  const [inspections, setInspections] = useState<InspectionData[]>([]);

  useEffect(() => {
    fetchInspectedRooms();
  }, []);

  const fetchInspectedRooms = async () => {
    try {
      setLoading(true);

      const { data: inspectionsData } = await supabase
        .from('inspections')
        .select(`
          *,
          rooms!inner(
            id,
            room_number,
            room_type,
            capacity,
            has_ac,
            universities!inner(id, name, location)
          )
        `)
        .in('status', ['submitted', 'approved'])
        .order('created_at', { ascending: false });

      const { data: issuesData } = await supabase
        .from('issues')
        .select('*');

      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, full_name');

      const profileMap = new Map(profilesData?.map(p => [p.id, p.full_name]) || []);

      const tableData: InspectionData[] = inspectionsData?.map(i => {
        const issues = issuesData?.filter(issue => issue.inspection_id === i.id) || [];
        const aiAnalysis = i.ai_analysis as any;
        return {
          id: i.id,
          roomId: i.room_id,
          roomNumber: i.rooms.room_number,
          university: i.rooms.universities.name,
          location: i.rooms.universities.location,
          inspectionDate: i.inspection_date,
          inspector: {
            id: i.inspector_id,
            name: profileMap.get(i.inspector_id) || 'Unknown'
          },
          roomType: i.rooms.room_type,
          hasAC: i.rooms.has_ac,
          capacity: i.rooms.capacity,
          score: i.overall_score || 0,
          status: i.status,
          criticalCount: issues.filter(issue => issue.severity === 'critical').length,
          highCount: issues.filter(issue => issue.severity === 'high').length,
          mediumCount: issues.filter(issue => issue.severity === 'medium').length,
          lowCount: issues.filter(issue => issue.severity === 'low').length,
          photoCount: 0,
          videoCount: 0,
          aiAnalysis: aiAnalysis ? {
            sharing: aiAnalysis.sharing,
            hasAc: aiAnalysis.hasAc,
            hostelType: aiAnalysis.hostelType
          } : undefined
        };
      }) || [];

      setInspections(tableData);
    } catch (error) {
      console.error('Error fetching inspected rooms:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout title="All Inspected Rooms">
      <Card className="p-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold">All Inspected Rooms</h2>
          <p className="text-muted-foreground mt-1">
            Complete list of all rooms that have been inspected across all universities
          </p>
        </div>

        <InspectionsTable inspections={inspections} loading={loading} onRefresh={fetchInspectedRooms} />
      </Card>
    </DashboardLayout>
  );
}
