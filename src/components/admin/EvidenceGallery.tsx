import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Download, Search, Filter, X, Camera, Video, Calendar, MapPin } from "lucide-react";

interface MediaItem {
  id: string;
  url: string;
  type: 'photo' | 'video';
  roomNumber: string;
  inspectionDate: string;
  issueType?: string;
  caption?: string;
  thumbnailUrl?: string;
}

interface EvidenceGalleryProps {
  media: MediaItem[];
  loading?: boolean;
}

export function EvidenceGallery({ media, loading }: EvidenceGalleryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<'all' | 'photo' | 'video'>('all');
  const [filterRoom, setFilterRoom] = useState("");
  const [filterIssueType, setFilterIssueType] = useState("");
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  
  // Get unique rooms and issue types for filters
  const uniqueRooms = Array.from(new Set(media.map(m => m.roomNumber)));
  const uniqueIssueTypes = Array.from(new Set(media.map(m => m.issueType).filter(Boolean)));
  
  // Filter media
  const filteredMedia = media.filter(item => {
    const matchesSearch = 
      item.roomNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.caption?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.issueType?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesType = filterType === 'all' || item.type === filterType;
    const matchesRoom = !filterRoom || item.roomNumber === filterRoom;
    const matchesIssueType = !filterIssueType || item.issueType === filterIssueType;
    
    return matchesSearch && matchesType && matchesRoom && matchesIssueType;
  });
  
  const photoCount = filteredMedia.filter(m => m.type === 'photo').length;
  const videoCount = filteredMedia.filter(m => m.type === 'video').length;
  
  const openLightbox = (item: MediaItem) => {
    setSelectedMedia(item);
    setLightboxOpen(true);
  };
  
  const downloadMedia = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  const clearFilters = () => {
    setSearchQuery("");
    setFilterType('all');
    setFilterRoom("");
    setFilterIssueType("");
  };
  
  const activeFilterCount = 
    (filterType !== 'all' ? 1 : 0) +
    (filterRoom ? 1 : 0) +
    (filterIssueType ? 1 : 0);
  
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Evidence Gallery</h2>
          <p className="text-muted-foreground">
            {photoCount} photos, {videoCount} videos
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1">
            <Camera className="h-3 w-3" />
            {photoCount}
          </Badge>
          <Badge variant="outline" className="gap-1">
            <Video className="h-3 w-3" />
            {videoCount}
          </Badge>
        </div>
      </div>
      
      {/* Filters */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-4">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <span className="font-semibold">Filters</span>
          {activeFilterCount > 0 && (
            <>
              <Badge variant="secondary">{activeFilterCount} active</Badge>
              <Button size="sm" variant="ghost" onClick={clearFilters}>
                <X className="h-4 w-4 mr-1" />
                Clear
              </Button>
            </>
          )}
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          
          <Select value={filterType} onValueChange={(v: any) => setFilterType(v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Media Types</SelectItem>
              <SelectItem value="photo">Photos Only</SelectItem>
              <SelectItem value="video">Videos Only</SelectItem>
            </SelectContent>
          </Select>
          
          <Select value={filterRoom} onValueChange={setFilterRoom}>
            <SelectTrigger>
              <SelectValue placeholder="All Rooms" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Rooms</SelectItem>
              {uniqueRooms.map(room => (
                <SelectItem key={room} value={room}>{room}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <Select value={filterIssueType} onValueChange={setFilterIssueType}>
            <SelectTrigger>
              <SelectValue placeholder="All Issue Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Issue Types</SelectItem>
              {uniqueIssueTypes.map(type => (
                <SelectItem key={type} value={type!}>{type}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>
      
      {/* Gallery Grid */}
      {loading ? (
        <div className="text-center py-12 text-muted-foreground">
          Loading media...
        </div>
      ) : filteredMedia.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          No media found matching your filters
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {filteredMedia.map((item) => (
            <Card 
              key={item.id} 
              className="overflow-hidden cursor-pointer hover:shadow-lg transition-shadow group"
              onClick={() => openLightbox(item)}
            >
              <div className="aspect-square relative bg-muted">
                {item.type === 'photo' ? (
                  <img
                    src={item.url}
                    alt={item.caption || item.roomNumber}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-muted">
                    <Video className="h-12 w-12 text-muted-foreground" />
                  </div>
                )}
                
                <div className="absolute top-2 right-2">
                  <Badge variant="secondary" className="gap-1">
                    {item.type === 'photo' ? (
                      <Camera className="h-3 w-3" />
                    ) : (
                      <Video className="h-3 w-3" />
                    )}
                  </Badge>
                </div>
                
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-3 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      downloadMedia(item.url, `${item.roomNumber}-${item.id}`);
                    }}
                  >
                    <Download className="h-3 w-3 mr-1" />
                    Download
                  </Button>
                </div>
              </div>
              
              <div className="p-3 space-y-1">
                <div className="font-semibold text-sm">{item.roomNumber}</div>
                {item.issueType && (
                  <Badge variant="outline" className="text-xs">
                    {item.issueType}
                  </Badge>
                )}
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Calendar className="h-3 w-3" />
                  {new Date(item.inspectionDate).toLocaleDateString()}
                </div>
                {item.caption && (
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {item.caption}
                  </p>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      
      {/* Lightbox */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>{selectedMedia?.roomNumber}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => selectedMedia && downloadMedia(selectedMedia.url, `${selectedMedia.roomNumber}-${selectedMedia.id}`)}
              >
                <Download className="h-4 w-4 mr-2" />
                Download
              </Button>
            </DialogTitle>
          </DialogHeader>
          
          {selectedMedia && (
            <div className="space-y-4">
              <div className="relative bg-muted rounded-lg overflow-hidden">
                {selectedMedia.type === 'photo' ? (
                  <img
                    src={selectedMedia.url}
                    alt={selectedMedia.caption || selectedMedia.roomNumber}
                    className="w-full h-auto max-h-[70vh] object-contain"
                  />
                ) : (
                  <video
                    src={selectedMedia.url}
                    controls
                    className="w-full h-auto max-h-[70vh]"
                  />
                )}
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="font-semibold">{selectedMedia.roomNumber}</span>
                </div>
                
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">
                    {new Date(selectedMedia.inspectionDate).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric'
                    })}
                  </span>
                </div>
                
                {selectedMedia.issueType && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">Issue Type:</span>
                    <Badge>{selectedMedia.issueType}</Badge>
                  </div>
                )}
                
                {selectedMedia.caption && (
                  <p className="text-sm text-muted-foreground border-l-2 pl-3 italic">
                    {selectedMedia.caption}
                  </p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
