import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import PreInspectionInstructions from "./PreInspectionInstructions";
import VideoRecorder from "@/components/inspection/VideoRecorder";
import AIAnalysisScreen from "@/components/inspection/AIAnalysisScreen";
import ConfirmationScreen from "@/components/inspection/ConfirmationScreen";

// Video compression utility
const compressVideo = async (blob: Blob): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = URL.createObjectURL(blob);
    
    video.onloadedmetadata = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      // Reduce resolution while maintaining aspect ratio
      const maxWidth = 1280;
      const maxHeight = 720;
      let width = video.videoWidth;
      let height = video.videoHeight;
      
      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width *= ratio;
        height *= ratio;
      }
      
      canvas.width = width;
      canvas.height = height;
      
      const stream = canvas.captureStream(25); // 25 fps
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp9',
        videoBitsPerSecond: 1000000 // 1 Mbps
      });
      
      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      
      mediaRecorder.onstop = () => {
        const compressedBlob = new Blob(chunks, { type: 'video/webm' });
        resolve(compressedBlob);
      };
      
      mediaRecorder.onerror = () => {
        reject(new Error('Compression failed'));
      };
      
      mediaRecorder.start();
      
      video.play();
      const drawFrame = () => {
        if (!video.paused && !video.ended) {
          ctx?.drawImage(video, 0, 0, width, height);
          requestAnimationFrame(drawFrame);
        } else {
          mediaRecorder.stop();
          URL.revokeObjectURL(video.src);
        }
      };
      drawFrame();
    };
    
    video.onerror = () => {
      reject(new Error('Failed to load video'));
    };
  });
};

type InspectionStep = 'instructions' | 'recording' | 'analysis' | 'confirmation' | 'complete';

export default function InspectionSession() {
  const { inspectionId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [inspection, setInspection] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [currentStep, setCurrentStep] = useState<InspectionStep>('instructions');
  const [roomConfig, setRoomConfig] = useState<any>(null);
  const [recordedVideo, setRecordedVideo] = useState<{blob: Blob, url: string} | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<any>(null);
  const [analysisProgress, setAnalysisProgress] = useState<string>("Preparing analysis...");

  const fetchInspection = async () => {
    try {
      const { data, error } = await supabase
        .from("inspections")
        .select(`
          *,
          rooms (
            id,
            room_number,
            floor,
            room_type,
            capacity,
            has_ac,
            universities (
              id,
              name,
              location,
              total_rooms
            )
          )
        `)
        .eq("id", inspectionId)
        .single();

      if (error) throw error;

      if (data) {
        setInspection(data);
        
        const roomData = data.rooms as any;
        const aiData = (data.ai_analysis as any) || {};
        const hostelType = aiData.hostelType || location.state?.hostelType || 'boys';

        // Always trust the inspector's configuration stored in ai_analysis first,
        // and only fall back to the room master data when needed.
        const capacity =
          typeof aiData.sharing === 'number' && aiData.sharing > 0
            ? aiData.sharing
            : roomData.capacity;

        const hasAc =
          typeof aiData.hasAc === 'boolean'
            ? aiData.hasAc
            : roomData.has_ac;
        
        // Build room type from inspector's selection, not from database
        const roomTypeFromSelection = `${capacity}_sharing_${hasAc ? 'ac' : 'non_ac'}`;
        
        setRoomConfig({
          // Use the inspector's selected room type from ai_analysis
          sharing: roomTypeFromSelection,
          hasAc,
          hostelType,
          roomNumber: roomData.room_number,
          floor: roomData.floor,
          capacity,
          // Explicit numeric sharing count used by AI checklist
          numericSharing: capacity,
          universityName: roomData.universities?.name,
          universityLocation: roomData.universities?.location
        });
      }
    } catch (error) {
      console.error("Error fetching inspection:", error);
      toast.error("Failed to load inspection");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInspection();
  }, [inspectionId]);

  const handleVideoRecorded = async (blob: Blob, url: string) => {
    setRecordedVideo({ blob, url });
    setCurrentStep('analysis');
    
    try {
      // Check video size
      let videoBlob = blob;
      const sizeInMB = blob.size / (1024 * 1024);
      console.log(`Original video size: ${sizeInMB.toFixed(2)} MB`);
      
      // Compress video if larger than 10MB
      if (sizeInMB > 10) {
        setAnalysisProgress("Compressing video...");
        try {
          const compressed = await compressVideo(blob);
          const compressedSizeMB = compressed.size / (1024 * 1024);
          console.log(`Compressed video size: ${compressedSizeMB.toFixed(2)} MB`);
          videoBlob = compressed;
          
          if (compressedSizeMB > 15) {
            toast.error(`Video too large even after compression (${compressedSizeMB.toFixed(2)} MB). Please record a shorter video.`);
            setCurrentStep('recording');
            return;
          }
        } catch (error) {
          console.error('Compression error:', error);
          toast.error("Failed to compress video. Please record a shorter video.");
          setCurrentStep('recording');
          return;
        }
      }
      
      setAnalysisProgress("Preparing video for AI analysis...");
      
      // Convert blob to base64
      const reader = new FileReader();
      reader.readAsDataURL(videoBlob);
      
      reader.onloadend = async () => {
        try {
          const base64Video = reader.result as string;
          
          setAnalysisProgress("Analyzing video with AI... (20-40 seconds)");
          
          const { data, error } = await supabase.functions.invoke('analyze-room-video', {
            body: {
              videoBase64: base64Video,
              roomConfig,
              inspectionId
            }
          });

          if (error) {
            console.error('Edge function error:', error);
            throw new Error(error.message || 'Failed to analyze video');
          }
          
          if (data?.error) {
            console.error('Analysis error:', data.error);
            throw new Error(data.error);
          }
          
          if (!data?.analysis) {
            throw new Error('Invalid response from AI analysis');
          }
          
          console.log('Analysis successful:', data);
          setAiAnalysis(data);
          setCurrentStep('confirmation');
        } catch (error) {
          console.error("Error analyzing video:", error);
          const errorMessage = error instanceof Error ? error.message : 'Failed to analyze video';
          toast.error(errorMessage);
          setCurrentStep('recording');
        }
      };
      
      reader.onerror = () => {
        toast.error("Failed to process video file");
        setCurrentStep('recording');
      };
    } catch (error) {
      console.error("Error analyzing video:", error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to analyze video';
      toast.error(errorMessage);
      setCurrentStep('recording');
    }
  };

  const handleConfirmAll = async (confirmedIssues: any[]) => {
    try {
      // Basic validation before starting any uploads or database writes
      if (!inspectionId) {
        toast.error("Inspection ID is missing. Please reopen this inspection and try again.");
        console.error("Validation error: inspectionId is missing");
        return;
      }

      if (!inspection) {
        toast.error("Inspection details are not loaded. Please go back and reopen this inspection.");
        console.error("Validation error: inspection object is missing");
        return;
      }

      if (!recordedVideo?.blob) {
        toast.error("No recorded video found. Please record the room video again.");
        console.error("Validation error: recordedVideo blob is missing");
        return;
      }

      if (!roomConfig || !aiAnalysis) {
        toast.error("Analysis data is missing. Please re-run the AI analysis step.");
        console.error("Validation error: roomConfig or aiAnalysis missing", {
          roomConfigExists: !!roomConfig,
          aiAnalysisExists: !!aiAnalysis,
        });
        return;
      }

      const confirmedIssuesList = (confirmedIssues || []).filter((i) => i.confirmed);

      // Flatten evidence so we can upload once but still know which media belongs to which issue
      const allEvidenceFiles: File[] = [];
      const issueEvidenceIndexMap: number[][] = [];

      confirmedIssuesList.forEach((issue, issueIdx) => {
        const files = (issue.evidence || []) as File[];
        const indices: number[] = [];

        files.forEach((file) => {
          const index = allEvidenceFiles.length;
          allEvidenceFiles.push(file);
          indices.push(index);
        });

        issueEvidenceIndexMap[issueIdx] = indices;
      });

      console.log("Starting inspection save", {
        inspectionId,
        confirmedIssuesCount: confirmedIssuesList.length,
        evidenceFilesCount: allEvidenceFiles.length,
      });

      const evidencePhotos = allEvidenceFiles;

      toast.dismiss();
      toast.loading("Generating report...");

      // Upload video to storage
      const videoPath = `${inspectionId}/room_video_${Date.now()}.webm`;
      const { error: videoError } = await supabase.storage
        .from("inspection-media")
        .upload(videoPath, recordedVideo.blob);

      if (videoError) {
        console.error("Video upload failed:", { videoPath, error: videoError });
        throw new Error("Failed to upload inspection video. Please check your connection and try again.");
      }

      // Upload evidence photos/videos and keep storage paths
      const photoPaths = await Promise.all(
        evidencePhotos.map(async (photo, idx) => {
          const isVideo = photo.type.startsWith("video/");
          const defaultExt = isVideo ? "webm" : "jpg";
          const nameExt = photo.name?.split(".").pop();
          const ext = (nameExt || defaultExt).toLowerCase();
          const safeExt = ext.length <= 5 ? ext : defaultExt;
          const photoPath = `${inspectionId}/evidence_${idx}_${Date.now()}.${safeExt}`;

          const { error } = await supabase.storage
            .from("inspection-media")
            .upload(photoPath, photo);

          if (error) {
            console.error("Evidence media upload failed:", {
              index: idx,
              name: photo.name,
              path: photoPath,
              error,
            });
            throw new Error("Failed to upload one of the evidence files. Please try again.");
          }
          return photoPath;
        })
      );

      // Save to inspection_media table with correct media types and paths
      const { data: mediaRecords, error: mediaInsertError } = await supabase
        .from("inspection_media")
        .insert([
          {
            inspection_id: inspectionId!,
            media_type: "video",
            storage_path: videoPath,
            file_name: "room_video.webm",
            file_size: recordedVideo.blob.size,
          },
          ...photoPaths.map((path, idx) => {
            const isVideo = evidencePhotos[idx].type.startsWith("video/");
            const defaultExt = isVideo ? "webm" : "jpg";
            const nameExt = evidencePhotos[idx].name?.split(".").pop();
            const ext = (nameExt || defaultExt).toLowerCase();
            const safeExt = ext.length <= 5 ? ext : defaultExt;

            return {
              inspection_id: inspectionId!,
              media_type: isVideo ? "video" : "photo",
              storage_path: path,
              file_name: evidencePhotos[idx].name || `evidence_${idx}.${safeExt}`,
              file_size: evidencePhotos[idx].size,
            };
          }),
        ])
        .select("id, media_type");

      if (mediaInsertError) {
        console.error("Failed to insert inspection_media records:", mediaInsertError);
        throw new Error("Failed to save media details. Please try again.");
      }

      if (!mediaRecords || !Array.isArray(mediaRecords)) {
        console.error("Media insert returned no records:", mediaRecords);
        throw new Error("Failed to retrieve saved media details.");
      }

      // First record is the room video; the rest are evidence files in the same order as we uploaded
      const evidenceMediaRecords = mediaRecords.slice(1);
      const evidenceMediaIdsByIndex = evidenceMediaRecords.map((m) => m.id);

      // Save issues to database, including reasoning and linking evidence per issue
      const issuesToSave = confirmedIssuesList.map((issue, issueIdx) => {
        const evidenceIndexes = issueEvidenceIndexMap[issueIdx] || [];
        const evidenceIds = evidenceIndexes
          .map((idx) => evidenceMediaIdsByIndex[idx])
          .filter(Boolean);

        return {
          inspection_id: inspectionId!,
          room_id: inspection.room_id,
          title: issue.item || issue.issue,
          description: [
            issue.student_impact || issue.issue,
            issue.reasoning ? `Reason: ${issue.reasoning}` : null,
          ]
            .filter(Boolean)
            .join(" "),
          severity: issue.severity,
          category: "video_inspection",
          status: "open" as const,
          evidence_media_ids: evidenceIds,
        };
      });

      if (issuesToSave.length > 0) {
        const { error: issuesError } = await supabase.from("issues").insert(issuesToSave);
        if (issuesError) {
          console.error("Failed to save issues:", issuesError, { issuesCount: issuesToSave.length });
          throw new Error("Failed to save detected issues. Please try again.");
        }
      }

      // Generate detailed AI report using Lovable AI
      let reportData: any = null;

      const sharingCount =
        roomConfig.numericSharing || roomConfig.capacity || inspection.rooms?.capacity;
      const acLabel = roomConfig.hasAc ? "ac" : "non ac";
      const roomTypeHuman =
        sharingCount && typeof sharingCount === "number"
          ? `${sharingCount} sharing ${acLabel}`
          : inspection.rooms?.room_type?.replace(/_/g, " ") || "Unknown";

      const roomInfoForReport = {
        roomNumber: roomConfig.roomNumber,
        roomType: roomTypeHuman,
        university: roomConfig.universityName,
        universityLocation: roomConfig.universityLocation,
        hostelType: roomConfig.hostelType,
        block: (inspection.ai_analysis as any)?.block,
        floor: roomConfig.floor,
      };

      const issuesForReport = confirmedIssuesList.map((issue) => ({
        title: issue.item || issue.issue,
        description: [
          issue.student_impact || issue.issue,
          issue.reasoning ? `Reason: ${issue.reasoning}` : null,
        ]
          .filter(Boolean)
          .join(" "),
        severity: issue.severity,
        category: "Furniture & Equipment",
      }));

      const mediaFilesForReport = [
        { type: "video", path: videoPath, name: "room_video.webm" },
        ...photoPaths.map((path, idx) => {
          const isVideo = evidencePhotos[idx].type.startsWith("video/");
          return {
            type: isVideo ? "video" : "image",
            path,
            name: evidencePhotos[idx].name || `evidence_${idx}.jpg`,
          };
        }),
      ];

      try {
        console.log("Calling generate-inspection-report...");
        const { data: reportResponse, error: reportError } = await supabase.functions.invoke(
          "generate-inspection-report",
          {
            body: {
              chatHistory: [],
              roomInfo: roomInfoForReport,
              issues: issuesForReport,
              mediaFiles: mediaFilesForReport,
            },
          }
        );

        if (reportError) {
          console.error("Report generation failed:", reportError);
          const status = (reportError as any)?.status;

          if (status === 429) {
            toast.warning("AI rate limit reached. Saving inspection without detailed AI report.");
          } else if (status === 402) {
            toast.warning("AI credits exhausted. Saving inspection without detailed AI report.");
          } else {
            toast.warning("AI report could not be generated. Saving inspection with basic details.");
          }
        } else if (reportResponse?.error) {
          console.error("Report generation error response:", reportResponse.error);
          const errorText = String(reportResponse.error).toLowerCase();

          if (errorText.includes("rate limit")) {
            toast.warning("AI rate limit reached. Saving inspection without detailed AI report.");
          } else if (errorText.includes("credit")) {
            toast.warning("AI credits exhausted. Saving inspection without detailed AI report.");
          } else {
            toast.warning("AI report returned an error. Saving inspection with basic details.");
          }
        } else if (reportResponse?.report) {
          reportData = reportResponse.report;
          console.log("Report generated successfully:", reportData);
        } else {
          console.warn("Report generation returned no data");
          toast.warning("AI report returned no data. Saving inspection with basic details.");
        }
      } catch (reportError) {
        console.error("Error calling generate-inspection-report:", reportError);
        toast.warning(
          "AI report could not be generated due to a technical error. Saving inspection with basic details."
        );
        // Do not throw here; continue saving inspection with available data
      }

      const mergedAnalysis = {
        ...(reportData || {}),
        video_url: videoPath,
        hostelType: roomConfig.hostelType,
        block: (inspection.ai_analysis as any)?.block,
        roomType: roomTypeHuman,
        sharing: sharingCount,
        hasAc: roomConfig.hasAc,
        video_analysis: {
          analysis: aiAnalysis.analysis,
          confirmed_issues: confirmedIssuesList,
          quality_score: aiAnalysis.qualityScore,
          evidence_paths: photoPaths,
        },
      };

      // Update inspection with results
      const finalScore = reportData?.summary?.overallScore ?? aiAnalysis.qualityScore;
      
      const { error: inspectionUpdateError } = await supabase
        .from('inspections')
        .update({
          status: 'submitted',
          overall_score: finalScore,
          ai_analysis: mergedAnalysis,
          submitted_at: new Date().toISOString()
        })
        .eq('id', inspectionId);

      if (inspectionUpdateError) {
        console.error('Failed to update inspection:', inspectionUpdateError);
        throw new Error('Failed to update inspection record');
      }

      // Update room score (non-blocking if permission is denied)
      const { error: roomUpdateError } = await supabase
        .from('rooms')
        .update({
          latest_score: finalScore,
          current_status: finalScore >= 90 ? 'ready' : 
                         finalScore >= 70 ? 'needs_minor_fixes' :
                         finalScore >= 50 ? 'needs_urgent_fixes' : 'blocked'
        })
        .eq('id', inspection.room_id);

      if (roomUpdateError) {
        console.error('Failed to update room:', roomUpdateError);
        // Do not block inspection completion if room update fails (e.g. RLS permissions)
      }

      toast.dismiss();
      toast.success("Inspection completed!");
      navigate(`/inspector/inspection/${inspectionId}/report`);
      
    } catch (error) {
      console.error("Error saving inspection:", error);
      toast.dismiss();
      const message = error instanceof Error && error.message
        ? error.message
        : 'Failed to save inspection. Please try again.';
      toast.error(message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const handleBackToConfig = () => {
    // Navigate back to new inspection with pre-filled data
    const aiData = (inspection.ai_analysis as any) || {};
    navigate('/inspector/inspect/new', {
      state: {
        universityId: inspection.rooms?.universities?.id,
        hostelType: aiData.hostelType || roomConfig.hostelType,
        roomNumber: roomConfig.roomNumber,
        block: aiData.block,
        floor: roomConfig.floor,
        sharing: roomConfig.capacity,
        hasAC: roomConfig.hasAc,
      }
    });
  };

  if (!inspection || !roomConfig) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p>Inspection not found</p>
      </div>
    );
  }

  return (
    <>
      {currentStep === 'instructions' && (
        <>
          <div className="p-4 bg-background">
            <Button
              onClick={handleBackToConfig}
              variant="outline"
              className="mb-2"
            >
              ← Back to Configuration
            </Button>
          </div>
          <PreInspectionInstructions
            roomConfig={roomConfig}
            onStartRecording={() => setCurrentStep('recording')}
          />
        </>
      )}

      {currentStep === 'recording' && (
        <VideoRecorder
          onVideoRecorded={handleVideoRecorded}
          onBack={() => setCurrentStep('instructions')}
        />
      )}

      {currentStep === 'analysis' && (
        <AIAnalysisScreen progress={analysisProgress} />
      )}

      {currentStep === 'confirmation' && aiAnalysis && (
        <ConfirmationScreen
          analysis={aiAnalysis.analysis}
          onConfirmAll={handleConfirmAll}
        />
      )}
    </>
  );
}
