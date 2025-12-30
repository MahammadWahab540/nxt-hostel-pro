import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Circle, Square, RotateCcw, Check } from "lucide-react";
import { toast } from "sonner";

interface VideoRecorderProps {
  onVideoRecorded: (videoBlob: Blob, videoUrl: string) => void;
  onBack: () => void;
}

export default function VideoRecorder({ onVideoRecorded, onBack }: VideoRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordedVideo, setRecordedVideo] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [reminder, setReminder] = useState<string>("");
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number>();

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment', width: 1920, height: 1080 }, 
        audio: false 
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (error) {
      toast.error("Failed to access camera");
      console.error(error);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    // Clear the video source when stopping camera
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const startRecording = () => {
    if (!streamRef.current) return;

    chunksRef.current = [];
    const mediaRecorder = new MediaRecorder(streamRef.current, {
      mimeType: 'video/webm;codecs=vp9'
    });
    
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        chunksRef.current.push(e.data);
      }
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      setRecordedVideo(url);
      stopCamera();
    };

    mediaRecorder.start();
    mediaRecorderRef.current = mediaRecorder;
    setIsRecording(true);
    setRecordingTime(0);

    // Start timer and reminders
    timerRef.current = window.setInterval(() => {
      setRecordingTime(t => {
        const newTime = t + 1;
        if (newTime === 30) setReminder("Now show each study table and chair");
        else if (newTime === 45) setReminder("Show wardrobes and mattresses");
        else if (newTime === 60) setReminder("Show bathroom area");
        else if (newTime === 75) setReminder("Check ceiling fan/AC");
        else if (newTime === 90) setReminder("Show electrical fixtures");
        else if (newTime === 100) setReminder("Almost done - show door locks");
        else if (newTime === 110) setReminder("Last 10 seconds...");
        else if (newTime >= 120) {
          // Auto-stop at 120 seconds (2 minutes)
          stopRecording();
          toast.info("Maximum recording time reached (2 minutes)");
          return 120;
        }
        return newTime;
      });
    }, 1000);
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
      setReminder("");
    }
  };

  const retakeVideo = () => {
    if (recordedVideo) {
      URL.revokeObjectURL(recordedVideo);
    }
    setRecordedVideo(null);
    setRecordingTime(0);
    startCamera();
  };

  const confirmVideo = () => {
    if (recordedVideo) {
      fetch(recordedVideo)
        .then(res => res.blob())
        .then(blob => {
          onVideoRecorded(blob, recordedVideo);
        });
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-black flex flex-col">
      <div className="flex-1 relative">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={!recordedVideo}
          src={recordedVideo || undefined}
          className="w-full h-full object-cover"
          controls={!!recordedVideo}
          loop={!!recordedVideo}
        />
        
        {recordedVideo && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-green-500 text-white px-6 py-2 rounded-full font-semibold">
            ✓ Recording Complete - Review Your Video
          </div>
        )}
        
        {isRecording && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-500 text-white px-4 py-2 rounded-full flex items-center gap-2 animate-pulse">
            <Circle className="h-3 w-3 fill-white" />
            <span className="font-mono font-bold">{formatTime(recordingTime)}</span>
          </div>
        )}

        {reminder && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-black/70 text-white px-6 py-3 rounded-full text-sm font-medium">
            💡 {reminder}
          </div>
        )}
      </div>

      <div className="p-6 bg-background space-y-4">
        {!recordedVideo ? (
          <>
            {!isRecording ? (
              <Button
                onClick={startRecording}
                size="lg"
                className="w-full h-16 text-lg bg-red-500 hover:bg-red-600"
              >
                <Circle className="mr-2 h-6 w-6" />
                START RECORDING
              </Button>
            ) : (
              <Button
                onClick={stopRecording}
                size="lg"
                className="w-full h-16 text-lg"
                variant="destructive"
              >
                <Square className="mr-2 h-6 w-6" />
                STOP RECORDING
              </Button>
            )}
            <Button onClick={onBack} variant="outline" className="w-full">
              Back to Instructions
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-3">
              <Button
                onClick={retakeVideo}
                size="lg"
                variant="outline"
                className="flex-1 h-14"
              >
                <RotateCcw className="mr-2 h-5 w-5" />
                RETAKE VIDEO
              </Button>
              <Button
                onClick={confirmVideo}
                size="lg"
                className="flex-1 h-14 bg-green-500 hover:bg-green-600"
              >
                <Check className="mr-2 h-5 w-5" />
                ANALYZE WITH AI
              </Button>
            </div>
            <p className="text-center text-sm text-muted-foreground">
              Duration: {formatTime(recordingTime)} • Ready to analyze
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
