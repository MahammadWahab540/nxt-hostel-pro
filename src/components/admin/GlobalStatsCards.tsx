import { Card } from "@/components/ui/card";
import { Building2, CheckCircle2, AlertTriangle, Home, TrendingUp, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

interface StatsCardProps {
  title: string;
  value: number;
  subtitle: string;
  icon: React.ReactNode;
  trend?: string;
  percentage?: number;
  gradientFrom: string;
  gradientTo: string;
  navigateTo?: string;
  pulsing?: boolean;
  isCritical?: boolean;
}

const StatsCard = ({ 
  title, 
  value, 
  subtitle, 
  icon, 
  trend, 
  percentage, 
  gradientFrom, 
  gradientTo, 
  navigateTo,
  pulsing,
  isCritical
}: StatsCardProps) => {
  const navigate = useNavigate();
  
  return (
    <Card 
      className={cn(
        "relative overflow-hidden cursor-pointer transition-all duration-300 hover:shadow-lg hover:scale-105"
      )}
      onClick={() => navigateTo && navigate(navigateTo)}
      style={{
        background: isCritical
          ? 'linear-gradient(135deg, hsl(0 84% 60%), hsl(0 72% 51%))'
          : `linear-gradient(135deg, ${gradientFrom}, ${gradientTo})`
      }}
    >
      {pulsing && (
        <div className="absolute inset-0 bg-white/20 animate-pulse" />
      )}
      <div className="p-6 text-white relative z-10">
        <div className="flex items-center justify-between mb-4">
          <div className="p-3 bg-white/20 rounded-lg backdrop-blur-sm">
            {icon}
          </div>
          {navigateTo && (
            <ArrowRight className="h-5 w-5 opacity-70 group-hover:opacity-100 transition-opacity" />
          )}
        </div>
        
        <div className="space-y-1">
          <p className="text-sm font-medium opacity-90">{title}</p>
          <p className="text-4xl font-bold">{value.toLocaleString()}</p>
          <p className="text-sm opacity-80">{subtitle}</p>
          
          {percentage !== undefined && (
            <div className="mt-3">
              <div className="h-2 bg-white/20 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-white/60 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(percentage, 100)}%` }}
                />
              </div>
              <p className="text-xs mt-1 opacity-70">{percentage.toFixed(1)}% of total</p>
            </div>
          )}
          
          {trend && (
            <div className="flex items-center gap-1 mt-2">
              <TrendingUp className="h-4 w-4" />
              <span className="text-xs font-medium">{trend}</span>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};

interface GlobalStatsCardsProps {
  totalUniversities: number;
  totalInspections: number;
  criticalIssues: number;
  readyRooms: number;
  totalRooms: number;
  newUniversitiesThisMonth: number;
}

export function GlobalStatsCards({
  totalUniversities,
  totalInspections,
  criticalIssues,
  readyRooms,
  totalRooms,
  newUniversitiesThisMonth
}: GlobalStatsCardsProps) {
  const inspectionPercentage = totalRooms > 0 ? (totalInspections / totalRooms) * 100 : 0;
  const readyPercentage = totalRooms > 0 ? (readyRooms / totalRooms) * 100 : 0;
  // Don't show percentage for critical issues as it's not meaningful
  const criticalPercentage = undefined;
  
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      <StatsCard
        title="Total Universities"
        value={totalUniversities}
        subtitle="Active Partnerships"
        icon={<Building2 className="h-6 w-6" />}
        trend={newUniversitiesThisMonth > 0 ? `+${newUniversitiesThisMonth} this month` : undefined}
        gradientFrom="hsl(217, 91%, 60%)"
        gradientTo="hsl(221, 83%, 53%)"
        navigateTo="/admin/all-universities"
      />
      
      <StatsCard
        title="Total Rooms Inspected"
        value={totalInspections}
        subtitle="Across all universities"
        icon={<CheckCircle2 className="h-6 w-6" />}
        percentage={inspectionPercentage}
        gradientFrom="hsl(142, 71%, 45%)"
        gradientTo="hsl(142, 76%, 36%)"
        navigateTo="/admin/inspected-rooms"
      />
      
      <StatsCard
        title="Critical Issues Found"
        value={criticalIssues}
        subtitle="Requiring immediate attention"
        icon={<AlertTriangle className="h-6 w-6" />}
        gradientFrom="hsl(0, 84%, 60%)"
        gradientTo="hsl(0, 72%, 51%)"
        navigateTo="/admin/critical-issues"
        pulsing={criticalIssues > 0}
        isCritical
      />
      
      <StatsCard
        title="Rooms Ready for Allocation"
        value={readyRooms}
        subtitle="Ready for students"
        icon={<Home className="h-6 w-6" />}
        percentage={readyPercentage}
        gradientFrom="hsl(160, 84%, 39%)"
        gradientTo="hsl(160, 81%, 30%)"
        navigateTo="/admin/ready-rooms"
      />
    </div>
  );
}
