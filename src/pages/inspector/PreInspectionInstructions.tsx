import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Camera, Check } from "lucide-react";

interface PreInspectionInstructionsProps {
  roomConfig: {
    sharing: string;
    hasAc: boolean;
    hostelType: string;
    capacity?: number;
  };
  onStartRecording: () => void;
}

export default function PreInspectionInstructions({ 
  roomConfig, 
  onStartRecording 
}: PreInspectionInstructionsProps) {
  const sharingCount =
    typeof roomConfig.capacity === "number" && roomConfig.capacity > 0
      ? roomConfig.capacity
      : parseInt(String(roomConfig.sharing).split("_")[0]) || 2;
  const socketCount = sharingCount * 2;

  return (
    <div className="min-h-screen bg-background p-4 pb-24">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold">Room Inspection Guide</h1>
          <p className="text-muted-foreground">
            {sharingCount}-Sharing {roomConfig.hasAc ? 'AC' : 'Non-AC'} Room
          </p>
        </div>

        <Card className="p-6 space-y-4">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Check className="h-5 w-5 text-green-500" />
            Room Checklist
          </h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="space-y-1">
              <p className="font-medium">Furniture (each):</p>
              <ul className="space-y-1 text-muted-foreground">
                <li>• {sharingCount} Beds</li>
                <li>• {sharingCount} Study Tables</li>
                <li>• {sharingCount} Study Chairs</li>
                <li>• {sharingCount} Wardrobes</li>
                <li>• {sharingCount} Mattresses</li>
              </ul>
            </div>
            <div className="space-y-1">
              <p className="font-medium">Cooling:</p>
              <ul className="space-y-1 text-muted-foreground">
                <li>• {roomConfig.hasAc ? '1 AC Unit' : '1 Ceiling Fan'}</li>
              </ul>
              <p className="font-medium mt-2">Electrical:</p>
              <ul className="space-y-1 text-muted-foreground">
                <li>• {socketCount} Power Sockets</li>
                <li>• {sharingCount >= 3 ? '3' : '2'} Lights</li>
              </ul>
            </div>
            <div className="space-y-1">
              <p className="font-medium">Bathroom:</p>
              <ul className="space-y-1 text-muted-foreground">
                <li>• Toilet</li>
                <li>• Washbasin</li>
                <li>• Shower</li>
                <li>• Mirror</li>
                <li>• Door with lock</li>
              </ul>
            </div>
            <div className="space-y-1">
              <p className="font-medium">Safety:</p>
              <ul className="space-y-1 text-muted-foreground">
                <li>• Main door lock</li>
                <li>• Windows with glass</li>
                {roomConfig.hostelType === 'girls' && (
                  <>
                    <li>• Heavy-duty lock</li>
                    <li>• Window locks</li>
                  </>
                )}
              </ul>
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Camera className="h-5 w-5 text-primary" />
            Video Recording Guide
          </h2>
          <div className="space-y-3">
            <div className="grid gap-2 text-sm">
              <p className="font-medium">Essential Steps:</p>
              <ul className="space-y-1.5 text-muted-foreground pl-4">
                <li>• Hold phone horizontally (landscape mode)</li>
                <li>• Turn on all lights before starting</li>
                <li>• Start at entrance, pan slowly left to right</li>
                <li>• Show each bed, table, chair, and wardrobe</li>
                <li>• Capture {roomConfig.hasAc ? 'AC unit' : 'ceiling fan'} clearly</li>
                <li>• Enter bathroom - show toilet, sink, shower</li>
                <li>• Final 360° overview from room center</li>
                <li>• Total duration: 60-90 seconds</li>
              </ul>
            </div>
          </div>
        </Card>

        <Button 
          onClick={onStartRecording} 
          className="w-full h-14 text-lg"
          size="lg"
        >
          <Camera className="mr-2 h-6 w-6" />
          I'M READY - START RECORDING
        </Button>
      </div>
    </div>
  );
}
