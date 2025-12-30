import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';
import { ArrowLeft, UserPlus, X, Building2, User, Loader2, Users, GraduationCap, CheckCircle2, Search } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
interface Inspector {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
}
interface University {
  id: string;
  name: string;
  location: string;
}
interface Assignment {
  id: string;
  inspector_id: string;
  university_id: string;
  assigned_at: string;
  inspector_email?: string;
  inspector_name?: string;
  university_name?: string;
  university_location?: string;
}
export default function InspectorAssignments() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [inspectors, setInspectors] = useState<Inspector[]>([]);
  const [universities, setUniversities] = useState<University[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedInspector, setSelectedInspector] = useState<string>('');
  const [selectedUniversities, setSelectedUniversities] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  useEffect(() => {
    fetchData();
  }, []);
  const fetchData = async () => {
    try {
      setLoading(true);
      const {
        data: inspectorRoles,
        error: rolesError
      } = await supabase.from('user_roles').select('user_id').eq('role', 'inspector');
      if (rolesError) throw rolesError;
      const inspectorIds = inspectorRoles?.map(r => r.user_id) || [];
      const {
        data: profiles,
        error: profilesError
      } = await supabase.from('profiles').select('id, email, full_name').in('id', inspectorIds);
      if (profilesError) throw profilesError;
      setInspectors(profiles?.map(p => ({
        id: p.id,
        user_id: p.id,
        email: p.email,
        full_name: p.full_name
      })) || []);
      const {
        data: unis,
        error: uniError
      } = await supabase.from('universities').select('id, name, location').order('name');
      if (uniError) throw uniError;
      setUniversities(unis || []);
      const {
        data: assignmentsData,
        error: assignError
      } = await supabase.from('inspector_assignments').select('*');
      if (assignError) throw assignError;
      const enrichedAssignments = (assignmentsData || []).map(a => {
        const inspector = profiles?.find(p => p.id === a.inspector_id);
        const university = unis?.find(u => u.id === a.university_id);
        return {
          ...a,
          inspector_email: inspector?.email,
          inspector_name: inspector?.full_name,
          university_name: university?.name,
          university_location: university?.location
        };
      });
      setAssignments(enrichedAssignments);
    } catch (error: any) {
      console.error('Error fetching data:', error);
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };
  const handleAssign = async () => {
    if (!selectedInspector || selectedUniversities.length === 0) {
      toast.error('Please select an inspector and at least one university');
      return;
    }
    const newUniversityIds = selectedUniversities.filter(uniId => {
      const existingAssignment = assignments.find(a => a.inspector_id === selectedInspector && a.university_id === uniId);
      return !existingAssignment;
    });
    if (newUniversityIds.length === 0) {
      toast.error('This inspector is already assigned to all selected universities');
      return;
    }
    try {
      setSaving(true);
      const currentUser = (await supabase.auth.getUser()).data.user?.id;
      const insertData = newUniversityIds.map(uniId => ({
        inspector_id: selectedInspector,
        university_id: uniId,
        assigned_by: currentUser
      }));
      const {
        data,
        error
      } = await supabase.from('inspector_assignments').insert(insertData).select();
      if (error) throw error;
      const inspector = inspectors.find(i => i.user_id === selectedInspector);
      const newAssignments = (data || []).map(d => {
        const university = universities.find(u => u.id === d.university_id);
        return {
          ...d,
          inspector_email: inspector?.email,
          inspector_name: inspector?.full_name,
          university_name: university?.name,
          university_location: university?.location
        };
      });
      setAssignments(prev => [...prev, ...newAssignments]);
      toast.success(`${inspector?.full_name} assigned to ${newUniversityIds.length} ${newUniversityIds.length === 1 ? 'university' : 'universities'}`);
      setSelectedInspector('');
      setSelectedUniversities([]);
    } catch (error: any) {
      console.error('Error creating assignment:', error);
      toast.error('Failed to create assignment');
    } finally {
      setSaving(false);
    }
  };
  const handleRemoveAssignment = async (assignmentId: string) => {
    try {
      const {
        error
      } = await supabase.from('inspector_assignments').delete().eq('id', assignmentId);
      if (error) throw error;
      setAssignments(prev => prev.filter(a => a.id !== assignmentId));
      toast.success('Assignment removed');
    } catch (error: any) {
      console.error('Error removing assignment:', error);
      toast.error('Failed to remove assignment');
    }
  };
  const filteredUniversities = universities.filter(u => u.name.toLowerCase().includes(searchQuery.toLowerCase()) || u.location.toLowerCase().includes(searchQuery.toLowerCase()));
  const assignmentsByInspector = inspectors.map(inspector => ({
    inspector,
    universities: assignments.filter(a => a.inspector_id === inspector.user_id).map(a => ({
      assignmentId: a.id,
      universityId: a.university_id,
      universityName: a.university_name,
      universityLocation: a.university_location
    }))
  }));
  const selectedInspectorData = inspectors.find(i => i.user_id === selectedInspector);
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50">
        <div className="text-center">
          <Loader2 className="h-10 w-10 animate-spin mx-auto mb-4 text-blue-600" />
          <p className="text-slate-600 font-medium">Loading assignments...</p>
        </div>
      </div>;
  }
  return <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md shadow-sm border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate('/admin/dashboard')} className="hover:bg-slate-100">
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Inspector Assignments</h1>
              <p className="text-sm text-slate-500">Manage university assignments for inspectors</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4 mb-6 sm:mb-8">
          <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white border-0 shadow-lg shadow-blue-500/20">
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-100 text-xs sm:text-sm font-medium">Inspectors</p>
                  <p className="text-2xl sm:text-3xl font-bold">{inspectors.length}</p>
                </div>
                <Users className="h-8 w-8 sm:h-10 sm:w-10 text-blue-200" />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-emerald-500 to-emerald-600 text-white border-0 shadow-lg shadow-emerald-500/20">
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-emerald-100 text-xs sm:text-sm font-medium">Universities</p>
                  <p className="text-2xl sm:text-3xl font-bold">{universities.length}</p>
                </div>
                <GraduationCap className="h-8 w-8 sm:h-10 sm:w-10 text-emerald-200" />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-violet-500 to-violet-600 text-white border-0 shadow-lg shadow-violet-500/20">
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-violet-100 text-xs sm:text-sm font-medium">Assignments</p>
                  <p className="text-2xl sm:text-3xl font-bold">{assignments.length}</p>
                </div>
                <CheckCircle2 className="h-8 w-8 sm:h-10 sm:w-10 text-violet-200" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Create Assignment Card */}
        <Card className="mb-6 sm:mb-8 border-0 shadow-xl bg-white">
          <CardHeader className="border-b bg-gradient-to-r from-slate-50 to-blue-50/50 pb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30">
                <UserPlus className="h-5 w-5 text-white" />
              </div>
              <div>
                <CardTitle className="text-lg sm:text-xl">Create New Assignment</CardTitle>
                <CardDescription>Select an inspector and assign universities</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Inspector Selection */}
              <div className="space-y-3">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <User className="h-4 w-4 text-slate-500" />
                  Select Inspector
                </label>
                <Select value={selectedInspector} onValueChange={value => {
                setSelectedInspector(value);
                setSelectedUniversities([]);
              }}>
                  <SelectTrigger className="h-12 border-slate-200 focus:ring-blue-500 focus:border-blue-500">
                    <SelectValue placeholder="Choose an inspector..." />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    {inspectors.map(inspector => <SelectItem key={inspector.user_id} value={inspector.user_id}>
                        <div className="flex items-center gap-3 py-1">
                          <div className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white text-sm font-semibold">
                            {inspector.full_name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-medium text-slate-900">{inspector.full_name}</p>
                            <p className="text-xs text-slate-500">{inspector.email}</p>
                          </div>
                        </div>
                      </SelectItem>)}
                  </SelectContent>
                </Select>

                {selectedInspectorData && <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-lg">
                        {selectedInspectorData.full_name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{selectedInspectorData.full_name}</p>
                        <p className="text-sm text-slate-500">{selectedInspectorData.email}</p>
                        <p className="text-xs text-blue-600 mt-1">
                          {assignments.filter(a => a.inspector_id === selectedInspector).length} universities assigned
                        </p>
                      </div>
                    </div>
                  </div>}
              </div>

              {/* University Selection */}
              <div className="space-y-3">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-slate-500" />
                  Select Universities
                  {selectedUniversities.length > 0 && <Badge className="ml-auto bg-blue-600">{selectedUniversities.length} selected</Badge>}
                </label>
                
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input placeholder="Search universities..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10 h-11 border-slate-200 focus:ring-blue-500 focus:border-blue-500" />
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                  <div className="max-h-[280px] overflow-y-auto">
                    {filteredUniversities.length === 0 ? <div className="p-6 text-center text-slate-500">
                        No universities found
                      </div> : <div className="divide-y divide-slate-100">
                        {filteredUniversities.map(university => {
                      const isSelected = selectedUniversities.includes(university.id);
                      const isAlreadyAssigned = selectedInspector && assignments.some(a => a.inspector_id === selectedInspector && a.university_id === university.id);
                      return <label key={university.id} className={`flex items-center gap-3 p-3 cursor-pointer transition-all ${isAlreadyAssigned ? 'bg-slate-100 opacity-60 cursor-not-allowed' : isSelected ? 'bg-blue-50 border-l-4 border-l-blue-500' : 'bg-white hover:bg-slate-50'}`}>
                              <Checkbox checked={isSelected} disabled={isAlreadyAssigned || !selectedInspector} onCheckedChange={checked => {
                          if (checked) {
                            setSelectedUniversities(prev => [...prev, university.id]);
                          } else {
                            setSelectedUniversities(prev => prev.filter(id => id !== university.id));
                          }
                        }} className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600" />
                              <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-500 flex items-center justify-center flex-shrink-0">
                                <Building2 className="h-4 w-4 text-white" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-slate-900 text-sm truncate">{university.name}</p>
                                <p className="text-xs text-slate-500">{university.location}</p>
                              </div>
                              {isAlreadyAssigned && <Badge variant="secondary" className="text-xs bg-slate-200 text-slate-600 flex-shrink-0">
                                  Assigned
                                </Badge>}
                            </label>;
                    })}
                      </div>}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Button */}
            <div className="mt-6 flex justify-end">
              <Button onClick={handleAssign} disabled={saving || !selectedInspector || selectedUniversities.length === 0} size="lg" className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 shadow-lg shadow-blue-600/30 px-8">
                {saving ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : <UserPlus className="h-5 w-5 mr-2" />}
                Assign {selectedUniversities.length > 0 ? `(${selectedUniversities.length})` : ''}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Current Assignments */}
        <div className="space-y-4 sm:space-y-6">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="h-5 w-5 text-slate-600" />
            Current Assignments
          </h2>
          
          {assignmentsByInspector.length === 0 ? <Card className="border-0 shadow-lg">
              <CardContent className="py-12 text-center">
                <Users className="h-12 w-12 mx-auto text-slate-300 mb-4" />
                <p className="text-slate-500">No inspectors found. Create inspector accounts first.</p>
              </CardContent>
            </Card> : <div className="grid gap-4">
              {assignmentsByInspector.map(({
            inspector,
            universities: assignedUnis
          }) => <Card key={inspector.user_id} className="border border-slate-200 shadow-md overflow-hidden hover:shadow-lg transition-shadow">
                  <div className="bg-gradient-to-r from-slate-50 to-blue-50 px-4 sm:px-6 py-4 border-b border-slate-200">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 sm:gap-4">
                        <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-md">
                          {inspector.full_name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h3 className="font-semibold text-slate-900 text-sm sm:text-base">{inspector.full_name}</h3>
                          <p className="text-sm text-slate-500">{inspector.email}</p>
                        </div>
                      </div>
                      <Badge className={`${assignedUnis.length > 0 ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'}`}>
                        {assignedUnis.length} {assignedUnis.length === 1 ? 'university' : 'universities'}
                      </Badge>
                    </div>
                  </div>
                  <CardContent className="p-4 sm:p-5 bg-white">
                    {assignedUnis.length === 0 ? <p className="text-slate-400 text-sm italic text-center py-2">No universities assigned yet</p> : <div className="flex flex-wrap gap-2">
                        {assignedUnis.map(uni => <div key={uni.assignmentId} className="group flex items-center gap-2 bg-slate-100 hover:bg-slate-200 rounded-full pl-1 pr-2 py-1 transition-colors">
                            <div className="h-7 w-7 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-500 flex items-center justify-center">
                              <Building2 className="h-3.5 w-3.5 text-white" />
                            </div>
                            <span className="text-sm font-medium text-slate-700">{uni.universityName}</span>
                            <span className="text-xs text-slate-500 hidden sm:inline">({uni.universityLocation})</span>
                            <button onClick={() => handleRemoveAssignment(uni.assignmentId)} className="ml-1 p-1 opacity-0 group-hover:opacity-100 hover:bg-red-100 rounded-full transition-all" title="Remove assignment">
                              <X className="h-3.5 w-3.5 text-red-500" />
                            </button>
                          </div>)}
                      </div>}
                  </CardContent>
                </Card>)}
            </div>}
        </div>
      </main>
    </div>;
}