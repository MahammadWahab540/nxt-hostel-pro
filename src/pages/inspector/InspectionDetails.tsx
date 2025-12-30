import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function InspectionDetails() {
  const { inspectionId } = useParams();
  const navigate = useNavigate();
  const [inspection, setInspection] = useState<any>(null);
  const [issues, setIssues] = useState<any[]>([]);
  const [media, setMedia] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (inspectionId) {
      fetchInspectionDetails();
    }
  }, [inspectionId]);

  const fetchInspectionDetails = async () => {
    try {
      const { data: inspData, error: inspError } = await supabase
        .from('inspections')
        .select(`
          *,
          rooms (
            room_number,
            room_type,
            floor,
            capacity,
            has_ac,
            universities (name, location)
          )
        `)
        .eq('id', inspectionId)
        .single();

      if (inspError) throw inspError;
      setInspection(inspData);

      const { data: issuesData } = await supabase
        .from('issues')
        .select('*')
        .eq('inspection_id', inspectionId);
      setIssues(issuesData || []);

      const { data: mediaData } = await supabase
        .from('inspection_media')
        .select('*')
        .eq('inspection_id', inspectionId);
      setMedia(mediaData || []);
    } catch (error) {
      toast.error('Failed to load inspection details');
    } finally {
      setLoading(false);
    }
  };

  if (loading || !inspection) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="text-6xl mb-4">⏳</div>
          <p className="text-xl text-gray-600">Loading details...</p>
        </div>
      </div>
    );
  }

  const score = inspection.overall_score || 0;
  const trafficLight = score >= 90 ? '🟢' : score >= 70 ? '🟡' : '🔴';
  const statusColor = score >= 90 ? 'text-green-600' : score >= 70 ? 'text-yellow-600' : 'text-red-600';

  const criticalCount = issues.filter(i => i.severity === 'critical').length;
  const highCount = issues.filter(i => i.severity === 'high').length;
  const mediumCount = issues.filter(i => i.severity === 'medium').length;

  // Get room type from ai_analysis (inspector's selection) - fallback to room data
  const aiAnalysis = inspection.ai_analysis as any;
  const sharingCount = aiAnalysis?.sharing || inspection.rooms?.capacity || 2;
  const hasAc = aiAnalysis?.hasAc ?? inspection.rooms?.has_ac ?? false;
  const displayRoomType = `${sharingCount}-Sharing ${hasAc ? 'AC' : 'Non-AC'}`;
  const hostelType = aiAnalysis?.hostelType || 'N/A';

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  };

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getMediaUrl = (path: string) => {
    const { data } = supabase.storage.from('inspection-media').getPublicUrl(path);
    return data.publicUrl;
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        
        {/* Back Button */}
        <button
          onClick={() => navigate('/inspector/dashboard')}
          className="mb-6 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 font-semibold flex items-center gap-2"
        >
          ← Back to Dashboard
        </button>
        
        {/* Header Card */}
        <div className="bg-white rounded-xl shadow-lg p-8 mb-8">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                Room {inspection.rooms?.room_number} Inspection
              </h1>
              <p className="text-lg text-gray-600">
                {inspection.rooms?.universities?.name} • {displayRoomType}
              </p>
              <p className="text-sm text-gray-500 mt-1">
                Inspected on {formatDate(inspection.created_at)} at {formatTime(inspection.created_at)}
              </p>
            </div>
            
            {/* Traffic Light Score */}
            <div className="text-center">
              <div className="text-8xl mb-2">{trafficLight}</div>
              <div className={`text-5xl font-bold ${statusColor}`}>
                {score}%
              </div>
              <div className="text-sm text-gray-600 font-semibold mt-2">
                {score >= 90 ? 'Ready' : score >= 70 ? 'Minor Issues' : 'Critical Issues'}
              </div>
            </div>
          </div>
        </div>
        
        {/* Room Details */}
        <div className="bg-white rounded-xl shadow-lg p-8 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">🏠 Room Details</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <div className="text-sm text-gray-500 uppercase font-semibold mb-1">Room Number</div>
              <div className="text-2xl font-bold text-gray-900">{inspection.rooms?.room_number}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500 uppercase font-semibold mb-1">Type</div>
              <div className="text-2xl font-bold text-gray-900">{displayRoomType}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500 uppercase font-semibold mb-1">Floor</div>
              <div className="text-2xl font-bold text-gray-900">{inspection.rooms?.floor}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500 uppercase font-semibold mb-1">Capacity</div>
              <div className="text-2xl font-bold text-gray-900">{inspection.rooms?.capacity}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500 uppercase font-semibold mb-1">AC</div>
              <div className="text-2xl font-bold text-gray-900">{hasAc ? '✅ Yes' : '❌ No'}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500 uppercase font-semibold mb-1">Hostel</div>
              <div className="text-2xl font-bold text-gray-900">{hostelType === 'boys' ? '👔 Boys' : hostelType === 'girls' ? '👗 Girls' : 'N/A'}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500 uppercase font-semibold mb-1">Status</div>
              <div className="text-lg font-bold text-gray-900">{inspection.status.replace('_', ' ').toUpperCase()}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500 uppercase font-semibold mb-1">Location</div>
              <div className="text-lg font-bold text-gray-900">{inspection.rooms?.universities?.location}</div>
            </div>
          </div>
        </div>
        
        {/* Issues Summary */}
        <div className="grid grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-lg p-6 border-l-4 border-red-500">
            <div className="text-4xl font-bold text-red-600 mb-1">
              {criticalCount}
            </div>
            <div className="text-sm text-gray-600 font-semibold">Critical Issues</div>
          </div>
          <div className="bg-white rounded-xl shadow-lg p-6 border-l-4 border-yellow-500">
            <div className="text-4xl font-bold text-yellow-600 mb-1">
              {highCount}
            </div>
            <div className="text-sm text-gray-600 font-semibold">High Priority</div>
          </div>
          <div className="bg-white rounded-xl shadow-lg p-6 border-l-4 border-blue-500">
            <div className="text-4xl font-bold text-blue-600 mb-1">
              {mediumCount}
            </div>
            <div className="text-sm text-gray-600 font-semibold">Medium Priority</div>
          </div>
        </div>
        
        {/* Issues List */}
        {issues.length > 0 && (
          <div className="bg-white rounded-xl shadow-lg p-8 mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">🚨 Issues Found</h2>
            <div className="space-y-4">
              {issues.map((issue, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-lg border-l-4 ${
                    issue.severity === 'critical' ? 'border-red-500 bg-red-50' :
                    issue.severity === 'high' ? 'border-yellow-500 bg-yellow-50' :
                    'border-blue-500 bg-blue-50'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                          issue.severity === 'critical' ? 'bg-red-100 text-red-800' :
                          issue.severity === 'high' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-blue-100 text-blue-800'
                        }`}>
                          {issue.severity.toUpperCase()}
                        </span>
                        <span className="text-xs text-gray-500 font-semibold">{issue.category}</span>
                      </div>
                      <h3 className="text-lg font-bold text-gray-900 mb-1">{issue.title}</h3>
                      <p className="text-sm text-gray-700">{issue.description}</p>
                      <div className="flex gap-4 text-xs text-gray-500 mt-2">
                        <span>Status: <strong>{issue.status}</strong></span>
                        <span>Reported: {formatDate(issue.created_at)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        
        {/* Evidence Grid */}
        {media.length > 0 && (
          <div className="bg-white rounded-xl shadow-lg p-8 mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">📸 Evidence Collected</h2>
            <div className="grid grid-cols-4 gap-4">
              {media.map((item, idx) => {
                const isVideo = item.media_type === 'video';
                const url = getMediaUrl(item.storage_path);

                return (
                  <div key={idx} className="relative group">
                    <div className="bg-gray-200 rounded-lg aspect-square flex items-center justify-center overflow-hidden">
                      {isVideo ? (
                        <video
                          src={url}
                          className="w-full h-full object-cover"
                          controls
                        />
                      ) : (
                        <img
                          src={url}
                          alt={item.file_name || `Evidence ${idx + 1}`}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          onError={(e) => {
                            console.error('Failed to load evidence image:', item.storage_path);
                            e.currentTarget.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23ddd" width="100" height="100"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%23999"%3ENo Image%3C/text%3E%3C/svg%3E';
                          }}
                        />
                      )}
                    </div>
                    <div className="absolute bottom-2 left-2 right-2 bg-black bg-opacity-60 text-white text-xs p-1 text-center rounded">
                      {item.file_name}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        
        {/* Checklist */}
        {inspection.manual_checklist && inspection.manual_checklist.length > 0 && (
          <div className="bg-white rounded-xl shadow-lg p-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">✅ Inspection Checklist</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {inspection.manual_checklist.map((item: any, idx: number) => (
                <div
                  key={idx}
                  className={`p-3 rounded-lg border-2 ${
                    item.status === 'pass' ? 'border-green-500 bg-green-50' :
                    item.status === 'fail' ? 'border-red-500 bg-red-50' :
                    item.status === 'skip' ? 'border-gray-400 bg-gray-50' :
                    'border-gray-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-gray-500 uppercase font-semibold">{item.category}</div>
                      <div className="text-sm font-medium text-gray-900">{item.label}</div>
                    </div>
                    <div className="text-2xl">
                      {item.status === 'pass' && '✅'}
                      {item.status === 'fail' && '❌'}
                      {item.status === 'skip' && '⏭️'}
                      {item.status === 'pending' && '⏳'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-8 flex gap-4 justify-center">
          <Button
            onClick={() => navigate('/inspector/dashboard')}
            className="px-8 py-4 text-lg font-bold bg-blue-600 hover:bg-blue-700"
          >
            ← Back to Dashboard
          </Button>
          <Button
            onClick={() => navigate(`/inspector/inspection/${inspectionId}/report`)}
            className="px-8 py-4 text-lg font-bold bg-gray-600 hover:bg-gray-700"
          >
            📊 View Report
          </Button>
        </div>
      </div>
    </div>
  );
}
