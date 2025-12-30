import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/layouts/DashboardLayout";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";

interface UniversityData {
  id: string;
  name: string;
  location: string;
  totalRooms: number;
  inspectedCount: number;
  inspectedPercentage: number;
  avgScore: number;
  criticalCount: number;
  readyCount: number;
  openingDate: string | null;
}

export default function AllUniversities() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [universities, setUniversities] = useState<UniversityData[]>([]);

  useEffect(() => {
    fetchUniversities();
  }, []);

  const fetchUniversities = async () => {
    try {
      setLoading(true);

      const { data: uniData } = await supabase
        .from('universities')
        .select('*')
        .order('name');

      const { data: inspectionsData } = await supabase
        .from('inspections')
        .select(`
          *,
          rooms!inner(
            id,
            university_id,
            universities!inner(id, name)
          )
        `)
        .in('status', ['submitted', 'approved']);

      const universitiesWithStats: UniversityData[] = uniData?.map(uni => {
        const uniInspections = inspectionsData?.filter(i => i.rooms.university_id === uni.id) || [];
        const nxtwaveRooms = (uni.nxtwave_boys_hostel_rooms || 0) + (uni.nxtwave_girls_hostel_rooms || 0);
        const totalPossibleScore = nxtwaveRooms * 100;
        const totalAchievedScore = uniInspections.reduce((sum, i) => sum + (i.overall_score || 0), 0);
        const avgScore = totalPossibleScore > 0 ? Math.round((totalAchievedScore / totalPossibleScore) * 100) : 0;

        return {
          id: uni.id,
          name: uni.name,
          location: uni.location,
          totalRooms: nxtwaveRooms,
          inspectedCount: uniInspections.length,
          inspectedPercentage: nxtwaveRooms > 0 ? Math.round((uniInspections.length / nxtwaveRooms) * 100) : 0,
          avgScore,
          criticalCount: uniInspections.filter(i => (i.overall_score || 0) < 70).length,
          readyCount: uniInspections.filter(i => (i.overall_score || 0) >= 90).length,
          openingDate: uni.opening_date
        };
      }) || [];

      universitiesWithStats.sort((a, b) => b.avgScore - a.avgScore);
      setUniversities(universitiesWithStats);
    } catch (error) {
      console.error('Error fetching universities:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (avgScore: number) => {
    if (avgScore >= 90) return <Badge className="bg-green-500">Excellent</Badge>;
    if (avgScore >= 70) return <Badge className="bg-yellow-500">Good</Badge>;
    if (avgScore >= 50) return <Badge className="bg-orange-500">Needs Improvement</Badge>;
    return <Badge className="bg-red-500">Critical</Badge>;
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return "text-green-600 font-bold";
    if (score >= 70) return "text-yellow-600 font-bold";
    return "text-red-600 font-bold";
  };

  return (
    <DashboardLayout title="All Universities">
      <Card className="p-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold">All Universities by Performance</h2>
          <p className="text-muted-foreground mt-1">
            Universities sorted by overall completion score
          </p>
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>University & Location</TableHead>
                  <TableHead className="text-center">NxtWave Rooms</TableHead>
                  <TableHead className="text-center">Inspected</TableHead>
                  <TableHead className="text-center">Avg Score</TableHead>
                  <TableHead className="text-center">Critical Rooms</TableHead>
                  <TableHead className="text-center">Ready Rooms</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {universities.map(uni => (
                  <TableRow 
                    key={uni.id}
                    className="hover:bg-muted/50 cursor-pointer"
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      navigate(`/admin/university/${uni.id}`);
                    }}
                  >
                    <TableCell>
                      <div>
                        <div className="font-bold">{uni.name}</div>
                        <div className="text-sm text-muted-foreground">{uni.location}</div>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">{uni.totalRooms}</TableCell>
                    <TableCell className="text-center">
                      <div>
                        <div className="font-bold">{uni.inspectedCount}</div>
                        <div className="text-xs text-muted-foreground">{uni.inspectedPercentage}%</div>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      {uni.inspectedCount > 0 ? (
                        <div className="flex flex-col items-center gap-1">
                          <span className={getScoreColor(uni.avgScore)}>{uni.avgScore}%</span>
                          {getStatusBadge(uni.avgScore)}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">N/A</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {uni.criticalCount > 0 ? (
                        <Badge variant="destructive">{uni.criticalCount}</Badge>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge className="bg-green-500">{uni.readyCount}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        size="sm" 
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/admin/university/${uni.id}`);
                        }}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View Details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </DashboardLayout>
  );
}
