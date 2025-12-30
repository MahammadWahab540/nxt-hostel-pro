import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { X, Filter, RotateCcw } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface FilterOptions {
  universityIds: string[];
  status: string[];
  dateFrom: string;
  dateTo: string;
  inspectorId: string;
  minScore: number;
  maxScore: number;
  issueSeverity: string[];
}

interface AdvancedFiltersProps {
  universities: Array<{ id: string; name: string }>;
  inspectors: Array<{ id: string; name: string; inspectionCount: number }>;
  filters: FilterOptions;
  onFiltersChange: (filters: FilterOptions) => void;
  onApply: () => void;
  onReset: () => void;
}

export function AdvancedFilters({
  universities,
  inspectors,
  filters,
  onFiltersChange,
  onApply,
  onReset
}: AdvancedFiltersProps) {
  const [searchUniversity, setSearchUniversity] = useState("");
  
  const statusOptions = [
    { value: "submitted", label: "✅ Submitted" },
    { value: "approved", label: "✓ Approved" },
    { value: "draft", label: "📝 Draft" },
    { value: "requires_reinspection", label: "🔄 Requires Reinspection" },
    { value: "ready", label: "🟢 Ready (≥90%)" },
    { value: "needs_fixes", label: "🟡 Needs Fixes (70-89%)" },
    { value: "critical", label: "🔴 Critical (<70%)" }
  ];
  
  const severityOptions = [
    { value: "critical", label: "Critical" },
    { value: "high", label: "High" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" }
  ];
  
  const quickDateOptions = [
    { label: "Today", days: 0 },
    { label: "Last 7 Days", days: 7 },
    { label: "Last 30 Days", days: 30 },
    { label: "This Month", days: -1 }
  ];
  
  const filteredUniversities = universities.filter(uni =>
    uni.name.toLowerCase().includes(searchUniversity.toLowerCase())
  );
  
  const toggleUniversity = (id: string) => {
    const newIds = filters.universityIds.includes(id)
      ? filters.universityIds.filter(uId => uId !== id)
      : [...filters.universityIds, id];
    onFiltersChange({ ...filters, universityIds: newIds });
  };
  
  const toggleStatus = (status: string) => {
    const newStatus = filters.status.includes(status)
      ? filters.status.filter(s => s !== status)
      : [...filters.status, status];
    onFiltersChange({ ...filters, status: newStatus });
  };
  
  const toggleSeverity = (severity: string) => {
    const newSeverity = filters.issueSeverity.includes(severity)
      ? filters.issueSeverity.filter(s => s !== severity)
      : [...filters.issueSeverity, severity];
    onFiltersChange({ ...filters, issueSeverity: newSeverity });
  };
  
  const setQuickDate = (days: number) => {
    const today = new Date();
    const dateTo = today.toISOString().split('T')[0];
    
    let dateFrom: string;
    if (days === -1) {
      // This month
      dateFrom = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
    } else if (days === 0) {
      // Today
      dateFrom = dateTo;
    } else {
      // Last N days
      const fromDate = new Date(today);
      fromDate.setDate(fromDate.getDate() - days);
      dateFrom = fromDate.toISOString().split('T')[0];
    }
    
    onFiltersChange({ ...filters, dateFrom, dateTo });
  };
  
  const removeFilter = (type: string, value?: string) => {
    switch (type) {
      case 'university':
        if (value) {
          onFiltersChange({ 
            ...filters, 
            universityIds: filters.universityIds.filter(id => id !== value) 
          });
        }
        break;
      case 'status':
        if (value) {
          onFiltersChange({ 
            ...filters, 
            status: filters.status.filter(s => s !== value) 
          });
        }
        break;
      case 'date':
        onFiltersChange({ ...filters, dateFrom: '', dateTo: '' });
        break;
      case 'inspector':
        onFiltersChange({ ...filters, inspectorId: '' });
        break;
      case 'score':
        onFiltersChange({ ...filters, minScore: 0, maxScore: 100 });
        break;
      case 'severity':
        if (value) {
          onFiltersChange({ 
            ...filters, 
            issueSeverity: filters.issueSeverity.filter(s => s !== value) 
          });
        }
        break;
    }
  };
  
  const activeFilterCount = 
    filters.universityIds.length + 
    filters.status.length + 
    (filters.dateFrom ? 1 : 0) + 
    (filters.inspectorId ? 1 : 0) + 
    ((filters.minScore > 0 || filters.maxScore < 100) ? 1 : 0) +
    filters.issueSeverity.length;
  
  return (
    <div className="bg-card rounded-lg border p-6 mb-6 sticky top-0 z-10 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <Filter className="h-5 w-5 text-muted-foreground" />
        <h3 className="text-lg font-semibold">Advanced Filters</h3>
        {activeFilterCount > 0 && (
          <Badge variant="secondary">{activeFilterCount} active</Badge>
        )}
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
        {/* University Filter */}
        <div className="space-y-2">
          <Label>University</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-full justify-start">
                {filters.universityIds.length === 0 
                  ? "All Universities" 
                  : `${filters.universityIds.length} selected`}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80">
              <div className="space-y-4">
                <Input
                  placeholder="Search universities..."
                  value={searchUniversity}
                  onChange={(e) => setSearchUniversity(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button 
                    size="sm" 
                    variant="outline"
                    onClick={() => onFiltersChange({ 
                      ...filters, 
                      universityIds: universities.map(u => u.id) 
                    })}
                  >
                    Select All
                  </Button>
                  <Button 
                    size="sm" 
                    variant="outline"
                    onClick={() => onFiltersChange({ ...filters, universityIds: [] })}
                  >
                    Clear All
                  </Button>
                </div>
                <div className="max-h-60 overflow-y-auto space-y-2">
                  {filteredUniversities.map(uni => (
                    <div key={uni.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={uni.id}
                        checked={filters.universityIds.includes(uni.id)}
                        onCheckedChange={() => toggleUniversity(uni.id)}
                      />
                      <label
                        htmlFor={uni.id}
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                      >
                        {uni.name}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
        
        {/* Status Filter */}
        <div className="space-y-2">
          <Label>Status</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-full justify-start">
                {filters.status.length === 0 
                  ? "All Status" 
                  : `${filters.status.length} selected`}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64">
              <div className="space-y-2">
                {statusOptions.map(option => (
                  <div key={option.value} className="flex items-center space-x-2">
                    <Checkbox
                      id={option.value}
                      checked={filters.status.includes(option.value)}
                      onCheckedChange={() => toggleStatus(option.value)}
                    />
                    <label
                      htmlFor={option.value}
                      className="text-sm font-medium leading-none cursor-pointer"
                    >
                      {option.label}
                    </label>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
        
        {/* Date Range */}
        <div className="space-y-2">
          <Label>Date Range</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-full justify-start">
                {filters.dateFrom ? `${filters.dateFrom} - ${filters.dateTo}` : "All Dates"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {quickDateOptions.map(option => (
                    <Button
                      key={option.label}
                      size="sm"
                      variant="outline"
                      onClick={() => setQuickDate(option.days)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
                <div className="space-y-2">
                  <Label>From</Label>
                  <Input
                    type="date"
                    value={filters.dateFrom}
                    onChange={(e) => onFiltersChange({ ...filters, dateFrom: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>To</Label>
                  <Input
                    type="date"
                    value={filters.dateTo}
                    onChange={(e) => onFiltersChange({ ...filters, dateTo: e.target.value })}
                  />
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
        
        {/* Inspector Filter */}
        <div className="space-y-2">
          <Label>Inspector</Label>
          <Select 
            value={filters.inspectorId} 
            onValueChange={(value) => onFiltersChange({ ...filters, inspectorId: value })}
          >
            <SelectTrigger>
              <SelectValue placeholder="All Inspectors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Inspectors</SelectItem>
              {inspectors.map(inspector => (
                <SelectItem key={inspector.id} value={inspector.id}>
                  {inspector.name} ({inspector.inspectionCount})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        {/* Quality Score */}
        <div className="space-y-2">
          <Label>Quality Score: {filters.minScore}% - {filters.maxScore}%</Label>
          <div className="pt-2">
            <Slider
              min={0}
              max={100}
              step={5}
              value={[filters.minScore, filters.maxScore]}
              onValueChange={([min, max]) => onFiltersChange({ ...filters, minScore: min, maxScore: max })}
              className="w-full"
            />
          </div>
          <div className="flex gap-2 mt-2">
            <Button size="sm" variant="outline" onClick={() => onFiltersChange({ ...filters, minScore: 90, maxScore: 100 })}>
              ≥90%
            </Button>
            <Button size="sm" variant="outline" onClick={() => onFiltersChange({ ...filters, minScore: 70, maxScore: 89 })}>
              70-89%
            </Button>
            <Button size="sm" variant="outline" onClick={() => onFiltersChange({ ...filters, minScore: 0, maxScore: 69 })}>
              &lt;70%
            </Button>
          </div>
        </div>
        
        {/* Issue Severity */}
        <div className="space-y-2">
          <Label>Issue Severity</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-full justify-start">
                {filters.issueSeverity.length === 0 
                  ? "All Severity" 
                  : `${filters.issueSeverity.length} selected`}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64">
              <div className="space-y-2">
                {severityOptions.map(option => (
                  <div key={option.value} className="flex items-center space-x-2">
                    <Checkbox
                      id={`severity-${option.value}`}
                      checked={filters.issueSeverity.includes(option.value)}
                      onCheckedChange={() => toggleSeverity(option.value)}
                    />
                    <label
                      htmlFor={`severity-${option.value}`}
                      className="text-sm font-medium leading-none cursor-pointer"
                    >
                      {option.label}
                    </label>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
      
      {/* Action Buttons */}
      <div className="flex gap-3 mt-6">
        <Button onClick={onApply} className="flex-1">
          Apply Filters
        </Button>
        <Button onClick={onReset} variant="outline">
          <RotateCcw className="h-4 w-4 mr-2" />
          Reset
        </Button>
      </div>
      
      {/* Active Filters Chips */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap gap-2 mt-4">
          {filters.universityIds.map(id => {
            const uni = universities.find(u => u.id === id);
            return uni ? (
              <Badge key={id} variant="secondary" className="gap-1">
                {uni.name}
                <X 
                  className="h-3 w-3 cursor-pointer" 
                  onClick={() => removeFilter('university', id)}
                />
              </Badge>
            ) : null;
          })}
          
          {filters.status.map(status => (
            <Badge key={status} variant="secondary" className="gap-1">
              {statusOptions.find(s => s.value === status)?.label}
              <X 
                className="h-3 w-3 cursor-pointer" 
                onClick={() => removeFilter('status', status)}
              />
            </Badge>
          ))}
          
          {filters.dateFrom && (
            <Badge variant="secondary" className="gap-1">
              {filters.dateFrom} - {filters.dateTo}
              <X 
                className="h-3 w-3 cursor-pointer" 
                onClick={() => removeFilter('date')}
              />
            </Badge>
          )}
          
          {filters.inspectorId && filters.inspectorId !== 'all' && (
            <Badge variant="secondary" className="gap-1">
              {inspectors.find(i => i.id === filters.inspectorId)?.name}
              <X 
                className="h-3 w-3 cursor-pointer" 
                onClick={() => removeFilter('inspector')}
              />
            </Badge>
          )}
          
          {(filters.minScore > 0 || filters.maxScore < 100) && (
            <Badge variant="secondary" className="gap-1">
              Score: {filters.minScore}%-{filters.maxScore}%
              <X 
                className="h-3 w-3 cursor-pointer" 
                onClick={() => removeFilter('score')}
              />
            </Badge>
          )}
          
          {filters.issueSeverity.map(severity => (
            <Badge key={severity} variant="secondary" className="gap-1">
              {severity}
              <X 
                className="h-3 w-3 cursor-pointer" 
                onClick={() => removeFilter('severity', severity)}
              />
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
