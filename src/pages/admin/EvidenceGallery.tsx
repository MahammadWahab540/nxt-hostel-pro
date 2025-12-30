import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layouts/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Search, Download, X, Image as ImageIcon, Video, Filter } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface MediaItem {
  id: string;
  url: string;
  type: 'image' | 'video';
  roomNumber: string;
  universityName: string;
  inspectionDate: string;
  issueType?: string;
  caption?: string;
  fileName: string;
}

export default function EvidenceGallery() {
  const [loading, setLoading] = useState(true);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [filteredMedia, setFilteredMedia] = useState<MediaItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [universityFilter, setUniversityFilter] = useState<string>("all");
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [universities, setUniversities] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    fetchAllMedia();
    fetchUniversities();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [searchQuery, typeFilter, universityFilter, media]);

  const fetchUniversities = async () => {
    try {
      const { data } = await supabase
        .from('universities')
        .select('id, name')
        .order('name');
      
      setUniversities(data || []);
    } catch (error) {
      console.error('Error fetching universities:', error);
    }
  };

  const fetchAllMedia = async () => {
    try {
      setLoading(true);
      
      // Fetch all inspection media with related data
      const { data: mediaData, error } = await supabase
        .from('inspection_media')
        .select(`
          *,
          inspections!inner(
            id,
            inspection_date,
            rooms!inner(
              room_number,
              universities!inner(name)
            )
          )
        `)
        .order('uploaded_at', { ascending: false });

      if (error) throw error;

      // Process media items
      const processedMedia: MediaItem[] = await Promise.all((mediaData || []).map(async (item) => {
        // Get public URL for the media
        const { data: urlData } = supabase.storage
          .from('inspection-media')
          .getPublicUrl(item.storage_path);

        // Determine media type
        const mediaType = item.media_type.startsWith('video') ? 'video' : 'image';

        return {
          id: item.id,
          url: urlData.publicUrl,
          type: mediaType,
          roomNumber: item.inspections.rooms.room_number,
          universityName: item.inspections.rooms.universities.name,
          inspectionDate: item.inspections.inspection_date,
          fileName: item.file_name,
          caption: (item.metadata as any)?.caption || undefined,
          issueType: (item.metadata as any)?.issue_type || undefined,
        };
      }));

      setMedia(processedMedia);
      setFilteredMedia(processedMedia);
    } catch (error: any) {
      console.error('Error fetching media:', error);
      toast.error('Failed to load evidence gallery');
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...media];

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(item =>
        item.roomNumber.toLowerCase().includes(query) ||
        item.universityName.toLowerCase().includes(query) ||
        item.issueType?.toLowerCase().includes(query) ||
        item.caption?.toLowerCase().includes(query)
      );
    }

    // Type filter
    if (typeFilter !== 'all') {
      filtered = filtered.filter(item => item.type === typeFilter);
    }

    // University filter
    if (universityFilter !== 'all') {
      filtered = filtered.filter(item => {
        const uni = universities.find(u => u.id === universityFilter);
        return uni && item.universityName === uni.name;
      });
    }

    setFilteredMedia(filtered);
  };

  const handleDownload = async (item: MediaItem) => {
    try {
      const response = await fetch(item.url);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.fileName;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Download started');
    } catch (error) {
      toast.error('Failed to download file');
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setTypeFilter("all");
    setUniversityFilter("all");
  };

  return (
    <DashboardLayout title="Evidence Gallery">
      <div className="space-y-6">
        {/* Header Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm opacity-90">Total Media</p>
                  <p className="text-3xl font-bold mt-1">{media.length}</p>
                </div>
                <ImageIcon className="h-12 w-12 opacity-80" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-500 to-purple-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm opacity-90">Photos</p>
                  <p className="text-3xl font-bold mt-1">{media.filter(m => m.type === 'image').length}</p>
                </div>
                <ImageIcon className="h-12 w-12 opacity-80" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-pink-500 to-pink-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm opacity-90">Videos</p>
                  <p className="text-3xl font-bold mt-1">{media.filter(m => m.type === 'video').length}</p>
                </div>
                <Video className="h-12 w-12 opacity-80" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-500 to-green-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm opacity-90">Filtered Results</p>
                  <p className="text-3xl font-bold mt-1">{filteredMedia.length}</p>
                </div>
                <Filter className="h-12 w-12 opacity-80" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by room number, university, issue type..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-full md:w-[180px]">
                  <SelectValue placeholder="Media Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="image">Photos Only</SelectItem>
                  <SelectItem value="video">Videos Only</SelectItem>
                </SelectContent>
              </Select>

              <Select value={universityFilter} onValueChange={setUniversityFilter}>
                <SelectTrigger className="w-full md:w-[220px]">
                  <SelectValue placeholder="University" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Universities</SelectItem>
                  {universities.map(uni => (
                    <SelectItem key={uni.id} value={uni.id}>{uni.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button variant="outline" onClick={resetFilters}>
                <X className="h-4 w-4 mr-2" />
                Reset
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Gallery Grid */}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {[...Array(20)].map((_, i) => (
              <Skeleton key={i} className="aspect-square rounded-lg" />
            ))}
          </div>
        ) : filteredMedia.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <ImageIcon className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
              <p className="text-xl font-semibold text-muted-foreground">No media found</p>
              <p className="text-sm text-muted-foreground mt-2">Try adjusting your filters</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {filteredMedia.map(item => (
              <Card 
                key={item.id} 
                className="group cursor-pointer overflow-hidden hover:shadow-xl transition-all"
                onClick={() => setSelectedMedia(item)}
              >
                <CardContent className="p-0 relative aspect-square">
                  {item.type === 'image' ? (
                    <img 
                      src={item.url} 
                      alt={item.fileName}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full bg-gray-900 flex items-center justify-center">
                      <Video className="h-12 w-12 text-white" />
                    </div>
                  )}
                  
                  {/* Overlay */}
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                    <p className="text-white text-sm font-semibold truncate">
                      Room {item.roomNumber}
                    </p>
                    <p className="text-white/80 text-xs truncate">
                      {item.universityName}
                    </p>
                  </div>

                  {/* Type Badge */}
                  <div className="absolute top-2 right-2">
                    {item.type === 'video' ? (
                      <div className="bg-red-500 text-white px-2 py-1 rounded text-xs font-bold">
                        VIDEO
                      </div>
                    ) : (
                      <div className="bg-blue-500 text-white px-2 py-1 rounded text-xs font-bold">
                        PHOTO
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Lightbox Dialog */}
        <Dialog open={!!selectedMedia} onOpenChange={() => setSelectedMedia(null)}>
          <DialogContent className="max-w-4xl">
            <DialogHeader>
              <DialogTitle>Evidence Details</DialogTitle>
            </DialogHeader>
            
            {selectedMedia && (
              <div className="space-y-4">
                {/* Media Display */}
                <div className="bg-gray-100 rounded-lg overflow-hidden">
                  {selectedMedia.type === 'image' ? (
                    <img 
                      src={selectedMedia.url} 
                      alt={selectedMedia.fileName}
                      className="w-full h-auto max-h-[500px] object-contain"
                    />
                  ) : (
                    <video 
                      src={selectedMedia.url} 
                      controls
                      className="w-full h-auto max-h-[500px]"
                    />
                  )}
                </div>

                {/* Details */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Room Number</p>
                    <p className="font-semibold">{selectedMedia.roomNumber}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">University</p>
                    <p className="font-semibold">{selectedMedia.universityName}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Inspection Date</p>
                    <p className="font-semibold">
                      {new Date(selectedMedia.inspectionDate).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">File Name</p>
                    <p className="font-semibold text-sm truncate">{selectedMedia.fileName}</p>
                  </div>
                  {selectedMedia.issueType && (
                    <div className="col-span-2">
                      <p className="text-sm text-muted-foreground">Issue Type</p>
                      <p className="font-semibold">{selectedMedia.issueType}</p>
                    </div>
                  )}
                  {selectedMedia.caption && (
                    <div className="col-span-2">
                      <p className="text-sm text-muted-foreground">Caption</p>
                      <p className="font-semibold">{selectedMedia.caption}</p>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-3">
                  <Button 
                    onClick={() => handleDownload(selectedMedia)}
                    className="flex-1"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Download
                  </Button>
                  <Button 
                    variant="outline"
                    onClick={() => setSelectedMedia(null)}
                  >
                    Close
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
