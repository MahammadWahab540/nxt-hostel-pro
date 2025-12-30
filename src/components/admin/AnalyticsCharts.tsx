import { Card } from "@/components/ui/card";
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
interface AnalyticsChartsProps {
  progressData: Array<{
    date: string;
    total: number;
    ready: number;
    critical: number;
  }>;
  scoreDistribution: Array<{
    range: string;
    count: number;
  }>;
  issuesByCategory: Array<{
    category: string;
    count: number;
    percentage: number;
  }>;
  universityComparison: Array<{
    name: string;
    avgScore: number;
  }>;
  onFilterByScore?: (range: string) => void;
  onFilterByCategory?: (category: string) => void;
  onFilterByUniversity?: (universityName: string) => void;
}
const COLORS = {
  primary: 'hsl(217, 91%, 60%)',
  success: 'hsl(142, 71%, 45%)',
  warning: 'hsl(38, 92%, 50%)',
  danger: 'hsl(0, 84%, 60%)',
  secondary: 'hsl(222, 47%, 11%)'
};
const PIE_COLORS = ['hsl(217, 91%, 60%)', 'hsl(142, 71%, 45%)', 'hsl(38, 92%, 50%)', 'hsl(0, 84%, 60%)', 'hsl(280, 61%, 50%)', 'hsl(173, 58%, 39%)'];
export function AnalyticsCharts({
  progressData,
  scoreDistribution,
  issuesByCategory,
  universityComparison,
  onFilterByScore,
  onFilterByCategory,
  onFilterByUniversity
}: AnalyticsChartsProps) {
  return <div className="space-y-6">
      <h2 className="text-2xl font-bold">Visual Analytics</h2>
      
      {/* Row 1: Progress and Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Inspection Progress Over Time */}
        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4">Inspection Progress Over Time (Last 30 Days)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={progressData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip contentStyle={{
              backgroundColor: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: '6px'
            }} />
              <Legend />
              <Line type="monotone" dataKey="total" stroke={COLORS.primary} strokeWidth={2} name="Total Inspections" dot={{
              r: 4
            }} />
              <Line type="monotone" dataKey="ready" stroke={COLORS.success} strokeWidth={2} name="Ready Rooms" dot={{
              r: 4
            }} />
              <Line type="monotone" dataKey="critical" stroke={COLORS.danger} strokeWidth={2} name="Critical Issues" dot={{
              r: 4
            }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        
        {/* Quality Score Distribution */}
        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4">Quality Score Distribution</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={scoreDistribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="range" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip contentStyle={{
              backgroundColor: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: '6px'
            }} />
              <Bar dataKey="count" fill={COLORS.primary} radius={[8, 8, 0, 0]} cursor="pointer" onClick={data => onFilterByScore?.(data.range)}>
                {scoreDistribution.map((entry, index) => {
                let color = COLORS.primary;
                if (entry.range === '0-49%') color = COLORS.danger;else if (entry.range === '50-69%') color = COLORS.warning;else if (entry.range === '70-89%') color = 'hsl(38, 92%, 50%)';else if (entry.range === '90-100%') color = COLORS.success;
                return <Cell key={`cell-${index}`} fill={color} />;
              })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
      
      {/* Row 2: Issues and Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Issues by Category */}
        
        
        {/* University Comparison */}
        
      </div>
    </div>;
}