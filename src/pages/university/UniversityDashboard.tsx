import { useState, useEffect } from 'react';
import { DashboardLayout } from '@/components/layouts/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Download, AlertCircle, Calendar, CheckCircle2, Loader2, Eye, ImageIcon, Settings, Plus, Minus, History } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useCriticalIssueNotifications } from '@/hooks/useCriticalIssueNotifications';
import { OpeningTimelineNotification } from '@/components/admin/OpeningTimelineNotification';
import { RoomInspectionHistory } from '@/components/inspector/RoomInspectionHistory';

interface RoomIssue {
  id: string;
  roomNumber: string;
  issue: string;
  severity: string;
  estimatedCost: number | null;
  inspectionId: string;
}

export default function UniversityDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [university, setUniversity] = useState<any>(null);
  
  // Enable real-time critical issue notifications for this university
  useCriticalIssueNotifications({ universityId: university?.id });
  const [stats, setStats] = useState({
    totalRooms: 0,
    nxtwaveRooms: 0, // Rooms assigned for NxtWave students
    inspectedRooms: 0,
    readyRooms: 0,
    minorIssueRooms: 0,
    criticalRooms: 0,
    avgScore: 0,
    overallReadiness: 0, // % of NxtWave rooms that are ready (90%+)
    inspectionProgress: 0, // % of NxtWave rooms inspected
    openingDate: null as Date | null
  });
  const [topIssues, setTopIssues] = useState<RoomIssue[]>([]);
  const [recentInspections, setRecentInspections] = useState<any[]>([]);
  const [editTotalRoomsOpen, setEditTotalRoomsOpen] = useState(false);
  const [newBoysRooms, setNewBoysRooms] = useState(0);
  const [newGirlsRooms, setNewGirlsRooms] = useState(0);
  const [savingTotalRooms, setSavingTotalRooms] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<{ id: string; number: string } | null>(null);

  // Check if we need to open history from navigation state (coming back from report)
  useEffect(() => {
    const state = location.state as { openHistory?: boolean; roomId?: string; roomNumber?: string; universityName?: string } | null;
    if (state?.openHistory && state?.roomId) {
      setSelectedRoom({
        id: state.roomId,
        number: state.roomNumber || ''
      });
      setHistoryOpen(true);
      // Clear the state so it doesn't re-open on refresh
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    if (user) {
      fetchDashboardData();
      
      // Set up real-time subscription for live updates
      const channel = supabase
        .channel('university-dashboard-changes')
        .on('postgres_changes', { 
          event: '*', 
          schema: 'public', 
          table: 'inspections' 
        }, (payload) => {
          console.log('Inspection change detected:', payload);
          fetchDashboardData();
        })
        .on('postgres_changes', { 
          event: '*', 
          schema: 'public', 
          table: 'issues' 
        }, (payload) => {
          console.log('Issue change detected:', payload);
          fetchDashboardData();
        })
        .on('postgres_changes', { 
          event: '*', 
          schema: 'public', 
          table: 'rooms' 
        }, (payload) => {
          console.log('Room change detected:', payload);
          fetchDashboardData();
        })
        .on('postgres_changes', { 
          event: '*', 
          schema: 'public', 
          table: 'universities' 
        }, (payload) => {
          console.log('University change detected:', payload);
          fetchDashboardData();
        })
        .subscribe((status) => {
          console.log('Realtime subscription status:', status);
        });

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [user]);

  const fetchDashboardData = async () => {
    try {
      // Get user's university
      const { data: userRole, error: roleError } = await supabase
        .from('user_roles')
        .select('university_id')
        .eq('user_id', user?.id)
        .eq('role', 'university_admin')
        .single();

      if (roleError || !userRole?.university_id) {
        console.error('Error fetching user role:', roleError);
        setLoading(false);
        return;
      }

      // Fetch university details
      const { data: uniData, error: uniError } = await supabase
        .from('universities')
        .select('*')
        .eq('id', userRole.university_id)
        .single();

      if (uniError) throw uniError;
      setUniversity(uniData);

      // Fetch rooms for this university
      const { data: roomsData, error: roomsError } = await supabase
        .from('rooms')
        .select('*')
        .eq('university_id', userRole.university_id);

      if (roomsError) throw roomsError;

      // Fetch all submitted/approved inspections to get actual scores
      const { data: allInspections, error: allInspError } = await supabase
        .from('inspections')
        .select(`
          id,
          overall_score,
          room_id,
          rooms!inner(room_number, university_id)
        `)
        .eq('rooms.university_id', userRole.university_id)
        .in('status', ['submitted', 'approved'])
        .order('inspection_date', { ascending: false });

      // Get the latest inspection score for each room
      const roomScores = new Map<string, number>();
      if (allInspections) {
        for (const insp of allInspections) {
          if (insp.room_id && insp.overall_score !== null && !roomScores.has(insp.room_id)) {
            roomScores.set(insp.room_id, insp.overall_score);
          }
        }
      }

      // Calculate room stats based on actual inspection scores
      const inspectedRooms = Array.from(roomScores.entries());
      const totalScore = inspectedRooms.reduce((sum, [_, score]) => sum + score, 0);
      const avgScore = inspectedRooms.length > 0 ? Math.round(totalScore / inspectedRooms.length) : 0;

      const readyRooms = inspectedRooms.filter(([_, score]) => score >= 90).length;
      const minorIssueRooms = inspectedRooms.filter(([_, score]) => score >= 70 && score < 90).length;
      const criticalRooms = inspectedRooms.filter(([_, score]) => score < 70).length;

      const totalRoomsCount = uniData?.total_rooms || 0;
      const nxtwaveRoomsCount = (uniData?.nxtwave_boys_hostel_rooms || 0) + (uniData?.nxtwave_girls_hostel_rooms || 0);
      
      // Calculate based on NxtWave assigned rooms, not total rooms
      // Overall readiness = % of NxtWave rooms that are ready (90%+)
      const overallReadiness = nxtwaveRoomsCount > 0 ? Math.round((readyRooms / nxtwaveRoomsCount) * 100) : 0;
      // Inspection progress = % of NxtWave rooms inspected
      const inspectionProgress = nxtwaveRoomsCount > 0 ? Math.round((inspectedRooms.length / nxtwaveRoomsCount) * 100) : 0;

      setStats({
        totalRooms: totalRoomsCount,
        nxtwaveRooms: nxtwaveRoomsCount,
        inspectedRooms: inspectedRooms.length,
        readyRooms,
        minorIssueRooms,
        criticalRooms,
        avgScore,
        overallReadiness,
        inspectionProgress,
        openingDate: uniData?.opening_date ? new Date(uniData.opening_date) : null
      });

      // Fetch top priority issues
      const { data: issuesData, error: issuesError } = await supabase
        .from('issues')
        .select(`
          id,
          title,
          severity,
          estimated_fix_cost,
          inspection_id,
          rooms!inner(room_number, university_id)
        `)
        .eq('rooms.university_id', userRole.university_id)
        .eq('status', 'open')
        .order('severity', { ascending: true })
        .limit(5);

      if (!issuesError && issuesData) {
        setTopIssues(issuesData.map(issue => ({
          id: issue.id,
          roomNumber: (issue.rooms as any)?.room_number || 'N/A',
          issue: issue.title,
          severity: issue.severity,
          estimatedCost: issue.estimated_fix_cost,
          inspectionId: issue.inspection_id
        })));
      }

      // Fetch recent inspections - only show latest inspection per room
      const { data: inspectionsData, error: inspError } = await supabase
        .from('inspections')
        .select(`
          id,
          status,
          overall_score,
          inspection_date,
          room_id,
          rooms!inner(room_number, university_id)
        `)
        .eq('rooms.university_id', userRole.university_id)
        .in('status', ['submitted', 'approved'])
        .order('inspection_date', { ascending: false });

      if (!inspError && inspectionsData) {
        // Deduplicate to show only the latest inspection per room
        const seenRooms = new Set<string>();
        const latestInspections = inspectionsData.filter(insp => {
          if (seenRooms.has(insp.room_id)) {
            return false;
          }
          seenRooms.add(insp.room_id);
          return true;
        }).slice(0, 10);
        
        setRecentInspections(latestInspections);
      }

    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveNxtwaveRooms = async () => {
    if (!university) return;
    
    setSavingTotalRooms(true);
    try {
      const { error } = await supabase
        .from('universities')
        .update({ 
          nxtwave_boys_hostel_rooms: newBoysRooms,
          nxtwave_girls_hostel_rooms: newGirlsRooms
        })
        .eq('id', university.id);

      if (error) throw error;

      setUniversity((prev: any) => ({ 
        ...prev, 
        nxtwave_boys_hostel_rooms: newBoysRooms,
        nxtwave_girls_hostel_rooms: newGirlsRooms 
      }));
      setStats(prev => ({ ...prev, nxtwaveRooms: newBoysRooms + newGirlsRooms }));
      toast.success(`NxtWave assigned rooms updated`);
      setEditTotalRoomsOpen(false);
    } catch (error: any) {
      toast.error('Failed to update NxtWave rooms');
      console.error(error);
    } finally {
      setSavingTotalRooms(false);
    }
  };

  const openEditTotalRooms = () => {
    setNewBoysRooms(university?.nxtwave_boys_hostel_rooms || 0);
    setNewGirlsRooms(university?.nxtwave_girls_hostel_rooms || 0);
    setEditTotalRoomsOpen(true);
  };

  const getStatusColor = () => {
    if (stats.overallReadiness >= 90) return 'border-success';
    if (stats.overallReadiness >= 50) return 'border-warning';
    return 'border-destructive';
  };

  const getStatusBadge = () => {
    if (stats.overallReadiness >= 90) return <Badge className="bg-success text-success-foreground">Ready</Badge>;
    if (stats.overallReadiness >= 50) return <Badge className="bg-warning text-warning-foreground">In Progress</Badge>;
    return <Badge className="bg-destructive text-destructive-foreground">Needs Attention</Badge>;
  };

  const getDaysRemaining = () => {
    if (!stats.openingDate) return null;
    const today = new Date();
    const diff = stats.openingDate.getTime() - today.getTime();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  if (loading) {
    return (
      <DashboardLayout title="University Admin">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  if (!university) {
    return (
      <DashboardLayout title="University Admin">
        <div className="flex flex-col items-center justify-center h-64">
          <p className="text-muted-foreground">No university assigned to this account.</p>
          <p className="text-sm text-muted-foreground mt-2">Please contact your administrator.</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="University Admin">
      <div className="space-y-4 sm:space-y-6 px-2 sm:px-0">
        {/* Opening Timeline Notifications */}
        <OpeningTimelineNotification />
        
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight truncate">{university.name}</h2>
            <p className="text-sm sm:text-base text-muted-foreground truncate">Hostel Readiness Report - {university.location}</p>
          </div>
          <Button className="gap-2 w-full sm:w-auto shrink-0">
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Download Report</span>
            <span className="sm:hidden">Download</span>
          </Button>
        </div>

        {/* Overall Readiness Score - based on ready rooms / total rooms */}
        <Card className={`border-2 ${getStatusColor()}`}>
          <CardContent className="pt-4 sm:pt-6 px-3 sm:px-6">
            <div className="grid sm:grid-cols-2 gap-4 sm:gap-6">
              {/* Overall Readiness */}
              <div className="text-center py-2 sm:py-0">
                <div className={`mb-2 text-6xl font-bold ${stats.overallReadiness >= 90 ? 'text-success' : stats.overallReadiness >= 50 ? 'text-warning' : 'text-destructive'}`}>
                  {stats.overallReadiness}%
                </div>
                <p className="text-lg font-medium">Overall Readiness</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {stats.readyRooms} of {stats.nxtwaveRooms} NxtWave rooms ready (90%+ score)
                </p>
                {getStatusBadge()}
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Target: 90% rooms ready</span>
                    <span className="font-medium">
                      {stats.overallReadiness >= 90 ? 'Target achieved!' : `${90 - stats.overallReadiness}% to go`}
                    </span>
                  </div>
                  <Progress value={stats.overallReadiness} className="h-2" />
                </div>
              </div>

              {/* Inspection Progress */}
              <div className="text-center sm:border-l sm:pl-6 border-t sm:border-t-0 pt-4 sm:pt-0">
                <div className={`mb-2 text-6xl font-bold ${stats.inspectionProgress >= 90 ? 'text-success' : stats.inspectionProgress >= 50 ? 'text-warning' : 'text-muted-foreground'}`}>
                  {stats.inspectionProgress}%
                </div>
                <p className="text-lg font-medium">Inspection Progress</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {stats.inspectedRooms} of {stats.nxtwaveRooms} NxtWave rooms inspected
                </p>
                {stats.inspectedRooms > 0 && (
                  <Badge variant="outline" className="mt-2">
                    Avg. Score: {stats.avgScore}%
                  </Badge>
                )}
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Inspections completed</span>
                    <span className="font-medium">{stats.inspectedRooms} / {stats.nxtwaveRooms}</span>
                  </div>
                  <Progress value={stats.inspectionProgress} className="h-2" />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Status Breakdown */}
        <div className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4">
          <Card className="relative">
            <CardHeader className="pb-2 sm:pb-3">
              <CardTitle className="text-xs sm:text-sm font-medium flex items-center justify-between">
                <span className="truncate">NxtWave Rooms</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 sm:h-8 sm:w-8 shrink-0"
                  onClick={openEditTotalRooms}
                  title="Edit NxtWave assigned rooms"
                >
                  <Settings className="h-3 w-3 sm:h-4 sm:w-4" />
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="flex items-baseline gap-1 sm:gap-2">
                <div className="text-2xl sm:text-3xl font-bold">{stats.nxtwaveRooms}</div>
                <div className="text-xs sm:text-sm text-muted-foreground">/ {stats.totalRooms}</div>
              </div>
              <p className="mt-1 text-[10px] sm:text-xs text-muted-foreground">
                {stats.inspectedRooms} inspected
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2 sm:pb-3">
              <CardTitle className="text-xs sm:text-sm font-medium truncate">Ready Rooms</CardTitle>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="flex items-baseline gap-1 sm:gap-2">
                <div className="text-2xl sm:text-3xl font-bold text-success">{stats.readyRooms}</div>
                <div className="text-xs sm:text-sm text-muted-foreground">/ {stats.inspectedRooms}</div>
              </div>
              <p className="mt-1 text-[10px] sm:text-xs text-muted-foreground">
                90%+ quality score
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2 sm:pb-3">
              <CardTitle className="text-xs sm:text-sm font-medium truncate">Minor Issues</CardTitle>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="flex items-baseline gap-1 sm:gap-2">
                <div className="text-2xl sm:text-3xl font-bold text-warning">{stats.minorIssueRooms}</div>
                <div className="text-xs sm:text-sm text-muted-foreground">rooms</div>
              </div>
              <p className="mt-1 text-[10px] sm:text-xs text-muted-foreground">
                70-89% quality score
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2 sm:pb-3">
              <CardTitle className="text-xs sm:text-sm font-medium truncate">Critical Issues</CardTitle>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="flex items-baseline gap-1 sm:gap-2">
                <div className="text-2xl sm:text-3xl font-bold text-destructive">{stats.criticalRooms}</div>
                <div className="text-xs sm:text-sm text-muted-foreground">rooms</div>
              </div>
              <p className="mt-1 text-[10px] sm:text-xs text-muted-foreground">
                Below 70% - urgent fix
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Recent Inspections */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              Recent Inspections
            </CardTitle>
            <CardDescription>
              Latest completed room inspections with photo evidence
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recentInspections.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No inspections completed yet.</p>
            ) : (
              <div className="space-y-3">
                {recentInspections.map(inspection => (
                  <div key={inspection.id} className="flex items-center justify-between rounded-lg border p-4 hover:bg-muted/50 transition-colors">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-medium">
                          Room {(inspection.rooms as any)?.room_number}
                        </span>
                        <Badge 
                          className={
                            (inspection.overall_score || 0) >= 90 
                              ? 'bg-success/20 text-success' 
                              : (inspection.overall_score || 0) >= 70 
                                ? 'bg-warning/20 text-warning'
                                : 'bg-destructive/20 text-destructive'
                          }
                        >
                          {inspection.overall_score || 0}%
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {format(new Date(inspection.inspection_date), 'MMM d, yyyy h:mm a')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedRoom({ 
                            id: inspection.room_id, 
                            number: (inspection.rooms as any)?.room_number 
                          });
                          setHistoryOpen(true);
                        }}
                      >
                        <History className="h-4 w-4 mr-1" />
                        History
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/inspector/inspection/${inspection.id}/report`)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View Report
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top 5 Priority Issues */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive" />
              Top Priority Issues
            </CardTitle>
            <CardDescription>
              Most critical problems requiring immediate attention
            </CardDescription>
          </CardHeader>
          <CardContent>
            {topIssues.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No open issues found. Great job!</p>
            ) : (
              <div className="space-y-4">
                {topIssues.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg border p-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-medium">{item.roomNumber}</span>
                        <Badge 
                          variant={item.severity === 'critical' ? 'destructive' : 'secondary'}
                          className="text-xs"
                        >
                          {item.severity}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{item.issue}</p>
                    </div>
                    <div className="text-right flex items-center gap-4">
                      {item.estimatedCost && (
                        <div>
                          <p className="font-medium">₹{item.estimatedCost.toLocaleString()}</p>
                          <p className="text-xs text-muted-foreground">Est. cost</p>
                        </div>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/inspector/inspection/${item.inspectionId}/report`)}
                      >
                        <ImageIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Timeline */}
        {stats.openingDate && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                Opening Timeline
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Opening Date</p>
                  <p className="text-2xl font-bold">
                    {format(stats.openingDate, 'MMMM d, yyyy')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">Days Remaining</p>
                  <p className={`text-2xl font-bold ${(getDaysRemaining() || 0) <= 30 ? 'text-destructive' : 'text-warning'}`}>
                    {getDaysRemaining()} days
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Edit NxtWave Rooms Modal */}
        <Dialog open={editTotalRoomsOpen} onOpenChange={setEditTotalRoomsOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit NxtWave Assigned Rooms</DialogTitle>
            </DialogHeader>
            <div className="space-y-6 py-4">
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-4">
                <h4 className="font-bold text-blue-900 text-lg">{university?.name}</h4>
                <p className="text-sm text-blue-700">📍 {university?.location}</p>
                <p className="text-xs text-blue-600 mt-1">Total Rooms: {stats.totalRooms}</p>
              </div>

              {/* Boys Hostel Rooms */}
              <div className="bg-blue-50 rounded-xl p-6">
                <Label className="text-lg font-bold mb-4 block text-center">👨 Boys Hostel Rooms</Label>
                <div className="flex items-center justify-center gap-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewBoysRooms(prev => Math.max(0, prev - 10))}
                    disabled={newBoysRooms < 10}
                    className="h-14 w-14 text-xl"
                  >
                    -10
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewBoysRooms(prev => Math.max(0, prev - 1))}
                    disabled={newBoysRooms < 1}
                    className="h-14 w-14"
                  >
                    <Minus className="w-6 h-6" />
                  </Button>
                  
                  <Input
                    type="number"
                    min={0}
                    max={stats.totalRooms}
                    value={newBoysRooms}
                    onChange={(e) => setNewBoysRooms(Math.max(0, Math.min(stats.totalRooms, parseInt(e.target.value) || 0)))}
                    className="text-center text-4xl font-bold w-32 h-20 border-2 border-blue-300 focus:border-blue-500"
                  />
                  
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewBoysRooms(prev => Math.min(stats.totalRooms, prev + 1))}
                    className="h-14 w-14"
                  >
                    <Plus className="w-6 h-6" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewBoysRooms(prev => Math.min(stats.totalRooms, prev + 10))}
                    className="h-14 w-14 text-xl"
                  >
                    +10
                  </Button>
                </div>
              </div>

              {/* Girls Hostel Rooms */}
              <div className="bg-pink-50 rounded-xl p-6">
                <Label className="text-lg font-bold mb-4 block text-center">👩 Girls Hostel Rooms</Label>
                <div className="flex items-center justify-center gap-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewGirlsRooms(prev => Math.max(0, prev - 10))}
                    disabled={newGirlsRooms < 10}
                    className="h-14 w-14 text-xl"
                  >
                    -10
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewGirlsRooms(prev => Math.max(0, prev - 1))}
                    disabled={newGirlsRooms < 1}
                    className="h-14 w-14"
                  >
                    <Minus className="w-6 h-6" />
                  </Button>
                  
                  <Input
                    type="number"
                    min={0}
                    max={stats.totalRooms}
                    value={newGirlsRooms}
                    onChange={(e) => setNewGirlsRooms(Math.max(0, Math.min(stats.totalRooms, parseInt(e.target.value) || 0)))}
                    className="text-center text-4xl font-bold w-32 h-20 border-2 border-pink-300 focus:border-pink-500"
                  />
                  
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewGirlsRooms(prev => Math.min(stats.totalRooms, prev + 1))}
                    className="h-14 w-14"
                  >
                    <Plus className="w-6 h-6" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewGirlsRooms(prev => Math.min(stats.totalRooms, prev + 10))}
                    className="h-14 w-14 text-xl"
                  >
                    +10
                  </Button>
                </div>
              </div>

              <div className="bg-gradient-to-r from-blue-50 to-pink-50 rounded-xl p-4">
                <div className="text-center">
                  <p className="text-sm text-gray-600 mb-1">Total NxtWave Assigned Rooms</p>
                  <p className="text-5xl font-bold text-indigo-700">{newBoysRooms + newGirlsRooms}</p>
                  <p className="text-xs text-gray-500 mt-1">Max: {stats.totalRooms}</p>
                </div>
              </div>

              {/* Quick selection buttons */}
              <div>
                <Label className="text-sm font-medium mb-2 block">Quick Select (split equally)</Label>
                <div className="flex flex-wrap gap-2">
                  {[50, 100, 150, 200, 250, 300].filter(num => num <= stats.totalRooms).map(num => (
                    <Button
                      key={num}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setNewBoysRooms(Math.floor(num / 2));
                        setNewGirlsRooms(Math.ceil(num / 2));
                      }}
                    >
                      {num}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline" onClick={() => setEditTotalRoomsOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSaveNxtwaveRooms} disabled={savingTotalRooms}>
                  {savingTotalRooms ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Room Inspection History Modal */}
        {selectedRoom && (
          <RoomInspectionHistory
            open={historyOpen}
            onClose={() => {
              setHistoryOpen(false);
              setSelectedRoom(null);
            }}
            roomId={selectedRoom.id}
            roomNumber={selectedRoom.number}
            universityName={university?.name || ''}
            onInspectionDeleted={fetchDashboardData}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
