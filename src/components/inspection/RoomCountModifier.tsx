import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Settings, Minus, Plus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface RoomCountModifierProps {
  inspectionId: string;
  currentCount: number;
  maxRooms?: number;
  onCountChange: (newCount: number) => void;
}

export function RoomCountModifier({ 
  inspectionId, 
  currentCount, 
  maxRooms = 1000,
  onCountChange 
}: RoomCountModifierProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [count, setCount] = useState(currentCount);
  const [saving, setSaving] = useState(false);

  const handleIncrement = () => {
    if (count < maxRooms) {
      setCount(prev => prev + 1);
    }
  };

  const handleDecrement = () => {
    if (count > 1) {
      setCount(prev => prev - 1);
    }
  };

  const handleSave = async () => {
    if (count < 1) {
      toast.error('Minimum 1 room required');
      return;
    }

    setSaving(true);
    try {
      // Get current ai_analysis
      const { data: inspection, error: fetchError } = await supabase
        .from('inspections')
        .select('ai_analysis')
        .eq('id', inspectionId)
        .single();

      if (fetchError) throw fetchError;

      // Update ai_analysis with new room count
      const currentAnalysis = (inspection?.ai_analysis as Record<string, any>) || {};
      const updatedAnalysis = {
        ...currentAnalysis,
        totalRoomsTarget: count
      };

      const { error: updateError } = await supabase
        .from('inspections')
        .update({ ai_analysis: updatedAnalysis })
        .eq('id', inspectionId);

      if (updateError) throw updateError;

      onCountChange(count);
      setIsOpen(false);
      toast.success(`Room count updated to ${count}`);
    } catch (error) {
      console.error('Error updating room count:', error);
      toast.error('Failed to update room count');
    } finally {
      setSaving(false);
    }
  };

  const quickOptions = [1, 5, 10, 20, 50];

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button 
          variant="outline" 
          size="sm"
          className="bg-primary-foreground/10 border-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/20"
        >
          <Settings className="w-4 h-4 mr-1" />
          {currentCount} Rooms
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Modify Room Assignment</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6 py-4">
          {/* Quick selection buttons */}
          <div>
            <Label className="text-sm font-medium mb-2 block">Quick Select</Label>
            <div className="flex flex-wrap gap-2">
              {quickOptions.filter(opt => opt <= maxRooms).map(num => (
                <Button
                  key={num}
                  type="button"
                  variant={count === num ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setCount(num)}
                >
                  {num}
                </Button>
              ))}
            </div>
          </div>

          {/* Manual input with +/- buttons */}
          <div>
            <Label className="text-sm font-medium mb-2 block">Custom Number</Label>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleDecrement}
                disabled={count <= 1}
              >
                <Minus className="w-4 h-4" />
              </Button>
              
              <Input
                type="number"
                min={1}
                max={maxRooms}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(maxRooms, parseInt(e.target.value) || 1)))}
                className="text-center text-lg font-bold w-24"
              />
              
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleIncrement}
                disabled={count >= maxRooms}
              >
                <Plus className="w-4 h-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Max: {maxRooms} rooms (based on university)
            </p>
          </div>

          {/* Info about scoring */}
          <div className="bg-muted rounded-lg p-3">
            <p className="text-sm text-muted-foreground">
              <strong>Note:</strong> Changing the room count will affect how the average score is calculated. 
              Score will be averaged across {count} room{count !== 1 ? 's' : ''}.
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
