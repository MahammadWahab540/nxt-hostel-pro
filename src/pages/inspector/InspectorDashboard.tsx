import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Settings, Minus, Plus, Calendar, Trash2, History } from 'lucide-react';
import { useCriticalIssueNotifications } from '@/hooks/useCriticalIssueNotifications';
import { OpeningTimelineNotification } from '@/components/admin/OpeningTimelineNotification';
import { RoomInspectionHistory } from '@/components/inspector/RoomInspectionHistory';

interface UniversityAssignment {
  id: string;
  name: string;
  location: string;
  total_rooms: number;
  nxtwave_boys_hostel_rooms: number;
  nxtwave_girls_hostel_rooms: number;
  completed_rooms: number;
  completed_boys_rooms: number;
  completed_girls_rooms: number;
  opening_date: string | null;
}

export default function InspectorDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  
  // Enable real-time critical issue notifications for this inspector
  useCriticalIssueNotifications({ inspectorId: user?.id });
  const [avgTimePerRoom, setAvgTimePerRoom] = useState(0);
  const [criticalIssuesFound, setCriticalIssuesFound] = useState(0);
  const [inspections, setInspections] = useState<any[]>([]);
  const [universities, setUniversities] = useState<UniversityAssignment[]>([]);
  const [selectedUniversity, setSelectedUniversity] = useState<UniversityAssignment | null>(null);
  const [filter, setFilter] = useState<'all' | 'completed' | 'critical' | 'ready' | 'draft'>('all');
  const [universityFilter, setUniversityFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [editingUniversity, setEditingUniversity] = useState<UniversityAssignment | null>(null);
  const [newBoysRooms, setNewBoysRooms] = useState(0);
  const [newGirlsRooms, setNewGirlsRooms] = useState(0);
  const [editingOpeningDate, setEditingOpeningDate] = useState<UniversityAssignment | null>(null);
  const [newOpeningDate, setNewOpeningDate] = useState('');
  const [deletingInspection, setDeletingInspection] = useState<string | null>(null);
  const [reinspectingInspection, setReinspectingInspection] = useState<any | null>(null);
  const [historyRoom, setHistoryRoom] = useState<{ roomId: string; roomNumber: string; universityName: string } | null>(null);
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const itemsPerPage = 10;

  // Check if we need to open history from navigation state (coming back from report)
  useEffect(() => {
    const state = location.state as { openHistory?: boolean; roomId?: string; roomNumber?: string; universityName?: string } | null;
    if (state?.openHistory && state?.roomId) {
      setHistoryRoom({
        roomId: state.roomId,
        roomNumber: state.roomNumber || '',
        universityName: state.universityName || ''
      });
      // Clear the state so it doesn't re-open on refresh
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    if (user) {
      fetchDashboardData();
    }
  }, [user]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // Fetch all universities with separate boys and girls hostel room counts
      const { data: allUniversities, error: uniError } = await supabase
        .from('universities')
        .select('id, name, location, total_rooms, nxtwave_boys_hostel_rooms, nxtwave_girls_hostel_rooms, opening_date')
        .order('name');

      if (uniError) throw uniError;

      // Fetch all inspections with room, university, and issue counts
      // Group by room and show only the latest inspection per room
      const { data: allInspections, error } = await supabase
        .from('inspections')
        .select(`
          *,
          rooms!inner (
            room_number,
            floor,
            capacity,
            has_ac,
            room_type,
            universities!inner (
              id,
              name,
              location,
              total_rooms,
              opening_date
            )
          )
        `)
        .eq('inspector_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Process inspections with issue counts
      const processedInspections = await Promise.all((allInspections || []).map(async (insp) => {
        const { data: issues } = await supabase
          .from('issues')
          .select('severity')
          .eq('inspection_id', insp.id);

        const criticalCount = issues?.filter(i => i.severity === 'critical').length || 0;
        const highCount = issues?.filter(i => i.severity === 'high').length || 0;
        const mediumCount = issues?.filter(i => i.severity === 'medium').length || 0;

        // Extract hostel type from ai_analysis or room_type
        const aiAnalysis = insp.ai_analysis as any;
        let hostelType = aiAnalysis?.video_analysis?.hostelType || aiAnalysis?.hostelType || 'N/A';

        return {
          ...insp,
          room_number: insp.rooms?.room_number,
          floor_number: insp.rooms?.floor,
          room_type: insp.rooms?.room_type,
          university_name: insp.rooms?.universities?.name,
          university_id: insp.rooms?.universities?.id,
          hostel_type: hostelType,
          critical_issues_count: criticalCount,
          high_issues_count: highCount,
          medium_issues_count: mediumCount,
        };
      }));

      // Sort by university name first, then by date
      processedInspections.sort((a, b) => {
        const uniCompare = (a.university_name || '').localeCompare(b.university_name || '');
        if (uniCompare !== 0) return uniCompare;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      setInspections(processedInspections);

      // Calculate per-university stats using separate boys and girls hostel room counts
      // Count UNIQUE rooms (reinspections of same room don't increase done count)
      const universityStats: UniversityAssignment[] = (allUniversities || []).map(uni => {
        const uniInspections = processedInspections.filter(i => i.university_id === uni.id);
        
        // Get unique room IDs that have at least one completed inspection, separated by hostel type
        const completedBoysRoomIds = new Set<string>();
        const completedGirlsRoomIds = new Set<string>();
        
        uniInspections
          .filter(i => i.status === 'submitted' || i.status === 'approved')
          .forEach(i => {
            if (i.hostel_type === 'boys') {
              completedBoysRoomIds.add(i.room_id);
            } else if (i.hostel_type === 'girls') {
              completedGirlsRoomIds.add(i.room_id);
            }
          });
        
        const completedRooms = completedBoysRoomIds.size + completedGirlsRoomIds.size;
        
        return {
          id: uni.id,
          name: uni.name,
          location: uni.location,
          total_rooms: uni.total_rooms,
          nxtwave_boys_hostel_rooms: (uni as any).nxtwave_boys_hostel_rooms || 0,
          nxtwave_girls_hostel_rooms: (uni as any).nxtwave_girls_hostel_rooms || 0,
          completed_rooms: completedRooms,
          completed_boys_rooms: completedBoysRoomIds.size,
          completed_girls_rooms: completedGirlsRoomIds.size,
          opening_date: uni.opening_date,
        };
      });

      setUniversities(universityStats);

      // Set selected university (first one with assignments or most recent)
      if (universityStats.length > 0) {
        const activeUni = universityStats.find(u => (u.nxtwave_boys_hostel_rooms + u.nxtwave_girls_hostel_rooms) > 0) || universityStats[0];
        setSelectedUniversity(activeUni);
      }

      // Calculate REAL average time per room from completed inspections
      const completedWithTimes = processedInspections.filter(
        i => (i.status === 'submitted' || i.status === 'approved') && i.submitted_at
      );
      
      if (completedWithTimes.length > 0) {
        const totalMinutes = completedWithTimes.reduce((sum, i) => {
          const start = new Date(i.created_at).getTime();
          const end = new Date(i.submitted_at).getTime();
          const minutes = (end - start) / (1000 * 60);
          return sum + minutes;
        }, 0);
        const avgMinutes = totalMinutes / completedWithTimes.length;
        setAvgTimePerRoom(Math.round(avgMinutes * 10) / 10); // Round to 1 decimal
      } else {
        setAvgTimePerRoom(0);
      }

      // Count ALL open critical issues (not just today)
      const { data: allOpenCriticalIssues } = await supabase
        .from('issues')
        .select('id, status')
        .eq('severity', 'critical')
        .eq('status', 'open');
      
      setCriticalIssuesFound(allOpenCriticalIssues?.length || 0);

    } catch (error: any) {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAssignment = async () => {
    if (!editingUniversity || !user) return;

    try {
      // Save to database
      const { error } = await supabase
        .from('universities')
        .update({ 
          nxtwave_boys_hostel_rooms: newBoysRooms,
          nxtwave_girls_hostel_rooms: newGirlsRooms
        })
        .eq('id', editingUniversity.id);

      if (error) throw error;

      // Update state
      setUniversities(prev => prev.map(u => 
        u.id === editingUniversity.id 
          ? { ...u, nxtwave_boys_hostel_rooms: newBoysRooms, nxtwave_girls_hostel_rooms: newGirlsRooms }
          : u
      ));

      if (selectedUniversity?.id === editingUniversity.id) {
        setSelectedUniversity(prev => prev ? { 
          ...prev, 
          nxtwave_boys_hostel_rooms: newBoysRooms,
          nxtwave_girls_hostel_rooms: newGirlsRooms 
        } : null);
      }

      toast.success(`NxtWave room assignment updated for ${editingUniversity.name}`);
      setEditingUniversity(null);
    } catch (error: any) {
      toast.error('Failed to update room assignment');
      console.error(error);
    }
  };

  const openEditModal = (uni: UniversityAssignment) => {
    setEditingUniversity(uni);
    setNewBoysRooms(uni.nxtwave_boys_hostel_rooms);
    setNewGirlsRooms(uni.nxtwave_girls_hostel_rooms);
  };

  const openEditOpeningDateModal = (uni: UniversityAssignment) => {
    setEditingOpeningDate(uni);
    setNewOpeningDate(uni.opening_date || '');
  };

  const handleSaveOpeningDate = async () => {
    if (!editingOpeningDate || !user) return;

    try {
      const { error } = await supabase
        .from('universities')
        .update({ opening_date: newOpeningDate || null })
        .eq('id', editingOpeningDate.id);

      if (error) throw error;

      setUniversities(prev => prev.map(u => 
        u.id === editingOpeningDate.id 
          ? { ...u, opening_date: newOpeningDate || null }
          : u
      ));

      if (selectedUniversity?.id === editingOpeningDate.id) {
        setSelectedUniversity(prev => prev ? { ...prev, opening_date: newOpeningDate || null } : null);
      }

      toast.success(`Opening date updated for ${editingOpeningDate.name}`);
      setEditingOpeningDate(null);
      fetchDashboardData(); // Refresh to update notifications
    } catch (error: any) {
      toast.error('Failed to update opening date');
      console.error(error);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  // First filter by university
  let baseFilteredInspections = inspections;
  if (universityFilter !== 'all') {
    baseFilteredInspections = baseFilteredInspections.filter(i => i.university_id === universityFilter);
  }
  
  // Apply floor filter
  if (floorFilter !== 'all') {
    baseFilteredInspections = baseFilteredInspections.filter(i => String(i.floor_number) === floorFilter);
  }
  
  // Apply gender filter
  if (genderFilter !== 'all') {
    baseFilteredInspections = baseFilteredInspections.filter(i => i.hostel_type === genderFilter);
  }
  
  // Apply date filter
  if (dateFilter !== 'all') {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const monthAgo = new Date(today);
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    
    baseFilteredInspections = baseFilteredInspections.filter(i => {
      const inspDate = new Date(i.created_at);
      if (dateFilter === 'today') {
        return inspDate >= today;
      } else if (dateFilter === 'week') {
        return inspDate >= weekAgo;
      } else if (dateFilter === 'month') {
        return inspDate >= monthAgo;
      }
      return true;
    });
  }

  // Show only the LATEST inspection per room (for Recent Inspections table)
  // Multiple inspections of same room should only appear in Room History
  const latestInspectionPerRoom = (() => {
    const roomMap = new Map<string, any>();
    // inspections are already sorted by created_at desc, so first occurrence is latest
    baseFilteredInspections.forEach(insp => {
      if (!roomMap.has(insp.room_id)) {
        roomMap.set(insp.room_id, insp);
      }
    });
    return Array.from(roomMap.values());
  })();

  // Calculate counts from latest inspections per room (not all inspections)
  const completedCount = latestInspectionPerRoom.filter(i => i.status === 'submitted' || i.status === 'approved').length;
  const criticalCount = latestInspectionPerRoom.filter(i => i.critical_issues_count > 0).length;
  const readyCount = latestInspectionPerRoom.filter(i => i.overall_score >= 90).length;
  const draftCount = latestInspectionPerRoom.filter(i => i.status === 'draft').length;

  // Then apply status filter on top of latest-per-room filter
  let filteredInspections = latestInspectionPerRoom;
  if (filter === 'completed') {
    filteredInspections = latestInspectionPerRoom.filter(i => i.status === 'submitted' || i.status === 'approved');
  } else if (filter === 'critical') {
    filteredInspections = latestInspectionPerRoom.filter(i => i.critical_issues_count > 0);
  } else if (filter === 'ready') {
    filteredInspections = latestInspectionPerRoom.filter(i => i.overall_score >= 90);
  } else if (filter === 'draft') {
    filteredInspections = latestInspectionPerRoom.filter(i => i.status === 'draft');
  }

  const inProgressCount = latestInspectionPerRoom.filter(i => i.status === 'draft').length;

  const totalInspections = filteredInspections.length;
  const totalPages = Math.ceil(totalInspections / itemsPerPage);
  const paginatedInspections = filteredInspections.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Calculate totals across all universities (using both boys and girls hostel rooms)
  const totalAssigned = universities.reduce((sum, u) => sum + u.nxtwave_boys_hostel_rooms + u.nxtwave_girls_hostel_rooms, 0);
  const totalCompleted = Math.min(universities.reduce((sum, u) => sum + u.completed_rooms, 0), totalAssigned);
  const pendingRooms = Math.max(0, totalAssigned - totalCompleted);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const progressPercent = totalAssigned > 0 ? Math.min(100, Math.round((totalCompleted / totalAssigned) * 100)) : 0;
  const estimatedTimeLeft = avgTimePerRoom > 0 && pendingRooms > 0 ? `${Math.round(pendingRooms * avgTimePerRoom)} min` : 'N/A';

  // Handler to check if hostel type is fully inspected before navigating
  const handleStartInspection = (uni: UniversityAssignment, hostelType: 'boys' | 'girls') => {
    const assignedRooms = hostelType === 'boys' ? uni.nxtwave_boys_hostel_rooms : uni.nxtwave_girls_hostel_rooms;
    const completedRooms = hostelType === 'boys' ? uni.completed_boys_rooms : uni.completed_girls_rooms;
    
    if (assignedRooms === 0) {
      toast.error(`No ${hostelType} hostel rooms assigned. Please increase room count in the settings to start inspection.`);
      return;
    }
    
    if (completedRooms >= assignedRooms) {
      toast.error(`All ${assignedRooms} ${hostelType} hostel rooms have been inspected. Please increase room count in the settings to inspect more rooms.`);
      return;
    }
    
    navigate('/inspector/inspect/new', { state: { universityId: uni.id, hostelType } });
  };

  const quickOptions = [5, 10, 20, 50, 100];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="text-6xl mb-4">⏳</div>
          <p className="text-xl text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-md border-b-2 border-blue-600 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-4">
          <div className="flex justify-between items-center gap-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 sm:gap-3">
                <span className="text-2xl sm:text-3xl shrink-0">🔍</span>
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">Inspector Portal</h1>
                  <p className="text-xs sm:text-sm text-gray-600 truncate">Welcome, {user?.email}</p>
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="px-3 sm:px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold text-sm sm:text-base shrink-0"
            >
              <span className="hidden sm:inline">🚪 </span>Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
        {/* Opening Timeline Notifications */}
        <OpeningTimelineNotification />
        
        {/* STATS CARDS - Showing only 3 cards */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4 mb-4 sm:mb-8">
          <div className="bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl sm:rounded-2xl shadow-lg p-3 sm:p-5 text-white hover:shadow-xl transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl sm:text-3xl">✅</span>
              <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-white/20 flex items-center justify-center">
                <span className="text-xs sm:text-sm font-bold">{progressPercent}%</span>
              </div>
            </div>
            <p className="text-2xl sm:text-4xl font-bold">{totalCompleted}</p>
            <p className="text-green-100 text-xs sm:text-sm font-medium">Completed</p>
            <p className="text-green-200/70 text-[10px] sm:text-xs mt-1">of {totalAssigned} assigned</p>
          </div>
          
          <div className="bg-gradient-to-br from-yellow-500 to-amber-600 rounded-xl sm:rounded-2xl shadow-lg p-3 sm:p-5 text-white hover:shadow-xl transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl sm:text-3xl">⏳</span>
            </div>
            <p className="text-2xl sm:text-4xl font-bold">{pendingRooms}</p>
            <p className="text-yellow-100 text-xs sm:text-sm font-medium">Pending</p>
            <p className="text-yellow-200/70 text-[10px] sm:text-xs mt-1">Rooms remaining</p>
          </div>
          
          <div className="bg-gradient-to-br from-purple-500 to-violet-600 rounded-xl sm:rounded-2xl shadow-lg p-3 sm:p-5 text-white hover:shadow-xl transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl sm:text-3xl">⚡</span>
            </div>
            <p className="text-2xl sm:text-4xl font-bold">{avgTimePerRoom}<span className="text-lg sm:text-xl">m</span></p>
            <p className="text-purple-100 text-xs sm:text-sm font-medium">Avg Time</p>
            <p className="text-purple-200/70 text-[10px] sm:text-xs mt-1">Per inspection</p>
          </div>
        </div>

        {/* UNIVERSITY ASSIGNMENTS */}
        <div className="mb-4 sm:mb-8">
          <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-3 sm:mb-4">📊 University Assignments</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {universities.map(uni => {
              const totalAssignedRooms = uni.nxtwave_boys_hostel_rooms + uni.nxtwave_girls_hostel_rooms;
              const uniProgress = totalAssignedRooms > 0 ? Math.min(100, Math.round((uni.completed_rooms / totalAssignedRooms) * 100)) : 0;
              const boysProgress = uni.nxtwave_boys_hostel_rooms > 0 ? Math.min(100, Math.round((uni.completed_boys_rooms / uni.nxtwave_boys_hostel_rooms) * 100)) : 0;
              const girlsProgress = uni.nxtwave_girls_hostel_rooms > 0 ? Math.min(100, Math.round((uni.completed_girls_rooms / uni.nxtwave_girls_hostel_rooms) * 100)) : 0;
              return (
                <div 
                  key={uni.id}
                  className="bg-white rounded-lg sm:rounded-xl shadow-lg p-3 sm:p-5 border border-gray-200 transition-all hover:shadow-xl"
                >
                  <div 
                    className="flex items-start justify-between mb-2 sm:mb-3"
                  >
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-gray-900 text-base sm:text-lg hover:text-blue-600 transition-colors truncate">{uni.name}</h4>
                      <p className="text-xs sm:text-sm text-gray-500 truncate">📍 {uni.location}</p>
                    </div>
                  </div>
                  
                  {/* Separate Boys and Girls Hostel Display with Edit Button */}
                  <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg sm:rounded-xl p-3 sm:p-4 mb-2 sm:mb-3">
                    <div className="flex items-start justify-between gap-2 mb-2 sm:mb-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500 uppercase font-semibold mb-2">NxtWave Assigned</p>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-gray-700 truncate">👨 Boys:</span>
                            <span className="text-xl sm:text-2xl font-bold text-blue-600">{uni.nxtwave_boys_hostel_rooms}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-gray-700 truncate">👩 Girls:</span>
                            <span className="text-xl sm:text-2xl font-bold text-pink-600">{uni.nxtwave_girls_hostel_rooms}</span>
                          </div>
                          <div className="pt-1 sm:pt-2 border-t border-blue-200">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-gray-600">Total:</span>
                              <span className="text-2xl sm:text-3xl font-bold text-indigo-700">{totalAssignedRooms}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(uni);
                        }}
                        className="flex flex-col items-center gap-0.5 sm:gap-1 px-2 sm:px-4 py-2 sm:py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg sm:rounded-xl transition-colors shadow-lg shrink-0"
                        title="Modify room assignment"
                      >
                        <Settings className="w-4 h-4 sm:w-6 sm:h-6" />
                        <span className="text-[10px] sm:text-xs font-semibold">Edit</span>
                      </button>
                    </div>
                  </div>
                  
                  {/* Separate Completion Progress for Boys and Girls */}
                  <div className="space-y-2 mb-3">
                    {/* Boys Progress */}
                    {uni.nxtwave_boys_hostel_rooms > 0 && (
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-blue-700">👨 Boys: {Math.min(uni.completed_boys_rooms, uni.nxtwave_boys_hostel_rooms)}/{uni.nxtwave_boys_hostel_rooms}</span>
                          <span className={`font-bold px-1.5 py-0.5 rounded ${boysProgress >= 100 ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>{Math.min(boysProgress, 100)}%</span>
                        </div>
                        <div className="bg-blue-100 rounded-full h-1.5 overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${boysProgress >= 100 ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${Math.min(boysProgress, 100)}%` }} />
                        </div>
                      </div>
                    )}
                    
                    {/* Girls Progress */}
                    {uni.nxtwave_girls_hostel_rooms > 0 && (
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-pink-700">👩 Girls: {Math.min(uni.completed_girls_rooms, uni.nxtwave_girls_hostel_rooms)}/{uni.nxtwave_girls_hostel_rooms}</span>
                          <span className={`font-bold px-1.5 py-0.5 rounded ${girlsProgress >= 100 ? 'bg-green-100 text-green-700' : 'bg-pink-100 text-pink-700'}`}>{Math.min(girlsProgress, 100)}%</span>
                        </div>
                        <div className="bg-pink-100 rounded-full h-1.5 overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${girlsProgress >= 100 ? 'bg-green-500' : 'bg-pink-500'}`} style={{ width: `${Math.min(girlsProgress, 100)}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                  
                  {/* Overall Completed Progress */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-lg sm:text-2xl font-bold text-green-600">
                      {uni.completed_rooms} <span className="text-xs sm:text-sm text-gray-500 font-normal">done</span>
                    </span>
                    <span className={`text-xs sm:text-sm font-semibold px-2 py-1 rounded ${
                      uniProgress >= 100 ? 'bg-green-100 text-green-700' :
                      uniProgress >= 50 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      Overall: {uniProgress}%
                    </span>
                  </div>
                  
                  {/* Overall Progress Bar */}
                  <div className="bg-gray-200 rounded-full h-2 overflow-hidden mb-2">
                    <div 
                      className={`h-full rounded-full transition-all ${
                        uniProgress >= 100 ? 'bg-green-500' :
                        uniProgress >= 50 ? 'bg-yellow-500' :
                        'bg-blue-500'
                      }`}
                      style={{ width: `${Math.min(uniProgress, 100)}%` }}
                    />
                  </div>
                  
                  <p className="text-[10px] sm:text-xs text-gray-500">
                    Max: {uni.total_rooms} rooms
                  </p>

                   {/* Opening Date Display & Edit */}
                   <div className="mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-gray-200">
                     <div className="flex items-center justify-between mb-1">
                       <div className="flex items-center gap-1 sm:gap-2">
                         <Calendar className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500" />
                         <span className="text-[10px] sm:text-xs text-gray-600 font-semibold">Opening:</span>
                       </div>
                       <button
                         onClick={(e) => {
                           e.stopPropagation();
                           openEditOpeningDateModal(uni);
                         }}
                         className="text-blue-600 hover:text-blue-700 text-[10px] sm:text-xs font-semibold"
                       >
                         {uni.opening_date ? 'Edit' : 'Set'}
                       </button>
                     </div>
                     <p className="text-xs sm:text-sm font-semibold text-gray-800">
                       {uni.opening_date 
                         ? new Date(uni.opening_date).toLocaleDateString('en-IN', {
                             day: '2-digit',
                             month: 'short',
                             year: 'numeric'
                           })
                         : 'Not set'}
                     </p>
                   </div>

                   {/* Start Inspection Buttons */}
                   <div className="mt-2 sm:mt-3">
                     <p className="text-[10px] sm:text-xs text-gray-600 font-semibold mb-1.5 sm:mb-2">Start Inspection</p>
                     <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                       <button
                         type="button"
                         onClick={() => handleStartInspection(uni, 'boys')}
                         disabled={uni.nxtwave_boys_hostel_rooms === 0 || uni.completed_boys_rooms >= uni.nxtwave_boys_hostel_rooms}
                         className={`px-2 py-1.5 sm:py-2 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-semibold shadow-md flex items-center justify-center gap-1 ${
                           uni.nxtwave_boys_hostel_rooms === 0 || uni.completed_boys_rooms >= uni.nxtwave_boys_hostel_rooms
                             ? 'bg-gray-400 cursor-not-allowed text-gray-200'
                             : 'bg-blue-600 hover:bg-blue-700 text-white'
                         }`}
                         title={uni.completed_boys_rooms >= uni.nxtwave_boys_hostel_rooms ? 'All boys rooms inspected' : ''}
                       >
                         👨 Boys {uni.completed_boys_rooms >= uni.nxtwave_boys_hostel_rooms && uni.nxtwave_boys_hostel_rooms > 0 ? '✓' : ''}
                       </button>
                       <button
                         type="button"
                         onClick={() => handleStartInspection(uni, 'girls')}
                         disabled={uni.nxtwave_girls_hostel_rooms === 0 || uni.completed_girls_rooms >= uni.nxtwave_girls_hostel_rooms}
                         className={`px-2 py-1.5 sm:py-2 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-semibold shadow-md flex items-center justify-center gap-1 ${
                           uni.nxtwave_girls_hostel_rooms === 0 || uni.completed_girls_rooms >= uni.nxtwave_girls_hostel_rooms
                             ? 'bg-gray-400 cursor-not-allowed text-gray-200'
                             : 'bg-pink-600 hover:bg-pink-700 text-white'
                         }`}
                         title={uni.completed_girls_rooms >= uni.nxtwave_girls_hostel_rooms ? 'All girls rooms inspected' : ''}
                       >
                         👩 Girls {uni.completed_girls_rooms >= uni.nxtwave_girls_hostel_rooms && uni.nxtwave_girls_hostel_rooms > 0 ? '✓' : ''}
                       </button>
                     </div>
                   </div>
                </div>
              );
            })}
          </div>
        </div>
        
        
        {/* PRIMARY ACTION BUTTON */}
        <div className="mb-4 sm:mb-8 text-center">
          <button
            onClick={() => navigate('/inspector/inspect/new')}
            className="w-full sm:w-auto px-6 sm:px-12 py-4 sm:py-6 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-lg sm:text-2xl font-bold rounded-xl sm:rounded-2xl hover:from-blue-700 hover:to-indigo-700 shadow-2xl hover:shadow-3xl transform hover:scale-105 transition-all duration-200 inline-flex items-center justify-center gap-2 sm:gap-4"
          >
            <span className="text-2xl sm:text-4xl">🚀</span>
            <span className="truncate">Start New Inspection</span>
          </button>
          <p className="text-xs sm:text-sm text-gray-500 mt-2 sm:mt-3 px-4">
            Click to begin AI-guided room inspection
          </p>
        </div>
        
        {/* FILTER BUTTONS */}
        <div className="mb-4 sm:mb-6 space-y-3 sm:space-y-4">
          {/* University Filter */}
          <div className="space-y-2">
            <span className="text-xs sm:text-sm font-semibold text-gray-600 block">University:</span>
            <div className="flex gap-2 flex-wrap">
              <button 
                onClick={() => setUniversityFilter('all')}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all ${
                  universityFilter === 'all' 
                    ? 'bg-blue-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                All
              </button>
              {universities.map(uni => (
                <button 
                  key={uni.id}
                  onClick={() => setUniversityFilter(uni.id)}
                  className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all truncate max-w-full ${
                    universityFilter === uni.id 
                      ? 'bg-blue-600 text-white shadow-lg' 
                      : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                  }`}
                  title={`${uni.name} (${uni.completed_rooms}/${uni.nxtwave_boys_hostel_rooms + uni.nxtwave_girls_hostel_rooms})`}
                >
                  <span className="hidden sm:inline">{uni.name} </span>
                  <span className="sm:hidden">{uni.name.substring(0, 15)}{uni.name.length > 15 ? '...' : ''} </span>
                  ({uni.completed_rooms}/{uni.nxtwave_boys_hostel_rooms + uni.nxtwave_girls_hostel_rooms})
                </button>
              ))}
            </div>
          </div>

          {/* Floor Filter - Search Input */}
          <div className="space-y-2">
            <span className="text-xs sm:text-sm font-semibold text-gray-600 block">Floor:</span>
            <div className="flex gap-2 items-center">
              <input
                type="text"
                placeholder="Search floor number..."
                value={floorFilter === 'all' ? '' : floorFilter}
                onChange={(e) => setFloorFilter(e.target.value.trim() || 'all')}
                className="px-3 py-2 border-2 border-gray-300 rounded-lg text-sm w-48 focus:border-blue-500 focus:outline-none"
              />
              {floorFilter !== 'all' && (
                <button 
                  onClick={() => setFloorFilter('all')}
                  className="px-3 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg text-xs font-semibold text-gray-700"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Gender Filter */}
          <div className="space-y-2">
            <span className="text-xs sm:text-sm font-semibold text-gray-600 block">Gender:</span>
            <div className="flex gap-2 flex-wrap">
              <button 
                onClick={() => setGenderFilter('all')}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all ${
                  genderFilter === 'all' 
                    ? 'bg-blue-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                All
              </button>
              <button 
                onClick={() => setGenderFilter('boys')}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all ${
                  genderFilter === 'boys' 
                    ? 'bg-blue-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                👨 Boys
              </button>
              <button 
                onClick={() => setGenderFilter('girls')}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all ${
                  genderFilter === 'girls' 
                    ? 'bg-pink-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                👩 Girls
              </button>
            </div>
          </div>

          {/* Date Filter */}
          <div className="space-y-2">
            <span className="text-xs sm:text-sm font-semibold text-gray-600 block">Date:</span>
            <div className="flex gap-2 flex-wrap">
              <button 
                onClick={() => setDateFilter('all')}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all ${
                  dateFilter === 'all' 
                    ? 'bg-blue-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                All Time
              </button>
              <button 
                onClick={() => setDateFilter('today')}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all ${
                  dateFilter === 'today' 
                    ? 'bg-blue-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                Today
              </button>
              <button 
                onClick={() => setDateFilter('week')}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all ${
                  dateFilter === 'week' 
                    ? 'bg-blue-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                This Week
              </button>
              <button 
                onClick={() => setDateFilter('month')}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all ${
                  dateFilter === 'month' 
                    ? 'bg-blue-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                This Month
              </button>
            </div>
          </div>

          {/* Status Filter */}
          <div className="space-y-2">
            <span className="text-xs sm:text-sm font-semibold text-gray-600 block">Status:</span>
            <div className="flex gap-2 flex-wrap">
              <button 
                onClick={() => setFilter('all')}
                className={`px-3 sm:px-5 py-1.5 sm:py-3 rounded-lg font-bold text-xs sm:text-sm transition-all ${
                  filter === 'all' 
                    ? 'bg-blue-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                <span className="hidden sm:inline">All </span>({baseFilteredInspections.length})
              </button>
              <button 
                onClick={() => setFilter('completed')}
                className={`px-3 sm:px-5 py-1.5 sm:py-3 rounded-lg font-bold text-xs sm:text-sm transition-all ${
                  filter === 'completed' 
                    ? 'bg-green-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                ✅ <span className="hidden sm:inline">Completed </span>({completedCount})
              </button>
              <button 
                onClick={() => setFilter('critical')}
                className={`px-3 sm:px-5 py-1.5 sm:py-3 rounded-lg font-bold text-xs sm:text-sm transition-all ${
                  filter === 'critical' 
                    ? 'bg-red-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                🚨 <span className="hidden sm:inline">Critical </span>({criticalCount})
              </button>
              <button 
                onClick={() => setFilter('ready')}
                className={`px-3 sm:px-5 py-1.5 sm:py-3 rounded-lg font-bold text-xs sm:text-sm transition-all ${
                  filter === 'ready' 
                    ? 'bg-green-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                🟢 <span className="hidden sm:inline">Ready </span>({readyCount})
              </button>
              <button 
                onClick={() => setFilter('draft')}
                className={`px-3 sm:px-5 py-1.5 sm:py-3 rounded-lg font-bold text-xs sm:text-sm transition-all ${
                  filter === 'draft' 
                    ? 'bg-slate-600 text-white shadow-lg' 
                    : 'bg-white border-2 border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                📝 <span className="hidden sm:inline">Draft </span>({draftCount})
              </button>
            </div>
          </div>
        </div>
        
        {/* In Progress Inspections */}
        {inProgressCount > 0 && (
          <div className="mb-4 sm:mb-6 bg-yellow-50 border-2 border-yellow-300 rounded-lg sm:rounded-xl p-3 sm:p-6">
            <h3 className="text-base sm:text-lg font-bold text-yellow-900 mb-3 sm:mb-4">⚠️ Resume In-Progress ({inProgressCount})</h3>
            <div className="space-y-2 sm:space-y-3">
              {inspections
                .filter(i => i.status === 'draft')
                .slice(0, 3)
                .map(inspection => (
                  <div key={inspection.id} className="bg-white rounded-lg p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-gray-900 text-sm sm:text-base truncate">Room {inspection.room_number}</div>
                      <div className="text-xs sm:text-sm text-gray-600 truncate">{inspection.university_name}</div>
                    </div>
                    <button
                      onClick={() => navigate(`/inspector/inspection/${inspection.id}/session`)}
                      className="w-full sm:w-auto px-4 sm:px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-sm transition-all"
                    >
                      ▶️ Resume
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}
        
        {/* INSPECTIONS TABLE/CARDS */}
        <div className="bg-white rounded-lg sm:rounded-xl shadow-lg overflow-hidden">
          <div className="p-3 sm:p-6 border-b border-gray-200 bg-gray-50">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg sm:text-2xl font-bold text-gray-900">Recent Inspections</h2>
                <p className="text-xs sm:text-sm text-gray-600 mt-1">Sorted by university</p>
              </div>
            </div>
          </div>
          
          {/* Desktop Table & Mobile Cards */}
          {paginatedInspections.length > 0 ? (
            <>
              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-100 border-b-2 border-gray-300">
                    <tr>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase">University</th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase">Room</th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase">Gender</th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase">Date & Time</th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase">Status</th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase">Score</th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase">Issues</th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {paginatedInspections.map(inspection => (
                      <tr key={inspection.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4 text-sm text-gray-700 font-medium">
                          <div className="font-bold">{inspection.university_name}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-bold text-gray-900 text-lg">{inspection.room_number}</div>
                          <div className="text-xs text-gray-500">Floor {inspection.floor_number}</div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`px-3 py-1 text-xs font-bold rounded-full ${
                            inspection.hostel_type === 'boys' 
                              ? 'bg-blue-100 text-blue-800' 
                              : inspection.hostel_type === 'girls'
                              ? 'bg-pink-100 text-pink-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {inspection.hostel_type === 'boys' ? '👨 Boys' : 
                             inspection.hostel_type === 'girls' ? '👩 Girls' : 
                             'N/A'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900 font-medium">
                            {formatDate(inspection.created_at)}
                          </div>
                          <div className="text-xs text-gray-500">
                            {formatTime(inspection.created_at)}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`px-3 py-1 text-xs font-bold rounded-full ${
                            inspection.status === 'submitted' || inspection.status === 'approved'
                              ? 'bg-green-100 text-green-800'
                              : inspection.status === 'requires_reinspection'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-yellow-100 text-yellow-800'
                          }`}>
                            {inspection.status.replace('_', ' ').toUpperCase()}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {inspection.overall_score ? (
                            <div className={`text-3xl font-bold ${
                              inspection.overall_score >= 90 ? 'text-green-600' :
                              inspection.overall_score >= 70 ? 'text-yellow-600' :
                              'text-red-600'
                            }`}>
                              {inspection.overall_score}%
                            </div>
                          ) : (
                            <span className="text-gray-400">N/A</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <div className="space-y-1 text-sm">
                            {inspection.critical_issues_count > 0 && (
                              <div className="text-red-600 font-bold">
                                🔴 {inspection.critical_issues_count} Critical
                              </div>
                            )}
                            {inspection.high_issues_count > 0 && (
                              <div className="text-yellow-600 font-semibold">
                                🟡 {inspection.high_issues_count} High
                              </div>
                            )}
                            {inspection.critical_issues_count === 0 && inspection.high_issues_count === 0 && (
                              <div className="text-green-600 font-semibold">
                                ✅ No major issues
                              </div>
                            )}
                          </div>
                        </td>
                         <td className="px-6 py-4">
                          <div className="flex gap-2 flex-wrap">
                            {inspection.status === 'draft' ? (
                              <button
                                onClick={() => navigate(`/inspector/inspection/${inspection.id}/session`)}
                                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-semibold text-sm transition-colors inline-flex items-center gap-2"
                              >
                                ▶️ Resume
                              </button>
                            ) : (
                              <>
                                <button
                                  onClick={() => navigate(`/inspector/inspection/${inspection.id}`)}
                                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold text-sm transition-colors"
                                >
                                  View
                                </button>
                                <button
                                  onClick={() => setReinspectingInspection(inspection)}
                                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-semibold text-sm transition-colors inline-flex items-center gap-2"
                                  title="New inspection for this room"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => setHistoryRoom({
                                roomId: inspection.room_id,
                                roomNumber: inspection.room_number,
                                universityName: inspection.university_name
                              })}
                              className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-semibold text-sm transition-colors inline-flex items-center gap-2"
                              title="View room history"
                            >
                              <History className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setDeletingInspection(inspection.id)}
                              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-semibold text-sm transition-colors inline-flex items-center gap-2"
                              title="Delete this inspection"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-gray-200">
                {paginatedInspections.map(inspection => (
                  <div key={inspection.id} className="p-3 hover:bg-gray-50 transition-colors">
                    <div className="space-y-3">
                      {/* University & Room */}
                      <div>
                        <div className="font-bold text-gray-900 text-sm">{inspection.university_name}</div>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <div className="font-bold text-gray-900">Room {inspection.room_number}</div>
                          <div className="text-xs text-gray-500">Floor {inspection.floor_number}</div>
                          <span className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                            inspection.hostel_type === 'boys' 
                              ? 'bg-blue-100 text-blue-800' 
                              : inspection.hostel_type === 'girls'
                              ? 'bg-pink-100 text-pink-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {inspection.hostel_type === 'boys' ? '👨 Boys' : 
                             inspection.hostel_type === 'girls' ? '👩 Girls' : 
                             'N/A'}
                          </span>
                        </div>
                      </div>

                      {/* Date & Time */}
                      <div className="flex items-center gap-4 text-xs text-gray-600">
                        <span>{formatDate(inspection.created_at)}</span>
                        <span>{formatTime(inspection.created_at)}</span>
                      </div>

                      {/* Status & Score */}
                      <div className="flex items-center justify-between">
                        <span className={`px-2 py-1 text-xs font-bold rounded-full ${
                          inspection.status === 'submitted' || inspection.status === 'approved'
                            ? 'bg-green-100 text-green-800'
                            : inspection.status === 'requires_reinspection'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          {inspection.status.replace('_', ' ').toUpperCase()}
                        </span>
                        {inspection.overall_score ? (
                          <div className={`text-2xl font-bold ${
                            inspection.overall_score >= 90 ? 'text-green-600' :
                            inspection.overall_score >= 70 ? 'text-yellow-600' :
                            'text-red-600'
                          }`}>
                            {inspection.overall_score}%
                          </div>
                        ) : (
                          <span className="text-gray-400 text-sm">N/A</span>
                        )}
                      </div>

                      {/* Issues */}
                      {(inspection.critical_issues_count > 0 || inspection.high_issues_count > 0) && (
                        <div className="flex flex-wrap gap-2 text-xs">
                          {inspection.critical_issues_count > 0 && (
                            <span className="text-red-600 font-bold">
                              🔴 {inspection.critical_issues_count} Critical
                            </span>
                          )}
                          {inspection.high_issues_count > 0 && (
                            <span className="text-yellow-600 font-semibold">
                              🟡 {inspection.high_issues_count} High
                            </span>
                          )}
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex flex-wrap gap-2 pt-2 border-t">
                        {inspection.status === 'draft' ? (
                          <button
                            onClick={() => navigate(`/inspector/inspection/${inspection.id}/session`)}
                            className="flex-1 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-semibold text-xs transition-colors inline-flex items-center justify-center gap-1"
                          >
                            ▶️ Resume
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={() => navigate(`/inspector/inspection/${inspection.id}`)}
                              className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold text-xs transition-colors"
                            >
                              View
                            </button>
                            <button
                              onClick={() => setReinspectingInspection(inspection)}
                              className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-semibold text-xs transition-colors inline-flex items-center justify-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => setHistoryRoom({
                            roomId: inspection.room_id,
                            roomNumber: inspection.room_number,
                            universityName: inspection.university_name
                          })}
                          className="px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-semibold text-xs transition-colors inline-flex items-center justify-center gap-1"
                          title="View room history"
                        >
                          <History className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => setDeletingInspection(inspection.id)}
                          className="px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-semibold text-xs transition-colors inline-flex items-center justify-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              
              
              {/* Pagination */}
              {totalPages > 1 && (
                <div className="p-3 sm:p-4 border-t border-gray-200 bg-gray-50">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="text-xs sm:text-sm text-gray-600">
                      <strong>{(currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, totalInspections)}</strong> of <strong>{totalInspections}</strong>
                    </div>
                    <div className="flex gap-1 sm:gap-2 flex-wrap justify-center">
                      <button
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="px-3 sm:px-4 py-1.5 sm:py-2 border border-gray-300 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed font-semibold text-xs sm:text-sm"
                      >
                        Prev
                      </button>
                      {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                        let page = i + 1;
                        if (totalPages > 5) {
                          if (currentPage > 3) page = currentPage - 2 + i;
                          if (currentPage > totalPages - 3) page = totalPages - 4 + i;
                        }
                        return (
                          <button
                            key={page}
                            onClick={() => setCurrentPage(page)}
                            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs sm:text-sm ${
                              currentPage === page
                                ? 'bg-blue-600 text-white'
                                : 'border border-gray-300 hover:bg-gray-100'
                            }`}
                          >
                            {page}
                          </button>
                        );
                      })}
                      <button
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="px-3 sm:px-4 py-1.5 sm:py-2 border border-gray-300 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed font-semibold text-xs sm:text-sm"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-6 sm:p-12 text-center">
              <div className="text-4xl sm:text-6xl mb-3 sm:mb-4">📋</div>
              <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-2">No Inspections Yet</h3>
              <p className="text-sm sm:text-base text-gray-600 mb-4 sm:mb-6">
                {filter === 'all' && universityFilter === 'all'
                  ? 'Start your first inspection by clicking the button above'
                  : `No inspections matching the current filters`
                }
              </p>
              {(filter !== 'all' || universityFilter !== 'all') && (
                <button
                  onClick={() => {
                    setFilter('all');
                    setUniversityFilter('all');
                  }}
                  className="px-4 sm:px-6 py-2 sm:py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold text-sm sm:text-base"
                >
                  Clear Filters
                </button>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deletingInspection} onOpenChange={(open) => !open && setDeletingInspection(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl text-red-600">Delete Inspection</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-gray-700 mb-4">
              Are you sure you want to delete this inspection? This action cannot be undone.
            </p>
            <p className="text-sm text-gray-500">
              All associated data including issues, photos, and chat history will be permanently deleted.
            </p>
          </div>
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => setDeletingInspection(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                try {
                  // Delete associated media files from storage
                  const { data: mediaFiles } = await supabase
                    .from('inspection_media')
                    .select('storage_path')
                    .eq('inspection_id', deletingInspection);

                  if (mediaFiles && mediaFiles.length > 0) {
                    const filePaths = mediaFiles.map(m => m.storage_path);
                    await supabase.storage.from('inspection-media').remove(filePaths);
                  }

                  // Delete inspection (cascade will handle issues and media records)
                  const { error } = await supabase
                    .from('inspections')
                    .delete()
                    .eq('id', deletingInspection);

                  if (error) throw error;

                  toast.success('Inspection deleted successfully');
                  setDeletingInspection(null);
                  fetchDashboardData();
                } catch (error: any) {
                  console.error('Error deleting inspection:', error);
                  toast.error('Failed to delete inspection: ' + error.message);
                }
              }}
            >
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reinspect Confirmation Dialog */}
      <Dialog open={!!reinspectingInspection} onOpenChange={(open) => !open && setReinspectingInspection(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl text-amber-600">Reinspect Room</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-gray-700 mb-4">
              Start a new inspection for this room? The previous inspection data will be preserved for records.
            </p>
            {reinspectingInspection && (
              <div className="bg-gray-50 p-3 rounded-lg space-y-1 text-sm">
                <p><strong>University:</strong> {reinspectingInspection.rooms?.universities?.name}</p>
                <p><strong>Room:</strong> {reinspectingInspection.rooms?.room_number}</p>
                <p><strong>Floor:</strong> {reinspectingInspection.rooms?.floor}</p>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => setReinspectingInspection(null)}
            >
              Cancel
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700"
              onClick={async () => {
                try {
                  const oldInspection = reinspectingInspection;
                  const oldAiAnalysis = oldInspection.ai_analysis || {};
                  const roomData = oldInspection.rooms || {};
                  
                  // Extract room configuration from ai_analysis first, then fallback to room data
                  const sharingCount = oldAiAnalysis.sharing || oldAiAnalysis.numericSharing || roomData.capacity || 2;
                  const hasAc = typeof oldAiAnalysis.hasAc === 'boolean' ? oldAiAnalysis.hasAc : (roomData.has_ac ?? false);
                  const hostelType = oldAiAnalysis.hostelType || 'boys';
                  const block = oldAiAnalysis.block || '';
                  
                  // Create new inspection with is_reinspection flag and parent link
                  // Explicitly preserve all room configuration for the new inspection
                  const { data: newInspection, error } = await supabase
                    .from('inspections')
                    .insert({
                      room_id: oldInspection.room_id,
                      inspector_id: user?.id,
                      status: 'draft',
                      is_reinspection: true,
                      parent_inspection_id: oldInspection.id,
                      ai_analysis: {
                        sharing: sharingCount,
                        hasAc: hasAc,
                        hostelType: hostelType,
                        block: block,
                        totalRoomsTarget: oldAiAnalysis.totalRoomsTarget || 1
                      }
                    })
                    .select()
                    .single();

                  if (error) throw error;

                  toast.success('Reinspection started!');
                  setReinspectingInspection(null);
                  
                  // Navigate to the new inspection session
                  navigate(`/inspector/inspection/${newInspection.id}/session`);
                } catch (error: any) {
                  console.error('Error starting reinspection:', error);
                  toast.error('Failed to start reinspection: ' + error.message);
                }
              }}
            >
              Start Reinspection
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Room Assignment Modal */}
      <Dialog open={!!editingUniversity} onOpenChange={(open) => !open && setEditingUniversity(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl">Modify Room Assignment</DialogTitle>
          </DialogHeader>
          
          {editingUniversity && (
            <div className="space-y-6 py-4">
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-4">
                <h4 className="font-bold text-blue-900 text-lg">{editingUniversity.name}</h4>
                <p className="text-sm text-blue-700">📍 {editingUniversity.location}</p>
                <p className="text-sm text-blue-600 mt-1">Total university rooms: <strong>{editingUniversity.total_rooms}</strong></p>
              </div>

              {/* Edit Boys Hostel Rooms */}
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
                    value={newBoysRooms}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setNewBoysRooms(Math.max(0, val));
                    }}
                    className="text-center text-4xl font-bold w-32 h-20 border-2 border-blue-300 focus:border-blue-500"
                  />
                  
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewBoysRooms(prev => prev + 1)}
                    className="h-14 w-14"
                  >
                    <Plus className="w-6 h-6" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewBoysRooms(prev => prev + 10)}
                    className="h-14 w-14 text-xl"
                  >
                    +10
                  </Button>
                </div>
              </div>

              {/* Edit Girls Hostel Rooms */}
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
                    value={newGirlsRooms}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setNewGirlsRooms(Math.max(0, val));
                    }}
                    className="text-center text-4xl font-bold w-32 h-20 border-2 border-pink-300 focus:border-pink-500"
                  />
                  
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewGirlsRooms(prev => prev + 1)}
                    className="h-14 w-14"
                  >
                    <Plus className="w-6 h-6" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setNewGirlsRooms(prev => prev + 10)}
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
                </div>
              </div>

              {/* Quick selection buttons */}
              <div>
                <Label className="text-sm font-medium mb-2 block">Quick Select (applies to last edited field)</Label>
                <div className="flex flex-wrap gap-2">
                  {[10, 20, 30, 40, 50, 75, 100, 150, 200, 250, 300].map(num => (
                    <Button
                      key={num}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        // Apply to both fields equally
                        setNewBoysRooms(Math.floor(num / 2));
                        setNewGirlsRooms(Math.ceil(num / 2));
                      }}
                    >
                      {num}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Info */}
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                <p className="text-sm text-yellow-800">
                  <strong>📊 Info:</strong> Currently completed {editingUniversity.completed_rooms} rooms. 
                  Progress and average scoring will be calculated based on this assigned count.
                </p>
              </div>

              {/* Action buttons */}
              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline" size="lg" onClick={() => setEditingUniversity(null)}>
                  Cancel
                </Button>
                <Button size="lg" onClick={handleSaveAssignment} className="px-8">
                  Save Assignment
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Opening Date Edit Dialog */}
      <Dialog open={!!editingOpeningDate} onOpenChange={(open) => !open && setEditingOpeningDate(null)}>
        <DialogContent className="max-w-md">
          {editingOpeningDate && (
            <div className="space-y-6">
              <DialogHeader>
                <DialogTitle className="text-2xl font-bold">
                  📅 Set Opening Date
                </DialogTitle>
                <p className="text-sm text-gray-600">
                  {editingOpeningDate.name}
                </p>
              </DialogHeader>

              <div className="space-y-4">
                <div>
                  <Label className="text-sm font-medium mb-2 block">Opening Date</Label>
                  <Input
                    type="date"
                    value={newOpeningDate}
                    onChange={(e) => setNewOpeningDate(e.target.value)}
                    className="text-lg font-semibold"
                  />
                  <p className="text-xs text-gray-500 mt-2">
                    Set the date when this university hostel will open for students
                  </p>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                  <p className="text-sm text-blue-800">
                    <strong>📢 Note:</strong> All portal users will see notifications when 15 days or less remain until opening.
                  </p>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <Button variant="outline" size="lg" onClick={() => setEditingOpeningDate(null)}>
                    Cancel
                  </Button>
                  <Button size="lg" onClick={handleSaveOpeningDate} className="px-8">
                    Save Date
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Room Inspection History Dialog */}
      {historyRoom && (
        <RoomInspectionHistory
          open={!!historyRoom}
          onClose={() => setHistoryRoom(null)}
          roomId={historyRoom.roomId}
          roomNumber={historyRoom.roomNumber}
          universityName={historyRoom.universityName}
          onInspectionDeleted={fetchDashboardData}
          canDelete={true}
        />
      )}
    </div>
  );
}
