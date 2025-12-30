import { format } from 'date-fns';

interface ChatMessageProps {
  message: {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
    mediaUrl?: string;
    mediaType?: 'image' | 'video';
  };
  isPlaying?: boolean;
  onPlayAudio?: () => void;
}

export function ChatMessage({ message, isPlaying, onPlayAudio }: ChatMessageProps) {
  const isUser = message.role === 'user';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-3`}>
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-2 ${
          isUser
            ? 'bg-primary text-primary-foreground rounded-br-md'
            : 'bg-muted text-foreground rounded-bl-md'
        }`}
      >
        {/* Media content */}
        {message.mediaUrl && (
          <div className="mb-2">
            {message.mediaType === 'image' ? (
              <img
                src={message.mediaUrl}
                alt="Captured"
                className="rounded-lg max-w-full h-auto max-h-64 object-cover"
              />
            ) : message.mediaType === 'video' ? (
              <video
                src={message.mediaUrl}
                controls
                className="rounded-lg max-w-full h-auto max-h-64"
              />
            ) : null}
          </div>
        )}

        {/* Text content */}
        <p className="text-sm whitespace-pre-wrap">{message.content}</p>

        {/* Footer with timestamp and audio button */}
        <div className={`flex items-center gap-2 mt-1 ${isUser ? 'justify-end' : 'justify-start'}`}>
          <span className={`text-[10px] ${isUser ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
            {format(message.timestamp, 'HH:mm')}
          </span>
          
          {!isUser && onPlayAudio && (
            <button
              onClick={onPlayAudio}
              className={`p-1 rounded-full hover:bg-background/20 transition-colors ${
                isPlaying ? 'text-primary animate-pulse' : 'text-muted-foreground'
              }`}
              title="Play audio"
            >
              {isPlaying ? (
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
                </svg>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
