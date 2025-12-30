import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/layouts/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, Building2, MapPin, Calendar, Users, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { InspectionsTable } from "@/components/admin/InspectionsTable";
import { Badge } from "@/components/ui/badge";

interface UniversityData {
  id: string;
  name: string;
  location: string;
  total_rooms: number;
  nxtwave_boys_hostel_rooms: number;
  nxtwave_girls_hostel_rooms: number;
  opening_date: string | null;
  contact_person: string | null;
  contact_email: string | null;
  contact_phone: string | null;
}

interface UniversityStats {
  totalInspected: number;
  avgScore: number;
  readyRooms: number;
  criticalIssues: number;
  inspectionProgress: number;
}

export default function UniversityDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [university, setUniversity] = useState<UniversityData | null>(null);
  const [stats, setStats] = useState<UniversityStats>({
    totalInspected: 0,
    avgScore: 0,
    readyRooms: 0,
    criticalIssues: 0,
    inspectionProgress: 0,
  });
  const [inspections, setInspections] = useState<any[]>([]);
  const [issues, setIssues] = useState<any[]>([]);

  useEffect(() => {
    if (id) {
      fetchUniversityData();
    }
  }, [id]);

  const fetchUniversityData = async () => {
    try {
      setLoading(true);

      // Fetch university details
      const { data: uniData, error: uniError } = await supabase
        .from('universities')
        .select('*')
        .eq('id', id)
        .single();

      if (uniError) throw uniError;
      setUniversity(uniData);

      // Fetch inspections for this university
      const { data: inspectionsData, error: inspError } = await supabase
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
        .eq('rooms.university_id', id)
        .order('created_at', { ascending: false });

      if (inspError) throw inspError;

      // Fetch issues for this university
      const { data: issuesData } = await supabase
        .from('issues')
        .select('*')
        .in('inspection_id', inspectionsData?.map(i => i.id) || []);

      // Fetch inspector profiles
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, full_name');

      const profileMap = new Map(profilesData?.map(p => [p.id, p.full_name]) || []);

      // Sort inspections by date descending to get latest first
      const sortedInspections = [...(inspectionsData || [])].sort(
        (a, b) => new Date(b.inspection_date).getTime() - new Date(a.inspection_date).getTime()
      );

      // Get unique rooms for stats (only count latest inspection per room)
      const latestInspectionByRoom = new Map<string, any>();
      sortedInspections.forEach(i => {
        if (!latestInspectionByRoom.has(i.room_id) && (i.status === 'submitted' || i.status === 'approved')) {
          latestInspectionByRoom.set(i.room_id, i);
        }
      });

      // Process inspections - only show latest inspection per room (deduplication)
      const seenRooms = new Set<string>();
      const processedInspections = sortedInspections
        .filter(i => {
          if (seenRooms.has(i.room_id)) {
            return false;
          }
          seenRooms.add(i.room_id);
          return true;
        })
        .map(i => {
          const inspIssues = issuesData?.filter(issue => issue.inspection_id === i.id) || [];
          const aiAnalysis = i.ai_analysis as any;
          return {
            id: i.id,
            roomNumber: i.rooms.room_number,
            roomId: i.room_id,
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
            criticalCount: inspIssues.filter(issue => issue.severity === 'critical').length,
            highCount: inspIssues.filter(issue => issue.severity === 'high').length,
            mediumCount: inspIssues.filter(issue => issue.severity === 'medium').length,
            lowCount: inspIssues.filter(issue => issue.severity === 'low').length,
            photoCount: 0,
            videoCount: 0,
            aiAnalysis: aiAnalysis ? {
              sharing: aiAnalysis.sharing,
              hasAc: aiAnalysis.hasAc,
              hostelType: aiAnalysis.hostelType
            } : undefined
          };
        });

      setInspections(processedInspections);
      setIssues(issuesData || []);

      // Calculate stats using unique rooms only
      const uniqueCompletedRooms = Array.from(latestInspectionByRoom.values());
      
      const avgScore = uniqueCompletedRooms.length > 0
        ? Math.round(uniqueCompletedRooms.reduce((sum, i) => sum + (i.overall_score || 0), 0) / uniqueCompletedRooms.length)
        : 0;

      const nxtwaveRooms = (uniData.nxtwave_boys_hostel_rooms || 0) + (uniData.nxtwave_girls_hostel_rooms || 0);

      setStats({
        totalInspected: uniqueCompletedRooms.length, // Unique rooms inspected
        avgScore,
        readyRooms: uniqueCompletedRooms.filter(i => (i.overall_score || 0) >= 90).length,
        criticalIssues: uniqueCompletedRooms.filter(i => (i.overall_score || 0) < 70).length,
        inspectionProgress: nxtwaveRooms > 0 ? Math.round((uniqueCompletedRooms.length / nxtwaveRooms) * 100) : 0,
      });

    } catch (error: any) {
      console.error('Error fetching university data:', error);
      toast.error('Failed to load university details');
      navigate('/admin/dashboard');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="University Details">
        <div className="space-y-6">
          <Skeleton className="h-32 w-full" />
          <div className="grid grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!university) {
    return null;
  }

  const daysUntilOpening = university.opening_date
    ? Math.ceil((new Date(university.opening_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  return (
    <DashboardLayout title={university.name}>
      <div className="space-y-6">
        {/* Back Button */}
        <Button variant="ghost" onClick={() => navigate('/admin/dashboard')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Dashboard
        </Button>

        {/* University Header */}
        <Card className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white">
          <CardContent className="p-8">
            <div className="flex items-start justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Building2 className="h-8 w-8" />
                  <h1 className="text-4xl font-bold">{university.name}</h1>
                </div>
                
                <div className="flex items-center gap-6 text-blue-100">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    <span>{university.location}</span>
                  </div>
                  {university.opening_date && (
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      <span>Opening: {new Date(university.opening_date).toLocaleDateString()}</span>
                      {daysUntilOpening !== null && daysUntilOpening > 0 && (
                        <Badge className={`ml-2 ${daysUntilOpening < 7 ? 'bg-red-500' : 'bg-yellow-500'}`}>
                          {daysUntilOpening} days
                        </Badge>
                      )}
                    </div>
                  )}
                </div>

                {university.contact_person && (
                  <div className="flex items-center gap-2 text-blue-100">
                    <Users className="h-4 w-4" />
                    <span>{university.contact_person}</span>
                    {university.contact_email && (
                      <span className="ml-2">• {university.contact_email}</span>
                    )}
                    {university.contact_phone && (
                      <span className="ml-2">• {university.contact_phone}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="text-right">
                <p className="text-blue-100 text-sm">NxtWave Assigned Rooms</p>
                <div className="flex items-center gap-4 justify-end">
                  <div className="text-center">
                    <p className="text-sm text-blue-200">👨 Boys</p>
                    <p className="text-4xl font-bold">{university.nxtwave_boys_hostel_rooms}</p>
                  </div>
                  <div className="text-5xl">+</div>
                  <div className="text-center">
                    <p className="text-sm text-blue-200">👩 Girls</p>
                    <p className="text-4xl font-bold">{university.nxtwave_girls_hostel_rooms}</p>
                  </div>
                  <div className="text-5xl">=</div>
                  <div className="text-center">
                    <p className="text-sm text-blue-200">Total</p>
                    <p className="text-6xl font-bold">{university.nxtwave_boys_hostel_rooms + university.nxtwave_girls_hostel_rooms}</p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="bg-gradient-to-br from-green-500 to-green-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm opacity-90">Inspected</p>
                  <p className="text-3xl font-bold mt-1">{stats.totalInspected}</p>
                  <p className="text-sm opacity-75">{stats.inspectionProgress}% complete</p>
                </div>
                <TrendingUp className="h-12 w-12 opacity-80" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm opacity-90">Avg Score</p>
                  <p className="text-3xl font-bold mt-1">{stats.avgScore}%</p>
                </div>
                <div className="text-4xl">
                  {stats.avgScore >= 90 ? '🟢' : stats.avgScore >= 70 ? '🟡' : '🔴'}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-emerald-500 to-emerald-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm opacity-90">Ready Rooms</p>
                  <p className="text-3xl font-bold mt-1">{stats.readyRooms}</p>
                  <p className="text-sm opacity-75">Score ≥ 90%</p>
                </div>
                <div className="text-4xl">✅</div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-red-500 to-red-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm opacity-90">Critical Issues</p>
                  <p className="text-3xl font-bold mt-1">{stats.criticalIssues}</p>
                  <p className="text-sm opacity-75">Rooms with issues</p>
                </div>
                <div className="text-4xl">🚨</div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="inspections" className="space-y-4">
          <TabsList>
            <TabsTrigger value="inspections">All Inspections</TabsTrigger>
            <TabsTrigger value="issues">Issues ({issues.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="inspections">
            <Card>
              <CardHeader>
                <CardTitle>Inspection History</CardTitle>
              </CardHeader>
              <CardContent>
                <InspectionsTable inspections={inspections} loading={false} onRefresh={fetchUniversityData} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="issues">
            <Card>
              <CardHeader>
                <CardTitle>All Issues</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {issues.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">No issues found</p>
                  ) : (
                    <div className="space-y-3">
                      {issues.map(issue => (
                        <div key={issue.id} className="border rounded-lg p-4">
                          <div className="flex items-start justify-between">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <h4 className="font-semibold">{issue.title}</h4>
                                <Badge variant={
                                  issue.severity === 'critical' ? 'destructive' :
                                  issue.severity === 'high' ? 'default' :
                                  'secondary'
                                }>
                                  {issue.severity}
                                </Badge>
                                <Badge variant="outline">{issue.status}</Badge>
                              </div>
                              <p className="text-sm text-muted-foreground">{issue.description}</p>
                              <p className="text-xs text-muted-foreground">
                                Category: {issue.category} • {new Date(issue.created_at).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
