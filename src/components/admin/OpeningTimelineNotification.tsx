import { useEffect, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Calendar, AlertCircle, Rocket, TrendingUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface University {
  id: string;
  name: string;
  opening_date: string;
}

export function OpeningTimelineNotification() {
  const [urgentUniversities, setUrgentUniversities] = useState<Array<University & { daysRemaining: number }>>([]);

  useEffect(() => {
    fetchUrgentUniversities();

    // Real-time subscription
    const channel = supabase
      .channel('opening-timeline-updates')
      .on('postgres_changes', { 
        event: '*', 
        schema: 'public', 
        table: 'universities' 
      }, () => {
        fetchUrgentUniversities();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchUrgentUniversities = async () => {
    const { data } = await supabase
      .from('universities')
      .select('id, name, opening_date')
      .not('opening_date', 'is', null);

    if (!data) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const urgent = data
      .map(uni => {
        const openingDate = new Date(uni.opening_date);
        openingDate.setHours(0, 0, 0, 0);
        const diffTime = openingDate.getTime() - today.getTime();
        const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return { ...uni, daysRemaining };
      })
      .filter(uni => uni.daysRemaining <= 15 && uni.daysRemaining >= 0)
      .sort((a, b) => a.daysRemaining - b.daysRemaining);

    setUrgentUniversities(urgent);
  };

  const getMotivationalMessage = (days: number) => {
    if (days === 0) return "Opening day is TODAY! 🎉 Final checks are crucial!";
    if (days === 1) return "Opening TOMORROW! 🚀 Make every moment count!";
    if (days <= 3) return "⚡ Critical window! Every inspection matters now!";
    if (days <= 7) return "🎯 Final week push! Excellence is within reach!";
    if (days <= 10) return "💪 Less than 10 days! Sprint to the finish line!";
    return "⏰ Time is precious! Keep the momentum going!";
  };

  const getAlertVariant = (days: number): "default" | "destructive" => {
    if (days <= 3) return "destructive";
    return "default";
  };

  if (urgentUniversities.length === 0) return null;

  return (
    <div className="space-y-3 mb-6">
      {urgentUniversities.map(uni => (
        <Alert 
          key={uni.id} 
          variant={getAlertVariant(uni.daysRemaining)}
          className={`border-2 ${
            uni.daysRemaining <= 3 
              ? 'bg-red-50 border-red-500 shadow-lg shadow-red-200' 
              : 'bg-yellow-50 border-yellow-500 shadow-lg shadow-yellow-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5">
              {uni.daysRemaining <= 3 ? (
                <AlertCircle className="h-6 w-6 text-red-600" />
              ) : (
                <Calendar className="h-6 w-6 text-yellow-600" />
              )}
            </div>
            <div className="flex-1">
              <AlertTitle className="text-lg font-bold mb-2 flex items-center gap-2">
                <span>{uni.name}</span>
                <Badge 
                  variant={uni.daysRemaining <= 3 ? "destructive" : "default"}
                  className="text-sm font-bold px-3 py-1"
                >
                  {uni.daysRemaining} {uni.daysRemaining === 1 ? 'day' : 'days'} remaining
                </Badge>
              </AlertTitle>
              <AlertDescription className="space-y-2">
                <p className="text-base font-semibold text-gray-800">
                  {getMotivationalMessage(uni.daysRemaining)}
                </p>
                <div className="flex items-center gap-4 text-sm text-gray-700 mt-2">
                  <div className="flex items-center gap-1">
                    <Calendar className="h-4 w-4" />
                    <span>Opens: {new Date(uni.opening_date).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    })}</span>
                  </div>
                  {uni.daysRemaining <= 7 && (
                    <div className="flex items-center gap-1 text-blue-700 font-semibold">
                      <TrendingUp className="h-4 w-4" />
                      <span>Focus on completing critical inspections!</span>
                    </div>
                  )}
                </div>
              </AlertDescription>
            </div>
          </div>
        </Alert>
      ))}
    </div>
  );
}
