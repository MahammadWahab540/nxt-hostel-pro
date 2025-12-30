import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { RoomInspectionHistory } from '@/components/inspector/RoomInspectionHistory';
import { ArrowLeft, Download, Printer, AlertTriangle, CheckCircle2, XCircle, Camera, Calendar, MapPin, User, Building, History } from 'lucide-react';
interface CategoryScore {
  score: number;
  status: string;
  notes: string;
}
interface DetailedFinding {
  category: string;
  item: string;
  status: string;
  issue?: string;
  severity?: string;
  recommendation?: string;
}
interface Recommendation {
  priority: string;
  action: string;
  estimatedCost?: string;
  timeframe?: string;
}
interface AIAnalysis {
  summary?: {
    overallScore: number;
    status: string;
    totalIssues: number;
    criticalIssues: number;
    highIssues: number;
    mediumIssues: number;
    lowIssues: number;
  };
  executiveSummary?: string;
  categoryScores?: Record<string, CategoryScore>;
  detailedFindings?: DetailedFinding[];
  recommendations?: Recommendation[];
  conclusion?: string;
  hostelType?: string;
  block?: string;
}
interface ChatMessage {
  id: string;
  role: string;
  content: string;
  timestamp: string;
  mediaUrl?: string;
  mediaType?: string;
}
export default function InspectionReport() {
  const {
    inspectionId
  } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    userRole
  } = useAuth();
  const [inspection, setInspection] = useState<any>(null);
  const [issues, setIssues] = useState<any[]>([]);
  const [media, setMedia] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Check if we came from history view
  const fromHistory = location.state?.fromHistory;
  const historyRoomId = location.state?.roomId;
  const historyRoomNumber = location.state?.roomNumber;
  const historyUniversityName = location.state?.universityName;
  useEffect(() => {
    if (inspectionId) {
      fetchInspectionReport();
    }
  }, [inspectionId]);
  const fetchInspectionReport = async () => {
    try {
      const {
        data: inspData,
        error: inspError
      } = await supabase.from('inspections').select(`
          *,
          rooms (
            id,
            room_number,
            room_type,
            floor,
            capacity,
            has_ac,
            universities (name, location)
          )
        `).eq('id', inspectionId).single();
      if (inspError) throw inspError;
      setInspection(inspData);

      // Fetch all media from inspection_media table
      const {
        data: mediaData,
        error: mediaError
      } = await supabase.from('inspection_media').select('*').eq('inspection_id', inspectionId).order('uploaded_at', {
        ascending: true
      });
      if (!mediaError && mediaData) {
        setMedia(mediaData);
      }

      // Fetch issues
      const {
        data: issuesData,
        error: issuesError
      } = await supabase.from('issues').select('*').eq('inspection_id', inspectionId).order('severity', {
        ascending: true
      });
      if (issuesError) throw issuesError;
      setIssues(issuesData || []);
    } catch (error) {
      console.error('Error fetching report:', error);
      toast.error('Failed to load inspection report');
    } finally {
      setLoading(false);
    }
  };
  const handlePrint = () => {
    window.print();
  };
  const getMediaUrl = (path: string) => {
    const {
      data
    } = supabase.storage.from('inspection-media').getPublicUrl(path);
    return data.publicUrl;
  };
  if (loading || !inspection) {
    return <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="text-6xl mb-4 animate-pulse">📊</div>
          <p className="text-xl text-muted-foreground">Loading inspection report...</p>
        </div>
      </div>;
  }
  const aiAnalysis: AIAnalysis = inspection.ai_analysis || {};
  const chatHistory: ChatMessage[] = inspection.manual_checklist?.chatHistory || [];
  const score = inspection.overall_score || aiAnalysis.summary?.overallScore || 0;
  const getStatusColor = (score: number) => {
    if (score >= 90) return {
      bg: 'bg-green-500',
      text: 'text-green-600',
      label: 'Excellent'
    };
    if (score >= 70) return {
      bg: 'bg-yellow-500',
      text: 'text-yellow-600',
      label: 'Needs Attention'
    };
    return {
      bg: 'bg-red-500',
      text: 'text-red-600',
      label: 'Needs Improvement'
    };
  };
  const statusInfo = getStatusColor(score);
  const criticalIssues = issues.filter(i => i.severity === 'critical');
  const highIssues = issues.filter(i => i.severity === 'high');
  const mediumIssues = issues.filter(i => i.severity === 'medium');
  const lowIssues = issues.filter(i => i.severity === 'low');

  // Deduplicate issues - combine similar items into single entries
  const deduplicateIssues = (issuesList: any[]) => {
    const seen = new Map<string, any>();
    issuesList.forEach(issue => {
      const key = (issue.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!seen.has(key)) {
        seen.set(key, issue);
      }
    });
    return Array.from(seen.values());
  };
  const uniqueIssues = deduplicateIssues(issues);

  // Get media from chat history
  const chatMedia = chatHistory.filter(m => m.mediaUrl);

  // Build display room type from ai_analysis config (inspector's selection) or fallback to room data
  const aiConfig = aiAnalysis as any;
  const sharingCount = aiConfig?.sharing || inspection.rooms?.capacity || 2;
  const hasAc = aiConfig?.hasAc ?? inspection.rooms?.has_ac ?? false;
  const displayRoomType = `${sharingCount}-Sharing ${hasAc ? 'AC' : 'Non-AC'}`;
  const getSeverityBadge = (severity: string) => {
    const colors: Record<string, string> = {
      critical: 'bg-red-100 text-red-800 border-red-300',
      high: 'bg-orange-100 text-orange-800 border-orange-300',
      medium: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      low: 'bg-blue-100 text-blue-800 border-blue-300'
    };
    return colors[severity] || 'bg-gray-100 text-gray-800';
  };
  const getCategoryIcon = (category: string) => {
    const icons: Record<string, string> = {
      flooring: '🏠',
      walls: '🧱',
      ceiling: '🔝',
      windows: '🪟',
      doors: '🚪',
      electrical: '⚡',
      plumbing: '🚿',
      furniture: '🛏️',
      bathroom: '🚽',
      safety: '🔥',
      cleanliness: '🧹'
    };
    return icons[category.toLowerCase()] || '📋';
  };

  // Compute category scores from issues when AI category scores aren't available
  const computeCategoryScoresFromIssues = () => {
    const categories: Record<string, {
      score: number;
      status: string;
      notes: string;
    }> = {
      furniture: {
        score: 100,
        status: 'Good',
        notes: 'No issues'
      },
      electrical: {
        score: 100,
        status: 'Good',
        notes: 'No issues'
      },
      bathroom: {
        score: 100,
        status: 'Good',
        notes: 'No issues'
      },
      doors: {
        score: 100,
        status: 'Good',
        notes: 'No issues'
      },
      windows: {
        score: 100,
        status: 'Good',
        notes: 'No issues'
      },
      cleanliness: {
        score: 100,
        status: 'Good',
        notes: 'No issues'
      },
      safety: {
        score: 100,
        status: 'Good',
        notes: 'No issues'
      }
    };
    const categoryKeywords: Record<string, string[]> = {
      furniture: ['bed', 'table', 'chair', 'wardrobe', 'mattress', 'desk', 'cupboard', 'furniture'],
      electrical: ['socket', 'switch', 'light', 'fan', 'ac', 'wiring', 'electrical', 'power'],
      bathroom: ['toilet', 'washbasin', 'shower', 'bathroom', 'mirror', 'geyser', 'tap', 'water'],
      doors: ['door', 'lock', 'handle'],
      windows: ['window', 'glass', 'curtain'],
      cleanliness: ['clean', 'dust', 'dirt', 'stain'],
      safety: ['safety', 'hazard', 'fire', 'emergency']
    };
    const severityDeductions: Record<string, number> = {
      critical: 40,
      high: 25,
      medium: 15,
      low: 8
    };
    issues.forEach(issue => {
      const titleLower = (issue.title || '').toLowerCase();
      const descLower = (issue.description || '').toLowerCase();
      const combinedText = `${titleLower} ${descLower}`;
      let matchedCategory = 'furniture';
      for (const [category, keywords] of Object.entries(categoryKeywords)) {
        if (keywords.some(keyword => combinedText.includes(keyword))) {
          matchedCategory = category;
          break;
        }
      }
      const deduction = severityDeductions[issue.severity] || 10;
      categories[matchedCategory].score = Math.max(0, categories[matchedCategory].score - deduction);
      categories[matchedCategory].notes = 'Issues found';
    });
    Object.keys(categories).forEach(key => {
      const cat = categories[key];
      if (cat.score >= 80) cat.status = 'Good';else if (cat.score >= 50) cat.status = 'Fair';else cat.status = 'Poor';
    });
    return categories;
  };

  // Use AI category scores if available, otherwise compute from issues
  const categoryScores = aiAnalysis.categoryScores && Object.keys(aiAnalysis.categoryScores).length > 0 ? aiAnalysis.categoryScores : computeCategoryScoresFromIssues();
  return <div className="min-h-screen bg-gradient-to-br from-background to-muted print:bg-white">
      {/* Header */}
      <div className="bg-primary text-primary-foreground p-3 sm:p-4 print:bg-white print:text-black print:border-b-2">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            {fromHistory ? <Button variant="ghost" size="sm" className="text-primary-foreground hover:bg-primary-foreground/10 print:hidden shrink-0" onClick={() => {
            // Navigate back to appropriate dashboard based on role and tell it to open history
            let dashboardPath = '/inspector/dashboard';
            if (userRole === 'university_admin') {
              dashboardPath = '/university/dashboard';
            } else if (userRole === 'super_admin' || userRole === 'manager') {
              dashboardPath = '/admin/dashboard';
            }
            navigate(dashboardPath, {
              state: {
                openHistory: true,
                roomId: historyRoomId,
                roomNumber: historyRoomNumber,
                universityName: historyUniversityName
              }
            });
          }}>
                <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5 mr-1" />
                
              </Button> : <Button variant="ghost" size="icon" className="text-primary-foreground hover:bg-primary-foreground/10 print:hidden shrink-0" onClick={() => navigate(-1)}>
                <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
              </Button>}
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold flex items-center gap-2 truncate">
                Inspection Report
                {inspection.is_reinspection && <Badge className="bg-amber-500 text-white text-xs">Reinspect</Badge>}
              </h1>
              <p className="text-xs sm:text-sm text-primary-foreground/70 print:text-gray-600 truncate">
                Room {inspection.rooms?.room_number} • {inspection.rooms?.universities?.name}
              </p>
            </div>
          </div>
          <div className="flex gap-2 print:hidden shrink-0">
            {fromHistory && <Button variant="secondary" size="sm" onClick={() => setHistoryOpen(true)} className="text-xs sm:text-sm">
                <History className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-2" />
                <span className="hidden sm:inline">History</span>
              </Button>}
            <Button variant="secondary" size="sm" onClick={handlePrint} className="text-xs sm:text-sm">
              <Printer className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-2" />
              <span className="hidden sm:inline">Print</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
        {/* Score Overview */}
        <Card className="overflow-hidden">
          <div className={`h-2 ${statusInfo.bg}`} />
          <CardContent className="p-4 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {/* Score */}
              <div className="text-center">
                <div className={`text-5xl sm:text-7xl font-black ${statusInfo.text}`}>
                  {score}%
                </div>
                <div className={`text-lg sm:text-xl font-semibold ${statusInfo.text}`}>
                  {statusInfo.label}
                </div>
                <div className="mt-2 h-2 sm:h-3 bg-muted rounded-full overflow-hidden">
                  <div className={`h-full ${statusInfo.bg} transition-all duration-1000`} style={{
                  width: `${score}%`
                }} />
                </div>
              </div>

              {/* Issues Summary */}
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <div className="bg-red-50 dark:bg-red-950/20 rounded-lg p-2 sm:p-3 text-center border border-red-200 dark:border-red-800">
                  <div className="text-2xl sm:text-3xl font-bold text-red-600">{criticalIssues.length}</div>
                  <div className="text-xs text-red-700">Critical</div>
                </div>
                <div className="bg-orange-50 dark:bg-orange-950/20 rounded-lg p-2 sm:p-3 text-center border border-orange-200 dark:border-orange-800">
                  <div className="text-2xl sm:text-3xl font-bold text-orange-600">{highIssues.length}</div>
                  <div className="text-xs text-orange-700">High</div>
                </div>
                <div className="bg-yellow-50 dark:bg-yellow-950/20 rounded-lg p-2 sm:p-3 text-center border border-yellow-200 dark:border-yellow-800">
                  <div className="text-2xl sm:text-3xl font-bold text-yellow-600">{mediumIssues.length}</div>
                  <div className="text-xs text-yellow-700">Medium</div>
                </div>
                <div className="bg-blue-50 dark:bg-blue-950/20 rounded-lg p-2 sm:p-3 text-center border border-blue-200 dark:border-blue-800">
                  <div className="text-2xl sm:text-3xl font-bold text-blue-600">{lowIssues.length}</div>
                  <div className="text-xs text-blue-700">Low</div>
                </div>
              </div>

              {/* Room Info */}
              <div className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm">
                <div className="flex items-center gap-2">
                  <Building className="w-3 h-3 sm:w-4 sm:h-4 text-muted-foreground" />
                  <span className="font-medium truncate">{inspection.rooms?.universities?.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-3 h-3 sm:w-4 sm:h-4 text-muted-foreground" />
                  <span className="truncate">{inspection.rooms?.universities?.location}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="w-3 h-3 sm:w-4 sm:h-4 text-muted-foreground" />
                  <span className="text-xs sm:text-sm">{new Date(inspection.inspection_date).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric'
                  })}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Floor:</span>
                  <span className="font-semibold">{inspection.rooms?.floor}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Room:</span>
                  <span className="font-semibold">{inspection.rooms?.room_number}</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-muted-foreground">Type:</span>
                  <Badge variant="outline" className="text-xs">{displayRoomType}</Badge>
                </div>
                {aiAnalysis.hostelType && <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-muted-foreground">Hostel:</span>
                    <Badge variant="outline" className="text-xs">{aiAnalysis.hostelType === 'boys' ? '👨 Boys' : '👩 Girls'}</Badge>
                  </div>}
                {aiAnalysis.block && <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Block:</span>
                    <span className="font-semibold text-xs sm:text-sm truncate">{aiAnalysis.block}</span>
                  </div>}
              </div>
            </div>
          </CardContent>
        </Card>


        {/* Executive Summary - Short version */}
        {aiAnalysis.executiveSummary && <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                📝 Summary
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground leading-relaxed">
                {aiAnalysis.executiveSummary.split('.').slice(0, 2).join('.') + '.'}
              </p>
            </CardContent>
          </Card>}

        {/* Category Scores */}
        {Object.keys(categoryScores).length > 0 && <Card>
            <CardHeader>
              <CardTitle>📊 Category Scores</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-4">
                {Object.entries(categoryScores).map(([category, data]) => <div key={category} className={`p-3 sm:p-4 rounded-lg border-2 ${data.score >= 80 ? 'bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-800' : data.score >= 50 ? 'bg-yellow-50 border-yellow-200 dark:bg-yellow-950/20 dark:border-yellow-800' : 'bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-800'}`}>
                    <div className="text-xl sm:text-2xl mb-1">{getCategoryIcon(category)}</div>
                    <div className="font-semibold capitalize text-xs sm:text-sm">{category}</div>
                    <div className={`text-xl sm:text-2xl font-bold ${data.score >= 80 ? 'text-green-600' : data.score >= 50 ? 'text-yellow-600' : 'text-red-600'}`}>
                      {data.score}%
                    </div>
                    <div className="text-[10px] sm:text-xs text-muted-foreground">{data.status}</div>
                  </div>)}
              </div>
            </CardContent>
          </Card>}

        {/* Detailed Issues from Database with Evidence - Deduplicated */}
        {uniqueIssues.length > 0 && <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-destructive" />
                Issues Found ({uniqueIssues.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {uniqueIssues.map((issue, idx) => <div key={issue.id || idx} className={`p-4 rounded-lg border-l-4 ${issue.severity === 'critical' ? 'bg-red-50 border-red-500 dark:bg-red-950/20' : issue.severity === 'high' ? 'bg-orange-50 border-orange-500 dark:bg-orange-950/20' : issue.severity === 'medium' ? 'bg-yellow-50 border-yellow-500 dark:bg-yellow-950/20' : 'bg-blue-50 border-blue-500 dark:bg-blue-950/20'}`}>
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <Badge className={getSeverityBadge(issue.severity)}>
                            {issue.severity?.toUpperCase()}
                          </Badge>
                          <Badge variant="outline">{issue.category}</Badge>
                        </div>
                        <h4 className="font-semibold text-foreground">{issue.title}</h4>
                         <p className="text-sm text-muted-foreground mt-1">{issue.description}</p>
                        
                        {/* Severity Reason Explanation */}
                        <div className="mt-2 p-2 bg-background/50 rounded text-xs text-muted-foreground">
                          <strong>Why {issue.severity}:</strong>{' '}
                          {issue.severity === 'critical' ? 'Prevents room occupancy and poses safety risks or violates basic living standards.' : issue.severity === 'high' ? 'Significantly impacts student comfort and must be resolved before occupancy.' : issue.severity === 'medium' ? 'Affects comfort and should be addressed soon but does not block occupancy.' : 'Minor issue that can be addressed during regular maintenance.'}
                        </div>
                      </div>
                    </div>
                    
                    {/* Evidence Photos Only (No Videos) */}
                    {issue.evidence_media_ids && issue.evidence_media_ids.length > 0 && <div className="space-y-2">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <Camera className="w-4 h-4" />
                          Photo Evidence ({media.filter(m => issue.evidence_media_ids.includes(m.id) && m.media_type === 'photo').length})
                        </div>
                         <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                           {media.filter(m => issue.evidence_media_ids.includes(m.id) && m.media_type === 'photo').map((mediaItem, mediaIdx) => <div key={mediaItem.id} className="relative aspect-square rounded-lg overflow-hidden border">
                                <img src={getMediaUrl(mediaItem.storage_path)} alt={`Evidence ${mediaIdx + 1}`} className="w-full h-full object-cover" loading="lazy" onError={e => {
                      console.error('Failed to load image:', mediaItem.storage_path);
                      e.currentTarget.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23ddd" width="100" height="100"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%23999"%3ENo Image%3C/text%3E%3C/svg%3E';
                    }} />
                              </div>)}
                         </div>
                      </div>}
                  </div>
                </div>)}
            </CardContent>
          </Card>}

        {/* Photo Evidence - Photos Only */}
        {(media.filter(m => m.media_type === 'photo').length > 0 || chatMedia.filter(m => m.mediaType === 'image').length > 0) && <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Camera className="w-5 h-5" />
                Photo Evidence ({media.filter(m => m.media_type === 'photo').length + chatMedia.filter(m => m.mediaType === 'image').length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {media.filter(m => m.media_type === 'photo').map((item, idx) => <div key={item.id || idx} className="relative group">
                    <img src={getMediaUrl(item.storage_path)} alt={`Evidence ${idx + 1}`} className="w-full h-40 object-cover rounded-lg border" onError={e => {
                console.error('Failed to load image:', item.storage_path);
                e.currentTarget.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23ddd" width="100" height="100"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%23999"%3ENo Image%3C/text%3E%3C/svg%3E';
              }} />
                    <div className="absolute bottom-2 left-2 right-2">
                      <Badge className="text-xs">photo</Badge>
                    </div>
                  </div>)}
                {chatMedia.filter(m => m.mediaType === 'image').map((msg, idx) => <div key={msg.id || idx} className="relative group">
                    <img src={msg.mediaUrl} alt={`Chat Evidence ${idx + 1}`} className="w-full h-40 object-cover rounded-lg border" />
                    <div className="absolute bottom-2 left-2 right-2">
                      <Badge className="text-xs">photo</Badge>
                    </div>
                  </div>)}
              </div>
            </CardContent>
          </Card>}

        {/* Complete Inspection Conversation */}
        {chatHistory.length > 0 && <Card>
            <CardHeader>
              <CardTitle>💬 Complete Inspection Conversation</CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-96">
                <div className="space-y-3 pr-4">
                  {chatHistory.map((msg, idx) => <div key={msg.id || idx} className={`p-3 rounded-lg ${msg.role === 'user' ? 'bg-primary/10 ml-8' : 'bg-muted mr-8'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant={msg.role === 'user' ? 'default' : 'secondary'} className="text-xs">
                          {msg.role === 'user' ? 'Inspector' : 'NAVI AI'}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {new Date(msg.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                      {msg.mediaUrl && <div className="mt-2">
                          {msg.mediaType === 'image' ? <img src={msg.mediaUrl} alt="Evidence" className="max-w-xs rounded-lg" /> : <video src={msg.mediaUrl} controls className="max-w-xs rounded-lg" />}
                        </div>}
                    </div>)}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-4 justify-center print:hidden">
          <Button onClick={() => {
          const dashboardPath = userRole === 'university_admin' ? '/university/dashboard' : userRole === 'manager' ? '/manager/dashboard' : userRole === 'super_admin' ? '/admin/dashboard' : '/inspector/dashboard';
          navigate(dashboardPath);
        }} variant="outline" className="px-6">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
          {userRole === 'inspector' && <>
              <Button onClick={() => navigate(`/inspector/inspection/${inspectionId}`)} variant="outline" className="px-6">
                View Less
              </Button>
              <Button onClick={() => navigate('/inspector/inspect/new')} className="px-6">
                Start New Inspection
              </Button>
            </>}
        </div>
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          .print\\:hidden { display: none !important; }
          .print\\:bg-white { background: white !important; }
          .print\\:text-black { color: black !important; }
          .print\\:border-b-2 { border-bottom: 2px solid #ccc !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      
      {/* Room History Modal */}
      {historyRoomId && <RoomInspectionHistory open={historyOpen} onClose={() => {
      setHistoryOpen(false);
      navigate(-1);
    }} roomId={historyRoomId} roomNumber={historyRoomNumber || inspection?.rooms?.room_number || ''} universityName={historyUniversityName || inspection?.rooms?.universities?.name || ''} onInspectionDeleted={fetchInspectionReport} canDelete={true} />}
    </div>;
}