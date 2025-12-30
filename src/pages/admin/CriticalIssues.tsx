import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/layouts/DashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle, Image as ImageIcon } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

interface CriticalIssue {
  id: string;
  title: string;
  description: string;
  severity: string;
  roomNumber: string;
  universityName: string;
  location: string;
  inspectionDate: string;
  evidenceMediaIds: string[] | null;
  inspectionId: string;
}

interface MediaFile {
  id: string;
  storage_path: string;
  file_name: string;
  media_type: string;
}

export default function CriticalIssues() {
  const [loading, setLoading] = useState(true);
  const [criticalIssues, setCriticalIssues] = useState<CriticalIssue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<CriticalIssue | null>(null);
  const [evidenceMedia, setEvidenceMedia] = useState<MediaFile[]>([]);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [loadingMedia, setLoadingMedia] = useState(false);

  useEffect(() => {
    fetchCriticalIssues();
  }, []);

  const fetchCriticalIssues = async () => {
    try {
      setLoading(true);
      
      const { data: issuesData } = await supabase
        .from('issues')
        .select(`
          *,
          inspections!inner(
            id,
            inspection_date,
            rooms!inner(
              room_number,
              universities!inner(name, location)
            )
          )
        `)
        .eq('severity', 'critical')
        .order('created_at', { ascending: false });

      const issues: CriticalIssue[] = issuesData?.map(issue => ({
        id: issue.id,
        title: issue.title,
        description: issue.description,
        severity: issue.severity,
        roomNumber: issue.inspections.rooms.room_number,
        universityName: issue.inspections.rooms.universities.name,
        location: issue.inspections.rooms.universities.location,
        inspectionDate: issue.inspections.inspection_date,
        evidenceMediaIds: issue.evidence_media_ids,
        inspectionId: issue.inspections.id
      })) || [];

      setCriticalIssues(issues);
    } catch (error) {
      console.error('Error fetching critical issues:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewEvidence = async (issue: CriticalIssue) => {
    setSelectedIssue(issue);
    if (!issue.evidenceMediaIds || issue.evidenceMediaIds.length === 0) {
      setEvidenceMedia([]);
      return;
    }

    setLoadingMedia(true);
    try {
      const { data: mediaData } = await supabase
        .from('inspection_media')
        .select('*')
        .eq('inspection_id', issue.inspectionId)
        .in('id', issue.evidenceMediaIds);

      setEvidenceMedia(mediaData || []);

      // Get signed URLs for media
      const urls: Record<string, string> = {};
      for (const media of mediaData || []) {
        const { data } = await supabase.storage
          .from('inspection-media')
          .createSignedUrl(media.storage_path, 3600);
        if (data) {
          urls[media.id] = data.signedUrl;
        }
      }
      setMediaUrls(urls);
    } catch (error) {
      console.error('Error fetching evidence media:', error);
    } finally {
      setLoadingMedia(false);
    }
  };

  const groupedIssues = criticalIssues.reduce((acc, issue) => {
    if (!acc[issue.universityName]) {
      acc[issue.universityName] = [];
    }
    acc[issue.universityName].push(issue);
    return acc;
  }, {} as Record<string, CriticalIssue[]>);

  return (
    <DashboardLayout title="Critical Issues">
      <Card className="p-6">
        <div className="flex items-center gap-3 mb-6">
          <AlertTriangle className="h-8 w-8 text-red-500" />
          <div>
            <h2 className="text-2xl font-bold">Critical Issues</h2>
            <p className="text-muted-foreground">
              Issues requiring immediate attention across all universities
            </p>
          </div>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 w-full" />)}
          </div>
        ) : Object.keys(groupedIssues).length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            No critical issues found
          </div>
        ) : (
          <div className="space-y-6">
            {Object.entries(groupedIssues).map(([universityName, issues]) => (
              <div key={universityName}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xl font-bold">{universityName}</h3>
                  <Badge variant="destructive" className="text-base px-3 py-1">
                    {issues.length} Critical {issues.length === 1 ? 'Issue' : 'Issues'}
                  </Badge>
                </div>
                
                <div className="space-y-3">
                  {issues.map(issue => (
                    <Card key={issue.id} className="p-4 border-l-4 border-red-500">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-bold">{issue.title}</h4>
                            <Badge variant="destructive">{issue.severity}</Badge>
                          </div>
                          <p className="text-muted-foreground mb-2">{issue.description}</p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mt-3 pt-3 border-t">
                        <div>
                          <div className="text-muted-foreground">Location</div>
                          <div className="font-medium">{issue.location}</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Room</div>
                          <div className="font-medium">{issue.roomNumber}</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Inspection Date</div>
                          <div className="font-medium">
                            {new Date(issue.inspectionDate).toLocaleDateString()}
                          </div>
                        </div>
                        <div>
                          <Button 
                            size="sm" 
                            variant="outline"
                            onClick={() => handleViewEvidence(issue)}
                            disabled={!issue.evidenceMediaIds || issue.evidenceMediaIds.length === 0}
                          >
                            <ImageIcon className="h-4 w-4 mr-1" />
                            View Evidence ({issue.evidenceMediaIds?.length || 0})
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Dialog open={!!selectedIssue} onOpenChange={() => setSelectedIssue(null)}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Evidence for: {selectedIssue?.title}</DialogTitle>
          </DialogHeader>
          
          {loadingMedia ? (
            <div className="grid grid-cols-2 gap-4">
              {[1, 2].map(i => <Skeleton key={i} className="h-48 w-full" />)}
            </div>
          ) : evidenceMedia.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No evidence media available for this issue
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {evidenceMedia.map(media => (
                <div key={media.id} className="border rounded-lg overflow-hidden">
                  {media.media_type.startsWith('image/') ? (
                    <img 
                      src={mediaUrls[media.id]} 
                      alt={media.file_name}
                      className="w-full h-48 object-cover"
                    />
                  ) : (
                    <video 
                      src={mediaUrls[media.id]} 
                      controls
                      className="w-full h-48 object-cover"
                    />
                  )}
                  <div className="p-2 bg-muted">
                    <p className="text-xs truncate">{media.file_name}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
