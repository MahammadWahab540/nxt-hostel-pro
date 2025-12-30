import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/layouts/DashboardLayout";
import { GlobalStatsCards } from "@/components/admin/GlobalStatsCards";
import { useAuth } from "@/contexts/AuthContext";
import { AdvancedFilters, FilterOptions } from "@/components/admin/AdvancedFilters";
import { InspectionsTable, InspectionData } from "@/components/admin/InspectionsTable";
import { AnalyticsCharts } from "@/components/admin/AnalyticsCharts";
import { ReportGenerator } from "@/components/admin/ReportGenerator";
import { supabase } from "@/integrations/supabase/client";
import { useCriticalIssueNotifications } from "@/hooks/useCriticalIssueNotifications";
import { ReportData } from "@/utils/reportGenerator";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eye, UserPlus, ClipboardList } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { OpeningTimelineNotification } from "@/components/admin/OpeningTimelineNotification";
interface UniversityPerformance {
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
  daysUntilOpening: number;
}
export default function AdminDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    userRole
  } = useAuth();
  useCriticalIssueNotifications({});
  const [loading, setLoading] = useState(true);
  const [statsData, setStatsData] = useState({
    totalUniversities: 0,
    totalInspections: 0,
    criticalIssues: 0,
    readyRooms: 0,
    totalRooms: 0,
    newUniversitiesThisMonth: 0
  });

  // Handle navigation state for opening history from report back button
  const [initialHistoryState, setInitialHistoryState] = useState<{
    open: boolean;
    roomId: string;
    roomNumber: string;
    universityName: string;
  } | undefined>(undefined);
  useEffect(() => {
    const state = location.state as {
      openHistory?: boolean;
      roomId?: string;
      roomNumber?: string;
      universityName?: string;
    } | null;
    if (state?.openHistory && state?.roomId) {
      setInitialHistoryState({
        open: true,
        roomId: state.roomId,
        roomNumber: state.roomNumber || '',
        universityName: state.universityName || ''
      });
      // Clear the state so it doesn't re-open on refresh
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);
  const [filters, setFilters] = useState<FilterOptions>({
    universityIds: [],
    status: [],
    dateFrom: "",
    dateTo: "",
    inspectorId: "",
    minScore: 0,
    maxScore: 100,
    issueSeverity: []
  });
  const [universities, setUniversities] = useState<Array<{
    id: string;
    name: string;
  }>>([]);
  const [universityPerformance, setUniversityPerformance] = useState<UniversityPerformance[]>([]);
  const [inspectors, setInspectors] = useState<Array<{
    id: string;
    name: string;
    inspectionCount: number;
  }>>([]);
  const [inspections, setInspections] = useState<InspectionData[]>([]);
  const [filteredInspections, setFilteredInspections] = useState<InspectionData[]>([]);

  // Analytics data
  const [progressData, setProgressData] = useState<any[]>([]);
  const [scoreDistribution, setScoreDistribution] = useState<any[]>([]);
  const [issuesByCategory, setIssuesByCategory] = useState<any[]>([]);
  const [universityComparison, setUniversityComparison] = useState<any[]>([]);
  useEffect(() => {
    fetchAllData();

    // Real-time subscriptions
    const channel = supabase.channel('admin-dashboard').on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'inspections'
    }, () => {
      fetchAllData();
    }).on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'issues'
    }, () => {
      fetchAllData();
    }).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);
  useEffect(() => {
    applyFilters();
  }, [filters, inspections]);
  const fetchAllData = async () => {
    try {
      setLoading(true);

      // Fetch universities
      const {
        data: uniData
      } = await supabase.from('universities').select('*').order('name');
      setUniversities(uniData?.map(u => ({
        id: u.id,
        name: u.name
      })) || []);

      // Fetch all inspections with related data
      const {
        data: inspectionsData
      } = await supabase.from('inspections').select(`
          *,
          rooms!inner(
            id,
            room_number,
            room_type,
            capacity,
            has_ac,
            universities!inner(id, name, location)
          )
        `).order('created_at', {
        ascending: false
      });

      // Fetch issues
      const {
        data: issuesData
      } = await supabase.from('issues').select('*');

      // Fetch inspector profiles
      const {
        data: profilesData
      } = await supabase.from('profiles').select('id, full_name');
      const profileMap = new Map(profilesData?.map(p => [p.id, p.full_name]) || []);

      // Sort inspections by date descending to get latest first
      const sortedInspections = [...(inspectionsData || [])].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      // Get unique rooms for stats (only count latest inspection per room)
      const latestInspectionByRoom = new Map<string, any>();
      sortedInspections.forEach(i => {
        if (!latestInspectionByRoom.has(i.room_id) && (i.status === 'submitted' || i.status === 'approved')) {
          latestInspectionByRoom.set(i.room_id, i);
        }
      });
      const uniqueCompletedRooms = Array.from(latestInspectionByRoom.values());

      // Calculate stats using separate boys and girls hostel rooms
      const totalNxtwaveRooms = uniData?.reduce((sum, u) => sum + (u.nxtwave_boys_hostel_rooms || 0) + (u.nxtwave_girls_hostel_rooms || 0), 0) || 0;
      const criticalIssuesCount = issuesData?.filter(issue => issue.severity === 'critical').length || 0;
      const readyRooms = uniqueCompletedRooms.filter(i => (i.overall_score || 0) >= 90);

      // Calculate new universities this month
      const now = new Date();
      const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const newThisMonth = uniData?.filter(u => new Date(u.created_at) >= firstDayOfMonth).length || 0;
      setStatsData({
        totalUniversities: uniData?.length || 0,
        totalInspections: uniqueCompletedRooms.length,
        // Unique rooms inspected
        criticalIssues: criticalIssuesCount,
        readyRooms: readyRooms.length,
        totalRooms: totalNxtwaveRooms,
        newUniversitiesThisMonth: newThisMonth
      });

      // Transform inspections for table - only show latest inspection per room
      const seenRooms = new Set<string>();
      const tableData: InspectionData[] = sortedInspections.filter(i => {
        if (seenRooms.has(i.room_id)) {
          return false;
        }
        seenRooms.add(i.room_id);
        return true;
      }).map(i => {
        const issues = issuesData?.filter(issue => issue.inspection_id === i.id) || [];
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
      });
      setInspections(tableData);

      // Calculate university performance using unique rooms only
      const perfData: UniversityPerformance[] = uniData?.map(uni => {
        // Get unique rooms for this university
        const uniRoomMap = new Map<string, any>();
        sortedInspections.forEach(i => {
          if (i.rooms.universities.id === uni.id && !uniRoomMap.has(i.room_id) && (i.status === 'submitted' || i.status === 'approved')) {
            uniRoomMap.set(i.room_id, i);
          }
        });
        const uniUniqueRooms = Array.from(uniRoomMap.values());

        // Calculate average score across unique inspected rooms
        const nxtwaveRooms = (uni.nxtwave_boys_hostel_rooms || 0) + (uni.nxtwave_girls_hostel_rooms || 0);
        const totalPossibleScore = nxtwaveRooms * 100;
        const totalAchievedScore = uniUniqueRooms.reduce((sum, i) => sum + (i.overall_score || 0), 0);
        const avgScore = totalPossibleScore > 0 ? Math.round(totalAchievedScore / totalPossibleScore * 100) : 0;
        const daysUntil = uni.opening_date ? Math.ceil((new Date(uni.opening_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : 0;
        return {
          id: uni.id,
          name: uni.name,
          location: uni.location,
          totalRooms: nxtwaveRooms,
          inspectedCount: uniUniqueRooms.length,
          // Unique rooms inspected
          inspectedPercentage: nxtwaveRooms > 0 ? Math.round(uniUniqueRooms.length / nxtwaveRooms * 100) : 0,
          avgScore,
          criticalCount: uniUniqueRooms.filter(i => (i.overall_score || 0) < 70).length,
          readyCount: uniUniqueRooms.filter(i => (i.overall_score || 0) >= 90).length,
          openingDate: uni.opening_date,
          daysUntilOpening: daysUntil
        };
      }) || [];
      setUniversityPerformance(perfData);

      // Calculate analytics data
      calculateAnalytics(uniqueCompletedRooms, issuesData || [], perfData);

      // Get inspector counts
      const inspectorCounts = new Map<string, number>();
      inspectionsData?.forEach(i => {
        inspectorCounts.set(i.inspector_id, (inspectorCounts.get(i.inspector_id) || 0) + 1);
      });
      const inspectorsList = Array.from(inspectorCounts.entries()).map(([id, count]) => ({
        id,
        name: profileMap.get(id) || 'Unknown',
        inspectionCount: count
      }));
      setInspectors(inspectorsList);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };
  const calculateAnalytics = (inspections: any[], issues: any[], universities: UniversityPerformance[]) => {
    // Progress over last 30 days
    const last30Days = Array.from({
      length: 30
    }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (29 - i));
      return date.toISOString().split('T')[0];
    });
    const progress = last30Days.map(date => {
      const dayInspections = inspections.filter(i => i.inspection_date.startsWith(date));
      return {
        date: new Date(date).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric'
        }),
        total: dayInspections.length,
        ready: dayInspections.filter(i => (i.overall_score || 0) >= 90).length,
        critical: dayInspections.filter(i => (i.overall_score || 0) < 70).length
      };
    });
    setProgressData(progress);

    // Score distribution
    const distribution = [{
      range: '0-49%',
      count: inspections.filter(i => (i.overall_score || 0) < 50).length
    }, {
      range: '50-69%',
      count: inspections.filter(i => (i.overall_score || 0) >= 50 && (i.overall_score || 0) < 70).length
    }, {
      range: '70-89%',
      count: inspections.filter(i => (i.overall_score || 0) >= 70 && (i.overall_score || 0) < 90).length
    }, {
      range: '90-100%',
      count: inspections.filter(i => (i.overall_score || 0) >= 90).length
    }];
    setScoreDistribution(distribution);

    // Issues by category
    const categoryCount = issues.reduce((acc, issue) => {
      acc[issue.category] = (acc[issue.category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const totalIssues = issues.length;
    const categoriesData = Object.entries(categoryCount).map(([category, count]) => ({
      category,
      count: Number(count),
      percentage: totalIssues > 0 ? Math.round(Number(count) / totalIssues * 100) : 0
    }));
    setIssuesByCategory(categoriesData);

    // University comparison
    const comparison = universities.filter(u => u.inspectedCount > 0).map(u => ({
      name: u.name.length > 20 ? u.name.substring(0, 17) + '...' : u.name,
      avgScore: u.avgScore
    })).sort((a, b) => b.avgScore - a.avgScore).slice(0, 10);
    setUniversityComparison(comparison);
  };
  const applyFilters = () => {
    let filtered = [...inspections];

    // University filter
    if (filters.universityIds.length > 0) {
      const uniNames = universities.filter(u => filters.universityIds.includes(u.id)).map(u => u.name);
      filtered = filtered.filter(i => uniNames.includes(i.university));
    }

    // Status filter - handle both actual status values and score-based pseudo-statuses
    if (filters.status.length > 0) {
      filtered = filtered.filter(i => {
        return filters.status.some(status => {
          // Actual database status values
          if (status === 'submitted' || status === 'approved' || status === 'draft' || status === 'requires_reinspection') {
            return i.status === status;
          }
          // Score-based pseudo-statuses
          if (status === 'ready') return i.score >= 90;
          if (status === 'needs_fixes') return i.score >= 70 && i.score < 90;
          if (status === 'critical') return i.score < 70;
          // Legacy status values (map to actual)
          if (status === 'completed') return i.status === 'submitted' || i.status === 'approved';
          if (status === 'in_progress') return i.status === 'draft';
          if (status === 'pending') return i.status === 'requires_reinspection';
          return false;
        });
      });
    }

    // Date filter
    if (filters.dateFrom) {
      filtered = filtered.filter(i => i.inspectionDate >= filters.dateFrom);
    }
    if (filters.dateTo) {
      filtered = filtered.filter(i => i.inspectionDate <= filters.dateTo);
    }

    // Inspector filter
    if (filters.inspectorId && filters.inspectorId !== 'all') {
      filtered = filtered.filter(i => i.inspector.id === filters.inspectorId);
    }

    // Score filter
    if (filters.minScore > 0 || filters.maxScore < 100) {
      filtered = filtered.filter(i => i.score >= filters.minScore && i.score <= filters.maxScore);
    }

    // Issue severity filter
    if (filters.issueSeverity.length > 0) {
      filtered = filtered.filter(i => {
        return filters.issueSeverity.some(severity => {
          if (severity === 'critical') return i.criticalCount > 0;
          if (severity === 'high') return i.highCount > 0;
          if (severity === 'medium') return i.mediumCount > 0;
          if (severity === 'low') return i.lowCount > 0;
          return false;
        });
      });
    }
    setFilteredInspections(filtered);
  };
  const handleGenerateReport = async (type: string, universityId: string | null, inspectorId: string | null, dateFrom: string, dateTo: string): Promise<ReportData> => {
    const university = universities.find(u => u.id === universityId);
    const uniPerf = universityPerformance.find(u => u.id === universityId);
    let reportInspections = inspections;
    if (universityId) {
      reportInspections = reportInspections.filter(i => universities.find(u => u.id === universityId)?.name === i.university);
    }
    return {
      universityName: university?.name || "All Universities",
      location: uniPerf?.location || "All Locations",
      totalRooms: uniPerf?.totalRooms || statsData.totalRooms,
      inspected: uniPerf?.inspectedCount || statsData.totalInspections,
      inspectedPercentage: uniPerf?.inspectedPercentage || 100,
      avgScore: uniPerf?.avgScore || 85,
      readyRooms: uniPerf?.readyCount || statsData.readyRooms,
      criticalIssues: uniPerf?.criticalCount || statsData.criticalIssues,
      inspections: reportInspections.map(i => ({
        roomNumber: i.roomNumber,
        score: i.score,
        status: i.status,
        criticalCount: i.criticalCount,
        highCount: i.highCount,
        mediumCount: i.mediumCount,
        date: i.inspectionDate,
        inspector: i.inspector.name
      }))
    };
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
  const dashboardTitle = userRole === 'super_admin' ? 'Super Admin Dashboard' : 'Manager Dashboard';
  return <DashboardLayout title={dashboardTitle}>
      <div className="space-y-4 sm:space-y-8 px-2 sm:px-0">
        {/* Opening Timeline Notifications */}
        <OpeningTimelineNotification />
        
        {/* Header Actions */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold">Dashboard Overview</h1>
          <div className="flex gap-2 w-full sm:w-auto">
            <Button onClick={() => navigate('/admin/inspector-assignments')} variant="outline" className="gap-2 flex-1 sm:flex-none">
              <ClipboardList className="h-4 w-4" />
              <span className="hidden sm:inline">Assign Inspectors</span>
              <span className="sm:hidden">Assign</span>
            </Button>
            <Button onClick={() => navigate('/admin/users')} className="gap-2 flex-1 sm:flex-none">
              <UserPlus className="h-4 w-4" />
              <span className="hidden sm:inline">Manage Users</span>
              <span className="sm:hidden">Users</span>
            </Button>
          </div>
        </div>
        
        <GlobalStatsCards {...statsData} />
        
        {/* University Performance Overview */}
        <Card className="p-3 sm:p-6">
          <h2 className="text-lg sm:text-xl lg:text-2xl font-bold mb-4 sm:mb-6">University Performance Overview</h2>
          {loading ? <div className="space-y-2">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
            </div> : <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>University & Location</TableHead>
                    <TableHead className="text-center">NxtWave Rooms</TableHead>
                    <TableHead className="text-center">Inspected</TableHead>
                    <TableHead className="text-center">
                      <div>Avg Score</div>
                      <div className="text-xs font-normal text-muted-foreground">(Inspected Rooms)</div>
                    </TableHead>
                    <TableHead className="text-center">Critical Rooms</TableHead>
                    <TableHead className="text-center">Ready Rooms</TableHead>
                    <TableHead className="text-center">Opening Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {universityPerformance.map(uni => <TableRow key={uni.id} className="hover:bg-muted/50 cursor-pointer" onClick={e => {
                // Don't navigate if clicking the action button
                if ((e.target as HTMLElement).closest('button')) return;
                navigate(`/admin/university/${uni.id}`);
              }}>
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
                        {uni.inspectedCount > 0 ? <div className="flex flex-col items-center gap-1">
                            <span className={getScoreColor(uni.avgScore)}>{uni.avgScore}%</span>
                            {getStatusBadge(uni.avgScore)}
                          </div> : <span className="text-muted-foreground">N/A</span>}
                      </TableCell>
                      <TableCell className="text-center">
                        {uni.criticalCount > 0 ? <Badge variant="destructive">{uni.criticalCount}</Badge> : <span className="text-muted-foreground">0</span>}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge className="bg-green-500">{uni.readyCount}</Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        {uni.openingDate ? <div>
                            <div className="text-sm">{new Date(uni.openingDate).toLocaleDateString()}</div>
                            {uni.daysUntilOpening > 0 && <div className={`text-xs ${uni.daysUntilOpening < 7 ? 'text-red-600 font-bold' : 'text-muted-foreground'}`}>
                                {uni.daysUntilOpening} days
                              </div>}
                          </div> : <span className="text-muted-foreground">Not set</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={e => {
                    e.stopPropagation();
                    navigate(`/admin/university/${uni.id}`);
                  }}>
                          <Eye className="h-4 w-4 mr-1" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>)}
                </TableBody>
              </Table>
            </div>}
        </Card>
        
        
        
        <div>
          <h2 className="text-2xl font-bold mb-4">All Inspections</h2>
          <InspectionsTable inspections={filteredInspections.length > 0 ? filteredInspections : inspections} loading={loading} onRefresh={fetchAllData} initialHistoryState={initialHistoryState} />
        </div>
        
        <AnalyticsCharts progressData={progressData} scoreDistribution={scoreDistribution} issuesByCategory={issuesByCategory} universityComparison={universityComparison} />
        
        <ReportGenerator universities={universities} inspectors={inspectors} onGenerateReport={handleGenerateReport} />
      </div>
    </DashboardLayout>;
}