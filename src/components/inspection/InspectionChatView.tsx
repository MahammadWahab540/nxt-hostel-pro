import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ChatMessage } from './ChatMessage';
import { ChatInput } from './ChatInput';
import { RoomCountModifier } from './RoomCountModifier';
import { AudioRecorder } from '@/utils/audioRecorder';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ArrowLeft, FileText, Loader2 } from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
}

interface Issue {
  title: string;
  description: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: string;
}

interface InspectionChatViewProps {
  inspectionId: string;
  roomInfo: {
    roomNumber: string;
    roomType: string;
    university: string;
    floor: number;
  };
  totalRoomsTarget: number;
  maxRooms: number;
  onRoomCountChange: (count: number) => void;
}

export function InspectionChatView({ 
  inspectionId, 
  roomInfo, 
  totalRoomsTarget, 
  maxRooms,
  onRoomCountChange 
}: InspectionChatViewProps) {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [mediaFiles, setMediaFiles] = useState<{ url: string; type: 'image' | 'video'; file: File }[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [inspectionComplete, setInspectionComplete] = useState(false);
  
  const audioRecorderRef = useRef<AudioRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    audioRecorderRef.current = new AudioRecorder();
    audioRef.current = new Audio();
    
    // Send initial greeting
    sendInitialGreeting();

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const sendInitialGreeting = async () => {
    const greeting = `Hi there! 👋 I'm NAVI, your AI inspection assistant. I'll help you inspect Room ${roomInfo.roomNumber} at ${roomInfo.university}.\n\nLet's start with the FLOORING. Please look at the floor and tell me:\n- Are there any cracks, stains, or damage?\n- Is it clean?\n\nJust speak or type your observations!`;
    
    const assistantMessage: Message = {
      id: Date.now().toString(),
      role: 'assistant',
      content: greeting,
      timestamp: new Date()
    };
    
    setMessages([assistantMessage]);
    playAudio(greeting, assistantMessage.id);
  };

  const playAudio = async (text: string, messageId: string) => {
    try {
      setPlayingMessageId(messageId);
      
      // Use browser's built-in Speech Synthesis (free, no API needed)
      if ('speechSynthesis' in window) {
        // Cancel any ongoing speech
        window.speechSynthesis.cancel();
        
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;
        
        // Try to get a good English voice
        const voices = window.speechSynthesis.getVoices();
        const preferredVoice = voices.find(v => 
          v.lang.startsWith('en') && (v.name.includes('Female') || v.name.includes('Samantha') || v.name.includes('Google'))
        ) || voices.find(v => v.lang.startsWith('en'));
        
        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }
        
        utterance.onend = () => setPlayingMessageId(null);
        utterance.onerror = () => setPlayingMessageId(null);
        
        window.speechSynthesis.speak(utterance);
      } else {
        console.warn('Speech synthesis not supported');
        setPlayingMessageId(null);
      }
    } catch (error) {
      console.error('Error playing audio:', error);
      setPlayingMessageId(null);
    }
  };

  const sendMessage = async (content: string, mediaUrl?: string, mediaType?: 'image' | 'video') => {
    if (isLoading) return;

    // Stop any ongoing speech when user sends a message
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setPlayingMessageId(null);
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content,
      timestamp: new Date(),
      mediaUrl,
      mediaType
    };

    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);

    try {
      // Prepare chat history for API
      const chatHistory = messages.map(m => ({
        role: m.role,
        content: m.content
      }));
      chatHistory.push({ role: 'user', content });

      const { data, error } = await supabase.functions.invoke('inspection-chat', {
        body: { 
          messages: chatHistory,
          roomInfo
        }
      });

      if (error) throw error;

      const response = data;
      
      // Add assistant response
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response.message || 'I understand. Let me process that.',
        timestamp: new Date()
      };
      
      setMessages(prev => [...prev, assistantMessage]);

      // Handle issue detection
      if (response.status === 'fail' && response.issueDetails) {
        setIssues(prev => [...prev, {
          ...response.issueDetails,
          category: response.currentCategory || 'General'
        }]);
      }

      // Check if inspection is complete
      if (response.isComplete) {
        setInspectionComplete(true);
      }

      // Play audio response
      playAudio(response.message || assistantMessage.content, assistantMessage.id);

    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message. Please try again.');
      
      // Add error message
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: "Sorry, I had trouble processing that. Could you please try again?",
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMedia = async (file: File, type: 'image' | 'video') => {
    try {
      // Upload to Supabase storage immediately for permanent URL
      const fileName = `${inspectionId}/${Date.now()}_${file.name}`;
      const { error: uploadError, data: uploadData } = await supabase.storage
        .from('inspection-media')
        .upload(fileName, file);

      if (uploadError) {
        console.error('Upload error:', uploadError);
        toast.error('Failed to upload image');
        return;
      }

      // Get public URL for the uploaded file
      const { data: urlData } = supabase.storage
        .from('inspection-media')
        .getPublicUrl(fileName);

      const permanentUrl = urlData.publicUrl;

      // Save to inspection_media table
      await supabase
        .from('inspection_media')
        .insert({
          inspection_id: inspectionId,
          storage_path: fileName,
          file_name: file.name,
          media_type: type,
          file_size: file.size
        });

      // Keep track of files with their permanent URLs
      setMediaFiles(prev => [...prev, { url: permanentUrl, type, file }]);
      
      // Send message with permanent storage URL
      await sendMessage(
        type === 'image' ? '📸 Photo captured' : '🎥 Video recorded',
        permanentUrl,
        type
      );
    } catch (error) {
      console.error('Error handling media:', error);
      toast.error('Failed to upload media');
    }
  };

  const startRecording = async () => {
    try {
      if (!audioRecorderRef.current) {
        audioRecorderRef.current = new AudioRecorder();
      }
      await audioRecorderRef.current.start();
      setIsRecording(true);
      toast.success('Recording... Speak now!');
    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('Failed to access microphone');
    }
  };

  const stopRecording = async () => {
    try {
      if (audioRecorderRef.current?.isRecording()) {
        const audioData = await audioRecorderRef.current.stop();
        setIsRecording(false);
        
        // Transcribe audio
        toast.loading('Processing speech...', { id: 'transcribe' });
        
        const { data, error } = await supabase.functions.invoke('speech-to-text', {
          body: { audioData }
        });
        
        toast.dismiss('transcribe');
        
        if (error) throw error;
        
        if (data?.text) {
          await sendMessage(data.text);
        } else {
          toast.error('Could not understand. Please try again.');
        }
      }
    } catch (error) {
      console.error('Error stopping recording:', error);
      toast.error('Failed to process audio');
      setIsRecording(false);
    }
  };

  const generateReport = async () => {
    setIsGeneratingReport(true);
    toast.loading('Generating inspection report...', { id: 'report' });

    try {
      // Get room_id first
      const { data: inspData } = await supabase
        .from('inspections')
        .select('room_id')
        .eq('id', inspectionId)
        .single();

      const roomId = inspData?.room_id;

      // Get already uploaded media from database (uploaded during chat)
      const { data: uploadedMedia } = await supabase
        .from('inspection_media')
        .select('*')
        .eq('inspection_id', inspectionId);

      // Save issues to database
      for (const issue of issues) {
        if (roomId) {
          await supabase.from('issues').insert({
            inspection_id: inspectionId,
            room_id: roomId,
            title: issue.title,
            description: issue.description,
            severity: issue.severity,
            category: issue.category,
            status: 'open'
          });
        }
      }

      // Generate AI report with all conversation data
      const { data, error } = await supabase.functions.invoke('generate-inspection-report', {
        body: {
          chatHistory: messages.map(m => ({ 
            role: m.role, 
            content: m.content,
            hasMedia: !!m.mediaUrl,
            mediaType: m.mediaType
          })),
          roomInfo,
          issues,
          mediaFiles: (uploadedMedia || []).map(m => ({ 
            type: m.media_type,
            path: m.storage_path,
            name: m.file_name
          }))
        }
      });

      if (error) throw error;

      // Update inspection with report
      // Calculate average score based on total rooms target
      const rawScore = data?.report?.summary?.overallScore || 
        Math.max(0, 100 - (issues.length * 10));
      
      // Average the score across the number of rooms assigned
      const overallScore = Math.round(rawScore / totalRoomsTarget);

      // Serialize messages for JSON storage including media references
      const serializedMessages = messages.map(m => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp.toISOString(),
        mediaUrl: m.mediaUrl,
        mediaType: m.mediaType
      }));

      // Get current ai_analysis to preserve other data
      const { data: currentInspection } = await supabase
        .from('inspections')
        .select('ai_analysis')
        .eq('id', inspectionId)
        .single();
      
      const currentAnalysis = (currentInspection?.ai_analysis as Record<string, any>) || {};

      await supabase
        .from('inspections')
        .update({
          status: 'submitted',
          overall_score: overallScore,
          ai_analysis: {
            ...currentAnalysis,
            ...data?.report,
            totalRoomsTarget,
            averageScorePerRoom: rawScore,
            calculatedAverageScore: overallScore
          },
          manual_checklist: { chatHistory: serializedMessages },
          submitted_at: new Date().toISOString()
        })
        .eq('id', inspectionId);

      // Update room's latest score
      if (roomId) {
        await supabase
          .from('rooms')
          .update({ 
            latest_score: overallScore,
            current_status: overallScore >= 90 ? 'ready' : overallScore >= 70 ? 'needs_attention' : 'critical'
          })
          .eq('id', roomId);
      }

      toast.dismiss('report');
      toast.success('Report generated successfully!');
      
      navigate(`/inspector/inspection/${inspectionId}/report`);
    } catch (error: any) {
      console.error('Error generating report:', error);
      toast.dismiss('report');

      const status = error?.status;
      const message = String(error?.message || '').toLowerCase();

      if (status === 429 || message.includes('rate limit')) {
        toast.error('AI rate limit reached. Please wait a minute and try again.');
      } else if (status === 402 || message.includes('credit')) {
        toast.error('AI credits are exhausted. Please top up usage in your workspace to generate reports.');
      } else {
        toast.error('Failed to generate report due to a technical error. Please try again.');
      }
    } finally {
      setIsGeneratingReport(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header */}
      <div className="bg-primary text-primary-foreground p-4 flex items-center gap-3 shadow-md">
        <Button
          variant="ghost"
          size="icon"
          className="text-primary-foreground hover:bg-primary-foreground/10"
          onClick={() => navigate('/inspector/dashboard')}
        >
          <ArrowLeft className="w-5 h-5" />
        </Button>
        
        <div className="flex-1">
          <h1 className="font-semibold">NAVI - AI Inspector</h1>
          <p className="text-xs text-primary-foreground/70">
            Room {roomInfo.roomNumber} • {roomInfo.university}
          </p>
        </div>

        {/* Room Count Modifier */}
        <RoomCountModifier
          inspectionId={inspectionId}
          currentCount={totalRoomsTarget}
          maxRooms={maxRooms}
          onCountChange={onRoomCountChange}
        />

        {inspectionComplete && (
          <Button
            onClick={generateReport}
            disabled={isGeneratingReport}
            className="bg-primary-foreground text-primary hover:bg-primary-foreground/90"
          >
            {isGeneratingReport ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <FileText className="w-4 h-4 mr-2" />
            )}
            Generate Report
          </Button>
        )}
      </div>

      {/* Progress bar */}
      <div className="bg-muted px-4 py-2 text-xs flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Rooms assigned:</span>
          <span className="font-bold text-primary">{totalRoomsTarget}</span>
          <span className="text-muted-foreground">| Score will be averaged across {totalRoomsTarget} room{totalRoomsTarget !== 1 ? 's' : ''}</span>
        </div>
        {issues.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Issues:</span>
            <span className="font-medium text-destructive">{issues.filter(i => i.severity === 'critical').length} Critical</span>
            <span className="font-medium text-yellow-600">{issues.filter(i => i.severity === 'high').length} High</span>
            <span className="font-medium text-blue-600">{issues.filter(i => i.severity === 'medium').length} Medium</span>
          </div>
        )}
      </div>

      {/* Chat messages */}
      <ScrollArea className="flex-1 p-4" ref={scrollRef}>
        <div className="max-w-2xl mx-auto">
          {messages.map((message) => (
            <ChatMessage
              key={message.id}
              message={message}
              isPlaying={playingMessageId === message.id}
              onPlayAudio={message.role === 'assistant' ? () => playAudio(message.content, message.id) : undefined}
            />
          ))}
          
          {isLoading && (
            <div className="flex justify-start mb-3">
              <div className="bg-muted rounded-2xl rounded-bl-md px-4 py-3">
                <div className="flex gap-1">
                  <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
      </ScrollArea>

      {/* Generate Report Button (when complete) */}
      {inspectionComplete && !isGeneratingReport && (
        <div className="p-4 bg-green-50 border-t border-green-200">
          <div className="max-w-2xl mx-auto text-center">
            <p className="text-green-800 mb-3">✅ Inspection complete! Ready to generate your report.</p>
            <Button onClick={generateReport} className="bg-green-600 hover:bg-green-700">
              <FileText className="w-4 h-4 mr-2" />
              Generate Inspection Report
            </Button>
          </div>
        </div>
      )}

      {/* Chat input */}
      <ChatInput
        onSendMessage={sendMessage}
        onSendMedia={handleSendMedia}
        onStartRecording={startRecording}
        onStopRecording={stopRecording}
        isRecording={isRecording}
        isLoading={isLoading}
        disabled={isGeneratingReport}
      />
    </div>
  );
}
