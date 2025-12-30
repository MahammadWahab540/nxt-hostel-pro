import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  Eye, 
  Download, 
  MoreVertical, 
  Search, 
  FileDown,
  Camera,
  Video,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  History
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { exportToExcel } from "@/utils/reportGenerator";
import { RoomInspectionHistory } from "@/components/inspector/RoomInspectionHistory";

export interface InspectionData {
  id: string;
  roomNumber: string;
  roomId: string;
  university: string;
  location: string;
  inspectionDate: string;
  inspector: {
    id: string;
    name: string;
    avatar?: string;
  };
  roomType: string;
  hasAC: boolean;
  capacity: number;
  score: number;
  status: string;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  photoCount: number;
  videoCount: number;
  notes?: string;
  // AI analysis data for accurate room type display
  aiAnalysis?: {
    sharing?: number;
    hasAc?: boolean;
    hostelType?: string;
  };
}

interface InspectionsTableProps {
  inspections: InspectionData[];
  loading?: boolean;
  onRefresh?: () => void;
  initialHistoryState?: {
    open: boolean;
    roomId: string;
    roomNumber: string;
    universityName: string;
  };
}

export function InspectionsTable({ inspections, loading, onRefresh, initialHistoryState }: InspectionsTableProps) {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortColumn, setSortColumn] = useState<string>("inspectionDate");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [historyDialog, setHistoryDialog] = useState<{
    open: boolean;
    roomId: string;
    roomNumber: string;
    universityName: string;
  }>(initialHistoryState || { open: false, roomId: '', roomNumber: '', universityName: '' });
  
  // Helper to get accurate room type from ai_analysis
  const getRoomTypeDisplay = (inspection: InspectionData) => {
    const aiAnalysis = inspection.aiAnalysis;
    if (aiAnalysis?.sharing && aiAnalysis.hasAc !== undefined) {
      const sharing = aiAnalysis.sharing;
      const hasAc = aiAnalysis.hasAc;
      return {
        type: `${sharing}_sharing_${hasAc ? 'ac' : 'non_ac'}`,
        display: `${sharing}-Sharing ${hasAc ? 'AC' : 'Non-AC'}`,
        capacity: sharing,
        hasAc
      };
    }
    // Fallback to room data
    return {
      type: inspection.roomType,
      display: `${inspection.capacity}-Sharing ${inspection.hasAC ? 'AC' : 'Non-AC'}`,
      capacity: inspection.capacity,
      hasAc: inspection.hasAC
    };
  };
  
  // Filter by search
  const filteredInspections = inspections.filter(inspection => 
    inspection.roomNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
    inspection.university.toLowerCase().includes(searchQuery.toLowerCase()) ||
    inspection.inspector.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  
  // Sort
  const sortedInspections = [...filteredInspections].sort((a, b) => {
    const aValue = a[sortColumn as keyof InspectionData];
    const bValue = b[sortColumn as keyof InspectionData];
    
    if (typeof aValue === 'string' && typeof bValue === 'string') {
      return sortDirection === 'asc' 
        ? aValue.localeCompare(bValue)
        : bValue.localeCompare(aValue);
    }
    
    if (typeof aValue === 'number' && typeof bValue === 'number') {
      return sortDirection === 'asc' ? aValue - bValue : bValue - aValue;
    }
    
    return 0;
  });
  
  // Paginate
  const totalPages = Math.ceil(sortedInspections.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedInspections = sortedInspections.slice(startIndex, startIndex + pageSize);
  
  const toggleSelectAll = () => {
    if (selectedIds.length === paginatedInspections.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginatedInspections.map(i => i.id));
    }
  };
  
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };
  
  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('desc');
    }
  };
  
  const getStatusBadge = (status: string, score: number) => {
    if (score >= 90) {
      return <Badge className="bg-green-500">🟢 READY</Badge>;
    } else if (score >= 70) {
      return <Badge className="bg-yellow-500">🟡 NEEDS FIXES</Badge>;
    } else {
      return <Badge className="bg-red-500">🔴 CRITICAL</Badge>;
    }
  };
  
  const getScoreColor = (score: number) => {
    if (score >= 90) return "text-green-600";
    if (score >= 70) return "text-yellow-600";
    return "text-red-600";
  };
  
  const handleExport = () => {
    const selectedInspections = selectedIds.length > 0
      ? inspections.filter(i => selectedIds.includes(i.id))
      : inspections;
    
    exportToExcel(selectedInspections);
  };
  
  const getRelativeTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffHours < 1) return "Just now";
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 30) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };
  
  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by room, university, or inspector..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          
          {selectedIds.length > 0 && (
            <Button variant="outline" onClick={handleExport}>
              <FileDown className="h-4 w-4 mr-2" />
              Export Selected ({selectedIds.length})
            </Button>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExport}>
            <FileDown className="h-4 w-4 mr-2" />
            Export All
          </Button>
          
          <Select value={pageSize.toString()} onValueChange={(v) => {
            setPageSize(Number(v));
            setCurrentPage(1);
          }}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="25">25 per page</SelectItem>
              <SelectItem value="50">50 per page</SelectItem>
              <SelectItem value="100">100 per page</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      
      {/* Table */}
      <div className="border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="w-12">
                  <Checkbox
                    checked={selectedIds.length === paginatedInspections.length}
                    onCheckedChange={toggleSelectAll}
                  />
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('roomNumber')}
                >
                  Room Number {sortColumn === 'roomNumber' && (sortDirection === 'asc' ? '↑' : '↓')}
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('inspectionDate')}
                >
                  Date & Time {sortColumn === 'inspectionDate' && (sortDirection === 'asc' ? '↑' : '↓')}
                </TableHead>
                <TableHead>Inspector</TableHead>
                <TableHead>Room Type</TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('score')}
                >
                  Score {sortColumn === 'score' && (sortDirection === 'asc' ? '↑' : '↓')}
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-center">Issues</TableHead>
                <TableHead className="text-center">Evidence</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                    Loading inspections...
                  </TableCell>
                </TableRow>
              ) : paginatedInspections.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                    No inspections found
                  </TableCell>
                </TableRow>
              ) : (
                paginatedInspections.map((inspection) => (
                  <TableRow 
                    key={inspection.id}
                    className="hover:bg-muted/50 cursor-pointer"
                    onClick={() => navigate(`/inspector/inspection/${inspection.id}/report`)}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.includes(inspection.id)}
                        onCheckedChange={() => toggleSelect(inspection.id)}
                      />
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="font-bold">{inspection.roomNumber}</div>
                        <div className="text-sm text-muted-foreground">{inspection.university}</div>
                        <div className="text-xs text-muted-foreground">{inspection.location}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="text-sm">
                          {new Date(inspection.inspectionDate).toLocaleDateString('en-US', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </div>
                        <div className="text-sm">
                          {new Date(inspection.inspectionDate).toLocaleTimeString('en-US', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {getRelativeTime(inspection.inspectionDate)}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={inspection.inspector.avatar} />
                          <AvatarFallback>
                            {inspection.inspector.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm">{inspection.inspector.name}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const roomTypeInfo = getRoomTypeDisplay(inspection);
                        return (
                          <div>
                            <div className="text-sm">{roomTypeInfo.type}</div>
                            <div className="text-xs text-muted-foreground">
                              {roomTypeInfo.display}
                            </div>
                          </div>
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      <div className={cn("text-2xl font-bold", getScoreColor(inspection.score))}>
                        {inspection.score}%
                      </div>
                    </TableCell>
                    <TableCell>
                      {getStatusBadge(inspection.status, inspection.score)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        {inspection.criticalCount > 0 && (
                          <Badge variant="destructive" className="text-xs">
                            🔴 {inspection.criticalCount} Critical
                          </Badge>
                        )}
                        {inspection.highCount > 0 && (
                          <Badge className="bg-orange-500 text-xs">
                            🟠 {inspection.highCount} High
                          </Badge>
                        )}
                        {inspection.mediumCount > 0 && (
                          <Badge className="bg-yellow-500 text-xs">
                            🟡 {inspection.mediumCount} Medium
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center gap-2">
                        {inspection.photoCount > 0 && (
                          <div className="flex items-center gap-1">
                            <Camera className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm">{inspection.photoCount}</span>
                          </div>
                        )}
                        {inspection.videoCount > 0 && (
                          <div className="flex items-center gap-1">
                            <Video className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm">{inspection.videoCount}</span>
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2">
                        <Button 
                          size="sm" 
                          variant="ghost"
                          onClick={() => navigate(`/inspector/inspection/${inspection.id}/report`)}
                        >
                          <Eye className="h-4 w-4 mr-1" />
                          View
                        </Button>
                        <Button 
                          size="sm" 
                          variant="ghost"
                          onClick={() => setHistoryDialog({
                            open: true,
                            roomId: inspection.roomId,
                            roomNumber: inspection.roomNumber,
                            universityName: inspection.university
                          })}
                        >
                          <History className="h-4 w-4 mr-1" />
                          History
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="ghost">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => navigate(`/inspector/inspection/${inspection.id}/report`)}>
                              <Eye className="h-4 w-4 mr-2" />
                              View Report
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setHistoryDialog({
                              open: true,
                              roomId: inspection.roomId,
                              roomNumber: inspection.roomNumber,
                              universityName: inspection.university
                            })}>
                              <History className="h-4 w-4 mr-2" />
                              View Room History
                            </DropdownMenuItem>
                            <DropdownMenuItem>
                              <Download className="h-4 w-4 mr-2" />
                              Download Report
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      
      {/* Room History Dialog */}
      <RoomInspectionHistory
        open={historyDialog.open}
        onClose={() => setHistoryDialog({ open: false, roomId: '', roomNumber: '', universityName: '' })}
        roomId={historyDialog.roomId}
        roomNumber={historyDialog.roomNumber}
        universityName={historyDialog.universityName}
        onInspectionDeleted={onRefresh}
      />
      {/* Pagination */}
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Showing {startIndex + 1} to {Math.min(startIndex + pageSize, sortedInspections.length)} of {sortedInspections.length} inspections
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1}
          >
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          
          <div className="text-sm">
            Page {currentPage} of {totalPages}
          </div>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages}
          >
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
