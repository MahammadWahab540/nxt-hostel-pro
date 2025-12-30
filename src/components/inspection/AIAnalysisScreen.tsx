import { useEffect } from "react";
import { Loader2 } from "lucide-react";

interface AIAnalysisScreenProps {
  progress: string;
}

export default function AIAnalysisScreen({ progress }: AIAnalysisScreenProps) {
  const steps = [
    "Uploading video to AI...",
    "Counting furniture items...",
    "Checking fixture conditions...",
    "Inspecting for safety hazards...",
    "Detecting structural issues...",
    "Analyzing cleanliness...",
    "Generating report..."
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/10 via-background to-accent/10 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8 text-center">
        <div className="relative">
          <div className="w-32 h-32 mx-auto bg-primary/20 rounded-full flex items-center justify-center animate-pulse">
            <Loader2 className="h-16 w-16 text-primary animate-spin" />
          </div>
          <div className="absolute inset-0 w-32 h-32 mx-auto border-4 border-primary/30 rounded-full animate-ping" />
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold">🤖 AI Analyzing Video</h1>
          <p className="text-xl text-muted-foreground">{progress}</p>
        </div>

        <div className="space-y-2 text-sm text-muted-foreground">
          {steps.map((step, idx) => (
            <div 
              key={idx}
              className="flex items-center justify-center gap-2 opacity-50 animate-pulse"
              style={{ animationDelay: `${idx * 0.2}s` }}
            >
              <div className="w-2 h-2 rounded-full bg-primary" />
              <span>{step}</span>
            </div>
          ))}
        </div>

        <p className="text-xs text-muted-foreground">
          Expected time: 20-40 seconds. Please wait...
        </p>
      </div>
    </div>
  );
}
